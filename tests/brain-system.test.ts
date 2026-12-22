// Brain als Sonnensystem (22.12.): Bahnen, „gerade aktiv“, Layout — rein, mit erfundenen Punkten.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { aktivePunkte, bahnenBilden, BAHN_AUSSEN, BAHN_INNEN, ORDNER_BAHNEN_MAX, vorWann } from '@/lib/brain/system';
import { systemLayout } from '@/components/os/kugel/system-layout';
import type { BrainPunkt } from '@/lib/brain/kugel';

const p = (id: string, art: BrainPunkt['art'], bereich: BrainPunkt['bereich'], datum: string | null, extra: Partial<BrainPunkt> = {}): BrainPunkt =>
  ({ id: `${art}:${id}`, art, bereich, titel: `Titel ${id}`, datum, links: [], ...extra });

const PUNKTE: BrainPunkt[] = [
  p('k1', 'kontakt', 'markttraktion', '2026-12-20', { links: ['firma:f1'] }),
  p('f1', 'firma', 'markttraktion', '2026-12-01'),
  p('a1', 'aufgabe', 'planung', '2026-12-21'),
  p('t1', 'termin', 'kalender', '2026-12-22'),
  p('g1', 'gesellschaft', 'unternehmen', null),
  ...Array.from({ length: 9 }, (_, i) => p(`n${i}`, 'notiz', 'wissen', '2026-11-01', { gruppe: `Ordner ${i % 8}` })),
];

describe('Bahnen', () => {
  it('nach Bereich: innen das Schnelle, außen das Wissen, Radien gleichmäßig', () => {
    const b = bahnenBilden(PUNKTE, 'bereich');
    expect(b.map(x => x.key)).toEqual(['bereich:kalender', 'bereich:planung', 'bereich:markttraktion', 'bereich:unternehmen', 'bereich:wissen']);
    expect(b[0].radius).toBeCloseTo(BAHN_INNEN);
    expect(b[4].radius).toBeCloseTo(BAHN_AUSSEN);
    expect(b[2].ids).toEqual(['kontakt:k1', 'firma:f1']); // neueste zuerst
  });
  it('nach Ordner: höchstens ORDNER_BAHNEN_MAX Ordner, der Rest auf „Weitere Notizen“ — nichts fällt weg', () => {
    const b = bahnenBilden(PUNKTE, 'ordner');
    const ordner = b.filter(x => x.key.startsWith('ordner:') && x.key !== 'ordner:*');
    expect(ordner.length).toBeLessThanOrEqual(ORDNER_BAHNEN_MAX);
    expect(b.some(x => x.key === 'ordner:*')).toBe(true);
    expect(b.reduce((n, x) => n + x.ids.length, 0)).toBe(PUNKTE.length);
  });
  it('leer → keine Bahn', () => { expect(bahnenBilden([], 'bereich')).toEqual([]); });
});

describe('gerade aktiv', () => {
  const ids = new Set(PUNKTE.map(x => x.id));
  it('nur Punkte, die der Betrachter bekommt, neueste zuerst, je Punkt einmal', () => {
    const a = aktivePunkte([
      { art: 'neue-mail', am: '2026-12-22T08:00:00.000Z', bezug: { kontaktId: 'k1' } },
      { art: 'deal-stufe', am: '2026-12-22T09:00:00.000Z', bezug: { firmaId: 'f1', dealId: 'unbekannt' } },
      { art: 'neue-mail', am: '2026-12-22T07:00:00.000Z', bezug: { kontaktId: 'k1' } },
      { art: 'neue-mail', am: '2026-12-22T10:00:00.000Z', bezug: { kontaktId: 'fremd' } },
    ], ids);
    expect(a).toEqual([
      { id: 'firma:f1', ereignis: 'deal-stufe', am: '2026-12-22T09:00:00.000Z' },
      { id: 'kontakt:k1', ereignis: 'neue-mail', am: '2026-12-22T08:00:00.000Z' },
    ]);
  });
  it('vorWann', () => {
    const j = Date.parse('2026-12-22T12:00:00Z');
    expect(vorWann('2026-12-22T11:48:00Z', j)).toBe('vor 12 Min.');
    expect(vorWann('2026-12-22T09:00:00Z', j)).toBe('vor 3 Std.');
    expect(vorWann('2026-12-21T09:00:00Z', j)).toBe('gestern');
  });
});

describe('Layout', () => {
  it('jeder Punkt genau einmal zeigbar, flach auf seiner Bahn, deterministisch', () => {
    const b = bahnenBilden(PUNKTE, 'bereich');
    const l = systemLayout(PUNKTE, b, '2026-12-22', { staub: 200, band: 300, sterne: 50 });
    expect(l.ids.length).toBe(PUNKTE.length);
    expect(l.daten.pickbar).toBe(PUNKTE.length);
    for (const bahn of b) for (const id of bahn.ids) {
      const i = l.index.get(id)!;
      const [x, y, z] = [l.daten.pos[i * 3], l.daten.pos[i * 3 + 1], l.daten.pos[i * 3 + 2]];
      expect(Math.abs(Math.hypot(x, z) - bahn.radius)).toBeLessThan(0.05);
      expect(Math.abs(y)).toBeLessThan(0.05);
    }
    const l2 = systemLayout(PUNKTE, b, '2026-12-22', { staub: 200, band: 300, sterne: 50 });
    expect(Array.from(l2.daten.pos)).toEqual(Array.from(l.daten.pos));
  });
});

describe('Route und Ansicht', () => {
  it('die Route gibt „gerade aktiv“ nur als Schnittmenge mit den gelieferten Punkten heraus', () => {
    const s = readFileSync('app/api/brain/punkte/route.ts', 'utf8');
    expect(s).toMatch(/aktivePunkte\(ereignisse, new Set\(k\.punkte\.map/);
    expect(s).toMatch(/ereignisseFuer\(/);
  });
  it('Netz und Kugel bleiben, System kommt dazu', () => {
    const s = readFileSync('components/os/manni/VisionBrain.tsx', 'utf8');
    for (const d of ['netz', 'kugel', 'system']) expect(s).toContain(`'${d}'`);
    expect(s).toContain('<BrainNetz');
    expect(s).toContain('<BrainKugel');
    expect(s).toContain('<BrainSystem');
  });
});
