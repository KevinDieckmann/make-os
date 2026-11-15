// ─── Brevo — Feldplan der Homepage-Leads (rein, client-sicher, 15.11.2026) ─────────────────────────────────────────────────────────
// Kevin 15.11.: „Die Mail-Strecken laufen in Brevo, MAKE OS liefert dafür alles, was an Daten möglich ist.“ Hier steht NUR der Plan als Daten:
// welches Feld es gibt, wie es in Brevo heißt (Vorgabe, je Instanz änderbar über `leadFelder` in den Brevo-Einstellungen), welche Art es dort
// haben muss und wie es geschrieben wird. Gerechnet wird in lib/brevo/lead-daten.ts. Keine Abhängigkeiten (auch lib/brevo/einstellungen.ts liest hier).
//
// Zwei Gruppen:
//   vorhanden  Felder, die es am 15.11.2026 im Brevo-Konto der ersten Instanz gab (gelesen über GET /v3/contacts/attributes).
//   neu        Felder, die dort noch FEHLEN. MAKE OS legt in Brevo nichts an (Regel 14.11.: jede Änderung in Brevo braucht die Freigabe) —
//              ein Feld wird erst gesendet, wenn Brevo es kennt (Abfrage der Attribute beim Senden), bis dahin steht es unter „fehlt in Brevo“.
// Die Namen und Auswahl-Werte sind die der ersten Instanz und deshalb nur VORGABE: eine andere Instanz trägt ihre eigenen ein; was Brevo nicht
// kennt, wird weggelassen und im Probelauf genannt (nie geraten, nie ein Fehler).

/** Art eines Attributs in Brevo, wie MAKE OS sie braucht (aus `category`/`type` der Brevo-Antwort, `attributArt` in lead-daten.ts). */
export type AttributArt = 'text' | 'zahl' | 'datum' | 'ja-nein' | 'auswahl' | 'mehrfach';

/**
 * Wie ein Feld geschrieben wird:
 *   immer     MAKE OS führt (Kevin 13.11.: „CRM bleibt in MAKE OS“) — der Wert wird gesetzt.
 *   leer      Erstkontakt-Felder (Leadkanal, Quelle, Zuständig): nur, wenn in Brevo noch nichts steht.
 *   rang      Auswahl mit Reihenfolge (Lifecycle, Kontaktbasis): nur aufwärts, nie zurück; Werte außerhalb der Reihenfolge bleiben stehen.
 *   vereinen  Mehrfachauswahl (Interesse): dazu, nie etwas wegnehmen.
 *   plus      Zähler (Vorlagen-Anzahl): der Stand in Brevo + 1.
 */
export type FeldModus = 'immer' | 'leer' | 'rang' | 'vereinen' | 'plus';

export interface LeadFeldDef {
  /** Schlüssel in MAKE OS (nie ändern — er steht in Einstellungen). */
  key: string;
  /** Vorgabe für den Namen des Kontakt-Attributs in Brevo. */
  name: string;
  art: AttributArt;
  modus: FeldModus;
  /** Fehlte am 15.11.2026 in Brevo (Liste „fehlt in Brevo“). */
  neu?: true;
  /** Wofür das Feld in den Strecken gut ist — ein Satz für die Vorschau. */
  wozu: string;
}

const F = (key: string, name: string, art: AttributArt, modus: FeldModus, wozu: string): LeadFeldDef => ({ key, name, art, modus, wozu });
const N = (key: string, name: string, art: AttributArt, modus: FeldModus, wozu: string): LeadFeldDef => ({ key, name, art, modus, neu: true, wozu });

