// ─── Privat-Umzug: welcher Bestand gehört wohin (PRIVAT_APP_BESTAENDE.md, 27.11.) ─────────────────────────────────────────
// Rein. Reihenfolge zählt: die erste passende Zeile gewinnt. Unbekannte Namen werden NICHT übernommen (Bericht „unbekannt“) und
// bleiben im Business. Neue Bestände: hier eintragen (Wächter tests/privat-umzug-regeln.test.ts prüft, dass jede `regel` existiert).

import type { Einteilung, Klasse } from './typen';

type Zeile = [RegExp, Klasse, string, string?];

const ZEILEN: Zeile[] = [
  // ── System zuerst (Konten gesondert, Protokolle beginnen neu) ──
  [/^konten$/, 'gemischt', 'nur die Konten der Inhaber und vollen Haushaltsmitglieder (Hash, Salz, zweiter Faktor bleiben)', 'konten'],
  [/^(aenderungsprotokoll|leseprotokoll|ki-protokoll)--/, 'system', 'Protokoll-Kette bleibt als Nachweis; die private Instanz beginnt ihre eigene'],
  [/^(anmeldungen|aenderungen|protokoll-siegel|protokoll-pruefung)$/, 'system', 'Protokoll-Kette bleibt als Nachweis; die private Instanz beginnt ihre eigene'],
  [/^(ki-einstellungen|ki-verbrauch|ki-stand)$/, 'system', 'je Instanz'],
  [/^datenschutz-/, 'system', 'je Instanz eigene Einrichtung'],
  [/^absichten--/, 'system', 'muss vor dem Umzug abgeschlossen sein'],
  [/^(whoop-oauth-zustand|google-oauth-zustand|oauth-states|calendar-cache|kalender-sicherung|telegram|performance|dashboard|startflaeche)$/, 'system', 'flüchtig bzw. je Instanz neu'],
  [/^(fokus-laufend|arbeitsmodus|onboarding|performance|heute-top3)(--.*)?$/, 'system', 'flüchtig bzw. je Instanz neu'],
  [/^brain-/, 'system', 'abgeleitet bzw. Einstellung je Instanz'],
  [/^(agent-log|agents-config|client-fehler|nutzung|anwesenheit|arbeitsplatz|labels|ordnung|filter|spaces|willkommen|tagesstart|bauzeit|fokus-regler|demo-instanz|anfragen-ergebnis|umgezogen)$/, 'system', 'Riegel, Einstellungen, Zähler'],
  [/^hoi-/, 'system', 'Lagebild je Instanz'],
  [/^apple-mail-cache$/, 'weg', 'private Mac-Mail (iCloud-Mail kommt nicht mit)'],

  // ── Rein privat ──
  [/^(vitals|sport|journal|health-log|haut|streak|tageslauf|gesundheitszeit|erholung)(--.*)?$/, 'privat', 'persönlich (Erholung = Gesundheit, Art. 9)'],
  [/^gesundheit-/, 'privat', 'Gesundheit (Art. 9)'],
  [/^(ernaehrung|ernaehrung-vorschlag|kompass|grundlage|apple-reminders-cache|apple-contacts-cache)$/, 'privat', 'privat'],
  [/^(whoop-verbindung|whoop-stand|familie|nordstern|wochen-check|monats-check|paar-chat|paar-gespraeche|paar-reden|paar-reden-abschrift|paar-zukunft|familienrunde|paar-start|maki-spiele|privat-index|privat-score|routinen-person|icloud-verbindung|haushalt-chef)--/, 'privat', 'privat'],
  [/^kalender-icloud(--.*)?$/, 'privat', 'iCloud gehört der privaten Instanz'],
  [/^haushalt-[a-z]+--/, 'privat', 'Haushaltsfinanzen'],
  [/^import-kd-finanz-/, 'privat', 'Import-Kopie der Selbstständigkeit'],

  // ── Gemischt (Teilregeln) ──
  [/^tasks$/, 'gemischt', 'Aufgaben nach Space', 'aufgaben'],
  [/^aufgaben-dateien--/, 'gemischt', 'Dateien folgen ihrer Aufgabe', 'aufgaben-dateien'],
  [/^(ziele|ziele-eigen)(--.*)?$/, 'gemischt', 'Ziele nach Bereich', 'ziele'],
  [/^meilensteine$/, 'gemischt', 'Meilensteine nach Bereich', 'meilensteine'],
  [/^meilenstein-raum--/, 'gemischt', 'folgt dem Meilenstein', 'meilenstein-raum'],
  [/^routinen$/, 'gemischt', 'Routinen und Blöcke nach Bereich', 'routinen'],
  [/^(zeit|wochenplan)(--.*)?$/, 'gemischt', 'Zeit nach Space, Fokus-Blöcke der Selbstständigkeit privat', 'zeit'],
  [/^finanzen-plan--/, 'gemischt', 'Finanzplan ohne Business-Achsen; Gehalt/Darlehen als Handwerte', 'finanzplan-dokument'],
  [/^finanzplan$/, 'gemischt', 'Konten, Rechnungen, Zahlungen nach Gesellschaft', 'finanzplan-datei'],
  [/^liquiplan$/, 'gemischt', 'Planposten nach Firma', 'liquiplan'],
  [/^buchungen$/, 'gemischt', 'Buchungen nach Ort', 'buchungen'],
  [/^business-abschluesse$/, 'gemischt', 'Monatsabschlüsse nach Firma', 'abschluesse'],
  [/^steuern$/, 'gemischt', 'Selbstständigkeit und Privat privat', 'steuern'],
  [/^finanzchef-einstellung$/, 'gemischt', 'Angaben der Selbstständigkeit privat', 'finanzchef-einstellung'],
  [/^crm$/, 'gemischt', 'Mandate, Deals, Angebote der Selbstständigkeit privat; Kunden beider Seiten nur Rechnungsdaten', 'crm'],
  [/^kontakte$/, 'gemischt', 'Personen der Selbstständigkeit privat; beide Seiten nur Rechnungsdaten', 'kontakte'],
  [/^gesellschaften--/, 'gemischt', 'Eintrag der Selbstständigkeit privat', 'gesellschaften'],
  [/^crm-dateien--/, 'gemischt', 'Unterlagen folgen ihrem Bezug', 'crm-dateien'],
  [/^crm-sperrliste--/, 'gemischt', 'bleibt; für umgezogene Personen zusätzlich privat (neu gerechnet)', 'sperrliste'],
  [/^kalender-bezug$/, 'gemischt', 'iCloud-Seite privat, Google-Seite business', 'kalender-bezug'],
  [/^kalender-einstellungen$/, 'gemischt', 'je Kalender nach Space', 'kalender-einstellungen'],
  [/^oauth-tokens$/, 'gemischt', 'WHOOP privat, Rest business', 'oauth-tokens'],
  [/^(postfaecher|postfach-zugang|imap-stand|imap-text)--/, 'gemischt', 'private Postfächer fallen weg', 'postfach'],
  [/^meldungen--/, 'gemischt', 'Meldungen nach Ziel', 'meldungen'],
  [/^flaeche(--.*)?$/, 'gemischt', 'Layouts je Seite', 'flaeche'],
  [/^agenten-einstellung--/, 'gemischt', 'Privat-Heads je Person privat, Business-Heads bleiben', 'agenten-einstellung'],
  [/^(zoe-|jarvis-)/, 'business', 'die private Manni startet leer (Gespräche, Gedächtnis, Stapel bleiben im Business)'],
  [/^planung-neustart--/, 'business', 'Archiv-Läufe „Neu anfangen“ bleiben als Nachweis im Business'],
];

