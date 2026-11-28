// ─── „Euer Start“ — rein + Route + Heute-Standard. Erfundene Personen, eigener Datenordner. ───────────────────────────────────
// Wächter: anderer Haushalt bekommt nichts; nur in der privaten Instanz (voll/business → 404, Heute-Standard ohne die Karte);
// der Bestand `paar-start--<haushalt>` trägt nur Zeitpunkte.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-paar-start-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-paar-start' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});
import { startStand, ritualAuswahlOps, ritualeGewaehlt, hakenSaeubern, RITUAL_VORSCHLAEGE, type PartnerLage } from '../lib/familie/paar-start';
import { startBestand } from '../lib/familie/speicher';
import type { Familie } from '../lib/familie/typen';

const ART_VORHER = process.env.MAKE_OS_INSTANZ;

const T = '2026-11-28T10:00:00.000Z';
const ALLEIN: PartnerLage = { mitglieder: 1, eingeladen: 0, wartend: 0 };
const ZU_ZWEIT: PartnerLage = { mitglieder: 2, eingeladen: 0, wartend: 0 };

describe('Euer Start — rein', () => {
  it('leerer Haushalt: alles offen, nur in privat zu zeigen', () => {
    const f = startBestand('2026-11-28T12:00:00.000Z') as Familie;
    const s = startStand(f, 'a', ALLEIN, {}, 'privat');
    expect(s.erledigt).toBe(0);
    expect(s.zeigen).toBe(true);
    expect(startStand(f, 'a', ALLEIN, {}, 'voll').zeigen).toBe(false);
    expect(startStand(f, 'a', ALLEIN, {}, 'business').zeigen).toBe(false);
    expect(startStand(f, 'a', ALLEIN, { ausgeblendet: T }, 'privat').zeigen).toBe(false);
  });
  it('Partner-Hinweise nur als Zähler', () => {
    const f = startBestand('2026-11-28T12:00:00.000Z') as Familie;
    expect(startStand(f, 'a', { mitglieder: 1, eingeladen: 1, wartend: 0 }, {}, 'privat').schritte[0].hinweis).toMatch(/unterwegs/);
    expect(startStand(f, 'a', { mitglieder: 1, eingeladen: 0, wartend: 1 }, {}, 'privat').schritte[0].hinweis).toMatch(/Konto › Haushalt/);
  });
  it('aus Daten abgeleitet: Date, Funktionen, Tagesfrage, Rituale — dann fertig', () => {
    const f = startBestand('2026-11-28T12:00:00.000Z') as Familie;
    f.einstellungen.paar = { aus: [], dateSlot: { proMonat: 1, wochentag: 5, uhrzeit: '19:00' } };
    f.tagesfragen = [{ id: 't1', von: 'a', am: T, datum: '2026-11-28', frageId: 'x', antwort: 'y' }];
    f.rituale = [...f.rituale, { id: 'eigen', von: 'a', am: T, titel: 'Eigenes', ebene: 'paar', rhythmus: 'woechentlich' }];
    const s = startStand(f, 'a', ZU_ZWEIT, {}, 'privat');
    expect(s.fertig).toBe(true);
    expect(s.zeigen).toBe(false);
    // Die Tagesfrage gilt je Person — die andere hat noch nicht geantwortet.
    expect(startStand(f, 'b', ZU_ZWEIT, {}, 'privat').schritte.find(x => x.id === 'tagesfrage')!.fertig).toBe(false);
    // Funktion aus = Schritt erledigt.
    f.einstellungen.paar = { aus: ['tagesfrage'] };
    expect(startStand(f, 'b', ZU_ZWEIT, {}, 'privat').schritte.find(x => x.id === 'tagesfrage')!.fertig).toBe(true);
  });
  it('Ritual-Auswahl: anlegen, archivieren, aus dem Archiv holen, Grenzen', () => {
    const f = startBestand('2026-11-28T12:00:00.000Z') as Familie;
    expect(ritualeGewaehlt(f.rituale, {})).toBe(false);
    expect(ritualAuswahlOps(f.rituale, ['rit-abschied'], T)).toBeNull();
    expect(ritualAuswahlOps(f.rituale, ['rit-abschied', 'gibt-es-nicht'], T)).toBeNull();
    expect(ritualAuswahlOps(f.rituale, RITUAL_VORSCHLAEGE.slice(0, 4).map(r => r.id), T)).toBeNull();
    const ops = ritualAuswahlOps(f.rituale, ['rit-abschied', 'rit-start-dank'], T)!;
    expect(ops.map(o => [o.eintrag?.id, 'archiviertAm' in (o.eintrag ?? {})])).toEqual([
      ['rit-start-dank', false], ['rit-wiedersehen', true], ['rit-gutenacht', true],
    ]);
    const archiviert = f.rituale.map(r => (r.id === 'rit-gutenacht' ? { ...r, archiviertAm: T } : r));
    const zurueck = ritualAuswahlOps(archiviert, ['rit-gutenacht', 'rit-abschied', 'rit-wiedersehen'], T)!;
    expect(zurueck).toHaveLength(1);
    expect(zurueck[0].eintrag && 'archiviertAm' in zurueck[0].eintrag).toBe(false);
    expect(ritualeGewaehlt(archiviert, {})).toBe(true);
  });
  it('Bestand trägt nur Zeitpunkte', () => {
    expect(hakenSaeubern({ rituale: T, ausgeblendet: 'kein Datum', person: 'a', text: 'x' })).toEqual({ rituale: T });
  });
});

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
const A = 'person-a', B = 'person-b', C = 'person-c';
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (p?: string) => { const r = await route.GET(new Request('http://test/api/familie/start', { headers: kopf(p) })); return { status: r.status, roh: await r.text() }; };
const post = async (p: string | undefined, body: unknown) => {
  const r = await route.POST(new Request('http://test/api/familie/start', { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2')], einladungen: [] });
  route = (await import('@/app/api/familie/start/route')) as unknown as Route;
});
afterEach(() => { if (ART_VORHER === undefined) delete process.env.MAKE_OS_INSTANZ; else process.env.MAKE_OS_INSTANZ = ART_VORHER; });
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Euer Start über die Route', () => {
  it('ohne Sitzung 401, in voll und business 404', async () => {
    process.env.MAKE_OS_INSTANZ = 'privat';
    expect((await get()).status).toBe(401);
    process.env.MAKE_OS_INSTANZ = 'voll';
    expect((await get(A)).status).toBe(404);
    expect((await post(A, { aktion: 'ausblenden' })).status).toBe(404);
    process.env.MAKE_OS_INSTANZ = 'business';
    expect((await get(A)).status).toBe(404);
  });
  it('privat: Stand, Häkchen nur im eigenen Haushalt — anderer Haushalt bekommt nichts', async () => {
    process.env.MAKE_OS_INSTANZ = 'privat';
    const a = await get(A);
    expect(a.status).toBe(200);
    const ja = JSON.parse(a.roh);
    expect(ja.stand.zeigen).toBe(true);
    expect(ja.darfEinladen).toBe(true);
    expect(ja.stand.schritte[0].fertig).toBe(true);   // zwei Konten in haus-1
    expect((await post(B, { aktion: 'haken', schritt: 'rituale' })).j.stand.schritte.find((x: { id: string }) => x.id === 'rituale').fertig).toBe(true);
    expect((await post(A, { aktion: 'ausblenden' })).j.stand.zeigen).toBe(false);
    const c = JSON.parse((await get(C)).roh);
    expect(c.stand.zeigen).toBe(true);
    expect(c.stand.schritte.find((x: { id: string }) => x.id === 'rituale').fertig).toBe(false);
    expect(c.stand.schritte[0].fertig).toBe(false);
    expect(c.darfEinladen).toBe(false);
    expect((await get(C)).roh).not.toMatch(/Lena|Jonas|person-a|person-b/);
    expect((await post(A, { aktion: 'einblenden' })).j.stand.zeigen).toBe(true);
    expect((await post(A, { aktion: 'loeschen' })).status).toBe(400);
  });
  it('Bestand liegt je Haushalt und trägt nur Zeitpunkte', async () => {
    const db = await import('@/lib/store/local-db');
    const h1 = await db.loadJson<Record<string, unknown>>('paar-start--haus-1');
    expect(Object.keys(h1 ?? {}).sort()).toEqual(['rituale']);
    expect(await db.loadJson('paar-start--haus-2')).toBeNull();
  });
});

describe('Heute-Standard', () => {
  it('die Karte steht nur im Standard der privaten Instanz', async () => {
    const { heuteStandardFuer } = await import('@/components/os/HeuteView');
    const ids = (art: 'voll' | 'business' | 'privat') => heuteStandardFuer('privat', art).map(p => p.id);
    expect(ids('privat')).toContain('paar-start');
    expect(ids('voll')).not.toContain('paar-start');
    expect(ids('business')).not.toContain('paar-start');
  });
});
