// ─── Manni: NEUE Mail an einen Kontakt → Karte im Stapel (19.12., lib/manni/mail-neu.ts) ────────────────────────────────────────────
// Geprüft: das Werkzeug legt NUR eine Karte (sendet nie); Empfänger nur als Kontakt-Kennung (freie Adresse abgelehnt); Werbesperre, Art. 18 und
// rote Mail-Ampel abgelehnt; die Karte trägt `aussen` — frei wird sie allein per Klick aus der eigenen Sitzung (nie Dienstweg, nie Kanal, nie
// Ja per Wort, nie ohne Stand); gesendet wird über die Sende-Stelle der Inbox, einmal, danach Aktivität am Kontakt; „Ändern & freigeben“ ändert
// nur Betreff und Text; geänderter Kontakt seit dem Vorbereiten → 409; Modus Privat bietet es nicht an; fremder Haushalt 403; die Mahn-Mail-Karte
// trägt den Mahntext der Rechnung. Eigener Datenordner, erfundene Konten und Daten (@example.invalid); Senden gemockt (kein Netz, kein Versand).
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ablageRoh, stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-mail-neu-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-mail-neu';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

let sendeAntwort: { status: number; body: Record<string, unknown> } = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'anna@example.invalid', id: 'gesendet-1' } };
const inboxSenden = vi.fn(async (_person: string, _b: Record<string, unknown>, _wer?: unknown) => sendeAntwort);
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

import { localDay } from '@/lib/zeit';
import { tagPlus } from '@/lib/kalender/zeit';

const HAUS = 'haus-mn';
const J = '2026-10-01T10:00:00.000Z';
const PF_BUSINESS = 'pf-11111111-1111-4111-8111-111111111111';
const PF_PRIVAT = 'pf-22222222-2222-4222-8222-222222222222';
const PF_ZWEI = 'pf-33333333-3333-4333-8333-333333333333';
const WERKZEUG = 'mail_neu_vorbereiten';
const TEXT = 'Guten Tag,\n\nich wollte kurz nachfragen, ob das Angebot so für Sie passt.\n\nBeste Grüße\nAnna';
const tagVor = (n: number) => tagPlus(localDay(), -n);

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt = HAUS) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const KONTAKTE = () => [
  kontakt('c-erika1', 'Erika'),
  kontakt('c-sperre1', 'Sven', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
  kontakt('c-art18', 'Arne', { eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'anna' } }),
  kontakt('c-kalt1', 'Karl', { stufe: 'neu' }),
  kontakt('c-ohne1', 'Otto', { email: '' }),
];
const postfach = (id: string, bereich: string | null, name: string) => ({ id, quelle: 'imap', bereich, anzeigename: name, adresse: `${name.toLowerCase().replace(/[^a-z]/g, '')}@example.invalid`, angelegtAm: J });
const rechnung = (id: string, nr: string, x: Record<string, unknown> = {}) =>
  ({ id, firmaId: 'ug', kundeFirmaId: 'f-probe', kunde: 'Probe Werke', titel: 'Begleitung Oktober', betrag: 1190, status: 'gestellt', nummer: nr, datum: tagVor(60), faellig: tagVor(40), ...x });
const gemahnt = [{ stufe: 1, am: tagVor(3), von: 'anna' }];
const RECHNUNGEN = () => [
  rechnung('r-ueber1', 'BSP-R-2026-0001', { kontaktId: 'c-erika1', empfaenger: { name: 'Erika Beispiel', firma: 'Probe Werke', email: 'erika@example.invalid' } }),
  rechnung('r-frisch1', 'BSP-R-2026-0002', { kontaktId: 'c-erika1' }),
  rechnung('r-ohne1', 'BSP-R-2026-0003', { mahnungen: gemahnt }),
  rechnung('r-sperre1', 'BSP-R-2026-0004', { kontaktId: 'c-sperre1', mahnungen: gemahnt }),
  rechnung('r-art18', 'BSP-R-2026-0005', { kontaktId: 'c-art18', mahnungen: gemahnt }),
];

const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });
let db: typeof import('@/lib/store/local-db');
type Karte = import('@/lib/manni/stapel').Vorschlag;

