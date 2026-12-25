// Wächter Kennzahl-Wächter (25.12., lib/manni/waechter*.ts): „Sag mir Bescheid, wenn …“ — nur vorhandene Kennzahlen, je Person UND Bereich getrennt,
// gemeldet nur beim Umschlagen, neutral (keine Werte in Glocke/Telegram/Push), Sicht X bekommt nichts aus Y.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  WAECHTER_TELEGRAM, bereichVonWaechterId, dateiSaeubern, dateiTeilen, katalog, meldungTitel, umschlag, waechterPruefen, waechterSpeicher, werteAusIndex,
  type Waechter,
} from '@/lib/manni/waechter';

// ── Umfeld des Servers (Zugang, Werte, Glocke) — nur hier erfunden ─────────────
const umfeld = vi.hoisted(() => ({
  art: 'voll' as 'voll' | 'business' | 'privat',
  business: new Set<string>(['p1', 'p2']),
  privat: new Map<string, string>([['p1', 'h1'], ['p2', 'h1']]),
  werteBusiness: { liquiditaet: 5 } as Record<string, number>,
  wertePrivat: { luft: 500 } as Record<string, number>,
  gemeldet: [] as Array<{ an: string; art: string; titel: string; link: string; bezug?: { art: string; id: string } }>,
  sperre: null as string | null,
}));
const ergebnis = (w: Record<string, number>) => ({ index: 50, saeulen: [{ kennzahlen: Object.entries(w).map(([id, wert]) => ({ id, wert, gemessen: true })) }] });
vi.mock('@/lib/instanz/art', () => ({ instanzArt: () => umfeld.art }));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async (p: string) => ({ imHaushalt: true, business: umfeld.business.has(p), operativ: false }) }));
vi.mock('@/lib/finanzen/haushalt/zugriff', () => ({ privatFinanzZugangFuer: async (p: string) => (umfeld.privat.has(p) ? { haushalt: umfeld.privat.get(p) } : null) }));
vi.mock('@/lib/zeitmessung/speicher', () => ({ zeitBildFuer: async () => null }));
vi.mock('@/lib/business/speicher', () => ({ ladeRoh: async () => ({}), bestandFuer: () => ({}) }));
vi.mock('@/lib/business/index', () => ({ berechne: () => ergebnis(umfeld.werteBusiness) }));
vi.mock('@/lib/privat/speicher', () => ({ privatIndexFuer: async () => ({ pi: ergebnis(umfeld.wertePrivat), frisch: true }) }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async (m: (typeof umfeld.gemeldet)[number]) => { umfeld.gemeldet.push(m); } }));
vi.mock('@/lib/manni/ausloeser-server', () => ({ sperreDerInstanz: async () => umfeld.sperre }));
vi.mock('@/lib/zugang/konten', () => ({ ladeKonten: async () => [] }));
vi.mock('@/lib/zugang/inhaber', () => ({ kontenImHaushaltDerInhaber: () => [{ speicher: 'p1' }, { speicher: 'p2' }] }));

