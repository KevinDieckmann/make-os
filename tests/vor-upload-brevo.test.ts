// ─── Prüfung vor dem Upload (14.11.): Brevo-Versand — die Lücken neben tests/brevo-vorlagen.test.ts ────────────────────────────────────────
// Kevin: „Nichts darf schief gehen.“ Was brevo-vorlagen.test.ts schon prüft (Art. 18, Werbesperre, rote Ampel, inaktiv, Anwalt, einmalig
// nacheinander, Dienstweg/fremder Haushalt/„nur Business“ 403), steht hier NICHT noch einmal. Neu:
//   (1) Doppelklick GLEICHZEITIG (zwei Anfragen mit derselben anfrageId parallel) → genau EIN Aufruf an Brevo, eine Aktivität
//   (2) Schreibbudget der Stunde voll → kein Aufruf an Brevo, 429 mit klarem Satz, keine Aktivität
//   (3) Team-Konto (operativ, mit Freigabe CRM): seit 14.11. (Kevins Klickrunde) nur an Kontakte SEINER Team-CRM-Sicht — ein fremder Kontakt
//       → 403, nichts gesendet (auch nicht im Prüfmodus); ohne Modul CRM bleibt es bei 403
//   (4) Abmeldung über den Webhook (`unsubscribed`) → der nächste Versand an diese Person ist gesperrt (vorher ging er raus)
// Nachgebautes Brevo (`_fetchSetzen`), `fetch` wirft — nie Netz. Nur erfundene Namen, Adressen @example.invalid.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FAKE_SCHLUESSEL } from './fixtures/brevo-fake';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-vor-upload-brevo-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-vor-upload-brevo';
process.env.MAKE_OS_KEY = 'dienst-test-vor-upload-brevo';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
delete process.env.ANTHROPIC_API_KEY;

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let vs: typeof import('@/lib/brevo/vorlagen-server');
let ss: typeof import('@/lib/brevo/senden-server');
let rs: typeof import('@/lib/brevo/rueckmeldung-server');
let senden: { POST: H };
let webhook: { POST: H };

const TOKEN = 'vor-upload-pruef-token-'.padEnd(40, 'q');
const VORLAGEN = [{ id: 21, name: 'PROBE-01 Kurze Probe', subject: 'Betreff 21', isActive: true, htmlContent: '<p>Hallo {{ params.vorname }}</p>', modifiedAt: '2026-11-01T10:00:00Z' }];

let smtp = 0;
let warteVorAntwort: Promise<void> | null = null;
async function fakeFetch(u: string | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(u));
  const pfad = url.pathname.replace(/^\/v3/, '');
  const methode = init?.method ?? 'GET';
  if (pfad === '/smtp/templates' && methode === 'GET') return new Response(JSON.stringify({ templates: VORLAGEN, count: VORLAGEN.length }), { status: 200 });
  if (pfad === '/smtp/email' && methode === 'POST') {
    smtp++;
    if (warteVorAntwort) await warteVorAntwort;
    return new Response(JSON.stringify({ messageId: `<2026111400${smtp}.vu@smtp-relay.example.invalid>` }), { status: 201 });
  }
  return new Response('{}', { status: 404 });
}

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'vu-haus', ...extra });
const person = (id: string, o: Record<string, unknown> = {}) => ({
  id, vorname: 'Erika', nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'neu', kreis: 'B', aktivitaeten: [], einwilligungen: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...o,
});
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const post = (kopf: Record<string, string>, body: unknown) => senden.POST(new Request('http://localhost/api/brevo/senden', { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
const kontakte = async () => ((await db.loadJson<{ kontakte: { id: string; aktivitaeten: Record<string, unknown>[]; werbesperre?: unknown }[] }>('kontakte'))?.kontakte ?? []);
const aktivitaeten = async (id: string) => (await kontakte()).find(k => k.id === id)!.aktivitaeten.filter(a => a.art === 'mail');
const anfrage = (n: number) => `5a1b2c3d-0000-4000-8000-${String(n).padStart(12, '0')}`;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  vs = await import('@/lib/brevo/vorlagen-server');
  ss = await import('@/lib/brevo/senden-server');
  rs = await import('@/lib/brevo/rueckmeldung-server');
  senden = await import('../app/api/brevo/senden/route') as typeof senden;
  webhook = await import('../app/api/brevo/rueckmeldung/route') as typeof webhook;
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  rs._rmZuruecksetzen();
  smtp = 0;
  warteVorAntwort = null;
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN);
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(fakeFetch as typeof fetch);
  await db.saveJson('konten', { konten: [
    konto('k1', 'pia', 'inhaber'),
    konto('k2', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm', 'aufgaben', 'fulfillment'] } }),
    konto('k3', 'teamohne', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }),
  ], einladungen: [] });
  await db.saveJson('crm', (await import('@/lib/crm/speicher')).leererBestand());
  await db.saveJson('kontakte', { kontakte: [person('c-vu-erika'), person('c-vu-zweite', { vorname: 'Zora' }), person('c-vu-eigen', { vorname: 'Ida', besitzer: 'team' })] });
  await vs.vorlagenAbholen({ person: 'pia' });
});

