// ─── Follow-up-Regel von Ende zu Ende (19.12., lib/crm/followup-regel-server.ts, lib/manni/followup-regel-werkzeuge.ts) ─────────────
// Dokumentierte Ausnahme von Regel 3 — die Wächter: ohne Klick-Freigabe kein Versand; Dienstweg/Kanal/Wort gibt nicht frei; geänderter Text bzw.
// Empfänger → kein Versand (Karte); Art. 18 / Werbesperre → kein Versand, keine Karte; Antwort da → kein Versand; Antwort-Prüfung unmöglich → kein
// Versand; zweimal fällig → einmal gesendet; Schalter aus → Karte statt Versand; außerhalb des Fensters, Not-Aus, Tagesgrenze → nichts; abgebrochen →
// nichts; eine andere Person sieht die Regel nicht und bricht sie nicht ab; „nur Business“-Konto legt keine an; Schalter nur Inhaber per Sitzung.
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid); Senden gemockt (kein Netz, kein Versand).
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-followup-regel-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-followup-regel';
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_ADRESSE = 'https://os.example.invalid';
process.env.MAKE_OS_PEPPER = 'pruef-pepper-followup-regel-0123456789abcdef';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

let sendeAntwort: { status: number; body: Record<string, unknown> } = { status: 200, body: { ok: true } };
let sendeWirft = false;
const inboxSenden = vi.fn(async (_person: string, _b: Record<string, unknown>, _wer?: unknown, _opt?: unknown) => { if (sendeWirft) throw new Error('Leitung weg'); return sendeAntwort; });
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden }));
const melde = vi.fn(async (_m: Record<string, unknown>) => {});
vi.mock('@/lib/meldungen/melden', () => ({ melde }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

const HAUS = 'haus-fr';
const J = '2026-10-01T10:00:00.000Z';
const PF = 'pf-11111111-1111-4111-8111-111111111111';
const PF_PRIVAT = 'pf-22222222-2222-4222-8222-222222222222';
const WERKZEUG = 'followup_regel_vorbereiten';
const TEXT1 = 'Guten Tag,\n\nich wollte kurz nachfragen, ob das Angebot so für Sie passt.\n\nBeste Grüße\nAnna';
const TEXT2 = 'Guten Tag,\n\nein letzter Anlauf von meiner Seite — melden Sie sich gern.\n\nBeste Grüße\nAnna';
const STUFEN = [{ tage: 3, betreff: 'Kurze Rückfrage zum Angebot', text: TEXT1 }];
const ZWEI = [...STUFEN, { tage: 7, betreff: 'Noch einmal zum Angebot', text: TEXT2 }];

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const KONTAKTE = () => [
  kontakt('c-erika1', 'Erika'),
  kontakt('c-sperre1', 'Sven', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
  kontakt('c-art18', 'Arne', { eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'anna' } }),
];
const postfach = (id: string, bereich: string | null, name: string) => ({ id, quelle: 'imap', bereich, anzeigename: name, adresse: `${name.toLowerCase().replace(/[^a-z]/g, '')}@example.invalid`, angelegtAm: J });

const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });
let db: typeof import('@/lib/store/local-db');
let S: typeof import('@/lib/crm/followup-regel-server');
type Regel = import('@/lib/crm/followup-regel').FollowupRegel;
type Bestand = import('@/lib/crm/followup-regel').RegelBestand;
type Karte = import('@/lib/manni/stapel').Vorschlag;
const BESTAND = `followup-regeln--${HAUS}`;

const aus = async (werkzeug: string, eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(werkzeug, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const karten = async (werkzeug = WERKZEUG): Promise<Karte[]> => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === werkzeug);
const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};
const standVon = async (id: string) => { const s = await import('@/lib/manni/stapel'); return s.vorschlagStand((await s.hole(id))!); };
const bestand = async (): Promise<Bestand> => (await db.loadJson<Bestand>(BESTAND)) ?? { v: 1, regeln: [] };
const regelAendern = async (id: string, f: (r: Regel) => Regel) => { const b = await bestand(); await db.saveJson(BESTAND, { ...b, regeln: b.regeln.map(r => (r.id === id ? f(r) : r)) }); };
const kartei = async () => (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte;
const karteiAendern = async (id: string, f: (k: Record<string, unknown>) => Record<string, unknown>) => db.saveJson('kontakte', { kontakte: (await kartei()).map(k => (k.id === id ? f(k) : k)) });
const followups = async () => ((await db.loadJson<{ followups?: Record<string, unknown>[] }>('crm'))?.followups ?? []);
const schalter = async (an: boolean) => { const b = await bestand(); await db.saveJson(BESTAND, { ...b, schalter: { an, seit: J, von: 'anna' } }); };
/** Ein Zeitpunkt am Stichtag der Stufe, mitten im Sendefenster (10:30 bzw. 11:30 Uhr Berlin). */
const amStichtag = (r: Regel, nr = 1, uhr = '09:30') => new Date(`${r.stufen[nr - 1].faellig}T${uhr}:00.000Z`);
/** Der Spiegel des Absender-Postfachs: frisch abgeglichen zum Zeitpunkt `at`, mit den Köpfen `koepfe`. */
const spiegel = async (at: Date | null, koepfe: Record<string, unknown>[] = []) => db.saveJson('imap-stand--anna', {
  v: 1, person: 'anna', postfaecher: at ? { [PF]: { ordner: {}, at: at.toISOString() } } : {}, koepfe: Object.fromEntries(koepfe.map((k, i) => [`${PF}:e:1:${i + 1}`, { id: `${PF}:e:1:${i + 1}`, postfachId: PF, threadId: `t${i}`, labels: [], ausschnitt: '', betreff: 'Re: Angebot', ...k }])),
});

/** Karte vorbereiten und per Klick aus Annas Sitzung freigeben → die angelegte Regel. */
const regelPerKlick = async (stufen: Record<string, unknown>[] = STUFEN, extra: Record<string, unknown> = {}): Promise<Regel> => {
  const lauf = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen, ...extra });
  expect(lauf.ok, lauf.text).toBe(true);
  const [v] = await karten();
  const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
  expect(r.status, JSON.stringify(r.json)).toBe(200);
  const regel = (await bestand()).regeln.find(x => x.freigabe.karte === v.id)!;
  expect(regel).toBeTruthy();
  return regel;
};
/** Regel mit eingeschalteter Automatik, frischem Spiegel am Stichtag. */
const bereit = async (stufen: Record<string, unknown>[] = STUFEN) => {
  await schalter(true);
  const r = await regelPerKlick(stufen);
  const jetzt = amStichtag(r);
  await spiegel(jetzt);
  return { r, jetzt };
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' }), konto('k4', 'carl', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  await db.saveJson('tasks', { tasks: [], projects: [] });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' }] });
  await db.saveJson('postfaecher--ben', { v: 1, postfaecher: [postfach('pf-44444444-4444-4444-8444-444444444444', 'ug', 'Ben Business')] });
  await db.saveJson('postfaecher--carl', { v: 1, postfaecher: [postfach('pf-55555555-5555-4555-8555-555555555555', 'ug', 'Carl Business')] });
  S = await import('@/lib/crm/followup-regel-server');
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  await stapelLeeren();
  inboxSenden.mockClear(); melde.mockClear();
  sendeWirft = false;
  sendeAntwort = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'probebusiness@example.invalid', id: 'gesendet-1', messageId: '<m1@example.invalid>', threadId: 't-neu' } };
  await db.saveJson('kontakte', { kontakte: KONTAKTE() });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }] });
  await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF, 'ug', 'Probe Business'), postfach(PF_PRIVAT, 'privat', 'Privat')] });
  await db.saveJson(BESTAND, { v: 1, regeln: [] });
  await db.saveJson(`agenten-einstellung--${HAUS}`, { heads: {} });
  await spiegel(new Date());
  S._taktZuruecksetzen();
});

