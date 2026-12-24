// ─── Manni bedient die Finanzen — Abdeckung P3 (19.12., MANNI_ABDECKUNG.md) ───────────────────────────────────────────────────────────────
// Erfundene Konten und Daten (`@example.invalid`), eigener Datenordner, kein Netz. Je Fähigkeit geprüft:
//   · geht im Modus Business — als KARTE (vorbereiten schreibt nichts), ausgeführt erst auf das Ja aus der eigenen Sitzung über die Route der Oberfläche;
//   · abgelehnt im Modus Privat, für einen fremden Haushalt und ohne Person;
//   · Privates ist aus dem Gespräch nicht erreichbar (private Buchung, privates Konto, Privat-Pfad der Planung, Privat-Frist);
//   · Geld (Storno, Zurückziehen, Kontostand, Beleg) nie über den Dienstweg; alles mit `abfrage` nie über den Dienstweg;
//   · Stand-Konflikt → 409, die Karte bleibt offen, nichts geschrieben.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, readFileSync } from 'node:fs';
import { stapelRoh } from './stapel-hilfe';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-abdeckung-finanzen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-abdeckung-finanzen', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION, aktionPruefen, nurMitSitzung } from '@/lib/manni/aktionen';
import { AKTIONEN_FINANZEN, KONTO_ARTEN_IDS, NUR_BUSINESS_GESELLSCHAFT, REGEL_FELDER } from '@/lib/manni/aktionen/finanzen';
import { AKTION_NUR_BUSINESS, AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART, aktionAusfuehren } from '@/lib/manni/aktion-werkzeug';
import { GELD_NUR_BUSINESS, GELD_SATZ_AKTIONEN, geldAufloesen, type GeldLesen, type RechnungZeile } from '@/lib/manni/geld-satz';
import { BUCHHALTUNG_NUR_BUSINESS, buchhaltungLage, buchungOffen, seiteAus } from '@/lib/manni/finanz-werkzeuge';
import { BUSINESS_GESELLSCHAFTEN, GESELLSCHAFTEN, istBusinessGesellschaft } from '@/lib/einheiten';
import { HAUS, kontenSaeen } from './fixtures/agenten-kern';
import type { Vorschlag } from '@/lib/manni/stapel';
import type { FinanzplanFile } from '@/lib/finanzen/finanzplan-bestand';

afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  rmSync(ordner, { recursive: true, force: true });
});

const G = BUSINESS_GESELLSCHAFTEN[0];
const PRIVAT_EINHEIT = GESELLSCHAFTEN.find(g => !istBusinessGesellschaft(g));
const IDS = ['rechnung_stornieren', 'rechnung_zurueckziehen', 'rechnung_kopieren', 'rechnung_zuordnen', 'buchung_zuordnen', 'buchungsregel_lernen',
  'konto_anlegen', 'kontostand_eintragen', 'konto_archivieren', 'finanzplan_wert', 'steuer_frist_abhaken', 'beleg_uebernehmen'] as const;

type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const vorbereiten = (aktion: string, felder: Record<string, unknown>, person: string | undefined = 'person-a', kontext?: Kontext) =>
  AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, kontext);
const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));
const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni');
const offen = async () => (await karten()).filter(v => v.status === 'offen');
/** Vorbereiten und die neu entstandene Karte zurückgeben. */
async function karteFuer(aktion: string, felder: Record<string, unknown>, person = 'person-a', kontext?: Kontext): Promise<Vorschlag> {
  const vorher = new Set((await karten()).map(k => k.id));
  const r = await vorbereiten(aktion, felder, person, kontext);
  expect(text(r), `${aktion}: ${text(r)}`).toMatch(/NICHT AUSGEFÜHRT/);
  const neu = (await offen()).filter(k => !vorher.has(k.id));
  expect(neu, aktion).toHaveLength(1);
  expect(neu[0].eingabe.aktion).toBe(aktion);
  return neu[0];
}
const ja = (k: Vorschlag, person = 'person-a', sitzung = true) => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
const istOffen = async (id: string) => (await karten()).find(k => k.id === id)?.status === 'offen';

