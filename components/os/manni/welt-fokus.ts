// ─── Vision Control › Fokus der Erde (18.12., Paket B1 „Morgen-Briefing über der Welt“) ──────────────────────────────────────────────────
// Ein Baustein (das Briefing) sagt der Erde hinter der Hülle, wohin sie drehen und was sie zeigen soll — über EIN Ereignis, damit die Hülle
// (VisionHuelle) die einzige Stelle bleibt, die die Erde zeichnet. `null` = zurück in den Ruhe-Blick.

export const WELT_FOKUS_EREIGNIS = 'make-welt-fokus';

export interface WeltFokus {
  /** [Breite, Länge] in der Mitte und halber Winkel (Grad), der ins Bild passen soll. */
  mitte: [number, number];
  weite: number;
  orte: { id: string; lat: number; lon: number; ton?: 'ruhig' | 'achtung'; puls?: boolean }[];
  boegen: { von: [number, number]; nach: [number, number]; ton?: 'ruhig' | 'achtung' }[];
}

export function weltFokus(f: WeltFokus | null): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<WeltFokus | null>(WELT_FOKUS_EREIGNIS, { detail: f }));
}

/**
 * Wo die Erde im Briefing steht (rein): rechts von der Mitte (links liegt die Meldung), so groß, dass `weite` Grad um den Ort ins Bild passen —
 * nie größer als 1,4 × die kurze Seite (sonst sieht man nur noch Pixel), nie kleiner als ein Viertel.
 */
export function briefingBlick(f: Pick<WeltFokus, 'mitte' | 'weite'>, flaeche: { breite: number; hoehe: number }): { lat: number; lon: number; radius: number; x: number; y: number; alpha: number } {
  const b = Math.max(1, flaeche.breite), h = Math.max(1, flaeche.hoehe), kurz = Math.min(b * 0.6, h);
  const w = Math.min(90, Math.max(4, f.weite)) * Math.PI / 180;
  const radius = Math.min(kurz * 1.4, Math.max(kurz * 0.25, (kurz / 2) * 0.85 / Math.sin(w)));
  return { lat: f.mitte[0], lon: f.mitte[1], radius, x: b * 0.64, y: h * 0.5, alpha: 1 };
}
