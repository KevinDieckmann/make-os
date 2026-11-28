// ─── Sparziele zu zweit — EINE Lese-/Schreibstelle des Bestands `sparziele--<haushalt>` (28.11., nur Privat) ──────────────────
import { loadJson, updateJson } from '@/lib/store/local-db';
import { sparzieleSaeubern, sparzieleAnwenden, sparzieleOhnePerson, type SparzieleBestand, type SparzielOp } from './sparziele';

export const sparzieleName = (haushalt: string) => `sparziele--${haushalt}`;

export async function ladeSparziele(haushalt: string): Promise<SparzieleBestand> {
  return sparzieleSaeubern(await loadJson<SparzieleBestand>(sparzieleName(haushalt)));
}

/** Ops in EINER Sperre anwenden (wirft `SparzielFehler`, dann bleibt der Bestand unverändert). */
export async function sparzieleSchreiben(haushalt: string, ops: SparzielOp[], person: string, jetzt = new Date().toISOString()): Promise<SparzieleBestand> {
  let neu: SparzieleBestand | null = null;
  await updateJson<SparzieleBestand>(sparzieleName(haushalt), cur => (neu = sparzieleAnwenden(sparzieleSaeubern(cur), ops, person, jetzt)));
  return neu!;
}

/** Konto löschen: Speichername an den Zielen → „[gelöscht]“ (die Ziele gehören dem Haushalt). Liefert die Anzahl. */
export async function sparzieleOhnePersonSchreiben(haushalt: string, person: string): Promise<number> {
  let n = 0;
  await updateJson<SparzieleBestand>(sparzieleName(haushalt), cur => {
    if (!cur) return cur as unknown as SparzieleBestand;
    const r = sparzieleOhnePerson(sparzieleSaeubern(cur), person);
    n = r.anzahl;
    return n ? r.bestand : cur;
  });
  return n;
}