let db: typeof import('@/lib/store/local-db');
type H = (r: Request) => Promise<Response>;
let rechnungRoute: { POST: H };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const rePost = async (body: Record<string, unknown>, person = 'person-a'): Promise<{ status: number; d: Record<string, any> }> => {
  const x = await rechnungRoute.POST(new Request('http://test/api/rechnung', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': person }, body: JSON.stringify(body) }));
  return { status: x.status, d: await x.json() };
};
let anf = 0;
const POS = [{ id: 'p1', titel: 'Workshop', text: '', menge: 1, einheit: 'Tag', einzelpreisCent: 150000, ustSatz: 19 }];
const EMPF = { firma: 'Beispiel Kunde GmbH', strasse: 'Weg 1', plz: '12345', ort: 'Musterstadt' };
async function gestellt(g: string = G, kontaktId: string | undefined = 'c-lea1'): Promise<{ id: string; fassung: string; nummer: string }> {
  const n = await rePost({ aktion: 'neu', quelle: 'frei', firmaId: g, ...(kontaktId ? { kontaktId } : {}) });
  expect(n.status, JSON.stringify(n.d)).toBe(200);
  const s = await rePost({ aktion: 'speichern', id: n.d.rechnung.id, stand: n.d.rechnung.fassung, felder: { leistungVon: '2026-10-01', positionen: POS, empfaenger: EMPF } });
  expect(s.status, JSON.stringify(s.d)).toBe(200);
  const r = await rePost({ aktion: 'stellen', id: s.d.rechnung.id, stand: s.d.rechnung.fassung, anfrageId: `anf-abd-${++anf}` });
  expect(r.status, JSON.stringify(r.d)).toBe(200);
  return r.d.rechnung;
}
const plan = async () => (await db.loadJson<FinanzplanFile>('finanzplan'))!;
const rechnung = async (id: string) => (await plan()).rechnungen.find(r => r.id === id);
interface Bu { id: string; ort?: string; kategorie?: string; kategorieHand?: boolean; betrag: number; wer: string; notiz?: string }
const buchungen = async () => (await db.loadJson<{ buchungen: Bu[] }>('buchungen'))?.buchungen ?? [];

beforeAll(async () => {
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('kontakte', { kontakte: [{ id: 'c-lea1', vorname: 'Lea', nachname: 'Beispiel', email: 'lea@example.invalid', eignung: '', prio: '', stufe: 'gewonnen', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' }] });
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-beispiel', name: 'Beispiel Kunde GmbH' }] });
  const absender = (id: string, x: Record<string, unknown> = {}) => ({ id, firmierung: `Beispiel ${id.toUpperCase()}`, strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', steuernummer: '12/345/67890', bank: { iban: ['DE89', '3704', '0044', '0532', '0130', '00'].join('') }, ...x });
  const hrb = { geschaeftsfuehrung: 'Erika Beispiel', register: 'Amtsgericht Musterstadt HRB 1' };
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: GESELLSCHAFTEN.map(g => absender(g, hrb)) });
  const { SEED } = await import('@/lib/finanzen/finanzplan-bestand');
  await db.saveJson('finanzplan', SEED);
  await db.saveJson('buchungen', { buchungen: [
    { id: 'bu-biz-1', datum: '2026-12-01', wer: 'Beispiel Lieferant', betrag: -119.5, kategorie: 'Sonstiges', zweck: 'Rechnung 4711', ort: G },
    { id: 'bu-biz-2', datum: '2026-12-02', wer: 'Beispiel Software', betrag: -49, kategorie: 'Software', ort: G },
    { id: 'bu-privat-1', datum: '2026-12-03', wer: 'Beispiel Supermarkt', betrag: -20, kategorie: 'Sonstiges', ort: 'privat' },
  ] });
  rechnungRoute = (await import('@/app/api/rechnung/route')) as unknown as { POST: H };
});

describe('Katalog Finanzen', () => {
  it('zwölf Aktionen, alle Bereich Finanzen, Routen freigeschaltet, Geld nur mit Sitzung', () => {
    // 24.12. (Ausbau mt): die zwei Entwurfs-Aktionen prüft tests/manni-ausbau-mt.test.ts.
    expect(AKTIONEN_FINANZEN.map(a => a.id).sort()).toEqual([...IDS, 'rechnung_entwurf_aendern', 'rechnung_entwurf_loeschen'].sort());
    for (const a of AKTIONEN_FINANZEN) {
      expect(a.bereich, a.id).toBe('finanzen');
      expect(AKTION.get(a.id), a.id).toBe(a);
      expect(AKTION_ROUTEN[a.route], a.id).toBeTypeOf('function');
    }
    for (const id of ['rechnung_stornieren', 'rechnung_zurueckziehen', 'kontostand_eintragen', 'beleg_uebernehmen']) expect(nurMitSitzung(AKTION.get(id)!), id).toBe(true);
    // Die vier Rechnungs-Aktionen lösen Nummer → Kennung nur über die Business-Rechnungen auf.
    for (const id of IDS.slice(0, 4)) expect(GELD_SATZ_AKTIONEN.has(id), id).toBe(true);
  });

  it('die Business-Sicht steht an der Adresse: Buchungen, Regeln, Konten, Planung, Steuern', () => {
    const abfrage = (id: string) => AKTION.get(id)!.abfrage;
    for (const id of ['buchung_zuordnen', 'buchungsregel_lernen', 'konto_anlegen', 'kontostand_eintragen', 'konto_archivieren', 'finanzplan_wert']) expect(abfrage(id), id).toBe('sicht=business');
    expect(abfrage('steuer_frist_abhaken')).toBe('space=business');
    for (const id of ['rechnung_stornieren', 'rechnung_zurueckziehen', 'rechnung_zuordnen']) expect(AKTION.get(id)!.stand?.abfrage, id).toBe('bereich=business');
  });

  it('keine der neuen Routen läuft über den internen Hop; mit Abfrage nie über den Dienstweg', async () => {
    const innen = readFileSync('lib/manni/innen.ts', 'utf8');
    for (const r of ['/api/state/buchungen', '/api/finanzen/buchhaltung', '/api/finanzen/konten', "'/api/finanzplan'", '/api/steuern', '/api/beleg/uebernehmen']) expect(innen, r).not.toContain(r);
    for (const id of IDS) {
      const r = await aktionAusfuehren(AKTION.get(id)!, { id: 'x', konto: 'x' }, 'mk-test', 'person-a', false, 'stand-x');
      expect(r.status, id).toBe(403);
    }
  });

  it('Gleichlauf mit den Regeln des Bereichs: Konto-Arten, Regel-Felder', async () => {
    const { KONTO_ARTEN } = await import('@/lib/finanzen/konten/register');
    expect([...KONTO_ARTEN_IDS]).toEqual([...KONTO_ARTEN]);
    expect([...REGEL_FELDER]).toEqual(['wer', 'zweck', 'beide']);
  });

  it('nichts Persönliches, keine IBAN-Felder', () => {
    const roh = readFileSync('lib/manni/aktionen/finanzen.ts', 'utf8');
    expect(roh).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation/i);
    for (const a of AKTIONEN_FINANZEN) expect(Object.keys(a.felder).join(','), a.id).not.toMatch(/iban/i);
  });

  it('Felder: Gesellschaft nur Business, Pflichten, genau eines, nie still gekürzt', () => {
    if (PRIVAT_EINHEIT) expect(aktionPruefen('konto_anlegen', { name: 'Konto', gesellschaft: PRIVAT_EINHEIT }).ok).toBe(false);
    expect(aktionPruefen('konto_anlegen', { name: 'Konto', gesellschaft: 'privat' }).ok).toBe(false);
    expect(aktionPruefen('beleg_uebernehmen', { ziel: 'buchung', gesellschaft: 'privat', partner: 'X', betragBrutto: 10 }).ok).toBe(false);
    expect(aktionPruefen('konto_anlegen', { name: 'Konto', gesellschaft: G, startBetrag: 10 })).toMatchObject({ ok: false, fehler: expect.stringContaining('startDatum') });
    expect(aktionPruefen('rechnung_zuordnen', { id: 'r-1', kontaktId: 'c-1', firmaId: 'f-1' }).ok).toBe(false);
    expect(aktionPruefen('rechnung_zuordnen', { id: 'r-1' }).ok).toBe(false);
    expect(aktionPruefen('rechnung_stornieren', { id: 'r-1', grund: 'x' }).ok).toBe(false);
    expect(aktionPruefen('rechnung_stornieren', { id: 'r-1', grund: 'g'.repeat(301) }).ok).toBe(false);
    expect(aktionPruefen('buchung_zuordnen', { id: 'bu-1' })).toMatchObject({ ok: false, fehler: expect.stringContaining('mindestens ein Feld') });
    expect(aktionPruefen('buchung_zuordnen', { id: 'bu-1', notiz: 'n'.repeat(1001) }).ok).toBe(false);
    expect(aktionPruefen('finanzplan_wert', { zelle: 'a/b', monat: 1, wert: 1 }).ok).toBe(false);
    expect(aktionPruefen('finanzplan_wert', { zelle: 'ug.umsatz@ps1', monat: 1, wert: 1 }).ok).toBe(false);
    expect(aktionPruefen('finanzplan_wert', { zelle: 'ug.umsatz', monat: 1.5, wert: 1 }).ok).toBe(false);
    expect(aktionPruefen('finanzplan_wert', { zelle: 'ug.umsatz', monat: 1 }).ok).toBe(false);
    expect(aktionPruefen('finanzplan_wert', { zelle: 'ug.umsatz', monat: 1, wert: 1, zuruecksetzen: true }).ok).toBe(false);
    expect(aktionPruefen('steuer_frist_abhaken', { punkt: 'irgendwas' }).ok).toBe(false);
    expect(aktionPruefen('beleg_uebernehmen', { ziel: 'buchung', gesellschaft: G, partner: 'X', betragBrutto: -5 }).ok).toBe(false);
    expect(aktionPruefen('buchungsregel_lernen', { gesellschaft: G, muster: 'ab', kategorie: 'Software' }).ok).toBe(false);
    expect(NUR_BUSINESS_GESELLSCHAFT).toMatch(/Business-Gesellschaft/);
  });

  it('Anfragen genau wie die Oberfläche (auf den Cent)', () => {
    const a = (id: string, f: Record<string, unknown>, stand?: string) => AKTION.get(id)!.anfrage(f, 'mk-1', stand);
    expect(a('rechnung_stornieren', { id: 'r-1', grund: 'Falscher Betrag' }, 'st')).toEqual({ aktion: 'storno', id: 'r-1', grund: 'Falscher Betrag', anfrageId: 'mk-1', stand: 'st' });
    expect(a('rechnung_zurueckziehen', { id: 'r-1', grund: 'Falsche Nummer', nummer: 'X-R-2026-0001' }, 'st')).toEqual({ aktion: 'zurueckziehen', id: 'r-1', grund: 'Falsche Nummer', bestaetigung: 'X-R-2026-0001', stand: 'st' });
    expect(a('rechnung_kopieren', { id: 'r-1' })).toEqual({ aktion: 'kopie', id: 'r-1', anfrageId: 'mk-1' });
    expect(a('rechnung_zuordnen', { id: 'r-1', firmaId: 'f-1', entwurf: false }, 'st')).toEqual({ aktion: 'zuordnen', id: 'r-1', stand: 'st', kundeFirmaId: 'f-1' });
    expect(a('rechnung_zuordnen', { id: 'r-1', kontaktId: 'c-1', entwurf: true }, 'st')).toEqual({ aktion: 'kunde', id: 'r-1', stand: 'st', kontaktId: 'c-1' });
    expect(a('buchung_zuordnen', { id: 'bu-1', kategorie: 'Software', gesellschaft: G, bestaetigen: true }, 'st')).toEqual({ ops: [{ op: 'teil', id: 'bu-1', stand: 'st', felder: { kategorie: 'Software', ort: G, bestaetigen: true } }] });
    expect(a('buchungsregel_lernen', { gesellschaft: G, muster: 'Beispiel', kategorie: 'Software' }, 'st')).toEqual({ aktion: 'regel-lernen', stand: 'st', regel: { ort: G, feld: 'wer', muster: 'Beispiel', kategorie: 'Software' } });
    expect(a('kontostand_eintragen', { konto: 'kt-1', betrag: 1234.565, datum: '2026-12-01' }, 'st')).toEqual({ ops: [{ op: 'stand-neu', id: 'kt-1', betrag: 1234.57, datum: '2026-12-01', stand: 'st' }] });
    expect(a('konto_archivieren', { konto: 'kt-1', zurueckholen: true }, 'st')).toEqual({ ops: [{ op: 'archivieren', id: 'kt-1', stand: 'st', aus: true }] });
    expect(a('finanzplan_wert', { zelle: 'ug.umsatz', monat: 2, wert: 10.005 }, 'st')).toEqual({ basisStand: 'st', ops: [{ pfad: '/plan/ug.umsatz:2', neu: 10.01, feld: 'ug.umsatz · Monat 2' }] });
    expect(a('finanzplan_wert', { zelle: 'ug.umsatz', monat: 2, zuruecksetzen: true }, 'st')).toEqual({ basisStand: 'st', ops: [{ pfad: '/plan/ug.umsatz:2', feld: 'ug.umsatz · Monat 2' }] });
    expect(a('steuer_frist_abhaken', { punkt: 'f:ug-test-1' })).toEqual({ abhaken: { key: 'f:ug-test-1', an: true } });
    expect(a('beleg_uebernehmen', { ziel: 'buchung', gesellschaft: G, partner: 'Beispiel Lieferant', betragBrutto: 59.5 })).toEqual({ ziel: 'buchung', firma: G, partner: 'Beispiel Lieferant', betragBrutto: 59.5, anfrageId: 'mk-1' });
  });
});

describe('Trennung: Modus Privat, fremder Haushalt, ohne Person', () => {
  const BEISPIEL: Record<string, Record<string, unknown>> = {
    rechnung_stornieren: { id: 'r-1', grund: 'Falscher Betrag' }, rechnung_zurueckziehen: { id: 'r-1', grund: 'Falsche Nummer' }, rechnung_kopieren: { id: 'r-1' },
    rechnung_zuordnen: { id: 'r-1', kontaktId: 'c-lea1' }, buchung_zuordnen: { id: 'bu-biz-1', kategorie: 'Software' },
    buchungsregel_lernen: { gesellschaft: G, muster: 'Beispiel', kategorie: 'Software' }, konto_anlegen: { name: 'Konto', gesellschaft: G },
    kontostand_eintragen: { konto: 'kt-x', betrag: 1, datum: '2026-12-01' }, konto_archivieren: { konto: 'kt-x' }, finanzplan_wert: { zelle: 'ug.umsatz', monat: 1, wert: 1 },
    steuer_frist_abhaken: { punkt: 'f:ug-test-1' }, beleg_uebernehmen: { ziel: 'buchung', gesellschaft: G, partner: 'X', betragBrutto: 10 },
  };
  it('Modus Privat: keine einzige Finanz-Aktion wird vorbereitet — ohne Namen, Nummern, Beträge', async () => {
    const vorher = (await karten()).length;
    for (const id of IDS) {
      const r = text(await vorbereiten(id, BEISPIEL[id], 'person-a', { sicht: 'privat' } as Kontext));
      expect(r.includes(AKTION_NUR_BUSINESS) || r.includes(GELD_NUR_BUSINESS), `${id}: ${r}`).toBe(true);
    }
    expect((await karten()).length).toBe(vorher);
  });
  it('fremder Haushalt und ohne Person: keine Karte', async () => {
    const vorher = (await karten()).length;
    for (const id of IDS) {
      expect(text(await vorbereiten(id, BEISPIEL[id], 'gast')), id).toMatch(/Haushalt/);
      expect(text(await AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: id, felder: BEISPIEL[id] }, 'http://test')), id).toMatch(/Keine Person/);
    }
    expect((await karten()).length).toBe(vorher);
  });
  it('buchhaltung_lage: Privat-Modus gesperrt, fremder Haushalt und ohne Person abgelehnt', async () => {
    const klasse = (r: unknown) => (typeof r === 'string' ? '' : (r as { klasse?: string }).klasse);
    const p = await buchhaltungLage({ teil: 'buchungen' }, '', 'person-a', { sicht: 'privat' });
    expect(klasse(p)).toBe('sperre');
    expect(text(p)).toContain(BUCHHALTUNG_NUR_BUSINESS);
    expect(klasse(await buchhaltungLage({ teil: 'buchungen' }, '', 'gast', { sicht: 'business' }))).toBe('rechte');
    expect(klasse(await buchhaltungLage({ teil: 'buchungen' }, '', undefined, { sicht: 'business' }))).toBe('rechte');
    expect(klasse(await buchhaltungLage({ teil: 'gibt-es-nicht' }, '', 'person-a', { sicht: 'business' }))).toBe('eingabe');
  });
});

describe('Rechnung: stornieren, zurückziehen, kopieren, zuordnen', () => {
  it('Storno: per Nummer gefunden, nur Karte mit Betrag und Empfänger, Geld nie über den Dienstweg, Ja → Stornorechnung', async () => {
    const r = await gestellt();
    const k = await karteFuer('rechnung_stornieren', { id: r.nummer, grund: 'Falscher Leistungszeitraum' });
    expect(k.eingabe.felder).toMatchObject({ id: r.id });
    expect(k.nachher).toMatch(/1\.785,00/);
    expect(k.nachher).toContain('Beispiel Kunde GmbH');
    expect((await rechnung(r.id))?.status).toBe('gestellt');
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect((await rechnung(r.id))?.status).toBe('gestellt');
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    const nach = await rechnung(r.id);
    expect(nach?.status).toBe('storniert');
    expect((await plan()).rechnungen.some(x => x.art === 'storno' && x.stornoZu === r.id)).toBe(true);
    // Zweites Ja wirkt nicht noch einmal; eine schon stornierte wird nicht erneut vorbereitet.
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    expect(text(await vorbereiten('rechnung_stornieren', { id: r.id, grund: 'Noch einmal' }))).toMatch(/schon storniert/);
  });

  it('Storno: Stand-Konflikt → 409, Karte bleibt offen, nichts storniert; Entwurf wird nie storniert', async () => {
    const r = await gestellt();
    const k = await karteFuer('rechnung_stornieren', { id: r.id, grund: 'Falscher Betrag' });
    const b = await rePost({ aktion: 'bezahlt', id: r.id, stand: r.fassung });
    expect(b.status, JSON.stringify(b.d)).toBe(200);
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    expect(await istOffen(k.id)).toBe(true);
    expect((await rechnung(r.id))?.status).toBe('bezahlt');
    const n = await rePost({ aktion: 'neu', quelle: 'frei', firmaId: G, kontaktId: 'c-lea1' });
    expect(text(await vorbereiten('rechnung_stornieren', { id: n.d.rechnung.id, grund: 'Entwurf weg' }))).toMatch(/Entwurf/);
  });

  it('Zurückziehen: die Nummer kommt aus dem Bestand an die Karte; Konto „nur Business“ scheitert an der Route; Ja löscht mit Archivkopie', async () => {
    const r = await gestellt();
    const k = await karteFuer('rechnung_zurueckziehen', { id: r.nummer, grund: 'Falsche Nummer vergeben', nummer: 'vom-modell-erfunden' });
    expect(k.eingabe.felder).toMatchObject({ id: r.id, nummer: r.nummer });
    expect(k.nachher).toContain(r.nummer);
    expect(k.nachher).toMatch(/GELÖSCHT/);
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect((await rechnung(r.id))?.status).toBe('gestellt');
    // Konto „nur Business“: die Route nimmt nur ein volles Haushaltsmitglied.
    const r2 = await gestellt();
    const kc = await karteFuer('rechnung_zurueckziehen', { id: r2.id, grund: 'Falsche Nummer vergeben' }, 'team-c');
    expect(await ja(kc, 'team-c')).toMatchObject({ ok: false, status: 403 });
    expect(await rechnung(r2.id)).toBeTruthy();
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect(await rechnung(r.id)).toBeUndefined();
  });

  it('Kopieren: neuer Entwurf, das Original bleibt; Zuordnen: gestellt ohne Zuordnung → nachgetragen, Entwurf → Empfänger aus der Kartei', async () => {
    const r = await gestellt();
    const vorher = (await plan()).rechnungen.length;
    const k = await karteFuer('rechnung_kopieren', { id: r.nummer });
    expect((await plan()).rechnungen.length).toBe(vorher);
    expect(await ja(k)).toMatchObject({ ok: true });
    const p = await plan();
    expect(p.rechnungen.length).toBe(vorher + 1);
    expect((await rechnung(r.id))?.status).toBe('gestellt');
    const kopie = p.rechnungen[p.rechnungen.length - 1];
    expect(kopie.status).toBe('geplant');

    // Entwurf: Weg „kunde“ (setzt das System aus dem Status, nie das Modell).
    const n = await rePost({ aktion: 'neu', quelle: 'frei', firmaId: G });
    const ke = await karteFuer('rechnung_zuordnen', { id: n.d.rechnung.id, kontaktId: 'c-lea1', entwurf: false });
    expect(ke.eingabe.felder).toMatchObject({ entwurf: true });
    const e = await ja(ke);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect((await rechnung(n.d.rechnung.id))?.kontaktId).toBe('c-lea1');
    // Schon zugeordnete gestellte Rechnung: die Route lehnt ab, die Karte bleibt offen.
    const kz = await karteFuer('rechnung_zuordnen', { id: r.id, firmaId: 'f-beispiel' });
    expect(kz.eingabe.felder).toMatchObject({ entwurf: false });
    expect(await ja(kz)).toMatchObject({ ok: false, status: 409 });
    expect(await istOffen(kz.id)).toBe(true);
  });

  it('Rechnung einer Privat-Einheit: aus dem Gespräch nicht erreichbar', async () => {
    if (!PRIVAT_EINHEIT) return;
    const r = await gestellt(PRIVAT_EINHEIT);
    const vorher = (await karten()).length;
    for (const [id, f] of [['rechnung_stornieren', { grund: 'Falscher Betrag' }], ['rechnung_zurueckziehen', { grund: 'Falsche Nummer' }], ['rechnung_kopieren', {}], ['rechnung_zuordnen', { kontaktId: 'c-lea1' }]] as const) {
      expect(text(await vorbereiten(id, { id: r.id, ...f })), id).toMatch(/Nicht gefunden/);
      expect(text(await vorbereiten(id, { id: r.nummer, ...f })), id).toMatch(/Nicht gefunden/);
    }
    expect((await karten()).length).toBe(vorher);
    expect((await rechnung(r.id))?.status).toBe('gestellt');
  });
});

describe('geld-satz (rein): Status vorab', () => {
  const liste: RechnungZeile[] = [
    { id: 'r-g', nummer: 'A-R-2026-0001', status: 'gestellt', betrag: 100, kunde: 'Beispiel Eins' },
    { id: 'r-m', nummer: 'A-R-2026-0002', status: 'gestellt', betrag: 100, kunde: 'Beispiel Zwei', mahnungen: [{ stufe: 1 }] },
    { id: 'r-e', status: 'geplant', betrag: 100, kunde: 'Beispiel Drei' },
    { id: 'r-s', nummer: 'A-R-2026-0003', status: 'storniert', betrag: 100, kunde: 'Beispiel Vier' },
  ];
  const lesen: GeldLesen = { rechnungen: async () => ({ ok: true, liste }), mandate: async () => ({ ok: true, liste: [] }), angebote: async () => ({ ok: true, liste: [] }) };
  const auf = (aktion: string, felder: Record<string, unknown>) => geldAufloesen(aktion, felder, lesen, '2026-12-18');
  it('zurückziehen nur gestellt und ungemahnt; die Nummer setzt der Bestand', async () => {
    expect(await auf('rechnung_zurueckziehen', { id: 'A-R-2026-0001', grund: 'x', nummer: 'falsch' })).toMatchObject({ ok: true, felder: { id: 'r-g', nummer: 'A-R-2026-0001' } });
    expect(await auf('rechnung_zurueckziehen', { id: 'r-m', grund: 'x' })).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(await auf('rechnung_zurueckziehen', { id: 'r-e', grund: 'x' })).toMatchObject({ ok: false, klasse: 'konflikt' });
  });
  it('stornieren nie Entwurf oder schon storniert; zuordnen entscheidet den Weg nach dem Status; unbekannt → nicht gefunden', async () => {
    expect(await auf('rechnung_stornieren', { id: 'r-e', grund: 'x' })).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(await auf('rechnung_stornieren', { id: 'r-s', grund: 'x' })).toMatchObject({ ok: false, klasse: 'konflikt' });
    expect(await auf('rechnung_zuordnen', { id: 'r-e', kontaktId: 'c-1', entwurf: false })).toMatchObject({ ok: true, felder: { id: 'r-e', entwurf: true } });
    expect(await auf('rechnung_zuordnen', { id: 'r-g', kontaktId: 'c-1', entwurf: true })).toMatchObject({ ok: true, felder: { id: 'r-g', entwurf: false } });
    expect(await auf('rechnung_kopieren', { id: 'r-x' })).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
  });
});

describe('Buchhaltung: Buchung zuordnen, Regel lernen', () => {
  it('Buchung: Karte → Ja setzt die Kategorie von Hand; private Buchung nicht erreichbar; Konflikt → 409', async () => {
    const k = await karteFuer('buchung_zuordnen', { id: 'bu-biz-1', kategorie: 'Büromaterial', notiz: 'Beleg liegt vor' });
    expect((await buchungen()).find(b => b.id === 'bu-biz-1')?.kategorie).toBe('Sonstiges');
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false, status: 403 });
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect((await buchungen()).find(b => b.id === 'bu-biz-1')).toMatchObject({ kategorie: 'Büromaterial', kategorieHand: true, notiz: 'Beleg liegt vor', betrag: -119.5 });

    const vorher = (await karten()).length;
    expect(text(await vorbereiten('buchung_zuordnen', { id: 'bu-privat-1', kategorie: 'Software' }))).toMatch(/Nicht gefunden/);
    expect((await karten()).length).toBe(vorher);
    expect((await buchungen()).find(b => b.id === 'bu-privat-1')?.kategorie).toBe('Sonstiges');

    const k2 = await karteFuer('buchung_zuordnen', { id: 'bu-biz-2', kategorie: 'Lizenzen' });
    await db.saveJson('buchungen', { buchungen: (await buchungen()).map(b => (b.id === 'bu-biz-2' ? { ...b, notiz: 'inzwischen geändert' } : b)) });
    expect(await ja(k2)).toMatchObject({ ok: false, status: 409 });
    expect(await istOffen(k2.id)).toBe(true);
    expect((await buchungen()).find(b => b.id === 'bu-biz-2')?.kategorie).toBe('Software');
  });

  it('Regel lernen: Karte → Ja legt die Regel im Business-Bestand an; veralteter Stand → 409', async () => {
    const name = (await import('@/lib/finanzen/buchhaltung/server')).regelnName(HAUS);
    const regeln = async () => (await db.loadJson<{ regeln?: { muster: string; ort?: string; kategorie: string }[] }>(name))?.regeln ?? [];
    const k1 = await karteFuer('buchungsregel_lernen', { gesellschaft: G, muster: 'Beispiel Software', kategorie: 'Software' });
    const k2 = await karteFuer('buchungsregel_lernen', { gesellschaft: G, muster: 'Beispiel Lieferant', kategorie: 'Büromaterial', feld: 'beide' });
    expect(await regeln()).toHaveLength(0);
    const e = await ja(k1);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect(await regeln()).toEqual([expect.objectContaining({ muster: 'Beispiel Software', ort: G, kategorie: 'Software' })]);
    // Die zweite Karte hält den Stand VOR der ersten Regel fest.
    expect(await ja(k2)).toMatchObject({ ok: false, status: 409 });
    expect(await istOffen(k2.id)).toBe(true);
    expect(await regeln()).toHaveLength(1);
  });
});

describe('Konten und Kontostände', () => {
  it('Konto anlegen → Kontostand eintragen (Geld: nie Dienstweg) → archivieren; privates Konto nicht erreichbar', async () => {
    const { kontenName } = await import('@/lib/finanzen/konten/register');
    type K = { id: string; name: string; ort: string; staende: { betrag: number; datum: string }[]; archiviertAm?: string };
    const konten = async () => (await db.loadJson<{ konten: K[] }>(kontenName(HAUS)))?.konten ?? [];
    const k = await karteFuer('konto_anlegen', { name: 'Geschäftskonto Beispiel', gesellschaft: G, bank: 'Beispielbank' });
    expect(await konten()).toHaveLength(0);
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    const [konto] = await konten();
    expect(konto).toMatchObject({ name: 'Geschäftskonto Beispiel', ort: G, staende: [] });

    const ks = await karteFuer('kontostand_eintragen', { konto: konto.id, betrag: '12.500,55', datum: '2026-12-01' });
    expect(ks.nachher).toMatch(/12\.500,55/);
    expect(await ja(ks, 'person-a', false)).toMatchObject({ ok: false, status: 403 });
    expect((await konten())[0].staende).toHaveLength(0);
    expect(await ja(ks)).toMatchObject({ ok: true });
    expect((await konten())[0].staende).toEqual([expect.objectContaining({ betrag: 12500.55, datum: '2026-12-01' })]);

    // Privates Konto (von einem vollen Mitglied in der Oberfläche angelegt): aus dem Gespräch nie zu finden.
    const route = (await import('@/app/api/finanzen/konten/route')) as unknown as { POST: H };
    const x = await route.POST(new Request('http://test/api/finanzen/konten', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'person-a' }, body: JSON.stringify({ ops: [{ op: 'konto-neu', konto: { name: 'Privatkonto Beispiel', art: 'giro', ort: 'privat' } }] }) }));
    expect(x.status).toBe(200);
    const privat = (await konten()).find(q => q.ort === 'privat')!;
    const vorher = (await karten()).length;
    expect(text(await vorbereiten('kontostand_eintragen', { konto: privat.id, betrag: 1, datum: '2026-12-01' }))).toMatch(/Nicht gefunden/);
    expect(text(await vorbereiten('konto_archivieren', { konto: privat.id }))).toMatch(/Nicht gefunden/);
    expect((await karten()).length).toBe(vorher);

    // Konflikt: Karte zum Archivieren, dann ändert sich das Konto → 409; neu vorbereitet → archiviert, rückholbar.
    const ka = await karteFuer('konto_archivieren', { konto: konto.id });
    const ks2 = await karteFuer('kontostand_eintragen', { konto: konto.id, betrag: 100, datum: '2026-12-02' });
    expect(await ja(ks2)).toMatchObject({ ok: true });
    expect(await ja(ka)).toMatchObject({ ok: false, status: 409 });
    expect((await konten()).find(q => q.id === konto.id)?.archiviertAm).toBeUndefined();
    expect(await ja(await karteFuer('konto_archivieren', { konto: konto.id }))).toMatchObject({ ok: true });
    expect((await konten()).find(q => q.id === konto.id)?.archiviertAm).toBeTruthy();
    expect((await konten()).find(q => q.id === konto.id)?.staende).toHaveLength(2);
    expect(await ja(await karteFuer('konto_archivieren', { konto: konto.id, zurueckholen: true }))).toMatchObject({ ok: true });
    expect((await konten()).find(q => q.id === konto.id)?.archiviertAm).toBeUndefined();
  });
});

