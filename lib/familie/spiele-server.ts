// ─── Maki-Spiele — EINE Lese-/Schreibstelle des Bestands `maki-spiele--<haushalt>` (28.11.) ──
import { loadJson, updateJson } from '@/lib/store/local-db';
import { spieleSaeubern, spielAnwenden, type MakiSpiele, type SpielOp } from './spiele';

export const spieleName = (haushalt: string) => `maki-spiele--${haushalt}`;

export async function ladeSpiele(haushalt: string): Promise<MakiSpiele> {
  return spieleSaeubern(await loadJson<MakiSpiele>(spieleName(haushalt)));
}

/** Änderung in EINER Sperre (wirft `SpielFehler` aus `spielAnwenden`, dann bleibt der Bestand unverändert). */
export async function spielSchreiben(haushalt: string, op: SpielOp, person: string, personen: readonly string[], jetzt = new Date().toISOString()): Promise<MakiSpiele> {
  let neu: MakiSpiele | null = null;
  await updateJson<MakiSpiele>(spieleName(haushalt), cur => (neu = spielAnwenden(spieleSaeubern(cur), op, person, personen, jetzt)));
  return neu!;
}
