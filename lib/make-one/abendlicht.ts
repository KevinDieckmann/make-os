// ─── MAKE OS — „Abendlicht“: das Design der privaten Instanz (28.11.) ──────────────────────────────────────────────────────────
// Kevin 28.11.: „ein bisschen freundlicher … nicht so, als wenn das Business ist und überall Zahlen, Zahlen, Zahlen, sondern es geht
// darum, dass wir uns näher Verbindungen aufbauen.“ Gewählt: Richtung 2 „Abendlicht“ (prototype/privat-design/index.html).
// Dunkel wie bisher, aber warm statt technisch: Pflaume, Bernstein, Rosé — wie Kerzenlicht.
//
// EINE Stelle: design.ts, os-data.ts (THEME) und globals.css (`:root[data-make-instanz="privat"]`) lesen die Werte von hier bzw.
// spiegeln sie. Die volle und die Business-Instanz bleiben bit-gleich (Wächter tests/abendlicht.test.ts).
// Rein, ohne Abhängigkeiten außer der Instanz-Art — Server UND Browser.

import { instanzArt } from '@/lib/instanz/art';

/** Gilt das Abendlicht? Nur in der privaten Instanz. Einmal beim Laden des Moduls gelesen (Server: MAKE_OS_INSTANZ, Browser: Bild/Attribut). */
export function istAbendlicht(): boolean {
  return instanzArt() === 'privat';
}

/** Flächen und Text — gleiche Rollen wie FARBE in design.ts. Kontraste geprüft (Text ≥ 4,5:1 auf Grund und Fläche). */
export const ABENDLICHT_FARBE = {
  grund: '#1A1018',
  flaeche: '#2A1A26',
  flaecheHoch: '#33202E',
  linie: '#3D2737',
  linieWeich: '#2F1E2B',
  ink: '#F6E9E3',
  inkDim: '#DCC3B8',
  inkLeise: '#B79E96',
  /** Bernstein — die Kerze. */
  aktiv: '#F2B36B',
  aktivSanft: 'rgba(242,179,107,.16)',
  lavendel: '#BCA6F0',
  gut: '#8FD6A8',
  achtung: '#F2C46B',
  kritisch: '#F07C7C',
} as const;

/** Akzente — weicher als die Leuchtfarben, gleiche Bedeutung (Zustand bleibt grün/gelb/rot, nur wärmer). */
export const ABENDLICHT_LEUCHT = {
  gut: '#8FD6A8',
  achtung: '#F2C46B',
  kritisch: '#F07C7C',
  schlaf: '#BCA6F0',
  puls: '#E9A27E',
  geld: '#DE9E63',
  business: '#F2B36B',
  planung: '#E9A27E',
  beziehung: '#E58C9A',
  agenten: '#C9A0E0',
} as const;

/** Die zwei Farben des Paares — Bernstein und Rosé (Band, Herzen, Hauptknopf). */
export const ABENDLICHT_PAAR = { eins: '#F2B36B', zwei: '#E58C9A' } as const;

/** Gehobene Karte und Fokus-Glas: warmes Glas statt kühlem Stahl. */
export const ABENDLICHT_FLAECHE = {
  gehoben: 'linear-gradient(165deg, #33202E 0%, #24161F 100%)',
  gehobenSchatten: 'inset 0 1px 0 rgba(255,236,220,.07), 0 14px 36px rgba(10,4,9,.45)',
  fokusGrund: 'linear-gradient(165deg, #35212F 0%, #23151E 100%)',
  lichtKarte: 'radial-gradient(90% 60% at 50% 70%, rgba(242,179,107,.08), transparent 70%), linear-gradient(165deg, #2A1A26 0%, #1A1018 100%)',
  glas: 'rgba(26,16,24,.8)',
} as const;

/** Überschriften in einer weichen Serifenschrift (System: New York auf Apple-Geräten, sonst Georgia) — keine fremde Schrift-Datei nötig. */
export const ABENDLICHT_SCHRIFT_TITEL = 'ui-serif,"New York","Iowan Old Style",Georgia,serif';