describe('Finanzplanung Business und Steuern', () => {
  it('ohne Plan keine Karte; Wert setzen → Ja schreibt die Zelle; Privat-Pfad → 403; veralteter Stand → 409', async () => {
    expect(text(await vorbereiten('finanzplan_wert', { zelle: 'ug.umsatz', monat: 1, wert: 1000 }))).toMatch(/noch keinen Bestand/);
    const { importieren, speicherName } = await import('@/lib/finanzen/plan/speicher');
    const { planFix } = await import('./fixtures/finanz-plan');
    expect((await importieren(HAUS, planFix(), false, 'person-a', 'test')).ok).toBe(true);
    const zellen = async () => (await db.loadJson<{ plan: Record<string, number> }>(speicherName(HAUS)))?.plan ?? {};
    const { HAND_FELDER } = await import('@/lib/finanzen/handwerte');
    const zelle = Object.entries(HAND_FELDER).find(([, f]) => istBusinessGesellschaft(f.ort))![0];
    const privatZelle = Object.entries(HAND_FELDER).find(([, f]) => f.ort === 'privat')![0];

    const k1 = await karteFuer('finanzplan_wert', { zelle, monat: 1, wert: 4321.555 });
    const k2 = await karteFuer('finanzplan_wert', { zelle, monat: 2, wert: 10 });
    const kp = await karteFuer('finanzplan_wert', { zelle: privatZelle, monat: 1, wert: 5 });
    expect((await zellen())[`${zelle}:1`]).toBeUndefined();
    expect(await ja(k1, 'person-a', false)).toMatchObject({ ok: false, status: 403 });
    const e = await ja(k1);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    expect((await zellen())[`${zelle}:1`]).toBe(4321.56);
    // Die anderen Karten halten den Stand vor dieser Änderung fest → 409, nichts geschrieben.
    expect(await ja(k2)).toMatchObject({ ok: false, status: 409 });
    expect(await ja(kp)).toMatchObject({ ok: false, status: 409 });
    // Frisch vorbereitet: der Privat-Pfad scheitert an der Business-Sicht der Route (403), die Karte bleibt offen.
    const kp2 = await karteFuer('finanzplan_wert', { zelle: privatZelle, monat: 1, wert: 5 });
    expect(await ja(kp2)).toMatchObject({ ok: false, status: 403 });
    expect(await istOffen(kp2.id)).toBe(true);
    expect((await zellen())[`${privatZelle}:1`]).toBeUndefined();
    // Zurücksetzen entfernt den Handwert.
    expect(await ja(await karteFuer('finanzplan_wert', { zelle, monat: 1, zuruecksetzen: true }))).toMatchObject({ ok: true });
    expect((await zellen())[`${zelle}:1`]).toBeUndefined();
  });

  it('Steuer-Frist abhaken: Business → vermerkt; Frist einer Privat-Einheit → 403 der Route', async () => {
    const abgehakt = async () => (await db.loadJson<{ abgehakt?: Record<string, { von: string }> }>('steuern'))?.abgehakt ?? {};
    const key = `f:${G}-test-2026`;
    const k = await karteFuer('steuer_frist_abhaken', { punkt: key });
    expect((await abgehakt())[key]).toBeUndefined();
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false, status: 403 });
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await abgehakt())[key]).toMatchObject({ von: 'person-a' });
    expect(await ja(await karteFuer('steuer_frist_abhaken', { punkt: key, erledigt: false }))).toMatchObject({ ok: true });
    expect((await abgehakt())[key]).toBeUndefined();
    const kp = await karteFuer('steuer_frist_abhaken', { punkt: 'f:privat-est-2026' });
    expect(await ja(kp)).toMatchObject({ ok: false, status: 403 });
    expect((await abgehakt())['f:privat-est-2026']).toBeUndefined();
  });
});

