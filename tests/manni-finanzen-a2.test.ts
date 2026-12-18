// ─── Vision Control A2 „Finanzen Business“ (18.12.) ──────────────────────────────────────────────────────────────────────────────────────
// finanzen_lage: Summen vom Code, kein Text Dritter, Privat-Sicht gesperrt · Forderungs-Lauf / Rechnungs-Lauf: Geld nur als Karte, „erledigt“ prüft den
// Bestand, Antworten ohne Kunden · Monatsabschluss: Checkliste, „Monatszahlen“ erst bei vorliegendem Abschluss · Kern: Art nur im Business ·
// Werkzeug-Verdrahtung. Eigener Datenordner, erfundene Werte, kein Netz, kein Modell.
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-finanzen-a2-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-finanzen-a2', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

// Rechnungen und Karten kommen aus einem Schalter — echte Rechen-Funktionen bleiben.
const welt = vi.hoisted(() => ({
  rechnungen: [] as Record<string, unknown>[],
  namen: {} as Record<string, string>,
  lesbar: true as boolean | 403,
  karten: [] as { aktion: string; felder: Record<string, unknown>; fremd: boolean }[],
  abschlussFehlt: [] as { firma: string; monat: string }[],
}));
vi.mock('@/lib/manni/finanz-lage', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/manni/finanz-lage')>();
  return {
    ...echt,
    businessRechnungen: async () => welt.lesbar === true ? { ok: true, rechnungen: welt.rechnungen, namen: welt.namen } : welt.lesbar === 403 ? { ok: false, status: 403, fehler: 'nicht freigegeben' } : { ok: false, status: 503, fehler: 'nicht lesbar' },
    geldKarte: async (aktion: string, felder: Record<string, unknown>, _p: string, o: { fremdGelesen?: boolean } = {}) => {
      welt.karten.push({ aktion, felder, fremd: !!o.fremdGelesen });
      return { ok: true, vorschlagId: `v-karte-${welt.karten.length}` };
    },
  };
});
vi.mock('@/lib/business/fuer-chef', () => ({ sichtenFuerChef: async () => ({ abschlussFehlt: welt.abschlussFehlt }) }));
vi.mock('@/lib/finanzen/chef/lauf', () => ({ ladeFinanzbild: async () => { throw new Error('im Test nicht gerechnet'); } }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

import { finanzenLageText, monatsStand, type FinanzLageBild } from '@/lib/manni/finanz-lage';
import { FORDERUNGS_LAUF, flPostenAus } from '@/lib/ablauf/arten/forderungs-lauf';
import { RECHNUNGS_LAUF, rlPostenAus } from '@/lib/ablauf/arten/rechnungs-lauf';
import { MONATSABSCHLUSS, MA_SCHRITTE, maZusatz, vormonat } from '@/lib/ablauf/arten/monatsabschluss';
import { ABLAUF_ARTEN } from '@/lib/ablauf/arten';
import type { Ablauf, AblaufKontext } from '@/lib/ablauf/typen';

const HEUTE = '2026-12-18';
/** Ein laufender Ablauf am ersten Schritt (ohne Kern — nur für `weiter`). */
function schrittAnlegen(art: string, daten: Record<string, unknown>, ids?: string[]): Ablauf {
  const posten = (daten as { posten?: unknown[] }).posten ?? [];
  const schritte = (ids ?? [...posten.map((_, i) => `s${i + 1}`), 'abschluss']).map((id, i) => ({ id, titel: id, zustand: (i === 0 ? 'laeuft' : 'offen') as Ablauf['schritte'][number]['zustand'] }));
  return { id: 'ab-test-0001', art, bereich: 'business', person: 'anna', titel: art, zustand: 'laeuft', schritte, stelle: 0, daten, start: HEUTE, geaendert: HEUTE } as Ablauf;
}
const eur = (n: number) => `${n.toFixed(2)} €`;
const NAME = 'MARKE-KUNDE-GMBH';
const TITEL = 'MARKE-TITEL-DRITTER';
const re = (id: string, x: Record<string, unknown>) => ({ id, kunde: NAME, titel: TITEL, betrag: 1000, status: 'gestellt', faellig: '2026-12-01', ...x });

beforeEach(() => { welt.rechnungen = []; welt.namen = {}; welt.lesbar = true; welt.karten = []; welt.abschlussFehlt = []; });
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('finanzen_lage — rein', () => {
  const liste = [
    re('r-1', { betrag: 100.105, faellig: '2026-11-01', datum: '2026-10-15' }),           // überfällig 47 Tage
    re('r-2', { betrag: 200, faellig: '2026-12-25', datum: '2026-12-02' }),                 // gestellt im Monat, fällig in 7 Tagen
    re('r-3', { status: 'bezahlt', betrag: 300, datum: '2026-11-20', bezahltAm: '2026-12-05' }),
    re('r-4', { status: 'geplant', betrag: 50, faellig: undefined }),
    re('r-5', { status: 'storniert', betrag: 999, datum: '2026-12-03' }),
    re('r-6', { art: 'storno', betrag: -999, datum: '2026-12-03', status: 'gestellt' }),
  ];
  it('Monatsstand: Summen auf den Cent, Storno zählt nie', () => {
    const m = monatsStand(liste as never, HEUTE);
    expect(m.monat).toBe('2026-12');
    expect(m.offen).toEqual({ anzahl: 2, summe: 300.11 });
    expect(m.ueberfaellig).toEqual({ anzahl: 1, summe: 100.11, aeltesteTage: 47 });
    expect(m.faellig14).toEqual({ anzahl: 1, summe: 200 });
    expect(m.gestellt).toEqual({ anzahl: 1, summe: 200 });
    expect(m.eingegangen).toEqual({ anzahl: 1, summe: 300 });
    expect(m.entwuerfe).toEqual({ anzahl: 1, summe: 50 });
  });
  it('Text trägt keine Kunden, Titel oder Empfänger — nur Zahlen und eigene Angaben', () => {
    const bild: FinanzLageBild = {
      stichtag: HEUTE, kasse: { betrag: 12345.678, quelle: 'konten', konten: 2, stand: '2026-12-10', alter_tage: 8 }, runway: '9 Monate',
      ziel: { jahr: 2026, umsatz: 100000 }, istUmsatz: 40000,
      liquiditaet: { start: 12345.68, tiefpunkt: 2000, tiefpunkt_woche: 'KW 3', engpass_woche: null, eingaenge: 5000, ausgaenge: 8000, davon_unsicher: 1000 },
      zahlungen: { anzahl: 1, summe: 80, bald: [{ betrag: 80, faellig: '2026-12-20', ueberfaellig: false }] },
      steuern: [{ titel: 'USt-Voranmeldung', datum: '2027-01-10' }], daten: [],
    };
    const t = finanzenLageText(bild, monatsStand(liste as never, HEUTE), ['Gesellschaft A 2026-11']);
    expect(t).not.toContain(NAME);
    expect(t).not.toContain(TITEL);
    expect(t).toContain('12.345,68');
    expect(t).toContain('davon 1 überfällig');
    expect(t).toContain('Monatsabschluss Vormonat fehlt');
    expect(t).toMatch(/nichts selbst rechnen/);
    expect(finanzenLageText(bild, null, null)).toMatch(/Lücke/);
  });
  it('Privat-Sicht: finanzen_lage lehnt ab, ohne zu lesen', async () => {
    const { finanzenLage } = await vi.importActual<typeof import('@/lib/manni/finanz-lage')>('@/lib/manni/finanz-lage');
    const r = await finanzenLage({}, '', 'anna', { sicht: 'privat' });
    expect(typeof r === 'string' ? '' : r.klasse).toBe('sperre');
  });
});

const kontext = (x: Partial<AblaufKontext> = {}): AblaufKontext => ({ person: 'anna', haushalt: 'haus', heute: HEUTE, jetzt: `${HEUTE}T10:00:00.000Z`, ...x });

describe('Forderungs-Lauf', () => {
  it('friert nur überfällige ein — älteste zuerst, nur Kennungen und Zahlen', async () => {
    welt.rechnungen = [re('r-a', { faellig: '2026-12-10' }), re('r-b', { faellig: '2026-11-01', mahnungen: [{ stufe: 1 }] }), re('r-c', { faellig: '2027-01-01' }), re('r-d', { status: 'geplant' })];
    const s = await FORDERUNGS_LAUF.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: HEUTE, jetzt: '', eingabe: {} });
    if (!s.ok) throw new Error(s.fehler);
    expect((s.daten as { posten: unknown }).posten).toEqual([{ id: 'r-b', stufe: 1, tage: 47 }, { id: 'r-a', stufe: 0, tage: 8 }]);
    expect(s.schritte.map(x => x.ziel)).toEqual([{ seite: 'rechnung', kennung: 'r-b' }, { seite: 'rechnung', kennung: 'r-a' }, undefined]);
    expect(JSON.stringify(s)).not.toContain(NAME);
  });
  it('ohne Überfällige startet nichts (409)', async () => {
    welt.rechnungen = [re('r-c', { faellig: '2027-01-01' })];
    const s = await FORDERUNGS_LAUF.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: HEUTE, jetzt: '', eingabe: {} });
    expect(s.ok ? 0 : s.status).toBe(409);
  });
  it('mahnen → nur Karte (wartet_ja); erledigt erst, wenn die Mahnstufe im Bestand steht', async () => {
    welt.rechnungen = [re('r-b', { faellig: '2026-11-01' })];
    const a = schrittAnlegen('forderungs-lauf', { start: HEUTE, posten: [{ id: 'r-b', stufe: 0, tage: 47 }] });
    const z = await FORDERUNGS_LAUF.weiter(a, { aktion: 'mahnen' }, kontext({ fremdGelesen: true }));
    if (!z.ok) throw new Error(z.fehler);
    expect(z.schritt).toBe('wartet_ja');
    expect(z.vorschlagId).toBe('v-karte-1');
    expect(welt.karten).toEqual([{ aktion: 'rechnung_mahnen', felder: { id: 'r-b' }, fremd: true }]);
    expect(z.meldung).toMatch(/NICHT AUSGEFÜHRT/);
    expect(z.meldung).not.toContain(NAME);
    const wartend: Ablauf = { ...a, schritte: a.schritte.map((s, i) => i === 0 ? { ...s, zustand: 'wartet_ja', vorschlagId: 'v-karte-1' } : s) };
    const noch = await FORDERUNGS_LAUF.weiter(wartend, { aktion: 'erledigt' }, kontext());
    expect(noch.ok ? 0 : noch.status).toBe(409);
    const doppelt = await FORDERUNGS_LAUF.weiter(wartend, { aktion: 'mahnen' }, kontext());
    expect(doppelt.ok ? 0 : doppelt.status).toBe(409);
    welt.rechnungen = [re('r-b', { faellig: '2026-11-01', mahnungen: [{ stufe: 1 }] })];
    const fertig = await FORDERUNGS_LAUF.weiter(wartend, { aktion: 'erledigt' }, kontext());
    expect(fertig.ok && fertig.schritt).toBe('fertig');
  });
  it('bezahlt → Karte rechnung_bezahlt; Datum in der Zukunft abgelehnt; Gegenprobe der Kennung', async () => {
    welt.rechnungen = [re('r-b', { faellig: '2026-11-01' })];
    const a = schrittAnlegen('forderungs-lauf', { start: HEUTE, posten: [{ id: 'r-b', stufe: 0, tage: 47 }] });
    const falsch = await FORDERUNGS_LAUF.weiter(a, { aktion: 'bezahlt', rechnung: 'r-x' }, kontext());
    expect(falsch.ok ? 0 : falsch.status).toBe(409);
    const zukunft = await FORDERUNGS_LAUF.weiter(a, { aktion: 'bezahlt', am: '2027-01-01' }, kontext());
    expect(zukunft.ok ? 0 : zukunft.status).toBe(400);
    const z = await FORDERUNGS_LAUF.weiter(a, { aktion: 'bezahlt', am: '2026-12-17', rechnung: 'r-b' }, kontext());
    expect(z.ok && z.schritt).toBe('wartet_ja');
    expect(welt.karten.at(-1)).toEqual({ aktion: 'rechnung_bezahlt', felder: { id: 'r-b', am: '2026-12-17' }, fremd: false });
  });
  it('abschliessen zählt nach — ohne Namen', async () => {
    welt.rechnungen = [re('r-a', { status: 'bezahlt' }), re('r-b', { faellig: '2026-11-01', mahnungen: [{ stufe: 2 }] })];
    const a = schrittAnlegen('forderungs-lauf', { start: HEUTE, posten: [{ id: 'r-a', stufe: 0, tage: 3 }, { id: 'r-b', stufe: 1, tage: 47 }] });
    const z = await FORDERUNGS_LAUF.weiter(a, { aktion: 'abschliessen' }, kontext());
    expect(z.ok && z.meldung).toMatch(/1 inzwischen bezahlt, 1 mit neuer Mahnstufe, 1 weiter offen/);
  });
  it('flPostenAus: höchstens 30', () => {
    const viele = Array.from({ length: 40 }, (_, i) => re(`r-${i}`, { faellig: '2026-11-01' }));
    expect(flPostenAus(viele as never, HEUTE, () => 5, () => 0)).toHaveLength(30);
  });
});

