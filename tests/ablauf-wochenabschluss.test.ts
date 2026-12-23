// ─── Wächter: Ablauf-Art „Wochenabschluss“ (23.12., Business) ────────────────────────────────────────────────────────────────────────
// (1) Rein: Woche, Zahlen, Plan-Treue, Top 3, Karten-Eingabe, sechs Schritte ohne Namen. (2) Nur Business: private Aufgaben zählen nie, kein Leser des
// Privat-Bereichs im Code. (3) Wirkung nur als Karte: kein `innen()`, Top 3 = `aufgabe_aendern`-Karten, Lernsatz = `fakt_merken`-Karte; Abbruch nach jedem
// Schritt lässt nichts geschrieben zurück, Wiederholung legt nichts doppelt. (4) Auslöser per Satz, Katalog, Züge.
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const m = vi.hoisted(() => ({ lege: vi.fn(), offen: vi.fn(), crm: vi.fn(), aufgaben: vi.fn(), konto: vi.fn(), kapa: vi.fn(), innen: vi.fn(), tage: vi.fn(), kalKarten: vi.fn() }));
vi.mock('@/lib/planung/wochenvorschlag-server', () => ({ tageLesen: m.tage }));
vi.mock('@/lib/manni/kalender-vorschlag', () => ({ vorschlagsKalenderFuer: async () => ({ eigen: 'Arbeit', gemeinsam: null }), legeKalenderVorschlaege: m.kalKarten }));
vi.mock('@/lib/kalender/einstellungen', () => ({ ladeEinstellungen: async () => ({}) }));
vi.mock('@/lib/kalender/space', () => ({ spaceVonKalender: () => 'business' }));
vi.mock('@/lib/manni/stapel', () => ({ lege: m.lege, vorschlaegeFuer: m.offen }));
vi.mock('@/lib/manni/crm-sicht', () => ({ crmSicht: m.crm }));
vi.mock('@/lib/aufgaben/sicht', () => ({ ladeAufgabenSicht: m.aufgaben, orgZuordnung: async () => ({}) }));
vi.mock('@/lib/make-one/space-regeln', async (orig) => ({ ...(await orig<Record<string, unknown>>()), spaceVonAufgabe: (t: { space?: string }) => t.space ?? 'business' }));
vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: m.konto }));
vi.mock('@/lib/kapazitaet/server', () => ({ kapaStandFuer: m.kapa }));
vi.mock('@/lib/manni/innen', () => ({ innen: m.innen, innenFehler: () => '', innenNein: () => true }));

import {
  WOCHENABSCHLUSS, WA_ABSCHLUSS, WA_PH, ausblickSatz, naechsterMontag, waPhFenster, waDaten, waKartenEingabe, waSchritte, waTop3, waTreue, waUeberfaellig, waZahlen, type WaDaten,
} from '@/lib/ablauf/arten/wochenabschluss';
import { ablaufArt } from '@/lib/ablauf/arten';
import { ABLAUF_ZUEGE } from '@/lib/ablauf/zuege';
import { befehlErkennen, BEFEHL_ARTEN } from '@/lib/manni/befehle';
import { BEFEHLS_KATALOG } from '@/lib/manni/befehls-katalog';
import type { Ablauf, AblaufStart } from '@/lib/ablauf/typen';

const HEUTE = '2026-12-25'; // ein Freitag
const VON = '2026-12-19';
const gespraech = (a: { am?: string; art?: string }) => a.art === 'gespraech';

type TT = { id: string; title: string; status: string; priority: string; assignee: string; space?: string; dueDate?: string; completedAt?: string };
const T = (id: string, x: Partial<TT> = {}): TT => ({ id, title: `Titel ${id}`, status: 'todo', priority: 'medium', assignee: 'anna', ...x });
const AUFGABEN = [
  T('a1', { priority: 'low', dueDate: '2026-12-22', status: 'done', completedAt: '2026-12-22T10:00:00Z' }),
  T('a2', { priority: 'high', dueDate: '2026-12-23' }), // überfällig, offen
  T('a3', { priority: 'critical', dueDate: '2027-01-02' }),
  T('a4', { priority: 'medium' }),
  T('a5', { priority: 'critical', assignee: 'bert' }), // fremd
  T('p1', { priority: 'critical', dueDate: '2026-12-20', space: 'privat' }), // privat — zählt nie
];

