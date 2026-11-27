// ─── Brücke „Belegt“ ausgefallen: Folgen für Kapazität (Hinweis) und Netzwerken-Termin (kein Termin) — 27.11. ───
// Eigener Datenordner, erfundene Personen; `verfuegbarkeitFuer` ist ersetzt (kein Netz, keine Brücke).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-bruecke-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-bruecke';
process.env.MAKE_OS_OHNE_APPLE = '1';
delete process.env.MAKE_OS_DATENSCHLUESSEL;

const zustand = vi.hoisted(() => ({ aus: false }));
vi.mock('@/lib/kalender/verfuegbarkeit', () => ({
  verfuegbarkeitFuer: async (person: string, von: string, bis: string) => ({ person, von, bis, tage: [], ...(zustand.aus ? { brueckeAusgefallen: true } : {}) }),
}));

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    { id: '1', speicher: 'pa', email: 'pa@example.invalid', name: 'Anna Prüf', rolle: 'inhaber', hash: 'x', salz: 'x', angelegt: '2026-09-01', teilt: { gesundheit: [] }, haushalt: 'h-pruef' },
  ], einladungen: [] });
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });

describe('Brücke ausgefallen', () => {
  it('Kapazität: Feld brueckeAusgefallen nur bei Ausfall — auch in der Sicht Business', async () => {
    const { kapaStandFuer } = await import('@/lib/kapazitaet/server');
    zustand.aus = false;
    const ok = await kapaStandFuer('pa', '2026-12-01');
    expect(ok.stand.brueckeAusgefallen).toBeUndefined();
    zustand.aus = true;
    await db.saveJson('kapazitaet--h-pruef', { personen: {}, zuweisungen: [] }); // setzt den Zwischenspeicher zurück
    const aus = await kapaStandFuer('pa', '2026-12-01');
    expect(aus.stand.brueckeAusgefallen).toBe(true);
    const biz = await kapaStandFuer('pa', '2026-12-01', 'business');
    expect(biz.stand.brueckeAusgefallen).toBe(true);
  });
  it('Netzwerken: brueckeAus meldet den Ausfall (Termin wird nicht vergeben, Follow-up statt Termin)', async () => {
    const { brueckeAus, BRUECKE_TEXT } = await import('@/lib/crm/netzwerken-server');
    zustand.aus = false;
    expect(await brueckeAus('pa', '2026-12-01')).toBe(false);
    zustand.aus = true;
    expect(await brueckeAus('pa', '2026-12-01')).toBe(true);
    expect(BRUECKE_TEXT).toMatch(/Follow-up/);
  });
});
