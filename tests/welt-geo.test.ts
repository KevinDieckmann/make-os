// ─── Welt: die Rechnung der Erde (18.12.2026, Vision Control F3a) ───────────────────────────────────────────────
// Hält fest, worauf sich Bild, Orte und Lichtfäden verlassen: die flache Projektion (Blickmittelpunkt in der Mitte, Osten rechts,
// Norden oben, Rückseite verdeckt), die Drehmatrix des Shaders rechnet dasselbe wie `aufSchirm`, Bögen laufen über den Großkreis,
// die Kamerafahrt nimmt den kurzen Weg (auch über die Datumsgrenze) und hängt nicht von der Bildrate ab, die Bildstufe folgt dem Gerät.
import { describe, it, expect } from 'vitest';
import {
  aufSchirm, blickAuf, blickVoll, bogenHoehe, bogenHub, bogenStuecke, drehMatrix, einheit, fahrtRuht, fahrtSchritt, fahrtStart, grosskreis, kurzerWeg,
  lonNorm, projektion, stufeWaehlen, vonEinheit, winkel, BREITE_MAX, type Blick, type Koordinate,
} from '@/components/os/welt/geo';

const nah = (a: number, b: number, e = 1e-6) => Math.abs(a - b) < e;
const BERLIN: Koordinate = [52.52, 13.4], TOKIO: Koordinate = [35.68, 139.69], NEW_YORK: Koordinate = [40.71, -74.01];
const blick: Blick = { lon: 13.4, lat: 52.52, radius: 300, x: 800, y: 450 };

describe('Projektion (flache Kamera)', () => {
  const P = projektion(blick);
  it('der Blickmittelpunkt liegt genau in der Mitte der Kugel und zeigt zum Betrachter', () => {
    const m = aufSchirm(P, 52.52, 13.4);
    expect(nah(m.x, 800)).toBe(true); expect(nah(m.y, 450)).toBe(true); expect(nah(m.z, 1)).toBe(true); expect(m.vorne).toBe(true);
  });
  it('Osten liegt rechts, Norden oben', () => {
    expect(aufSchirm(P, 52.52, 23.4).x).toBeGreaterThan(800);
    expect(aufSchirm(P, 52.52, 3.4).x).toBeLessThan(800);
    expect(aufSchirm(P, 62.52, 13.4).y).toBeLessThan(450);
    expect(aufSchirm(P, 42.52, 13.4).y).toBeGreaterThan(450);
  });
  it('die Rückseite ist verdeckt; der Rand liegt auf dem Radius', () => {
    const hinten = aufSchirm(P, -52.52, 13.4 + 180);
    expect(hinten.vorne).toBe(false); expect(nah(hinten.z, -1)).toBe(true);
    const q = aufSchirm(projektion({ ...blick, lat: 0, lon: 0 }), 0, 90);
    expect(nah(q.x, 800 + 300)).toBe(true); expect(nah(q.y, 450)).toBe(true); expect(Math.abs(q.z)).toBeLessThan(1e-9);
  });
  it('ein angehobener Punkt hinter dem Horizont bleibt sichtbar, sobald er über den Rand ragt — auf der Oberfläche nicht', () => {
    const A = projektion({ ...blick, lat: 0, lon: 0 });
    expect(aufSchirm(A, 0, 100, 1).vorne).toBe(false);
    expect(aufSchirm(A, 0, 100, 1.3).vorne).toBe(true);
    expect(aufSchirm(A, 0, 175, 1.3).vorne).toBe(false);
  });
  it('die Drehmatrix des Shaders rechnet dasselbe wie aufSchirm (Bild und Orte deckungsgleich)', () => {
    const M = drehMatrix(P);
    for (const [lat, lon] of [BERLIN, TOKIO, NEW_YORK, [-33.87, 151.21], [0, 0], [89, -120]] as Koordinate[]) {
      const e = einheit(lat, lon), s = aufSchirm(P, lat, lon);
      const x = M[0] * e[0] + M[3] * e[1] + M[6] * e[2], y = M[1] * e[0] + M[4] * e[1] + M[7] * e[2], z = M[2] * e[0] + M[5] * e[1] + M[8] * e[2];
      expect(nah(800 + x * 300, s.x, 1e-3)).toBe(true); expect(nah(450 - y * 300, s.y, 1e-3)).toBe(true); expect(nah(z, s.z, 1e-5)).toBe(true);
    }
  });
  it('Blick wird gesäubert: Länge gewickelt, Breite gedeckelt, Deckkraft 0 … 1 (Vorgabe 1)', () => {
    const v = blickVoll({ lon: 190, lat: 99, radius: -5, x: 1, y: 2 });
    expect(v).toEqual({ lon: -170, lat: BREITE_MAX, radius: 0, x: 1, y: 2, alpha: 1 });
    expect(lonNorm(-180)).toBe(-180); expect(lonNorm(180)).toBe(-180); expect(lonNorm(540)).toBe(-180); expect(lonNorm(-190)).toBe(170);
  });
  it('blickAuf: der gewünschte Winkel füllt den Anteil der kurzen Seite, die Kugel steht in der Mitte', () => {
    const b = blickAuf([50, 12], { breite: 1600, hoehe: 900 }, 90, 0.9);
    expect(nah(b.radius, 405)).toBe(true); expect(b.x).toBe(800); expect(b.y).toBe(450);
    expect(blickAuf([50, 12], { breite: 1600, hoehe: 900 }, 30, 0.9).radius).toBeCloseTo(810, 6);
  });
});

