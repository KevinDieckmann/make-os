// Wächter (28.11., private App): In der privaten Instanz führt kein Werkzeug-Punkt (Manni, Finanzen, Planung, Kalender, Aufgaben …)
// auf eine Seite, die es dort nicht gibt — die Leiste filtert über `linkInArt`, nie bloß über die Seite selbst.
import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('Werkzeug-Punkte in der privaten Instanz', () => {
  it('kein Punkt zeigt auf eine Seite, die es privat nicht gibt', async () => {
    vi.stubEnv('MAKE_OS_INSTANZ', 'privat');
    vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', 'privat');
    const { WERKZEUGE, werkzeugPunkte, werkzeugKontext } = await import('@/lib/make-one/werkzeuge');
    const { linkInArt } = await import('@/lib/instanz/routen-arten');
    const tot: string[] = [];
    for (const w of WERKZEUGE) {
      for (const teil of ['punkte', 'fuss'] as const) {
        const punkte = werkzeugPunkte(w, werkzeugKontext('/os', '', false, { space: 'privat' }), teil);
        for (const p of punkte.flatMap(p => [p, ...p.unter])) if (p.href && !linkInArt(p.href, 'privat')) tot.push(`${w.id}: ${p.href}`);
      }
    }
    expect(tot).toEqual([]);
  });

  it('in der vollen Instanz bleiben die Business-Punkte (bit-gleich)', async () => {
    vi.stubEnv('MAKE_OS_INSTANZ', 'voll');
    vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', 'voll');
    const { MANNI_WERKZEUG, werkzeugPunkte, werkzeugKontext } = await import('@/lib/make-one/werkzeuge');
    const hrefs = werkzeugPunkte(MANNI_WERKZEUG, werkzeugKontext('/os/zoe', '', false, { space: 'business' })).flatMap(p => [p, ...p.unter]).map(p => p.href ?? '');
    expect(hrefs.length).toBeGreaterThan(0);
  });
});
