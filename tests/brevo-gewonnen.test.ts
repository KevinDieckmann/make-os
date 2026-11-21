// Brevo Paket C (13.11.) — „Deal gewonnen“ → Karte „Neuer Kunde: Projekt starten“. Rein (Token, Kennung aus dem Ping, gewonnen?, Rechte,
// Löschfrist der Karten, Art. 17) und Server mit einem nachgebauten Brevo (tests/fixtures/brevo-fake.ts, kein Netz): Pull-Back (Felder aus dem Ping
// zählen nie), idempotent je Deal + Stufe, ohne Schalter/Zuordnung nichts, Abgleich mit `modifiedSince`, „Projekt starten“ legt alles genau einmal an,
// Abbruch nach JEDEM Schritt + Wiederaufnahme = derselbe Endzustand, Notiz in Brevo nur mit BREVO_SCHREIBEN=1 und ohne Personendaten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brevoFake, deal, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';
import {
  darfSehen, dealAus, entschiedeneAufraeumen, firmaAus, gewonnenLeer, istGewonnen, kartenFuer, kontaktAus, GLOCKE_TITEL,
  type GewonnenBestand, type GewonnenKarte, type GewonnenSicht,
} from '@/lib/brevo/gewonnen';
import { dealIdAus, tokenGueltig } from '@/lib/brevo/webhook';
import { mapEintraegeRaus, merkmaleVon } from '@/lib/crm/person-weitere';

