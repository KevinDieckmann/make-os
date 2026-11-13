// Brevo — Newsletter „Als Entwurf an Brevo“ (13.11.): die Ausgabe wird als ENTWURF einer E-Mail-Kampagne angelegt (POST), ein zweiter Klick
// aktualisiert ihn (PUT), solange er in Brevo Entwurf ist; nie `scheduledAt`/`sendNow`. Ohne Einrichtung/Schalter/Liste/Absender → 409.
// Nur volle Mitglieder per Sitzung — Team-Konto (operativ), Konto „nur Business“, Dienstweg, fremder Haushalt → 403. Die Kennung setzt nur der Server.
// Nachgebautes Brevo, kein Netz, erfundene Daten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-newsletter-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-newsletter', MAKE_OS_KEY: 'dienst-test-brevo-newsletter', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let route: { POST: H };
let fake: BrevoFake;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': person });
const post = (kopf: Record<string, string>, body: unknown = { id: 'nl-1' }) =>
  route.POST(new Request('http://localhost/api/brevo/newsletter', { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
const ausgabe = async () => (await (await import('@/lib/crm/speicher')).ladeCrm()).newsletter.find(a => a.id === 'nl-1')!;
const kampagnenAufrufe = () => fake.aufrufe.filter(a => a.pfad.startsWith('/emailCampaigns') && a.methode !== 'GET');

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  route = await import('../app/api/brevo/newsletter/route') as typeof route;
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  api._fetchSetzen(fake.fetch);
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k2', 'malin', 'mitglied', { haushalt: 'test-haus' }),
    konto('k3', 'team1', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business', operativ: true }), konto('k4', 'partner', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business' }),
    konto('k5', 'fremd', 'mitglied', { haushalt: 'anderer-haus' }), konto('k6', 'testkunde', 'mitglied'),
  ], einladungen: [] });
  await db.saveJson('brevo-einstellungen', { newsletterListe: 12, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {}, stufen: {} });
  const crm = (await import('@/lib/crm/speicher')).leererBestand();
  crm.beitraege = [{ id: 'b-1', titel: 'Beitrag <Eins>', kanal: 'linkedin', status: 'veroeffentlicht', link: 'https://example.invalid/b1', wirkung: [], quellen: [], geaendert: '2026-11-01T08:00:00Z' } as never];
  crm.newsletter = [{ id: 'nl-1', titel: 'Ausgabe November', status: 'bereit', inhalt: 'Erster Absatz <b>fett?</b>\n\nZweiter Absatz', beitragIds: ['b-1'], geaendert: '2026-11-01T08:00:00Z' }];
  await db.saveJson('crm', crm);
});

