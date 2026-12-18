// ─── Manni — „Stell die Rechnung für Mandat X / Angebot Y“ · „Mahne Rechnung Z“ per Satz (18.12.; lib/manni/geld-satz.ts, aktion_vorbereiten) ─────────
// Geprüft:
//   · Name/Nummer → Kennung nur aus den Listen der Person; mehrdeutig/unbekannt → Rückfrage, keine Karte. Beträge kommen aus dem Bestand, nie aus der Eingabe.
//   · Stellen ohne Entwurf → Karte „Rechnungsentwurf“ (intern, mit `quelle` — vorher entstand ein LEERER Entwurf); nach dem Ja liegt die Karte
//     „Rechnung stellen“ (Klasse geld, mit Stand, Betrag, Empfänger) bereit. Gestellt wird erst mit eigenem Klick.
//   · Mahnung: nächste Stufe, nur gestellt + überfällig; Karte mit Betrag/Empfänger und Stand.
//   · Geld/Außen nie über Kanal oder Dienstweg, nie per Wort; ohne festgehaltenen Stand 409; geänderter Datensatz 409.
//   · Sicht Privat bekommt nichts; fremder Haushalt nichts; Konto „nur Business“ sieht keine Rechnung einer Privat-Einheit.
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid), kein Netz, kein Modell.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-rechnung-satz-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-rechnung-satz';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

import { geldAufloesen, mahnstufeFuer, rechnungFinden, mandatFinden, entwuerfeZu, GELD_NUR_BUSINESS, type GeldLesen, type RechnungZeile, type MandatZeile, type AngebotZeile } from '@/lib/manni/geld-satz';
import { AKTION, aktionPruefen } from '@/lib/manni/aktionen';
import { meldungVon } from '@/lib/werkzeuge/vertrag';
import { localDay } from '@/lib/zeit';
import { tagPlus } from '@/lib/kalender/zeit';

const HEUTE = '2026-12-18';
const R = (id: string, x: Partial<RechnungZeile> = {}): RechnungZeile => ({ id, kunde: 'Probe Werke', titel: 'Leistung', betrag: 1190, status: 'gestellt', faellig: '2026-11-01', nummer: `BSP-R-2026-${id.slice(-4)}`, ...x });
const M = (id: string, x: Partial<MandatZeile> = {}): MandatZeile => ({ id, titel: 'Begleitung', kunde: 'Probe Werke', status: 'aktiv', honorar: { betrag: 1000, basis: 'monat', netto: true }, ...x });
const lesenAus = (r: RechnungZeile[], m: MandatZeile[] = [], a: AngebotZeile[] = []): GeldLesen => ({
  rechnungen: async () => ({ ok: true, liste: r }), mandate: async () => ({ ok: true, liste: m }), angebote: async () => ({ ok: true, liste: a }),
});