describe('Großkreis', () => {
  it('Anfang und Ende stimmen; die Mitte ist von beiden gleich weit', () => {
    const a = grosskreis(BERLIN, TOKIO, 0), b = grosskreis(BERLIN, TOKIO, 1), m = grosskreis(BERLIN, TOKIO, 0.5);
    expect(nah(a[0], BERLIN[0], 1e-6) && nah(a[1], BERLIN[1], 1e-6)).toBe(true);
    expect(nah(b[0], TOKIO[0], 1e-6) && nah(b[1], TOKIO[1], 1e-6)).toBe(true);
    expect(nah(winkel(BERLIN, m), winkel(m, TOKIO), 1e-9)).toBe(true);
    expect(nah(winkel(BERLIN, m) * 2, winkel(BERLIN, TOKIO), 1e-9)).toBe(true);
  });
  it('der kürzeste Weg Berlin → Tokio führt weit nach Norden (nicht entlang der Breite)', () => {
    expect(grosskreis(BERLIN, TOKIO, 0.5)[0]).toBeGreaterThan(62);
  });
  it('Winkel: Viertel-Erdumfang am Äquator, symmetrisch, null zu sich selbst; Berlin–New York rund 6 400 km', () => {
    expect(nah(winkel([0, 0], [0, 90]), Math.PI / 2, 1e-12)).toBe(true);
    expect(nah(winkel(BERLIN, TOKIO), winkel(TOKIO, BERLIN), 1e-12)).toBe(true);
    expect(winkel(BERLIN, BERLIN)).toBeLessThan(1e-7);
    const km = winkel(BERLIN, NEW_YORK) * 6371;
    expect(km).toBeGreaterThan(6300); expect(km).toBeLessThan(6500);
  });
  it('über die Datumsgrenze: Tokio → San Francisco bleibt im Pazifik', () => {
    for (let i = 1; i < 10; i++) { const p = grosskreis(TOKIO, [37.77, -122.42], i / 10); expect(Math.abs(p[1])).toBeGreaterThan(120); }
  });
  it('gleiche und genau gegenüberliegende Orte brechen nicht', () => {
    expect(grosskreis(BERLIN, BERLIN, 0.3)).toEqual([BERLIN[0], BERLIN[1]]);
    const p = grosskreis([10, 20], [-10, -160], 0.5);
    expect(Number.isFinite(p[0]) && Number.isFinite(p[1])).toBe(true);
  });
  it('Einheitsvektor hin und zurück; Bögen heben in der Mitte ab und landen auf der Oberfläche', () => {
    const [lat, lon] = vonEinheit(einheit(-33.87, 151.21));
    expect(nah(lat, -33.87, 1e-9) && nah(lon, 151.21, 1e-9)).toBe(true);
    expect(bogenHoehe(0.2, 0)).toBeCloseTo(1, 12); expect(bogenHoehe(0.2, 1)).toBeCloseTo(1, 12); expect(bogenHoehe(0.2, 0.5)).toBeCloseTo(1.2, 12);
    expect(bogenHub(0.1)).toBeLessThan(bogenHub(2)); expect(bogenHub(Math.PI)).toBeLessThanOrEqual(0.25);
    expect(bogenStuecke(0.05)).toBeGreaterThanOrEqual(12); expect(bogenStuecke(Math.PI)).toBeLessThanOrEqual(96);
  });
});

