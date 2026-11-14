// Sackgassen geschlossen (14.11., Branch brevo-sack) — Newsletter: (M5) sendNow ohne klare Antwort (Zeitüberschreitung/5xx) → „unklar“ an der
// Ausgabe, NIE ein zweites sendNow; der Takt klärt über GET der Kampagne (versendet → `versendetAm` + Kennzahlen; noch Entwurf nach der Wartezeit →
// Knopf geht wieder). Nachprüfung: wer seit dem Abgleich nicht mehr auf die Liste gehört (Werbesperre, Widerruf, Art. 18), stoppt den Versand (409).
// Nachgebautes Brevo, kein Netz, erfundene Daten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-sack-nl-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-sack-nl', MAKE_OS_KEY: 'dienst-test-brevo-sack-nl', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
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


/** sendNow geht an Brevo (oder nicht) — die Antwort kommt aber als 504 zurück. */
const ohneAntwort = (brevoSendet: boolean) => {
  let versuche = 0;
  api._fetchSetzen(async (u, init) => {
    if (/\/sendNow$/.test(new URL(u).pathname)) {
      versuche++;
      if (brevoSendet) await fake.fetch(u, init); else fake.aufrufe.push({ pfad: new URL(u).pathname.replace(/^\/v3/, ''), query: {}, schluessel: true, methode: 'POST' });
      return new Response(JSON.stringify({ message: 'Gateway Timeout' }), { status: 504 });
    }
    return fake.fetch(u, init);
  });
  return () => versuche;
};
const MIN = 60_000;

describe('M5 — unklarer Versand', () => {
  it('Brevo hat versendet, antwortet aber nicht: „unklar“, kein zweites sendNow; der Takt setzt versendetAm + Kennzahlen', async () => {
    await abgeglichen();
    const versuche = ohneAntwort(true);
    const r = await senden(ich('kevin'));
    expect(r.status).toBe(504);
    expect((await r.json()).fehler).toMatch(/unklar/);
    let x = await ausgabe();
    expect(x.status).not.toBe('versendet');
    expect(x.brevoEntwurf?.unklar).toMatchObject({ empfaenger: 140 });
    const am = x.brevoEntwurf!.unklar!.am;
    // Neuer Klick (neue anfrageId): fragt bei Brevo nach — nie ein zweites sendNow.
    const zweiter = await senden(ich('malin'), { anfrageId: 'anfrage-0002' });
    expect(zweiter.status).toBe(409);
    expect((await zweiter.json()).fehler).toMatch(/doch versendet/);
    expect(versuche()).toBe(1);
    x = await ausgabe();
    expect(x.status).toBe('versendet');
    expect(x.brevoEntwurf).toMatchObject({ versendetAm: am, empfaenger: 140 });
    expect(x.brevoEntwurf?.unklar).toBeUndefined();
    expect(sendNow()).toHaveLength(1);
  });

  it('der Takt klärt ohne Klick: Kampagne nicht mehr Entwurf → versendet mit den Zahlen aus Brevo', async () => {
    await abgeglichen();
    ohneAntwort(true);
    expect((await senden(ich('kevin'))).status).toBe(504);
    fake.statistik['500'] = { delivered: 130, uniqueViews: 61, uniqueClicks: 12, unsubscriptions: 2, hardBounces: 4, softBounces: 3 };
    expect(await V.newsletterKennzahlenImTakt(Date.now() + MIN)).toBeGreaterThanOrEqual(1);
    const x = await ausgabe();
    expect(x.status).toBe('versendet');
    expect(x.brevoEntwurf?.unklar).toBeUndefined();
    expect(x.brevoEntwurf?.kennzahlen).toMatchObject({ zugestellt: 130, geklickt: 12 });
  });

  it('Brevo hat NICHT versendet: in der Wartezeit bleibt der Knopf zu (kein sendNow), danach geht genau EIN neuer Versand', async () => {
    await abgeglichen();
    const versuche = ohneAntwort(false);
    expect((await senden(ich('kevin'))).status).toBe(504);
    // Versand-Lage und Senden in der Wartezeit: 409, nichts an Brevo.
    expect((await post(ich('kevin'), { aktion: 'versand-lage', id: 'nl-1' })).status).toBe(409);
    expect((await senden(ich('kevin'), { anfrageId: 'anfrage-0002' })).status).toBe(409);
    expect(await V.newsletterKennzahlenImTakt(Date.now() + 5 * MIN)).toBe(0);
    expect((await ausgabe()).brevoEntwurf?.unklar).toBeDefined();
    expect(versuche()).toBe(1);
    // Nach der Wartezeit: noch Entwurf → „unklar“ fällt weg, der Versand geht wieder (Brevo antwortet jetzt normal).
    api._fetchSetzen(fake.fetch);
    const spaeter = new Date(Date.now() + V.UNKLAR_WARTEN_MS + MIN);
    const r = await V.newsletterSenden({ id: 'nl-1', person: 'kevin', bestaetigt: true, empfaenger: 140, jetzt: spaeter });
    expect(r).toMatchObject({ ok: true, empfaenger: 140 });
    expect((await ausgabe()).status).toBe('versendet');
    expect(sendNow()).toHaveLength(2); // der unbeantwortete + der eine echte
    expect(fake.kampagnen['500'].status).toBe('sent');
  });

  it('429 bzw. Schreib-Grenze ist KEIN unklarer Fall — da ging nichts raus', async () => {
    await abgeglichen();
    api._fetchSetzen(async (u, init) => (/\/sendNow$/.test(new URL(u).pathname)
      ? new Response('{}', { status: 429, headers: { 'retry-after': '60' } }) : fake.fetch(u, init)));
    const r = await senden(ich('kevin'));
    expect(r.status).not.toBe(200);
    expect(r.status).not.toBe(504);
    expect((await ausgabe()).brevoEntwurf?.unklar).toBeUndefined();
  });

  it('eine Ausgabe mit „unklar“ lässt sich vom Browser nicht freischalten (der Säuberer nimmt den gespeicherten Wert)', async () => {
    await abgeglichen();
    ohneAntwort(false);
    expect((await senden(ich('kevin'))).status).toBe(504);
    const S = await import('@/lib/crm/speicher');
    const vorher = await ausgabe();
    const { unklar: _u, ...ohne } = vorher.brevoEntwurf!;
    const r = S.wendeCrmAn(await S.ladeCrm(), [{ liste: 'newsletter', op: 'teil', id: 'nl-1', felder: { brevoEntwurf: ohne, titel: 'Neuer Titel' } }], new Date().toISOString(), 'kevin');
    const x = r.bestand.newsletter.find(a => a.id === 'nl-1')!;
    expect(x.titel).toBe('Neuer Titel');
    expect(x.brevoEntwurf?.unklar).toEqual(vorher.brevoEntwurf!.unklar);
  });
});