describe('Vertrag und Werkzeug-Wahl', () => {
  it('Verträge: Vorbereiten = nur Vorschlag, Lage = lesen, Abbrechen = intern; alle nur Business, KI-Kategorie CRM; kein Feld für eine Adresse', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon(WERKZEUG)).toMatchObject({ rechteklasse: 'vorschlag', bereich: 'business', risiko: 'frei' });
    expect(vertragVon('followup_regeln_lage')).toMatchObject({ rechteklasse: 'lesen', bereich: 'business' });
    expect(vertragVon('followup_regel_abbrechen')).toMatchObject({ rechteklasse: 'intern', bereich: 'business' });
    expect((await import('@/lib/datenschutz/ki-werkzeuge')).kategorieVonWerkzeug(WERKZEUG, 'kontakte')).toBe('crm');
    const felder = Object.keys((vertragVon(WERKZEUG)!.eingabe as { properties: Record<string, unknown> }).properties);
    expect(felder.sort()).toEqual(['ab', 'kontakt', 'nur_werktags', 'postfach', 'stufen']);
  });
  it('Business bietet es bei der Regel-Absicht an — der Modus Privat nie; ein gewöhnlicher Zug bekommt es nicht', async () => {
    const { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_DIREKT, MANNI_GRENZE, MANNI_BUEHNE } = await import('@/lib/manni/werkzeug-wahl');
    const { werkzeugBereichImModus } = await import('@/lib/manni/modus');
    const alle = new Set(MANNI_DIREKT);
    expect(MANNI_BEREICHE.filter(b => b.werkzeuge.includes(WERKZEUG)).map(b => b.id)).toEqual(['followup-regel']);
    expect(werkzeugBereichImModus('followup-regel', 'business')).toBe(true);
    expect(werkzeugBereichImModus('followup-regel', 'privat')).toBe(false);
    for (const text of ['Schick ihm nach 3 Tagen ein Follow-up, falls er nicht antwortet', 'Wenn sie sich bis Freitag nicht meldet, fass automatisch nach', 'Leg eine Follow-up-Regel für den Kontakt an', 'Schreib ihr in 5 Tagen eine Mail zum Angebot', 'Welche Follow-ups laufen gerade?']) {
      const b = manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' });
      expect(b.namen, text).toContain(WERKZEUG);
      expect(b.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
      expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'privat' }).namen, text).not.toContain(WERKZEUG);
    }
    for (const text of ['Wie steht die Pipeline?', 'Welche Mails sind neu?', 'Schreib ihr eine Mail, dass das Angebot noch gilt']) expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' }).namen, text).not.toContain(WERKZEUG);
  });
});

describe('Vorbereiten: nur eine Karte — keine Regel, kein Versand', () => {
  it('die Karte sagt unübersehbar, was am Stichtag geschieht, und zeigt den ganzen Text; Rechte „aussen“, Bereich Business', async () => {
    await schalter(true);
    const lauf = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: ZWEI });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.gestapelt).toBe(true);
    const [v] = await karten();
    expect(v).toMatchObject({ gruppe: 'kontakte', person: 'anna', status: 'offen', rechte: 'aussen', bereich: 'business', bezug: { art: 'followup-regel', id: 'c-erika1' } });
    expect(v.nachher).toMatch(/WIRD AM \d\d\.\d\d\.\d{4} und am \d\d\.\d\d\.\d{4} AUTOMATISCH GESENDET, wenn bis dahin keine Antwort da ist/);
    for (const t of [TEXT1, TEXT2, 'Kurze Rückfrage zum Angebot', 'Noch einmal zum Angebot', 'Erika Beispiel', 'erika@example.invalid', 'Probe Business']) expect(v.nachher).toContain(t);
    expect(v.eingabe).toMatchObject({ betreff: 'Kurze Rückfrage zum Angebot', text: TEXT1, betreff_2: 'Noch einmal zum Angebot', text_2: TEXT2, _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF, _tage: [3, 7], _automatik: true });
    // Der Titel steht dauerhaft in den Entscheidungen: ohne Namen, Adresse, Betreff.
    expect(v.titel).not.toMatch(/Erika|example\.invalid|Rückfrage/);
    // An das Modell: nur Kennungen und die maskierte Adresse.
    expect(lauf.text).toContain('NICHT GESENDET');
    expect(lauf.text).not.toMatch(/erika@example\.invalid|Erika|Rückfrage|nachfragen/);
    // Nichts angelegt, nichts gesendet, kein Follow-up.
    expect((await bestand()).regeln).toHaveLength(0);
    expect(await followups()).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
    // Auch ein Lauf des Takts ändert daran nichts — ohne Klick gibt es keine Regel.
    await S.regelnAbarbeiten(new Date(Date.now() + 30 * 864e5));
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Schalter aus (Vorgabe): die Karte sagt „als Karte zum Klick“, nicht „automatisch gesendet“', async () => {
    const lauf = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN });
    expect(lauf.ok).toBe(true);
    const [v] = await karten();
    expect(v.nachher).toContain('ALS KARTE ZUM KLICK VORGELEGT');
    expect(v.nachher).not.toContain('AUTOMATISCH GESENDET');
    expect(v.eingabe._automatik).toBe(false);
    expect(lauf.text).toContain('AUSGESCHALTET');
  });
  it('Art. 18, Werbesperre, freie Adresse, Platzhalter, Privat-Postfach, Sicht Privat → abgelehnt, keine Karte', async () => {
    expect((await aus(WERKZEUG, { kontakt: 'c-art18', stufen: STUFEN })).ergebnis.klasse).toBe('sperre');
    expect((await aus(WERKZEUG, { kontakt: 'c-sperre1', stufen: STUFEN })).ergebnis.klasse).toBe('sperre');
    expect((await aus(WERKZEUG, { kontakt: 'erika@example.invalid', stufen: STUFEN })).ergebnis.klasse).toBe('eingabe');
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 3, betreff: 'x', text: 'Hallo {{vorname}}' }] })).ok).toBe(false);
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN, postfach: PF_PRIVAT })).ok).toBe(false);
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN }, { sicht: 'privat' })).ok).toBe(false);
    const { FOLLOWUP_REGEL_WERKZEUGE, REGEL_NUR_KONTAKT } = await import('@/lib/manni/followup-regel-werkzeuge');
    for (const f of ['an', 'cc', 'email', 'adresse', 'empfaenger']) expect(await FOLLOWUP_REGEL_WERKZEUGE[WERKZEUG].lauf({ kontakt: 'c-erika1', stufen: STUFEN, [f]: 'jemand@example.invalid' }, 'http://test', 'anna', { sicht: 'business' }), f).toMatchObject({ ok: false, klasse: 'eingabe', meldung: REGEL_NUR_KONTAKT });
    expect(await karten()).toHaveLength(0);
  });
  it('fremder Haushalt und Konto „nur Business“ bekommen keine Karte', async () => {
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN }, { person: 'gast' })).ok).toBe(false);
    const { REGEL_NUR_VOLL } = await import('@/lib/manni/followup-regel-werkzeuge');
    const carl = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN }, { person: 'carl' });
    expect(carl.ok).toBe(false);
    expect(carl.text).toBe(REGEL_NUR_VOLL);
    expect(await karten()).toHaveLength(0);
  });
});

