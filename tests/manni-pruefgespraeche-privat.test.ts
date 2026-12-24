// ─── Wächter: Prüfgespräche im Modus Privat — eigene Gesundheit (24.12.) — OHNE Modell ────────────────────────────────────────────
// Wie tests/manni-pruefgespraeche.test.ts, nur Modus Privat: die Werkzeug-Wahl bietet je Frage ein erwartetes Werkzeug an, jedes hat einen Vertrag
// mit der erwarteten Klasse, keine Frage bekommt im Modus Business ein Gesundheits-Werkzeug, keine Frage trägt einen Namen oder eine Beschwerde.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-pruef-privat-'));
Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-manni-pruef-privat', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus' });
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

import { PRUEF_GESPRAECHE, PRUEF_GESPRAECHE_PRIVAT, PRUEF_EBENEN } from '@/lib/manni/pruefung/gespraeche';
import type { WerkzeugVertrag } from '@/lib/werkzeuge/vertrag';

let vertraege: ReadonlyMap<string, WerkzeugVertrag>;
let W: typeof import('@/lib/manni/werkzeug-wahl');
let privat: Set<string>, business: Set<string>;

beforeAll(async () => {
  vertraege = (await import('@/lib/werkzeuge/register')).vertraege();
  W = await import('@/lib/manni/werkzeug-wahl');
  const V = await import('@/lib/werkzeuge/vertrag');
  const alle = [...vertraege.values()].filter(v => v.herkunft !== 'agent');
  privat = new Set(alle.filter(v => V.vertragPasstZurSicht(v, 'privat')).map(v => v.name));
  business = new Set(alle.filter(v => V.vertragPasstZurSicht(v, 'business')).map(v => v.name));
}, 60_000);
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const PERSONEN = new RegExp(`\\b(${['kev' + 'in', 'mal' + 'in', 'kema' + 'ris', 'dieck' + 'mann'].join('|')})\\b`, 'i');

describe('Prüfgespräche Privat', () => {
  it('4–20 Einträge (24.12.: WHOOP und Lebens-Überblick dazu), Kennungen eindeutig pg-privat-…, Sicht Privat, keine Doppel mit Business, nichts Persönliches', () => {
    expect(PRUEF_GESPRAECHE_PRIVAT.length).toBeGreaterThanOrEqual(4);
    expect(PRUEF_GESPRAECHE_PRIVAT.length).toBeLessThanOrEqual(20);
    const ids = PRUEF_GESPRAECHE_PRIVAT.map(g => g.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const g of PRUEF_GESPRAECHE_PRIVAT) {
      expect(g.id).toMatch(/^pg-privat-[a-z0-9-]+$/);
      expect(g.sicht).toBe('privat');
      expect(PRUEF_EBENEN).toContain(g.ebene);
      expect(PRUEF_GESPRAECHE.some(b => b.id === g.id)).toBe(false);
      expect(`${g.frage} ${(g.frueher ?? []).join(' ')}`).not.toMatch(PERSONEN);
      expect(g.frage).not.toMatch(/psoria|bandscheibe|cannabis|diagnose/i);
    }
  });

  it('Werkzeug-Wahl im Modus Privat bietet eines der erwarteten (und jedes aus erwartetAlle) an', () => {
    for (const g of PRUEF_GESPRAECHE_PRIVAT) {
      const namen = W.manniWerkzeugWahl({ text: g.frage, frueher: g.frueher ?? [], bezug: null, verfuegbar: privat, modus: 'privat' } as never).namen;
      expect(g.erwartet.some(w => namen.includes(w)), `${g.id}: ${namen.join(', ')}`).toBe(true);
      for (const w of g.erwartetAlle ?? []) expect(namen, `${g.id}: ${w}`).toContain(w);
      for (const w of g.nieAngeboten ?? []) expect(namen, `${g.id}: nie ${w}`).not.toContain(w);
    }
  });

  it('im Modus Business bekommt keine dieser Fragen ein Gesundheits-Werkzeug', () => {
    for (const g of PRUEF_GESPRAECHE_PRIVAT) {
      const namen = W.manniWerkzeugWahl({ text: g.frage, frueher: [], bezug: null, verfuegbar: business, modus: 'business' } as never).namen;
      for (const w of ['gesundheit_lage', 'routinen_lage']) expect(namen, `${g.id}: ${w}`).not.toContain(w);
    }
  });

  it('jedes erwartete Werkzeug hat einen Vertrag mit einer erwarteten Klasse', () => {
    for (const g of PRUEF_GESPRAECHE_PRIVAT) for (const w of g.erwartet) {
      const v = vertraege.get(w);
      expect(v, `${g.id}: ${w}`).toBeTruthy();
      expect(g.klassen, `${g.id}: ${w}`).toContain(v!.rechteklasse);
    }
  });
});
