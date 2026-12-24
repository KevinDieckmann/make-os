// ─── Vision Control › Bühne mit Kennung — der Katalog der Datensätze (18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ─────────────────────
// Rein, client- und serversicher. Bis 18.12. konnte Manni nur feste Seiten der Seitenliste öffnen (`buehnenZiel`, lib/manni/buehne.ts). Jetzt auch
// EINEN Datensatz: Art + Kennung → Adresse, aber nur aus diesem Katalog und nur über `WEG` (lib/wege.ts) — nie eine Adresse, die das Modell schreibt.
//
// Diese Datei kennt nur die Form: welche Arten es gibt, in welchen Modus sie gehören und wohin sie führen. OB es den Datensatz gibt und ob die Person
// ihn in der Sicht sehen darf, prüft allein der Server (lib/manni/buehne-datensatz-server.ts) mit dem vorhandenen Leser des Bereichs — er liefert
// einen `Fund`, und erst daraus entsteht hier das Ziel (`datensatzZiel`). Ohne Fund kein Ziel.
//
// Neue Art: EINE Zeile in `BUEHNEN_DATENSATZ` (Weg nur über `WEG`) + ein Leser in `LESER` (Server) + ein Fall in tests/manni-buehne-datensatz.test.ts.
// Nur Arten, für die es wirklich eine Adresse mit Kennung gibt (Wächter im Test: jede Art liefert eine Adresse unter /os, die ihre Kennung trägt).

import { WEG, eventLink } from '@/lib/wege';
import { mitSicht, type BuehnenZiel } from './buehne';

export type BuehnenSicht = 'privat' | 'business';

/** Was der Server nach bestandener Prüfung über einen Datensatz sagt — nur, was die Adresse und die Kopfzeile des Fensters brauchen. */
export interface BuehnenFund {
  kennung: string;
  /** Anzeigetitel für die Oberfläche (nie an das Modell — fremder Text). Enthält nie den Namen eines Art.-18-Kontakts (Server: `titelOhneGesperrte`). */
  titel: string;
  /** Bereich des DATENSATZES (bei Arten, die es in beiden Modi gibt) — passt er nicht zur Sicht, gibt es kein Ziel. */
  bereich?: BuehnenSicht;
  /** Termin: der Tag (JJJJ-MM-TT), an dem der Kalender aufgeht. */
  tag?: string;
  /** Projekt: sein Aufgaben-Space (privat · kdc · kdv · ug · m-…). */
  space?: string;
  /** Event: die Marke (ein besuchtes Event führt in seine Akte, ein eigenes in den Make.One-Reiter — `eventLink`). */
  marke?: string;
  /** Beschluss, Vertrag (A6): die Gesellschaft, zu der der Datensatz gehört — die Adresse braucht sie. */
  gesellschaft?: string;
  /** Gespräch (A5b): die Gesprächs-Kennung der Inbox für die Adresse (`?offen=`) — nur bei Mail; `kennung` ist die neutrale `ig-…`. Nie an das Modell. */
  offen?: string;
}

export interface BuehnenArtDef {
  /** Neutrale Bezeichnung („Kontakt“) — das Einzige, was das Modell und der gespeicherte Verlauf über den geöffneten Datensatz erfahren. */
  name: string;
  /** In welchem Modus die Art überhaupt vorkommt: `beide` = der Datensatz entscheidet (`BuehnenFund.bereich`). */
  bereich: BuehnenSicht | 'beide';
  /** Die Adresse — nur über `WEG`. `null` = für diesen Fund gibt es keine (z. B. Projekt ohne Space). */
  weg: (f: BuehnenFund, sicht: BuehnenSicht) => string | null;
  /** Worte, unter denen „öffne <Art> <Name>“ die Art erkennt (normalisiert, lib/manni/oeffnen.ts). */
  worte: readonly string[];
}

