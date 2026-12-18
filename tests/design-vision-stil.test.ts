// ─── Vision-Stil für die ganze Software (18.12., Paket D1 — DESIGN_STANDARD.md › Vision-Stil) ─────────────────────────────────────
// Hält fest: die Formensprache sitzt in den Token (GLAS · STUFE · BEWEGUNG · AKZENT) und den Bausteinen, nicht in Seiten; die Stimmung kommt nur
// aus VISION und nur, wenn Vision Control an ist oder die Seite in der Bühne steht; der Akzent bleibt auf dem Glas lesbar (WCAG AA); die helle
// Zuhause-Instanz bleibt unberührt; „weniger Bewegung“ schaltet die Übergänge ab.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement as h } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
const el = (c: unknown, p: unknown, ...k: unknown[]) => (h as unknown as (...a: unknown[]) => ReturnType<typeof h>)(c, p, ...k);

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => undefined, replace: () => undefined }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/os' }));

import { AKZENT, BEWEGUNG, FARBE, GLAS, STIMMUNG_VARIABLEN, STUFE, TIEF, VISION, stimmungWerte, toenung } from '@/lib/make-one/design';
import { Karte, Kennzahl, Knopf, Leerzustand, Hinweis, EineZahl } from '@/components/os/ui';
import { stimmungFuer } from '@/components/os/ui/stimmung';

const wurzel = path.resolve(__dirname, '..');
const lies = (f: string) => readFileSync(path.join(wurzel, f), 'utf8');