const aus = async (eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(WERKZEUG, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const karten = async (): Promise<Karte[]> => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === WERKZEUG);
const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};
const standVon = async (id: string) => { const s = await import('@/lib/manni/stapel'); return s.vorschlagStand((await s.hole(id))!); };
const holen = async (id: string) => (await import('@/lib/manni/stapel')).hole(id);
const kartei = async () => (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte;
const karteiAendern = async (id: string, f: (k: Record<string, unknown>) => Record<string, unknown>) => db.saveJson('kontakte', { kontakte: (await kartei()).map(k => (k.id === id ? f(k) : k)) });
const planAendern = async (id: string, f: (r: Record<string, unknown>) => Record<string, unknown>) => {
  const p = (await db.loadJson<{ rechnungen: Record<string, unknown>[] }>('finanzplan'))!;
  await db.saveJson('finanzplan', { ...p, rechnungen: p.rechnungen.map(r => (r.id === id ? f(r) : r)) });
};
const vorbereitet = async (eingabe: Record<string, unknown> = { kontakt: 'c-erika1', betreff: 'Kurze Rückfrage zum Angebot', text: TEXT }, opt: Record<string, unknown> = {}) => {
  const lauf = await aus(eingabe, opt);
  expect(lauf.ok, lauf.text).toBe(true);
  return (await karten())[0];
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', 'anderer-haushalt')], einladungen: [] });
  await db.saveJson('tasks', { tasks: [], projects: [] });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' }] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }] });
  // Ben hat nur ein Privat-Postfach — daraus geht nie eine Mail an einen Kontakt.
  await db.saveJson('postfaecher--ben', { v: 1, postfaecher: [postfach(PF_PRIVAT, 'privat', 'Privat Ben')] });
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  await stapelLeeren();
  inboxSenden.mockClear();
  sendeAntwort = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'anna@example.invalid', id: 'gesendet-1' } };
  await db.saveJson('kontakte', { kontakte: KONTAKTE() });
  await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_BUSINESS, 'ug', 'Probe Business'), postfach(PF_PRIVAT, 'privat', 'Privat')] });
  await db.saveJson('finanzplan', { firmen: [{ id: 'ug', name: 'Beispiel Betrieb', stand: '2026-10-01', kontostand: 0 }], rechnungen: RECHNUNGEN(), zahlungen: [], merkposten: [] });
});

describe('Vertrag und Werkzeug-Wahl', () => {
  it('Vertrag: nur Vorschlag, Bereich Business, KI-Kategorie CRM; Schema und Register stehen', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    const v = vertragVon(WERKZEUG)!;
    expect(v).toMatchObject({ rechteklasse: 'vorschlag', bereich: 'business', risiko: 'frei' });
    expect((await import('@/lib/manni/werkzeug-defs')).werkzeugDefs().has(WERKZEUG)).toBe(true);
    expect((await import('@/lib/datenschutz/ki-werkzeuge')).kategorieVonWerkzeug(WERKZEUG, 'kontakte')).toBe('crm');
    // Das Schema kennt kein Feld für eine Adresse — und keins für den Modus.
    const felder = Object.keys((v.eingabe as { properties: Record<string, unknown> }).properties);
    expect(felder.sort()).toEqual(['betreff', 'kontakt', 'postfach', 'rechnung', 'text']);
  });
  it('Business bietet es an („Mail“, „nachfassen“) — der Modus Privat nie; nie mehr als 20', async () => {
    const { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_DIREKT, MANNI_GRENZE, MANNI_BUEHNE } = await import('@/lib/manni/werkzeug-wahl');
    const { werkzeugBereichImModus } = await import('@/lib/manni/modus');
    const alle = new Set(MANNI_DIREKT);
    // Das Werkzeug steht in GENAU einem Bereich der Wahl — und der zählt nur im Modus Business.
    const bereiche = MANNI_BEREICHE.filter(b => b.werkzeuge.includes(WERKZEUG)).map(b => b.id);
    expect(bereiche.sort()).toEqual(['buchungslink-mail', 'mail-neu']);
    expect(werkzeugBereichImModus('buchungslink-mail', 'privat')).toBe(false);
    expect(werkzeugBereichImModus('mail-neu', 'business')).toBe(true);
    expect(werkzeugBereichImModus('mail-neu', 'privat')).toBe(false);
    for (const text of ['Schreib ihr eine Mail, dass das Angebot noch gilt', 'Fass bei dem Kontakt wegen des Angebots nach', 'Schick ihm ein Follow-up zum Angebot', 'Bereite die Mahn-Mail zur Rechnung vor']) {
      const b = manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' });
      expect(b.namen, text).toContain(WERKZEUG);
      expect(b.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
      expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'privat' }).namen, text).not.toContain(WERKZEUG);
      // Außerhalb von Vision Control (ohne Modus) wie im Business — die Sicht Privat lehnt das Werkzeug selbst ab (unten).
      expect(manniWerkzeugWahl({ text, verfuegbar: alle }).namen, text).toContain(WERKZEUG);
    }
    // Die Antwort im Gespräch bleibt, wo sie war — und ein Zug ohne diese Absicht bekommt das Werkzeug nicht (es nimmt keinem Fachwerkzeug den Platz).
    expect(manniWerkzeugWahl({ text: 'Antworte ihr auf die Mail, dass der Termin passt', verfuegbar: alle, modus: 'privat' }).namen).toContain('mail_antwort_vorbereiten');
    for (const text of ['Lies mein Postfach und trag den Kontostand ein.', 'Wie steht die Pipeline?', 'Welche Mails sind neu?']) expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' }).namen, text).not.toContain(WERKZEUG);
  });
});

