// ─── Manni: Versand über das Postfach der Gesellschaft (19.12., lib/manni/mail-neu.ts · lib/manni/angebot-versandweg.ts) ───────────────────────
// Geprüft: der EINE Entscheid über den Versandweg (Postfach der Gesellschaft, sonst Brevo, sonst Gmail-Entwurf); `beleg_mail_vorbereiten` legt NUR eine
// Karte (sendet nie), Empfänger/Text/PDF kommen aus dem Beleg; Absender = das eigene Postfach der Gesellschaft (genau eins → gewählt, mehrere → Rückfrage,
// keins → Hinweis + Brevo-Weg); Art. 18 und Werbesperre abgelehnt; nie ein freier Empfänger; nie das Postfach einer anderen Person, nie ein Privat-
// Postfach; ein Konto „nur Business“ bereitet nichts vor; gesendet wird nur per Klick aus der eigenen Sitzung über die Sende-Stelle der Inbox mit GENAU
// dem PDF des Belegs (anderes PDF seit dem Vorbereiten → 409); `mail_neu_vorbereiten` wählt den Absender nach der Gesellschaft des Kontakts;
// `postfaecher_lage` zeigt nur eigene Postfächer ohne Zugangsdaten; der Anmeldename im Postfach-Formular (eigene Domain in iCloud).
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid); Senden gemockt (kein Netz, kein Versand).
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-postfach-versand-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-postfach-versand';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU', 'BREVO_API_KEY', 'BREVO_SCHREIBEN']) delete process.env[n];

let sendeAntwort: { status: number; body: Record<string, unknown> } = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'firma-eins@example.invalid', id: 'gesendet-1' } };
const inboxSenden = vi.fn(async (_person: string, _b: Record<string, unknown>, _wer?: unknown) => sendeAntwort);
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

import { localDay } from '@/lib/zeit';
import { tagPlus } from '@/lib/kalender/zeit';
import { angebotVersandweg, keinPostfachSatz } from '@/lib/manni/angebot-versandweg';

const HAUS = 'haus-pv';
const J = '2026-10-01T10:00:00.000Z';
const PF_EINS = 'pf-11111111-1111-4111-8111-111111111111';
const PF_ZWEI = 'pf-22222222-2222-4222-8222-222222222222';
const PF_EINS_B = 'pf-33333333-3333-4333-8333-333333333333';
const PF_PRIVAT = 'pf-44444444-4444-4444-8444-444444444444';
const PF_BEN = 'pf-55555555-5555-4555-8555-555555555555';
const PF_PARTNER = 'pf-66666666-6666-4666-8666-666666666666';
const BELEG = 'beleg_mail_vorbereiten';
const KARTE = 'mail_neu_vorbereiten';
const PDF_EINS = 'd-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const PDF_ZWEI = 'd-bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PDF_RECHNUNG = 'd-cccccccc-cccc-4ccc-8ccc-cccccccccccc';
const SUMME = 'a'.repeat(64);

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const KONTAKTE = () => [
  kontakt('c-erika1', 'Erika'),
  kontakt('c-zweite1', 'Zora'),
  kontakt('c-sperre1', 'Sven', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
  kontakt('c-art18', 'Arne', { eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'anna' } }),
];
const postfach = (id: string, bereich: string | null, name: string) => ({ id, quelle: 'imap', bereich, anzeigename: name, adresse: `${name.toLowerCase().replace(/[^a-z]/g, '')}@example.invalid`, angelegtAm: J, benutzer: 'geheimer-anmeldename', imap: { host: 'imap.demo.example.invalid', port: 993, sicherheit: 'ssl' } });
const angebot = (id: string, nr: string, x: Record<string, unknown> = {}) => ({
  id, nummer: nr, gesellschaft: 'ug', kontaktId: 'c-erika1', firmaId: 'f-probe', titel: 'Begleitung im Vertrieb', positionen: [], einleitung: '', schluss: '',
  gueltigBis: tagPlus(localDay(), 14), zahlungszielTage: 14, status: 'gestellt', version: 1, gestelltAm: J, gestelltVon: 'anna', pdfDateiId: PDF_EINS, pruefsumme: SUMME, ...x,
});
const ANGEBOTE = () => [
  angebot('a-eins1', 'BSP-A-2026-0001'),
  angebot('a-zwei1', 'ZWE-A-2026-0001', { gesellschaft: 'kdv', kontaktId: 'c-zweite1', pdfDateiId: PDF_ZWEI }),
  angebot('a-entwurf1', '', { status: 'entwurf', nummer: undefined, pdfDateiId: undefined, pruefsumme: undefined }),
  angebot('a-sperre1', 'BSP-A-2026-0002', { kontaktId: 'c-sperre1' }),
  angebot('a-art18', 'BSP-A-2026-0003', { kontaktId: 'c-art18' }),
];
const POSTFAECHER_ANNA = () => [postfach(PF_EINS, 'ug', 'Firma Eins'), postfach(PF_ZWEI, 'kdv', 'Firma Zwei'), postfach(PF_PRIVAT, 'privat', 'Privat')];

