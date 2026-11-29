// ─── Landingpage + Warteliste der privaten App (28.11.): Middleware, Route, Landing aus → 404, Glocke, Löschfrist, Art. 17 ────────────
// Eigener Datenordner, Datenschlüssel und Pepper; Verantwortlicher über die Umgebung. Erfundene Daten (@example.invalid), kein Netz, keine Mail.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { NextRequest } from 'next/server';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-warteliste-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-warteliste';
process.env.SESSION_SECRET = 'pruef-sitzung-warteliste-nur-im-test';
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-warteliste';
process.env.MAKE_OS_PEPPER = 'pruef-pepper-warteliste-0123456789abcdef';
process.env.MAKE_OS_VERANTWORTLICHER_NAME = 'Probe GmbH';
process.env.MAKE_OS_VERANTWORTLICHER_ANSCHRIFT = 'Probeweg 1, 00000 Probestadt';
process.env.MAKE_OS_VERANTWORTLICHER_MAIL = 'datenschutz@example.invalid';

type R = { GET?: (r: Request) => Promise<Response>; POST?: (r: Request) => Promise<Response>; DELETE?: (r: Request) => Promise<Response> };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Antwort = { status: number; d: Record<string, any> };
let db: typeof import('@/lib/store/local-db');
let drossel: typeof import('@/lib/zugang/drossel');
let S: typeof import('@/lib/warteliste/server');
let route: R;
const D = 'example.invalid';
const T0 = new Date('2026-11-28T09:00:00Z');
const uhr = T0.getTime();
const json = async (r: Response): Promise<Antwort> => ({ status: r.status, d: await r.json() });
const senden = async (body: Record<string, unknown>, roh?: string) => json(await route.POST!(new Request('http://test/api/warteliste', { method: 'POST', headers: { 'content-type': 'application/json' }, body: roh ?? JSON.stringify(body) })));
const gut = (x: Record<string, unknown> = {}) => ({ namen: 'Sam und Robin', email: `paar@${D}`, wer: 'Zwei Gründer, wenig Zeit.', kenntnisnahme: true, stempel: S.wartelisteStempel(uhr - 10_000), webseite: '', ...x });
const eintraege = async () => (await db.loadJson<{ eintraege: { id: string; email: string; namen: string; wer?: string }[] }>('warteliste'))?.eintraege ?? [];
const an = () => { process.env.MAKE_OS_INSTANZ = 'privat'; process.env.MAKE_OS_LANDING = 'an'; };
const aus = () => { delete process.env.MAKE_OS_INSTANZ; delete process.env.MAKE_OS_LANDING; };

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(T0);
  db = await import('@/lib/store/local-db');
  drossel = await import('@/lib/zugang/drossel');
  S = await import('@/lib/warteliste/server');
  await db.saveJson('konten', { konten: [
    { id: 'k1', speicher: 'inhaberin', email: `i@${D}`, name: 'Ina Test', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus' },
    { id: 'k2', speicher: 'partner', email: `p@${D}`, name: 'Pat Test', rolle: 'mitglied', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus' },
  ], einladungen: [] });
  route = await import('@/app/api/warteliste/route') as R;
});
afterEach(() => { drossel._zuruecksetzen(); aus(); });
afterAll(() => { vi.useRealTimers(); rmSync(ordner, { recursive: true, force: true }); });

describe('Landing an/aus', () => {
  it('nur Art privat UND MAKE_OS_LANDING=an', async () => {
    const { landingAn } = await import('@/lib/instanz/landing');
    expect(landingAn({})).toBe(false);
    expect(landingAn({ MAKE_OS_LANDING: 'an' })).toBe(false);
    expect(landingAn({ MAKE_OS_INSTANZ: 'business', MAKE_OS_LANDING: 'an' })).toBe(false);
    expect(landingAn({ MAKE_OS_INSTANZ: 'privat' })).toBe(false);
    expect(landingAn({ MAKE_OS_INSTANZ: 'privat', MAKE_OS_LANDING: 'an' })).toBe(true);
  });
  it('Impressum nur aus der Umgebung und nur https', async () => {
    const { landingImpressum } = await import('@/lib/instanz/landing');
    const alt = process.env.MAKE_OS_IMPRESSUM_URL;
    try {
      delete process.env.MAKE_OS_IMPRESSUM_URL; expect(landingImpressum()).toBeNull();
      process.env.MAKE_OS_IMPRESSUM_URL = 'http://beispiel.invalid/impressum'; expect(landingImpressum()).toBeNull();
      process.env.MAKE_OS_IMPRESSUM_URL = 'javascript:alert(1)'; expect(landingImpressum()).toBeNull();
      process.env.MAKE_OS_IMPRESSUM_URL = 'https://beispiel.invalid/impressum'; expect(landingImpressum()).toBe('https://beispiel.invalid/impressum');
    } finally { if (alt === undefined) delete process.env.MAKE_OS_IMPRESSUM_URL; else process.env.MAKE_OS_IMPRESSUM_URL = alt; }
  });
  it('Landing aus → POST 404, Seite 404 (notFound), nichts gespeichert', async () => {
    expect((await senden(gut())).status).toBe(404);
    const seite = await import('@/app/willkommen/page');
    await expect(seite.default()).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/);
    expect(await eintraege()).toEqual([]);
  });
});

