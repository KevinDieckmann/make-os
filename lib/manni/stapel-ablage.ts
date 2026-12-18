// ─── Ablage des Freigabe-Stapels: getrennt nach Haushalt und Bereich (18.12., Audit „Firma und Privat getrennt — auch in der Datenhaltung“) ──
// Vorher lag der Stapel als EINE Datei `zoe-stapel` je Instanz: alle Haushalte, alle Personen, Privat und Business gemischt — eine Instanz
// „nur Business“ hätte die privaten Vorschläge mitbekommen. Seit 18.12. schreibt `lege()` in
//   `zoe-stapel--<haushalt>--business`  (IN_BUSINESS)
//   `zoe-stapel--<haushalt>--privat`    (IN_PRIVAT)
//   `zoe-stapel--<haushalt>--unklar`    (Klärfach: Vorschläge ohne erkennbaren Bereich, bis „Bereich wählen“ sie verschiebt)
// Haushalt = der der Person des Vorschlags, ohne Person der des Inhabers (`haushaltFuer`, dieselbe Regel wie zoe-entscheidungen--*).
// Der Altbestand `zoe-stapel` wird NUR gelesen (Übergang) und nie still umgeschrieben: Entscheidungen an einem alten Eintrag bleiben dort, wie
// bisher; nur „Bereich wählen“ (ausdrückliche Handlung) verschiebt ihn in das Fach seines Bereichs. Eine einmalige Übernahme des Altbestands
// gibt es bewusst nicht automatisch.
// Rein bis auf `stapelFaecherAlle` (liest den Datenordner).

import { promises as fs } from 'fs';
import { datenOrdner } from '@/lib/store/local-db';
import { bereichAus, type Bereich } from './bereich';

/** Der Altbestand (gemischt, nur noch gelesen). */
export const STAPEL_ALT = 'zoe-stapel';
export const STAPEL_PRAEFIX = 'zoe-stapel';
export type StapelFach = Bereich | 'unklar';
export const STAPEL_FAECHER: readonly StapelFach[] = ['business', 'privat', 'unklar'];
const FACH_NAME = /^zoe-stapel--([a-z0-9-]+?)--(business|privat|unklar)$/;

/** Haushalt-Kennung säubern (wie `entscheidungenName`). */
export function haushaltTeil(haushalt: string | null | undefined): string {
  return String(haushalt ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/^-+/, '').replace(/-+$/, '') || 'ohne-haushalt';
}

/** Name des Fachs eines Haushalts. */
export function stapelName(haushalt: string | null | undefined, fach: StapelFach): string {
  return `${STAPEL_PRAEFIX}--${haushaltTeil(haushalt)}--${fach}`;
}

/** Fach eines Vorschlags aus seinem Bereich (ohne Bereich → Klärfach). */
export const fachVon = (v: { bereich?: unknown }): StapelFach => bereichAus(v.bereich) ?? 'unklar';

/** Teile eines Fach-Namens — oder null (auch für den Altbestand). */
export function fachTeile(name: string): { haushalt: string; fach: StapelFach } | null {
  const m = FACH_NAME.exec(name);
  return m ? { haushalt: m[1], fach: m[2] as StapelFach } : null;
}

/**
 * Welche Fächer eine Sicht lesen darf (rein): Privat liest nie das Business-Fach, Business nie das Privat-Fach; das Klärfach steht in beiden
 * (wie bisher „unklar in beiden Sichten“). `privat: false` (Konto „nur Business“) liest das Privat-Fach nie — auch ohne Sicht.
 */
export function faecherFuerSicht(space: Bereich | null | undefined, privat = true): StapelFach[] {
  if (space === 'privat') return privat ? ['privat', 'unklar'] : ['unklar'];
  if (space === 'business') return ['business', 'unklar'];
  return privat ? ['business', 'privat', 'unklar'] : ['business', 'unklar'];
}

/** Alle Fächer im Datenordner (sortiert) — für Leser ohne Person (Takt, Fristen, Art. 15/17). Ohne den Altbestand. */
export async function stapelFaecherAlle(): Promise<string[]> {
  const namen = await fs.readdir(datenOrdner()).catch(() => [] as string[]);
  return namen.filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).filter(n => FACH_NAME.test(n)).sort();
}

/** Muster für Datenschutz-Läufe (Art. 15/17, Löschfristen): Altbestand UND Fächer. */
export const STAPEL_MUSTER = /^zoe-stapel(--[a-z0-9-]+--(business|privat|unklar))?$/;