const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });
let db: typeof import('@/lib/store/local-db');
type Karte = import('@/lib/manni/stapel').Vorschlag;

const aus = async (werkzeug: string, eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(werkzeug, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const karten = async (): Promise<Karte[]> => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === KARTE);
const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};
const standVon = async (id: string) => { const s = await import('@/lib/manni/stapel'); return s.vorschlagStand((await s.hole(id))!); };
const holen = async (id: string) => (await import('@/lib/manni/stapel')).hole(id);
const crmAendern = async (f: (c: Record<string, unknown>) => Record<string, unknown>) => db.saveJson('crm', f((await db.loadJson<Record<string, unknown>>('crm'))!));
const angebotAendern = (id: string, x: Record<string, unknown>) => crmAendern(c => ({ ...c, angebote: (c.angebote as Record<string, unknown>[]).map(a => (a.id === id ? { ...a, ...x } : a)) }));
const vorbereitet = async (eingabe: Record<string, unknown> = { angebot: 'a-eins1' }) => {
  const lauf = await aus(BELEG, eingabe);
  expect(lauf.ok, lauf.text).toBe(true);
  return (await karten())[0];
};

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'partner', 'mitglied', { finanzRecht: 'business' }), konto('k4', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  await db.saveJson('tasks', { tasks: [], projects: [] });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [
    { id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' },
    { id: 'kdv', firmierung: 'Zweite Beispiel UG', strasse: 'Beispielweg 2', plz: '12345', ort: 'Musterstadt', kurz: 'ZWE' },
  ] });
  await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: 'Beispiel Betrieb GmbH', anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: 'datenschutz@example.invalid', seite: 'example.invalid/datenschutz' } });
  await db.saveJson('postfaecher--ben', { v: 1, postfaecher: [postfach(PF_BEN, 'ug', 'Ben Firma')] });
  await db.saveJson('postfaecher--partner', { v: 1, postfaecher: [postfach(PF_PARTNER, 'ug', 'Partner Firma')] });
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  await stapelLeeren();
  inboxSenden.mockClear();
  sendeAntwort = { status: 200, body: { ok: true, an: ['erika@example.invalid'], von: 'firma-eins@example.invalid', id: 'gesendet-1' } };
  await db.saveJson('kontakte', { kontakte: KONTAKTE() });
  await db.saveJson('postfaecher--anna', { v: 1, postfaecher: POSTFAECHER_ANNA() });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', rolle: 'kunde', geaendert: J }], angebote: ANGEBOTE() });
  await db.saveJson('finanzplan', { firmen: [{ id: 'ug', name: 'Beispiel Betrieb', stand: '2026-10-01', kontostand: 0 }], rechnungen: [
    { id: 'r-eins1', firmaId: 'ug', kundeFirmaId: 'f-probe', kunde: 'Probe Werke', titel: 'Begleitung Oktober', betrag: 1190, status: 'gestellt', nummer: 'BSP-R-2026-0001', datum: tagPlus(localDay(), -5), faellig: tagPlus(localDay(), 9), kontaktId: 'c-erika1', pdfDateiId: PDF_RECHNUNG, sha256: SUMME, empfaenger: { name: 'Erika Beispiel', firma: 'Probe Werke', email: 'erika@example.invalid' } },
    { id: 'r-ohnepdf', firmaId: 'ug', kundeFirmaId: 'f-probe', kunde: 'Probe Werke', titel: 'Ohne PDF', betrag: 100, status: 'gestellt', nummer: 'BSP-R-2026-0002', datum: tagPlus(localDay(), -5), faellig: tagPlus(localDay(), 9), kontaktId: 'c-erika1' },
  ], zahlungen: [], merkposten: [] });
});

