// ─── Manni: Kalender und Planung im Gespräch (18.12., Vision Control, Paket A5a) ──────────────────────────────────────────────────────────────
// Hält fest: planung_lage zeigt in Business nur Business-Ziele/-Meilensteine und in Privat nur private (Sicht vom Server, kein Feld im Schema) ·
// ohne Person, fremder Haushalt, Team-Konto → abgelehnt · Kapazität trägt nie einen Erholungswert (Business gar nichts, Privat nur „berücksichtigt“
// bei der Person selbst) · termine_lesen trägt Bezug nur als Kennungen und Antworten nur als Zahl · Werkzeuge mit Vertrag und in der Werkzeug-Wahl.
// Eigener Datenordner, erfundene Personen, kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-a5a-planung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-a5a-planung', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { PLANUNG_WERKZEUGE, PLANUNG_WERKZEUG_DEFS, kapazitaetZeilen, meilensteinZeilen, zielZeilen } from '@/lib/manni/planung-werkzeuge';
import { terminZusatz } from '@/lib/manni/termin-werkzeug';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { MANNI_BEREICHE } from '@/lib/manni/werkzeug-wahl';

let db: typeof import('@/lib/store/local-db');
const echtesFetch = globalThis.fetch;
const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' }), konto('k4', 'team', 'mitglied', { finanzRecht: 'business', operativ: true })], einladungen: [] });
  await db.saveJson('ziele', {
    tag: [], woche: [], monat: [], jahr: [],
    quartal: [
      { id: 'z-biz', titel: 'MARKE-BIZ-ZIEL', fortschritt: 10, space: 'business', rang: 1 },
      { id: 'z-priv', titel: 'MARKE-PRIV-ZIEL', fortschritt: 20, space: 'privat', rang: 2 },
    ],
    fokus: {},
  });
  await db.saveJson('meilensteine', { meilensteine: [
    { id: 'ms-biz', titel: 'MARKE-BIZ-MS', zielId: 'z-biz', faellig: '2026-01-02', fortschritt: 0, space: 'business' },
    { id: 'ms-priv', titel: 'MARKE-PRIV-MS', zielId: 'z-priv', faellig: '2027-02-01', fortschritt: 0, space: 'privat' },
  ] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true });
});

const lage = (person: string | undefined, sicht?: 'privat' | 'business', input: Record<string, unknown> = {}) =>
  PLANUNG_WERKZEUGE.planung_lage.lauf(input, '', person, sicht ? { sicht } as never : undefined);

describe('planung_lage: Sicht X bekommt nichts aus Y', () => {
  it('Business: nur Business-Ziel und -Meilenstein, mit Kennung, Kette und Lage', async () => {
    const t = text(await lage('anna', 'business'));
    expect(t).toContain('ziel=z-biz');
    expect(t).toContain('meilenstein=ms-biz');
    expect(t).toMatch(/meilenstein=ms-biz .*überfällig/);
    expect(t).not.toMatch(/z-priv|ms-priv|MARKE-PRIV/);
  });
  it('Privat: nur das private Ziel', async () => {
    const t = text(await lage('anna', 'privat'));
    expect(t).toContain('ziel=z-priv');
    expect(t).not.toMatch(/z-biz|ms-biz|MARKE-BIZ/);
  });
  it('ohne Person, fremder Haushalt, Team-Konto → abgelehnt, ohne Inhalt', async () => {
    for (const p of [undefined, 'fremd', 'team', 'niemand']) {
      const r = await lage(p, 'business');
      expect(text(r), String(p)).not.toMatch(/MARKE|z-biz/);
      expect(typeof r === 'object' && r && (r as { ok?: boolean }).ok, String(p)).toBe(false);
    }
  });
});