const ordner = await vi.hoisted(async () => {
  // Vor allen Imports: person-weitere lädt local-db (eigener Datenordner, nie <repo>/.data).
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-gewonnen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-gewonnen', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_BRAIN_INDEX: p.join(o, 'brain-index.sqlite') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const TOKEN = 'webhook-pruef-token-'.padEnd(40, 'x');
const EINSTELLUNGEN = {
  pipelineId: 'p1', newsletterListe: 12, anfragenListe: 34, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: { 'nutzer-1': 'team1' }, gesellschaft: 'kdv',
  stufen: { 's-offen': { kategorie: 'offen' }, 's-sql': { kategorie: 'sql' }, 's-ang': { kategorie: 'angebot' }, 's-gew': { kategorie: 'gewonnen' }, 's-ver': { kategorie: 'verloren' } },
};

// ── Rein ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Webhook-Anmeldung und Kennung aus dem Ping (rein)', () => {
  it('Bearer-Token: nur genau der hinterlegte, ≥ 24 Zeichen — ohne Token aus, falscher/fehlender Kopf nein', () => {
    expect(tokenGueltig(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(tokenGueltig(`bearer   ${TOKEN}`, TOKEN)).toBe(true);
    expect(tokenGueltig(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokenGueltig(TOKEN, TOKEN)).toBe(false);
    expect(tokenGueltig(null, TOKEN)).toBe(false);
    expect(tokenGueltig(`Bearer ${TOKEN}`, null)).toBe(false);
    expect(tokenGueltig('Bearer kurz', 'kurz')).toBe(false);
  });
  it('nimmt aus dem Körper höchstens die Deal-Kennung — kaputtes JSON, Listen, Pfad-Zeichen → null', () => {
    const b = (x: unknown) => Buffer.from(typeof x === 'string' ? x : JSON.stringify(x));
    expect(dealIdAus(b({ id: 'd1', deal_stage: 's-gew', amount: 1 }))).toBe('d1');
    expect(dealIdAus(b({ deal_id: 4711 }))).toBe('4711');
    expect(dealIdAus(b({ data: { id: 'abc-1' } }))).toBe('abc-1');
    expect(dealIdAus(b({ deal: { id: 'x_9' } }))).toBe('x_9');
    expect(dealIdAus(b({ id: '../../konten' }))).toBeNull();
    expect(dealIdAus(b('kein json'))).toBeNull();
    expect(dealIdAus(b([{ id: 'd1' }]))).toBeNull();
    expect(dealIdAus(b({}))).toBeNull();
  });
});

describe('gewonnen? nur über die Stufen-Zuordnung (rein)', () => {
  const d = dealAus(deal('d1', 's-gew', 5000, '2026-11-01'))!;
  it('Abbildung: nur Kennung, Stufe, Name, Betrag, Pipeline, Besitzer, erste Kontakt-/Firmen-Kennung', () => {
    expect(d).toEqual({ id: 'd1', stufe: 's-gew', name: 'Auftrag Beispiel GmbH d1', betrag: 5000, pipeline: 'p1', besitzer: 'nutzer-1', kontaktId: '101', firmaId: 'c-1' });
    expect(dealAus({ id: 'd1' })).toBeNull();
  });
  it('Zuordnung „gewonnen“ → ja; ohne Zuordnung, andere Kategorie oder fremde Pipeline → nein', () => {
    expect(istGewonnen(d, { stufen: { 's-gew': { kategorie: 'gewonnen' } }, pipelineId: 'p1' } as never)).toBe(true);
    expect(istGewonnen(d, { stufen: {}, pipelineId: 'p1' } as never)).toBe(false);
    expect(istGewonnen(d, { stufen: { 's-gew': { kategorie: 'angebot' } }, pipelineId: 'p1' } as never)).toBe(false);
    expect(istGewonnen(d, { stufen: { 's-gew': { kategorie: 'gewonnen' } }, pipelineId: 'p2' } as never)).toBe(false);
  });
  it('Firma/Kontakt: nur Name, Domain, Anschrift bzw. Vorname, Nachname, Mail', () => {
    expect(firmaAus({ attributes: { name: 'Beispiel GmbH', zip: '12345', city: 'Musterstadt', umsatz: 99, notiz: 'geheim' } }, 'c-1')).toEqual({ brevoId: 'c-1', name: 'Beispiel GmbH', adresse: { plz: '12345', ort: 'Musterstadt' } });
    expect(kontaktAus({ email: 'Erika@Example.invalid', attributes: { FIRSTNAME: 'Erika', SMS: '+49 1', NOTIZ: 'x' } }, '101')).toEqual({ brevoId: '101', vorname: 'Erika', email: 'erika@example.invalid' });
    expect(kontaktAus({ attributes: {} })).toBeUndefined();
  });
});

describe('Rechte — EINE Filterstelle (rein)', () => {
  const sicht = (x: Partial<GewonnenSicht>): GewonnenSicht => ({ person: 'p', inhaber: false, vollesMitglied: false, imHaushalt: true, nurBusiness: false, ...x });
  const karte = (id: string, zustaendig: string | null, status: GewonnenKarte['status'] = 'offen', erkanntAm = '2026-11-10T09:00:00Z'): GewonnenKarte =>
    ({ id, dealId: id, stufe: 's-gew', dealName: 'Auftrag', betrag: null, zustaendig, status, erkanntAm, geaendert: erkanntAm });
  const b: GewonnenBestand = { ...gewonnenLeer(), karten: { a: karte('a', 'team1'), b: karte('b', null), c: karte('c', 'team2', 'gestartet', '2026-11-12T09:00:00Z') } };

  it('Inhaber und volles Mitglied sehen alle (offene zuerst); „nur Business“ nur die eigenen; fremder Haushalt nichts', () => {
    expect(kartenFuer(b, sicht({ person: 'kevin', inhaber: true })).map(k => k.id)).toEqual(['a', 'b', 'c']);
    expect(kartenFuer(b, sicht({ person: 'malin', vollesMitglied: true })).map(k => k.id)).toEqual(['a', 'b', 'c']);
    expect(kartenFuer(b, sicht({ person: 'team1', nurBusiness: true })).map(k => k.id)).toEqual(['a']);
    expect(kartenFuer(b, sicht({ person: 'team3', nurBusiness: true }))).toEqual([]);
    expect(kartenFuer(b, sicht({ person: 'kevin', inhaber: true, imHaushalt: false }))).toEqual([]);
    // Ohne Zuständigkeit sieht ein Konto „nur Business“ die Karte nie.
    expect(darfSehen(sicht({ person: 'team1', nurBusiness: true }), { zustaendig: null })).toBe(false);
  });

  it('Löschfrist: entschiedene Karten nach 90 Tagen weg, offene bleiben, `gesehen` bleibt', () => {
    const alt = '2026-07-01T09:00:00Z';
    const x: GewonnenBestand = { karten: { o: karte('o', null, 'offen', alt), g: karte('g', null, 'gestartet', alt), v: karte('v', null, 'verworfen', '2026-11-01T09:00:00Z') }, gesehen: { o: 's-gew', g: 's-gew', v: 's-gew' } };
    const r = entschiedeneAufraeumen(x, Date.parse('2026-11-13T09:00:00Z'));
    expect(Object.keys(r.karten).sort()).toEqual(['o', 'v']);
    expect(r.gesehen).toEqual(x.gesehen);
    expect(entschiedeneAufraeumen(r, Date.parse('2026-11-13T09:00:00Z'))).toBe(r);
  });

  it('Art. 17: Karten, die die Person nennen, fallen aus dem Bestand', () => {
    const mit = { ...karte('k1', null), kontakt: { vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid' } };
    const cur = { karten: { k1: mit, k2: karte('k2', null) }, gesehen: { k1: 's-gew', k2: 's-gew' } };
    const r = mapEintraegeRaus('karten')(cur, merkmaleVon('c-erika', { vorname: 'Erika', nachname: 'Beispiel', email: 'erika@example.invalid' }));
    expect(r.n).toBe(1);
    expect(Object.keys((r.neu as { karten: object }).karten)).toEqual(['k2']);
  });
});

// ── Server ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let S: typeof import('@/lib/brevo/gewonnen-server');
let fake: BrevoFake;

const JETZT = new Date('2026-11-13T09:00:00Z');
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus', ...x });
const inhaber: GewonnenSicht = { person: 'kevin', inhaber: true, vollesMitglied: true, imHaushalt: true, nurBusiness: false };
const crm = async () => (await import('@/lib/crm/speicher')).ladeCrm();
const kontakte = async () => (await db.loadJson<{ kontakte: { id: string; email?: string }[] }>('kontakte'))?.kontakte ?? [];
const projekte = async () => (await db.loadJson<{ projects: { id: string }[] }>('tasks'))?.projects ?? [];

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  S = await import('@/lib/brevo/gewonnen-server');
});
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake({ deals: [deal('d1', 's-gew', 5000, '2026-11-01'), deal('d2', 's-sql', 3000, '2026-11-02')] });
  api._fetchSetzen(fake.fetch);
  await db.saveJson('konten', { konten: [konto('k1', 'kevin', 'inhaber'), konto('k2', 'malin', 'mitglied'), konto('k3', 'team1', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
  const speicher = await import('@/lib/crm/speicher');
  await db.saveJson('crm', speicher.leererBestand());
  const { SEED } = await import('@/lib/finanzen/finanzplan-bestand');
  await db.saveJson('finanzplan', SEED);
  await db.saveJson('liquiplan', { posten: [] });
});

describe('Erkennen (Pull-Back und Abgleich)', () => {
  it('gewonnener Deal → EINE Karte mit Firma + Kontakt aus Brevo, EINE neutrale Glocke an die zuständige Person; zweiter Ping → nichts Neues', async () => {
    expect(await S.gewonnenPruefen('d1', { jetzt: JETZT })).toBe('neu');
    expect(await S.gewonnenPruefen('d1', { jetzt: JETZT })).toBe('schon');
    const b = await S.ladeGewonnen();
    const karten = Object.values(b.karten);
    expect(karten).toHaveLength(1);
    expect(karten[0]).toMatchObject({ dealId: 'd1', stufe: 's-gew', betrag: 5000, zustaendig: 'team1', status: 'offen', firma: { brevoId: 'c-1', name: 'Beispiel GmbH' }, kontakt: { vorname: 'Erika', email: 'erika@example.invalid' } });
    expect(b.gesehen).toEqual({ d1: 's-gew' });
    const glocke = JSON.stringify(await db.loadJson('meldungen--team1'));
    expect(glocke.split(GLOCKE_TITEL).length - 1).toBe(1);
    expect(glocke).not.toContain('Beispiel GmbH');
    expect(glocke).not.toContain('5000');
    expect(await db.loadJson('meldungen--kevin')).toBeNull();
    // Nur lesende Anfragen, nie der Schlüssel in der Adresse.
    expect(fake.aufrufe.every(a => a.methode === 'GET' && a.schluessel && !JSON.stringify(a.query).includes(FAKE_SCHLUESSEL))).toBe(true);
  });

  it('Pull-Back: ein Deal, der in Brevo NICHT gewonnen ist, legt keine Karte an — gleich, was ein Ping behauptet', async () => {
    expect(await S.gewonnenPruefen('d2', { jetzt: JETZT })).toBe('nicht-gewonnen');
    expect(await S.gewonnenPruefen('gibt-es-nicht', { jetzt: JETZT })).toBe('nicht-gewonnen');
    expect(await S.gewonnenPruefen('../konten', { jetzt: JETZT })).toBe('nicht-gewonnen');
    expect(Object.keys((await S.ladeGewonnen()).karten)).toHaveLength(0);
  });

  it('ohne Schalter „CRM in Brevo“, ohne Zuordnung „gewonnen“ oder ohne Schlüssel: aus, keine einzige Anfrage', async () => {
    for (const e of [{ ...EINSTELLUNGEN, crmQuelle: 'make' }, { ...EINSTELLUNGEN, stufen: { 's-gew': { kategorie: 'angebot' } } }]) {
      await db.saveJson('brevo-einstellungen', e);
      expect(await S.gewonnenPruefen('d1', { jetzt: JETZT })).toBe('aus');
      expect(await S.gewonnenAbgleich({ jetzt: JETZT.getTime(), erzwingen: true })).toEqual({ ok: false, grund: 'aus' });
    }
    await db.saveJson('brevo-einstellungen', EINSTELLUNGEN);
    vi.stubEnv('BREVO_API_KEY', '');
    expect(await S.gewonnenPruefen('d1', { jetzt: JETZT })).toBe('aus');
    expect(fake.aufrufe).toHaveLength(0);
    expect(await db.loadJson('brevo-gewonnen--test-haus')).toBeNull();
  });

  it('Abgleich: fragt mit `modifiedSince`, legt je gewonnenem Deal eine Karte an; zweiter Lauf legt nichts doppelt an', async () => {
    fake.deals.push(deal('d3', 's-gew', 0, '2026-11-03'));
    const r = await S.gewonnenAbgleich({ jetzt: JETZT.getTime() });
    expect(r).toMatchObject({ ok: true, deals: 3, neu: 2, vollstaendig: true });
    const q = fake.aufrufe.find(a => a.pfad === '/crm/deals')!.query;
    expect(q.modifiedSince).toBe(new Date(JETZT.getTime() - 24 * 3600_000).toISOString());
    expect(S.gewonnenFaellig(await S.ladeGewonnen(), JETZT.getTime() + 60_000)).toBe(false);
    expect(await S.gewonnenAbgleich({ jetzt: JETZT.getTime() + 16 * 60_000 })).toMatchObject({ ok: true, neu: 0 });
    expect(Object.keys((await S.ladeGewonnen()).karten)).toHaveLength(2);
    expect(fake.aufrufe.length).toBeLessThanOrEqual(2 * 60);
  });

  it('429 → Pause nach Kopf, Fehlversuch gezählt', async () => {
    fake.stoerung.push({ status: 429, kopf: { 'x-sib-ratelimit-reset': '120' } });
    expect(await S.gewonnenAbgleich({ jetzt: JETZT.getTime() })).toMatchObject({ ok: false, grund: 'fehler' });
    const b = await S.ladeGewonnen();
    expect(b.fehlversuche).toBe(1);
    expect(b.pauseBis).toBe(JETZT.getTime() + 120_000);
  });
});

describe('Projekt starten', () => {
  const karteVon = async (dealId: string) => Object.values((await S.ladeGewonnen()).karten).find(k => k.dealId === dealId)!;

  it('legt Firma (mit Brevo-Kennung), Kontakt, Mandat, Projekt genau einmal an — zweiter Klick ändert nichts; ohne BREVO_SCHREIBEN keine Notiz', async () => {
    await S.gewonnenPruefen('d1', { jetzt: JETZT });
    const k = await karteVon('d1');
    const r = await S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: inhaber, wer: { art: 'person', person: 'kevin' } });
    expect(r.ok).toBe(true);
    const nach = await karteVon('d1');
    expect(nach.status).toBe('gestartet');
    expect(nach.gestartet).toMatchObject({ von: 'kevin', mandatId: S.mandatIdFuer('test-haus', 'd1'), projektId: S.projektIdFuer('test-haus', 'd1') });
    const c = await crm();
    expect(c.firmen.filter(f => f.brevoId === 'c-1')).toHaveLength(1);
    const m = c.mandate.filter(x => x.id === nach.gestartet!.mandatId);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ firmaId: nach.gestartet!.firmaId, gesellschaft: 'kdv', honorar: { betrag: 5000, basis: 'einmalig' } });
    expect((await kontakte()).filter(x => x.email === 'erika@example.invalid')).toHaveLength(1);
    expect((await projekte()).filter(p => p.id === nach.gestartet!.projektId)).toHaveLength(1);
    expect(fake.notizen).toHaveLength(0);
    // Ohne Produkt mit Ablauf kein Fulfillment-Fall — sichtbar als Hinweis, nie ein Abbruch.
    expect(nach.gestartet!.fall).toBe(false);
    expect(nach.gestartet!.hinweise.join(' ')).toContain('Kein Fall gestartet');

    const zweit = await S.gewonnenStarten({ id: k.id, stand: 'alt', sicht: inhaber });
    expect(zweit).toMatchObject({ ok: true });
    expect((await crm()).mandate.filter(x => x.id === nach.gestartet!.mandatId)).toHaveLength(1);
    expect((await projekte()).filter(p => p.id === nach.gestartet!.projektId)).toHaveLength(1);
  }, 60_000);

  it('BREVO_SCHREIBEN=1: EINE Notiz am Deal — nur Text und Deal-Kennung, keine Personendaten', async () => {
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    await S.gewonnenPruefen('d1', { jetzt: JETZT });
    const k = await karteVon('d1');
    expect((await S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: inhaber })).ok).toBe(true);
    expect(fake.notizen).toEqual([{ text: 'Projekt in MAKE OS gestartet. [MAKE OS start-d1]', dealIds: ['d1'] }]);
  }, 60_000);

  it('Stand veraltet → 409; Konto „nur Business“: fremde Karte 404, Privat-Gesellschaft 403; ohne Firma → 409 mit Bitte um den Namen', async () => {
    await S.gewonnenPruefen('d1', { jetzt: JETZT });
    const k = await karteVon('d1');
    expect(await S.gewonnenStarten({ id: k.id, stand: 'alt', sicht: inhaber })).toMatchObject({ ok: false, status: 409 });
    const team2: GewonnenSicht = { person: 'team2', inhaber: false, vollesMitglied: false, imHaushalt: true, nurBusiness: true };
    expect(await S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: team2 })).toMatchObject({ ok: false, status: 404 });
    const team1: GewonnenSicht = { ...team2, person: 'team1' };
    expect(await S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: team1, gesellschaft: 'kdc' })).toMatchObject({ ok: false, status: 403 });
    expect(await S.gewonnenStarten({ id: 'bg-zzz', stand: k.geaendert, sicht: inhaber })).toMatchObject({ ok: false, status: 400 });
    expect((await crm()).mandate).toHaveLength(0);

    fake.deals.push({ ...deal('d9', 's-gew', 100, '2026-11-05'), linkedCompaniesIds: [] });
    await S.gewonnenPruefen('d9', { jetzt: JETZT });
    const ohne = await karteVon('d9');
    expect(ohne.firma).toBeUndefined();
    expect(await S.gewonnenStarten({ id: ohne.id, stand: ohne.geaendert, sicht: inhaber })).toMatchObject({ ok: false, status: 409 });
    expect((await S.gewonnenStarten({ id: ohne.id, stand: ohne.geaendert, sicht: inhaber, firma: 'Neue Beispiel AG' })).ok).toBe(true);
    expect((await crm()).firmen.some(f => f.name === 'Neue Beispiel AG')).toBe(true);
  }, 60_000);

  it('Verwerfen: nichts angelegt, danach kein Start mehr; dieselbe Stufe erzeugt keine neue Karte', async () => {
    await S.gewonnenPruefen('d1', { jetzt: JETZT });
    const k = await karteVon('d1');
    expect(await S.gewonnenVerwerfen({ id: k.id, stand: 'alt', sicht: inhaber })).toMatchObject({ ok: false, status: 409 });
    expect((await S.gewonnenVerwerfen({ id: k.id, stand: k.geaendert, sicht: inhaber })).ok).toBe(true);
    const v = await karteVon('d1');
    expect(v.status).toBe('verworfen');
    expect(await S.gewonnenStarten({ id: k.id, stand: v.geaendert, sicht: inhaber })).toMatchObject({ ok: false, status: 409 });
    expect(await S.gewonnenPruefen('d1', { jetzt: JETZT })).toBe('schon');
    expect((await crm()).mandate).toHaveLength(0);
    expect(await kontakte()).toHaveLength(0);
  });

  it('Abbruch nach JEDEM Schritt (vor/nach dem Abhaken) → Wiederaufnahme ergibt denselben Endzustand, nichts doppelt', async () => {
    const ab = await import('@/lib/store/absichten');
    const fort = await import('@/lib/store/absichten-fortsetzen');
    let n = 0;
    for (const schritt of S.START_SCHRITTE) for (const wann of ['vorAbhaken', 'nachAbhaken'] as const) {
      const id = `ab${n++}`;
      fake.deals.push(deal(id, 's-gew', 1000, '2026-11-05'));
      expect(await S.gewonnenPruefen(id, { jetzt: JETZT })).toBe('neu');
      const k = await karteVon(id);
      ab.absichtTest[wann] = (art, x) => { if (art === 'brevo-gewonnen' && x === schritt) throw new ab.TestAbbruch(x); };
      try { await expect(S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: inhaber })).rejects.toThrow(/Testabbruch/); } finally { ab.absichtTest[wann] = null; }
      await fort.offeneFertigstellen();
      const nach = await karteVon(id);
      expect(nach.status, `${schritt}/${wann}`).toBe('gestartet');
      const c = await crm();
      expect(c.mandate.filter(m => m.id === S.mandatIdFuer('test-haus', id)), `${schritt}/${wann}`).toHaveLength(1);
      expect(c.firmen.filter(f => f.brevoId === 'c-1'), `${schritt}/${wann}`).toHaveLength(1);
      expect((await kontakte()).filter(x => x.email === 'erika@example.invalid'), `${schritt}/${wann}`).toHaveLength(1);
      expect((await projekte()).filter(p => p.id === S.projektIdFuer('test-haus', id)), `${schritt}/${wann}`).toHaveLength(1);
      // Ein zweiter Klick nach der Wiederaufnahme ändert nichts.
      expect((await S.gewonnenStarten({ id: k.id, stand: k.geaendert, sicht: inhaber })).ok).toBe(true);
    }
    const offen = (await ab.absichtenLaden('test-haus')).filter(a => a.art === 'brevo-gewonnen' && ab.istOffen(a));
    expect(offen).toHaveLength(0);
  }, 300_000);
});
