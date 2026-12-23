// ─── Vision Control › geführte Runden per Satz starten — ohne Modell (19.12.; Vorbild: Befehle der AI Akquise, in eigenen Worten) ─────────
// Rein, client- und serversicher. „Power Hour starten“, „Starte die Follow-up-Runde“, „Lass uns den Tag starten“ — erkannt im CODE, nicht vom
// Modell: der Ablauf startet sofort, ohne Wartezeit, ohne KI-Kosten und auch dann, wenn kein KI-Zugang da ist. Vorsichtig wie „öffne …“
// (lib/manni/oeffnen.ts): nur ein Satz, der GANZ ein Startbefehl ist (Anfang bis Ende) — „ich will heute keine Power Hour“ oder „wie lief die
// Power Hour?“ starten nie etwas. Der Bereich kommt NIE aus dem Satz: gesucht wird nur unter den Arten des Modus, den der Server entschieden hat
// (Kopf-Schalter, Konto „nur Business“ immer Business). Was einen Gegenstand braucht (ein Termin, ein Event, ein Mandat, ein Prozess), steht nicht
// in dieser Liste — das zerlegt lib/manni/befehle-gegenstand.ts („Bereite den Termin mit … vor“), aufgelöst wird der Gegenstand auf dem Server.

import type { AblaufBereich } from '@/lib/ablauf/typen';

/** Namen des Morgens (22.12., A4) — normalisiert. Erkannt NUR über `morgenGruss` (ganzer Satz), weil „morgen“ sonst als Zeitangabe nie startet. */
const MORGEN_NAMEN: readonly string[] = ['guten morgen', 'moin', 'morgenrunde', 'morgen runde', 'morgen mit manni'];
/**
 * Der ganze Satz ist ein Morgengruß oder der Wunsch nach der Morgenrunde („Guten Morgen“, „Guten Morgen, Manni“, „Moin“, „Starte die Morgenrunde“,
 * „Morgen mit Manni“) — rein, normalisierte Eingabe. „Was ist morgen?“, „Morgen Power Hour“ oder „Guten Morgen, wie lief gestern?“ zählen nie.
 */
export function morgenGruss(n: string): boolean {
  return /^(?:(?:hey|hallo|ok|okay|so)\s+)?(?:manni\s+)?(?:(?:starte|start|beginne|lass uns|mach)\s+)?(?:(?:die|den|meine|meinen|unsere)\s+)?(?:guten morgen|moin(?: moin)?|morgenrunde|morgen runde|morgen mit manni)(?:\s+manni)?(?:\s+(?:starten|beginnen|bitte))?$/.test(n);
}

/**
 * Je Art die Namen, unter denen man sie startet (normalisiert: klein, ä→ae …). Nur Arten ohne Pflicht-Eingabe. Kennungen nie ändern.
 * `satz` (19.12., Tempo): der Startbefehl in normaler Schreibweise — so steht er in der „/“-Liste des Docks und als Einstieg; `befehlErkennen` erkennt
 * ihn im selben Modus als genau diese Art (Wächter tests/vision-tempo-ablauf.test.ts). Ohne Namen, Firmen, Beträge.
 */
