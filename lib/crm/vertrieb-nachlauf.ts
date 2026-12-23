// ─── Vertriebs-Nachlauf (23.12., Manni führt den Vertrieb) — rein: was nach Gewinn, Verlust und Angebot fällig wird ─────────────────────────
// Drei Regeln, die Manni im Takt OHNE Modell prüft (gelegt werden die Karten in lib/manni/vertrieb-nachlauf-server.ts — nie Versand):
//   1. Empfehlung erfragen — ein Deal ist seit `EMPFEHLUNG.nachTagen` Tagen gewonnen (bis `fensterTage` danach) → Karte „Empfehlung erfragen“
//      (Text zum Kopieren, Vorlage; bei roter Mail-Ampel eine Aufgabe „anrufen und nach einer Empfehlung fragen“).
//   2. Warum gewonnen? — ein Deal ist in den letzten `GEWINNGRUND_FRAGE.fensterTage` Tagen gewonnen und trägt keinen `grund` → Aufgabe „Grund festhalten“
//      (Verlust braucht den Grund ohnehin — `wechsleStufe`).
//   3. Angebot nachfassen — ein gestelltes Angebot wartet seit `ANGEBOT_NACHFASSEN.nachTagen` Tagen ohne Reaktion des Kontakts (keine eingehende
//      Aktivität seit dem Versand) und hat noch keine Follow-up-Regel → Karte `followup_regel_vorbereiten` mit Anker am Angebot (vorab freigegebener Text).
// Konstanten je Regel an EINER Stelle; Texte sind Vorlagen ohne Namen, Firmen, Beträge.

import type { Aktivitaet } from '@/lib/make-one/crm';
import { tagVon } from '@/lib/zeit';
import type { Angebot, Chance } from './typen';
import { istEingehend } from './deal-gesundheit';
import { entschiedenAm, GEWINNGRUENDE } from './deal-gruende';
import { ANGEBOT_NACHFASS } from '@/lib/manni/ausloeser-regeln';

export const EMPFEHLUNG = {
  /** So viele Tage nach dem Gewinn fragt Manni nach einer Empfehlung. */
  nachTagen: 14,
  /** Danach noch so viele Tage — ältere Gewinne bekommen keine Karte mehr (kein Nachholen nach Jahren). */
  fensterTage: 30,
} as const;

export const GEWINNGRUND_FRAGE = {
  /** Gewonnene Deals der letzten so vielen Tage ohne Grund bekommen eine Aufgabe. */
  fensterTage: 14,
} as const;

export const ANGEBOT_NACHFASSEN = {
  /** Ab so vielen Tagen ohne Reaktion nach dem Versand gilt ein Angebot als „wartet“. */
  nachTagen: 5,
  /** Ältere Angebote bekommen keine Karte mehr. */
  fensterTage: 60,
  /** Der Anruf folgt so viele Tage nach der Nachfass-Mail. */
  anrufNachTagen: 7,
} as const;

export const VERTRIEB_NACHLAUF = {
  /** Der Lauf prüft höchstens so oft (Minuten) — die Regeln sind tagesgenau. */
  taktMin: 60,
  /** Höchstens so viele Karten je Lauf (Rest beim nächsten Lauf). */
  kartenJeLauf: 10,
} as const;

/** Vorlage der Empfehlungs-Frage (Sie-Form, ohne Platzhalter — die Karte „Text zum Kopieren“ setzt nichts ein). */
export const EMPFEHLUNG_VORLAGE = {
  betreff: 'Eine kurze Frage',
  text: 'Guten Tag,\n\nich freue mich sehr über unsere Zusammenarbeit. Eine kurze Frage: Kennen Sie jemanden, für den das ebenfalls spannend sein könnte? Über eine kurze Vorstellung würde ich mich sehr freuen — gern auch einfach per Weiterleitung dieser Mail.\n\nViele Grüße',
  aufgabe: 'Empfehlung erfragen — kurz anrufen und fragen, wem das ebenfalls helfen könnte',
} as const;

/** Aufgabe „Warum gewonnen?“ (Titel + Text). */
export const GEWINNGRUND_AUFGABE = {
  titel: 'Warum gewonnen? Grund am Deal festhalten',
  text: `Den Gewinngrund am Deal festhalten (Deal-Akte › Grund oder Manni: „Gewinngrund für den Deal ist …“). Vorschläge: ${GEWINNGRUENDE.join(', ')}. So lernt die Pipeline, warum wir gewinnen.`,
} as const;

