// ─── Privat-Vault: Lesen, Suchen, Anlegen, Anhängen auf der Platte (24.12., PLAN_2412_REHA_VAULT.md › Block A) ─────────────────────
// Regeln rein in lib/brain/privat-vault.ts, Ziel `privatVaultZiel` in lib/brain/vault-ziel.ts. Hier nur die Platte:
//   · Eine Person sieht NUR `<wurzel>/<speicher>/` und `<wurzel>/Gemeinsam/` — sonst nichts (nie der Ordner einer anderen Person).
//   · Keine Symlinks: weder die Wurzel-Ordner noch ein Teil des Pfads noch die Datei; realpath muss unter der Wurzel bleiben.
//   · Suche = einfache Dateisuche je Aufruf — es gibt bewusst KEINEN Index; der Business-Index (lib/brain/index.ts) liest nur `MAKE_VAULT_DIR`,
//     und `privatVaultZiel` lehnt jede Überschneidung mit ihm ab.
//   · Schreiben nur atomar (`atomarSchreiben`), nie überschreiben: Anlegen über einen festen Link (`link` scheitert, wenn es die Datei schon gibt),
//     Anhängen nur ans Ende, je Datei nacheinander. Nie löschen — außer beim Löschen des Kontos (Art. 17, `privatVaultLoeschen`, nur der eigene Ordner).
//   · Gesundheit (Ordner `Gesundheit/` oder Stichwort im Text): lesen/schreiben nur, wenn der Aufrufer es freigibt (`gesundheitFrei`) bzw. die
//     Einwilligung vorliegt — sonst nur gezählt.
// Kein Agenten-/Hintergrundlauf ruft diese Datei (die Manni-Werkzeuge in lib/manni/privat-vault-werkzeuge.ts sperren das vorher).

import { promises as fs, type Dirent } from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { atomarSchreiben, ordnerSync } from '@/lib/store/atomar.mjs';
import { privatVaultZiel } from './vault-ziel';
import {
  PRIVAT_GEMEINSAM, PRIVAT_GRENZEN, angehaengt, istGesundheitNotiz, istGesundheitSegment, neuerKopf, privatOrdnerName, privatPfadPruefen,
  privatTextPruefen, textGesundheit, type PrivatOrt,
} from './privat-vault';

export type PrivatFehlerKlasse = 'eingabe' | 'rechte' | 'sperre' | 'nicht_gefunden' | 'konflikt' | 'grenze' | 'intern';
export type PrivatFehler = { ok: false; klasse: PrivatFehlerKlasse; fehler: string };
const fehler = (klasse: PrivatFehlerKlasse, f: string): PrivatFehler => ({ ok: false, klasse, fehler: f });

interface Orte { wurzel: string; eigen: string; gemeinsam: string }

const istFehlt = (e: unknown) => (e as NodeJS.ErrnoException)?.code === 'ENOENT';
const unter = (p: string, ort: string) => p === ort || p.startsWith(ort + path.sep);

/** Die beiden Ordner der Person — oder warum nicht. Legt sie bei `anlegen` an (0700). Wurzel und Ordner dürfen keine Symlinks sein. */
async function orteFuer(person: string, anlegen: boolean): Promise<Orte | PrivatFehler> {
  const z = privatVaultZiel();
  if (!z.ok) return fehler('sperre', z.grund);
  const name = privatOrdnerName(person);
  if (!name) return fehler('rechte', 'Für dieses Konto gibt es keinen privaten Ordner.');
  let wurzel: string;
  try {
    const st = await fs.lstat(z.pfad);
    if (st.isSymbolicLink() || !st.isDirectory()) return fehler('sperre', 'Der private Bereich ist kein normaler Ordner — nichts gelesen oder geschrieben.');
    wurzel = await fs.realpath(z.pfad);
  } catch (e) {
    if (!istFehlt(e) || !anlegen) return fehler('sperre', istFehlt(e) ? 'Der private Bereich ist noch leer.' : 'Der private Bereich ist nicht lesbar.');
    await fs.mkdir(z.pfad, { recursive: true, mode: 0o700 });
    wurzel = await fs.realpath(z.pfad);
  }
  const eigen = path.join(wurzel, name);
  const gemeinsam = path.join(wurzel, PRIVAT_GEMEINSAM);
  for (const o of [eigen, gemeinsam]) {
    try {
      const st = await fs.lstat(o);
      if (st.isSymbolicLink() || !st.isDirectory()) return fehler('sperre', 'Ein Ordner im privaten Bereich ist kein normaler Ordner (Verknüpfung?) — abgelehnt.');
    } catch (e) {
      if (!istFehlt(e)) return fehler('intern', 'Der private Bereich ist nicht lesbar.');
      if (anlegen) await fs.mkdir(o, { mode: 0o700 }).catch(err => { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; });
    }
  }
  return { wurzel, eigen, gemeinsam };
}

