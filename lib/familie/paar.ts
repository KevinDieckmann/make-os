// ─── Paar-Funktionen „Stufe 1“ — reine Regeln (27.11., Bericht „Erfolgreiche Paarbeziehungen und Paar-Apps“) ─────────────
// Kevin 27.11.: „Jetzt bauen mit vernünftigen Vorgaben, jede Funktion einzeln ausschaltbar — Malin gibt danach Rückmeldung.“
// Client- UND serversicher (kein node:crypto — der Schreibweg mit Stand liegt in paar-schreiben.ts).
//
// Grundsätze aus dem Bericht (Leitplanken): sorgen, dass Wertschätzung, Unterstützung und Neugier BEIM ANDEREN ANKOMMEN — nicht messen.
// Bewusst NICHT: Streaks, Punkte, Zähler „wer mehr dankt“, Beziehungsscore, Gefühlserkennung, Mithören, automatisches Posten.
// Auslassen hat keine Folgen. Der Pflege-Rhythmus (logik.ts) bleibt, wie er ist — er zählt weiter nur „fand statt“.

import type { Familie, PaarEinstellungen, PaarFunktion, TagesAntwort, FairnessEinschaetzung, DateIdee, Date as PaarDate, Karte, StressCheck, Wertschaetzung, GuteNachricht } from './typen';
import type { TagesFrage } from './paar-fragen';
import { frageDesTages, type FrageLage } from './tiefe';

export const PAAR_FUNKTIONEN: readonly { id: PaarFunktion; titel: string; satz: string }[] = [
  { id: 'tagesfrage', titel: 'Tagesfrage', satz: 'Eine Frage am Tag. Die Antwort des anderen siehst du erst nach deiner eigenen.' },
  { id: 'wertschaetzung', titel: 'Wertschätzung, die ankommt', satz: 'Was du getan hast und warum es mir wichtig war — zugestellt, mit „gesehen“.' },
  { id: 'gute-nachrichten', titel: 'Gute Nachrichten', satz: 'Eigenes Gutes teilen; der andere bekommt den Anstoß nachzufragen.' },
  { id: 'neues', titel: 'Neues zu zweit', satz: 'Etwas zum ersten Mal zusammen tun — Wunschliste, Wochenvorschlag, freie Zeit.' },
  { id: 'date-slot', titel: 'Date-Slot & Rituale', satz: 'Ein fester Rhythmus für Dates, eure Rituale und ein handyfreies Fenster.' },
  { id: 'stress', titel: 'Stress-Check', satz: 'Ein Tipp: wie viel gerade los ist und ob zuhören, helfen oder Raum guttut.' },
  { id: 'fairness', titel: 'Wer trägt was', satz: 'Eine Verantwortliche je Aufgabe, einmal im Monat die Einschätzung beider.' },
];
export const PAAR_IDS: readonly PaarFunktion[] = PAAR_FUNKTIONEN.map(f => f.id);

/** Ist die Funktion im Haushalt eingeschaltet? Ohne Einstellung: alle an. */
export const paarAn = (e: PaarEinstellungen | undefined, f: PaarFunktion): boolean => !(e?.aus ?? []).includes(f);