describe('Kamerafahrt', () => {
  const start: Blick = { lon: 170, lat: 10, radius: 300, x: 800, y: 450, alpha: 1 };
  const ziel: Blick = { lon: -170, lat: 30, radius: 420, x: 900, y: 400, alpha: 0.6 };
  it('kurzerWeg: 170° → −170° sind 20° nach Osten, nicht 340° zurück', () => {
    expect(kurzerWeg(170, -170)).toBe(20); expect(kurzerWeg(-170, 170)).toBe(-20); expect(kurzerWeg(10, 50)).toBe(40); expect(Math.abs(kurzerWeg(0, 180))).toBe(180);
  });
  it('die Fahrt geht über die Datumsgrenze (nie über den Nullmeridian) und kommt an', () => {
    let f = fahrtStart(start);
    expect(fahrtRuht(f, start)).toBe(true); expect(fahrtRuht(f, ziel)).toBe(false);
    for (let i = 0; i < 60 * 6; i++) { f = fahrtSchritt(f, ziel, 1 / 60); expect(Math.abs(f.ist.lon)).toBeGreaterThanOrEqual(169.99); }
    expect(fahrtRuht(f, ziel)).toBe(true);
    expect(f.ist.lon).toBeCloseTo(-170, 2); expect(f.ist.lat).toBeCloseTo(30, 2); expect(f.ist.radius).toBeCloseTo(420, 1); expect(f.ist.x).toBeCloseTo(900, 1); expect(f.ist.alpha).toBeCloseTo(0.6, 3);
  });
  it('weich: fährt sanft an (kein Sprung im ersten Bild) und schießt nicht übers Ziel hinaus', () => {
    let f = fahrtStart(start);
    f = fahrtSchritt(f, ziel, 1 / 60);
    expect(f.ist.radius - 300).toBeGreaterThan(0); expect(f.ist.radius - 300).toBeLessThan(120 * 0.01);
    let hoch = 0;
    for (let i = 0; i < 600; i++) { f = fahrtSchritt(f, ziel, 1 / 60); hoch = Math.max(hoch, f.ist.radius); }
    expect(hoch).toBeLessThanOrEqual(420 + 1e-6);
  });
  it('unabhängig von der Bildrate: 60 Schritte zu 1/60 s = 30 Schritte zu 1/30 s', () => {
    let a = fahrtStart(start), b = fahrtStart(start);
    for (let i = 0; i < 60; i++) a = fahrtSchritt(a, ziel, 1 / 60);
    for (let i = 0; i < 30; i++) b = fahrtSchritt(b, ziel, 1 / 30);
    for (const g of ['lat', 'radius', 'x', 'y', 'alpha'] as const) expect(nah(a.ist[g], b.ist[g], 1e-6)).toBe(true);
    expect(nah(kurzerWeg(a.ist.lon, b.ist.lon), 0, 1e-6)).toBe(true);
  });
  it('umlenken mitten in der Fahrt: der Schwung bleibt, das neue Ziel wird erreicht', () => {
    let f = fahrtStart(start);
    for (let i = 0; i < 20; i++) f = fahrtSchritt(f, ziel, 1 / 60);
    expect(f.tempo.radius).toBeGreaterThan(0);
    for (let i = 0; i < 600; i++) f = fahrtSchritt(f, start, 1 / 60);
    expect(fahrtRuht(f, start)).toBe(true);
  });
});

describe('Bildstufe nach Gerät', () => {
  const gross = { maxTextur: 16384 };
  it('auto: so scharf wie nötig — kleine Kugel 2k, normale 4k, große Kugel auf dichtem Schirm 8k', () => {
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 250 })).toBe('2k');
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 600 })).toBe('4k');
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 470 * 2.4 })).toBe('8k');
  });
  it('Handy und wenig Speicher: höchstens 4k; die Grafikkarte deckelt immer', () => {
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 2000, handy: true })).toBe('4k');
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 2000, speicherGb: 4 })).toBe('4k');
    expect(stufeWaehlen('auto', { ...gross, radiusPx: 2000, speicherGb: 8 })).toBe('8k');
    expect(stufeWaehlen('auto', { maxTextur: 4096, radiusPx: 2000 })).toBe('4k');
    expect(stufeWaehlen('8k', { maxTextur: 4096, radiusPx: 10 })).toBe('4k');
    expect(stufeWaehlen('8k', { maxTextur: 1024, radiusPx: 10 })).toBe('2k');
  });
  it('eine feste Wahl gilt unabhängig von der Größe', () => {
    expect(stufeWaehlen('2k', { ...gross, radiusPx: 5000 })).toBe('2k');
    expect(stufeWaehlen('8k', { ...gross, radiusPx: 10, handy: true })).toBe('8k');
  });
});
