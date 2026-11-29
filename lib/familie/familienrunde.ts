// ─── Familienrunde (29.11., Private App Etappe C, Forschungsbericht Rang 13) — rein ──────────────────────────────────────────────
// Eine kurze Runde mit den Kindern: jede Person am Tisch sagt ein Highlight der Woche und einen Wunsch. Ein Elternteil schreibt mit.
// Bestand `familienrunde--<haushalt>` (eigener Bestand — die Paar-Bestände tragen nie Kinderdaten). Gekennzeichnet als PRAXIS: dafür gibt
// es nur schwache Belege, es ist ein Ritual, kein Programm.
// Bewusst NICHT: keine Zähler, keine Auswertung je Kind, keine Rangliste, kein „wer war dabei“-Verlauf als Kennzahl; die Runde geht nie in
// die Paarfragen, nie in einen Index, nie an die KI (kein Leser außer der eigenen Route und Art. 15/17).

import { ZukunftFehler, txt, tagOderLeer, kennung } from './zukunft-grund';

export interface RundenBeitrag { wer: string; highlight: string; wunsch: string }
export interface Familienrunde { id: string; datum: string; von: string; beitraege: RundenBeitrag[]; notiz: string; angelegt: string; geaendert: string }
export interface RundenBestand { runden: Familienrunde[] }

export const RUNDE_LEER: RundenBestand = { runden: [] };
export const RUNDE_GRENZEN = { runden: 600, beitraege: 10, wer: 40, highlight: 300, wunsch: 300, notiz: 600 } as const;
export const RUNDE_FRAGEN = { highlight: 'Was war dein schönster Moment diese Woche?', wunsch: 'Was wünschst du dir für die nächste Woche?' } as const;
export const RUNDE_PRAXIS = 'Aus der Praxis: Ein kleines Familienritual — gut erprobt, aber kaum erforscht. Kein Programm, nichts wird gemessen. Wer nicht mag, muss nicht.';

export function rundenSaeubern(roh: unknown): RundenBestand {
  const o = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  return {
    runden: Array.isArray(o.runden)
      ? (o.runden as Familienrunde[]).filter(r => r && typeof r.id === 'string' && typeof r.datum === 'string' && Array.isArray(r.beitraege))
        .map(r => ({ ...r, von: typeof r.von === 'string' ? r.von : '', notiz: typeof r.notiz === 'string' ? r.notiz : '', beitraege: r.beitraege.filter(b => b && typeof b.wer === 'string') }))
      : [],
  };
}

function beitraegeSaeubern(roh: unknown): RundenBeitrag[] {
  if (!Array.isArray(roh)) throw new ZukunftFehler('Die Beiträge sind ungültig.', 400);
  if (roh.length > RUNDE_GRENZEN.beitraege) throw new ZukunftFehler(`Höchstens ${RUNDE_GRENZEN.beitraege} Personen am Tisch — nichts gespeichert.`, 413);
  return roh.map(x => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    return { wer: txt(o.wer, RUNDE_GRENZEN.wer, 'Der Name'), highlight: txt(o.highlight, RUNDE_GRENZEN.highlight, 'Das Highlight'), wunsch: txt(o.wunsch, RUNDE_GRENZEN.wunsch, 'Der Wunsch') };
  }).filter(b => b.highlight || b.wunsch);
}

/** Eine Runde anlegen/ändern (Teil-Merge) oder entfernen. Stand prüft der Server vorher. Rein. */
export function rundeAnwenden(b: RundenBestand, op: { op: 'upsert' | 'weg'; eintrag?: Record<string, unknown>; id?: string }, person: string, jetzt: string, heute: string): RundenBestand {
  const e = (op.eintrag && typeof op.eintrag === 'object' ? op.eintrag : {}) as Record<string, unknown>;
  const id = kennung(op.op === 'weg' ? (op.id ?? e.id) : e.id);
  if (op.op === 'weg') return { runden: b.runden.filter(r => r.id !== id) };
  const alt = b.runden.find(r => r.id === id);
  if (!alt && b.runden.length >= RUNDE_GRENZEN.runden) throw new ZukunftFehler('Zu viele Runden gespeichert — nichts gespeichert.', 413);
  const r: Familienrunde = alt ? { ...alt } : { id, datum: heute, von: person, beitraege: [], notiz: '', angelegt: jetzt, geaendert: jetzt };
  if ('datum' in e) r.datum = tagOderLeer(e.datum, 'Das Datum') || heute;
  if ('beitraege' in e) r.beitraege = beitraegeSaeubern(e.beitraege);
  if ('notiz' in e) r.notiz = txt(e.notiz, RUNDE_GRENZEN.notiz, 'Die Notiz');
  if (!r.beitraege.length && !r.notiz) throw new ZukunftFehler('Die Runde ist noch leer — ein Highlight oder ein Wunsch genügt.', 400);
  r.geaendert = jetzt;
  return { runden: alt ? b.runden.map(x => (x.id === id ? r : x)) : [...b.runden, r].sort((a, c) => c.datum.localeCompare(a.datum)) };
}

/** Art. 17: die Runden bleiben beim Haushalt (die Kinder haben sie erzählt), nur „mitgeschrieben von“ wird leer. */
export function rundenOhnePerson(b: RundenBestand, person: string): { bestand: RundenBestand; anzahl: number } {
  let anzahl = 0;
  return { bestand: { runden: b.runden.map(r => (r.von === person ? (anzahl++, { ...r, von: '' }) : r)) }, anzahl };
}
/** Art. 15: die Runden, die die Person mitgeschrieben hat. */
export const rundenVonPerson = (b: RundenBestand, person: string): Familienrunde[] => b.runden.filter(r => r.von === person);
