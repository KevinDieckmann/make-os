// ─── Manni liest die eigenen WHOOP-Werte (24.12.) — Wächter ──────────────────────────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft:
//   · gesundheit_lage Teile „koerper“ (30 Tage, Schnitt, Trend gegen die 30 Tage davor, Schlafschuld, Trainings) und „heute“ (Tagesform ruhig ·
//     normal · kräftig gegen die EIGENE Grundlinie) rechnen richtig aus einem erfundenen Spiegel — mit Bild;
//   · nur Modus Privat, nur mit Einwilligung (b), nur der Spiegel der fragenden Person; ohne WHOOP ein Hinweis mit Weg statt Fehler;
//   · keine Adresse/Kennung im Ergebnis; die Werkzeug-Wahl bietet das Werkzeug für die typischen Sätze an.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-whoop-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-whoop', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { GESUNDHEIT_WERKZEUGE, GESUNDHEIT_OHNE_EINWILLIGUNG, KOERPER_OHNE_WERTE } from '@/lib/manni/gesundheit-werkzeuge';
import { groessenLage, schlafSchuld, tagesform, trainingsDerTage, tagPlus, type Tageswerte } from '@/lib/manni/koerper-lage';
import { antwortBildAus, bildSatz, bildTitel } from '@/lib/manni/antwort-bild';
import { koerperLinien, tagesformTeile, type KoerperBild, type TagesformBild } from '@/lib/manni/antwort-bild-gesundheit';
import { beispielWhoopSpiegel } from '@/lib/demo/whoop-beispiel';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';
import { kontenSaeen } from './fixtures/agenten-kern';

type Kontext = Parameters<typeof GESUNDHEIT_WERKZEUGE['gesundheit_lage']['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;
const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;
const text = (r: unknown) => (typeof r === 'string' ? r : String((r as { text?: string }).text ?? JSON.stringify(r)));
const bildVon = (r: unknown) => (r as { daten?: { bild?: unknown } }).daten?.bild;
let HEUTE = '';

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
  HEUTE = (await import('@/lib/zeit')).localDay();
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['person-a', 'person-b']) {
    await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
    await e.gesundheitErklaeren(p, 'ki', true, e.GESUNDHEIT_FASSUNG);
  }
  const { saveJson } = await import('@/lib/store/local-db');
  const { standName } = await import('@/lib/whoop/konfig');
  await saveJson(standName('person-a'), beispielWhoopSpiegel(HEUTE, 60));
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Rechnung gegen die eigene Grundlinie (rein)', () => {
  const heute = '2026-06-30';
  const reihe = (f: (i: number) => Partial<Record<string, number>>, n = 60): Tageswerte => Object.fromEntries(Array.from({ length: n }, (_, i) => [tagPlus(heute, -i), f(i)]));

  it('Schnitt, letzter Wert, Lage und Trend', () => {
    // 30 Tage davor Recovery 50, die letzten 30 Tage 70, heute 40.
    const t = reihe(i => ({ rec: i === 0 ? 40 : i < 30 ? 70 : 50, rhr: 55 }));
    const rec = groessenLage(t, heute).find(l => l.groesse === 'rec')!;
    expect(rec.anzahl).toBe(30);
    expect(rec.letzter).toBe(40);
    expect(rec.letzterTag).toBe(heute);
    expect(rec.mittel).toBe(69);
    expect(rec.lage).toBe('unter');
    expect(rec.ton).toBe('achtung');
    expect(rec.trend).toBe('steigt');
    const rhr = groessenLage(t, heute).find(l => l.groesse === 'rhr')!;
    expect(rhr.lage).toBe('im');
    expect(rhr.trend).toBe('gleich');
  });

  it('Ruhepuls: tiefer als der eigene Schnitt gilt als gut; Strain wird nie gewertet', () => {
    const t = reihe(i => ({ rhr: i === 0 ? 48 : 56, strain: i === 0 ? 20 : 10 }));
    const l = groessenLage(t, heute);
    expect(l.find(x => x.groesse === 'rhr')!.ton).toBe('gut');
    expect(l.find(x => x.groesse === 'strain')!.ton).toBe('neutral');
  });

  it('zu wenige Werte → kein Schnitt, keine Lage, kein Trend', () => {
    const t = reihe(() => ({ hrv: 50 }), 4);
    const h = groessenLage(t, heute).find(x => x.groesse === 'hrv')!;
    expect(h.anzahl).toBe(4);
    expect(h.mittel).toBeNull();
    expect(h.lage).toBeNull();
    expect(h.trend).toBeNull();
  });

  it('Schlafschuld = Bedarf minus Schlaf über die letzten sieben Nächte (nie negativ je Nacht)', () => {
    const t = reihe(i => ({ sleep: i % 2 ? 7 : 8.5, schlafBedarf: 8 }));
    expect(schlafSchuld(t, heute)).toEqual({ naechte: 7, schuldStunden: 3, schlafMittel: 7.9, bedarfMittel: 8 });
    expect(schlafSchuld({}, heute)).toBeNull();
  });

  it('Trainings: nur 14 Tage, ohne Doppel, neueste zuerst', () => {
    const r = trainingsDerTage([
      { tag: heute, art: 'running', minuten: 40, strain: 9, quelle: 'whoop' },
      { tag: heute, art: 'running', minuten: 40, quelle: 'hand' },
      { tag: tagPlus(heute, -13), art: 'gym', minuten: 60, quelle: 'hand' },
      { tag: tagPlus(heute, -14), art: 'gym', minuten: 60, quelle: 'hand' },
    ], heute);
    expect(r.anzahl).toBe(2);
    expect(r.minuten).toBe(100);
    expect(r.liste[0].tag).toBe(heute);
  });

  it('Tagesform: ruhig · normal · kräftig gegen die eigene Grundlinie', () => {
    const basis = (heuteWerte: Partial<Record<string, number>>, gestern: Partial<Record<string, number>> = { strain: 10 }) =>
      reihe(i => (i === 0 ? heuteWerte : i === 1 ? { rec: 60 + (i % 5), sleep: 7.5, ...gestern } : { rec: 55 + (i % 10), sleep: 7.5, strain: 9 + (i % 3) }));
    expect(tagesform(basis({ rec: 30, sleep: 7.5, schlafBedarf: 7.5 }), heute).stufe).toBe('ruhig');
    expect(tagesform(basis({ rec: 85, sleep: 8, schlafBedarf: 7.5 }), heute).stufe).toBe('kraeftig');
    expect(tagesform(basis({ rec: 60, sleep: 7.5, schlafBedarf: 7.5 }), heute).stufe).toBe('normal');
    expect(tagesform(basis({ rec: 85, sleep: 5, schlafBedarf: 8 }), heute).stufe).toBe('normal'); // Plus und Minus heben sich auf
    expect(tagesform(basis({ rec: 60, sleep: 7.5, schlafBedarf: 7.5 }, { strain: 19 }), heute).stufe).toBe('ruhig');
    expect(tagesform({}, heute).stufe).toBeNull();
  });
});

