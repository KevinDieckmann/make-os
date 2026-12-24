// ─── Wirkungs-Liste und Jahres-Raster (24.12.) — Wächter ──────────────────────────────────────────────────────────────────────────
// Erfundene Konten, eigener Datenordner, kein Netz. Geprüft:
//   · feste Schwellen (deutlich höher · höher · kaum · niedriger · deutlich niedriger), Mindestzahl 5 Ja / 5 Nein, Recovery des NÄCHSTEN Morgens;
//   · nie ein Rat in den Texten (Bild, Satz, Werkzeug-Antwort), der feste Satz „Zusammenhang, keine Ursache …“ steht immer da;
//   · gesundheit_lage teil „wirkung“/„jahr“ nur Modus Privat, nur mit Einwilligung (b), nur die eigenen Daten;
//   · Jahres-Raster: 364 Felder ab einem Montag, Pausen nie rot/gelb, keine Serie.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-wirkung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-wirkung', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { wirkungListe, wirkungKlasse, wirkungZeileSatz, jahrDaten, jahrVon, jahrStufe, tagPlus, WIRKUNG, WIRKUNG_SATZ, JAHR, type Verhalten } from '@/lib/gesundheit/wirkung';
import { wirkungBild, jahrBild, wirkungTeile, jahrTeile, gesundheitBildAus, type WirkungBild, type JahrBild } from '@/lib/manni/antwort-bild-gesundheit';
import { antwortBildAus, bildSatz, bildTitel, BILD_RANG } from '@/lib/manni/antwort-bild';
import { GESUNDHEIT_WERKZEUGE, GESUNDHEIT_OHNE_EINWILLIGUNG, GESUNDHEIT_TEILE } from '@/lib/manni/gesundheit-werkzeuge';
import { GesundheitBildInhalt } from '@/components/os/manni/AntwortBildGesundheit';
import { kontenSaeen } from './fixtures/agenten-kern';