describe('Freigabe: nur der Klick der Person in ihrer eigenen Sitzung', () => {
  it('Dienstweg, Ja per Wort, ohne Stand, andere Person, fremder Haushalt → nicht freigegeben, keine Regel', async () => {
    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN });
    const [v] = await karten();
    const stand = await standVon(v.id);
    expect(await stapelPost(dienst('anna'), { id: v.id, entscheidung: 'freigeben', stand })).toMatchObject({ status: 403, json: { code: 'nur-sitzung' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' })).toMatchObject({ status: 409, json: { code: 'nur-klick' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben' })).toMatchObject({ status: 409, json: { code: 'stand-fehlt' } });
    expect((await stapelPost(sitzung('ben'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBeGreaterThanOrEqual(403);
    expect((await stapelPost(sitzung('gast'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBe(403);
    // Die Sammelfreigabe nimmt sie nie mit.
    await stapelPost(sitzung('anna'), { alle: true, space: 'business' });
    expect((await bestand()).regeln).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
    // Auch am Schutz der Route vorbei: die Art selbst verlangt die Sitzung.
    const { FOLLOWUP_REGEL_STAPEL_ART, REGEL_NUR_SITZUNG } = await import('@/lib/manni/followup-regel-werkzeuge');
    expect(await FOLLOWUP_REGEL_STAPEL_ART.freigeben(v, 'anna', {})).toMatchObject({ ok: false, status: 403, fehler: REGEL_NUR_SITZUNG });
    expect(await FOLLOWUP_REGEL_STAPEL_ART.freigeben(v, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect((await bestand()).regeln).toHaveLength(0);
  });
  it('der Klick legt die Regel an: Fingerabdruck je Stufe, Follow-up „mail“ am Stichtag, Entscheidung festgehalten — gesendet ist nichts', async () => {
    await schalter(true);
    const r = await regelPerKlick(ZWEI);
    expect(r).toMatchObject({ person: 'anna', kontaktId: 'c-erika1', an: 'erika@example.invalid', postfach: PF, zustand: 'aktiv', automatik: true, nurWerktags: true, freigabe: { von: 'anna' } });
    expect(r.stufen.map(s => [s.nr, s.tage, s.zustand])).toEqual([[1, 3, 'wartet'], [2, 7, 'wartet']]);
    const { abdruckStimmt } = await import('@/lib/crm/followup-regel');
    expect(r.stufen.every(s => abdruckStimmt(r, s))).toBe(true);
    const fu = await followups();
    expect(fu.map(f => [f.id, f.art, f.faellig, f.status, f.kontaktId])).toEqual(r.stufen.map(s => [s.followupId, 'mail', s.faellig, 'offen', 'c-erika1']));
    const karte = (await karten())[0];
    expect(karte).toMatchObject({ status: 'freigegeben', entschiedenVon: 'anna' });
    expect(inboxSenden).not.toHaveBeenCalled();
    // Ein zweiter Klick auf dieselbe Karte legt nichts doppelt an.
    await stapelPost(sitzung('anna'), { id: karte.id, entscheidung: 'freigeben', stand: await standVon(karte.id) });
    expect((await bestand()).regeln).toHaveLength(1);
  });
  it('„Ändern & freigeben“ ändert nur Betreff und Text — der Fingerabdruck gilt der GEÄNDERTEN Fassung; Empfänger/Postfach/Tage bleiben', async () => {
    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN });
    const [v] = await karten();
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id), eingabe: { ...v.eingabe, betreff: 'Meine Fassung', text: 'Guten Tag,\n\nmeine Fassung.', _an: ['jemand@anders.invalid'], _kontakt: 'c-sperre1', _tage: [1], _automatik: true } });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [regel] = (await bestand()).regeln;
    expect(regel).toMatchObject({ kontaktId: 'c-erika1', an: 'erika@example.invalid', automatik: false });
    expect(regel.stufen[0]).toMatchObject({ tage: 3, betreff: 'Meine Fassung', text: 'Guten Tag,\n\nmeine Fassung.' });
    const { stufenAbdruck } = await import('@/lib/crm/followup-regel');
    expect(regel.stufen[0].abdruck).toBe(stufenAbdruck({ betreff: 'Meine Fassung', text: 'Guten Tag,\n\nmeine Fassung.', kontaktId: 'c-erika1', an: 'erika@example.invalid', postfach: PF }));
  });
  it('seit dem Vorbereiten gesperrt (Art. 18) bzw. Adresse geändert → 409, keine Regel; Karte bleibt offen', async () => {
    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN });
    const [v] = await karten();
    await karteiAendern('c-erika1', k => ({ ...k, eingeschraenkt: { seit: '2026-10-03', grund: 'Antrag', von: 'anna' } }));
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(409);
    await karteiAendern('c-erika1', k => ({ ...k, eingeschraenkt: undefined, email: 'neu@example.invalid' }));
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(409);
    expect((await bestand()).regeln).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
  });
  it('die Automatik gilt nur, wenn die Karte sie angesagt hat UND der Schalter beim Klick an ist', async () => {
    // Karte sagt „automatisch“, beim Klick ist der Schalter aus → ohne Automatik.
    await schalter(true);
    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN });
    await schalter(false);
    const [v] = await karten();
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(200);
    expect((await bestand()).regeln[0].automatik).toBe(false);
  });
});

