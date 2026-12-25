// ─── Meldungen (Glocke oben rechts, 28.09. abends) — Schnittstelle ─────────────
// Kevin/Malin: „Wenn Kevin Malin eine Aufgabe zuteilt, bekommt sie eine Benachrichtigung —
// oben rechts leuchtet es rot.“ Gemeldet werden: Zuweisung an mich, Kommentar/Erwähnung,
// fällig/überfällig. Telegram ist mitgedacht (Kanal-Feld), kommt aber erst später.
//
// Diese Datei legt die Schnittstelle fest (Aufgaben-Umbau und Glocke wurden parallel gebaut).
// Umsetzung seit Paket „Glocke“ (B2): Speicher je Person `lib/meldungen/speicher.ts`, reine Regeln
// `lib/meldungen/regeln.ts`, Route `/api/meldungen`, Glocke `components/os/Glocke.tsx` im Kopf.

/** `zoe` (Paket C4): Manni hat eine Aufgabe vorbereitet — an die Auftraggeberin, `von: 'zoe'`.
 *  `buchung` (29.09., K4): neue Terminanfrage über eine Buchungsseite — an die Person der Seite.
 *  `kalender` (29.09., F1 #5): ein Kalender-Spiegel (Event, Date, Paar-Gespräch) ließ sich nicht nachziehen — an die
 *  Person, die die Änderung ausgelöst hat (lib/kalender/spiegel-server.ts `spiegelHinweiseMelden`). */
/**
 * `buchung-termin` (Restpunkte 29.09.): „… Termin im Kalender entfernen?“ zu einer Buchung (id = Buchungs-Kennung) — eigene
 * Erledigt-Regel „Termin gelöst“: erledigt, sobald die Buchung keinen Termin-Verweis mehr hat oder der Termin nicht mehr
 * im iCloud-Stand steht (lib/meldungen/regeln.ts `buchungenErledigen`).
 */
/** `kunden-link` (11.10.): Uploads über DENSELBEN Kunden-Link (Fulfillment) fallen in eine ungelesene Meldung zusammen. */
/** `prozess` (21.10., Prozesse C1): je Prozess und Art eine Meldung (Freigabe wartet, Fehler, Flutschutz, Budget, Notbremse) — id `<prozess>:<art>`. */
/** `buchung-bestaetigung` (14.11.): die automatische Termin-Bestätigung ging nicht (sicher) raus — eine Meldung je Buchung, bleibt bis gelesen. */
/** `waechter` (25.12., lib/manni/waechter.ts): ein eigener Kennzahl-Wächter hat angeschlagen — id = Kennung des Wächters (`wb-…` Business, `wp-…` Privat). */
export interface MeldungBezug { art: 'aufgabe' | 'buchung' | 'buchung-termin' | 'buchung-bestaetigung' | 'netzwerken' | 'kunden-link' | 'prozess' | 'team' | 'familie' | 'waechter'; id: string }
/**
 * `netzwerken` (02.10.): jemand hat dir beim Netzwerken einen Termin gebucht oder eine Person zugeteilt (Bezug `netzwerken` =
 * Kennung der Erfassung, eine Meldung je Erfassung) — gespeichert in der Glocke der anderen Person, das Pop-up zeigt sie einmal.
 */
/**
 * `sicherheit` (03.10.): etwas am eigenen Zugang hat sich geändert (Anmelde-Adresse hinzugefügt/zur Hauptadresse gemacht/entfernt) —
 * an das Konto selbst, damit eine fremde Änderung auffällt. Der Titel nennt die Adresse nur maskiert.
 */
