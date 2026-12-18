// ─── Vision Control › Live-Ticker (13.12., MANNI_PLAN.md › 12, F5) — rein, client-sicher ────────────────────────────────────────
// Was gerade in der Firma passiert — aus der EINEN Ereignisstelle (`ereignisse--<haushalt>`, nur Kennungen). Der Ticker zeigt die Art
// (`EREIGNIS_NAME`), die Stufe und einen Link auf den Eintrag — nie Namen, Betreff oder Beträge: was dahinter steckt, öffnet der Klick auf der
// Bühne (mit den Rechten der Seite) oder erklärt Manni. Nur Business, nur was die Person sehen darf (`ereignisSichtbar` vor dem Aufruf).
// Ausgelassen: Mail/WhatsApp (dafür ist die Inbox da), interne Arten, automatisch Gesendetes.

import { EREIGNIS_NAME, EREIGNISSE_INTERN } from '@/lib/ereignisse/arten';
import type { Ereignis } from '@/lib/ereignisse/typen';
import { WEG } from '@/lib/wege';

export interface TickerZeile { id: string; am: string; text: string; href?: string; ton: 'gut' | 'achtung' | 'info' }

const AUS: ReadonlySet<string> = new Set(['neue-mail', 'neue-whatsapp', ...EREIGNISSE_INTERN]);
const GUT: ReadonlySet<string> = new Set(['zahlungseingang', 'lead-sql', 'neuer-lead', 'vertrag-unterschrieben', 'mandat-angelegt', 'ziel-erreicht', 'buchung-bestaetigt', 'zusatz-gebucht', 'vernetzt']);
const ACHTUNG: ReadonlySet<string> = new Set(['rechnung-ueberfaellig', 'angebot-abgelaufen', 'termin-abgesagt', 'fall-haengt', 'rechnung-storniert', 'mandat-beendet', 'frist-naht']);
const STUFE_NAME: Readonly<Record<string, string>> = {
  qualifiziert: 'SQL', bedarf: 'Bedarf', diagnose: 'Diagnose', angebot: 'Angebot', abschluss: 'Abschluss', gewonnen: 'gewonnen', verloren: 'verloren', geparkt: 'geparkt',
  angenommen: 'angenommen', abgelehnt: 'abgelehnt', '1': 'Mahnstufe 1', '2': 'Mahnstufe 2', '3': 'Mahnstufe 3',
};

/** Wohin ein Klick führt — der genaueste Bezug zuerst, nur über WEG. */
export function tickerZiel(e: Pick<Ereignis, 'bezug'>): string | undefined {
  const b = e.bezug ?? {};
  if (b.rechnungId) return WEG.rechnung(b.rechnungId);
  if (b.dealId) return WEG.deal(b.dealId);
  if (b.mandatId) return WEG.mandat(b.mandatId);
  if (b.aufgabeId) return WEG.aufgabe(b.aufgabeId);
  if (b.firmaId) return WEG.firma(b.firmaId);
  if (b.kontaktId) return WEG.kontakt(b.kontaktId);
  return undefined;
}

/**
 * Gehört das Ereignis in den Ticker dieses Modus (18.12., ./modus.ts)? GENAU der Bereich — ein Ereignis ohne Bereich steht in keinem. Im Modus
 * Privat zusätzlich nie „Arbeit im Privat-Bereich“ (`arbeit`) und nie eines mit Bezug in die Markttraktion bzw. zu Geld der Firma (Deal, Kontakt,
 * Firma, Mandat, Rechnung) — dort zählen nur Ereignisse mit Aufgaben-Bezug oder ganz ohne Bezug.
 */
export function tickerImModus(e: Pick<Ereignis, 'bereich' | 'bezug'> & { arbeit?: unknown }, modus: 'business' | 'privat'): boolean {
  if (e.bereich !== modus) return false;
  if (modus === 'business') return true;
  const b = e.bezug ?? {};
  return e.arbeit !== true && !b.rechnungId && !b.dealId && !b.mandatId && !b.firmaId && !b.kontaktId;
}

/** Die Zeilen des Tickers: nur der Modus (Vorgabe Business), ohne Ausgelassenes, jüngste zuerst, höchstens `max`. Die Sichtregel ist VORHER angewandt. */
export function tickerZeilen(sichtbar: readonly Ereignis[], max = 20, modus: 'business' | 'privat' = 'business'): TickerZeile[] {
  return sichtbar
    .filter(e => tickerImModus(e, modus) && !AUS.has(e.art) && !e.automatisch)
    .sort((a, b) => b.nr - a.nr)
    .slice(0, max)
    .map(e => {
      const stufe = e.stufe ? STUFE_NAME[e.stufe] ?? null : null;
      const href = tickerZiel(e);
      return {
        id: e.id, am: e.am,
        text: `${EREIGNIS_NAME[e.art] ?? e.art}${stufe ? ` · ${stufe}` : ''}`,
        ...(href ? { href } : {}),
        ton: GUT.has(e.art) || e.stufe === 'gewonnen' || e.stufe === 'angenommen' ? 'gut' : ACHTUNG.has(e.art) || e.stufe === 'verloren' ? 'achtung' : 'info',
      };
    });
}

/** Der ehrliche Leerzustand je Modus (die Oberfläche zeigt ihn, wenn `zeilen` leer ist). */
export const TICKER_LEER: Readonly<Record<'business' | 'privat', string>> = {
  business: 'Seit drei Tagen nichts Neues in der Firma.',
  privat: 'Seit drei Tagen nichts Neues im Privat-Bereich.',
};