const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
export const istUhrzeit = (v: unknown): v is string => typeof v === 'string' && UHR.test(v);
export const istTag = (v: unknown): v is string => typeof v === 'string' && TAG.test(v);
const plus = (datum: string, n: number) => { const d = new Date(`${datum}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const zwischen = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

// ── 1. Tagesfrage ────────────────────────────────────────────────────────────

/**
 * Die Frage des Tages: steht für `heute` schon eine Antwort, gilt deren Frage (beide antworten auf dieselbe). Sonst entscheidet seit 29.11. die
 * Rotation nach Tiefe (lib/familie/tiefe.ts `frageDesTages`): Ebene des Tages, am längsten nicht benutzte Frage, Tageswahl und Stressmodus aus
 * `lage` (Bestand `paar-gespraeche--<haushalt>`). Ohne `lage` die Vorgaben (täglich höchstens Ebene 2, kein Stress). Auslassen hat keine Folgen.
 */
export function tagesfrageFuer(antworten: readonly Pick<TagesAntwort, 'datum' | 'frageId'>[] | undefined, heute: string, lage: Omit<FrageLage, 'antworten'> = {}): TagesFrage {
  return frageDesTages({ ...lage, antworten: antworten ?? [] }, heute);
}

/** Antwort der anderen Person, solange man selbst nicht geantwortet hat: nur „hat geantwortet“, ohne Text (Reveal). */
export interface VerborgeneAntwort { id: string; von: string; am: string; datum: string; frageId: string; verborgen: true }

/**
 * Reveal an EINER Stelle (Server, für jede Antwort der Route): Tagesfragen und Fairness-Einschätzungen der anderen Person nur, wenn die Person
 * für denselben Tag bzw. Monat selbst geantwortet hat — sonst ohne Inhalt (`verborgen`). Stress-Checks „nur ich“ fallen über `sichtFuer`
 * (logik.ts) weg; hier zusätzlich: Rückmeldung „unterstützt gefühlt?“ sieht die andere Person nur bei geteilten Checks (sie sind geteilt).
 */
export function paarFuerPerson<T extends Pick<Familie, 'tagesfragen' | 'fairness'>>(f: T, person: string): T {
  const tf = f.tagesfragen ?? [];
  const eigeneTage = new Set(tf.filter(a => a.von === person).map(a => a.datum));
  const fa = f.fairness ?? [];
  const eigeneMonate = new Set(fa.filter(a => a.von === person).map(a => a.monat));
  const aus = { ...f };
  if (f.tagesfragen) aus.tagesfragen = tf.map(a => (a.von === person || eigeneTage.has(a.datum) ? a
    : ({ id: a.id, von: a.von, am: a.am, datum: a.datum, frageId: a.frageId, verborgen: true } as unknown as TagesAntwort)));
  if (f.fairness) aus.fairness = fa.map(a => (a.von === person || eigeneMonate.has(a.monat) ? a
    : ({ id: a.id, von: a.von, am: a.am, monat: a.monat, verborgen: true } as unknown as FairnessEinschaetzung)));
  return aus;
}

// ── 2. Wertschätzung ─────────────────────────────────────────────────────────

/** Soll die Erinnerung „ein Satz Wertschätzung“ jetzt stehen? Nach der eigenen Uhrzeit, solange heute keine eigene Wertschätzung da ist. */
export function wertschaetzungErinnern(e: PaarEinstellungen | undefined, person: string, liste: readonly Pick<Wertschaetzung, 'von' | 'datum'>[], heute: string, uhrzeit: string): boolean {
  const um = e?.erinnerung?.[person];
  if (!paarAn(e, 'wertschaetzung') || !istUhrzeit(um) || uhrzeit < um) return false;
  return !liste.some(w => w.von === person && w.datum === heute);
}

/** Für mich angekommen und noch nicht „gesehen“. */
export const wertschaetzungenNeu = (liste: readonly Wertschaetzung[], person: string) => liste.filter(w => w.an === person && w.von !== person && !w.gesehenAm && !w.archiviertAm);

// ── 3. Gute Nachrichten ──────────────────────────────────────────────────────

export const NACHFRAGEN = ['Wann war das?', 'Wie kam es dazu?', 'Was war das Beste daran?'] as const;
/** Gute Nachrichten der anderen, bei denen ich noch nicht nachgefragt habe (letzte 7 Tage). */
export const guteOffen = (liste: readonly GuteNachricht[], person: string, heute: string) =>
  liste.filter(g => g.von !== person && !g.nachgefragtAm && !g.archiviertAm && zwischen(g.datum, heute) <= 7);

// ── 4. Neues zu zweit ────────────────────────────────────────────────────────

/** Kalenderwoche als Zahl (Montag-basiert, für den stabilen Wochenvorschlag). */
const wochenNr = (heute: string) => Math.floor((Date.parse(`${heute}T12:00:00Z`) / 864e5 + 3) / 7);

/** Die gemeinsame Wunschliste „Neues“: Ideen mit `neu`, die ihr noch nicht gemacht habt (kein stattgefundenes Date dazu). */
export function neuesListe(ideen: readonly DateIdee[], dates: readonly PaarDate[]): DateIdee[] {
  const gemacht = new Set(dates.filter(d => d.status === 'stattgefunden' && d.ideeId).map(d => d.ideeId as string));
  return ideen.filter(i => i.neu && !i.archiviertAm && !gemacht.has(i.id));
}
/** Der Vorschlag der Woche — stabil je Woche, wechselt jede Woche. */
export function neuesDerWoche(ideen: readonly DateIdee[], dates: readonly PaarDate[], heute: string): DateIdee | null {
  const l = neuesListe(ideen, dates).sort((a, b) => a.id.localeCompare(b.id));
  return l.length ? l[wochenNr(heute) % l.length] : null;
}

// ── 5. Date-Slot, Rituale, handyfrei ─────────────────────────────────────────

/** Der n-te `wochentag` (0 = Sonntag) eines Monats (`JJJJ-MM`). */
function nterWochentag(monat: string, wochentag: number, n: number): string {
  const erster = new Date(`${monat}-01T12:00:00Z`);
  const diff = (wochentag - erster.getUTCDay() + 7) % 7;
  return plus(`${monat}-01`, diff + (n - 1) * 7);
}
/** Die nächsten Slots ab heute (1× = erster, 2× = erster und dritter Wochentag im Monat). */
export function naechsteDateSlots(slot: PaarEinstellungen['dateSlot'], heute: string, anzahl = 2): string[] {
  if (!slot) return [];
  const aus: string[] = [];
  let monat = heute.slice(0, 7);
  for (let i = 0; i < 14 && aus.length < anzahl; i++) {
    for (const n of slot.proMonat === 2 ? [1, 3] : [1]) {
      const d = nterWochentag(monat, slot.wochentag, n);
      if (d >= heute && aus.length < anzahl) aus.push(d);
    }
    const [j, m] = monat.split('-').map(Number);
    monat = m === 12 ? `${j + 1}-01` : `${j}-${String(m + 1).padStart(2, '0')}`;
  }
  return aus;
}
/** Steht gerade das handyfreie Fenster an? (auch über Mitternacht) */
export function handyfreiJetzt(fenster: PaarEinstellungen['handyfrei'], uhrzeit: string): boolean {
  if (!fenster || !istUhrzeit(fenster.von) || !istUhrzeit(fenster.bis)) return false;
  return fenster.von <= fenster.bis ? uhrzeit >= fenster.von && uhrzeit < fenster.bis : uhrzeit >= fenster.von || uhrzeit < fenster.bis;
}

// ── 6. Stress-Check ──────────────────────────────────────────────────────────

export const WUNSCH_TEXT: Record<StressCheck['wunsch'], string> = { zuhoeren: 'zuhören', helfen: 'helfen', raum: 'Raum lassen' };
export const BELASTUNG_TEXT: Record<StressCheck['belastung'], string> = { 1: 'etwas los', 2: 'ziemlich viel', 3: 'sehr viel' };
/** Eigene geteilte Checks von gestern bis vor 7 Tagen ohne Rückmeldung — die Frage „Hast du dich unterstützt gefühlt?“ steht an. */
export const stressRueckfragen = (liste: readonly StressCheck[], person: string, heute: string) =>
  liste.filter(s => s.von === person && s.sichtbarkeit !== 'nur-ich' && !s.rueckmeldung && s.datum < heute && zwischen(s.datum, heute) <= 7);
/** Geteilte Checks der anderen von heute und gestern — das sieht die Partnerin bzw. der Partner. */
export const stressBeiAnderen = (liste: readonly StressCheck[], person: string, heute: string) =>
  liste.filter(s => s.von !== person && s.sichtbarkeit !== 'nur-ich' && zwischen(s.datum, heute) <= 1);

// ── 7. Wer trägt was ─────────────────────────────────────────────────────────

/**
 * Verteilung der aktiven Aufgabenkarten als Bild (kein Punktestand): je Person Anzahl Karten und — wo eingetragen — Minuten je Woche,
 * dazu „ohne Verantwortliche“. Reihenfolge = Mitglieder, nie nach Größe sortiert (nichts soll nach Rangliste aussehen).
 */
export function fairnessBild(karten: readonly Karte[], personen: readonly string[]) {
  const aktiv = karten.filter(k => k.aktiv && !k.archiviertAm);
  const je = (p: string | null) => { const l = aktiv.filter(k => (p === null ? !k.inhaber || !personen.includes(k.inhaber) : k.inhaber === p)); return { karten: l.length, minuten: l.reduce((s, k) => s + (k.aufwandMinWoche ?? 0), 0) }; };
  return { personen: personen.map(p => ({ person: p, ...je(p) })), ohne: je(null), gesamt: aktiv.length };
}
export const monatVon = (heute: string) => heute.slice(0, 7);
export const FAIRNESS_TEXT: Record<FairnessEinschaetzung['wert'], string> = { 1: 'gar nicht fair', 2: 'eher unfair', 3: 'geht so', 4: 'eher fair', 5: 'fair' };

/** Uhrzeit „HH:MM“ in Berlin (für Erinnerung und handyfreies Fenster; Server und Browser). */
export function berlinUhrzeit(d: Date = new Date()): string {
  const t = new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return t.slice(0, 5);
}
