// ─── Wochen-Check — EINE Lese-/Schreibstelle des Bestands `wochen-check--<haushalt>` (28.11.) ──
import { loadJson, updateJson } from '@/lib/store/local-db';
import { checkSaeubern, checkAnwenden, type WochenCheck, type CheckOp } from './wochen-check';

export const checkName = (haushalt: string) => `wochen-check--${haushalt}`;

export async function ladeCheck(haushalt: string): Promise<WochenCheck> {
  return checkSaeubern(await loadJson<WochenCheck>(checkName(haushalt)));
}

/** Eigenen Eintrag in EINER Sperre setzen (wirft `CheckFehler`, dann bleibt der Bestand unverändert). */
export async function checkSchreiben(haushalt: string, op: CheckOp, person: string, jetzt = new Date().toISOString()): Promise<WochenCheck> {
  let neu: WochenCheck | null = null;
  await updateJson<WochenCheck>(checkName(haushalt), cur => (neu = checkAnwenden(checkSaeubern(cur), op, person, jetzt)));
  return neu!;
}
