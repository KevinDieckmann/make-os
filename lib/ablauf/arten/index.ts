// ─── Ablauf-Arten: der Katalog (18.12., Paket F1) — je Art EINE Datei in diesem Ordner, hier EINE Zeile. ───────────────────────────────────
// Fach-Pakete (A1–A7) legen ihre Arten als Datei an und tragen sie hier ein. Der Kern (lib/ablauf/server.ts) kennt keine Art beim Namen.
// Regeln: eine Art gehört zu GENAU einem Bereich (business | privat) — sie startet nur in der Sicht ihres Bereichs; `art` ist eine feste
// Kennung (nie ändern, sie steht in gespeicherten Abläufen).

import type { AblaufArt, AblaufArtKurz, AblaufBereich } from '../typen';
import { POWER_HOUR } from './power-hour';
import { FOLLOWUP_RUNDE } from './followup-runde';
import { PIPELINE_REVIEW } from './pipeline-review';
import { QUALIFIZIERUNG_RUNDE } from './qualifizierung-runde';
import { FORDERUNGS_LAUF } from './forderungs-lauf';
import { RECHNUNGS_LAUF } from './rechnungs-lauf';
import { MONATSABSCHLUSS } from './monatsabschluss';
import { TAGES_CHECK_IN } from './tages-check-in';
import { GESUNDHEIT_EINRICHTEN } from './gesundheit-einrichten';
import { WOCHEN_RUECKBLICK_PRIVAT } from './wochen-rueckblick-privat';
import { WOCHE_PLANEN } from './woche-planen';
import { WOCHE_PRIVAT } from './woche-privat';
import { ZIELE_REVIEW } from './ziele-review';
import { ZIELE_REVIEW_PRIVAT } from './ziele-review-privat';
import { TERMIN_VORBEREITEN } from './termin-vorbereiten';
import { FRISTEN_DURCHGANG } from './fristen-durchgang';
import { FREIGABEN_DURCHGANG } from './freigaben-durchgang';
import { FREIGABEN_DURCHGANG_PRIVAT } from './freigaben-durchgang-privat';
// 18.12. (A4): Lieferung und Prozesse.
import { LIEFERWOCHE } from './lieferwoche';
import { MANDAT_START } from './mandat-start';
import { PROZESS_VORBEREITEN } from './prozess-vorbereiten';
import { TAG_STARTEN } from './tag-starten';
import { TAG_STARTEN_PRIVAT } from './tag-starten-privat';
import { INBOX_DURCHGANG } from './inbox-durchgang';
import { INBOX_DURCHGANG_PRIVAT } from './inbox-durchgang-privat';
import { NETZWERK_RUNDE } from './netzwerk-runde';
import { EVENT_VORBEREITEN } from './event-vorbereiten';
import { EVENT_NACHBEREITEN } from './event-nachbereiten';
import { TERMINE_NACHBEREITEN } from './termine-nachbereiten';
import { ANGEBOTE_RUNDE } from './angebote-runde';
import { EMPFEHLUNG_RUNDE } from './empfehlung-runde';
import { WIEDERVORLAGE_RUNDE } from './wiedervorlage-runde';
import { LINKEDIN_RUNDE } from './linkedin-runde';
// 22.12. (MANNI_5X_PLAN A4): Morgen mit Manni.
import { MORGEN_BUSINESS } from './morgen';
import { MORGEN_PRIVAT } from './morgen-privat';
import { WOCHENABSCHLUSS } from './wochenabschluss';

export const ABLAUF_ARTEN: readonly AblaufArt[] = [
  POWER_HOUR,
  WOCHE_PLANEN,
  WOCHE_PRIVAT,
  ZIELE_REVIEW,
  ZIELE_REVIEW_PRIVAT,
  TERMIN_VORBEREITEN,
  FOLLOWUP_RUNDE,
  PIPELINE_REVIEW,
  QUALIFIZIERUNG_RUNDE,
  FORDERUNGS_LAUF,
  RECHNUNGS_LAUF,
  MONATSABSCHLUSS,
  TAGES_CHECK_IN,
  WOCHEN_RUECKBLICK_PRIVAT,
  FRISTEN_DURCHGANG,
  FREIGABEN_DURCHGANG,
  FREIGABEN_DURCHGANG_PRIVAT, // Gegenprüfung 18.12. (Punkt 3)
  LIEFERWOCHE,
  MANDAT_START,
  PROZESS_VORBEREITEN,
  TAG_STARTEN, TAG_STARTEN_PRIVAT, INBOX_DURCHGANG, INBOX_DURCHGANG_PRIVAT, // A5b (18.12.)
  NETZWERK_RUNDE, EVENT_VORBEREITEN, EVENT_NACHBEREITEN, // A3 (18.12.)
  TERMINE_NACHBEREITEN, ANGEBOTE_RUNDE, EMPFEHLUNG_RUNDE, WIEDERVORLAGE_RUNDE, LINKEDIN_RUNDE, // Vertrieb geschärft (22.12.)
  MORGEN_BUSINESS, MORGEN_PRIVAT, // Morgen mit Manni (22.12., A4)
  WOCHENABSCHLUSS, // Wochenabschluss Business (23.12.)
  GESUNDHEIT_EINRICHTEN, // Gesundheit einrichten (25.12.)
];

/** Die Art zu einer Kennung — oder null. */
export const ablaufArt = (art: unknown): AblaufArt | null => ABLAUF_ARTEN.find(a => a.art === art) ?? null;
/** Die Arten eines Bereichs. */
export const artenImBereich = (bereich: AblaufBereich): AblaufArt[] => ABLAUF_ARTEN.filter(a => a.bereich === bereich);
/** Kurzform ohne Funktionen (Antworten, Werkzeug-Beschreibung). */
export const artKurz = (a: AblaufArt): AblaufArtKurz => ({ art: a.art, bereich: a.bereich, titel: a.titel, beschreibung: a.beschreibung, aktionen: a.aktionen });