export const LEAD_FELDER: readonly LeadFeldDef[] = [
  // ── Kontaktangaben (aus der Akte in MAKE OS, nie aus dem Formular direkt) ──
  F('vorname', 'VORNAME', 'text', 'immer', 'Anrede in jeder Mail'),
  F('nachname', 'NACHNAME', 'text', 'immer', 'Anrede in jeder Mail'),
  F('firma', 'FIRMA', 'text', 'immer', 'Firma der Person'),
  F('position', 'JOB_TITLE', 'text', 'immer', 'Position, wenn in der Akte'),
  F('telefon', 'SMS', 'text', 'immer', 'Mobilnummer — nur, wenn angegeben und international schreibbar'),
  F('extId', 'EXT_ID', 'text', 'immer', 'Kontakt-Kennung aus MAKE OS für den Rückweg'),
  F('owner', 'OWNER', 'text', 'leer', 'Zuständige Person (Vorname des Kontos)'),
  // ── Herkunft ──
  F('leadkanal', 'LEADKANAL', 'auswahl', 'leer', 'Erster Kanal des Leads'),
  F('quelle', 'QUELLE', 'text', 'leer', 'Herkunft des Knopfs bzw. der Seite'),
  F('interesse', 'INTERESSE', 'mehrfach', 'vereinen', 'Thema für die Strecke — aus Check-Art, schwächerem Wert oder Thema der Vorlage'),
  F('lifecycle', 'LIFECYCLE', 'auswahl', 'rang', '„Interessent“ nach Check, Vorlage, Nachricht, Termin · „Kunde“ nach Kauf'),
  F('kontaktbasis', 'KONTAKTBASIS', 'auswahl', 'rang', '„Opt-in“ nach bestätigtem Newsletter · „Kunde“ nach Kauf'),
  // ── Check ──
  F('branche', 'BRANCHE', 'text', 'immer', 'Profilfrage Branche (Bezeichnung der gewählten Antwort)'),
  F('mitarbeiter', 'MITARBEITER', 'text', 'immer', 'Profilfrage Größe (Bezeichnung der gewählten Antwort)'),
  F('checkStufe', 'CHECK_STUFE', 'text', 'immer', 'Stufe des Ergebnisses'),
  F('checkPunkte', 'CHECK_PUNKTE', 'zahl', 'immer', 'Gesamtwert des Ergebnisses (0 bis 100)'),
  F('checkDatum', 'CHECK_DATUM', 'datum', 'immer', 'Tag des Ergebnisses'),
  F('stufe', 'STUFE', 'auswahl', 'immer', 'Lead-Bewertung des Checks (A, B, C)'),
  F('score', 'SCORE', 'zahl', 'immer', 'Punkte der Lead-Bewertung'),
  F('stufeGrund', 'STUFE_GRUND', 'text', 'immer', 'Woher die Bewertung kommt (ein Satz aus Zahlen)'),
  // ── Newsletter ──
  F('optinDatum', 'OPTIN_DATUM', 'datum', 'immer', 'Tag der Bestätigung (Double-Opt-in)'),
  F('optinQuelle', 'OPTIN_QUELLE', 'text', 'immer', 'Wo die Anmeldung herkam'),
  F('doppeltOptin', 'DOUBLE_OPT-IN', 'auswahl', 'immer', 'Bestätigt über den Link aus MAKE OS'),
  // ── Sperre ──
  F('werbesperre', 'WERBESPERRE', 'ja-nein', 'immer', 'Aus MAKE OS; nie zurück auf „nein“'),
  // ── Noch nicht in Brevo (Stand 15.11.) ──
  N('checkArt', 'CHECK_ART', 'text', 'immer', 'kurz, ausführlich oder der zweite Check — damit die Strecke verzweigen kann'),
  N('checkSichtbarkeit', 'CHECK_SICHTBARKEIT', 'zahl', 'immer', 'Wert „Sichtbarkeit“ des zweiten Checks'),
  N('checkVertrieb', 'CHECK_VERTRIEB', 'zahl', 'immer', 'Wert „Vertrieb“ des zweiten Checks'),
  N('checkHebel', 'CHECK_HEBEL', 'text', 'immer', 'Der schwächste Bereich — für persönliche Mails'),
  N('checkStrategie', 'CHECK_STRATEGIE', 'zahl', 'immer', 'Bereichswert Strategie'),
  N('checkKi', 'CHECK_KI', 'zahl', 'immer', 'Bereichswert KI'),
  N('checkAutomatisierung', 'CHECK_AUTOMATISIERUNG', 'zahl', 'immer', 'Bereichswert Automatisierung'),
  N('checkDaten', 'CHECK_DATEN', 'zahl', 'immer', 'Bereichswert Daten'),
  N('checkTeam', 'CHECK_TEAM', 'zahl', 'immer', 'Bereichswert Team'),
  N('terminDatum', 'TERMIN_DATUM', 'datum', 'immer', 'Tag des Termins'),
  N('terminArt', 'TERMIN_ART', 'text', 'immer', 'Titel der Buchungsseite'),
  N('terminStatus', 'TERMIN_STATUS', 'text', 'immer', 'angefragt, bestätigt, abgesagt — liefert den Ausstieg „Termin schon gebucht“'),
  N('vorlageLetzte', 'VORLAGE_LETZTE', 'text', 'immer', 'Titel der zuletzt angeforderten Vorlage'),
  N('vorlagenAnzahl', 'VORLAGEN_ANZAHL', 'zahl', 'plus', 'Wie viele Vorlagen jemand geholt hat'),
  N('bausteinLetzter', 'BAUSTEIN_LETZTER', 'text', 'immer', 'Titel des zuletzt bestellten Bausteins'),
  N('anfrageAnlass', 'ANFRAGE_ANLASS', 'text', 'immer', 'Anlass der Nachricht (Kennung des Formulars)'),
  N('anrede', 'ANREDE', 'text', 'immer', 'Sie oder Du je Kontakt'),
  N('marke', 'MARKE', 'text', 'leer', 'Unter welcher Marke der Lead kam — für Absender und Ton'),
  N('umsatzKlasse', 'UMSATZ_KLASSE', 'text', 'immer', 'Profilfrage Umsatz (Bezeichnung der gewählten Antwort)'),
  N('ziel', 'ZIEL', 'text', 'immer', 'Profilfrage Ziel (Bezeichnung der gewählten Antwort)'),
  N('startup', 'STARTUP', 'ja-nein', 'immer', 'Zusatzfrage Start-up'),
];

