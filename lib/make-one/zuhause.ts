// ─── MAKE OS — „Zuhause“: das Design der privaten Instanz (28.11., Entwurf „A · Unser Zuhause“) ─────────────────────────────────
// Entwurf 28.11.: hell und warm statt dunkel — Creme, Tinte, Terrakotta, Salbei; große ruhige Überschriften, wenige große Flächen,
// Listen statt Raster, viel Raum. Löst das „Abendlicht“ (dunkel, Pflaume/Bernstein) ab — gleiche Rollen, gleiche EINE Stelle:
// design.ts, os-data.ts (THEME) und globals.css (`:root[data-make-instanz="privat"]`) lesen die Werte von hier bzw. spiegeln sie.
// Die volle und die Business-Instanz bleiben bit-gleich (Wächter tests/zuhause.test.ts).
// Rein, ohne Abhängigkeiten außer der Instanz-Art — Server UND Browser.
//
// Kontraste (WCAG AA, Text ≥ 4,5:1 auf Creme #F5EFE6 und Weiß): Tinte 13,4 · inkDim 6,8 · inkLeise 5,2 · aktiv (Terrakotta tief) 5,0 ·
// Salbei tief 4,7 · gut 4,8 · achtung 4,7 · kritisch 5,2. Das helle Terrakotta #C4704F und das helle Salbei #7D8F7A sind Flächen-/
// Schmuckfarben (Punkte, Striche, große Flächen) — nie für Fließtext.

import { instanzArt } from '@/lib/instanz/art';

/** Gilt „Zuhause“? Nur in der privaten Instanz. Einmal beim Laden des Moduls gelesen (Server: MAKE_OS_INSTANZ, Browser: Attribut). */
export function istZuhause(): boolean {
  return instanzArt() === 'privat';
}

/** Die Grundfarben des Entwurfs — benannt, damit die Räume sie lesen (nie als Literal in einer Ansicht). */
export const ZUHAUSE_TON = {
  creme: '#F5EFE6',
  tinte: '#2B2420',
  terrakotta: '#C4704F',
  /** Terrakotta für Text, Links und den Hauptknopf (weiße Schrift 5,7:1). */
  terrakottaTief: '#9E5134',
  salbei: '#7D8F7A',
  salbeiTief: '#5E6F5B',
  flaeche: '#EADFD0',
  weiss: '#FFFFFF',
} as const;

/** Flächen und Text — gleiche Rollen wie FARBE in design.ts. */
export const ZUHAUSE_FARBE = {
  grund: ZUHAUSE_TON.creme,
  flaeche: '#FBF7F1',
  flaecheHoch: ZUHAUSE_TON.weiss,
  linie: '#E3D6C5',
  linieWeich: '#ECE2D5',
  ink: ZUHAUSE_TON.tinte,
  inkDim: '#5C5049',
  inkLeise: '#6E6158',
  /** Terrakotta — der Akzent. */
  aktiv: ZUHAUSE_TON.terrakottaTief,
  aktivSanft: 'rgba(196,112,79,.14)',
  lavendel: '#6F5BA8',
  gut: '#3A7350',
  achtung: '#836410',
  kritisch: '#B23A3A',
} as const;

/** Akzente — tief statt leuchtend (auf hellem Grund lesbar), gleiche Bedeutung (Zustand bleibt grün/gelb/rot). */
export const ZUHAUSE_LEUCHT = {
  gut: '#3A7350',
  achtung: '#836410',
  kritisch: '#B23A3A',
  schlaf: '#6F5BA8',
  puls: '#4F6F86',
  geld: '#9A5F2A',
  business: '#9E5134',
  planung: '#4F6F86',
  beziehung: '#9E5134',
  agenten: '#7A5A8E',
} as const;

/** Feste Töne der Lichtfäden auf Creme: Finanzen als tiefes Kupfer (statt des hellen #DE9E63), „Belegt“ als warmes Grau mit Kontrast. */
export const ZUHAUSE_FADEN_TOENE = { finanzen: '#9A5F2A', belegt: '#8C8178' } as const;

/** Die zwei Farben des Paares — Terrakotta und Salbei (Band, Punkte, Wer-trägt-was). */
export const ZUHAUSE_PAAR = { eins: ZUHAUSE_TON.terrakotta, zwei: ZUHAUSE_TON.salbei } as const;

/** Gehobene Karte und Glas: weiße Fläche mit weichem warmem Schatten statt Lichtkante. */
export const ZUHAUSE_FLAECHE = {
  gehoben: ZUHAUSE_TON.weiss,
  gehobenSchatten: '0 1px 0 rgba(43,36,32,.04), 0 10px 30px -18px rgba(43,36,32,.28)',
  fokusGrund: 'linear-gradient(165deg, #FFFFFF 0%, #FBF7F1 100%)',
  lichtKarte: 'linear-gradient(165deg, #FFFFFF 0%, #F5EFE6 100%)',
  glas: 'rgba(245,239,230,.88)',
} as const;

/** Überschriften in Fraunces (mitgeliefert, app/schriften/fraunces-latin.woff2), sonst eine weiche Serife des Systems. */
export const ZUHAUSE_SCHRIFT_TITEL = 'var(--schrift-zuhause),"Iowan Old Style",Georgia,serif';