/**
 * Absoluter Pfad einer geprüften Notiz — jeder vorhandene Teil wird mit lstat geprüft (kein Symlink, Ordner bzw. normale Datei), fehlende Ordner
 * nur bei `ordnerAnlegen`. `datei`: 'da' (muss existieren) · 'neu' (darf nicht existieren) · 'egal'.
 */
async function sichererPfad(o: Orte, ort: PrivatOrt, opt: { ordnerAnlegen?: boolean; datei: 'da' | 'neu' | 'egal' }): Promise<{ ok: true; pfad: string; da: boolean } | PrivatFehler> {
  let akt = ort.wurzel === 'gemeinsam' ? o.gemeinsam : o.eigen;
  const basis = akt;
  const b = await fs.lstat(basis).catch(e => (istFehlt(e) ? null : Promise.reject(e)));
  if (!b) {
    if (!opt.ordnerAnlegen) return fehler('nicht_gefunden', `Keine Notiz unter „${ort.anzeige}“.`);
    await fs.mkdir(basis, { mode: 0o700 }).catch(err => { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; });
  } else if (b.isSymbolicLink() || !b.isDirectory()) return fehler('rechte', 'Der eigene Ordner ist kein normaler Ordner (Verknüpfung?) — abgelehnt.');
  const ordner = ort.teile.slice(0, -1);
  for (const t of ordner) {
    akt = path.join(akt, t);
    try {
      const st = await fs.lstat(akt);
      if (st.isSymbolicLink()) return fehler('rechte', 'Der Pfad führt über eine Verknüpfung — im privaten Bereich nicht erlaubt.');
      if (!st.isDirectory()) return fehler('eingabe', `„${t}“ ist kein Ordner.`);
    } catch (e) {
      if (!istFehlt(e)) return fehler('intern', 'Der Pfad ist nicht lesbar.');
      if (!opt.ordnerAnlegen) return fehler('nicht_gefunden', `Keine Notiz unter „${ort.anzeige}“.`);
      await fs.mkdir(akt, { mode: 0o700 }).catch(err => { if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err; });
    }
  }
  // Doppelt hält besser: der echte Ordner liegt unter der Basis.
  const echt = await fs.realpath(akt).catch(() => null);
  if (!echt || !unter(echt, basis)) return fehler('rechte', 'Der Pfad liegt außerhalb des eigenen Bereichs.');
  const pfad = path.join(akt, ort.teile[ort.teile.length - 1]);
  let da = false;
  try {
    const st = await fs.lstat(pfad);
    if (st.isSymbolicLink()) return fehler('rechte', 'Die Notiz ist eine Verknüpfung — im privaten Bereich nicht erlaubt.');
    if (!st.isFile()) return fehler('eingabe', 'Das ist keine Notiz.');
    da = true;
  } catch (e) { if (!istFehlt(e)) return fehler('intern', 'Die Notiz ist nicht lesbar.'); }
  if (opt.datei === 'da' && !da) return fehler('nicht_gefunden', `Keine Notiz unter „${ort.anzeige}“.`);
  if (opt.datei === 'neu' && da) return fehler('konflikt', `Unter „${ort.anzeige}“ gibt es schon eine Notiz — nichts überschrieben. Zum Ergänzen: anhängen.`);
  return { ok: true, pfad, da };
}

const kopf = (person: string, relPfad: unknown) => {
  const ort = privatPfadPruefen(relPfad, person);
  return ort.ok ? ort : fehler('eingabe', ort.fehler);
};

// ── Lesen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface PrivatNotiz { anzeige: string; titel: string; text: string; gekuerzt: boolean; zeichen: number; geaendert: string }
const titelAus = (anzeige: string, text: string) => /^#\s+(.+)$/m.exec(text)?.[1]?.trim().slice(0, 200) || path.basename(anzeige, '.md');
const ohneKopf = (t: string) => t.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');