describe('Rechnungs-Lauf', () => {
  it('Entwürfe — stellen nur als Karte, erledigt prüft den Status', async () => {
    expect(rlPostenAus([{ id: 'b', status: 'geplant', faellig: '2026-12-30' }, { id: 'a', status: 'geplant', faellig: '2026-12-20' }, { id: 'c', status: 'gestellt' }, { id: 'd', status: 'geplant', art: 'storno' }])).toEqual(['a', 'b']);
    welt.rechnungen = [re('e-1', { status: 'geplant' })];
    const a = schrittAnlegen('rechnungs-lauf', { start: HEUTE, posten: ['e-1'] });
    const z = await RECHNUNGS_LAUF.weiter(a, { aktion: 'stellen' }, kontext());
    expect(z.ok && z.schritt).toBe('wartet_ja');
    expect(welt.karten).toEqual([{ aktion: 'rechnung_stellen', felder: { id: 'e-1' }, fremd: false }]);
    const noch = await RECHNUNGS_LAUF.weiter(a, { aktion: 'erledigt' }, kontext());
    expect(noch.ok ? 0 : noch.status).toBe(409);
    welt.rechnungen = [re('e-1', { status: 'gestellt', nummer: 'X-1' })];
    const fertig = await RECHNUNGS_LAUF.weiter(a, { aktion: 'erledigt' }, kontext());
    expect(fertig.ok && fertig.schritt).toBe('fertig');
  });
  it('Rechte fehlen → kein Start (403)', async () => {
    welt.lesbar = 403;
    const s = await RECHNUNGS_LAUF.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: HEUTE, jetzt: '', eingabe: {} });
    expect(s.ok ? 0 : s.status).toBe(403);
  });
});

