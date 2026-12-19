// ─── MAKE OS — Farb-Token (THEME) ───────────────────────────────────────────

// „Klar"-Palette · DARK — kühl, präzise, ein Petrol-Akzent. Spiegelt globals.css.
import { ZUHAUSE_FARBE as A, istZuhause } from './zuhause';
import { ciSatz } from './ci-satz';

const THEME_KLAR = {
  // 24.09. (Kevin: „N26 und Whoop"): dieselben Werte wie das Design-System —
  // weichere Flächen, Haarlinien fast unsichtbar, Zustandsfarben leuchtend,
  // die eingebettete Schrift. Alte Seiten erben das ohne Umbau.
  void: '#0B0E10', panel: '#161B1F', panel2: '#1B2126',
  line: 'rgba(255,255,255,.07)', lineSoft: 'rgba(255,255,255,.05)', lineHot: 'rgba(88,217,205,.34)',
  ink: '#E8ECEA', inkDim: '#A2ADB0', muted: '#6E7A7D',
  accent: '#58D9CD', accentSoft: 'rgba(88,217,205,.14)', accentInk: '#7FE6DC',
  amber: '#FFC93C', crit: '#FF5C5C',
  track: 'rgba(255,255,255,.08)',
  // 24.09.: T.mono trug Labels und Zahlen — als Terminal-Schrift. Jetzt die Display-Schrift.
  mono: 'var(--schrift-display),-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif',
  sans: 'var(--schrift-text),-apple-system,BlinkMacSystemFont,"Segoe UI",Inter,system-ui,sans-serif',
};

/** Private Instanz (28.11.): „Zuhause“ — dieselben Rollen, helle warme Werte (lib/make-one/zuhause.ts). */
export const THEME: typeof THEME_KLAR = istZuhause()
  ? { ...THEME_KLAR, void: A.grund, panel: A.flaeche, panel2: A.flaecheHoch, line: 'rgba(43,36,32,.08)', lineSoft: 'rgba(43,36,32,.05)',
      lineHot: 'rgba(196,112,79,.4)', ink: A.ink, inkDim: A.inkDim, muted: A.inkLeise,
      accent: A.aktiv, accentSoft: A.aktivSanft, accentInk: '#8A4529', amber: A.achtung, crit: A.kritisch, track: 'rgba(43,36,32,.1)' }
  : (() => {
      // Erscheinungsbild der Instanz (19.12., lib/make-one/ci-satz.ts): dieselben Rollen aus dem Token-Satz — alte Seiten erben es ohne Umbau.
      const s = ciSatz();
      if (!s) return THEME_KLAR;
      const f = s.farbe, h = (a: number) => `rgba(${s.hauchRgb},${a})`;
      return { ...THEME_KLAR, void: f.grund, panel: f.flaeche, panel2: f.flaecheHoch, line: h(s.hell ? 0.08 : 0.07), lineSoft: h(0.05),
        lineHot: `color-mix(in srgb, ${f.aktiv} 36%, transparent)`, ink: f.ink, inkDim: f.inkDim, muted: f.inkLeise,
        accent: f.aktiv, accentSoft: f.aktivSanft, accentInk: f.aktiv, amber: f.achtung, crit: f.kritisch, track: h(s.hell ? 0.1 : 0.08) };
    })();

// 08.10. spät (Datenschutz vor dem Upload): der frühere Datenteil (fester Fokus-Text, Index-Werte, Lebensrad) war
// nirgends mehr importiert und trug private Inhalte — entfernt. Hier steht nur noch das Farb-Token.