/**
 * 24.12. (Sicherheitsprüfung): Gesundheitsnotizen unter `Gemeinsam/` haben keinen Verfasser — die Einwilligung (b)/(c) der ANDEREN Person lässt sich
 * nicht prüfen. Deshalb gehen sie nie an Manni (auch nicht mit der eigenen Einwilligung), und Manni schreibt keine dorthin.
 */
export const GEMEINSAM_GESUNDHEIT = 'Gesundheitsnotizen unter „Gemeinsam/“ gehen nie an Manni — sie gehören euch beiden. Lege sie in deinem eigenen Ordner ab.';

/** EINE Notiz lesen (eigener Ordner oder Gemeinsam). Gesundheitsbezug nur mit `gesundheitFrei`. */
export async function privatNotizLesen(person: string, relPfad: unknown, opt: { gesundheitFrei: boolean; maxZeichen?: number }): Promise<{ ok: true; notiz: PrivatNotiz } | PrivatFehler> {
  const ort = kopf(person, relPfad);
  if (!ort.ok) return ort;
  if (ort.gesundheit && ort.wurzel === 'gemeinsam') return fehler('sperre', GEMEINSAM_GESUNDHEIT);
  if (ort.gesundheit && !opt.gesundheitFrei) return fehler('sperre', 'Diese Notiz liegt unter Gesundheit — sie geht nur mit der Einwilligung „An die KI geben“ an Manni.');
  const o = await orteFuer(person, false);
  if ('ok' in o) return o;
  const p = await sichererPfad(o, ort, { datei: 'da' });
  if (!p.ok) return p;
  const st = await fs.stat(p.pfad);
  if (st.size > PRIVAT_GRENZEN.datei) return fehler('grenze', 'Diese Notiz ist zu groß für Manni — bitte in Obsidian öffnen.');
  const text = await fs.readFile(p.pfad, 'utf8');
  if (ort.wurzel === 'gemeinsam' && textGesundheit(text)) return fehler('sperre', GEMEINSAM_GESUNDHEIT);
  if (!opt.gesundheitFrei && textGesundheit(text)) return fehler('sperre', 'Diese Notiz trägt das Stichwort Gesundheit — sie geht nur mit der Einwilligung „An die KI geben“ an Manni.');
  const max = opt.maxZeichen ?? PRIVAT_GRENZEN.lesen;
  const rumpf = ohneKopf(text);
  return { ok: true, notiz: { anzeige: ort.anzeige, titel: titelAus(ort.anzeige, rumpf), text: rumpf.slice(0, max), gekuerzt: rumpf.length > max, zeichen: rumpf.length, geaendert: st.mtime.toISOString() } };
}

interface Datei { abs: string; anzeige: string; gemeinsam: boolean; gesundheitOrdner: boolean; groesse: number; geaendert: number }

/** Alle `.md` unter den beiden Ordnern (ohne Symlinks, versteckte Teile, `.obsidian`) — höchstens `PRIVAT_GRENZEN.dateien`. */
async function dateienFuer(o: Orte): Promise<{ dateien: Datei[]; mehr: number }> {
  const dateien: Datei[] = [];
  let mehr = 0;
  const lauf = async (abs: string, anzeige: string, tiefe: number, gesundheit: boolean, gemeinsam: boolean) => {
    let eintraege: Dirent[];
    try { eintraege = await fs.readdir(abs, { withFileTypes: true }); } catch { return; }
    for (const e of eintraege.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.name.startsWith('.') || e.isSymbolicLink()) continue;
      const a = path.join(abs, e.name);
      const n = e.name.normalize('NFC');
      const anz = anzeige ? `${anzeige}/${n}` : n;
      if (e.isDirectory()) { if (tiefe < PRIVAT_GRENZEN.tiefe) await lauf(a, anz, tiefe + 1, gesundheit || istGesundheitSegment(n), gemeinsam); continue; }
      if (!e.isFile() || !n.endsWith('.md')) continue;
      if (dateien.length >= PRIVAT_GRENZEN.dateien) { mehr++; continue; }
      const st = await fs.lstat(a).catch(() => null);
      if (!st || !st.isFile()) continue;
      dateien.push({ abs: a, anzeige: anz, gemeinsam, gesundheitOrdner: gesundheit, groesse: st.size, geaendert: st.mtimeMs });
    }
  };
  await lauf(o.eigen, '', 1, false, false);
  await lauf(o.gemeinsam, PRIVAT_GEMEINSAM, 1, false, true);
  return { dateien, mehr };
}

