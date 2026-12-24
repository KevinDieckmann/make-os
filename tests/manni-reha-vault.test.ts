// ─── Wächter: Reha im Privat-Vault (24.12., PLAN_2412_REHA_VAULT.md › Block C) ────────────────────────────────────
// Gesprächszettel vor dem Termin (nur eigene Einträge, kein Rat) als Karte für den Privat-Vault; Tagebuchzeile nach dem Ja nur mit Einwilligung (a),
// nur im eigenen Ordner, nie überschreiben. Eigener Datenordner und Vault (Temp), erfundene Inhalte, kein Modell.
import { describe, it, expect, vi, beforeAll, afterAll } from 'vitest';
import { readFileSync, existsSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const { wurzel, privat, erlaubt } = await vi.hoisted(async () => {
  const fsm = await import('node:fs');
  const os = await import('node:os');
  const { default: p } = await import('node:path');
  const wurzel = fsm.mkdtempSync(p.join(os.tmpdir(), 'make-os-reha-vault-'));
  const privat = p.join(wurzel, 'PrivatVault');
  const business = p.join(wurzel, 'Vault', 'Brain');
  fsm.mkdirSync(privat, { recursive: true });
  fsm.mkdirSync(business, { recursive: true });
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(wurzel, 'daten'), MAKE_VAULT_DIR: business, MAKE_VAULT_PRIVAT_DIR: privat, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus',
    MAKE_OS_KEY: 'pruef-schluessel-reha-vault-2412', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_OHNE_APPLE: '1',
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

import { gespraechszettel, tagebuchZeile, REHA_TAGEBUCH_PFAD } from '@/lib/gesundheit/reha';
import type { ErholungStand } from '@/lib/gesundheit/erholung';
import { rehaTagebuchInVault } from '@/lib/gesundheit/reha-vault';

const stand = (): ErholungStand => ({
  v: 1, fokus: '', ziele: [], einstellungen: {} as ErholungStand['einstellungen'],
  programme: [{ id: 'pr-1', name: 'Rückenübungen', art: 'eigene', uebungen: [], proWoche: 3, tage: [], status: 'aktiv' } as unknown as ErholungStand['programme'][number]],
  einheiten: [
    { id: 'e1', tag: '2026-12-10', programmId: 'pr-1', art: 'eigene', am: '' },
    { id: 'e2', tag: '2026-12-20', programmId: 'pr-1', art: 'eigene', am: '' },
    { id: 'e3', tag: '2026-12-22', programmId: 'pr-1', art: 'eigene', am: '' },
  ] as ErholungStand['einheiten'],
  behandlungen: [{ id: 'b1', art: 'Physiotherapie', geplant: 6, unterlagen: [], status: 'laeuft', angelegt: '', termine: [
    { id: 't1', tag: '2026-12-15', erledigt: true }, { id: 't2', tag: '2026-12-29', uhr: '09:00', erledigt: false },
  ] }],
  plaene: [{ id: 'pl-1', titel: 'Wiedereinstieg', art: 'reha', start: '2026-12-01', status: 'aktiv', angelegt: '', abgestimmt: true,
    stufen: [{ id: 's1', name: 'Phase 1', erledigtAm: '2026-12-12' }, { id: 's2', name: 'Phase 2' }],
    checkins: [{ id: 'c1', tag: '2026-12-11', befinden: 2, am: '' }, { id: 'c2', tag: '2026-12-21', befinden: 4, belastbar: 3, notiz: 'Treppe ging gut', am: '' }],
  }] as unknown as ErholungStand['plaene'],
});

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, x: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01T00:00:00.000Z', haushalt: 'h1', ...x });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber'), k('k3', 'vera', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
});

describe('Gesprächszettel (rein)', () => {
  it('beginnt beim letzten wahrgenommenen Termin, nur eigene Einträge, ohne Rat', () => {
    const z = gespraechszettel(stand(), '2026-12-24');
    expect(z.seit).toBe('2026-12-15');
    expect(z.checkins).toBe(1);
    expect(z.einheiten).toBe(2);
    expect(z.text).toContain('Befinden 4/5 · belastbar 3/5 — Treppe ging gut');
    expect(z.text).toContain('Rückenübungen: 2×');
    expect(z.text).toContain('2026-12-15 · Physiotherapie · wahrgenommen');
    expect(z.text).toContain('Stufe: 2 von 2 (mit Therapie abgestimmt)');
    expect(z.text).toContain('## Fragen für den Termin');
    expect(z.text).not.toMatch(/solltest|empfehl|rate dir/i);
  });
  it('ohne wahrgenommenen Termin: 28 Tage; seit überschreibt', () => {
    const s = stand(); s.behandlungen[0].termine[0].erledigt = false;
    expect(gespraechszettel(s, '2026-12-24').seit).toBe('2026-11-26');
    expect(gespraechszettel(s, '2026-12-24', { seit: '2026-12-01' }).checkins).toBe(2);
  });
  it('Tagebuchzeile: Zahlen, Programmname, Notiz in einer Zeile', () => {
    expect(tagebuchZeile({ tag: '2026-12-24', befinden: 4, programme: ['pr-1', 'pr-x'], notiz: 'gut\n geschafft' }, id => (id === 'pr-1' ? 'Rückenübungen' : undefined)))
      .toBe('- **2026-12-24** Befinden 4/5 · Übungen: Rückenübungen, Programm — gut geschafft');
  });
});

describe('Tagebuch im Privat-Vault nach dem Ja', () => {
  const datei = () => path.join(privat, 'anna', REHA_TAGEBUCH_PFAD);
  it('ohne Einwilligung (a): nichts geschrieben', async () => {
    expect(await rehaTagebuchInVault('anna', { tag: '2026-12-24', befinden: 3 })).toBe('');
    expect(existsSync(datei())).toBe(false);
  });
  it('mit Einwilligung: legt an, danach nur anhängen', async () => {
    erlaubt.add('anna');
    expect(await rehaTagebuchInVault('anna', { tag: '2026-12-23', befinden: 3 })).toContain('ergänzt');
    expect(await rehaTagebuchInVault('anna', { tag: '2026-12-24', belastbar: 4, notiz: 'Spaziergang' })).toContain('ergänzt');
    const t = readFileSync(datei(), 'utf8');
    expect(t).toMatch(/^---\nscope: privat\nowner: anna/);
    expect(t.indexOf('**2026-12-23**')).toBeGreaterThan(0);
    expect(t.indexOf('**2026-12-23**')).toBeLessThan(t.indexOf('**2026-12-24**'));
    expect(t).toContain('belastbar 4/5 — Spaziergang');
  });
  it('Konto nur Business bekommt keinen privaten Bereich', async () => {
    erlaubt.add('vera');
    expect(await rehaTagebuchInVault('vera', { tag: '2026-12-24', befinden: 3 })).toBe('');
    expect(existsSync(path.join(privat, 'vera'))).toBe(false);
  });
});