export const BEFEHL_ARTEN: Readonly<Record<AblaufBereich, readonly { art: string; satz: string; namen: readonly string[]; nurMitVerb?: readonly string[]; /** 23.12.: feste Start-Eingabe der Art (z. B. Horizont) — nur Daten aus dieser Liste, nie aus dem Satz. */ eingabe?: Readonly<Record<string, string>> }[]>> = {
  business: [
    { art: 'power-hour', satz: 'Power Hour starten', namen: ['power hour', 'powerhour', 'power stunde', 'anrufstunde', 'telefonstunde'] },
    { art: 'followup-runde', satz: 'Follow-ups durchgehen', namen: ['follow up runde', 'followup runde', 'follow ups', 'followups', 'follow up', 'nachfass runde', 'nachfassrunde'] },
    { art: 'pipeline-review', satz: 'Pipeline-Review starten', namen: ['pipeline review', 'pipeline durchgang', 'pipeline', 'deal review', 'deals durchgehen'], nurMitVerb: ['pipeline'] },
    { art: 'qualifizierung-runde', satz: 'Qualifizierungsrunde starten', namen: ['qualifizierungsrunde', 'qualifizierung', 'qualifizierungs runde', 'leads qualifizieren'] },
    { art: 'forderungs-lauf', satz: 'Forderungs-Lauf starten', namen: ['forderungs lauf', 'forderungslauf', 'mahnlauf', 'mahnungen', 'offene posten'], nurMitVerb: ['mahnungen'] },
    { art: 'rechnungs-lauf', satz: 'Rechnungs-Lauf starten', namen: ['rechnungs lauf', 'rechnungslauf', 'rechnungen schreiben', 'rechnungen stellen'] },
    { art: 'monatsabschluss', satz: 'Monatsabschluss starten', namen: ['monatsabschluss', 'monats abschluss'] },
    { art: 'woche-planen', satz: 'Woche planen', namen: ['wochenplanung', 'woche planen', 'die woche planen'] },
    { art: 'wochenabschluss', satz: 'Wochenabschluss', namen: ['wochenabschluss', 'wochen abschluss', 'woche abschliessen', 'die woche abschliessen',
      // 23.12. (B5): der Rückblick der Vertriebswoche ist derselbe Ablauf.
      'wochenrueckblick vertrieb', 'wochen rueckblick vertrieb', 'vertriebswoche abschliessen', 'vertriebs wochenrueckblick', 'rueckblick vertrieb'] },
    { art: 'ziele-review', satz: 'Ziele-Review starten', namen: ['ziele review', 'zielereview', 'ziel review', 'ziele durchgehen'] },
    // 23.12. (Monat/Quartal/Jahr planen): dieselbe Art mit festem Horizont — der Satz wählt nur aus dieser Liste.
    { art: 'ziele-review', satz: 'Monat planen', namen: ['monat planen', 'den monat planen', 'monatsplanung'], eingabe: { horizont: 'monat' } },
    { art: 'ziele-review', satz: 'Quartal planen', namen: ['quartal planen', 'das quartal planen', 'quartalsplanung'], eingabe: { horizont: 'quartal' } },
    { art: 'ziele-review', satz: 'Jahr planen', namen: ['jahr planen', 'das jahr planen', 'jahresplanung', 'jahresplan'], eingabe: { horizont: 'jahr' } },
    { art: 'fristen-durchgang', satz: 'Fristen durchgehen', namen: ['fristen durchgang', 'fristendurchgang', 'fristen durchgehen', 'fristen'] },
    { art: 'freigaben-durchgang', satz: 'Freigaben durchgehen', namen: ['freigaben durchgang', 'freigabendurchgang', 'freigaben durchgehen', 'freigaben'] },
    { art: 'lieferwoche', satz: 'Lieferwoche starten', namen: ['lieferwoche', 'liefer woche'] },
    { art: 'tag-starten', satz: 'Tag starten', namen: ['tag starten', 'den tag starten', 'meinen tag starten', 'tagesstart'] },
    { art: 'inbox-durchgang', satz: 'Inbox durchgehen', namen: ['inbox durchgang', 'inboxdurchgang', 'inbox durchgehen', 'posteingang durchgehen', 'inbox zero', 'inbox'] },
    { art: 'netzwerk-runde', satz: 'Netzwerk-Runde starten', namen: ['netzwerk runde', 'netzwerkrunde', 'netzwerk pflegen', 'kontaktpflege'] },
    // 22.12. (Vertrieb geschärft): fünf weitere Runden; bloße Sammelworte („Angebote“, „Wiedervorlagen“, „LinkedIn“) sind eher Fragen → nur mit Startverb.
    { art: 'termine-nachbereiten', satz: 'Termine nachbereiten', namen: ['termine nachbereiten', 'termin nachbereitung', 'termine nachbereitung', 'nachbereitung'] },
    { art: 'angebote-runde', satz: 'Angebote durchgehen', namen: ['angebote', 'offene angebote', 'angebote runde', 'angebotsrunde', 'angebote durchgehen', 'angebote nachfassen'], nurMitVerb: ['angebote', 'offene angebote'] },
    { art: 'empfehlung-runde', satz: 'Empfehlungen anfragen', namen: ['empfehlungen anfragen', 'empfehlungs runde', 'empfehlungsrunde', 'um empfehlungen bitten'] },
    { art: 'wiedervorlage-runde', satz: 'Wiedervorlagen durchgehen', namen: ['wiedervorlagen', 'wiedervorlage runde', 'wiedervorlagerunde', 'wiedervorlagen durchgehen'], nurMitVerb: ['wiedervorlagen'] },
    { art: 'linkedin-runde', satz: 'LinkedIn-Runde starten', namen: ['linkedin runde', 'linkedinrunde', 'linkedin'], nurMitVerb: ['linkedin'] },
    // 22.12. (MANNI_5X_PLAN A4): Morgen mit Manni — Gruß und Morgenrunde erkennt `morgenGruss` (das Wort „morgen“ allein hieße sonst „am nächsten Tag“).
    { art: 'morgen', satz: 'Guten Morgen', namen: MORGEN_NAMEN },
  ],
  privat: [
    { art: 'morgen-privat', satz: 'Guten Morgen', namen: MORGEN_NAMEN },
    { art: 'tag-starten-privat', satz: 'Tag starten', namen: ['tag starten', 'den tag starten', 'meinen tag starten', 'tagesstart'] },
    { art: 'tages-check-in', satz: 'Tages-Check-in starten', namen: ['tages check in', 'check in', 'checkin', 'tagescheck'] },
    { art: 'woche-privat', satz: 'Woche planen', namen: ['woche planen', 'die woche planen', 'wochenplanung'] },
    { art: 'wochen-rueckblick-privat', satz: 'Wochen-Rückblick starten', namen: ['wochen rueckblick', 'wochenrueckblick', 'rueckblick'] },
    { art: 'ziele-review-privat', satz: 'Ziele-Review starten', namen: ['ziele review', 'zielereview', 'ziel review', 'ziele durchgehen'] },
    { art: 'ziele-review-privat', satz: 'Monat planen', namen: ['monat planen', 'den monat planen', 'monatsplanung'], eingabe: { horizont: 'monat' } },
    { art: 'ziele-review-privat', satz: 'Quartal planen', namen: ['quartal planen', 'das quartal planen', 'quartalsplanung'], eingabe: { horizont: 'quartal' } },
    { art: 'ziele-review-privat', satz: 'Jahr planen', namen: ['jahr planen', 'das jahr planen', 'jahresplanung', 'jahresplan'], eingabe: { horizont: 'jahr' } },
    { art: 'freigaben-durchgang-privat', satz: 'Freigaben durchgehen', namen: ['freigaben durchgang', 'freigabendurchgang', 'freigaben durchgehen', 'freigaben'] },
    { art: 'inbox-durchgang-privat', satz: 'Inbox durchgehen', namen: ['inbox durchgang', 'inboxdurchgang', 'inbox durchgehen', 'posteingang durchgehen', 'inbox zero', 'inbox'] },
  ],
};

