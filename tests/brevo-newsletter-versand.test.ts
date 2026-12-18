// Brevo als Versand (14.11.) — Newsletter per Klick: Test-Mail NUR an die eigene Konto-Adresse, „Jetzt versenden“ nur mit Schalter, nur Entwurf,
// nur mit Abgleich ≤ 24 h und bestätigter Empfängerzahl, doppelklick-sicher (anfrageId → genau EIN sendNow); Team, „nur Business“, Dienstweg → 403
// (Takt/Manni/Werkstatt laufen über den Dienstweg); danach liest der Takt sparsam die Kennzahlen. Nachgebautes Brevo, kein Netz, erfundene Daten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-nl-versand-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-nl-versand', MAKE_OS_KEY: 'dienst-test-brevo-nl-versand', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let V: typeof import('@/lib/brevo/newsletter-versand-server');
let route: { POST: H };
let fake: BrevoFake;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': person });
const post = (kopf: Record<string, string>, body: Record<string, unknown>) =>
  route.POST(new Request('http://localhost/api/brevo/newsletter', { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
const ausgabe = async () => (await (await import('@/lib/crm/speicher')).ladeCrm()).newsletter.find(a => a.id === 'nl-1')!;
const sendNow = () => fake.aufrufe.filter(a => /\/sendNow$/.test(a.pfad));
const EINSTELLUNGEN = { newsletterListe: 12, newsletterVersand: true, marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {}, stufen: {} };
const senden = (kopf: Record<string, string>, x: Record<string, unknown> = {}) =>
  post(kopf, { aktion: 'senden', id: 'nl-1', anfrageId: 'anfrage-0001', bestaetigt: true, empfaenger: 140, ...x });
const DOI = { kanal: 'newsletter', grundlage: 'einwilligung', erteiltAm: '2026-11-01', zeitpunkt: '2026-11-01T10:00:00Z', erfasstVon: 'formular', wortlaut: 'Ja, Newsletter.', belegRef: 'newsletter:a1' };
/** Abgleich vor `vor` ms festhalten (wie es `empfaengerAbgleichen` tut) — die Kartei trägt die Empfängerin mit Double-Opt-in (Nachprüfung vor sendNow). */
const abgeglichen = async (vor = 60_000) => {
  await db.saveJson('kontakte', { kontakte: [{ id: 'c-1', vorname: 'Erika', nachname: 'Beispiel', email: 'c-1@example.invalid', stufe: 'neu', aktivitaeten: [], einwilligungen: [DOI] }] });
  await abgleichFesthalten(vor);
};
const abgleichFesthalten = (vor: number) => db.saveJson('brevo-newsletter-liste', {
  eintraege: { 'c-1': { email: 'c-1@example.invalid', liste: 12, seit: '2026-11-01' } },
  letzterAbgleich: { am: new Date(Date.now() - vor).toISOString(), von: 'kevin', liste: 12, empfaenger: 1, hinzu: 1, runter: 0 },
});

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  V = await import('@/lib/brevo/newsletter-versand-server');
  route = await import('../app/api/brevo/newsletter/route') as typeof route;
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  api._fetchSetzen(fake.fetch);
  V._kennzahlenTaktZuruecksetzen();
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k2', 'malin', 'mitglied', { haushalt: 'test-haus' }),
    konto('k3', 'team1', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business', operativ: true }), konto('k4', 'partner', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business' }),
    konto('k5', 'fremd', 'mitglied', { haushalt: 'anderer-haus' }), konto('k6', 'testkunde', 'mitglied'),
  ], einladungen: [] });
  await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
  const crm = (await import('@/lib/crm/speicher')).leererBestand();
  crm.newsletter = [{ id: 'nl-1', titel: 'Ausgabe November', status: 'bereit', inhalt: 'Erster Absatz\n\nZweiter Absatz', beitragIds: [], geaendert: '2026-11-01T08:00:00Z' }];
  await db.saveJson('crm', crm);
  // Der Entwurf liegt schon in Brevo (über den vorhandenen Weg „Als Entwurf an Brevo“).
  expect((await post(ich('kevin'), { id: 'nl-1' })).status).toBe(200);
  fake.aufrufe.length = 0;
});

describe('Test-Mail', () => {
  it('geht NUR an die eigene Konto-Adresse — eine Adresse aus der Anfrage wird nie genommen; Antwort nur maskiert', async () => {
    const r = await post(ich('malin'), { aktion: 'test', id: 'nl-1', emailTo: ['fremd@example.invalid'], an: 'fremd@example.invalid' });
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(fake.testMails).toEqual([{ id: '500', an: ['malin@example.invalid'] }]);
    expect(JSON.stringify(j)).not.toContain('malin@example.invalid');
    expect(j.an).toMatch(/\*/);
    expect(sendNow()).toHaveLength(0);
    expect((await ausgabe()).status).toBe('bereit');
  });
  it('braucht keinen Abgleich, aber den Schalter; abgelehnte Adresse → 409 mit klarem Satz', async () => {
    fake.testGesperrt.add('kevin@example.invalid');
    const r = await post(ich('kevin'), { aktion: 'test', id: 'nl-1' });
    expect(r.status).toBe(409);
    expect((await r.json()).fehler).toMatch(/Kontakt in einer Liste/);
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, newsletterVersand: undefined });
    expect((await post(ich('kevin'), { aktion: 'test', id: 'nl-1' })).status).toBe(409);
    expect(fake.testMails).toHaveLength(0);
  });
});