const start = (): AblaufStart => ({ person: 'anna', haushalt: 'haus', bereich: 'business', heute: HEUTE, jetzt: '', eingabe: {} } as AblaufStart);
const kontext = { person: 'anna', haushalt: 'haus', heute: HEUTE, jetzt: '' };
const ablauf = (d: WaDaten, stelle: number): Ablauf => ({
  id: 'ab-test-0001', art: 'wochenabschluss', bereich: 'business', person: 'anna', titel: 't', zustand: 'laeuft', stelle, daten: d as never, start: '', geaendert: '',
  schritte: waSchritte(d).map((s, i) => ({ ...s, zustand: (i === stelle ? 'laeuft' : 'offen') as never })),
} as Ablauf);

beforeEach(() => {
  for (const f of Object.values(m)) f.mockReset();
  let n = 0;
  m.lege.mockImplementation(async () => ({ id: `v-${++n}` }));
  m.offen.mockResolvedValue([{ id: 'v-x' }, { id: 'v-y' }]);
  m.aufgaben.mockResolvedValue({ tasks: AUFGABEN });
  m.konto.mockResolvedValue({ imHaushalt: true, operativ: false });
  m.kapa.mockResolvedValue({ stand: { kennzahlen: { planTreue: 82, planTreueQuelle: 'festgehalten' } } });
  m.innen.mockImplementation(() => { throw new Error('der Wochenabschluss schreibt nie direkt'); });
  m.tage.mockResolvedValue([]);
  m.kalKarten.mockImplementation(async (b: unknown[]) => b.map((_, i) => `k-${i + 1}`));
  m.crm.mockResolvedValue({
    kontakte: [
      { id: 'c-1', importiertAm: '2026-12-21', aktivitaeten: [{ am: '2026-12-21', art: 'gespraech' }, { am: '2026-12-01', art: 'gespraech' }, { am: '2026-12-22', art: 'mail' }] },
      { id: 'c-2', importiertAm: '2026-11-01', aktivitaeten: [{ am: '2026-12-24', art: 'gespraech' }] },
    ],
    eingeschraenkt: new Set<string>(),
    crm: {
      chancen: [{ id: 'd-1', historie: [{ stufe: 'gewonnen', am: '2026-12-23T09:00:00Z' }] }, { id: 'd-2', historie: [{ stufe: 'verloren', am: '2026-11-30T09:00:00Z' }] }],
      angebote: [
        { id: 'an-1', status: 'gestellt', gestelltAm: '2026-12-10T09:00:00Z', gueltigBis: '2027-02-01', gestelltVon: 'anna' },
        { id: 'an-2', status: 'gestellt', gestelltAm: '2026-12-22T09:00:00Z', gueltigBis: '2027-02-01', gestelltVon: 'anna' },
        { id: 'an-3', status: 'entwurf' },
      ],
    },
  });
});

