// ─── Vision Control › Abläufe MIT Gegenstand per Satz — ohne Modell (19.12.; Ergänzung zu lib/manni/befehle.ts) ─────────────────────────────
// Rein, client- und serversicher. „Bereite den Termin mit <Name> vor“, „Bereite Termin <Titel> vor“, „Starte das Mandat <Name>“, „Event <Name>
// nachbereiten“, „Bereite den Prozess <Name> vor“ — die Abläufe, die genau EINEN Gegenstand brauchen. Diese Datei ZERLEGT den Satz nur
// (Ablauf-Art + Art des Gegenstands + Name, wie getippt). Gesucht, geprüft und gestartet wird auf dem SERVER
// (lib/manni/befehle-gegenstand-server.ts) mit den vorhandenen Prüfern der Bühne — nur Eindeutiges, nur was die Person in diesem Modus sehen darf.
// Vorsichtig wie `befehlErkennen`: nur ein kurzer Satz, der GANZ ein Befehl ist (Anfang bis Ende); Fragen, Verneinungen und Zeitangaben
// („morgen“, „gestern“) starten nie etwas — der Satz geht dann normal an Manni. Der Bereich kommt NIE aus dem Satz: gesucht wird nur unter den
// Regeln des Modus, den der Server entschieden hat. Heute sind alle diese Abläufe Business; im Modus Privat erkennt die Datei nichts.

import type { AblaufBereich } from '@/lib/ablauf/typen';
import { befehlNorm } from './befehle';

/** Was der Ablauf als Gegenstand braucht. */
export type GegenstandArt = 'termin' | 'mandat' | 'event' | 'prozess';
/** Das Verb des Satzes: vorbereiten · nachbereiten · starten. */
export type GegenstandVerb = 'vor' | 'nach' | 'start';

export interface GegenstandRegel {
  gegenstand: GegenstandArt;
  /** Wörter, unter denen man den Gegenstand nennt (normalisiert: klein, ä→ae …). */
  worte: readonly string[];
  /** Verb → Kennung der Ablauf-Art (lib/ablauf/arten). Kennungen nie ändern. */
  ablauf: Readonly<Partial<Record<GegenstandVerb, string>>>;
}

/**
 * Je Bereich die Abläufe, die genau EINEN Gegenstand brauchen. „Prozess … starten“ steht bewusst NICHT hier: einen Prozess zu starten ist eine
 * eigene Wirkung (Karte `prozess_starten`), kein geführter Ablauf — nur „vorbereiten“ ist einer.
 */
export const GEGENSTAND_ARTEN: Readonly<Record<AblaufBereich, readonly GegenstandRegel[]>> = {
  business: [
    { gegenstand: 'termin', worte: ['termin', 'meeting', 'gespraech', 'call'], ablauf: { vor: 'termin-vorbereiten' } },
    { gegenstand: 'event', worte: ['event', 'veranstaltung'], ablauf: { vor: 'event-vorbereiten', nach: 'event-nachbereiten' } },
    { gegenstand: 'prozess', worte: ['prozess'], ablauf: { vor: 'prozess-vorbereiten' } },
    { gegenstand: 'mandat', worte: ['mandat', 'onboarding'], ablauf: { start: 'mandat-start' } },
  ],
  privat: [],
};

export interface GegenstandWunsch {
  /** Kennung der Ablauf-Art, die starten soll. */
  ablauf: string;
  gegenstand: GegenstandArt;
  /**
   * Wie der Name gemeint ist: `titel` = der Gegenstand heißt so · `partner` = nur beim Termin: „mit <Name>“ — der Kontakt bzw. die Firma, an
   * der der Termin hängt.
   */
  ueber: 'titel' | 'partner';
  /** Der Name, wie er getippt wurde (Groß-/Kleinschreibung, Umlaute) — verglichen wird erst beim Suchen auf dem Server. */
  name: string;
}

/** Höchstens so lang darf der ganze Satz sein — länger ist ein Auftrag mit Zusätzen, kein reiner Befehl. */
export const GEGENSTAND_MAX_ZEICHEN = 100;
/** Länge des Namens (Zeichen). */
export const GEGENSTAND_NAME = { min: 2, max: 60 } as const;

