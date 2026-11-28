// ─── Maki-Spiele — Route /api/familie/spiele. Erfundene Personen, eigener Datenordner, ohne KI (Vorrat). ─────────────────
// Wächter „Sicht X bekommt nichts aus Y“: die Wahl der anderen Person steht erst nach dem eigenen Eintrag in der Antwort;
// ein anderer Haushalt sieht keine Runde; ohne Sitzung 401, ohne Haushalt 403; zweimal spielen → 409.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-maki-spiele-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-maki-spiele';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
const A = 'person-a', B = 'person-b', C = 'person-c', D = 'person-d';

const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (p?: string) => { const r = await route.GET(new Request('http://test/api/familie/spiele', { headers: kopf(p) })); return { status: r.status, roh: await r.text() }; };
const post = async (p: string | undefined, body: unknown) => {
  const r = await route.POST(new Request('http://test/api/familie/spiele', { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt?: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}) });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2'), k('k4', D, 'mitglied', 'Tom')], einladungen: [] });
  route = (await import('@/app/api/familie/spiele/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Maki-Spiele über die Route', () => {
  let id = '';
  it('ohne Sitzung 401, ohne Haushalt abgelehnt', async () => {
    expect((await get()).status).toBe(401);
    expect([401, 403]).toContain((await get(D)).status);
    expect([401, 403]).toContain((await post(D, { aktion: 'kennen-neu' })).status);
  });
  it('neue Runde ohne KI kommt aus dem Vorrat', async () => {
    const r = await post(A, { aktion: 'kennen-neu' });
    expect(r.status).toBe(200);
    expect(r.j.quelle).toBe('vorrat');
    id = r.j.spiele.kennen[0].id;
    expect(id).toMatch(/^kr-/);
    expect(r.j.spiele.kennen[0].optionen).toHaveLength(4);
  });
  it('B sieht die Wahl von A erst nach dem eigenen Eintrag', async () => {
    expect((await post(A, { aktion: 'kennen-spielen', id, selbst: 2, tipp: 3 })).status).toBe(200);
    const vorher = JSON.parse((await get(B)).roh);
    const eintrag = vorher.spiele.kennen[0].eintraege[0];
    expect(eintrag.verborgen).toBe(true);
    expect(eintrag.selbst).toBeUndefined();
    expect(eintrag.tipp).toBeUndefined();
    const r = await post(B, { aktion: 'kennen-spielen', id, selbst: 3, tipp: 2 });
    expect(r.status).toBe(200);
    const a = r.j.spiele.kennen[0].eintraege.find((e: { person: string }) => e.person === A);
    expect(a).toMatchObject({ selbst: 2, tipp: 3 });
    expect(r.j.ergebnisse[id].fertig).toBe(true);
  });
  it('zweimal spielen → 409', async () => {
    expect((await post(A, { aktion: 'kennen-spielen', id, selbst: 0, tipp: 0 })).status).toBe(409);
  });
  it('anderer Haushalt bekommt nichts', async () => {
    const r = await get(C);
    expect(r.status).toBe(200);
    expect(r.roh).not.toContain(id);
    expect(JSON.parse(r.roh).spiele.kennen).toEqual([]);
  });
  it('Mutprobe und Rad aus dem Vorrat', async () => {
    const m = await post(A, { aktion: 'mutprobe-neu' });
    expect(m.status).toBe(200);
    expect(m.j.mutprobe.text).toBeTruthy();
    const e = await post(B, { aktion: 'mutprobe-erledigt', erledigt: true });
    expect(e.j.mutprobe.erledigt.map((x: { person: string }) => x.person)).toEqual([B]);
    expect((await post(A, { aktion: 'rad-neu' })).status).toBe(200);
    const d = await post(B, { aktion: 'rad-drehen' });
    expect(d.j.spiele.rad.gedreht.ideeId).toMatch(/^ri-/);
    expect((await post(A, { aktion: 'unsinn' })).status).toBe(400);
  });
});
