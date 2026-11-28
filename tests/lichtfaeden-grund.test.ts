// ─── Lichtfäden auf hellem Grund (28.11., Private App „Unser Zuhause“) ─────────────────────────────────────────────────────────
// EINE Stelle (lib/lichtfaeden/grund.ts) schaltet das Zeichenverhalten der Fäden je Instanz-Art. Wächter: ohne privat gelten genau
// die Werte von vorher (additives Leuchten, weiße Hilfslinien, die alten Schatten, die alten Faden-Töne) — voll und Business bleiben
// bit-gleich. In privat: „multiply“, Tinte statt Weiß.
import { describe, it, expect, vi, afterEach } from 'vitest';
import type { InstanzArt } from '@/lib/instanz/art';

const VARS = ['NEXT_PUBLIC_MAKE_OS_INSTANZ', 'MAKE_OS_INSTANZ'] as const;
const vorher = Object.fromEntries(VARS.map(v => [v, process.env[v]]));
afterEach(() => {
  for (const v of VARS) { if (vorher[v] === undefined) delete process.env[v]; else process.env[v] = vorher[v]; }
  vi.resetModules();
});

async function laden(art: InstanzArt | null) {
  vi.resetModules();
  for (const v of VARS) { if (art === null) delete process.env[v]; else process.env[v] = art; }
  const grund = await import('@/lib/lichtfaeden/grund');
  const design = await import('@/lib/make-one/design');
  return { grund, design };
}

/** Die Werte, die bis 28.11. fest in den Zeichnern standen. */
const ALT = {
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

describe('Lichtfäden-Grund', () => {
  it('ohne privat: genau die alten Werte (voll, Business, ohne Angabe)', async () => {
    for (const art of [null, 'voll', 'business'] as const) {
      const { grund, design } = await laden(art);
      expect(grund.LICHT_GRUND).toEqual(ALT);
      expect(grund.LICHT_GRUND).toBe(grund.LICHT_GRUND_DUNKEL);
      expect(design.FADEN_TOENE).toEqual({ finanzen: '#DE9E63', belegt: '#9AA7B2' });
      expect(design.LICHT_GLAS.schein('#21B5AA')).toBe('0 0 10px #21B5AA80');
    }
  });
  it('privat: heller Grund, multiply, Tinte statt Weiß', async () => {
    const { grund, design } = await laden('privat');
    const g = grund.LICHT_GRUND;
    expect(g.hell).toBe(true);
    expect(g.mischung).toBe('multiply');
    for (const s of [g.linie, g.raster, g.schatten, g.schattenTief, g.karte]) expect(s).not.toMatch(/rgba\(255,255,255/);
    expect(design.FADEN_TOENE.finanzen).not.toBe('#DE9E63');
  });
  it('die Zeichner haben keine festen Mischungen/Hilfslinien mehr', async () => {
    const { readFileSync } = await import('node:fs');
    for (const f of ['zeichnen', 'flow', 'faedenband', 'fadenlinie', 'seilband']) {
      const s = readFileSync(`lib/lichtfaeden/${f}.ts`, 'utf8');
      expect(s, f).not.toMatch(/globalCompositeOperation\s*=\s*'lighter'/);
      expect(s, f).not.toMatch(/'rgba\(255,255,255,\.12\)'|'rgba\(255,255,255,0\.035\)'/);
    }
  });
});
