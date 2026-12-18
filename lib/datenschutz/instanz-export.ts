// ─── Instanz-Export bei Vertragsende (05.10., Paket „Betroffenenrechte v2“; AVV § 11 Rückgabe) ─────────────────────────────
// Der Inhaber bekommt ALLES, was die Instanz hält, entschlüsselt in EINER JSON-Datei: jeden Bestand (`<daten>/*.json` über loadJson —
// also entschlüsselt mit dem Schlüsselring), die Dateiablage (`<daten>/dateien/<haushalt>/<id>.bin`, Base64) und die Bilder-Ordner
// (`BILD_ORDNER`, Base64). Geschrieben wird als Strom, Bestand für Bestand — der Server (1,9 GB) hält nie alles auf einmal.
// Nicht enthalten (mit Grund im Kopf der Datei): Tagessicherungen (`backup/`), Archiv-Kopien (`archiv/`), Grabsteine (nur Fingerabdrücke,
// liegen außerhalb), Schlüssel/Pepper (nie in einer Datei). Der Weg dorthin: nur Inhaber-Sitzung + Passwort/zweiter Faktor
// (app/api/datenschutz/instanz-export), Lese-Protokoll + Anmeldeprotokoll. Löschen danach: scripts/instanz-loeschen.mjs (nie automatisch).
// Medien (09.10., Nachzug Paket 5): die Kataloge (`medien--*`, `medien-privat--*`, `medien-uploads`) OHNE die Schlüssel je Medium; dazu unter
// `medien` die Liste der Objekte im Medienspeicher (Bucket bzw. Ordner) mit Abgleich gegen die Kataloge — die Dateien selbst (Videos bis 2 GB)
// nicht (lib/medien/export.ts).

import { promises as fs } from 'fs';
import path from 'path';
import { datenOrdner, loadJson } from '@/lib/store/local-db';
import { inhaltLaden } from '@/lib/dateien/ablage';
import { BILD_ORDNER, bildOeffnen, type BildOrdner } from '@/lib/store/bild-ablage';
import type { MedienKatalog } from '@/lib/medien/typen';
import { PERSON_BESTAENDE } from './konto-daten';

export const INSTANZ_EXPORT_HINWEIS = 'Vollständiger Export dieser MAKE-OS-Instanz (entschlüsselt). Enthält Personendaten — nur verschlüsselt aufbewahren bzw. übergeben und nach der Übergabe löschen.';
export const NICHT_IM_EXPORT = [
  { was: 'backup/ (Tagessicherungen je Bestand)', grund: 'Kopien derselben Bestände von den letzten 14 Tagen' },
  { was: 'archiv/ (Umzugs- und Aufräum-Kopien)', grund: 'Kopien älterer Stände; laufen nach ihrer Frist ab' },
  { was: 'Grabsteine', grund: 'nur Fingerabdrücke gelöschter Personen/Konten, außerhalb des Datenordners' },
  { was: 'Datenschlüssel, Pepper, Sitzungsgeheimnis', grund: 'nie in einer Datei — liegen beim Betreiber (Passwort-Manager)' },
  { was: 'Schlüssel je Medium (in medien--*, medien-privat--*, medien-uploads)', grund: 'nie in einer Datei — dort steht nur die Kennung des Datenschlüssels (`kid`)' },
  { was: 'Medien-Dateien (Fotos, Videos, Lizenz-Nachweise, Unterschriften)', grund: 'zu groß für eine Datei; verschlüsselt im Medienspeicher — Liste der Objekte unter „medien“, einzeln herunterladen in der App (Fotos & Videos) vor dem Löschen der Instanz' },
  { was: 'Zugangsdaten verbundener Dienste (Postfach-Passwörter, Google-/WHOOP-Token, Token der Social-Kanäle, iCloud-App-Passwort, OAuth-Zustände)', grund: 'nie in einer Datei — die neue Instanz verbindet die Dienste neu; im Export steht nur ein Vermerk „entfernt“' },
  { was: 'Passwort-Hashes, Salz, zweiter Faktor (Geheimnis, Wiederherstellungs-Hashes, gemerkte Geräte) und offene Einladungscodes der Konten', grund: 'Zugangsgeheimnisse — die Konten stehen ohne sie im Export (`zweiterFaktorAn` zeigt nur, ob einer eingerichtet war)' },
  { was: 'Offene Kopplungs- und Bestätigungscodes (Telegram, Manni auf WhatsApp)', grund: 'Zugangsgeheimnisse für 15 Minuten — eine Kopplung entsteht in der neuen Instanz neu' },
];

const MEDIEN_KATALOG = /^medien(-privat)?--[a-z0-9-]+$/;

