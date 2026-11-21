// Brevo Paket C (13.11.) — Routen: Webhook `/api/brevo/webhook` (offen, aber selbst geprüft: ohne Token aus = 404, falsches/fehlendes Token 401,
// zu groß 413, sonst 200 leer; Felder aus dem Ping zählen nie — Pull-Back) und `/api/brevo/gewonnen` (Sicht X bekommt nichts aus Y: Inhaber und
// volles Mitglied alle Karten, Konto „nur Business“ nur die eigenen, fremder Haushalt/Testkunde/ohne Sitzung 403, Dienstweg 403 — auch mit Person).
// Nachgebautes Brevo, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, deal, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-gewonnen-route-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-gewonnen-route', MAKE_OS_KEY: 'dienst-test-brevo-gewonnen', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let W: typeof import('@/lib/brevo/webhook');
let S: typeof import('@/lib/brevo/gewonnen-server');
let webhook: { POST: H };
let route: { GET: H; POST: H };
let fake: BrevoFake;

const TOKEN = 'webhook-pruef-token-'.padEnd(40, 'y');
const EINSTELLUNGEN = {
  pipelineId: 'p1', newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: { 'nutzer-1': 'team1', 'nutzer-2': 'team2' }, gesellschaft: 'kdv',
  stufen: { 's-offen': { kategorie: 'offen' }, 's-sql': { kategorie: 'sql' }, 's-gew': { kategorie: 'gewonnen' }, 's-ver': { kategorie: 'verloren' } },
};
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person?: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', ...(person ? { 'x-make-person': person } : {}) });
const ping = (body: unknown, kopf: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) =>
  webhook.POST(new Request('http://localhost/api/brevo/webhook', { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const get = (kopf: Record<string, string>) => route.GET(new Request('http://localhost/api/brevo/gewonnen', { headers: kopf }));
const post = (kopf: Record<string, string>, body: unknown) => route.POST(new Request('http://localhost/api/brevo/gewonnen', { method: 'POST', headers: kopf, body: typeof body === 'string' ? body : JSON.stringify(body) }));
const karten = async (kopf: Record<string, string>) => ((await (await get(kopf)).json()).karten ?? []) as { id: string; dealId: string; geaendert: string; status: string }[];

/** Die Arbeit des Webhooks läuft nach der Antwort — warten, bis sie geschehen ist (höchstens 5 s). */
async function warteAuf(f: () => Promise<boolean>): Promise<boolean> {
  for (let i = 0; i < 50; i++) { if (await f()) return true; await new Promise(r => setTimeout(r, 100)); }
  return false;
}

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  W = await import('@/lib/brevo/webhook');
  S = await import('@/lib/brevo/gewonnen-server');
  webhook = await import('../app/api/brevo/webhook/route') as typeof webhook;
  route = await import('../app/api/brevo/gewonnen/route') as typeof route;
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  W._webhookZuruecksetzen();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN);
  vi.stubEnv('BREVO_SCHREIBEN', '');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake({ deals: [deal('d1', 's-gew', 5000, '2026-11-01'), deal('d2', 's-sql', 3000, '2026-11-02'), { ...deal('d3', 's-gew', 800, '2026-11-03'), attributes: { ...deal('d3', 's-gew', 800, '2026-11-03').attributes, deal_owner: 'nutzer-2' } }] });
  api._fetchSetzen(fake.fetch);
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k2', 'malin', 'mitglied', { haushalt: 'test-haus' }),
    konto('k3', 'team1', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business' }), konto('k4', 'team2', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business' }),
    konto('k5', 'fremd', 'mitglied', { haushalt: 'anderer-haus' }), konto('k6', 'testkunde', 'mitglied'),
  ], einladungen: [] });
  await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
  await db.saveJson('crm', (await import('@/lib/crm/speicher')).leererBestand());
  const { SEED } = await import('@/lib/finanzen/finanzplan-bestand');
  await db.saveJson('finanzplan', SEED);
  await db.saveJson('liquiplan', { posten: [] });
});

