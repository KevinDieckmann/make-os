// Termin-Bestätigung nicht doppelt (14.11.2026, Kevins Entscheidung): die automatische Bestätigung (TERMIN-01, lib/kalender/buchung-ablauf.ts
// `terminBestaetigungAutomatisch`) bleibt — der Werkstatt-Schritt „Mail über Brevo-Vorlage“ schlägt dieselbe Vorlage nicht noch einmal vor, wenn sie
// für die Buchung der Person schon raus ist (oder unklar ist, ob), und die Freigabe eines älteren Vorschlags sendet nichts doppelt.
// Andere Vorlagen bleiben unberührt. Nachgebautes Brevo, kein Netz, nur erfundene Namen.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FAKE_SCHLUESSEL } from './fixtures/brevo-fake';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-termin-doppelt-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-termin-doppelt';
process.env.MAKE_OS_KEY = 'dienst-test-termin-doppelt';

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let bs: typeof import('@/lib/prozesse/bausteine-server');

const roh = (id: number, name: string) => ({ id, name, subject: `Betreff ${id}`, isActive: true, htmlContent: '<p>Hallo {{ params.vorname }}</p>', modifiedAt: '2026-11-01T10:00:00Z' });
const VORLAGEN = [roh(21, 'TERMIN-01 Terminbestätigung'), roh(22, 'TEST-01 Andere Probe')];
let gesendet = 0;
function fakeFetch(u: string | URL, init?: RequestInit): Promise<Response> {
  const url = new URL(String(u));
  const pfad = url.pathname.replace(/^\/v3/, '');
  const methode = init?.method ?? 'GET';
  if (pfad === '/smtp/templates' && methode === 'GET') return Promise.resolve(new Response(JSON.stringify({ templates: VORLAGEN, count: VORLAGEN.length }), { status: 200 }));
  if (pfad === '/smtp/email' && methode === 'POST') { gesendet++; return Promise.resolve(new Response(JSON.stringify({ messageId: '<202611140001.abc@smtp-relay.example>' }), { status: 201 })); }
  return Promise.resolve(new Response('{}', { status: 404 }));
}
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus' });
const person = (id: string, o: Record<string, unknown> = {}) => ({ id, vorname: 'Erika', nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'neu', kreis: 'B', aktivitaeten: [], einwilligungen: [], ...o });
const JETZT = new Date();
const vorher = (tage: number) => new Date(JETZT.getTime() - tage * 86_400_000).toISOString();
const buchung = (id: string, kontaktId: string, entschiedenAm: string) => ({
  id, seiteId: 'bs-1', start: '2026-11-20T10:00:00', ende: '2026-11-20T10:30:00', status: 'bestaetigt', name: 'Erika Probe', email: `${kontaktId}@example.invalid`,
  einwilligung: { wortlaut: 'x', version: '1', am: entschiedenAm }, tokenHash: 'h', angelegt: entschiedenAm, reserviertBis: entschiedenAm, statusAm: entschiedenAm, entschiedenAm, kontaktId,
});
const vorlegen = (kuerzel: string, kontaktId: string) => bs.wirkungVorlegen({ art: 'brevo', kuerzel, kontaktId }, { start: JETZT.toISOString(), daten: {}, person: 'pia' }, { fuer: 'pia', kennung: 'v-1', h: 'test-haus', jetzt: JETZT });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  bs = await import('@/lib/prozesse/bausteine-server');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  gesendet = 0;
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(fakeFetch as typeof fetch);
  await db.saveJson('konten', { konten: [konto('k1', 'pia', 'inhaber')], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [
    person('c-frisch-01'),
    person('c-akte-01', { aktivitaeten: [{ am: vorher(1), art: 'mail', von: 'pia', text: 'TERMIN-01 · Betreff 21', brevo: { messageId: '<202611130002.abc@smtp-relay.example>', vorlageId: 21, kuerzel: 'TERMIN-01' } }] }),
    person('c-alt-01', { aktivitaeten: [{ am: vorher(40), art: 'mail', von: 'pia', text: 'TERMIN-01 · Betreff 21', brevo: { messageId: '<202610010002.abc@smtp-relay.example>', vorlageId: 21, kuerzel: 'TERMIN-01' } }] }),
    person('c-buchung-01'),
  ] });
  await (await import('@/lib/brevo/vorlagen-server')).vorlagenAbholen({ person: 'pia' });
});

describe('Termin-Bestätigung nicht doppelt', () => {
  it('ohne vorherige Bestätigung: TERMIN-01 wird vorgeschlagen', async () => {
    expect(await vorlegen('TERMIN-01', 'c-frisch-01')).toMatchObject({ art: 'vorlegen' });
  });

  it('Akte trägt schon eine Mail mit TERMIN-01 (letzte 14 Tage) → „schon erledigt“; älter → wieder vorgeschlagen', async () => {
    expect(await vorlegen('TERMIN-01', 'c-akte-01')).toEqual({ art: 'weiter', grund: 'schon-erledigt' });
    expect(await vorlegen('TERMIN-01', 'c-alt-01')).toMatchObject({ art: 'vorlegen' });
    // Andere Vorlagen sind nicht betroffen.
    expect(await vorlegen('TEST-01', 'c-akte-01')).toMatchObject({ art: 'vorlegen' });
  });

  it('Automatik-Lauf zur Buchung gemerkt (gesendet oder unklar, auch ohne Spur in der Akte) → „schon erledigt“', async () => {
    const { buchungHaushalt } = await import('@/lib/kalender/buchung-speicher');
    await db.saveJson(`buchung--${await buchungHaushalt()}`, { seiten: [], buchungen: [buchung('bu-test-01', 'c-buchung-01', vorher(0.1))] });
    expect(await vorlegen('TERMIN-01', 'c-buchung-01')).toMatchObject({ art: 'vorlegen' });
    const { einmalig } = await import('@/lib/store/anfragen');
    await einmalig('brevo-automatik', 'auto-termin-bu-test-01', async () => ({ status: 409, body: { ok: false, ungesendet: false } }), () => Date.now(), { merken: () => true });
    expect(await vorlegen('TERMIN-01', 'c-buchung-01')).toEqual({ art: 'weiter', grund: 'schon-erledigt' });
  });

  it('Freigabe eines älteren Vorschlags: Bestätigung ist inzwischen raus → nichts gesendet, Vorschlag erledigt', async () => {
    const v = await vorlegen('TERMIN-01', 'c-frisch-01');
    if (v.art !== 'vorlegen') throw new Error('kein Vorschlag');
    // Inzwischen ging die automatische Bestätigung raus (Vermerk in der Akte).
    await db.updateJson<{ kontakte: { id: string; aktivitaeten: unknown[] }[] }>('kontakte', cur => ({ kontakte: cur!.kontakte.map(k => (k.id === 'c-frisch-01' ? { ...k, aktivitaeten: [{ am: new Date().toISOString(), art: 'mail', von: 'pia', text: 'TERMIN-01', brevo: { messageId: '<202611140009.abc@smtp-relay.example>', vorlageId: 21, kuerzel: 'TERMIN-01' } }] } : k)) }));
    const r = await bs.wirkungUebernehmen('pia', v.wirkung, { vid: 'v-1', kennung: 'v-1' });
    expect(r).toMatchObject({ ok: true, text: expect.stringMatching(/schon automatisch/) });
    expect(gesendet).toBe(0);
  });
});
