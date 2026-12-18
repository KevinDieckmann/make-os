// ─── Kanal-Schlüssel Telegram/WhatsApp (18.12., Bank-Audit; lib/zugang/kanal.ts) ────────────────────────────────────────────────────
// Die Kanäle brauchen den Dienstschlüssel nicht mehr; der Kanal-Schlüssel öffnet nur POST /api/kimmi von innen (mit Person + Art) und nie den
// Dienstweg; ein Kanal-Ja gibt nie Geld/Außenwirkung/Löschen frei; ohne Schlüssel Übergang mit MAKE_OS_KEY und HOI gelb.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';

vi.hoisted(() => { process.env.MAKE_OS_KEY = 'dienst-test-kanal-schluessel'; });
const KKEY = 'k'.repeat(48);

import { kanalKoepfe, kanalDerAnfrage, kanalSchluessel, kanalWegErlaubt } from '@/lib/zugang/kanal';
import { istDienst } from '@/lib/zugang/dienst';
import { freigabeWegPruefen, kanalVon } from '@/lib/manni/freigabe-schutz';
import { zugangBefunde } from '@/lib/hoi/lage';
import { startPruefung } from '@/lib/zugang/start-riegel';

let middleware: typeof import('@/middleware').middleware;
const mw = (pfad: string, kopf: Record<string, string> = {}, methode = 'POST') => middleware(new NextRequest(`https://app.example.test${pfad}`, { method: methode, headers: kopf }));
const durch = (r: Response) => (r.headers.get('x-middleware-override-headers') ?? '').split(',');
const kanal = (extra: Record<string, string> = {}) => ({ 'x-make-kanal': KKEY, 'x-make-kanal-art': 'telegram', 'x-make-person': 'kevin', ...extra });

beforeAll(async () => {
  vi.stubEnv('SESSION_SECRET', 's'.repeat(40));
  ({ middleware } = await import('@/middleware'));
});
beforeEach(() => { vi.stubEnv('MAKE_OS_KANAL_KEY', KKEY); });
afterAll(() => { vi.unstubAllEnvs(); });

describe('Aufrufer: der Dienstschlüssel wird nicht mehr gebraucht', () => {
  it('mit Kanal-Schlüssel: nur x-make-kanal + Art + Person, kein x-make-key', () => {
    const k = kanalKoepfe('kevin', 'whatsapp');
    expect(k).toMatchObject({ 'x-make-kanal': KKEY, 'x-make-kanal-art': 'whatsapp', 'x-make-person': 'kevin' });
    expect(k['x-make-key']).toBeUndefined();
  });
  it('Telegram und WhatsApp rufen Manni nur über kanalKoepfe — kein MAKE_OS_KEY mehr im Code der Kanäle', () => {
    for (const f of ['app/api/telegram/eingang/route.ts', 'lib/manni-whatsapp/eingang.ts']) {
      const t = readFileSync(f, 'utf8');
      expect(t, f).toContain('kanalKoepfe(person,');
      expect(t, f).not.toMatch(/process\.env\.MAKE_OS_KEY/);
    }
  });
});

