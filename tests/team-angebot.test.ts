// ─── Wächter „Team-Konto: Angebot & Vertrag“ (14.11., Kevin: „Stellen + senden, Rabatt braucht Freigabe.“) ─────────────────────────────
// Regeln: lib/crm/team-angebot.ts (Sicht, Katalog, Abweichungen, Fingerabdruck), Route app/api/team/angebot (Whitelist der Aktionen),
// Freigabe-Entscheidung nur /api/crm/angebot `freigabe-entscheiden`. Geprüft:
//   (a) keine Angebote einer anderen Gesellschaft sichtbar, keine Beträge außer denen der eigenen Angebote, Katalog ohne Preise
//   (b) Kontakt/Produkt außerhalb der Sicht → 403 ohne Namen
//   (c) Angebot zum Listenpreis: stellen + über Brevo senden (nachgebautes Brevo)
//   (d) Rabatt / eigener Preis / freie Position → 409 bis zur Freigabe; nach „ja“ stellen; Änderung danach → wieder 409
//   (e) Team-Konten entscheiden keine Freigaben (403); Dienstweg → 403; Glocke an die Inhaber ohne Beträge
//   (f) angenommenes Team-Angebot → Vertragsentwurf in der Sicht
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-team-angebot-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'dienst-test-team-angebot', MAKE_OS_PEPPER: 'pruef-pepper-team-angebot-0123456789', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_OHNE_APPLE: '1' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const glocke = vi.hoisted(() => [] as { titel: string; link: string; bezug?: string; von?: string }[]);
vi.mock('@/lib/crm/team-inhaber', () => ({ anInhaber: async (m: { titel: string; link: string; bezug?: string; von?: string }) => { glocke.push(m); return 1; } }));

const D = 'example.invalid';
const HAUS = 'haus-ta';
const J = '2026-10-01T08:00:00.000Z';
type H = (r: Request) => Promise<Response>;
/** Was das Team-Konto (Freigabe `ug`) nie sieht. */
const GEHEIM = { kontaktKdv: 'TA-KONTAKT-KDV', angebotKdv: 'TA-ANGEBOT-KDV', produktKdv: 'TA-PRODUKT-KDV', betragKdv: 7654321, firmaKdv: 'TA-FIRMA-KDV' };
const LISTENPREIS = 250_000;

const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@${D}`, name: `${sp} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...x });
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': p });