export interface PrivatTreffer { anzeige: string; titel: string; ausschnitt: string; geaendert: string }
export interface PrivatSuche { treffer: PrivatTreffer[]; durchsucht: number; gesperrt: number; zuGross: number; nichtDurchsucht: number }

const woerter = (frage: string) => frage.normalize('NFC').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 2).slice(0, 12);

/**
 * Suchen (Frage) bzw. neueste zeigen (ohne Frage) — einfache Dateisuche, kein Index. Gesundheitsnotizen ohne `gesundheitFrei` werden nur gezählt
 * (`gesperrt`), nie gelesen-und-gezeigt.
 */
export async function privatNotizenSuchen(person: string, frage: string | null, opt: { gesundheitFrei: boolean }): Promise<{ ok: true; suche: PrivatSuche } | PrivatFehler> {
  if (frage && frage.length > PRIVAT_GRENZEN.frage) return fehler('eingabe', `Suchfrage zu lang (höchstens ${PRIVAT_GRENZEN.frage} Zeichen).`);
  const o = await orteFuer(person, false);
  if ('ok' in o) return o.klasse === 'sperre' && o.fehler.includes('leer') ? { ok: true, suche: { treffer: [], durchsucht: 0, gesperrt: 0, zuGross: 0, nichtDurchsucht: 0 } } : o;
  const { dateien, mehr } = await dateienFuer(o);
  const w = frage ? woerter(frage) : [];
  let gesperrt = 0, zuGross = 0;
  const kandidaten: (PrivatTreffer & { rang: number; zeit: number })[] = [];
  for (const d of dateien) {
    if (d.gesundheitOrdner && (d.gemeinsam || !opt.gesundheitFrei)) { gesperrt++; continue; }
    if (d.groesse > PRIVAT_GRENZEN.datei) { zuGross++; continue; }
    const text = await fs.readFile(d.abs, 'utf8').catch(() => null);
    if (text === null) continue;
    if ((d.gemeinsam || !opt.gesundheitFrei) && textGesundheit(text)) { gesperrt++; continue; }
    const rumpf = ohneKopf(text);
    const titel = titelAus(d.anzeige, rumpf);
    let rang = 1;
    let ausschnitt = rumpf.replace(/\s+/g, ' ').trim().slice(0, 240);
    if (w.length) {
      const name = `${d.anzeige} ${titel}`.toLowerCase();
      const klein = rumpf.normalize('NFC').toLowerCase();
      rang = 0;
      let erste = -1;
      for (const x of w) {
        if (name.includes(x)) rang += 3;
        let i = klein.indexOf(x), n = 0;
        if (i >= 0 && (erste < 0 || i < erste)) erste = i;
        while (i >= 0 && n < 20) { n++; i = klein.indexOf(x, i + x.length); }
        rang += n;
      }
      if (!rang) continue;
      if (erste >= 0) ausschnitt = rumpf.slice(Math.max(0, erste - 80), erste + 200).replace(/\s+/g, ' ').trim();
    }
    kandidaten.push({ anzeige: d.anzeige, titel, ausschnitt, geaendert: new Date(d.geaendert).toISOString(), rang, zeit: d.geaendert });
  }
  kandidaten.sort((a, b) => b.rang - a.rang || b.zeit - a.zeit);
  const n = w.length ? PRIVAT_GRENZEN.treffer : PRIVAT_GRENZEN.liste;
  return {
    ok: true,
    suche: { treffer: kandidaten.slice(0, n).map(({ rang: _r, zeit: _z, ...t }) => t), durchsucht: dateien.length, gesperrt, zuGross, nichtDurchsucht: mehr },
  };
}

// ── Rückschau (24.12.): „Heute vor einem Jahr / vor 3 Monaten / vor einem Monat“ ────────────────────────────────────
/** Abstände der Rückschau in Tagen mit ihrem Wort — ±3 Tage Fenster. Gelesen werden nur Zeilen bzw. Notizen MIT Datum der Person. */
export const RUECKSCHAU = [{ tage: 365, wort: 'vor einem Jahr' }, { tage: 91, wort: 'vor drei Monaten' }, { tage: 30, wort: 'vor einem Monat' }] as const;
export interface PrivatRueckblick { wann: string; tag: string; anzeige: string; ausschnitt: string }

