// ─── Wächter: ausfallsicherer Modellzugang + Vorwarnung (18.12.2026) ──────────────────────────────────────────────────────────────
// Eigener Datenordner, erfundene Personen (@example.invalid), nachgebaute Anbieter (kein Netz). Prüft: Rückfall nur auf einen eingerichteten,
// mindestens gleich geschützten Zugang (nie schwächer, Gesundheit bleibt an der Mindeststufe), typisierter Offline-Grund ohne Ersatz, Satz für
// den Manni-Chat, Protokoll mit tatsächlichem Anbieter, EINE Glocke je Leer-Phase, Status-Zustand und HOI-Befunde.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { generateKeyPairSync } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-ausfallsicher-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-ausfall';
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KI_VORGABE = 'kompatibel';
process.env.ANTHROPIC_API_KEY = 'nur-test-schluessel';
delete process.env.MAKE_OS_KI_ANBIETER_TOR;

const ENV = ['GOOGLE_VERTEX_PROJEKT', 'GOOGLE_VERTEX_DIENSTKONTO', 'GOOGLE_VERTEX_CLAUDE', 'GOOGLE_VERTEX_CLAUDE_REGION', 'GOOGLE_VERTEX_ZDR', 'MAKE_OS_KI_ANBIETER_TOR', 'MAKE_OS_KI_BUDGET_MONAT_EURO'];
const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048, privateKeyEncoding: { type: 'pkcs8', format: 'pem' }, publicKeyEncoding: { type: 'spki', format: 'pem' } });
const DIENSTKONTO = Buffer.from(JSON.stringify({ type: 'service_account', client_email: 'make-os-test@test-projekt.iam.gserviceaccount.com', private_key: privateKey, token_uri: 'https://oauth2.googleapis.com/token' })).toString('base64');
function vertexEinrichten(o: { zdr?: boolean } = {}) {
  process.env.GOOGLE_VERTEX_PROJEKT = 'test-projekt-123';
  process.env.GOOGLE_VERTEX_DIENSTKONTO = DIENSTKONTO;
  process.env.GOOGLE_VERTEX_CLAUDE = 'an';
  if (o.zdr) process.env.GOOGLE_VERTEX_ZDR = 'bestaetigt';
}

let db: typeof import('@/lib/store/local-db');
let anthropic: typeof import('@/lib/anthropic');
let http: typeof import('@/lib/ki/adapter/http');
let auth: typeof import('@/lib/ki/adapter/google-auth');
let ke: typeof import('@/lib/datenschutz/ki-einstellungen');

