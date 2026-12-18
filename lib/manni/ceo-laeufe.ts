// ─── Manni als digitaler CEO: die festen Läufe (13.12., MANNI_PLAN.md › 8) ──────────────────────────────────────────────────
// Entscheidung des Inhabers 13.12.: „MAKE OS wird dann zum digitalen CEO … nichts, was privat ist … die Sales-Zahlen kommen über das Akquise-System.“
//
// Kein zweiter Hintergrund-Mechanismus: jeder Lauf ist eine Hintergrundaufgabe (lib/agenten/plan-server.ts `planen`) beim Business-Head
// CEO-Office (`strategie`) — Manni führt das Gespräch, der Head arbeitet die Läufe im Takt ab, Ergebnisse kommen als Thread + Stapel-Karte.
// Die Vorlagen sind neutral (Platform-Regel): kein Name, keine Firma, keine Zahl — der Lauf liest die Anleitung zur Laufzeit aus dem Brain
// (`ANLEITUNG`, Abschnitt je Lauf), die Haltung aus `HALTUNG`, Lernregeln aus `LERNREGELN`. Fehlt eine Notiz, arbeitet der Lauf mit dem
// Auftrag hier und sagt es im Ergebnis. Rein (Server und Browser). Wächter: tests/manni-ceo-laeufe.test.ts.

import type { Zeitplan } from '@/lib/agenten/typen';

/** Head, bei dem die Läufe liegen — Business, nie Privat. */
export const CEO_HEAD = 'strategie';
/** Notizen im Brain (Dateiname ohne .md — `lies_notiz` findet sie über den Namen). */
export const ANLEITUNG = 'gf_laeufe';
export const HALTUNG = 'gf_anweisungen';
export const LERNREGELN = 'gf_lernlog';

export interface CeoLauf {
  /** Feste Kennung (nie ändern). Im Plan erkannt über `titel` (`ceoLaufVon`) — die Kennung des Plans vergibt der Server. */
  kennung: 'morgen' | 'wochenstart' | 'check' | 'weekly';
  titel: string;
  /** Abschnitt in der Anleitung. */
  abschnitt: string;
  zeitplan: Zeitplan;
  /** Ein Satz für die Vorschau. */
  kurz: string;
  ziel: string;
  format: string;
}

const GEMEINSAM_GRENZEN = [
  'Nur Business — nie private Termine, Gesundheit, Familie oder Haushalt lesen oder nennen; ein privater Termin zählt höchstens als „belegt“.',
  'Nichts verlässt das System: keine Mail senden, nichts veröffentlichen, keine Termine mit Externen, nie zahlen, unterschreiben oder löschen.',
  'Aufgaben, Fristen und Entscheidungen nur als Vorschlag (create_task geht über den Stapel); offene Entscheidungen = eine Karte je Frage mit Empfehlung.',
  'Keine Zahl erfinden: jede Zahl mit Quelle und Rechenweg, Schätzungen als SCHÄTZUNG kennzeichnen; fehlt eine Quelle, das im Ergebnis sagen.',
  'Vertriebszahlen nur aus dem Wochenbericht des Akquise-Systems (steht im Kontext unter VERTRIEB; im Vault unter _App › AI Akquise › Vertrieb) — fehlt er, Lücke melden, nie schätzen.',
].join('\n- ');

const GEMEINSAM_QUELLEN = `Brain: Notiz „${ANLEITUNG}“ (Abschnitt siehe oben), Haltung „${HALTUNG}“, Lernregeln „${LERNREGELN}“ (oberster Block). ` +
  'MAKE OS: Aufgaben und Fristen (suche_arbeit), Business-Index und Kennzahlen, Ziele/Meilensteine, Kalender (freie_zeit), Business-Postfach (lies_postfach), Vertriebs- und Mandatslage.';

const STIL = 'Deutsch, Du-Form, Kernaussage zuerst. Warnungen als „🔴/🟠/🟡 Problem → warum gefährlich → was tun“. FAKT und ANNAHME trennen. Ende: „Nächster Schritt:“ mit genau einer Aktion.';

