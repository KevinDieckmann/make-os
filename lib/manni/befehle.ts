// ─── Vision Control › geführte Runden per Satz starten — ohne Modell (19.12.; Vorbild: Befehle der AI Akquise, in eigenen Worten) ─────────
// Rein, client- und serversicher. „Power Hour starten“, „Starte die Follow-up-Runde“, „Lass uns den Tag starten“ — erkannt im CODE, nicht vom
// Modell: der Ablauf startet sofort, ohne Wartezeit, ohne KI-Kosten und auch dann, wenn kein KI-Zugang da ist. Vorsichtig wie „öffne …“
// (lib/manni/oeffnen.ts): nur ein Satz, der GANZ ein Startbefehl ist (Anfang bis Ende) — „ich will heute keine Power Hour“ oder „wie lief die
// Power Hour?“ starten nie etwas. Der Bereich kommt NIE aus dem Satz: gesucht wird nur unter den Arten des Modus, den der Server entschieden hat
// (Kopf-Schalter, Konto „nur Business“ immer Business). Was einen Gegenstand braucht (ein Termin, ein Event, ein Mandat, ein Prozess), steht nicht
// in dieser Liste — dafür fragt Manni nach.

import type { AblaufBereich } from '@/lib/ablauf/typen';

/** Je Art die Namen, unter denen man sie startet (normalisiert: klein, ä→ae …). Nur Arten ohne Pflicht-Eingabe. Kennungen nie ändern. */
export const BEFEHL_ARTEN: Readonly<Record<AblaufBereich, readonly { art: string; namen: readonly string[] }[]>> = {
  business: [
    { art: 'power-hour', namen: ['power hour', 'powerhour', 'power stunde', 'anrufstunde', 'telefonstunde'] },
    { art: 'followup-runde', namen: ['follow up runde', 'followup runde', 'follow ups', 'followups', 'follow up', 'nachfass runde', 'nachfassrunde'] },
    { art: 'pipeline-review', namen: ['pipeline review', 'pipeline durchgang', 'pipeline', 'deal review', 'deals durchgehen'] },
    { art: 'qualifizierung-runde', namen: ['qualifizierungsrunde', 'qualifizierung', 'qualifizierungs runde', 'leads qualifizieren'] },
    { art: 'forderungs-lauf', namen: ['forderungs lauf', 'forderungslauf', 'mahnlauf', 'mahnungen', 'offene posten'] },
    { art: 'rechnungs-lauf', namen: ['rechnungs lauf', 'rechnungslauf', 'rechnungen schreiben', 'rechnungen stellen'] },
    { art: 'monatsabschluss', namen: ['monatsabschluss', 'monats abschluss'] },
    { art: 'woche-planen', namen: ['wochenplanung', 'woche planen', 'die woche planen'] },
    { art: 'ziele-review', namen: ['ziele review', 'zielereview', 'ziel review', 'ziele durchgehen'] },
    { art: 'fristen-durchgang', namen: ['fristen durchgang', 'fristendurchgang', 'fristen durchgehen', 'fristen'] },
    { art: 'freigaben-durchgang', namen: ['freigaben durchgang', 'freigabendurchgang', 'freigaben durchgehen', 'freigaben'] },
    { art: 'lieferwoche', namen: ['lieferwoche', 'liefer woche'] },
    { art: 'tag-starten', namen: ['tag starten', 'den tag starten', 'meinen tag starten', 'tagesstart'] },
    { art: 'inbox-durchgang', namen: ['inbox durchgang', 'inboxdurchgang', 'inbox durchgehen', 'posteingang durchgehen', 'inbox zero', 'inbox'] },
    { art: 'netzwerk-runde', namen: ['netzwerk runde', 'netzwerkrunde', 'netzwerk pflegen', 'kontaktpflege'] },
  ],
  privat: [
    { art: 'tag-starten-privat', namen: ['tag starten', 'den tag starten', 'meinen tag starten', 'tagesstart'] },
    { art: 'tages-check-in', namen: ['tages check in', 'check in', 'checkin', 'tagescheck'] },
    { art: 'woche-privat', namen: ['woche planen', 'die woche planen', 'wochenplanung'] },
    { art: 'wochen-rueckblick-privat', namen: ['wochen rueckblick', 'wochenrueckblick', 'rueckblick'] },
    { art: 'ziele-review-privat', namen: ['ziele review', 'zielereview', 'ziel review', 'ziele durchgehen'] },
    { art: 'freigaben-durchgang-privat', namen: ['freigaben durchgang', 'freigabendurchgang', 'freigaben durchgehen', 'freigaben'] },
    { art: 'inbox-durchgang-privat', namen: ['inbox durchgang', 'inboxdurchgang', 'inbox durchgehen', 'posteingang durchgehen', 'inbox zero', 'inbox'] },
  ],
};

