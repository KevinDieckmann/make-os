// Brevo — Funde der Prüfung 13.11. (Teil B), je Befund ein Abschnitt. Nachgebautes Brevo (tests/fixtures/brevo-fake.ts), eigener Datenordner,
// erfundene Daten, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-pruefung-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-pruefung', MAKE_OS_KEY: 'dienst-test-brevo-pruefung', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.BREVO_API_KEY;
  return o;
});

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });
beforeEach(() => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.unstubAllEnvs();
  vi.stubEnv('BREVO_API_KEY', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  api._fetchSetzen(fake.fetch);
});

const EINST = { stufen: {}, marketingWerte: [], gespraechTypen: [], nutzer: {} };

describe('B1 · Brevo als Quelle nur mit Einrichtung UND Schalter', () => {
  it('Schalter an, aber ohne Schlüssel → Quelle „make“, Markttraktion nicht gesperrt', async () => {
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo' });
    const q = await import('@/lib/brevo/quelle-server');
    expect(await q.schalterLesen()).toBe(true);
    expect(await q.crmQuelleLesen()).toBe('make');
    expect(await q.istBrevoAktiv()).toBe(false);
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    expect(await q.crmQuelleLesen()).toBe('brevo');
  });
  it('„CRM in Brevo“ speichern ohne Einrichtung → 409, nichts gespeichert; „make“ geht', async () => {
    const s = await import('@/lib/brevo/einstellungen-server');
    const stand = (await s.ladeBrevoEinstellungen()).stand;
    const r = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo' }, stand, [], {});
    expect(r).toMatchObject({ ok: false, status: 409 });
    expect((r as { fehler: string }).fehler).toBe(s.BREVO_NICHT_EINGERICHTET);
    expect(await db.loadJson('brevo-einstellungen')).toBeNull();
    expect((await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'make' }, stand, [], {})).ok).toBe(true);
    const mit = await s.speichereBrevoEinstellungen({ ...EINST, crmQuelle: 'brevo' }, (await s.ladeBrevoEinstellungen()).stand, [], { BREVO_API_KEY: FAKE_SCHLUESSEL });
    expect(mit.ok).toBe(true);
  });
  it('HOI: gelb „Brevo als Quelle gewählt, aber nicht eingerichtet“ — ohne Schalter kein Befund', async () => {
    const { brevoLage } = await import('@/lib/brevo/lage');
    const { brevoBefunde } = await import('@/lib/hoi/lage');
    expect(await brevoLage()).toBeNull();
    await db.saveJson('brevo-einstellungen', { ...EINST, crmQuelle: 'brevo' });
    const l = await brevoLage();
    expect(l).toMatchObject({ eingerichtet: false, quelleOhneEinrichtung: true });
    const b = brevoBefunde(l);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ id: 'brevo', ampel: 'gelb' });
    expect(b[0].satz).toContain('Brevo als Quelle gewählt, aber nicht eingerichtet');
  });
});

describe('B2 · Listen nur mit benannter Newsletter-Liste; Newsletter-Formular nur mit Einwilligung', () => {
  const k = { id: 'c-1', vorname: 'Erika', nachname: 'Beispiel' } as never;
  it('ohne Newsletter-Liste: keine Listen (auch nicht die Formular-/Anfragen-Liste), Attribute bleiben', async () => {
    const { eingangKoerper } = await import('@/lib/brevo/ausgang-server');
    const e = { ...EINST, crmQuelle: 'make' as const, anfragenListe: 7, formulare: { website: { liste: 8 } }, herkunftAttribut: 'HERKUNFT' };
    const ohne = eingangKoerper('website', k, 'erika@example.invalid', e, true);
    expect(ohne.listIds).toBeUndefined();
    expect(ohne.attributes).toEqual({ HERKUNFT: 'Website (Vorlagen, Bausteine)' });
    const mit = eingangKoerper('website', k, 'erika@example.invalid', { ...e, newsletterListe: 12 }, false);
    expect(mit.listIds).toEqual([8]);
    expect(eingangKoerper('angebot', k, 'erika@example.invalid', { ...e, newsletterListe: 12 }, true).listIds).toEqual([7, 12]);
  });
  it('Anfragen-Liste = Newsletter-Liste → 400', async () => {
    const { einstellungenPruefen } = await import('@/lib/brevo/einstellungen');
    expect(einstellungenPruefen({ ...EINST, crmQuelle: 'make', newsletterListe: 12, anfragenListe: 12 })).toMatchObject({ ok: false, status: 400 });
    expect(einstellungenPruefen({ ...EINST, crmQuelle: 'make', newsletterListe: 12, anfragenListe: 7 }).ok).toBe(true);
  });
  it('Verzeichnis-Texte innerhalb der Grenzen und nennen die Regeln', async () => {
    const { verarbeitungBrevo } = await import('@/lib/crm/datenschutz');
    const v = verarbeitungBrevo('2026-11-13T08:00:00.000Z');
    expect(v.rechtsgrundlage).toContain('ohne benannte Newsletter-Liste ohne Liste');
    expect(v.toms).toContain('ohne benannte Newsletter-Liste ohne Liste, Newsletter-Formular nur mit Einwilligung');
    expect(v.rechtsgrundlage.length).toBeLessThanOrEqual(800);
    expect(v.toms.length).toBeLessThanOrEqual(1500);
  });
});

