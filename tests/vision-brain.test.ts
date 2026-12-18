// Wächter: Brain in Vision Control (18.12.) — Knopf „Brain“ neben Privat · Business ist KEIN dritter Modus, sondern eine Ansicht im
// gewählten Modus; das Netz (wie Obsidians Graph) rechnet rein in lib/brain/netz.ts und trägt tausende Knoten.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { netzGraph, netzStart, netzSchritt, netzFertig, netzSuche, netzRahmen, gruppeVon, NETZ_RUHE } from '@/lib/brain/netz';
import { huellenLage, istBrainAnsicht, VISION_ANSICHT_BRAIN } from '@/lib/manni/huelle';
import { modusAus } from '@/lib/manni/modus';
import { WEG } from '@/lib/wege';
import type { BrainPunkt } from '@/lib/brain/kugel';

const p = (id: string, links: string[] = [], x: Partial<BrainPunkt> = {}): BrainPunkt =>
  ({ id, art: id.startsWith('notiz:') ? 'notiz' : 'aufgabe', bereich: id.startsWith('notiz:') ? 'wissen' : 'planung', titel: id.split(':')[1], datum: null, links, ...x });

describe('Ansicht Brain ist kein Modus', () => {
  it('Weg, Lage der Hülle und Modus', () => {
    expect(WEG.manniBrain('privat')).toBe('/os/manni?space=privat&ansicht=brain');
    expect(WEG.manniBrain()).toBe('/os/manni?space=business&ansicht=brain');
    expect(istBrainAnsicht(VISION_ANSICHT_BRAIN)).toBe(true); expect(istBrainAnsicht(null)).toBe(false);
    // Im Brain ist die Bühne offen (Manni im Gespräch links), sonst wie bisher.
    expect(huellenLage('/os/manni', 0, 'brain')).toBe('offen');
    expect(huellenLage('/os/manni', 0, null)).toBe('ruhe');
    // „brain“ ist nie ein Modus.
    expect(modusAus('brain' as never)).not.toBe('brain');
  });
  it('der Schalter hat genau zwei Modi, Brain ist ein eigener Knopf ohne `setzen`; Manni wechselt nie', () => {
    const q = readFileSync('components/os/manni/VisionModusSchalter.tsx', 'utf8');
    expect(q).toMatch(/const MODI[^\n]*\[\{ id: 'business'[^\n]*\{ id: 'privat'[^\n]*\];/);
    expect(q).not.toMatch(/id: 'brain'/);
    const brainTeil = q.slice(q.indexOf('const brainUmschalten'), q.indexOf('const akzent'));
    expect(brainTeil).not.toContain('setzen(');
    expect(brainTeil).toContain('WEG.manniBrain(jetzt)');
    expect(q).toContain('erklaerung="manni.brain"');
  });
  it('die Ansicht liest nur die gefilterte Route mit dem Modus und öffnet über die Bühne', () => {
    const q = readFileSync('components/os/manni/VisionBrain.tsx', 'utf8');
    expect(q).toContain('/api/brain/punkte?space=${modus}');
    expect(q).toContain('buehneOeffnen(');
    expect(q).not.toMatch(/#[0-9A-Fa-f]{6}\b/); // keine Farb-Literale
    const n = readFileSync('components/os/kugel/BrainNetz.tsx', 'utf8');
    expect(n).not.toMatch(/['"`]#[0-9A-Fa-f]{3,8}['"`]|rgba?\(/);
    expect(n).not.toMatch(/fetch\(/); // das Netz lädt nichts selbst
    expect(n).toContain('useRuhig');
  });
});

describe('Netz (rein)', () => {
  it('Kanten entdoppelt und ungerichtet, nur zwischen Gelieferten; Grad und Nachbarn', () => {
    const g = netzGraph([p('notiz:a', ['notiz:b', 'notiz:c', 'notiz:weg']), p('notiz:b', ['notiz:a']), p('notiz:c')]);
    expect(g.kanten).toHaveLength(2);
    expect(g.knoten.find(k => k.id === 'notiz:a')!.grad).toBe(2);
    expect(g.nachbarn[g.index.get('notiz:c')!]).toEqual([g.index.get('notiz:a')]);
  });
  it('Gruppen nach Ordner-Bereich bzw. Bereich; Stichworte nur auf Wunsch als eigene Knoten', () => {
    const punkte = [p('notiz:a', [], { gruppe: 'Wissen', tags: ['Idee', 'idee2'] }), p('notiz:b', [], { tags: ['idee'] }), p('aufgabe:t')];
    expect(gruppeVon(punkte[0])).toBe('notiz:Wissen'); expect(gruppeVon(punkte[1])).toBe('notiz:Sonstiges'); expect(gruppeVon(punkte[2])).toBe('planung');
    expect(netzGraph(punkte).knoten.some(k => k.art === 'tag')).toBe(false);
    const mit = netzGraph(punkte, { tags: true });
    const tags = mit.knoten.filter(k => k.art === 'tag');
    expect(tags.map(t => t.id).sort()).toEqual(['tag:idee', 'tag:idee2']); // „Idee“ und „idee“ sind ein Stichwort
    expect(tags.find(t => t.id === 'tag:idee')!.grad).toBe(2);
  });
  it('Layout: deterministisch, kommt zur Ruhe, verbundene Knoten liegen näher als fremde; festgehaltene bleiben stehen', () => {
    const punkte = [p('notiz:a', ['notiz:b']), p('notiz:b'), ...Array.from({ length: 30 }, (_, i) => p(`aufgabe:x${i}`))];
    const g = netzGraph(punkte);
    const l1 = netzStart(g), l2 = netzStart(g);
    expect(Array.from(l1.x)).toEqual(Array.from(l2.x));
    const a = g.index.get('notiz:a')!, b = g.index.get('notiz:b')!;
    l1.fest[a] = 1; const ax = l1.x[a];
    const schritte = netzFertig(g, l1);
    expect(l1.alpha).toBeLessThanOrEqual(NETZ_RUHE); expect(schritte).toBeLessThan(400);
    expect(l1.x[a]).toBe(ax);
    const d = (i: number, j: number) => Math.hypot(l1.x[i] - l1.x[j], l1.y[i] - l1.y[j]);
    const fremde = g.knoten.map((_, i) => i).filter(i => i !== a && i !== b);
    const mittel = fremde.reduce((s, i) => s + d(a, i), 0) / fremde.length;
    expect(d(a, b)).toBeLessThan(mittel);
    for (const v of [...l1.x, ...l1.y]) expect(Number.isFinite(v)).toBe(true);
  });
  it('trägt viele Knoten: 6.000 Knoten mit 12.000 Kanten — ein Schritt bleibt schnell', () => {
    const n = 6000;
    const punkte = Array.from({ length: n }, (_, i) => p(`notiz:n${i}`, [`notiz:n${(i * 7 + 1) % n}`, `notiz:n${(i * 13 + 5) % n}`], { gruppe: ['Wissen', 'Lage', 'Business'][i % 3] }));
    const g = netzGraph(punkte);
    const l = netzStart(g);
    const t0 = performance.now();
    for (let i = 0; i < 5; i++) netzSchritt(g, l);
    expect((performance.now() - t0) / 5).toBeLessThan(250);
    const r = netzRahmen(l);
    expect(Number.isFinite(r.maxX - r.minX)).toBe(true);
  });
  it('Suche: alle Wörter im Titel, ohne Groß/Klein, gedeckelt', () => {
    const g = netzGraph([p('notiz:Preis Strategie'), p('notiz:Strategie'), p('notiz:Preisliste')]);
    expect(netzSuche(g, 'strategie preis').map(i => g.knoten[i].titel)).toEqual(['Preis Strategie']);
    expect(netzSuche(g, '')).toEqual([]);
    expect(netzSuche(g, 'e', 2)).toHaveLength(2);
  });
});