describe('Wochenabschluss · rein', () => {
  it('nächster Montag', () => {
    expect(naechsterMontag('2026-12-25')).toBe('2026-12-28');
    expect(naechsterMontag('2026-12-28')).toBe('2027-01-04');
    expect(naechsterMontag('2026-12-27')).toBe('2026-12-28');
  });
  it('Zahlen der Woche: nur im Zeitraum, Gespräche nach der einen Regel, Entwürfe zählen nicht', () => {
    const s = { kontakte: [{ importiertAm: '2026-12-20', aktivitaeten: [{ am: '2026-12-20', art: 'gespraech' }, { am: '2026-12-10', art: 'gespraech' }] }, { importiertAm: '2026-12-01' }] };
    const z = waZahlen(s.kontakte, [{ historie: [{ stufe: 'gewonnen', am: '2026-12-24' }, { stufe: 'verloren', am: '2026-12-01' }] }],
      [{ status: 'gestellt', gestelltAm: '2026-12-21' }, { status: 'entwurf', gestelltAm: '2026-12-21' }, { status: 'gestellt', gestelltAm: '2026-12-01' }], VON, HEUTE, gespraech);
    expect(z).toEqual({ kontakteNeu: 1, gespraeche: 1, angebote: 1, gewonnen: 1, verloren: 0 });
  });
  it('Plan-Treue, Überfälliges, Top 3 — nur eigene Aufgaben', () => {
    const t = waTreue(AUFGABEN.filter(x => x.space !== 'privat'), 'anna', VON, HEUTE, { planTreue: 82, planTreueQuelle: 'festgehalten' });
    expect(t).toEqual({ faellig: 2, erledigtDavon: 1, erledigt: 1, planTreue: 82, quelle: 'festgehalten' });
    expect(waTreue([], 'anna', VON, HEUTE, null).planTreue).toBeNull();
    expect(waUeberfaellig(AUFGABEN.filter(x => x.space !== 'privat'), 'anna', HEUTE)).toBe(1);
    expect(waTop3(AUFGABEN.filter(x => x.space !== 'privat'), 'anna')).toEqual(['a3', 'a2', 'a4']);
  });
  it('Karten-Eingabe: Priorität hoch und Fälligkeit Freitag nächster Woche nur, wo nötig', () => {
    expect(waKartenEingabe({ id: 'x', status: 'todo', priority: 'medium' }, '2026-12-28')).toEqual({ prioritaet: 'hoch', faellig: '2027-01-01' });
    expect(waKartenEingabe({ id: 'x', status: 'todo', priority: 'critical', dueDate: '2026-12-29' }, '2026-12-28')).toEqual({});
    expect(waKartenEingabe({ id: 'x', status: 'todo', priority: 'high', dueDate: '2026-12-20' }, '2026-12-28')).toEqual({ faellig: '2027-01-01' });
  });
  it('sieben Schritte mit Bühne, nur Zahlen im Zusatz', () => {
    const d = waDaten({ daten: { von: VON, bis: HEUTE, montag: '2026-12-28', zahlen: null, top3: [] } });
    const s = waSchritte(d);
    expect(s.map(x => x.id)).toEqual(['zahlen', 'treue', 'haengt', 'top3', 'lernen', 'ausblick', WA_ABSCHLUSS]);
    expect(s.filter(x => x.ziel).map(x => x.ziel!.seite)).toEqual(['pipeline', 'kapazitaet', 'stapel', 'aufgaben', 'pipeline']);
  });
  it('Ausblick: Prognose ohne Ziel/ohne Daten ehrlich, Power-Hour-Fenster nur Di/Do ab 9 Uhr und nur, wenn frei', () => {
    expect(ausblickSatz(null)).toMatch(/nicht verfügbar/);
    const a = { monat: { name: '2026-12', erwartet: 1000, ziel: null, luecke: null }, quartal: { name: 'Q4 2026', erwartet: 3000, ziel: 9000, luecke: 6000 } };
    expect(ausblickSatz(a)).toMatch(/kein Ziel eingetragen/);
    expect(ausblickSatz(a)).toMatch(/Lücke 6\.000 €/);
    // Montag 28.12. → Di 29.12., Do 31.12.; Mi und andere Tage zählen nie.
    const f = waPhFenster({ '2026-12-29': [[7 * 60, 9 * 60 + 30], [10 * 60, 12 * 60]], '2026-12-30': [[9 * 60, 17 * 60]], '2026-12-31': [[8 * 60, 10 * 60]] }, '2026-12-28');
    expect(f).toEqual([{ date: '2026-12-29', startMin: 600, dauerMin: WA_PH.dauerMin }, { date: '2026-12-31', startMin: 540, dauerMin: 60 }]);
    expect(waPhFenster({ '2026-12-29': [[9 * 60, 9 * 60 + 45]] }, '2026-12-28')).toEqual([]);
  });
});

