// ─── Kalender — öffentliche Buchungsseiten (rein, getestet, 29.09., Paket K4) ─
// Kevin: „Öffentliche Buchungsseite (‚30 min mit Kevin‘): Link für Externe, Spam-Schutz, Bestätigung,
// Freigabe, erst dann fester Termin; DSGVO-Hinweis.“ Und (29.09.): „Eine Buchung ist im CRM EIN Vorgang.“
//
// Ablauf einer Buchung (Status):
//   vorlaeufig  Platz 30 Minuten reserviert — der Buchende bestätigt auf seiner Status-Seite. Nicht bestätigt →
//               abgelaufen, der Platz ist wieder frei.
//   angefragt   bestätigt vom Buchenden → Glocke an die Person der Seite. Platz bleibt gehalten. Im CRM entsteht
//               NOCH NICHTS (R-K2 #79, 29.09.: der Hinweis sagt „erst ein vereinbarter Termin wird Geschäftskontakt“).
//   bestaetigt  Kevin oder Malin haben freigegeben → Kontakt im CRM (Anfrage mit Einwilligungs-Nachweis), fester
//               Termin im Zielkalender (iCloud), Aktivität „Termin gebucht“ + Follow-up „Termin vorbereiten“
//               (lib/kalender/buchung-ablauf.ts).
//   abgelehnt · abgesagt (vom Buchenden) · abgelaufen — Endzustände; nach der Löschfrist fallen sie weg. Ohne
//               Freigabe gab es nie einen CRM-Kontakt — es bleibt nichts zurück.
//
// E-Mail-Adresse (R-K2 #76, 29.09.): Die Adresse hat der Gast selbst eingetippt — sie ist „unbestätigt“, bis er
// den Bestätigungslink anklickt. MAKE OS verschickt keine Mail von selbst: Im Buchungs-Panel erzeugt
// „Bestätigungslink senden“ einen Mail-Entwurf (mailto, Versand per Klick in der Mail-App) mit einem einmaligen
// Link (256 Bit, im Bestand nur der Hash, gilt MAIL_LINK_TAGE). Bis zum Klick: Einwilligungs-Nachweis im CRM als
// „unbestätigt“, kein Mail-Follow-up, Einladen als Gast nur nach dem Warnhinweis.
//
// Frische (R-K2 #73): Plätze gibt es nur mit einem iCloud-Stand, der nicht veraltet (R-K1: ab 30 Min.) und ohne Fehler
// ist (`standBuchbar` über `abgleichAlter`) — sonst „gerade keine Termine buchbar“ statt veralteter Plätze.
//
// Diese Datei rechnet nur (Säubern, Plätze, Reservieren, Aufräumen, Prüfungen) — ohne Platte, Netz, Uhr.
// Der Speicher liegt in `buchung--<haushalt>` (lib/kalender/buchung-speicher.ts), die Routen unter
// app/api/buchung/[slug] (öffentlich) und app/api/kalender/buchung (Haushalt).

import { freieZeiten, fensterSauber, istFrei, type Belegung, type Fenster, type FreieZeit } from './verfuegbar';
import { tagVon, ausWandzeit, wandzeit } from './zeit';
import { suchNorm } from '@/lib/text/such-norm';
import { schluesselPasst } from './bezug';
import type { FollowUp } from '@/lib/crm/typen';
import { SICHERUNG_SATZ } from '@/lib/crm/loeschfristen';

// ── Texte mit Fassung (Nachweis der Kenntnisnahme) ───────────────────────────
// S1 #8 (29.09.): EINE Rechtsgrundlage, konsistent in Hinweis und Häkchen — Art. 6 Abs. 1 lit. b DSGVO (Maßnahmen vor
// einem Vertrag auf Anfrage der Person: sie fragt einen Termin an). Das Häkchen ist darum KEINE Einwilligung, sondern die
// Kenntnisnahme des Datenschutzhinweises (vorher: „Ich bin einverstanden …“ neben „lit. b“ — zwei Grundlagen). Die
// Fristen im Hinweis kommen aus der Löschfristen-Tabelle (`fristenWirksam`, Stammdaten › Datenschutz), die Fassung trägt
// sie mit (`hinweisFassung`) — ändert jemand eine Frist, entsteht eine neue Fassung. Das Datenmodell bleibt: das Feld
// heißt weiter `einwilligung` (Wortlaut, Fassung, Zeitpunkt), sein Inhalt ist der Nachweis der Kenntnisnahme.
// Hinweis, keine Rechtsberatung — den Text einmal anwaltlich gegenlesen.

/** Grundfassung des Hinweis- und Häkchentextes. Text ändern → hochzählen; die Fristen hängt `hinweisFassung` an. */
export const EINWILLIGUNG_VERSION = 'buchung-2026-11-02-5';
/** Wortlaut des Pflicht-Häkchens — Kenntnisnahme, keine Einwilligung (so steht er als Nachweis an der Buchung und im CRM). */
export const EINWILLIGUNG_WORTLAUT = 'Ich habe den Datenschutzhinweis oben zur Kenntnis genommen.';
/** Wie der Nachweis im CRM heißt (Einwilligungs-Liste, Grundlage „Antwort auf Anfrage“). */
export const KENNTNISNAHME_NAME = 'Kenntnisnahme Datenschutzhinweis';

/**
 * Die Fristen, die der Hinweis nennt (aus `fristenWirksam`): Buchungen (Tage), Kontakte (Monate), Kalender-Zwischenspeicher (Monate). Seit 22.10. optional die
 * Gültigkeit des Bestätigungslinks (Tage, Stellschraube `buchungMailLinkTage`) — fehlt = `MAIL_LINK_TAGE`.
 */
export interface HinweisFristen { buchungen: number; kontakte: number; kalenderCaches: number; mailLinkTage?: number }
/** Standard der Löschfristen-Tabelle (lib/crm/loeschfristen.ts) — für Tests und als Rückfall ohne gespeicherte Abweichung. */
export const HINWEIS_FRISTEN_STANDARD: HinweisFristen = { buchungen: 30, kontakte: 24, kalenderCaches: 12 };

/** Fassung des Hinweises MIT den Fristen, die er nennt — wird mit jeder Buchung gespeichert. */
export const hinweisFassung = (f: HinweisFristen): string => `${EINWILLIGUNG_VERSION}.b${f.buchungen}-k${f.kontakte}-c${f.kalenderCaches}${f.mailLinkTage !== undefined && f.mailLinkTage !== MAIL_LINK_TAGE ? `-m${f.mailLinkTage}` : ''}`;

const tageText = (n: number) => `${n} ${n === 1 ? 'Tag' : 'Tage'}`;
const monateText = (n: number) => `${n} ${n === 1 ? 'Monat' : 'Monate'}`;

/**
 * Datenschutz-Hinweis auf der Seite (Art. 13 DSGVO, kurz; steht ausgeklappt ÜBER dem Formular). Verantwortlicher steht
 * an der Buchungsseite (Pflicht). Jeder Satz beschreibt genau das Verhalten von buchung-ablauf.ts, der Löschfristen und
 * der Seite — Verhalten ändern → Text und EINWILLIGUNG_VERSION mitändern.
 */
