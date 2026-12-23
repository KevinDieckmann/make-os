// ─── MAKE OS — Welche Hintergrund-Läufe in welcher Instanz-Art laufen (27.11., Private App Etappe 1) ───────────────────────────────
// Rein, ohne Abhängigkeiten. Der Takt (app/api/manni/takt, lib/manni/takt.ts `sperrenFiltern`, lib/kalender/takt-jobs.ts) fragt NUR hier:
//   privat   — keine Heads, keine Markttraktion/CRM-Signale, keine Postfächer (Gmail, IMAP), kein WhatsApp, kein Google, kein Brevo, kein Social,
//              keine Prozesse/Website-Eingänge, kein Business-Tagesstand.
//   business — kein Gesundheits-Takt, keine Schlaf-Hilfe, kein WHOOP, keine iCloud-Verbindungen je Person.
//   voll     — alles wie bisher.
// Neuer Lauf, der nur einem Bereich dient → hier eintragen (Wächter tests/instanz-art.test.ts).

import { instanzArt, type InstanzArt } from './art';

/** Agenten-Aufträge (`auftrag.name`) bzw. Takt-Jobs, die nur ins Business gehören. */
export const LAEUFE_NUR_BUSINESS: readonly string[] = [
  // Agenten der Warteschlange
  'markttraktion', 'head-sales', 'head-marketing', 'head-event', 'funde',
  // Takt-Jobs der Route (Namen nur hier)
  'crm-signale', 'gmail', 'postfach', 'whatsapp', 'kampagnen-motor', 'brevo', 'social', 'inbox-vorschlaege', 'prozesse', 'website-eingaenge', 'followup-regeln', 'manni-ausloeser', 'meeting-auswertung',
  'business-tagesstand', 'kalender-google',
  // Schritte des Morgenlaufs (app/api/tagesstart, 29.11. Go-live privat) — Angebote, Mahnungen, Rechnungen, Mandate-Laufzeit bleiben (Selbstständigkeit)
  'produkte-papierkorb', 'produkte-fortschritt', 'event-nachfassen', 'fulfillment', 'crm-papierkorb', 'gesellschaften', 'head-recht', 'manni-runde',
  'kapazitaet-aufraeumen', 'wochenplan-festhalten',
];
/** … und die nur ins Private gehören. */
export const LAEUFE_NUR_PRIVAT: readonly string[] = ['gesundheit', 'whoop', 'schlaf', 'kalender-icloud-person'];

/** Läuft dieser Lauf in dieser Art? Unbekannte Namen: ja (gemeinsame Läufe — Tageslauf, Morgen, Brain, Löschfristen …). */
export function laufInArt(name: string, art: InstanzArt = instanzArt()): boolean {
  if (art === 'privat') return !LAEUFE_NUR_BUSINESS.includes(name);
  if (art === 'business') return !LAEUFE_NUR_PRIVAT.includes(name);
  return true;
}