describe('Nachprüfung direkt vor sendNow', () => {
  it.each([
    ['Werbesperre', { werbesperre: true }],
    ['Widerruf', { einwilligungen: [{ ...DOI, widerrufenAm: '2026-11-14' }] }],
    ['Einschränkung Art. 18', { eingeschraenkt: { seit: '2026-11-14', grund: 'Antrag', von: 'kevin' } }],
  ])('%s seit dem Abgleich → 409 „erst abgleichen“, kein sendNow', async (_name, aenderung) => {
    await abgeglichen();
    await db.saveJson('kontakte', { kontakte: [{ id: 'c-1', vorname: 'Erika', nachname: 'Beispiel', email: 'c-1@example.invalid', stufe: 'neu', aktivitaeten: [], einwilligungen: [DOI], ...aenderung }] });
    const r = await senden(ich('kevin'));
    expect(r.status).toBe(409);
    const j = await r.json();
    expect(j.fehler).toMatch(/Empfänger abgleichen/);
    expect(JSON.stringify(j)).not.toContain('@');
    expect(sendNow()).toHaveLength(0);
  });

  it('Sperrliste seit dem Abgleich (Adresse ohne Akte gesperrt) → 409', async () => {
    await abgeglichen();
    const { sperren } = await import('@/lib/crm/sperrliste');
    await sperren([{ id: 'c-1', vorname: 'Erika', nachname: 'Beispiel', email: 'c-1@example.invalid' } as never], 'werbesperre', '2026-11-14');
    expect((await senden(ich('kevin'))).status).toBe(409);
    expect(sendNow()).toHaveLength(0);
  });

  it('leere Kartei bei gefüllter Liste → 503, nichts gesendet (nie „alle weg“ als Versandgrund)', async () => {
    await abgeglichen();
    await db.saveJson('kontakte', { kontakte: [] });
    expect((await senden(ich('kevin'))).status).toBe(503);
    expect(sendNow()).toHaveLength(0);
  });
});