describe('Webhook /api/brevo/webhook', () => {
  it('ohne Token (oder zu kurz) bzw. ohne Schlüssel: aus — 404, keine Anfrage an Brevo', async () => {
    for (const t of ['', 'zu-kurz']) {
      vi.stubEnv('BREVO_WEBHOOK_TOKEN', t);
      expect((await ping({ id: 'd1' })).status).toBe(404);
    }
    vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN);
    vi.stubEnv('BREVO_API_KEY', '');
    expect((await ping({ id: 'd1' })).status).toBe(404);
    expect(fake.aufrufe).toHaveLength(0);
  });

  it('fehlendes oder falsches Token → 401 leer, gezählt, nichts gelesen', async () => {
    for (const kopf of <Record<string, string>[]>[{}, { authorization: `Bearer ${TOKEN}-falsch` }, { authorization: TOKEN }, { authorization: `Basic ${TOKEN}` }]) {
      const r = await ping({ id: 'd1' }, kopf);
      expect(r.status).toBe(401);
      expect(await r.text()).toBe('');
    }
    expect(W.webhookZaehler().abgelehnt).toBe(4);
    await new Promise(r => setTimeout(r, 200));
    expect(fake.aufrufe).toHaveLength(0);
    expect(await db.loadJson('brevo-gewonnen--test-haus')).toBeNull();
  });

  it('Körper über 64 KB → 413', async () => {
    expect((await ping({ id: 'd1', fuell: 'x'.repeat(70 * 1024) })).status).toBe(413);
  });

  it('Pull-Back: der Ping behauptet „gewonnen“, Brevo sagt „SQL“ → keine Karte; echter Gewinn → EINE Karte mit den Werten aus Brevo', async () => {
    const r = await ping({ id: 'd2', deal_stage: 's-gew', amount: 999_999, deal_name: 'Erfunden' });
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('');
    expect(await warteAuf(async () => fake.aufrufe.some(a => a.pfad === '/crm/deals/d2'))).toBe(true);
    await new Promise(r => setTimeout(r, 300));
    expect(Object.keys((await S.ladeGewonnen()).karten)).toHaveLength(0);

    expect((await ping({ id: 'd1', amount: 1, deal_name: 'Erfunden' })).status).toBe(200);
    expect(await warteAuf(async () => Object.keys((await S.ladeGewonnen()).karten).length === 1)).toBe(true);
    const k = Object.values((await S.ladeGewonnen()).karten)[0];
    expect(k).toMatchObject({ dealId: 'd1', betrag: 5000, dealName: 'Auftrag Beispiel GmbH d1' });
    // Derselbe Ping noch einmal: angenommen, aber gebremst bzw. idempotent — nie eine zweite Karte.
    expect((await ping({ id: 'd1' })).status).toBe(200);
    W._webhookZuruecksetzen();
    expect((await ping({ id: 'd1' })).status).toBe(200);
    await new Promise(r => setTimeout(r, 500));
    expect(Object.keys((await S.ladeGewonnen()).karten)).toHaveLength(1);
  });

  it('Schalter „CRM in Brevo“ aus → gültiger Ping legt nichts an', async () => {
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, crmQuelle: 'make' });
    expect((await ping({ id: 'd1' })).status).toBe(200);
    await new Promise(r => setTimeout(r, 400));
    expect(fake.aufrufe).toHaveLength(0);
    expect(await db.loadJson('brevo-gewonnen--test-haus')).toBeNull();
  });
});

