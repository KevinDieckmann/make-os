// ─── Paar-Rhythmus (28.11.): Unser Rhythmus · Monats-Check-up · Ruhe · Unser Jahr — rein + Routen. Erfundene Personen, eigener Ordner. ──
// Wächter „Sicht X bekommt nichts aus Y“: Antworten der anderen Person erst nach den eigenen; anderer Haushalt bekommt nichts; „nur ich“ nie im
// Rückblick; keine Zähler/Streaks im Rhythmus; Ruhezeit nur für Familie/Chat, Dringendes kommt durch; volle Instanz unverändert.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { LEER, monatsCheckAnwenden, monatFuerPerson, antwortenSaeubern, monatsCheckOhnePerson, MonatsCheckFehler } from '../lib/familie/monats-check';
import { rhythmusBauen, pauseLage } from '../lib/familie/rhythmus';
import { rueckblickEintraege, jahresRueckblick } from '../lib/familie/rueckblick';
import { ruheBisFuer, ruhtInRuhezeit, ruheSaeubern } from '../lib/meldungen/ruhe';
import { ungelesenZahl, bestandSaeubern, type Meldung } from '../lib/meldungen/regeln';
import { startBestand, pauseBisGueltig, wendeFamilieAn } from '../lib/familie/speicher';
import type { Familie } from '../lib/familie/typen';

const { ordner } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs'), os = require('node:os'), p = require('node:path');
  const ordner = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-paar-rhythmus-')) as string;
  process.env.MAKE_OS_DATEN_DIR = ordner;
  process.env.MAKE_OS_KEY = 'pruef-schluessel-paar-rhythmus';
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return { ordner };
});

const T = '2026-11-28T10:00:00.000Z';
const A = 'person-a', B = 'person-b', C = 'person-c';
const basis = (von: string, extra: Record<string, unknown> = {}) => ({ von, am: T, sichtbarkeit: 'paar' as const, ...extra });

describe('Monats-Check rein', () => {
  it('verborgen bis zur eigenen Antwort, ersetzt nur die eigene, Grenzen', () => {
    let c = monatsCheckAnwenden(LEER, { monat: '2026-11', antworten: { wunsch: 'Mehr Abende zu zweit' } }, A, T);
    expect(monatFuerPerson(c.monate[0], B).eintraege[0]).toEqual({ person: A, am: T, verborgen: true });
    expect(JSON.stringify(monatFuerPerson(c.monate[0], B))).not.toContain('Abende');
    c = monatsCheckAnwenden(c, { monat: '2026-11', antworten: { gut: 'Urlaub' } }, B, T);
    expect(monatFuerPerson(c.monate[0], B).eintraege.find(e => e.person === A)?.antworten?.wunsch).toBe('Mehr Abende zu zweit');
    c = monatsCheckAnwenden(c, { monat: '2026-11', antworten: { gut: 'Urlaub!' } }, B, T);
    expect(c.monate[0].eintraege).toHaveLength(2);
    expect(() => antwortenSaeubern({ gut: 'x'.repeat(601) })).toThrow(MonatsCheckFehler);
    expect(() => monatsCheckAnwenden(LEER, { monat: '2026-11', antworten: {} }, A, T)).toThrow(/mindestens/);
    expect(monatsCheckOhnePerson(c, A).anzahl).toBe(1);
  });
});