describe('Newsletter als Entwurf an Brevo', () => {
  it('legt einen Entwurf an (POST) — mit Liste, Absender, HTML; nie scheduledAt/sendNow; Kennung am Newsletter', async () => {
    const r = await post(ich('kevin'));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, neu: true, kampagneId: 500 });
    const k = kampagnenAufrufe();
    expect(k).toHaveLength(1);
    expect(k[0]).toMatchObject({ pfad: '/emailCampaigns', methode: 'POST', schluessel: true });
    const koerper = k[0].koerper as Record<string, unknown>;
    expect(Object.keys(koerper).sort()).toEqual(['htmlContent', 'name', 'recipients', 'sender', 'subject']);
    expect(koerper).not.toHaveProperty('scheduledAt');
    expect(koerper).not.toHaveProperty('sendNow');
    expect(koerper.recipients).toEqual({ listIds: [12] });
    expect(koerper.sender).toEqual({ name: 'Beispiel Absender', email: 'news@example.invalid' });
    expect(koerper.subject).toBe('Ausgabe November');
    const html = String(koerper.htmlContent);
    expect(html).toContain('&lt;b&gt;fett?&lt;/b&gt;');
    expect(html).not.toContain('<b>');
    expect(html).toContain('<a href="https://example.invalid/b1">Beitrag &lt;Eins&gt;</a>');
    expect(fake.aufrufe.some(a => /sendNow|schedule/i.test(a.pfad))).toBe(false);
    expect((await ausgabe()).brevoEntwurf?.kampagneId).toBe(500);
    // Kein Schlüssel in der Antwort.
    expect(JSON.stringify(j)).not.toContain(FAKE_SCHLUESSEL);
  });

  it('zweiter Klick: PUT auf denselben Entwurf, keine zweite Kampagne; ist er kein Entwurf mehr → 409, nichts geschrieben', async () => {
    await post(ich('kevin'));
    const r = await post(ich('malin'));
    expect(r.status).toBe(200);
    expect(await r.json()).toMatchObject({ ok: true, neu: false, kampagneId: 500 });
    expect(Object.keys(fake.kampagnen)).toEqual(['500']);
    expect(kampagnenAufrufe().map(a => `${a.methode} ${a.pfad}`)).toEqual(['POST /emailCampaigns', 'PUT /emailCampaigns/500']);
    expect(kampagnenAufrufe()[1].koerper).not.toHaveProperty('sendNow');
    fake.kampagnen['500'].status = 'sent';
    const z = await post(ich('kevin'));
    expect(z.status).toBe(409);
    expect(kampagnenAufrufe()).toHaveLength(2);
  });

  it('in Brevo gelöscht (404) → neuer Entwurf, die Kennung wird ersetzt', async () => {
    await post(ich('kevin'));
    delete fake.kampagnen['500'];
    const r = await post(ich('kevin'));
    expect(await r.json()).toMatchObject({ ok: true, neu: true });
    expect((await ausgabe()).brevoEntwurf?.kampagneId).toBe(500);
    expect(kampagnenAufrufe().map(a => a.methode)).toEqual(['POST', 'POST']);
  });

  it('ohne Einrichtung, ohne BREVO_SCHREIBEN, ohne Liste, ohne Absender, ohne Text, versendet → 409/404 und keine Kampagne', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    expect((await post(ich('kevin'))).status).toBe(409);
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    vi.stubEnv('BREVO_SCHREIBEN', '');
    const aus = await post(ich('kevin'));
    expect(aus.status).toBe(409);
    expect((await aus.json()).fehler).toMatch(/BREVO_SCHREIBEN/);
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await db.saveJson('brevo-einstellungen', { marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {}, stufen: {} });
    expect((await post(ich('kevin'))).status).toBe(409);
    await db.saveJson('brevo-einstellungen', { newsletterListe: 12, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {}, stufen: {} });
    fake.absender = [{ id: 1, email: 'alt@example.invalid', active: false }];
    expect((await post(ich('kevin'))).status).toBe(409);
    fake.absender = [{ id: 2, name: 'B', email: 'news@example.invalid', active: true }];
    expect((await post(ich('kevin'), { id: 'nl-gibt-es-nicht' })).status).toBe(404);
    expect((await post(ich('kevin'), { id: '../x' })).status).toBe(400);
    expect(kampagnenAufrufe()).toHaveLength(0);
  });

  it('nur volle Mitglieder per Sitzung: Team-Konto, „nur Business“, Dienstweg, fremder Haushalt, ohne Haushalt, ohne Sitzung → 401/403', async () => {
    for (const kopf of [ich('team1'), ich('partner'), dienst('kevin'), ich('fremd'), ich('testkunde'), { 'content-type': 'application/json' }]) {
      const r = await post(kopf);
      expect([401, 403]).toContain(r.status);
    }
    expect(fake.aufrufe).toHaveLength(0);
    expect((await ausgabe()).brevoEntwurf).toBeUndefined();
  });

  it('die Kennung setzt nur der Server: der Bestand-Weg übernimmt sie nie aus dem Browser', async () => {
    const S = await import('@/lib/crm/speicher');
    const b = await S.ladeCrm();
    const r = S.wendeCrmAn(b, [{ liste: 'newsletter', op: 'teil', id: 'nl-1', felder: { brevoEntwurf: { kampagneId: 999, am: '2026-11-13T00:00:00Z' } } } as never], '2026-11-13T10:00:00Z', 'kevin');
    expect(r.bestand.newsletter.find(a => a.id === 'nl-1')?.brevoEntwurf).toBeUndefined();
    await post(ich('kevin'));
    const nach = await S.ladeCrm();
    const r2 = S.wendeCrmAn(nach, [{ liste: 'newsletter', op: 'teil', id: 'nl-1', felder: { brevoEntwurf: null, titel: 'Neu' } } as never], '2026-11-13T10:00:00Z', 'kevin');
    expect(r2.bestand.newsletter.find(a => a.id === 'nl-1')?.brevoEntwurf?.kampagneId).toBe(500);
  });
});

describe('Verzeichnis und Empfänger nennen den Newsletter-Entwurf — und passen unter die Grenzen der Säuberer', () => {
  it('VVT „CRM in Brevo“ und Empfänger „Brevo“', async () => {
    const { verarbeitungBrevo } = await import('@/lib/crm/datenschutz');
    const v = verarbeitungBrevo('2026-11-13T10:00:00Z');
    expect(v.zweck).toMatch(/Kampagnen-Entwurf|ENTWURF einer E-Mail-Kampagne/);
    expect(v.daten).toMatch(/Newsletter-Text/);
    // Grenzen von `verarbeitung()` in lib/crm/speicher.ts — darüber würde der Text beim Speichern gekürzt.
    expect(v.zweck.length).toBeLessThanOrEqual(1500);
    expect(v.daten.length).toBeLessThanOrEqual(800);
    expect(v.toms.length).toBeLessThanOrEqual(1500);
    expect(v.loeschfrist.length).toBeLessThanOrEqual(800);
    expect(v.rechtsgrundlage.length).toBeLessThanOrEqual(800);
    const { EMPFAENGER_START, empfaengerPruefen } = await import('@/lib/datenschutz/einrichtung');
    const b = EMPFAENGER_START.find(e => e.id === 'brevo')!;
    expect(b.zweck).toMatch(/Newsletter-Entwürfe|Kampagnen-Entwurf/);
    expect(b.zweck).toMatch(/Brevo-Vorlagen/);
    expect(b.daten).toMatch(/messageId/);
    expect(empfaengerPruefen(b).ok).toBe(true);
  });
});
