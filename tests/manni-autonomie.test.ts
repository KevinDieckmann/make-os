// Wächter Manni-Autonomie (24.12., MANNI_AUTONOMIE_PLAN.md Phase A): „selbst“ nur für interne, umkehrbare Karten der Person selbst.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { darfSelbst, stufenSaeubern, stufeVon, selbstSatz, type KarteFuerAutonomie, type AutonomieEinstellung } from '@/lib/manni/autonomie';

const AN: AutonomieEinstellung = { stufen: { 'business:aufgaben': 'selbst', 'privat:notizen': 'selbst' } };
const karte = (x: Partial<KarteFuerAutonomie> = {}): KarteFuerAutonomie => ({
  werkzeug: 'create_task', gruppe: 'aufgaben', status: 'offen', person: 'p1', quelle: 'gespraech', bereich: 'business', rechte: 'intern', ...x,
});

describe('darfSelbst', () => {
  it('Vorgabe ist Vorschlag', () => {
    expect(stufeVon(null, 'business', 'aufgaben')).toBe('vorschlag');
    expect(darfSelbst(karte(), null, 'p1')).toBe(false);
    expect(darfSelbst(karte(), { stufen: {} }, 'p1')).toBe(false);
  });
  it('eigene interne Aufgabe aus dem Gespräch → selbst', () => {
    expect(darfSelbst(karte(), AN, 'p1')).toBe(true);
  });
  it('Stufe gilt nur im eigenen Bereich', () => {
    expect(darfSelbst(karte({ bereich: 'privat' }), AN, 'p1')).toBe(false);
    expect(darfSelbst(karte({ bereich: undefined }), AN, 'p1')).toBe(false);
  });
  it('nie: andere Person, fremder Text, Bezug, Außenwirkung, Lauf, entschieden', () => {
    expect(darfSelbst(karte(), AN, 'p2')).toBe(false);
    expect(darfSelbst(karte({ fremdGelesen: true }), AN, 'p1')).toBe(false);
    expect(darfSelbst(karte({ bezug: { art: 'crm', id: 'x' } }), AN, 'p1')).toBe(false);
    for (const r of ['aussen', 'geld', 'loeschen', 'vorschlag']) expect(darfSelbst(karte({ rechte: r }), AN, 'p1')).toBe(false);
    expect(darfSelbst(karte({ quelle: 'lauf' }), AN, 'p1')).toBe(false);
    expect(darfSelbst(karte({ status: 'freigegeben' }), AN, 'p1')).toBe(false);
  });
  it('nie: Gesundheit, Familie, Finanzen, Kalender, Kontakte, Merksätze', () => {
    for (const g of ['gesundheit', 'familie', 'finanzen', 'kalender', 'kontakte', 'markttraktion']) expect(darfSelbst(karte({ gruppe: g }), AN, 'p1')).toBe(false);
    for (const w of ['fakt_merken', 'lernsatz_merken', 'claude_auftrag', 'mail_neu_vorbereiten']) expect(darfSelbst(karte({ werkzeug: w }), AN, 'p1')).toBe(false);
  });
});

describe('stufenSaeubern', () => {
  it('nimmt nur bekannte Schlüssel und Werte', () => {
    expect(stufenSaeubern({ 'business:aufgaben': 'selbst' })).toEqual({ 'business:aufgaben': 'selbst' });
    expect('fehler' in (stufenSaeubern({ 'business:geld': 'selbst' }) as object)).toBe(true);
    expect('fehler' in (stufenSaeubern({ 'alles:aufgaben': 'selbst' }) as object)).toBe(true);
    expect('fehler' in (stufenSaeubern({ 'business:aufgaben': 'immer' }) as object)).toBe(true);
    expect('fehler' in (stufenSaeubern([]) as object)).toBe(true);
  });
});

describe('Einbau', () => {
  const kimmi = readFileSync('app/api/kimmi/route.ts', 'utf8');
  const server = readFileSync('lib/manni/autonomie-server.ts', 'utf8');
  const route = readFileSync('app/api/manni/autonomie/route.ts', 'utf8');
  const reg = readFileSync('lib/crm/speicher-register.ts', 'utf8');
  it('kimmi erledigt über die Autonomie-Stelle, der Satz kommt vom Server', () => {
    expect(kimmi).toContain('selbstErledigen(person, vorschlagIds, origin, { fremdGelesen: marken.fremdGelesen })');
    expect(kimmi).toContain('...selbstSaetze');
    expect(selbstSatz(1)).toMatch(/rückgängig/);
  });
  it('derselbe Weg wie der Klick: beanspruchen, ausführen, entscheiden; Register-Freigabe bleibt Karte', () => {
    for (const t of ['beanspruche(', 'fuehreAus(', 'entscheide(', 'loslassen(', "risikoFuerAufruf("]) expect(server).toContain(t);
  });
  it('Route nur für die Person selbst', () => {
    expect(route).toContain('istDienst(req)');
    expect(route).toContain('bauPruefen(req)');
    expect(route).toContain('jsonBegrenzt(');
  });
  it('Bestände je Person UND Bereich registriert — nie ein gemischter', () => {
    for (const sp of ['privat', 'business']) {
      expect(reg).toContain(`'manni-autonomie-${sp}--*'`);
      expect(reg).toContain(`'manni-selbst-${sp}--*'`);
    }
    expect(reg).not.toContain("'manni-autonomie--*'");
    expect(reg).not.toContain("'manni-selbst--*'");
  });
});

describe('Speicher: Privat und Business liegen getrennt (Wächter „Sicht X bekommt nichts aus Y“)', () => {
  const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-autonomie-'));
  beforeAll(() => { process.env.MAKE_OS_DATEN_DIR = ordner; });
  afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });
  it('jede Stufe landet im Bestand ihres Bereichs; Lesen setzt beide zusammen; Stand gilt über beide', async () => {
    const s = await import('@/lib/manni/autonomie-server');
    const db = await import('@/lib/store/local-db');
    const r = await s.autonomieSetzen('p1', { 'business:aufgaben': 'selbst', 'privat:notizen': 'selbst' }, null);
    expect(r.ok).toBe(true);
    const b = await db.loadJson<{ stufen: Record<string, string> }>('manni-autonomie-business--p1');
    const p = await db.loadJson<{ stufen: Record<string, string> }>('manni-autonomie-privat--p1');
    expect(Object.keys(b?.stufen ?? {})).toEqual(['business:aufgaben']);
    expect(Object.keys(p?.stufen ?? {})).toEqual(['privat:notizen']);
    const l = await s.autonomieLesen('p1');
    expect(l.stufen).toEqual({ 'business:aufgaben': 'selbst', 'privat:notizen': 'selbst' });
    expect((await s.autonomieSetzen('p1', { 'privat:notizen': 'vorschlag' }, 'veraltet')).ok).toBe(false);
    expect((await s.autonomieSetzen('p1', { 'privat:notizen': 'vorschlag' }, l.stand)).ok).toBe(true);
  });
  it('nach fremd gelesenem Text erledigt Manni nichts selbst — auch nicht in einem Bereich auf „selbst“', async () => {
    const s = await import('@/lib/manni/autonomie-server');
    expect(await s.selbstErledigen('p1', ['v-1'], 'http://x', { fremdGelesen: true })).toEqual([]);
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toContain('selbstErledigen(person, vorschlagIds, origin, { fremdGelesen: marken.fremdGelesen })');
  });
});