export function datenschutzHinweis(f: HinweisFristen): string[] {
  return [
    'Zweck und Rechtsgrundlage: Ihre Angaben (Name, E-Mail, Firma, Anliegen) verwenden wir nur, um Ihre Terminanfrage zu bearbeiten und den Termin vorzubereiten — auf Ihre Anfrage hin, vor einem möglichen Vertrag (Art. 6 Abs. 1 lit. b DSGVO). Ohne Name und E-Mail können wir die Anfrage nicht bearbeiten.',
    `Bis wir den Termin bestätigen, liegt Ihre Anfrage nur in unserer Terminverwaltung (Ausnahme: der gewünschte Termin verstreicht vorher — siehe unten). Nicht bestätigte, abgelehnte, abgesagte oder abgelaufene Anfragen löschen wir ${tageText(f.buchungen)} nach der letzten Änderung, bestätigte Buchungen ${tageText(f.buchungen)} nach dem Termin.`,
    `Erst wenn wir den Termin bestätigen, legen wir Sie als Geschäftskontakt an (Name, E-Mail, Firma, Anliegen, Termin) und tragen den Termin mit Ihrem Namen und Ihrer E-Mail-Adresse in unseren Kalender ein. Den Geschäftskontakt prüfen wir spätestens ${monateText(f.kontakte)} nach dem letzten Kontakt auf Löschung. Den Kalendereintrag behalten wir, solange die Geschäftsbeziehung ihn braucht; die Zwischenkopie vergangener Termine in unserer Software löschen wir nach ${monateText(f.kalenderCaches)}.`,
    // 02.11. (Fassung 5, Prüfung R2-1 Fund 1): eine verfallene Anfrage ist keine Sackgasse mehr — ein Terminvorschlag per Mail (Entwurf, Versand per
    // Klick) bzw. die Anfrage ohne Termin weiterbearbeiten (Geschäftskontakt, `anfrageUebernehmen` in lib/kalender/buchung-uebernehmen.ts).
    'Verstreicht der gewünschte Termin, bevor wir ihn bestätigen konnten, schreiben wir Ihnen gegebenenfalls einmal per E-Mail mit einem neuen Terminvorschlag, oder wir bearbeiten Ihre Anfrage ohne Termin weiter — dann legen wir Sie ebenfalls als Geschäftskontakt an (Name, E-Mail, Firma, Anliegen); auch das nur auf Ihre Anfrage hin.',
    `Nach dem Absenden führt Sie die Seite zu Ihrer persönlichen Status-Seite (die Adresse mit Ihrem Schlüssel kennen nur Sie — bitte aufbewahren). Gegebenenfalls schicken wir Ihnen per E-Mail einen Link, mit dem Sie bestätigen, dass die Adresse Ihnen gehört; jeder solche Link gilt ${tageText(f.mailLinkTage ?? MAIL_LINK_TAGE)} und nur einmal. Darüber hinaus (und außer einem Terminvorschlag wie oben) schicken wir Ihnen keine E-Mails und keine Werbung.`,
    // 05.10. (Fassung 4): die Sicherungen wahrheitsgemäß (bis zu 12 Monate, SICHERUNG_SATZ in lib/crm/loeschfristen.ts).
    SICHERUNG_SATZ,
    'Sie können jederzeit Auskunft, Berichtigung, Einschränkung oder Löschung verlangen und sich bei einer Datenschutz-Aufsichtsbehörde beschweren — Ihr Ansprechpartner ist der Verantwortliche unten.',
    'Die Seite setzt keine Cookies und lädt nichts von fremden Servern.',
  ];
}

// ── Grenzen ─────────────────────────────────────────────────────────────────

/** `neueJeStunde` (F1 #13): so viele neue (vorläufige) Buchungen je Seite und Stunde — gegen Fluten über viele Adressen. */
/** `vorlaeufigJeSeite` (S1 #21): so viele vorläufige Reservierungen je Seite GLEICHZEITIG — eine Flut unbestätigter Plätze blockiert sonst die Seite. */
export const GRENZEN = { name: 80, email: 160, firma: 160, anliegen: 1000, titel: 80, ort: 300, verantwortlich: 300, kalender: 100, seiten: 30, buchungen: 2000, offeneJeSeite: 60, neueJeStunde: 20, vorlaeufigJeSeite: 5 } as const;
/** So lange hält eine vorläufige Buchung ihren Platz — die Vorgabe; wirksam ist die Stellschraube `buchungHalteMin` (22.10., lib/prozesse/stellschrauben-werte.ts). */
export const RESERVIERT_MIN = 30;
/** Zu schnell ausgefüllt (Sekunden seit dem Laden der Seite) → Maschine. */
export const MIN_AUSFUELLEN_SEK = 3;
/** Formular-Stempel verfällt nach (Sekunden). */
export const MAX_AUSFUELLEN_SEK = 2 * 3600;
/** Standard-Löschfrist in Tagen (einstellbar unter Stammdaten › Datenschutz, Frist „buchungen“). */
export const LOESCHFRIST_TAGE = 30;
/** So lange gilt ein Bestätigungslink für die E-Mail-Adresse (einmalig) — die Vorgabe; wirksam ist die Stellschraube `buchungMailLinkTage` (22.10.). */
export const MAIL_LINK_TAGE = 7;
/** Text, wenn gerade nichts buchbar ist (Stand alt, Fehler, ohne iCloud, ohne Verantwortlichen). */
export const NICHT_BUCHBAR = 'Gerade sind keine Termine buchbar. Bitte später noch einmal vorbeischauen.';
/**
 * EIN Text für jede Ablehnung, die nichts verraten soll (S1 #21): Honigtopf gefüllt, zu schnell oder zu spät ausgefüllt.
 * Vorher unterschied sich der Honigtopf-Text vom Zeit-Fehler — ein Skript konnte so erkennen, welches Feld die Falle ist.
 */
export const NICHT_ANGENOMMEN = 'Buchung nicht angenommen — bitte die Seite neu laden und in Ruhe ausfüllen.';

// ── Formen ──────────────────────────────────────────────────────────────────

export interface BuchungsSeite {
  id: string;
  /** Öffentlicher Teil der Adresse: lesbarer Vorsatz + Zufall (≥ 96 Bit) — nicht erratbar. */
  slug: string;
  titel: string;
  dauerMin: number;
  /** Für wen gebucht wird (Speichername im Haushalt). Seine Belegung zählt, an ihn geht die Glocke. */
  person: string;
  /** Buchbare Zeiten (Wochentage + Uhrzeiten). */
  fenster: Fenster[];
  /** Wie weit im Voraus buchbar (Tage). */
  tageVoraus: number;
  /** Mindestvorlauf in Minuten (z. B. 1440 = 24 h). */
  vorlaufMin: number;
  maxJeTag: number;
  pufferMin: number;
  rasterMin: number;
  /** Apple-Kalender, in den der feste Termin kommt (Name wie in der Kalender-App). */
  zielKalender: string;
  /** Ort oder Videolink-Text — der Buchende sieht ihn erst nach der Freigabe. */
  ort: string;
  /** Welche freiwilligen Fragen gestellt werden (Name und E-Mail sind immer Pflicht). */
  fragen: { firma: boolean; anliegen: boolean };
  /**
   * Verantwortlicher für den Datenschutz-Hinweis (Name/Firma + Kontakt). Seit 05.10. (Betroffenenrechte v2) nur noch eine ABWEICHUNG:
   * leer = der Verantwortliche aus der Einrichtung (System › Datenschutz, `verantwortlichFuerSeite`). Pflicht nur ohne Einrichtung.
   */
  verantwortlich: string;
  aktiv: boolean;
  angelegt: string;
  geaendert: string;
  geaendertVon?: string;
}

