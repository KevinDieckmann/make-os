// ─── Vision Control › Bühne mit Kennung — Wächter (18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ────────────────────────────────────────
// Manni öffnet seit 18.12. auch EINEN Datensatz (Art + Kennung). Der Test hält fest:
//   · jede Art des Katalogs hat einen Leser und eine Adresse unter /os, die ihre Kennung trägt (nichts erfunden),
//   · der eigene Datensatz in der richtigen Sicht ergibt ein Ziel — jede Art,
//   · fremder Haushalt, unbekannte Person, Team-Konto, Konto „nur Business“ in Privat, andere Sicht, „nur ich“ einer anderen Person,
//     Art.-18-Kontakt, unbekannte Kennung → IMMER dasselbe `null` (kein Hinweis, ob es den Datensatz gibt),
//   · Privat-Arten nie im Modus Business und Business-Arten nie im Modus Privat,
//   · kein Titel trägt den Namen eines Art.-18-Kontakts; ans Modell geht nur die Art („Kontakt“),
//   · „öffne <Art> <Name>“ läuft über dieselben Prüfer und nur, wenn es eindeutig ist,
//   · ein Ablauf-Ziel `{ seite, kennung? }` wird als feste Seite ODER Datensatz aufgelöst.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { BUEHNEN_ARTEN, BUEHNEN_DATENSATZ, DATENSATZ_NICHT_DA, artInSicht, buehnenWunschArt, datensatzZiel, istBuehnenKennung, type BuehnenArt, type BuehnenSicht } from '@/lib/manni/buehne-datensatz';
import { oeffnenBefehl, oeffnenWunsch } from '@/lib/manni/oeffnen';
import { gespraechHandle } from '@/lib/manni/inbox-werkzeuge';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-buehne-datensatz-'));
const vault = path.join(ordner, 'vault', 'Make.Claude');
process.env.MAKE_OS_DATEN_DIR = path.join(ordner, 'daten');
process.env.MAKE_OS_KEY = 'pruef-schluessel-buehne-datensatz';
process.env.MAKE_VAULT_DIR = vault;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

vi.mock('@/lib/zeit', async orig => ({ ...(await orig<typeof import('@/lib/zeit')>()), localDay: () => '2026-10-05' }));
// A5b (18.12.): Gespräche der Inbox je Sicht (die eine Filterstelle `stromFuer` mit `space`) — nur Personen dieses Haushalts haben Postfächer.
vi.mock('@/lib/inbox/strom-server', () => ({
  stromFuer: async (person: string, o: { space: string }) => ({
    postfaecher: [], bereiche: [],
    gespraeche: ['anna', 'ben'].includes(person) ? [{ id: `m-${o.space === 'privat' ? 'priv' : 'biz'}`, quelle: 'gmail', fach: 'antworten', betreff: 'Beispiel-Betreff' }] : [],
  }),
}));
vi.mock('@/lib/kalender/manni-sicht-server', () => ({
  termineFuerManni: async (person: string) => ({
    stand: null, quelle: 'icloud', einstellungen: { space: { 'Arbeit': 'business', 'Privat A': 'privat', 'Privat B': 'privat' } },
    termine: [
      { id: 'u-kunde', titel: 'Kundentermin Beispiel', start: '2026-10-07T10:00:00', ende: '2026-10-07T11:00:00', ganztags: false, kalender: 'Arbeit', wer: 'anna' },
      { id: 'u-kino', titel: 'Kino zu zweit', start: '2026-10-09T20:00:00', ende: '2026-10-09T22:00:00', ganztags: false, kalender: 'Privat A', wer: 'beide' },
      // Für Anna ist Bens privater Termin schon maskiert (wie die Kalender-Sicht für Manni).
      { id: 'u-ben', titel: person === 'ben' ? 'Geheimes Treffen' : 'Belegt', start: '2026-10-08T18:00:00', ende: '2026-10-08T19:00:00', ganztags: false, kalender: 'Privat B', wer: 'ben', sichtbarkeit: 'privat', ...(person === 'ben' ? {} : { maskiert: true }) },
    ],
  }),
}));

type Server = typeof import('@/lib/manni/buehne-datensatz-server');
let S: Server;
let prozessId = '';
// 24.12.: Agenten-Threads der Personen (Kennungen vom Server).
const faden: Record<string, string> = {};
const wer = (person: string, sicht: BuehnenSicht) => ({ person, sicht });

