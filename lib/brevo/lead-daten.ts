// ─── Brevo — Homepage-Leads: die EINE Abbildung „Lead-Ereignis → Brevo-Daten“ (rein, client-sicher, 15.11.2026) ─────────────────────
// Kevin 15.11.: „Die Mail-Strecken laufen in Brevo, MAKE OS liefert dafür alles, was an Daten möglich ist.“ Je Kanal der Websites entstehen
// hier aus einem Lead-Ereignis (`LeadFakten`) die Kontaktfelder, die Liste und EIN Ereignis für Brevo. Diese Datei rechnet nur — gelesen und
// gesendet wird in lib/brevo/lead-daten-server.ts (Schalter je Funktion, Vorgabe AUS; sonst Probelauf).
//
// Kanäle und ihre Quellen im Code (die Einhänger stehen in lib/brevo/lead-quellen.ts):
//   check       Check abgeschlossen           lib/check/server.ts → Lead über lib/crm/anfrage-anlegen.ts
//   termin      Termin angefragt/bestätigt/abgesagt   lib/kalender/buchung-ablauf.ts
//   vorlage     Vorlage angefordert           lib/unterlagen/server.ts
//   baustein    Baustein bestellt/geliefert   lib/bausteine/server.ts
//   newsletter  Newsletter bestätigt          lib/newsletter/server.ts (nur bestätigte Anmeldungen)
//   nachricht   Nachricht eingegangen         lib/kontaktformular/server.ts
//   sperre      Werbesperre gesetzt           lib/crm/kartei-schreiben.ts (über lib/brevo/aenderung-freigabe.ts)
//
// NIE nach Brevo (Wächter: tests/brevo-lead-daten.test.ts): freie Texte (Antworten in eigenen Worten, Beleg-Antworten, Anmerkungen, Anliegen,
// Nachrichten), einzelne Antworten je Frage, Rechnungsanschrift, Beträge, Bankdaten, Notizen (auch private), Verlauf. Dafür gibt es hier keine
// Felder: `LeadFakten` kennt nur Kennungen, Zahlen, Tage, Ja/Nein und BEZEICHNUNGEN AUS DEN EIGENEN KATALOGEN (Titel einer Vorlage, Name einer
// Stufe, Bezeichnung einer Antwort-Option) — `leadFaktenSaeubern` wirft alles andere weg; vom Kontakt liest `leadAbbilden` nur `LeadKontakt`.
// Kontakte mit eingeschränkter Verarbeitung (Art. 18) gar nicht, mit Werbesperre nur als Sperre — das prüft der Server VOR dieser Abbildung
// (Leser `kontakteFuerVerarbeitung`) und noch einmal im Augenblick des Sendens.
//
// Brevo-Schnittstellen (belegt, abgerufen 15.11.2026):
//   · POST /v3/contacts — `email`, `ext_id` („Pass your own Id to create a contact“), `attributes` (Werte: Zahl, Text, Ja/Nein, Liste von Texten;
//     „Values that don't match the attribute's type are ignored“), `listIds`, `updateEnabled` — https://developers.brevo.com/reference/createcontact
//   · POST /v3/events — `event_name` (≤ 255 Zeichen; nur Buchstaben, Ziffern, `-`, `_`), `identifiers` (`email_id`, `ext_id`, …), `event_date`
//     (ISO 8601), `event_properties` (Text, Zahl, Ja/Nein, Datum; Schlüssel ≤ 255 Zeichen, nur Buchstaben, Ziffern, `-`, `_`; zusammen ≤ 50 KB),
//     `contact_properties` (hier NICHT genutzt) — Antwort 204 — https://developers.brevo.com/reference/createevent
//   · GET /v3/contacts/attributes — je Attribut `name`, `category` (normal · transactional · category · calculated · global), `type`
//     (text · date · float · id · boolean · multiple-choice · user), `enumeration` [{ label, value }] bei Auswahl, `multiCategoryOptions` bei
//     Mehrfachauswahl — https://developers.brevo.com/reference/getattributes-1
// ANNAHMEN (nicht belegt — nur gegen das nachgebaute Brevo getestet):
//   A1  Ein Auswahl-Attribut (`category`) nimmt in POST/PUT /contacts die ZAHL `value` seiner Auswahl (nicht die Bezeichnung).
//   A2  Datums-Attribute nehmen `YYYY-MM-DD`.
//   A3  Eine Mehrfachauswahl wird durch die gesendete Liste ERSETZT — deshalb sendet MAKE OS den Stand aus Brevo plus das Neue.
//   A4  GET /contacts/{adresse} liefert Auswahl-Werte als Zahl oder Bezeichnung — beides wird verstanden.
//   A5  POST /events legt für eine unbekannte Adresse nichts Brauchbares an — der Kontakt wird deshalb immer VORHER über POST /contacts gesetzt.
//   A6  `ext_id` und `SMS` sind in Brevo eindeutig; ein Konflikt antwortet 400 — der Server versucht es dann einmal ohne beide.

import type { BrevoEinstellungen, FormularArt, LeadAenderung } from './einstellungen';
import { BEREICH_FELD, LEAD_FELDER, LEAD_WERTE_VORGABE, RANG, type AttributArt, type FeldModus, type LeadFeldDef } from './lead-plan';

// ── Kanäle, Funktionen, Ereignisse ───────────────────────────────────────────────────────────────────────────────────────────────

export const LEAD_KANAELE = ['check', 'termin', 'vorlage', 'baustein', 'newsletter', 'nachricht', 'sperre'] as const;
export type LeadKanal = typeof LEAD_KANAELE[number];