const ANTWORT = (text = 'Erledigt.') => new Response(JSON.stringify({ content: [{ type: 'text', text }], stop_reason: 'end_turn', usage: { input_tokens: 3, output_tokens: 2 } }), { status: 200 });
const GUTHABEN_LEER = () => new Response('{"type":"error","error":{"type":"invalid_request_error","message":"Your credit balance is too low to access the Anthropic API."}}', { status: 400 });
const UEBERLAST = () => new Response('{"type":"error","error":{"type":"overloaded_error","message":"Overloaded"}}', { status: 529 });
let googleAufrufe: string[] = [];
let googleKaputt = false;
function googleFake(url: string): Promise<Response> {
  googleAufrufe.push(url);
  if (url === 'https://oauth2.googleapis.com/token') return Promise.resolve(new Response(JSON.stringify({ access_token: 'tok', expires_in: 3600 }), { status: 200 }));
  if (url.endsWith(':rawPredict')) return Promise.resolve(googleKaputt ? new Response('kaputt', { status: 503 }) : ANTWORT('Aus der EU.'));
  return Promise.resolve(new Response('nicht nachgebaut', { status: 404 }));
}
async function registerFreigeben() {
  const { EMPFAENGER_START } = await import('@/lib/datenschutz/einrichtung');
  await db.saveJson('datenschutz-einrichtung', { empfaenger: EMPFAENGER_START.map(e => (e.id === 'google-vertex' ? { ...e, archiviert: undefined, avv: { status: 'bestaetigt' as const, am: '2026-12-18' } } : e)) });
}
async function bis(f: () => Promise<boolean>): Promise<void> { for (let i = 0; i < 60; i++) { if (await f()) return; await new Promise(r => setTimeout(r, 50)); } }
const ki = (kategorien: import('@/lib/datenschutz/ki-einstellungen').KiKategorie[] = ['crm']) => ({ lauf: 'aufruf' as const, person: 'lena', kategorien });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  anthropic = await import('@/lib/anthropic');
  http = await import('@/lib/ki/adapter/http');
  auth = await import('@/lib/ki/adapter/google-auth');
  ke = await import('@/lib/datenschutz/ki-einstellungen');
  await db.saveJson('konten', { konten: [
    { id: '1', speicher: 'lena', email: 'lena@example.invalid', name: 'Lena Prüf', rolle: 'inhaber', hash: 'x', salz: 'x', angelegt: '2026-09-01T08:00:00.000Z', teilt: { gesundheit: [] }, haushalt: 'h-test' },
    { id: '2', speicher: 'jonas', email: 'jonas@example.invalid', name: 'Jonas Prüf', rolle: 'mitglied', hash: 'x', salz: 'x', angelegt: '2026-09-01T08:00:00.000Z', teilt: { gesundheit: [] }, haushalt: 'h-test' },
  ], einladungen: [] });
  const ein = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const z of ['verarbeiten', 'ki'] as const) expect((await ein.gesundheitErklaeren('lena', z, true, ein.GESUNDHEIT_FASSUNG)).ok).toBe(true);
  http._kiFetchSetzen(googleFake);
});
afterEach(async () => {
  vi.restoreAllMocks();
  for (const k of ENV) delete process.env[k];
  process.env.ANTHROPIC_API_KEY = 'nur-test-schluessel';
  googleAufrufe = []; googleKaputt = false;
  auth._tokenVergessen();
  anthropic._guthabenSetzen(0);
  anthropic._stoerungSetzen('anthropic', 0); anthropic._stoerungSetzen('anthropic-vertex-eu', 0);
  await db.saveJson('datenschutz-einrichtung', {});
  await db.saveJson('ki-stand', {});
  await ke.aendereKiEinstellungen(d => ({ ...d, instanz: {} }));
});
afterAll(() => { http._kiFetchSetzen(null); rmSync(ordner, { recursive: true, force: true }); });

describe('Ausfall erkennen und benennen (rein)', () => {
  it('ausfallArt: Guthaben, Störung, kein Zugang — Sperren, Abbruch, Zeitgrenze und 400 sind kein Ausfall', async () => {
    const { ausfallArt, offlineGrund, offlineCode } = await import('@/lib/ki/ausfall');
    expect(ausfallArt({ ok: false, status: 402, error: 'guthaben-leer' })).toBe('guthaben');
    expect(ausfallArt({ ok: false, status: 0, error: 'no-key' })).toBe('kein-zugang');
    expect(ausfallArt({ ok: false, status: 401, error: 'invalid x-api-key' })).toBe('kein-zugang');
    for (const status of [429, 500, 503, 529]) expect(ausfallArt({ ok: false, status, error: 'x' })).toBe('stoerung');
    expect(ausfallArt({ ok: false, status: 0, error: 'fetch failed' })).toBe('stoerung');
    expect(ausfallArt({ ok: false, status: 0, error: 'Timeout nach 90s' })).toBeNull();
    expect(ausfallArt({ ok: false, status: 0, error: 'abgebrochen' })).toBeNull();
    expect(ausfallArt({ ok: false, status: 403, error: 'ki-gesperrt:budget' })).toBeNull();
    expect(ausfallArt({ ok: false, status: 400, error: 'too long' })).toBeNull();
    expect(ausfallArt({ ok: true, status: 200 })).toBeNull();
    expect(offlineGrund({ ok: false, status: 500, error: 'x', offline: 'guthaben' })).toBe('guthaben');
    expect(offlineCode('stoerung')).toBe('ki-offline:stoerung');
  });
  it('Manni-Satz: was los ist + was ohne KI geht; ohne Namen, Beträge, Technik', async () => {
    const { manniOffline, manniOfflineSatz, OHNE_KI_GEHT } = await import('@/lib/manni/offline');
    for (const g of ['guthaben', 'stoerung', 'kein-zugang', 'budget'] as const) {
      const s = manniOfflineSatz(g);
      expect(s).toContain('offline');
      expect(s).toContain(OHNE_KI_GEHT);
      expect(s).toMatch(/Freigaben/);
      expect(s).not.toMatch(/\d+\s?(€|EUR|\$)|Anthropic|ANTHROPIC_API_KEY|\(\d{3}\)/);
    }
    expect(manniOfflineSatz('guthaben')).toMatch(/Guthaben.*aufladen/);
    expect(manniOffline({ ok: false, status: 402, error: 'guthaben-leer' })).toMatchObject({ grund: 'guthaben', code: 'ki-offline:guthaben' });
    expect(manniOffline({ ok: false, status: 403, error: 'ki-gesperrt:budget' })).toMatchObject({ grund: 'budget' });
    expect(manniOffline({ ok: false, status: 403, error: 'ki-gesperrt:hintergrund-aus' })).toBeNull();
    expect(manniOffline({ ok: false, status: 400, error: 'abgelehnt' })).toBeNull();
    expect(manniOffline({ ok: true, status: 200 })).toBeNull();
  });
});

