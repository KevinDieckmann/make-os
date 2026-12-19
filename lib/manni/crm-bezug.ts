// ─── „Manni fragen“ aus der Markttraktion — der Bezug (28.09., Paket C7, rein, auch im Browser) ───
// Der Knopf „Manni fragen“ (Kontakt öffnen, Firmenakte, Deal-Akte, Angebot, Reiter-Köpfe) öffnet Manni mit Art +
// Kennung. Der Bezug ist KEIN Text Dritter — nur eine geprüfte Kennung —, er macht das Gespräch nicht „fremd gelesen“.
// Dieselbe Form trägt ein CRM-Vorschlag im Stapel (`bezug: { art: 'crm', id: '<art>:<kennung>' }`).

import { MARKE_EVENTS } from '@/lib/crm/marke';

/** Ereignis, mit dem ein Knopf Manni mit Bezug öffnet (components/os/ManniPanel.tsx hört darauf). */
export const MANNI_FRAGEN_EREIGNIS = 'make-zoe-fragen';

export type CrmBezugArt = 'kontakt' | 'firma' | 'deal' | 'angebot' | 'mandat' | 'event' | 'markttraktion' | 'sales' | 'marketing' | 'event-welt' | 'qualifizierung' | 'stammdaten';
export interface CrmBezug { art: CrmBezugArt; id?: string }
export const CRM_BEZUG_ARTEN: readonly CrmBezugArt[] = ['kontakt', 'firma', 'deal', 'angebot', 'mandat', 'event', 'markttraktion', 'sales', 'marketing', 'event-welt', 'qualifizierung', 'stammdaten'];
/** Arten, die eine Kennung brauchen (ein Datensatz) — die anderen sind Reiter. */
const MIT_KENNUNG: ReadonlySet<CrmBezugArt> = new Set(['kontakt', 'firma', 'deal', 'angebot', 'mandat', 'event']);
const KENNUNG = /^[a-z0-9][a-z0-9-]{1,63}$/;

export const CRM_BEZUG_LABEL: Record<CrmBezugArt, string> = {
  kontakt: 'Kontakt', firma: 'Firma', deal: 'Deal', angebot: 'Angebot', mandat: 'Mandat', event: 'Event', markttraktion: 'Markttraktion',
  sales: 'Sales', marketing: 'Marketing', 'event-welt': MARKE_EVENTS, qualifizierung: 'Qualifizierung', stammdaten: 'Stammdaten',
};

/** Den Bezug aus dem Browser prüfen — unbekannte Art oder Kennung fallen weg (null). */
export function crmBezugAus(v: unknown): CrmBezug | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const art = CRM_BEZUG_ARTEN.find(a => a === o.art);
  if (!art) return null;
  const id = typeof o.id === 'string' && KENNUNG.test(o.id) ? o.id : undefined;
  if (MIT_KENNUNG.has(art) && !id) return null;
  return { art, ...(id && MIT_KENNUNG.has(art) ? { id } : {}) };
}

/** Gehört ein offener CRM-Vorschlag (Stapel-Art „crm“) zu diesem Datensatz? Firma: auch Vorschläge an ihren Personen/Deals. */
export function passtZuBezug(v: { bezug?: { art: string; id: string }; eingabe?: Record<string, unknown>; werkzeug?: string }, art: string, id: string): boolean {
  if (v.bezug?.art !== 'crm') return false;
  if (v.bezug.id === `${art}:${id}`) return true;
  return art === 'firma' && v.eingabe?.firmaId === id;
}

/**
 * „Manni fragen“ im Kopf der Markttraktion (rein): aus Reiter (`s`), Ansicht (`a`) und Auswahl (`k`) der Bezug —
 * offener Kontakt/Deal/Angebot/Firma zuerst, sonst der Reiter (Überblick, Sales, Marketing, Make.One, Qualifizierung, Stammdaten).
 */
export function manniBezugFuer(bereich: string, ansicht: string | null | undefined, k: string | null | undefined): CrmBezug {
  const mit = (art: CrmBezugArt) => crmBezugAus({ art, id: k }) ?? { art: 'markttraktion' as const };
  if (bereich === 'kontakte' && ansicht === 'akte' && k) return mit('kontakt');
  if (bereich === 'kontakte' && k?.startsWith('c-')) return mit('kontakt');
  if ((bereich === 'firmen' || bereich === 'kontakte') && k?.startsWith('f-')) return mit('firma');
  if (bereich === 'deals' && ansicht === 'akte' && k) return mit('deal');
  if (bereich === 'angebot' && k) return mit('angebot');
  switch (bereich) {
    case 'deals': case 'followup': case 'sales': return { art: 'sales' };
    case 'marketing': return { art: 'marketing' };
    case 'event': case 'besuche': return { art: 'event-welt' };
    case 'qualifizierung': return { art: 'qualifizierung' };
    case 'stammdaten': return { art: 'stammdaten' };
    default: return { art: 'markttraktion' };
  }
}

/** Ziel-Arten eines Ablauf-Schritts (`AblaufZiel.seite`), die ein Datensatz der Markttraktion sind. */
const SCHRITT_ARTEN: ReadonlySet<string> = new Set(['kontakt', 'firma', 'deal', 'angebot', 'mandat']);

/**
 * Der Datensatz des AKTUELLEN Schritts eines laufenden Ablaufs als Bezug (19.12., Paket „Kette“; rein, auch im Browser): nur Art + geprüfte Kennung
 * aus `ziel` des Schritts — kein Name, kein Text. Kein laufender Ablauf, kein Schritt, kein Datensatz der Markttraktion → null.
 */
export function schrittBezug(a: { zustand?: string; stelle?: number; schritte?: readonly { ziel?: { seite?: string; kennung?: string } }[] } | null | undefined): CrmBezug | null {
  if (!a || (a.zustand !== 'laeuft' && a.zustand !== 'wartet')) return null;
  const ziel = a.schritte?.[a.stelle ?? -1]?.ziel;
  if (!ziel || !SCHRITT_ARTEN.has(String(ziel.seite))) return null;
  return crmBezugAus({ art: ziel.seite, id: ziel.kennung });
}
