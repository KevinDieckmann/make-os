// ─── MAKE OS — Welche Schnittstelle gehört zu welcher Instanz-Art (27.11., Private App Etappe 1) ─────────────────────────────────────
// Rein, ohne Laufzeit-Abhängigkeiten (Edge: die Middleware liest es über lib/instanz/routen-tor.ts). Die Regel:
//   · Eintrag `arten` im Routen-Register gewinnt (lib/zugang/routen-register.ts) — sonst abgeleitet:
//   · Klasse `modul:markttraktion` / `modul:fulfillment` → nur voll + business,
//   · Pfad unter einem Präfix aus `NUR_BUSINESS` → nur voll + business, aus `NUR_PRIVAT` → nur voll + privat (der längste Treffer gewinnt),
//   · alles andere → alle Arten (Aufgaben, Planung, Kalender, Konto, Manni, Brain … filtern ihren Bereich selbst).
//   · Ausnahme `UNTERNEHMEN_ROUTEN`: der kleine Bereich „Unternehmen“ der Selbstständigkeit in der privaten App (Rechnungen, Angebote, Belege,
//     Einnahmen, Steuern) — diese Business-Routen antworten AUCH in `privat` (Kevin 27.11.: „nur das Nötigste“). Die Oberfläche baut ein
//     eigener Schritt (Etappe 4b); hier sind sie nur markiert und erlaubt.
// Passt die Art nicht, antwortet die Middleware 404 (die Route gibt es in dieser Instanz nicht) — Wächter tests/instanz-art.test.ts.

import type { InstanzArt } from './art';

export const ALLE_ARTEN: readonly InstanzArt[] = ['voll', 'business', 'privat'];
export const NUR_BUSINESS_ARTEN: readonly InstanzArt[] = ['voll', 'business'];
export const NUR_PRIVAT_ARTEN: readonly InstanzArt[] = ['voll', 'privat'];

/** Business-Module: jede Route dieser Klassen gehört nur zu voll + business. */
export const BUSINESS_KLASSEN: readonly string[] = ['modul:markttraktion', 'modul:fulfillment'];

/**
 * Präfixe (Pfad unter `/api`, gilt für sich und alles darunter), die NUR dem Business dienen: CRM/Markttraktion, Mandate & Fulfillment,
 * Gesellschaften, Inbox (Firmenpostfächer), Gmail, Google, WhatsApp, Brevo, Heads, Business-Index, Websites/Formulare, Social.
 */
export const NUR_BUSINESS: readonly string[] = [
  'crm', 'heads', 'netzwerken', 'business', 'gesellschaften', 'aufgaben/crm', 'prospecting', 'controlling', 'fulfillment', 'kunde', 'angebot',
  'prozesse', 'inbox', 'gmail', 'google', 'whatsapp', 'brevo', 'kalender/google', 'kalender/buchung', 'buchung', 'social', 'outreach', 'content',
  'team/crm', 'team/angebot', 'team/vorschlaege', 'state/kunden', 'state/prospects', 'state/netzwerk', 'state/stammdaten', 'state/aenderungen',
  'state/kontakte', 'state/meetings', 'kapazitaet', 'vertraege', 'finanzchef', 'website', 'newsletter', 'check', 'anfrage', 'unterlage', 'bestellung',
  'baustein', 'bausteine', 'kontaktformular', 'okr', 'board', 'meeting',
];

/**
 * Präfixe, die NUR dem Privaten dienen: Gesundheit (Art. 9), Familie & Partnerschaft, Sport, Ernährung, WHOOP, Journal, Kompass, Nordstern,
 * Privat-Index und Haushaltsfinanzen, iCloud je Person, Mac-Zulieferer (Apple-Kontakte/-Erinnerungen).
 */
export const NUR_PRIVAT: readonly string[] = [
  'familie', 'gesundheit', 'haushalt', 'privat', 'ernaehrung', 'sport', 'whoop', 'import/whoop', 'state/vitals', 'state/health', 'state/journal',
  'state/ernaehrung', 'state/rituale', 'state/streak', 'state/haut', 'state/kompass', 'planung/nordstern', 'kalender/icloud', 'datenschutz/gesundheit',
  'apple-contacts', 'apple-reminders',
];