describe('Vorbereiten: nur eine Karte, nie ein Versand', () => {
  it('legt die Karte mit Empfänger (Name), Betreff und dem ganzen Text; Rechte „aussen“, Bereich Business — nichts gesendet', async () => {
    const lauf = await aus({ kontakt: 'c-erika1', betreff: 'Kurze Rückfrage zum Angebot', text: TEXT });
    expect(lauf.ok).toBe(true);
    expect(lauf.gestapelt).toBe(true);
    expect(inboxSenden).not.toHaveBeenCalled();
    const [v] = await karten();
    expect(v).toMatchObject({ gruppe: 'kontakte', person: 'anna', status: 'offen', rechte: 'aussen', bereich: 'business', bezug: { art: 'mail', id: 'neu:c-erika1' } });
    expect(v.fremdGelesen).toBeUndefined();
    expect(v.nachher).toContain('Erika Beispiel');
    expect(v.nachher).toContain('erika@example.invalid');
    expect(v.nachher).toContain('Probe Business');
    expect(v.nachher).toContain('Kurze Rückfrage zum Angebot');
    expect(v.nachher).toContain(TEXT);
    expect(v.eingabe).toMatchObject({ betreff: 'Kurze Rückfrage zum Angebot', text: TEXT, _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF_BUSINESS, _art: 'neu' });
    // Der Titel steht dauerhaft in den Entscheidungen: ohne Namen, Adresse, Betreff.
    expect(v.titel).toBe('Neue Mail senden');
    // An das Modell und ins Protokoll: nur Kennungen und die maskierte Adresse — kein Name, kein Betreff, kein Text.
    expect(lauf.text).toContain('NICHT GESENDET');
    expect(lauf.text).toContain('c-erika1');
    expect(lauf.text).not.toMatch(/erika@example\.invalid|Erika|Rückfrage|nachfragen/);
    const protokoll = JSON.stringify(await ablageRoh('zoe-protokoll'));
    expect(protokoll).not.toMatch(/erika@example\.invalid|nachfragen|Rückfrage zum Angebot/);
    // Der Bezug führt in die Akte des Kontakts.
    const { vorschlagAnzeige } = await import('@/lib/manni/vorschlag-anzeige');
    expect(vorschlagAnzeige(v).link?.href).toContain('c-erika1');
    expect(vorschlagAnzeige(v).link?.href).not.toContain('/os/inbox');
  });
  it('freie Adresse abgelehnt: als Feld, im Feld kontakt, als „Name <adresse>“ — auch wenn sie zu einem Kontakt gehört', async () => {
    for (const eingabe of [
      { an: 'jemand@example.invalid', betreff: 'x', text: 'y' },
      { kontakt: 'c-erika1', an: 'jemand@example.invalid', betreff: 'x', text: 'y' },
      { kontakt: 'c-erika1', email: 'jemand@example.invalid', betreff: 'x', text: 'y' },
      { kontakt: 'erika@example.invalid', betreff: 'x', text: 'y' },
      { kontakt: 'Erika Beispiel <erika@example.invalid>', betreff: 'x', text: 'y' },
      { kontakt: 'Erika Beispiel', betreff: 'x', text: 'y' },
    ]) {
      const lauf = await aus(eingabe);
      expect(lauf.ok, JSON.stringify(eingabe)).toBe(false);
      expect(lauf.ergebnis.klasse, JSON.stringify(eingabe)).toBe('eingabe');
    }
    // Auch am Schema vorbei (direkter Aufruf): das Werkzeug selbst nimmt keine Adresse.
    const { MAIL_NEU_WERKZEUGE, MAIL_NEU_NUR_KONTAKT } = await import('@/lib/manni/mail-neu');
    for (const f of ['an', 'cc', 'bcc', 'email', 'adresse', 'empfaenger']) {
      expect(await MAIL_NEU_WERKZEUGE[WERKZEUG].lauf({ kontakt: 'c-erika1', betreff: 'x', text: 'y', [f]: 'jemand@example.invalid' }, 'http://test', 'anna', { sicht: 'business' }), f).toMatchObject({ ok: false, klasse: 'eingabe', meldung: MAIL_NEU_NUR_KONTAKT });
    }
    expect(await karten()).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Werbesperre, Art. 18 und rote Mail-Ampel abgelehnt — ohne Namen; ohne Adresse bzw. unbekannt: keine Karte', async () => {
    const sperre = await aus({ kontakt: 'c-sperre1', betreff: 'x', text: 'y' });
    expect(sperre.ergebnis.klasse).toBe('sperre');
    expect(sperre.text).toContain('Werbesperre');
    const art18 = await aus({ kontakt: 'c-art18', betreff: 'x', text: 'y' });
    expect(art18.ergebnis.klasse).toBe('sperre');
    expect(art18.text).toContain('Art. 18');
    const kalt = await aus({ kontakt: 'c-kalt1', betreff: 'x', text: 'y' });
    expect(kalt.ergebnis.klasse).toBe('sperre');
    expect(kalt.text).toContain('Kanal-Ampel');
    for (const l of [sperre, art18, kalt]) expect(l.text).not.toMatch(/Sven|Arne|Karl|Beispiel|@example/);
    expect((await aus({ kontakt: 'c-ohne1', betreff: 'x', text: 'y' })).ok).toBe(false);
    expect((await aus({ kontakt: 'c-gibtesnicht', betreff: 'x', text: 'y' })).ergebnis.klasse).toBe('nicht_gefunden');
    expect(await karten()).toHaveLength(0);
  });
  it('typisierte Fehlschläge: ohne Kontakt, ohne Betreff, ohne Text, zu lang — nie still gekürzt', async () => {
    expect((await aus({ betreff: 'x', text: 'y' })).ergebnis.klasse).toBe('eingabe');
    expect((await aus({ kontakt: 'c-erika1', text: 'y' })).ergebnis.klasse).toBe('eingabe');
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x' })).ergebnis.klasse).toBe('eingabe');
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y'.repeat(4001) })).ok).toBe(false);
    expect((await aus({ kontakt: 'c-erika1', betreff: 'b'.repeat(201), text: 'y' })).ok).toBe(false);
    const { betreffPruefen, textPruefen } = await import('@/lib/manni/mail-neu');
    expect(betreffPruefen('Zeile eins\nBcc: jemand@example.invalid')).toMatchObject({ ok: true, betreff: 'Zeile eins Bcc: jemand@example.invalid' });
    expect(textPruefen('y'.repeat(4001))).toMatchObject({ ok: false, klasse: 'grenze', status: 413 });
    expect(await karten()).toHaveLength(0);
  });
  it('nach fremdem Text: die Karte heißt „Prüfen · …“ und trägt „fremd gelesen“', async () => {
    const v = await vorbereitet(undefined, { zoe: { fremdGelesen: true } });
    expect(v.titel).toBe('Prüfen · Neue Mail senden');
    expect(v.fremdGelesen).toBe(true);
    expect((await import('@/lib/manni/freigabe-schutz')).wortErlaubt(v)).toBe(false);
  });
  it('Absender = ein eigenes Postfach mit Business-Bereich: nie Privat, nie ein fremdes; bei mehreren Rückfrage', async () => {
    // Ben hat nur ein Privat-Postfach.
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y' }, { person: 'ben' })).ergebnis.klasse).toBe('nicht_gefunden');
    // Ausdrücklich das Privat-Postfach bzw. das Postfach einer anderen Person → nein.
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y', postfach: PF_PRIVAT })).ergebnis.klasse).toBe('rechte');
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y', postfach: PF_BUSINESS }, { person: 'ben' })).ergebnis.klasse).toBe('nicht_gefunden');
    expect(await karten()).toHaveLength(0);
    // Zwei Business-Postfächer → Rückfrage mit Kennungen; mit postfach entsteht die Karte.
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_BUSINESS, 'ug', 'Probe Business'), postfach(PF_ZWEI, 'ug', 'Zweites')] });
    const mehrere = await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y' });
    expect(mehrere.ok).toBe(false);
    expect(mehrere.text).toContain(PF_ZWEI);
    expect(await karten()).toHaveLength(0);
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y', postfach: PF_ZWEI })).ok).toBe(true);
    expect((await karten())[0].eingabe._postfach).toBe(PF_ZWEI);
  });
});