/** Kanal → Schalter in den Brevo-Einstellungen (`aenderungen`, Vorgabe AUS). */
export const LEAD_FUNKTION: Readonly<Record<LeadKanal, LeadAenderung>> = {
  check: 'leadCheck', termin: 'leadTermin', vorlage: 'leadVorlage', baustein: 'leadBaustein', newsletter: 'leadNewsletter', nachricht: 'leadNachricht', sperre: 'leadSperre',
};
export const LEAD_KANAL_NAME: Readonly<Record<LeadKanal, string>> = {
  check: 'Check', termin: 'Erstgespräch (Buchung)', vorlage: 'Vorlage gegen E-Mail', baustein: 'Baustein', newsletter: 'Newsletter', nachricht: 'Nachricht', sperre: 'Werbesperre',
};
/** Kanal → Formular-Art der vorhandenen Brevo-Einstellungen (Liste je Formular, lib/brevo/einstellungen.ts). */
const FORMULAR_JE_KANAL: Readonly<Record<Exclude<LeadKanal, 'sperre'>, FormularArt>> = {
  check: 'check', termin: 'buchung', vorlage: 'website', baustein: 'website', newsletter: 'newsletter', nachricht: 'kontaktformular',
};

/** Die Ereignisse der Homepage-Leads (Name in Brevo: nur Buchstaben, Ziffern, `-`, `_` — belegt). */
export const LEAD_EREIGNISSE = [
  'check_abgeschlossen', 'termin_angefragt', 'termin_bestaetigt', 'termin_abgesagt', 'vorlage_angefordert',
  'baustein_bestellt', 'baustein_geliefert', 'newsletter_bestaetigt', 'nachricht_eingegangen', 'werbesperre_gesetzt',
] as const;
export type LeadEreignis = typeof LEAD_EREIGNISSE[number];

/**
 * Die Merkmale, die ein Ereignis tragen DARF (Positivliste, Wächter) — alles andere kommt nie in `event_properties`.
 * Nur Kennungen, Zahlen, Tage, Ja/Nein und Bezeichnungen aus den eigenen Katalogen.
 */
export const EREIGNIS_MERKMALE: Readonly<Record<LeadEreignis, readonly string[]>> = {
  check_abgeschlossen: ['art', 'vorlage', 'datum', 'genau', 'punkte', 'stufe', 'stufe_name', 'klasse', 'score', 'sichtbarkeit', 'vertrieb', 'hebel', 'quelle'],
  termin_angefragt: ['datum', 'art', 'quelle'],
  termin_bestaetigt: ['datum', 'art', 'quelle'],
  termin_abgesagt: ['datum', 'art', 'quelle'],
  vorlage_angefordert: ['id', 'titel', 'thema', 'quelle'],
  baustein_bestellt: ['id', 'titel', 'bereich', 'quelle'],
  baustein_geliefert: ['id', 'titel', 'bereich', 'quelle'],
  newsletter_bestaetigt: ['datum', 'herkunft', 'quelle'],
  nachricht_eingegangen: ['anlass', 'quelle'],
  werbesperre_gesetzt: ['datum'],
};

// ── Die Fakten eines Lead-Ereignisses ───────────────────────────────────────────────────────────────────────────────────────────

interface FaktenBasis {
  /** Herkunft des Knopfs bzw. der Seite — nur `[a-z0-9_-]` (z. B. der Link-Parameter des Checks). */
  quelle?: string;
  /** Marke, unter der der Lead kam (Einstellung der Instanz) — nie fest im Code. */
  marke?: string;
}
export interface CheckFakten extends FaktenBasis {
  kanal: 'check';
  /** Kennung der Vorlage (z. B. der Ordnername des Checks). */
  vorlage: string;
  /** `kurz` · `ausfuehrlich` · sonst die Kennung der Vorlage (der zweite Check). */
  art: string;
  datum: string;
  /** `true` = genaues Ergebnis (alle Fragen), `false` = vorläufig (Kurzcheck). */
  genau: boolean;
  /** Gesamtwert 0–100. */
  punkte: number;
  stufe: number;
  /** Name der Stufe aus der Vorlage. */
  stufeName?: string;
  /** Lead-Bewertung des Checks. */
  klasse?: 'A' | 'B' | 'C';
  score?: number;
  sichtbarkeit?: number;
  vertrieb?: number;
  /** Der schwächste Bereich: Name aus der Vorlage. */
  hebel?: string;
  /** Bereichswerte 0–100 (Kennung → Wert). */
  bereiche?: Record<string, number>;
  /** Themen-Kennungen für „Interesse“ (z. B. `innovation`, `sichtbarkeit`, `vertrieb`). */
  interesse?: string[];
  /** Profilfragen: Bezeichnung der GEWÄHLTEN Option aus dem Katalog — nie ein eigener Text der Person. */
  branche?: string;
  mitarbeiter?: string;
  umsatzKlasse?: string;
  ziel?: string;
  startup?: boolean;
}
export interface TerminFakten extends FaktenBasis { kanal: 'termin'; status: 'angefragt' | 'bestaetigt' | 'abgesagt'; datum: string; /** Titel der Buchungsseite. */ art?: string }
export interface VorlageFakten extends FaktenBasis { kanal: 'vorlage'; id: string; /** Titel aus dem Katalog. */ titel: string; thema?: string }
export interface BausteinFakten extends FaktenBasis { kanal: 'baustein'; status: 'bestellt' | 'geliefert'; id: string; titel: string; /** Bereich aus dem Katalog. */ bereich?: string }
export interface NewsletterFakten extends FaktenBasis { kanal: 'newsletter'; datum: string; herkunft?: 'seite' | 'check' | 'vorlage' }
export interface NachrichtFakten extends FaktenBasis { kanal: 'nachricht'; /** Kennung des Anlasses aus dem Formular (nie der Text der Nachricht). */ anlass?: string }
export interface SperreFakten { kanal: 'sperre'; datum: string }
export type LeadFakten = CheckFakten | TerminFakten | VorlageFakten | BausteinFakten | NewsletterFakten | NachrichtFakten | SperreFakten;