describe('Rhythmus und Rückblick rein', () => {
  const f = (): Familie => ({
    ...startBestand(T),
    rituale: [{ id: 'r1', titel: 'Kaffee am Morgen', ebene: 'paar', rhythmus: 'taeglich', ...basis(A) }],
    ritualtage: [{ datum: '2026-11-28', erledigt: ['r1'] }],
    wertschaetzungen: [
      { id: 'w1', an: B, text: 'Danke fürs Zuhören', datum: '2026-11-20', ...basis(A) },
      { id: 'w2', an: B, text: 'GEHEIM nur ich', datum: '2026-11-21', ...basis(A, { sichtbarkeit: 'nur-ich' }) },
    ],
    dates: [
      { id: 'd1', titel: 'Kino', ideeId: null, datum: '2026-11-10', planer: A, status: 'stattgefunden', neuesErlebnis: false, nachklang: [{ von: B, text: 'Schön war es' }], ...basis(A) },
      { id: 'd2', titel: 'Abgesagt', ideeId: null, datum: '2026-11-12', planer: A, status: 'abgesagt', neuesErlebnis: false, nachklang: [], ...basis(A) },
    ],
    wuensche: [{ id: 'u1', text: 'Wanderung', kategorie: 'erlebnis', status: 'erfuellt', ...basis(B, { am: '2026-11-05T09:00:00.000Z' }) }],
  });
  it('vier Ebenen, keine Zähler oder Schuld-Wörter, Ritual heute getan', () => {
    const r = rhythmusBauen({ familie: f(), person: A, heute: '2026-11-28', jetzt: T, wirLink: '/os/familie?b=wir', wochenCheckEigen: false, monatsCheckEigen: true });
    expect(r.ebenen.map(e => e.ebene)).toEqual(['taeglich', 'woechentlich', 'monatlich', 'jaehrlich']);
    expect(r.ebenen[0].punkte.find(p => p.id === 'ritual-r1')?.stand).toBe('getan');
    expect(r.ebenen[2].punkte.find(p => p.id === 'monats-check')?.stand).toBe('getan');
    const text = [r.satz, ...r.ebenen.flatMap(e => e.punkte.flatMap(p => [p.titel, p.wann ?? '']))].join(' ');
    expect(text).not.toMatch(/überfällig|verpasst|Streak|Serie|Punkte|Score|\d+ (Tage|Wochen) in Folge/i);
    expect(r.pause).toBeNull();
  });
  it('Konflikt-Pause: offen → „vorbei“ nach der Zeit, Gültigkeit ≤ 24 h', () => {
    const x = f();
    x.reparaturen = [{ id: 'p1', datum: '2026-11-28', pauseBis: '11:00', pauseBisAm: '2026-11-28T11:00:00.000Z', reflexionen: [], abgeschlossen: null, vereinbarung: '', ...basis(A) }];
    expect(pauseLage(x, T)).toEqual({ bis: '2026-11-28T11:00:00.000Z', vorbei: false });
    expect(pauseLage(x, '2026-11-28T12:00:00.000Z')?.vorbei).toBe(true);
    expect(pauseBisGueltig('2026-11-29T09:00:00.000Z', T)).toBe(true);
    expect(pauseBisGueltig('2026-11-29T11:00:00.000Z', T)).toBe(false);
    expect(pauseBisGueltig('2026-11-28T09:00:00.000Z', T)).toBe(false);
    // Schreibweg: ungültig (über 24 h) wird nicht gespeichert
    const op = { liste: 'reparaturen', op: 'upsert', eintrag: { id: 'p2', datum: '2026-11-28', pauseBis: null, pauseBisAm: '2026-12-05T10:00:00.000Z', reflexionen: [], abgeschlossen: null, vereinbarung: '' } };
    const n = wendeFamilieAn(f(), [op as never], A, T).familie.reparaturen.find(r => r.id === 'p2');
    expect(n && 'pauseBisAm' in n).toBe(false);
  });
  it('Rückblick: nur geteilt, nur stattgefundene Dates mit Nachklang, keine Zahl', () => {
    const e = rueckblickEintraege(f(), '2026-11');
    const t = JSON.stringify(e);
    expect(t).not.toContain('GEHEIM');
    expect(t).not.toContain('Abgesagt');
    expect(t).toContain('Kino — Schön war es');
    expect(e.map(x => x.art).sort()).toEqual(['date', 'ritual', 'wertschaetzung', 'wunsch']);
    expect(jahresRueckblick(f(), 2026).map(m => m.monat)).toEqual(['2026-11']);
  });
});

