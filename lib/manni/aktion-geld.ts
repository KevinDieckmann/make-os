// ─── Was eine Geld-/Außen-Karte freigibt (18.12., Bank-Härtung nach dem Audit) — rein ─────────────────────────────────────────────
// Eine Karte „Rechnung stellen“, „Angebot stellen“, „Mahnung“ … zeigte bisher nur Titel und Kennung. Jetzt steht in `nachher`, WAS das Ja
// bewegt: Betrag (brutto, €), Empfänger (Anzeigename aus dem Datensatz), Nummer, Fälligkeit/Gültigkeit — gelesen aus DEMSELBEN Datensatz, dessen
// Stand die Karte festhält (ändert er sich bis zum Ja, antwortet die Route 409). Fehlt Betrag oder Empfänger, legt Manni KEINE Karte (lieber keine
// Karte als eine, deren Wirkung man nicht sieht). Nur Anzeige — keine Adresse, keine IBAN, nur der Name.

import { angebotSummen, euroCent } from '@/lib/crm/angebote';
import type { Angebot } from '@/lib/crm/typen';
import type { AktionDef } from './aktionen';

/** Routen, deren Geld-/Außen-Aktionen einen Betrag und einen Empfänger zeigen müssen. */
export const GELD_ROUTEN: Readonly<Record<string, { liste: string }>> = {
  '/api/rechnung': { liste: 'rechnungen' },
  '/api/crm/angebot': { liste: 'angebote' },
};

/** Braucht diese Aktion eine Geld-Zeile an der Karte? (aussen/geld auf einer Rechnungs- oder Angebots-Route) */
export const brauchtGeldZeile = (def: Pick<AktionDef, 'wirkung' | 'route'>): boolean => def.wirkung !== 'intern' && def.route in GELD_ROUTEN;

const euro = (eur: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Math.round(eur * 100) / 100);
const text = (x: unknown, max = 120) => (typeof x === 'string' && x.trim() ? x.trim().replace(/\s+/g, ' ').slice(0, max) : undefined);
const datum = (x: unknown) => (typeof x === 'string' && /^\d{4}-\d{2}-\d{2}/.test(x) ? `${x.slice(8, 10)}.${x.slice(5, 7)}.${x.slice(0, 4)}` : undefined);

export type GeldZeile = { ok: true; zeile: string; betrag: string; empfaenger: string } | { ok: false; fehler: string };

/** Die Zeile für die Karte aus dem gelesenen Datensatz (rein). */
export function geldZeile(def: Pick<AktionDef, 'route' | 'titel'>, e: Record<string, unknown>): GeldZeile {
  if (def.route === '/api/rechnung') {
    const betrag = typeof e.betrag === 'number' && Number.isFinite(e.betrag) ? euro(e.betrag) : undefined;
    const emp = e.empfaenger && typeof e.empfaenger === 'object' ? (e.empfaenger as Record<string, unknown>) : null;
    const empfaenger = text(emp?.firma) ?? text(emp?.name) ?? text(e.kunde);
    if (!betrag || !empfaenger) return { ok: false, fehler: `${def.titel}: Betrag oder Empfänger der Rechnung nicht lesbar — keine Karte. Bitte die Rechnung prüfen.` };
    const teile = [`${betrag} brutto an ${empfaenger}`, text(e.nummer, 40) ? `Nr. ${text(e.nummer, 40)}` : 'Nummer folgt beim Stellen', datum(e.faellig) ? `fällig ${datum(e.faellig)}` : null];
    return { ok: true, zeile: teile.filter(Boolean).join(' · '), betrag, empfaenger };
  }
  if (def.route === '/api/crm/angebot') {
    const a = e as unknown as Angebot;
    if (!Array.isArray(a.positionen)) return { ok: false, fehler: `${def.titel}: Positionen des Angebots nicht lesbar — keine Karte.` };
    const brutto = angebotSummen(a, { kleinunternehmer: a.absender?.kleinunternehmer === true }).gesamt.brutto;
    const betrag = euroCent(brutto);
    const empfaenger = text(a.empfaenger?.firma) ?? text(a.empfaenger?.name);
    if (!empfaenger) return { ok: false, fehler: `${def.titel}: Empfänger des Angebots fehlt — keine Karte. Bitte im Angebot den Empfänger setzen.` };
    const teile = [`${betrag} brutto an ${empfaenger}`, text(a.nummer, 40) ? `Nr. ${text(a.nummer, 40)}` : 'Nummer folgt beim Stellen', datum(a.gueltigBis) ? `gültig bis ${datum(a.gueltigBis)}` : null];
    return { ok: true, zeile: teile.filter(Boolean).join(' · '), betrag, empfaenger };
  }
  return { ok: false, fehler: 'Keine Geld-Route.' };
}
