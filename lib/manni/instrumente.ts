// ─── Vision Control › Instrumente (13.12., MANNI_PLAN.md › 11/12, B1) — rein, client-sicher ───────────────────────────────────────
// Oben über der Bühne fünf Instrumente: Nordstern · MRR · Runway · Pipeline · Überfällig. Sie rechnen NICHTS selbst: Werte, Anzeige und Ampel
// kommen aus dem Business-Index (`/api/business`, eine Wahrheit für Kennzahlen) bzw. dem Geschäftsmodell (MRR) und dem Jahresziel mit
// Messgröße „mrr“ (Nordstern). Fehlt ein Wert, sagt das Instrument, was fehlt — es schätzt nie. Jedes Instrument öffnet seine Ansicht (WEG).

import { WEG } from '@/lib/wege';

export type InstrumentTon = 'gruen' | 'gelb' | 'rot' | 'grau';
export interface Instrument {
  id: 'nordstern' | 'mrr' | 'runway' | 'pipeline' | 'ueberfaellig';
  titel: string;
  /** Die Zahl als Text (schon formatiert) — oder null, wenn sie fehlt. */
  anzeige: string | null;
  /** Fehlt sie: der Satz, was fehlt. */
  luecke?: string;
  ton: InstrumentTon;
  /** 0…1 für den Ring (nur Nordstern). */
  anteil?: number;
  href: string;
}

interface KennzahlRoh { id?: unknown; anzeige?: unknown; ampel?: unknown; gemessen?: unknown; quelle?: unknown }
interface IndexRoh { saeulen?: { kennzahlen?: KennzahlRoh[] }[] }
interface ZielRoh { titel?: unknown; messgroesse?: unknown; zielwert?: unknown; erledigt?: unknown; jahr?: unknown; geloeschtAm?: unknown }

const euro = (n: number) => `${Math.round(n).toLocaleString('de-DE')} €`;
const ton = (a: unknown): InstrumentTon => (a === 'gruen' || a === 'gelb' || a === 'rot' ? a : 'grau');

function kennzahl(bi: IndexRoh | null | undefined, id: string): KennzahlRoh | undefined {
  for (const s of bi?.saeulen ?? []) for (const k of s.kennzahlen ?? []) if (k.id === id) return k;
  return undefined;
}

function ausIndex(bi: IndexRoh | null | undefined, id: 'runway' | 'pipeline' | 'ueberfaellig', titel: string, href: string): Instrument {
  const k = kennzahl(bi, id);
  if (!k) return { id, titel, anzeige: null, luecke: 'Nicht im Business-Index dieser Sicht.', ton: 'grau', href };
  if (k.gemessen !== true || typeof k.anzeige !== 'string') return { id, titel, anzeige: null, luecke: typeof k.quelle === 'string' ? k.quelle : 'Noch nicht gemessen.', ton: 'grau', href };
  return { id, titel, anzeige: k.anzeige, ton: ton(k.ampel), href };
}

/** Das Nordstern-Ziel: das Jahresziel (laufendes Jahr, sonst das nächste) mit Messgröße „mrr“ und Zielwert. */
export function nordsternAus(jahresziele: readonly ZielRoh[] | undefined, jahr: number): { titel: string; zielwert: number } | null {
  const mit = (jahresziele ?? []).filter(z => z.messgroesse === 'mrr' && typeof z.zielwert === 'number' && z.zielwert > 0 && !z.erledigt && !z.geloeschtAm);
  const passend = mit.find(z => z.jahr === jahr) ?? mit.filter(z => typeof z.jahr === 'number' && z.jahr > jahr).sort((a, b) => Number(a.jahr) - Number(b.jahr))[0] ?? mit.find(z => z.jahr === undefined);
  return passend ? { titel: String(passend.titel ?? 'Nordstern'), zielwert: Number(passend.zielwert) } : null;
}