describe('Monatsabschluss', () => {
  it('Vormonat und Zusatz gerechnet', () => {
    expect(vormonat('2027-01-05')).toBe('2026-12');
    expect(vormonat(HEUTE)).toBe('2026-11');
    expect(maZusatz('entwuerfe', { entwuerfe: { anzahl: 2, summe: 30 } }, eur)).toBe('2 Entwürfe (30.00 €)');
    expect(maZusatz('zahlen', { fehlt: [] }, eur)).toBe('vollständig');
    expect(maZusatz('kontostaende', {}, eur)).toBe('Stand unbekannt');
  });
  it('Start: sechs Punkte + Abschluss, je Punkt eine Seite; „Monatszahlen“ erst mit Abschluss', async () => {
    welt.rechnungen = [re('e-1', { status: 'geplant', betrag: 10 })];
    const s = await MONATSABSCHLUSS.schritteFuer({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: HEUTE, jetzt: '', eingabe: {} });
    if (!s.ok) throw new Error(s.fehler);
    expect(s.titel).toBe('Monatsabschluss 2026-11');
    expect(s.schritte).toHaveLength(MA_SCHRITTE.length + 1);
    expect(s.schritte.slice(0, -1).every(x => x.ziel?.seite && !x.ziel.kennung)).toBe(true);
    const a = schrittAnlegen('monatsabschluss', s.daten, s.schritte.map(x => x.id));
    const am = { ...a, stelle: 5 };
    welt.abschlussFehlt = [{ firma: 'ug', monat: '2026-11' }];
    const nein = await MONATSABSCHLUSS.weiter(am, { aktion: 'erledigt' }, kontext());
    expect(nein.ok ? 0 : nein.status).toBe(409);
    welt.abschlussFehlt = [];
    const ja = await MONATSABSCHLUSS.weiter(am, { aktion: 'erledigt' }, kontext());
    expect(ja.ok && ja.schritt).toBe('fertig');
  });
});