describe('Ruhezeit rein', () => {
  it('Fenster über Mitternacht (Berliner Zeit), Dringendes kommt durch', () => {
    const ruhe = { von: '21:30', bis: '07:00' };
    expect(ruheBisFuer(ruhe, new Date('2026-11-28T21:00:00.000Z'))).toBe('2026-11-29T06:00:00.000Z'); // 22:00 Berlin
    expect(ruheBisFuer(ruhe, new Date('2026-11-28T12:00:00.000Z'))).toBeNull();
    expect(ruheBisFuer(null, new Date('2026-11-28T21:00:00.000Z'))).toBeNull();
    expect(ruhtInRuhezeit({ art: 'familie', bezug: { art: 'familie', id: 'chat-haus-1' } })).toBe(true);
    expect(ruhtInRuhezeit({ art: 'familie', bezug: { art: 'familie', id: 'chat-dringend-n1' } })).toBe(false);
    expect(ruhtInRuhezeit({ art: 'aufgabe' })).toBe(false);
    expect(ruheSaeubern({ von: '25:00', bis: '07:00' })).toBeNull();
    // Ohne Ruhezeit bleibt der Bestand bit-gleich
    expect(bestandSaeubern({ eintraege: [], einstellungen: { telegram: false } })).toEqual({ eintraege: [], einstellungen: { telegram: false } });
    const m: Meldung = { id: 'x', art: 'familie', titel: 't', link: '/os', am: T, ruheBis: '2026-11-29T06:00:00.000Z' };
    expect(ungelesenZahl([m], '2026-11-28T22:00:00.000Z')).toBe(0);
    expect(ungelesenZahl([m], '2026-11-29T07:00:00.000Z')).toBe(1);
  });
});

type Route = { GET: (r: Request) => Promise<Response>; POST?: (r: Request) => Promise<Response> };
let monats: Route, rhythmus: Route, meldungen: Route;
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (r: Route, url: string, p?: string) => { const x = await r.GET(new Request(`http://test${url}`, { headers: kopf(p) })); return { status: x.status, roh: await x.text() }; };
const post = async (r: Route, url: string, p: string | undefined, body: unknown) => {
  const x = await r.POST!(new Request(`http://test${url}`, { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: x.status, j: await x.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt?: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}) });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2'), k('k4', 'person-d', 'mitglied', 'Ohne')], einladungen: [] });
  await db.saveJson('familie--haus-1', { ...startBestand(T), wertschaetzungen: [
    { id: 'w1', an: B, text: 'Geteilter Dank', datum: new Date().toISOString().slice(0, 10), von: A, am: T, sichtbarkeit: 'paar' },
    { id: 'w2', an: B, text: 'NUR-ICH-TEXT', datum: new Date().toISOString().slice(0, 10), von: A, am: T, sichtbarkeit: 'nur-ich' },
  ] });
  monats = (await import('@/app/api/familie/monats-check/route')) as unknown as Route;
  rhythmus = (await import('@/app/api/familie/rhythmus/route')) as unknown as Route;
  meldungen = (await import('@/app/api/meldungen/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Monats-Check über die Route', () => {
  const U = '/api/familie/monats-check';
  it('ohne Sitzung 401, ohne Haushalt 403', async () => {
    expect((await get(monats, U)).status).toBe(401);
    expect((await get(monats, U, 'person-d')).status).toBe(403);
  });
  it('B sieht A erst nach der eigenen Antwort; anderer Haushalt bekommt nichts', async () => {
    expect((await post(monats, U, A, { antworten: { danke: 'GEHEIMER-DANK', thema: 'Urlaubsplanung' } })).status).toBe(200);
    const vorher = await get(monats, U, B);
    expect(vorher.roh).not.toContain('GEHEIMER-DANK');
    expect(JSON.parse(vorher.roh).jetzt.eintraege[0].verborgen).toBe(true);
    expect((await get(monats, U, C)).roh).not.toContain('GEHEIMER-DANK');
    expect(JSON.parse((await get(monats, U, C)).roh).jetzt.eintraege).toEqual([]);
    const r = await post(monats, U, B, { antworten: { gut: 'Viel gelacht' } });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.j)).toContain('GEHEIMER-DANK');
    expect(r.j.hilfe).toMatch(/Paarberatung/);
  });
  it('zu lang → 413, nichts gespeichert', async () => {
    expect((await post(monats, U, A, { antworten: { gut: 'x'.repeat(601) } })).status).toBe(413);
  });
});

