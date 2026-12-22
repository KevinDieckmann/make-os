// ─── Kundengewinnung im Gespräch — Lücken A · B · C · D (22.12., KUNDENGEWINNUNG_MANNI_PLAN.md) ───────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz, kein Modell. Je Teil: richtige Sicht geht · Privat / fremder Haushalt /
// ohne Person bekommen nichts · nichts wird gesendet · Art. 18 und Werbesperre fehlen · Wirkung nur als Karte.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-kg-luecken-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-kg-luecken';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const gesendet: unknown[] = [];
vi.mock('@/lib/inbox/senden-server', async (orig) => ({ ...(await orig() as object), inboxSenden: async (...a: unknown[]) => { gesendet.push(a); throw new Error('kein Versand im Test'); } }));
const fundeLaeufe: unknown[] = [];
vi.mock('@/lib/funde/lauf', () => ({ fundeLauf: async (o: unknown) => { fundeLaeufe.push(o); return { ok: true }; } }));

const tag = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const gespraech = (id: string, kontaktId: string, ausschnitt: string, extra: Record<string, unknown> = {}) => ({
  id, bereich: 'business', betreff: 'Erfundener Betreff', gegenueber: 'Erfunden', am: tag(1), ausschnitt, vonUns: false,
  zuordnung: { kontaktId, name: `Name ${kontaktId}` }, ...extra,
});
vi.mock('@/lib/inbox/strom-server', () => ({
  stromFuer: async (_p: string, f: { space?: string }) => ({
    postfaecher: [], lage: [], zoe: {}, bereiche: [], google: { konfiguriert: false, verbunden: false, bereit: false }, heute: '', uebergaben: [],
    gespraeche: f.space === 'business' ? [
      gespraech('g1', 'c-a', 'Klingt spannend, lassen Sie uns einen Termin vereinbaren.'),
      gespraech('g2', 'c-b', 'Bitte nehmen Sie mich aus dem Verteiler, ich möchte keine weiteren Mails.'),
      gespraech('g3', 'c-c', 'Das ist uns leider zu teuer.'),
      gespraech('g4', 'c-gesperrt', 'Interessant, rufen Sie mich an.'),
      gespraech('g5', 'c-art18', 'Interessant, rufen Sie mich an.'),
      gespraech('g6', 'c-a', 'Alt', { am: tag(20) }),
    ] : [],
  }),
}));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const text = (r: unknown) => typeof r === 'string' ? r : JSON.stringify(r);
const fehl = (r: unknown) => !!r && typeof r === 'object' && (r as { ok?: boolean }).ok === false;
type Lauf = (i: Record<string, unknown>, o: string, p?: string, k?: Record<string, unknown>) => Promise<unknown>;
const wz = async (name: string): Promise<Lauf> => (await import('@/lib/manni/kundengewinnung-werkzeuge')).KUNDENGEWINNUNG_WERKZEUGE[name].lauf as unknown as Lauf;

let db: typeof import('@/lib/store/local-db');

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  const k = (id: string, extra: Record<string, unknown> = {}) => ({ id, name: `Erfunden ${id}`, aktivitaeten: [], ...extra });
  await db.saveJson('kontakte', { kontakte: [k('c-a'), k('c-b'), k('c-c'), k('c-gesperrt', { werbesperre: true }), k('c-art18', { eingeschraenkt: { seit: '2026-01-01', grund: 'x', von: 'anna' } })] });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(async () => { await stapelLeeren(); gesendet.length = 0; fundeLaeufe.length = 0; });

// ══ C · Einordnung (rein) ═════════════════════════════════════════════════════════════════════════════════════════════════

describe('C · Antwort-Einordnung per Regel', () => {
  it('ordnet typische Sätze ein — ohne Modell, ohne den Text zurückzugeben', async () => {
    const { antwortEinordnen } = await import('@/lib/crm/antwort-einordnung');
    expect(antwortEinordnen('Automatische Antwort: Ich bin bis zum 5.1. im Urlaub.').art).toBe('abwesenheit');
    expect(antwortEinordnen('Bitte keine weiteren Mails, nehmen Sie mich aus dem Verteiler.').art).toBe('abmeldung');
    expect(antwortEinordnen('Da bin ich nicht der richtige Ansprechpartner.').art).toBe('falscher_ansprechpartner');
    expect(antwortEinordnen('Klingt spannend, lassen Sie uns einen Termin vereinbaren.').art).toBe('interesse');
    const e = antwortEinordnen('Das ist uns leider zu teuer.');
    expect(e.art).toBe('einwand');
    expect(e.einwaende.length).toBeGreaterThan(0);
    expect(antwortEinordnen('Ok.').art).toBe('unklar');
    expect(JSON.stringify(antwortEinordnen('Geheimer Satz zu teuer'))).not.toMatch(/Geheimer/);
  });
});

