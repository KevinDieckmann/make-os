// ─── Einwand-Training (23.12.): Wirkung je Antwort zählen · „Wie antworte ich auf …?“ · „Welche Einwände kamen diese Woche?“ ─────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Wächter:
//   · gezählt wird nur Art + Schlüssel der eigenen Bibliothek + Ausgang (nie der Satz aus dem Gespräch), idempotent je Gespräch
//   · gemessen erst ab WIRKUNG_MINDEST Gesprächen — darunter „zu wenig Daten“, ohne Daten „noch nicht erprobt“ (nie eine erfundene Quote)
//   · die Woche aus den Tageszahlen seit Montag; Altbestand ohne Tageszahlen bleibt lesbar
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-einwand-training-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_KEY = 'pruef-schluessel-einwand-training';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const konto = (id: string, speicher: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const text = (r: unknown) => typeof r === 'string' ? r : JSON.stringify(r);
type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: Record<string, unknown>) => Promise<unknown>;

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna')], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [] });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Wirkung je Antwort (rein)', () => {
  it('ordnet eine Antwort in eigenen Worten dem ähnlichsten Satz der Bibliothek zu, sonst „frei“', async () => {
    const { antwortZuordnen, antwortSchluessel, FREI } = await import('@/lib/crm/einwand-wirkung');
    const { STANDARD_ANTWORTEN } = await import('@/lib/crm/einwaende');
    const bib = STANDARD_ANTWORTEN.preis;
    expect(antwortZuordnen('Wir haben gemeinsam angesehen, was es heute kostet, wenn das Problem bleibt.', bib)).toBe(antwortSchluessel(bib[1]));
    expect(antwortZuordnen('Ich habe einfach geschwiegen.', bib)).toBe(FREI);
    expect(antwortSchluessel('Ä  b')).toBe(antwortSchluessel('ae b'));
  });

  it('ohne Daten: „noch nicht erprobt“, unter der Mindestmenge: „zu wenig Daten“, sonst Rangfolge nach Quote', async () => {
    const w = await import('@/lib/crm/einwand-wirkung');
    const bib = ['Antwort eins zum Testen', 'Antwort zwei zum Testen'];
    expect(w.wirkungZeilen('Preis', w.antwortenBewerten('preis', bib, {})).join('\n')).toMatch(/noch keine gemessenen Gespräche.*nicht erprobt/);
    const k1 = w.wirkungKennung('preis', w.antwortSchluessel(bib[0])), k2 = w.wirkungKennung('preis', w.antwortSchluessel(bib[1]));
    const wenig = w.wirkungZeilen('Preis', w.antwortenBewerten('preis', bib, { [k1]: { weiter: 1, offen: 0, abgelehnt: 0 } })).join('\n');
    expect(wenig).toMatch(/zu wenig Daten für eine Rangfolge/);
    expect(wenig).not.toMatch(/%/);
    const b = w.antwortenBewerten('preis', bib, { [k1]: { weiter: 1, offen: 1, abgelehnt: 1 }, [k2]: { weiter: 3, offen: 0, abgelehnt: 1 } });
    expect(b.antworten[0].text).toBe(bib[1]);
    const z = w.wirkungZeilen('Preis', b).join('\n');
    expect(z).toMatch(/1\. 75 % ging weiter \(3 von 4/);
    expect(z).toMatch(/2\. 33 % ging weiter \(1 von 3/);
  });

  it('Woche beginnt am Montag', async () => {
    const { wochenStart } = await import('@/lib/crm/einwand-wirkung');
    expect(wochenStart('2026-12-23')).toBe('2026-12-21');
    expect(wochenStart('2026-12-21')).toBe('2026-12-21');
    expect(wochenStart('2026-12-27')).toBe('2026-12-21');
  });
});

describe('Statistik: Tage und Wirkung (additiv)', () => {
  it('zählt Tag und Wirkung nur für gezählte Arten, einmal je Art+Antwort, nie Text', async () => {
    const s = await import('@/lib/crm/einwand-statistik-server');
    const w = await import('@/lib/crm/einwand-wirkung');
    const schl = w.antwortSchluessel('Testsatz');
    const st = s.zaehlungAnwenden({ monate: {} }, {
      quelle: 'gespraech', kennung: 'g1', einwaende: ['preis'], heute: '2026-12-22',
      wirkung: [
        { art: 'preis', schluessel: schl, wirkung: 'weiter' },
        { art: 'preis', schluessel: schl, wirkung: 'weiter' },
        { art: 'budget' as never, schluessel: schl, wirkung: 'abgelehnt' },
        { art: 'preis', schluessel: 'Böser Satz', wirkung: 'weiter' },
      ],
    }, 'm1')!;
    expect(st.monate['2026-12'].tage).toEqual({ '22': { preis: 1 } });
    expect(st.monate['2026-12'].wirkung).toEqual({ [`preis|${schl}`]: { weiter: 1, offen: 0, abgelehnt: 0 } });
    expect(JSON.stringify(s.statistikAus(st))).not.toMatch(/Böser/);
    expect(s.wirkungSumme(st, '2026-12-23')).toEqual({ [`preis|${schl}`]: { weiter: 1, offen: 0, abgelehnt: 0 } });
    expect(s.einwaendeZeitraum(st, '2026-12-21', '2026-12-23')).toEqual({ einwaende: [{ art: 'preis', anzahl: 1 }], tageDa: true });
    expect(s.einwaendeZeitraum(st, '2026-12-23', '2026-12-27').einwaende).toEqual([]);
  });

  it('Altbestand ohne Tage/Wirkung liest sich unverändert', async () => {
    const s = await import('@/lib/crm/einwand-statistik-server');
    const alt = { monate: { '2026-12': { einwaende: { preis: 2 }, antworten: {}, quellen: { antwort: 2 }, marken: ['a', 'b'] } } };
    expect(s.statistikAus(alt)).toEqual(alt);
    expect(s.einwaendeZeitraum(s.statistikAus(alt), '2026-12-21', '2026-12-23')).toEqual({ einwaende: [], tageDa: false });
  });
});

describe('Auswertung: Wirkung aus dem Modell wird gesäubert', () => {
  it('nur feste Ausgänge, höchstens fünf, Sätze durch die Schutz-Filter', async () => {
    const { extraktSaeubern, EINWAND_WIRKUNG_MAX } = await import('@/lib/manni/gespraech-auswerten');
    const roh = { einwandWirkung: [
      { einwand: 'Zu teuer', antwort: 'Wir haben den Nutzen gerechnet', wirkung: 'weiter' },
      { einwand: 'Kein Budget', antwort: 'Mail an a@b.example', wirkung: 'offen' },
      { einwand: 'Später', antwort: 'Nachgefragt', wirkung: 'vielleicht' },
      ...Array.from({ length: 8 }, (_, i) => ({ einwand: `Einwand ${i}`, antwort: `Antwort ${i}`, wirkung: 'abgelehnt' })),
    ] };
    const { extrakt } = extraktSaeubern(roh, { heute: '2026-12-23', produktIds: new Set(), transkript: 'kurz' });
    const l = extrakt.einwandWirkung ?? [];
    expect(l.length).toBeLessThanOrEqual(EINWAND_WIRKUNG_MAX);
    expect(l[0]).toEqual({ einwand: 'Zu teuer', antwort: 'Wir haben den Nutzen gerechnet', wirkung: 'weiter' });
    expect(JSON.stringify(l)).not.toMatch(/@|vielleicht/);
  });
});

describe('Werkzeuge (nur lesen)', () => {
  it('einwand_antwort nennt ohne Daten ehrlich „nicht erprobt“, mit Daten die beste Antwort mit Zahl', async () => {
    const { VERTRIEB_HILFE_WERKZEUGE } = await import('@/lib/manni/vertrieb-hilfe-werkzeuge');
    const lauf = VERTRIEB_HILFE_WERKZEUGE.einwand_antwort.lauf as unknown as Lauf;
    const t0 = text(await lauf({ text: 'Das ist uns zu teuer.' }, 'http://t', 'anna', { sicht: 'business' }));
    expect(t0).toMatch(/WAS BISHER WIRKTE.*nicht erprobt/);
    expect(t0).not.toMatch(/%/);

    const s = await import('@/lib/crm/einwand-statistik-server');
    const w = await import('@/lib/crm/einwand-wirkung');
    const { STANDARD_ANTWORTEN } = await import('@/lib/crm/einwaende');
    const { localDay } = await import('@/lib/zeit');
    const schl = w.antwortSchluessel(STANDARD_ANTWORTEN.preis[2]);
    for (const [i, wk] of (['weiter', 'weiter', 'abgelehnt'] as const).entries())
      await s.einwaendeZaehlen({ quelle: 'gespraech', kennung: `g-${i}`, einwaende: ['preis'], heute: localDay(), wirkung: [{ art: 'preis', schluessel: schl, wirkung: wk }] }, 'haus');
    const t1 = text(await lauf({ text: 'Das ist uns zu teuer.' }, 'http://t', 'anna', { sicht: 'business' }));
    expect(t1).toMatch(/1\. 67 % ging weiter \(2 von 3/);
    expect(t1).toContain(STANDARD_ANTWORTEN.preis[2]);
  });

  it('einwaende_haeufig mit zeitraum „woche“: Zahlen der Woche, Privat bekommt nichts', async () => {
    const { KUNDENGEWINNUNG_WERKZEUGE } = await import('@/lib/manni/kundengewinnung-werkzeuge');
    const lauf = KUNDENGEWINNUNG_WERKZEUGE.einwaende_haeufig.lauf as unknown as Lauf;
    const t = text(await lauf({ zeitraum: 'woche' }, 'http://t', 'anna', { sicht: 'business' }));
    expect(t).toMatch(/EINWÄNDE DIESER WOCHE/);
    expect(t).toMatch(/Preis[^·]* 3×/);
    expect(t).toMatch(/ging weiter/);
    const p = await lauf({ zeitraum: 'woche' }, 'http://t', 'anna', { sicht: 'privat' });
    expect(text(p)).not.toMatch(/EINWÄNDE DIESER WOCHE/);
  });
});