describe('Ohne Ersatz-Zugang: wie bisher, aber mit typisiertem Grund + EINE Glocke', () => {
  it('Guthaben leer → `guthaben-leer` + offline „guthaben“, Pause ohne Netz; Glocke an den Inhaber genau einmal je Leer-Phase', async () => {
    const netz = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => GUTHABEN_LEER());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-leer', ki: ki() });
    expect(r).toMatchObject({ ok: false, status: 402, error: 'guthaben-leer', offline: 'guthaben' });
    expect(anthropic.guthabenLeer()).toBe(true);
    const r2 = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-leer2', ki: ki() });
    expect(r2).toMatchObject({ error: 'guthaben-leer', offline: 'guthaben' });
    expect(netz).toHaveBeenCalledTimes(1);
    await bis(async () => JSON.stringify(await db.loadJson('meldungen--lena')).includes(anthropic.GUTHABEN_LEER_TITEL));
    const glocke = JSON.stringify(await db.loadJson('meldungen--lena'));
    expect(glocke.split(anthropic.GUTHABEN_LEER_TITEL).length - 1).toBe(1);
    expect(JSON.stringify(await db.loadJson('meldungen--jonas'))).not.toContain(anthropic.GUTHABEN_LEER_TITEL); // nur Inhaber
    // derselbe Befund noch einmal (anderer Prozess, gleiche Leer-Phase) → keine zweite Glocke
    expect(await anthropic.guthabenLeerFesthalten(new Date().toISOString())).toBe(false);
    expect(((await db.loadJson<{ guthabenGemeldetAm?: string }>('ki-stand'))?.guthabenGemeldetAm)).toBeTruthy();
  });
  it('Überlast ohne Ersatz → offline „stoerung“ (kein roher Fehler für die Oberfläche)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => UEBERLAST());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-529', retries: 0, ki: ki() });
    expect(r).toMatchObject({ ok: false, offline: 'stoerung' });
    expect(anthropic.gestoerteZugaenge()).toContain('anthropic');
  });
  it('kein Schlüssel und kein Ersatz → `no-key` + offline „kein-zugang“', async () => {
    delete process.env.ANTHROPIC_API_KEY;
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-ohne', ki: ki() });
    expect(r).toMatchObject({ error: 'no-key', offline: 'kein-zugang' });
  });
});