export type BuchungStatus = 'vorlaeufig' | 'angefragt' | 'bestaetigt' | 'abgelehnt' | 'abgesagt' | 'abgelaufen';
export const OFFEN: readonly BuchungStatus[] = ['vorlaeufig', 'angefragt'];
/** Diese Status halten ihren Platz (vorläufig nur bis `reserviertBis`). */
export const HALTEN: readonly BuchungStatus[] = ['vorlaeufig', 'angefragt', 'bestaetigt'];

export interface Buchung {
  id: string;
  seiteId: string;
  start: string;
  ende: string;
  status: BuchungStatus;
  name: string;
  email: string;
  firma?: string;
  anliegen?: string;
  /** Nachweis: Wortlaut + Fassung + Zeitpunkt des Häkchens. */
  einwilligung: { wortlaut: string; version: string; am: string };
  /** SHA-256 des Status-Tokens — das Token selbst kennt nur der Buchende. */
  tokenHash: string;
  angelegt: string;
  reserviertBis: string;
  /** Wann der Status zuletzt wechselte (Grundlage der Löschfrist). */
  statusAm: string;
  angefragtAm?: string;
  entschiedenAm?: string;
  entschiedenVon?: string;
  grund?: string;
  // ── Verbindungen (ein Vorgang: Buchung → Kontakt → Termin) ──
  kontaktId?: string;
  /** Follow-up „Anfrage beantworten“ (aus der Anfrage). */
  followUpId?: string;
  /** Follow-up „Termin vorbereiten“ (nach der Freigabe). */
  vorbereitenId?: string;
  /** Verweis auf den Termin: Schlüssel Kalender + UID (R-K1 `objektSchluessel`); Buchungen von vorher: nackte UID. */
  terminUid?: string;
  terminKalender?: string;
  /** Warum im CRM nichts festgehalten wurde (Werbesperre, Art. 18) — sichtbar für den Haushalt. */
  crmHinweis?: string;
  // ── E-Mail-Adresse (R-K2 #76) ──
  /** Wann der Gast den Bestätigungslink angeklickt hat — fehlt es, ist die Adresse unbestätigt. */
  emailBestaetigtAm?: string;
  /** Offener Bestätigungslink: nur der SHA-256 (nie in Antworten), gültig bis `bis`, erzeugt `am`. Einmalig. */
  mailLink?: { hash: string; bis: string; am: string };
  /**
   * Verfallen OHNE Reaktion (02.11., Prüfung A Fund 1): die Anfrage stand noch auf „angefragt“, als der Termin vorbei war — gesetzt beim Nachziehen
   * des Ablaufs. `verfallGemeldet` = wann die Glocke „Terminanfrage verfallen“ ging (genau einmal, `buchungenVerfallenMelden`).
   */
  verfallen?: true;
  verfallGemeldet?: string;
  /**
   * Automatische Termin-Bestätigung über Brevo (Paket 2, Prüfung 14.11. „nichts läuft ins Leere“): was daraus wurde — `gesendet`,
   * `nicht-gesendet` (sicher nicht raus, `grund` als Satz ohne Adresse) oder `unklar` (Brevo hat nicht geantwortet). Schreibt nur der Server
   * (`terminBestaetigungAutomatisch`); `gemeldet` = wann die EINE Glocke ging.
   */
  bestaetigung?: BuchungBestaetigung;
}

export type BestaetigungStand = 'gesendet' | 'nicht-gesendet' | 'unklar';
export const BESTAETIGUNG_STAENDE: readonly BestaetigungStand[] = ['gesendet', 'nicht-gesendet', 'unklar'];
export interface BuchungBestaetigung { stand: BestaetigungStand; grund?: string; am: string; gemeldet?: string }

/** Form der Bestätigungs-Angabe sichern (unbekannte Form → weg; Texte begrenzt, nie Adressen — die schreibt nur der Server). */
export function bestaetigungSauber(roh: unknown): BuchungBestaetigung | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const r = roh as Record<string, unknown>;
  if (!BESTAETIGUNG_STAENDE.includes(r.stand as BestaetigungStand) || typeof r.am !== 'string' || !r.am) return undefined;
  return {
    stand: r.stand as BestaetigungStand, am: r.am.slice(0, 40),
    ...(typeof r.grund === 'string' && r.grund.trim() ? { grund: r.grund.trim().slice(0, 300) } : {}),
    ...(typeof r.gemeldet === 'string' && r.gemeldet ? { gemeldet: r.gemeldet.slice(0, 40) } : {}),
  };
}

export interface BuchungBestand {
  seiten: BuchungsSeite[];
  buchungen: Buchung[];
}
export const LEER: BuchungBestand = { seiten: [], buchungen: [] };

// ── Säubern ─────────────────────────────────────────────────────────────────

const SLUG = /^[a-z0-9-]{1,40}-[a-f0-9]{24}$/;
export const slugOk = (s: unknown): s is string => typeof s === 'string' && SLUG.test(s);
const PERSON = /^[a-z0-9-]{1,40}$/;
const txt = (v: unknown) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : '');
const zahl = (v: unknown, min: number, max: number, sonst: number) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : sonst; };
/**
 * Grenzen und Vorgaben der Zahlen einer Seite — EINE Stelle (Restpunkte 24.10.): `seiteSauber` klemmt mit ihnen, die Maske im Steckbrief der Prozesse
 * (lib/prozesse/stellschrauben-weiter-server.ts) lehnt Werte außerhalb mit 400 ab, statt still zu klemmen.
 */
export const SEITE_ZAHLEN = {
  dauerMin: { min: 10, max: 240, vorgabe: 30 },
  tageVoraus: { min: 1, max: 60, vorgabe: 14 },
  vorlaufMin: { min: 0, max: 60 * 24 * 14, vorgabe: 1440 },
  maxJeTag: { min: 1, max: 20, vorgabe: 4 },
  pufferMin: { min: 0, max: 120, vorgabe: 15 },
} as const;
const sz = (v: unknown, k: keyof typeof SEITE_ZAHLEN) => zahl(v, SEITE_ZAHLEN[k].min, SEITE_ZAHLEN[k].max, SEITE_ZAHLEN[k].vorgabe);

