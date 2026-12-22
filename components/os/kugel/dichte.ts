// ─── MAKE OS — Pixeldichte und Flächen-Maß für Kugel, Brain-System und Erde (22.12.2026, „4K“) ─────────────────────────────────
// EIN Deckel für alle WebGL-Flächen: am Rechner 2,4 (ein 4K-Schirm wird Punkt für Punkt gefüllt), am Handy 2 (Akku, Wärme — nicht
// schwerer als vorher). Dazu ein Flächen-Maß: auf großen Schirmen wachsen Punkte und Glühen mit, statt auf 3840 × 2160 zu verschwinden.

/** Deckel der Pixeldichte am Rechner bzw. am Handy. */
export const DPR_MAX = 2.4;
export const DPR_MAX_HANDY = 2;

/** Handy/Tablet: grober Zeiger und kleine Fläche (dieselbe Regel wie die Bildstufen der Erde). */
export function istHandyGeraet(): boolean {
  if (typeof window === 'undefined') return false;
  return typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches && Math.min(window.innerWidth, window.innerHeight) < 900;
}

/** Der Deckel dieses Geräts. */
export const dprDeckel = (): number => (istHandyGeraet() ? DPR_MAX_HANDY : DPR_MAX);

/** Pixeldichte, mit der gerechnet wird: die des Geräts, höchstens der Deckel. */
export const pixelDichte = (): number => Math.min(dprDeckel(), (typeof window !== 'undefined' && window.devicePixelRatio) || 1);

/** Bezugsgröße (Wurzel aus Breite × Höhe in CSS-Pixeln), ab der Punkte und Glühen mitwachsen — etwa ein Laptop-Fenster. */
export const FLAECHE_BEZUG = 820;
/** Höchstens so viel größer (sonst werden Sterne auf einer Wand zu Flecken). */
export const FLAECHE_MAX = 1.7;

/** 1 bis `FLAECHE_MAX`: wie viel größer Punkte und Glühen auf dieser Fläche gezeichnet werden. */
export function flaechenFaktor(breiteCss: number, hoeheCss: number, bezug = FLAECHE_BEZUG): number {
  if (!(bezug > 0)) return 1;
  const f = Math.sqrt(Math.max(1, breiteCss) * Math.max(1, hoeheCss)) / bezug;
  return Math.min(FLAECHE_MAX, Math.max(1, f));
}
