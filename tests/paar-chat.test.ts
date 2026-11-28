// ─── Chat zu zweit (28.11.) — Route /api/familie/chat + reine Regeln. Erfundene Personen, eigener Datenordner. ─────────────
// Wächter „Sicht X bekommt nichts aus Y“: ein anderer Haushalt sieht keine Nachricht; Dienstweg nie; fremde Nachricht ändern 403;
// Senden idempotent über die Kennung; Grenzen 413 (nie gekürzt); Konto löschen tilgt die Nachrichten der Person.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-paar-chat-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-paar-chat';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
const A = 'person-a', B = 'person-b', C = 'person-c';
const GEHEIM = 'Chat-geheim-5521';
const kid = () => `ch-${randomUUID()}`;

const kopf = (p?: string) => ({ ...(p ? { 'x-make-user': p } : {}), 'content-type': 'application/json' });
const get = async (p: string) => { const r = await route.GET(new Request('http://test/api/familie/chat', { headers: kopf(p) })); return { status: r.status, text: await r.text() }; };
const post = async (p: string | null, body: unknown, extra: Record<string, string> = {}) => {
  const r = await route.POST(new Request('http://test/api/familie/chat', { method: 'POST', headers: { ...kopf(p ?? undefined), ...extra }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2')], einladungen: [] });
  route = (await import('@/app/api/familie/chat/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Chat zu zweit', () => {
  const id1 = kid();
  it('ohne Sitzung 401, Dienstweg 403', async () => {
    expect((await route.GET(new Request('http://test/api/familie/chat'))).status).toBe(401);
    expect((await post(null, { aktion: 'senden', id: kid(), text: 'x' }, { 'x-make-key': 'pruef-schluessel-paar-chat' })).status).toBe(403);
  });
  it('A sendet, B sieht es ungelesen; Wiederholung bleibt EINE Nachricht', async () => {
    expect((await post(A, { aktion: 'senden', id: id1, text: GEHEIM })).status).toBe(200);
    expect((await post(A, { aktion: 'senden', id: id1, text: GEHEIM })).status).toBe(200);
    const d = JSON.parse((await get(B)).text);
    expect(d.nachrichten.filter((n: { id: string }) => n.id === id1)).toHaveLength(1);
    expect(d.ungelesen).toBe(1);
  });
  it('anderer Haushalt bekommt nichts', async () => {
    const r = await get(C);
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(GEHEIM);
  });
  it('fremde Nachricht ändern/entfernen → 403, fremde Kennung senden → 409', async () => {
    expect((await post(B, { aktion: 'aendern', id: id1, text: 'neu' })).status).toBe(403);
    expect((await post(B, { aktion: 'entfernen', id: id1 })).status).toBe(403);
    expect((await post(B, { aktion: 'senden', id: id1, text: 'x' })).status).toBe(409);
  });
  it('zu langer Text → 413, nichts gesendet', async () => {
    const id = kid();
    expect((await post(B, { aktion: 'senden', id, text: 'x'.repeat(2001) })).status).toBe(413);
    expect((await get(B)).text).not.toContain(id);
  });
  it('gelesen setzt den Zähler zurück; eigene entfernen ist weich', async () => {
    const r = await post(B, { aktion: 'gelesen', bis: new Date().toISOString() });
    expect(r.j.ungelesen).toBe(0);
    const e = await post(A, { aktion: 'entfernen', id: id1 });
    expect(e.status).toBe(200);
    const n = e.j.nachrichten.find((x: { id: string }) => x.id === id1);
    expect(n.entfernt).toBeTruthy();
    expect(n.text).toBe('');
  });
  it('Konto löschen tilgt die Nachrichten der Person', async () => {
    const id = kid();
    await post(B, { aktion: 'senden', id, text: 'von B' });
    const { chatOhnePerson } = await import('@/lib/familie/chat-server');
    expect(await chatOhnePerson('haus-1', B)).toBeGreaterThan(0);
    const t = (await get(A)).text;
    expect(t).not.toContain(id);
  });
});

describe('Chat zu zweit — dringend und Aufgabe aus Nachricht', () => {
  const d1 = kid();
  it('dringend: B sieht sie offen, A selbst bestätigen → 403, B bestätigt → nicht mehr offen', async () => {
    expect((await post(A, { aktion: 'senden', id: d1, text: 'Bitte zurückrufen', dringend: true })).status).toBe(200);
    expect(JSON.parse((await get(B)).text).dringend).toBe(1);
    expect(JSON.parse((await get(A)).text).dringend).toBe(0);
    expect((await post(A, { aktion: 'bestaetigen', id: d1 })).status).toBe(403);
    const r = await post(B, { aktion: 'bestaetigen', id: d1 });
    expect(r.status).toBe(200);
    expect(r.j.dringend).toBe(0);
    expect(r.j.nachrichten.find((n: { id: string }) => n.id === d1).bestaetigt.von).toBe(B);
  });
  it('normale Nachricht bestätigen → 409; anderer Haushalt bestätigt nie', async () => {
    const id = kid();
    await post(A, { aktion: 'senden', id, text: 'normal' });
    expect((await post(B, { aktion: 'bestaetigen', id })).status).toBe(409);
    expect((await post(C, { aktion: 'bestaetigen', id: d1 })).status).toBe(404);
  });
  it('Aufgabe aus Nachricht: angelegt und vermerkt, zweites Mal → 409, anderer Haushalt → 404', async () => {
    expect((await post(C, { aktion: 'aufgabe', id: d1 })).status).toBe(404);
    const r = await post(B, { aktion: 'aufgabe', id: d1, titel: 'Zurückrufen', wer: A });
    expect(r.status).toBe(200);
    expect(typeof r.j.aufgabeId).toBe('string');
    expect(r.j.nachrichten.find((n: { id: string }) => n.id === d1).aufgabeId).toBe(r.j.aufgabeId);
    expect((await post(B, { aktion: 'aufgabe', id: d1 })).status).toBe(409);
  });
});
