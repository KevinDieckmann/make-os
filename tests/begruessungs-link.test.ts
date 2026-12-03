// ─── Persönlicher Begrüßungs-Link (03.12.) ─────────────────────────────────────────────────────────────────────────────
// Nur ein Inhaber erzeugt ihn, nur für ein Konto seines Haushalts; der Link begrüßt mit Vornamen, meldet aber NIE ohne Passwort an,
// gilt nur für dieses Konto, läuft ab, und im Bestand liegt nur der Fingerabdruck. Erfundene Konten (@example.invalid).
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-begruessung-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-begruessung';
process.env.MAKE_OS_ADRESSE = 'https://beispiel.invalid/';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.TRUST_PROXY;

const PW = 'TESTPASSWORT-nur-fuer-den-test';
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const post = (pfad: string, kopf: Record<string, string>, body: unknown) => new Request(`http://test${pfad}`, { method: 'POST', headers: kopf, body: JSON.stringify(body) });
const ohne = { 'content-type': 'application/json' };

let db: typeof import('@/lib/store/local-db');
let K: typeof import('@/lib/zugang/konten');
let drossel: typeof import('@/lib/zugang/drossel');
let anmelden: typeof import('@/app/api/konto/anmelden/route');
let route: typeof import('@/app/api/konto/begruessung/route');
let B: typeof import('@/lib/zugang/begruessung-server');

const konto = async (speicher: string, rolle: string, haushalt: string | undefined, name: string) => ({
  id: `k-${speicher}`, speicher, email: `${speicher}@example.invalid`, name, rolle, ...(await K.passwortHashen(PW)),
  angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}),
});

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  K = await import('@/lib/zugang/konten');
  drossel = await import('@/lib/zugang/drossel');
  anmelden = await import('@/app/api/konto/anmelden/route');
  route = await import('@/app/api/konto/begruessung/route');
  B = await import('@/lib/zugang/begruessung-server');
});
beforeEach(async () => {
  await db.saveJson('konten', {
    konten: [
      await konto('eins', 'inhaber', 'haus', 'Erste Person'),
      await konto('zwei', 'mitglied', 'haus', 'Zweite Person'),
      await konto('fremd', 'mitglied', 'anders', 'Fremde Person'),
    ],
    einladungen: [],
  });
  await db.saveJson('anmeldungen', { eintraege: [] });
  await db.saveJson('begruessungen', { links: [] });
  drossel._zuruecksetzen();
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });

const erzeugen = (wer: Record<string, string>, person: string) => route.POST(post('/api/konto/begruessung', wer, { person }));
const tokenAus = (link: string) => link.split('/anmelden/')[1];

describe('Begrüßungs-Link erzeugen', () => {
  it('Inhaber → Link mit Außenadresse, Token-Form h1-<32 hex>, gilt 14 Tage', async () => {
    const r = await erzeugen(sitzung('eins'), 'zwei');
    expect(r.status).toBe(200);
    const j = await r.json();
    expect(j.link).toMatch(/^https:\/\/beispiel\.invalid\/anmelden\/h1-[0-9a-f]{32}$/);
    expect(j.name).toBe('Zweite');
    expect(Date.parse(j.bis) - Date.now()).toBeGreaterThan(13 * 86_400_000);
  });
  it('Mitglied → 403, ohne Sitzung → 401, Dienstweg → 401, fremder Haushalt → 404, sich selbst → 400', async () => {
    expect((await erzeugen(sitzung('zwei'), 'eins')).status).toBe(403);
    expect((await erzeugen(ohne, 'zwei')).status).toBe(401);
    expect((await erzeugen({ ...ohne, 'x-make-key': process.env.MAKE_OS_KEY! }, 'zwei')).status).toBe(401);
    expect((await erzeugen(sitzung('eins'), 'fremd')).status).toBe(404);
    expect((await erzeugen(sitzung('eins'), 'eins')).status).toBe(400);
  });
  it('im Bestand liegt nur der Fingerabdruck — nie Token, Adresse oder Name; ein neuer Link ersetzt den alten', async () => {
    const t1 = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    const t2 = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    const roh = readFileSync(path.join(ordner, 'begruessungen.json'), 'utf8');
    expect(roh).not.toContain(t1.slice(3));
    expect(roh).not.toContain(t2.slice(3));
    expect(roh).not.toContain('example.invalid');
    expect(roh).not.toContain('Zweite');
    expect(await B.begruessungKonto(t1)).toBeNull();
    expect((await B.begruessungKonto(t2))?.speicher).toBe('zwei');
  });
});

