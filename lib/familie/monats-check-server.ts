// ─── Monats-Check-up — EINE Lese-/Schreibstelle des Bestands `monats-check--<haushalt>` (28.11.) ──
import { loadJson, updateJson } from '@/lib/store/local-db';
import { monatsCheckSaeubern, monatsCheckAnwenden, type MonatsCheck, type Antworten } from './monats-check';

export const monatsCheckName = (haushalt: string) => `monats-check--${haushalt}`;

export async function ladeMonatsCheck(haushalt: string): Promise<MonatsCheck> {
  return monatsCheckSaeubern(await loadJson<MonatsCheck>(monatsCheckName(haushalt)));
}

/** Eigene Antworten in EINER Sperre setzen (wirft `MonatsCheckFehler`, dann bleibt der Bestand unverändert). */
export async function monatsCheckSchreiben(haushalt: string, op: { monat: string; antworten: Antworten }, person: string, jetzt = new Date().toISOString()): Promise<MonatsCheck> {
  let neu: MonatsCheck | null = null;
  await updateJson<MonatsCheck>(monatsCheckName(haushalt), cur => (neu = monatsCheckAnwenden(monatsCheckSaeubern(cur), op, person, jetzt)));
  return neu!;
}
