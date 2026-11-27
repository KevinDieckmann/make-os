// ─── Brücke „Belegt“ (27.11., Private App Etappe 4) ─────────────────────────────────────────────────────────────────────────────────
// Route in der PRIVATEN Instanz (eigener Schlüssel, nur Zeitfenster, nie Titel/Ort), Middleware (der Schlüssel öffnet nur diese Route),
// Leser in der BUSINESS-Instanz (säubern, Ausfall → nie still frei, ohne Konfiguration bit-gleich und ohne Aufruf).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { NextRequest } from 'next/server';

const ordner = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const o = require('node:fs').mkdtempSync(require('node:path').join(require('node:os').tmpdir(), 'make-os-bruecke-')) as string;
  process.env.MAKE_OS_DATEN_DIR = o;
  process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-bruecke-route';
  process.env.MAKE_OS_KEY = 'dienst-test-bruecke';
  return o;
});
const BKEY = 'b'.repeat(48);

import { zeitraumPruefen, zusammenfassen, fensterAusVerfuegbarkeit, belegtSaeubern } from '@/lib/bruecke/belegt';
import { verfuegbarkeitAus, istFrei } from '@/lib/kalender/verfuegbarkeit-regeln';
import { belegungenAus } from '@/lib/kalender/freie-zeit';
import { plaetzeFuerSeite, LEER, type BuchungsSeite } from '@/lib/kalender/buchung';
import { brueckeBefunde } from '@/lib/hoi/lage';
import { startPruefung } from '@/lib/zugang/start-riegel';
import type { TerminMitBezug } from '@/lib/kalender/bezug';

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let route: { GET: H };
let leser: typeof import('@/lib/bruecke/leser');
let vf: typeof import('@/lib/kalender/verfuegbarkeit');
let middleware: typeof import('@/middleware').middleware;

const VON = '2026-12-07', BIS = '2026-12-14'; // Mo–So
const marke = { 'x-make-bruecke-ok': '1' };
const get = (q: string, kopf: Record<string, string> = marke) => route.GET(new Request(`http://localhost/api/bruecke/belegt?${q}`, { headers: kopf }));
const mw = (pfad: string, kopf: Record<string, string> = {}, methode = 'GET') => middleware(new NextRequest(`https://privat.example.test${pfad}`, { method: methode, headers: kopf }));

