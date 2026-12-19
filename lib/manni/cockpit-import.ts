// ─── Cockpit-Übernahme: eine Steuer-Tabelle einmal in die Aufgaben von MAKE OS holen (13.12., MANNI_PLAN.md › 8) ────────────────────
// Entscheidung des Inhabers 13.12.: „MAKE OS führt“ Aufgaben, Fristen, Wochenziele und Entscheidungen — die bisherige Steuer-Tabelle wird
// einmal übernommen, zwei Wochen läuft beides parallel, danach ist sie Archiv. Rein (Server und Browser), Wächter tests/manni-cockpit-import.test.ts.
//
// Eingabe: ein Reiter der Tabelle als CSV (Datei › Herunterladen › CSV; Komma oder Semikolon). Vier Reiter-Arten mit festen Spaltennamen
// (`REITER`); Kopfzeilen davor (Titel, Erklärung) werden übersprungen. Ausgabe: eine Vorschau — je Zeile eine Aufgabe mit fester Kennung
// (`ck-<art>-<schlüssel>`: dieselbe Zeile zweimal übernommen = dieselbe Aufgabe, nie doppelt) oder ein Grund, warum sie nicht kommt.
// Instanz-neutral: welche „Firma“ zu welchem Business-Space und welcher „Wer“ zu welcher Person gehört, legt die Person in der Vorschau fest
// (`Zuordnung`) — nichts davon steht im Code. Geschrieben wird nur über `aufgabenAendern` (Route app/api/manni/cockpit).

import { csvLesenMitBefund } from '@/lib/make-one/csv';
import type { Priority } from '@/types/common';
import type { TaskStatus } from '@/types/tasks';

export type ReiterArt = 'aufgaben' | 'fristen' | 'entscheidungen' | 'parkplatz';

interface ReiterDef {
  titel: string;
  /** Spalte, an der die Kopfzeile erkannt wird (und die den Titel trägt). */
  titelSpalte: string;
  /** Spalte mit einer festen Kennung, falls die Tabelle eine führt. */
  kennungSpalte?: string;
}

export const REITER: Readonly<Record<ReiterArt, ReiterDef>> = {
  aufgaben: { titel: 'Aufgaben', titelSpalte: 'Aufgabe', kennungSpalte: 'ID' },
  fristen: { titel: 'Fristen', titelSpalte: 'Was' },
  entscheidungen: { titel: 'Entscheidungen', titelSpalte: 'Problem in einem Satz' },
  parkplatz: { titel: 'Parkplatz', titelSpalte: 'Idee' },
};

/** Grenzen: eine Übernahme ist ein Reiter, nie ein Massen-Import über Jahre. */
export const COCKPIT_GRENZEN = { zeilen: 500, csvZeichen: 400_000, titel: 300, beschreibung: 4000 } as const;

export interface Zuordnung {
  /** Firma-Wert der Tabelle → Business-Space (kdc · kdv · ug · g-… — nie privat). Ohne Eintrag gilt `vorgabeSpace`. */
  firma: Record<string, string>;
  vorgabeSpace: string;
  /** Wer-Wert der Tabelle → Speichername im Haushalt. Ohne Eintrag: die übernehmende Person (der Wert steht dann in der Beschreibung). */
  wer: Record<string, string>;
}

export interface CockpitZeile {
  /** Feste Kennung der Aufgabe. */
  id: string;
  zeileNr: number;
  titel: string;
  beschreibung: string;
  status: TaskStatus;
  priority: Priority;
  dueDate?: string;
  spaceId: string;
  assignee: string;
  /** Rohwerte für die Zuordnung in der Vorschau. */
  firmaRoh: string;
  werRoh: string;
  /** Titel/Beschreibung waren länger als die Aufgaben erlauben — die Vorschau sagt es (nie still kürzen); ein langer Titel steht ganz in der Beschreibung. */
  gekuerzt?: true;
}

