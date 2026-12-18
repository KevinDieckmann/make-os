// ─── Manni-Ablagen getrennt nach Haushalt und Bereich (18.12., Audit „Firma und Privat getrennt — auch in der Datenhaltung“) ─────────────
// Gemeinsame Bausteine für die früher je Instanz gemischten Manni-Bestände. Jeder Bestand `<basis>` bekommt Fächer
//   `<basis>--<haushalt>--business`   (IN_BUSINESS)
//   `<basis>--<haushalt>--privat`     (IN_PRIVAT)
//   `<basis>--<haushalt>--<übrig>`    (je Bestand: `unklar` · `neutral` · `beide` — INSTANZ, Art „gemischt“, nie automatisch einer Instanz)
// Der Altbestand `<basis>` wird NUR noch gelesen (Übergang) und nie still umgeschrieben. Der Stapel hat seine eigene, gleich gebaute Datei
// (stapel-ablage.ts). Rein bis auf `ablagenAlle` (liest den Datenordner).

import { promises as fs } from 'fs';
import { datenOrdner } from '@/lib/store/local-db';
import type { Bereich } from './bereich';
import { haushaltTeil } from './stapel-ablage';

export { haushaltTeil };

export interface AblageArt<F extends string> {
  /** Name des Altbestands = Präfix der Fächer. */
  basis: string;
  /** Alle Fächer (business, privat und das Fach ohne Bereich). */
  faecher: readonly F[];
  /** Das Fach ohne Bereich. */
  ohne: F;
}

export const GEDAECHTNIS = { basis: 'zoe-gedaechtnis', faecher: ['business', 'privat', 'neutral'], ohne: 'neutral' } as const satisfies AblageArt<string>;
export const PROTOKOLL = { basis: 'zoe-protokoll', faecher: ['business', 'privat', 'unklar'], ohne: 'unklar' } as const satisfies AblageArt<string>;
export const AUFTRAEGE = { basis: 'zoe-auftraege', faecher: ['business', 'privat', 'unklar'], ohne: 'unklar' } as const satisfies AblageArt<string>;
export const EMPFANG = { basis: 'zoe-empfang', faecher: ['business', 'privat', 'beide'], ohne: 'beide' } as const satisfies AblageArt<string>;

export type FachVon<A extends AblageArt<string>> = A['faecher'][number];

const muster = (a: AblageArt<string>) => new RegExp(`^${a.basis}--([a-z0-9-]+?)--(${a.faecher.join('|')})$`);

/** Name eines Fachs. */
export function ablageName<A extends AblageArt<string>>(a: A, haushalt: string | null | undefined, fach: FachVon<A>): string {
  return `${a.basis}--${haushaltTeil(haushalt)}--${fach}`;
}

/** Fach aus dem Bereich (ohne → das Fach ohne Bereich). */
export function fachAus<A extends AblageArt<string>>(a: A, bereich: unknown): FachVon<A> {
  return (bereich === 'privat' || bereich === 'business' ? bereich : a.ohne) as FachVon<A>;
}

/**
 * Welche Fächer eine Sicht liest (rein): Privat nie das Business-Fach, Business nie das Privat-Fach, das Fach ohne Bereich in beiden;
 * `privat: false` (Konto „nur Business“) nie das Privat-Fach — auch ohne Sicht.
 */
export function ablageFaecherFuerSicht<A extends AblageArt<string>>(a: A, space: Bereich | null | undefined, privat = true): FachVon<A>[] {
  const ohne = a.ohne as FachVon<A>;
  if (space === 'privat') return privat ? ['privat' as FachVon<A>, ohne] : [ohne];
  if (space === 'business') return ['business' as FachVon<A>, ohne];
  return privat ? ['business' as FachVon<A>, 'privat' as FachVon<A>, ohne] : ['business' as FachVon<A>, ohne];
}

/** Teile eines Fach-Namens — oder null (auch für den Altbestand). */
export function ablageTeile<A extends AblageArt<string>>(a: A, name: string): { haushalt: string; fach: FachVon<A> } | null {
  const m = muster(a).exec(name);
  return m ? { haushalt: m[1], fach: m[2] as FachVon<A> } : null;
}

/** Muster für Datenschutz-Läufe: Altbestand UND Fächer. */
export function ablageMuster(a: AblageArt<string>): RegExp {
  return new RegExp(`^${a.basis}(--[a-z0-9-]+--(${a.faecher.join('|')}))?$`);
}

/** Alle Fächer im Datenordner (sortiert, ohne Altbestand) — optional nur eines Haushalts. */
export async function ablagenAlle(a: AblageArt<string>, haushalt?: string): Promise<string[]> {
  const m = muster(a);
  const namen = await fs.readdir(datenOrdner()).catch(() => [] as string[]);
  return namen.filter(n => n.endsWith('.json')).map(n => n.slice(0, -5))
    .filter(n => { const t = m.exec(n); return !!t && (haushalt === undefined || t[1] === haushaltTeil(haushalt)); }).sort();
}

/** Altbestand + alle Fächer (für Leser ohne Person: Takt, Fristen, Art. 15/17, Export). */
export async function ablagenMitAlt(a: AblageArt<string>): Promise<string[]> {
  return [...(await ablagenAlle(a)), a.basis];
}