describe('Der EINE Entscheid über den Versandweg (rein)', () => {
  const pf = (id: string, bereich: string | null) => ({ id, name: `Postfach ${id}`, bereich });
  it('Postfach der Gesellschaft, sonst Brevo, sonst Gmail-Entwurf, sonst keiner', () => {
    const basis = { gesellschaft: 'ug', gesellschaftName: 'Beispiel Betrieb', brevoBereit: true, gmailBereit: true };
    expect(angebotVersandweg({ ...basis, postfaecher: [pf('a', 'ug'), pf('b', 'kdv')] })).toMatchObject({ weg: 'postfach', postfach: { id: 'a' }, werkzeug: BELEG });
    expect(angebotVersandweg({ ...basis, postfaecher: [pf('a', 'ug'), pf('c', 'ug')] })).toMatchObject({ weg: 'postfach-wahl', postfaecher: [{ id: 'a' }, { id: 'c' }] });
    // Ein Postfach einer ANDEREN Gesellschaft, ein Privat-Postfach und eins ohne Bereich zählen nie.
    const fremd = [pf('b', 'kdv'), pf('p', 'privat'), pf('o', null)];
    const brevo = angebotVersandweg({ ...basis, postfaecher: fremd });
    expect(brevo).toMatchObject({ weg: 'brevo', aktion: 'angebot_senden' });
    expect(brevo.satz).toContain('Für Beispiel Betrieb ist kein Postfach angebunden — Inbox › Postfächer.');
    expect(angebotVersandweg({ ...basis, brevoBereit: false, postfaecher: fremd }).weg).toBe('gmail-entwurf');
    expect(angebotVersandweg({ ...basis, brevoBereit: false, gmailBereit: false, postfaecher: [] }).weg).toBe('keiner');
    expect(keinPostfachSatz()).toBe('Für diese Gesellschaft ist kein Postfach angebunden — Inbox › Postfächer.');
  });
  it('lädt für die Person: nur ihre eigenen Postfächer der Gesellschaft', async () => {
    const { angebotVersandwegFuer, eigeneGesellschaftsPostfaecher } = await import('@/lib/manni/angebot-versandweg');
    expect(await angebotVersandwegFuer('anna', 'ug')).toMatchObject({ weg: 'postfach', postfach: { id: PF_EINS } });
    expect(await angebotVersandwegFuer('anna', 'kdv')).toMatchObject({ weg: 'postfach', postfach: { id: PF_ZWEI } });
    // Nie das Privat-Postfach, nie eins von Ben.
    expect((await eigeneGesellschaftsPostfaecher('anna')).map(p => p.id).sort()).toEqual([PF_EINS, PF_ZWEI].sort());
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_PRIVAT, 'privat', 'Privat')] });
    expect((await angebotVersandwegFuer('anna', 'ug')).weg).toBe('keiner');
  });
});

describe('Vertrag und Werkzeug-Wahl', () => {
  it('Vertrag: beleg_mail_vorbereiten nur Vorschlag (Business), postfaecher_lage nur lesen; das Schema kennt kein Feld für Adresse, Text oder Datei', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon(BELEG)).toMatchObject({ rechteklasse: 'vorschlag', bereich: 'business', risiko: 'frei' });
    expect(vertragVon('postfaecher_lage')).toMatchObject({ rechteklasse: 'lesen', risiko: 'frei' });
    expect(Object.keys((vertragVon(BELEG)!.eingabe as { properties: Record<string, unknown> }).properties).sort()).toEqual(['angebot', 'postfach', 'rechnung']);
  });
  it('Business bietet beide an — der Modus Privat das Beleg-Werkzeug nie', async () => {
    const { manniWerkzeugWahl, MANNI_DIREKT, MANNI_GRENZE, MANNI_BUEHNE } = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set(MANNI_DIREKT);
    for (const text of ['Schick das Angebot an die Kundin raus', 'Verschick die Rechnung mit PDF', 'Das Angebot soll aus dem Postfach der zweiten Firma gesendet werden']) {
      const b = manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' });
      expect(b.namen, text).toContain(BELEG);
      expect(b.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
      expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'privat' }).namen, text).not.toContain(BELEG);
    }
    for (const text of ['Welche Postfächer habe ich?', 'Aus welchem Postfach geht das raus?']) expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' }).namen, text).toContain('postfaecher_lage');
  });
});