export const BUEHNEN_DATENSATZ = {
  // Markttraktion — immer Business (Entscheidung 09.10. spät: „Alles aus der Markttraktion → Business“).
  kontakt: { name: 'Kontakt', bereich: 'business', weg: f => WEG.akte(f.kennung), worte: ['kontakt', 'akte', 'kontaktakte'] },
  firma: { name: 'Firma', bereich: 'business', weg: f => WEG.firma(f.kennung), worte: ['firma', 'firmenakte'] },
  deal: { name: 'Deal', bereich: 'business', weg: f => WEG.deal(f.kennung), worte: ['deal', 'chance'] },
  angebot: { name: 'Angebot', bereich: 'business', weg: f => WEG.angebot({ angebotId: f.kennung }), worte: ['angebot'] },
  kampagne: { name: 'Kampagne', bereich: 'business', weg: f => WEG.kampagne(f.kennung), worte: ['kampagne'] },
  event: { name: 'Event', bereich: 'business', weg: f => eventLink({ id: f.kennung, marke: f.marke }), worte: ['event', 'veranstaltung'] },
  // 24.12.: ein Lead der Qualifizierung (Kennung = Firma f-… bzw. Person c-… ohne Firma, wie `LeadZeile.id`) und ein besuchtes Event (Netzwerken,
  // Markttraktion › Events) — beide Business.
  lead: { name: 'Lead', bereich: 'business', weg: f => WEG.leads(f.kennung), worte: ['lead'] },
  besuch: { name: 'Besuch', bereich: 'business', weg: f => WEG.besuch(f.kennung), worte: ['besuch', 'netzwerkevent'] },
  // 18.12. (A3): ein Beitrag im Redaktionsplan (Marketing › Redaktion, `k` = Beitrag) — Business.
  beitrag: { name: 'Beitrag', bereich: 'business', weg: f => WEG.marketing('redaktion', f.kennung), worte: ['beitrag', 'post', 'redaktion'] },
  // Produkte & Mandate, Prozesse, Unternehmen — Business.
  mandat: { name: 'Mandat', bereich: 'business', weg: f => WEG.mandat(f.kennung), worte: ['mandat'] },
  produkt: { name: 'Produkt', bereich: 'business', weg: f => WEG.produkt(f.kennung), worte: ['produkt'] },
  prozess: { name: 'Prozess', bereich: 'business', weg: f => WEG.prozesse({ p: f.kennung }), worte: ['prozess'] },
  // 18.12. (A4): die Lieferung eines Mandats (Fall im Fulfillment) — Kennung = Mandat; ohne Fall zeigt die Seite „Fall starten“.
  fall: { name: 'Lieferung', bereich: 'business', weg: f => WEG.fall(f.kennung), worte: ['lieferung', 'fall', 'fulfillment'] },
  gesellschaft: { name: 'Gesellschaft', bereich: 'business', weg: f => WEG.unternehmen(f.kennung), worte: ['gesellschaft'] },
  // A6 (18.12.): Unternehmen — der Pflichten-Kalender EINER Gesellschaft (Kennung = Gesellschaft), ein Beschluss im Beschluss-Buch, die Unterlagen eines Vertrags.
  pflichten: { name: 'Pflichten', bereich: 'business', weg: f => WEG.schild('pflichten', f.kennung), worte: ['pflichten', 'pflichtenkalender', 'fristen'] },
  // 19.12. (Abdeckung P5): Risiko-Register, Pflichtdokumente und Schutz (Marken · Domains · Versicherungen) EINER Gesellschaft (Kennung = Gesellschaft).
  risiken: { name: 'Risiken', bereich: 'business', weg: f => WEG.schild('risiken', f.kennung), worte: ['risiken', 'risikoregister'] },
  pflichtdokumente: { name: 'Pflichtdokumente', bereich: 'business', weg: f => WEG.schild('dokumente', f.kennung), worte: ['pflichtdokumente'] },
  schutz: { name: 'Schutz', bereich: 'business', weg: f => WEG.schild('schutz', f.kennung), worte: ['schutz', 'schutzrechte', 'versicherungen'] },
  beschluss: { name: 'Beschluss', bereich: 'business', weg: f => WEG.beschluss(f.gesellschaft, f.kennung), worte: ['beschluss'] },
  vertrag: { name: 'Vertrag', bereich: 'business', weg: f => WEG.unterlagen(f.gesellschaft ?? '', f.kennung), worte: ['vertrag'] },
  // Rechnungen: die der Gesellschaften unter Finanzen › Business, die der Selbstständigkeit unter Privat (lib/finanzen/rechnung/server.ts `rechnungBereich`).
  rechnung: { name: 'Rechnung', bereich: 'beide', weg: (f, sicht) => (sicht === 'privat' ? WEG.rechnungSchreiben(f.kennung, undefined, 'privat') : WEG.rechnung(f.kennung)), worte: ['rechnung'] },
  // 24.12.: Planposten der Liquiditätsplanung und offene Zahlungen — nur die der Gesellschaften (Business); Posten/Zahlungen einer Privat-Einheit liefert
  // der Leser nicht (`bereichVonFirma`), Eröffnungs-Zahlungen (`er-…`) haben keine Adresse mit Kennung und fehlen ebenso.
  planposten: { name: 'Planposten', bereich: 'business', weg: f => WEG.planposten(f.kennung), worte: ['planposten', 'posten'] },
  zahlung: { name: 'Zahlung', bereich: 'business', weg: f => WEG.zahlung(f.kennung), worte: ['zahlung'] },
  // Gemeinsame Bereiche — der Datensatz trägt seinen Bereich.
  aufgabe: { name: 'Aufgabe', bereich: 'beide', weg: f => WEG.aufgabe(f.kennung), worte: ['aufgabe'] },
  projekt: { name: 'Projekt', bereich: 'beide', weg: f => (f.space ? WEG.aufgaben({ s: f.space, p: f.kennung }) : null), worte: ['projekt'] },
  termin: { name: 'Termin', bereich: 'beide', weg: f => WEG.termin(f.kennung, f.tag), worte: ['termin'] },
  notiz: { name: 'Notiz', bereich: 'beide', weg: f => WEG.notiz(f.kennung), worte: ['notiz'] },
  ziel: { name: 'Ziel', bereich: 'beide', weg: f => WEG.ziel(f.kennung), worte: ['ziel', 'jahresziel'] },
  meilenstein: { name: 'Meilenstein', bereich: 'beide', weg: f => WEG.meilenstein(f.kennung), worte: ['meilenstein'] },
  // A5a (18.12.): Kalender an einem Tag, Wochenplanung (Kennung = Tag JJJJ-MM-TT bzw. sein Montag) und Kapazität einer Person (Kennung = Kapazitäts-
  // Kennung der Person). Es gibt sie in BEIDEN Modi — die Seite filtert selbst nach der Sicht (Kalender des Bereichs, „Belegt“, Kapazität ohne Erholung im Business).
  'kalender-tag': { name: 'Kalender', bereich: 'beide', weg: f => WEG.kalender(f.kennung), worte: ['kalendertag'] },
  woche: { name: 'Wochenplanung', bereich: 'beide', weg: f => WEG.woche(f.kennung), worte: ['woche', 'wochenplan', 'wochenplanung'] },
  kapazitaet: { name: 'Kapazität', bereich: 'beide', weg: f => WEG.kapazitaet(f.kennung), worte: ['kapazität', 'kapazitaet', 'auslastung'] },
  // A5b (18.12.): ein Gespräch der Inbox — Kennung ist die neutrale `ig-…` (lib/manni/inbox-werkzeuge.ts); geöffnet wird es nur bei Mail (`offen`),
  // ein WhatsApp-Gespräch öffnet die Inbox ohne Auswahl (seine Kennung trägt die Nummer — sie gehört nicht in eine Adresse, die das Modell sieht).
  gespraech: { name: 'Gespräch', bereich: 'beide', weg: f => WEG.inbox(f.offen, f.kennung), worte: ['gespräch', 'gespraech', 'mail', 'nachricht'] },
  // 24.12.: ein eigener Agenten-Thread (Manni oder Head) — der Bereich des Threads entscheidet (ohne erkennbaren Bereich: nirgends).
  thread: { name: 'Thread', bereich: 'beide', weg: f => WEG.agenten({ f: f.kennung }), worte: ['thread', 'agententhread'] },
  // Privat — nie im Modus Business.
  rezept: { name: 'Rezept', bereich: 'privat', weg: f => WEG.gericht(f.kennung), worte: ['rezept', 'gericht'] },
  // Gegenprüfung 18.12. (Punkt 5): eine Routine — NUR Privat (Business-Routinen gibt es auf der Bühne nicht; der Leser liefert nur Privat-Routinen).
  routine: { name: 'Routine', bereich: 'privat', weg: f => WEG.routine(f.kennung), worte: ['routine', 'gewohnheit'] },
} as const satisfies Record<string, BuehnenArtDef>;