let teamRoute: { GET: H; POST: H };
let crmRoute: { POST: H };
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;
const smtp: Record<string, unknown>[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Antwort = { status: number; text: string; d: Record<string, any> };
async function antwort(r: Response): Promise<Antwort> { const text = await r.text(); let d = {}; try { d = JSON.parse(text); } catch { /* PDF */ } return { status: r.status, text, d }; }
const team = async (body: Record<string, unknown>, kopf: Record<string, string> = ich('team')) => antwort(await teamRoute.POST(new Request('http://localhost/api/team/angebot', { method: 'POST', headers: kopf, body: JSON.stringify(body) })));
const teamGet = async (kopf: Record<string, string> = ich('team'), q = '') => antwort(await teamRoute.GET(new Request(`http://localhost/api/team/angebot${q}`, { headers: kopf })));
const crmPost = async (body: Record<string, unknown>, kopf: Record<string, string> = ich('inhaberin')) => antwort(await crmRoute.POST(new Request('http://localhost/api/crm/angebot', { method: 'POST', headers: kopf, body: JSON.stringify(body) })));
let n = 0;
const anfrageId = () => `anfrage-ta-${String(++n).padStart(6, '0')}`;

/** Ein Entwurf aus dem Katalog (Listenpreis) für den sichtbaren Kontakt. */
async function katalogEntwurf(): Promise<Antwort> {
  const r = await team({ aktion: 'speichern', felder: { gesellschaft: 'ug', kontaktId: 'c-ute-ug', dealId: 'ch-ug' }, produkt: { leistungId: 'l-ug' } });
  expect(r.status, r.text).toBe(200);
  return r;
}
/** Positionen ändern (Rabatt, Preis, freie Position …) und speichern. */
async function aendern(id: string, stand: string, positionen: unknown[]) {
  const r = await team({ aktion: 'speichern', id, stand, felder: { positionen } });
  expect(r.status, r.text).toBe(200);
  return r;
}

beforeAll(async () => {
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('BREVO_ABSENDER_EMAIL', '');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  fake = brevoFake();
  let mid = 0;
  api._fetchSetzen(async (url, init) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/smtp/email') && (init.method ?? 'GET').toUpperCase() === 'POST') {
      smtp.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ messageId: `<ta-${++mid}@${D}>` }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    return fake.fetch(url, init);
  });
  await db.saveJson('konten', { konten: [
    konto('k1', 'inhaberin', 'inhaber'), konto('k2', 'zweite', 'mitglied'),
    konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm'] } }),
    konto('k4', 'teamb', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['kdv'], module: ['crm'] } }),
    konto('k5', 'ohne', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }),
  ], einladungen: [] });
  const kt = (id: string, vorname: string, x: Record<string, unknown> = {}) =>
    ({ id, vorname, nachname: 'Probe', email: `${id}@kunde.${D}`, anrede: 'Sie', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...x });
  await db.saveJson('kontakte', { kontakte: [kt('c-ute-ug', 'Ute', { firmaId: 'f-ug' }), kt('c-geheim-kdv', GEHEIM.kontaktKdv, { firmaId: 'f-kdv' })] });
  const deal = (id: string, gesellschaft: string, kontaktId: string, firmaId: string) => ({
    id, titel: `Deal ${id}`, kontaktIds: [kontaktId], firmaId, art: 'projekt', wert: { betrag: 1000, basis: 'einmal' }, stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: J, von: 'inhaberin' }],
    qualifizierung: { schmerz: 'ja', entscheider: 'ja', budget: 'offen', zeitpunkt: 'offen', wirkung: 'offen', alternative: 'offen' }, gesellschaft, besitzer: 'inhaberin', angelegt: J, geaendert: J,
    naechsterSchritt: { text: 'Termin', datum: '2026-12-01' },
  });
  const leistung = (id: string, name: string, gesellschaft: string, betragCent: number) => ({
    id, name, typ: 'workshop', stufe: 'kern', preis: { betrag: betragCent / 100, einheit: 'pauschal' }, lieferumfang: [], gesellschaft, status: 'aktiv', geaendert: J,
    preise: [{ id: `pt-${id}`, art: 'fest', rolle: 'grund', betragCent }], angebot: { leistungstext: `Leistung ${name} — ein Tag.` },
  });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [{ id: 'f-ug', name: 'Ute GmbH', rolle: 'zielkunde', geaendert: J }, { id: 'f-kdv', name: GEHEIM.firmaKdv, rolle: 'zielkunde', geaendert: J }],
    chancen: [deal('ch-ug', 'ug', 'c-ute-ug', 'f-ug'), deal('ch-kdv', 'kdv', 'c-geheim-kdv', 'f-kdv')],
    leistungen: [leistung('l-ug', 'Klarheitstag', 'ug', LISTENPREIS), leistung('l-kdv', GEHEIM.produktKdv, 'kdv', GEHEIM.betragKdv)],
    angebote: [{
      id: 'ang-kdv-1', gesellschaft: 'kdv', kontaktId: 'c-geheim-kdv', firmaId: 'f-kdv', titel: GEHEIM.angebotKdv, status: 'entwurf', version: 1,
      positionen: [{ id: 'p1', titel: 'X', text: 'Y', menge: 1, einheit: 'pauschal', einzelpreisCent: GEHEIM.betragKdv, ustSatz: 19, basis: 'einmalig' }],
      einleitung: 'E', schluss: 'S', gueltigBis: '2026-12-31', zahlungszielTage: 14, angelegt: J, angelegtVon: 'inhaberin', geaendert: J, geaendertVon: 'inhaberin',
    }],
  });
  const ges = (id: string, firmierung: string) => ({ id, firmierung, strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', email: `info@${D}` });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [ges('ug', 'Beispiel Innovation GmbH'), ges('kdv', 'Beispiel Ventures UG (haftungsbeschränkt)')] });
  await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: 'Beispiel Innovation GmbH', anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: `datenschutz@${D}` } });
  teamRoute = (await import('../app/api/team/angebot/route')) as unknown as { GET: H; POST: H };
  crmRoute = (await import('../app/api/crm/angebot/route')) as unknown as { POST: H };
}, 120_000);
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