/** Feste Kennungen der Karten je Bezug (`Vorschlag.einmalig`). Rein. */
export const nachlaufKennung = (art: 'empfehlung' | 'gewinngrund' | 'angebot', id: string): string => `vt:${art}:${id}`;

const tage = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Tag, an dem der Deal gewonnen wurde (nur bei Stufe gewonnen). Rein. */
export const gewonnenAm = (c: Chance): string | undefined => (c.stufe === 'gewonnen' ? entschiedenAm(c) : undefined);

/** Gewonnene Deals, bei denen die Empfehlungs-Frage fällig ist. Rein. */
export function empfehlungFaellig(chancen: readonly Chance[], heute: string): Chance[] {
  return chancen.filter(c => {
    const d = gewonnenAm(c);
    if (!d) return false;
    const n = tage(d, heute);
    return n >= EMPFEHLUNG.nachTagen && n <= EMPFEHLUNG.nachTagen + EMPFEHLUNG.fensterTage;
  });
}

/** Frisch gewonnene Deals ohne Grund. Rein. */
export function gewinngrundOffen(chancen: readonly Chance[], heute: string): Chance[] {
  return chancen.filter(c => {
    const d = gewonnenAm(c);
    if (!d || c.grund?.trim()) return false;
    const n = tage(d, heute);
    return n >= 0 && n <= GEWINNGRUND_FRAGE.fensterTage;
  });
}

export interface AngebotWartet { angebotId: string; kontaktId: string; dealId?: string; nummer?: string; basis: string; tage: number }

/** Tag, ab dem ein Angebot wartet: letzter Versand, sonst „gestellt am“. Rein. */
export function angebotBasis(a: Pick<Angebot, 'versendet' | 'gestelltAm'>): string | undefined {
  const v = a.versendet?.length ? a.versendet[a.versendet.length - 1]?.am : undefined;
  const roh = v ?? a.gestelltAm;
  return roh ? tagVon(roh) : undefined;
}

/**
 * Gestellte Angebote, die seit `ANGEBOT_NACHFASSEN.nachTagen` Tagen ohne Reaktion des Kontakts warten (rein). `aktivitaeten` = je Kontakt-Kennung
 * (nur Kontakte der Sicht — eingeschränkte fehlen dort und damit hier). Eingehend = Antwort, Gespräch, Termin, Anruf mit Gespräch (`istEingehend`).
 */
export function angeboteWarten(angebote: readonly Angebot[], aktivitaeten: ReadonlyMap<string, readonly Aktivitaet[]>, heute: string, ab: number = ANGEBOT_NACHFASSEN.nachTagen): AngebotWartet[] {
  const raus: AngebotWartet[] = [];
  for (const a of angebote) {
    if (a.status !== 'gestellt' || a.archiviertAm || a.geloeschtAm || !a.kontaktId) continue;
    const akt = aktivitaeten.get(a.kontaktId);
    if (!akt) continue; // Kontakt nicht in der Sicht (Art. 18, gelöscht) → nichts
    const basis = angebotBasis(a);
    if (!basis) continue;
    const n = tage(basis, heute);
    if (n < ab || n > ANGEBOT_NACHFASSEN.fensterTage) continue;
    const reaktion = akt.some(x => istEingehend(x) && (x.wann && /^\d{4}-\d{2}-\d{2}/.test(x.wann) ? x.wann.slice(0, 10) : tagVon(x.am)) >= basis);
    if (reaktion) continue;
    raus.push({ angebotId: a.id, kontaktId: a.kontaktId, ...(a.dealId ? { dealId: a.dealId } : {}), ...(a.nummer ? { nummer: a.nummer } : {}), basis, tage: n });
  }
  return raus.sort((x, y) => y.tage - x.tage || x.angebotId.localeCompare(y.angebotId));
}

/**
 * Stufen der Follow-up-Regel für ein wartendes Angebot (rein): die Mail morgen (Tage ab dem Versand, damit kein Stichtag in der Vergangenheit liegt),
 * der Anruf `anrufNachTagen` später. Text = dieselbe Vorlage wie der Auslöser „Angebot gestellt“ (`ANGEBOT_NACHFASS`).
 */
export function angebotNachfassStufen(basis: string, heute: string): { tage: number; art: 'mail' | 'anruf'; betreff?: string; text: string }[] {
  const t = Math.max(1, tage(basis, heute) + 1);
  return [
    { tage: t, art: 'mail', betreff: ANGEBOT_NACHFASS.betreff, text: ANGEBOT_NACHFASS.text },
    { tage: t + ANGEBOT_NACHFASSEN.anrufNachTagen, art: 'anruf', text: ANGEBOT_NACHFASS.anrufNotiz },
  ];
}
