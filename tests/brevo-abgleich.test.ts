// Brevo Paket A (13.11.) — der Abgleich mit einem nachgebauten Brevo (tests/fixtures/brevo-fake.ts, kein Netz):
// ohne Schlüssel keine Anfrage · Seiten · nur Summen im Bestand (keine Namen, keine Adressen, kein Schlüssel) · 401 → „abgelehnt“ + EINE Glocke
// und kein Takt mehr bis zum neuen Schlüssel · 429 → Pause nach Kopf · 5xx → Backoff · Budget · stündlich.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { brevoFake, deal, task, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';
import { haushaltKonten } from './fixtures/konten';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-brevo-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-brevo-abgleich';

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let A: typeof import('@/lib/brevo/abgleich');
let fake: BrevoFake;

const JETZT = Date.parse('2026-11-13T09:00:00Z');
const tag = (n: number) => { const d = new Date(JETZT); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const EINSTELLUNGEN = {
  pipelineId: 'p1', newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'make', nutzer: {},
  stufen: { 's-offen': { kategorie: 'offen' }, 's-erst': { kategorie: 'erstgespraech' }, 's-sql': { kategorie: 'sql' }, 's-ang': { kategorie: 'angebot' }, 's-gew': { kategorie: 'gewonnen' }, 's-ver': { kategorie: 'verloren' } },
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  A = await import('@/lib/brevo/abgleich');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake({
    deals: [deal('d1', 's-sql', 10_000, tag(5)), deal('d2', 's-ang', 20_000, tag(10)), ...Array.from({ length: 55 }, (_, i) => deal(`x${i}`, 's-offen', 100, tag(60)))],
    tasksOffen: [task('t1', { faellig: tag(2), deals: ['d1'] })],
    tasksErledigt: [task('t2', { faellig: tag(1), erledigt: true, geaendert: tag(1) })],
  });
  api._fetchSetzen(fake.fetch);
  await haushaltKonten(db);
  await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
});