describe('Route: Schutz und Speichern', () => {
  it('Honigtopf und zu früher/gefälschter Stempel → derselbe Text (400), nichts gespeichert', async () => {
    an();
    const a = await senden(gut({ webseite: 'http://spam.example.invalid' }));
    const b = await senden(gut({ stempel: S.wartelisteStempel(uhr - 500) }));
    const c = await senden(gut({ stempel: 'kaputt.stempel' }));
    for (const x of [a, b, c]) expect(x.status).toBe(400);
    expect(a.d.fehler).toBe(b.d.fehler);
    expect(b.d.fehler).toBe(c.d.fehler);
    expect(await eintraege()).toEqual([]);
  });
  it('zu groß → 413 (Körper und Feld), ungültige Mail → 400, ohne Häkchen → 400', async () => {
    an();
    expect((await senden({}, JSON.stringify({ ...gut(), wer: 'x'.repeat(9000) }))).status).toBe(413);
    expect((await senden(gut({ wer: 'x'.repeat(501) }))).status).toBe(413);
    expect((await senden(gut({ email: 'keine-adresse' }))).status).toBe(400);
    expect((await senden(gut({ kenntnisnahme: false }))).status).toBe(400);
    expect(await eintraege()).toEqual([]);
  });
  it('Erfolg speichert (wl-Kennung, Kenntnisnahme); doppelte Adresse aktualisiert; Glocke nur beim ersten Mal, ohne Namen/Adresse', async () => {
    an();
    const r1 = await senden(gut());
    expect(r1).toMatchObject({ status: 200, d: { ok: true } });
    const [e1] = await eintraege();
    expect(e1.id).toMatch(/^wl-/);
    expect(e1).toMatchObject({ namen: 'Sam und Robin', email: `paar@${D}`, kenntnisnahme: { fassung: expect.any(String) } });
    const r2 = await senden(gut({ email: `PAAR@${D}`, namen: 'Sam & Robin', wer: '' }));
    expect(r2.d.text).toBe(r1.d.text);
    const l = await eintraege();
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: e1.id, namen: 'Sam & Robin' });
    expect(l[0].wer).toBeUndefined();
    const glocke = (await db.loadJson<{ eintraege: { art: string; titel: string }[] }>('meldungen--inhaberin'))?.eintraege ?? [];
    const w = glocke.filter(m => m.art === 'warteliste');
    expect(w).toHaveLength(1);
    expect(w[0].titel).toBe('Neue Anfrage auf der Warteliste');
    expect(JSON.stringify(glocke)).not.toContain('paar@');
    expect(JSON.stringify(await db.loadJson('meldungen--partner'))).not.toContain('warteliste');
  });
  it('GET/DELETE nur Inhaber (403 sonst); Inhaber liest und löscht', async () => {
    an();
    const lesen = (wer?: string) => route.GET!(new Request('http://test/api/warteliste', { headers: wer ? { 'x-make-user': wer } : {} }));
    expect((await lesen()).status).toBe(403);
    expect((await lesen('partner')).status).toBe(403);
    const ok = await json(await lesen('inhaberin'));
    expect(ok.status).toBe(200);
    expect(ok.d.eintraege).toHaveLength(1);
    const weg = (wer: string, id: string) => route.DELETE!(new Request('http://test/api/warteliste', { method: 'DELETE', headers: { 'content-type': 'application/json', 'x-make-user': wer }, body: JSON.stringify({ id }) }));
    expect((await weg('partner', ok.d.eintraege[0].id)).status).toBe(403);
    expect((await weg('inhaberin', 'wl-gibt-es-nicht')).status).toBe(404);
    expect((await weg('inhaberin', ok.d.eintraege[0].id)).status).toBe(200);
    expect(await eintraege()).toEqual([]);
  });
});