export type BuehnenArt = keyof typeof BUEHNEN_DATENSATZ;
export const BUEHNEN_ARTEN = Object.keys(BUEHNEN_DATENSATZ) as BuehnenArt[];
export const istBuehnenArt = (a: unknown): a is BuehnenArt => typeof a === 'string' && Object.prototype.hasOwnProperty.call(BUEHNEN_DATENSATZ, a);
const def = (a: BuehnenArt): BuehnenArtDef => BUEHNEN_DATENSATZ[a];

/** Längste Kennung, die überhaupt geprüft wird (Notiz-Kennungen sind Pfade im Vault). Darüber: kein Ziel. */
export const KENNUNG_MAX = 300;
/** Eine Kennung, wie sie in einem Bestand stehen kann: Text ohne Steuerzeichen. Ob es sie GIBT, entscheidet der Leser (genauer Vergleich). */
export const istBuehnenKennung = (k: unknown): k is string => typeof k === 'string' && k.length > 0 && k.length <= KENNUNG_MAX && !/[\u0000-\u001f\u007f]/.test(k);

/** Kennung eines Datensatz-Ziels — eindeutig über alle Arten, nie mit einer Seiten-Kennung zu verwechseln (die trägt keinen Doppelpunkt). */
export const datensatzId = (art: BuehnenArt, kennung: string): string => `${art}:${kennung}`;

