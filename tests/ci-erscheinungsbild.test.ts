// Erscheinungsbild der Instanz (19.12.): die Vorgabe bleibt bit-gleich; „Aurora“ ist ein vollständiger Token-Satz mit denselben Rollen und
// genug Kontrast; gewählt wird je Instanz über die Umgebung — nie fest im Code, nie in der privaten Instanz.
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ciAus, CI_NAMEN, CI_VORGABE } from '@/lib/make-one/ci';
import { AURORA_FARBE, AURORA_LEUCHT, AURORA_ECKE } from '@/lib/make-one/aurora';

const lies = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');

/** Relative Leuchtdichte und Kontrast nach WCAG. */
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const kontrast = (a: string, b: string) => { const [h, d] = [lum(a), lum(b)].sort((x, y) => y - x); return (h + 0.05) / (d + 0.05); };

afterEach(() => { vi.unstubAllEnvs(); vi.resetModules(); });

describe('Erscheinungsbild der Instanz', () => {
  it('unbekannt oder leer = Vorgabe; die Namen sind eine feste Liste', () => {
    expect(CI_VORGABE).toBe('klar');
    expect(ciAus('')).toBe('klar'); expect(ciAus(undefined)).toBe('klar'); expect(ciAus('irgendwas')).toBe('klar');
    expect(ciAus(' Aurora ')).toBe('aurora');
    expect(CI_NAMEN).toContain('aurora');
  });
  it('ohne Wahl sind die Farben bit-gleich wie bisher', async () => {
    vi.stubEnv('MAKE_OS_CI', '');
    const d = await import('@/lib/make-one/design');
    expect(d.FARBE.grund).toBe('#0B0E10');
    expect(d.FARBE.aktiv).toBe('#58D9CD');
    expect(d.ECKE).toEqual({ eingabe: 12, knopf: 14, flach: 16, karte: 20 });
    expect(d.VISION.business.akzent).toBe('#21B5AA');
    expect(d.TIEF.knopf('#112233')).toEqual({ background: '#11223324', border: '1px solid #11223380', color: '#112233' });
  });
  it('mit MAKE_OS_CI=aurora gilt der Token-Satz — gleiche Rollen wie die Vorgabe', async () => {
    vi.stubEnv('MAKE_OS_CI', 'aurora');
    const d = await import('@/lib/make-one/design');
    expect(d.FARBE).toEqual(AURORA_FARBE);
    expect(d.LEUCHT).toEqual(AURORA_LEUCHT);
    expect(d.ECKE).toEqual(AURORA_ECKE);
    expect(d.VISION.business.akzent).toBe(AURORA_FARBE.aktiv);
    // Der Modus Privat behält seinen warmen Ton.
    expect(d.VISION.privat.akzent).toBe('#E8835F');
  });
  it('die private Instanz („Zuhause“) bleibt, wie sie ist — die Wahl zählt dort nicht', async () => {
    vi.stubEnv('MAKE_OS_CI', 'aurora'); vi.stubEnv('MAKE_OS_INSTANZ', 'privat');
    const d = await import('@/lib/make-one/design');
    expect(d.FARBE.grund).not.toBe(AURORA_FARBE.grund);
    expect(lies('app/layout.tsx')).toMatch(/const ci = art === 'privat' \? CI_VORGABE : ciName\(\);/);
  });
  it('Aurora ist lesbar: Text und Leitfarbe mit Kontrast auf Grund und Fläche (WCAG AA)', () => {
    for (const grund of [AURORA_FARBE.grund, AURORA_FARBE.flaeche, AURORA_FARBE.flaecheHoch]) {
      expect(kontrast(AURORA_FARBE.ink, grund)).toBeGreaterThan(12);
      expect(kontrast(AURORA_FARBE.inkDim, grund)).toBeGreaterThan(7);
      expect(kontrast(AURORA_FARBE.inkLeise, grund), `inkLeise auf ${grund}`).toBeGreaterThanOrEqual(4.5);
      expect(kontrast(AURORA_FARBE.aktiv, grund)).toBeGreaterThanOrEqual(4.5);
      for (const z of [AURORA_FARBE.gut, AURORA_FARBE.achtung, AURORA_FARBE.kritisch]) expect(kontrast(z, grund)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('der Rahmen setzt das Merkmal nur bei einer Wahl; die Regeln gelten nur mit dem Merkmal', () => {
    expect(lies('app/layout.tsx')).toMatch(/const erscheinung = ci === CI_VORGABE \? \{\} : \{ \[CI_ATTRIBUT\]: ci \};/);
    const css = lies('app/globals.css');
    const aurora = css.split('\n').filter(z => /aurora/i.test(z) && /\{/.test(z) && !z.trim().startsWith('/*') && !z.trim().startsWith('@media'));
    expect(aurora.length).toBeGreaterThan(8);
    for (const z of aurora) expect(z, z.slice(0, 80)).toMatch(/:root\[data-make-ci="aurora"\]/);
  });
});
