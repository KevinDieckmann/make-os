// ─── Manni: Meeting-Protokolle von selbst auswerten (23.12.) — Regeln, rein ─────────────────────────────────────────────────────────────
// Quelle: die gespeicherten Protokolle (`meetings`, geschrieben NUR über POST /api/state/meetings — eingefügtes bzw. importiertes Transkript,
// Auswertung über /api/meeting). Ein automatischer Abruf von Meet-/Zoom-Transkripten existiert NICHT (kein neuer Anschluss): ausgelöst wird,
// sobald ein Protokoll mit Termin gespeichert ist. Ein Protokoll kommt nur in Frage, wenn
//   · die speichernde Person am Protokoll steht (`von`, setzt nur der Server — Altbestand ohne `von` nie),
//   · es an einem Termin hängt und „reif“ ist (`protokollReif`: Termin heute oder vorbei, genug Text),
//   · es höchstens `fensterTage` alt ist (kein Aufarbeiten alter Protokolle von selbst),
//   · es noch nicht bearbeitet bzw. noch nicht zu oft gescheitert ist.
// Bearbeitet wird je Lauf höchstens `jeLauf` Protokolle. Gespeichert wird je Protokoll nur Kennung, Zeitpunkt, Ergebnis-Art, Anzahl Karten.

import { protokollReif } from './gespraech-auswerten';

export const MEETING_AUTOMATIK = {
  /** So alt (Tage ab dem Protokoll-Datum) darf ein Protokoll höchstens sein. */
  fensterTage: 3,
  /** So oft wird ein Protokoll nach einem vorübergehenden Fehler noch einmal versucht. */
  maxVersuche: 3,
  /** Höchstens so viele Protokolle je Lauf (Modellkosten, 1 vCPU). */
  jeLauf: 2,
  /** Der Takt prüft höchstens alle so viele Minuten. */
  taktMinuten: 15,
  /** Erledigte Einträge werden nach so vielen Tagen vergessen (das Protokoll ist dann ohnehin aus dem Fenster). */
  merkTage: 30,
} as const;

/** Bestand je Haushalt (Business): nur Kennungen und Zahlen. */
export const MEETING_AUTOMATIK_BESTAND = (haushalt: string) => `meeting-auswertung--${haushalt}`;

export type AutomatikErgebnis = 'karten' | 'nichts' | 'uebersprungen' | 'fehler';
export interface AutomatikEintrag { am: string; ergebnis: AutomatikErgebnis; karten?: number; versuche: number; grund?: string }
export interface AutomatikDatei { eintraege: Record<string, AutomatikEintrag> }

export interface ProtokollKopf { id?: string; datum?: string; terminId?: string; transcript?: string; zusammenfassung?: string; von?: string }

const tagMinus = (tag: string, n: number): string => {
  const d = new Date(`${tag}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

/** Ist ein Protokoll fertig bearbeitet? Vorübergehende Fehler zählen bis `maxVersuche`. */
export function erledigt(e: AutomatikEintrag | undefined): boolean {
  if (!e) return false;
  return e.ergebnis !== 'fehler' || e.versuche >= MEETING_AUTOMATIK.maxVersuche;
}

/** Die Kandidaten dieses Laufs: eigene (`von` ∈ personen), reife, junge, noch offene Protokolle — älteste zuerst, höchstens `jeLauf`. */
export function meetingKandidaten(meetings: readonly ProtokollKopf[], datei: AutomatikDatei, personen: ReadonlySet<string>, heute: string): { id: string; von: string }[] {
  const ab = tagMinus(heute, MEETING_AUTOMATIK.fensterTage);
  return meetings
    .filter((m): m is ProtokollKopf & { id: string; von: string; datum: string } => typeof m?.id === 'string' && !!m.id && typeof m.von === 'string' && personen.has(m.von)
      && protokollReif(m, heute) && (m.datum ?? '') >= ab && !erledigt(datei.eintraege[m.id]))
    .sort((a, b) => a.datum.localeCompare(b.datum) || a.id.localeCompare(b.id))
    .slice(0, MEETING_AUTOMATIK.jeLauf)
    .map(m => ({ id: m.id, von: m.von }));
}

/** Ergebnis eines Laufs → Eintrag (idempotent; Versuche zählen hoch). */
export function eintragNach(alt: AutomatikEintrag | undefined, ergebnis: AutomatikErgebnis, am: string, extra: { karten?: number; grund?: string } = {}): AutomatikEintrag {
  return { am, ergebnis, versuche: (alt?.versuche ?? 0) + 1, ...(extra.karten !== undefined ? { karten: extra.karten } : {}), ...(extra.grund ? { grund: extra.grund.slice(0, 40) } : {}) };
}

/** Alte Einträge vergessen (nie die Liste kürzen, nur Abgelaufenes). */
export function aufraeumen(datei: AutomatikDatei, heute: string): AutomatikDatei {
  const ab = tagMinus(heute, MEETING_AUTOMATIK.merkTage);
  return { eintraege: Object.fromEntries(Object.entries(datei.eintraege ?? {}).filter(([, e]) => (e?.am ?? '').slice(0, 10) >= ab)) };
}

/**
 * Ergebnis der Auswertung → Art. „vorübergehend“ (KI kurz weg, Bestand nicht lesbar) wird wiederholt; Sperren (Hintergrund-KI aus, Bereich aus,
 * Business-frei), Rückfragen (Bezug mehrdeutig/fehlt) und Art. 18 sind endgültig — eine Rückfrage kann im Hintergrund niemand beantworten.
 */
export function ergebnisArt(r: { ok: boolean; karten: number; klasse?: string }): AutomatikErgebnis {
  if (r.ok) return r.karten > 0 ? 'karten' : 'nichts';
  return r.klasse === 'voruebergehend' ? 'fehler' : 'uebersprungen';
}
