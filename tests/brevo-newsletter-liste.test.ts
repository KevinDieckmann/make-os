// Brevo als Versand (14.11.) — Newsletter-Empfänger abgleichen. EINE Regel (`newsletterEmpfaenger`): Double-Opt-in mit vollem Nachweis; nie
// fehlender Nachweis, Werbesperre, Art. 18, Sperrliste, Sammeladresse. Vorschau nur in Zahlen (nie Adressen), Abgleich per Klick legt Aufträge im
// Ausgang ab, der Ausgang setzt gebündelt auf die Liste (unbekannte Kontakte einzeln angelegt), der Takt nimmt Abgemeldete herunter — nur wen
// MAKE OS selbst gesetzt hat. Team-Konto, Konto „nur Business“, Dienstweg → 403. Nachgebautes Brevo, kein Netz, erfundene Daten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';
import { abgleichPlanen, listeLeer, listeOhnePerson, newsletterEmpfaenger, planZahlen, runterImTakt } from '@/lib/brevo/newsletter-liste';
import type { Kontakt } from '@/lib/make-one/crm';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-nl-liste-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-nl-liste', MAKE_OS_KEY: 'dienst-test-brevo-nl-liste', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const DOI = { kanal: 'newsletter', grundlage: 'einwilligung', erteiltAm: '2026-11-01', zeitpunkt: '2026-11-01T10:00:00Z', erfasstVon: 'formular', wortlaut: 'Ja, Newsletter.', belegRef: 'newsletter:a1' };
const kontakt = (id: string, x: Record<string, unknown> = {}) =>
  ({ id, vorname: 'Erika', nachname: `Beispiel${id}`, email: `${id}@example.invalid`, stufe: 'neu', aktivitaeten: [], einwilligungen: [DOI], ...x });

// ── Rein: die Regel ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Wer auf die Liste gehört (rein)', () => {
  it('Double-Opt-in mit vollem Nachweis ja; Lücke, Widerruf, Werbesperre, Art. 18, Sperrliste, Sammeladresse, doppelt, ohne Adresse nein', () => {
    const k = [
      kontakt('c-ok'),
      kontakt('c-luecke', { einwilligungen: [{ ...DOI, belegRef: undefined }] }),
      kontakt('c-widerruf', { einwilligungen: [{ ...DOI, widerrufenAm: '2026-11-05' }] }),
      kontakt('c-ohne', { einwilligungen: [] }),
      kontakt('c-sperre', { werbesperre: true }),
      kontakt('c-art18', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'kevin' } }),
      kontakt('c-gesperrt'),
      kontakt('c-info', { email: 'info@beispiel.example' }),
      kontakt('c-doppelt', { email: 'c-ok@example.invalid' }),
      kontakt('c-leer', { email: '' }),
    ] as unknown as Kontakt[];
    const r = newsletterEmpfaenger(k, { gesperrt: x => x.id === 'c-gesperrt' });
    expect(r.empfaenger).toEqual([{ kontaktId: 'c-ok', email: 'c-ok@example.invalid' }]);
    expect(r.ohne).toEqual({ einwilligung: 3, sperre: 2, sperrliste: 1, sammeladresse: 1, adresse: 1, ruecklaeufer: 0, doppelt: 1 });
  });
  it('Rückläufer (14.11.): Hauptadresse dauerhaft unzustellbar → nicht auf die Liste (wie die Kanal-Ampel); Rückläufer einer anderen Adresse zählt nicht', () => {
    const k = [
      kontakt('c-ok'),
      kontakt('c-bounce', { mailUnzustellbar: [{ adresse: 'c-bounce@example.invalid', seit: '2026-11-10' }] }),
      kontakt('c-alt', { mailUnzustellbar: [{ adresse: 'frueher@example.invalid', seit: '2026-11-10' }] }),
    ] as unknown as Kontakt[];
    const r = newsletterEmpfaenger(k);
    expect(r.empfaenger.map(e => e.kontaktId)).toEqual(['c-ok', 'c-alt']);
    expect(r.ohne.ruecklaeufer).toBe(1);
  });
  it('Plan: herunter nur, wen MAKE OS gesetzt hat; Listenwechsel und Art. 17 (ausstehend) gehen herunter; Zahlen ohne Adressen', () => {
    const b = { eintraege: {
      'c-1': { email: 'c-1@example.invalid', liste: 12, seit: '2026-11-01' },
      'c-2': { email: 'c-2@example.invalid', liste: 12, seit: '2026-11-01' },
      'c-3': { email: 'c-3@example.invalid', liste: 9, seit: '2026-11-01' },
    }, ausstehend: { 'g-1': { email: 'weg@example.invalid', liste: 12, seit: '2026-11-01' } } };
    const p = abgleichPlanen(b, { empfaenger: [{ kontaktId: 'c-1', email: 'c-1@example.invalid' }, { kontaktId: 'c-3', email: 'c-3@example.invalid' }, { kontaktId: 'c-4', email: 'c-4@example.invalid' }], ohne: newsletterEmpfaenger([]).ohne }, 12);
    expect(p.hinzu.sort()).toEqual(['c-3', 'c-4']);
    expect(p.runter.sort()).toEqual(['c-2', 'c-3', 'g-1']);
    expect(JSON.stringify(planZahlen(p))).not.toContain('@');
    expect(runterImTakt(b, new Map([['c-1', 'c-1@example.invalid']]), 12).sort()).toEqual(['c-2', 'c-3', 'g-1']);
  });
  it('Art. 17: der Eintrag wandert nach „ausstehend“ (ohne Kennung) und wird im Takt heruntergenommen', () => {
    const b = { ...listeLeer(), eintraege: { 'c-1': { email: 'c-1@example.invalid', liste: 12, seit: '2026-11-01' } } };
    const r = listeOhnePerson(b, { id: 'c-1', emails: [] });
    expect(r.n).toBe(1);
    expect(r.bestand.eintraege).toEqual({});
    expect(Object.keys(r.bestand.ausstehend ?? {})[0]).toMatch(/^g-[0-9a-f]{16}$/);
  });
});