describe('Verdrahtung', () => {
  it('drei Arten im Katalog, alle Business, Kennungen fest', () => {
    const f = ABLAUF_ARTEN.filter(a => ['forderungs-lauf', 'rechnungs-lauf', 'monatsabschluss'].includes(a.art));
    expect(f.map(a => a.bereich)).toEqual(['business', 'business', 'business']);
  });
  it('Werkzeug-Wahl: Finanzfragen bekommen finanzen_lage, „Forderungs-Lauf“ die Ablauf-Werkzeuge', async () => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    const verfuegbar = new Set(Object.keys(EINORDNUNG));
    expect(manniWerkzeugWahl({ text: 'Wie ist die Liquidität?', verfuegbar, modus: 'business' }).namen).toContain('finanzen_lage');
    expect(manniWerkzeugWahl({ text: 'Lass uns den Forderungs-Lauf machen', verfuegbar, modus: 'business' }).namen).toContain('ablauf_starten');
    expect(manniWerkzeugWahl({ text: 'Wie ist die Liquidität?', verfuegbar, modus: 'privat' }).namen).not.toContain('finanzen_lage');
    expect(EINORDNUNG.finanzen_lage?.rechte).toBe('lesen');
  });
  it('ablauf_weiter-Schema kennt die Finanz-Aktionen', async () => {
    const { ABLAUF_WERKZEUG_DEFS } = await import('@/lib/manni/ablauf-werkzeuge');
    const d = ABLAUF_WERKZEUG_DEFS.find(x => x.name === 'ablauf_weiter') as unknown as { input_schema: { properties: { aktion: { enum: string[] }; rechnung: unknown; am: unknown } } };
    expect(d.input_schema.properties.aktion.enum).toEqual(expect.arrayContaining(['mahnen', 'bezahlt', 'stellen', 'erledigt', 'ergebnis']));
    expect(d.input_schema.properties.rechnung).toBeTruthy();
  });
});