// ══ D · Statistik (rein + Server) ═════════════════════════════════════════════════════════════════════════════════════════

describe('D · Einwand-Statistik', () => {
  it('zählt je Marke einmal, nur Kategorien, Frist 24 Monate', async () => {
    const s = await import('@/lib/crm/einwand-statistik-server');
    let st = s.zaehlungAnwenden({ monate: { '2023-01': { einwaende: { preis: 9 }, antworten: {}, quellen: {}, marken: [] } } }, { quelle: 'antwort', kennung: 'x', einwaende: ['preis'], antwort: 'einwand', heute: '2026-12-22' }, 'm1')!;
    expect(Object.keys(st.monate)).toEqual(['2026-12']);
    expect(s.zaehlungAnwenden(st, { quelle: 'antwort', kennung: 'x', einwaende: ['preis'], heute: '2026-12-22' }, 'm1')).toBeNull();
    st = s.zaehlungAnwenden(st, { quelle: 'gespraech', kennung: 'y', einwaende: ['preis', 'budget' as never], heute: '2026-12-22' }, 'm2') ?? st;
    const h = s.haeufigkeiten(st, '2026-12-22', 3);
    expect(h.einwaende[0]).toEqual({ art: 'preis', anzahl: 2 });
    expect(await s.einwaendeZaehlen({ quelle: 'antwort', kennung: 'e-1', einwaende: ['preis'], antwort: 'einwand', heute: '2026-12-22' }, 'haus')).toBe(true);
    expect(await s.einwaendeZaehlen({ quelle: 'antwort', kennung: 'e-1', einwaende: ['preis'], antwort: 'einwand', heute: '2026-12-22' }, 'haus')).toBe(false);
    const roh = JSON.stringify(await db.loadJson('einwand-statistik--haus'));
    expect(roh).not.toMatch(/e-1/);
  });
});

// ══ Tore je Werkzeug ══════════════════════════════════════════════════════════════════════════════════════════════════════

describe('Tore: ohne Person, Privat, fremder Haushalt bekommen nichts', () => {
  it.each(['funde_stand', 'funde_suche_vorbereiten', 'antworten_woche', 'einwaende_haeufig', 'lead_fit'])('%s', async (name) => {
    const lauf = await wz(name);
    expect(fehl(await lauf({}, 'http://t', undefined, { sicht: 'business' }))).toBe(true);
    expect(text(await lauf({}, 'http://t', 'anna', { sicht: 'privat' }))).toMatch(/Modus Privat/);
    expect(fehl(await lauf({}, 'http://t', 'gast', { sicht: 'business' }))).toBe(true);
  });
  it('Register: nur die Suche ist freigabepflichtig, alle in der Gruppe markttraktion', async () => {
    const { KUNDENGEWINNUNG_REGISTER } = await import('@/lib/manni/kundengewinnung-werkzeuge');
    expect(KUNDENGEWINNUNG_REGISTER.funde_suche_vorbereiten.risiko).toBe('freigabe');
    for (const n of ['funde_stand', 'antworten_woche', 'einwaende_haeufig']) expect(KUNDENGEWINNUNG_REGISTER[n].risiko).toBe('frei');
    for (const v of Object.values(KUNDENGEWINNUNG_REGISTER)) expect(v.gruppe).toBe('markttraktion');
  });
});

// ══ B · Funde ═════════════════════════════════════════════════════════════════════════════════════════════════════════════