describe('(1) Doppelklick gleichzeitig', () => {
  it('zwei Anfragen mit derselben anfrageId parallel → genau EIN Aufruf an Brevo, eine Aktivität', async () => {
    let los!: () => void;
    warteVorAntwort = new Promise<void>(r => { los = r; });
    const body = { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(1) };
    const a = post(ich('pia'), body);
    const b = post(ich('pia'), body);
    // Brevo antwortet erst, wenn beide Anfragen unterwegs sind.
    await new Promise(r => setTimeout(r, 50));
    los();
    const [ra, rb] = await Promise.all([a, b]);
    expect(smtp).toBe(1);
    expect([ra.status, rb.status]).toContain(200);
    for (const r of [ra, rb]) expect([200, 409]).toContain(r.status);
    expect(await aktivitaeten('c-vu-erika')).toHaveLength(1);
  });
  it('zwei Klicks mit VERSCHIEDENER anfrageId gleichzeitig an dieselbe Person/Vorlage → höchstens einer geht raus (Riegel je Kontakt+Vorlage)', async () => {
    let los!: () => void;
    warteVorAntwort = new Promise<void>(r => { los = r; });
    const a = post(ich('pia'), { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(2) });
    const b = post(ich('pia'), { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(3) });
    await new Promise(r => setTimeout(r, 50));
    los();
    const st = (await Promise.all([a, b])).map(r => r.status).sort();
    expect(smtp).toBe(1);
    expect(st).toEqual([200, 409]);
    expect(await aktivitaeten('c-vu-erika')).toHaveLength(1);
  });
});

describe('(2) Schreibbudget der Stunde voll', () => {
  it('kein Aufruf an Brevo, 429 mit klarem Satz, keine Aktivität — über die Route und direkt', async () => {
    const { BREVO_SCHREIBBUDGET, SCHREIBEN_JE_STUNDE } = await import('@/lib/brevo/schreibbudget');
    await db.saveJson(BREVO_SCHREIBBUDGET, { beginn: new Date().toISOString(), anfragen: SCHREIBEN_JE_STUNDE, abgewiesen: 0 });
    const r = await post(ich('pia'), { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(4) });
    expect(r.status).toBe(429);
    expect(((await r.json()) as { fehler: string }).fehler).toMatch(/Schreib-Budget.*nichts gesendet/);
    expect(await ss.vorlageSenden({ person: 'pia', kontaktId: 'c-vu-zweite', vorlageId: 21 })).toMatchObject({ ok: false, status: 429 });
    expect(smtp).toBe(0);
    expect(await aktivitaeten('c-vu-erika')).toHaveLength(0);
    expect(await aktivitaeten('c-vu-zweite')).toHaveLength(0);
  });
});