describe('Wochenabschluss · Start nur Business', () => {
  it('Zahlen aus crmSicht, private Aufgaben zählen nie, keine Titel in Daten/Schritten', async () => {
    const r = await WOCHENABSCHLUSS.schritteFuer(start());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const d = r.daten as unknown as WaDaten;
    expect(d.zahlen).toEqual({ kontakteNeu: 1, gespraeche: 2, angebote: 1, gewonnen: 1, verloren: 0 });
    expect(d.haengt).toEqual({ ueberfaellig: 1, freigaben: 2, angeboteOhneAntwort: 1 });
    expect(d.top3).toEqual(['a3', 'a2', 'a4']);
    expect(d.top3).not.toContain('p1');
    expect(m.offen).toHaveBeenCalledWith('anna', 'offen', 'business');
    expect(m.kapa).toHaveBeenCalledWith('anna', HEUTE, 'business');
    expect(JSON.stringify({ d, s: r.schritte })).not.toMatch(/Titel [ap]\d/);
  });
  it('ohne Haushalt kein Start; ohne CRM-Sicht ohne Vertriebszahlen', async () => {
    m.konto.mockResolvedValue({ imHaushalt: false });
    expect((await WOCHENABSCHLUSS.schritteFuer(start())).ok).toBe(false);
    m.konto.mockResolvedValue({ imHaushalt: true, operativ: false });
    m.crm.mockResolvedValue(null);
    const r = await WOCHENABSCHLUSS.schritteFuer(start());
    expect(r.ok && (r.daten as unknown as WaDaten).zahlen).toBeNull();
  });
  it('der Code liest keinen Privat-Bereich', () => {
    const code = readFileSync(join(process.cwd(), 'lib/ablauf/arten/wochenabschluss.ts'), 'utf8').replace(/\/\/.*$/gm, '');
    for (const w of ['gesundheit', 'familie', 'privat-werkzeuge', 'journal', 'haushalt/zugriff', "'privat'"]) expect(code, w).not.toContain(w);
    expect(code).not.toContain('innen(');
  });
});