describe('Angebot mit PDF vorbereiten: nur eine Karte, nie ein Versand', () => {
  it('legt die Karte: Empfänger aus dem Angebot, Text aus der Vorlage, PDF des Angebots, Absender = das Postfach DIESER Gesellschaft', async () => {
    const lauf = await aus(BELEG, { angebot: 'BSP-A-2026-0001' });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.gestapelt).toBe(true);
    expect(inboxSenden).not.toHaveBeenCalled();
    expect(lauf.text).toContain('NICHT GESENDET');
    expect(lauf.text).toContain(PF_EINS);
    expect(lauf.text).toContain('Postfach der Gesellschaft');
    // Die Antwort an das Modell trägt nie die volle Adresse.
    expect(lauf.text).not.toContain('erika@example.invalid');
    const [v] = await karten();
    expect(v).toMatchObject({ rechte: 'aussen', bereich: 'business', person: 'anna', bezug: { art: 'mail', id: 'neu:c-erika1' } });
    expect(v.eingabe).toMatchObject({ _art: 'beleg', _belegArt: 'angebot', _belegId: 'a-eins1', _pdf: PDF_EINS, _pruefsumme: SUMME, _kontakt: 'c-erika1', _an: ['erika@example.invalid'], _postfach: PF_EINS });
    expect(String(v.eingabe?.betreff)).toContain('BSP-A-2026-0001');
    expect(String(v.eingabe?.text)).toContain('Beispiel Betrieb GmbH');
    expect(String(v.eingabe?._fuss)).toContain('Datenschutz');
    expect(v.nachher).toContain('Firma Eins');
    expect(v.nachher).toContain('Anhang: Angebot BSP-A-2026-0001 (PDF)');
    expect(v.anlass).toContain('Postfach der Gesellschaft');
    // Der Titel im Stapel nennt weder Namen noch Nummer.
    expect(v.titel).toBe('Angebot mit PDF senden');
  });
  it('das Angebot der ZWEITEN Gesellschaft geht aus deren Postfach — nie aus dem der ersten', async () => {
    const v = await vorbereitet({ angebot: 'a-zwei1' });
    expect(v.eingabe).toMatchObject({ _postfach: PF_ZWEI, _pdf: PDF_ZWEI, _kontakt: 'c-zweite1' });
    expect(String(v.eingabe?.text)).toContain('Zweite Beispiel UG');
  });
  it('kein Postfach der Gesellschaft: verständlicher Hinweis + Brevo-Weg, keine Karte — auch wenn ein Postfach einer anderen Gesellschaft da ist', async () => {
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_EINS, 'ug', 'Firma Eins'), postfach(PF_PRIVAT, 'privat', 'Privat')] });
    const lauf = await aus(BELEG, { angebot: 'a-zwei1' });
    expect(lauf.ok).toBe(false);
    expect(lauf.text).toMatch(/Für .{1,80} ist kein Postfach angebunden — Inbox › Postfächer\./);
    expect(lauf.text).toContain('angebot_senden');
    expect(await karten()).toHaveLength(0);
    // Ausdrücklich genannt geht ein anderes eigenes Business-Postfach — die Karte zeigt es.
    const v = await vorbereitet({ angebot: 'a-zwei1', postfach: PF_EINS });
    expect(v.eingabe?._postfach).toBe(PF_EINS);
    expect(v.anlass).toContain('von der Person genannt');
  });
  it('mehrere Postfächer der Gesellschaft: Rückfrage mit GENAU diesen, erst mit postfach die Karte', async () => {
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [...POSTFAECHER_ANNA(), postfach(PF_EINS_B, 'ug', 'Firma Eins Vertrieb')] });
    const lauf = await aus(BELEG, { angebot: 'a-eins1' });
    expect(lauf.ok).toBe(false);
    expect(lauf.text).toContain(PF_EINS);
    expect(lauf.text).toContain(PF_EINS_B);
    expect(lauf.text).not.toContain(PF_ZWEI);
    expect(lauf.text).not.toContain(PF_PRIVAT);
    expect(await karten()).toHaveLength(0);
    expect((await vorbereitet({ angebot: 'a-eins1', postfach: PF_EINS_B })).eingabe?._postfach).toBe(PF_EINS_B);
  });
  // Ein Feld, das das Schema nicht kennt, lehnt schon die Hülle ab (Eingabe-Prüfung) — das Werkzeug selbst zusätzlich.
  const FREMDES_FELD = /Eingabe für|kommen aus dem Angebot/;
  it('abgelehnt: Art. 18, Werbesperre, Entwurf, unbekannt, beide/keins, freier Empfänger oder eigener Text', async () => {
    for (const [eingabe, muster] of [
      [{ angebot: 'a-art18' }, /Art\. 18/],
      [{ angebot: 'a-sperre1' }, /Werbesperre/],
      [{ angebot: 'a-entwurf1' }, /Erst stellen/],
      [{ angebot: 'a-gibtsnicht' }, /gibt es nicht/],
      [{}, /Genau eins/],
      [{ angebot: 'a-eins1', rechnung: 'r-eins1' }, /Genau eins/],
      [{ angebot: 'a-eins1', an: 'fremd@example.invalid' }, FREMDES_FELD],
      [{ angebot: 'a-eins1', email: 'fremd@example.invalid' }, FREMDES_FELD],
      [{ angebot: 'a-eins1', text: 'Eigener Text' }, FREMDES_FELD],
      [{ angebot: 'a-eins1', anhaenge: [{ datei: PDF_ZWEI }] }, FREMDES_FELD],
    ] as [Record<string, unknown>, RegExp][]) {
      const lauf = await aus(BELEG, eingabe);
      expect(lauf.ok, JSON.stringify(eingabe)).toBe(false);
      expect(lauf.text, JSON.stringify(eingabe)).toMatch(muster);
    }
    expect(await karten()).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('nie das Postfach einer anderen Person, nie ein Privat-Postfach', async () => {
    const fremd = await aus(BELEG, { angebot: 'a-eins1', postfach: PF_BEN });
    expect(fremd.ok).toBe(false);
    expect(fremd.text).toMatch(/eigenen Mail-Postfächern nicht/);
    const privat = await aus(BELEG, { angebot: 'a-eins1', postfach: PF_PRIVAT });
    expect(privat.ok).toBe(false);
    expect(privat.text).toMatch(/Business-Bereich/);
    expect(await karten()).toHaveLength(0);
  });
  it('Sicht Privat, fremder Haushalt und das Konto „nur Business“ bereiten nichts vor', async () => {
    expect((await aus(BELEG, { angebot: 'a-eins1' }, { sicht: 'privat' })).ok).toBe(false);
    expect((await aus(BELEG, { angebot: 'a-eins1' }, { person: 'gast' })).ok).toBe(false);
    const partner = await aus(BELEG, { angebot: 'a-eins1' }, { person: 'partner' });
    expect(partner.ok).toBe(false);
    expect(partner.text).toContain('nur Inhaber und volle Mitglieder');
    expect(await karten()).toHaveLength(0);
  });
  it('ohne vollständigen Datenschutzhinweis geht kein Angebot hinaus', async () => {
    await db.saveJson('datenschutz-einrichtung', {});
    try {
      const lauf = await aus(BELEG, { angebot: 'a-eins1' });
      expect(lauf.ok).toBe(false);
      expect(lauf.text).toContain('Datenschutzhinweis unvollständig');
    } finally {
      await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: 'Beispiel Betrieb GmbH', anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: 'datenschutz@example.invalid', seite: 'example.invalid/datenschutz' } });
    }
  });
});