export const CEO_LAEUFE: readonly CeoLauf[] = [
  {
    kennung: 'morgen', titel: 'CEO · Morgen-Briefing', abschnitt: '1 · Morgen-Briefing',
    zeitplan: { art: 'wiederkehrend', rhythmus: 'taeglich', uhrzeit: '07:15' },
    kurz: 'Jeden Morgen: Fristen und Warnungen, Termine, Mails mit Antwortbedarf, eine wichtigste Aufgabe.',
    ziel: 'Das Morgen-Briefing für die Geschäftsführung: Fristen (Fristenwächter), Termine heute und morgen früh mit Vorbereitung, Business-Mails mit Antwortbedarf, eine Vertriebszeile, die eine wichtigste Aufgabe. Dienstag und Freitag zusätzlich Nachfassen (Wartendes > 5 Werktage), am 1. Werktag ein kurzer Monatsblock.',
    format: 'Höchstens 12 Zeilen (Samstag/Sonntag höchstens 6, nur 🔴/🟠, Termine und Fristen der nächsten 3 Tage). Reihenfolge: Warnliste · Termine · Antwort heute · Vertrieb · wichtigste Aufgabe · System. Ohne Neues: „Nichts Kritisches“.',
  },
  {
    kennung: 'wochenstart', titel: 'CEO · Wochenstart', abschnitt: '2 · Wochenstart',
    zeitplan: { art: 'wiederkehrend', rhythmus: 'woechentlich', uhrzeit: '08:19', tage: [1] },
    kurz: 'Montags: Cash-Lage mit Rechenweg und die Top 3 der Woche als Karte zum Bestätigen.',
    ziel: 'Teil A Cash: Eingänge, offene Forderungen mit Alter, Plan gegen Ist, Runway mit Rechenweg (ohne aktuellen Kontostand: SCHÄTZUNG und danach fragen). Teil B Woche: Top 3 der Woche (mindestens eine Umsatzaufgabe), je mit Wer, Bis, Erfolgskriterium — als EINE Karte zum Bestätigen; fehlende Aufgaben erst nach Klick. Dazu ein Absatz für den Vertrieb: Umsatzlücke und Zielzahl Erstgespräche.',
    format: 'Kurzbericht: Eingänge · Offen · Plan vs. Ist · Runway · Top 3 (Karte) · Vertrieb · Nächster Schritt.',
  },
  {
    kennung: 'check', titel: 'CEO · Vollständigkeits-Check', abschnitt: '3 · Vollständigkeits-Check',
    zeitplan: { art: 'wiederkehrend', rhythmus: 'woechentlich', uhrzeit: '16:37', tage: [4] },
    kurz: 'Donnerstags: Was in der Woche gesagt oder entschieden wurde und nirgends steht — höchstens fünf Lücken.',
    ziel: 'Jede Bitte, Zusage und Entscheidung der Woche (Gespräche mit Manni, Stapel-Entscheidungen) gegen Aufgaben, Ziele und Entscheidungen halten; Widersprüche zwischen Plan, Preisen, Zielen und Terminen mit beiden Quellen zeigen; Aufgaben ohne Wer/Bis/Erfolgskriterium und Überfälliges ohne Bewegung > 7 Tage finden.',
    format: 'Stimmig → ein Satz „Vollständig und stimmig“. Sonst höchstens 5 Lücken mit Ampel, je fehlende Aufgabe ein Vorschlag, je offene Entscheidung eine Karte, „Nächster Schritt:“.',
  },
  {
    kennung: 'weekly', titel: 'CEO · Weekly', abschnitt: '4 · Weekly',
    zeitplan: { art: 'wiederkehrend', rhythmus: 'woechentlich', uhrzeit: '14:49', tage: [5] },
    kurz: 'Freitags: Top 3 erledigt?, Kennzahlen, Vertrieb aus dem Akquise-Bericht, Blocker, Vorschlag Top 3 nächste Woche, ehrliches Tempo-Feedback.',
    ziel: 'Wochenbilanz: Top 3 erledigt mit Beleg (x von 3), was nicht und warum, offene Zusagen; Kennzahlen (Eingänge, Forderungen, Cash/Runway mit Rechenweg); Vertrieb (neue SQL, Erstgespräche, Angebote, Abschlüsse) NUR aus dem Wochenbericht des Akquise-Systems — fehlt er, Lücke melden; Blocker; Top 3 nächste Woche als Vorschlag mit Prognose; was NICHT tun; Tempo-Feedback; ein Verbesserungsvorschlag fürs System; Lern-Review.',
    format: 'Kopf „Weekly KW nn – x von 3 erledigt“, dann die Punkte in dieser Reihenfolge, je kurz; Top 3 nur als Karte.',
  },
];

/** Der Auftrag (Ziel · Format · Grenzen · Quellen — C3) für `planen`; ≤ 4.000 Zeichen (Wächter). */
export function ceoAuftrag(l: CeoLauf): string {
  return [
    `Du arbeitest als CEO-Office für die Geschäftsführung. Lies ZUERST im Brain die Notiz „${ANLEITUNG}“, Abschnitt „${l.abschnitt}“, dazu „${HALTUNG}“ (Haltung) und den obersten Block von „${LERNREGELN}“ — und halte dich daran. Fehlt eine Notiz, arbeite mit diesem Auftrag und sag es in einer Zeile.`,
    `ZIEL: ${l.ziel}`,
    `FORMAT: ${l.format} ${STIL}`,
    `GRENZEN:\n- ${GEMEINSAM_GRENZEN}`,
    `QUELLEN: ${GEMEINSAM_QUELLEN}`,
  ].join('\n\n');
}

/** Gehört eine Hintergrundaufgabe zu einem CEO-Lauf? Über den Titel (die Kennung des Plans vergibt der Server). */
export function ceoLaufVon(titel: string): CeoLauf | null {
  return CEO_LAEUFE.find(l => l.titel === titel) ?? null;
}