const KENNUNG = /^[a-z0-9][a-z0-9_-]{0,59}$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;
/** Eine Bezeichnung aus einem Katalog: eine Zeile, höchstens 200 Zeichen (so lang darf ein Titel in den Katalogen sein), ohne Steuerzeichen und spitze Klammern. Länger → fällt weg (nie gekürzt). */
export const TITEL_MAX = 200;
const titel = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  return t && t.length <= TITEL_MAX && !/[\u0000-\u001f\u007f<>]/.test(t) ? t : undefined;
};
const kennung = (v: unknown): string | undefined => (typeof v === 'string' && KENNUNG.test(v) ? v : undefined);
const tag = (v: unknown): string | undefined => (typeof v === 'string' && TAG.test(v) ? v : undefined);
const zahl = (v: unknown, min: number, max: number): number | undefined =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v * 10) / 10 : undefined;
const ohneLeere = <T extends object>(o: T): T => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;

/**
 * Die Fakten säubern (rein): nur bekannte Schlüssel in erlaubter Form — alles andere fällt weg. Fehlt ein Pflichtteil → null (nie werfen:
 * die Aufrufer liegen auf Formular-Wegen). Der Server ruft das beim Ablegen UND noch einmal vor dem Senden.
 */
export function leadFaktenSaeubern(roh: unknown): LeadFakten | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null;
  const r = roh as Record<string, unknown>;
  const basis = { quelle: kennung(r.quelle), marke: titel(r.marke) };
  switch (r.kanal) {
    case 'check': {
      const vorlage = kennung(r.vorlage), art = kennung(r.art), datum = tag(r.datum), punkte = zahl(r.punkte, 0, 100), stufe = zahl(r.stufe, 0, 20);
      if (!vorlage || !art || !datum || punkte === undefined || stufe === undefined || typeof r.genau !== 'boolean') return null;
      const bereiche: Record<string, number> = {};
      if (r.bereiche && typeof r.bereiche === 'object' && !Array.isArray(r.bereiche)) {
        for (const [k, v] of Object.entries(r.bereiche as Record<string, unknown>).slice(0, 12)) { const z = zahl(v, 0, 100); if (KENNUNG.test(k) && z !== undefined) bereiche[k] = z; }
      }
      const interesse = Array.isArray(r.interesse) ? [...new Set(r.interesse.map(kennung).filter((x): x is string => !!x))].slice(0, 6) : [];
      return ohneLeere<CheckFakten>({
        kanal: 'check', ...basis, vorlage, art, datum, genau: r.genau, punkte, stufe: Math.round(stufe), stufeName: titel(r.stufeName),
        klasse: r.klasse === 'A' || r.klasse === 'B' || r.klasse === 'C' ? r.klasse : undefined, score: zahl(r.score, 0, 999),
        sichtbarkeit: zahl(r.sichtbarkeit, 0, 100), vertrieb: zahl(r.vertrieb, 0, 100), hebel: titel(r.hebel),
        bereiche: Object.keys(bereiche).length ? bereiche : undefined, interesse: interesse.length ? interesse : undefined,
        branche: titel(r.branche), mitarbeiter: titel(r.mitarbeiter), umsatzKlasse: titel(r.umsatzKlasse), ziel: titel(r.ziel),
        startup: typeof r.startup === 'boolean' ? r.startup : undefined,
      });
    }
    case 'termin': {
      const datum = tag(r.datum);
      if (!datum || (r.status !== 'angefragt' && r.status !== 'bestaetigt' && r.status !== 'abgesagt')) return null;
      return ohneLeere<TerminFakten>({ kanal: 'termin', ...basis, status: r.status, datum, art: titel(r.art) });
    }
    case 'vorlage': {
      const id = kennung(r.id), t = titel(r.titel);
      if (!id || !t) return null;
      return ohneLeere<VorlageFakten>({ kanal: 'vorlage', ...basis, id, titel: t, thema: kennung(r.thema) });
    }
    case 'baustein': {
      const id = kennung(r.id), t = titel(r.titel);
      if (!id || !t || (r.status !== 'bestellt' && r.status !== 'geliefert')) return null;
      return ohneLeere<BausteinFakten>({ kanal: 'baustein', ...basis, status: r.status, id, titel: t, bereich: titel(r.bereich) });
    }
    case 'newsletter': {
      const datum = tag(r.datum);
      if (!datum) return null;
      return ohneLeere<NewsletterFakten>({ kanal: 'newsletter', ...basis, datum, herkunft: r.herkunft === 'seite' || r.herkunft === 'check' || r.herkunft === 'vorlage' ? r.herkunft : undefined });
    }
    case 'nachricht':
      return ohneLeere<NachrichtFakten>({ kanal: 'nachricht', ...basis, anlass: kennung(r.anlass) });
    case 'sperre': {
      const datum = tag(r.datum);
      return datum ? { kanal: 'sperre', datum } : null;
    }
    default:
      return null;
  }
}

/** Das Ereignis zu den Fakten. */
export function leadEreignisName(f: LeadFakten): LeadEreignis {
  switch (f.kanal) {
    case 'check': return 'check_abgeschlossen';
    case 'termin': return f.status === 'angefragt' ? 'termin_angefragt' : f.status === 'bestaetigt' ? 'termin_bestaetigt' : 'termin_abgesagt';
    case 'vorlage': return 'vorlage_angefordert';
    case 'baustein': return f.status === 'bestellt' ? 'baustein_bestellt' : 'baustein_geliefert';
    case 'newsletter': return 'newsletter_bestaetigt';
    case 'nachricht': return 'nachricht_eingegangen';
    case 'sperre': return 'werbesperre_gesetzt';
  }
}

/** Der Vorgang hinter den Fakten — Teil der Auftrags-Kennung (ein zweites Ablegen desselben Vorgangs ist ein Nichts). */
export function leadVorgang(f: LeadFakten): string {
  switch (f.kanal) {
    case 'check': return f.genau ? 'genau' : 'vorlaeufig';
    case 'termin': return f.status;
    case 'baustein': return f.status;
    default: return 'einmal';
  }
}

// ── Brevo-Attribute ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Kontakt-Attribut, wie Brevo es meldet (GET /contacts/attributes, belegt). */
export interface BrevoAttribut {
  name: string;
  category?: string;
  type?: string;
  enumeration?: { label: string; value: number }[];
  multiCategoryOptions?: string[];
}
export type BrevoWert = string | number | boolean | string[];