export const LEAD_FELD_SCHLUESSEL: readonly string[] = LEAD_FELDER.map(f => f.key);
export const leadFeld = (key: string): LeadFeldDef | undefined => LEAD_FELDER.find(f => f.key === key);

/** Bereichswerte des Checks → Feld-Schlüssel (nur diese fünf; „Robotik“ zählt nur in manchen Branchen und bleibt in MAKE OS). */
export const BEREICH_FELD: Readonly<Record<string, string>> = {
  strategie: 'checkStrategie', ki: 'checkKi', automatisierung: 'checkAutomatisierung', daten: 'checkDaten', team: 'checkTeam',
};

/**
 * Auswahl-Werte in Brevo (Vorgabe der ersten Instanz, je Instanz änderbar über `leadWerte`): Wert-Schlüssel → Bezeichnung in Brevo bzw. deren
 * Anfang (ein Leadkanal heißt dort z. B. „K10 …“ — verglichen wird die ganze Bezeichnung ODER ihr Anfang bis zum ersten Leerzeichen).
 */
export const LEAD_WERTE_VORGABE: Readonly<Record<string, string>> = {
  'leadkanal.check': 'K10', 'leadkanal.termin': 'K10', 'leadkanal.nachricht': 'K10',
  'leadkanal.vorlage': 'K14', 'leadkanal.baustein': 'K14', 'leadkanal.newsletter': 'K9',
  'interesse.sichtbarkeit': 'Sichtbarkeit', 'interesse.vertrieb': 'Vertrieb', 'interesse.innovation': 'Innovation', 'interesse.gastro': 'Gastro',
  'lifecycle.interessent': 'Interessent', 'lifecycle.kunde': 'Kunde', 'lifecycle.werbesperre': 'Werbesperre',
  'kontaktbasis.optin': 'Opt-in', 'kontaktbasis.kunde': 'Kunde',
  'stufe.A': 'A', 'stufe.B': 'B', 'stufe.C': 'C',
  'doppeltOptin.ja': 'Yes',
};
export const LEAD_WERT_SCHLUESSEL: readonly string[] = Object.keys(LEAD_WERTE_VORGABE);

/**
 * Reihenfolge für `rang` (Bezeichnungen wie in Brevo, klein verglichen): ein Feld steigt nur. Steht in Brevo ein Wert, der hier fehlt
 * (z. B. „Später“, „Nicht passend“, „Werbesperre“), bleibt er stehen — das hat ein Mensch entschieden.
 */
export const RANG: Readonly<Record<string, readonly string[]>> = {
  lifecycle: ['Recherchiert', 'Kontaktiert', 'Interessent', 'Qualifiziert', 'Kunde', 'Fan/Empfehler'],
  kontaktbasis: ['kalt recherchiert', 'Geschäftskontakt', 'persönlich bekannt', 'Opt-in', 'Kunde'],
};