/**
 * Bereich „Unternehmen“ der Selbstständigkeit in der privaten App: Business-Routen, die in `privat` ZUSÄTZLICH antworten. (Rechnungen, Belege,
 * Finanzplan, Steuern und der Monatsabschluss sind ohnehin in allen Arten erreichbar und filtern ihren Bereich selbst — sie stehen in
 * `UNTERNEHMEN_GEMEINSAM` nur als Nachweis.)
 */
export const UNTERNEHMEN_ROUTEN: readonly string[] = ['crm/angebot', 'crm/bestand', 'crm/gesellschaften', 'crm/mandat-wahl', 'crm/dateien'];
export const UNTERNEHMEN_GEMEINSAM: readonly string[] = [
  'rechnung', 'beleg', 'beleg/uebernehmen', 'steuern', 'privat/abschluss', 'state/finanzplan', 'finanzplan', 'finanzen/konten', 'finanzen/buchhaltung',
];

/** `/api/x/y/` bzw. `x/y` → `x/y`. */
export const pfadUnterApi = (pfad: string): string => pfad.replace(/^\/?api\//, '').replace(/^\/+|\/+$/g, '');

/** Der längste Präfix-Treffer einer Liste — oder null. */
function laengster(p: string, liste: readonly string[]): string | null {
  let best: string | null = null;
  for (const k of liste) if ((p === k || p.startsWith(`${k}/`)) && (!best || k.length > best.length)) best = k;
  return best;
}

/** Steht der Pfad im Bereich „Unternehmen“ (Präfix-Treffer auf `UNTERNEHMEN_ROUTEN`)? */
export const istUnternehmensRoute = (pfad: string): boolean => laengster(pfadUnterApi(pfad), UNTERNEHMEN_ROUTEN) !== null;

/**
 * Die Arten einer Route, abgeleitet aus Pfad (Register-Schlüssel oder `/api/…`) und den Klassen ihrer Methoden (optional).
 * Ein Register-Eintrag mit eigenem `arten` geht vor (`artenDerRoute` in lib/zugang/routen-register.ts).
 */
export function artenAusPfad(pfad: string, klassen: readonly string[] = []): readonly InstanzArt[] {
  const p = pfadUnterApi(pfad);
  const b = laengster(p, NUR_BUSINESS);
  const v = laengster(p, NUR_PRIVAT);
  const business = klassen.some(k => BUSINESS_KLASSEN.includes(k));
  // Der längere Präfix gewinnt (z. B. `kalender/icloud` vor `kalender`); eine Business-Klasse zählt wie ein Business-Präfix.
  const istBusiness = business || (!!b && (!v || b.length >= v.length));
  const istPrivat = !!v && !business && (!b || v.length > b.length);
  if (istBusiness) return istUnternehmensRoute(p) ? ALLE_ARTEN : NUR_BUSINESS_ARTEN;
  if (istPrivat) return NUR_PRIVAT_ARTEN;
  return ALLE_ARTEN;
}

// ─── Seiten ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Seiten (Präfix unter `/os`), die nur dem Business dienen. */
export const SEITEN_NUR_BUSINESS: readonly string[] = [
  '/os/markttraktion', '/os/mandate', '/os/unternehmen', '/os/inbox', '/os/netzwerken', '/os/prozesse', '/os/prospecting', '/os/team', '/os/business',
  '/os/content', '/os/meeting', '/os/board', '/os/stammdaten',
];
/** Seiten, die nur dem Privaten dienen. `/os/unternehmen-privat` ist der Bereich „Unternehmen“ der privaten App (Etappe 4b, components/os/unternehmen-privat). */
export const SEITEN_NUR_PRIVAT: readonly string[] = [
  '/os/gesundheit', '/os/sport', '/os/journal', '/os/ernaehrung', '/os/energie', '/os/familie', '/os/menschen', '/os/ritual', '/os/unternehmen-privat',
  // Warteliste der Landingpage (28.11.) — die Landing gibt es nur in der privaten Instanz
  '/os/system/warteliste',
];

/** Adresse im Bereich „Unternehmen“ der privaten App (`?reiter=` — nicht `?r=`, das öffnet in der Rechnungs-Übersicht eine Rechnung). */
export const unternehmenPrivatLink = (reiter: 'rechnungen' | 'angebote' | 'belege' | 'eingenommen' | 'steuern' | 'absender', k?: string): string =>
  `/os/unternehmen-privat?reiter=${reiter}${k ? `&k=${encodeURIComponent(k)}` : ''}`;

/**
 * Seiten der Maschinerie, die es in der privaten App nicht gibt (28.11., Kevin: „kein MAKE OS mit Head of IT … das Brain im Hintergrund muss nicht
 * im Vordergrund stehen“; Klickrunde: Einstellungen „nur das Nötige“, Maki nur als Leiste unten, keine Scores außer Gesundheit). Gemeinsame Seiten
 * der vollen und der Business-Instanz — in `privat` antwortet die Middleware 404, Einstellungen/Suche/Leiste fallen über `linkInArt` von selbst weg.
 * Die Schnittstellen bleiben (Maki liest das Wissen im Hintergrund, der Betrieb läuft weiter); nur die Seiten gibt es nicht.
 */
export const SEITEN_NICHT_PRIVAT: readonly string[] = [
  '/os/hoi', '/os/bauplan', '/os/datenbasis', '/os/onboarding/zusammenarbeit', '/os/verbindungen',
  '/os/wissen', '/os/agenten', '/os/stapel', '/os/loop', '/os/research', '/os/score', '/os/fokus',
];

/**
 * Seiten, die es NUR in der privaten Instanz gibt — auch nicht in `voll` (29.11.: „Ankommen“ ist der erste Start der privaten App; die volle
 * Instanz hat ihre eigene Einrichtung unter /os/onboarding, die es in `privat` weiter gibt). Die Route /api/ankommen gilt in voll und privat.
 */
// 29.11. (Etappe C): „Ziele & Zukunft“ ist eine Seite der Paar-App im Zuhause-Stil — die volle Instanz hat Ziele & Planung und Familie.
export const SEITEN_NUR_ART_PRIVAT: readonly string[] = ['/os/ankommen', '/os/familie/zukunft'];

const seitePasst = (pfad: string, k: string): boolean => pfad === k || pfad.startsWith(`${k}/`);

/** Die Arten einer Seite (`/os/…`). Unbekannte und gemeinsame Seiten: alle. */
export function seitenArten(pfad: string): readonly InstanzArt[] {
  const p = pfad.replace(/\/+$/, '') || '/';
  if (SEITEN_NUR_ART_PRIVAT.some(k => seitePasst(p, k))) return ['privat'];
  if (SEITEN_NUR_BUSINESS.some(k => seitePasst(p, k)) || SEITEN_NICHT_PRIVAT.some(k => seitePasst(p, k))) return NUR_BUSINESS_ARTEN;
  if (SEITEN_NUR_PRIVAT.some(k => seitePasst(p, k))) return NUR_PRIVAT_ARTEN;
  return ALLE_ARTEN;
}
/** Gibt es diese Seite in dieser Instanz? */
export const seiteInArt = (pfad: string, art: InstanzArt): boolean => seitenArten(pfad).includes(art);

/**
 * Führt ein Link (`/os/…?…`) in dieser Instanz irgendwohin? Seite nach `seiteInArt`, dazu ein `?space=` bzw. `?s=` des anderen Bereichs
 * (Finanzen `?s=business`, Heute `?space=business` …) — für Schnellsuche, Einstellungen, Heute. Kein `/os`-Link: ja.
 */
export function linkInArt(href: string, art: InstanzArt): boolean {
  if (art === 'voll') return true;
  const [pfad, q = ''] = href.split('#')[0].split('?');
  if (pfad.startsWith('/os') && !seiteInArt(pfad, art)) return false;
  const p = new URLSearchParams(q);
  const anderer = art === 'privat' ? 'business' : 'privat';
  if (p.get('space') === anderer || p.get('bereich') === anderer) return false;
  if (pfad === '/os/finanzen' && (art === 'privat' ? ['business', 'controlling', 'rechnungen', 'liquiditaet', 'chef'] : ['privat', 'gesamt']).includes(p.get('s') ?? '')) return false;
  return true;
}