describe('Mit eingerichtetem Ersatz (Claude über Vertex EU, AVV bestätigt)', () => {
  it('Guthaben leer beim ersten Aufruf → derselbe Aufruf über Vertex EU; Protokoll zeigt beide Zugänge ohne Inhalte; danach direkt Vertex', async () => {
    vertexEinrichten();
    await registerFreigeben();
    const netz = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => GUTHABEN_LEER());
    const r = await anthropic.askText({ system: 'SYS', user: 'GEHEIME-FRAGE', zweck: 'test-rueck', ki: ki() });
    expect(r).toMatchObject({ ok: true, text: 'Aus der EU.', anbieter: 'anthropic-vertex-eu', rueckfallVon: 'anthropic' });
    expect(r.offline).toBeUndefined();
    expect(netz).toHaveBeenCalledTimes(1);
    expect(googleAufrufe.some(u => u.endsWith(':rawPredict'))).toBe(true);
    const { kiProtokollLesen } = await import('@/lib/datenschutz/ki-protokoll');
    await bis(async () => (await kiProtokollLesen({ person: 'lena', monate: 1 })).filter(z => z.zweck === 'test-rueck').length >= 2);
    const zeilen = (await kiProtokollLesen({ person: 'lena', monate: 1 })).filter(z => z.zweck === 'test-rueck');
    expect(zeilen).toEqual(expect.arrayContaining([
      expect.objectContaining({ anbieter: 'anthropic', ergebnis: 'fehler', grund: 'ausfall:guthaben' }),
      expect.objectContaining({ anbieter: 'anthropic-vertex-eu', ergebnis: 'ok', grund: 'rueckfall:guthaben', stufe: 'eu' }),
    ]));
    expect(JSON.stringify(zeilen)).not.toContain('GEHEIME-FRAGE');
    // In der Pause geht der nächste Aufruf gleich an den Ersatz (kein Versuch bei Anthropic).
    const r2 = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-rueck2', ki: ki() });
    expect(r2).toMatchObject({ ok: true, anbieter: 'anthropic-vertex-eu', rueckfallVon: 'anthropic' });
    expect(netz).toHaveBeenCalledTimes(1);
  });
  it('Überlast bei Anthropic → Vertex; Strom ohne gezeigtes Stück darf auch zurückfallen', async () => {
    vertexEinrichten();
    await registerFreigeben();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => UEBERLAST());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-529-rueck', retries: 0, ki: ki() });
    expect(r).toMatchObject({ ok: true, anbieter: 'anthropic-vertex-eu', rueckfallVon: 'anthropic' });
    anthropic._stoerungSetzen('anthropic', 0);
    const stuecke: string[] = [];
    const s = await anthropic.askStream({ system: 'x', user: 'y', zweck: 'test-strom-rueck', retries: 0, ki: ki() }, { onText: t => stuecke.push(t) });
    expect(s).toMatchObject({ ok: true, anbieter: 'anthropic-vertex-eu' });
    expect(stuecke.join('')).toBe('Aus der EU.');
  });
  it('Gesundheit ohne ZDR beim Ersatz: KEIN Rückfall (Mindeststufe bleibt) → offline', async () => {
    vertexEinrichten({ zdr: false });
    await registerFreigeben();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => GUTHABEN_LEER());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-g', ki: ki(['gesundheit']) });
    expect(r).toMatchObject({ ok: false, offline: 'guthaben' });
    expect(googleAufrufe.some(u => u.endsWith(':rawPredict'))).toBe(false);
  });
  it('Ersatz ohne bestätigten AVV im Register zählt nicht', async () => {
    vertexEinrichten();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => GUTHABEN_LEER());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-avv', ki: ki() });
    expect(r).toMatchObject({ ok: false, offline: 'guthaben' });
    expect(googleAufrufe).toEqual([]);
  });
  it('mit Anbieter-Tor: fällt die EU-Wahl (Familie) aus, nie Rückfall auf Anthropic direkt (schwächer)', async () => {
    process.env.MAKE_OS_KI_ANBIETER_TOR = 'an';
    vertexEinrichten();
    await registerFreigeben();
    googleKaputt = true;
    const netz = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ANTWORT());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-fam', retries: 0, ki: ki(['familie']) });
    expect(r).toMatchObject({ ok: false, offline: 'stoerung' });
    expect(netz).not.toHaveBeenCalled();
  });
  it('mit Anbieter-Tor: Guthaben leer WÄHREND des Aufrufs → Vertex EU (gleich oder stärker)', async () => {
    process.env.MAKE_OS_KI_ANBIETER_TOR = 'an';
    vertexEinrichten();
    await registerFreigeben();
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => GUTHABEN_LEER());
    const r = await anthropic.askText({ system: 'x', user: 'y', zweck: 'test-tor-rueck', ki: ki() });
    expect(r).toMatchObject({ ok: true, anbieter: 'anthropic-vertex-eu', rueckfallVon: 'anthropic' });
  });
});

