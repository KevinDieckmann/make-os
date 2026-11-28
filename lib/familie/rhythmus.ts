// ─── „Unser Rhythmus“ — EIN abgeleiteter Rahmen in vier Ebenen (28.11., rein, client-/server-sicher) ──
// Täglich · Wöchentlich · Monatlich · Jährlich: was zu euch beiden gehört (Tagesfrage, Rituale, Wochen-Check, Paar-Gespräch,
// Date-Slot, Monats-Check-up, Jahresgespräch/Vision). Abgeleitet aus Beständen, die die Person ohnehin sehen darf (die Eingabe ist
// schon durch `familieFuerPerson` gefiltert) — nie gespeichert.
//
// Leitplanken (Recherche „Erfolgreiche Paarbeziehungen und Paar-Apps“): keine Streaks, keine Punkte, kein Beziehungs-Score, kein
// „verpasst“/„überfällig“. Auslassen hat keine Folgen — ein offener Punkt heißt nur „wenn ihr mögt“. Gemessen wird nichts an einer Person;
// „getan“ meint das Paar bzw. die eigene Antwort, nie, ob die andere Person etwas versäumt hat.

import type { Familie, PaarFunktion } from './typen';
import { naechsteDateSlots } from './paar';
import { wocheVon } from './spiele';

export type Ebene = 'taeglich' | 'woechentlich' | 'monatlich' | 'jaehrlich';
export const EBENEN: readonly Ebene[] = ['taeglich', 'woechentlich', 'monatlich', 'jaehrlich'];
export const EBENE_NAME: Record<Ebene, string> = { taeglich: 'Täglich', woechentlich: 'Wöchentlich', monatlich: 'Monatlich', jaehrlich: 'Jährlich' };

export interface RhythmusPunkt {
  id: string;
  titel: string;
  /** Ruhige Zeitangabe („heute“, „Do 19:30“, „am 03.12.“) — nie „überfällig“. */
  wann?: string;
  /** getan = für diesen Zeitraum schon da; offen = „wenn ihr mögt“. */
  stand: 'getan' | 'offen';
  /** Anker in Wir zwei bzw. eigene Seite (Pfad, ohne Host). */
  link: string;
}
export interface RhythmusEbene { ebene: Ebene; name: string; punkte: RhythmusPunkt[] }
export interface PauseLage { bis: string; vorbei: boolean }
export interface Rhythmus { ebenen: RhythmusEbene[]; pause: PauseLage | null; satz: string }

export interface RhythmusEingabe {
  /** Bestand in der Sicht der Person (`familieFuerPerson`). */
  familie: Familie;
  person: string;
  /** Berliner Tag JJJJ-MM-TT. */
  heute: string;
  /** Jetzt als ISO (für die Konflikt-Pause). */
  jetzt: string;
  /** Eigene Antwort im laufenden Wochen-/Monats-Check vorhanden? (vom Server aus den Beständen) */
  wochenCheckEigen?: boolean;
  monatsCheckEigen?: boolean;
  /** Basis der Links (Wir zwei). */
  wirLink: string;
}

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const tagKurz = (d: string) => `${WT[new Date(`${d}T12:00:00Z`).getUTCDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}.`;
const an = (f: Familie, x: PaarFunktion) => !(f.einstellungen.paar?.aus ?? []).includes(x);

