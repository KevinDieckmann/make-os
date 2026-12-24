// ─── Wächter: Rückschau im Privat-Vault (24.12.) ────────────────────────────────────
// Gesprächszettel vor dem Termin (nur eigene Einträge, kein Rat) als Karte für den Privat-Vault; Tagebuchzeile nach dem Ja nur mit Einwilligung (a),
// nur im eigenen Ordner, nie überschreiben. Eigener Datenordner und Vault (Temp), erfundene Inhalte, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, privat, erlaubt } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-rueckschau-'));
  const privat = p.join(wurzel, 'PrivatVault');
  const business = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(privat, { recursive: true });
  fsm.mkdirSync(business, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: business, MAKE_VAULT_PRIVAT_DIR: privat, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-rueckschau-2412', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
  });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return { wurzel, privat, erlaubt: new Set<string>() };
});
afterAll(() => rmSync(wurzel, { recursive: true, force: true }));

vi.mock('@/lib/datenschutz/gesundheit-einwilligung', async orig => ({
  ...(await orig<typeof import('@/lib/datenschutz/gesundheit-einwilligung')>()),
  gesundheitAnKi: async (p: string | null | undefined) => !!p && erlaubt.has(p),
  gesundheitVerarbeitungErlaubt: async (p: string | null | undefined) => !!p && erlaubt.has(p),
}));

import { datierteZeilen, privatRueckschau } from '@/lib/brain/privat-vault-server';
import { privatNotizenLauf } from '@/lib/manni/privat-vault-werkzeuge';

const schreib = (rel: string, t: string) => { const d = path.join(privat, rel); mkdirSync(path.dirname(d), { recursive: true }); writeFileSync(d, t); };
const txt = (r: unknown) => (typeof r === 'string' ? r : String((r as { meldung?: string }).meldung ?? ''));

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, x: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01T00:00:00.000Z', haushalt: 'h1', ...x });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k2', 'ben', 'mitglied')], einladungen: [] });
  schreib('anna/Tagebuch.md', '---\nscope: privat\nangelegt: 2025-12-01\n---\n# Tagebuch\n\n- **2025-12-23** Erster Schnee am See\n- **2026-09-24** Neue Laufstrecke\n- **2026-11-10** Nichts Besonderes\n');
  schreib('anna/Gesundheit/Reha-Tagebuch.md', '# Reha\n\n- **2025-12-24** Befinden 3/5\n');
  schreib('ben/Geheim.md', '- **2025-12-24** Bens Eintrag\n');
});

describe('Rückschau', () => {
  it('datierte Zeilen (rein)', () => {
    expect(datierteZeilen('# A\n- **2025-12-23** Schnee\nohne Datum')).toEqual([{ tag: '2025-12-23', zeile: '- 2025-12-23 Schnee' }]);
  });
  it('trifft nur die Fenster, nur eigene Ordner, Gesundheit nur mit (b)', async () => {
    const r = await privatRueckschau('anna', '2026-12-24', { gesundheitFrei: false });
    if (!r.ok) throw new Error(r.fehler);
    expect(r.rueckblick.map(x => [x.wann, x.tag])).toEqual([['vor einem Jahr', '2025-12-23'], ['vor drei Monaten', '2026-09-24']]);
    expect(r.gesperrt).toBe(1);
    expect(JSON.stringify(r)).not.toContain('Bens');
    const mit = await privatRueckschau('anna', '2026-12-24', { gesundheitFrei: true });
    expect(mit.ok && mit.rueckblick.some(x => x.anzeige.includes('Reha'))).toBe(true);
  });
  it('über das Werkzeug nur im Modus Privat', async () => {
    expect(txt(await privatNotizenLauf({ rueckschau: true }, '', 'anna', { sicht: 'business' } as never))).not.toContain('Rückschau');
    expect(txt(await privatNotizenLauf({ rueckschau: true }, '', 'anna', { sicht: 'privat' } as never))).toMatch(/^Rückschau/); // Inhalt hängt vom heutigen Tag ab — die Fenster prüft der Test oben
  });
});