describe('Der Stichtag: gesendet wird genau der freigegebene Text — einmal', () => {
  it('alles stimmt → genau eine Mail mit dem wörtlichen Text aus dem Postfach der Person; Follow-up erledigt, Aktivität, Glocke ohne Inhalt, Protokoll', async () => {
    const { r, jetzt } = await bereit();
    // Vor dem Stichtag geschieht nichts.
    expect((await S.regelStufeAbarbeiten(r.id, new Date(jetzt.getTime() - 2 * 864e5))).art).toBe('nichts');
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('gesendet');
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    const [person, body, wer, opt] = inboxSenden.mock.calls[0];
    expect(person).toBe('anna');
    expect(body).toMatchObject({ neu: { postfach: PF, betreff: 'Kurze Rückfrage zum Angebot' }, an: [{ email: 'erika@example.invalid' }], uwgBestaetigt: false });
    // Der freigegebene Text wörtlich, darunter (erst beim Versand) der Abmelde-/Widerspruchshinweis — Sicherheitsprüfung 20.12.
    const { abmeldeLink } = await import('@/lib/datenschutz/abmelden');
    const ab = abmeldeLink('erika@example.invalid')!;
    expect(ab).not.toBeNull();
    expect(String(body.text).startsWith(TEXT1)).toBe(true);
    expect(body.text).toBe(S.mitAbmeldehinweis(TEXT1, ab.link));
    expect(String(body.text)).toContain(`Hier abmelden: ${ab.link}`);
    expect(wer).toMatchObject({ art: 'zoe', person: 'anna' });
    expect(opt).toMatchObject({ automatisch: true, listeAbmelden: { link: ab.link } });
    // Fingerabdruck und gespeicherter Text der Stufe bleiben unverändert (die Freigabe gilt weiter).
    expect((await bestand()).regeln[0].stufen[0]).toMatchObject({ text: TEXT1, abdruck: r.stufen[0].abdruck });
    const [nach] = (await bestand()).regeln;
    expect(nach).toMatchObject({ zustand: 'fertig' });
    expect(nach.stufen[0]).toMatchObject({ zustand: 'gesendet', messageId: '<m1@example.invalid>' });
    expect((await followups())[0]).toMatchObject({ id: r.stufen[0].followupId, status: 'erledigt' });
    const akt = ((await kartei()).find(k => k.id === 'c-erika1')!.aktivitaeten as Record<string, unknown>[]);
    expect(akt.some(a => a.art === 'mail' && a.von === 'anna')).toBe(true);
    // Glocke: an die Person, ohne Namen, Adresse, Betreff, Text.
    expect(melde).toHaveBeenCalled();
    for (const [m] of melde.mock.calls) { expect(m.an).toBe('anna'); expect(String(m.titel)).not.toMatch(/Erika|example\.invalid|Rückfrage|nachfragen/); }
    // Protokolle: wer freigegeben hat und dass gesendet wurde — nie der Text.
    const { ablageRoh } = await import('./stapel-hilfe');
    const protokoll = JSON.stringify(await ablageRoh('zoe-protokoll'));
    expect(protokoll).toContain('automatisch gesendet');
    expect(protokoll).toContain('freigegeben von anna');
    expect(protokoll).not.toMatch(/nachfragen|erika@example\.invalid/);
  });
  it('Sicherheitsprüfung 20.12.: ohne Abmeldelink (Adresse der Instanz fehlt) kein automatischer Versand — Karte zum Klick', async () => {
    const { r, jetzt } = await bereit();
    vi.stubEnv('MAKE_OS_ADRESSE', '');
    try {
      expect((await S.regelStufeAbarbeiten(r.id, jetzt))).toMatchObject({ art: 'karte', grund: S.OHNE_ABMELDELINK });
      expect(inboxSenden).not.toHaveBeenCalled();
    } finally { vi.unstubAllEnvs(); }
  });
  it('zweimal fällig (zwei Läufe, auch gleichzeitig, auch über den Takt) → einmal gesendet', async () => {
    const { r, jetzt } = await bereit();
    await Promise.all([S.regelStufeAbarbeiten(r.id, jetzt), S.regelStufeAbarbeiten(r.id, jetzt)]);
    await S.regelStufeAbarbeiten(r.id, new Date(jetzt.getTime() + 60_000));
    await S.followupRegelnImTakt(new Date(jetzt.getTime() + 120_000), { sofort: true });
    await S.regelnAbarbeiten(new Date(jetzt.getTime() + 864e5));
    expect(inboxSenden).toHaveBeenCalledTimes(1);
  });
  it('zwei Stufen: jede mit ihrem eigenen Text an ihrem Stichtag; nach der ersten läuft die Regel weiter', async () => {
    const { r, jetzt } = await bereit(ZWEI);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('gesendet');
    expect((await bestand()).regeln[0].zustand).toBe('aktiv');
    expect((await S.regelStufeAbarbeiten(r.id, new Date(jetzt.getTime() + 3_600_000))).art).toBe('nichts');
    const zwei = amStichtag(r, 2);
    await spiegel(zwei);
    expect((await S.regelStufeAbarbeiten(r.id, zwei)).art).toBe('gesendet');
    expect(inboxSenden).toHaveBeenCalledTimes(2);
    expect(inboxSenden.mock.calls[1][1]).toMatchObject({ neu: { betreff: 'Noch einmal zum Angebot' } });
    expect(String(inboxSenden.mock.calls[1][1].text).startsWith(TEXT2)).toBe(true);
    expect(String(inboxSenden.mock.calls[1][1].text)).toMatch(/Hier abmelden: https:\/\/os\.example\.invalid\/abmelden\/a1-[0-9a-f]{32}$/);
    expect((await bestand()).regeln[0].zustand).toBe('fertig');
  });
  it('geänderter Text bzw. Empfänger im Bestand → kein Versand; die Stufe liegt als Karte zum Klick bereit, die Regel endet', async () => {
    for (const aendern of [
      (x: Regel): Regel => ({ ...x, stufen: x.stufen.map(s => ({ ...s, text: `${s.text}\n\nPS: Nur heute 20 % Rabatt.` })) }),
      (x: Regel): Regel => ({ ...x, an: 'jemand@anders.invalid' }),
      (x: Regel): Regel => ({ ...x, stufen: x.stufen.map(s => ({ ...s, betreff: 'Ganz anderer Betreff' })) }),
    ]) {
      await stapelLeeren();
      await db.saveJson(BESTAND, { v: 1, regeln: [] });
      await db.saveJson('kontakte', { kontakte: [...KONTAKTE(), kontakt('c-zwei', 'Jemand', { email: 'jemand@anders.invalid' })] });
      const { r, jetzt } = await bereit();
      await regelAendern(r.id, aendern);
      const e = await S.regelStufeAbarbeiten(r.id, jetzt);
      expect(inboxSenden).not.toHaveBeenCalled();
      expect(['karte', 'ende']).toContain(e.art);
      const [nach] = (await bestand()).regeln;
      expect(nach.zustand).toBe('gestoppt');
      expect(nach.stufen[0].zustand).not.toBe('gesendet');
    }
  });
  it('Freigabe nicht belegt (Regel ohne freigegebene Karte bzw. von jemand anderem) → kein Versand', async () => {
    const { r, jetzt } = await bereit();
    // Eine Regel, die an der Karte vorbei in den Bestand geschrieben wurde.
    await regelAendern(r.id, x => ({ ...x, freigabe: { ...x.freigabe, karte: 'v-gibt-es-nicht' } }));
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
    expect(inboxSenden).not.toHaveBeenCalled();
    // Karte abgelehnt statt freigegeben.
    await stapelLeeren(); await db.saveJson(BESTAND, { v: 1, regeln: [] }); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() });
    const zwei = await bereit();
    const { stapelEintragAendern } = await import('./stapel-hilfe');
    await stapelEintragAendern(zwei.r.freigabe.karte, v => ({ ...v, status: 'abgelehnt' }));
    expect((await S.regelStufeAbarbeiten(zwei.r.id, zwei.jetzt)).art).toBe('karte');
    await stapelEintragAendern(zwei.r.freigabe.karte, v => ({ ...v, status: 'freigegeben', entschiedenVon: 'ben' }));
    await regelAendern(zwei.r.id, x => ({ ...x, zustand: 'aktiv', ende: undefined, stufen: x.stufen.map(s => ({ ...s, zustand: 'wartet' as const })) }));
    expect((await S.regelStufeAbarbeiten(zwei.r.id, zwei.jetzt)).art).toBe('karte');
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Art. 18 bzw. Werbesperre am Stichtag → kein Versand, KEINE Karte, Regel endet, Follow-up abgesagt', async () => {
    for (const sperre of [{ eingeschraenkt: { seit: '2026-10-03', grund: 'Antrag', von: 'anna' } }, { werbesperre: { seit: '2026-10-03', grund: 'Widerspruch' } }]) {
      await stapelLeeren(); await db.saveJson(BESTAND, { v: 1, regeln: [] }); await db.saveJson('kontakte', { kontakte: KONTAKTE() });
      await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() });
      const { r, jetzt } = await bereit();
      await karteiAendern('c-erika1', k => ({ ...k, ...sperre }));
      expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('ende');
      expect(inboxSenden).not.toHaveBeenCalled();
      expect(await karten('mail_neu_vorbereiten')).toHaveLength(0);
      const [nach] = (await bestand()).regeln;
      expect(nach).toMatchObject({ zustand: 'gestoppt' });
      expect(nach.stufen[0].zustand).toBe('entfaellt');
      expect(['abgesagt', 'verpasst']).toContain((await followups())[0].status);
    }
  });
  it('Adresse des Kontakts geändert → kein Versand an die alte Adresse, Regel endet', async () => {
    const { r, jetzt } = await bereit();
    await karteiAendern('c-erika1', k => ({ ...k, email: 'neu@example.invalid' }));
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('ende');
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await bestand()).regeln[0].zustand).toBe('gestoppt');
  });
  it('Antwort da (Mail im Spiegel seit dem Anlegen) → kein Versand, Regel „Antwort kam“, alle Stufen entfallen, Follow-ups markiert (nicht gelöscht), Glocke', async () => {
    await schalter(true);
    const r = await regelPerKlick(ZWEI);
    const jetzt = amStichtag(r);
    await spiegel(jetzt, [{ am: new Date(Date.parse(r.angelegt) + 3_600_000).toISOString(), von: { email: 'erika@example.invalid' } }]);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt))).toMatchObject({ art: 'ende' });
    expect(inboxSenden).not.toHaveBeenCalled();
    const [nach] = (await bestand()).regeln;
    expect(nach.zustand).toBe('antwort');
    expect(nach.stufen.map(s => s.zustand)).toEqual(['entfaellt', 'entfaellt']);
    const fu = await followups();
    expect(fu).toHaveLength(2);
    for (const f of fu) expect(f).toMatchObject({ status: 'offen', anlass: 'antwort' });
    expect(melde.mock.calls.some(([m]) => /Antwort kam/.test(String(m.titel)))).toBe(true);
    // Auch am Stichtag der zweiten Stufe geht nichts mehr.
    await S.regelnAbarbeiten(amStichtag(r, 2));
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Antwort als Aktivität am Kontakt (Gespräch seit dem Anlegen) → kein Versand', async () => {
    const { r, jetzt } = await bereit();
    await karteiAendern('c-erika1', k => ({ ...k, aktivitaeten: [{ art: 'gespraech', am: new Date(Date.parse(r.angelegt) + 60_000).toISOString(), von: 'anna', text: 'Telefonat' }] }));
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('ende');
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await bestand()).regeln[0].zustand).toBe('antwort');
  });
  it('Antwort-Prüfung unmöglich (Spiegel fehlt, zu alt, Anmeldung abgelehnt) → fail-closed: kein Versand, Karte zum Klick', async () => {
    for (const kaputt of [
      async (jetzt: Date) => { void jetzt; await spiegel(null); },
      async (jetzt: Date) => spiegel(new Date(jetzt.getTime() - 6 * 3_600_000)),
      async (jetzt: Date) => db.saveJson('imap-stand--anna', { v: 1, person: 'anna', postfaecher: { [PF]: { ordner: {}, at: jetzt.toISOString(), fehlerAnmeldung: true } }, koepfe: {} }),
    ]) {
      await stapelLeeren(); await db.saveJson(BESTAND, { v: 1, regeln: [] }); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() });
      const { r, jetzt } = await bereit();
      await kaputt(jetzt);
      expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
      expect(inboxSenden).not.toHaveBeenCalled();
      expect((await bestand()).regeln[0].stufen[0].zustand).toBe('karte');
    }
  });
  it('Schalter aus → Karte zum Klick statt Versand (mit dem freigegebenen Text, Rechte „aussen“); die Karte sendet erst per Klick', async () => {
    const r = await regelPerKlick();
    expect(r.automatik).toBe(false);
    const jetzt = amStichtag(r);
    await spiegel(jetzt);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
    expect(inboxSenden).not.toHaveBeenCalled();
    const [k] = await karten('mail_neu_vorbereiten');
    expect(k).toMatchObject({ person: 'anna', status: 'offen', rechte: 'aussen', bezug: { art: 'mail', id: 'neu:c-erika1' } });
    expect(k.eingabe).toMatchObject({ betreff: 'Kurze Rückfrage zum Angebot', text: TEXT1, _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF });
    expect(k.titel).not.toMatch(/Erika|Rückfrage/);
    // Später eingeschaltet: eine Regel, die OHNE Automatik freigegeben wurde, sendet trotzdem nie von selbst.
    await db.saveJson(BESTAND, { v: 1, regeln: [] }); await stapelLeeren(); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() });
    const zwei = await regelPerKlick();
    await schalter(true);
    await spiegel(amStichtag(zwei));
    expect((await S.regelStufeAbarbeiten(zwei.id, amStichtag(zwei))).art).toBe('karte');
    // Und umgekehrt: mit Automatik freigegeben, Schalter inzwischen aus → Karte.
    await db.saveJson(BESTAND, { v: 1, regeln: [] }); await stapelLeeren(); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() });
    const drei = await bereit();
    await schalter(false);
    expect((await S.regelStufeAbarbeiten(drei.r.id, drei.jetzt)).art).toBe('karte');
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('außerhalb des Sendefensters, bei Not-Aus und über der Tagesgrenze → nichts gesendet, keine Karte, die Stufe wartet', async () => {
    const { r, jetzt } = await bereit();
    const nachts = amStichtag(r, 1, '01:30');
    await spiegel(nachts);
    expect((await S.regelStufeAbarbeiten(r.id, nachts)).art).toBe('wartet');
    await spiegel(jetzt);
    await db.saveJson(`agenten-einstellung--${HAUS}`, { heads: {}, notAus: { seit: J, von: 'anna' } });
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('wartet');
    await db.saveJson(`agenten-einstellung--${HAUS}`, { heads: {} });
    const { localDay } = await import('@/lib/zeit');
    const b = await bestand();
    await db.saveJson(BESTAND, { ...b, zaehler: { anna: { tag: localDay(jetzt), n: 20 } } });
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('wartet');
    expect(inboxSenden).not.toHaveBeenCalled();
    expect(await karten('mail_neu_vorbereiten')).toHaveLength(0);
    expect((await bestand()).regeln[0].stufen[0].zustand).toBe('wartet');
    // Am nächsten Tag (Zähler von gestern) geht sie hinaus.
    await db.saveJson(BESTAND, { ...(await bestand()), zaehler: { anna: { tag: '2000-01-01', n: 20 } } });
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('gesendet');
  });
  it('Versand scheitert bzw. bricht ab → nie ein zweiter automatischer Versuch: Karte zum Klick', async () => {
    const { r, jetzt } = await bereit();
    sendeWirft = true;
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
    sendeWirft = false;
    await S.regelStufeAbarbeiten(r.id, new Date(jetzt.getTime() + 60_000));
    await S.regelnAbarbeiten(new Date(jetzt.getTime() + 3_600_000));
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    expect((await bestand()).regeln[0].zustand).toBe('gestoppt');
    // § 7 UWG (die Inbox lehnt ab) → Karte, kein zweiter Versuch.
    await stapelLeeren(); await db.saveJson(BESTAND, { v: 1, regeln: [] }); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() }); inboxSenden.mockClear();
    const zwei = await bereit();
    sendeAntwort = { status: 409, body: { ok: false, code: 'uwg', fehler: 'werblich' } };
    expect((await S.regelStufeAbarbeiten(zwei.r.id, zwei.jetzt)).art).toBe('karte');
    sendeAntwort = { status: 200, body: { ok: true } };
    await S.regelStufeAbarbeiten(zwei.r.id, new Date(zwei.jetzt.getTime() + 60_000));
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    // Eine Stufe, die seit über 10 Minuten in „sendet“ hängt (Absturz mitten im Versand), wird nie von selbst wiederholt.
    await stapelLeeren(); await db.saveJson(BESTAND, { v: 1, regeln: [] }); await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand() }); inboxSenden.mockClear();
    const drei = await bereit();
    await regelAendern(drei.r.id, x => ({ ...x, stufen: x.stufen.map(s => ({ ...s, zustand: 'sendet' as const, begonnen: new Date(drei.jetzt.getTime() - 20 * 60_000).toISOString() })) }));
    expect((await S.regelStufeAbarbeiten(drei.r.id, drei.jetzt)).art).toBe('karte');
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('die Person darf nicht mehr (Konto inzwischen „nur Business“) → Regel endet, nichts gesendet', async () => {
    const { r, jetzt } = await bereit();
    const konten = (await db.loadJson<{ konten: Record<string, unknown>[]; einladungen: unknown[] }>('konten'))!;
    await db.saveJson('konten', { ...konten, konten: konten.konten.map(k => (k.speicher === 'anna' ? { ...k, rolle: 'mitglied', finanzRecht: 'business' } : k.speicher === 'ben' ? { ...k, rolle: 'inhaber' } : k)) });
    try {
      expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('ende');
      expect(inboxSenden).not.toHaveBeenCalled();
    } finally { await db.saveJson('konten', konten); }
  });
});