describe('/api/brevo/gewonnen — Sicht X bekommt nichts aus Y', () => {
  beforeEach(async () => {
    expect(await S.gewonnenPruefen('d1')).toBe('neu');
    expect(await S.gewonnenPruefen('d3')).toBe('neu');
  });

  it('Inhaber und volles Mitglied: alle Karten; „nur Business“: nur die, für die das Konto zuständig ist', async () => {
    expect((await karten(ich('kevin'))).map(k => k.dealId).sort()).toEqual(['d1', 'd3']);
    expect((await karten(ich('malin'))).map(k => k.dealId).sort()).toEqual(['d1', 'd3']);
    expect((await karten(ich('team1'))).map(k => k.dealId)).toEqual(['d1']);
    const t2 = await get(ich('team2'));
    const text = await t2.text();
    expect(JSON.parse(text).karten.map((k: { dealId: string }) => k.dealId)).toEqual(['d3']);
    expect(text).not.toContain('d1');
  });

  it('fremder Haushalt, Testkunde ohne Haushalt, ohne Sitzung, Dienstweg (auch mit Person) → 403, keine Karte in der Antwort', async () => {
    for (const kopf of [ich('fremd'), ich('testkunde'), {}, dienst(), dienst('kevin')]) {
      const r = await get(kopf);
      expect(r.status).toBe(403);
      const text = await r.text();
      expect(text).not.toContain('Beispiel');
      expect(text).not.toContain('karten');
    }
  });

  it('POST: fremde Karte für „nur Business“ 404; fremder Haushalt/Dienstweg 403; nichts angelegt', async () => {
    const d1 = (await karten(ich('kevin'))).find(k => k.dealId === 'd1')!;
    expect((await post(ich('team2'), { aktion: 'starten', id: d1.id, stand: d1.geaendert })).status).toBe(404);
    expect((await post(ich('fremd'), { aktion: 'starten', id: d1.id, stand: d1.geaendert })).status).toBe(403);
    expect((await post(dienst('kevin'), { aktion: 'starten', id: d1.id, stand: d1.geaendert })).status).toBe(403);
    expect((await post(dienst(), { aktion: 'verwerfen', id: d1.id, stand: d1.geaendert })).status).toBe(403);
    expect((await post(ich('kevin'), { aktion: 'loeschen', id: d1.id })).status).toBe(400);
    expect((await post(ich('kevin'), '{kaputt')).status).toBe(400);
    expect((await post(ich('kevin'), { aktion: 'starten', id: d1.id, stand: 'x'.repeat(20 * 1024) })).status).toBe(413);
    expect((await (await import('@/lib/crm/speicher')).ladeCrm()).mandate).toHaveLength(0);
    expect((await karten(ich('kevin'))).every(k => k.status === 'offen')).toBe(true);
  });

  it('das zuständige Konto „nur Business“ startet seine Karte; Privat-Gesellschaft → 403; danach sieht der Inhaber sie „gestartet“', async () => {
    const eigen = (await karten(ich('team1')))[0];
    expect((await post(ich('team1'), { aktion: 'starten', id: eigen.id, stand: eigen.geaendert, gesellschaft: 'kdc' })).status).toBe(403);
    const r = await post(ich('team1'), { aktion: 'starten', id: eigen.id, stand: eigen.geaendert, gesellschaft: 'kdv' });
    expect(r.status).toBe(200);
    expect((await r.json()).karte).toMatchObject({ status: 'gestartet', gestartet: { von: 'team1' } });
    expect((await karten(ich('kevin'))).find(k => k.id === eigen.id)!.status).toBe('gestartet');
    expect((await (await import('@/lib/crm/speicher')).ladeCrm()).mandate.filter(m => m.id === S.mandatIdFuer('test-haus', 'd1'))).toHaveLength(1);
  }, 60_000);

  it('volles Mitglied verwirft eine Karte (mit Stand), veralteter Stand → 409', async () => {
    const k = (await karten(ich('malin'))).find(x => x.dealId === 'd3')!;
    expect((await post(ich('malin'), { aktion: 'verwerfen', id: k.id, stand: 'alt' })).status).toBe(409);
    expect((await post(ich('malin'), { aktion: 'verwerfen', id: k.id, stand: k.geaendert })).status).toBe(200);
    expect((await karten(ich('team2')))[0].status).toBe('verworfen');
  });
});