/** Klein, Umlaute ausgeschrieben, Satzzeichen weg — dieselbe Schreibweise wie die Namen oben. */
export const befehlNorm = (s: string): string => s.toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

// Vorn: das Startwort (oder nichts — „Power Hour“ allein reicht). Hinten: das Startwort als Verb am Ende. Dazwischen nur der Name (mit Artikel).
const VORN = /^(?:(?:ok(?:ay)?|so|gut|hey manni|manni)\s+)?(?:bitte\s+)?(?:(?:starte|start|beginne|beginn|mach|mache|lass\s+uns|machen\s+wir|starten\s+wir|los\s+mit|jetzt|auf\s+zur|auf\s+zum|ab\s+in\s+die)\s+)?(?:(?:die|den|das|eine|einen|meine|meinen|unsere|unseren|kurz|kurze|kurzen|schnell|schnelle|schnellen)\s+)*/;
const HINTEN = /(?:\s+(?:starten|beginnen|machen|durchgehen|durchziehen|anfangen|bitte|jetzt|los|mit mir|zusammen))*$/;

/** Höchstens so lang darf der ganze Satz sein — ein längerer Text ist eine Frage oder ein Auftrag, kein Startbefehl. */
export const BEFEHL_MAX_ZEICHEN = 60;

/**
 * Die Art, die dieser Satz im Modus starten soll — oder null. Nur der GANZE Satz zählt; „nicht“/„kein“ und Fragen starten nie.
 * Ein Name, den beide Modi kennen („Tag starten“), startet immer die Art DES MODUS — der Satz wählt nie den Bereich.
 */
export function befehlErkennen(text: string, modus: AblaufBereich | null | undefined): { art: string } | null {
  if (modus !== 'business' && modus !== 'privat') return null;
  if (typeof text !== 'string' || !text.trim() || text.length > BEFEHL_MAX_ZEICHEN || text.includes('?')) return null;
  const n = befehlNorm(text);
  if (!n || /\b(?:nicht|kein|keine|keinen|nie|ohne|wie|was|wann|warum|wieso|lief|war|gestern|morgen)\b/.test(n)) return null;
  const kern = n.replace(VORN, '').replace(HINTEN, '').trim();
  if (!kern) return null;
  // „starten“ gehört bei „Tag starten“ zum Namen — darum zusätzlich der Satz nur ohne Vorspann.
  const ohneVorn = n.replace(VORN, '').trim();
  // „Starte meinen Tag“: das Startwort stand vorn — dann zählt der Name auch mit „starten“ hinten („tag starten“).
  const mitVerb = /\b(?:starte|start|beginne|beginn|lass uns|starten wir)\b/.test(n);
  const kandidaten = [kern, ohneVorn, ...(mitVerb ? [`${kern} starten`] : [])];
  for (const a of BEFEHL_ARTEN[modus]) {
    if (kandidaten.some(k => a.namen.includes(k))) return { art: a.art };
  }
  return null;
}