beforeAll(async () => {
  mkdirSync(process.env.MAKE_OS_DATEN_DIR!, { recursive: true });
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, haushalt: string, name: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [], ziele: false }, haushalt, ...extra });
  await db.saveJson('konten', { konten: [
    k('k1', 'anna', 'inhaber', 'test-haus', 'Anna'), k('k2', 'ben', 'mitglied', 'test-haus', 'Ben'),
    k('k3', 'gast', 'mitglied', 'anderer-haus', 'Gast'),
    k('k4', 'partner', 'mitglied', 'test-haus', 'Partner', { finanzRecht: 'business' }),
    k('k5', 'team', 'mitglied', 'test-haus', 'Team', { finanzRecht: 'business', operativ: true }),
  ], einladungen: [] });
  const kontakt = (id: string, vor: string, nach: string, extra: Record<string, unknown> = {}) => ({ id, vorname: vor, nachname: nach, eignung: 'offen', prio: 'mittel', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-01-01', geaendertAm: '2026-09-20', ...extra });
  await db.saveJson('kontakte', { kontakte: [
    kontakt('k-1', 'Erika', 'Beispiel', { firmaId: 'f-1' }),
    kontakt('k-3', 'Erik', 'Beispielhaft'),
    kontakt('k-2', 'Gunda', 'Sperrfeld', { eingeschraenkt: { seit: '2026-09-01', grund: 'Art. 18', von: 'anna' } }),
  ] });
  const deal = (id: string, titel: string, extra: Record<string, unknown> = {}) => ({ id, titel, kontaktIds: ['k-1'], firmaId: 'f-1', art: 'beratung', wert: { betrag: 9000, basis: 'einmalig' }, stufe: 'angebot', historie: [], qualifizierung: {}, gesellschaft: 'kdv', besitzer: 'anna', angelegt: '2026-09-01', geaendert: '2026-09-28', ...extra });
  await db.saveJson('crm', {
    firmen: [{ id: 'f-1', name: 'Beispiel GmbH', rolle: 'kunde', geaendert: '2026-09-15' }],
    chancen: [deal('d-1', 'Retainer Beispiel'), deal('d-2', 'Workshop Nord', { kontaktIds: ['k-2'] }), deal('d-3', 'Paket für Sperrfeld'), deal('d-priv', 'Auftrag der Selbstständigkeit', { gesellschaft: 'kdc' })],
    mandate: [{ id: 'mand-1', kunde: 'Beispiel GmbH', firmaId: 'f-1', kontaktIds: ['k-1'], titel: 'Sprint', art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', geaendert: '2026-09-30' }],
    leistungen: [{ id: 'l-1', name: 'Beispiel-Paket', typ: 'paket', stufe: 'kern', gesellschaft: 'kdv' }],
    angebote: [{ id: 'ang-1', gesellschaft: 'kdv', kontaktId: 'k-1', firmaId: 'f-1', titel: 'Beispiel GmbH · Paket', positionen: [], einleitung: '', schluss: '', gueltigBis: '2026-11-01', zahlungszielTage: 14, status: 'entwurf', version: 1 }],
    kampagnen: [{ id: 'ka-1', name: 'Herbstaktion', playbook: 'frei', ziel: 'Termine', zielgruppe: {}, kanal: 'mail', status: 'aktiv', schritte: [] }],
    events: [{ id: 'ev-1', titel: 'Abend im Herbst', format: 'dinner', ziel: 'Austausch', datum: '2026-11-12' },
      // 24.12.: ein besuchtes Event (Netzwerken).
      { id: 'ev-nw', titel: 'Messe Beispiel', marke: 'Netzwerken', format: 'messe', ziel: 'Kontakte', datum: '2026-10-01' }],
    // 18.12. (A3): ein Beitrag des Redaktionsplans.
    beitraege: [{ id: 'b-1', titel: 'Herbstgedanken', kanal: 'linkedin', status: 'geplant', datum: '2026-11-03', wirkung: [], quellen: [] }],
  });
  const t = (id: string, x: Record<string, unknown>) => ({ id, projectId: 'p-biz', title: `Aufgabe ${id}`, status: 'todo', priority: 'medium', assignee: 'anna', tags: [], subTasks: [], dependencies: [], sortOrder: 0, createdAt: '2026-09-01', updatedAt: '2026-10-01', ...x });
  const p = (id: string, title: string, spaceId: string) => ({ id, title, category: 'business', owner: 'anna', color: '#21B5AA', tags: [], archived: false, spaceId, createdAt: '2026-09-01', updatedAt: '2026-09-01' });
  await db.saveJson('tasks', { projects: [p('p-biz', 'Projekt Markt', 'kdv'), p('p-priv', 'Projekt Zuhause', 'privat')], listen: [], tasks: [
    t('t-biz', { title: 'Angebot schreiben', space: 'business', spaceId: 'kdv' }),
    t('t-name', { title: 'Rückruf Gunda Sperrfeld', space: 'business', spaceId: 'kdv' }),
    t('t-priv', { projectId: 'p-priv', title: 'Unterlagen sortieren', space: 'privat', spaceId: 'privat' }),
    t('t-geheim', { projectId: 'p-priv', title: 'Überraschung planen', assignee: 'ben', angelegtVon: 'ben', sichtbarkeit: 'nur-ich', spaceId: 'privat', space: 'privat' }),
  ] });
  await db.saveJson('ziele', { tag: [], woche: [], monat: [], quartal: [], fokus: {}, jahr: [
    { id: 'z-biz', titel: 'Zwölf Mandate', fortschritt: 40, space: 'business', rang: 1, termin: '2026-12-15' },
    { id: 'z-priv', titel: 'Rücklage', fortschritt: 20, space: 'privat', rang: 1, termin: '2026-12-20' },
  ] });
  await db.saveJson('ziele-eigen--ben', { tag: [], woche: [], monat: [], quartal: [], fokus: {}, jahr: [{ id: 'z-ben', titel: 'Sprache lernen', fortschritt: 10, space: 'privat', termin: '2026-11-30' }] });
  await db.saveJson('meilensteine', { meilensteine: [
    { id: 'm-biz', titel: 'Neun Mandate', faellig: '2026-10-30', zielId: 'z-biz', space: 'business', fortschritt: 50, erledigt: false },
    { id: 'm-ben', titel: 'Kurs A2', faellig: '2026-10-20', zielId: 'z-ben', space: 'privat', fortschritt: 0, erledigt: false },
  ] });
  await db.saveJson('gesellschaften--test-haus', { gesellschaften: [{ id: 'g-1234', name: 'Beispiel Holding', status: 'eingetragen', angelegt: '2026-09-01',
    // A6 (18.12.): ein Beschluss und ein Vertrag für die Bühne.
    beschluesse: [{ id: 'bs-beispiel-1', datum: '2026-09-10', art: 'gesellschafterbeschluss', titel: 'Beispiel-Beschluss', status: 'gefasst' }],
    vertraege: [{ id: 'vt-beispiel-1', art: 'dienstleistung', titel: 'Beispiel-Vertrag', parteien: [], status: 'aktiv' }] }] });
  // 24.12.: Zahlungen und Planposten — je eine der Gesellschaft, eine der Privat-Einheit (kdc), eine Eröffnungs-Zahlung ohne Adresse mit Kennung.
  await db.saveJson('liquiplan', { posten: [
    { id: 'pp-biz', titel: 'Miete Büro', betrag: -900, rhythmus: 'monatlich', ab: '2026-01-01', firmaId: 'kdv' },
    { id: 'pp-priv', titel: 'Software Selbstständigkeit', betrag: -30, rhythmus: 'monatlich', ab: '2026-01-01', firmaId: 'kdc' },
  ] });
  await db.saveJson('finanzplan', { firmen: [], merkposten: [], zahlungen: [
    { id: 'za-biz', firmaId: 'kdv', an: 'Gunda Sperrfeld', titel: 'Werkzeug-Abo', betrag: 49, status: 'offen', faellig: '2026-10-20' },
    { id: 'za-priv', firmaId: 'kdc', an: 'Beispiel', titel: 'Fachbuch', betrag: 30, status: 'offen', faellig: '2026-10-20' },
    { id: 'er-1', firmaId: 'kdv', an: 'Beispiel', titel: 'Eröffnung', betrag: 100, status: 'offen' },
  ], rechnungen: [
    { id: 're-biz', firmaId: 'kdv', kunde: 'Beispiel GmbH', titel: 'Sprint Oktober', betrag: 1190, status: 'gestellt', nummer: 'RE-2026-007', datum: '2026-10-01', faellig: '2026-10-15' },
    { id: 're-priv', firmaId: 'kdc', kunde: 'Beispiel GmbH', titel: 'Beratung', betrag: 595, status: 'gestellt', nummer: 'S-2026-003', datum: '2026-10-01', faellig: '2026-10-15' },
  ] });
  // Gegenprüfung 18.12. (Punkt 5): Routinen — eigene Privat-Routine, die „nur ich“ der anderen Person, eine Business-Routine.
  await db.saveJson('routinen', { routinen: [
    { id: 'ro-1', label: 'Abendspaziergang', wann: 'abend', kategorie: 'leben', dauerMin: 20, aktiv: true, owner: 'anna', space: 'privat' },
    { id: 'ro-ben', label: 'Eigene Übung', wann: 'morgen', kategorie: 'leben', dauerMin: 10, aktiv: true, owner: 'ben', space: 'privat' },
    { id: 'ro-biz', label: 'Wochenplanung Firma', wann: 'morgen', kategorie: 'business', dauerMin: 30, aktiv: true, owner: 'anna', space: 'business' },
  ] });
  await db.saveJson('ernaehrung', { gerichte: [{ id: 'ge-1', name: 'Linsensuppe', zutaten: [], zubereitung: ['Kochen'], dauerMin: 30, portionen: 2, fuer: ['alle'], tags: [], quelle: 'hand', angelegt: '2026-09-01', favorit: false }] });
  const notiz = (rel: string, text: string) => { const q = path.join(vault, rel); mkdirSync(path.dirname(q), { recursive: true }); writeFileSync(q, text); };
  notiz('01. Business/Strategie.md', '# Strategie\nText.\n');
  notiz('02. Privat/Urlaub.md', '---\nscope: familie\n---\n# Urlaub\nPlanung.\n');
  notiz('01. Business/Tagebuch.md', '---\nscope: privat\nowner: ben\n---\n# Tagebuch\nNur für eine Person.\n');
  // 24.12.: Threads — je Person einer pro Bereich, ein vertraulicher, einer ohne erkennbaren Bereich (Manni ohne Bereich zählt nirgends).
  const { fadenAnlegen } = await import('@/lib/agenten/faeden-server');
  const { neueKennung } = await import('@/lib/kennung');
  const fd = async (schluessel: string, person: string, bereich: unknown, titel: string, extra: Record<string, unknown> = {}) => {
    const id = neueKennung('fd');
    faden[schluessel] = id;
    const r = await fadenAnlegen(person, { id, besitzer: person, agent: { art: 'zoe' }, bereich, titel, status: 'fertig', fremdGelesen: false, vertraulich: false, nachrichten: [], erstellt: '2026-10-01T08:00:00.000Z', aktualisiert: '2026-10-01T08:00:00.000Z', ...extra } as never);
    expect(r.ok, schluessel).toBe(true);
  };
  await fd('biz', 'anna', 'business', 'Pipeline durchgehen');
  await fd('priv', 'anna', 'privat', 'Urlaub planen');
  await fd('vertraulich', 'anna', 'business', 'Gespräch mit Gunda Sperrfeld', { vertraulich: true });
  await fd('ohne', 'anna', undefined, 'Ohne Bereich');
  await fd('ben', 'ben', 'privat', 'Geheime Sache');
  S = await import('@/lib/manni/buehne-datensatz-server');
  prozessId = (await (await import('@/lib/prozesse/server')).landkarteLesen('2026-10-05')).prozesse[0]?.id ?? '';
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); vi.restoreAllMocks(); });

/** Je Art ein eigener Datensatz der Inhaberin in der Sicht, in die er gehört. */
const eigene = (): [BuehnenArt, string, BuehnenSicht][] => [
  ['kontakt', 'k-1', 'business'], ['firma', 'f-1', 'business'], ['deal', 'd-1', 'business'], ['angebot', 'ang-1', 'business'],
  ['kampagne', 'ka-1', 'business'], ['event', 'ev-1', 'business'],
  // 24.12.: Lead (Firma bzw. Person ohne Firma), besuchtes Event, Planposten, Zahlung, eigener Agenten-Thread je Bereich.
  ['lead', 'f-1', 'business'], ['lead', 'k-3', 'business'], ['besuch', 'ev-nw', 'business'], ['planposten', 'pp-biz', 'business'], ['zahlung', 'za-biz', 'business'],
  ['thread', faden.biz, 'business'], ['thread', faden.priv, 'privat'], ['beitrag', 'b-1', 'business'], ['mandat', 'mand-1', 'business'], ['produkt', 'l-1', 'business'], ['fall', 'mand-1', 'business'],
  ['prozess', prozessId, 'business'], ['gesellschaft', 'g-1234', 'business'],
  // A6 (18.12.): Pflichten-Kalender einer Gesellschaft, Beschluss, Vertrag.
  // 19.12. (Abdeckung P5): Risiken, Pflichtdokumente, Schutz einer Gesellschaft.
  ['risiken', 'g-1234', 'business'], ['pflichtdokumente', 'g-1234', 'business'], ['schutz', 'g-1234', 'business'],
  ['pflichten', 'g-1234', 'business'], ['beschluss', 'bs-beispiel-1', 'business'], ['vertrag', 'vt-beispiel-1', 'business'], ['rechnung', 're-biz', 'business'], ['rechnung', 're-priv', 'privat'],
  ['aufgabe', 't-biz', 'business'], ['aufgabe', 't-priv', 'privat'], ['projekt', 'p-biz', 'business'], ['projekt', 'p-priv', 'privat'],
  ['termin', 'u-kunde', 'business'], ['termin', 'u-kino', 'privat'], ['notiz', 'make/Make.Claude/01. Business/Strategie.md', 'business'], ['notiz', 'make/Make.Claude/02. Privat/Urlaub.md', 'privat'],
  ['ziel', 'z-biz', 'business'], ['ziel', 'z-priv', 'privat'], ['meilenstein', 'm-biz', 'business'], ['rezept', 'ge-1', 'privat'],
  // Gegenprüfung 18.12. (Punkt 5): die eigene Privat-Routine.
  ['routine', 'ro-1', 'privat'],
  // A5a (18.12.): Tag, Woche und Kapazität gibt es in BEIDEN Modi (die Seite filtert nach der Sicht) — siehe IN_BEIDEN.
  ['kalender-tag', '2026-10-07', 'business'], ['woche', '2026-10-12', 'privat'], ['kapazitaet', 'konto-anna', 'business'],
  // A5b (18.12.): ein Gespräch der Inbox je Sicht — Kennung neutral (`ig-…`).
  ['gespraech', gespraechHandle('m-biz'), 'business'], ['gespraech', gespraechHandle('m-priv'), 'privat'],
];
/** Datensätze, die es in beiden Sichten gibt (ein Tag, eine Woche, die eigene Kapazität) — die Gegenprobe „andere Sicht“ gilt für sie nicht. */
const IN_BEIDEN: ReadonlySet<BuehnenArt> = new Set<BuehnenArt>(['kalender-tag', 'woche', 'kapazitaet']);

describe('Katalog (rein)', () => {
  it('jede Art hat einen Leser und führt zu einer Adresse unter /os, die ihre Kennung trägt', () => {
    expect(new Set(S.BUEHNEN_LESER_ARTEN)).toEqual(new Set(BUEHNEN_ARTEN));
    for (const art of BUEHNEN_ARTEN) {
      const d = BUEHNEN_DATENSATZ[art];
      const sicht: BuehnenSicht = d.bereich === 'privat' ? 'privat' : 'business';
      const z = datensatzZiel(art, { kennung: 'x-123', titel: 'Beispiel', space: 'kdv', tag: '2026-10-07' }, 'Grund', { sicht });
      expect(z, art).not.toBeNull();
      expect(z!.href.startsWith('/os'), art).toBe(true);
      expect(z!.href, art).toContain('x-123');
      expect(z!.id).toBe(`${art}:x-123`);
      expect(z!.titel.startsWith(d.name), art).toBe(true);
      expect(d.worte.length, art).toBeGreaterThan(0);
    }
  });
  it('ohne Fund, mit fremder Art, falscher Sicht oder falschem Bereich des Datensatzes: kein Ziel', () => {
    expect(datensatzZiel('kontakt', null, '', { sicht: 'business' })).toBeNull();
    expect(datensatzZiel('gibt-es-nicht', { kennung: 'a', titel: 'b' }, '', { sicht: 'business' })).toBeNull();
    expect(datensatzZiel('kontakt', { kennung: 'a', titel: 'b' }, '', { sicht: null })).toBeNull();
    expect(datensatzZiel('kontakt', { kennung: 'a', titel: 'b' }, '', { sicht: 'privat' })).toBeNull();
    expect(datensatzZiel('rezept', { kennung: 'a', titel: 'b' }, '', { sicht: 'business' })).toBeNull();
    expect(datensatzZiel('aufgabe', { kennung: 'a', titel: 'b', bereich: 'privat' }, '', { sicht: 'business' })).toBeNull();
    expect(datensatzZiel('projekt', { kennung: 'a', titel: 'b' }, '', { sicht: 'business' })).toBeNull(); // ohne Space keine Adresse
    expect(istBuehnenKennung('')).toBe(false);
    expect(istBuehnenKennung('a\nb')).toBe(false);
    expect(istBuehnenKennung('x'.repeat(301))).toBe(false);
  });
  it('Privat-Arten gibt es nie im Modus Business, Business-Arten nie im Modus Privat', () => {
    for (const art of BUEHNEN_ARTEN) {
      const b = BUEHNEN_DATENSATZ[art].bereich;
      expect(artInSicht(art, 'business'), art).toBe(b !== 'privat');
      expect(artInSicht(art, 'privat'), art).toBe(b !== 'business');
      expect(artInSicht(art, null), art).toBe(false);
    }
    expect(BUEHNEN_DATENSATZ.rezept.bereich).toBe('privat');
    for (const art of ['kontakt', 'firma', 'deal', 'angebot', 'mandat', 'produkt', 'prozess', 'kampagne', 'event', 'beitrag', 'gesellschaft'] as const) expect(BUEHNEN_DATENSATZ[art].bereich, art).toBe('business');
  });
  it('ein Ablauf-Ziel ist eine Seite oder ein Datensatz — nichts dazwischen', () => {
    expect(buehnenWunschArt({ seite: 'kalender' })).toEqual({ art: 'seite', seite: 'kalender' });
    expect(buehnenWunschArt({ seite: 'kontakt', kennung: 'k-1' })).toEqual({ art: 'datensatz', datensatz: 'kontakt', kennung: 'k-1' });
    expect(buehnenWunschArt({ seite: 'kalender', kennung: 'k-1' })).toBeNull();
    expect(buehnenWunschArt({ kennung: 'k-1' })).toBeNull();
    expect(buehnenWunschArt(null)).toBeNull();
  });
});

describe('Prüfer: der eigene Datensatz in seiner Sicht', () => {
  it('jede Art ergibt ein Ziel mit Adresse über WEG', async () => {
    expect(prozessId).not.toBe('');
    const gesehen = new Set<string>();
    for (const [art, kennung, sicht] of eigene()) {
      const g = await S.buehnenZielAusEingabe({ art, kennung, warum: 'ansehen' }, { ...wer('anna', sicht), nurBusiness: false });
      expect(g, `${art} ${kennung} ${sicht}`).not.toBeNull();
      expect(g!.ziel.href.startsWith('/os'), art).toBe(true);
      expect(g!.ziel.href, art).toContain(`space=${sicht}`);
      expect(g!.ziel.id).toBe(`${art}:${kennung}`);
      expect(g!.neutral).toBe(BUEHNEN_DATENSATZ[art].name);
      gesehen.add(art);
    }
    // Keine Art des Katalogs bleibt ungeprüft.
    expect(gesehen).toEqual(new Set(BUEHNEN_ARTEN));
  });
  it('der Termin öffnet den Kalender an seinem Tag, das Projekt seinen Space, die Rechnung der Selbstständigkeit ihren Ort unter Privat', async () => {
    const t = await S.buehnenAdresseFuer({ seite: 'termin', kennung: 'u-kunde' }, wer('anna', 'business'));
    expect(t!.href).toContain('tag=2026-10-07'); expect(t!.href).toContain('termin=u-kunde');
    const p = await S.buehnenAdresseFuer({ seite: 'projekt', kennung: 'p-biz' }, wer('anna', 'business'));
    expect(p!.href).toContain('s=kdv'); expect(p!.href).toContain('p=p-biz');
    const r = await S.buehnenAdresseFuer({ seite: 'rechnung', kennung: 're-priv' }, wer('anna', 'privat'));
    expect(r!.href).toContain('space=privat'); expect(r!.href).toContain('re=re-priv');
    expect((await S.buehnenAdresseFuer({ seite: 'rechnung', kennung: 're-biz' }, wer('anna', 'business')))!.href).toContain('r=re-biz');
  });
  it('die andere Person im Haushalt sieht das Gemeinsame und ihr Eigenes', async () => {
    for (const [art, kennung, sicht] of [['kontakt', 'k-1', 'business'], ['aufgabe', 't-geheim', 'privat'], ['ziel', 'z-ben', 'privat'], ['meilenstein', 'm-ben', 'privat'], ['notiz', 'make/Make.Claude/01. Business/Tagebuch.md', 'privat'], ['termin', 'u-ben', 'privat']] as const) {
      expect(await S.datensatzFund(art, kennung, wer('ben', sicht)), `${art} ${kennung}`).not.toBeNull();
    }
  });
});

describe('Prüfer: kein Ziel — immer dasselbe null', () => {
  const kein = async (art: BuehnenArt, kennung: string, person: string, sicht: BuehnenSicht | null, warum: string) => {
    expect(await S.buehnenZielAusEingabe({ art, kennung }, { person, sicht, nurBusiness: null }), `${warum}: ${art} ${kennung} ${person} ${sicht}`).toBeNull();
    expect(await S.buehnenAdresseFuer({ seite: art, kennung }, { person, sicht }), warum).toBeNull();
  };
  it('fremder Haushalt, unbekannte Person, Team-Konto, ohne Person, ohne Sicht', async () => {
    for (const [art, kennung, sicht] of eigene()) {
      await kein(art, kennung, 'gast', sicht, 'fremder Haushalt');
      await kein(art, kennung, 'niemand', sicht, 'unbekannt');
      await kein(art, kennung, 'team', sicht, 'Team-Konto');
      await kein(art, kennung, '', sicht, 'ohne Person');
      await kein(art, kennung, 'anna', null, 'ohne Sicht');
    }
  });
  it('die andere Sicht: jeder Datensatz fehlt im Modus, in den er nicht gehört', async () => {
    for (const [art, kennung, sicht] of eigene()) if (!IN_BEIDEN.has(art)) await kein(art, kennung, 'anna', sicht === 'privat' ? 'business' : 'privat', 'andere Sicht');
  });
  it('A5a: Tag und Woche nur im Fenster und nur als echter Tag bzw. Montag; Kapazität nur für Personen der Sicht', async () => {
    expect(await S.datensatzFund('kalender-tag', '2026-10-07', wer('anna', 'privat'))).not.toBeNull();
    for (const [art, kennung] of [['kalender-tag', '2030-01-01'], ['kalender-tag', 'gestern'], ['woche', '2026-10-13'], ['kapazitaet', 'konto-niemand']] as const) {
      expect(await S.datensatzFund(art, kennung, wer('anna', 'business')), `${art} ${kennung}`).toBeNull();
    }
  });
  it('Konto „nur Business“: nichts im Modus Privat, nichts aus der Privat-Einheit, keine Firmen-Akte', async () => {
    for (const [art, kennung, sicht] of eigene()) if (sicht === 'privat') await kein(art, kennung, 'partner', 'privat', 'nur Business in Privat');
    await kein('deal', 'd-priv', 'partner', 'business', 'Deal der Privat-Einheit');
    await kein('gesellschaft', 'g-1234', 'partner', 'business', 'Firmen-Akte');
    for (const [art, kennung] of [['pflichten', 'g-1234'], ['beschluss', 'bs-beispiel-1'], ['vertrag', 'vt-beispiel-1'], ['risiken', 'g-1234'], ['pflichtdokumente', 'g-1234'], ['schutz', 'g-1234']] as const) await kein(art, kennung, 'partner', 'business', 'Firmen-Akte (A6)');
    await kein('aufgabe', 't-priv', 'partner', 'business', 'Privat-Aufgabe');
    // Was zum Business gehört, sieht die Rolle.
    expect(await S.datensatzFund('kontakt', 'k-1', wer('partner', 'business'))).not.toBeNull();
    expect(await S.datensatzFund('deal', 'd-1', wer('partner', 'business'))).not.toBeNull();
  });
  it('„nur ich“, eigene Ziele, private Notiz und maskierter Termin einer ANDEREN Person', async () => {
    for (const [art, kennung] of [['aufgabe', 't-geheim'], ['ziel', 'z-ben'], ['meilenstein', 'm-ben'], ['notiz', 'make/Make.Claude/01. Business/Tagebuch.md'], ['termin', 'u-ben'], ['routine', 'ro-ben']] as const) {
      await kein(art, kennung, 'anna', 'privat', 'gehört der anderen Person');
      await kein(art, kennung, 'anna', 'business', 'gehört der anderen Person');
    }
  });
  it('Gegenprüfung 18.12.: Routinen nur Privat — eine Business-Routine gibt es auf der Bühne in keinem Modus', async () => {
    expect(BUEHNEN_DATENSATZ.routine.bereich).toBe('privat');
    await kein('routine', 'ro-biz', 'anna', 'privat', 'Business-Routine');
    await kein('routine', 'ro-biz', 'anna', 'business', 'Business-Routine');
    expect((await S.buehnenAdresseFuer({ seite: 'routine', kennung: 'ro-1' }, wer('anna', 'privat')))!.href).toContain('r=ro-1');
    expect(await S.datensatzFund('routine', 'ro-ben', wer('ben', 'privat'))).not.toBeNull();
  });
  it('Art.-18-Kontakt: nicht als Akte, nicht über die Suche', async () => {
    await kein('kontakt', 'k-2', 'anna', 'business', 'Art. 18');
    await kein('kontakt', 'k-2', 'ben', 'business', 'Art. 18');
    expect(await S.datensatzSuchen('kontakt', 'Gunda Sperrfeld', wer('anna', 'business'))).toBeNull();
    expect(await S.oeffnenAufloesen('öffne Kontakt Gunda Sperrfeld', { ...wer('anna', 'business'), nurBusiness: false })).toBeNull();
  });
  it('unbekannte Kennung, unbekannte Art, kaputte Eingabe — neutral, derselbe Satz für alles', async () => {
    for (const art of BUEHNEN_ARTEN) await kein(art, 'gibt-es-nicht-4711', 'anna', BUEHNEN_DATENSATZ[art].bereich === 'privat' ? 'privat' : 'business', 'unbekannte Kennung');
    const k = { ...wer('anna', 'business'), nurBusiness: false };
    expect(await S.buehnenZielAusEingabe({ art: 'kontakt' }, k)).toBeNull();
    expect(await S.buehnenZielAusEingabe({ kennung: 'k-1' }, k)).toBeNull();
    expect(await S.buehnenZielAusEingabe({ art: 'passwort', kennung: 'k-1' }, k)).toBeNull();
    expect(await S.buehnenZielAusEingabe({ art: 'kontakt', kennung: { $ne: null } }, k)).toBeNull();
    // Mit `art` zählt NUR der Datensatz — eine mitgeschickte Seite rettet eine abgelehnte Kennung nicht.
    expect(await S.buehnenZielAusEingabe({ seite: 'kalender', art: 'kontakt', kennung: 'k-2' }, k)).toBeNull();
    expect(DATENSATZ_NICHT_DA).not.toMatch(/gesperrt|eingeschränkt|Art\. 18|fremd|Haushalt|privat/i);
  });
});

describe('24.12.: Lead, Besuch, Planposten, Zahlung, Thread — Gegenproben', () => {
  const nichts = async (art: BuehnenArt, kennung: string, person: string, sicht: BuehnenSicht, warum: string) =>
    expect(await S.datensatzFund(art, kennung, wer(person, sicht)), `${warum}: ${art} ${kennung} ${person} ${sicht}`).toBeNull();
  it('Lead: kein Lead für den Art.-18-Kontakt; ein normales Event ist kein Besuch, ein Besuch auch als Event erreichbar', async () => {
    await nichts('lead', 'k-2', 'anna', 'business', 'Art. 18');
    await nichts('besuch', 'ev-1', 'anna', 'business', 'kein Netzwerken-Event');
    expect(await S.datensatzFund('event', 'ev-nw', wer('anna', 'business'))).not.toBeNull();
    expect((await S.buehnenAdresseFuer({ seite: 'lead', kennung: 'f-1' }, wer('anna', 'business')))!.href).toContain('k=f-1');
    expect((await S.buehnenAdresseFuer({ seite: 'besuch', kennung: 'ev-nw' }, wer('anna', 'business')))!.href).toContain('k=ev-nw');
  });
  it('Planposten und Zahlung: nur Business, nie die Privat-Einheit, nie die Eröffnung, nie ohne privaten Finanzzugang', async () => {
    await nichts('planposten', 'pp-priv', 'anna', 'business', 'Privat-Einheit');
    await nichts('zahlung', 'za-priv', 'anna', 'business', 'Privat-Einheit');
    await nichts('zahlung', 'er-1', 'anna', 'business', 'Eröffnung ohne Adresse mit Kennung');
    await nichts('planposten', 'pp-biz', 'partner', 'business', 'nur Business (kein Finanzzugang)');
    await nichts('zahlung', 'za-biz', 'partner', 'business', 'nur Business (kein Finanzzugang)');
    expect(await S.datensatzFund('planposten', 'pp-biz', wer('ben', 'business'))).not.toBeNull();
    const z = await S.buehnenZielAusEingabe({ art: 'zahlung', kennung: 'za-biz' }, { ...wer('anna', 'business'), nurBusiness: false });
    expect(z!.ziel.href).toContain('z=za-biz');
    // Titel = eigene Bezeichnung, nie der Empfänger.
    expect(z!.ziel.titel).toBe('Zahlung · Werkzeug-Abo');
    expect(JSON.stringify(z)).not.toMatch(/Sperrfeld|Gunda/);
    expect((await S.buehnenAdresseFuer({ seite: 'planposten', kennung: 'pp-biz' }, wer('anna', 'business')))!.href).toContain('p=pp-biz');
  });
  it('Thread: nur eigene, nur im eigenen Bereich, ohne Bereich nirgends, vertraulich ohne Titel', async () => {
    await nichts('thread', faden.ben, 'anna', 'privat', 'Thread der anderen Person');
    await nichts('thread', faden.ben, 'anna', 'business', 'Thread der anderen Person');
    expect(await S.datensatzFund('thread', faden.ben, wer('ben', 'privat'))).not.toBeNull();
    await nichts('thread', faden.ohne, 'anna', 'business', 'ohne Bereich');
    await nichts('thread', faden.ohne, 'anna', 'privat', 'ohne Bereich');
    const v = await S.buehnenZielAusEingabe({ art: 'thread', kennung: faden.vertraulich }, { ...wer('anna', 'business'), nurBusiness: false });
    expect(v!.ziel.titel).toBe('Thread');
    expect(v!.ziel.href).toContain(`f=${faden.vertraulich}`);
    expect(JSON.stringify(v)).not.toMatch(/Sperrfeld|Gunda/);
  });
});

describe('Titel: fremder Text bleibt draußen, Art.-18-Namen erscheinen nie', () => {
  it('ans Modell geht nur die Art; ein Datensatz an einem eingeschränkten Kontakt oder mit dessen Namen trägt nur die Art als Titel', async () => {
    const k = { ...wer('anna', 'business'), nurBusiness: false };
    const normal = await S.buehnenZielAusEingabe({ art: 'deal', kennung: 'd-1' }, k);
    expect(normal!.ziel.titel).toBe('Deal · Retainer Beispiel');
    expect(normal!.neutral).toBe('Deal');
    for (const [art, kennung] of [['deal', 'd-2'], ['deal', 'd-3'], ['aufgabe', 't-name']] as const) {
      const g = await S.buehnenZielAusEingabe({ art, kennung }, k);
      expect(g, kennung).not.toBeNull();
      expect(g!.ziel.titel, kennung).toBe(BUEHNEN_DATENSATZ[art].name);
      expect(JSON.stringify(g), kennung).not.toMatch(/Sperrfeld|Gunda/);
    }
    // Die Rechnung nennt nur ihre Nummer, nie den Kunden.
    const r = await S.buehnenZielAusEingabe({ art: 'rechnung', kennung: 're-biz' }, k);
    expect(r!.ziel.titel).toBe('Rechnung · RE-2026-007');
  });
  it('rein: Name ganz oder Nachname als ganzes Wort → leer; alles andere bleibt', () => {
    const namen = [{ voll: 'gunda sperrfeld', nach: 'sperrfeld' }];
    expect(S.titelOhneGesperrte('Rückruf Gunda Sperrfeld', namen)).toBe('');
    expect(S.titelOhneGesperrte('Angebot für SPERRFELD (Entwurf)', namen)).toBe('');
    expect(S.titelOhneGesperrte('Sperrfelder Straße ausmessen', namen)).toBe('Sperrfelder Straße ausmessen');
    expect(S.titelOhneGesperrte('Angebot schreiben', namen)).toBe('Angebot schreiben');
  });
});

describe('Feste Seiten bleiben, wie sie sind', () => {
  it('`seite` ohne art/kennung läuft über buehnenZiel; ein Ablauf-Ziel ohne Kennung ebenso', async () => {
    const g = await S.buehnenZielAusEingabe({ seite: 'kalender', warum: 'Woche' }, { ...wer('anna', 'business'), nurBusiness: false });
    expect(g!.ziel).toMatchObject({ id: 'kalender', warum: 'Woche' });
    expect(g!.neutral).toBe(g!.ziel.titel);
    expect((await S.buehnenAdresseFuer({ seite: 'kalender' }, wer('anna', 'business')))!.href).toContain('/os/kalender');
    // Sicht und Konto gelten weiter: keine Privat-Seite in Business, nichts für fremde Haushalte, nichts in Privat für „nur Business“.
    expect(await S.buehnenAdresseFuer({ seite: 'finanzen' }, wer('anna', 'business'))).toBeNull();
    expect(await S.buehnenAdresseFuer({ seite: 'kalender' }, wer('gast', 'business'))).toBeNull();
    expect(await S.buehnenAdresseFuer({ seite: 'kalender' }, wer('partner', 'privat'))).toBeNull();
    expect(await S.buehnenAdresseFuer({ seite: 'gibt-es-nicht' }, wer('anna', 'business'))).toBeNull();
  });
});

describe('„öffne <Art> <Name>“ ohne Modell', () => {
  it('zerlegt den Befehl (rein): Art-Wort, Name, mehrere Ziele, Seiten ohne Art', () => {
    expect(oeffnenWunsch('Öffne Kontakt Erika Beispiel')).toEqual([{ art: 'kontakt', name: 'Erika Beispiel' }]);
    expect(oeffnenWunsch('zeig mir den Deal „Retainer Beispiel“ bitte')).toEqual([{ art: 'deal', name: 'Retainer Beispiel' }]);
    expect(oeffnenWunsch('öffne die Akte von Erika Beispiel und Kalender')).toEqual([{ art: 'kontakt', name: 'Erika Beispiel' }, { name: 'Kalender' }]);
    expect(oeffnenWunsch('öffne Rechnung RE-2026-007.')).toEqual([{ art: 'rechnung', name: 'RE-2026-007' }]);
    expect(oeffnenWunsch('öffne Aufgaben')).toEqual([{ name: 'Aufgaben' }]);
    expect(oeffnenWunsch('Wie läuft der Deal Retainer?')).toBeNull();
    // Die Oberfläche löst weiter nur Seiten selbst auf — ein Datensatz-Befehl ist für sie kein Treffer.
    expect(oeffnenBefehl('öffne Kontakt Erika Beispiel', 'business')).toBeNull();
    expect(oeffnenBefehl('öffne Kalender', 'business')?.[0].id).toBe('kalender');
  });
  it('löst nur Eindeutiges auf — über dieselben Prüfer', async () => {
    const k = { ...wer('anna', 'business'), nurBusiness: false };
    const eins = await S.oeffnenAufloesen('öffne Kontakt Erika Beispiel', k);
    expect(eins).toHaveLength(1);
    expect(eins![0].ziel.id).toBe('kontakt:k-1');
    expect(eins![0].neutral).toBe('Kontakt');
    const zwei = await S.oeffnenAufloesen('zeig mir den Deal Retainer Beispiel und Kalender', k);
    expect(zwei!.map(z => z.ziel.id)).toEqual(['deal:d-1', 'kalender']);
    expect((await S.oeffnenAufloesen('öffne Rechnung RE-2026-007', k))![0].ziel.id).toBe('rechnung:re-biz');
    expect((await S.oeffnenAufloesen('öffne Deal d-1', k))![0].ziel.id).toBe('deal:d-1');
    // Mehrdeutig („Beispiel“ steckt in zwei Kontakten? nein — ganze Wörter: nur einer) und wirklich mehrdeutig:
    expect(await S.oeffnenAufloesen('öffne Kontakt Erik', k)).not.toBeNull();
    expect(await S.oeffnenAufloesen('öffne Deal Beispiel und Kontakt Unbekannt', k)).toBeNull();
    // Reine Seiten-Befehle und Fragen bleiben bei der Oberfläche bzw. beim Modell.
    expect(await S.oeffnenAufloesen('öffne Kalender', k)).toBeNull();
    expect(await S.oeffnenAufloesen('Was macht der Deal Retainer?', k)).toBeNull();
    // Andere Sicht, fremder Haushalt: nichts.
    expect(await S.oeffnenAufloesen('öffne Kontakt Erika Beispiel', { ...wer('anna', 'privat'), nurBusiness: false })).toBeNull();
    expect(await S.oeffnenAufloesen('öffne Kontakt Erika Beispiel', { ...wer('gast', 'business'), nurBusiness: null })).toBeNull();
    expect(await S.oeffnenAufloesen('öffne Aufgabe Überraschung planen', { ...wer('anna', 'privat'), nurBusiness: false })).toBeNull();
    expect((await S.oeffnenAufloesen('öffne Aufgabe Überraschung planen', { ...wer('ben', 'privat'), nurBusiness: false }))![0].ziel.id).toBe('aufgabe:t-geheim');
  });
});

describe('Werkzeug ansicht_zeigen', () => {
  it('kennt art + kennung im Schema; die Eingabe besteht die Vertragsprüfung, Unbekanntes nicht', async () => {
    const [{ ansichtZeigenDef }, { pruefeEingabe }] = await Promise.all([import('@/lib/manni/werkzeug-defs'), import('@/lib/werkzeuge/schema')]);
    const schema = ansichtZeigenDef().input_schema as { properties: Record<string, { enum?: string[] }>; required: string[] };
    expect(new Set(schema.properties.art.enum)).toEqual(new Set(BUEHNEN_ARTEN));
    expect(schema.properties.kennung).toBeTruthy();
    expect(pruefeEingabe(schema, { art: 'kontakt', kennung: 'k-1' })).toEqual({ ok: true });
    expect(pruefeEingabe(schema, { seite: 'kalender' })).toEqual({ ok: true });
    expect(pruefeEingabe(schema, { art: 'passwort', kennung: 'k-1' }).ok).toBe(false);
    expect(pruefeEingabe(schema, { art: 'kontakt', kennung: 'k-1', href: '/os/irgendwo' }).ok).toBe(false);
  });
  it('die Chat-Route prüft über die eine Stelle und gibt dem Modell nie den Titel', async () => {
    const { readFileSync } = await import('node:fs');
    const route = readFileSync(path.join(process.cwd(), 'app/api/kimmi/route.ts'), 'utf8');
    expect(route).toContain('buehnenZielAusEingabe');
    expect(route).toContain('oeffnenAufloesen');
    expect(route).not.toMatch(/Auf der Bühne geöffnet: \$\{ziel\.titel\}/);
    expect(route).not.toMatch(/buehnenZiel\(/);
  });
});