/** Klein, Umlaute ausgeschrieben, Satzzeichen weg — dieselbe Schreibweise wie die Namen oben. */
export const befehlNorm = (s: string): string => s.toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Vorn: das Startwort (oder nichts — „Power Hour“ allein reicht). Hinten: das Startwort als Verb am Ende. Dazwischen nur der Name (mit Artikel).
const VORN = /^(?:(?:ok(?:ay)?|so|gut|hey manni|manni)\s+)?(?:bitte\s+)?(?:(?:starte|start|beginne|beginn|mach|mache|lass\s+uns|machen\s+wir|starten\s+wir|los\s+mit|jetzt|auf\s+zur|auf\s+zum|ab\s+in\s+die)\s+)?(?:(?:die|den|das|eine|einen|meine|meinen|unsere|unseren|kurz|kurze|kurzen|schnell|schnelle|schnellen)\s+)*/;
const HINTEN = /(?:\s+(?:starten|beginnen|machen|durchgehen|durchziehen|anfangen|bitte|jetzt|los|mit mir|zusammen))*$/;
/**
 * Ein Startverb im Satz (vorn oder hinten) — für Namen in `nurMitVerb` (22.12.): „Pipeline“ oder „Mahnungen“ allein ist eher eine Frage nach der
 * Lage („zeig mir …“) als ein Startbefehl und startet darum nichts; „Starte die Pipeline“, „Mahnungen durchgehen“ schon.
 */
