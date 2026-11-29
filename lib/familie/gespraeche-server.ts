// ─── Gespräche zu zweit — EINE Lese-/Schreibstelle des Bestands `paar-gespraeche--<haushalt>` (29.11.) ─────────────────────────────
import { loadJson, updateJson } from '@/lib/store/local-db';
import { gespraecheSaeubern, type PaarGespraeche } from './gespraeche';
import { gespraechAnwenden, type SchreibKontext, type Neu } from './gespraeche-schreiben';

export const gespraecheName = (haushalt: string) => `paar-gespraeche--${haushalt}`;

export async function ladeGespraeche(haushalt: string): Promise<PaarGespraeche> {
  return gespraecheSaeubern(await loadJson<PaarGespraeche>(gespraecheName(haushalt)));
}

/**
 * EINE Änderung in EINER Sperre. `kontext` wird in der Sperre aus dem aktuellen Bestand gerechnet (die Frage des Tages hängt an den Tageswahlen)
 * — wirft `GespraechFehler`, dann bleibt der Bestand unverändert.
 */
export async function gespraechSchreiben(haushalt: string, roh: Record<string, unknown>, kontext: (g: PaarGespraeche) => SchreibKontext): Promise<{ gespraeche: PaarGespraeche; neu: Neu }> {
  let aus: { gespraeche: PaarGespraeche; neu: Neu } | null = null;
  await updateJson<PaarGespraeche>(gespraecheName(haushalt), cur => {
    const g = gespraecheSaeubern(cur);
    aus = gespraechAnwenden(g, roh, kontext(g));
    return aus.gespraeche;
  });
  return aus!;
}