/** `vertrag` (04.10. Nachtrag): „kündigen bis“ eines Vertrags im Gesellschafts-Register naht (Bezug = die Erinnerungs-Aufgabe). */
/** `verbindung` (08.10.): eine eigene Verbindung zu einem Dienst (WHOOP) ist getrennt — neu verbinden. */
/** `agenten` (09.10., Agenten-Bereich Paket 1): ein Lauf eines Heads bzw. Mitarbeiters ist fertig — Text neutral, ohne Inhalt; Link auf den Thread. */
/** `medien` (09.10., Paket 4c): ein Medium wartet auf deine Freigabe (Vier-Augen) bzw. ein KI-Video ist fertig — Text neutral, Link auf das Medium. */
/** `gesundheit` (09.10., Schlaf-Hilfe): die eigene Abend-Erinnerung zur Schlafenszeit — Titel IMMER neutral (keine Uhrzeit, keine Werte). */
/** `angebot` (25.10., Formulare): ein vom Vertrieb angefordertes Angebot ist verschickt bzw. wartet auf Freigabe — an die Inhaber; Telegram nur neutral. */
/** `familie` (27.11., Paar-Funktionen): Wertschätzung, gute Nachricht, Stress-Check oder Tagesfrage der Partnerin bzw. des Partners — Titel ohne Inhalt, nur Privat. */
/** `prozess` (21.10., Prozesse C1 „Laufen intern“): ein Prozess wartet auf eine Freigabe, braucht Hilfe (Fehler), hat Läufe zurückgehalten oder pausiert (Budget, Notbremse) — Titel ohne Inhalte, nur Business. */
/** `warteliste` (28.11., Landingpage der privaten App): neue Anfrage auf der Warteliste — an alle Inhaber, Titel ohne Namen/Adresse. */
import type { HinweisArt } from './hinweis-budget';

export type MeldungArt = 'zuweisung' | 'kommentar' | 'erwaehnung' | 'faellig' | 'ueberfaellig' | 'zoe' | 'buchung' | 'kalender' | 'netzwerken' | 'sicherheit' | 'vertrag' | 'postfach' | 'verbindung' | 'agenten' | 'medien' | 'gesundheit' | 'produkte' | 'prozess' | 'angebot' | 'team' | 'familie' | 'warteliste';

export interface MeldungEingabe {
  /** Empfänger: Speichername der Person (z. B. „malin“). Nie an sich selbst melden. */
  an: string;
  art: MeldungArt;
  /** Kurzer Satz ohne vertrauliche Werte, z. B. „Kevin hat dir „Belege Januar“ zugewiesen“. */
  titel: string;
  /** Ziel in MAKE OS, z. B. WEG.aufgabe(id). */
  link: string;
  /** Auslöser (Speichername), falls eine Person. */
  von?: string;
  /**
   * Worum es geht — für Zusammenfassen/Entdoppeln (eine offene Meldung je Bezug und Art). `buchung` (Nachtrag F1): die
   * Meldung „Neue Terminanfrage“ gilt als erledigt, sobald die Buchung nicht mehr „angefragt“ ist (lib/meldungen/speicher.ts).
   */
  bezug?: MeldungBezug;
  /**
   * Hinweis von selbst (25.12., lib/meldungen/hinweis-budget.ts): die Art des Hinweises — dann gilt das Tagesbudget der Person und ihr „Weniger davon“
   * (über dem Budget gesammelt, nie verworfen). Ohne Feld: wie bisher.
   */
  hinweis?: HinweisArt;
  /** Dringend: zählt nicht ins Budget und kommt immer einzeln (nur mit `hinweis` von Bedeutung). */
  dringend?: true;
}

/**
 * Meldung ablegen (serverseitig). Wirft nie; ein Fehler beim Melden bricht keinen Schreibweg ab.
 * Nie an sich selbst (`von === an` → nichts), nur an Personen im Haushalt des Inhabers.
 * Der Speicher wird dynamisch geladen — Aufrufer ziehen so keine Platten-Module in fremde Bündel.
 */
export async function melde(m: MeldungEingabe): Promise<void> {
  try {
    const { meldungAblegen } = await import('./speicher');
    const r = await meldungAblegen(m);
    if (!r.ok && r.grund !== 'nie an sich selbst') console.warn(`[meldungen] nicht abgelegt: ${r.grund ?? 'unbekannt'}`);
  } catch (e) {
    console.warn(`[meldungen] nicht abgelegt: ${e instanceof Error ? e.message.slice(0, 160) : 'Fehler'}`);
  }
}