/** Die Art eines Brevo-Attributs — null, wenn MAKE OS es nicht schreibt (berechnet, global, `id`, `user`). */
export function attributArt(a: BrevoAttribut): AttributArt | null {
  if (a.category === 'category') return 'auswahl';
  if (a.category !== 'normal') return null;
  switch (a.type) {
    case 'text': return 'text';
    case 'float': return 'zahl';
    case 'date': return 'datum';
    case 'boolean': return 'ja-nein';
    case 'multiple-choice': return 'mehrfach';
    default: return null;
  }
}

/** Die Attribut-Antwort aus Brevo säubern (für den Zwischenspeicher): nur eigene Attribute (ohne `_…` des Systems), Auswahl bis 200 Werte. */
export function attributeSaeubern(roh: unknown): BrevoAttribut[] {
  const l = roh && typeof roh === 'object' && Array.isArray((roh as { attributes?: unknown }).attributes) ? (roh as { attributes: unknown[] }).attributes : [];
  const aus: BrevoAttribut[] = [];
  for (const x of l) {
    const a = x as { name?: unknown; category?: unknown; type?: unknown; enumeration?: unknown; multiCategoryOptions?: unknown } | null;
    if (!a || typeof a.name !== 'string' || !/^[A-Za-z][A-Za-z0-9_-]{0,59}$/.test(a.name)) continue;
    const enumeration = Array.isArray(a.enumeration)
      ? a.enumeration.flatMap(e => { const y = e as { label?: unknown; value?: unknown } | null; return y && typeof y.label === 'string' && typeof y.value === 'number' ? [{ label: y.label.slice(0, 120), value: y.value }] : []; }).slice(0, 200)
      : [];
    const multi = Array.isArray(a.multiCategoryOptions) ? a.multiCategoryOptions.filter((y): y is string => typeof y === 'string').map(y => y.slice(0, 120)).slice(0, 200) : [];
    aus.push({
      name: a.name, ...(typeof a.category === 'string' ? { category: a.category } : {}), ...(typeof a.type === 'string' ? { type: a.type } : {}),
      ...(enumeration.length ? { enumeration } : {}), ...(multi.length ? { multiCategoryOptions: multi } : {}),
    });
  }
  return aus;
}

// ── Der Kontakt, soweit er nach Brevo darf ──────────────────────────────────────────────────────────────────────────────────────────

/** Was `leadAbbilden` vom Kontakt liest — sonst nichts (keine Notizen, kein Verlauf, keine Zahlungsdaten, keine Anschrift). */
export interface LeadKontakt {
  id: string;
  email?: string;
  vorname?: string;
  nachname?: string;
  firma?: string;
  position?: string;
  telefon?: string;
  anrede?: 'Sie' | 'Du';
}
const kontaktText = (v: unknown, max = 80): string | undefined => {
  if (typeof v !== 'string') return undefined;
  const t = v.normalize('NFC').replace(/\s+/g, ' ').trim();
  return t && t.length <= max && !/[\u0000-\u001f\u007f]/.test(t) ? t : undefined;
};
/** Telefon für das Brevo-Feld `SMS`: nur international geschrieben (`+` und 8 bis 15 Ziffern) — sonst weglassen. Der Server normalisiert vorher (`normTelefon`). */
const telefonFuerBrevo = (v: unknown): string | undefined => (typeof v === 'string' && /^\+[1-9]\d{7,14}$/.test(v.trim()) ? v.trim() : undefined);

// ── Werte je Kanal (logisch, noch ohne Brevo) ────────────────────────────────────────────────────────────────────────────────────

type LogischerWert = string | number | boolean | string[];
/** `wahl`: ein Wert-Schlüssel aus `LEAD_WERTE_VORGABE` (Auswahl) bzw. mehrere (Mehrfachauswahl); `immer`: übersteuert den Modus des Felds. */
interface FeldWert { key: string; wert?: LogischerWert; wahl?: string | string[]; immer?: true }

const stufeGrund = (f: CheckFakten): string | undefined =>
  f.klasse && f.score !== undefined ? `Check (${f.art}) vom ${f.datum}: ${f.score} Punkte, Klasse ${f.klasse}` : undefined;

