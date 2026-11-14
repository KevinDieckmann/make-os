// ─── Wächter „Team sieht nicht, wer wo ist“ (14.11., Prüfung vor dem Upload) ─────────────────────────────────────────────────────
// lib/zugang/freigabe.ts gibt operativen Konten nur den EIGENEN Anwesenheits-Ping frei („lesen, wer wo ist, nicht“). Die Antwort trug bis
// dahin `aktiv` mit den Pfaden (samt Abfrage) aller Personen. Jetzt serverseitig: Team-Konto bekommt nur sich selbst; Inhaberin unverändert.
// Eigener Datenordner, erfundene Konten (`@example.invalid`), kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-anwesenheit-'));
Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-anwesenheit', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus' });
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
afterAll(() => rmSync(ordner, { recursive: true, force: true, maxRetries: 3 }));

const HAUS = 'haus-anwesenheit';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}, angelegt = '2026-01-01') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher[0].toUpperCase()}${speicher.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt, teilt: { gesundheit: [] }, ...extra });
const KONTEN = [
  konto('k1', 'inhaberin', 'inhaber', { haushalt: HAUS }),
  konto('k3', 'team', 'mitglied', { haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }, '2026-01-03'),
];

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
});

const ping = async (person: string, pfad: string) => {
  const { POST } = await import('@/app/api/state/anwesenheit/route');
  const r = await POST(new Request('http://test/api/state/anwesenheit', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person }, body: JSON.stringify({ pfad }) }));
  expect(r.status).toBe(200);
  return await r.json() as { aktiv: { person: string; pfad: string }[] };
};
const lies = async (person: string) => {
  const { GET } = await import('@/app/api/state/anwesenheit/route');
  const r = await GET(new Request('http://test/api/state/anwesenheit', { headers: { 'x-make-user': person } }));
  return { status: r.status, body: await r.json() as { aktiv?: { person: string; pfad: string }[] } };
};

describe('Anwesenheit: Team-Konto sieht keine fremden Pfade', () => {
  it('POST des Team-Kontos liefert nur den eigenen Eintrag', async () => {
    await ping('inhaberin', '/os/markttraktion?s=kontakte&a=akte&k=c-geheim');
    const r = await ping('team', '/os/aufgaben');
    expect(r.aktiv.map(e => e.person)).toEqual(['team']);
    expect(JSON.stringify(r)).not.toContain('c-geheim');
  });

  it('GET des Team-Kontos (zweite Schicht hinter der Middleware) liefert nur den eigenen Eintrag', async () => {
    const r = await lies('team');
    if (r.status === 200) {
      expect((r.body.aktiv ?? []).every(e => e.person === 'team')).toBe(true);
      expect(JSON.stringify(r.body)).not.toContain('c-geheim');
    } else expect(r.status).toBe(403);
  });

  it('Inhaberin unverändert: sieht alle aktiven Personen samt Pfad', async () => {
    const r = await ping('inhaberin', '/os/markttraktion?s=kontakte&a=akte&k=c-geheim');
    expect(r.aktiv.map(e => e.person).sort()).toEqual(['inhaberin', 'team']);
    const g = await lies('inhaberin');
    expect(g.status).toBe(200);
    expect((g.body.aktiv ?? []).map(e => e.person).sort()).toEqual(['inhaberin', 'team']);
  });
});