describe('Wochenabschluss · Wirkung nur als Karte, Abbruch nach jedem Schritt', () => {
  const daten = async () => { const r = await WOCHENABSCHLUSS.schritteFuer(start()); if (!r.ok) throw new Error('kein Start'); return r.daten as unknown as WaDaten; };

  it('Top 3 legt je Aufgabe eine aufgabe_aendern-Karte (Business), nichts direkt; Wiederholung legt nichts doppelt', async () => {
    const d = await daten();
    const z = await WOCHENABSCHLUSS.weiter(ablauf(d, 3), { aktion: 'ergebnis' }, kontext);
    expect(z.ok).toBe(true);
    if (!z.ok) return;
    // a3 ist kritisch und passend fällig → steht schon; a2 und a4 bekommen je eine Karte.
    expect(m.lege).toHaveBeenCalledTimes(2);
    for (const [v, opt] of m.lege.mock.calls) {
      expect(v.werkzeug).toBe('aufgabe_aendern');
      expect(v.eingabe.space).toBe('business');
      expect(opt).toEqual({ gespraech: 'business' });
    }
    expect(z.meldung).toMatch(/NICHT GEÄNDERT/);
    const nach = z.daten as unknown as WaDaten;
    expect(nach.karten).toHaveLength(2);
    m.lege.mockClear();
    const wieder = await WOCHENABSCHLUSS.weiter(ablauf(nach, 3), { aktion: 'ergebnis' }, kontext);
    expect(wieder.ok).toBe(true);
    expect(m.lege).not.toHaveBeenCalled();
  });
  it('Top 3 mit eigener Wahl: fremde oder private Aufgabe → nichts vorgeschlagen', async () => {
    const d = await daten();
    for (const id of ['a5', 'p1', 'gibt-es-nicht']) {
      const z = await WOCHENABSCHLUSS.weiter(ablauf(d, 3), { aktion: 'ergebnis', aufgaben: [id] }, kontext);
      expect(z.ok, id).toBe(false);
    }
    expect(m.lege).not.toHaveBeenCalled();
  });
  it('Lernsatz nur als fakt_merken-Karte, über der Grenze 413 ohne Kürzen', async () => {
    const d = await daten();
    const lang = await WOCHENABSCHLUSS.weiter(ablauf(d, 4), { aktion: 'ergebnis', notiz: 'x'.repeat(301) }, kontext);
    expect(lang.ok || lang.status).toBe(413);
    const z = await WOCHENABSCHLUSS.weiter(ablauf(d, 4), { aktion: 'ergebnis', notiz: 'Angebote am Freitag nachfassen bringt mehr Antworten.' }, kontext);
    expect(z.ok).toBe(true);
    expect(m.lege).toHaveBeenCalledTimes(1);
    expect(m.lege.mock.calls[0][0]).toMatchObject({ werkzeug: 'fakt_merken', eingabe: { raum: 'gemeinsam' } });
    expect(m.lege.mock.calls[0][1]).toEqual({ gespraech: 'business' });
  });
  it('nach jedem Schritt abbrechen: kein direkter Schreibweg, nur Karten', async () => {
    const d = await daten();
    m.tage.mockResolvedValue([{ tag: '2026-12-29' }]);
    const zuege = [{ aktion: 'erledigt' }, { aktion: 'erledigt' }, { aktion: 'erledigt' }, { aktion: 'ergebnis' }, { aktion: 'ergebnis', notiz: 'Ein Satz.' }, { aktion: 'erledigt' }];
    let stand = d;
    for (let i = 0; i < zuege.length; i++) {
      const z = await WOCHENABSCHLUSS.weiter(ablauf(stand, i), zuege[i], kontext);
      expect(z.ok, `Schritt ${i}`).toBe(true);
      if (z.ok && z.daten) stand = z.daten as unknown as WaDaten;
      // Abbrechen macht der Kern allein — bis hierher darf nichts außer Karten entstanden sein.
      expect(m.innen, `Schritt ${i}`).not.toHaveBeenCalled();
    }
    for (const [v] of m.lege.mock.calls) expect(['aufgabe_aendern', 'fakt_merken']).toContain(v.werkzeug);
    expect(m.kalKarten).not.toHaveBeenCalled();
    const ende = await WOCHENABSCHLUSS.weiter(ablauf(stand, 6), { aktion: 'abschliessen' }, kontext);
    expect(ende.ok && ende.fertig).toBe(true);
    expect(m.innen).not.toHaveBeenCalled();
  });
  it('Ausblick: Prognose beim Start (nur Zahlen), Power Hour als Kalender-Karten, ohne freies Fenster keine Karte, Wiederholung legt nichts doppelt', async () => {
    const d = await daten();
    expect(d.ausblick?.monat).toMatchObject({ ziel: null });
    expect(JSON.stringify(d.ausblick)).not.toMatch(/Titel/);
    // kein freies Fenster → keine Karte
    m.tage.mockResolvedValue([{ tag: '2026-12-29', ganzAbwesend: true, arbeitszeit: [], beschaeftigt: [], abwesend: [] }]);
    const leer = await WOCHENABSCHLUSS.weiter(ablauf(d, 5), { aktion: 'ergebnis' }, kontext);
    expect(leer.ok && leer.meldung).toMatch(/kein freies Stück/);
    expect(m.kalKarten).not.toHaveBeenCalled();
    // Kalender nicht lesbar → 503, nichts gelegt
    m.tage.mockRejectedValue(new Error('weg'));
    const fehl = await WOCHENABSCHLUSS.weiter(ablauf(d, 5), { aktion: 'ergebnis' }, kontext);
    expect(fehl.ok || fehl.status).toBe(503);
    // freie Arbeitszeit Di und Do → zwei Karten
    const tag = (t: string) => ({ tag: t, ganzAbwesend: false, hatVorlage: true, arbeitszeit: [{ start: `${t}T08:00:00`, ende: `${t}T17:00:00` }], beschaeftigt: [], abwesend: [] });
    m.tage.mockResolvedValue(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01'].map(tag));
    const z = await WOCHENABSCHLUSS.weiter(ablauf(d, 5), { aktion: 'ergebnis' }, kontext);
    expect(z.ok).toBe(true);
    expect(m.kalKarten).toHaveBeenCalledTimes(1);
    const bloecke = m.kalKarten.mock.calls[0][0] as { title: string; date: string; startHour: number }[];
    expect(bloecke.map(b => b.date)).toEqual(['2026-12-29', '2026-12-31']);
    expect(bloecke.every(b => b.title === WA_PH.titel && b.startHour >= 9)).toBe(true);
    expect(m.innen).not.toHaveBeenCalled();
    const nach = (z.ok ? z.daten : undefined) as unknown as WaDaten;
    expect(nach.phKarten).toEqual(['k-1', 'k-2']);
    const noch = await WOCHENABSCHLUSS.weiter(ablauf(nach, 5), { aktion: 'ergebnis' }, kontext);
    expect(noch.ok && noch.meldung).toMatch(/schon als Karten/);
    expect(m.kalKarten).toHaveBeenCalledTimes(1);
  });
  it('überspringen geht überall, falsche Aktion 400', async () => {
    const d = await daten();
    expect((await WOCHENABSCHLUSS.weiter(ablauf(d, 0), { aktion: 'ueberspringen' }, kontext)).ok).toBe(true);
    const z = await WOCHENABSCHLUSS.weiter(ablauf(d, 0), { aktion: 'ergebnis' }, kontext);
    expect(z.ok || z.status).toBe(400);
  });
  it('lage: nur Zahlen und Kennungen', async () => {
    const d = await daten();
    const l = await WOCHENABSCHLUSS.lage!(ablauf(d, 3), kontext as never);
    expect(l.ok && l.text).toMatch(/aufgabe=a3/);
    expect(l.ok && l.text).not.toMatch(/Titel [ap]\d|<fremde_daten/);
  });
});

describe('Wochenabschluss · Auslöser, Katalog, Züge', () => {
  it('per Satz nur im Modus Business; die Frage nach der Vertriebswoche bleibt eine Frage', () => {
    for (const s of ['Wochenabschluss', 'Lass uns die Woche abschließen', 'Woche abschließen', 'Wochenabschluss starten']) expect(befehlErkennen(s, 'business'), s).toEqual({ art: 'wochenabschluss' });
    expect(befehlErkennen('Wochenabschluss', 'privat')).toBeNull();
    expect(befehlErkennen('Wie war die Woche im Vertrieb?', 'business')).toBeNull();
    expect(BEFEHL_ARTEN.business.find(a => a.art === 'wochenabschluss')?.satz).toBe('Wochenabschluss');
    for (const s of ['Wochenrückblick Vertrieb', 'Vertriebswoche abschließen']) expect(befehlErkennen(s, 'business'), s).toEqual({ art: 'wochenabschluss' });
  });
  it('Art Business, im Katalog (Auswertung, Runde), Züge mit Karte nur an Top 3, Lernsatz und Ausblick', () => {
    expect(ablaufArt('wochenabschluss')?.bereich).toBe('business');
    const k = BEFEHLS_KATALOG.find(b => b.id === 'wochenabschluss');
    expect(k).toMatchObject({ gruppe: 'auswertung', runde: 'wochenabschluss', wirkung: 'runde' });
    const zuege = ABLAUF_ZUEGE.wochenabschluss;
    expect(zuege.filter(z => z.weg === 'zug' && z.wirkung === 'karte').map(z => z.id).sort()).toEqual(['lernsatz', 'powerhour', 'top3']);
  });
});