/**
 * Lesbarer Vorsatz der Adresse aus dem Titel („30 min mit Kevin“ → „30-min-mit-kevin“). Umlaute wie in der Suche
 * (F3, 29.09.: `suchNorm` — ä→ae, ö→oe, ü→ue, ß→ss; vorher „Gespräch“ → „gesprach“). Gilt nur für NEUE Seiten: der
 * Slug wird beim Anlegen einmal vergeben und nie neu gerechnet (bestehende Links bleiben).
 */
export function slugVorsatz(titel: string): string {
  const s = suchNorm(titel).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/g, '');
  return s || 'termin';
}

/**
 * Buchungsseite aus einer Eingabe säubern. Feste Felder (id, slug, angelegt) kommen aus `alt` bzw. vom Server.
 * Liefert den Fehlertext statt still zu kürzen (Regel „nie abschneiden, ablehnen“).
 */
export function seiteSauber(roh: Record<string, unknown>, fest: Pick<BuchungsSeite, 'id' | 'slug' | 'angelegt'>, person: string, jetzt: string, opt: { /** Steht ein Verantwortlicher in der Einrichtung (Einstellungen › Datenschutz)? Dann ist das Feld der Seite freiwillig. */ einrichtung?: boolean } = {}): { ok: true; seite: BuchungsSeite } | { ok: false; fehler: string } {
  const titel = txt(roh.titel);
  if (!titel) return { ok: false, fehler: 'Titel fehlt.' };
  if (titel.length > GRENZEN.titel) return { ok: false, fehler: `Titel höchstens ${GRENZEN.titel} Zeichen.` };
  const fuer = txt(roh.person);
  if (!PERSON.test(fuer)) return { ok: false, fehler: 'Für wen ist die Seite?' };
  const fenster = fensterSauber(roh.fenster);
  if (!fenster || !fenster.length) return { ok: false, fehler: 'Buchbare Zeiten: mindestens ein Fenster mit Wochentagen und Uhrzeiten (bis nach von).' };
  const ort = txt(roh.ort), kal = txt(roh.zielKalender), verantwortlich = txt(roh.verantwortlich);
  if (ort.length > GRENZEN.ort) return { ok: false, fehler: `Ort höchstens ${GRENZEN.ort} Zeichen.` };
  if (kal.length > GRENZEN.kalender) return { ok: false, fehler: 'Kalendername zu lang.' };
  if (!kal) return { ok: false, fehler: 'Zielkalender fehlt (Name wie in der Kalender-App).' };
  if (verantwortlich.length > GRENZEN.verantwortlich) return { ok: false, fehler: `Verantwortlicher höchstens ${GRENZEN.verantwortlich} Zeichen.` };
  // Art. 13 Abs. 1 a DSGVO: ohne Verantwortlichen kein Datenschutz-Hinweis — und damit keine Seite (R-K2 #79). Seit 05.10. kommt er aus der
  // Einrichtung; ein eigener Eintrag an der Seite ist nur noch eine Abweichung (leer lassen = wie in System › Datenschutz).
  if (verantwortlich.length > 0 && verantwortlich.length < 5) return { ok: false, fehler: 'Verantwortlich: Name/Firma und Kontakt (mindestens 5 Zeichen) — oder leer lassen, dann gilt Einstellungen › Datenschutz.' };
  if (!verantwortlich && !opt.einrichtung) return { ok: false, fehler: 'Verantwortlich fehlt — unter Einstellungen › Datenschutz eintragen (gilt dann für alle Seiten) oder hier für diese Seite (Name/Firma und Kontakt).' };
  const f = (roh.fragen && typeof roh.fragen === 'object' ? roh.fragen : {}) as Record<string, unknown>;
  return {
    ok: true,
    seite: {
      id: fest.id, slug: fest.slug, titel, person: fuer, fenster,
      dauerMin: sz(roh.dauerMin, 'dauerMin'),
      tageVoraus: sz(roh.tageVoraus, 'tageVoraus'),
      vorlaufMin: sz(roh.vorlaufMin, 'vorlaufMin'),
      maxJeTag: sz(roh.maxJeTag, 'maxJeTag'),
      pufferMin: sz(roh.pufferMin, 'pufferMin'),
      rasterMin: [15, 30, 60].includes(Number(roh.rasterMin)) ? Number(roh.rasterMin) : 30,
      zielKalender: kal, ort, verantwortlich,
      fragen: { firma: f.firma !== false, anliegen: f.anliegen !== false },
      aktiv: roh.aktiv !== false,
      angelegt: fest.angelegt, geaendert: jetzt, geaendertVon: person,
    },
  };
}

/** Bestand beim Lesen säubern (fremde/kaputte Einträge fallen nicht still weg — sie bleiben, wie sie sind; nur die Form wird gesichert). */
export function bestandSauber(roh: Partial<BuchungBestand> | null | undefined): BuchungBestand {
  return {
    seiten: Array.isArray(roh?.seiten) ? roh!.seiten : [],
    buchungen: Array.isArray(roh?.buchungen) ? roh!.buchungen.map(b => {
      if (!b || typeof b !== 'object' || !('bestaetigung' in b)) return b;
      const { bestaetigung, ...rest } = b;
      const sauber = bestaetigungSauber(bestaetigung);
      return sauber ? { ...rest, bestaetigung: sauber } : rest;
    }) : [],
  };
}

// ── Plätze ──────────────────────────────────────────────────────────────────

/** Hält diese Buchung (noch) ihren Platz? Vorläufige nur bis `reserviertBis`. */
export function haeltPlatz(b: Buchung, jetztIso: string): boolean {
  if (!HALTEN.includes(b.status)) return false;
  return b.status !== 'vorlaeufig' || b.reserviertBis > jetztIso;
}

/** Buchungen als Belegung der Seiten-Person (gehaltene Plätze aller Seiten dieser Person). */
export function buchungenAlsBelegung(bestand: BuchungBestand, person: string, jetztIso: string): Belegung[] {
  const seitenDerPerson = new Set(bestand.seiten.filter(s => s.person === person).map(s => s.id));
  return bestand.buchungen.filter(b => seitenDerPerson.has(b.seiteId) && haeltPlatz(b, jetztIso)).map(b => ({ wer: person, start: b.start, ende: b.ende, art: 'belegt' as const }));
}

/**
 * Freie Plätze einer Seite: Arbeitszeit = die Fenster der Seite, Belegung = Termine der Person (+ gemeinsame) und
 * gehaltene Buchungen; Feiertage gesperrt; höchstens `maxJeTag` je Tag abzüglich gehaltener Buchungen dieser Seite.
 * Liefert nur Zeiten — nie Titel, nie Namen.
 */