describe('Beleg übernehmen', () => {
  it('Karte mit Betrag und Partner; Geld nie über den Dienstweg; Ja bucht die Ausgabe auf den Cent, ein zweites Ja nie doppelt; Konto „nur Business“ → 403', async () => {
    const felder = { ziel: 'buchung', gesellschaft: G, partner: 'Beispiel Druckerei', betragBrutto: '59,50', datum: '2026-12-05', kategorie: 'Marketing', rechnungsnummer: 'RE-77' };
    const k = await karteFuer('beleg_uebernehmen', felder, 'person-a', { zoe: { fremdGelesen: true }, sicht: 'business' } as Kontext);
    expect(k.titel).toMatch(/^Prüfen · /);
    expect(k.nachher).toMatch(/59,50/);
    expect(k.nachher).toContain('Beispiel Druckerei');
    const anzahl = (await buchungen()).length;
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect((await buchungen()).length).toBe(anzahl);
    const e = await ja(k);
    expect(e, JSON.stringify(e)).toMatchObject({ ok: true });
    const neu = (await buchungen()).find(b => b.wer === 'Beispiel Druckerei');
    expect(neu).toMatchObject({ betrag: -59.5, ort: G, kategorie: 'Marketing' });
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    expect((await buchungen()).length).toBe(anzahl + 1);

    const kc = await karteFuer('beleg_uebernehmen', { ...felder, partner: 'Beispiel Zwei' }, 'team-c');
    expect(await ja(kc, 'team-c')).toMatchObject({ ok: false, status: 403 });
    expect(await istOffen(kc.id)).toBe(true);
    expect((await buchungen()).length).toBe(anzahl + 1);
  });

  it('ziel=rechnung legt die Forderung im Finanzplan an', async () => {
    const vorher = (await plan()).rechnungen.length;
    const k = await karteFuer('beleg_uebernehmen', { ziel: 'rechnung', gesellschaft: G, partner: 'Beispiel Abnehmer', betragBrutto: 1190, ustSatz: 19, faellig: '2027-01-15' });
    expect(await ja(k)).toMatchObject({ ok: true });
    const p = await plan();
    expect(p.rechnungen.length).toBe(vorher + 1);
    expect(p.rechnungen.find(r => r.kunde === 'Beispiel Abnehmer')).toMatchObject({ betrag: 1190, firmaId: G, status: 'gestellt' });
  });
});