// ── Server und Route ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let A: typeof import('@/lib/brevo/ausgang-server');
let L: typeof import('@/lib/brevo/newsletter-liste-server');
let route: { GET: H; POST: H };
let fake: BrevoFake;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': person });
const URL_ = 'http://localhost/api/brevo/newsletter/empfaenger';
const holen = (kopf: Record<string, string>) => route.GET(new Request(URL_, { headers: kopf }));
const abgleichen = (kopf: Record<string, string>, body: unknown = { aktion: 'abgleichen' }) => route.POST(new Request(URL_, { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
const liste = async () => (await import('@/lib/brevo/newsletter-liste')).listeLesen(await db.loadJson('brevo-newsletter-liste'));
const listenAufrufe = (art: 'add' | 'remove') => fake.aufrufe.filter(a => a.pfad === `/contacts/lists/12/contacts/${art}`);

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  A = await import('@/lib/brevo/ausgang-server');
  L = await import('@/lib/brevo/newsletter-liste-server');
  route = await import('../app/api/brevo/newsletter/empfaenger/route') as typeof route;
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
  // c-1 kennt Brevo schon; c-2 nicht (wird einzeln angelegt). Von Hand in Brevo eingetragen: hand@ — MAKE OS fasst ihn nie an.
  for (const e of ['c-1@example.invalid', 'hand@example.invalid']) fake.bekannte.add(e);
  fake.listen['12'].add('hand@example.invalid');
  api._fetchSetzen(fake.fetch);
  L._listeTaktZuruecksetzen();
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k2', 'malin', 'mitglied', { haushalt: 'test-haus' }),
    konto('k3', 'team1', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business', operativ: true }), konto('k4', 'partner', 'mitglied', { haushalt: 'test-haus', finanzRecht: 'business' }),
    konto('k5', 'fremd', 'mitglied', { haushalt: 'anderer-haus' }), konto('k6', 'testkunde', 'mitglied'),
  ], einladungen: [] });
  await db.saveJson('brevo-einstellungen', { newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {}, stufen: {}, vornameAttribut: 'FIRSTNAME' });
  await db.saveJson('crm-sperrliste--test-haus', { eintraege: [] });
  await db.saveJson('kontakte', { kontakte: [
    kontakt('c-1'), kontakt('c-2'), kontakt('c-3', { einwilligungen: [{ ...DOI, wortlaut: undefined }] }), kontakt('c-4', { werbesperre: true }),
    kontakt('c-5', { eingeschraenkt: { seit: '2026-11-01', grund: 'Antrag', von: 'kevin' } }), kontakt('c-6', { email: 'info@beispiel.example' }),
  ] });
});