describe('Sicht und Haushalt', () => {
  it('Sicht Privat: nichts vorbereitet, kein Inhalt aus dem Business in der Antwort', async () => {
    const { MAIL_NEU_NUR_BUSINESS } = await import('@/lib/manni/mail-neu');
    const lauf = await aus({ kontakt: 'c-erika1', betreff: 'Kurze Rückfrage', text: TEXT }, { sicht: 'privat' });
    expect(lauf.ok).toBe(false);
    expect(lauf.ergebnis.klasse).toBe('rechte');
    expect(lauf.text).toBe(MAIL_NEU_NUR_BUSINESS);
    expect((await aus({ rechnung: 'r-sperre1' }, { sicht: 'privat' })).text).toBe(MAIL_NEU_NUR_BUSINESS);
    expect(await karten()).toHaveLength(0);
  });
  it('fremder Haushalt: das Werkzeug lehnt ab, die Stapel-Route antwortet 403; ohne Person nichts', async () => {
    expect((await aus({ kontakt: 'c-erika1', betreff: 'x', text: 'y' }, { person: 'gast' })).ergebnis.klasse).toBe('rechte');
    const { MAIL_NEU_WERKZEUGE } = await import('@/lib/manni/mail-neu');
    expect(await MAIL_NEU_WERKZEUGE[WERKZEUG].lauf({ kontakt: 'c-erika1', betreff: 'x', text: 'y' }, 'http://test', undefined)).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await karten()).toHaveLength(0);
    const v = await vorbereitet();
    expect((await stapelPost(sitzung('gast'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(403);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('eine andere Person des Haushalts sendet die Karte nicht', async () => {
    const v = await vorbereitet();
    const r = await stapelPost(sitzung('ben'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect([403, 404]).toContain(r.status);
    const { MAIL_ARTEN } = await import('@/lib/manni/mail-neu');
    expect(await MAIL_ARTEN.freigeben(v, 'ben', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await holen(v.id))?.status).toBe('offen');
  });
});

describe('Freigabe: nur der Klick aus der eigenen Sitzung', () => {
  it('kein Senden ohne Klick: kein Ja per Wort, nie Dienstweg, nie Kanal, nie ohne Stand', async () => {
    const v = await vorbereitet();
    const stand = await standVon(v.id);
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.brauchtSitzungsKlick(v)).toBe(true);
    expect(S.wortErlaubt(v)).toBe(false);
    for (const kanal of ['telegram', 'whatsapp'] as const) expect(S.freigabeWegPruefen(v, { dienst: false, per: 'klick', stand, kanal })).toMatchObject({ status: 403, code: 'nur-sitzung' });
    expect(S.freigabeWegPruefen(v, { dienst: true, per: 'klick', stand })).toMatchObject({ code: 'nur-sitzung' });
    // Über die Route: Wort → 409, Dienstweg → 403, ohne Stand → 409 — die Karte bleibt offen, nichts gesendet.
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' })).toMatchObject({ status: 409, json: { code: 'nur-klick' } });
    expect(await stapelPost(dienst('anna'), { id: v.id, entscheidung: 'freigeben', stand })).toMatchObject({ status: 403, json: { code: 'nur-sitzung' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben' })).toMatchObject({ status: 409, json: { code: 'stand-fehlt' } });
    // Sammelfreigabe („alle freigeben“) nimmt eine Karte mit Außenwirkung nie mit.
    const sammel = await stapelPost(sitzung('anna'), { alle: true, space: 'business' });
    expect(sammel).toMatchObject({ status: 200, json: { erledigt: 0 } });
    expect(Number(sammel.json.einzeln)).toBeGreaterThanOrEqual(1);
    // Auch an der Route vorbei: die Art selbst sendet nur aus der Sitzung — über den Verteiler der Art „mail“.
    const { stapelArtVon } = await import('@/lib/manni/stapel-arten');
    const art = (await stapelArtVon(v))!;
    expect(await art.freigeben(v, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await art.freigeben(v, 'anna', {})).toMatchObject({ ok: false, status: 403 });
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await holen(v.id))?.status).toBe('offen');
    expect((await kartei()).find(k => k.id === 'c-erika1')?.aktivitaeten).toEqual([]);
  });
  it('der Klick sendet über die Sende-Stelle der Inbox — genau einmal, als die Person, aus ihrem Postfach; danach Aktivität am Kontakt', async () => {
    const v = await vorbereitet();
    const stand = await standVon(v.id);
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    expect(inboxSenden.mock.calls[0][0]).toBe('anna');
    expect(inboxSenden.mock.calls[0][1]).toEqual({ neu: { postfach: PF_BUSINESS, betreff: 'Kurze Rückfrage zum Angebot' }, an: [{ email: 'erika@example.invalid', name: 'Erika Beispiel' }], text: TEXT });
    expect(inboxSenden.mock.calls[0][2]).toEqual({ art: 'person', person: 'anna' });
    expect(await holen(v.id)).toMatchObject({ status: 'freigegeben', entschiedenVon: 'anna' });
    // Ergebnis und Entscheidungen ohne Adresse und Text.
    expect((await holen(v.id))?.ergebnis).not.toMatch(/example|nachfragen/);
    // Aktivität am Kontakt: Betreff, nie der Text — aus dem Manni-Vorschlag, freigegeben von der Person.
    const akt = ((await kartei()).find(k => k.id === 'c-erika1')?.aktivitaeten ?? []) as Record<string, unknown>[];
    expect(akt).toHaveLength(1);
    expect(akt[0]).toMatchObject({ art: 'mail', vorschlagId: v.id, quelle: 'zoe', freigegebenVon: 'anna' });
    expect(String(akt[0].text)).toContain('Betreff: Kurze Rückfrage zum Angebot');
    expect(String(akt[0].text)).not.toContain('nachfragen');
    // Zweiter Klick: schon entschieden → 409, nichts doppelt.
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBe(409);
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    expect(((await kartei()).find(k => k.id === 'c-erika1')?.aktivitaeten as unknown[]).length).toBe(1);
  });
  it('„Ändern & freigeben“: nur Betreff und Text ändern sich — Empfänger, Kontakt und Postfach bleiben', async () => {
    const v = await vorbereitet();
    const { darfAendern, aenderbareFelder } = await import('@/lib/manni/stapel-aendern');
    expect(darfAendern(v)).toBe(true);
    expect(aenderbareFelder(v.eingabe).map(f => f.schluessel).sort()).toEqual(['betreff', 'text']);
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id), eingabe: { ...v.eingabe, betreff: 'Meine Fassung', text: 'Guten Tag,\n\nmeine Fassung.', _an: ['jemand@anders.invalid'], _kontakt: 'c-sperre1', _postfach: PF_PRIVAT } });
    // Die Art liest aus der geänderten Eingabe NUR Betreff und Text: gesendet wird an den vorbereiteten Empfänger, aus dem vorbereiteten Postfach.
    if (r.status === 200) expect(inboxSenden.mock.calls[0][1]).toEqual({ neu: { postfach: PF_BUSINESS, betreff: 'Meine Fassung' }, an: [{ email: 'erika@example.invalid', name: 'Erika Beispiel' }], text: 'Guten Tag,\n\nmeine Fassung.' });
    else expect(inboxSenden).not.toHaveBeenCalled();
    expect(r.status).toBe(200);
    for (const c of inboxSenden.mock.calls) expect(JSON.stringify(c[1])).not.toMatch(/anders\.invalid|c-sperre1/);
  });
  it('Stand: Werbesperre, Art. 18 oder andere Adresse seit dem Vorbereiten → 409, nichts gesendet, Karte bleibt offen', async () => {
    const v = await vorbereitet();
    await karteiAendern('c-erika1', k => ({ ...k, werbesperre: { seit: localDay(), grund: 'Widerspruch' } }));
    const a = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(a.status).toBe(409);
    expect(String(a.json.error)).toContain('Werbesperre');
    await karteiAendern('c-erika1', k => { const { werbesperre: _w, ...rest } = k; return { ...rest, eingeschraenkt: { seit: localDay(), grund: 'Antrag', von: 'anna' } }; });
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(409);
    await karteiAendern('c-erika1', k => { const { eingeschraenkt: _e, ...rest } = k; return { ...rest, email: 'neu@example.invalid' }; });
    const c = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(c.status).toBe(409);
    expect(String(c.json.error)).toContain('geändert');
    // Kontakt weg → 404; Postfach nicht mehr Business → nichts gesendet.
    await db.saveJson('kontakte', { kontakte: KONTAKTE().filter(k => k.id !== 'c-erika1') });
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(404);
    await db.saveJson('kontakte', { kontakte: KONTAKTE() });
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_BUSINESS, 'privat', 'Probe Business')] });
    expect([403, 409]).toContain((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status);
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await holen(v.id))?.status).toBe('offen');
  });
  it('lehnt die Inbox ab (Art. 18, § 7 UWG, Postfach getrennt) → Karte bleibt offen, ein neuer Klick darf es erneut versuchen', async () => {
    const v = await vorbereitet();
    sendeAntwort = { status: 409, body: { ok: false, code: 'uwg', fehler: 'Rückfrage.' } };
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(r.status).toBe(409);
    expect(String(r.json.error)).toContain('§ 7 UWG');
    expect((await holen(v.id))?.status).toBe('offen');
    expect((await kartei()).find(k => k.id === 'c-erika1')?.aktivitaeten).toEqual([]);
    sendeAntwort = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'anna@example.invalid' } };
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(200);
  });
  it('Ablehnen geht jederzeit — dabei wird nichts gesendet; die Art „mail“ verteilt nach dem Werkzeug', async () => {
    const v = await vorbereitet();
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'ablehnen', grund: 'schreibe ich selbst' })).status).toBe(200);
    expect(inboxSenden).not.toHaveBeenCalled();
    // Eine Antwort-Karte (anderes Werkzeug) nimmt die neue Art nie an — und umgekehrt die Antwort-Art keine neue Mail.
    const w = await vorbereitet({ kontakt: 'c-erika1', betreff: 'Zweite', text: 'Text' });
    const { MAIL_NEU_STAPEL_ART } = await import('@/lib/manni/mail-neu');
    const { MAIL_STAPEL_ART } = await import('@/lib/manni/mail-entwurf');
    expect(await MAIL_STAPEL_ART.freigeben(w, 'anna', { sitzung: true })).toMatchObject({ ok: false, status: 404 });
    expect((await holen(w.id))?.status).toBe('offen');
    expect(await MAIL_NEU_STAPEL_ART.freigeben({ ...w, id: 'v-gibtesnicht' }, 'anna', { sitzung: true })).toMatchObject({ ok: false, status: 404 });
    expect(inboxSenden).not.toHaveBeenCalled();
  });
});

