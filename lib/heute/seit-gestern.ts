// ─── Heute: „Seit gestern“ (25.12., 12/10 — Tages-Delta) — rein, Server UND Browser ─────────────────────────────────────────────
// Was sich seit gestern im Business bewegt hat — gezählt aus der Ereignisstelle (lib/ereignisse, nur Kennungen, schon für die Person gefiltert über
// `ereignisseSeit`: nur Business, nur was sie sehen darf). Hier stehen nur Zahlen und eigene Wörter, nie ein Name, Betreff oder Betrag.
// Neue Art = Zeile in `SEIT_GESTERN_ARTEN` (Reihenfolge = Rangfolge). Mails und interne Arten zählen bewusst nicht (Rauschen).

import { WEG } from '@/lib/wege';

export const SEIT_GESTERN_ARTEN: readonly { art: string; eins: string; viele: string; href: () => string }[] = [
  { art: 'zahlungseingang', eins: 'Zahlungseingang', viele: 'Zahlungseingänge', href: () => WEG.zahlen() },
  { art: 'vertrag-unterschrieben', eins: 'Vertrag unterschrieben', viele: 'Verträge unterschrieben', href: () => WEG.markttraktion() },
  { art: 'angebot-antwort', eins: 'Antwort auf ein Angebot', viele: 'Antworten auf Angebote', href: () => WEG.markttraktion() },
  { art: 'neuer-lead', eins: 'neuer Lead', viele: 'neue Leads', href: () => WEG.markttraktion() },
  { art: 'lead-sql', eins: 'Lead wurde SQL', viele: 'Leads wurden SQL', href: () => WEG.markttraktion() },
  { art: 'deal-stufe', eins: 'Deal weiter', viele: 'Deals weiter', href: () => WEG.markttraktion() },
  { art: 'mandat-angelegt', eins: 'neues Mandat', viele: 'neue Mandate', href: () => WEG.markttraktion() },
  { art: 'rechnung-gestellt', eins: 'Rechnung gestellt', viele: 'Rechnungen gestellt', href: () => WEG.rechnungen() },
  { art: 'termin-abgesagt', eins: 'Termin abgesagt', viele: 'Termine abgesagt', href: () => WEG.kalender() },
];

export interface SeitGesternTeil { art: string; n: number; wort: string; href: string }
export interface SeitGestern { teile: SeitGesternTeil[]; satz: string }

/** Rein (getestet): Zählung je Art, nur bekannte Arten, je Kennung einmal; höchstens fünf Teile. */
export function seitGesternAus(ereignisse: readonly { id: string; art: string }[]): SeitGestern {
  const n = new Map<string, Set<string>>();
  for (const e of ereignisse) { if (!n.has(e.art)) n.set(e.art, new Set()); n.get(e.art)!.add(e.id); }
  const teile = SEIT_GESTERN_ARTEN.filter(a => n.get(a.art)?.size).slice(0, 5)
    .map(a => { const z = n.get(a.art)!.size; return { art: a.art, n: z, wort: z === 1 ? a.eins : a.viele, href: a.href() }; });
  return { teile, satz: teile.length ? `Seit gestern: ${teile.map(t => `${t.n} ${t.wort}`).join(' · ')}.` : 'Seit gestern nichts Neues im Business.' };
}