/**
 * Zugangsdaten nie in die Datei (09.10., Befund der Medien-Prüfung): Der Export schrieb jeden Bestand entschlüsselt — auch die Token und
 * Passwörter verbundener Dienste und die Zugangsgeheimnisse der Konten. EINE Regel: die Bestände je Person mit `export: false`
 * (lib/datenschutz/konto-daten.ts `PERSON_BESTAENDE` — dieselbe Liste, die den Konto-Export schützt) und die globalen OAuth-Bestände.
 */
const OHNE_EXPORT_GLOBAL = new Set(['oauth-tokens', 'oauth-states', 'google-oauth-zustand', 'whoop-oauth-zustand',
  // Sicherheitsprüfung 30.10.: Anmelde-Zustände, die seit 20.10. dazukamen (PKCE-Verifier der weiteren Google-Konten, state der Social-Anmeldungen).
  'google-zusatz-zustand', 'social-linkedin-zustand', 'social-instagram-zustand']);
/**
 * Zugangs-Bestände, die NICHT je Person liegen (Sicherheitsprüfung 30.10.): `social-verbindungen--<haushalt>` trägt die Zugangstoken der
 * LinkedIn-/Instagram-Kanäle (`geheim`) — bis dahin stand er entschlüsselt im Export (PERSON_BESTAENDE kennt nur Bestände je Person).
 */
const OHNE_EXPORT_HAUSHALT = ['social-verbindungen'];
const OHNE_EXPORT_BASIS = [...PERSON_BESTAENDE.filter(b => b.export === false).map(b => b.basis), ...OHNE_EXPORT_HAUSHALT];
export function zugangsBestand(name: string): boolean {
  if (OHNE_EXPORT_GLOBAL.has(name)) return true;
  return OHNE_EXPORT_BASIS.some(b => name === b || name.startsWith(`${b}--`));
}
/** Konten ohne Zugangsgeheimnisse (rein): Hash, Salz, KDF, zweiter Faktor (+ Entwurf) weg, offene Einladungen ohne Code. */
export function kontenOhneGeheimnisse(inhalt: unknown): unknown {
  if (!inhalt || typeof inhalt !== 'object') return inhalt;
  const o = inhalt as { konten?: unknown; einladungen?: unknown } & Record<string, unknown>;
  const konten = Array.isArray(o.konten) ? o.konten.map(k => {
    if (!k || typeof k !== 'object') return k;
    const { hash: _h, salz: _s, kdf: _k, zweiterFaktor, zweiterFaktorEntwurf: _e, ...rest } = k as Record<string, unknown>;
    return { ...rest, zweiterFaktorAn: !!zweiterFaktor };
  }) : o.konten;
  const einladungen = Array.isArray(o.einladungen) ? o.einladungen.map(e => {
    if (!e || typeof e !== 'object') return e;
    const { code: _c, ...rest } = e as Record<string, unknown>;
    return rest;
  }) : o.einladungen;
  return { ...o, ...(o.konten !== undefined ? { konten } : {}), ...(o.einladungen !== undefined ? { einladungen } : {}) };
}

/**
 * Offene Codes nie in die Datei (Nahtstellen-Prüfung 09.10.): `telegram.codes` (Kopplungscode im Klartext) und `zoe-kanal--*.code`
 * (Fingerabdruck eines 6-Zeichen-Codes — ohne Pepper in Sekunden umkehrbar). Rein; andere Bestände kommen unverändert zurück.
 */
export function ohneOffeneCodes(name: string, inhalt: unknown): unknown {
  if (!inhalt || typeof inhalt !== 'object' || Array.isArray(inhalt)) return inhalt;
  if (name === 'telegram' && 'codes' in inhalt) return { ...(inhalt as Record<string, unknown>), codes: {} };
  if (/^zoe-kanal--[a-z0-9-]+$/.test(name) && 'code' in inhalt) { const { code: _c, ...rest } = inhalt as Record<string, unknown>; return rest; }
  return inhalt;
}

const NAME = /^[a-z0-9][a-z0-9._-]{0,120}$/i;

async function bestandsNamen(): Promise<string[]> {
  return (await fs.readdir(datenOrdner()).catch(() => [] as string[])).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).filter(n => NAME.test(n)).sort();
}

/** Was im Export stehen wird (für die Oberfläche und das Protokoll) — nur Zahlen. `medien` = Einträge in den Medien-Katalogen (ohne Netz). */
export async function instanzUmfang(): Promise<{ bestaende: number; dateien: number; bilder: number; medien: number }> {
  const namen = await bestandsNamen();
  let dateien = 0, bilder = 0, medien = 0;
  const d = path.join(datenOrdner(), 'dateien');
  for (const h of await fs.readdir(d).catch(() => [] as string[])) dateien += (await fs.readdir(path.join(d, h)).catch(() => [] as string[])).filter(n => n.endsWith('.bin')).length;
  for (const o of BILD_ORDNER) bilder += (await fs.readdir(path.join(datenOrdner(), o)).catch(() => [] as string[])).length;
  for (const n of namen.filter(x => MEDIEN_KATALOG.test(x))) medien += (await loadJson<MedienKatalog>(n).catch(() => null))?.medien?.length ?? 0;
  return { bestaende: namen.length, dateien, bilder, medien };
}

