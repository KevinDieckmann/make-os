// Erscheinungsbild der Instanz (19.12.): die Vorgabe bleibt bit-gleich; „Aurora“ ist ein vollständiger Token-Satz mit denselben Rollen und
// genug Kontrast; gewählt wird je Instanz über die Umgebung — nie fest im Code, nie in der privaten Instanz.
import { describe, it, expect, afterEach, vi } from 'vitest';
import fs from 'fs';
import path from 'path';
import { ciAus, CI_NAMEN, CI_VORGABE } from '@/lib/make-one/ci';
import { AURORA } from '@/lib/make-one/aurora';
import { ciSatzZu } from '@/lib/make-one/ci-satz';

const AURORA_FARBE = AURORA.farbe, AURORA_LEUCHT = AURORA.leucht, AURORA_ECKE = AURORA.ecke;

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
    expect(CI_VORGABE).toBe('graphit');
    expect(ciAus('')).toBe('graphit'); expect(ciAus(undefined)).toBe('graphit'); expect(ciAus('irgendwas')).toBe('graphit');
    expect(ciAus('klar')).toBe('klar');
    expect(ciAus(' Aurora ')).toBe('aurora');
    expect(CI_NAMEN).toContain('aurora');
  });
  it('ohne Wahl gilt Graphit (die Vorgabe seit 24.12.) — Vision Control behält den Welt-Look von Aurora', async () => {
    vi.stubEnv('MAKE_OS_CI', '');
    const d = await import('@/lib/make-one/design');
    expect(d.FARBE.grund).toBe('#0A0A0B');
    expect(d.VISION.business).toEqual(AURORA.visionBusiness);
  });
  it('der Rückweg `klar` ist bit-gleich wie das frühere Bild', async () => {
    vi.stubEnv('MAKE_OS_CI', 'klar');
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
    expect(lies('app/layout.tsx')).toMatch(/const erscheinung = art === 'privat' \? \{\} : \{ \[CI_ATTRIBUT\]: ci \};/);
  });
  it('jedes Erscheinungsbild ist lesbar: Text, Leitfarbe und Zustand mit Kontrast auf Grund und Fläche (WCAG AA)', () => {
    for (const name of CI_NAMEN) {
      const s = ciSatzZu(name);
      if (!s) continue;
      const f = s.farbe;
      for (const grund of [f.grund, f.flaeche, f.flaecheHoch]) {
        expect(kontrast(f.ink, grund), `${name} ink`).toBeGreaterThan(12);
        expect(kontrast(f.inkDim, grund), `${name} inkDim`).toBeGreaterThan(6.5);
        expect(kontrast(f.inkLeise, grund), `${name} inkLeise auf ${grund}`).toBeGreaterThanOrEqual(4.5);
        expect(kontrast(f.aktiv, grund), `${name} aktiv`).toBeGreaterThanOrEqual(4.5);
        for (const z of [f.gut, f.achtung, f.kritisch]) expect(kontrast(z, grund), `${name} Zustand ${z}`).toBeGreaterThanOrEqual(4.5);
      }
      // Helle Sätze: Tinte als Halbton, Glas aus; dunkle: weiße Halbtöne.
      expect(s.hauchRgb).toBe(s.hell ? '21,23,28' : '255,255,255');
      if (s.hell) { expect(s.glasAn).toBe(false); expect(s.visionPrivat).toBeTruthy(); }
    }
  });
  it('ein helles Erscheinungsbild schaltet Halbtöne, Glas und die alte Farbliste mit um', async () => {
    vi.stubEnv('MAKE_OS_CI', 'papier');
    const d = await import('@/lib/make-one/design');
    const { hauch } = await import('@/lib/make-one/hauch');
    const { THEME } = await import('@/lib/make-one/os-data');
    expect(hauch(0.1)).toBe('rgba(21,23,28,0.1)');
    expect(d.GLAS.an).toBe(false);
    expect(d.RAND.haar).toBe(hauch(0.08));
    expect(THEME.void).toBe(d.FARBE.grund);
    expect(THEME.ink).toBe(d.FARBE.ink);
    expect(d.SCHRIFT.display).toMatch(/schrift-zuhause/);
  });
  it('der Rahmen setzt das Merkmal nur bei einer Wahl; die Regeln gelten nur mit dem Merkmal', () => {
    // Das Merkmal steht immer am <html> (auch `klar`); die gemeinsamen Regeln nehmen `klar` aus.
    expect(lies('app/globals.css')).toMatch(/:root\[data-make-ci\]:not\(\[data-make-ci="klar"\]\) body/);
    const css = lies('app/globals.css');
    // Jede Regel der Erscheinungsbilder hängt am Merkmal — nie eine Regel ohne.
    const anfang = css.indexOf('Erscheinungsbild der Instanz (19.12.'); const ende = css.indexOf('Vision Control (13.12., MANNI_PLAN.md');
    const zeilen = css.slice(anfang, ende).split('\n').filter(z => /^\s*[:.@a-z]/i.test(z) && z.includes('{') && !z.trim().startsWith('@media') && !z.trim().startsWith('--'));
    expect(zeilen.length).toBeGreaterThan(15);
    for (const z of zeilen) expect(z, z.slice(0, 80)).toMatch(/:root\[data-make-ci(="[a-z]+")?\]/);
    for (const name of CI_NAMEN) if (name !== 'klar') expect(css).toContain(`:root[data-make-ci="${name}"] {`);
    // Die umgestellten festen Farben behalten überall ihre alte Vorgabe.
    expect(css).toMatch(/rgba\(var\(--ci-hauch-rgb, 255,255,255\),/);
    expect(css).not.toMatch(/var\(--ci-(hauch|tinte)-rgb\)(?!,)\s*[,)]\s*\./);
  });
});