const RAT = /solltest|sollten|empfehl|rate dir|rat:|mehr davon|lieber/i;
type Kontext = Parameters<typeof GESUNDHEIT_WERKZEUGE['gesundheit_lage']['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;
const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;
const text = (r: unknown) => (typeof r === 'string' ? r : String((r as { meldung?: string; text?: string }).meldung ?? (r as { text?: string }).text ?? JSON.stringify(r)));
const bildVon = (r: unknown) => (r as { daten?: { bild?: unknown } }).daten?.bild;
/** Werkzeug-Antwort ohne den festen Kopf (der das Verbot selbst nennt) — der Rest darf nie raten. */
const ohneKopf = (t: string) => t.split('\n').slice(2).join('\n');

describe('Schwellen und Mindestzahl (rein)', () => {
  it('feste Schwellen in Prozentpunkten', () => {
    expect(wirkungKlasse(8)).toBe('deutlich-hoeher');
    expect(wirkungKlasse(7.9)).toBe('hoeher');
    expect(wirkungKlasse(3)).toBe('hoeher');
    expect(wirkungKlasse(2.9)).toBe('kaum');
    expect(wirkungKlasse(0)).toBe('kaum');
    expect(wirkungKlasse(-2.9)).toBe('kaum');
    expect(wirkungKlasse(-3)).toBe('niedriger');
    expect(wirkungKlasse(-8)).toBe('deutlich-niedriger');
    expect(wirkungKlasse(-20)).toBe('deutlich-niedriger');
  });

  const heute = '2026-06-30';
  const tage = Array.from({ length: WIRKUNG.tage }, (_, i) => tagPlus(heute, -1 - i));

  it('Recovery des NÄCHSTEN Morgens; Ja gegen Nein; n wird gezählt', () => {
    // Ja an geraden Tagen; am Morgen nach einem Ja-Tag 70 %, sonst 55 %.
    const ja = tage.filter((_, i) => i % 2 === 0), nein = tage.filter((_, i) => i % 2 === 1);
    const recovery: Record<string, number> = {};
    for (const d of ja) recovery[tagPlus(d, 1)] = 70;
    for (const d of nein) recovery[tagPlus(d, 1)] = 55;
    const l = wirkungListe(heute, recovery, [{ art: 'reha', schluessel: 'reha', wort: 'Reha-Übungen', ja, nein }]);
    expect(l.zeilen).toHaveLength(1);
    const z = l.zeilen[0];
    expect(z).toMatchObject({ ja: ja.length, nein: nein.length, mittelJa: 70, mittelNein: 55, diff: 15, klasse: 'deutlich-hoeher' });
    expect(wirkungZeileSatz(z)).not.toMatch(RAT);
  });

  it('erst ab 5 Ja- und 5 Nein-Tagen (mit Recovery am Folgetag) — sonst nur gezählt', () => {
    const recovery = Object.fromEntries(tage.map(d => [tagPlus(d, 1), 60]));
    const vier: Verhalten = { art: 'training', schluessel: 'training', wort: 'Training', ja: tage.slice(0, 4), nein: tage.slice(10, 40) };
    const fuenf: Verhalten = { art: 'training', schluessel: 't2', wort: 'Training', ja: tage.slice(0, 5), nein: tage.slice(10, 15) };
    const ohneRec: Verhalten = { art: 'training', schluessel: 't3', wort: 'Training', ja: tage.slice(0, 10), nein: tage.slice(10, 20) };
    const l = wirkungListe(heute, { ...recovery, ...Object.fromEntries(tage.slice(0, 10).map(d => [tagPlus(d, 1), undefined])) }, [vier, fuenf, ohneRec]);
    // `fuenf` verliert ebenfalls Ja-Tage ohne Recovery → nur gezählt; `ohneRec` ebenso.
    expect(l.zeilen).toHaveLength(0);
    expect(l.zuWenig).toBe(3);
    const l2 = wirkungListe(heute, recovery, [vier, fuenf]);
    expect(l2.zeilen.map(z => z.schluessel)).toEqual(['t2']);
    expect(l2.zeilen[0]).toMatchObject({ ja: 5, nein: 5, klasse: 'kaum' });
    expect(l2.zuWenig).toBe(1);
  });

  it('nur das Fenster der letzten 90 Tage bis gestern zählt', () => {
    const alt = Array.from({ length: 20 }, (_, i) => tagPlus(heute, -200 - i));
    const l = wirkungListe(heute, Object.fromEntries(alt.map(d => [tagPlus(d, 1), 80])), [{ art: 'training', schluessel: 'x', wort: 'Training', ja: alt.slice(0, 10), nein: alt.slice(10) }]);
    expect(l.zeilen).toHaveLength(0);
    expect(l.zuWenig).toBe(1);
  });
});

describe('Bilder (rein)', () => {
  const heute = '2026-06-30';
  const tage = Array.from({ length: WIRKUNG.tage }, (_, i) => tagPlus(heute, -1 - i));
  const recovery: Record<string, number> = Object.fromEntries(tage.map((d, i) => [tagPlus(d, 1), i % 2 ? 50 : 62]));
  const l = wirkungListe(heute, recovery, [
    { art: 'routine', schluessel: 'r-geheim', wort: 'Ein privater Routinen-Name', ja: tage.filter((_, i) => i % 2 === 0), nein: tage.filter((_, i) => i % 2 === 1) },
    { art: 'erholung', schluessel: 'spaziergang', wort: 'Spaziergang', ja: tage.filter((_, i) => i % 2 === 1), nein: tage.filter((_, i) => i % 2 === 0) },
  ]);

  it('Wirkung: keine Namen, keine Kennungen; Routinen heißen „Routine 1“; kein Rat; fester Satz', () => {
    const b = wirkungBild(l)!;
    expect(b).toBeTruthy();
    const roh = JSON.stringify(b);
    expect(roh).not.toContain('r-geheim');
    expect(roh).not.toContain('privater');
    const t = wirkungTeile(b);
    expect(t.zeilen.map(z => z.wort)).toEqual(['Routine 1', 'Spaziergang']);
    expect(t.zeilen.map(z => z.klasseWort)).toEqual(['deutlich höher', 'deutlich niedriger']);
    expect(t.zeilen.every(z => z.ton !== 'kritisch')).toBe(true);
    expect(t.hinweis).toContain(WIRKUNG_SATZ);
    for (const s of [t.satz, t.hinweis, bildSatz(b), bildTitel(b)]) expect(s).not.toMatch(RAT);
    expect(antwortBildAus(b)).toEqual(b);
    expect(BILD_RANG.wirkung).toBeGreaterThan(BILD_RANG['reha-woche']);
  });

  it('Wirkung leer: der feste Satz steht im Satz der Karte', () => {
    const b = wirkungBild(wirkungListe(heute, {}, []))!;
    expect(wirkungTeile(b).leer).toBe(true);
    expect(bildSatz(b)).toContain(WIRKUNG_SATZ);
    expect(bildSatz(b)).not.toMatch(RAT);
  });

  it('Prüfstelle: unter 5/5 Tagen, unbekannte Art, Routine ohne Nummer → kein Bild', () => {
    const b = wirkungBild(l)!;
    expect(gesundheitBildAus({ ...b, zeilen: [{ ...b.zeilen[0], ja: 4 }] })).toBeNull();
    expect(gesundheitBildAus({ ...b, zeilen: [{ ...b.zeilen[0], art: 'name' }] })).toBeNull();
    expect(gesundheitBildAus({ ...b, zeilen: [{ ...b.zeilen[0], nr: 0 }] })).toBeNull();
    expect(gesundheitBildAus({ ...b, zeilen: [{ ...b.zeilen[1], erholung: 'Freitext' }] })).toBeNull();
  });

  it('Jahres-Raster: 364 Felder ab einem Montag, letzte Spalte = laufende Woche, Zukunft leer', () => {
    const j = jahrDaten(heute, { [heute]: 2, [tagPlus(heute, -1)]: 9 }, { [heute]: 70 });
    expect(j.einheiten).toHaveLength(JAHR.zellen);
    expect(j.recovery).toHaveLength(364);
    expect(new Date(`${j.von}T12:00:00Z`).getUTCDay()).toBe(1);
    expect(jahrVon(heute) <= tagPlus(heute, -357)).toBe(true);
    const b = jahrBild(j)!;
    expect(b).toBeTruthy();
    const t = jahrTeile(b, 'einheiten');
    expect(t.wochen).toHaveLength(52);
    expect(t.wochen.flatMap(w => w.zellen)).toHaveLength(364);
    const letzte = t.wochen[51].zellen;
    expect(letzte.some(z => z.heute)).toBe(true);
    expect(letzte.filter(z => z.tag > heute).every(z => z.zukunft && z.stufe === 0)).toBe(true);
    expect(t.wochen.flatMap(w => w.zellen).find(z => z.tag === tagPlus(heute, -1))!.stufe).toBe(4);
    expect(antwortBildAus(b)).toEqual(b);
  });

  it('Pausen nie rot, kein Druck, keine Serie', () => {
    const b = jahrBild(jahrDaten(heute, {}, {}))!;
    for (const sicht of ['einheiten', 'recovery'] as const) {
      const t = jahrTeile(b, sicht);
      const z = t.wochen.flatMap(w => w.zellen);
      expect(z.every(x => x.ton === 'neutral' || x.ton === 'gut')).toBe(true);
      expect(z.every(x => x.stufe === 0)).toBe(true);
      expect(t.satz).not.toMatch(/serie|streak|verpasst|nachgelassen/i);
      expect(t.satz).not.toMatch(RAT);
    }
    expect(jahrStufe('einheiten', 0)).toBe(0);
    expect(jahrStufe('recovery', 5)).toBe(1);
    expect(z0(b)).toContain('Pause');
  });
  const z0 = (b: JahrBild) => jahrTeile(b, 'einheiten').wochen[0].zellen[0].text;

  it('Prüfstelle Jahr: falsche Länge, kein Montag, Wert zu groß → kein Bild', () => {
    const b = jahrBild(jahrDaten(heute, {}, {}))!;
    expect(gesundheitBildAus({ ...b, einheiten: b.einheiten.slice(1) })).toBeNull();
    expect(gesundheitBildAus({ ...b, von: tagPlus(b.von, 1) })).toBeNull();
    expect(gesundheitBildAus({ ...b, recovery: [101, ...b.recovery.slice(1)] })).toBeNull();
  });

  it('Zeichner zeichnen ohne Fehler und ohne Rot', () => {
    const w = renderToStaticMarkup(createElement(GesundheitBildInhalt, { b: wirkungBild(l) as WirkungBild }));
    expect(w).toContain('Routine 1');
    expect(w).toContain(WIRKUNG_SATZ);
    const j = renderToStaticMarkup(createElement(GesundheitBildInhalt, { b: jahrBild(jahrDaten(heute, { [heute]: 1 }, {})) as JahrBild }));
    expect(j).toContain('Übungen &amp; Training');
    expect(j).not.toMatch(RAT);
  });
});

describe('gesundheit_lage teil „wirkung“ und „jahr“', () => {
  let HEUTE = '';
  beforeAll(async () => {
    globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
    await kontenSaeen();
    HEUTE = (await import('@/lib/zeit')).localDay();
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-a', 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
    await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG);
    await e.gesundheitErklaeren('person-b', 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
    const { saveJson } = await import('@/lib/store/local-db');
    const { speicherFuer } = await import('@/lib/manni/raum');
    const { erholungName, leereErholung } = await import('@/lib/gesundheit/erholung');
    // Erfundene Werte: Übungen an geraden Tagen, am Morgen danach Recovery 72 %, sonst 58 %.
    const vitals: Record<string, { rec: number }> = {};
    const einheiten: { id: string; tag: string; art: string; programmId: string; am: string }[] = [];
    for (let i = 1; i <= 60; i++) {
      const d = tagPlus(HEUTE, -i);
      if (i % 2 === 0) einheiten.push({ id: `ee-${i}`, tag: d, art: 'physio', programmId: 'ep-1', am: `${d}T08:00:00.000Z` });
      vitals[tagPlus(d, 1)] = { rec: i % 2 === 0 ? 72 : 58 };
    }
    await saveJson(speicherFuer('vitals', 'person-a'), vitals);
    await saveJson(erholungName('person-a'), { ...leereErholung(), einheiten });
  });
  afterAll(() => rmSync(ordner, { recursive: true, force: true }));

  it('beide Teile stehen im Werkzeug', () => {
    expect(GESUNDHEIT_TEILE).toContain('wirkung');
    expect(GESUNDHEIT_TEILE).toContain('jahr');
  });

  it('Wirkung aus den eigenen Daten, mit Bild, ohne Rat', async () => {
    const r = await lage({ teil: 'wirkung' }, '', 'person-a', PRIVAT);
    const t = text(r);
    expect(t).toContain(WIRKUNG_SATZ);
    expect(t).toContain('Reha-Übungen');
    expect(t).toContain('deutlich höher');
    expect(ohneKopf(t)).not.toMatch(RAT);
    const b = antwortBildAus(bildVon(r)) as WirkungBild;
    expect(b?.art).toBe('wirkung');
    expect(b.zeilen[0]).toMatchObject({ art: 'reha', klasse: 'deutlich-hoeher' });
    expect(b.zeilen[0].ja).toBeGreaterThanOrEqual(5);
  });

  it('Jahr aus den eigenen Daten: 364 Felder', async () => {
    const r = await lage({ teil: 'jahr' }, '', 'person-a', PRIVAT);
    expect(text(r)).toContain('Tage mit mindestens einer Einheit: 30');
    expect(ohneKopf(text(r))).not.toMatch(RAT);
    const b = antwortBildAus(bildVon(r)) as JahrBild;
    expect(b?.art).toBe('jahr');
    expect(b.einheiten).toHaveLength(364);
  });

  it('Sicht Business und Gespräch ohne Bereich → abgelehnt', async () => {
    for (const teil of ['wirkung', 'jahr']) {
      for (const k of [BUSINESS, undefined, {} as Kontext]) {
        const r = await lage({ teil }, '', 'person-a', k);
        expect(typeof r === 'object' && (r as { art?: string }).art).toBe('abgelehnt');
        expect(bildVon(r)).toBeUndefined();
      }
    }
  });

  it('ohne Einwilligung (b) → abgelehnt, ohne Person → abgelehnt', async () => {
    const r = await lage({ teil: 'wirkung' }, '', 'person-b', PRIVAT);
    expect(text(r)).toContain(GESUNDHEIT_OHNE_EINWILLIGUNG);
    expect(bildVon(r)).toBeUndefined();
    const r2 = await lage({ teil: 'jahr' }, '', undefined, PRIVAT);
    expect((r2 as { art?: string }).art).toBe('abgelehnt');
  });

  it('person-b sieht nichts von person-a, auch mit Einwilligung', async () => {
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-b', 'ki', true, e.GESUNDHEIT_FASSUNG);
    const r = await lage({ teil: 'wirkung' }, '', 'person-b', PRIVAT);
    expect(text(r)).not.toContain('Reha-Übungen');
    expect((antwortBildAus(bildVon(r)) as WirkungBild).zeilen).toHaveLength(0);
    const j = antwortBildAus(bildVon(await lage({ teil: 'jahr' }, '', 'person-b', PRIVAT))) as JahrBild;
    expect(j.einheiten.every(v => !v)).toBe(true);
  });
});
