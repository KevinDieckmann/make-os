// ─── Liquiplanung mit Manni (20.12.) ─────────────────────────────────────────────────────────────────────────────────────
// Wächter: `liquiplan_lage` zeigt die Business-Planposten MIT Kennung und nie einen privaten; `erfasse_planposten` ändert über die
// Kennung nur die genannten Felder, entfernt auf Wunsch, rührt Posten aus einem Mandat und private Posten nicht an; Konten „nur Business“
// und der Modus Privat bekommen nichts. Die Werkzeugwahl bringt beide Werkzeuge bei „Liquiplanung“ nach vorn. Erfundene Daten, eigener Ordner.
import { meldungVon } from '@/lib/werkzeuge/vertrag';
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-liquiplan-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-liquiplan';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const HAUS = 'haus-lq';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });

let db: typeof import('@/lib/store/local-db');
let W: typeof import('@/lib/manni/werkzeuge');
type Posten = { id: string; titel: string; betrag: number; rhythmus: string; ab: string; bis?: string; firmaId?: string; notiz?: string };
const posten = async () => ((await db.loadJson<{ posten: Posten[] }>('liquiplan'))?.posten ?? []);
const lauf = (name: string, eingabe: Record<string, unknown>, person?: string, kontext?: Record<string, unknown>) =>
  W.WERKZEUGE[name].lauf(eingabe, 'http://test', person, kontext as never).then(meldungVon);

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'pia', 'inhaber'), konto('k2', 'bea', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  await db.saveJson('finanzplan', { firmen: [
    { id: 'kdv', name: 'Probe Ventures', bank: '', kontostand: 1000, stand: '2026-10-01' },
    { id: 'kdc', name: 'Probe Selbst', bank: '', kontostand: 50, stand: '2026-10-01' },
  ], rechnungen: [], zahlungen: [], merkposten: [] });
  await db.saveJson('liquiplan', { posten: [
    { id: 'lp-miete', titel: 'Büro-Miete Probe', betrag: -900, rhythmus: 'monatlich', ab: '2026-01-01', sicher: true, firmaId: 'kdv', kategorie: 'raum' },
    { id: 'lp-mandat-m-11111111-2222-3333-4444-555555555555', titel: 'Mandat Beispiel', betrag: 2500, rhythmus: 'monatlich', ab: '2026-01-01', sicher: true, firmaId: 'kdv', kategorie: 'mandat' },
    { id: 'lp-privat', titel: 'Kanarien-Abo privat', betrag: -77, rhythmus: 'monatlich', ab: '2026-01-01', sicher: true, firmaId: 'kdc' },
  ] });
  W = await import('@/lib/manni/werkzeuge');
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('liquiplan_lage', () => {
  it('nennt Business-Posten mit Kennung, Saldo und Lücken — nie den privaten', async () => {
    const t = await lauf('liquiplan_lage', {}, 'pia');
    expect(t).toContain('lp-miete');
    expect(t).toContain('aus Mandat');
    expect(t).toMatch(/Saldo/);
    expect(t).toMatch(/Noch ohne Posten in den Kategorien: personal/);
    expect(t).not.toContain('Kanarien');
  });
  it('Konto „nur Business“ und Modus Privat bekommen nichts', async () => {
    expect(await lauf('liquiplan_lage', {}, 'bea')).toMatch(/Zugang/);
    expect(await lauf('liquiplan_lage', {}, 'pia', { sicht: 'privat' })).toMatch(/Privat/);
  });
});

describe('erfasse_planposten — ändern und entfernen über die Kennung', () => {
  it('ändert nur die genannten Felder', async () => {
    const t = await lauf('erfasse_planposten', { id: 'lp-miete', betrag: -950, bis: '2027-06-30' }, 'pia');
    expect(t).toMatch(/^Erfasst: Büro-Miete Probe aktualisiert/);
    const p = (await posten()).find(x => x.id === 'lp-miete')!;
    expect(p).toMatchObject({ titel: 'Büro-Miete Probe', betrag: -950, rhythmus: 'monatlich', ab: '2026-01-01', bis: '2027-06-30', firmaId: 'kdv' });
    expect((await posten()).length).toBe(3);
  });
  it('legt einen neuen an (Titel + Betrag) und entfernt ihn wieder', async () => {
    expect(await lauf('erfasse_planposten', { titel: 'Software-Probe', betrag: -49, kategorie: 'betrieb', firma: 'kdv' }, 'pia')).toMatch(/angelegt/);
    const neu = (await posten()).find(x => x.titel === 'Software-Probe')!;
    expect(await lauf('erfasse_planposten', { id: neu.id, entfernen: true }, 'pia')).toMatch(/^Entfernt/);
    expect((await posten()).some(x => x.titel === 'Software-Probe')).toBe(false);
  });
  it('rührt Mandats- und Privat-Posten nicht an; unbekannte Kennung → nichts', async () => {
    expect(await lauf('erfasse_planposten', { id: 'lp-mandat-m-11111111-2222-3333-4444-555555555555', entfernen: true }, 'pia')).toMatch(/Mandat/);
    expect(await lauf('erfasse_planposten', { id: 'lp-mandat-m-11111111-2222-3333-4444-555555555555', betrag: 1 }, 'pia')).toMatch(/Mandat/);
    expect(await lauf('erfasse_planposten', { id: 'lp-privat', betrag: -1 }, 'pia')).toMatch(/Privat/);
    expect(await lauf('erfasse_planposten', { id: 'lp-gibt-es-nicht', betrag: -1 }, 'pia')).toMatch(/gibt es nicht/);
    const alle = await posten();
    expect(alle.find(x => x.id === 'lp-privat')!.betrag).toBe(-77);
    expect(alle.find(x => x.id.startsWith('lp-mandat-'))!.betrag).toBe(2500);
  });
  it('ohne Titel und ohne Kennung → Fehler, nichts geschrieben', async () => {
    const vorher = (await posten()).length;
    expect(await lauf('erfasse_planposten', { betrag: -10 }, 'pia')).toMatch(/titel .* oder id/);
    expect((await posten()).length).toBe(vorher);
  });
});

describe('Werkzeugwahl', () => {
  it('„Liquiplanung machen“ bringt Lese- und Schreibwerkzeug — nur im Modus Business', async () => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const verfuegbar = new Set(Object.keys(W.WERKZEUGE).concat('aktion_vorbereiten'));
    const b = manniWerkzeugWahl({ text: 'Lass uns heute die Liquiplanung machen und befüllen.', verfuegbar, modus: 'business' }).namen;
    expect(b).toContain('liquiplan_lage');
    expect(b).toContain('erfasse_planposten');
    const p = manniWerkzeugWahl({ text: 'Lass uns heute die Liquiplanung machen.', verfuegbar, modus: 'privat' }).namen;
    expect(p).not.toContain('liquiplan_lage');
  });
});