/**
 * Titel und Beschreibung in die Grenzen der Aufgaben bringen, ohne still zu verlieren: ein zu langer Titel wird mit „…“ geschlossen und steht
 * vollständig am Anfang der Beschreibung; was dann noch über die Beschreibungs-Grenze geht, markiert `gekuerzt` (die Vorschau zeigt es).
 */
export function inGrenzen(titelRoh: string, beschreibungRoh: string): { titel: string; beschreibung: string; gekuerzt?: true } {
  const langerTitel = titelRoh.length > COCKPIT_GRENZEN.titel;
  const titel = langerTitel ? `${titelRoh.slice(0, COCKPIT_GRENZEN.titel - 1)}…` : titelRoh;
  const voll = langerTitel ? [`Ganzer Titel: ${titelRoh}`, beschreibungRoh].filter(Boolean).join('\n') : beschreibungRoh;
  const ueber = voll.length > COCKPIT_GRENZEN.beschreibung;
  const beschreibung = ueber ? `${voll.slice(0, COCKPIT_GRENZEN.beschreibung - 1)}…` : voll;
  return { titel, beschreibung, ...(ueber ? { gekuerzt: true as const } : {}) };
}

export interface CockpitVorschau {
  art: ReiterArt;
  zeilen: CockpitZeile[];
  uebersprungen: { zeileNr: number; grund: string }[];
  /** Verschiedene Werte der Spalten „Firma“ und „Wer“ — für die Zuordnung. */
  firmen: string[];
  wers: string[];
  fehler?: string;
}