/** Lücke, wenn die Quelle gar nicht geladen werden konnte — ehrlich „nicht geladen“, nie „fehlt im Index“ (Audit 18.12.). */
export const NICHT_GELADEN = 'Konnte gerade nicht geladen werden — gleich noch einmal.';

/**
 * `nichtGeladen`: welche Quelle beim Laden scheiterte (Netz/5xx). Dann sagt das Instrument das, statt eine falsche Lücke zu nennen.
 * Der Nordstern wird nie rot (Audit 18.12.): ein Jahresziel ist ein Weg, kein Alarm — höchstens gelb.
 */
export function instrumenteAus(e: { bi?: IndexRoh | null; mrr?: number | null; jahresziele?: readonly ZielRoh[]; jahr: number; nichtGeladen?: { index?: boolean; ziele?: boolean } }): Instrument[] {
  const ng = e.nichtGeladen ?? {};
  const mrr = typeof e.mrr === 'number' && Number.isFinite(e.mrr) ? e.mrr : null;
  const ns = nordsternAus(e.jahresziele, e.jahr);
  const fehlt = (id: Instrument['id'], titel: string, href: string): Instrument => ({ id, titel, anzeige: null, luecke: NICHT_GELADEN, ton: 'grau', href });
  if (ng.index && ng.ziele) return [fehlt('nordstern', 'Nordstern', WEG.jahr()), fehlt('mrr', 'MRR', WEG.business({ abschnitt: 'modell' })), fehlt('runway', 'Runway', WEG.liquiditaet()), fehlt('pipeline', 'Pipeline-Deckung', WEG.deals()), fehlt('ueberfaellig', 'Überfällig', WEG.rechnungen())];
  const nordstern: Instrument = ng.ziele || (ng.index && ns) ? fehlt('nordstern', ns?.titel ?? 'Nordstern', WEG.jahr()) : !ns
    ? { id: 'nordstern', titel: 'Nordstern', anzeige: null, luecke: 'Kein Jahresziel mit Messgröße „wiederkehrender Umsatz“.', ton: 'grau', href: WEG.jahr() }
    : mrr === null
      ? { id: 'nordstern', titel: ns.titel, anzeige: null, luecke: 'Wiederkehrender Umsatz noch nicht messbar (aktive Mandate fehlen).', ton: 'grau', href: WEG.jahr() }
      : (() => {
        const anteil = Math.max(0, Math.min(1, mrr / ns.zielwert));
        return { id: 'nordstern' as const, titel: ns.titel, anzeige: `${Math.round(anteil * 100)} %`, anteil, ton: (anteil >= 0.75 ? 'gruen' : 'gelb') as InstrumentTon, href: WEG.jahr() };
      })();
  return [
    nordstern,
    ng.index ? fehlt('mrr', 'MRR', WEG.business({ abschnitt: 'modell' })) : mrr === null
      ? { id: 'mrr', titel: 'MRR', anzeige: null, luecke: 'Keine aktiven Mandate mit Monatshonorar.', ton: 'grau', href: WEG.business({ abschnitt: 'modell' }) }
      : { id: 'mrr', titel: 'MRR', anzeige: `${euro(mrr)}${ns ? ` / ${euro(ns.zielwert)}` : ''}`, ton: 'grau', href: WEG.business({ abschnitt: 'modell' }) },
    ng.index ? fehlt('runway', 'Runway', WEG.liquiditaet()) : ausIndex(e.bi, 'runway', 'Runway', WEG.liquiditaet()),
    ng.index ? fehlt('pipeline', 'Pipeline-Deckung', WEG.deals()) : ausIndex(e.bi, 'pipeline', 'Pipeline-Deckung', WEG.deals()),
    ng.index ? fehlt('ueberfaellig', 'Überfällig', WEG.rechnungen()) : ausIndex(e.bi, 'ueberfaellig', 'Überfällig', WEG.rechnungen()),
  ];
}
