// Zuhause (28.11.): die Hülle der privaten Instanz — Räume, Gruß, „Der Abend“, Mehr. Und: die volle Instanz zeichnet ihren Rahmen wie bisher.
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  RAEUME, MEHR_EINTRAEGE, raumAus, aktiverRaum, gruss, grussAn, tageszeit, abendOrdnen, wocheVon, kuerzel, type AbendPunkt,
} from '../lib/make-one/zuhause-raeume';
import { PRIVAT_APP_LEISTE } from '../lib/make-one/spaces';

describe('Räume', () => {
  it('fünf Räume in fester Reihenfolge, alle auf /os (30.11.: „Reden“ neben „Wir“)', () => {
    expect(RAEUME.map(r => r.name)).toEqual(['Heute', 'Wir', 'Reden', 'Zuhause', 'Ich']);
    for (const r of RAEUME) expect(r.href.startsWith('/os')).toBe(true);
  });
  it('raumAus: Unbekanntes ist Heute', () => {
    expect(raumAus('wir')).toBe('wir');
    expect(raumAus('ich')).toBe('ich');
    expect(raumAus(null)).toBe('heute');
    expect(raumAus('<script>')).toBe('heute');
  });
  it('aktiverRaum: /os nach Parameter, Unterseiten nach Zugehörigkeit, sonst keiner', () => {
    expect(aktiverRaum('/os', 'zuhause')).toBe('zuhause');
    expect(aktiverRaum('/os', null)).toBe('heute');
    expect(aktiverRaum('/os/familie/chat', null)).toBe('wir');
    expect(aktiverRaum('/os/sport', null)).toBe('ich');
    expect(aktiverRaum('/os/finanzen', null)).toBeNull();
    expect(aktiverRaum('/os/familienzeit', null)).toBeNull();
  });
});

describe('Mehr — nichts wird unerreichbar', () => {
  it('jeder Punkt der privaten Leiste steckt in einem Raum oder hinter „Mehr“', () => {
    const mehr = new Set(MEHR_EINTRAEGE.map(e => e.href));
    const inRaum = (href: string) => {
      const pfad = href.split('?')[0];
      return pfad === '/os' || RAEUME.some(r => r.pfade.some(p => pfad === p || pfad.startsWith(`${p}/`)));
    };
    for (const e of PRIVAT_APP_LEISTE) expect(mehr.has(e.href) || inRaum(e.href), e.href).toBe(true);
    expect(mehr.has('/os/system')).toBe(true);
  });
  it('Beschriftungen gesetzt, keine doppelten Ziele', () => {
    expect(new Set(MEHR_EINTRAEGE.map(e => e.href)).size).toBe(MEHR_EINTRAEGE.length);
    for (const e of MEHR_EINTRAEGE) expect(e.label.trim().length).toBeGreaterThan(0);
  });
});

describe('Gruß aus den Konten', () => {
  it('Tageszeit', () => {
    expect(tageszeit(3)).toBe('Gute Nacht');
    expect(tageszeit(8)).toBe('Guten Morgen');
    expect(tageszeit(14)).toBe('Guten Tag');
    expect(tageszeit(20)).toBe('Guten Abend');
  });
  it('zwei → ihr zwei, eine → Name, keiner → nur Gruß', () => {
    expect(grussAn(['A', 'B'])).toBe('ihr zwei');
    expect(grussAn(['A'])).toBe('A');
    expect(grussAn(['A', 'B', 'C'])).toBe('ihr');
    expect(grussAn([' ', ''])).toBeNull();
    expect(gruss(20, ['A', 'B'])).toBe('Guten Abend, ihr zwei.');
    expect(gruss(9, [])).toBe('Guten Morgen.');
    expect(kuerzel(' lena ')).toBe('L');
  });
});

describe('Der Abend', () => {
  const p = (x: Partial<AbendPunkt> & { id: string }): AbendPunkt => ({ titel: x.id, uhr: null, art: 'aufgabe', ...x });
  it('mit Uhrzeit nach Zeit, dann Rituale vor Aufgaben, Erledigtes ans Ende, höchstens max', () => {
    const aus = abendOrdnen([
      p({ id: 'a', art: 'aufgabe' }),
      p({ id: 'r', art: 'ritual' }),
      p({ id: 't2', art: 'termin', uhr: '20:00' }),
      p({ id: 't1', art: 'termin', uhr: '18:30' }),
      p({ id: 'x', art: 'ritual', erledigt: true }),
    ]);
    expect(aus.map(x => x.id)).toEqual(['t1', 't2', 'r', 'a', 'x']);
    expect(abendOrdnen(Array.from({ length: 12 }, (_, i) => p({ id: `p${i}` })), 8)).toHaveLength(8);
  });
  it('Woche Montag bis Sonntag', () => {
    const w = wocheVon('2026-11-28'); // Samstag
    expect(w[0]).toEqual({ tag: '2026-11-23', kurz: 'Mo' });
    expect(w[6]).toEqual({ tag: '2026-11-29', kurz: 'So' });
  });
});

describe('Hülle nur in der privaten Instanz — voll bleibt, wie sie war', () => {
  const layout = readFileSync(join(__dirname, '../app/os/layout.tsx'), 'utf8');
  it('das Layout zeichnet außerhalb von „privat“ Leiste, Kopf und <main> wie bisher', () => {
    expect(layout).toMatch(/const zuhause = instanzArt\(\) === 'privat'/);
    const sonst = layout.slice(layout.indexOf(') : (<>'));
    expect(sonst).toContain('<Leiste />');
    expect(sonst).toContain('<Kopf />');
    expect(sonst).toContain("<main style={{ flex: 1, minWidth: 0, overflowY: 'auto', overflowX: 'hidden' }}>");
  });
  it('die Zuhause-Klassen greifen nur unter data-make-instanz="privat" bzw. gibt es nur in der Hülle', () => {
    const css = readFileSync(join(__dirname, '../app/globals.css'), 'utf8');
    for (const z of css.split('\n').filter(l => /zoe-fab|os-mitarbeit|--os-ablage:/.test(l) && /Zuhause|privat/.test(l))) expect(z).toContain('data-make-instanz="privat"');
  });
  it('kein Personenname, keine Gesundheitsangabe in den neuen Dateien', () => {
    const dateien = [
      ...readdirSync(join(__dirname, '../components/privat'), { recursive: true }).map(String).filter(f => f.endsWith('.tsx')).map(f => join(__dirname, '../components/privat', f)),
      join(__dirname, '../lib/make-one/zuhause-raeume.ts'), join(__dirname, '../lib/make-one/zuhause.ts'),
    ];
    for (const f of dateien) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).not.toMatch(/\b(kevin|malin)\b/i);
      expect(t, f).not.toMatch(/psoriasis|bandscheibe|cannabis/i);
      expect(t, f).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    }
  });
});