describe('Team-Konto: Angebot & Vertrag', () => {
  it('(a) sieht keine Angebote/Produkte/Kontakte einer anderen Gesellschaft, keine fremden Beträge; Katalog ohne Preise', async () => {
    const r = await teamGet();
    expect(r.status, r.text).toBe(200);
    for (const g of Object.values(GEHEIM)) expect(r.text).not.toContain(String(g));
    expect(r.text).not.toContain(String(LISTENPREIS)); // der Katalog nennt keine Preise
    expect(r.d.angebote).toEqual([]);
    expect(Object.keys(r.d.katalog)).toEqual(['ug']);
    expect(r.d.katalog.ug.map((p: { id: string }) => p.id)).toEqual(['l-ug']);
    // Team B (kdv) sieht das kdv-Angebot — Gegenprobe: der Filter ist kein Komplett-Verbot.
    const b = await teamGet(ich('teamb'));
    expect(b.status, b.text).toBe(200);
    expect(b.d.angebote.map((a: { id: string }) => a.id)).toEqual(['ang-kdv-1']);
  });

  it('(b) Kontakt bzw. Produkt außerhalb der Sicht → 403 ohne Namen; fremdes Angebot → 404', async () => {
    const k = await team({ aktion: 'speichern', felder: { gesellschaft: 'ug', kontaktId: 'c-geheim-kdv' }, produkt: { leistungId: 'l-ug' } });
    expect(k.status).toBe(403);
    const p = await team({ aktion: 'speichern', felder: { gesellschaft: 'ug', kontaktId: 'c-ute-ug' }, produkt: { leistungId: 'l-kdv' } });
    expect(p.status).toBe(403);
    const g = await team({ aktion: 'speichern', felder: { gesellschaft: 'kdv', kontaktId: 'c-ute-ug' } });
    expect(g.status).toBe(403);
    const fremd = await team({ aktion: 'stellen', id: 'ang-kdv-1', stand: 'x' });
    expect(fremd.status).toBe(404);
    const senden = await team({ aktion: 'brevo-senden', id: 'ang-kdv-1', anfrageId: anfrageId() });
    expect(senden.status).toBe(404);
    for (const r of [k, p, g, fremd, senden]) for (const x of Object.values(GEHEIM)) expect(r.text).not.toContain(String(x));
    expect(((await db.loadJson<{ angebote: { id: string }[] }>('crm'))!.angebote).map(a => a.id)).toEqual(['ang-kdv-1']); // nichts angelegt
  });

  it('(c) Listenpreis aus dem Katalog: ohne Freigabe stellen und über Brevo senden (Absender MAKE Innovation)', async () => {
    const e = await katalogEntwurf();
    expect(e.d.angebot.abweichungen).toEqual([]);
    expect(e.d.angebot.positionen[0]).toMatchObject({ leistungId: 'l-ug', einzelpreisCent: LISTENPREIS });
    expect(e.d.angebot.dealId).toBe('ch-ug');
    // Menge ändern ist frei.
    const m = await aendern(e.d.angebot.id, e.d.angebot.stand, [{ ...e.d.angebot.positionen[0], menge: 2 }]);
    expect(m.d.angebot.abweichungen).toEqual([]);
    const s = await team({ aktion: 'stellen', id: m.d.angebot.id, stand: m.d.angebot.stand });
    expect(s.status, s.text).toBe(200);
    expect(s.d.angebot).toMatchObject({ status: 'gestellt', pdf: true });
    expect(s.d.angebot.nummer).toBeTruthy();
    expect(s.text).not.toContain('absender'); // kein Absender-Schnappschuss (IBAN) in der Antwort
    const pdf = await teamGet(ich('team'), `?pdf=${s.d.angebot.id}`);
    expect(pdf.status).toBe(200);
    expect(pdf.text.startsWith('%PDF')).toBe(true);
    const v = await team({ aktion: 'brevo-vorschau', id: s.d.angebot.id });
    expect(v.status, v.text).toBe(200);
    const { UG_NAME } = await import('@/lib/einheiten');
    expect(v.d.absender).toMatchObject({ name: UG_NAME });
    const r = await team({ aktion: 'brevo-senden', id: s.d.angebot.id, anfrageId: anfrageId() });
    expect(r.status, r.text).toBe(200);
    expect(smtp).toHaveLength(1);
    expect(smtp[0]).toMatchObject({ sender: { name: UG_NAME }, to: [expect.objectContaining({ email: `c-ute-ug@kunde.${D}` })] });
    // Danach sieht das Team-Konto GENAU sein Angebot (mit seinem Betrag), immer noch nichts aus kdv.
    const g = await teamGet();
    expect(g.d.angebote.map((a: { id: string }) => a.id)).toEqual([s.d.angebot.id]);
    for (const x of Object.values(GEHEIM)) expect(g.text).not.toContain(String(x));
  });

  it('(d) Rabatt, eigener Preis, freie Position → 409 „freigabe-noetig“; Glocke ohne Beträge; nach „ja“ stellen', async () => {
    const e = await katalogEntwurf();
    const p0 = e.d.angebot.positionen[0];
    const faelle: [string, unknown[]][] = [
      ['Rabatt', [{ ...p0, rabattProzent: 10 }]],
      ['eigener Preis', [{ ...p0, einzelpreisCent: LISTENPREIS - 1000 }]],
      ['freie Position', [p0, { id: 'p-frei', titel: 'Extra', text: 'Frei', menge: 1, einheit: 'pauschal', einzelpreisCent: 5000, ustSatz: 19, basis: 'einmalig' }]],
    ];
    let stand = e.d.angebot.stand as string;
    for (const [art, positionen] of faelle) {
      const a = await aendern(e.d.angebot.id, stand, positionen);
      stand = a.d.angebot.stand;
      expect(a.d.angebot.abweichungen.join(' '), art).toContain(art);
      const s = await team({ aktion: 'stellen', id: e.d.angebot.id, stand });
      expect(s.status, art).toBe(409);
      expect(s.d.grund).toBe('freigabe-noetig');
    }
    // Freigabe anfragen (letzter Stand: freie Position) → EINE Glocke an die Inhaber, ohne Beträge.
    glocke.length = 0;
    const f = await team({ aktion: 'freigabe-anfragen', id: e.d.angebot.id, stand });
    expect(f.status, f.text).toBe(200);
    expect(glocke).toHaveLength(1);
    expect(glocke[0].titel).not.toMatch(/\d|€/); // keine Beträge im Text
    for (const x of ['5000', '50,00', String(LISTENPREIS), '2.500', '€']) expect(JSON.stringify(glocke[0])).not.toContain(x);
    expect(glocke[0].von).toBe('team');
    // Team-Konten entscheiden nicht — weder hier noch über die Markttraktion.
    expect((await team({ aktion: 'freigabe-entscheiden', id: e.d.angebot.id, stand: f.d.angebot.stand, ergebnis: 'ja' })).status).toBe(403);
    expect((await crmPost({ aktion: 'freigabe-entscheiden', id: e.d.angebot.id, stand: f.d.angebot.stand, ergebnis: 'ja' }, ich('team'))).status).toBe(403);
    expect((await crmPost({ aktion: 'freigabe-entscheiden', id: e.d.angebot.id, stand: f.d.angebot.stand, ergebnis: 'ja' }, dienst('inhaberin'))).status).toBe(403);
    expect((await team({ aktion: 'stellen', id: e.d.angebot.id, stand: f.d.angebot.stand })).status).toBe(409);
    // Die Inhaberin sagt ja → das Team stellt genau diesen Stand.
    const ja = await crmPost({ aktion: 'freigabe-entscheiden', id: e.d.angebot.id, stand: f.d.angebot.stand, ergebnis: 'ja' });
    expect(ja.status, ja.text).toBe(200);
    const s = await team({ aktion: 'stellen', id: e.d.angebot.id, stand: ja.d.angebot.stand });
    expect(s.status, s.text).toBe(200);
    expect(s.d.angebot.status).toBe('gestellt');
  });

  it('(d) Änderung nach der Freigabe → wieder 409; „nein“ → abgelehnt', async () => {
    const e = await katalogEntwurf();
    const p0 = e.d.angebot.positionen[0];
    const a = await aendern(e.d.angebot.id, e.d.angebot.stand, [{ ...p0, rabattProzent: 10 }]);
    const f = await team({ aktion: 'freigabe-anfragen', id: a.d.angebot.id, stand: a.d.angebot.stand });
    const ja = await crmPost({ aktion: 'freigabe-entscheiden', id: a.d.angebot.id, stand: f.d.angebot.stand, ergebnis: 'ja' });
    expect(ja.status, ja.text).toBe(200);
    const mehr = await aendern(a.d.angebot.id, ja.d.angebot.stand, [{ ...p0, rabattProzent: 30 }]);
    expect(mehr.d.angebot.freigabeGilt).toBe(false);
    const s = await team({ aktion: 'stellen', id: a.d.angebot.id, stand: mehr.d.angebot.stand });
    expect(s.status).toBe(409);
    expect(s.d.grund).toBe('freigabe-noetig');
    // Neue Anfrage, „nein“ → stellen sagt „abgelehnt“.
    const f2 = await team({ aktion: 'freigabe-anfragen', id: a.d.angebot.id, stand: mehr.d.angebot.stand });
    const nein = await crmPost({ aktion: 'freigabe-entscheiden', id: a.d.angebot.id, stand: f2.d.angebot.stand, ergebnis: 'nein', grund: 'Zu viel' });
    expect(nein.status, nein.text).toBe(200);
    const s2 = await team({ aktion: 'stellen', id: a.d.angebot.id, stand: nein.d.angebot.stand });
    expect(s2.status).toBe(409);
    expect(s2.d.grund).toBe('freigabe-abgelehnt');
  });

  it('(e) Dienstweg und Konten ohne Modul „crm“ → 403', async () => {
    expect((await teamGet(dienst('team'))).status).toBe(403);
    expect((await team({ aktion: 'speichern', felder: {} }, dienst('team'))).status).toBe(403);
    expect((await teamGet(ich('ohne'))).status).toBe(403);
    expect((await teamGet(ich('inhaberin'))).status).toBe(403); // die Markttraktion ist ihr Weg
  });

  it('(f) angenommenes Team-Angebot → Vertragsentwurf in der Sicht des Team-Kontos', async () => {
    const vorlagen = (await import('../app/api/vertraege/vorlagen/route')) as unknown as { POST: H };
    const v = await antwort(await vorlagen.POST(new Request('http://localhost/api/vertraege/vorlagen', { method: 'POST', headers: ich('inhaberin'), body: JSON.stringify({ aktion: 'speichern', felder: {
      titel: 'Beispielvertrag', art: 'dienstleistung', felder: [], paragraphen: [{ id: 'p-1', nr: '§ 1', titel: 'Gegenstand', text: '{{absender.firmierung}} erbringt Leistungen.' }],
    } }) })));
    expect(v.status, v.text).toBe(200);
    const e = await katalogEntwurf();
    const s = await team({ aktion: 'stellen', id: e.d.angebot.id, stand: e.d.angebot.stand });
    expect(s.status, s.text).toBe(200);
    const an = await team({ aktion: 'angenommen', id: s.d.angebot.id, stand: s.d.angebot.stand });
    expect(an.status, an.text).toBe(200);
    expect(an.d.angebot.status).toBe('angenommen');
    expect(an.d.vertragId).toBe(`vtr-${s.d.angebot.id}`);
    const g = await teamGet();
    expect(g.d.vertraege.map((x: { id: string; angebotId?: string }) => [x.id, x.angebotId])).toContainEqual([`vtr-${s.d.angebot.id}`, s.d.angebot.id]);
    // Team B (kdv) sieht den Vertrag nicht.
    expect((await teamGet(ich('teamb'))).d.vertraege).toEqual([]);
    // Ein Entwurf (nicht fertig) geht nicht hinaus.
    const raus = await team({ aktion: 'vertrag-brevo-senden', id: `vtr-${s.d.angebot.id}`, anfrageId: anfrageId() });
    expect(raus.status).toBeGreaterThanOrEqual(400);
    // Abgelehnt braucht einen Grund.
    const e2 = await katalogEntwurf();
    const s2 = await team({ aktion: 'stellen', id: e2.d.angebot.id, stand: e2.d.angebot.stand });
    expect((await team({ aktion: 'abgelehnt', id: s2.d.angebot.id, stand: s2.d.angebot.stand })).status).toBe(400);
    const ab = await team({ aktion: 'abgelehnt', id: s2.d.angebot.id, stand: s2.d.angebot.stand, grund: 'Kein Budget' });
    expect(ab.status, ab.text).toBe(200);
    expect(ab.d.angebot.status).toBe('abgelehnt');
  });
});