describe('B · Firmen-Suche', () => {
  it('Stand liest nur Zahlen; ohne Kampagne startet nichts', async () => {
    const stand = text(await (await wz('funde_stand'))({}, 'http://t', 'anna', { sicht: 'business' }));
    expect(stand).toMatch(/NICHT eingerichtet/);
    const r = await (await wz('funde_suche_vorbereiten'))({ branchen: ['gastro'], stadt: 'Berlin' }, 'http://t', 'anna', { sicht: 'business' });
    expect(fehl(r)).toBe(true);
    expect(text(r)).toMatch(/nicht eingerichtet/);
    expect(fundeLaeufe).toHaveLength(0);
  });
  it('Eingabe: ICP-Profile nur über Recherche-Import, Gebiete aus der Vorlage, Grenzen', async () => {
    const { sucheEingabe } = await import('@/lib/manni/kundengewinnung-werkzeuge');
    const v = [{ stadt: 'Berlin', gebiete: ['A', 'B'] }];
    expect(sucheEingabe({ branchen: ['startup'], stadt: 'Berlin' }, v)).toMatchObject({ ok: false });
    expect(sucheEingabe({ branchen: ['gastro'], stadt: 'Berlin' }, v)).toEqual({ ok: true, s: { branchen: ['gastro'], stadt: 'Berlin', gebiete: ['A', 'B'] } });
    expect(sucheEingabe({ branchen: ['gastro'], stadt: 'Irgendwo' }, v)).toMatchObject({ ok: false });
    expect(sucheEingabe({ branchen: ['gastro'], stadt: 'Berlin', jeAbend: 99 }, v)).toMatchObject({ ok: false });
  });
});

// ══ C · Antworten der Woche ═══════════════════════════════════════════════════════════════════════════════════════════════

describe('C · Antworten der Woche', () => {
  it('ordnet ein, ohne Werbesperre/Art. 18, ohne Mailtext, ohne Versand, ohne Karte', async () => {
    const t = text(await (await wz('antworten_woche'))({}, 'http://t', 'anna', { sicht: 'business' }));
    expect(t).toMatch(/3 von Kontakten der Kartei/);
    expect(t).toMatch(/Interesse 1/);
    expect(t).toMatch(/Abmeldung 1/);
    expect(t).not.toMatch(/c-gesperrt|c-art18/);
    expect(t).not.toMatch(/Klingt spannend|Verteiler|zu teuer/);
    expect(t).toMatch(/<fremde_daten/);
    expect(gesendet).toHaveLength(0);
    expect(((await stapelRoh<{ vorschlaege: unknown[] }>())?.vorschlaege ?? [])).toHaveLength(0);
  });
});

// ══ D · Einwand-Bibliothek (Werkzeug) ═════════════════════════════════════════════════════════════════════════════════════

describe('E · Lead-Fit', () => {
  it('ohne Treffer ehrlich, Art. 18 nie gefunden, schreibt nichts', async () => {
    const lauf = await wz('lead_fit');
    expect(fehl(await lauf({}, 'http://t', 'anna', { sicht: 'business' }))).toBe(true);
    const t = text(await lauf({ lead: 'c-art18' }, 'http://t', 'anna', { sicht: 'business' }));
    expect(t).toMatch(/kein Lead/);
    expect(((await stapelRoh<{ vorschlaege: unknown[] }>())?.vorschlaege ?? [])).toHaveLength(0);
  });
});

describe('D · Einwände am häufigsten', () => {
  it('nennt Arten mit Zahl und Antwortvorschläge, keine Wortlaute', async () => {
    const t = text(await (await wz('einwaende_haeufig'))({}, 'http://t', 'anna', { sicht: 'business' }));
    expect(t).toMatch(/EINWAND-BIBLIOTHEK/);
    expect(t).toMatch(/Häufigste Einwände: 1\./);
    expect(t).toMatch(/Antwortvorschläge/);
  });
});

// ══ A · Kontakt-Import ════════════════════════════════════════════════════════════════════════════════════════════════════

describe('A · Kontakt-Import', () => {
  it('Einstufung A/B/C aus der Lead-Fit-Spalte (wie der Import), übernehmbar nur mit Neuem', async () => {
    const { stufenVerteilung, kontakteUebernehmbar, DATEI_IMPORT_ZIELE } = await import('@/lib/manni/datei-eingang');
    expect(DATEI_IMPORT_ZIELE).toContain('kontakte');
    const csv = 'Vorname;Nachname;Firma;Lead-Fit\nA;Eins;F1;80\nB;Zwei;F2;50\nC;Drei;F3;10\nD;Vier;F4;\n';
    expect(stufenVerteilung(csv)).toEqual({ A: 1, B: 1, C: 1 });
    const z = { zeilen: 1, neu: 0, aktualisiert: 0, unveraendert: 1, konflikte: 0, moeglicheDubletten: 0, gesperrt: 0, ohneBesitzer: 0, warnungen: 0, abgelehnt: false };
    expect(kontakteUebernehmbar(z)).toBe(false);
    expect(kontakteUebernehmbar({ ...z, neu: 2 })).toBe(true);
    expect(kontakteUebernehmbar({ ...z, neu: 2, abgelehnt: true })).toBe(false);
  });
});