describe('B3 · erledigte Abschlüsse bleiben als Grabstein', () => {
  it('nach dem Aufräumen legt derselbe Abschluss keinen zweiten Auftrag an; Grabstein überlebt Speichern/Lesen', async () => {
    const A = await import('@/lib/brevo/ausgang');
    const jetzt = '2026-11-13T08:00:00.000Z';
    const a = A.auftragNeu({ art: 'abschluss', dealId: 'd1', mandatId: 'mb-0000000000000001', anlass: 'fall' } as never, '2026-09-01T08:00:00.000Z');
    expect(a).not.toBeNull();
    let b = A.auftragAblegen(A.ausgangLeer(), a!).bestand;
    b = { ...b, auftraege: { [a!.id]: A.aufKennungen(b.auftraege[a!.id], 'gesendet', '2026-09-01T09:00:00.000Z') } };
    const r = A.ausgangAufraeumen(b, Date.parse(jetzt));
    expect(r.n).toBe(1);
    expect(r.bestand.auftraege).toEqual({});
    expect(r.bestand.abschlussErledigt).toEqual({ [a!.id]: '2026-09-01' });
    const gelesen = A.ausgangLesen(JSON.parse(JSON.stringify(r.bestand)));
    expect(A.auftragAblegen(gelesen, A.auftragNeu({ art: 'abschluss', dealId: 'd1', mandatId: 'mb-0000000000000001', anlass: 'mandatsende' } as never, jetzt)!).neu).toBe(false);
    // Gescheiterte/entfallene Abschlüsse hinterlassen keinen Grabstein (ein neuer Anlauf bleibt möglich).
    const c = { ...A.ausgangLeer(), auftraege: { [a!.id]: A.aufKennungen(a!, 'entfallen', '2026-09-01T09:00:00.000Z') } };
    expect(A.ausgangAufraeumen(c, Date.parse(jetzt)).bestand.abschlussErledigt).toBeUndefined();
  });
});

describe('B4 · Notizen an Brevo idempotent', () => {
  beforeEach(() => { vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL); vi.stubEnv('BREVO_SCHREIBEN', '1'); });
  it('zweiter Aufruf mit derselben Kennung → keine zweite Notiz; Marke ohne Personendaten', async () => {
    const { notizEinmal, notizMarke } = await import('@/lib/brevo/notiz');
    expect(await notizEinmal({ dealId: 'd1', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('gesetzt');
    expect(await notizEinmal({ dealId: 'd1', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('schonDa');
    expect(fake.notizen).toEqual([{ text: 'Fall abgeschlossen. [MAKE OS ba-0123456789abcdef]', dealIds: ['d1'] }]);
    // Anderer Deal bzw. andere Kennung → eigene Notiz.
    expect(await notizEinmal({ dealId: 'd2', text: 'Fall abgeschlossen.', kennung: 'ba-0123456789abcdef' })).toBe('gesetzt');
    expect(fake.notizen).toHaveLength(2);
    expect(notizMarke('Erika <erika@example.invalid>')).toBe('[MAKE OS erikaerikaexampleinvalid]');
    const lesen = fake.aufrufe.find(x => x.pfad === '/crm/notes' && x.methode === 'GET');
    expect(lesen?.query).toMatchObject({ entity: 'deals', entityIds: 'd1' });
  });
  it('Liste nicht lesbar (Fehler) → nichts geschrieben, Fehler geht an den Aufrufer', async () => {
    const { notizEinmal } = await import('@/lib/brevo/notiz');
    fake.stoerung.push({ status: 500 });
    await expect(notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k' })).rejects.toThrow();
    expect(fake.notizen).toHaveLength(0);
  });
  it('Schreiben aus → „aus“, kein einziger Aufruf an Brevo', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '');
    const { notizEinmal } = await import('@/lib/brevo/notiz');
    expect(await notizEinmal({ dealId: 'd1', text: 'x', kennung: 'k' })).toBe('aus');
    expect(fake.aufrufe).toHaveLength(0);
  });
});