const tagMinus = (heute: string, n: number) => { const d = new Date(`${heute}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/** Rein: Daten (JJJJ-MM-TT) in einem Text mit der Zeile, in der sie stehen — Tagebuch-Zeilen „- **2026-…**“, `angelegt:` im Kopf, Überschriften. */
export function datierteZeilen(text: string): { tag: string; zeile: string }[] {
  const out: { tag: string; zeile: string }[] = [];
  for (const z of text.split('\n')) {
    const m = z.match(/\b(20\d\d-[01]\d-[0-3]\d)\b/);
    if (m) out.push({ tag: m[1], zeile: z.replace(/[*#>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 240) });
  }
  return out;
}

export async function privatRueckschau(person: string, heute: string, opt: { gesundheitFrei: boolean }): Promise<{ ok: true; rueckblick: PrivatRueckblick[]; gesperrt: number; weitere: number } | PrivatFehler> {
  const o = await orteFuer(person, false);
  if ('ok' in o) return o.klasse === 'sperre' && o.fehler.includes('leer') ? { ok: true, rueckblick: [], gesperrt: 0, weitere: 0 } : o;
  const fenster = RUECKSCHAU.map(r => ({ ...r, von: tagMinus(heute, r.tage + 3), bis: tagMinus(heute, r.tage - 3) }));
  const { dateien } = await dateienFuer(o);
  const out: PrivatRueckblick[] = [];
  let gesperrt = 0;
  for (const d of dateien) {
    if (d.gesundheitOrdner && (d.gemeinsam || !opt.gesundheitFrei)) { gesperrt++; continue; }
    if (d.groesse > PRIVAT_GRENZEN.datei) continue;
    const text = await fs.readFile(d.abs, 'utf8').catch(() => null);
    if (text === null) continue;
    if ((d.gemeinsam || !opt.gesundheitFrei) && textGesundheit(text)) { gesperrt++; continue; }
    for (const { tag, zeile } of datierteZeilen(text)) {
      const f = fenster.find(w => tag >= w.von && tag <= w.bis);
      if (f && zeile && !zeile.startsWith('angelegt:')) out.push({ wann: f.wort, tag, anzeige: d.anzeige, ausschnitt: zeile });
    }
  }
  out.sort((a, b) => a.tag.localeCompare(b.tag));
  // Anzeige-Grenze (kein Bestand): der Rest wird gezählt, nie still weggelassen.
  return { ok: true, rueckblick: out.slice(0, PRIVAT_GRENZEN.treffer), gesperrt, weitere: Math.max(0, out.length - PRIVAT_GRENZEN.treffer) };
}

// ── Schreiben ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

const ketten = new Map<string, Promise<unknown>>();
/** Je Datei nacheinander (im Prozess) — Anhängen liest und schreibt, zwei gleichzeitige dürfen sich nicht verlieren. */
function nacheinander<T>(schluessel: string, fn: () => Promise<T>): Promise<T> {
  const vorher = ketten.get(schluessel) ?? Promise.resolve();
  const lauf = vorher.catch(() => undefined).then(fn);
  ketten.set(schluessel, lauf);
  void lauf.finally(() => { if (ketten.get(schluessel) === lauf) ketten.delete(schluessel); }).catch(() => undefined);
  return lauf;
}

export type PrivatSchreibErgebnis = { ok: true; anzeige: string; art: 'angelegt' | 'angehaengt'; gesundheit: boolean } | PrivatFehler;
export interface PrivatSchreibOpt {
  /**
   * Welche Einwilligung ein Gesundheitsbezug braucht: `ki` (Vorgabe — Manni/KI im Spiel: (b) „An die KI geben“) oder `verarbeiten` ((a), nur Ablage
   * ohne Modell). `frei` = der Aufrufer hat die Einwilligung schon geprüft.
   */
  gesundheit?: 'ki' | 'verarbeiten' | 'frei';
  /** Heute (Berliner Tag) für den Kopf — Vorgabe localDay(). */
  heute?: string;
}

async function gesundheitErlaubt(person: string, art: PrivatSchreibOpt['gesundheit'] = 'ki'): Promise<boolean> {
  if (art === 'frei') return true;
  const m = await import('@/lib/datenschutz/gesundheit-einwilligung');
  return art === 'verarbeiten' ? m.gesundheitVerarbeitungErlaubt(person) : m.gesundheitAnKi(person);
}
const OHNE_GESUNDHEIT = 'Nicht geschrieben: Notizen unter Gesundheit gehen nur mit deiner Einwilligung (Einstellungen › Datenschutz › Gesundheit).';

/** Prüft, was ein Anlegen bzw. Anhängen tun würde — ohne zu schreiben (für die Karte). Liefert bei Anhängen den bisherigen Text. */
export async function privatSchreibenPruefen(person: string, relPfad: unknown, art: 'anlegen' | 'anhaengen', text: unknown, opt: PrivatSchreibOpt = {}):
  Promise<{ ok: true; ort: PrivatOrt; text: string; vorher: string } | PrivatFehler> {
  const ort = kopf(person, relPfad);
  if (!ort.ok) return ort;
  const t = privatTextPruefen(text);
  if (!t.ok) return fehler(t.fehler.startsWith('Text zu lang') ? 'grenze' : 'eingabe', t.fehler);
  const o = await orteFuer(person, false);
  // Ordner, die noch fehlen, sind beim Anlegen kein Fehler — nur ein fehlender/kaputter Vault.
  if ('ok' in o && !(art === 'anlegen' && o.fehler.includes('leer'))) return o;
  let vorher = '';
  if (!('ok' in o)) {
    const p = await sichererPfad(o, ort, { datei: art === 'anlegen' ? 'neu' : 'da' }).catch(() => fehler('intern', 'Der Pfad ist nicht lesbar.'));
    if (!p.ok && !(art === 'anlegen' && p.klasse === 'nicht_gefunden')) return p;
    if (p.ok && art === 'anhaengen') {
      const st = await fs.stat(p.pfad);
      if (st.size > PRIVAT_GRENZEN.datei) return fehler('grenze', 'Die Notiz ist zu groß zum Ergänzen — bitte in Obsidian.');
      vorher = await fs.readFile(p.pfad, 'utf8');
    }
  } else if (art === 'anhaengen') return fehler('nicht_gefunden', `Keine Notiz unter „${ort.anzeige}“.`);
  const gesundheitBezug = istGesundheitNotiz(ort, `${vorher}\n${t.text}`);
  if (gesundheitBezug && ort.wurzel === 'gemeinsam' && (opt.gesundheit ?? 'ki') === 'ki') return fehler('sperre', GEMEINSAM_GESUNDHEIT);
  if (gesundheitBezug && !(await gesundheitErlaubt(person, opt.gesundheit))) return fehler('sperre', OHNE_GESUNDHEIT);
  if (Buffer.byteLength(art === 'anhaengen' ? angehaengt(vorher, t.text) : t.text, 'utf8') > PRIVAT_GRENZEN.datei) return fehler('grenze', 'Die Notiz würde zu groß — bitte eine neue Notiz anlegen.');
  return { ok: true, ort, text: t.text, vorher };
}

/** Neue private Notiz anlegen — nie überschreiben (gibt es sie schon → `konflikt`). Ordner entstehen bei Bedarf. */
export async function privatNotizAnlegen(person: string, relPfad: string, text: string, opt: PrivatSchreibOpt = {}): Promise<PrivatSchreibErgebnis> {
  const pr = await privatSchreibenPruefen(person, relPfad, 'anlegen', text, opt);
  if (!pr.ok) return pr;
  const o = await orteFuer(person, true);
  if ('ok' in o) return o;
  return nacheinander(path.join(o.wurzel, pr.ort.wurzel, ...pr.ort.teile), async () => {
    const p = await sichererPfad(o, pr.ort, { ordnerAnlegen: true, datei: 'neu' });
    if (!p.ok) return p;
    const heute = opt.heute ?? (await import('@/lib/zeit')).localDay();
    const inhalt = `${neuerKopf(person, pr.ort.wurzel, heute)}${pr.text}\n`;
    // Atomar in eine eigene Datei, dann fest verlinken: `link` scheitert, wenn der Name inzwischen vergeben ist — so wird nie überschrieben.
    const neu = `${p.pfad}.${randomBytes(6).toString('hex')}.neu`;
    await atomarSchreiben(neu, inhalt);
    try { await fs.link(neu, p.pfad); }
    catch (e) {
      await fs.unlink(neu).catch(() => undefined);
      if ((e as NodeJS.ErrnoException).code === 'EEXIST') return fehler('konflikt', `Unter „${pr.ort.anzeige}“ gibt es schon eine Notiz — nichts überschrieben.`);
      throw e;
    }
    await fs.unlink(neu).catch(() => undefined);
    await ordnerSync(path.dirname(p.pfad));
    return { ok: true, anzeige: pr.ort.anzeige, art: 'angelegt', gesundheit: istGesundheitNotiz(pr.ort, pr.text) } as const;
  });
}

/** An eine vorhandene EIGENE bzw. gemeinsame Notiz anhängen — nur ans Ende, der bisherige Text bleibt Byte für Byte. */
export async function privatNotizAnhaengen(person: string, relPfad: string, text: string, opt: PrivatSchreibOpt = {}): Promise<PrivatSchreibErgebnis> {
  const pr = await privatSchreibenPruefen(person, relPfad, 'anhaengen', text, opt);
  if (!pr.ok) return pr;
  const o = await orteFuer(person, false);
  if ('ok' in o) return o;
  return nacheinander(path.join(o.wurzel, pr.ort.wurzel, ...pr.ort.teile), async () => {
    const p = await sichererPfad(o, pr.ort, { datei: 'da' });
    if (!p.ok) return p;
    const alt = await fs.readFile(p.pfad, 'utf8');
    const neu = angehaengt(alt, pr.text);
    if (Buffer.byteLength(neu, 'utf8') > PRIVAT_GRENZEN.datei) return fehler('grenze', 'Die Notiz würde zu groß — bitte eine neue Notiz anlegen.');
    if (istGesundheitNotiz(pr.ort, neu) && !(await gesundheitErlaubt(person, opt.gesundheit))) return fehler('sperre', OHNE_GESUNDHEIT);
    await atomarSchreiben(p.pfad, neu);
    return { ok: true, anzeige: pr.ort.anzeige, art: 'angehaengt', gesundheit: istGesundheitNotiz(pr.ort, neu) } as const;
  });
}

// ── Datenschutz: Art. 15/20 und Art. 17 ────────────────────────────────────────────────────────────────────────────────────

export interface PrivatVaultExport { notizen: { pfad: string; text: string }[]; nichtEnthalten: { pfad: string; grund: string }[] }

/**
 * Art. 15/20: die EIGENEN Notizen der Person (ganzer Text, auch Gesundheit — es sind ihre eigenen Angaben; geht an die Person, nie an ein Modell).
 * `Gemeinsam/` gehört dem Haushalt und steht nicht darin. Ohne Privat-Vault: null.
 */
export async function privatVaultExport(person: string): Promise<PrivatVaultExport | null> {
  const z = privatVaultZiel();
  if (!z.ok || !privatOrdnerName(person)) return null;
  const o = await orteFuer(person, false);
  if ('ok' in o) return null;
  const { dateien } = await dateienFuer({ ...o, gemeinsam: path.join(o.wurzel, '.nie-da') });
  const out: PrivatVaultExport = { notizen: [], nichtEnthalten: [] };
  for (const d of dateien) {
    out.notizen.push({ pfad: d.anzeige, text: await fs.readFile(d.abs, 'utf8') });
  }
  return out.notizen.length || out.nichtEnthalten.length ? out : null;
}

/** Art. 17 (Konto löschen): den EIGENEN Ordner entfernen — `Gemeinsam/` bleibt. Nie über einen Symlink, nie außerhalb der Wurzel. */
export async function privatVaultLoeschen(person: string): Promise<'entfernt' | 'keine'> {
  const z = privatVaultZiel();
  if (!z.ok || !privatOrdnerName(person)) return 'keine';
  const o = await orteFuer(person, false);
  if ('ok' in o) return 'keine';
  const st = await fs.lstat(o.eigen).catch(() => null);
  if (!st || st.isSymbolicLink() || !st.isDirectory()) return 'keine';
  if (path.dirname(o.eigen) !== o.wurzel) return 'keine';
  await fs.rm(o.eigen, { recursive: true, force: false });
  await ordnerSync(o.wurzel);
  return 'entfernt';
}