// Fragen, Verneinungen, Bedingungen, Zeitangaben — steht eines dieser Wörter irgendwo im Satz (auch im Namen), startet nichts.
const NIE = /\b(?:nicht|kein|keine|keinen|keinem|nie|niemals|ohne|wie|was|wann|warum|wieso|weshalb|wer|wo|ob|kannst|koenntest|kann|koennen|soll|sollen|sollte|sollten|wuerdest|hast|habe|hab|ist|sind|war|lief|gestern|heute|morgen|uebermorgen|spaeter|vielleicht|falls|wenn|oder)\b/;

const VORSPANN = String.raw`(?:(?:ok(?:ay)?|so|gut|hey\s+manni|manni),?\s+)?(?:bitte\s+)?`;
const FUELL = String.raw`(?:(?:den|das|die|dem|der|meinen|meine|mein|unseren|unsere|unser|einen|eine|ein|mir|uns|mal|kurz|jetzt|bitte)\s+)*`;
const ENDE = String.raw`(?:\s+(?:bitte|jetzt|mal))*`;
// „Bereite … vor/nach“ (trennbares Verb) · „… vorbereiten/nachbereiten/starten“ (Verb am Ende) · „Starte …“ (Verb vorn).
const FORM_TRENNBAR = new RegExp(`^${VORSPANN}bereite\\s+${FUELL}(\\S+)\\s+(.+?)\\s+(vor|nach)${ENDE}$`, 'i');
const FORM_HINTEN = new RegExp(`^${VORSPANN}(?:lass\\s+uns\\s+)?${FUELL}(\\S+)\\s+(.+?)\\s+(vorbereiten|nachbereiten|starten|beginnen)${ENDE}$`, 'i');
const FORM_VORN = new RegExp(`^${VORSPANN}(?:starte|beginne)\\s+${FUELL}(\\S+)\\s+(.+?)${ENDE}$`, 'i');
const VERB: Readonly<Record<string, GegenstandVerb>> = { vor: 'vor', nach: 'nach', vorbereiten: 'vor', nachbereiten: 'nach', starten: 'start', beginnen: 'start' };