const sauber = (s: string | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();

/** TT.MM.JJJJ (auch mit Zusatz wie „(überfällig)“) → JJJJ-MM-TT; sonst undefined. */
export function datumAus(roh: string): string | undefined {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(roh ?? '');
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test(sauber(roh)) ? sauber(roh) : undefined;
  const [, t, mo, j] = m;
  const iso = `${j}-${mo.padStart(2, '0')}-${t.padStart(2, '0')}`;
  const d = new Date(`${iso}T12:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? undefined : iso;
}

/** Status der Tabelle → Status der Aufgabe. */
export function statusAus(roh: string): TaskStatus {
  const s = sauber(roh).toLowerCase();
  if (s.startsWith('erledigt') || s.startsWith('fertig') || s === 'done') return 'done';
  if (s.startsWith('läuft') || s.startsWith('laeuft') || s.startsWith('in arbeit')) return 'in-progress';
  if (s.startsWith('wartet') || s.startsWith('blockiert')) return 'blocked';
  if (s.startsWith('verworfen') || s.startsWith('abgesagt')) return 'cancelled';
  return 'todo';
}

/** Ampel/Prio-Zeichen → Priorität. */
export function prioAus(roh: string): Priority {
  const s = roh ?? '';
  if (s.includes('🔴')) return 'critical';
  if (s.includes('🟠')) return 'high';
  if (s.includes('🟡')) return 'medium';
  if (s.includes('🟢')) return 'low';
  return 'medium';
}

/** Kleiner, stabiler Schlüssel aus Text (FNV-1a, 32 Bit, hex) — gleiche Zeile → gleiche Kennung. Kein Geheimnis, nur Wiedererkennung. */
export function schluessel(text: string): string {
  let h = 0x811c9dc5;
  for (const c of text.normalize('NFC').toLowerCase()) { h ^= c.codePointAt(0)!; h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

/** Trennzeichen raten: Google Sheets liefert Komma, Excel auf Deutsch Semikolon. */
export function trennerAus(text: string): ',' | ';' {
  const erste = text.split('\n').slice(0, 6).join('\n');
  return (erste.match(/;/g)?.length ?? 0) > (erste.match(/,/g)?.length ?? 0) ? ';' : ',';
}

/** Kopfzeilen vor der Tabelle (Titel, Erklärung) abschneiden: ab der ersten Zeile, die die Titel-Spalte nennt. */
function abKopf(text: string, spalte: string, trenner: string): string {
  const zeilen = text.replace(/^﻿/, '').split('\n');
  const i = zeilen.findIndex(z => z.split(trenner).some(f => sauber(f.replace(/^"|"$/g, '')).toLowerCase() === spalte.toLowerCase()));
  return i <= 0 ? zeilen.join('\n') : zeilen.slice(i).join('\n');
}

const feld = (z: Record<string, string>, ...namen: string[]) => {
  for (const n of namen) { const k = Object.keys(z).find(x => x.toLowerCase() === n.toLowerCase()); if (k && sauber(z[k])) return sauber(z[k]); }
  return '';
};

/** Erste Spalte, deren Name so beginnt (Tabellen hängen gern Zusätze an, z. B. „Entscheidung (…)“). */
const feldAnfang = (z: Record<string, string>, anfang: string) => {
  const k = Object.keys(z).find(x => x.toLowerCase().startsWith(anfang.toLowerCase()));
  return k ? sauber(z[k]) : '';
};

function beschreibungAus(teile: [string, string][], art: ReiterArt): string {
  const kopf = `Übernommen aus der Steuer-Tabelle, Reiter ${REITER[art].titel}.`;
  return [kopf, ...teile.filter(([, w]) => w).map(([k, w]) => `${k}: ${w}`)].join('\n');
}

/** Die Vorschau eines Reiters (rein). `person` = die übernehmende Person; `bekannt` = Speichernamen im Haushalt. */
export function cockpitVorschau(art: ReiterArt, csv: string, zuordnung: Zuordnung, person: string, bekannt: readonly string[]): CockpitVorschau {
  const def = REITER[art];
  const leer: CockpitVorschau = { art, zeilen: [], uebersprungen: [], firmen: [], wers: [] };
  if (!csv.trim()) return { ...leer, fehler: 'Die Datei ist leer.' };
  if (csv.length > COCKPIT_GRENZEN.csvZeichen) return { ...leer, fehler: `Die Datei ist zu groß (höchstens ${COCKPIT_GRENZEN.csvZeichen.toLocaleString('de-DE')} Zeichen) — bitte nur einen Reiter.` };
  const trenner = trennerAus(csv);
  const b = csvLesenMitBefund(abKopf(csv, def.titelSpalte, trenner), trenner);
  if (!b.kopf.some(k => k.toLowerCase() === def.titelSpalte.toLowerCase())) return { ...leer, fehler: `Die Spalte „${def.titelSpalte}“ fehlt — ist das der Reiter ${def.titel}?` };
  if (b.zeilen.length > COCKPIT_GRENZEN.zeilen) return { ...leer, fehler: `Zu viele Zeilen (${b.zeilen.length}, höchstens ${COCKPIT_GRENZEN.zeilen}).` };

  const zeilen: CockpitZeile[] = [];
  const uebersprungen: CockpitVorschau['uebersprungen'] = [];
  const firmen = new Set<string>(), wers = new Set<string>();
  const gesehen = new Set<string>();
  b.zeilen.forEach((z, i) => {
    const nr = b.zeileNr[i];
    const titelRoh = feld(z, def.titelSpalte);
    if (!titelRoh) return; // Leerzeile
    if (b.spalten[i] !== b.kopf.length) { uebersprungen.push({ zeileNr: nr, grund: 'Spalten verrutscht — Zeile in der Tabelle prüfen.' }); return; }
    const firmaRoh = feld(z, 'Firma');
    const werRoh = feld(z, 'Wer', 'Wer/Stelle');
    if (firmaRoh) firmen.add(firmaRoh);
    if (werRoh && art === 'aufgaben') wers.add(werRoh);
    const kennRoh = def.kennungSpalte ? feld(z, def.kennungSpalte) : '';
    const key = kennRoh && /^[A-Za-z0-9-]{1,20}$/.test(kennRoh) ? kennRoh.toLowerCase() : schluessel(`${titelRoh}|${feld(z, 'Datum', 'Frist')}`);
    const id = `ck-${art.slice(0, 3)}-${key}`;
    if (gesehen.has(id)) { uebersprungen.push({ zeileNr: nr, grund: 'Doppelt in der Datei.' }); return; }
    gesehen.add(id);
    const spaceId = (firmaRoh && zuordnung.firma[firmaRoh]) || zuordnung.vorgabeSpace;
    const zugeordnet = werRoh && art === 'aufgaben' ? zuordnung.wer[werRoh] : undefined;
    const assignee = zugeordnet && bekannt.includes(zugeordnet) ? zugeordnet : person;
    const titel = titelRoh;

    let status: TaskStatus = 'todo', priority: Priority = 'medium', dueDate: string | undefined, teile: [string, string][] = [];
    if (art === 'aufgaben') {
      status = statusAus(feld(z, 'Status')); priority = prioAus(feld(z, 'Prio')); dueDate = datumAus(feld(z, 'Bis'));
      teile = [['Kennung in der Tabelle', kennRoh], ['Bereich', feld(z, 'Bereich')], ['Woran messen wir Erfolg', feld(z, 'Woran messen wir Erfolg')],
        ['Quelle', feld(z, 'Quelle')], ['Beleg', feld(z, 'Beleg')], ...(werRoh && assignee === person && zugeordnet !== person ? [['Wer laut Tabelle', werRoh] as [string, string]] : [])];
    } else if (art === 'fristen') {
      const ampel = feld(z, 'Ampel');
      status = statusAus(feld(z, 'Status')); priority = ampel ? prioAus(ampel) : 'high'; dueDate = datumAus(feld(z, 'Frist'));
      teile = [['Frist laut Tabelle', feld(z, 'Frist')], ['Wer/Stelle', werRoh], ['Beleg / Quelle', feld(z, 'Beleg / Quelle', 'Beleg')], ['Nächster Schritt', feld(z, 'Nächster Schritt')]];
    } else if (art === 'entscheidungen') {
      const entschieden = feldAnfang(z, 'Entscheidung');
      status = entschieden ? 'done' : 'todo'; priority = entschieden ? 'low' : 'high'; dueDate = datumAus(feld(z, 'Wiedervorlage'));
      teile = [['Datum', feld(z, 'Datum')], ['Optionen', feld(z, 'Optionen')], ['Entscheidung', entschieden], ['Bedenken', feldAnfang(z, 'Bedenken')],
        ['Einweg/Zweiweg', feld(z, 'Einweg/Zweiweg')], ['Wiedervorlage', feld(z, 'Wiedervorlage')], ['Quelle', feld(z, 'Quelle')]];
    } else {
      status = 'backlog'; priority = 'low'; dueDate = datumAus(feld(z, 'Wiedervorlage'));
      teile = [['Datum', feld(z, 'Datum')], ['Warum geparkt', feld(z, 'Warum geparkt')], ['Wiedervorlage', feld(z, 'Wiedervorlage')]];
    }
    const g = inGrenzen(art === 'entscheidungen' ? `Entscheidung: ${titel}` : art === 'parkplatz' ? `Idee: ${titel}` : titel, beschreibungAus(teile, art));
    zeilen.push({ id, zeileNr: nr, ...g, status, priority, ...(dueDate ? { dueDate } : {}), spaceId, assignee, firmaRoh, werRoh });
  });
  return { art, zeilen, uebersprungen, firmen: [...firmen].sort(), wers: [...wers].sort() };
}

/** Feste Kennungen des Ziel-Projekts und seiner Listen je Space (dieselbe Übernahme zweimal = dieselben Orte). */
export const cockpitProjektId = (spaceId: string) => `ck-p-${spaceId}`;
export const cockpitListeId = (spaceId: string, art: ReiterArt) => `ck-l-${spaceId}-${art}`;
export const COCKPIT_PROJEKT_TITEL = 'Geschäftsführung';