describe('Mahnstufe und Finden (rein)', () => {
  it('immer die nächste Stufe; nur gestellt und überfällig; Stufen nie überspringen', () => {
    expect(mahnstufeFuer(R('r-0001'), HEUTE)).toMatchObject({ ok: true, stufe: 1, bisher: 0, tage: 47 });
    expect(mahnstufeFuer(R('r-0001', { mahnungen: [{ stufe: 1 }] }), HEUTE)).toMatchObject({ ok: true, stufe: 2, bisher: 1 });
    expect(mahnstufeFuer(R('r-0001', { mahnungen: [{ stufe: 1 }] }), HEUTE, '3')).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(mahnstufeFuer(R('r-0001', { mahnungen: [{ stufe: 1 }, { stufe: 2 }, { stufe: 3 }] }), HEUTE)).toMatchObject({ ok: false });
    expect(mahnstufeFuer(R('r-0001', { faellig: '2027-01-10' }), HEUTE)).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(mahnstufeFuer(R('r-0001', { faellig: HEUTE }), HEUTE)).toMatchObject({ ok: false }); // am Fälligkeitstag noch nicht überfällig
    expect(mahnstufeFuer(R('r-0001', { status: 'bezahlt' }), HEUTE)).toMatchObject({ ok: false, fehler: expect.stringContaining('schon bezahlt') });
    expect(mahnstufeFuer(R('r-0001', { status: 'geplant' }), HEUTE)).toMatchObject({ ok: false });
    expect(mahnstufeFuer(R('r-0001', { status: 'storniert' }), HEUTE)).toMatchObject({ ok: false });
  });
  it('Rechnung nach Kennung, Nummer oder Kunde; mehrdeutig → Rückfrage mit Treffern; Mandat: das aktive gewinnt', () => {
    const l = [R('r-0001'), R('r-0002', { kunde: 'Andere Firma' }), R('r-0003')];
    expect(rechnungFinden(l, 'r-0002')).toMatchObject({ ok: true, e: { id: 'r-0002' } });
    expect(rechnungFinden(l, 'bsp-r-2026-0003')).toMatchObject({ ok: true, e: { id: 'r-0003' } });
    expect(rechnungFinden(l, 'Andere')).toMatchObject({ ok: true, e: { id: 'r-0002' } });
    const mehr = rechnungFinden(l, 'Probe');
    expect(mehr).toMatchObject({ ok: false, klasse: 'eingabe' });
    if (!mehr.ok) { expect(mehr.fehler).toContain('[r-0001]'); expect(mehr.fehler).toContain('[r-0003]'); }
    expect(rechnungFinden(l, 'gibt es nicht')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(rechnungFinden(l, '')).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(mandatFinden([M('m-alt', { status: 'beendet' }), M('m-neu')], 'Probe Werke')).toMatchObject({ ok: true, e: { id: 'm-neu' } });
    expect(entwuerfeZu([R('r-e1', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-11-01' }), R('r-e2', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-12-01' }), R('r-g', { mandatId: 'm-1' })], { mandatId: 'm-1', monat: '2026-12' }).map(r => r.id)).toEqual(['r-e2']);
  });
});