describe('Middleware: der Kanal-Schlüssel öffnet nur POST /api/kimmi', () => {
  it('richtiger Schlüssel von innen: durch — Marke gesetzt, Person bleibt, Schlüssel reist nicht weiter', async () => {
    const r = await mw('/api/kimmi', kanal());
    expect(r.status).toBe(200);
    expect(durch(r)).toContain('x-make-kanal-ok');
    expect(durch(r)).toContain('x-make-person');
    expect(durch(r)).not.toContain('x-make-kanal');
    expect(r.headers.get('x-middleware-request-x-make-kanal-ok')).toBe('telegram');
    expect(r.headers.get('x-middleware-request-x-make-person')).toBe('kevin');
    expect(r.headers.get('x-middleware-request-x-make-key')).toBeNull();
  });
  it('keine andere Route, keine andere Methode, nicht von außen, nicht ohne Person/Art, kein falscher Schlüssel → 401', async () => {
    for (const p of ['/api/manni/stapel', '/api/state/tasks', '/api/tasks/create', '/api/finanzplan', '/api/kimmi/x', '/api/hoi/lage', '/api/zulieferung'])
      expect((await mw(p, kanal())).status, p).toBe(401);
    expect((await mw('/api/kimmi', kanal(), 'GET')).status).toBe(401);
    expect((await mw('/api/kimmi', kanal({ 'x-make-vorbau': '1' }))).status).toBe(401);
    expect((await mw('/api/kimmi', kanal({ 'x-forwarded-for': '203.0.113.9' }))).status).toBe(401);
    expect((await mw('/api/kimmi', kanal({ 'x-make-kanal-art': 'mail' }))).status).toBe(401);
    expect((await mw('/api/kimmi', { 'x-make-kanal': KKEY, 'x-make-kanal-art': 'telegram' })).status).toBe(401);
    expect((await mw('/api/kimmi', kanal({ 'x-make-person': 'Kevin!' }))).status).toBe(401);
    expect((await mw('/api/kimmi', kanal({ 'x-make-kanal': 'f'.repeat(48) }))).status).toBe(401);
    vi.stubEnv('MAKE_OS_KANAL_KEY', '');
    expect((await mw('/api/kimmi', kanal())).status).toBe(401);
  });
  it('nur die Liste der Wege', () => {
    expect(kanalWegErlaubt('POST', '/api/kimmi')).toBe(true);
    expect(kanalWegErlaubt('POST', '/api/manni/stapel')).toBe(false);
  });
  it('eine selbst gesetzte Marke kommt nie durch (ohne Schlüssel, auch nicht über den Dienstweg)', async () => {
    const r = await mw('/api/kimmi', { 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': 'kevin', 'x-make-kanal-ok': 'telegram' });
    expect(r.status).toBe(200);
    expect(durch(r)).not.toContain('x-make-kanal-ok');
    expect((await mw('/api/kimmi', { 'x-make-kanal-ok': 'telegram', 'x-make-person': 'kevin' })).headers.get('x-middleware-request-x-make-kanal-ok')).toBeNull();
  });
  it('die Route sieht einen Kanal, aber nie den Dienstweg', () => {
    const req = new Request('http://localhost/api/kimmi', { method: 'POST', headers: { 'x-make-kanal-ok': 'whatsapp', 'x-make-person': 'kevin' } });
    expect(kanalDerAnfrage(req)).toBe('whatsapp');
    expect(istDienst(req)).toBe(false);
    vi.stubEnv('MAKE_OS_KANAL_KEY', '');
    expect(kanalDerAnfrage(req)).toBeNull();
  });
});

describe('Ein Kanal-Ja gibt Geld/Außenwirkung/Löschen nie frei', () => {
  it('geld/aussen/loeschen → 403 nur-sitzung; eigene interne Aufgaben/Notizen bleiben frei', () => {
    const w = { dienst: false, per: 'klick' as const, stand: 's', kanal: 'whatsapp' as const };
    expect(freigabeWegPruefen({ werkzeug: 'setze_kontostand', eingabe: {} }, w)?.code).toBe('nur-sitzung');
    expect(freigabeWegPruefen({ werkzeug: 'aktion_vorbereiten', eingabe: { aktion: 'angebot_stellen' } }, w)?.code).toBe('nur-sitzung');
    expect(freigabeWegPruefen({ werkzeug: 'create_task', rechte: 'loeschen', eingabe: {} }, w)?.code).toBe('nur-sitzung');
    expect(freigabeWegPruefen({ werkzeug: 'create_task', rechte: 'intern', eingabe: { title: 'x' } }, { ...w, per: 'wort' })).toBeNull();
  });
  it('das Protokoll nennt den Kanal', () => {
    expect(kanalVon({ dienst: true, per: 'wort', kanal: 'whatsapp' })).toBe('whatsapp');
    expect(kanalVon({ dienst: true, per: 'wort', kanal: 'telegram' })).toBe('telegram');
    expect(kanalVon({ dienst: true, per: 'wort' })).toBe('dienst');
  });
});

describe('Übergang ohne Schlüssel + HOI + Start-Riegel', () => {
  it('ohne MAKE_OS_KANAL_KEY (oder zu kurz): wie bisher mit dem Dienstschlüssel und der Person', () => {
    for (const wert of ['', 'kurz'.repeat(3)]) {
      vi.stubEnv('MAKE_OS_KANAL_KEY', wert);
      expect(kanalSchluessel()).toBeNull();
      const k = kanalKoepfe('malin', 'telegram');
      expect(k).toMatchObject({ 'x-make-key': process.env.MAKE_OS_KEY, 'x-make-person': 'malin' });
      expect(k['x-make-kanal']).toBeUndefined();
    }
  });
  it('HOI: Kanal aktiv ohne Schlüssel → gelb, mit → grün, ohne Kanal → kein Befund', () => {
    const z = { zuliefererSchluessel: false, zuliefererAltZuletzt: null };
    const jetzt = '2026-12-18T10:00:00Z';
    expect(zugangBefunde({ ...z, kanal: { schluessel: false, aktiv: true } }, jetzt).find(b => b.id === 'kanal-schluessel')?.ampel).toBe('gelb');
    expect(zugangBefunde({ ...z, kanal: { schluessel: true, aktiv: true } }, jetzt).find(b => b.id === 'kanal-schluessel')?.ampel).toBe('gruen');
    expect(zugangBefunde({ ...z, kanal: { schluessel: false, aktiv: false } }, jetzt).find(b => b.id === 'kanal-schluessel')).toBeUndefined();
  });
  it('Start-Riegel: ein gesetzter, zu kurzer Schlüssel ist im strengen Modus ein harter Mangel', () => {
    const env = { NODE_ENV: 'production', MAKE_OS_START_RIEGEL: 'streng', MAKE_OS_KEY: 'k'.repeat(40), SESSION_SECRET: 's'.repeat(40), MAKE_OS_KANAL_KEY: 'k'.repeat(30) };
    expect(startPruefung(env, { datenSchluessel: 40, pepper: 40 }).maengel.find(m => m.was === 'Kanal-Schlüssel')).toMatchObject({ art: 'zu-kurz', hart: true });
    expect(startPruefung({ ...env, MAKE_OS_KANAL_KEY: 'k'.repeat(40) }, { datenSchluessel: 40, pepper: 40 }).maengel.find(m => m.was === 'Kanal-Schlüssel')).toBeUndefined();
    expect(startPruefung({ ...env, MAKE_OS_KANAL_KEY: '' }, { datenSchluessel: 40, pepper: 40 }).maengel.find(m => m.was === 'Kanal-Schlüssel')).toBeUndefined();
  });
});