/** Die Felder, die ein Lead-Ereignis setzt (rein, ohne Brevo) — die EINE Liste für Senden, Vorschau und Probelauf. */
export function leadWerte(f: LeadFakten, k: LeadKontakt, o: { owner?: string } = {}): FeldWert[] {
  // Werbesperre: NUR die Sperre — keine Kontaktangaben, keine Herkunft, kein Interesse.
  if (f.kanal === 'sperre') return [{ key: 'werbesperre', wert: true }, { key: 'lifecycle', wahl: 'lifecycle.werbesperre', immer: true }];
  const w: FeldWert[] = [
    { key: 'vorname', wert: kontaktText(k.vorname) }, { key: 'nachname', wert: kontaktText(k.nachname) }, { key: 'firma', wert: kontaktText(k.firma, 120) },
    { key: 'position', wert: kontaktText(k.position, 120) }, { key: 'telefon', wert: telefonFuerBrevo(k.telefon) }, { key: 'extId', wert: k.id },
    { key: 'owner', wert: kontaktText(o.owner, 60) }, { key: 'anrede', wert: k.anrede === 'Sie' || k.anrede === 'Du' ? k.anrede : undefined },
    { key: 'leadkanal', wahl: `leadkanal.${f.kanal}` }, { key: 'quelle', wert: f.quelle ?? f.kanal }, { key: 'marke', wert: f.marke },
  ];
  const interessent: FeldWert = { key: 'lifecycle', wahl: 'lifecycle.interessent' };
  switch (f.kanal) {
    case 'check':
      w.push(
        interessent,
        { key: 'interesse', wahl: (f.interesse ?? []).map(x => `interesse.${x}`) },
        { key: 'checkStufe', wert: f.stufeName ? `${f.stufe} – ${f.stufeName}` : String(f.stufe) }, { key: 'checkPunkte', wert: f.punkte }, { key: 'checkDatum', wert: f.datum },
        { key: 'stufe', wahl: f.klasse ? `stufe.${f.klasse}` : undefined }, { key: 'score', wert: f.score }, { key: 'stufeGrund', wert: stufeGrund(f) },
        { key: 'checkArt', wert: f.art }, { key: 'checkSichtbarkeit', wert: f.sichtbarkeit }, { key: 'checkVertrieb', wert: f.vertrieb }, { key: 'checkHebel', wert: f.hebel },
        ...Object.entries(f.bereiche ?? {}).flatMap(([b, v]) => (BEREICH_FELD[b] ? [{ key: BEREICH_FELD[b], wert: v }] : [])),
        { key: 'branche', wert: f.branche }, { key: 'mitarbeiter', wert: f.mitarbeiter }, { key: 'umsatzKlasse', wert: f.umsatzKlasse }, { key: 'ziel', wert: f.ziel },
        { key: 'startup', wert: f.startup },
      );
      break;
    case 'termin':
      w.push(interessent, { key: 'terminDatum', wert: f.datum }, { key: 'terminArt', wert: f.art }, { key: 'terminStatus', wert: f.status === 'bestaetigt' ? 'bestätigt' : f.status });
      break;
    case 'vorlage':
      w.push(interessent, { key: 'interesse', wahl: f.thema ? [`interesse.${f.thema}`] : [] }, { key: 'vorlageLetzte', wert: f.titel }, { key: 'vorlagenAnzahl', wert: 1 });
      break;
    case 'baustein': {
      const thema = f.bereich ? f.bereich.toLowerCase() : '';
      w.push(
        f.status === 'geliefert' ? { key: 'lifecycle', wahl: 'lifecycle.kunde' } : interessent,
        ...(f.status === 'geliefert' ? [{ key: 'kontaktbasis', wahl: 'kontaktbasis.kunde' }] : []),
        { key: 'interesse', wahl: KENNUNG.test(thema) ? [`interesse.${thema}`] : [] }, { key: 'bausteinLetzter', wert: f.titel },
      );
      break;
    }
    case 'newsletter':
      w.push({ key: 'optinDatum', wert: f.datum }, { key: 'optinQuelle', wert: f.herkunft ? OPTIN_QUELLE[f.herkunft] : 'Website (Double-Opt-in)' }, { key: 'doppeltOptin', wahl: 'doppeltOptin.ja' }, { key: 'kontaktbasis', wahl: 'kontaktbasis.optin' });
      break;
    case 'nachricht':
      w.push(interessent, { key: 'anfrageAnlass', wert: f.anlass });
      break;
  }
  return w.filter(x => (x.wert !== undefined && x.wert !== '') || (Array.isArray(x.wahl) ? x.wahl.length > 0 : !!x.wahl));
}
const OPTIN_QUELLE: Readonly<Record<'seite' | 'check' | 'vorlage', string>> = { seite: 'Newsletter-Seite', check: 'Häkchen im Check', vorlage: 'Häkchen bei der Vorlage' };

/** Die Merkmale des Ereignisses (rein) — nur Schlüssel aus `EREIGNIS_MERKMALE`. */
export function leadEreignisMerkmale(f: LeadFakten): Record<string, string | number | boolean> {
  const roh: Record<string, string | number | boolean | undefined> = (() => {
    switch (f.kanal) {
      case 'check': return { art: f.art, vorlage: f.vorlage, datum: f.datum, genau: f.genau, punkte: f.punkte, stufe: f.stufe, stufe_name: f.stufeName, klasse: f.klasse, score: f.score, sichtbarkeit: f.sichtbarkeit, vertrieb: f.vertrieb, hebel: f.hebel, quelle: f.quelle };
      case 'termin': return { datum: f.datum, art: f.art, quelle: f.quelle };
      case 'vorlage': return { id: f.id, titel: f.titel, thema: f.thema, quelle: f.quelle };
      case 'baustein': return { id: f.id, titel: f.titel, bereich: f.bereich, quelle: f.quelle };
      case 'newsletter': return { datum: f.datum, herkunft: f.herkunft, quelle: f.quelle };
      case 'nachricht': return { anlass: f.anlass, quelle: f.quelle };
      case 'sperre': return { datum: f.datum };
    }
  })();
  const erlaubt = EREIGNIS_MERKMALE[leadEreignisName(f)];
  return Object.fromEntries(Object.entries(roh).filter(([k, v]) => erlaubt.includes(k) && v !== undefined)) as Record<string, string | number | boolean>;
}

// ── Listen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Die Listen einer Formular-Art (rein — die EINE Regel, auch für `eingangKoerper` in lib/brevo/ausgang-server.ts): Liste der Formular-Art, sonst
 * die Anfragen-Liste (nie für den Newsletter), und — nur mit Newsletter-Einwilligung mit vollem Nachweis — die Newsletter-Liste. Listen NUR mit
 * benannter Newsletter-Liste (Prüfung 13.11.): ohne sie ließe sich nicht prüfen, dass eine Formular-Liste nicht doch die Newsletter-Liste ist.
 */
export function formularListen(f: FormularArt, e: BrevoEinstellungen, newsletterEinwilligung: boolean): number[] {
  const listIds: number[] = [];
  if (e.newsletterListe) {
    const fl = e.formulare?.[f]?.liste ?? (f !== 'newsletter' ? e.anfragenListe : undefined);
    if (fl && fl !== e.newsletterListe) listIds.push(fl);
    if (newsletterEinwilligung && !listIds.includes(e.newsletterListe)) listIds.push(e.newsletterListe);
  }
  return listIds;
}

/** Die Listen eines Lead-Ereignisses: wie `formularListen`, dazu „Events“ (Nachricht mit Anlass `events`) und „Kunden“ (Baustein geliefert). */
export function leadListen(f: LeadFakten, e: BrevoEinstellungen, newsletterEinwilligung: boolean): number[] {
  if (f.kanal === 'sperre') return [];
  const l = formularListen(FORMULAR_JE_KANAL[f.kanal], e, newsletterEinwilligung);
  if (!e.newsletterListe) return l;
  const dazu = f.kanal === 'nachricht' && f.anlass === 'events' ? e.leadListen?.events : f.kanal === 'baustein' && f.status === 'geliefert' ? e.leadListen?.kunden : undefined;
  if (dazu && dazu !== e.newsletterListe && !l.includes(dazu)) l.unshift(dazu);
  return l;
}