describe('Senden: nur der Klick aus der eigenen Sitzung, über die Sende-Stelle der Inbox, mit GENAU dem PDF', () => {
  it('Klick → EIN Aufruf der Sende-Stelle: Postfach der Gesellschaft, Empfänger der Karte, PDF als Anhang, Beleg dazu, Text + fester Nachsatz', async () => {
    const v = await vorbereitet();
    const stand = await standVon(v.id);
    // Nie per Wort, nie über den Dienstweg, nie ohne Stand.
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' })).toMatchObject({ status: 409, json: { code: 'nur-klick' } });
    expect(await stapelPost(dienst('anna'), { id: v.id, entscheidung: 'freigeben', stand })).toMatchObject({ status: 403, json: { code: 'nur-sitzung' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben' })).toMatchObject({ status: 409, json: { code: 'stand-fehlt' } });
    // Eine andere Person des Haushalts sendet die Post nicht.
    expect((await stapelPost(sitzung('ben'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBeGreaterThanOrEqual(400);
    expect(inboxSenden).not.toHaveBeenCalled();
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(inboxSenden).toHaveBeenCalledTimes(1);
    const [person, b] = inboxSenden.mock.calls[0];
    expect(person).toBe('anna');
    expect(b).toMatchObject({ neu: { postfach: PF_EINS }, an: [{ email: 'erika@example.invalid' }], anhaenge: [{ datei: PDF_EINS }], beleg: { art: 'angebot', id: 'a-eins1' } });
    expect(String(b.text)).toContain(String(v.eingabe?.text));
    expect(String(b.text).endsWith(String(v.eingabe?._fuss))).toBe(true);
    expect((await holen(v.id))?.status).toBe('freigegeben');
    // Ein zweiter Klick sendet nichts mehr.
    await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand });
    expect(inboxSenden).toHaveBeenCalledTimes(1);
  });
  it('„Ändern & freigeben“ ändert nur Betreff und Text — Empfänger, Postfach, PDF und Nachsatz bleiben', async () => {
    const v = await vorbereitet();
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id), eingabe: { betreff: 'Unser Angebot', text: 'Guten Tag,\n\nanbei das Angebot.\n\nViele Grüße', _an: ['fremd@example.invalid'], _postfach: PF_ZWEI, _pdf: PDF_ZWEI, _fuss: '' } });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [, b] = inboxSenden.mock.calls[0];
    expect(b).toMatchObject({ neu: { postfach: PF_EINS, betreff: 'Unser Angebot' }, an: [{ email: 'erika@example.invalid' }], anhaenge: [{ datei: PDF_EINS }] });
    expect(String(b.text).startsWith('Guten Tag,\n\nanbei das Angebot.')).toBe(true);
    expect(String(b.text)).toContain('Datenschutz');
  });
  it('anderes PDF, andere Person oder nicht mehr gestellt seit dem Vorbereiten → 409, nichts gesendet, die Karte bleibt offen', async () => {
    for (const aenderung of [{ pdfDateiId: PDF_ZWEI }, { pruefsumme: 'b'.repeat(64) }, { kontaktId: 'c-zweite1' }, { status: 'angenommen' }]) {
      await stapelLeeren();
      await db.saveJson('crm', { ...(await db.loadJson<Record<string, unknown>>('crm'))!, angebote: ANGEBOTE() });
      const v = await vorbereitet();
      await angebotAendern('a-eins1', aenderung);
      const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
      expect(r.status, JSON.stringify(aenderung)).toBe(409);
      expect((await holen(v.id))?.status, JSON.stringify(aenderung)).toBe('offen');
    }
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Art. 18 oder ein umgehängtes Postfach nach dem Vorbereiten → nichts gesendet', async () => {
    const v = await vorbereitet();
    await db.saveJson('kontakte', { kontakte: KONTAKTE().map(k => (k.id === 'c-erika1' ? { ...k, eingeschraenkt: { seit: '2026-10-03', grund: 'Antrag', von: 'anna' } } : k)) });
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(409);
    await db.saveJson('kontakte', { kontakte: KONTAKTE() });
    // Das Postfach gehört inzwischen zu Privat → nie für ein Business-Angebot.
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_EINS, 'privat', 'Firma Eins')] });
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBe(403);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('wird das Konto nach dem Vorbereiten „nur Business“, sendet der Klick nichts', async () => {
    const v = await vorbereitet();
    const konten = (await db.loadJson<{ konten: Record<string, unknown>[]; einladungen: unknown[] }>('konten'))!;
    await db.saveJson('konten', { ...konten, konten: konten.konten.map(k => (k.speicher === 'ben' ? { ...k, rolle: 'inhaber' } : k.speicher === 'anna' ? { ...k, rolle: 'mitglied', finanzRecht: 'business' } : k)) });
    try {
      expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).toBeGreaterThanOrEqual(400);
      expect(inboxSenden).not.toHaveBeenCalled();
    } finally { await db.saveJson('konten', konten); }
  });
});