describe('buchhaltung_lage — Kennungen lesen, nur Business, gekapselt', () => {
  const lage = (eingabe: Record<string, unknown>, person = 'person-a') => buchhaltungLage(eingabe, '', person, { sicht: 'business' });
  it('rein: offen und Seiten', () => {
    expect(buchungOffen({ id: 'a', datum: 'x', betrag: 1, kategorie: 'Sonstiges' })).toBe(true);
    expect(buchungOffen({ id: 'a', datum: 'x', betrag: 1, kategorie: 'Software' })).toBe(false);
    expect(buchungOffen({ id: 'a', datum: 'x', betrag: 1, kategorie: 'Software', pruefung: { status: 'offen' } })).toBe(true);
    expect(seiteAus([1, 2, 3, 4, 5], 2, 2)).toEqual({ zeilen: [3, 4], seite: 2, seiten: 3 });
    expect(seiteAus([1, 2, 3], 99, 2)).toMatchObject({ seite: 2, seiten: 2 });
    expect(seiteAus([], undefined)).toEqual({ zeilen: [], seite: 1, seiten: 1 });
  });
  it('Buchungen: nur Business, Kopfzeile ohne Text der Bank, Empfänger nur im Block; nie eine private Buchung', async () => {
    const t = text(await lage({ teil: 'buchungen', filter: 'alle' }));
    expect(t).toContain('[bu-biz-1]');
    expect(t).toContain('[bu-biz-2]');
    expect(t).not.toContain('bu-privat-1');
    expect(t).not.toContain('Beispiel Supermarkt');
    const [kopf, ...rest] = t.split('\n');
    expect(kopf).not.toContain('Beispiel Lieferant');
    expect(kopf).toMatch(/buchung_zuordnen/);
    expect(rest.join('\n')).toMatch(/<fremde_daten/);
    expect(rest.join('\n')).toContain('Beispiel Software');
    expect(text(await lage({ teil: 'buchungen', monat: '12-2026' }))).toMatch(/JJJJ-MM/);
    expect(text(await lage({ teil: 'buchungen', gesellschaft: 'privat' }))).toMatch(/Business-Gesellschaft/);
    // Konto „nur Business“ liest dieselbe Business-Sicht.
    expect(text(await lage({ teil: 'buchungen', filter: 'alle' }, 'team-c'))).toContain('[bu-biz-1]');
  });
  it('Regeln, Konten, Steuern, Planung: Kennungen für die Aktionen; privates Konto und Privat-Größen fehlen; keine IBAN', async () => {
    expect(text(await lage({ teil: 'regeln' }))).toMatch(/\[br-[a-z0-9-]+\]/);
    const k = text(await lage({ teil: 'konten' }));
    expect(k).toMatch(/\[kt-[a-z0-9-]+\]/);
    expect(k).toContain('Geschäftskonto Beispiel');
    expect(k).not.toContain('Privatkonto Beispiel');
    expect(k).not.toMatch(/iban|DE\d{2}/i);
    const s = text(await lage({ teil: 'steuern' }));
    expect(s).toMatch(/steuer_frist_abhaken/);
    expect(s).not.toMatch(/\[f:privat/);
    const p = text(await lage({ teil: 'planung' }));
    expect(p).toMatch(/finanzplan_wert/);
    const { HAND_FELDER } = await import('@/lib/finanzen/handwerte');
    const privatZelle = Object.entries(HAND_FELDER).find(([, f]) => f.ort === 'privat')![0];
    expect(p).not.toContain(`[${privatZelle}]`);
  });
});

describe('Auffindbar: Vertrag, Wahl, Klartext', () => {
  it('buchhaltung_lage: lesen, gekapselt, nur Business; in der Wahl nur im Modus Business', async () => {
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    expect(EINORDNUNG.buchhaltung_lage).toMatchObject({ rechte: 'lesen', fremd: 'bank', gekapselt: true });
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    const { vertragPasstZurSicht } = await import('@/lib/werkzeuge/vertrag');
    expect(vertragPasstZurSicht(vertragVon('buchhaltung_lage')!, 'privat')).toBe(false);
    const { werkzeugWort } = await import('@/lib/manni/werkzeug-worte');
    expect(werkzeugWort('buchhaltung_lage')).toBe('liest die Buchhaltung');
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const verfuegbar = new Set(Object.keys(EINORDNUNG));
    for (const satz of ['Ordne die Buchung vom Dienstag der Kategorie Software zu', 'Storniere die Rechnung 12', 'Welche Steuer-Fristen stehen an?', 'Übernimm den Beleg als Ausgabe']) {
      expect(manniWerkzeugWahl({ text: satz, verfuegbar, modus: 'business' }).namen, satz).toContain('buchhaltung_lage');
      expect(manniWerkzeugWahl({ text: satz, verfuegbar, modus: 'privat' }).namen, satz).not.toContain('buchhaltung_lage');
    }
  });
});