export function rhythmusBauen(e: RhythmusEingabe): Rhythmus {
  const f = e.familie;
  const k = (id: string) => `${e.wirLink}#kachel-${id}`;
  const woche = wocheVon(e.heute);
  const monat = e.heute.slice(0, 7);
  const jahr = Number(e.heute.slice(0, 4));
  const ritualHeute = new Set(f.ritualtage.find(t => t.datum === e.heute)?.erledigt ?? []);
  const ritualIm = (pruef: (datum: string) => boolean) => new Set(f.ritualtage.filter(t => pruef(t.datum)).flatMap(t => t.erledigt));
  const rituale = f.rituale.filter(r => r.ebene === 'paar' && !r.archiviertAm);
  const ritualPunkte = (rh: Ebene, getan: Set<string>): RhythmusPunkt[] => rituale.filter(r => r.rhythmus === rh)
    .map(r => ({ id: `ritual-${r.id}`, titel: r.titel, stand: getan.has(r.id) ? 'getan' : 'offen', link: k('dateslot') }));

  // Täglich
  const taeglich: RhythmusPunkt[] = [];
  if (an(f, 'tagesfrage')) {
    const eigen = (f.tagesfragen ?? []).some(t => t.datum === e.heute && t.von === e.person);
    taeglich.push({ id: 'tagesfrage', titel: 'Tagesfrage', wann: 'heute', stand: eigen ? 'getan' : 'offen', link: k('tagesfrage') });
  }
  taeglich.push(...ritualPunkte('taeglich', ritualHeute));

  // Wöchentlich
  const woechentlich: RhythmusPunkt[] = [];
  if (e.wochenCheckEigen !== undefined) woechentlich.push({ id: 'wochen-check', titel: 'Wochen-Check', wann: 'diese Woche', stand: e.wochenCheckEigen ? 'getan' : 'offen', link: k('wochen-check') });
  const g = f.einstellungen.gespraech;
  if (g && Number.isInteger(g.wochentag)) {
    const gehalten = f.gespraeche.some(x => x.status === 'gehalten' && wocheVon(x.datum) === woche);
    woechentlich.push({ id: 'gespraech', titel: 'Paar-Gespräch', wann: `${WT[g.wochentag]} ${g.uhrzeit}`, stand: gehalten ? 'getan' : 'offen', link: k('heute') });
  }
  woechentlich.push(...ritualPunkte('woechentlich', ritualIm(d => wocheVon(d) === woche)));

  // Monatlich
  const monatlich: RhythmusPunkt[] = [];
  if (an(f, 'date-slot') && f.einstellungen.paar?.dateSlot) {
    const date = f.dates.some(d => d.status === 'stattgefunden' && d.datum.slice(0, 7) === monat);
    const naechster = naechsteDateSlots(f.einstellungen.paar.dateSlot, e.heute, 1)[0];
    monatlich.push({ id: 'date-slot', titel: 'Date', wann: date ? 'diesen Monat' : naechster ? tagKurz(naechster) : undefined, stand: date ? 'getan' : 'offen', link: k('dates') });
  }
  if (e.monatsCheckEigen !== undefined) monatlich.push({ id: 'monats-check', titel: 'Wie geht es uns? (Monats-Check-up)', wann: 'diesen Monat', stand: e.monatsCheckEigen ? 'getan' : 'offen', link: k('monats-check') });
  monatlich.push(...ritualPunkte('monatlich', ritualIm(d => d.slice(0, 7) === monat)));

  // Jährlich
  const jaehrlich: RhythmusPunkt[] = [];
  const vision = f.visionen.find(v => v.jahr === jahr);
  jaehrlich.push({ id: 'vision', titel: 'Jahresgespräch & Vision', wann: String(jahr), stand: vision && (vision.leitbild || vision.ziele.length) ? 'getan' : 'offen', link: k('vision') });
  jaehrlich.push({ id: 'rueckblick', titel: 'Unser Jahr — Rückblick', wann: String(jahr), stand: 'offen', link: k('unser-jahr') });
  jaehrlich.push(...ritualPunkte('jaehrlich', ritualIm(d => d.slice(0, 4) === String(jahr))));

  const ebenen: RhythmusEbene[] = ([['taeglich', taeglich], ['woechentlich', woechentlich], ['monatlich', monatlich], ['jaehrlich', jaehrlich]] as const)
    .map(([ebene, punkte]) => ({ ebene, name: EBENE_NAME[ebene], punkte: [...punkte] }));
  const pause = pauseLage(f, e.jetzt);
  return { ebenen, pause, satz: rhythmusSatz(ebenen, pause) };
}

/** Offene Konflikt-Pause (Reparatur mit `pauseBisAm`) — `vorbei` = Zeit, wieder zusammenzukommen. */
export function pauseLage(f: Familie, jetzt: string): PauseLage | null {
  const r = f.reparaturen.filter(x => !x.abgeschlossen && typeof x.pauseBisAm === 'string').sort((a, b) => (b.pauseBisAm ?? '').localeCompare(a.pauseBisAm ?? ''))[0];
  if (!r?.pauseBisAm) return null;
  return { bis: r.pauseBisAm, vorbei: r.pauseBisAm <= jetzt };
}

/** Ein ruhiger Satz — nie Schuld, nie eine Zahl. */
export function rhythmusSatz(ebenen: RhythmusEbene[], pause: PauseLage | null): string {
  if (pause?.vorbei) return 'Eure Pause ist vorbei — wenn ihr bereit seid, redet weiter.';
  if (pause) return 'Ihr macht gerade Pause. Durchatmen, dann redet ihr weiter.';
  const heute = ebenen.find(x => x.ebene === 'taeglich')?.punkte ?? [];
  if (heute.some(p => p.stand === 'offen')) return 'Ein kleiner Moment für euch heute — wenn es passt.';
  return 'Euer Rhythmus. Alles kann, nichts muss.';
}