describe('rein', () => {
  it('Ziel- und Meilenstein-Zeilen: Kette nur auf offene Vorgänger, überfällig vor wartet', () => {
    expect(zielZeilen('quartal', [{ id: 'z1', titel: 'T', fortschritt: 42.4, termin: '2026-12-31', oberzielId: 'z0' }, { id: 'z2', archiviertAm: 'x' }])).toEqual(['ziel=z1 · quartal · T · 42 % · bis 2026-12-31 · zahlt ein auf ziel=z0']);
    const z = meilensteinZeilen([{ id: 'a', titel: 'A', faellig: '2026-12-30', wartetAuf: ['b', 'c'] }, { id: 'b', titel: 'B', faellig: '2026-12-20' }, { id: 'c', erledigt: true }], '2026-12-18');
    expect(z[0]).toMatch(/^meilenstein=b .* frei/);
    expect(z[1]).toMatch(/meilenstein=a .* wartet auf meilenstein=b$/);
  });
  it('Kapazität: Erholung nie als Wert — Business gar nicht, Privat nur „berücksichtigt“ bei der Person selbst', () => {
    const stand = {
      wochen: ['2026-W51'],
      personen: [
        { id: 'konto-anna', name: 'anna', wochen: [{ woche: '2026-W51', belastbar: 20 }], erholung: { wert: 37, faktor: 0.73 } },
        { id: 'konto-bernd', name: 'bernd', wochen: [{ woche: '2026-W51', belastbar: 30 }], erholung: { wert: 88, faktor: 0.91 } },
      ],
      team: { wochen: [{ woche: '2026-W51', belastbar: 50, bedarf: 60, frei: -10, stufe: 'ueber' }] },
      posten: [{ art: 'meilenstein', id: 'ms-1', status: 'nicht-machbar', termin: '2026-12-24', rest: 12, frei: 4 }, { art: 'ziel', id: 'z-1', status: 'machbar' }],
    };
    const biz = kapazitaetZeilen(stand, 'konto-anna', 'business', 4).join('\n');
    expect(biz).not.toMatch(/Erholung|37|0\.73|88|0\.91/);
    expect(biz).toContain('meilenstein=ms-1 · nicht-machbar');
    expect(biz).not.toContain('z-1');
    const priv = kapazitaetZeilen(stand, 'konto-anna', 'privat', 4).join('\n');
    expect(priv).toMatch(/person=konto-anna \(du\).*Erholung berücksichtigt/);
    expect(priv).not.toMatch(/person=konto-bernd.*Erholung/);
    expect(priv).not.toMatch(/37|0\.73|88|0\.91/);
  });
  it('termine_lesen: Bezug nur als Kennungen, Antworten nur als Zahl — keine Namen oder Adressen der Gäste', () => {
    const z = terminZusatz({ bezug: { kontaktId: 'c-1', dealId: 'd-2', firmaId: 'Böse Firma GmbH' }, teilnehmer: [{ status: 'zugesagt' }, { status: 'zugesagt' }, { status: 'abgesagt' }, {}] });
    expect(z).toBe(' · Bezug kontakt=c-1 deal=d-2 · Antworten: 2 zugesagt, 1 abgesagt, 1 offen');
    expect(terminZusatz({})).toBe('');
  });
});

describe('Verdrahtung', () => {
  it('Vertrag: beide lesen; planung_lage trägt Text des Haushalts (Fremd-Quelle aufgaben)', () => {
    expect(EINORDNUNG.planung_lage).toMatchObject({ rechte: 'lesen', fremd: 'aufgaben' });
    expect(EINORDNUNG.kapazitaet_lage).toMatchObject({ rechte: 'lesen' });
  });
  it('kein Schema trägt ein Feld für Bereich oder Modus; beide stehen in der Werkzeug-Wahl (Planung, Kalender)', () => {
    for (const d of PLANUNG_WERKZEUG_DEFS) expect(Object.keys(d.input_schema.properties)).not.toEqual(expect.arrayContaining(['space']));
    for (const d of PLANUNG_WERKZEUG_DEFS) for (const k of Object.keys(d.input_schema.properties)) expect(k).not.toMatch(/space|bereich|modus|sicht/);
    const planung = MANNI_BEREICHE.find(b => b.id === 'planung')!;
    expect(planung.werkzeuge).toEqual(expect.arrayContaining(['planung_lage', 'kapazitaet_lage']));
  });
});
