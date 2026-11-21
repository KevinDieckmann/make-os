// ─── Vertrag über Brevo + „angenommen → Vertragsentwurf“ (14.11.) ───────────────────────────────────────────────────────────────────────────
// Kevin 14.11.: Angebot und Vertragserstellung laufen über MAKE OS, die Mail geht über Brevo; angenommen → ein Vertragsentwurf entsteht von selbst,
// die Unterschrift bleibt ein PDF-Upload. Geprüft: Absender MAKE Innovation auch für einen Vertrag der KD Ventures, Anhang = GENAU das PDF,
// Entwurf → 409, Stand veraltet → 409, Art. 18 → 409, `BREVO_SCHREIBEN` aus → 409, Dienstweg/„nur Business“ → 403, danach „versendet“;
// zweimal angenommen bzw. erneut angestoßen → EIN Entwurf, EIN Follow-up; ohne Vorlage kein Entwurf, nur das Follow-up mit dem Weg.
// Nachgebautes Brevo, kein Netz, erfundene Daten (@example.invalid).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Vertrag } from '@/lib/vertraege/modell';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-vertrag-brevo-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-vertrag-brevo', MAKE_OS_KEY: 'dienst-test-vertrag-brevo', MAKE_OS_PEPPER: 'pruef-pepper-vertrag-brevo-0123456789', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus' });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const D = 'example.invalid';
const J = '2026-11-01T10:00:00.000Z';
type H = (r: Request) => Promise<Response>;
type Route = { GET: H; POST: H };
let vertraege: Route, vorlagen: Route, angebot: Route;
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;
let smtp: { koerper: Record<string, any> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
const json = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', haushalt: string, x: Record<string, unknown> = {}) => ({ id, speicher: sp, email: `${sp}@${D}`, name: sp, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt, ...x });
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': p });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const post = async (r: Route, url: string, body: unknown, kopf: Record<string, string> = ich('person-a')): Promise<{ status: number; d: Record<string, any> }> => {
  const res = await r.POST(new Request(`http://localhost${url}`, { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
  return { status: res.status, d: await res.json() };
};
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({ id, vorname: 'Anna', nachname: 'Test', email: `anna@kunde.${D}`, eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', anrede: 'Sie', ...x } as Kontakt);
type VS = Vertrag & { stand: string };
const VORLAGE = {
  titel: 'Beispielvertrag', art: 'dienstleistung', felder: [{ schluessel: 'stundensatz', label: 'Stundensatz', typ: 'text', pflicht: true }],
  paragraphen: [{ id: 'p-1', nr: '§ 1', titel: 'Gegenstand', text: '{{absender.firmierung}} erbringt für {{partner.name}} Leistungen je {{stundensatz}}.' }],
};
let n = 0;
const anfrageId = () => `anfrage-v-${String(++n).padStart(6, '0')}`;

async function vorlageAnlegen(): Promise<string> {
  const r = await post(vorlagen, '/api/vertraege/vorlagen', { aktion: 'speichern', felder: VORLAGE });
  expect(r.status, JSON.stringify(r.d)).toBe(200);
  return r.d.vorlage.id as string;
}
async function fertigerVertrag(): Promise<VS> {
  const vorlageId = await vorlageAnlegen();
  const a = await post(vertraege, '/api/vertraege', { aktion: 'anlegen', vorlageId, gesellschaft: 'kdv', vorbelegung: { firmaId: 'f-muster', kontaktId: 'c-anna1' } });
  expect(a.status, JSON.stringify(a.d)).toBe(200);
  const s = await post(vertraege, '/api/vertraege', { aktion: 'speichern', id: a.d.vertrag.id, stand: a.d.vertrag.stand, felder: { werte: { stundensatz: '150 EUR' } } });
  expect(s.status, JSON.stringify(s.d)).toBe(200);
  const f = await post(vertraege, '/api/vertraege', { aktion: 'fertigstellen', id: s.d.vertrag.id, stand: s.d.vertrag.stand, trotzdem: true });
  expect(f.status, JSON.stringify(f.d)).toBe(200);
  return f.d.vertrag as VS;
}
const senden = (v: VS, x: Record<string, unknown> = {}, kopf: Record<string, string> = ich('person-a')) => post(vertraege, '/api/vertraege', { aktion: 'brevo-senden', id: v.id, stand: v.stand, anfrageId: anfrageId(), ...x }, kopf);
const vertragVon = async (id: string) => (await (await import('@/lib/vertraege/server')).vertraegeLaden('haus')).find(x => x.id === id)!;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  vertraege = (await import('@/app/api/vertraege/route')) as unknown as Route;
  vorlagen = (await import('@/app/api/vertraege/vorlagen/route')) as unknown as Route;
  angebot = (await import('@/app/api/crm/angebot/route')) as unknown as Route;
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
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('BREVO_ABSENDER_EMAIL', '');
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubEnv('GOOGLE_CLIENT_ID', ''); vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  smtp = [];
  api._fetchSetzen(async (url, init) => {
    if (new URL(url).pathname.endsWith('/smtp/email') && (init.method ?? 'GET').toUpperCase() === 'POST') {
      smtp.push({ koerper: JSON.parse(String(init.body)) });
      return json(201, { messageId: `<vertrag-${smtp.length}@${D}>` });
    }
    return fake.fetch(url, init);
  });
  await db.saveJson('konten', { konten: [konto('k1', 'person-a', 'inhaber', 'haus'), konto('k2', 'person-b', 'mitglied', 'haus'), konto('k3', 'person-c', 'mitglied', 'haus', { finanzRecht: 'business' })], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [k('c-anna1', { firmaId: 'f-muster', firma: 'Muster GmbH' })] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-muster', name: 'Muster GmbH', rolle: 'zielkunde', stadt: 'Musterstadt', geaendert: J }] });
  await db.saveJson('gesellschaften--haus', { gesellschaften: [{ id: 'kdv', firmierung: 'Beispiel Ventures UG (haftungsbeschränkt)', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', email: `info@${D}` }] });
});

describe('Vertrag über Brevo senden', () => {
  it('Absender MAKE Innovation (Vertrag der KD Ventures), Anhang = base64 GENAU dieses PDFs; danach „versendet“ + Spur', async () => {
    const { UG_NAME } = await import('@/lib/einheiten');
    const v = await fertigerVertrag();
    const vorschau = await post(vertraege, '/api/vertraege', { aktion: 'brevo-vorschau', id: v.id });
    expect(vorschau.status, JSON.stringify(vorschau.d)).toBe(200);
    expect(vorschau.d.absender.name).toBe(UG_NAME);
    expect(smtp).toHaveLength(0);
    const r = await senden(v);
    expect(r.status, JSON.stringify(r.d)).toBe(200);
    expect(smtp).toHaveLength(1);
    const m = smtp[0].koerper;
    expect(m.sender).toEqual({ name: UG_NAME, email: `news@${D}` });
    expect(m.replyTo).toMatchObject({ email: `person-a@${D}` });
    const { lesen } = await import('@/lib/dateien/ablage');
    const pdf = (await lesen('haus', v.pdfDateiId!))!.bytes;
    expect(m.attachment).toEqual([{ content: Buffer.from(pdf).toString('base64'), name: `Vertrag ${v.nummer}.pdf` }]);
    const nach = await vertragVon(v.id);
    expect(nach.status).toBe('versendet');
    expect(nach.versand?.brevo).toMatchObject({ zustand: 'gesendet', messageId: `<vertrag-1@${D}>` });
    const anna = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte[0];
    expect(anna.aktivitaeten.filter(a => a.brevo?.messageId === `<vertrag-1@${D}>`)).toHaveLength(1);
  });

  it('veralteter Stand → 409; Entwurf → 409; Art. 18 → 409 — nichts gesendet', async () => {
    const vorlageId = await vorlageAnlegen();
    const e = await post(vertraege, '/api/vertraege', { aktion: 'anlegen', vorlageId, gesellschaft: 'kdv', vorbelegung: { kontaktId: 'c-anna1' } });
    expect((await senden(e.d.vertrag)).status).toBe(409);
    const v = await fertigerVertrag();
    expect((await senden({ ...v, stand: 'veraltet' })).status).toBe(409);
    const f = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!;
    await db.saveJson('kontakte', { kontakte: f.kontakte.map(x => ({ ...x, eingeschraenkt: { seit: '2026-11-01', grund: 'Art. 18', von: 'person-a' } })) });
    const r = await senden(v, { trotzdemWerbesperre: true });
    expect(r.status).toBe(409);
    expect(r.d.eingeschraenkt).toBe(true);
    expect(smtp).toHaveLength(0);
  });

  it('BREVO_SCHREIBEN aus → 409; Dienstweg und „nur Business“ → 403', async () => {
    const v = await fertigerVertrag();
    vi.stubEnv('BREVO_SCHREIBEN', '');
    expect((await senden(v)).status).toBe(409);
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    expect((await senden(v, {}, dienst('person-a'))).status).toBe(403);
    expect((await senden(v, {}, ich('person-c'))).status).toBe(403);
    expect(smtp).toHaveLength(0);
    expect((await vertragVon(v.id)).status).toBe('fertig');
  });
});

describe('Angenommen → Vertragsentwurf', () => {
  async function gestelltesAngebot(id: string) {
    const e = await post(angebot, '/api/crm/angebot', { aktion: 'speichern', id, felder: { gesellschaft: 'kdv', kontaktId: 'c-anna1', firmaId: 'f-muster', titel: 'Strategie', positionen: [{ id: 'p1', titel: 'Strategie', text: '', menge: 1, einheit: 'pauschal', einzelpreisCent: 100000, ustSatz: 19, basis: 'einmalig' }] } });
    expect(e.status, JSON.stringify(e.d)).toBe(200);
    const s = await post(angebot, '/api/crm/angebot', { aktion: 'stellen', id, stand: e.d.angebot.stand });
    expect(s.status, JSON.stringify(s.d)).toBe(200);
    return s.d.angebot as { id: string; stand: string; nummer: string };
  }
  const followups = async (id: string) => ((await (await import('@/lib/crm/speicher')).ladeCrm()).followups ?? []).filter(f => f.id === `fu-vp-${id}`);

  it('angenommen → EIN Entwurf mit fester Kennung + EIN Follow-up; zweites Anstoßen und zweites „angenommen“ legen nichts doppelt an', async () => {
    await vorlageAnlegen();
    const a = await gestelltesAngebot('ang-vtr1');
    const r = await post(angebot, '/api/crm/angebot', { aktion: 'annehmen', id: a.id, stand: a.stand });
    expect(r.status, JSON.stringify(r.d)).toBe(200);
    expect(r.d.vertrag).toMatchObject({ vertragId: 'vtr-ang-vtr1' });
    const v = await vertragVon('vtr-ang-vtr1');
    expect(v).toMatchObject({ status: 'entwurf', angebotId: 'ang-vtr1', kontaktId: 'c-anna1' });
    expect(await followups(a.id)).toHaveLength(1);
    expect((await followups(a.id))[0]).toMatchObject({ status: 'offen', text: expect.stringContaining('prüfen und senden') });

    const { vertragEntwurfAusAngebot } = await import('@/lib/vertraege/aus-angebot');
    const zwei = await vertragEntwurfAusAngebot({ angebotId: a.id, haushalt: 'haus', person: 'person-a' });
    expect(zwei).toMatchObject({ vertragId: 'vtr-ang-vtr1', schonDa: true });
    const nochmal = await post(angebot, '/api/crm/angebot', { aktion: 'annehmen', id: a.id, stand: a.stand });
    expect(nochmal.status).not.toBe(500);
    const alle = (await (await import('@/lib/vertraege/server')).vertraegeLaden('haus')).filter(x => x.angebotId === a.id);
    expect(alle).toHaveLength(1);
    expect(await followups(a.id)).toHaveLength(1);
  });

  it('gleichzeitig zweimal angestoßen → ein Entwurf', async () => {
    await vorlageAnlegen();
    const a = await gestelltesAngebot('ang-vtr2');
    const { vertragEntwurfAusAngebot } = await import('@/lib/vertraege/aus-angebot');
    const [x, y] = await Promise.all([1, 2].map(() => vertragEntwurfAusAngebot({ angebotId: a.id, haushalt: 'haus', person: 'person-a' })));
    expect([x.vertragId, y.vertragId]).toEqual(['vtr-ang-vtr2', 'vtr-ang-vtr2']);
    expect([x.schonDa, y.schonDa].filter(Boolean)).toHaveLength(1);
    expect((await (await import('@/lib/vertraege/server')).vertraegeLaden('haus')).filter(v => v.angebotId === a.id)).toHaveLength(1);
    expect(await followups(a.id)).toHaveLength(1);
  });

  it('ohne Vorlage: kein Entwurf, nur das Follow-up „Vertragsvorlage anlegen“ — die Annahme selbst gilt', async () => {
    const a = await gestelltesAngebot('ang-vtr3');
    const r = await post(angebot, '/api/crm/angebot', { aktion: 'annehmen', id: a.id, stand: a.stand });
    expect(r.status, JSON.stringify(r.d)).toBe(200);
    expect(r.d.vertrag).toMatchObject({ ohneVorlage: true });
    expect(await (await import('@/lib/vertraege/server')).vertraegeLaden('haus')).toHaveLength(0);
    const f = await followups(a.id);
    expect(f).toHaveLength(1);
    expect(f[0].text).toMatch(/Vertragsvorlage anlegen/);
  });
});