// ── Die Abbildung ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type FeldStatus =
  | 'gesendet'          // geht an Brevo
  | 'fehlt'             // das Attribut gibt es in Brevo (noch) nicht — weggelassen
  | 'art-passt-nicht'   // das Attribut hat in Brevo eine andere Art — weggelassen (Brevo würde den Wert verwerfen)
  | 'wert-fehlt'        // die Auswahl in Brevo kennt den Wert nicht — weggelassen
  | 'belassen';         // in Brevo steht schon etwas, das bleibt (Regel `leer` bzw. `rang`)

export interface FeldErgebnis {
  key: string;
  /** Name des Attributs in Brevo. */
  name: string;
  status: FeldStatus;
  /** Was gemeint ist (lesbar: Bezeichnung der Auswahl, Zahl, Tag …). */
  wert: LogischerWert;
  /** Was wirklich im Körper steht (bei Auswahl die Zahl aus Brevo) — nur bei `gesendet`. */
  gesendet?: BrevoWert;
  /** Hängt vom Stand in Brevo ab, der hier nicht gelesen wurde (Regel `leer`, `rang`, `vereinen`, `plus`). */
  bedingt?: FeldModus;
  /** Fehlte am 15.11. in Brevo. */
  neu?: true;
}

export interface LeadAbbild {
  kanal: LeadKanal;
  funktion: LeadAenderung;
  /** POST /v3/contacts — null bei `sperre` (dort `aendern`, legt nie einen Kontakt an). */
  kontakt: { email: string; ext_id: string; updateEnabled: true; attributes?: Record<string, BrevoWert>; listIds?: number[] } | null;
  /** PUT /v3/contacts/{adresse} — nur bei `sperre`. */
  aendern: { attributes: Record<string, BrevoWert> } | null;
  /** POST /v3/events. */
  ereignis: { event_name: LeadEreignis; identifiers: { email_id: string }; event_date: string; event_properties?: Record<string, string | number | boolean> };
  felder: FeldErgebnis[];
}

export interface AbbildEingabe {
  fakten: LeadFakten;
  kontakt: LeadKontakt;
  /** Adresse, an die es geht (klein, vom Server geprüft). */
  email: string;
  einstellungen: BrevoEinstellungen;
  /** Zeitpunkt des Ereignisses (ISO). */
  am: string;
  /**
   * Die Attribute aus Brevo. `null` = unbekannt (Brevo nicht eingerichtet bzw. noch nie gelesen): dann gilt der Plan — die Felder ohne `neu`
   * gelten als vorhanden, die mit `neu` als fehlend. NUR für die Vorschau; gesendet wird nie ohne die echte Liste.
   */
  attribute: readonly BrevoAttribut[] | null;
  /**
   * Der Kontakt in Brevo: seine Attribute · `null` = Brevo kennt ihn nicht (alles leer) · `undefined` = nicht gelesen (Vorschau: Felder mit
   * Regel `leer`/`rang`/`vereinen`/`plus` tragen dann `bedingt`).
   */
  bestand?: Record<string, unknown> | null;
  newsletterEinwilligung?: boolean;
  /** Zuständige Person (Vorname des Kontos) — der Server löst sie auf, nie ein fester Name. */
  owner?: string;
}

const klein = (s: string) => s.normalize('NFC').trim().toLowerCase();
const leerWert = (v: unknown): boolean => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length);

/** Die Bezeichnung in Brevo zu einem Wert-Schlüssel (Einstellung der Instanz, sonst Vorgabe). */
const wunsch = (e: BrevoEinstellungen, schluessel: string): string | undefined => e.leadWerte?.[schluessel] ?? LEAD_WERTE_VORGABE[schluessel];
/** Passt eine Bezeichnung aus Brevo zum Wunsch? Ganze Bezeichnung oder ihr Anfang bis zum ersten Leerzeichen („K10 …“). */
const passt = (label: string, w: string): boolean => klein(label) === klein(w) || klein(label).split(' ')[0] === klein(w);
/** Der Stand einer Auswahl in Brevo als Bezeichnung (Annahme A4: Zahl oder Bezeichnung). */
function auswahlLabel(a: BrevoAttribut | undefined, v: unknown): string | undefined {
  if (leerWert(v)) return undefined;
  const t = a?.enumeration?.find(x => x.value === v || String(x.value) === String(v) || klein(x.label) === klein(String(v)));
  return t?.label ?? String(v);
}

