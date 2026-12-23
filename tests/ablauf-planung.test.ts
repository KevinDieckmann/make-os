// ─── Ablauf-Arten der Planung (18.12., Vision Control, Paket A5a): woche-planen · woche-privat · ziele-review(-privat) · termin-vorbereiten ───────
// Hält fest: jede Art im Katalog mit genau einem Bereich · im Bestand stehen nur Kennungen, Tage, Zahlen (nie Titel) · Ziele-Review: Business sieht
// nur Business-Ziele, Privat nur private; neuer Fortschritt NUR als Karte, erst das Ja schreibt (mit Stand) · Wochenplanung: Blöcke nur als
// Kalender-Karte (Eiserne Regel 3) · Termine: nur eigene mit Bezug, ohne Titel/Ort/Gäste. Eigener Datenordner, kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-planung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-planung', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { ABLAUF_ARTEN, ablaufArt } from '@/lib/ablauf/arten';
import { WOCHE_PLANEN, WP, wpDatenAus, wpSchritte } from '@/lib/ablauf/arten/woche-planen';
import { WOCHE_PRIVAT } from '@/lib/ablauf/arten/woche-privat';
import { ZIELE_REVIEW, zrHatTeile, zrMeilensteine, zrZieleAus } from '@/lib/ablauf/arten/ziele-review';
import { ZIELE_REVIEW_PRIVAT } from '@/lib/ablauf/arten/ziele-review-privat';
import { TERMIN_VORBEREITEN, tvAufgabenTitel, tvTermineAus } from '@/lib/ablauf/arten/termin-vorbereiten';
import { BUEHNEN_DATENSATZ } from '@/lib/manni/buehne-datensatz';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
const echtesFetch = globalThis.fetch;
const ZIELE = () => ({
  tag: [], woche: [], monat: [], jahr: [],
  quartal: [
    { id: 'z-biz', titel: 'MARKE-BIZ-ZIEL', fortschritt: 10, space: 'business', rang: 1 },
    { id: 'z-frei', titel: 'MARKE-BIZ-FREI', fortschritt: 10, space: 'business', rang: 3 },
    { id: 'z-priv', titel: 'MARKE-PRIV-ZIEL', fortschritt: 20, space: 'privat', rang: 2 },
  ],
  fokus: {},
});
const roh = async (b: 'business' | 'privat') => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', b)))?.ablaeufe ?? [];

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' })], einladungen: [] });
  await db.saveJson('ziele', ZIELE());
  await db.saveJson('meilensteine', { meilensteine: [{ id: 'ms-biz', titel: 'MARKE-BIZ-MS', zielId: 'z-biz', faellig: '2026-01-02', fortschritt: 0, space: 'business' }] });
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  await stapelLeeren();
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await (await import('@/lib/agenten/spur-server')).spurWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true });
});

