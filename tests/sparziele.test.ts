// ─── Sparziele zu zweit (28.11.): Regeln + Wächter „Sicht X bekommt nichts aus Y“ ─────────────────────────────────────────────
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import {
  cent, betragLesen, fortschritt, monateBis, sparzieleAnwenden, sparzieleSaeubern, sparzieleOhnePerson, sparzieleVonPerson, opsLesen,
  SparzielFehler, GRENZEN, type SparzieleBestand,
} from '@/lib/finanzen/sparziele';
import { bereichVonBestand, bereichNennungen } from '@/lib/crm/speicher-register';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-sparziele-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-sparziele';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const A = 'person-a', B = 'person-b', BIZ = 'person-biz', C = 'person-c';
const GEHEIM = 'Sparziel-geheim-7731';
const leer: SparzieleBestand = { ziele: [] };
const T0 = '2026-11-28T10:00:00.000Z', T1 = '2026-11-28T11:00:00.000Z';
const fehlerStatus = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof SparzielFehler ? e.status : -1; } return 0; };

describe('Sparziele — Regeln', () => {
  it('Beträge auf den Cent, deutsche Schreibweise, keine Gleitkomma-Reste', () => {
    expect(cent(0.1 + 0.2)).toBe(0.3);
    expect(betragLesen('1.500,50', 'x')).toBe(1500.5);
    expect(betragLesen('1.500', 'x')).toBe(1500);
    expect(betragLesen('12,345', 'x')).toBe(12.35);
    expect(betragLesen(19.999, 'x')).toBe(20);
    expect(fehlerStatus(() => betragLesen('-5', 'x'))).toBe(400);
    expect(betragLesen('-5', 'x', { negativ: true })).toBe(-5);
    expect(fehlerStatus(() => betragLesen('abc', 'x'))).toBe(400);
    expect(fehlerStatus(() => betragLesen(GRENZEN.betrag + 1, 'x'))).toBe(413);
  });

  it('Fortschritt: Anteil, „noch“, nötige Rate bis Datum (ganze Monate, auf den Cent aufgerundet)', () => {
    const f = fortschritt({ zielBetrag: 1000, bisher: 250, bis: '2027-05-15' }, '2026-11-28');
    expect(f.anteil).toBe(0.25);
    expect(f.noch).toBe(750);
    expect(f.monate).toBe(6);
    expect(f.noetigJeMonat).toBe(125);
    const g = fortschritt({ zielBetrag: 100, bisher: 0, bis: '2027-02-01', monatlich: 30 }, '2026-11-28');
    expect(g.monate).toBe(3);
    expect(g.noetigJeMonat).toBe(33.34);
    expect(g.rateReicht).toBe(false);
    expect(monateBis('2026-12-01', '2026-11-28')).toBe(1);
    expect(monateBis('2026-11-28', '2026-11-28')).toBeNull();
    const v = fortschritt({ zielBetrag: 100, bisher: 10, bis: '2026-01-01' }, '2026-11-28');
    expect(v.vorbei).toBe(true);
    expect(v.noetigJeMonat).toBeNull();
    const e = fortschritt({ zielBetrag: 100, bisher: 120 }, '2026-11-28');
    expect(e.erreicht).toBe(true);
    expect(e.anteil).toBe(1);
    expect(e.noch).toBe(0);
  });

  it('anlegen, einzahlen (auch Entnahme), erreicht, archivieren, löschen — mit Stand je Eintrag', () => {
    let b = sparzieleAnwenden(leer, [{ op: 'anlegen', titel: ' Urlaub ', zielBetrag: '1.000', bisher: '100,10' }], A, T0, () => 'sz-x');
    const z = b.ziele[0];
    expect(z).toMatchObject({ id: 'sz-x', titel: 'Urlaub', zielBetrag: 1000, bisher: 100.1, angelegtVon: A, geaendert: T0 });
    b = sparzieleAnwenden(b, [{ op: 'einzahlen', id: 'sz-x', stand: T0, betrag: '899,90' }], B, T1);
    expect(b.ziele[0].bisher).toBe(1000);
    expect(b.ziele[0].erreichtAm).toBe(T1);
    expect(b.ziele[0].angelegtVon).toBe(A);
    b = sparzieleAnwenden(b, [{ op: 'einzahlen', id: 'sz-x', stand: T1, betrag: -0.01 }], B, T0);
    expect(b.ziele[0].bisher).toBe(999.99);
    expect(b.ziele[0].erreichtAm).toBeUndefined();
    // veralteter Stand → 409, nichts geändert
    expect(fehlerStatus(() => sparzieleAnwenden(b, [{ op: 'einzahlen', id: 'sz-x', stand: T1, betrag: 1 }], A, T1))).toBe(409);
    // mehr entnehmen als da → 400
    expect(fehlerStatus(() => sparzieleAnwenden(b, [{ op: 'einzahlen', id: 'sz-x', stand: T0, betrag: -5000 }], A, T1))).toBe(400);
    b = sparzieleAnwenden(b, [{ op: 'archivieren', id: 'sz-x', stand: T0 }], A, T1);
    expect(b.ziele[0].archiviert).toBe(true);
    b = sparzieleAnwenden(b, [{ op: 'aendern', id: 'sz-x', stand: T1, felder: { bis: '2027-06-30', monatlich: '50', notiz: '' } }], A, T0);
    expect(b.ziele[0]).toMatchObject({ bis: '2027-06-30', monatlich: 50 });
    b = sparzieleAnwenden(b, [{ op: 'loeschen', id: 'sz-x', stand: T0 }], A, T1);
    expect(b.ziele).toEqual([]);
  });

  it('Grenzen → Fehler statt kürzen', () => {
    expect(fehlerStatus(() => sparzieleAnwenden(leer, [{ op: 'anlegen', titel: 'x'.repeat(121), zielBetrag: 10 }], A))).toBe(413);
    expect(fehlerStatus(() => sparzieleAnwenden(leer, [{ op: 'anlegen', titel: 'ok', zielBetrag: 10, notiz: 'n'.repeat(1001) }], A))).toBe(413);
    expect(fehlerStatus(() => sparzieleAnwenden(leer, [{ op: 'anlegen', titel: '', zielBetrag: 10 }], A))).toBe(400);
    expect(fehlerStatus(() => sparzieleAnwenden(leer, [{ op: 'anlegen', titel: 'ok', zielBetrag: 0 }], A))).toBe(400);
    expect(fehlerStatus(() => sparzieleAnwenden(leer, [{ op: 'anlegen', titel: 'ok', zielBetrag: 10, bis: '2026-02-30' }], A))).toBe(400);
    expect(fehlerStatus(() => opsLesen(Array.from({ length: GRENZEN.ops + 1 }, () => ({ op: 'anlegen' }))))).toBe(413);
    const voll: SparzieleBestand = { ziele: Array.from({ length: GRENZEN.ziele }, (_, i) => ({ id: `sz-${i}`, titel: 't', zielBetrag: 1, bisher: 0, angelegtVon: A, angelegt: T0, geaendert: T0 })) };
    expect(fehlerStatus(() => sparzieleAnwenden(voll, [{ op: 'anlegen', titel: 'ok', zielBetrag: 10 }], A))).toBe(413);
  });

  it('anlegen mit derselben Kennung ist eine Wiederholung (keine zweite Zeile)', () => {
    const id = `sz-${randomUUID()}`;
    let b = sparzieleAnwenden(leer, [{ op: 'anlegen', id, titel: 'Polster', zielBetrag: 500 }], A, T0);
    b = sparzieleAnwenden(b, [{ op: 'anlegen', id, titel: 'Polster', zielBetrag: 500 }], A, T1);
    expect(b.ziele).toHaveLength(1);
    expect(fehlerStatus(() => sparzieleAnwenden(b, [{ op: 'anlegen', id, titel: 'x', zielBetrag: 1 }], B))).toBe(409);
  });

  it('Konto-Daten: Export eigene, Löschen lässt die Ziele beim Haushalt', () => {
    const b = sparzieleSaeubern({ ziele: [{ id: 'sz-1', titel: 'a', zielBetrag: 1, bisher: 0, angelegtVon: A, angelegt: T0, geaendert: T0 }, { id: 'sz-2', titel: 'b', zielBetrag: 1, bisher: 0, angelegtVon: B, angelegt: T0, geaendert: T0 }] });
    expect(sparzieleVonPerson(b, A).map(z => z.id)).toEqual(['sz-1']);
    const r = sparzieleOhnePerson(b, A);
    expect(r.anzahl).toBe(1);
    expect(r.bestand.ziele.map(z => z.angelegtVon)).toEqual(['[gelöscht]', B]);
  });

  it('Bestand steht im Speicher-Register unter Privat', () => {
    expect(bereichNennungen('sparziele--*')).toBe(1);
    expect(bereichVonBestand('sparziele--haus-1')).toBe('privat');
  });
});