const PARTNER = /^mit(?:\s+|$)(?:(?:der|dem|den|herrn|herr|frau|firma)\s+)*/i;
const VOR_NAME = /^(?:(?:für|fuer|von|vom|zu|zum|zur|mit|bei|namens|nummer|nr\.?)\s+)?(?:(?:den|dem|der|die|das|firma|kunde|kunden|kundin)\s+)*/i;
const NUR_FUELLWORT = /^(?:für|fuer|von|vom|zu|zum|zur|mit|bei|namens|nummer|den|dem|der|die|das|firma|kunde|kunden|kundin)$/i;
const ohneZeichen = (s: string) => s.replace(/^[„"'“‚‘»«]+|[“"'”’‘»«]+$/g, '').trim();

/**
 * Den Satz zerlegen — oder null: kein reiner Befehl mit Gegenstand, falscher Modus, Frage/Verneinung, zu lang, kein brauchbarer Name.
 * Zerlegt NUR: ob es den Gegenstand gibt, ob er eindeutig ist und ob die Person ihn sehen darf, entscheidet allein der Server.
 */
export function gegenstandBefehl(text: string, modus: AblaufBereich | null | undefined): GegenstandWunsch | null {
  if (modus !== 'business' && modus !== 'privat') return null;
  const regeln = GEGENSTAND_ARTEN[modus];
  if (!regeln.length || typeof text !== 'string') return null;
  if (!text.trim() || text.length > GEGENSTAND_MAX_ZEICHEN || /[?\n\r]/.test(text)) return null;
  const roh = text.replace(/[.!…]+\s*$/, '').replace(/\s+/g, ' ').trim();
  if (!roh || NIE.test(befehlNorm(roh))) return null;

  let wort = '', rest = '', verb: GegenstandVerb | null = null;
  const a = FORM_TRENNBAR.exec(roh);
  const b = a ? null : FORM_HINTEN.exec(roh);
  const c = a || b ? null : FORM_VORN.exec(roh);
  if (a) { wort = a[1]; rest = a[2]; verb = VERB[a[3].toLowerCase()] ?? null; }
  else if (b) { wort = b[1]; rest = b[2]; verb = VERB[b[3].toLowerCase()] ?? null; }
  else if (c) { wort = c[1]; rest = c[2]; verb = 'start'; }
  if (!verb) return null;

  const w = befehlNorm(wort);
  const regel = regeln.find(r => r.worte.includes(w));
  const ablauf = regel?.ablauf[verb];
  if (!regel || !ablauf) return null;

  // Termin: „mit <Name>“ meint den Menschen bzw. die Firma des Termins; sonst ist es der Titel des Termins.
  const partner = regel.gegenstand === 'termin' && PARTNER.test(rest);
  const name = ohneZeichen(partner ? rest.replace(PARTNER, '') : rest.replace(VOR_NAME, ''));
  if (name.length < GEGENSTAND_NAME.min || name.length > GEGENSTAND_NAME.max || !/[\p{L}\p{N}]/u.test(name)) return null;
  // Nur ein Füllwort („für“, „mit“, „den“) ist kein Name — z. B. eine Vorlage, die ohne Namen abgeschickt wurde (19.12.).
  if (NUR_FUELLWORT.test(name)) return null;
  return { ablauf, gegenstand: regel.gegenstand, ueber: partner ? 'partner' : 'titel', name };
}

/** Für Wächter: jede Ablauf-Art, die diese Datei starten kann, mit ihrem Bereich. */
export const GEGENSTAND_ABLAEUFE: readonly { ablauf: string; bereich: AblaufBereich; gegenstand: GegenstandArt }[] =
  (Object.keys(GEGENSTAND_ARTEN) as AblaufBereich[]).flatMap(bereich => GEGENSTAND_ARTEN[bereich].flatMap(r => Object.values(r.ablauf).filter((x): x is string => typeof x === 'string').map(ablauf => ({ ablauf, bereich, gegenstand: r.gegenstand }))));

// ── Vorlagen für die „/“-Liste (19.12., Assists) ─────────────────────────────────────────────────────────────────────────────────────────
/**
 * Die Sätze mit Gegenstand als Vorlage: `anfang` + <Name> + `ende`. Die Oberfläche setzt sie ins Eingabefeld und den Cursor an die Stelle des Namens —
 * die Person tippt nur noch den Namen und sendet. Jede Vorlage muss mit einem Namen von `gegenstandBefehl` im Modus als ihre Art erkannt werden (Wächter).
 */
export interface GegenstandVorlage { id: string; text: string; anfang: string; ende: string; ablauf: string }
export const GEGENSTAND_VORLAGEN: Readonly<Record<AblaufBereich, readonly GegenstandVorlage[]>> = {
  business: [
    { id: 'termin', text: 'Termin vorbereiten mit …', anfang: 'Bereite den Termin mit ', ende: ' vor', ablauf: 'termin-vorbereiten' },
    { id: 'onboarding', text: 'Onboarding starten für …', anfang: 'Starte das Onboarding für ', ende: '', ablauf: 'mandat-start' },
    { id: 'event-vor', text: 'Event vorbereiten …', anfang: 'Bereite das Event ', ende: ' vor', ablauf: 'event-vorbereiten' },
    { id: 'event-nach', text: 'Event nachbereiten …', anfang: 'Bereite das Event ', ende: ' nach', ablauf: 'event-nachbereiten' },
    { id: 'prozess', text: 'Prozess vorbereiten …', anfang: 'Bereite den Prozess ', ende: ' vor', ablauf: 'prozess-vorbereiten' },
  ],
  privat: [],
};
export const gegenstandVorlagen = (modus: AblaufBereich | null | undefined): readonly GegenstandVorlage[] => (modus === 'business' || modus === 'privat' ? GEGENSTAND_VORLAGEN[modus] : []);