describe('Rhythmus-Route', () => {
  const U = '/api/familie/rhythmus';
  it('401/403, Rückblick ohne „nur ich“, anderer Haushalt bekommt nichts', async () => {
    expect((await get(rhythmus, U)).status).toBe(401);
    expect((await get(rhythmus, U, 'person-d')).status).toBe(403);
    const b = await get(rhythmus, U, B);
    expect(b.status).toBe(200);
    expect(b.roh).toContain('Geteilter Dank');
    expect(b.roh).not.toContain('NUR-ICH-TEXT');
    // auch die Anlegerin selbst sieht ihr „nur ich“ nicht im gemeinsamen Rückblick
    expect((await get(rhythmus, U, A)).roh).not.toContain('NUR-ICH-TEXT');
    const c = await get(rhythmus, U, C);
    expect(c.roh).not.toContain('Geteilter Dank');
    expect(JSON.parse(b.roh).rhythmus.ebenen.find((e: { ebene: string }) => e.ebene === 'monatlich').punkte.find((p: { id: string }) => p.id === 'monats-check').stand).toBe('getan');
  });
});

describe('Ruhezeit über Glocke und melde()', () => {
  it('nur die eigene, ungültig → 400; Familie still gesammelt, Dringendes zählt sofort', async () => {
    expect((await post(meldungen, '/api/meldungen', A, { aktion: 'ruhe', ruhe: { von: 'x', bis: '07:00' } })).status).toBe(400);
    const r = await post(meldungen, '/api/meldungen', A, { aktion: 'ruhe', ruhe: { von: '00:00', bis: '23:59' } });
    expect(r.status).toBe(200);
    expect(r.j.einstellungen.ruhe).toEqual({ von: '00:00', bis: '23:59' });
    const { meldungAblegen, meldungenSicht } = await import('@/lib/meldungen/speicher');
    const jetzt = new Date('2026-11-28T11:00:00.000Z'); // 12:00 Berlin
    await meldungAblegen({ an: A, art: 'familie', titel: 'Neue Nachricht im Chat', link: '/os/familie/chat', von: B, bezug: { art: 'familie', id: 'chat-haus-1' } }, jetzt);
    await meldungAblegen({ an: A, art: 'familie', titel: 'Dringend: neue Nachricht im Chat', link: '/os/familie/chat', von: B, bezug: { art: 'familie', id: 'chat-dringend-n1' } }, jetzt);
    const db = await import('@/lib/store/local-db');
    const best = bestandSaeubern(await db.loadJson(`meldungen--${A}`));
    expect(best.eintraege.find(e => e.bezug?.id === 'chat-haus-1')?.ruheBis).toBeTruthy();
    expect(best.eintraege.find(e => e.bezug?.id === 'chat-dringend-n1')?.ruheBis).toBeUndefined();
    const s = await meldungenSicht(A, jetzt);
    expect(s.meldungen.some(m => m.bezug?.id === 'chat-haus-1')).toBe(true); // still gesammelt, nicht weg
    // B hat keine Ruhezeit — A's Einstellung wirkt nie für B
    await meldungAblegen({ an: B, art: 'familie', titel: 'Neue Nachricht im Chat', link: '/os/familie/chat', von: A, bezug: { art: 'familie', id: 'chat-haus-1' } }, jetzt);
    expect(bestandSaeubern(await db.loadJson(`meldungen--${B}`)).eintraege[0].ruheBis).toBeUndefined();
    expect((await post(meldungen, '/api/meldungen', A, { aktion: 'ruhe', ruhe: null })).j.einstellungen.ruhe).toBeUndefined();
  });
});

describe('Volle Instanz bleibt unverändert', () => {
  it('Karten nur in der privaten Instanz', () => {
    const heute = readFileSync(path.join(__dirname, '../components/os/HeuteView.tsx'), 'utf8');
    const standard = heute.slice(heute.indexOf('export const HEUTE_STANDARD'), heute.indexOf('export function heuteStandardFuer'));
    expect(standard).not.toContain('paar-rhythmus');
    const wir = readFileSync(path.join(__dirname, '../components/os/familie/WirZwei.tsx'), 'utf8');
    for (const id of ['unser-rhythmus', 'monats-check', 'ruhe', 'unser-jahr']) expect(wir).toMatch(new RegExp(`istMaki\\(\\) && <Kachel id="${id}"`));
    const sicht = readFileSync(path.join(__dirname, '../lib/flaeche/sicht.ts'), 'utf8');
    expect(sicht).toMatch(/NUR_PRIVAT[^;]*'paar-rhythmus'/);
  });
});