describe('Regeln (rein)', () => {
  it('nur vorhandene Kennzahlen des Bereichs — die des anderen Bereichs wird mit Satz abgelehnt', () => {
    expect(waechterPruefen('business', { kennzahl: 'runway', richtung: 'unter', schwelle: 3 }).ok).toBe(true);
    expect(waechterPruefen('privat', { kennzahl: 'luft', richtung: 'unter', schwelle: 200 }).ok).toBe(true);
    const quer = waechterPruefen('privat', { kennzahl: 'runway', richtung: 'unter', schwelle: 3 });
    expect(quer.ok).toBe(false);
    if (!quer.ok) expect(quer.fehler).toMatch(/Business/);
    const quer2 = waechterPruefen('business', { kennzahl: 'notgroschen', richtung: 'unter', schwelle: 3 });
    expect(quer2.ok).toBe(false);
    expect(waechterPruefen('business', { kennzahl: 'erfunden', richtung: 'unter', schwelle: 3 }).ok).toBe(false);
  });
  it('Sicht nur bei Business, Richtung und Schwelle geprüft (nie geraten)', () => {
    expect(waechterPruefen('privat', { kennzahl: 'luft', richtung: 'unter', schwelle: 1, sicht: 'gesamt' }).ok).toBe(false);
    expect(waechterPruefen('business', { kennzahl: 'runway', richtung: 'seitwaerts', schwelle: 1 }).ok).toBe(false);
    expect(waechterPruefen('business', { kennzahl: 'runway', richtung: 'unter', schwelle: 'viel' }).ok).toBe(false);
    const k = waechterPruefen('business', { kennzahl: 'runway', richtung: 'unter', schwelle: '2,5' });
    expect(k.ok && k.w.schwelle).toBe(2.5);
  });
  it('kein Gesundheitswert im Katalog', () => {
    for (const b of ['privat', 'business'] as const) for (const k of katalog(b)) expect(k.id).not.toMatch(/schlaf|hrv|^puls|recovery|erholung|gewicht|kcal|whoop|^kp_kopf/i);
  });
  it('meldet nur beim Umschlagen — nicht jeden Tag, nicht ohne Messung', () => {
    const w = { richtung: 'unter' as const, schwelle: 3 };
    expect(umschlag({ ...w, erfuellt: false }, 2)).toEqual({ erfuellt: true, melden: true, gemessen: true });
    expect(umschlag({ ...w, erfuellt: null }, 2).melden).toBe(true);
    expect(umschlag({ ...w, erfuellt: true }, 2).melden).toBe(false);
    expect(umschlag({ ...w, erfuellt: true }, 4)).toEqual({ erfuellt: false, melden: false, gemessen: true });
    expect(umschlag({ ...w, erfuellt: false }, null)).toEqual({ erfuellt: false, melden: false, gemessen: false });
  });
  it('Titel der Glocke ohne Wert und ohne Schwelle; Telegram-Satz neutral', () => {
    const t = meldungTitel('business', { kennzahl: 'runway', richtung: 'unter' });
    expect(t).not.toMatch(/\d/);
    expect(WAECHTER_TELEGRAM).not.toMatch(/\d|€/);
    expect(readFileSync('lib/meldungen/speicher.ts', 'utf8')).toContain(`'${WAECHTER_TELEGRAM}'`);
  });
  it('Bestand je Person UND Bereich; ein Eintrag des anderen Bereichs zählt nie, bleibt aber liegen', () => {
    expect(waechterSpeicher('business', 'p1')).toBe('manni-waechter-business--p1');
    expect(waechterSpeicher('privat', 'p1')).toBe('manni-waechter-privat--p1');
    const fremd = { id: 'wp-00000000-0000-4000-8000-000000000000', kennzahl: 'luft', richtung: 'unter', schwelle: 1, angelegt: 'x', erfuellt: null };
    expect(dateiSaeubern({ eintraege: [fremd] }, 'business').eintraege).toEqual([]);
    expect(dateiTeilen({ eintraege: [fremd, 'kaputt'] }, 'business').rest).toEqual([fremd, 'kaputt']);
    expect(bereichVonWaechterId(fremd.id)).toBe('privat');
  });
  it('Werte aus einem Index-Ergebnis: nur Gemessenes', () => {
    expect(werteAusIndex({ index: 40, saeulen: [{ kennzahlen: [{ id: 'a', wert: 1, gemessen: true }, { id: 'b', wert: 2, gemessen: false }] }] } as never)).toEqual({ index: 40, a: 1, b: null });
  });
});