describe('Rechnung mit PDF', () => {
  it('gestellte Rechnung mit PDF → Karte; der Klick sendet mit Beleg „rechnung“ und GENAU ihrem PDF', async () => {
    const lauf = await aus(BELEG, { rechnung: 'BSP-R-2026-0001' });
    expect(lauf.ok, lauf.text).toBe(true);
    const [v] = await karten();
    expect(v.eingabe).toMatchObject({ _art: 'beleg', _belegArt: 'rechnung', _belegId: 'r-eins1', _pdf: PDF_RECHNUNG, _postfach: PF_EINS, _kontakt: 'c-erika1' });
    expect(v.titel).toBe('Rechnung mit PDF senden');
    const r = await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) });
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect(inboxSenden.mock.calls[0][1]).toMatchObject({ anhaenge: [{ datei: PDF_RECHNUNG }], beleg: { art: 'rechnung', id: 'r-eins1' }, neu: { postfach: PF_EINS } });
  });
  it('ohne PDF aus MAKE OS → abgelehnt', async () => {
    const lauf = await aus(BELEG, { rechnung: 'r-ohnepdf' });
    expect(lauf.ok).toBe(false);
    expect(lauf.text).toContain('kein PDF');
  });
});

describe('mail_neu_vorbereiten: Absender nach der Gesellschaft des Kontakts', () => {
  const MAIL = { betreff: 'Kurze Rückfrage', text: 'Guten Tag,\n\npasst das Angebot so?\n\nViele Grüße' };
  it('gestelltes Angebot der zweiten Gesellschaft → ihr Postfach, an der Karte genannt', async () => {
    const lauf = await aus(KARTE, { kontakt: 'c-zweite1', ...MAIL });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toContain('Postfach der Gesellschaft');
    const [v] = await karten();
    expect(v.eingabe?._postfach).toBe(PF_ZWEI);
    expect(v.anlass).toContain('Postfach der Gesellschaft');
  });
  it('die Gesellschaft des Kontakts hat kein Postfach → Hinweis mit den eigenen Postfächern, keine Karte; genannt geht es', async () => {
    await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [postfach(PF_EINS, 'ug', 'Firma Eins')] });
    const lauf = await aus(KARTE, { kontakt: 'c-zweite1', ...MAIL });
    expect(lauf.ok).toBe(false);
    expect(lauf.text).toContain('kein Postfach angebunden — Inbox › Postfächer');
    expect(lauf.text).toContain(PF_EINS);
    expect(await karten()).toHaveLength(0);
    expect((await aus(KARTE, { kontakt: 'c-zweite1', ...MAIL, postfach: PF_EINS })).ok).toBe(true);
  });
  it('ohne Bezug zu einer Gesellschaft wie bisher: mehrere Postfächer → Rückfrage mit allen', async () => {
    await crmAendern(c => ({ ...c, angebote: [] }));
    const lauf = await aus(KARTE, { kontakt: 'c-erika1', ...MAIL });
    expect(lauf.ok).toBe(false);
    expect(lauf.text).toContain(PF_EINS);
    expect(lauf.text).toContain(PF_ZWEI);
    expect(lauf.text).not.toContain(PF_PRIVAT);
  });
});

