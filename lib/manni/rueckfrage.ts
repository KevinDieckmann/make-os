// ─── Manni: Rückfrage mit Knöpfen statt raten (25.12., Bewertung „Verstehen 8/10“) ──────────────────────────────────────────────────
// Ist eine Bitte mehrdeutig (zwei Kontakte gleichen Namens, „die Rechnung“ ohne Monat, welcher Zeitraum), fragte Manni bisher in Fließtext — die
// Person musste tippen. Jetzt legt `rueckfrage_stellen` 2 bis 4 Antworten als Knöpfe unter die Antwort; ein Klick schickt die Antwort als nächste
// Nachricht. Keine Wirkung, nichts gespeichert, kein Bestand — reine Oberfläche wie `extern_oeffnen` (Vertrag `lesen`, frei).
// Rein und getestet (tests/manni-rueckfrage.test.ts). Die Knöpfe gehen als `daten.rueckfrage` an /api/kimmi und von dort als `rueckfrage` an das Dock.
import type { Risiko, Vorschau } from '@/lib/manni/register';
import type { WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { erfolg, fehlschlag } from '@/lib/werkzeuge/vertrag';

export const RUECKFRAGE = 'rueckfrage_stellen';
export const RUECKFRAGE_GRENZEN = { optionenMin: 2, optionenMax: 4, frage: 160, option: 60 } as const;

export interface Rueckfrage { frage: string; optionen: string[] }

const zeile = (v: unknown, n: number): string => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Eingabe → Rückfrage (rein): Frage und 2–4 verschiedene, nicht leere Antworten; sonst null. */
export function rueckfrageAus(x: unknown): Rueckfrage | null {
  if (!x || typeof x !== 'object') return null;
  const o = x as { frage?: unknown; optionen?: unknown };
  const frage = zeile(o.frage, RUECKFRAGE_GRENZEN.frage);
  if (!frage || !Array.isArray(o.optionen)) return null;
  const optionen = [...new Set(o.optionen.map(v => zeile(v, RUECKFRAGE_GRENZEN.option)).filter(Boolean))];
  if (optionen.length < RUECKFRAGE_GRENZEN.optionenMin || optionen.length > RUECKFRAGE_GRENZEN.optionenMax) return null;
  return { frage, optionen };
}

async function lauf(input: Record<string, unknown>): Promise<WerkzeugRueckgabe> {
  const r = rueckfrageAus(input);
  if (!r) return fehlschlag('eingabe', `Eine Rückfrage braucht eine kurze Frage und ${RUECKFRAGE_GRENZEN.optionenMin} bis ${RUECKFRAGE_GRENZEN.optionenMax} verschiedene Antworten.`);
  return erfolg(`Die Knöpfe liegen unter deiner Antwort (${r.optionen.length} Antworten). Stell die Frage in EINEM Satz und hör dann auf — handle erst nach der Antwort der Person.`, { rueckfrage: r });
}

export const RUECKFRAGE_WERKZEUGE: Record<string, { gruppe: string; lauf: typeof lauf }> = {
  [RUECKFRAGE]: { gruppe: 'agenten', lauf },
};

export const RUECKFRAGE_REGISTER: Record<string, { gruppe: string; risiko: Risiko; vorschau: (i: Record<string, unknown>) => Promise<Vorschau> }> = {
  // Frei: es zeigt nur Knöpfe — die Antwort gibt die Person selbst.
  [RUECKFRAGE]: { gruppe: 'agenten', risiko: 'frei', vorschau: async i => ({ titel: 'Rückfrage', nachher: zeile(i.frage, 80) }) },
};

export const RUECKFRAGE_DEFS = [
  {
    name: RUECKFRAGE,
    description: 'Ist die Bitte mehrdeutig (zwei passende Kontakte, welcher Monat, welcher Bereich), stell EINE Rückfrage mit 2–4 kurzen Antworten als Knöpfe — statt zu raten. Nur, wenn die Antwort wirklich etwas ändert; danach nichts weiter tun, bis die Person geantwortet hat.',
    input_schema: {
      type: 'object',
      properties: {
        frage: { type: 'string', maxLength: RUECKFRAGE_GRENZEN.frage, description: 'Die Frage in einem Satz' },
        optionen: { type: 'array', minItems: RUECKFRAGE_GRENZEN.optionenMin, maxItems: RUECKFRAGE_GRENZEN.optionenMax, items: { type: 'string', maxLength: RUECKFRAGE_GRENZEN.option }, description: 'Die Antworten, wie die Person sie sagen würde' },
      },
      required: ['frage', 'optionen'],
      additionalProperties: false,
    },
  },
] as const;