export function einteilen(name: string): Einteilung {
  for (const [re, klasse, grund, regel] of ZEILEN) if (re.test(name)) return { klasse, grund, ...(regel ? { regel } : {}) };
  // Alles, was eindeutig Business ist (CRM-Nebenbestände, Google, Gmail, WhatsApp, Inbox, Index, Bauplan …), bleibt — ohne Liste zu führen:
  // ein Name, den wir nicht kennen, kommt NIE in die private Instanz.
  return { klasse: 'unbekannt', grund: 'nicht in der Bestandsaufnahme — bleibt im Business, kommt nicht mit' };
}

/** Bekannte Business-Bestände (nur für den Bericht: „business“ statt „unbekannt“). */
const BUSINESS = /^(crm-|kunden$|netzwerk|prospects$|stammdaten$|buchung--|team--|kemaris-calendar$|kalender-google--|kalender-umzug-sicherung--|google-verbindung--|gmail-|whatsapp-|inbox-|m365-postfach$|microsoft-inbox$|backlog$|planung-einheiten--|kapazitaet|finanzchef$|finance$|business-|traktion-|events-geloescht$|kennung-alias--|uebergabe-journal--|netzwerken-|visitenkarten--|wochenplan-uebernahme$)/;

export function bestandEinteilen(name: string): Einteilung {
  const e = einteilen(name);
  if (e.klasse === 'unbekannt' && BUSINESS.test(name)) return { klasse: 'business', grund: 'Business' };
  return e;
}

/** Bestandsnamen, die wir lesen (`<name>.json` im Datenordner). */
export const BESTAND_NAME = /^[a-z0-9][a-z0-9-]*(--[a-z0-9][a-z0-9.@_-]*)*$/;