describe('Mahn-Mail: zweite Karte nach „Mahnung vermerken“', () => {
  const mahnKarten = async () => (await karten()).filter(k => k.eingabe._art === 'mahnung');
  const mahntext = async (stufe: 1 | 2 | 3, am: string) => {
    const { mahnMail } = await import('@/lib/finanzen/rechnung/regeln');
    return mahnMail(stufe, { nummer: 'BSP-R-2026-0001', datum: tagVor(60), betrag: 1190, faellig: tagVor(40), empfaenger: { name: 'Erika Beispiel', firma: 'Probe Werke', email: 'erika@example.invalid' } }, { heute: am, absender: 'Beispiel Betrieb GmbH' });
  };

  it('nach dem Ja auf rechnung_mahnen liegt die Mahn-Mail-Karte bereit — Empfänger = Kontakt der Rechnung, Text = der Mahntext; nichts gesendet', async () => {
    const A = await import('@/lib/manni/aktion-werkzeug');
    const lauf = A.AKTION_WERKZEUGE[A.AKTION_WERKZEUG].lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<unknown>;
    await lauf({ aktion: 'rechnung_mahnen', felder: { id: 'BSP-R-2026-0001' } }, 'http://test', 'anna');
    const s = await import('@/lib/manni/stapel');
    const [mahnung] = (await s.lies()).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');
    expect(mahnung.eingabe).toMatchObject({ aktion: 'rechnung_mahnen', felder: { id: 'r-ueber1', stufe: '1' } });
    expect(await mahnKarten()).toHaveLength(0);
    // Ohne Sitzung wird weder vermerkt noch eine Mail-Karte gelegt.
    expect(await A.MANNI_STAPEL_ART.freigeben(mahnung, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await mahnKarten()).toHaveLength(0);
    const ja = await A.MANNI_STAPEL_ART.freigeben(mahnung, 'anna', { sitzung: true });
    expect(ja, JSON.stringify(ja)).toMatchObject({ ok: true });
    if (ja.ok) expect(ja.text).toContain('Mahn-Mail senden');
    const [karte] = await mahnKarten();
    expect(karte).toMatchObject({ werkzeug: WERKZEUG, gruppe: 'kontakte', person: 'anna', status: 'offen', rechte: 'aussen', bereich: 'business', titel: 'Mahn-Mail senden', bezug: { art: 'mail', id: 'neu:c-erika1' } });
    expect(karte.eingabe).toMatchObject({ _art: 'mahnung', _rechnung: 'r-ueber1', _stufe: 1, _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF_BUSINESS });
    // Die Karte trägt den Mahntext — genau den der Rechnung (Stufe 1 = Zahlungserinnerung, vermerkt heute).
    const soll = await mahntext(1, localDay());
    expect(karte.eingabe.text).toBe(soll.text);
    expect(karte.eingabe.betreff).toBe(soll.betreff);
    expect(String(karte.eingabe.betreff)).toContain('Zahlungserinnerung');
    expect(String(karte.eingabe.text)).toContain('BSP-R-2026-0001');
    expect(String(karte.eingabe.text)).toContain('1.190,00');
    expect(karte.nachher).toContain(soll.text);
    expect(karte.nachher).toContain('Erika Beispiel');
    expect(inboxSenden).not.toHaveBeenCalled();
    // Kein Ja per Wort, kein Kanal — wie jede Karte mit Außenwirkung.
    const S = await import('@/lib/manni/freigabe-schutz');
    expect(S.wortErlaubt(karte)).toBe(false);
    expect(S.freigabeWegPruefen(karte, { dienst: false, per: 'klick', stand: 's', kanal: 'telegram' })).toMatchObject({ status: 403 });
    // Dasselbe Werkzeug bereitet dieselbe Karte vor (Kennung oder Nummer) — nichts doppelt.
    const nochmal = await aus({ rechnung: 'BSP-R-2026-0001' });
    expect(nochmal.ok).toBe(true);
    expect(nochmal.text).not.toMatch(/Erika|erika@example\.invalid|Probe Werke|1\.190/);
    expect(await mahnKarten()).toHaveLength(1);
    // Der Klick sendet den Mahntext über die Sende-Stelle der Inbox und vermerkt die Aktivität.
    const r = await stapelPost(sitzung('anna'), { id: karte.id, entscheidung: 'freigeben', stand: await standVon(karte.id) });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    expect(inboxSenden.mock.calls[0][1]).toEqual({ neu: { postfach: PF_BUSINESS, betreff: soll.betreff }, an: [{ email: 'erika@example.invalid', name: 'Erika Beispiel' }], text: soll.text });
    const akt = ((await kartei()).find(k => k.id === 'c-erika1')?.aktivitaeten ?? []) as Record<string, unknown>[];
    expect(String(akt[0]?.text)).toContain('Mahnung (Stufe 1) per E-Mail gesendet');
  });
  it('nur eine gemahnte, offene Rechnung mit Kontakt; Empfänger und Text nie vom Modell', async () => {
    expect((await aus({ rechnung: 'r-frisch1' })).ergebnis.klasse).toBe('konflikt'); // noch keine Mahnung vermerkt
    expect((await aus({ rechnung: 'r-ohne1' })).ergebnis.klasse).toBe('nicht_gefunden'); // kein Kontakt an der Rechnung
    expect((await aus({ rechnung: 'gibt-es-nicht' })).ergebnis.klasse).toBe('nicht_gefunden');
    expect((await aus({ rechnung: 'r-sperre1', text: 'Zahlen Sie sofort.' })).ergebnis.klasse).toBe('eingabe');
    expect((await aus({ rechnung: 'r-sperre1', kontakt: 'c-erika1' })).ergebnis.klasse).toBe('eingabe');
    // Art. 18 hält auch die Mahn-Mail auf — ohne Namen in der Antwort.
    const art18 = await aus({ rechnung: 'r-art18' });
    expect(art18.ergebnis.klasse).toBe('sperre');
    expect(art18.text).not.toMatch(/Arne|Beispiel|@example/);
    // Fremder Haushalt liest keine Rechnung.
    expect((await aus({ rechnung: 'r-sperre1' }, { person: 'gast' })).ok).toBe(false);
    expect(await mahnKarten()).toHaveLength(0);
    // Eine Zahlungserinnerung ist keine Werbung: die Werbesperre hält sie nicht auf (Art. 18 schon, oben).
    expect((await aus({ rechnung: 'r-sperre1' })).ok).toBe(true);
    const [karte] = await mahnKarten();
    expect(karte.eingabe).toMatchObject({ _kontakt: 'c-sperre1', _rechnung: 'r-sperre1', _stufe: 1 });
    expect(String(karte.eingabe.betreff)).toContain('BSP-R-2026-0004');
  });
  it('inzwischen bezahlt bzw. andere Mahnstufe → 409, nichts gesendet', async () => {
    expect((await aus({ rechnung: 'r-sperre1' })).ok).toBe(true);
    const [karte] = await mahnKarten();
    await planAendern('r-sperre1', r => ({ ...r, status: 'bezahlt', bezahltAm: localDay() }));
    const bezahlt = await stapelPost(sitzung('anna'), { id: karte.id, entscheidung: 'freigeben', stand: await standVon(karte.id) });
    expect(bezahlt.status).toBe(409);
    expect(String(bezahlt.json.error)).toContain('bezahlt');
    await planAendern('r-sperre1', r => ({ ...r, status: 'gestellt', bezahltAm: undefined, mahnungen: [...gemahnt, { stufe: 2, am: localDay(), von: 'anna' }] }));
    expect((await stapelPost(sitzung('anna'), { id: karte.id, entscheidung: 'freigeben', stand: await standVon(karte.id) })).status).toBe(409);
    expect(inboxSenden).not.toHaveBeenCalled();
    expect((await holen(karte.id))?.status).toBe('offen');
  });
});