export function plaetzeFuerSeite(seite: BuchungsSeite, belegungen: readonly Belegung[], bestand: BuchungBestand, jetzt: Date, feiertage: Readonly<Record<string, string>>, heute: string): FreieZeit[] {
  const jetztIso = jetzt.toISOString();
  const bereitsJeTag: Record<string, number> = {};
  for (const b of bestand.buchungen) if (b.seiteId === seite.id && haeltPlatz(b, jetztIso)) bereitsJeTag[tagVon(b.start)] = (bereitsJeTag[tagVon(b.start)] ?? 0) + 1;
  return freieZeiten({
    personen: [seite.person],
    belegungen: [...belegungen, ...buchungenAlsBelegung(bestand, seite.person, jetztIso)],
    arbeitszeiten: { [seite.person]: seite.fenster },
    dauerMin: seite.dauerMin,
    von: heute,
    tage: seite.tageVoraus,
    jetzt, vorlaufMin: seite.vorlaufMin, pufferMin: seite.pufferMin, rasterMin: seite.rasterMin,
    feiertage, feiertageSperren: true,
    maxJeTag: seite.maxJeTag, bereitsJeTag,
  });
}

// ── Eingabe des Buchenden ─────────────────────────────────────────────────────

export interface BuchungEingabe { start: string; name: string; email: string; firma?: string; anliegen?: string; einwilligung: boolean; /** Honigtopf — Menschen sehen das Feld nicht. */ webseite?: string }
const MAIL = /^[^\s@<>()[\]\\,;:"]{1,64}@[a-z0-9.-]{1,253}\.[a-z]{2,24}$/i;
const WAND = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00$/;

/**
 * Prüft die Eingabe des Buchenden (Pflichtfelder, Längen, Häkchen, Honigtopf). Zu lange Felder → Fehler (nie kürzen).
 * `falle: true` = Honigtopf gefüllt (die Route antwortet dann wie bei jedem anderen Fehler, ohne zu verraten, warum).
 */
export function eingabePruefen(roh: Record<string, unknown>, seite: Pick<BuchungsSeite, 'fragen'>): { ok: true; e: BuchungEingabe } | { ok: false; fehler: string; falle?: boolean; status: 400 | 413 } {
  if (txt(roh.webseite)) return { ok: false, fehler: NICHT_ANGENOMMEN, falle: true, status: 400 };
  const name = txt(roh.name), email = txt(roh.email).toLowerCase(), firma = txt(roh.firma), anliegen = typeof roh.anliegen === 'string' ? roh.anliegen.replace(/\u0000/g, '').trim() : '';
  const start = txt(roh.start);
  if (name.length > GRENZEN.name || email.length > GRENZEN.email || firma.length > GRENZEN.firma || anliegen.length > GRENZEN.anliegen) return { ok: false, fehler: 'Eine Angabe ist zu lang.', status: 413 };
  if (!name) return { ok: false, fehler: 'Bitte Ihren Namen angeben.', status: 400 };
  if (!MAIL.test(email)) return { ok: false, fehler: 'Bitte eine gültige E-Mail-Adresse angeben.', status: 400 };
  if (!WAND.test(start)) return { ok: false, fehler: 'Bitte einen Termin wählen.', status: 400 };
  if (roh.einwilligung !== true) return { ok: false, fehler: 'Bitte bestätigen Sie, dass Sie den Datenschutzhinweis zur Kenntnis genommen haben (Pflicht).', status: 400 };
  return { ok: true, e: { start, name, email, ...(seite.fragen.firma && firma ? { firma } : {}), ...(seite.fragen.anliegen && anliegen ? { anliegen } : {}), einwilligung: true } };
}

/** Zeitprüfung des Formulars: `geladenMs` aus dem signierten Stempel. */
export function ausfuellZeitOk(geladenMs: number, jetztMs: number): boolean {
  const sek = (jetztMs - geladenMs) / 1000;
  return Number.isFinite(sek) && sek >= MIN_AUSFUELLEN_SEK && sek <= MAX_AUSFUELLEN_SEK;
}

// ── Reservieren (in EINER Sperre auf dem frischen Bestand) ────────────────────

export type ReservierFehler = { ok: false; status: 404 | 409 | 413 | 429; fehler: string };
export interface Reservierung { ok: true; bestand: BuchungBestand; buchung: Buchung }

/**
 * Einen Platz vorläufig reservieren. Prüft auf dem Stand IN der Sperre: Seite aktiv, Platz frei (inkl. gehaltener
 * Buchungen — so gibt es keine Doppelbuchung), dieselbe E-Mail nicht schon offen auf dieser Seite, Grenzen.
 */
export function reservieren(bestand: BuchungBestand, seiteId: string, e: BuchungEingabe, belegungen: readonly Belegung[], feiertage: Readonly<Record<string, string>>, ctx: { id: string; tokenHash: string; jetzt: Date; heute: string; fassung?: string; halteMin?: number }): Reservierung | ReservierFehler {
  const seite = bestand.seiten.find(s => s.id === seiteId && s.aktiv);
  if (!seite) return { ok: false, status: 404, fehler: 'Diese Buchungsseite gibt es nicht (mehr).' };
  const jetztIso = ctx.jetzt.toISOString();
  if (bestand.buchungen.length >= GRENZEN.buchungen) return { ok: false, status: 413, fehler: 'Gerade sind keine Buchungen möglich.' };
  const offeneSeite = bestand.buchungen.filter(b => b.seiteId === seite.id && OFFEN.includes(b.status) && haeltPlatz(b, jetztIso));
  if (offeneSeite.length >= GRENZEN.offeneJeSeite) return { ok: false, status: 429, fehler: 'Gerade sind zu viele Anfragen offen — bitte später noch einmal.' };
  // S1 #21: höchstens GRENZEN.vorlaeufigJeSeite unbestätigte Reservierungen je Seite gleichzeitig (jede hält 30 Min. einen Platz).
  if (offeneSeite.filter(b => b.status === 'vorlaeufig').length >= GRENZEN.vorlaeufigJeSeite) return { ok: false, status: 429, fehler: `Gerade sind zu viele Anfragen offen — bitte ${(ctx.halteMin ?? RESERVIERT_MIN) === RESERVIERT_MIN ? 'in einer halben Stunde' : 'später'} noch einmal.` };
  // F1 #13: neue Buchungen je Seite und Stunde (auch schon abgelaufene vorläufige zählen — sie belegten den Platz).
  const vorStunde = ctx.jetzt.getTime() - 3_600_000;
  if (bestand.buchungen.filter(b => b.seiteId === seite.id && Date.parse(b.angelegt) >= vorStunde).length >= GRENZEN.neueJeStunde) return { ok: false, status: 429, fehler: 'Gerade kommen sehr viele Anfragen — bitte in einer Stunde noch einmal.' };
  if (offeneSeite.some(b => b.email === e.email)) return { ok: false, status: 409, fehler: 'Mit dieser E-Mail-Adresse ist schon eine Anfrage offen — bitte den Status-Link dieser Anfrage nutzen.' };
  const ende = ausWandzeit(e.start).getTime() + seite.dauerMin * 60_000;
  const plaetze = plaetzeFuerSeite(seite, belegungen, bestand, ctx.jetzt, feiertage, ctx.heute);
  const passend = plaetze.find(p => p.start === e.start);
  if (!passend || !istFrei(passend.start, passend.ende, plaetze) || ausWandzeit(passend.ende).getTime() !== ende) return { ok: false, status: 409, fehler: 'Dieser Termin ist gerade nicht mehr frei — bitte einen anderen wählen.' };
  const buchung: Buchung = {
    id: ctx.id, seiteId: seite.id, start: passend.start, ende: passend.ende, status: 'vorlaeufig',
    name: e.name, email: e.email, ...(e.firma ? { firma: e.firma } : {}), ...(e.anliegen ? { anliegen: e.anliegen } : {}),
    einwilligung: { wortlaut: EINWILLIGUNG_WORTLAUT, version: ctx.fassung ?? hinweisFassung(HINWEIS_FRISTEN_STANDARD), am: jetztIso },
    tokenHash: ctx.tokenHash, angelegt: jetztIso, reserviertBis: new Date(ctx.jetzt.getTime() + (ctx.halteMin ?? RESERVIERT_MIN) * 60_000).toISOString(), statusAm: jetztIso,
  };
  return { ok: true, bestand: { ...bestand, buchungen: [...bestand.buchungen, buchung] }, buchung };
}

// ── Statuswechsel ─────────────────────────────────────────────────────────────

/** Abgelaufenes nachziehen (ohne zu löschen): vorläufig über der Reservierung, angefragt nach Terminende. */
export function ablaufNachziehen(bestand: BuchungBestand, jetzt: Date): { bestand: BuchungBestand; n: number } {
  const jetztIso = jetzt.toISOString();
  let n = 0;
  const buchungen = bestand.buchungen.map(b => {
    if (b.status === 'vorlaeufig' && b.reserviertBis <= jetztIso) { n++; return { ...b, status: 'abgelaufen' as const, statusAm: b.reserviertBis }; }
    if (b.status === 'angefragt' && ausWandzeit(b.ende).getTime() <= jetzt.getTime()) { n++; return { ...b, status: 'abgelaufen' as const, statusAm: jetztIso, verfallen: true as const }; }
    return b;
  });
  return { bestand: n ? { ...bestand, buchungen } : bestand, n };
}

// ── Erinnern und Verfallen (02.11., Prüfung A Fund 1 — „nichts dem Zufall überlassen“) ──────────────────────────────────────────────

/** Ab so vielen Stunden „angefragt“ erinnert die Glocke (abgeleitet, nie gespeichert). */
export const ANFRAGE_ERINNERN_STD = 24;
/** So viele Stunden vor dem Termin erinnert die Glocke an eine noch offene Anfrage. */
export const ANFRAGE_VOR_TERMIN_STD = 24;

/**
 * Wartet eine Anfrage zu lange? (rein) `seit` = seit wann „angefragt“ (ISO), `start` = Termin (Berliner Wandzeit). `lange`: länger als 24 h ohne
 * Entscheidung · `bald`: der Termin ist in höchstens 24 h. Beides kann gelten; vorbei (Termin begonnen) gilt keins mehr.
 */
export function anfrageWartet(seit: string | undefined, start: string, jetzt: Date): { lange: boolean; bald: boolean } {
  const beginn = ausWandzeit(start).getTime(), t = jetzt.getTime();
  if (beginn <= t) return { lange: false, bald: false };
  const lange = !!seit && Number.isFinite(Date.parse(seit)) && t - Date.parse(seit) >= ANFRAGE_ERINNERN_STD * 3_600_000;
  return { lange, bald: beginn - t <= ANFRAGE_VOR_TERMIN_STD * 3_600_000 };
}

/** Verfallene Anfragen, die noch nicht gemeldet sind — je Person der Seite (Seite fehlt → `null` = an den Haushalt). Rein. */
export function verfalleneUngemeldet(bestand: BuchungBestand): { id: string; person: string | null }[] {
  const seiten = new Map(bestand.seiten.map(x => [x.id, x]));
  return bestand.buchungen.filter(b => b.verfallen && !b.verfallGemeldet).map(b => ({ id: b.id, person: seiten.get(b.seiteId)?.person ?? null }));
}

/**
 * Verfallene Terminanfragen, um die sich noch niemand gekümmert hat (02.11., Prüfung R2-1 Fund 1 — vorher eine Sackgasse: die Glocke führte ins Panel,
 * das Panel zeigte sie nicht, ins CRM kam die Person nie, nach der Löschfrist war alles weg). Verfallen = stand noch auf „angefragt“, als der Termin
 * vorbei war (`verfallen`); „gekümmert“ = als Anfrage übernommen (`kontaktId`). Jüngste Wunschzeit zuerst. Rein.
 */
export function verfalleneOffen<T extends Pick<Buchung, 'status' | 'verfallen' | 'kontaktId' | 'start'>>(buchungen: readonly T[]): T[] {
  return buchungen.filter(b => b.status === 'abgelaufen' && b.verfallen && !b.kontaktId).sort((a, c) => c.start.localeCompare(a.start));
}

/**
 * Mail-ENTWURF „Neuen Termin vorschlagen“ zu einer verfallenen Anfrage (Sie-Form, ohne Werbung) — verschickt wird er erst mit dem Klick in der Mail-App
 * (`mailtoLink`, MAKE OS versendet nichts). `link` = volle Adresse der Buchungsseite (der Browser kennt den Ursprung). Rein.
 */
export function neuerTerminMail(a: { name: string; titel: string; start: string; /** fehlt, wenn die Seite nicht (mehr) aktiv ist — dann nur „antworten Sie“ */ link?: string; verantwortlich: string }): { betreff: string; text: string } {
  const d = (w: string) => `${w.slice(8, 10)}.${w.slice(5, 7)}.${w.slice(0, 4)}`;
  return {
    betreff: `Ihre Terminanfrage „${a.titel}“ — neuer Terminvorschlag`,
    text: [
      `Guten Tag ${a.name},`,
      '',
      `vielen Dank für Ihre Terminanfrage „${a.titel}“ für den ${d(a.start)}, ${a.start.slice(11, 16)} Uhr. Leider konnten wir den Termin nicht rechtzeitig bestätigen — das bitten wir zu entschuldigen.`,
      ...(a.link ? ['Wenn Sie mögen, wählen Sie hier gern eine neue Zeit:', '', a.link, ''] : []),
      `${a.link ? 'Oder antworten' : 'Antworten'} Sie einfach auf diese Mail mit zwei, drei Zeiten, die Ihnen passen. Möchten Sie keinen Termin mehr, ignorieren Sie diese Mail bitte — dann geschieht nichts.`,
      '',
      'Freundliche Grüße',
      '',
      `Verantwortlich: ${a.verantwortlich}`,
    ].join('\n'),
  };
}

/**
 * Löschfrist: Endzustände (abgelehnt, abgesagt, abgelaufen), deren Statuswechsel älter als `tage` ist, und
 * bestätigte Buchungen `tage` nach dem Termin fallen weg. Im CRM bleiben Anfrage und Aktivität (dort gilt die
 * Löschfrist der Kartei). Liefert die entfernten Kennungen (fürs Protokoll, ohne Inhalte).
 */
export function loeschfristAnwenden(bestand: BuchungBestand, jetzt: Date, tage = LOESCHFRIST_TAGE): { bestand: BuchungBestand; entfernt: string[] } {
  const grenze = jetzt.getTime() - tage * 86_400_000;
  const entfernt: string[] = [];
  const bleiben = bestand.buchungen.filter(b => {
    const weg = b.status === 'bestaetigt' ? ausWandzeit(b.ende).getTime() < grenze
      : ['abgelehnt', 'abgesagt', 'abgelaufen'].includes(b.status) ? Date.parse(b.statusAm) < grenze : false;
    if (weg) entfernt.push(b.id);
    return !weg;
  });
  return { bestand: entfernt.length ? { ...bestand, buchungen: bleiben } : bestand, entfernt };
}

/**
 * Datenschutz-Angaben der Instanz für die öffentlichen Seiten (05.10.): Verantwortlicher als Zeile und die Adresse des Datenschutzhinweises —
 * aus der Einrichtung (lib/datenschutz/einrichtung.ts `verantwortlicherText`, `seite`). Null-Felder = nichts eingetragen.
 */
export interface DatenschutzOeffentlich { verantwortlich: string | null; seite: string | null }
/** Der wirksame Verantwortliche einer Seite: eigener Eintrag (Abweichung) vor der Einrichtung; leer = keiner (dann nicht buchbar). */
export const verantwortlichFuerSeite = (seite: Pick<BuchungsSeite, 'verantwortlich'> | undefined, ds?: DatenschutzOeffentlich | null): string =>
  (seite?.verantwortlich ?? '').trim() || (ds?.verantwortlich ?? '').trim();
/** Link zum Datenschutzhinweis (https, nur eine Adresse ohne Leerzeichen) — oder null. */
export function datenschutzLink(ds?: DatenschutzOeffentlich | null): string | null {
  const t = (ds?.seite ?? '').trim().replace(/^https?:\/\//i, '');
  return t && /^[a-z0-9.-]+\.[a-z]{2,}(\/\S*)?$/i.test(t) ? `https://${t}` : null;
}

/** Was der Buchende auf seiner Status-Seite sieht — ohne Namen anderer, ohne Termininhalte; Ort erst nach Freigabe. */
export interface StatusSicht { status: BuchungStatus; titel: string; start: string; ende: string; reserviertBis?: string; ort?: string; grund?: string; verantwortlich?: string; datenschutzLink?: string; emailBestaetigt?: true }
export function statusSicht(b: Buchung, seite: BuchungsSeite | undefined, ds?: DatenschutzOeffentlich | null): StatusSicht {
  const verantwortlich = verantwortlichFuerSeite(seite, ds), link = datenschutzLink(ds);
  return {
    status: b.status, titel: seite?.titel ?? 'Termin', start: b.start, ende: b.ende,
    ...(b.status === 'vorlaeufig' ? { reserviertBis: b.reserviertBis } : {}),
    ...(b.status === 'bestaetigt' && seite?.ort ? { ort: seite.ort } : {}),
    ...(b.status === 'abgelehnt' && b.grund ? { grund: b.grund } : {}),
    ...(verantwortlich ? { verantwortlich } : {}),
    ...(link ? { datenschutzLink: link } : {}),
    ...(b.emailBestaetigtAm ? { emailBestaetigt: true as const } : {}),
  };
}

/** Öffentliche Sicht einer Seite: Titel, Dauer, Fragen, Hinweise — nie Person, Kalender, Ort, Buchungen. */
export interface OeffentlicheSeite { titel: string; dauerMin: number; fragen: BuchungsSeite['fragen']; verantwortlich: string; hinweis: string[]; einwilligung: { wortlaut: string; version: string }; /** Link zum Datenschutzhinweis der Instanz (05.10.) — die Seite zeigt ihn vor dem Absenden. */ datenschutzLink?: string }
export function oeffentlich(seite: BuchungsSeite, fristen: HinweisFristen = HINWEIS_FRISTEN_STANDARD, ds?: DatenschutzOeffentlich | null): OeffentlicheSeite {
  const link = datenschutzLink(ds);
  return { titel: seite.titel, dauerMin: seite.dauerMin, fragen: seite.fragen, verantwortlich: verantwortlichFuerSeite(seite, ds), hinweis: datenschutzHinweis(fristen), einwilligung: { wortlaut: EINWILLIGUNG_WORTLAUT, version: hinweisFassung(fristen) }, ...(link ? { datenschutzLink: link } : {}) };
}

/** Vor- und Nachname aus einer Namenszeile (letztes Wort = Nachname). */
export function nameTeilen(name: string): { vorname: string; nachname: string } {
  const t = name.trim().split(/\s+/).filter(Boolean);
  if (t.length <= 1) return { vorname: t[0] ?? '', nachname: '' };
  return { vorname: t.slice(0, -1).join(' '), nachname: t[t.length - 1] };
}

/** Marke im Termin (Notiz), an der ein angelegter Termin wiedererkannt wird — idempotente Freigabe. */
export const terminMarke = (buchungId: string) => `MAKE-OS-Buchung ${buchungId}`;

/**
 * Feste, echte UID des Termins einer Buchung (F1, Prüfer 1 #1): zwei Freigaben gleichzeitig (Doppelklick, Kevin und
 * Malin) oder eine Wiederaufnahme nach einem Absturz legen so nie zwei Termine an — iCloud nimmt die UID nur einmal
 * (PUT mit If-None-Match, lib/kalender/icloud.ts `anlegen` → `schonDa`). Format passt zu `UID_FEST` (A–Z, 0–9, . _ -).
 */
export const buchungTerminUid = (buchungId: string) => `makeos-buchung-${buchungId.replace(/[^A-Za-z0-9._-]/g, '-')}`.slice(0, 120);

/** Tag „Termin vorbereiten“: der Werktag davor bzw. heute, wenn das schon vorbei ist. */
export function vorbereitenTag(start: string, heute: string): string {
  const d = new Date(`${tagVon(start)}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  const t = d.toISOString().slice(0, 10);
  return t < heute ? heute : t;
}

/** Notiz am Follow-up, wenn „Termin entfernen“ es erledigt (Restpunkte 29.09.). */
export const VORBEREITEN_ERLEDIGT_NOTIZ = 'Termin entfernt';

/**
 * Restpunkte 29.09.: „Termin entfernen“ an einer abgesagten/abgelehnten/abgelaufenen Buchung — das Follow-up „Termin
 * vorbereiten“ an DIESEM Termin wird erledigt (nie gelöscht, Notiz „Termin entfernt“), sonst hinge es an einem Termin,
 * den es nicht mehr gibt (Verbindungsprüfung `followup-termin-tot`). Getroffen werden nur offene Follow-ups mit
 * `terminUid` dieses Termins, die „Termin vorbereiten“ sind: die Kennung der Buchung (`vorbereitenId`) oder Art „termin“.
 * Rein; unverändert (dasselbe Array), wenn keins passt.
 */
export function vorbereitenErledigen(followups: FollowUp[], termin: { terminUid: string; vorbereitenId?: string }, person: string, jetzt: string): { followups: FollowUp[]; erledigt: FollowUp[] } {
  const erledigt: FollowUp[] = [];
  const neu = followups.map(f => {
    if (f.status !== 'offen' || !f.terminUid || !schluesselPasst(f.terminUid, termin.terminUid) || !(f.id === termin.vorbereitenId || f.art === 'termin')) return f;
    const x: FollowUp = { ...f, status: 'erledigt', erledigtAm: jetzt, notiz: `${f.notiz ? `${f.notiz}\n` : ''}${VORBEREITEN_ERLEDIGT_NOTIZ}`.slice(0, 1000), geaendert: jetzt, geaendertVon: person };
    erledigt.push(x);
    return x;
  });
  return erledigt.length ? { followups: neu, erledigt } : { followups, erledigt };
}

// ── Frische des Kalenders (R-K2 #73) ─────────────────────────────────────────

/** Alter des Stands, wie R-K1 ihn liefert (lib/kalender/icloud.ts `abgleichAlter`: `veraltet` ab 30 Min., `fehler`). */
export interface AbgleichKurz { veraltet: boolean; fehler?: string; anmeldung?: true }
export type NichtBuchbarGrund = 'ohne-icloud' | 'kein-stand' | 'alt' | 'fehler';

/**
 * Darf die Seite mit diesem Stand Plätze zeigen bzw. reservieren? Nein, wenn iCloud nicht verbunden ist (sonst wären
 * alle Fenster „frei“), der letzte Abgleich scheiterte oder der Stand veraltet ist (dieselbe Regel wie der
 * Kalender-Kopf „letzter Abgleich vor X Min.“, R-K1 `abgleichAlter`). Lieber „gerade keine Termine buchbar“ als ein
 * Platz, der am iPhone längst belegt ist.
 */
export function standBuchbar(a: AbgleichKurz | null | undefined, verbunden: boolean): { ok: true } | { ok: false; grund: NichtBuchbarGrund } {
  if (!verbunden) return { ok: false, grund: 'ohne-icloud' };
  if (!a) return { ok: false, grund: 'kein-stand' };
  if (a.fehler || a.anmeldung) return { ok: false, grund: 'fehler' };
  if (a.veraltet) return { ok: false, grund: 'alt' };
  return { ok: true };
}

// ── Bestätigungslink für die E-Mail-Adresse (R-K2 #76) ──────────────────────

/** Kann für diese Buchung ein Bestätigungslink erzeugt werden? (angefragt oder bestätigt, Adresse noch unbestätigt) */
export function mailLinkMoeglich(b: Pick<Buchung, 'status' | 'emailBestaetigtAm'>): { ok: true } | { ok: false; fehler: string } {
  if (b.emailBestaetigtAm) return { ok: false, fehler: 'Die E-Mail-Adresse ist schon bestätigt.' };
  if (b.status !== 'angefragt' && b.status !== 'bestaetigt') return { ok: false, fehler: b.status === 'vorlaeufig' ? 'Der Gast hat die Anfrage noch nicht bestätigt.' : 'Diese Buchung ist nicht mehr offen.' };
  return { ok: true };
}

/** Gilt der gespeicherte Link noch? (Den Hash vergleicht der Speicher — hier nur die Zeit.) */
export const mailLinkGueltig = (l: Buchung['mailLink'], jetztIso: string): boolean => !!l && l.bis > jetztIso;

/** Pfad des Bestätigungslinks: die Status-Seite mit dem Token im Fragment (geht nie an den Server, nie in Logs). */
export const mailLinkPfad = (slug: string, token: string) => `/buchen/${slug}/status#mail=${token}`;

/**
 * Text des Mail-Entwurfs (Sie-Form, ohne Werbung). Nur ein Entwurf — verschickt wird er erst mit dem Klick in der
 * Mail-App. `link` = volle Adresse (der Browser kennt den Ursprung), `bis` = ISO-Ablauf des Links.
 */
export function bestaetigungsMail(a: { name: string; titel: string; start: string; ende: string; link: string; verantwortlich: string; bis: string }): { betreff: string; text: string } {
  const d = (w: string) => `${w.slice(8, 10)}.${w.slice(5, 7)}.${w.slice(0, 4)}`;
  return {
    betreff: `Bitte bestätigen Sie Ihre E-Mail-Adresse — Terminanfrage „${a.titel}“`,
    text: [
      `Guten Tag ${a.name},`,
      '',
      `vielen Dank für Ihre Terminanfrage „${a.titel}“ am ${d(a.start)}, ${a.start.slice(11, 16)}–${a.ende.slice(11, 16)} Uhr.`,
      'Bitte bestätigen Sie mit einem Klick, dass diese E-Mail-Adresse Ihnen gehört:',
      '',
      a.link,
      '',
      `Der Link gilt bis ${d(wandzeit(new Date(a.bis)))} und nur einmal. Haben Sie keinen Termin angefragt, ignorieren Sie diese Mail bitte — dann geschieht nichts.`,
      '',
      'Freundliche Grüße',
      '',
      `Verantwortlich: ${a.verantwortlich}`,
    ].join('\n'),
  };
}

// ── Gäste ohne CRM-Kontakt: Auskunft und Löschung (S1 #6, 29.09.) ────────────
// Wer über die Buchungsseite anfragt, aber (noch) kein Geschäftskontakt ist, steht NUR in der Buchung und — nach einer
// Freigabe ohne Kontakt (Art. 18, Werbesperre) oder bis zum Entfernen — in Titel und Notiz des Termins in Apple. Für
// Art. 15/17 ohne Akte: Aktionen `buchung-auskunft` / `buchung-loeschen` in app/api/kalender/buchung (nur Haushalt).

const MAIL_KLEIN = (m: string) => m.trim().toLowerCase();

/** Alle Buchungen mit dieser Adresse (ohne Groß/klein). Rein. */
export function buchungenDesGasts(bestand: Pick<BuchungBestand, 'buchungen'>, email: string): Buchung[] {
  const m = MAIL_KLEIN(email);
  return m ? bestand.buchungen.filter(b => MAIL_KLEIN(b.email) === m) : [];
}

/** Adresse aus einer Eingabe (Aktion der Route) — oder null. */
export const gastAdresse = (v: unknown): string | null => (typeof v === 'string' && MAIL.test(v.trim()) && v.trim().length <= GRENZEN.email ? MAIL_KLEIN(v) : null);

/**
 * Termin-Notiz ohne die Angaben des Gasts (die Zeilen „Gast: …“ und „Anliegen: …“, die die Freigabe schreibt — siehe
 * lib/kalender/buchung-ablauf.ts); der Rest (Herkunft, Marke, eigene Notizen) bleibt. Rein.
 */
export function notizOhneGast(notiz: string | undefined): string {
  return (notiz ?? '').split('\n').filter(z => !/^\s*(Gast|Anliegen):/.test(z)).join('\n').trim();
}

/** Termintitel ohne den Namen des Gasts („30 min · Erika Muster“ → „30 min“). Rein. */
export function titelOhneGast(titel: string, name: string): string {
  const n = name.trim();
  if (!n) return titel;
  const t = titel.replace(new RegExp(`\\s*·\\s*${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*$`), '').trim();
  return t || 'Termin';
}