describe('(3) Team-Konto (operativ, auch mit Modul CRM)', () => {
  it('fremder Kontakt (nicht in der Team-CRM-Sicht) → 403 beim Senden und beim Prüfen — nichts gesendet, keine Adresse in der Antwort', async () => {
    for (const body of [{ kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(5) }, { pruefen: true, kontaktId: 'c-vu-erika', vorlageId: 21 }]) {
      const r = await post(ich('team'), body);
      expect(r.status, JSON.stringify(body)).toBe(403);
      expect(await r.text()).not.toContain('@example.invalid');
    }
    expect(smtp).toBe(0);
    expect(await aktivitaeten('c-vu-erika')).toHaveLength(0);
  });
  it('eigener Kontakt der Team-Sicht → geht raus (genau ein Aufruf an Brevo, eine Aktivität)', async () => {
    // Seit 14.11. (Team-Konten: Sicherheit nachgeschärft) nur Vorlagen mit einer Gesellschaft der Freigabe — ohne Angabe 403.
    expect((await post(ich('team'), { kontaktId: 'c-vu-eigen', vorlageId: 21, anfrageId: anfrage(70) })).status).toBe(403);
    expect(smtp).toBe(0);
    const { vorlageGesellschaftenSetzen } = await import('@/lib/brevo/vorlagen-server');
    expect((await vorlageGesellschaftenSetzen({ id: 21, gesellschaften: ['ug'] })).ok).toBe(true);
    const r = await post(ich('team'), { kontaktId: 'c-vu-eigen', vorlageId: 21, anfrageId: anfrage(7) });
    expect(r.status, await r.clone().text()).toBe(200);
    expect(smtp).toBe(1);
    expect(await aktivitaeten('c-vu-eigen')).toHaveLength(1);
  });
  it('Team-Konto OHNE Modul CRM → 403, auch an einen eigenen Kontakt', async () => {
    const r = await post(ich('teamohne'), { kontaktId: 'c-vu-eigen', vorlageId: 21, anfrageId: anfrage(8) });
    expect(r.status).toBe(403);
    expect(smtp).toBe(0);
  });
  it('die Whitelist der Middleware: POST brevo/senden und GET brevo/vorlagen nur mit Modul CRM, Abholen/Vorschau (POST brevo/vorlagen) nie', async () => {
    const { operativApiErlaubt, FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    const alle = [...FREIGABE_MODULE];
    const ohneCrm = alle.filter(m => m !== 'crm');
    expect(operativApiErlaubt('/api/brevo/senden', 'POST', alle)).toBe(true);
    expect(operativApiErlaubt('/api/brevo/vorlagen', 'GET', alle)).toBe(true);
    expect(operativApiErlaubt('/api/brevo/senden', 'POST', ohneCrm)).toBe(false);
    expect(operativApiErlaubt('/api/brevo/vorlagen', 'GET', ohneCrm)).toBe(false);
    expect(operativApiErlaubt('/api/brevo/vorlagen', 'POST', alle)).toBe(false);
    expect(operativApiErlaubt('/api/brevo/senden', 'GET', alle)).toBe(false);
  });
});

describe('(4) Abmeldung über den Webhook sperrt den nächsten Versand', () => {
  it('vorher geht die Mail raus, nach „unsubscribed“ nie wieder — 409 Werbesperre, kein Aufruf an Brevo', async () => {
    const vorher = await post(ich('pia'), { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(6) });
    expect(vorher.status).toBe(200);
    expect(smtp).toBe(1);
    const w = await webhook.POST(new Request('http://localhost/api/brevo/rueckmeldung', {
      method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${TOKEN}`, 'x-forwarded-for': '10.88.0.1' },
      body: JSON.stringify({ event: 'unsubscribed', email: 'c-vu-erika@example.invalid', 'message-id': '<2026111401.vu@smtp-relay.example.invalid>', ts_event: 1_794_000_000 }),
    }));
    expect(w.status).toBe(200);
    await rs.rueckmeldungenAbarbeiten();
    await rs.rueckmeldungenAbarbeiten();
    expect((await kontakte()).find(k => k.id === 'c-vu-erika')!.werbesperre).toBeTruthy();
    const nachher = await post(ich('pia'), { kontaktId: 'c-vu-erika', vorlageId: 21, anfrageId: anfrage(7) });
    expect(nachher.status).toBe(409);
    expect(((await nachher.json()) as { fehler: string }).fehler).toMatch(/Werbesperre/);
    expect(smtp).toBe(1);
    // Auch der Prüfmodus (Rückfrage im Browser) sagt schon nein.
    expect((await post(ich('pia'), { pruefen: true, kontaktId: 'c-vu-erika', vorlageId: 21 })).status).toBe(409);
    // Gegenprobe: die andere Person bekommt ihre Mail weiter.
    expect((await post(ich('pia'), { kontaktId: 'c-vu-zweite', vorlageId: 21, anfrageId: anfrage(8) })).status).toBe(200);
    expect(smtp).toBe(2);
  });
});