describe('Katalog (rein)', () => {
  it('alle fünf Arten stehen im Katalog, je genau ein Bereich, und ihre Schritt-Ziele sind Bühnen-Arten', () => {
    for (const [a, bereich] of [[WOCHE_PLANEN, 'business'], [WOCHE_PRIVAT, 'privat'], [ZIELE_REVIEW, 'business'], [ZIELE_REVIEW_PRIVAT, 'privat'], [TERMIN_VORBEREITEN, 'business']] as const) {
      expect(ablaufArt(a.art)).toBe(a);
      expect(a.bereich).toBe(bereich);
      expect(a.aktionen).toEqual(['ergebnis', 'ueberspringen', 'abschliessen']);
      expect(a.beschreibung).not.toMatch(/kevin|malin|€/i);
    }
    expect(new Set(ABLAUF_ARTEN.map(a => a.art)).size).toBe(ABLAUF_ARTEN.length);
    for (const s of ['woche', 'kalender-tag', 'ziel']) expect(BUEHNEN_DATENSATZ, s).toHaveProperty(s);
  });
  it('Wochenplanung friert nur Kennung, Tag, Zeit, Dauer und Aufgaben-Kennung ein — nie den Titel', () => {
    const d = wpDatenAus({ montag: '2026-12-21', freiMin: 600, bedarfMin: 900, geplantMin: 120, bloecke: [{ id: 'wb-1', date: '2026-12-22', startMin: 540, dauerMin: 90, taskId: 't-1', titel: 'GEHEIMER-TITEL' } as never], top3: [{ id: 't-1', titel: 'X' } as never, { id: 't-2' }, { id: 't-3' }, { id: 't-4' }] });
    expect(JSON.stringify(d)).not.toMatch(/GEHEIMER|titel/);
    expect(d.top3).toEqual(['t-1', 't-2', 't-3']);
    const s = wpSchritte(d);
    expect(s.map(x => x.id)).toEqual([WP.bilanz, WP.planCheck, 'b1', WP.top3]);
    expect(s[2]).toMatchObject({ zusatz: '2026-12-22 09:00 · 90 Min.', ziel: { seite: 'kalender-tag', kennung: '2026-12-22' } });
  });
  it('Termine vorbereiten: nur eigene, nicht ganztägig, ab heute, mit Bezug — nur Kennungen', () => {
    const t = tvTermineAus([
      { id: 'kal|u1', start: '2026-12-20T10:00:00', kalender: 'K', bezug: { kontaktId: 'c-1', firmaId: 'Böse GmbH' } },
      { id: 'kal|u2', start: '2026-12-19T09:00:00', kalender: 'K', bezug: { dealId: 'd-1' } },
      { id: 'kal|u3', start: '2026-12-19T08:00:00', kalender: 'K' },
      { id: 'kal|u4', start: '2026-12-21T08:00:00', kalender: 'K', ganztags: true, bezug: { kontaktId: 'c-2' } },
      { id: 'kal|u5', start: '2026-12-21T08:00:00', kalender: 'K', maskiert: true, bezug: { kontaktId: 'c-3' } },
      { id: 'kal|u6', start: '2026-12-10T08:00:00', kalender: 'K', bezug: { kontaktId: 'c-4' } },
    ], '2026-12-18T00:00:00');
    expect(t).toEqual([{ schluessel: 'kal|u2', tag: '2026-12-19', uhr: '09:00', dealId: 'd-1' }, { schluessel: 'kal|u1', tag: '2026-12-20', uhr: '10:00', kontaktId: 'c-1' }]);
    expect(tvAufgabenTitel(t[0])).toBe('Termin vorbereiten: 2026-12-19 09:00');
  });
  it('Ziele-Review: offene Ziele, Meilensteine nur gezählt', () => {
    expect(zrZieleAus([{ id: 'a', fortschritt: 33.3 }, { id: 'b', erledigt: true }, { id: 'c', archiviertAm: 'x' }])).toEqual([{ id: 'a', fortschritt: 33 }]);
    expect(zrMeilensteine([{ id: 'm1', zielId: 'a', faellig: '2026-12-01' }, { id: 'm2', zielId: 'a', faellig: '2027-01-10' }, { id: 'm3', zielId: 'a', erledigt: true }], 'a', '2026-12-18'))
      .toEqual({ offen: 2, ueberfaellig: 1, naechster: { id: 'm2', faellig: '2027-01-10' } });
    expect(zrHatTeile('a', [{ id: 'm1', zielId: 'a' }], [])).toBe(true);
    expect(zrHatTeile('a', [], [{ id: 'u', oberzielId: 'a' }])).toBe(true);
    expect(zrHatTeile('a', [{ id: 'm1', zielId: 'b' }], [{ id: 'a' }])).toBe(false);
  });
});