describe('Server: anlegen, prüfen, Sicht X bekommt nichts aus Y', () => {
  const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-waechter-'));
  beforeAll(() => { process.env.MAKE_OS_DATEN_DIR = ordner; });
  afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });
  beforeEach(() => { umfeld.gemeldet.length = 0; umfeld.art = 'voll'; umfeld.sperre = null; });

  it('anlegen: schon erfüllt → kein sofortiger Alarm; Umschlagen → EINE Meldung, am nächsten Lauf keine zweite', async () => {
    const s = await import('@/lib/manni/waechter-server');
    umfeld.werteBusiness = { liquiditaet: 5 };
    const p = waechterPruefen('business', { kennzahl: 'liquiditaet', richtung: 'unter', schwelle: 3 });
    if (!p.ok) throw new Error(p.fehler);
    const r = await s.waechterAnlegen('p1', 'business', p.w);
    expect(r.ok && r.neu && r.waechter.erfuellt).toBe(false);
    expect((await s.waechterAnlegen('p1', 'business', p.w)).ok && (await s.waechterAnlegen('p1', 'business', p.w) as { neu: boolean }).neu).toBe(false);
    expect(await s.waechterPruefenFuer('p1', 'business')).toEqual({ geprueft: 1, gemeldet: 0 });
    umfeld.werteBusiness = { liquiditaet: 2 };
    expect((await s.waechterPruefenFuer('p1', 'business')).gemeldet).toBe(1);
    expect((await s.waechterPruefenFuer('p1', 'business')).gemeldet).toBe(0);
    expect(umfeld.gemeldet).toHaveLength(1);
    const m = umfeld.gemeldet[0];
    expect(m.an).toBe('p1');
    expect(m.bezug?.art).toBe('waechter');
    expect(m.bezug?.id.startsWith('wb-')).toBe(true);
    expect(m.titel).not.toMatch(/\d/);
    // wieder über der Schwelle, dann darunter → erst dann wieder eine Meldung
    umfeld.werteBusiness = { liquiditaet: 4 };
    await s.waechterPruefenFuer('p1', 'business');
    umfeld.werteBusiness = { liquiditaet: 1 };
    expect((await s.waechterPruefenFuer('p1', 'business')).gemeldet).toBe(1);
  });

  it('Person A sieht die Wächter von B nicht; Privat-Wächter liegen nie im Business-Bestand', async () => {
    const s = await import('@/lib/manni/waechter-server');
    const db = await import('@/lib/store/local-db');
    const p = waechterPruefen('privat', { kennzahl: 'luft', richtung: 'unter', schwelle: 100 });
    if (!p.ok) throw new Error(p.fehler);
    expect((await s.waechterAnlegen('p2', 'privat', p.w)).ok).toBe(true);
    expect(await s.waechterLesen('p1', 'privat')).toEqual([]);
    expect((await s.waechterLesen('p2', 'business'))).toEqual([]);
    const roh = await db.loadJson<{ eintraege: Waechter[] }>('manni-waechter-business--p2');
    expect(roh).toBeNull();
    expect((await s.waechterLesen('p2', 'privat'))[0].id.startsWith('wp-')).toBe(true);
    // Löschen mit fremder Person trifft nichts
    const id = (await s.waechterLesen('p2', 'privat'))[0].id;
    expect(await s.waechterLoeschen('p1', 'privat', id)).toBe(false);
    expect(await s.waechterLesen('p2', 'privat')).toHaveLength(1);
  });

  it('Zugang: Konto ohne Business bekommt keinen Business-Wächter, ohne Privat-Finanzen keinen Privat-Wächter; Instanz-Art zählt', async () => {
    const s = await import('@/lib/manni/waechter-server');
    umfeld.business.delete('p3');
    expect((await s.waechterZugang('p3', 'business')).ok).toBe(false);
    expect((await s.waechterZugang('p3', 'privat')).ok).toBe(false);
    umfeld.art = 'privat';
    expect((await s.waechterZugang('p1', 'business')).ok).toBe(false);
    umfeld.art = 'business';
    expect((await s.waechterZugang('p1', 'privat')).ok).toBe(false);
  });

  it('Zugang verloren → nichts gemessen, nichts gemeldet; Not-Aus hält den Takt an', async () => {
    const s = await import('@/lib/manni/waechter-server');
    umfeld.business.delete('p1');
    umfeld.werteBusiness = { liquiditaet: 9 };
    await s.waechterPruefenFuer('p1', 'business');
    umfeld.werteBusiness = { liquiditaet: 0 };
    expect(await s.waechterPruefenFuer('p1', 'business')).toEqual({ geprueft: 0, gemeldet: 0 });
    umfeld.business.add('p1');
    umfeld.sperre = 'not-aus';
    expect((await s.waechterImTakt(new Date(), true)).sperre).toBe('not-aus');
    expect(umfeld.gemeldet).toEqual([]);
  });
});

describe('Einbau', () => {
  const reg = readFileSync('lib/crm/speicher-register.ts', 'utf8');
  const konto = readFileSync('lib/datenschutz/konto-daten.ts', 'utf8');
  const takt = readFileSync('app/api/manni/takt/route.ts', 'utf8');
  const werkzeuge = readFileSync('lib/manni/waechter-werkzeuge.ts', 'utf8');
  it('Bestände registriert, je Bereich getrennt, im Konto-Export', () => {
    expect(reg).toContain("'manni-waechter-business--*'");
    expect(reg).toContain("'manni-waechter-privat--*'");
    expect(konto).toContain("basis: 'manni-waechter-privat', nurMitSuffix: true");
    expect(konto).toContain("basis: 'manni-waechter-business', nurMitSuffix: true");
  });
  it('Takt ruft den Wächter-Lauf; Werkzeuge nehmen den Bereich nur aus dem Gespräch', () => {
    expect(takt).toContain("m.waechterImTakt()");
    expect(werkzeuge).toContain('k?.sicht ?? k?.bereich');
    expect(werkzeuge).not.toMatch(/input\.(bereich|space|person)/);
  });
  it('Meldungen: Bezug „waechter“ ordnet den Bereich zu; Privat-Wächter nie als Push', async () => {
    const { istBusinessMeldung, meldungBereich } = await import('@/lib/meldungen/regeln');
    const m = (id: string) => ({ id: 'm-1', art: 'zoe', titel: 't', link: '/os', am: '2026-12-25T10:00:00Z', bezug: { art: 'waechter', id } }) as never;
    expect(istBusinessMeldung(m('wb-x'), () => null)).toBe(true);
    expect(meldungBereich(m('wp-x'), () => null)).toBe('privat');
    const { pushFuerMeldung } = await import('@/lib/push/regeln');
    expect(pushFuerMeldung(m('wp-x'))).toBeNull();
  });
});
