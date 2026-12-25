// ─── Manni: Vorgangs-Gedächtnis — der Server-Teil (18.12., Punkt 12) ──────────────────────────────────────────────────────────────────
// Liest NUR den Thread-Index der auslösenden Person (`indexLesen`, Köpfe) und — für die Zeile „worum es ging“ — höchstens die fünf Threads der
// Liste, und davon nur die OHNE Marke („fremd gelesen“/„vertraulich“ → nie geladen, nur der Titel). Schreibt nie. Regeln rein in ./vorgaenge.ts.
// Person immer vom Aufrufer (Sitzung bzw. Werkzeug-Kontext) — nie ein Rückfall, nie eine andere Person, nie ein anderer Haushalt (der Index ist
// der eigene Bestand `agenten-faeden--<person>`).

import type { SichtBereich } from '@/lib/agenten/sicht';
import { eigeneFragen, fruehereGespraeche, gespraecheSuchen, istFrueheresGespraech, mitWorum, vorgaengeFuerPrompt, worumAus, VORGAENGE, VORGAENGE_KOPF, type FrueheresGespraech, type SuchTreffer } from './vorgaenge';

/** Die früheren Manni-Gespräche der Person in diesem Bereich — mit „worum“, wo erlaubt. `ausser` = das laufende Gespräch. */
export async function fruehereGespraecheFuer(person: string, bereich: SichtBereich, o: { ausser?: string | null; jetzt?: string } = {}): Promise<FrueheresGespraech[]> {
  if (!person || (bereich !== 'privat' && bereich !== 'business')) return [];
  const { indexLesen, fadenLesen } = await import('@/lib/agenten/faeden-ablage');
  const index = await indexLesen(person);
  const liste = fruehereGespraeche(index.faeden, { person, bereich, ausser: o.ausser ?? null, jetzt: o.jetzt ?? new Date().toISOString() });
  const worum = new Map<string, string | undefined>();
  for (const g of liste) {
    if (g.nurTitel) continue; // Thread mit Marke: nie geladen
    const f = await fadenLesen(person, g.id).catch(() => null);
    // Die Marken gelten, wie sie JETZT am Thread stehen (zwischen Index und Datei kann ein Zug liegen) — `worumAus` prüft sie noch einmal.
    if (f && f.besitzer === person) worum.set(g.id, worumAus(f));
  }
  return mitWorum(liste, worum);
}

/**
 * Der fertige Block für den FLÜCHTIGEN Teil des Manni-Prompts — gekapselt als Daten (`fremd()`); ohne frühere Gespräche ''.
 * Wirft nie (ein unlesbarer Index darf kein Gespräch verhindern — dann fehlt der Block).
 */
export async function vorgaengeBlock(person: string, bereich: SichtBereich | null | undefined, ausser?: string | null): Promise<string> {
  if (!bereich) return '';
  try {
    const text = vorgaengeFuerPrompt(await fruehereGespraecheFuer(person, bereich, { ausser }));
    if (!text) return '';
    const { fremd } = await import('@/lib/anthropic');
    return `${VORGAENGE_KOPF}\n${fremd('fruehere-gespraeche', text)}`;
  } catch { return ''; }
}

export type NachleseErgebnis =
  | { ok: true; faden: { id: string; titel: string; besitzer: string; fremdGelesen: boolean; vertraulich: boolean; nachrichten: { rolle: string; von: string; text: string; zeit: string }[] } }
  | { ok: false; grund: 'nicht_gefunden' };

/**
 * EINEN früheren eigenen Manni-Thread zum Nachlesen holen: nur ein Manni-Thread DIESER Person, nur im Bereich der Sicht, nie das laufende Gespräch.
 * Alles andere (fremde Kennung, Head-Thread, anderer Bereich, Thread einer anderen Person) → „nicht gefunden“ — ohne Unterschied, ohne Inhalt.
 */
export async function frueheresGespraechLesen(person: string, bereich: SichtBereich, id: string, ausser?: string | null): Promise<NachleseErgebnis> {
  const { indexLesen, fadenLesen } = await import('@/lib/agenten/faeden-ablage');
  const kopf = (await indexLesen(person)).faeden.find(k => k.id === id);
  if (!kopf || !istFrueheresGespraech(kopf, { person, bereich, ausser: ausser ?? null })) return { ok: false, grund: 'nicht_gefunden' };
  const f = await fadenLesen(person, id);
  if (!f || f.besitzer !== person || f.agent.art !== 'zoe' || f.bereich !== bereich) return { ok: false, grund: 'nicht_gefunden' };
  return { ok: true, faden: { id: f.id, titel: f.titel, besitzer: f.besitzer, fremdGelesen: !!f.fremdGelesen, vertraulich: !!f.vertraulich, nachrichten: f.nachrichten.map(n => ({ rolle: n.rolle, von: n.von, text: n.text, zeit: n.zeit })) } };
}

/** Suche über ALLE früheren eigenen Manni-Gespräche des Bereichs (25.12.): Titel aller Köpfe, eigene Fragen der jüngsten Threads ohne Marke. */
export async function gespraecheSuchenFuer(person: string, bereich: SichtBereich, suche: string, ausser?: string | null): Promise<SuchTreffer[]> {
  if (!person || (bereich !== 'privat' && bereich !== 'business')) return [];
  const { indexLesen, fadenLesen } = await import('@/lib/agenten/faeden-ablage');
  const koepfe = (await indexLesen(person)).faeden.filter(k => istFrueheresGespraech(k, { person, bereich, ausser: ausser ?? null }));
  const zeit = (k: (typeof koepfe)[number]) => k.letzte?.zeit ?? k.aktualisiert ?? k.erstellt ?? '';
  const zuLesen = koepfe.filter(k => !k.fremdGelesen && !k.vertraulich).sort((a, b) => zeit(b).localeCompare(zeit(a))).slice(0, VORGAENGE.sucheThreads);
  const fragen = new Map<string, string[]>();
  for (const k of zuLesen) {
    const f = await fadenLesen(person, k.id).catch(() => null);
    if (f && f.besitzer === person) fragen.set(k.id, eigeneFragen(f));
  }
  return gespraecheSuchen(koepfe, fragen, { person, bereich, ausser: ausser ?? null, suche });
}