describe('gesundheit_lage koerper/heute', () => {
  it('koerper: Werte aus dem WHOOP-Spiegel mit Bild, Verbindung ohne Adresse/Kennung', async () => {
    const r = await lage({ teil: 'koerper' }, 'http://test', 'person-a', PRIVAT);
    const t = text(r);
    expect(t).toMatch(/Quelle: WHOOP-Spiegel/);
    for (const w of ['Recovery', 'HRV', 'Ruhepuls', 'Schlaf', 'Belastung']) expect(t).toContain(w);
    expect(t).toMatch(/deinem Schnitt|deines Schnitts/);
    expect(t).toMatch(/Schlafschuld/);
    expect(t).toMatch(/Trainings der letzten 14 Tage: [1-9]/);
    expect(t).toMatch(/WHOOP: /);
    expect(t).toMatch(/nie mit Normwerten/);
    expect(t).not.toMatch(/@|[0-9a-f]{8}-[0-9a-f]{4}-|whoop-stand|standName/i);
    const b = antwortBildAus(bildVon(r)) as KoerperBild;
    expect(b?.art).toBe('koerper');
    expect(b.quelle).toBe('whoop');
    expect(b.groessen.length).toBe(5);
    for (const l of b.groessen) expect(l.werte).toHaveLength(30);
    expect(koerperLinien(b).every(l => l.abschnitte.length >= 1)).toBe(true);
    expect(bildTitel(b)).toMatch(/Körperwerte/);
    expect(bildSatz(b)).toMatch(/eigener Schnitt/);
    expect(JSON.stringify(b)).not.toMatch(/person-a|@/);
  });

  it('heute: Tagesform mit Stufe, Vorschlag und Karte über plan_block — keine medizinische Bewertung', async () => {
    const r = await lage({ teil: 'heute' }, 'http://test', 'person-a', PRIVAT);
    const t = text(r);
    expect(t).toMatch(/Recovery heute: \d+ %/);
    expect(t).toMatch(/Schlaf letzte Nacht: [\d,]+ h bei [\d,]+ h Bedarf/);
    expect(t).toMatch(/Strain gestern: [\d,]+/);
    expect(t).toMatch(/Einordnung gegen die eigene Grundlinie: (ruhig|normal|kräftig)/);
    expect(t).toMatch(/Keine medizinische Bewertung/);
    expect(t).toMatch(/plan_block/);
    const b = antwortBildAus(bildVon(r)) as TagesformBild;
    expect(b?.art).toBe('tagesform');
    expect(tagesformTeile(b).teile).toHaveLength(3);
    expect(bildSatz(b)).toMatch(/keine medizinische Bewertung/);
  });

  it('Sicht Business und Sicht ohne Bereich → nichts', async () => {
    for (const k of [BUSINESS, {} as Kontext, undefined]) for (const teil of ['koerper', 'heute']) {
      const r = await lage({ teil }, 'http://test', 'person-a', k);
      expect(text(r)).not.toMatch(/Recovery|WHOOP-Spiegel/);
      expect(bildVon(r)).toBeUndefined();
    }
  });

  it('ohne Einwilligung (b) → nichts', async () => {
    const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
    await e.gesundheitErklaeren('person-a', 'ki', false, e.GESUNDHEIT_FASSUNG);
    try {
      for (const teil of ['koerper', 'heute']) {
        const r = await lage({ teil }, 'http://test', 'person-a', PRIVAT);
        expect(text(r)).toContain(GESUNDHEIT_OHNE_EINWILLIGUNG.slice(0, 30));
        expect(bildVon(r)).toBeUndefined();
      }
    } finally { await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG); }
  });

  it('Person B sieht nie den Spiegel von A — ohne eigene Werte ein Hinweis mit Weg statt Fehler', async () => {
    for (const teil of ['koerper', 'heute']) {
      const r = await lage({ teil }, 'http://test', 'person-b', PRIVAT);
      const t = text(r);
      expect(t).not.toMatch(/WHOOP-Spiegel|Recovery heute: \d/);
      expect(t).toContain(KOERPER_OHNE_WERTE.slice(0, 40));
      expect(t).toMatch(/\/os\/verbindungen/);
      expect((r as { ok?: boolean }).ok).not.toBe(false);
      expect(bildVon(r)).toBeUndefined();
    }
  });

  it('ohne WHOOP fallen die eigenen Vitalwerte ein', async () => {
    const { saveJson } = await import('@/lib/store/local-db');
    const { speicherFuer } = await import('@/lib/manni/raum');
    const v: Record<string, Record<string, number>> = {};
    for (let i = 0; i < 20; i++) v[tagPlus(HEUTE, -i)] = { rec: 60 + (i % 7), sleep: 7 + (i % 3) * 0.2, hrv: 50, rhr: 56 };
    await saveJson(speicherFuer('vitals', 'person-b'), v);
    const r = await lage({ teil: 'koerper' }, 'http://test', 'person-b', PRIVAT);
    expect(text(r)).toMatch(/Quelle: eigene Vitalwerte/);
    expect((antwortBildAus(bildVon(r)) as KoerperBild).quelle).toBe('eigene');
  });
});

describe('Werkzeug-Wahl und Datenschutz im Code', () => {
  const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
  it.each(['Wie fit bin ich heute?', 'Wie war mein Schlaf?', 'Wie ist meine Recovery?', 'Zeig mir meine WHOOP-Werte', 'HRV-Trend', 'Wie viel hab ich trainiert?'])('„%s“ bietet gesundheit_lage an', satz => {
    expect(manniWerkzeugWahl({ text: satz, verfuegbar: alle, modus: 'privat' }).namen).toContain('gesundheit_lage');
  });
  it('im Modus Business nie', () => {
    expect(manniWerkzeugWahl({ text: 'Wie fit bin ich heute?', verfuegbar: alle, modus: 'business' }).namen).not.toContain('gesundheit_lage');
  });
  it('nichts Persönliches fest im Code', () => {
    for (const d of ['lib/manni/koerper-lage.ts', 'lib/manni/gesundheit-werkzeuge.ts', 'lib/demo/whoop-beispiel.ts', 'components/os/manni/AntwortBildGesundheit.tsx']) {
      expect(readFileSync(d, 'utf8'), d).not.toMatch(/kevin|malin|psoria|bandscheibe|cannabis|knie|rücken|ruecken|schulter|hyrox/i);
    }
  });
});
