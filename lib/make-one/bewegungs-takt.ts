// ─── Bewegungs-Takt: „gerade gleitet etwas über die Bühne“ (19.12. abends, Vision Control „geschmeidig“) ─────────────────────────────────
// Solange Fenster hereingleiten, ein Raster auf- oder zugeht oder Manni von der Mitte an seinen Platz gleitet, zeichnen die Dauer-Schleifen
// (Erde: components/os/welt/erde-motor.ts, Licht-Manni: components/os/manni/LichtManni.tsx) gedrosselt — die GPU gehört dann der Bewegung.
// Und: Bilder, die in dieser Zeit zu spät kommen, zählen nicht für die automatische Verkleinerung der Erde (sonst würde jedes Öffnen die Erde
// dauerhaft unschärfer machen). Reiner Merker im Speicher des Tabs, kein Bestand, kein Abruf.

let bisZeit = 0;

const uhr = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Eine Bewegung beginnt jetzt und dauert etwa `ms` (mehrere überlappende verlängern bis zur spätesten). */
export function bewegungMelden(ms: number): void {
  const ende = uhr() + Math.max(0, Math.min(ms, 3000));
  if (ende > bisZeit) bisZeit = ende;
}

/** Läuft gerade eine gemeldete Bewegung? */
export function bewegtGerade(jetzt = uhr()): boolean {
  return jetzt < bisZeit;
}

/** Faktor, um den eine Dauer-Schleife ihre Bildrate während einer Bewegung senkt (z. B. 30 → 10 Bilder je Sekunde). */
export const DROSSEL_FAKTOR = 3;

/** Nur für Tests: Merker zurücksetzen. */
export function bewegungZuruecksetzen(): void { bisZeit = 0; }