/** Die Abbildung (rein): aus Fakten + Kontakt + Brevo-Attributen die drei Körper und je Feld, was geschieht. */
export function leadAbbilden(x: AbbildEingabe): LeadAbbild {
  const { fakten: f, einstellungen: e } = x;
  const nachName = new Map((x.attribute ?? []).map(a => [a.name.toUpperCase(), a]));
  const attributes: Record<string, BrevoWert> = {};
  const felder: FeldErgebnis[] = [];
  for (const fw of leadWerte(f, x.kontakt, { owner: x.owner })) {
    const def = LEAD_FELDER.find(d => d.key === fw.key);
    if (!def) continue;
    const name = e.leadFelder?.[def.key] ?? def.name;
    const modus: FeldModus = fw.immer ? 'immer' : def.modus;
    const basis = { key: def.key, name, ...(def.neu ? { neu: true as const } : {}) };
    // Die Kontakt-Kennung geht als `ext_id` im Körper (belegt), nicht als Attribut.
    if (def.key === 'extId') { felder.push({ ...basis, status: 'gesendet', wert: fw.wert as string, gesendet: fw.wert as string }); continue; }
    const attr = x.attribute ? nachName.get(name.toUpperCase()) : undefined;
    // Lesbarer Wert für die Vorschau (Auswahl: die gewünschte Bezeichnung).
    const lesbar: LogischerWert = fw.wahl !== undefined
      ? (Array.isArray(fw.wahl) ? fw.wahl.map(s => wunsch(e, s) ?? s) : (wunsch(e, fw.wahl) ?? fw.wahl))
      : (fw.wert as LogischerWert);
    if (x.attribute ? !attr : def.neu) { felder.push({ ...basis, status: 'fehlt', wert: lesbar }); continue; }
    const art: AttributArt | null = attr ? attributArt(attr) : def.art;
    const stand = x.bestand ? x.bestand[attr?.name ?? name] : undefined;
    const bedingt = x.bestand === undefined && modus !== 'immer' ? { bedingt: modus } : {};

    // 1 · Der Wert in der Form des Attributs.
    let senden: BrevoWert | undefined;
    if (fw.wahl !== undefined) {
      const wuensche = (Array.isArray(fw.wahl) ? fw.wahl : [fw.wahl]).map(s => wunsch(e, s)).filter((s): s is string => !!s);
      if (art === 'mehrfach') {
        const optionen = attr?.multiCategoryOptions;
        const neu = optionen ? wuensche.map(w => optionen.find(o => klein(o) === klein(w))).filter((o): o is string => !!o) : wuensche;
        if (!neu.length) { felder.push({ ...basis, status: 'wert-fehlt', wert: lesbar }); continue; }
        // Annahme A3: die Liste ersetzt — also den Stand aus Brevo behalten und das Neue dazu.
        const alt = Array.isArray(stand) ? stand.filter((s): s is string => typeof s === 'string') : [];
        senden = [...new Set([...alt, ...neu])];
        if (alt.length && neu.every(n => alt.includes(n))) { felder.push({ ...basis, status: 'belassen', wert: lesbar }); continue; }
      } else if (art === 'auswahl') {
        const treffer = attr?.enumeration?.find(o => passt(o.label, wuensche[0] ?? ''));
        if (attr && !treffer) { felder.push({ ...basis, status: 'wert-fehlt', wert: lesbar }); continue; }
        // Annahme A1: die Zahl der Auswahl. Ohne Attribut-Liste (Vorschau nach Plan) steht die Bezeichnung.
        senden = treffer ? treffer.value : wuensche[0];
        if (senden === undefined) continue;
        if (modus === 'rang' && x.bestand) {
          const ist = auswahlLabel(attr, stand);
          const reihe = (RANG[def.key] ?? []).map(klein);
          const soll = treffer?.label ?? String(wuensche[0]);
          if (ist !== undefined && (reihe.indexOf(klein(ist)) < 0 || reihe.indexOf(klein(soll)) <= reihe.indexOf(klein(ist)))) { felder.push({ ...basis, status: 'belassen', wert: lesbar }); continue; }
        }
        if (modus === 'leer' && x.bestand && !leerWert(stand)) { felder.push({ ...basis, status: 'belassen', wert: lesbar }); continue; }
        felder.push({ ...basis, status: 'gesendet', wert: treffer?.label ?? lesbar, gesendet: senden, ...bedingt });
        attributes[attr?.name ?? name] = senden;
        continue;
      } else if (art === 'text') {
        senden = wuensche.join(', ');
        if (!senden) continue;
      } else { felder.push({ ...basis, status: 'art-passt-nicht', wert: lesbar }); continue; }
    } else {
      const v = fw.wert as LogischerWert;
      if (art === 'text') senden = typeof v === 'boolean' ? (v ? 'ja' : 'nein') : String(v);
      else if (art === 'zahl' && typeof v === 'number') senden = v;
      else if (art === 'datum' && typeof v === 'string' && TAG.test(v)) senden = v;
      else if (art === 'ja-nein' && typeof v === 'boolean') senden = v;
      else { felder.push({ ...basis, status: 'art-passt-nicht', wert: lesbar }); continue; }
    }
    // 2 · Die Regel des Felds gegen den Stand in Brevo.
    if (modus === 'leer' && x.bestand && !leerWert(stand)) { felder.push({ ...basis, status: 'belassen', wert: lesbar }); continue; }
    if (modus === 'plus' && typeof senden === 'number') senden = (Number(stand) > 0 ? Math.floor(Number(stand)) : 0) + 1;
    felder.push({ ...basis, status: 'gesendet', wert: modus === 'plus' ? (senden as number) : lesbar, gesendet: senden, ...bedingt });
    attributes[attr?.name ?? name] = senden;
  }
  const merkmale = leadEreignisMerkmale(f);
  const ereignis: LeadAbbild['ereignis'] = {
    event_name: leadEreignisName(f), identifiers: { email_id: x.email }, event_date: x.am,
    ...(Object.keys(merkmale).length ? { event_properties: merkmale } : {}),
  };
  const funktion = LEAD_FUNKTION[f.kanal];
  if (f.kanal === 'sperre') return { kanal: f.kanal, funktion, kontakt: null, aendern: { attributes }, ereignis, felder };
  const listIds = leadListen(f, e, x.newsletterEinwilligung === true);
  return {
    kanal: f.kanal, funktion, aendern: null, ereignis, felder,
    kontakt: { email: x.email, ext_id: x.kontakt.id, updateEnabled: true, ...(Object.keys(attributes).length ? { attributes } : {}), ...(listIds.length ? { listIds } : {}) },
  };
}

/** Die Namen der Felder, die ein Lead-Ereignis setzen würde (für den Probelauf — nur Namen, nie Werte). */
export function leadFeldNamen(f: LeadFakten, k: LeadKontakt, e: BrevoEinstellungen, owner?: string): string[] {
  return leadWerte(f, k, { owner }).map(w => { const d = LEAD_FELDER.find(x => x.key === w.key) as LeadFeldDef | undefined; return d ? (e.leadFelder?.[d.key] ?? d.name) : ''; }).filter(Boolean);
}

