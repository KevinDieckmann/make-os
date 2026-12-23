// Bild-Regeln der Brain-Ansichten (23.12.): Schärfe, ruhige Linien, Namen ohne Überlappung, Schilder in der Fläche, Antwort-Zeile.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  beschriftungenWaehlen, kantenRuhe, kuerzen, leinwandDichte, leinwandMass, schilderStapeln, SCHRIFT_MIN, VIELE_KNOTEN, wachstum, wachstumSatz,
  type NamenKandidat,
} from '@/components/os/kugel/bild-regeln';

const messen = (t: string) => t.length * 7;
const schneiden = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

describe('Schärfe', () => {
  it('bis 3 am Rechner, 2 am Handy und bei sehr großen Netzen, nie unter 1', () => {
    expect(leinwandDichte(3)).toBe(3);
    expect(leinwandDichte(4)).toBe(3);
    expect(leinwandDichte(3, { handy: true })).toBe(2);
    expect(leinwandDichte(3, { knoten: VIELE_KNOTEN + 1 })).toBe(2);
    expect(leinwandDichte(1.5)).toBe(1.5);
    expect(leinwandDichte(undefined)).toBe(1);
    expect(leinwandDichte(0.5)).toBe(1);
    expect(leinwandMass(800.4, 600, 2)).toEqual({ w: 1601, h: 1200 });
  });
  it('das Netz rechnet nicht mehr mit festem Deckel 2', () => {
    const q = readFileSync('components/os/kugel/BrainNetz.tsx', 'utf8');
    expect(q).not.toContain('Math.min(2, window.devicePixelRatio');
    expect(q).toContain('leinwandDichte(');
  });
});

describe('ruhige Linien', () => {
  it('ohne Auswahl leise, mit Auswahl fast weg — nur die des Gezeigten kräftig', () => {
    const ohne = kantenRuhe(500, false), mit = kantenRuhe(500, true);
    expect(mit.rest).toBeLessThan(ohne.rest);
    expect(mit.rest).toBeLessThan(0.05);
    expect(mit.aktiv).toBeGreaterThan(mit.rest * 10);
    expect(kantenRuhe(5000, false).rest).toBeLessThan(kantenRuhe(100, false).rest);
    expect(ohne.rest).toBeLessThanOrEqual(0.15);
  });
});

describe('Namen', () => {
  it('kürzt mit „…“, am Wortende wenn nah', () => {
    expect(kuerzen('Kurz', 10)).toBe('Kurz');
    expect(kuerzen('Preisstrategie für das neue Jahr', 20)).toBe('Preisstrategie für…');
    expect(kuerzen('Einwortohnelücke'.repeat(3), 10)).toHaveLength(10);
  });
  it('keine zwei Namen überlappen, alle in der Fläche, schwere zuerst, höchstens max', () => {
    // 60 Knoten dicht gedrängt in der Mitte.
    const k: NamenKandidat[] = Array.from({ length: 60 }, (_, i) => ({ i, x: 380 + (i % 6) * 9, y: 280 + Math.floor(i / 6) * 7, r: 4, gewicht: i, text: `Notiz Nummer ${i}` }));
    const s = beschriftungenWaehlen(k, { breite: 800, hoehe: 600, messen, max: 12 });
    expect(s.length).toBeGreaterThan(1);
    expect(s.length).toBeLessThanOrEqual(12);
    for (let a = 0; a < s.length; a++) {
      expect(s[a].x).toBeGreaterThanOrEqual(0); expect(s[a].x + s[a].w).toBeLessThanOrEqual(800);
      expect(s[a].y).toBeGreaterThanOrEqual(0); expect(s[a].y + s[a].h).toBeLessThanOrEqual(600);
      expect(s[a].h).toBeGreaterThanOrEqual(SCHRIFT_MIN);
      for (let b = a + 1; b < s.length; b++) expect(schneiden(s[a], s[b]), `${s[a].text} / ${s[b].text}`).toBe(false);
    }
    expect(s[0].i).toBe(59); // der schwerste zuerst
  });
  it('der Gezeigte bekommt seinen Namen immer — auch gegen schwerere', () => {
    const k: NamenKandidat[] = [
      { i: 1, x: 100, y: 100, r: 4, gewicht: 99, text: 'Schwer' },
      { i: 2, x: 104, y: 100, r: 4, gewicht: 1, text: 'Gezeigt', pflicht: true },
    ];
    const s = beschriftungenWaehlen(k, { breite: 400, hoehe: 300, messen });
    expect(s[0].i).toBe(2);
  });
  it('freie Rechtecke (Knöpfe, Karte) bleiben frei', () => {
    const k: NamenKandidat[] = [{ i: 1, x: 50, y: 30, r: 4, gewicht: 1, text: 'Unter der Suche' }, { i: 2, x: 300, y: 200, r: 4, gewicht: 1, text: 'Frei' }];
    const s = beschriftungenWaehlen(k, { breite: 400, hoehe: 300, messen, frei: [{ x: 0, y: 0, w: 200, h: 80 }] });
    expect(s.map(x => x.i)).toEqual([2]);
  });
});

describe('Schilder am Rand', () => {
  it('nie übereinander, immer in der Fläche — auch wenn alle unten liegen wollen', () => {
    const wunsch = Array.from({ length: 6 }, (_, i) => ({ key: `b${i}`, y: 590 - i }));
    const y = schilderStapeln(wunsch, { hoehe: 600, abstand: 30, oben: 72, unten: 24 });
    const werte = [...y.values()].sort((a, b) => a - b);
    for (let i = 1; i < werte.length; i++) expect(werte[i] - werte[i - 1]).toBeGreaterThanOrEqual(30 - 1e-9);
    expect(Math.max(...werte)).toBeLessThanOrEqual(576);
    expect(Math.min(...werte)).toBeGreaterThanOrEqual(72);
  });
  it('wer Platz hat, bleibt an seiner Stelle', () => {
    const y = schilderStapeln([{ key: 'a', y: 200 }, { key: 'b', y: 400 }], { hoehe: 600, abstand: 30 });
    expect(y.get('a')).toBe(200); expect(y.get('b')).toBe(400);
  });
});

describe('Antwort-Zeile', () => {
  const daten: Record<string, string | null> = { a: '2026-12-22', b: '2026-12-20', c: '2026-11-01', d: '2026-12-21', e: null };
  const gruppen = [
    { key: 'x', name: 'Markttraktion', ids: ['a', 'b', 'c'] },
    { key: 'y', name: 'Planung', ids: ['d', 'e'] },
    { key: 'z', name: 'Wissen', ids: ['c'] },
  ];
  it('die stärksten Bahnen der letzten sieben Tage zuerst, ohne Stillstand', () => {
    const w = wachstum(gruppen, id => daten[id], '2026-12-23');
    expect(w.map(x => [x.name, x.neu])).toEqual([['Markttraktion', 2], ['Planung', 1]]);
    expect(wachstumSatz(w)).toBe('Wächst: Markttraktion +2, Planung +1 (7 Tage)');
    expect(wachstumSatz([])).toBe('Diese Woche kam nichts Neues dazu.');
  });
});