describe('Abgleich', () => {
  it('ohne Schlüssel: aus, keine einzige Anfrage, nichts geschrieben', async () => {
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await A.brevoAbgleichen({ jetzt: JETZT })).toEqual({ ok: false, grund: 'aus' });
    expect(fake.aufrufe).toHaveLength(0);
    expect(await db.loadJson('brevo-kennzahlen')).toBeNull();
    expect(A.brevoFaellig(null, JETZT)).toBe(false);
  });

  it('liest seitenweise, legt nur Summen ab — keine Namen, keine Adressen, kein Schlüssel', async () => {
    const r = await A.brevoAbgleichen({ jetzt: JETZT });
    expect(r).toMatchObject({ ok: true, tag: '2026-11-13' });
    const deals = fake.aufrufe.filter(a => a.pfad === '/crm/deals');
    expect(deals.map(a => a.query.offset)).toEqual(['0', '50']);
    expect(deals[0].query['filters[attributes.pipeline]']).toBe('p1');
    expect(fake.aufrufe.every(a => a.schluessel)).toBe(true);
    const s = await A.ladeBrevoStand();
    expect(s.zustand).toBe('ok');
    expect(s.anfragen).toBe(fake.aufrufe.length);
    const t = s.tage['2026-11-13'];
    expect(t.werte.pipeline).toBe(10_000 * 0.3 + 20_000 * 0.75);
    expect(t.werte.sql_30).toBe(2);
    expect(t.werte.anfragen_90).toBe(9);
    expect(t.werte.abmeldequote).toBe(2 / 400);
    expect(t.roh).toEqual({ abonnenten: 140 });
    expect(s.aufbau?.pipelines[0].stufen).toHaveLength(6);
    const text = JSON.stringify(s);
    for (const verboten of ['Erika', 'erika@', 'Beispiel GmbH', 'Ausgabe Oktober', 'deal_name', FAKE_SCHLUESSEL, 'xkeysib']) expect(text).not.toContain(verboten);
  });

  it('Anfragen-Liste: nur die Zahl (`count`), der mitgelieferte Kontakt wird verworfen', async () => {
    await A.brevoAbgleichen({ jetzt: JETZT });
    const c = fake.aufrufe.find(a => a.pfad === '/contacts')!;
    expect(c.query).toMatchObject({ listIds: '34', limit: '1' });
  });

  it('stündlich: ein zweiter Lauf in der Stunde ist „frisch“, erzwungen läuft er (der Tag wird überschrieben)', async () => {
    await A.brevoAbgleichen({ jetzt: JETZT });
    const n = fake.aufrufe.length;
    expect(await A.brevoAbgleichen({ jetzt: JETZT + 10 * 60_000 })).toEqual({ ok: false, grund: 'frisch' });
    expect(fake.aufrufe).toHaveLength(n);
    expect((await A.brevoAbgleichen({ jetzt: JETZT + 10 * 60_000, erzwingen: true })).ok).toBe(true);
    expect(Object.keys((await A.ladeBrevoStand()).tage)).toEqual(['2026-11-13']);
    expect(A.brevoFaellig(await A.ladeBrevoStand(), JETZT + 70 * 60_000)).toBe(true);
  });

  it('401: „abgelehnt“, EINE Glocke an den Inhaber, kein Takt mehr — bis ein neuer Schlüssel kommt', async () => {
    vi.stubEnv('BREVO_API_KEY', 'xkeysib-falscher-schluessel-0000000000');
    const r = await A.brevoAbgleichen({ jetzt: JETZT });
    expect(r).toMatchObject({ ok: false, grund: 'abgelehnt' });
    expect(fake.aufrufe).toHaveLength(1);
    await A.brevoAbgleichen({ jetzt: JETZT + 2 * 3600_000, erzwingen: true });
    const s = await A.ladeBrevoStand();
    expect(s.zustand).toBe('abgelehnt');
    expect(JSON.stringify(s)).not.toContain('falscher');
    expect(A.brevoFaellig(s, JETZT + 5 * 3600_000)).toBe(false);
    const glocke = await db.loadJson<{ eintraege?: { titel: string }[] }>('meldungen--kevin');
    expect((glocke?.eintraege ?? []).filter(m => /Brevo/.test(m.titel))).toHaveLength(1);
    expect(await db.loadJson('meldungen--malin')).toBeNull();
    // neuer (richtiger) Schlüssel → wieder fällig, Erfolg setzt den Zustand zurück
    vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
    expect(A.brevoFaellig(s, JETZT + 5 * 3600_000)).toBe(true);
    expect((await A.brevoAbgleichen({ jetzt: JETZT + 5 * 3600_000 })).ok).toBe(true);
    const neu = await A.ladeBrevoStand();
    expect(neu.zustand).toBe('ok');
    expect(neu.abgelehntGemeldet).toBeUndefined();
  });

  it('429: Pause nach dem Reset-Kopf, auch erzwungen kein Lauf in der Pause', async () => {
    fake.stoerung.push({ status: 429, kopf: { 'x-sib-ratelimit-reset': '600' } });
    const r = await A.brevoAbgleichen({ jetzt: JETZT });
    expect(r).toMatchObject({ ok: false, grund: 'fehler', pauseBis: JETZT + 600_000 });
    expect((await A.ladeBrevoStand()).zustand).toBe('pause');
    const n = fake.aufrufe.length;
    expect(await A.brevoAbgleichen({ jetzt: JETZT + 60_000, erzwingen: true })).toMatchObject({ ok: false, grund: 'pause' });
    expect(fake.aufrufe).toHaveLength(n);
  });

  it('5xx: Backoff 5 · 3^(n−1) min, Tage bleiben erhalten', async () => {
    await A.brevoAbgleichen({ jetzt: JETZT });
    fake.stoerung.push({ status: 503 });
    const r1 = await A.brevoAbgleichen({ jetzt: JETZT + 2 * 3600_000 });
    expect(r1).toMatchObject({ ok: false, grund: 'fehler', pauseBis: JETZT + 2 * 3600_000 + 5 * 60_000 });
    fake.stoerung.push({ status: 500 });
    const r2 = await A.brevoAbgleichen({ jetzt: JETZT + 3 * 3600_000 });
    expect(r2).toMatchObject({ pauseBis: JETZT + 3 * 3600_000 + 15 * 60_000 });
    const s = await A.ladeBrevoStand();
    expect(s).toMatchObject({ zustand: 'fehler', fehlversuche: 2 });
    expect(s.tage['2026-11-13'].werte.sql_30).toBe(2);
  });

  it('Budget: nie mehr als 60 Anfragen je Lauf — zu viele Seiten heißt „unvollständig“, nie still', async () => {
    fake.deals = Array.from({ length: 50 * 25 }, (_, i) => deal(`v${i}`, 's-offen', 10, tag(100)));
    await A.brevoAbgleichen({ jetzt: JETZT });
    expect(fake.aufrufe.length).toBeLessThanOrEqual(api.BUDGET_JE_LAUF);
    const s = await A.ladeBrevoStand();
    expect(s.tage['2026-11-13'].gruende.sql_30 ?? s.tage['2026-11-13'].quellen.sql_30).toMatch(/unvollständig/);
  });
});