describe('postfaecher_lage: nur eigene Postfächer, nie Zugangsdaten', () => {
  it('Business: die eigenen Business-Postfächer mit Bereich und Adresse — kein Privat-Postfach, keins von Ben, kein Anmeldename, kein Server', async () => {
    const lauf = await aus('postfaecher_lage', {});
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toContain(PF_EINS);
    expect(lauf.text).toContain(PF_ZWEI);
    expect(lauf.text).toContain('firmaeins@example.invalid');
    expect(lauf.text).toMatch(/Gesellschaft ug/);
    for (const nie of [PF_PRIVAT, PF_BEN, PF_PARTNER, 'geheimer-anmeldename', 'imap.demo.example.invalid', 'passwort']) expect(lauf.text, nie).not.toContain(nie);
  });
  it('Privat: nur das Privat-Postfach; das Konto „nur Business“ bekommt nie die Sicht Privat', async () => {
    const privat = await aus('postfaecher_lage', {}, { sicht: 'privat' });
    expect(privat.text).toContain(PF_PRIVAT);
    expect(privat.text).not.toContain(PF_EINS);
    const partner = await aus('postfaecher_lage', {}, { person: 'partner', sicht: 'privat' });
    expect(partner.text).not.toContain('Privat,');
    expect(partner.text).not.toContain(PF_EINS);
  });
});

