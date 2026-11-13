// ─── „Verbesserung planen“ — eine Kennzahl wird eine Maßnahme (rein, client-sicher, Paket B, 13.11.) ─────────────────────────────
// Kevin 13.11.: „MAKE OS holt nur die Kennzahlen und plant Verbesserungen.“ Steht eine Kennzahl der Markttraktion auf Rot oder Gelb, legt ein
// Klick EINE Maßnahme an — als Ziel, Meilenstein oder Aufgabe im Bereich Business, Titel „<Kennzahl> verbessern“. Geschrieben wird NUR über die
// vorhandenen Schreibwege (POST /api/tasks/create, PATCH /api/state/meilensteine, PATCH /api/state/ziele) — hier stehen nur die Körper.
// Die Kennzahl steht als Marke `[kennzahl:<id>]` in Beschreibung (Aufgabe), Messlatte (Meilenstein) bzw. Notiz (Ziel) — daran zählt die Kachel
// „n Maßnahmen offen“ (`massnahmenZaehlen`), und daran erkennt der Head im Kennzahlen-Modus, was schon geplant ist. Nie Personen, nie Kennungen
// von Kontakten — nur die Kennung der Kennzahl, ihr Name und ihre Ampel.

import type { Ampel } from '@/lib/kennzahlen/kern';

export type MassnahmeArt = 'aufgabe' | 'meilenstein' | 'ziel';
export const MASSNAHME_ARTEN: readonly { id: MassnahmeArt; label: string; satz: string }[] = [
  { id: 'aufgabe', label: 'Aufgabe', satz: 'Ein konkreter Schritt — landet in den Aufgaben (Business).' },
  { id: 'meilenstein', label: 'Meilenstein', satz: 'Ein Zwischenziel mit Messlatte — landet in der Planung (Business).' },
  { id: 'ziel', label: 'Ziel', satz: 'Ein Quartalsziel — landet in der Planung (Business).' },
];

/** Die Kennzahl einer Maßnahme, wie sie die Oberfläche bzw. der Head kennt. */
export interface MassnahmeKennzahl { id: string; label: string; ampel: Ampel; anzeige?: string | null }

const KENNUNG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const MARKE = /\[kennzahl:([a-z0-9][a-z0-9_-]{0,63})\]/g;

/** Nur Rot und Gelb laden zur Verbesserung ein. */
export const verbesserbar = (a: Ampel): boolean => a === 'rot' || a === 'gelb';

export const massnahmeMarke = (id: string): string => `[kennzahl:${id}]`;
export const massnahmeTitel = (label: string): string => `${label.trim()} verbessern`.slice(0, 300);

/** Alle Kennzahl-Kennungen, die ein Text als Marke trägt. */
export function kennzahlenAusText(text: unknown): string[] {
  if (typeof text !== 'string' || !text.includes('[kennzahl:')) return [];
  return Array.from(new Set(Array.from(text.matchAll(MARKE), m => m[1])));
}

const AMPEL_WORT: Record<Ampel, string> = { rot: 'Rot', gelb: 'Gelb', gruen: 'Grün', grau: 'ohne Daten' };

/** Der Text zur Maßnahme — Stand der Kennzahl, Ziel, Marke. Ohne Personen, ohne Werte Dritter. */
export function massnahmeText(k: MassnahmeKennzahl): string {
  const wert = k.anzeige ? ` (${k.anzeige})` : '';
  return `Kennzahl „${k.label}“ steht auf ${AMPEL_WORT[k.ampel]}${wert}. Ziel: zurück auf Grün — gemessen in Brevo, sichtbar unter Markttraktion › Überblick.\n${massnahmeMarke(k.id)}`;
}

/** Die Anfrage an den vorhandenen Schreibweg. `id` = neue Kennung für Ziel/Meilenstein (vom Aufrufer, `neueKennung`). */
export function massnahmeAnfrage(art: MassnahmeArt, k: MassnahmeKennzahl, id: string): { url: string; method: 'POST' | 'PATCH'; body: Record<string, unknown> } {
  if (!KENNUNG.test(k.id)) throw new Error('Unbekannte Kennzahl.');
  const titel = massnahmeTitel(k.label), text = massnahmeText(k);
  if (art === 'aufgabe') return { url: '/api/tasks/create', method: 'POST', body: { title: titel, description: text, space: 'business', priority: k.ampel === 'rot' ? 'high' : 'medium' } };
  if (art === 'meilenstein') return { url: '/api/state/meilensteine', method: 'PATCH', body: { ops: [{ op: 'upsert', eintrag: { id, titel, space: 'business', messlatte: text, fortschritt: 0, erledigt: false } }] } };
  return { url: '/api/state/ziele', method: 'PATCH', body: { horizont: 'quartal', ops: [{ op: 'upsert', eintrag: { id, titel, space: 'business', notiz: text, fortschritt: 0 } }] } };
}

/** Wie viele offene Maßnahmen je Kennzahl — Aufgaben (offen), Meilensteine und Ziele (nicht erledigt). Nur Zahlen. */
export function massnahmenZaehlen(q: {
  aufgaben?: readonly { description?: string; offen: boolean }[];
  meilensteine?: readonly { messlatte?: string; erledigt?: boolean }[];
  ziele?: readonly { notiz?: string; erledigt?: boolean }[];
}): Record<string, number> {
  const n: Record<string, number> = {};
  const zaehle = (text: unknown) => { for (const id of kennzahlenAusText(text)) n[id] = (n[id] ?? 0) + 1; };
  for (const a of q.aufgaben ?? []) if (a.offen) zaehle(a.description);
  for (const m of q.meilensteine ?? []) if (!m.erledigt) zaehle(m.messlatte);
  for (const z of q.ziele ?? []) if (!z.erledigt) zaehle(z.notiz);
  return n;
}

/** „1 Maßnahme offen“ / „3 Maßnahmen offen“ — null bei keiner. */
export const massnahmenText = (n: number | undefined): string | null => (n ? `${n} ${n === 1 ? 'Maßnahme' : 'Maßnahmen'} offen` : null);