beforeAll(async () => {
  vi.stubEnv('SESSION_SECRET', 's'.repeat(40));
  vi.stubEnv('ICLOUD_APPLE_ID', ''); vi.stubEnv('ICLOUD_APP_PASSWORT', ''); vi.stubEnv('GOOGLE_CLIENT_ID', ''); vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
  db = await import('@/lib/store/local-db');
  route = await import('@/app/api/bruecke/belegt/route') as unknown as { GET: H };
  leser = await import('@/lib/bruecke/leser');
  vf = await import('@/lib/kalender/verfuegbarkeit');
  ({ middleware } = await import('@/middleware'));
  await db.saveJson('konten', { konten: [
    { id: 'k1', speicher: 'kevin', email: 'kevin@example.invalid', name: 'Kevin Beispiel', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'h' },
  ], einladungen: [] });
  await db.saveJson('kalender-einstellungen', { kalender: { kevin: 'Testkalender', malin: 'Malin-Kalender', beide: 'Gemeinsam' } });
  const ev = (id: string, titel: string, s: string, e: string, extra: Record<string, unknown> = {}) => ({ id, title: titel, startDate: s, endDate: e, calendarName: 'Testkalender', ...extra });
  await db.saveJson('calendar-cache', { events: [
    ev('e1', 'Geheim: Arzttermin', `${VON}T10:00:00`, `${VON}T11:00:00`, { location: 'Geheimstraße 1' }),
    ev('e2', 'Geheim: Anschluss', `${VON}T10:30:00`, `${VON}T12:00:00`), // überlappt e1 → ein Fenster 10:00–12:00
    ev('e3', 'Geheim: Zahnarzt', `${VON}T14:00:00`, `${VON}T14:30:00`),
    ev('e4', 'Geheim: ganztägig', '2026-12-09T00:00:00', '2026-12-10T00:00:00', { allDay: true }), // ganztägig = nicht beschäftigt (Mac-Stand)
  ], at: '2026-12-01T00:00:00Z' });
});
afterAll(async () => { await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten(); rmSync(ordner, { recursive: true, force: true }); vi.unstubAllEnvs(); });
beforeEach(() => { vi.stubEnv('MAKE_OS_BRUECKE_KEY', BKEY); vi.stubEnv('MAKE_OS_INSTANZ', 'privat'); vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', 'privat'); });

describe('reine Logik', () => {
  it('Zeitraum: Kalendertage, bis nach von, höchstens 62 Tage', () => {
    expect(zeitraumPruefen('kevin', '2026-12-01', '2027-01-01').ok).toBe(true);
    expect(zeitraumPruefen('kevin', '2026-12-01', '2026-12-01').ok).toBe(false);
    expect(zeitraumPruefen('kevin', '2026-12-01', '2027-02-01').ok).toBe(true);   // 62 Tage
    expect(zeitraumPruefen('kevin', '2026-12-01', '2027-02-02').ok).toBe(false);  // 63
    expect(zeitraumPruefen('kevin', '2026-02-30', '2026-03-05').ok).toBe(false);
    expect(zeitraumPruefen('Kevin X', '2026-12-01', '2026-12-05').ok).toBe(false);
  });
  it('zusammenfassen: Überlappung und Berührung, ganztags nur bei vollem Tag', () => {
    const z = zusammenfassen([
      { von: '2026-12-07T10:30:00', bis: '2026-12-07T12:00:00' }, { von: '2026-12-07T10:00:00', bis: '2026-12-07T11:00:00' },
      { von: '2026-12-07T12:00:00', bis: '2026-12-07T12:30:00' }, { von: '2026-12-08T00:00:00', bis: '2026-12-09T00:00:00' },
    ]);
    expect(z).toEqual([{ von: '2026-12-07T10:00:00', bis: '2026-12-07T12:30:00' }, { von: '2026-12-08T00:00:00', bis: '2026-12-09T00:00:00', ganztags: true }]);
  });
  it('Fenster aus der Verfügbarkeit: abgesagte und freie (TRANSP) zählen nicht, ganz abwesend = ganzer Tag, nie Titel/Ort', () => {
    const t = (o: Partial<TerminMitBezug> & { wer: string }) => ({ id: 'x', uid: 'x', href: '', titel: 'GEHEIMTITEL', start: `${VON}T09:00:00`, ende: `${VON}T10:00:00`, ganztags: false, kalender: 'K', kalenderId: '', ort: 'GEHEIMORT', serie: false, mitTeilnehmern: false, bearbeitbar: true, art: 'termin' as const, beschaeftigt: true, sichtbarkeit: 'standard' as const, ...o }) as TerminMitBezug & { wer: string };
    const v = verfuegbarkeitAus({ person: 'kevin', von: VON, bis: BIS, termine: [
      t({ wer: 'kevin' }), t({ wer: 'kevin', start: `${VON}T11:00:00`, ende: `${VON}T12:00:00`, abgesagt: true }), t({ wer: 'kevin', start: `${VON}T13:00:00`, ende: `${VON}T14:00:00`, beschaeftigt: false }),
      t({ wer: 'kevin', art: 'abwesend', ganztags: true, start: '2026-12-10T00:00:00', ende: '2026-12-11T00:00:00' }), t({ wer: 'malin', start: `${VON}T16:00:00`, ende: `${VON}T17:00:00` }),
    ] });
    const f = fensterAusVerfuegbarkeit(v);
    expect(f).toEqual([{ von: `${VON}T09:00:00`, bis: `${VON}T10:00:00` }, { von: '2026-12-10T00:00:00', bis: '2026-12-11T00:00:00', ganztags: true }]);
    expect(JSON.stringify(f)).not.toMatch(/GEHEIM|Titel|ort/i);
  });
  it('fremde Antwort säubern: nur von/bis/ganztags, Zusatzfelder weg, falsche Form/Person/Zeitraum/zu viele → Fehler', () => {
    const e = { person: 'kevin', von: VON, bis: BIS };
    const ok = belegtSaeubern({ ...e, stand: 'x', extra: 1, belegt: [{ von: `${VON}T10:00:00`, bis: `${VON}T11:00:00`, titel: 'Geheim', ort: 'x', art: 'termin', ganztags: true }] }, e);
    expect(ok).toEqual({ ok: true, fenster: [{ von: `${VON}T10:00:00`, bis: `${VON}T11:00:00` }] });
    expect(belegtSaeubern({ ...e, person: 'malin', belegt: [] }, e).ok).toBe(false);
    expect(belegtSaeubern({ ...e, belegt: [{ von: 'gestern', bis: 'heute' }] }, e).ok).toBe(false);
    expect(belegtSaeubern({ ...e, belegt: [{ von: '2026-12-20T10:00:00', bis: '2026-12-20T11:00:00' }] }, e).ok).toBe(false);
    expect(belegtSaeubern({ ...e, belegt: Array.from({ length: 4001 }, () => ({ von: `${VON}T10:00:00`, bis: `${VON}T11:00:00` })) }, e).ok).toBe(false);
    expect(belegtSaeubern('quatsch', e).ok).toBe(false);
    expect(belegtSaeubern({ ...e }, e).ok).toBe(false);
  });
});

describe('Middleware: der Schlüssel öffnet nur diese Route', () => {
  it('ohne gesetzten Schlüssel: 404 (auch mit Kopf)', async () => {
    vi.stubEnv('MAKE_OS_BRUECKE_KEY', '');
    expect((await mw('/api/bruecke/belegt?person=kevin')).status).toBe(404);
    expect((await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke': BKEY })).status).toBe(404);
  });
  it('richtiger Schlüssel: durch (Marke gesetzt, Schlüssel-Kopf nicht weitergereicht); falscher/fehlender → 401', async () => {
    const r = await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke': BKEY });
    expect(r.status).toBe(200);
    const durch = (r.headers.get('x-middleware-override-headers') ?? '').split(',');
    expect(durch).toContain('x-make-bruecke-ok');
    expect(durch).not.toContain('x-make-bruecke');
    expect((await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke': 'f'.repeat(48) })).status).toBe(401);
    expect((await mw('/api/bruecke/belegt?person=kevin')).status).toBe(401);
  });
  it('er öffnet keine andere Route und keinen Schreibweg', async () => {
    for (const p of ['/api/kalender', '/api/familie', '/api/state/tasks', '/api/hoi/lage', '/api/zulieferung', '/api/bruecke/belegt/x', '/api/gesundheit/index'])
      expect((await mw(p, { 'x-make-bruecke': BKEY })).status, p).toBe(401);
    expect((await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke': BKEY }, 'POST')).status).toBe(401);
  });
  it('ein selbst gesetzte Marke kommt nie durch (auch nicht über den Dienstweg)', async () => {
    expect((await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke-ok': '1' })).status).toBe(401);
    const r = await mw('/api/kalender', { 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-bruecke-ok': '1', 'x-make-bruecke': BKEY });
    expect((r.headers.get('x-middleware-override-headers') ?? '').split(',')).not.toContain('x-make-bruecke-ok');
  });
  it('Business-Instanz: die Route gibt es nicht (404)', async () => {
    vi.stubEnv('MAKE_OS_INSTANZ', 'business');
    expect((await mw('/api/bruecke/belegt?person=kevin', { 'x-make-bruecke': BKEY })).status).toBe(404);
  });
  it('Start-Riegel: ein kurzer Schlüssel ist im strengen Modus ein harter Mangel', () => {
    const env = { NODE_ENV: 'production', MAKE_OS_START_RIEGEL: 'streng', MAKE_OS_KEY: 'k'.repeat(40), SESSION_SECRET: 's'.repeat(40), MAKE_OS_BRUECKE_KEY: 'k'.repeat(30) };
    const b = startPruefung(env, { datenSchluessel: 40, pepper: 40 });
    expect(b.maengel.find(m => m.was === 'Brücken-Schlüssel')).toMatchObject({ art: 'zu-kurz', hart: true });
    expect(startPruefung({ ...env, MAKE_OS_BRUECKE_KEY: 'k'.repeat(40) }, { datenSchluessel: 40, pepper: 40 }).maengel.find(m => m.was === 'Brücken-Schlüssel')).toBeUndefined();
    expect(startPruefung({ ...env, MAKE_OS_BRUECKE_KEY: '' }, { datenSchluessel: 40, pepper: 40 }).maengel.find(m => m.was === 'Brücken-Schlüssel')).toBeUndefined();
  });
});

describe('Route der privaten Instanz', () => {
  it('ohne Marke (Dienstschlüssel, Sitzung, nichts) und ohne gesetzten Schlüssel: 404', async () => {
    expect((await get(`person=kevin&von=${VON}&bis=${BIS}`, { 'x-make-key': process.env.MAKE_OS_KEY! })).status).toBe(404);
    expect((await get(`person=kevin&von=${VON}&bis=${BIS}`, { 'x-make-user': 'kevin' })).status).toBe(404);
    vi.stubEnv('MAKE_OS_BRUECKE_KEY', '');
    expect((await get(`person=kevin&von=${VON}&bis=${BIS}`)).status).toBe(404);
  });
  it('Business-Instanz: 404', async () => {
    vi.stubEnv('MAKE_OS_INSTANZ', 'business');
    expect((await get(`person=kevin&von=${VON}&bis=${BIS}`)).status).toBe(404);
  });
  it('falscher Zeitraum → 400; unbekannte Person → 404 (nur mit der Antwort-Marke)', async () => {
    expect((await get(`person=kevin&von=${VON}`)).status).toBe(400);
    expect((await get(`person=kevin&von=2026-12-01&bis=2027-03-01`)).status).toBe(400);
    expect((await get(`person=Kevin%20X&von=${VON}&bis=${BIS}`)).status).toBe(400);
    const r = await get(`person=fremd&von=${VON}&bis=${BIS}`);
    expect(r.status).toBe(404);
    expect(r.headers.get('x-make-bruecke-antwort')).toBe('1');
  });
  it('Antwort: nur Zeitfenster, überlappende zusammengefasst, nie Titel/Ort/Kalender', async () => {
    const r = await get(`person=kevin&von=${VON}&bis=${BIS}`);
    expect(r.status).toBe(200);
    const text = await r.text();
    expect(text).not.toMatch(/Geheim|Arzt|straße|Testkalender|Zahnarzt|uid|"id"/i);
    const j = JSON.parse(text) as { person: string; von: string; bis: string; belegt: unknown[]; stand: string };
    expect(Object.keys(j).sort()).toEqual(['belegt', 'bis', 'person', 'stand', 'von']);
    expect(j.belegt).toEqual([{ von: `${VON}T10:00:00`, bis: `${VON}T12:00:00` }, { von: `${VON}T14:00:00`, bis: `${VON}T14:30:00` }]);
  });
});

// ── Leser in der Business-Instanz ──
const fakeAntwort = (belegt: unknown[], extra: Record<string, unknown> = {}) => (_u: string): Promise<Response> =>
  Promise.resolve(new Response(JSON.stringify({ person: 'kevin', von: VON, bis: BIS, stand: 'x', belegt, ...extra }), { status: 200, headers: { 'x-make-bruecke-antwort': '1' } }));
const BRUECKE_ENV = () => { vi.stubEnv('MAKE_OS_BRUECKE_ADRESSE', 'http://privat:3000'); vi.stubEnv('MAKE_OS_BRUECKE_KEY', BKEY); };

describe('Leser in der Business-Instanz', () => {
  beforeEach(() => { vi.stubEnv('MAKE_OS_INSTANZ', 'business'); vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', 'business'); leser._zuruecksetzen(); leser._fetchSetzen(null); });

  it('ohne Konfiguration: kein Aufruf, Verfügbarkeit bit-gleich (keine neuen Felder)', async () => {
    vi.stubEnv('MAKE_OS_BRUECKE_ADRESSE', ''); vi.stubEnv('MAKE_OS_BRUECKE_KEY', '');
    const f = vi.fn(); leser._fetchSetzen(f as never);
    expect(await leser.brueckeBelegt('kevin', VON, BIS)).toEqual({ konfiguriert: false });
    const v = await vf.verfuegbarkeitFuer('kevin', VON, BIS);
    expect(f).not.toHaveBeenCalled();
    expect(v.brueckeAusgefallen).toBeUndefined();
    expect(leser.brueckeLage()).toBeNull();
    expect(brueckeBefunde(leser.brueckeLage())).toEqual([]);
  });
  it('Adresse nur https bzw. intern; Schlüssel zu kurz → nicht eingerichtet (nie ein halber Aufruf)', () => {
    const k = (a: string, s = BKEY) => leser.brueckeKonfig({ MAKE_OS_BRUECKE_ADRESSE: a, MAKE_OS_BRUECKE_KEY: s });
    expect(k('https://privat.example.de')).not.toBeNull();
    expect(k('http://privat:3000')).not.toBeNull();
    expect(k('http://127.0.0.1:3001')).not.toBeNull();
    expect(k('http://privat.example.de')).toBeNull();
    expect(k('http://8.8.8.8')).toBeNull();
    expect(k('https://u:p@privat.example.de')).toBeNull();
    expect(k('ftp://privat')).toBeNull();
    expect(k('https://privat.example.de', 'kurz')).toBeNull();
  });
  it('Fenster kommen als „Belegt“ in die Verfügbarkeit (Zusatzfelder der Antwort verworfen); Anfrage trägt den Schlüssel im Kopf', async () => {
    BRUECKE_ENV();
    const aufrufe: { url: string; kopf: Record<string, string> }[] = [];
    leser._fetchSetzen(((u: string, i: { headers: Record<string, string> }) => { aufrufe.push({ url: u, kopf: i.headers }); return fakeAntwort([{ von: `${VON}T10:00:00`, bis: `${VON}T11:00:00`, titel: 'Geheim', ort: 'Ort' }])(u); }) as never);
    const v = await vf.verfuegbarkeitFuer('kevin', VON, BIS);
    expect(aufrufe).toHaveLength(1);
    expect(aufrufe[0].url).toBe(`http://privat:3000/api/bruecke/belegt?von=${VON}&bis=${BIS}&person=kevin`);
    expect(aufrufe[0].kopf['x-make-bruecke']).toBe(BKEY);
    expect(v.brueckeAusgefallen).toBeUndefined();
    const tag = v.tage.find(t => t.tag === VON)!;
    expect(tag.beschaeftigt.some(b => b.start === `${VON}T10:00:00` && b.ende === `${VON}T11:00:00`)).toBe(true);
    expect(JSON.stringify(v)).not.toMatch(/Geheim|"Ort"/);
    expect(istFrei(v, `${VON}T10:15:00`, `${VON}T10:45:00`)).toBe(false);
    // Cache: dieselbe Anfrage innerhalb von 5 Minuten ruft nicht noch einmal
    await vf.verfuegbarkeitFuer('kevin', VON, BIS);
    expect(aufrufe).toHaveLength(1);
    expect(brueckeBefunde(leser.brueckeLage())[0]).toMatchObject({ ampel: 'gruen' });
  });
  it('unbekannte Person dort (404 mit Marke) ist kein Ausfall', async () => {
    BRUECKE_ENV();
    leser._fetchSetzen((() => Promise.resolve(new Response('{}', { status: 404, headers: { 'x-make-bruecke-antwort': '1' } }))) as never);
    const e = await leser.brueckeBelegt('team-x', VON, BIS);
    expect(e).toEqual({ konfiguriert: true, ausgefallen: false, fenster: [] });
  });
  it.each([
    ['Netz', () => Promise.reject(new TypeError('fetch failed')), 'netz'],
    ['Zeitüberschreitung', () => Promise.reject(Object.assign(new Error('t'), { name: 'TimeoutError' })), 'zeit'],
    ['Schlüssel abgelehnt', () => Promise.resolve(new Response('', { status: 401 })), 'abgelehnt'],
    ['Route fehlt (404 ohne Marke)', () => Promise.resolve(new Response('', { status: 404 })), 'fehler'],
    ['Serverfehler', () => Promise.resolve(new Response('', { status: 500 })), 'fehler'],
    ['kein JSON', () => Promise.resolve(new Response('<html>', { status: 200 })), 'ungueltig'],
    ['falsche Person in der Antwort', () => Promise.resolve(new Response(JSON.stringify({ person: 'malin', von: VON, bis: BIS, belegt: [] }), { status: 200 })), 'ungueltig'],
    ['ungültiges Fenster', fakeAntwort([{ von: 'x', bis: 'y' }]), 'ungueltig'],
  ])('Ausfall (%s): nie still frei — brueckeAusgefallen, nichts frei, keine Buchungsplätze, HOI gelb', async (_n, antwort, grund) => {
    BRUECKE_ENV();
    leser._fetchSetzen(antwort as never);
    const v = await vf.verfuegbarkeitFuer('kevin', VON, BIS);
    expect(v.brueckeAusgefallen).toBe(true);
    expect(istFrei(v, `${VON}T10:00:00`, `${VON}T11:00:00`)).toBe(false);
    const b = belegungenAus(v);
    expect(b.filter(x => x.start.endsWith('T00:00:00') && x.ende.endsWith('T00:00:00')).length).toBeGreaterThanOrEqual(7);
    const seite = { id: 'bs-1', slug: 'abend-0123456789abcdef01234567', titel: 'T', dauerMin: 30, person: 'kevin', fenster: [{ tage: [1, 2, 3, 4, 5], von: '09:00', bis: '17:00' }], tageVoraus: 7, vorlaufMin: 0, maxJeTag: 10, pufferMin: 0, rasterMin: 60, zielKalender: 'Testkalender', fragen: {}, verantwortlich: 'Test GmbH, test@example.invalid', aktiv: true, angelegt: '2026-10-01T10:00:00Z', geaendert: '2026-10-01T10:00:00Z' } as BuchungsSeite;
    const jetzt = new Date('2026-12-06T12:00:00Z');
    expect(plaetzeFuerSeite(seite, belegungenAus({ ...v, brueckeAusgefallen: undefined }), { ...LEER, seiten: [seite] }, jetzt, {}, '2026-12-06').length).toBeGreaterThan(0);
    expect(plaetzeFuerSeite(seite, b, { ...LEER, seiten: [seite] }, jetzt, {}, '2026-12-06')).toEqual([]);
    const lage = leser.brueckeLage()!;
    expect(lage.grund).toBe(grund);
    expect(brueckeBefunde(lage)[0]).toMatchObject({ id: 'bruecke', ampel: 'gelb', label: 'Brücke zur privaten Instanz' });
    expect(JSON.stringify(brueckeBefunde(lage))).not.toContain(BKEY);
  });
});