describe('Löschfrist und Art. 17', () => {
  it('Frist: 12 Monate nach der letzten Änderung', async () => {
    const { fristAufraeumen } = await import('@/lib/warteliste/regeln');
    const e = (id: string, geaendert: string) => ({ id, namen: 'X', email: `${id}@${D}`, kenntnisnahme: { am: geaendert, fassung: 'f' }, angelegt: geaendert, geaendert });
    const r = fristAufraeumen({ eintraege: [e('alt', '2025-11-01T00:00:00Z'), e('neu', '2026-01-01T00:00:00Z')] }, T0);
    expect(r.entfernt).toBe(1);
    expect(r.bestand.eintraege.map(x => x.id)).toEqual(['neu']);
  });
  it('Art. 17: die Warteliste steht in WEITERE_SPEICHER', () => {
    const src = readFileSync(path.join(process.cwd(), 'lib/crm/person-weitere.ts'), 'utf8');
    expect(src).toMatch(/name: 'warteliste', muster: \/\^warteliste\$\//);
  });
});

describe('Middleware: nur genau diese Wege offen', () => {
  let middleware: typeof import('@/middleware').middleware;
  beforeAll(async () => { ({ middleware } = await import('@/middleware')); });
  const offen = (r: Response) => r.headers.get('x-middleware-next') === '1';
  const lauf = (pfad: string, init: { method?: string; headers?: Record<string, string> } = {}) => middleware(new NextRequest(`http://localhost:3001${pfad}`, init as never));

  it('GET /willkommen und POST /api/warteliste offen — nie als jemand', async () => {
    const r = await lauf('/willkommen', { headers: { 'x-make-user': 'inhaberin' } });
    expect(offen(r)).toBe(true);
    expect(r.headers.get('x-middleware-request-x-make-user')).toBeNull();
    expect(offen(await lauf('/api/warteliste', { method: 'POST', headers: { 'content-type': 'application/json' } }))).toBe(true);
  });
  it('Impressum und Datenschutz der Instanz offen (GET), sonst nichts darunter', async () => {
    for (const p of ['/willkommen/impressum', '/willkommen/datenschutz']) {
      expect(offen(await lauf(p)), p).toBe(true);
      expect(offen(await lauf(p, { method: 'POST' })), `POST ${p}`).toBe(false);
    }
    for (const p of ['/willkommen/impressum/x', '/willkommen/impressumx', '/willkommen/datenschutz.html']) expect(offen(await lauf(p)), p).toBe(false);
  });
  it('GET/DELETE /api/warteliste ohne Sitzung zu; Nachbarpfade zu', async () => {
    for (const [pfad, method] of [['/api/warteliste', 'GET'], ['/api/warteliste', 'DELETE'], ['/api/warteliste/x', 'POST'], ['/willkommen/x', 'GET'], ['/willkommenx', 'GET'], ['/api/wartelistex', 'POST']] as const) {
      expect(offen(await lauf(pfad, { method })), `${method} ${pfad}`).toBe(false);
    }
    expect(offen(await lauf('/willkommen', { method: 'POST' }))).toBe(false);
  });
  it('/ ohne Sitzung: mit Landing → /willkommen, sonst wie bisher → /anmelden', async () => {
    const ohne = await lauf('/');
    expect(ohne.headers.get('location') ?? '').toMatch(/\/anmelden/);
    an();
    const mit = await lauf('/');
    expect(new URL(mit.headers.get('location') ?? 'http://x/').pathname).toBe('/willkommen');
  });
});

describe('Preise', () => {
  it('Vorgabe Paar 19,90 €/199 €, Familie 29,90 €/299 € bis 6 Konten, je Instanz änderbar, Unsinn → Vorgabe', async () => {
    const { landingPreise, euroText, jahresVorteil } = await import('@/lib/instanz/landing');
    const v = landingPreise({});
    expect([euroText(v.paar.monatCent), euroText(v.paar.jahrCent), v.paar.konten]).toEqual(['19,90 €', '199 €', 2]);
    expect([euroText(v.familie.monatCent), euroText(v.familie.jahrCent), v.familie.konten]).toEqual(['29,90 €', '299 €', 6]);
    expect(jahresVorteil(v.paar)).toEqual({ monate: 2, prozent: 17 });
    expect(jahresVorteil(v.familie)).toEqual({ monate: 2, prozent: 17 });
    expect(landingPreise({ MAKE_OS_LANDING_PREIS_PAAR_MONAT: '24,90', MAKE_OS_LANDING_PREIS_PAAR_JAHR: '249', MAKE_OS_LANDING_KONTEN_FAMILIE: '8' }))
      .toMatchObject({ paar: { monatCent: 2490, jahrCent: 24900 }, familie: { konten: 8 } });
    expect(landingPreise({ MAKE_OS_LANDING_PREIS_PAAR_MONAT: 'abc', MAKE_OS_LANDING_PREIS_FAMILIE_JAHR: '-5', MAKE_OS_LANDING_KONTEN_PAAR: '1' }))
      .toMatchObject({ paar: { monatCent: 1990, konten: 2 }, familie: { jahrCent: 29900 } });
    // Jahr teurer als zwölf Monate ergibt keinen Sinn → nie mehr als 12 × Monat
    expect(landingPreise({ MAKE_OS_LANDING_PREIS_PAAR_JAHR: '500' }).paar.jahrCent).toBe(19900);
  });
});

describe('Öffentliche Dateien', () => {
  it('nennen nie den Namen der Software und keine Personen aus dem Code', () => {
    for (const f of ['components/landing/Landing.tsx', 'components/landing/WartelisteFormular.tsx', 'components/landing/MakiEinflug.tsx', 'app/willkommen/page.tsx', 'lib/warteliste/regeln.ts', 'components/landing/Rechtsseite.tsx', 'app/willkommen/impressum/page.tsx', 'app/willkommen/datenschutz/page.tsx', 'lib/instanz/landing.ts', 'lib/instanz/rechtsseite-server.ts']) {
      const t = readFileSync(path.join(process.cwd(), f), 'utf8');
      expect(t, f).not.toMatch(/MAKE OS/);
      expect(t, f).not.toMatch(/\b(Kevin|Malin)\b/);
    }
  });
});