describe('Vorschau (GET): nur Zahlen, schreibt nichts, kein Aufruf an Brevo', () => {
  it('Kevin sieht, wer dazukäme und warum andere fehlen — ohne eine einzige Adresse', async () => {
    const r = await holen(ich('kevin'));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, drauf: 0, offen: 0, frisch: false, letzterAbgleich: null, vorschau: { liste: 12, empfaenger: 2, hinzu: 2, runter: 0, ohne: { einwilligung: 1, sperre: 1, sammeladresse: 1 } } });
    // Art. 18 fehlt schon in `kontakteFuerVerarbeitung` — er taucht in keiner Zahl auf.
    expect(JSON.stringify(j)).not.toMatch(/@|c-\d/);
    expect(fake.aufrufe).toEqual([]);
    expect(await db.loadJson('brevo-ausgang')).toBeNull();
  });
  it('ohne Newsletter-Liste bzw. ohne Schreib-Schalter → ok:false mit Grund, keine Vorschau', async () => {
    await db.saveJson('brevo-einstellungen', { marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {}, stufen: {} });
    expect(await (await holen(ich('kevin'))).json()).toMatchObject({ ok: false, fehler: expect.stringContaining('Newsletter-Liste') });
    vi.stubEnv('BREVO_SCHREIBEN', '');
    const r = await abgleichen(ich('kevin'));
    expect(r.status).toBe(409);
    expect(await db.loadJson('brevo-ausgang')).toBeNull();
  });
});

describe('Zugang: nur volle Mitglieder per Sitzung', () => {
  it.each([['team1 (operativ)'], ['partner'], ['fremd'], ['testkunde']])('%s → 403', async (wer) => {
    const p = wer.split(' ')[0];
    expect((await holen(ich(p))).status).toBe(403);
    expect((await abgleichen(ich(p))).status).toBe(403);
  });
  it('Dienstweg (auch mit Person) → 403, nichts abgelegt', async () => {
    expect((await holen(dienst('kevin'))).status).toBe(403);
    expect((await abgleichen(dienst('kevin'))).status).toBe(403);
    expect(await db.loadJson('brevo-ausgang')).toBeNull();
  });
  it('unbekannte Aktion → 400', async () => {
    expect((await abgleichen(ich('malin'), { aktion: 'alles' })).status).toBe(400);
  });
});

