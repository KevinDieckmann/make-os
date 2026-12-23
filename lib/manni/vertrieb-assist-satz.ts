// ─── Manni: Sätze der Vertriebs-Assistenten erkennen (23.12.) — rein ───────────────────────────────────────────────────────────────
// `angebotSatz`: „Mach ihm ein Angebot über <X>“ (auch ihr/ihnen, schreib/erstell/bereite, „für“/„zu“, „ich brauche ein Angebot über …“) → das
// Produkt bzw. die Leistung in den Worten der Person. Fragen, Verneinungen und Sätze mit einem Namen dahinter („… für Firma X über …“) erkennt sie
// nicht — die gehen den normalen Weg über das Modell (crm_vorschlag mit Kontakt). Dazu die Fragen-Muster für die Werkzeug-Wahl.

const PRODUKT_MAX = 120;

const ANGEBOT = /^(?:(?:ok(?:ay)?|gut|super|ja|alles klar)[,.!]?\s+)?(?:(?:bitte\s+)?(?:mach|mache|schreib|schreibe|erstell|erstelle|bereite|bau|bastel)\s+(?:mal\s+)?(?:ihm|ihr|ihnen|dem|der)\s+(?:bitte\s+)?(?:mal\s+)?(?:gleich\s+)?(?:ein|das)\s+angebot|ich\s+(?:brauche|bräuchte)\s+(?:hier\s+)?(?:ein|das)\s+angebot|(?:er|sie)\s+(?:bekommt|kriegt|braucht)\s+(?:ein|das)\s+angebot)\s+(?:über|ueber|für|fuer|zu|zum|zur|mit)\s+(.+?)(?:\s+vor)?[.!]*$/i;

/** Rein: das Produkt aus „Mach ihm ein Angebot über …“ — sonst null. */
export function angebotSatz(text: string): string | null {
  const t = text.replace(/\s+/g, ' ').trim();
  if (!t || t.length > 200 || /\?\s*$/.test(t) || /\b(nicht|kein|keins|keine)\b/i.test(t)) return null;
  const m = ANGEBOT.exec(t);
  if (!m) return null;
  const produkt = m[1].replace(/^(?:das|die|den|unser(?:e|en)?|ein(?:e|en)?)\s+/i, '').replace(/[„“"']/g, '').trim();
  if (!produkt || produkt.length > PRODUKT_MAX) return null;
  return produkt;
}

/** Fragen-Muster (für die Werkzeug-Wahl; der Besitzer trägt sie in lib/manni/werkzeug-wahl.ts ein). */
export const VERTRIEB_ASSIST_FRAGEN = {
  haengen: /\b(welche|was für)\s+deals?\s+(h[äa]ngen|stocken|stehen|bewegen sich nicht)|\bdeals?\s+(ohne|mit überfälligem)\s+(nächsten?\s+)?schritt|\bh[äa]ngende\s+deals?\b/i,
  kalt: /\b(eingeschlafen|eingeschlafene|kalte|kalt gewordene|lange nicht gemeldet|wieder\s*beleben|reaktivier)\w*\b.*\b(leads?|kontakte?|kunden)\b|\b(leads?|kontakte?)\b.*\b(eingeschlafen|reaktivier\w*|wieder\s*beleben)\b/i,
  montag: /\b(vertriebs?bericht|sales[- ]?report|montags?bericht)\b|\bwie\s+lief\s+(der\s+)?(vertrieb|sales)\b.*\b(letzte|vergangene)\s+woche\b/i,
} as const;