type Route = { GET: (r: Request) => Promise<Response>; PATCH: (r: Request) => Promise<Response> };
let route: Route;
const kopf = (p?: string) => ({ ...(p ? { 'x-make-user': p } : {}), 'content-type': 'application/json' });
const get = async (p?: string) => { const r = await route.GET(new Request('http://test/api/haushalt/sparziele', { headers: kopf(p) })); return { status: r.status, text: await r.text() }; };
const patch = async (p: string | undefined, body: unknown) => {
  const r = await route.PATCH(new Request('http://test/api/haushalt/sparziele', { method: 'PATCH', headers: kopf(p), body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

describe('Sparziele — Route und Wächter', () => {
  beforeAll(async () => {
    const db = await import('@/lib/store/local-db');
    const k = (id: string, speicher: string, rolle: string, name: string, haushalt: string, extra: Record<string, unknown> = {}) =>
      ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt, ...extra });
    await db.saveJson('konten', { konten: [
      k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'),
      k('k3', BIZ, 'mitglied', 'Partner', 'haus-1', { finanzRecht: 'business' }), k('k4', C, 'mitglied', 'Mira', 'haus-2'),
    ], einladungen: [] });
    route = (await import('@/app/api/haushalt/sparziele/route')) as unknown as Route;
  });
  afterAll(() => rmSync(ordner, { recursive: true, force: true }));

  it('A legt an, B sieht es und zahlt ein; veralteter Stand → 409 mit Bestand', async () => {
    const r = await patch(A, { ops: [{ op: 'anlegen', titel: GEHEIM, zielBetrag: '2.000', bis: '2027-11-30' }] });
    expect(r.status).toBe(200);
    const z = r.j.ziele[0];
    const b = JSON.parse((await get(B)).text);
    expect(b.ziele[0].titel).toBe(GEHEIM);
    expect((await patch(B, { ops: [{ op: 'einzahlen', id: z.id, stand: z.geaendert, betrag: 150.5 }] })).j.ziele[0].bisher).toBe(150.5);
    const k = await patch(A, { ops: [{ op: 'einzahlen', id: z.id, stand: z.geaendert, betrag: 1 }] });
    expect(k.status).toBe(409);
    expect(k.j.ziele[0].bisher).toBe(150.5);
  });

  it('zu lang → 413, nichts gespeichert', async () => {
    expect((await patch(A, { ops: [{ op: 'anlegen', titel: 'x'.repeat(121), zielBetrag: 1 }] })).status).toBe(413);
    expect(JSON.parse((await get(A)).text).ziele).toHaveLength(1);
  });

  it('Konto „nur Business“ bekommt 403 — lesen und schreiben', async () => {
    const g = await get(BIZ);
    expect(g.status).toBe(403);
    expect(g.text).not.toContain(GEHEIM);
    expect((await patch(BIZ, { ops: [{ op: 'anlegen', titel: 'x', zielBetrag: 1 }] })).status).toBe(403);
  });

  it('fremder Haushalt bekommt nichts, ohne Sitzung auch nicht', async () => {
    const g = await get(C);
    expect(g.status).toBe(403);
    expect(g.text).not.toContain(GEHEIM);
    expect((await patch(C, { ops: [{ op: 'anlegen', titel: 'x', zielBetrag: 1 }] })).status).toBe(403);
    expect((await get()).status).toBe(403);
  });
});