/** Relative Leuchtdichte nach WCAG 2.1. */
function leucht(hex: string): number {
  const k = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2];
}
const kontrast = (a: string, b: string) => { const [x, y] = [leucht(a), leucht(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
/** rgba(r,g,b,a) über einem Grund (#RRGGBB) → #RRGGBB. */
function ueber(rgba: string, grund: string): string {
  const [r, g, b, a] = rgba.match(/[\d.]+/g)!.map(Number);
  const gr = [1, 3, 5].map(i => parseInt(grund.slice(i, i + 2), 16));
  return '#' + [r, g, b].map((c, i) => Math.round(c * a + gr[i] * (1 - a)).toString(16).padStart(2, '0')).join('');
}

describe('Token', () => {
  it('die Stimmung kommt nur aus VISION und kennt genau drei Variablen', () => {
    expect(Object.values(STIMMUNG_VARIABLEN)).toEqual(['--ui-akzent', '--ui-glas', '--ui-schein']);
    for (const m of ['business', 'privat'] as const) {
      expect(stimmungWerte(m)).toEqual({ '--ui-akzent': VISION[m].akzent, '--ui-glas': VISION[m].glas, '--ui-schein': VISION[m].licht[1] });
    }
  });
  it('AKZENT fällt ohne Stimmung auf unseren Akzent zurück; toenung kappt und arbeitet mit Variablen', () => {
    expect(AKZENT).toBe(`var(--ui-akzent, ${FARBE.aktiv})`);
    expect(toenung(AKZENT, 14)).toBe(`color-mix(in srgb, ${AKZENT} 14%, transparent)`);
    expect(toenung('#000000', 140)).toContain(' 100%');
  });
  it('Glas: feiner Rand, Lichtkante, Schein in der Stimmung; Halo nur ab 40 px dünn', () => {
    expect(GLAS.an).toBe(true);
    expect((GLAS.karte as { border?: string }).border).toContain(VISION.rand);
    expect(GLAS.karte.boxShadow).toContain('inset 0 1px 0');
    expect(GLAS.karte.boxShadow).toContain('--ui-akzent');
    expect(GLAS.karte.background).toContain('var(--ui-glas');
    expect(STUFE.halo.fontWeight).toBeLessThanOrEqual(300);
    expect(STUFE.halo.fontSize).toMatch(/^clamp\((4\d|[5-9]\d)px/);
    expect(STUFE.zahl.fontWeight).toBeGreaterThanOrEqual(600);
    expect(BEWEGUNG.stimmung).toBe('.9s');
  });
  it('Lesbarkeit (WCAG AA): der Akzent jeder Stimmung als Schrift auf ihrem Glas über dem Grund ≥ 4,5:1, Text ≥ 7:1', () => {
    for (const m of ['business', 'privat'] as const) {
      const flaeche = ueber(VISION[m].glas, FARBE.grund);
      expect(kontrast(VISION[m].akzent, flaeche), m).toBeGreaterThanOrEqual(4.5);
      expect(kontrast(FARBE.ink, flaeche), m).toBeGreaterThanOrEqual(7);
      expect(kontrast(FARBE.inkDim, flaeche), m).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe('Stimmung', () => {
  it('nur bei Vision Control an oder in der Bühne, nie in der Zuhause-Instanz', () => {
    expect(stimmungFuer(false, false, 'privat', false)).toBeNull();
    expect(stimmungFuer(true, false, 'privat', false)).toBe('privat');
    expect(stimmungFuer(false, true, 'business', false)).toBe('business');
    expect(stimmungFuer(true, true, 'privat', true)).toBeNull();
  });
  it('liest Werte nur aus den Token (keine Farb-Literale) und hängt außerhalb von NurMitRahmen', () => {
    const s = lies('components/os/ui/stimmung.tsx');
    expect(s).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|rgba?\(/);
    expect(s).toContain('stimmungWerte');
    const l = lies('app/os/layout.tsx');
    expect(l).toContain('<Stimmung />');
    expect(l.slice(l.indexOf('<Stimmung />'), l.indexOf('<Stimmung />') + 300)).toContain('<NurMitRahmen>');
  });
});

describe('Bausteine im Vision-Stil — gleiche Namen, gleiche Props', () => {
  it('Karte: gehoben und flach sind Glas; getönt bleibt TIEF', () => {
    const k = renderToStaticMarkup(el(Karte, null, 'x'));
    expect(k).toContain('ui-glas');
    expect(renderToStaticMarkup(el(Karte, { flach: true }, 'x'))).toContain('ui-karte-flach');
    const ton = renderToStaticMarkup(el(Karte, { ton: '#FF9F43' }, 'x'));
    expect(ton).toContain(TIEF.rand('#FF9F43'));
    expect(ton).not.toContain('ui-glas');
  });
  it('Knopf: ohne Farbe trägt die Hauptaktion die Stimmung (mit Schein), mit Farbe bleibt TIEF', () => {
    const k = renderToStaticMarkup(el(Knopf, { haupt: true }, 'Los'));
    expect(k).toContain('--ui-akzent');
    expect(k).toContain('ui-knopf-schein');
    expect(renderToStaticMarkup(el(Knopf, { farbe: '#FF9F43' }, 'Los'))).toContain(TIEF.knopf('#FF9F43').background);
    expect(renderToStaticMarkup(el(Knopf, { leise: true, haupt: true }, 'Nein'))).not.toContain('ui-knopf-schein');
  });
  it('Kennzahl, Hinweis, Leerzustand übernehmen Glas bzw. Stimmung', () => {
    expect(renderToStaticMarkup(h(Kennzahl, { wert: '3', label: 'offen' }))).toContain('ui-kennzahl');
    expect(renderToStaticMarkup(h(Hinweis, { art: 'achtung' }, 'Bitte prüfen'))).toContain('inset 0 1px 0');
    expect(renderToStaticMarkup(h(Leerzustand, { symbol: '·', titel: 'Noch nichts da' }))).toContain('--ui-akzent');
  });
  it('EineZahl: Wort, große Zahl, Trend in Worten; ohne Wert ein ruhiges „Noch kein Wert“ statt eines riesigen Strichs', () => {
    const z = renderToStaticMarkup(h(EineZahl, { wert: '42', wort: 'Offene Angebote', trend: { richtung: 'auf', text: '3 mehr als letzte Woche', bedeutung: 'gut' } }));
    expect(z).toContain('Offene Angebote');
    expect(z).toContain('ui-eine-zahl-wert');
    expect(z).toContain('3 mehr als letzte Woche');
    expect(renderToStaticMarkup(h(EineZahl, { wort: 'Pipeline' }))).toContain('Noch kein Wert');
    expect(renderToStaticMarkup(h(EineZahl, { wort: 'Schlaf', wert: '—' }))).toContain('Noch kein Wert');
  });
});

describe('CSS und Doku', () => {
  const css = lies('app/globals.css');
  it('Unschärfe nur mit Stimmung, Zuhause ausgenommen, „weniger Bewegung“ schaltet die Übergänge ab', () => {
    expect(css).toContain('html[data-ui-stimmung] .ui-karte.ui-glas');
    expect(css).toMatch(/:root:not\(\[data-make-instanz='privat'\]\) \.ui-karte\.ui-glas \{ transition/);
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{\s*\.ui-karte\.ui-glas, \.ui-knopf-schein, \.ui-kennzahl \{ transition: none !important; \}/);
  });
  it('DESIGN_STANDARD.md beschreibt den Vision-Stil', () => {
    const md = lies('DESIGN_STANDARD.md');
    expect(md).toContain('Vision-Stil (18.12.)');
    for (const t of ['GLAS', 'STUFE', 'AKZENT', 'EineZahl', 'Stimmung']) expect(md, t).toContain(t);
  });
});
