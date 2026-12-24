// ─── MAKE OS — Aufgaben je Firma: die Lage einer Firma und die Datums-Schnellwahl (rein, 24.12.) ────────────────────────────
// Kevin + Malin (24.12.): „Aufgabenmanagement pro Firma — alles sauber machen, damit Malin und ich das wirklich nutzen können.“
// Je Space (Privat · eigene Gesellschaft · Register-Gesellschaft · Mandant) EIN Bild: wie viel offen ist, was überfällig ist, was in den nächsten
// sieben Tagen fällig wird, was kritisch ist — und wer was hat (je Person im Haushalt, dazu „ohne Zuständige“). Gezählt werden wie im Überblick
// (lib/aufgaben/uebersicht.ts) Hauptaufgaben UND Unteraufgaben; erledigt/abgebrochen zählt nicht; wer noch auf eine andere Aufgabe wartet, ist
// nicht „überfällig“, sondern „wartet“. Rechnet nur — gespeichert wird nichts, die Sichtfilter („nur ich“, Privat/Business) hat der Server
// schon angewandt, bevor der Bestand hier ankommt.

import type { Task } from '@/types/tasks';
import { istOffen } from './struktur';
import { wartetAuf } from './abhaengig';

/** So weit reicht „bald fällig“ (gleich dem Filter „7 Tage“ in `passtFilter`). */
export const BALD_TAGE = 7;

const plusTage = (tag: string, n: number): string => {
  const d = new Date(`${tag}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
const tagVon = (t: Pick<Task, 'dueDate'>): string | undefined => (t.dueDate ? t.dueDate.slice(0, 10) : undefined);

export interface PersonLast {
  /** Speichername der Person. */
  person: string;
  offen: number;
  ueberfaellig: number;
  /** Fällig in den nächsten sieben Tagen (heute eingeschlossen, ohne Überfälliges). */
  bald: number;
}

export interface FirmenLage {
  offen: number;
  ueberfaellig: number;
  heute: number;
  /** Fällig in den nächsten sieben Tagen (heute eingeschlossen, ohne Überfälliges). */
  bald: number;
  wartet: number;
  /** Priorität kritisch (offen) — diese pulsieren in den Listen. */
  kritisch: number;
  ohneDatum: number;
  /** Je Person im Haushalt (Reihenfolge wie `personen`), auch mit 0 — damit beide immer sichtbar sind. */
  jePerson: PersonLast[];
  /** Offene Aufgaben ohne (gültige) Zuständige. */
  ohneZustaendig: number;
}

/**
 * Die Lage eines Space am Tag `heute` (Berliner Tag). `personen` = Speichernamen des Haushalts; eine Aufgabe zählt bei ihrer Verantwortlichen
 * (`assignee`), Altbestand „both“ bei allen. Andere Zuständige (Team, nicht mehr im Haushalt) zählen unter „ohne Zuständige“.
 */
export function firmenLage(tasks: readonly Task[], spaceId: string, heute: string, personen: readonly string[] = []): FirmenLage {
  const im = tasks.filter(t => t.spaceId === spaceId && istOffen(t));
  const bis = plusTage(heute, BALD_TAGE);
  const wartetNoch = (t: Task) => wartetAuf(t, tasks).length > 0;
  const ueberfaellig = (t: Task) => { const d = tagVon(t); return !!d && d < heute && !wartetNoch(t); };
  const bald = (t: Task) => { const d = tagVon(t); return !!d && d >= heute && d <= bis; };
  const bei = (t: Task, p: string) => t.assignee === p || t.assignee === 'both';
  return {
    offen: im.length,
    ueberfaellig: im.filter(ueberfaellig).length,
    heute: im.filter(t => tagVon(t) === heute).length,
    bald: im.filter(bald).length,
    wartet: im.filter(wartetNoch).length,
    kritisch: im.filter(t => t.priority === 'critical').length,
    ohneDatum: im.filter(t => !t.dueDate).length,
    jePerson: personen.map(p => {
      const l = im.filter(t => bei(t, p));
      return { person: p, offen: l.length, ueberfaellig: l.filter(ueberfaellig).length, bald: l.filter(bald).length };
    }),
    ohneZustaendig: im.filter(t => !t.assignee || (t.assignee !== 'both' && !personen.includes(t.assignee))).length,
  };
}

// ── Datums-Schnellwahl (Masken „Neue Aufgabe“ und Detail) ─────────────────────────────────────────────────────────────────

export type SchnellDatum = 'heute' | 'morgen' | 'freitag' | 'naechste-woche' | 'zwei-wochen';
export interface SchnellDatumEintrag { id: SchnellDatum; label: string; tag: string }

/** Wochentag eines Kalendertags (0 = Sonntag … 6 = Samstag), über UTC-Mittag (keine Zeitzonen-Falle). */
const wochentag = (tag: string): number => new Date(`${tag}T12:00:00Z`).getUTCDay();

/**
 * Die Schnellwahl für eine Deadline am Tag `heute`: Heute · Morgen · Freitag (dieser Woche; ab Freitag der nächste) · Nächste Woche (Montag) ·
 * In 2 Wochen. Doppelte Tage fallen weg (z. B. donnerstags sind „Morgen“ und „Freitag“ gleich — dann bleibt „Morgen“). Rein, getestet.
 */
export function datumSchnellwahl(heute: string): SchnellDatumEintrag[] {
  const w = wochentag(heute);
  const bisFreitag = (5 - w + 7) % 7 || 7;
  const bisMontag = (1 - w + 7) % 7 || 7;
  const liste: SchnellDatumEintrag[] = [
    { id: 'heute', label: 'Heute', tag: heute },
    { id: 'morgen', label: 'Morgen', tag: plusTage(heute, 1) },
    { id: 'freitag', label: 'Freitag', tag: plusTage(heute, bisFreitag) },
    { id: 'naechste-woche', label: 'Nächste Woche', tag: plusTage(heute, bisMontag) },
    { id: 'zwei-wochen', label: 'In 2 Wochen', tag: plusTage(heute, 14) },
  ];
  const gesehen = new Set<string>();
  return liste.filter(e => (gesehen.has(e.tag) ? false : (gesehen.add(e.tag), true)));
}