describe('Auflösen (rein, Listen als Attrappe)', () => {
  it('„Mahne Rechnung <Nummer>“: Kennung und nächste Stufe aus dem Bestand, Zusatz für die Karte', async () => {
    const a = await geldAufloesen('rechnung_mahnen', { id: 'BSP-R-2026-0001' }, lesenAus([R('r-0001', { mahnungen: [{ stufe: 1 }] })]), HEUTE);
    expect(a).toMatchObject({ ok: true, aktion: 'rechnung_mahnen', felder: { id: 'r-0001', stufe: '2' } });
    if (a.ok) { expect(a.zusatz).toContain('47 Tage überfällig'); expect(a.zusatz).toContain('bisher Mahnstufe 1'); expect(aktionPruefen(a.aktion, a.felder).ok).toBe(true); }
    expect(await geldAufloesen('rechnung_mahnen', { id: 'r-0001' }, lesenAus([R('r-0001', { faellig: '2027-02-01' })]), HEUTE)).toMatchObject({ ok: false, klasse: 'konflikt' });
  });
  it('„Stell die Rechnung für Mandat X“: Entwurf da → stellen; kein Entwurf → erst Entwurf mit stellen=true', async () => {
    const mandate = [M('m-1')];
    const da = await geldAufloesen('rechnung_stellen', { mandatId: 'Probe Werke', monat: '2026-12' }, lesenAus([R('r-e2', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-12-01', nummer: undefined })], mandate), HEUTE);
    expect(da).toMatchObject({ ok: true, aktion: 'rechnung_stellen', felder: { id: 'r-e2' } });
    const fehlt = await geldAufloesen('rechnung_stellen', { mandatId: 'Probe Werke', monat: '2026-12' }, lesenAus([], mandate), HEUTE);
    expect(fehlt).toMatchObject({ ok: true, aktion: 'rechnung_entwurf', felder: { mandatId: 'm-1', monat: '2026-12', stellen: true } });
    if (fehlt.ok) {
      expect(fehlt.zusatz).toContain('1.000,00'); // Honorar aus dem Mandat, nicht aus der Eingabe
      expect(fehlt.hinweis).toMatch(/zuerst der Rechnungsentwurf/);
      const p = aktionPruefen(fehlt.aktion, fehlt.felder);
      expect(p.ok).toBe(true);
      // Die Anfrage trägt die Quelle (vorher fehlte sie → leerer freier Entwurf) und NIE das Feld `stellen`.
      if (p.ok) expect(p.def.anfrage(p.felder, 'mk-1')).toEqual({ aktion: 'neu', anfrageId: 'mk-1', quelle: 'mandat', mandatId: 'm-1', monat: '2026-12' });
    }
    // Schon gestellt → nicht noch einmal.
    expect(await geldAufloesen('rechnung_stellen', { id: 'r-0001' }, lesenAus([R('r-0001')], mandate), HEUTE)).toMatchObject({ ok: false, klasse: 'konflikt' });
    // Mehrere Entwürfe ohne Monat → Rückfrage.
    const zwei = [R('r-e1', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-11-01' }), R('r-e2', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-12-01' })];
    expect(await geldAufloesen('rechnung_stellen', { mandatId: 'm-1' }, lesenAus(zwei, mandate), HEUTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
  });
  it('Rechnung aus einem Angebot nur, wenn es angenommen ist; ohne Bezug Rückfrage statt leerem Entwurf', async () => {
    const angebote: AngebotZeile[] = [{ id: 'ang-1', nummer: 'BSP-A-2026-0001', titel: 'Diagnose', status: 'gestellt', empfaenger: { firma: 'Probe Werke' } }, { id: 'ang-2', nummer: 'BSP-A-2026-0002', titel: 'Begleitung', status: 'angenommen', empfaenger: { firma: 'Probe Werke' } }];
    expect(await geldAufloesen('rechnung_entwurf', { angebotId: 'BSP-A-2026-0001' }, lesenAus([], [], angebote), HEUTE)).toMatchObject({ ok: false, klasse: 'konflikt', fehler: expect.stringContaining('angenommen') });
    const ok = await geldAufloesen('rechnung_entwurf', { angebotId: 'BSP-A-2026-0002' }, lesenAus([], [], angebote), HEUTE);
    expect(ok).toMatchObject({ ok: true, aktion: 'rechnung_entwurf', felder: { angebotId: 'ang-2' } });
    if (ok.ok) { const p = aktionPruefen(ok.aktion, ok.felder); if (p.ok) expect(p.def.anfrage(p.felder, 'mk-2')).toMatchObject({ quelle: 'angebot', angebotId: 'ang-2' }); }
    expect(await geldAufloesen('rechnung_entwurf', {}, lesenAus([]), HEUTE)).toMatchObject({ ok: false, klasse: 'eingabe', fehler: expect.stringContaining('Wofür') });
    expect(await geldAufloesen('rechnung_entwurf', { mandatId: 'm-1', monat: '12/2026' }, lesenAus([], [M('m-1')]), HEUTE)).toMatchObject({ ok: false, klasse: 'eingabe' });
    // Den Entwurf gibt es schon → nichts doppelt; mit stellen=true gleich das Stellen.
    const da = [R('r-e2', { status: 'geplant', mandatId: 'm-1', leistungVon: '2026-12-01' })];
    expect(await geldAufloesen('rechnung_entwurf', { mandatId: 'm-1', monat: '2026-12' }, lesenAus(da, [M('m-1')]), HEUTE)).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(await geldAufloesen('rechnung_entwurf', { mandatId: 'm-1', monat: '2026-12', stellen: true }, lesenAus(da, [M('m-1')]), HEUTE)).toMatchObject({ ok: true, aktion: 'rechnung_stellen', felder: { id: 'r-e2' } });
  });
  it('nicht lesbar (kein Zugang) → keine Karte; andere Aktionen bleiben unberührt', async () => {
    const zu: GeldLesen = { rechnungen: async () => ({ ok: false, fehler: 'Nicht lesbar (403)' }), mandate: async () => ({ ok: false, fehler: 'x' }), angebote: async () => ({ ok: false, fehler: 'x' }) };
    expect(await geldAufloesen('rechnung_mahnen', { id: 'r-1' }, zu, HEUTE)).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await geldAufloesen('ziel_anlegen', { horizont: 'jahr', titel: 'Z' }, zu, HEUTE)).toMatchObject({ ok: true, aktion: 'ziel_anlegen', felder: { titel: 'Z' } });
  });
  it('Katalog: Mahnung bleibt „aussen“ mit Stand, Stellen „geld“ mit Stand, Entwurf intern', () => {
    expect(AKTION.get('rechnung_mahnen')).toMatchObject({ wirkung: 'aussen', stand: { liste: 'rechnungen', feld: 'fassung' } });
    expect(AKTION.get('rechnung_stellen')).toMatchObject({ wirkung: 'geld', stand: { liste: 'rechnungen', feld: 'fassung' } });
    expect(AKTION.get('rechnung_entwurf')!.wirkung).toBe('intern');
    // In die Anfrage ans Stellen geht nur die Kennung — nie Mandat, Monat, Angebot aus der Eingabe.
    expect(AKTION.get('rechnung_stellen')!.anfrage({ id: 'r-1', mandatId: 'm-1', monat: '2026-12' }, 'mk-3', 'st')).toEqual({ aktion: 'stellen', id: 'r-1', anfrageId: 'mk-3', stand: 'st' });
  });
});

describe('Server: Satz → Karte → Ja über die Route', () => {
  const HAUS = 'haus-rs';
  const J = '2026-10-01T10:00:00.000Z';
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
    ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
  const tagVor = (n: number) => tagPlus(localDay(), -n); // relativ zu heute (Berliner Tag) — feste Daten kippen sonst
  let db: typeof import('@/lib/store/local-db');
  let A: typeof import('@/lib/manni/aktion-werkzeug');
  type Karte = import('@/lib/manni/stapel').Vorschlag;
  const vorbereiten = (eingabe: Record<string, unknown>, person?: string, kontext?: Record<string, unknown>) =>
    (A.AKTION_WERKZEUGE[A.AKTION_WERKZEUG].lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<import('@/lib/werkzeuge/vertrag').WerkzeugRueckgabe>)(eingabe, 'http://test', person, kontext);
  const offene = async () => ((await stapelRoh<{ vorschlaege: Karte[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');
  const plan = async () => (await db.loadJson<{ rechnungen: Record<string, unknown>[] }>('finanzplan'))?.rechnungen ?? [];

  beforeAll(async () => {
    db = await import('@/lib/store/local-db');
    await db.saveJson('konten', { konten: [
      konto('k1', 'inh', 'inhaber'), konto('k2', 'partner', 'mitglied', { finanzRecht: 'business' }), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' }),
    ], einladungen: [] });
    await db.saveJson('kontakte', { kontakte: [{ id: 'c-erika1', vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid', firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' }] });
    await db.saveJson('tasks', { tasks: [], projects: [] });
    await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' }] });
    const { leererBestand } = await import('@/lib/crm/speicher');
    const mandat = (id: string, titel: string, gesellschaft: string) => ({
      id, kunde: 'Probe Werke', firmaId: 'f-probe', kontaktIds: ['c-erika1'], titel, art: 'retainer', gesellschaft, status: 'aktiv', vertragUnterschrieben: true,
      start: '2026-01-01', verlaengerung: 'offen', honorar: { betrag: 1000, basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [],
      health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], offen: [], geaendert: J,
    });
    await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }], mandate: [mandat('m-begleitung', 'Begleitung Wachstum', 'ug')] });
    await db.saveJson('finanzplan', {
      firmen: [{ id: 'ug', name: 'Beispiel Betrieb', stand: '2026-10-01', kontostand: 0 }, { id: 'kdc', name: 'Beispiel Einzel', stand: '2026-10-01', kontostand: 0 }],
      rechnungen: [
        { id: 'r-ueber1', firmaId: 'ug', mandatId: 'm-begleitung', kundeFirmaId: 'f-probe', kunde: 'Probe Werke', titel: 'Begleitung Oktober', betrag: 1190, status: 'gestellt', nummer: 'BSP-R-2026-0001', datum: tagVor(60), faellig: tagVor(40) },
        { id: 'r-frisch1', firmaId: 'ug', kundeFirmaId: 'f-probe', kunde: 'Probe Werke', titel: 'Workshop', betrag: 595, status: 'gestellt', nummer: 'BSP-R-2026-0002', datum: tagVor(2), faellig: tagPlus(localDay(), 12) },
        { id: 'r-privat1', firmaId: 'kdc', kunde: 'Privat-Kunde-Marke', titel: 'Privat', betrag: 500, status: 'gestellt', nummer: 'EU-R-2026-0001', datum: tagVor(60), faellig: tagVor(40) },
      ],
      zahlungen: [], merkposten: [],
    });
    A = await import('@/lib/manni/aktion-werkzeug');
  });
  afterAll(async () => {
    await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
    rmSync(ordner, { recursive: true, force: true });
  });

  it('Sicht Privat, fremder Haushalt, ohne Person: nichts — kein Name, keine Nummer, kein Betrag', async () => {
    const privat = meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001' } }, 'inh', { sicht: 'privat' }));
    expect(privat).toBe(GELD_NUR_BUSINESS);
    expect(privat).not.toMatch(/Probe|BSP-R|1\.190/);
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001' } }, 'fremd'))).not.toMatch(/Probe|1\.190|NICHT AUSGEFÜHRT/);
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001' } }))).toMatch(/Keine Person/);
    expect(await offene()).toHaveLength(0);
  });

  it('Konto „nur Business“ findet keine Rechnung einer Privat-Einheit', async () => {
    const r = meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'EU-R-2026-0001' } }, 'partner'));
    expect(r).toMatch(/Nicht gefunden/);
    expect(r).not.toContain('Privat-Kunde-Marke');
    expect(await offene()).toHaveLength(0);
  });

  it('„Mahne Rechnung <Nummer>“: Karte mit Betrag, Empfänger, Stufe, Stand und Link — nichts geschrieben', async () => {
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0002' } }, 'inh'))).toMatch(/noch nicht überfällig/);
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001', stufe: '2' } }, 'inh'))).toMatch(/dran ist Mahnstufe 1/);
    expect(await offene()).toHaveLength(0);
    const r = await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001' } }, 'inh');
    expect(meldungVon(r)).toMatch(/VORBEREITET, NICHT AUSGEFÜHRT/);
    const [karte] = await offene();
    expect(karte.eingabe).toMatchObject({ aktion: 'rechnung_mahnen', felder: { id: 'r-ueber1', stufe: '1' } });
    expect(typeof karte.eingabe.stand).toBe('string');
    expect(karte.nachher).toContain('1.190,00');
    expect(karte.nachher).toContain('Probe Werke');
    expect(karte.nachher).toContain('BSP-R-2026-0001');
    expect(karte.nachher).toContain('40 Tage überfällig');
    expect(karte.nachher).toContain('/os/finanzen');
    expect((await plan()).find(x => x.id === 'r-ueber1')?.mahnungen).toBeUndefined();

    // Kanal und Dienstweg geben nie frei; per Wort auch nicht; ohne Stand 409.
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.freigabeWegPruefen(karte as never, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte as never, { dienst: false, per: 'klick', stand: 's', kanal: 'whatsapp' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte as never, { dienst: true, per: 'klick', stand: 's' })).toMatchObject({ status: 403 });
    expect(S.freigabeWegPruefen(karte as never, { dienst: false, per: 'wort', stand: 's' })).toMatchObject({ status: 409 });
    expect(await A.MANNI_STAPEL_ART.freigeben(karte, 'inh', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await A.aktionAusfuehren(AKTION.get('rechnung_mahnen')!, { id: 'r-ueber1', stufe: '1' }, 'mk-ohne-stand', 'inh', true)).toMatchObject({ status: 409 });
    expect((await plan()).find(x => x.id === 'r-ueber1')?.mahnungen).toBeUndefined();

    // Datensatz ändert sich bis zum Ja → 409, nichts vermerkt (die Karte zeigte dann einen alten Stand).
    const p = await db.loadJson<{ rechnungen: Record<string, unknown>[] }>('finanzplan');
    await db.saveJson('finanzplan', { ...p, rechnungen: p!.rechnungen.map(x => (x.id === 'r-ueber1' ? { ...x, notiz: 'inzwischen geändert' } : x)) });
    expect(await A.MANNI_STAPEL_ART.freigeben(karte, 'inh', { sitzung: true })).toMatchObject({ ok: false, status: 409 });
    expect((await plan()).find(x => x.id === 'r-ueber1')?.mahnungen).toBeUndefined();
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(karte.id, 'abgelehnt', { von: 'inh' });
  });

  it('nach fremdem Text: die Geld-Karte heißt „Prüfen · …“ und nimmt kein Ja per Wort', async () => {
    await vorbereiten({ aktion: 'rechnung_mahnen', felder: { id: 'r-ueber1' } }, 'inh', { zoe: { fremdGelesen: true } });
    const karte = (await offene()).find(k => String(k.titel).startsWith('Prüfen · '))!;
    expect(karte.eingabe).toMatchObject({ fremd: true, wirkung: 'aussen' });
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.wortErlaubt(karte as never)).toBe(false);
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(karte.id, 'abgelehnt', { von: 'inh' });
  });

  it('„Stell die Rechnung für Mandat <Name>“: erst Entwurf aus dem Mandat (Betrag aus dem Bestand), danach liegt die Geld-Karte „Rechnung stellen“ bereit', async () => {
    const monat = localDay().slice(0, 7);
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_stellen', felder: { mandatId: 'Gibt es nicht' } }, 'inh'))).toMatch(/Nicht gefunden/);
    const r = await vorbereiten({ aktion: 'rechnung_stellen', felder: { mandatId: 'Begleitung Wachstum', monat } }, 'inh');
    expect(meldungVon(r)).toMatch(/zuerst der Rechnungsentwurf/);
    const karte = (await offene()).find(k => k.eingabe.aktion === 'rechnung_entwurf')!;
    expect(karte.eingabe).toMatchObject({ felder: { mandatId: 'm-begleitung', monat, stellen: true } });
    expect(karte.nachher).toContain('Begleitung Wachstum');
    expect(karte.nachher).toContain('1.000,00'); // Honorar laut Mandat
    expect((await plan()).filter(x => x.mandatId === 'm-begleitung' && x.status === 'geplant')).toHaveLength(0);

    const ja = await A.MANNI_STAPEL_ART.freigeben(karte, 'inh', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    const entwurf = (await plan()).filter(x => x.mandatId === 'm-begleitung' && x.status === 'geplant');
    expect(entwurf).toHaveLength(1);
    // Aus dem Mandat gerechnet (1.000 € netto + 19 %), nicht leer und nicht aus der Eingabe.
    expect(entwurf[0].betrag).toBe(1190);
    expect(entwurf[0].nummer).toBeUndefined();

    // Folgekarte: Klasse geld, mit Stand und Betrag/Empfänger — gestellt ist noch NICHTS.
    const folge = (await offene()).find(k => k.eingabe.aktion === 'rechnung_stellen');
    expect(folge, String((ja as { text?: string }).text)).toBeTruthy();
    expect(folge!.eingabe).toMatchObject({ felder: { id: entwurf[0].id } });
    expect(typeof folge!.eingabe.stand).toBe('string');
    expect(folge!.nachher).toContain('1.190,00');
    expect(folge!.nachher).toContain('Probe Werke');
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.rechteVon(folge as never)).toBe('geld');
    expect(S.freigabeWegPruefen(folge as never, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' })).toMatchObject({ status: 403 });
    expect(await A.MANNI_STAPEL_ART.freigeben(folge!, 'inh', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect((await plan()).find(x => x.id === entwurf[0].id)).toMatchObject({ status: 'geplant' });

    // Noch einmal derselbe Satz: der Entwurf ist da → gleich die Karte zum Stellen, kein zweiter Entwurf.
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(folge!.id, 'abgelehnt', { von: 'inh' });
    expect(meldungVon(await vorbereiten({ aktion: 'rechnung_stellen', felder: { mandatId: 'm-begleitung', monat } }, 'inh'))).toMatch(/VORBEREITET, NICHT AUSGEFÜHRT — Rechnung stellen/);
    expect((await plan()).filter(x => x.mandatId === 'm-begleitung' && x.status === 'geplant')).toHaveLength(1);
  });
});
