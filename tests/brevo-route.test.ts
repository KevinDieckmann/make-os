// Brevo Paket A (13.11.) — Route /api/brevo: Sicht X bekommt nichts aus Y (fremder Haushalt, Testkunde ohne Haushalt, Dienstweg ohne Person),
// Einstellungen nur ein Inhaber per Sitzung (Mitglied 403, Dienstweg 403 (P5)), Stand → 409, Abgleich nur eingerichtet, nie der Schlüssel in
// einer Antwort. Nachgebautes Brevo, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brevoFake, deal, FAKE_SCHLUESSEL } from './fixtures/brevo-fake';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-brevo-route-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-brevo-route';
process.env.MAKE_OS_KEY = 'dienst-test-brevo';

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let route: { GET: H; POST: H };

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt?: string) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...(haushalt ? { haushalt } : {}) });
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person?: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', ...(person ? { 'x-make-person': person } : {}) });
const get = (kopf: Record<string, string>) => route.GET(new Request('http://localhost/api/brevo', { headers: kopf }));
const post = (kopf: Record<string, string>, body: unknown) => route.POST(new Request('http://localhost/api/brevo', { method: 'POST', headers: kopf, body: typeof body === 'string' ? body : JSON.stringify(body) }));

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  route = await import('../app/api/brevo/route') as typeof route;
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(brevoFake({ deals: [deal('d1', 's-sql', 1000, '2026-11-10')] }).fetch);
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', 'test-haus'), konto('k2', 'malin', 'mitglied', 'test-haus'),
    konto('k3', 'fremd', 'mitglied', 'anderer-haus'), konto('k4', 'testkunde', 'mitglied'),
  ], einladungen: [] });
});

describe('Lesen (GET)', () => {
  it('Haushalt des Inhabers: Zustand und Einstellungen — der Schlüssel nie, nur der Name fehlender Variablen', async () => {
    const r = await get(ich('malin'));
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).not.toContain(FAKE_SCHLUESSEL);
    const j = JSON.parse(text);
    expect(j).toMatchObject({ ok: true, konfiguriert: true, fehlt: [], zustand: 'nie', tage: [], kennzahlen: [] });
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await (await get(ich('kevin'))).json()).toMatchObject({ konfiguriert: false, fehlt: ['BREVO_API_KEY'] });
  });
  it('Sicht „fremder Haushalt“, Testkunde ohne Haushalt, ohne Sitzung, Dienstweg ohne Person → 403, nichts aus Brevo', async () => {
    for (const kopf of [ich('fremd'), ich('testkunde'), {}, dienst()]) {
      const r = await get(kopf);
      expect(r.status).toBe(403);
      const text = await r.text();
      expect(text).not.toContain('konfiguriert');
      expect(text).not.toContain('einstellungen');
    }
  });
});

describe('Einstellungen (POST)', () => {
  const ein = { pipelineId: 'p1', stufen: { 's-sql': { kategorie: 'sql' } }, nutzer: { 'u-1': 'malin' } };
  const stand = async () => (await (await get(ich('kevin'))).json()).stand as string;

  it('nur ein Inhaber per Sitzung — Mitglied 403, fremder Haushalt 403, Dienstweg 403 (auch mit Person, P5)', async () => {
    const s = await stand();
    expect((await post(ich('malin'), { aktion: 'einstellungen', einstellungen: ein, stand: s })).status).toBe(403);
    expect((await post(ich('fremd'), { aktion: 'einstellungen', einstellungen: ein, stand: s })).status).toBe(403);
    expect((await post(dienst('kevin'), { aktion: 'einstellungen', einstellungen: ein, stand: s })).status).toBe(403);
    expect((await post(dienst(), { aktion: 'einstellungen', einstellungen: ein, stand: s })).status).toBe(403);
    expect(await db.loadJson('brevo-einstellungen')).toBeNull();
  });
  it('mit Stand gespeichert; ohne oder veraltet → 409 mit dem aktuellen Stand', async () => {
    expect((await post(ich('kevin'), { aktion: 'einstellungen', einstellungen: ein })).status).toBe(409);
    const s = await stand();
    const r = await post(ich('kevin'), { aktion: 'einstellungen', einstellungen: ein, stand: s });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.einstellungen).toMatchObject({ pipelineId: 'p1', nutzer: { 'u-1': 'malin' } });
    const alt = await post(ich('kevin'), { aktion: 'einstellungen', einstellungen: { ...ein, pipelineId: 'p2' }, stand: s });
    expect(alt.status).toBe(409);
    expect((await alt.json()).stand).toBe(j.stand);
  });
  it('Nutzer-Zuordnung nur auf Konten des eigenen Haushalts; Ungültiges 400, zu groß 413', async () => {
    const s = await stand();
    expect((await post(ich('kevin'), { aktion: 'einstellungen', einstellungen: { ...ein, nutzer: { 'u-1': 'fremd' } }, stand: s })).status).toBe(400);
    expect((await post(ich('kevin'), { aktion: 'einstellungen', einstellungen: { stufen: { a: { kategorie: 'nix' } } }, stand: s })).status).toBe(400);
    expect((await post(ich('kevin'), JSON.stringify({ aktion: 'einstellungen', einstellungen: { marketingWerte: ['x'.repeat(70 * 1024)] }, stand: s }))).status).toBe(413);
    expect((await post(ich('kevin'), { aktion: 'loeschen' })).status).toBe(400);
  });
});

describe('Abgleich (POST)', () => {
  it('nicht eingerichtet → 409 mit dem Namen der fehlenden Variable', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    const r = await post(ich('malin'), { aktion: 'abgleichen' });
    expect(r.status).toBe(409);
    expect(await r.json()).toMatchObject({ fehlt: ['BREVO_API_KEY'] });
  });
  it('Person im Haushalt stößt an — Antwort mit Kennzahlen, ohne Schlüssel, ohne Namen aus Brevo', async () => {
    const r = await post(ich('malin'), { aktion: 'abgleichen' });
    expect(r.status).toBe(200);
    const text = await r.text();
    for (const verboten of [FAKE_SCHLUESSEL, 'Erika', 'Beispiel GmbH']) expect(text).not.toContain(verboten);
    const j = JSON.parse(text);
    expect(j.lauf).toMatchObject({ ok: true });
    expect(j.zustand).toBe('ok');
    expect(j.kennzahlen.length).toBeGreaterThan(10);
  });
  it('fremder Haushalt, Testkunde, Dienstweg ohne Person → 403, keine Anfrage an Brevo', async () => {
    const f = brevoFake();
    api._fetchSetzen(f.fetch);
    for (const kopf of [ich('fremd'), ich('testkunde'), dienst()]) expect((await post(kopf, { aktion: 'abgleichen' })).status).toBe(403);
    expect(f.aufrufe).toHaveLength(0);
  });
});