describe('Gegenprüfung 20.12.', () => {
  it('Stufe 2 geht nie automatisch, wenn Stufe 1 nur als Karte zum Klick lag (nie Mail 2 vor Mail 1)', async () => {
    const zwei = [...STUFEN, { tage: 6, betreff: 'Noch einmal nachgefragt', text: TEXT1 }];
    const { r } = await bereit(zwei);
    await regelAendern(r.id, x => ({ ...x, stufen: x.stufen.map(q => (q.nr === 1 ? { ...q, zustand: 'karte' as const } : q)) }));
    const jetzt = amStichtag(r, 2);
    await spiegel(jetzt);
    inboxSenden.mockClear();
    const e = await S.regelStufeAbarbeiten(r.id, jetzt);
    expect(e).toMatchObject({ art: 'karte' });
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('abgelehnter Versand gibt das Tageskontingent zurück', async () => {
    const { r, jetzt } = await bereit();
    sendeAntwort = { status: 409, body: { ok: false, code: 'uwg', fehler: 'werblich' } };
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
    sendeAntwort = { status: 200, body: { ok: true } };
    const z = (await bestand()).zaehler?.anna;
    expect(z?.n ?? 0).toBe(0);
  });
  it('rein: vorherigeGesendet', async () => {
    const { vorherigeGesendet } = await import('@/lib/crm/followup-regel');
    const st = (a: string, b: string) => ({ stufen: [{ nr: 1, zustand: a }, { nr: 2, zustand: b }] }) as never;
    expect(vorherigeGesendet(st('gesendet', 'wartet'), 2)).toBe(true);
    expect(vorherigeGesendet(st('karte', 'wartet'), 2)).toBe(false);
    expect(vorherigeGesendet(st('entfaellt', 'wartet'), 2)).toBe(false);
    expect(vorherigeGesendet(st('karte', 'wartet'), 1)).toBe(true);
  });
});

describe('Abbrechen, Sicht, Schalter', () => {
  it('abgebrochen → nichts geht mehr hinaus; Follow-up abgesagt; Abbrechen ist frei (Werkzeug) und nur für die eigene Regel', async () => {
    const { r, jetzt } = await bereit(ZWEI);
    // Eine andere Person des Haushalts sieht die Regel nicht und bricht sie nicht ab.
    expect(await S.regelnLageFuer('ben')).toHaveLength(0);
    expect(await S.regelAbbrechen('ben', r.id)).toMatchObject({ ok: false, status: 404 });
    expect((await aus('followup_regel_abbrechen', { regel: r.id }, { person: 'ben' })).ok).toBe(false);
    expect((await bestand()).regeln[0].zustand).toBe('aktiv');
    const ab = await aus('followup_regel_abbrechen', { regel: r.id });
    expect(ab.ok, ab.text).toBe(true);
    expect(ab.gestapelt).toBeFalsy();
    const [nach] = (await bestand()).regeln;
    expect(nach.zustand).toBe('abgebrochen');
    expect((await followups()).every(f => f.status === 'abgesagt' || f.status === 'verpasst')).toBe(true);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('nichts');
    await S.regelnAbarbeiten(amStichtag(r, 2));
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('die Lage zeigt nur die eigenen Regeln — Kennungen, Daten, Zustände, Betreff; nie Mailtext, Adresse oder Namen', async () => {
    const r = await regelPerKlick();
    const lage = await aus('followup_regeln_lage', {});
    expect(lage.ok).toBe(true);
    expect(lage.text).toContain(r.id);
    expect(lage.text).toContain('c-erika1');
    expect(lage.text).toContain('Kurze Rückfrage zum Angebot');
    expect(lage.text).not.toMatch(/nachfragen|erika@example\.invalid|Erika/);
    expect((await aus('followup_regeln_lage', {}, { person: 'ben' })).text).not.toContain(r.id);
    expect((await aus('followup_regeln_lage', {}, { person: 'gast' })).ok).toBe(false);
    expect((await aus('followup_regeln_lage', {}, { sicht: 'privat' })).ok).toBe(false);
  });
  it('Route: GET nur eigene Regeln ohne Text; Abbrechen nur die eigene; Schalter nur Inhaber per Sitzung (Dienstweg, Mitglied, fremder Haushalt 403)', async () => {
    const r = await regelPerKlick();
    const { GET, POST } = await import('@/app/api/crm/followup-regel/route');
    const get = async (h: Record<string, string>, q = '') => { const x = await GET(new Request(`http://test/api/crm/followup-regel${q}`, { headers: h })); return { status: x.status, json: await x.json() as Record<string, unknown> }; };
    const post = async (h: Record<string, string>, b: Record<string, unknown>) => { const x = await POST(new Request('http://test/api/crm/followup-regel', { method: 'POST', headers: h, body: JSON.stringify(b) })); return { status: x.status, json: await x.json() as Record<string, unknown> }; };
    const a = await get(sitzung('anna'));
    expect(a).toMatchObject({ status: 200, json: { schalter: { an: false }, darfSchalten: true } });
    expect(JSON.stringify(a.json)).toContain(r.id);
    expect(JSON.stringify(a.json)).not.toMatch(/nachfragen|erika@example\.invalid|abdruck/);
    expect(((await get(sitzung('ben'))).json.regeln as unknown[])).toHaveLength(0);
    expect((await get(sitzung('ben'))).json.darfSchalten).toBe(false);
    expect((await get(sitzung('gast'))).status).toBe(403);
    expect((await get(sitzung('anna'), '?kontakt=erika@example.invalid')).status).toBe(400);
    // Schalter
    expect((await post(sitzung('ben'), { aktion: 'schalter', an: true })).status).toBe(403);
    expect((await post(dienst('anna'), { aktion: 'schalter', an: true })).status).toBe(403);
    expect((await post(sitzung('gast'), { aktion: 'schalter', an: true })).status).toBe(403);
    expect((await post(sitzung('anna'), { aktion: 'schalter', an: 'ja' })).status).toBe(400);
    expect((await bestand()).schalter?.an ?? false).toBe(false);
    expect(await post(sitzung('anna'), { aktion: 'schalter', an: true })).toMatchObject({ status: 200, json: { schalter: { an: true } } });
    expect((await bestand()).schalter).toMatchObject({ an: true, von: 'anna' });
    // Abbrechen
    expect((await post(sitzung('ben'), { aktion: 'abbrechen', id: r.id })).status).toBe(404);
    expect((await post(sitzung('anna'), { aktion: 'abbrechen', id: 'x' })).status).toBe(400);
    expect((await post(sitzung('anna'), { aktion: 'abbrechen', id: r.id })).status).toBe(200);
    expect((await bestand()).regeln[0].zustand).toBe('abgebrochen');
    // Eine Regel anlegen kann die Route nicht.
    expect((await post(sitzung('anna'), { aktion: 'anlegen', kontakt: 'c-erika1', stufen: STUFEN })).status).toBe(400);
  });
  it('eingehende Antwort im Verlauf (antwortEingegangen): laufende Regeln an dem Kontakt enden sofort, Follow-ups werden markiert — nichts gelöscht', async () => {
    const { r, jetzt } = await bereit(ZWEI);
    expect(await S.antwortEingegangen(['c-anderer'])).toBe(0);
    expect((await bestand()).regeln[0].zustand).toBe('aktiv');
    expect(await S.antwortEingegangen(['c-erika1'])).toBe(1);
    const [nach] = (await bestand()).regeln;
    expect(nach.zustand).toBe('antwort');
    const fu = await followups();
    expect(fu).toHaveLength(2);
    for (const f of fu) expect(f).toMatchObject({ status: 'offen', anlass: 'antwort' });
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('nichts');
    expect(inboxSenden).not.toHaveBeenCalled();
  });
});

describe('Register, Trennung, Art. 15/17', () => {
  it('der Bestand liegt im Business, genau einmal eingeordnet, mit Rechtsgrundlage/Art. 15/Löschfrist', async () => {
    const reg = await import('@/lib/crm/speicher-register');
    expect(reg.bereichVonBestand(BESTAND)).toBe('business');
    expect(reg.bereichNennungen('followup-regeln--*')).toBe(1);
  });
  it('Art. 17 eines Kontakts entfernt seine Regeln ganz; Art. 15 zählt sie; danach sendet nichts mehr', async () => {
    const { r, jetzt } = await bereit();
    const pw = await import('@/lib/crm/person-weitere');
    const eintrag = pw.WEITERE_SPEICHER.find(w => w.muster.test(BESTAND))!;
    expect(eintrag).toBeTruthy();
    const m = { id: 'c-erika1', name: 'Erika Beispiel', emails: ['erika@example.invalid'], fingerabdruecke: [], telefone: [] } as never;
    const cur = (await bestand()) as unknown as Record<string, unknown>;
    expect(eintrag.zaehlen!(cur, m)).toBe(1);
    const w = eintrag.wirkung(cur, m);
    expect(w.n).toBe(1);
    expect((w.neu as unknown as Bestand).regeln).toHaveLength(0);
    await db.saveJson(BESTAND, w.neu);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('nichts');
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('nur die EINE Sende-Funktion ruft inboxSenden; der Sendeweg kennt kein Modell', async () => {
    const { readFileSync } = await import('node:fs');
    const server = readFileSync(path.join(process.cwd(), 'lib/crm/followup-regel-server.ts'), 'utf8');
    const rein = readFileSync(path.join(process.cwd(), 'lib/crm/followup-regel.ts'), 'utf8');
    const werkzeuge = readFileSync(path.join(process.cwd(), 'lib/manni/followup-regel-werkzeuge.ts'), 'utf8');
    expect(server.match(/inboxSenden\(/g) ?? []).toHaveLength(1);
    for (const q of [rein, werkzeuge]) expect(q).not.toMatch(/inboxSenden\(|imapSenden\(|gmailSenden\(/);
    for (const q of [server, rein, werkzeuge]) expect(q).not.toMatch(/askText|askJson|askStream|@\/lib\/anthropic/);
    // Der Versand nimmt nur die Kennung der Regel — kein Aufrufer kann Empfänger, Text oder Postfach setzen.
    expect(server).toMatch(/export async function regelStufeAbarbeiten\(regelId: string, jetzt = new Date\(\)\)/);
  });
});

// ─── 22.12.: Anruf-Stufe, Anker „ab dem Versand eines Angebots“, Karte gilt über den Tag hinaus ────────────────────────────────────
describe('Anruf-Stufe und Anker (22.12.)', () => {
  const MIT_ANRUF = [...STUFEN, { tage: 7, art: 'anruf', uhrzeit: '10:00', text: 'Budget und Zeitplan klären' }];
  const tagPlus = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00.000Z`) + n * 864e5).toISOString().slice(0, 10);
  const heuteTag = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin' }).format(new Date());
  const angebot = (x: Record<string, unknown> = {}) => ({
    id: 'ang-probe1', gesellschaft: 'ug', kontaktId: 'c-erika1', firmaId: 'f-probe', titel: 'Probe', positionen: [], einleitung: '', schluss: '', gueltigBis: '2027-12-31', zahlungszielTage: 14,
    status: 'gestellt', version: 1, nummer: 'BSP-A-2026-0001', gestelltAm: `${heuteTag()}T08:00:00.000Z`, angelegt: J, ...x,
  });
  const crmMit = async (angebote: Record<string, unknown>[]) => {
    const { leererBestand } = await import('@/lib/crm/speicher');
    await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }], angebote });
  };

  it('Karte: Anruf-Stufe als Erinnerung mit Uhrzeit; beim Anlegen entsteht nur das Mail-Follow-up', async () => {
    await schalter(true);
    const lauf = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: MIT_ANRUF });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toContain('nie automatisch telefoniert');
    const [v] = await karten();
    expect(v.nachher).toMatch(/ANRUF-ERINNERUNG am \d\d\.\d\d\.\d{4} um 10:00 Uhr/);
    expect(v.eingabe).toMatchObject({ _arten: ['mail', 'anruf'], _uhrzeiten: ['', '10:00'], betreff_2: 'Anrufen', text_2: 'Budget und Zeitplan klären' });
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [regel] = (await bestand()).regeln;
    expect(regel.stufen[1]).toMatchObject({ art: 'anruf', uhrzeit: '10:00', zustand: 'wartet' });
    const fu = await followups();
    expect(fu).toHaveLength(1);
    expect(fu[0]).toMatchObject({ art: 'mail', id: regel.stufen[0].followupId });
  });

  it('am Stichtag der Anruf-Stufe: genau ein Follow-up „Anrufen“ (Uhrzeit, Notiz) — keine Mail; zweiter Lauf legt nichts doppelt an; Regel fertig', async () => {
    const { r, jetzt } = await bereit(MIT_ANRUF);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('gesendet');
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    const zwei = amStichtag(r, 2);
    await spiegel(zwei);
    expect((await S.regelStufeAbarbeiten(r.id, zwei)).art).toBe('erinnert');
    expect((await S.regelStufeAbarbeiten(r.id, new Date(zwei.getTime() + 600_000))).art).toBe('nichts');
    await S.regelnAbarbeiten(new Date(zwei.getTime() + 3_600_000));
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    const anruf = (await followups()).filter(f => f.art === 'anruf');
    expect(anruf).toHaveLength(1);
    expect(anruf[0]).toMatchObject({ id: r.stufen[1].followupId, uhrzeit: '10:00', status: 'offen', kontaktId: 'c-erika1', zustaendig: 'anna' });
    expect(String(anruf[0].text)).toContain('Budget und Zeitplan klären');
    const [nach] = (await bestand()).regeln;
    expect(nach.stufen.map(s => s.zustand)).toEqual(['gesendet', 'erinnert']);
    expect(nach.zustand).toBe('fertig');
    expect(melde.mock.calls.some(([m]) => /Anruf/.test(String(m.titel)) && !/Erika|example/.test(String(m.titel)))).toBe(true);
  });

  it('Automatik aus: die Mail liegt als Karte, die Anruf-Erinnerung kommt trotzdem — nie eine Mail ohne Klick', async () => {
    await schalter(false);
    const r = await regelPerKlick(MIT_ANRUF);
    const jetzt = amStichtag(r);
    await spiegel(jetzt);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('karte');
    const zwei = amStichtag(r, 2);
    expect((await S.regelStufeAbarbeiten(r.id, zwei)).art).toBe('erinnert');
    expect(inboxSenden).not.toHaveBeenCalled();
  });

  it('Anruf zuerst, Mail danach: die Mail geht nach der Erinnerung automatisch (Anruf zählt als erledigt) — Antwort davor beendet alles ohne Anruf-Follow-up', async () => {
    const ANRUF_ZUERST = [{ tage: 2, art: 'anruf' }, { tage: 5, betreff: 'Kurze Rückfrage zum Angebot', text: TEXT1 }];
    const { r, jetzt } = await bereit(ANRUF_ZUERST);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt)).art).toBe('erinnert');
    const zwei = amStichtag(r, 2);
    await spiegel(zwei);
    expect((await S.regelStufeAbarbeiten(r.id, zwei)).art).toBe('gesendet');
    expect(inboxSenden).toHaveBeenCalledTimes(1);

    await db.saveJson(BESTAND, { v: 1, regeln: [], schalter: { an: true, seit: J, von: 'anna' } });
    await stapelLeeren();
    const { leererBestand } = await import('@/lib/crm/speicher');
    await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }] });
    const r2 = await regelPerKlick(ANRUF_ZUERST);
    const t = amStichtag(r2);
    await spiegel(t, [{ am: new Date(Date.parse(r2.angelegt) + 3_600_000).toISOString(), von: { email: 'erika@example.invalid' } }]);
    expect((await S.regelStufeAbarbeiten(r2.id, t))).toMatchObject({ art: 'ende' });
    expect((await followups()).filter(f => f.art === 'anruf')).toHaveLength(0);
    expect((await bestand()).regeln[0].zustand).toBe('antwort');
  });

  it('Werbesperre am Stichtag: keine Anruf-Erinnerung, Regel endet', async () => {
    const r = await regelPerKlick([{ tage: 2, art: 'anruf' }, { tage: 5, betreff: 'B', text: TEXT1 }]);
    await karteiAendern('c-erika1', k => ({ ...k, werbesperre: { seit: '2026-10-02', grund: 'Widerspruch' } }));
    expect((await S.regelStufeAbarbeiten(r.id, amStichtag(r)))).toMatchObject({ art: 'ende' });
    expect((await followups()).filter(f => f.art === 'anruf')).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
  });

  it('nur Anruf-Stufen, Uhrzeit an einer Mail → abgelehnt, keine Karte', async () => {
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 3, art: 'anruf' }] })).ok).toBe(false);
    expect((await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 3, betreff: 'B', text: 'T', uhrzeit: '10:00' }] })).ok).toBe(false);
    expect(await karten()).toHaveLength(0);
  });

  it('ab: „angebot:<id>“ — Stichtage ab dem Versandtag; Regel trägt den Anker; wird das Angebot angenommen, endet die Regel ohne Versand', async () => {
    const versand = tagPlus(heuteTag(), -1);
    await crmMit([angebot({ versendet: [{ am: `${versand}T09:00:00.000Z`, ueber: 'p…@example.invalid', von: 'anna' }] })]);
    await schalter(true);
    const lauf = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 4, betreff: 'Kurze Rückfrage zum Angebot', text: TEXT1 }], ab: 'angebot:ang-probe1' });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toContain('BSP-A-2026-0001');
    const [v] = await karten();
    expect(v.nachher).toContain('ab dem Versand des Angebots BSP-A-2026-0001');
    expect(v.eingabe).toMatchObject({ _anker: versand, _ab: 'ang-probe1' });
    const k = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(k.status, JSON.stringify(k.json)).toBe(200);
    const [r] = (await bestand()).regeln;
    const { stichtag } = await import('@/lib/crm/followup-regel');
    expect(r.stufen[0].faellig).toBe(stichtag(versand, 4, true));
    expect(r.ab).toMatchObject({ art: 'angebot', id: 'ang-probe1', tag: versand });
    // Angebot angenommen → kein Follow-up mehr.
    const crm = (await db.loadJson<Record<string, unknown>>('crm'))!;
    await db.saveJson('crm', { ...crm, angebote: [angebot({ status: 'angenommen', angenommenAm: J })] });
    const jetzt = amStichtag(r);
    await spiegel(jetzt);
    expect((await S.regelStufeAbarbeiten(r.id, jetzt))).toMatchObject({ art: 'ende' });
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await bestand()).regeln[0].zustand).toBe('gestoppt');
  });

  it('ab: fremdes, nicht offenes, unbekanntes Angebot bzw. Stichtag schon vorbei → abgelehnt, keine Karte', async () => {
    await crmMit([
      angebot({ id: 'ang-fremd', kontaktId: 'c-sperre1', firmaId: 'f-andere' }),
      angebot({ id: 'ang-zu', status: 'abgelehnt', grund: 'zu teuer' }),
      angebot({ id: 'ang-alt', versendet: [{ am: `${tagPlus(heuteTag(), -20)}T09:00:00.000Z`, ueber: 'x', von: 'anna' }] }),
    ]);
    for (const ab of ['angebot:ang-fremd', 'angebot:ang-zu', 'angebot:ang-nichtda', 'angebot:ang-alt', 'gestern']) {
      const l = await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: STUFEN, ab });
      expect(l.ok, ab).toBe(false);
    }
    expect(await karten()).toHaveLength(0);
  });

  it('Karte von einem früheren Tag: gilt weiter, die Regel nimmt GENAU die gezeigten Stichtage; ist einer vorbei → 409, nichts angelegt', async () => {
    const { stapelEintragAendern } = await import('./stapel-hilfe');
    const { stichtag } = await import('@/lib/crm/followup-regel');
    const vorgestern = tagPlus(heuteTag(), -2);
    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 10, betreff: 'B', text: TEXT1 }] });
    const [v] = await karten();
    await stapelEintragAendern(v.id, x => ({ ...x, eingabe: { ...(x.eingabe as Record<string, unknown>), _heute: vorgestern, _anker: vorgestern } }));
    const ok = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(ok.status, JSON.stringify(ok.json)).toBe(200);
    expect((await bestand()).regeln[0].stufen[0].faellig).toBe(stichtag(vorgestern, 10, true));

    await aus(WERKZEUG, { kontakt: 'c-erika1', stufen: [{ tage: 1, betreff: 'B', text: TEXT1 }] });
    const offen = (await karten()).find(x => x.status === 'offen')!;
    const alt = tagPlus(heuteTag(), -10);
    await stapelEintragAendern(offen.id, x => ({ ...x, eingabe: { ...(x.eingabe as Record<string, unknown>), _heute: alt, _anker: alt } }));
    const nein = await stapelPost(sitzung('anna'), { id: offen.id, entscheidung: 'freigeben', stand: await standVon(offen.id) });
    expect(nein.status).toBe(409);
    expect(JSON.stringify(nein.json)).toMatch(/schon vorbei/);
    expect((await bestand()).regeln).toHaveLength(1);
  });

  it('Altbestand: eine Karte ohne _arten/_anker liest sich wie bisher (alles Mail, Anker = Tag des Vorbereitens)', async () => {
    const { regelEingabe } = await import('@/lib/manni/followup-regel-werkzeuge');
    const m = regelEingabe({ eingabe: { _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF, _tage: [3], _nurWerktags: true, _automatik: true, _heute: '2026-12-20', betreff: 'B', text: 'T' } });
    expect(m).toMatchObject({ anker: '2026-12-20', ab: null, stufen: [{ tage: 3, betreff: 'B', text: 'T' }] });
    expect(m!.stufen[0].art).toBeUndefined();
  });
});