describe('Jetzt versenden', () => {
  it('mit Schalter, Entwurf, frischem Abgleich und bestätigter Zahl: genau EIN sendNow, Ausgabe „versendet“, Doppelklick wirkt nicht doppelt', async () => {
    await abgeglichen();
    const lage = await post(ich('kevin'), { aktion: 'versand-lage', id: 'nl-1' });
    expect(await lage.json()).toEqual({ ok: true, empfaenger: 140, ausMakeOs: 1 });
    const [a, b] = await Promise.all([senden(ich('kevin')), senden(ich('kevin'))]);
    const c = await senden(ich('kevin'));
    expect(sendNow()).toHaveLength(1);
    expect(sendNow()[0]).toMatchObject({ methode: 'POST', pfad: '/emailCampaigns/500/sendNow' });
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(c.status).toBe(200);
    expect((await c.json())).toMatchObject({ ok: true, empfaenger: 140 });
    const x = await ausgabe();
    expect(x.status).toBe('versendet');
    expect(x.brevoEntwurf).toMatchObject({ kampagneId: 500, empfaenger: 140, versendetAm: expect.any(String) });
    // Neue anfrageId nach dem Versand: abgelehnt, kein zweiter Versand.
    expect((await senden(ich('malin'), { anfrageId: 'anfrage-0002' })).status).toBe(409);
    // Der Entwurf-Weg fasst eine versendete Ausgabe nicht mehr an.
    expect((await post(ich('kevin'), { id: 'nl-1' })).status).toBe(409);
    expect(sendNow()).toHaveLength(1);
  });

  it('409 ohne Schalter, ohne (frischen) Abgleich, wenn die Kampagne kein Entwurf mehr ist, bei geänderter Liste oder Ausgabe — nie ein sendNow', async () => {
    let n = 0;
    const nr = () => `anfrage-n${String(++n).padStart(4, '0')}`;
    // ohne Schalter
    await abgeglichen();
    await db.saveJson('brevo-einstellungen', { ...EINSTELLUNGEN, newsletterVersand: undefined });
    const aus = await senden(ich('kevin'), { anfrageId: nr() });
    expect(aus.status).toBe(409);
    expect((await aus.json()).fehler).toMatch(/Newsletter über Brevo versenden/);
    await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
    // ohne Abgleich bzw. älter als 24 h
    await db.saveJson('brevo-newsletter-liste', {});
    const ohne = await senden(ich('kevin'), { anfrageId: nr() });
    expect(ohne.status).toBe(409);
    expect((await ohne.json()).fehler).toMatch(/Erst Empfänger abgleichen/);
    await abgeglichen(25 * 3600_000);
    expect((await senden(ich('kevin'), { anfrageId: nr() })).status).toBe(409);
    await abgeglichen();
    // Liste hat sich geändert (bestätigt 139, Brevo meldet 140)
    const anders = await senden(ich('kevin'), { anfrageId: nr(), empfaenger: 139 });
    expect(anders.status).toBe(409);
    expect((await anders.json()).fehler).toMatch(/erneut bestätigen/);
    // ohne Bestätigung / ohne anfrageId
    expect((await senden(ich('kevin'), { anfrageId: nr(), bestaetigt: false })).status).toBe(400);
    expect((await senden(ich('kevin'), { anfrageId: undefined })).status).toBe(400);
    // Ausgabe nach dem Übertragen geändert → erst Entwurf aktualisieren
    const S = await import('@/lib/crm/speicher');
    await S.aendereCrm(b => ({ ...b, newsletter: b.newsletter.map(x => ({ ...x, inhalt: `${x.inhalt}\n\nNachtrag` })) }), { art: 'system' });
    const geaendert = await senden(ich('kevin'), { anfrageId: nr() });
    expect(geaendert.status).toBe(409);
    expect((await geaendert.json()).fehler).toMatch(/Entwurf in Brevo aktualisieren/);
    expect((await post(ich('kevin'), { id: 'nl-1' })).status).toBe(200);
    // Kampagne in Brevo kein Entwurf mehr (z. B. dort geplant)
    fake.kampagnen['500'].status = 'queued';
    const kein = await senden(ich('kevin'), { anfrageId: nr() });
    expect(kein.status).toBe(409);
    expect((await kein.json()).fehler).toMatch(/kein Entwurf/);
    expect(sendNow()).toHaveLength(0);
    expect((await ausgabe()).status).toBe('bereit');
  });

  it('Team-Konto, „nur Business“, fremder Haushalt, ohne Haushalt und der Dienstweg (Takt, Manni, Werkstatt) → 401/403, nie ein Aufruf', async () => {
    await abgeglichen();
    for (const kopf of [ich('team1'), ich('partner'), ich('fremd'), ich('testkunde'), dienst('kevin'), dienst('malin'), { 'content-type': 'application/json' }]) {
      for (const aktion of ['senden', 'test', 'versand-lage']) {
        const r = await post(kopf, { aktion, id: 'nl-1', anfrageId: 'anfrage-fremd1', bestaetigt: true, empfaenger: 140 });
        expect([401, 403]).toContain(r.status);
      }
    }
    expect(fake.aufrufe).toHaveLength(0);
    expect(fake.testMails).toHaveLength(0);
  });

  it('`sendNow`/`sendTest` stehen nur im Versand-Modul (kein Takt, kein Manni-Werkzeug, keine Werkstatt)', () => {
    const wurzel = path.resolve(__dirname, '..');
    const treffer = execSync('grep -rlE "/sendNow|/sendTest" lib app components || true', { cwd: wurzel }).toString().trim().split('\n').filter(Boolean).sort();
    expect(treffer).toEqual(['lib/brevo/newsletter-versand-server.ts']);
    expect(readFileSync(path.join(wurzel, 'lib/brevo/takt.ts'), 'utf8')).not.toMatch(/newsletterSenden|newsletterTestMail/);
  });
});

