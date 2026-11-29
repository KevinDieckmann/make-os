// ─── Privat-Umzug (Etappe 2, 27.11.): der Ablauf mit Platte ─────────────────────────────────────────────────────────────────
// Liest NUR aus dem Datenordner der vollen Instanz (`quelle`), schreibt NUR in einen leeren neuen Ordner (`ziel`) der privaten Instanz.
// Standard = Probelauf: alles lesen, entschlüsseln, teilen, zählen — nichts schreiben. `ausfuehren` schreibt den Privat-Teil mit dem
// ZIEL-Schlüssel (MAKE_OS_ZIEL_DATEN_SCHLUESSEL[_DATEI]) im Ziel-Format (MAKE_OS_ZIEL_FORMAT, Vorgabe v2), liest alles zurück und legt
// den Bericht `system/umzug-bericht.json` ab (nur Bestandsnamen, Zähler, Termin-Kennungen — nie Werte, nie Namen).
// `businessBereinigen` = nur Zählen, was später aus der vollen Instanz entfernt würde; ausgeführt wird davon NICHTS.
// Die Quelle wird nie verändert (kein Lockfile, keine Migration) — der Test vergleicht sie Bit für Bit.

import { promises as fs, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { atomarSchreiben } from '../../store/atomar.mjs';
import { schluesselRing, huelleImModus, type SchluesselRing } from '../../store/huelle.mjs';
import { binVersion, binOeffnen, binImModus, BILD_NAME } from '../../store/datei-huelle.mjs';
import { schreiberLesen, schreiberLebt, schreiberSetzen, schreiberHerz, schreiberEntfernenSync } from '../../store/schreiber.mjs';
import { textOeffnen, UmzugAbbruch } from '../../neustart/umzug-lauf.mjs';
import { absichtenOffen, pfadeGruende } from '../../neustart/umzug.mjs';
import { BESTAND_NAME } from './klassen';
import { allesTeilen, type BestandErgebnis } from './regeln';
import { istObj, liste } from './typen';

export { UmzugAbbruch };

export const BERICHT_DATEI = 'system/umzug-bericht.json';
/** Bild-Ordner, die zur privaten Instanz gehören (Gerichte der Ernährung, Gesundheits-Unterlagen). Alle anderen bleiben im Business. */
export const PRIVAT_BILDER = Object.freeze(['bilder-gerichte', 'gesundheit-unterlagen', 'traumkarten-bilder'] as const);
const DATEI_ID = /^d-[a-z0-9-]{4,60}$/;

export interface PrivatUmzugOptionen {
  quelle: string;
  ziel: string;
  ausfuehren?: boolean;
  businessBereinigen?: boolean;
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  host?: string;
  jetzt?: Date;
}

export interface PrivatUmzugBericht {
  version: 1;
  probelauf: boolean;
  am: string;
  quelle: string;
  ziel: string;
  format: 'v2' | 'kompatibel';
  zielVerschluesselt: boolean;
  zielPepper: 'gesetzt' | 'fehlt';
  bestaende: { name: string; klasse: string; vorher: number; privat: number; business: number; weg: number; verloren: number; zahlen?: Record<string, number>; hinweise?: string[] }[];
  kontext: Record<string, number>;
  kalenderNachGoogle: string[];
  dateien: { ablage: number; bilder: number; fehlen: number; bytes: number };
  businessBereinigen: { name: string; entfernt: number }[] | null;
  hinweise: string[];
  geschrieben: { bestaende: number; dateien: number; bytes: number; geprueft: number } | null;
}

const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');
const istOrdner = async (p: string) => { try { return (await fs.stat(p)).isDirectory(); } catch { return false; } };
const leer = async (p: string) => { try { return (await fs.readdir(p)).length === 0; } catch (e) { if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') return true; throw e; } };
const binLesen = (roh: Buffer, ring: SchluesselRing, ordner: string, id: string): Buffer => (binVersion(roh) ? binOeffnen(roh, ring, ordner, id).klar : roh);

/** Pepper aus der Umgebung (≥ 32 Zeichen, sonst keiner) — `vorsatz` = '' (Quelle) oder 'ZIEL_' (private Instanz). */
function pepperAus(env: NodeJS.ProcessEnv, vorsatz: '' | 'ZIEL_'): string | null {
  const direkt = String(env[`MAKE_OS_${vorsatz}PEPPER`] ?? '').trim();
  if (direkt.length >= 32) return direkt;
  const datei = String(env[`MAKE_OS_${vorsatz}PEPPER_DATEI`] ?? '').trim();
  if (!datei) return null;
  try { const p = readFileSync(datei, 'utf8').split(/\r?\n/)[0].trim(); return p.length >= 32 ? p : null; } catch { return null; }
}

/** Umgebung der privaten Instanz: nur der Ziel-Schlüssel (nie der alte als Ring-Rückfall), Format v2 wenn nichts gesagt ist. */
export function zielUmgebung(env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  return {
    MAKE_OS_DATEN_SCHLUESSEL: env.MAKE_OS_ZIEL_DATEN_SCHLUESSEL ?? '',
    MAKE_OS_DATEN_SCHLUESSEL_DATEI: env.MAKE_OS_ZIEL_DATEN_SCHLUESSEL_DATEI ?? '',
    MAKE_OS_FORMAT: String(env.MAKE_OS_ZIEL_FORMAT ?? 'v2').trim().toLowerCase() === 'kompatibel' ? 'kompatibel' : 'v2',
  } as unknown as NodeJS.ProcessEnv;
}

interface Datei { ordner: string; id: string; quelle: string; zielPfad: string; zielAad: [string, string]; sha: string; groesse: number }

export async function privatUmzugLaufen(opt: PrivatUmzugOptionen): Promise<PrivatUmzugBericht> {
  const env = opt.env ?? process.env;
  const jetzt = opt.jetzt ?? new Date();
  const cwd = opt.cwd ?? process.cwd();
  const gruende = pfadeGruende(opt.quelle, opt.ziel, path, cwd).map(g => g.replace(/--von/g, '--quelle').replace(/--nach/g, '--ziel'));
  if (gruende.length) throw new UmzugAbbruch(gruende);
  const quelle = path.resolve(cwd, opt.quelle), ziel = path.resolve(cwd, opt.ziel);
  if (!(await istOrdner(quelle))) throw new UmzugAbbruch([`--quelle ${quelle} ist kein Ordner.`]);
  if ((await istOrdner(ziel)) ? !(await leer(ziel)) : await fs.stat(ziel).then(() => true, () => false)) {
    throw new UmzugAbbruch([`--ziel ${ziel} ist nicht leer bzw. kein Ordner — der Umzug schreibt nur in einen LEEREN neuen Ordner.`]);
  }
  const host = opt.host ?? env.MAKE_OS_PRUEF_HOST ?? os.hostname();
  for (const [was, p] of [['Quell', quelle], ['Ziel', ziel]] as const) {
    if (schreiberLebt(await schreiberLesen(p), Date.now(), host)) throw new UmzugAbbruch([`Eine laufende App hält den ${was}-Ordner (${p}) — erst anhalten.`], 3);
  }

  const ring = schluesselRing(env);
  const zEnv = zielUmgebung(env);
  const zRing = schluesselRing(zEnv);
  const zielFormat = zEnv.MAKE_OS_FORMAT === 'kompatibel' ? 'kompatibel' : 'v2';
  const zielPepper = pepperAus(env, 'ZIEL_');
  const hinweise: string[] = [];
  if (opt.ausfuehren) {
    if (!zRing.aktiv) throw new UmzugAbbruch(['Ziel-Schlüssel fehlt (MAKE_OS_ZIEL_DATEN_SCHLUESSEL bzw. …_DATEI) — die private Instanz bekommt einen EIGENEN Datenschlüssel.']);
    if (ring.alle.some(s => s.kid === zRing.aktiv!.kid)) throw new UmzugAbbruch(['Der Ziel-Schlüssel ist derselbe wie der der Quelle — die private Instanz braucht einen neuen.']);
    const qp = pepperAus(env, '');
    if (zielPepper && qp && zielPepper === qp) throw new UmzugAbbruch(['Der Ziel-Pepper ist derselbe wie der der Quelle — die private Instanz braucht einen neuen (MAKE_OS_ZIEL_PEPPER).']);
  }
  if (!zielPepper) hinweise.push('Kein Ziel-Pepper (MAKE_OS_ZIEL_PEPPER) — die Sperrliste der privaten Instanz bekommt nur Fingerabdrücke v1; vor dem Ausführen setzen.');

  // ── Inventar und Lesen (jeder Bestand; ein unlesbarer bricht ab — nichts wird geschrieben) ──
  const namen = (await fs.readdir(quelle, { withFileTypes: true }))
    .filter(d => d.isFile() && d.name.endsWith('.json')).map(d => d.name.slice(0, -5)).filter(n => BESTAND_NAME.test(n)).sort();
  const alle = new Map<string, unknown>();
  const unlesbar: string[] = [];
  for (const n of namen) {
    try {
      const t = textOeffnen(await fs.readFile(path.join(quelle, `${n}.json`), 'utf8'), n, ring, env);
      try { alle.set(n, JSON.parse(t)); } catch { throw new Error('beschädigt (kein JSON)'); }
    } catch (e) { unlesbar.push(`${n}: ${e instanceof Error ? e.message.slice(0, 160) : 'nicht lesbar'}`); }
  }
  if (unlesbar.length) throw new UmzugAbbruch([`Nicht lesbar — es wird NICHTS geschrieben: ${unlesbar.join(' · ')}`]);

  // ── Offene Vorgänge (Kartei, CRM, Aufgaben) erst in der vollen Instanz fertig laufen lassen ──
  const kern: Record<string, number> = {};
  for (const n of namen.filter(x => x.startsWith('absichten--'))) for (const [k, v] of Object.entries(absichtenOffen(alle.get(n)).kern)) kern[k] = (kern[k] ?? 0) + v;
  const kernText = Object.entries(kern).map(([k, v]) => `${v}× ${k}`).join(', ');
  if (kernText) throw new UmzugAbbruch([`In der Quelle sind Vorgänge nicht fertig: ${kernText} — erst die volle Instanz starten (sie nimmt offene Vorgänge wieder auf), dann neu.`]);

  // ── Teilen (rein) ──
  const teil = allesTeilen(alle, { zielPepper, quellPepper: pepperAus(env, ''), zielFormat });
  const verloren = teil.bestaende.filter(b => b.zahl.verloren > 0);
  if (verloren.length) throw new UmzugAbbruch([`Teilregel verliert Einträge (Fehler im Werkzeug, nichts geschrieben): ${verloren.map(b => `${b.name} (${b.zahl.verloren})`).join(', ')}`], 1);
  const privat = teil.bestaende.filter((b): b is BestandErgebnis & { teilung: { privat: unknown } } => b.teilung.privat !== undefined);
  for (const b of teil.bestaende) for (const h of b.teilung.hinweise ?? []) hinweise.push(`${b.name}: ${h}`);
  if (teil.kalenderNachGoogle.length) hinweise.push(`${teil.kalenderNachGoogle.length} iCloud-Termin(e) tragen Business-Bezüge (CRM, Mandat, Deal) — vor dem Umzug nach Google ziehen (Kennungen im Bericht).`);
  const unbekannt = teil.bestaende.filter(b => b.einteilung.klasse === 'unbekannt').map(b => b.name);
  if (unbekannt.length) hinweise.push(`${unbekannt.length} Bestand/Bestände ohne Regel bleiben im Business: ${unbekannt.join(', ')}.`);

  // ── Dateien: Ablage-Einträge der privaten Seite + private Bild-Ordner ──
  const dateien: Datei[] = [];
  const dz = { ablage: 0, bilder: 0, fehlen: 0, bytes: 0 };
  const dateiPlanen = async (ordner: string, id: string, quellPfad: string, zielPfad: string, zielAad: [string, string]) => {
    let roh: Buffer;
    try { roh = await fs.readFile(quellPfad); } catch (e) { if ((e as NodeJS.ErrnoException)?.code === 'ENOENT') { dz.fehlen++; return false; } unlesbar.push(`${ordner}/${id}: nicht lesbar`); return false; }
    let klar: Buffer;
    try { klar = binLesen(roh, ring, ordner, id); } catch (e) { unlesbar.push(`${ordner}/${id}: ${e instanceof Error ? e.message.slice(0, 120) : 'nicht lesbar'}`); return false; }
    dateien.push({ ordner, id, quelle: quellPfad, zielPfad, zielAad, sha: sha(klar), groesse: klar.length });
    dz.bytes += klar.length;
    return true;
  };
  for (const b of privat.filter(x => /^(crm|aufgaben)-dateien--/.test(x.name))) {
    const h = b.name.slice(b.name.indexOf('--') + 2);
    const eintraege = istObj(b.teilung.privat) ? liste(b.teilung.privat.eintraege) : [];
    for (const e of eintraege) {
      const id = String(e.id ?? '');
      if (!e.datei || !DATEI_ID.test(id)) continue;
      if (dateien.some(d => d.ordner === h && d.id === id)) continue;
      if (await dateiPlanen(h, id, path.join(quelle, 'dateien', h, `${id}.bin`), path.join('dateien', h, `${id}.bin`), [h, id])) dz.ablage++;
    }
  }
  for (const ordner of PRIVAT_BILDER) {
    for (const name of (await fs.readdir(path.join(quelle, ordner)).catch(() => [] as string[])).filter(n => BILD_NAME.test(n))) {
      if (await dateiPlanen(ordner, name, path.join(quelle, ordner, name), path.join(ordner, name), [ordner, name])) dz.bilder++;
    }
  }
  if (unlesbar.length) throw new UmzugAbbruch([`Nicht lesbar — es wird NICHTS geschrieben: ${unlesbar.join(' · ')}`]);
  if (dz.fehlen) hinweise.push(`${dz.fehlen} Ablage-Eintrag/Einträge ohne Datei in der Quelle — die Einträge kommen trotzdem mit.`);

  const bericht: PrivatUmzugBericht = {
    version: 1, probelauf: !opt.ausfuehren, am: jetzt.toISOString(), quelle: path.basename(quelle), ziel: path.basename(ziel),
    format: zielFormat, zielVerschluesselt: !!zRing.aktiv, zielPepper: zielPepper ? 'gesetzt' : 'fehlt',
    bestaende: teil.bestaende.map(b => ({
      name: b.name, klasse: b.einteilung.klasse, ...b.zahl,
      ...(b.teilung.zahlen && Object.keys(b.teilung.zahlen).length ? { zahlen: b.teilung.zahlen } : {}),
      ...(b.teilung.hinweise?.length ? { hinweise: b.teilung.hinweise } : {}),
    })),
    kontext: teil.kontext,
    kalenderNachGoogle: teil.kalenderNachGoogle,
    dateien: dz,
    businessBereinigen: opt.businessBereinigen
      ? teil.bestaende.map(b => ({ name: b.name, entfernt: Math.max(0, b.zahl.vorher - b.zahl.business) })).filter(x => x.entfernt > 0)
      : null,
    hinweise,
    geschrieben: null,
  };
  if (opt.businessBereinigen) hinweise.push('Business bereinigen: nur gezählt — in der vollen Instanz wurde nichts entfernt.');
  if (!opt.ausfuehren) return bericht;

  // ════ Ausführen (nur den Privat-Teil, nur ins leere Ziel) ════
  if (!(await leer(ziel))) throw new UmzugAbbruch([`--ziel ${ziel} ist inzwischen nicht mehr leer.`]);
  await fs.mkdir(ziel, { recursive: true, mode: 0o700 });
  const start = new Date().toISOString();
  await schreiberSetzen(ziel, 'privat-umzug');
  const herz = setInterval(() => { void schreiberHerz(ziel, start, 'privat-umzug').catch(() => {}); }, 30_000);
  herz.unref?.();
  const aktiv = zRing.aktiv!;
  const g = { bestaende: 0, dateien: 0, bytes: 0 };
  try {
    const texte = new Map(privat.map(b => [b.name, JSON.stringify(b.teilung.privat)]));
    for (const [name, t] of texte) {
      await atomarSchreiben(path.join(ziel, `${name}.json`), huelleImModus(t, aktiv, name, zEnv));
      g.bestaende++;
    }
    for (const d of dateien) {
      const klar = binLesen(await fs.readFile(d.quelle), ring, d.ordner, d.id);
      if (sha(klar) !== d.sha) throw new Error(`${d.ordner}/${d.id}: hat sich seit dem Lesen geändert`);
      await fs.mkdir(path.dirname(path.join(ziel, d.zielPfad)), { recursive: true, mode: 0o700 });
      await atomarSchreiben(path.join(ziel, d.zielPfad), binImModus(klar, aktiv, d.zielAad[0], d.zielAad[1], zEnv));
      g.dateien++; g.bytes += klar.length;
    }
    // ── Zurücklesen mit dem Ziel-Schlüssel und vergleichen ──
    const abweichend: string[] = [];
    for (const [name, t] of texte) {
      try { if (textOeffnen(await fs.readFile(path.join(ziel, `${name}.json`), 'utf8'), name, zRing, zEnv) !== t) abweichend.push(name); }
      catch { abweichend.push(name); }
    }
    for (const d of dateien) {
      try { if (sha(binLesen(await fs.readFile(path.join(ziel, d.zielPfad)), zRing, d.zielAad[0], d.zielAad[1])) !== d.sha) abweichend.push(d.zielPfad); }
      catch { abweichend.push(d.zielPfad); }
    }
    if (abweichend.length) throw new Error(`Zurückgelesen weicht ab: ${abweichend.slice(0, 10).join(', ')}`);
    bericht.geschrieben = { ...g, geprueft: texte.size + dateien.length };
    await fs.mkdir(path.join(ziel, 'system'), { recursive: true, mode: 0o700 });
    await atomarSchreiben(path.join(ziel, BERICHT_DATEI), `${JSON.stringify(bericht, null, 2)}\n`);
  } catch (e) {
    throw new UmzugAbbruch([`Abgebrochen beim Schreiben: ${e instanceof Error ? e.message.slice(0, 300) : String(e)}. Der Ziel-Ordner ist unvollständig (kein ${BERICHT_DATEI}) — leeren und neu laufen lassen; die Quelle ist unberührt.`], 1);
  } finally {
    clearInterval(herz);
    schreiberEntfernenSync(ziel);
  }
  return bericht;
}