/** Kommt die Art in diesem Modus überhaupt vor? (Privat-Arten nie in Business und umgekehrt.) */
export function artInSicht(art: BuehnenArt, sicht: BuehnenSicht | null): sicht is BuehnenSicht {
  if (!sicht) return false;
  const b = def(art).bereich;
  return b === 'beide' || b === sicht;
}

/** Die neutrale Bezeichnung („Kontakt“) — für das Modell, den gespeicherten Verlauf und als Ersatz-Titel. */
export const artName = (art: BuehnenArt): string => def(art).name;

const kurz = (t: string, n: number) => { const s = t.replace(/\s+/g, ' ').trim(); return s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s; };

/**
 * Das Ziel zu einem GEPRÜFTEN Fund — oder null: unbekannte Art, Art nicht in diesem Modus, Datensatz aus dem anderen Bereich, keine Adresse.
 * Die Form ist die der festen Seiten (`BuehnenZiel`): ein Datensatz-Ziel ist einfach eine geprüfte Adresse mehr.
 */
export function datensatzZiel(art: unknown, fund: BuehnenFund | null | undefined, warum: unknown, k: { sicht: BuehnenSicht | null }): BuehnenZiel | null {
  if (!istBuehnenArt(art) || !fund || !istBuehnenKennung(fund.kennung) || !artInSicht(art, k.sicht)) return null;
  if (fund.bereich && fund.bereich !== k.sicht) return null;
  const d = def(art);
  const href = d.weg(fund, k.sicht);
  if (!href || !/^\/os(?:[/?#]|$)/.test(href)) return null;
  const titel = kurz(fund.titel, 100);
  const grund = typeof warum === 'string' ? warum.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
  return { id: datensatzId(art, fund.kennung), titel: titel ? `${d.name} · ${titel}` : d.name, href: mitSicht(href, k.sicht), warum: grund };
}

// ── Ein Ziel, wie es ein Ablauf-Schritt trägt (lib/ablauf, VISION_CONTROL_BAU.md › 1.1): `{ seite, kennung? }` ──────────────────────────────
// Ohne `kennung` ist `seite` die Kennung einer festen Seite (Seitenliste), mit `kennung` ist `seite` die ART des Datensatzes.

export interface BuehnenWunsch { seite: string; kennung?: string }
export type BuehnenWunschArt = { art: 'seite'; seite: string } | { art: 'datensatz'; datensatz: BuehnenArt; kennung: string } | null;

/** Was ein Ziel meint (rein) — null, wenn es weder eine Seite noch ein bekannter Datensatz sein kann. Geprüft wird danach auf dem Server. */
export function buehnenWunschArt(z: unknown): BuehnenWunschArt {
  if (!z || typeof z !== 'object') return null;
  const { seite, kennung } = z as { seite?: unknown; kennung?: unknown };
  if (typeof seite !== 'string' || !seite) return null;
  if (kennung === undefined || kennung === null || kennung === '') return { art: 'seite', seite };
  return istBuehnenArt(seite) && istBuehnenKennung(kennung) ? { art: 'datensatz', datensatz: seite, kennung } : null;
}

/** Der Satz für jede Ablehnung — derselbe, ob es den Datensatz nicht gibt, er fremd ist, im anderen Bereich liegt oder gesperrt ist. */
export const DATENSATZ_NICHT_DA = 'Diesen Datensatz gibt es in dieser Sicht nicht — sieh mit dem Lese-Werkzeug des Bereichs nach der Kennung oder nenn die Ansicht in Worten.';
