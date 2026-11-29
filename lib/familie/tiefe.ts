// ─── Fragen nach vier Tiefe-Ebenen — Rotation ohne Wiederholung (29.11., Etappe B · Rang 2) ─────────────────────────────────────────
// Bericht „Paar App Gespräche Ziele Visionboard“ › Rhythmus / Fragesets nach Tiefe: täglich Ebene 1 oder 2, Ebene 3 im Wochengespräch (oder
// wenn ihr sie wählt), Ebene 4 nur freiwillig — und nur, wenn ALLE im Haushalt sie eingeladen haben. Nie mit der tiefsten Frage beginnen.
// Gegen Ermüdung: dieselbe Frage kommt erst wieder, wenn alle anderen ihrer Ebene dran waren (am längsten nicht benutzt zuerst).
// Im Stressmodus nur Ebene 1 und nichts, was nach Druck oder Unterstützung fragt (`belastend`).
// Rein, client- und serversicher. Gespeichert wird nie eine Frage, nur ihre Kennung (an der Antwort bzw. an der Tageswahl).

import { TAGES_FRAGEN, frageNachId, type Ebene, type TagesFrage } from './paar-fragen';

export const EBENEN: readonly { ebene: Ebene; name: string; satz: string }[] = [
  { ebene: 1, name: 'Leicht', satz: 'Mitfreuen, Dank, was heute war.' },
  { ebene: 2, name: 'Persönlich', satz: 'Was den anderen gerade bewegt — Neues zutage fördern.' },
  { ebene: 3, name: 'Tief', satz: 'Gefühle statt Fakten, über euch beide.' },
  { ebene: 4, name: 'Grundsätzlich', satz: 'Träume und heikle Themen — nur, wenn ihr beide wollt.' },
];
export const ebeneName = (e: number) => EBENEN.find(x => x.ebene === e)?.name ?? 'Leicht';

/** Der Satz vor tiefen Fragen (Kardas, Kumar & Epley 2022: tiefe Gespräche laufen besser als erwartet). */
export const HINWEIS_TIEF = 'Die meisten mögen solche Fragen mehr, als sie erwarten.';
export const zeigtHinweis = (f: Pick<TagesFrage, 'tiefe'> | null | undefined) => !!f && f.tiefe >= 3;

export const fragenDerEbene = (e: Ebene, stress = false): TagesFrage[] =>
  TAGES_FRAGEN.filter(f => f.tiefe === e && !(stress && f.belastend));

/** Wochentag 0 = Sonntag (aus JJJJ-MM-TT, unabhängig von der Zeitzone). */
const wochentag = (tag: string) => new Date(`${tag}T12:00:00Z`).getUTCDay();

/**
 * Welche Ebene der Tag von sich aus hat. `hoechste` = was das Paar täglich höchstens möchte (Vorgabe 2): Dienstag, Donnerstag und Samstag
 * persönlich, sonst leicht; mit 3 zusätzlich sonntags tief. Stress → immer leicht. Ebene 4 kommt nie von selbst.
 */
export function ebeneFuerTag(heute: string, hoechste: 1 | 2 | 3 = 2, stress = false): Ebene {
  if (stress || hoechste === 1) return 1;
  const w = wochentag(heute);
  if (hoechste === 3 && w === 0) return 3;
  return [2, 4, 6].includes(w) ? 2 : 1;
}

/** Wann jede Frage zuletzt dran war (Antworten, Tageswahlen, Wochengespräche) — Kennung → letzter Tag. */
export function zuletztBenutzt(eintraege: readonly { frageId: string; datum: string }[]): Map<string, string> {
  const m = new Map<string, string>();
  for (const e of eintraege) if ((m.get(e.frageId) ?? '') < e.datum) m.set(e.frageId, e.datum);
  return m;
}

/**
 * Die nächste Frage einer Ebene: nie benutzte zuerst (in Katalog-Reihenfolge — die alten Fragen vor den neuen), sonst die am längsten nicht
 * benutzte. `ausser` = Kennungen, die jetzt nicht kommen sollen (die gerade übersprungene, die anderen des Wochengesprächs).
 */
export function naechsteFrage(e: Ebene, benutzt: ReadonlyMap<string, string>, opt: { stress?: boolean; ausser?: ReadonlySet<string> } = {}): TagesFrage {
  const alle = fragenDerEbene(e, opt.stress);
  const kandidaten = alle.filter(f => !opt.ausser?.has(f.id));
  const l = kandidaten.length ? kandidaten : alle;
  let beste = l[0];
  for (const f of l) if ((benutzt.get(f.id) ?? '') < (benutzt.get(beste.id) ?? '')) beste = f;
  return beste;
}

export interface FrageLage {
  /** Antworten auf Tagesfragen (Datum + Kennung genügen). */
  antworten?: readonly { datum: string; frageId: string }[];
  /** Ausdrücklich gewählte Frage eines Tages (Überspringen, „tiefer“) — die jüngste des Tages gilt. */
  wahlen?: readonly { datum: string; frageId: string; am: string }[];
  /** Fragen früherer Wochengespräche (zählen für die Rotation mit). */
  woche?: readonly { datum: string; frageId: string }[];
  hoechste?: 1 | 2 | 3;
  stress?: boolean;
}

/**
 * Die Frage des Tages — für beide dieselbe: (1) steht heute schon eine Antwort, gilt ihre Frage; (2) sonst die jüngste Tageswahl von heute;
 * (3) sonst die Ebene des Tages und daraus die am längsten nicht benutzte Frage. Ein Tag ohne Antwort hat keine Folgen.
 */
export function frageDesTages(l: FrageLage, heute: string): TagesFrage {
  const antworten = l.antworten ?? [];
  const heutige = antworten.find(a => a.datum === heute);
  const gefunden = heutige ? frageNachId(heutige.frageId) : undefined;
  if (gefunden) return gefunden;
  const wahl = [...(l.wahlen ?? [])].filter(w => w.datum === heute).sort((a, b) => b.am.localeCompare(a.am))[0];
  const gewaehlt = wahl ? frageNachId(wahl.frageId) : undefined;
  if (gewaehlt) return gewaehlt;
  const benutzt = zuletztBenutzt([...antworten.filter(a => a.datum < heute), ...(l.wahlen ?? []).filter(w => w.datum < heute), ...(l.woche ?? [])]);
  return naechsteFrage(ebeneFuerTag(heute, l.hoechste, l.stress), benutzt, { stress: l.stress });
}

/** Alle Kennungen, die schon einmal dran waren — für „frühere Fragen“ und die Rotation. */
export const benutztAus = (l: FrageLage) => zuletztBenutzt([...(l.antworten ?? []), ...(l.wahlen ?? []), ...(l.woche ?? [])]);