describe('Abgleichen → Ausgang → Liste', () => {
  it('Klick legt Aufträge ab (kein Aufruf); der Ausgang setzt gebündelt, Unbekannte einzeln mit Liste; danach frisch und bereit', async () => {
    const r = await abgleichen(ich('malin'));
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j).toMatchObject({ ok: true, auftraege: 2, vorschau: { hinzu: 2 } });
    expect(JSON.stringify(j)).not.toContain('@');
    expect(fake.aufrufe).toEqual([]);
    expect((await L.listeBereit(12)).ok).toBe(false); // Aufträge noch offen

    await A.ausgangSenden();
    expect(listenAufrufe('add')).toHaveLength(1);
    expect(((listenAufrufe('add')[0].koerper as { emails: string[] }).emails).sort()).toEqual(['c-1@example.invalid', 'c-2@example.invalid']);
    await A.ausgangSenden(); // c-2 fehlte in Brevo → einzeln angelegt, gleich mit der Newsletter-Liste
    const angelegt = fake.kontakteAngelegt as { email: string; listIds: number[]; updateEnabled: boolean }[];
    expect(angelegt).toHaveLength(1);
    expect(angelegt[0]).toMatchObject({ email: 'c-2@example.invalid', listIds: [12], updateEnabled: true });
    expect([...fake.listen['12']].sort()).toEqual(['c-1@example.invalid', 'c-2@example.invalid', 'hand@example.invalid']);
    expect(Object.keys((await liste()).eintraege).sort()).toEqual(['c-1', 'c-2']);
    expect(await L.listeBereit(12)).toEqual({ ok: true, empfaenger: 2 });

    // Zweiter Abgleich: nichts zu tun, kein weiterer Aufruf.
    const n = fake.aufrufe.length;
    expect(await (await abgleichen(ich('kevin'))).json()).toMatchObject({ ok: true, auftraege: 0, vorschau: { schonDrauf: 2, hinzu: 0, runter: 0 } });
    await A.ausgangSenden();
    expect(fake.aufrufe.length).toBe(n);
    const v = await (await holen(ich('kevin'))).json();
    expect(v).toMatchObject({ drauf: 2, frisch: true, letzterAbgleich: { liste: 12, empfaenger: 2 } });
    expect(v.letzterAbgleich).not.toHaveProperty('von');
  });
  it('Abgleich älter als 24 h → nicht mehr bereit', async () => {
    await abgleichen(ich('kevin'));
    await A.ausgangSenden(); await A.ausgangSenden();
    expect((await L.listeBereit(12, Date.now() + 25 * 3600_000)).ok).toBe(false);
  });
});

describe('Takt: Abgemeldete, Werbesperre, Art. 18 herunter — nur, wen MAKE OS gesetzt hat', () => {
  const aufListe = async () => { await abgleichen(ich('kevin')); await A.ausgangSenden(); await A.ausgangSenden(); };
  it.each([
    ['Abmeldung (Widerruf)', { einwilligungen: [{ ...DOI, widerrufenAm: '2026-11-14' }] }],
    ['Werbesperre', { werbesperre: true }],
    ['Art. 18', { eingeschraenkt: { seit: '2026-11-14', grund: 'Antrag', von: 'kevin' } }],
  ])('%s → nach dem nächsten Takt nicht mehr auf der Liste; von Hand Eingetragene bleiben', async (_n, x) => {
    await aufListe();
    await db.saveJson('kontakte', { kontakte: [kontakt('c-1', x), kontakt('c-2')] });
    expect(await L.newsletterListeImTakt()).toBe(1);
    expect(fake.aufrufe.filter(a => a.pfad.includes('/remove'))).toEqual([]); // nie in der Anfrage selbst
    await A.ausgangSenden();
    expect(listenAufrufe('remove').map(a => a.koerper)).toEqual([{ emails: ['c-1@example.invalid'] }]);
    expect([...fake.listen['12']].sort()).toEqual(['c-2@example.invalid', 'hand@example.invalid']);
    expect(Object.keys((await liste()).eintraege)).toEqual(['c-2']);
    // Nächster Takt: nichts mehr zu tun.
    L._listeTaktZuruecksetzen();
    expect(await L.newsletterListeImTakt()).toBe(0);
  });
  it('ohne Einträge: der Takt liest keine Kartei und ruft Brevo nie', async () => {
    expect(await L.newsletterListeImTakt()).toBe(0);
    expect(fake.aufrufe).toEqual([]);
    expect(await db.loadJson('brevo-ausgang')).toBeNull();
  });
  it('leere Kartei bei vorhandenen Einträgen nimmt niemanden herunter (Schutz bei Lesefehlern)', async () => {
    await aufListe();
    await db.saveJson('kontakte', { kontakte: [] });
    expect(await L.newsletterListeImTakt()).toBe(0);
  });
});
