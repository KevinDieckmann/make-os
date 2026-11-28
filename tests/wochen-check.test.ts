// ─── Wochen-Check zu zweit — rein + Route. Erfundene Personen, eigener Datenordner. ───────────────────────────────
// Wächter „Sicht X bekommt nichts aus Y“: der Eintrag der anderen Person erst nach dem eigenen; Gesundheit/Sport nur, wenn geteilt;
// ohne Einwilligung (a) werden Gesundheit/Sport nicht gespeichert; anderer Haushalt bekommt nichts; ohne Sitzung 401.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { LEER, checkAnwenden, wocheFuerPerson, makiSaetze, werteSaeubern, checkOhnePerson, CheckFehler } from '../lib/familie/wochen-check';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-wochen-check-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-wochen-check';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const T = '2026-11-28T10:00:00.000Z';

describe('Wochen-Check rein', () => {
  it('Sicht: verborgen bis zum eigenen Eintrag, Gesundheit nur geteilt', () => {
    let c = checkAnwenden(LEER, { woche: '2026-W48', werte: { gesundheit: 2, sport: 3, routinen: 4, beziehung: 5 }, wunsch: 'Mehr Spaziergänge' }, 'a', T);
    const vorher = wocheFuerPerson(c.wochen[0], 'b', () => true);
    expect(vorher.eintraege[0]).toEqual({ person: 'a', am: T, verborgen: true });
    c = checkAnwenden(c, { woche: '2026-W48', werte: { beziehung: 3 } }, 'b', T);
    const ohne = wocheFuerPerson(c.wochen[0], 'b', () => false).eintraege.find(e => e.person === 'a')!;
    expect(ohne.werte).toEqual({ routinen: 4, beziehung: 5 });
    expect(ohne.ohneGesundheit).toBe(true);
    expect(ohne.wunsch).toBe('Mehr Spaziergänge');
    const mit = wocheFuerPerson(c.wochen[0], 'b', () => true).eintraege.find(e => e.person === 'a')!;
    expect(mit.werte?.gesundheit).toBe(2);
    expect(makiSaetze(wocheFuerPerson(c.wochen[0], 'b', () => true), 'b', p => p).join(' ')).toMatch(/Beziehung/);
  });
  it('ersetzt nur den eigenen Eintrag, Grenzen, Werte 1–5', () => {
    let c = checkAnwenden(LEER, { woche: '2026-W48', werte: { beziehung: 3 } }, 'a', T);
    c = checkAnwenden(c, { woche: '2026-W48', werte: { beziehung: 4 } }, 'a', T);
    expect(c.wochen[0].eintraege).toHaveLength(1);
    expect(() => werteSaeubern({ sport: 6 }, true)).toThrow(CheckFehler);
    expect(werteSaeubern({ sport: 2, beziehung: 4 }, false)).toEqual({ beziehung: 4 });
    expect(() => checkAnwenden(LEER, { woche: '2026-W48', werte: {} }, 'a', T)).toThrow(/mindestens/);
    expect(() => checkAnwenden(LEER, { woche: '2026-W48', werte: { beziehung: 1 }, wunsch: 'x'.repeat(301) }, 'a', T)).toThrow(/300/);
    expect(checkOhnePerson(c, 'a')).toEqual({ check: { wochen: [] }, anzahl: 1 });
  });
});

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
const A = 'person-a', B = 'person-b', C = 'person-c';
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (p?: string) => { const r = await route.GET(new Request('http://test/api/familie/wochen-check', { headers: kopf(p) })); return { status: r.status, roh: await r.text() }; };
const post = async (p: string | undefined, body: unknown) => {
  const r = await route.POST(new Request('http://test/api/familie/wochen-check', { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2')], einladungen: [] });
  route = (await import('@/app/api/familie/wochen-check/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Wochen-Check über die Route', () => {
  it('ohne Sitzung 401', async () => { expect((await get()).status).toBe(401); });
  it('A trägt ein, B sieht erst nach dem eigenen — Gesundheit nicht geteilt', async () => {
    expect((await post(A, { werte: { gesundheit: 2, sport: 4, routinen: 3, beziehung: 5 }, wunsch: 'Ein Abend ohne Handy' })).status).toBe(200);
    const vorher = JSON.parse((await get(B)).roh);
    expect(vorher.jetzt.eintraege[0].verborgen).toBe(true);
    expect((await get(B)).roh).not.toContain('Ein Abend ohne Handy');
    const r = await post(B, { werte: { beziehung: 4 } });
    expect(r.status).toBe(200);
    const a = r.j.jetzt.eintraege.find((e: { person: string }) => e.person === A);
    expect(a.werte).toEqual({ routinen: 3, beziehung: 5 });
    expect(a.wunsch).toBe('Ein Abend ohne Handy');
    expect(r.j.maki.length).toBeGreaterThan(0);
  });
  it('anderer Haushalt bekommt nichts', async () => {
    const r = await get(C);
    expect(r.status).toBe(200);
    expect(r.roh).not.toContain('Ein Abend ohne Handy');
    expect(JSON.parse(r.roh).jetzt.eintraege).toEqual([]);
  });
  it('Werte außerhalb 1–5 → 400', async () => {
    expect((await post(A, { werte: { sport: 9 } })).status).toBe(400);
  });
});