describe('Zustand für die Oberfläche und HOI', () => {
  it('kiBereitschaft: bereit · Ersatz · Grund — ohne Schlüsselwerte', async () => {
    const { kiBereitschaft } = await import('@/lib/ki/bereitschaft');
    expect(await kiBereitschaft()).toEqual({ bereit: true, anbieter: 'anthropic' });
    anthropic._guthabenSetzen(Date.now());
    expect(await kiBereitschaft()).toEqual({ bereit: false, grund: 'guthaben' });
    vertexEinrichten();
    await registerFreigeben();
    const b = await kiBereitschaft();
    expect(b).toEqual({ bereit: true, anbieter: 'anthropic-vertex-eu', rueckfall: true, grund: 'guthaben' });
    expect(JSON.stringify(b)).not.toMatch(/nur-test-schluessel|test-projekt|PRIVATE/);
    anthropic._guthabenSetzen(0);
    for (const k of ENV) delete process.env[k];
    delete process.env.ANTHROPIC_API_KEY;
    expect(await kiBereitschaft()).toEqual({ bereit: false, grund: 'kein-zugang' });
  });
  it('kiBereitschaft: Budget erreicht → nicht bereit, Grund „budget“ (ohne Glocke)', async () => {
    await ke.aendereKiEinstellungen(d => ({ ...d, instanz: { budget: { monatEuroCent: 100 } } }));
    const heute = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Berlin' });
    await db.saveJson('ki-verbrauch', { tage: [{ tag: heute, posten: [{ modell: 'claude-sonnet-5', zweck: 'test', ein: 1, aus: 1, anzahl: 1, cent: 500 }] }] });
    const { kiBereitschaft } = await import('@/lib/ki/bereitschaft');
    expect(await kiBereitschaft()).toEqual({ bereit: false, grund: 'budget' });
    await db.saveJson('ki-verbrauch', { tage: [] });
  });
  it('HOI: Guthaben leer ohne Ersatz rot, mit Ersatz gelb; Budget ab 80 % gelb, erreicht rot', async () => {
    const { kiBefunde } = await import('@/lib/hoi/lage');
    const leer = '2026-12-18T09:00:00.000Z';
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: null }).find(b => b.id === 'ki')?.ampel).toBe('gruen');
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: leer }).find(b => b.id === 'ki')?.ampel).toBe('rot');
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: leer, ersatz: true }).find(b => b.id === 'ki')?.ampel).toBe('gelb');
    expect(kiBefunde({ schluessel: false, guthabenLeerSeit: null }).find(b => b.id === 'ki')?.ampel).toBe('grau');
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: null, budgetStufe: 50 }).some(b => b.id === 'ki-budget')).toBe(false);
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: null, budgetStufe: 80 }).find(b => b.id === 'ki-budget')?.ampel).toBe('gelb');
    expect(kiBefunde({ schluessel: true, guthabenLeerSeit: null, budgetStufe: 100 }).find(b => b.id === 'ki-budget')?.ampel).toBe('rot');
  });
  it('Budget 80 %: EINE Glocke an alle Inhaber je Monat und Stufe (vorhandener Weg budgetMelden)', async () => {
    const { budgetMelden } = await import('@/lib/ki/tor');
    const jetzt = new Date('2026-12-18T10:00:00Z');
    expect(await budgetMelden(80, jetzt)).toBe(true);
    expect(await budgetMelden(80, jetzt)).toBe(false);
    expect(await budgetMelden(80, new Date('2027-01-05T10:00:00Z'))).toBe(true);
  });
});