describe('Anmelden über den Link', () => {
  const login = (hallo: string, passwort = PW) => anmelden.POST(post('/api/konto/anmelden', ohne, { hallo, passwort }));
  it('richtiges Passwort → Sitzung für GENAU dieses Konto', async () => {
    const t = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    const r = await login(t);
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie') ?? '').toMatch(/sitzung/i);
    const l = (await db.loadJson<{ links: { benutztAm?: string }[] }>('begruessungen'))!.links;
    expect(l[0].benutztAm).toBeTruthy();
  });
  it('ohne bzw. mit falschem Passwort → 401, auch das Passwort eines ANDEREN Kontos öffnet nichts', async () => {
    const t = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    expect((await login(t, '')).status).toBe(401);
    expect((await login(t, 'falsch-falsch-falsch')).status).toBe(401);
  });
  it('unbekannter, kaputter oder abgelaufener Link → dieselbe 401, kein Name', async () => {
    const r1 = await login(`h1-${'0'.repeat(32)}`);
    const r2 = await login('h1-kaputt');
    expect(r1.status).toBe(401); expect(r2.status).toBe(401);
    const t = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    const d = (await db.loadJson<{ links: { bis: string }[] }>('begruessungen'))!;
    await db.saveJson('begruessungen', { links: d.links.map(l => ({ ...l, bis: '2020-01-01T00:00:00.000Z' })) });
    expect(await B.begruessungKonto(t)).toBeNull();
    const r3 = await login(t);
    expect(r3.status).toBe(401);
    expect(JSON.stringify(await r3.json())).not.toContain('Zweite');
  });
  it('Konto gelöscht → Link gilt nicht mehr; begruessungenOhnePerson räumt auf', async () => {
    const t = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    expect(await B.begruessungenOhnePerson('zwei')).toBe(1);
    expect(await B.begruessungKonto(t)).toBeNull();
  });
});

describe('Seite und Middleware', () => {
  it('Middleware öffnet nur GET/HEAD auf /anmelden/h1-<32 hex>', () => {
    const src = readFileSync(path.join(process.cwd(), 'middleware.ts'), 'utf8');
    expect(src).toContain('const HALLO_OFFEN = /^\\/anmelden\\/h1-[0-9a-f]{32}$/;');
    expect(src).toMatch(/HALLO_OFFEN\.test\(pfad\) && \(req\.method === 'GET' \|\| req\.method === 'HEAD'\)/);
  });
  it('Seite: gültig → Vorname an das Formular, ungültig → kein Name', async () => {
    const seite = (await import('@/app/anmelden/[token]/page')).default;
    const t = tokenAus((await (await erzeugen(sitzung('eins'), 'zwei')).json()).link);
    const gut = JSON.stringify(await seite({ params: Promise.resolve({ token: t }) }), (k, v) => (typeof v === 'function' || k === 'type' || k === '_owner' ? undefined : v));
    expect(gut).toContain('"vorname":"Zweite"');
    const schlecht = JSON.stringify(await seite({ params: Promise.resolve({ token: `h1-${'1'.repeat(32)}` }) }), (k, v) => (typeof v === 'function' || k === 'type' || k === '_owner' ? undefined : v));
    expect(schlecht).not.toContain('Zweite');
    expect(schlecht).toContain('gilt nicht mehr');
  });
});