/**
 * Der Export als Folge von Textstücken (gültiges JSON zusammengesetzt). Ein nicht lesbarer Bestand bricht nicht ab — er steht unter
 * `fehler` (Name + Grund), damit der Inhaber weiß, was fehlt.
 */
export async function* instanzExportTeile(kopf: Record<string, unknown>): AsyncGenerator<string> {
  const fehler: { was: string; grund: string }[] = [];
  yield `{"kopf":${JSON.stringify({ ...kopf, hinweis: INSTANZ_EXPORT_HINWEIS, nichtEnthalten: NICHT_IM_EXPORT })},"bestaende":{`;
  const { istMedienBestand, ohneMedienSchluessel, medienInstanzExport } = await import('@/lib/medien/export');
  const medienKataloge: MedienKatalog[] = [];
  let erst = true;
  for (const n of await bestandsNamen()) {
    if (zugangsBestand(n)) {
      yield `${erst ? '' : ','}${JSON.stringify(n)}:${JSON.stringify({ entfernt: 'Zugangsdaten — nie im Export (Dienst in der neuen Instanz neu verbinden)' })}`;
      erst = false;
      continue;
    }
    let inhalt: unknown;
    try { inhalt = await loadJson<unknown>(n); } catch (e) { fehler.push({ was: n, grund: e instanceof Error ? e.message.slice(0, 160) : 'nicht lesbar' }); continue; }
    if (MEDIEN_KATALOG.test(n) && inhalt && Array.isArray((inhalt as MedienKatalog).medien)) medienKataloge.push(inhalt as MedienKatalog);
    // Schlüssel je Medium nie in die Datei — nur die Kennung des Datenschlüssels bleibt (lib/medien/export.ts).
    if (istMedienBestand(n)) inhalt = ohneMedienSchluessel(inhalt);
    if (n === 'konten') inhalt = kontenOhneGeheimnisse(inhalt);
    inhalt = ohneOffeneCodes(n, inhalt);
    yield `${erst ? '' : ','}${JSON.stringify(n)}:${JSON.stringify(inhalt)}`;
    erst = false;
  }
  yield '},"dateien":{';
  erst = true;
  const d = path.join(datenOrdner(), 'dateien');
  for (const h of (await fs.readdir(d).catch(() => [] as string[])).sort()) {
    for (const f of (await fs.readdir(path.join(d, h)).catch(() => [] as string[])).filter(x => x.endsWith('.bin')).sort()) {
      const id = f.slice(0, -4);
      try {
        const b = await inhaltLaden(h, id);
        if (!b) continue;
        yield `${erst ? '' : ','}${JSON.stringify(`${h}/${id}`)}:${JSON.stringify(b.toString('base64'))}`;
        erst = false;
      } catch (e) { fehler.push({ was: `dateien/${h}/${id}`, grund: e instanceof Error ? e.message.slice(0, 160) : 'nicht lesbar' }); }
    }
  }
  yield '},"bilder":{';
  erst = true;
  for (const o of BILD_ORDNER as readonly BildOrdner[]) {
    for (const f of (await fs.readdir(path.join(datenOrdner(), o)).catch(() => [] as string[])).sort()) {
      try {
        const b = await bildOeffnen(o, f);
        if (!b) continue;
        yield `${erst ? '' : ','}${JSON.stringify(`${o}/${f}`)}:${JSON.stringify(b.toString('base64'))}`;
        erst = false;
      } catch (e) { fehler.push({ was: `${o}/${f}`, grund: e instanceof Error ? e.message.slice(0, 160) : 'nicht lesbar' }); }
    }
  }
  // Medien: Liste der Objekte im Medienspeicher (Bucket bzw. Ordner), abgeglichen mit den Katalogen — nie die Dateien selbst.
  let medien: unknown = null;
  try { medien = await medienInstanzExport(medienKataloge); }
  catch (e) { fehler.push({ was: 'medien (Liste des Medienspeichers)', grund: e instanceof Error ? e.message.slice(0, 160) : 'nicht erreichbar' }); }
  yield `},"medien":${JSON.stringify(medien)}`;
  yield `,"fehler":${JSON.stringify(fehler)}}`;
}

/** Als Web-Strom für die Route. */
export function instanzExportStrom(kopf: Record<string, unknown>): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  const it = instanzExportTeile(kopf);
  return new ReadableStream<Uint8Array>({
    async pull(c) {
      try {
        const n = await it.next();
        if (n.done) c.close(); else c.enqueue(enc.encode(n.value));
      } catch (e) { c.error(e); }
    },
    async cancel() { await it.return(undefined); },
  });
}