describe('Ziele-Review über den Kern', () => {
  it('Business sieht nur das Business-Ziel, Privat nur das private; im Bestand keine Titel', async () => {
    const b = await kern.ablaufStarten('anna', 'business', 'ziele-review', { horizont: 'quartal' });
    if (!b.ok) throw new Error(b.fehler);
    expect(b.ablauf.schritte.map(s => s.ziel?.kennung).filter(Boolean)).toEqual(['z-biz', 'z-frei']);
    const p = await kern.ablaufStarten('anna', 'privat', 'ziele-review-privat', { horizont: 'quartal' });
    if (!p.ok) throw new Error(p.fehler);
    expect(p.ablauf.schritte.map(s => s.ziel?.kennung).filter(Boolean)).toEqual(['z-priv']);
    expect(JSON.stringify(await roh('business')) + JSON.stringify(await roh('privat'))).not.toMatch(/MARKE/);
    // Falsche Sicht und falscher Horizont.
    expect(await kern.ablaufStarten('anna', 'business', 'ziele-review-privat', {})).toMatchObject({ ok: false });
    expect(await kern.ablaufStarten('anna', 'privat', 'ziele-review', {})).toMatchObject({ ok: false });
    expect(await kern.ablaufStarten('bernd', 'business', 'ziele-review', { horizont: 'jahrzehnt' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufStarten('fremd', 'business', 'ziele-review', {})).toMatchObject({ ok: false });
  });
  it('die Lage nennt Meilensteine nur als Kennung und Zahl', async () => {
    const id = (await roh('business'))[0].id;
    const l = await kern.ablaufLageText('anna', 'business', (await roh('business')).find(a => a.id === id)!);
    if (!l.ok) throw new Error(l.fehler);
    expect(l.text).toContain('ziel=z-biz');
    expect(l.text).toMatch(/1 offen, 1 überfällig/);
    expect(l.text).not.toMatch(/MARKE/);
  });
  it('ein Ziel mit Meilensteinen rechnet seinen Fortschritt selbst → 409, keine Karte', async () => {
    const id = (await roh('business'))[0].id;
    const vorher = (await stapelRoh()).vorschlaege.length;
    expect(await kern.ablaufSchritt('anna', 'business', id, { aktion: 'ergebnis', fortschritt: 55 })).toMatchObject({ ok: false, status: 409 });
    expect((await stapelRoh()).vorschlaege.length).toBe(vorher);
    expect(await kern.ablaufSchritt('anna', 'business', id, { aktion: 'ergebnis' })).toMatchObject({ ok: true });
  });
  it('neuer Fortschritt nur als Karte; erst das Ja schreibt mit Stand', async () => {
    const id = (await roh('business'))[0].id;
    const r = await kern.ablaufSchritt('anna', 'business', id, { aktion: 'ergebnis', fortschritt: 55 });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.vorschlagId).toBeTruthy();
    expect(r.ablauf.schritte[1].zustand).toBe('wartet_ja');
    const karte = (await stapelRoh()).vorschlaege.find(v => v.id === r.vorschlagId)!;
    expect(karte).toMatchObject({ werkzeug: 'ablauf_weiter', eingabe: { ablauf: id, aktion: 'ergebnis', fortschritt: 55 } });
    expect(JSON.stringify(karte)).not.toMatch(/MARKE/);
    const vorher = (await db.loadJson<ReturnType<typeof ZIELE>>('ziele'))!.quartal.find(z => z.id === 'z-frei')!;
    expect(vorher.fortschritt).toBe(10);
    // Das Ja (fuehreAus setzt freigegebenVon) schreibt über die Route.
    const ja = await kern.ablaufSchritt('anna', 'business', id, { aktion: 'ergebnis', fortschritt: 55 }, { freigegebenVon: 'anna', vorschlagId: r.vorschlagId });
    if (!ja.ok) throw new Error(ja.fehler);
    const nachher = (await db.loadJson<ReturnType<typeof ZIELE>>('ziele'))!.quartal;
    expect(nachher.find(z => z.id === 'z-frei')!.fortschritt).toBe(55);
    expect(nachher.find(z => z.id === 'z-priv')!.fortschritt).toBe(20);
    const fertig = await kern.ablaufSchritt('anna', 'business', id, { aktion: 'abschliessen' });
    expect(fertig).toMatchObject({ ok: true });
  });
  it('fortschritt außerhalb 0–100 → 400, nichts vorgeschlagen', async () => {
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [] });
    const b = await kern.ablaufStarten('anna', 'business', 'ziele-review', {});
    if (!b.ok) throw new Error(b.fehler);
    const vorher = (await stapelRoh()).vorschlaege.length;
    expect(await kern.ablaufSchritt('anna', 'business', b.ablauf.id, { aktion: 'ergebnis', fortschritt: 101 })).toMatchObject({ ok: false, status: 400 });
    expect((await stapelRoh()).vorschlaege.length).toBe(vorher);
  });
});
