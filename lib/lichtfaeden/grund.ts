// ─── Lichtfäden — der Grund, auf dem gezeichnet wird (28.11., Private App „Unser Zuhause“) ─────────────────────────────────────
// Die Zeichner (zeichnen.ts, flow.ts, faedenband.ts, seilband.ts, fadenlinie.ts) sind für dunklen Grund gebaut: additives Leuchten
// („lighter“), weiße Hilfslinien, schwere Schatten. Auf dem hellen Creme der privaten Instanz würde „lighter“ zu Weiß ausbleichen und
// weiße Linien verschwinden. EINE Stelle entscheidet deshalb je Instanz-Art, wie gemischt und wie kräftig gezeichnet wird:
//   dunkel (voll, business) — genau die Werte von vorher (bit-gleich; Wächter tests/lichtfaeden-grund.test.ts).
//   hell   (privat)         — „multiply“ statt „lighter“ (dichte Stellen werden wie Tinte von selbst kräftiger, statt zu leuchten),
//                             Fäden etwas deckender (feine Striche auf hellem Grund wirken sonst blass), Glühen dezent,
//                             Hilfslinien in Tinte mit Alpha, warme weiche Schatten.
// Farben der Fäden kommen weiter aus den Token (design.ts → zuhause.ts) — hier nur das Verhalten. Rein, Server UND Browser.

import { istZuhause } from '@/lib/make-one/zuhause';
import { hauch } from '@/lib/make-one/hauch';

export interface LichtGrund {
  /** Heller Grund? */
  hell: boolean;
  /** Mischung der Fäden (`zeichneFaden`) und des Glühens (`glanzPuffer`). */
  mischung: GlobalCompositeOperation;
  /** Faktor auf die Deckkraft der Fäden (Flow, FadenLinie, Fädenband). */
  deckkraft: number;
  /** Faktor auf die Stärke des Glühens (Schein-Puffer, Leuchtpunkte). */
  glanz: number;
  /** Gestrichelte Grund-/Nulllinie der FadenLinie. */
  linie: string;
  /** Monats-Raster hinter dem Seil. */
  raster: string;
  /** Schatten schwebender Fenster über dem Band (Bündel-Liste, Hinweis am Seil). */
  schatten: string;
  /** Schatten des Seil-Hinweises (etwas tiefer). */
  schattenTief: string;
  /** Schatten der Karte des schlichten Zeitstrahls. */
  karte: string;
}

export const LICHT_GRUND_DUNKEL: LichtGrund = {
  hell: false,
  mischung: 'lighter',
  deckkraft: 1,
  glanz: 1,
  linie: 'rgba(255,255,255,.12)',
  raster: 'rgba(255,255,255,0.035)',
  schatten: '0 16px 40px -12px rgba(0,0,0,.7)',
  schattenTief: '0 12px 30px -12px rgba(0,0,0,.8)',
  karte: 'inset 0 1px 0 rgba(255,255,255,0.06), 0 12px 32px rgba(0,0,0,.35)',
};

export const LICHT_GRUND_HELL: LichtGrund = {
  hell: true,
  mischung: 'multiply',
  deckkraft: 1.6,
  glanz: 0.45,
  linie: 'rgba(43,36,32,.16)',
  raster: 'rgba(43,36,32,0.05)',
  schatten: '0 1px 0 rgba(43,36,32,.04), 0 16px 36px -14px rgba(43,36,32,.32)',
  schattenTief: '0 1px 0 rgba(43,36,32,.04), 0 12px 30px -12px rgba(43,36,32,.36)',
  karte: `inset 0 1px 0 ${hauch(0.04)}, 0 1px 0 rgba(43,36,32,.04), 0 10px 30px -18px rgba(43,36,32,.28)`,
};

/** Der Grund dieser Instanz — einmal beim Laden gelesen (wie design.ts). */
export const LICHT_GRUND: LichtGrund = istZuhause() ? LICHT_GRUND_HELL : LICHT_GRUND_DUNKEL;
