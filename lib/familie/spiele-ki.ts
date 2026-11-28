// ─── Maki erfindet Spiel-Inhalte (28.11.) ───────────────────────────────────
// EIN Modellaufruf je Wunsch, ohne Daten des Haushalts im Prompt (keine Namen, keine Einträge, keine Gesundheit) — Maki bekommt nur,
// was schon gespielt wurde (Fragen/Mutproben/Ideen als Text, damit nichts doppelt kommt). Gesperrt oder fehlgeschlagen → Vorrat
// (lib/familie/spiele.ts), nie ein Fehler fürs Paar.

import { askText, extractJson } from '@/lib/anthropic';
import type { KiKontext } from '@/lib/datenschutz/ki-tor';
import { kennenVorschlagPruefen, mutprobePruefen, radIdeenPruefen, type RadIdee } from './spiele';

const SYSTEM = [
  'Du bist Maki, ein kleiner, warmherziger Spielgefährte in der privaten App eines Paares.',
  'Du erfindest leichte, freundliche Spiel-Inhalte, die zwei Menschen näher zusammenbringen: neugierig, verspielt, nie peinlich.',
  'Tabu: Gesundheit, Körper, Gewicht, Sexualität, Geld-Streit, Ex-Partner, Bewertungen der Beziehung, Diagnosen, Mutproben mit Risiko.',
  'Keine Namen. Deutsch, Du-Form an beide. Antworte nur mit JSON nach Vorgabe.',
].join('\n');

const AUFTRAG = {
  kennen: 'Erfinde EINE Frage für „Wie gut kennst du mich?“: jede Person beantwortet sie für sich und tippt, was die andere wählt. Formuliere aus Ich-Sicht (z. B. „Was würde ich …?“), genau vier kurze, klar verschiedene Antworten (je ≤ 6 Wörter). JSON: {"frage": "…", "optionen": ["…","…","…","…"]}',
  mutprobe: 'Erfinde EINE kleine Paar-Mutprobe für diese Woche: in einem Satz, machbar im Alltag, ohne Geld, ohne Risiko, ein bisschen aus der Komfortzone, macht beiden Freude. JSON: {"text": "…"}',
  rad: 'Erfinde SECHS verschiedene Date-Ideen für ein Glücksrad: konkret, machbar, gemischt (zu Hause, draußen, etwas Neues), je ≤ 8 Wörter. Dauer je Idee: abend | halbtag | tag | wochenende. JSON: {"ideen": [{"titel": "…", "dauer": "abend"}, …]}',
} as const;

export type MakiWunsch = keyof typeof AUFTRAG;

async function frag(art: MakiWunsch, schonDa: readonly string[], ki: KiKontext): Promise<unknown | null> {
  const alt = schonDa.slice(-40).map(t => `- ${t.slice(0, 160)}`).join('\n');
  const r = await askText({ system: SYSTEM, user: `${AUFTRAG[art]}${alt ? `\n\nSchon gespielt (nicht wiederholen):\n${alt}` : ''}`, maxTokens: 1200, zweck: `maki-spiel-${art}`, timeoutMs: 30_000, retries: 1, effort: 'low', ki });
  return r.ok ? extractJson<unknown>(r.text) : null;
}

export async function makiKennen(schonDa: readonly string[], ki: KiKontext) { return kennenVorschlagPruefen(await frag('kennen', schonDa, ki)); }
export async function makiMutprobe(schonDa: readonly string[], ki: KiKontext) { return mutprobePruefen(await frag('mutprobe', schonDa, ki)); }
export async function makiRad(schonDa: readonly string[], ki: KiKontext): Promise<Omit<RadIdee, 'id'>[] | null> {
  const j = await frag('rad', schonDa, ki) as { ideen?: unknown } | null;
  return radIdeenPruefen(j?.ideen);
}