describe('Kennzahlen nach dem Versand (Takt)', () => {
  it('liest stündlich in den ersten 7 Tagen nur Zahlen und legt sie an die Ausgabe', async () => {
    await abgeglichen();
    expect((await senden(ich('kevin'))).status).toBe(200);
    fake.statistik['500'] = { delivered: 130, uniqueViews: 61, uniqueClicks: 12, unsubscriptions: 2, hardBounces: 3, softBounces: 4, sent: 140 };
    fake.aufrufe.length = 0;
    const t0 = Date.now();
    expect(await V.newsletterKennzahlenImTakt(t0)).toBe(1);
    expect(fake.aufrufe).toEqual([expect.objectContaining({ methode: 'GET', pfad: '/emailCampaigns/500' })]);
    const k = (await ausgabe()).brevoEntwurf!;
    expect(k.kennzahlen).toEqual({ zugestellt: 130, geoeffnet: 61, geklickt: 12, abmeldungen: 2, ruecklaeufer: 7 });
    expect(JSON.stringify(k)).not.toContain('@');
    // Gedrosselt: innerhalb von 10 Min. nichts, nach 10 Min. aber vor 1 h auch nichts (nicht fällig), nach 1 h wieder.
    expect(await V.newsletterKennzahlenImTakt(t0 + 5 * 60_000)).toBe(0);
    expect(await V.newsletterKennzahlenImTakt(t0 + 20 * 60_000)).toBe(0);
    fake.statistik['500'].uniqueClicks = 20;
    expect(await V.newsletterKennzahlenImTakt(t0 + 61 * 60_000)).toBe(1);
    expect((await ausgabe()).brevoEntwurf!.kennzahlen!.geklickt).toBe(20);
    // Nach 7 Tagen (+1 h) nicht mehr.
    V._kennzahlenTaktZuruecksetzen();
    fake.aufrufe.length = 0;
    expect(await V.newsletterKennzahlenImTakt(t0 + 8 * 86_400_000)).toBe(0);
    expect(fake.aufrufe).toHaveLength(0);
  });
  it('ohne versendete Ausgabe: kein Aufruf an Brevo, nichts geschrieben', async () => {
    expect(await V.newsletterKennzahlenImTakt()).toBe(0);
    expect(fake.aufrufe).toHaveLength(0);
  });
  it('rein: `kennzahlenAus` nimmt nur Zahlen, `kennzahlenFaellig` höchstens drei, älteste Lesung zuerst', () => {
    expect(V.kennzahlenAus({ statistics: { globalStats: { delivered: '5', uniqueViews: -1, hardBounces: 1 } } })).toEqual({ zugestellt: 5, geoeffnet: 0, geklickt: 0, abmeldungen: 0, ruecklaeufer: 1 });
    expect(V.kennzahlenAus({})).toBeNull();
    const jetzt = Date.parse('2026-11-14T12:00:00Z');
    const a = (id: string, gelesen?: string) => ({ id, titel: id, status: 'versendet' as const, inhalt: '', beitragIds: [], geaendert: '', brevoEntwurf: { kampagneId: 1, am: '', versendetAm: '2026-11-13T12:00:00Z', ...(gelesen ? { kennzahlenAm: gelesen } : {}) } });
    const f = V.kennzahlenFaellig([a('x', '2026-11-14T11:30:00Z'), a('a'), a('b', '2026-11-14T09:00:00Z'), a('c', '2026-11-14T10:00:00Z'), a('d', '2026-11-14T10:30:00Z')], jetzt);
    expect(f.map(x => x.id)).toEqual(['a', 'b', 'c']);
  });
});