/** Die Felder, die am 15.11. in Brevo fehlten, bzw. — mit der echten Attribut-Liste — die jetzt fehlen oder eine andere Art haben. */
export function felderLage(e: BrevoEinstellungen, attribute: readonly BrevoAttribut[] | null): { vorhanden: { key: string; name: string; art: AttributArt; wozu: string }[]; fehlt: { key: string; name: string; art: AttributArt; wozu: string; grund: 'fehlt' | 'andere-art'; artInBrevo?: string }[] } {
  const nachName = new Map((attribute ?? []).map(a => [a.name.toUpperCase(), a]));
  const vorhanden: ReturnType<typeof felderLage>['vorhanden'] = [], fehlt: ReturnType<typeof felderLage>['fehlt'] = [];
  for (const d of LEAD_FELDER) {
    const name = e.leadFelder?.[d.key] ?? d.name;
    const z = { key: d.key, name, art: d.art, wozu: d.wozu };
    if (!attribute) { if (d.neu) fehlt.push({ ...z, grund: 'fehlt' }); else vorhanden.push(z); continue; }
    const a = nachName.get(name.toUpperCase());
    if (!a) { fehlt.push({ ...z, grund: 'fehlt' }); continue; }
    const art = attributArt(a);
    // Ein Text-Attribut nimmt jeden einfachen Wert; sonst muss die Art passen.
    if (art === d.art || art === 'text') vorhanden.push(z); else fehlt.push({ ...z, grund: 'andere-art', artInBrevo: a.category === 'category' ? 'Auswahl' : (a.type ?? a.category ?? 'unbekannt') });
  }
  return { vorhanden, fehlt };
}

// ── Beispiele für die Vorschau je Kanal (erfunden, neutral) ─────────────────────────────────────────────────────────────────────────

export const BEISPIEL_KONTAKT: LeadKontakt = { id: 'c-beispiel', email: 'erika.beispiel@example.invalid', vorname: 'Erika', nachname: 'Beispiel', firma: 'Beispiel GmbH', position: 'Geschäftsführung', telefon: '+4915500000000', anrede: 'Sie' };

/** Je Ereignis ein erfundenes Beispiel — damit die Vorschau auch ohne echten Lead zeigt, was je Kanal an Brevo ginge. */
export function leadBeispiele(heute: string): { titel: string; fakten: LeadFakten }[] {
  return [
    { titel: 'Check kurz abgeschlossen', fakten: { kanal: 'check', vorlage: 'beispiel-check', art: 'kurz', datum: heute, genau: false, punkte: 46, stufe: 2, stufeName: 'Einsteiger', klasse: 'B', score: 21, hebel: 'Daten und Systeme', bereiche: { strategie: 55, ki: 40, automatisierung: 45, daten: 30, team: 60 }, interesse: ['innovation'], branche: 'Dienstleistung', mitarbeiter: '10 bis 49', umsatzKlasse: '1 bis 5 Mio. €', ziel: 'Mehr Zeit, weniger Handarbeit', startup: false, quelle: 'homepage_hero' } },
    { titel: 'Check ausführlich abgeschlossen', fakten: { kanal: 'check', vorlage: 'beispiel-check', art: 'ausfuehrlich', datum: heute, genau: true, punkte: 58, stufe: 3, stufeName: 'Fortgeschritten', klasse: 'A', score: 27, hebel: 'KI im Alltag', bereiche: { strategie: 70, ki: 35, automatisierung: 60, daten: 55, team: 65 }, interesse: ['innovation'], branche: 'Handwerk', mitarbeiter: '50 bis 249' } },
    { titel: 'Zweiter Check (Sichtbarkeit und Vertrieb) abgeschlossen', fakten: { kanal: 'check', vorlage: 'beispiel-zwei', art: 'beispiel-zwei', datum: heute, genau: true, punkte: 52, stufe: 2, stufeName: 'Auf dem Weg', klasse: 'B', score: 22, sichtbarkeit: 64, vertrieb: 40, hebel: 'Neukunden', interesse: ['vertrieb'] } },
    { titel: 'Termin angefragt', fakten: { kanal: 'termin', status: 'angefragt', datum: heute, art: 'Erstgespräch' } },
    { titel: 'Termin bestätigt', fakten: { kanal: 'termin', status: 'bestaetigt', datum: heute, art: 'Erstgespräch' } },
    { titel: 'Termin abgesagt', fakten: { kanal: 'termin', status: 'abgesagt', datum: heute, art: 'Erstgespräch' } },
    { titel: 'Vorlage angefordert', fakten: { kanal: 'vorlage', id: 'beispiel-vorlage', titel: 'Beispiel-Vorlage', thema: 'vertrieb' } },
    { titel: 'Baustein bestellt', fakten: { kanal: 'baustein', status: 'bestellt', id: 'beispiel-baustein', titel: 'Beispiel-Baustein', bereich: 'Sichtbarkeit' } },
    { titel: 'Baustein geliefert', fakten: { kanal: 'baustein', status: 'geliefert', id: 'beispiel-baustein', titel: 'Beispiel-Baustein', bereich: 'Sichtbarkeit' } },
    { titel: 'Newsletter bestätigt', fakten: { kanal: 'newsletter', datum: heute, herkunft: 'seite' } },
    { titel: 'Nachricht eingegangen', fakten: { kanal: 'nachricht', anlass: 'events' } },
    { titel: 'Werbesperre gesetzt', fakten: { kanal: 'sperre', datum: heute } },
  ];
}

/** Was nie nach Brevo geht — für die Vorschau (derselbe Wortlaut wie im Plan vom 15.11.). */
export const NIE_NACH_BREVO: readonly string[] = [
  'Freie Texte: Antworten in eigenen Worten, Beleg-Antworten, Anmerkungen, Anliegen, Nachrichten',
  'Einzelne Antworten je Frage (die Bereichswerte reichen)',
  'Rechnungsanschrift, Beträge, Bankdaten',
  'Notizen, auch private, und der Verlauf der Akte',
  'Kontakte mit eingeschränkter Verarbeitung (Art. 18) gar nicht; Kontakte mit Werbesperre nur als Sperre',
];