describe('Postfach anbinden: abweichender Anmeldename (eigene Domain in iCloud, eigener Server)', () => {
  it('iCloud: die iCloud-Adresse → IMAP der Teil vor dem @, SMTP die volle Adresse; ohne Angabe wie bisher', async () => {
    const { anmeldenameAus } = await import('@/lib/postfach/register');
    expect(anmeldenameAus('icloud', '')).toEqual({});
    expect(anmeldenameAus('icloud', undefined)).toEqual({});
    expect(anmeldenameAus('icloud', ' Beispiel.Name@icloud.com ')).toEqual({ benutzer: 'beispiel.name', smtpBenutzer: 'beispiel.name@icloud.com' });
    expect(() => anmeldenameAus('icloud', 'nur-ein-name')).toThrow(/iCloud-Adresse/);
    expect(() => anmeldenameAus('icloud', 'a@icloud.com', 'b@icloud.com')).toThrow(/EINEN Anmeldenamen/);
  });
  it('eigener Server: wörtlich, getrennt für den Postausgang; Leerzeichen und Überlänge abgelehnt, nie gekürzt', async () => {
    const { anmeldenameAus } = await import('@/lib/postfach/register');
    expect(anmeldenameAus('eigen', 'Konto-123')).toEqual({ benutzer: 'Konto-123', smtpBenutzer: 'Konto-123' });
    expect(anmeldenameAus('eigen', 'konto-ein', 'konto-aus')).toEqual({ benutzer: 'konto-ein', smtpBenutzer: 'konto-aus' });
    expect(anmeldenameAus('eigen', '', 'nur-ausgang')).toEqual({ smtpBenutzer: 'nur-ausgang' });
    expect(() => anmeldenameAus('eigen', 'mit leerzeichen')).toThrow();
    expect(() => anmeldenameAus('eigen', 'x'.repeat(300))).toThrow(/länger/);
  });
  it('angelegt wird mit dem Anmeldenamen; ohne ihn mit der Regel des Anbieters', async () => {
    const { postfachAnlegen, ladePostfach } = await import('@/lib/postfach/register');
    const basis = { quelle: 'imap' as const, anbieter: 'icloud' as const, passwort: 'nur-im-test', bereich: 'kdv', ordner: { posteingang: 'INBOX' }, idle: false };
    const mit = await postfachAnlegen('ben', { ...basis, adresse: 'vertrieb@firma.example.invalid', benutzer: 'beispiel.name', smtpBenutzer: 'beispiel.name@icloud.com' });
    expect(await ladePostfach('ben', mit.id)).toMatchObject({ adresse: 'vertrieb@firma.example.invalid', benutzer: 'beispiel.name', smtpBenutzer: 'beispiel.name@icloud.com', bereich: 'kdv' });
    const ohne = await postfachAnlegen('ben', { ...basis, adresse: 'person@icloud.example.invalid' });
    expect(await ladePostfach('ben', ohne.id)).toMatchObject({ benutzer: 'person', smtpBenutzer: 'person@icloud.example.invalid' });
  });
});
