// ─── Ablauf: „Als Nächstes“ nach einem Abschluss (19.12., Assists) — rein, Server UND Browser ─────────────────────────────────────────────
// Endet ein Ablauf, schlägt die Bilanz EINEN sinnvollen nächsten Ablauf desselben Modus vor — als Knopf. Reine Regel, kein Modell:
//   · Je Art eine kurze Reihenfolge von Kandidaten (`NACH_ABLAUF`). Kandidaten sind NUR Arten, die ohne Gegenstand starten und von selbst
//     ablehnen, wenn es nichts zu tun gibt („kein Follow-up fällig“, „Inbox leer“, „keine offene Karte“) — `OHNE_ARBEIT_KEIN_START`.
//   · Vorgeschlagen wird der ERSTE Kandidat, der jetzt wirklich starten würde: der Server fragt dafür dieselbe Stelle wie ein Start
//     (`schritteFuer` der Art — liest nur, schreibt nichts) und nennt Art, Titel und Zahl der Einträge. Sonst kein Vorschlag (nichts erfinden).
//   · Nie ein anderer Bereich (der Modus wechselt nur per Schalter), nie eine Art, die schon läuft, nie die gerade beendete.
//   · Nur Vorschlag: gestartet wird erst per Klick über die vorhandene Route (`POST /api/manni/ablauf` `starten`).
// Wächter: tests/manni-assists-1912.test.ts.

import type { AblaufBereich } from './typen';

/** Arten, deren Start von selbst ablehnt, wenn nichts zu tun ist — nur sie taugen als Vorschlag. */
export const OHNE_ARBEIT_KEIN_START: readonly string[] = [
  'power-hour', 'followup-runde', 'qualifizierung-runde', 'pipeline-review', 'netzwerk-runde', 'forderungs-lauf', 'rechnungs-lauf',
  'fristen-durchgang', 'lieferwoche', 'inbox-durchgang', 'inbox-durchgang-privat', 'freigaben-durchgang', 'freigaben-durchgang-privat',
  // 22.12. (Vertrieb geschärft)
  'termine-nachbereiten', 'angebote-runde', 'empfehlung-runde', 'wiedervorlage-runde', 'linkedin-runde',
];

/** Beendete Art → Kandidaten in dieser Reihenfolge (Kennungen aus lib/ablauf/arten — nie ändern). */
export const NACH_ABLAUF: Readonly<Record<string, readonly string[]>> = {
  // Vertrieb: nach den Anrufen die fälligen Follow-ups, dann die Leads; nach den Follow-ups die Leads, dann die Deals.
  'power-hour': ['followup-runde', 'qualifizierung-runde'],
  'followup-runde': ['qualifizierung-runde', 'pipeline-review'],
  'qualifizierung-runde': ['followup-runde', 'pipeline-review'],
  'pipeline-review': ['followup-runde'],
  'netzwerk-runde': ['followup-runde'],
  'termin-vorbereiten': ['followup-runde'],
  'event-nachbereiten': ['followup-runde'],
  'termine-nachbereiten': ['followup-runde', 'angebote-runde'],
  'angebote-runde': ['followup-runde', 'wiedervorlage-runde'],
  'wiedervorlage-runde': ['followup-runde', 'linkedin-runde'],
  'linkedin-runde': ['followup-runde'],
  'empfehlung-runde': ['followup-runde'],
  // Tag: erst die Inbox, dann die Freigaben.
  'tag-starten': ['inbox-durchgang', 'freigaben-durchgang'],
  // 22.12. (A4): nach dem Morgen die Freigaben, dann die Follow-ups bzw. die Inbox.
  morgen: ['freigaben-durchgang', 'followup-runde', 'inbox-durchgang'],
  'morgen-privat': ['freigaben-durchgang-privat', 'inbox-durchgang-privat'],
  'inbox-durchgang': ['freigaben-durchgang', 'followup-runde'],
  'woche-planen': ['freigaben-durchgang'],
  wochenabschluss: ['freigaben-durchgang'],
  // Finanzen: nach dem Stellen die überfälligen Forderungen; nach dem Monat beides.
  'rechnungs-lauf': ['forderungs-lauf'],
  monatsabschluss: ['rechnungs-lauf', 'forderungs-lauf'],
  'forderungs-lauf': ['freigaben-durchgang'],
  // Lieferung und Unternehmen.
  'mandat-start': ['lieferwoche'],
  lieferwoche: ['rechnungs-lauf'],
  'fristen-durchgang': ['freigaben-durchgang'],
  // Privat.
  'tag-starten-privat': ['inbox-durchgang-privat', 'freigaben-durchgang-privat'],
  'inbox-durchgang-privat': ['freigaben-durchgang-privat'],
  'tages-check-in': ['freigaben-durchgang-privat'],
  'woche-privat': ['freigaben-durchgang-privat'],
};

/** Die Kandidaten nach einer beendeten Art (rein) — ohne die Art selbst und ohne das, was schon läuft. */
export function kandidatenNach(art: string, laeuft: readonly string[] = []): string[] {
  return (NACH_ABLAUF[art] ?? []).filter(k => k !== art && !laeuft.includes(k) && OHNE_ARBEIT_KEIN_START.includes(k));
}

/** Was die Oberfläche bekommt: Art (Kennung), Titel der Art, wie viele Einträge warten. Nie ein Name, nie ein Betrag. */
export interface NaechsterAblauf { art: string; bereich: AblaufBereich; titel: string; anzahl: number }

/** Der Satz am Knopf (rein). */
export const naechsterSatz = (n: Pick<NaechsterAblauf, 'titel' | 'anzahl'>): string => `${n.titel} — ${n.anzahl} ${n.anzahl === 1 ? 'Eintrag wartet' : 'Einträge warten'}`;