const VERB_VORN = /^(?:(?:ok(?:ay)?|so|gut|hey manni|manni)\s+)?(?:bitte\s+)?(?:starte|start|beginne|beginn|mach|mache|lass\s+uns|machen\s+wir|starten\s+wir|los\s+mit)\s/;
const VERB_HINTEN = /\s(?:starten|beginnen|machen|durchgehen|durchziehen|anfangen)(?:\s+(?:bitte|jetzt|los|mit mir|zusammen))*$/;

/** Höchstens so lang darf der ganze Satz sein — ein längerer Text ist eine Frage oder ein Auftrag, kein Startbefehl. */
export const BEFEHL_MAX_ZEICHEN = 60;

/**
 * Die Art, die dieser Satz im Modus starten soll — oder null. Nur der GANZE Satz zählt; „nicht“/„kein“ und Fragen starten nie.
 * Ein Name, den beide Modi kennen („Tag starten“), startet immer die Art DES MODUS — der Satz wählt nie den Bereich.
 */
export function befehlErkennen(text: string, modus: AblaufBereich | null | undefined): { art: string; eingabe?: Record<string, string> } | null {
  if (modus !== 'business' && modus !== 'privat') return null;
  if (typeof text !== 'string' || !text.trim() || text.length > BEFEHL_MAX_ZEICHEN || text.includes('?')) return null;
  const n = befehlNorm(text);
  if (n && morgenGruss(n)) return { art: modus === 'privat' ? 'morgen-privat' : 'morgen' };
  if (!n || /\b(?:nicht|kein|keine|keinen|nie|ohne|wie|was|wann|warum|wieso|lief|war|gestern|morgen)\b/.test(n)) return null;
  const kern = n.replace(VORN, '').replace(HINTEN, '').trim();
  if (!kern) return null;
  // „starten“ gehört bei „Tag starten“ zum Namen — darum zusätzlich der Satz nur ohne Vorspann.
  const ohneVorn = n.replace(VORN, '').trim();
  // „Starte meinen Tag“: das Startwort stand vorn — dann zählt der Name auch mit „starten“ hinten („tag starten“).
  const mitVerb = /\b(?:starte|start|beginne|beginn|lass uns|starten wir)\b/.test(n);
  const kandidaten = [kern, ohneVorn, ...(mitVerb ? [`${kern} starten`] : [])];
  const verb = VERB_VORN.test(n) || VERB_HINTEN.test(n);
  for (const a of BEFEHL_ARTEN[modus]) {
    if (kandidaten.some(k => a.namen.includes(k) && (verb || !a.nurMitVerb?.includes(k)))) return { art: a.art, ...(a.eingabe ? { eingabe: { ...a.eingabe } } : {}) };
  }
  return null;
}

/** Die Startbefehle des Modus für die Oberfläche („/“-Liste, Einstiege): Art + Satz. Gestartet wird damit über denselben Weg wie getippt (`/api/kimmi`, ohne Modell). */
export const befehlSaetze = (modus: AblaufBereich | null | undefined): readonly { art: string; satz: string }[] =>
  (modus === 'business' || modus === 'privat' ? BEFEHL_ARTEN[modus] : []).map(a => ({ art: a.art, satz: a.satz }));
/** Der Startbefehl einer Art im Modus — oder null. */
export const befehlSatz = (art: string, modus: AblaufBereich | null | undefined): string | null => befehlSaetze(modus).find(a => a.art === art)?.satz ?? null;
