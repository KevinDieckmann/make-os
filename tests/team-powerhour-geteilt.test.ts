// ─── Wächter Team-Konten 14.11. (Kevins Klickrunde): Power Hour ohne KI · geteilte Kontakte nur Notiz · Brevo-Vorlagen an die Team-Sicht ──────
//   (1) Power Hour: GET /api/team/crm liefert `powerHour` aus dem festen Regelwerk (`teamPowerHour` → `werIstDran`) — nur Karten aus den
//       freigegebenen Gesellschaften, nur wofür das Team-Konto zuständig ist; kein Modell, kein Netz. Sicht ug bekommt nichts aus kdv/Privat.
//   (2) Brevo: GET /api/brevo/vorlagen für ein Team-Konto mit Modul CRM, POST (Abholen/Vorschau) nie; Newsletter-Routen bleiben gesperrt;
//       `brevoSenden` in der Team-Antwort nur, wenn der Server senden darf. (Senden selbst: tests/vor-upload-brevo.test.ts › (3).)
//   (3) Geteilter Kontakt (auch an einer NICHT freigegebenen Gesellschaft): Notiz/Aktivität ja, Stammdaten → 403, nichts gespeichert;
//       `geteilt: true` nur an genau diesen Kontakten; nicht geteilte Kontakte unverändert bearbeitbar.
//   Inhaber unverändert: die Team-Route ist nicht für ihn (403), `werIstDran` ohne `gehoert` rechnet wie bisher.
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-team-ph-'));
const daten = path.join(wurzel, 'daten');
process.env.MAKE_VAULT_DIR = path.join(wurzel, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KEY = 'pruef-schluessel-team-ph-nur-test';
process.env.SESSION_SECRET = 'pruef-sitzungsgeheimnis-team-ph-nur-test-0000000';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.BREVO_API_KEY;

const HAUS = 'haus-ph';
const GEHEIM = { kontaktKdv: 'PH-KONTAKT-KDV', fuKdv: 'PH-FU-KDV', dealKdv: 'PH-DEAL-KDV', privat: 'PH-PRIVAT-KONTAKT', fuInhaberin: 'PH-FU-INHABERIN', aktKdv: 'PH-AKT-KDV' };
const FREI = { kontaktUg: 'PH-KONTAKT-UG', fuUg: 'PH-FU-UG', eigen: 'PH-EIGEN', geteilt: 'PH-GETEILT' };

type Handler = (r: Request) => Promise<Response>;
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const KONTEN = () => [
  konto('k1', 'inhaberin', 'inhaber'),
  konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm'] } }),
  konto('k4', 'teamb', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['kdv'], module: ['crm'] } }),
  konto('k5', 'ohne', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben'] } }),
];

async function rufe(pfad: string, methode: string, person: string, body?: unknown) {
  const m = (await import(/* @vite-ignore */ `@/app/api/${pfad}/route`)) as Record<string, Handler>;
  const r = await m[methode](new Request(`http://test/api/${pfad}`, { method: methode, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }));
  const text = await r.text();
  return { status: r.status, text, json: () => JSON.parse(text) };
}
const team = (body: unknown, person = 'team') => rufe('team/crm', 'POST', person, body);

const echtesFetch = globalThis.fetch;
let netz = 0;
let db: typeof import('@/lib/store/local-db');
const T0 = '2026-10-01T08:00:00.000Z';
const GESTERN = '2026-11-01';

type KarteiK = { id: string; email?: string; aktivitaeten: { art: string; text: string }[] };
const kartei = async () => ((await db.loadJson<{ kontakte: KarteiK[] }>('kontakte'))?.kontakte ?? []);

beforeAll(async () => {
  globalThis.fetch = (async () => { netz++; throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  delete process.env.ANTHROPIC_API_KEY;
  await fs.mkdir(daten, { recursive: true });
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  const deal = (id: string, titel: string, gesellschaft: string, kontaktIds: string[], firmaId: string, besitzer: string) => ({
    id, titel, kontaktIds, firmaId, art: 'projekt', wert: { betrag: 5000, basis: 'einmal' }, stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: T0, von: 'inhaberin' }],
    qualifizierung: { schmerz: 'ja', entscheider: 'ja', budget: 'offen', zeitpunkt: 'offen', wirkung: 'offen', alternative: 'offen' }, gesellschaft, besitzer, angelegt: T0, geaendert: T0,
    naechsterSchritt: { text: 'Termin', datum: '2026-12-15' },
  });
  const firma = (id: string, name: string) => ({ id, name, rolle: 'interessent', angelegt: T0, geaendert: T0 });
  const fu = (id: string, text: string, bezugId: string, zustaendig: string, kontaktId: string) =>
    ({ id, bezug: { art: 'chance', id: bezugId }, kontaktId, art: 'anruf', text, faellig: GESTERN, zustaendig, status: 'offen', quelle: 'hand', angelegt: T0 });
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [firma('f-ug', 'PH Firma UG'), firma('f-kdv', 'PH Firma KDV')],
    chancen: [
      deal('ch-ug', 'PH Deal UG', 'ug', ['c-ph-ug', 'c-ph-geteilt'], 'f-ug', 'team'),
      // Das Team-Konto ist hier sogar Besitzer — trotzdem nicht freigegeben (kdv): darf nie in seiner Power Hour stehen.
      deal('ch-kdv', GEHEIM.dealKdv, 'kdv', ['c-ph-kdv', 'c-ph-geteilt'], 'f-kdv', 'team'),
    ],
    followups: [
      fu('fu-ug', FREI.fuUg, 'ch-ug', 'team', 'c-ph-ug'),
      fu('fu-kdv', GEHEIM.fuKdv, 'ch-kdv', 'team', 'c-ph-kdv'),
      fu('fu-inh', GEHEIM.fuInhaberin, 'ch-ug', 'inhaberin', 'c-ph-geteilt'),
    ],
  });
  const k = (id: string, vorname: string, x: Record<string, unknown> = {}) =>
    ({ id, vorname, nachname: 'Probe', email: `${id}@example.invalid`, telefon: '+49 30 1234567', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', ...x });
  await db.saveJson('kontakte', { kontakte: [
    k('c-ph-ug', FREI.kontaktUg, { firmaId: 'f-ug' }),
    k('c-ph-geteilt', FREI.geteilt, { firmaId: 'f-ug', aktivitaeten: [{ am: T0, art: 'notiz', text: GEHEIM.aktKdv, von: 'inhaberin', bezug: 'ch-kdv' }] }),
    k('c-ph-kdv', GEHEIM.kontaktKdv, { firmaId: 'f-kdv', naechsterSchritt: { text: 'Rückruf', datum: GESTERN } }),
    k('c-ph-privat', GEHEIM.privat, { besitzer: 'inhaberin', naechsterSchritt: { text: 'Rückruf', datum: GESTERN } }),
    k('c-ph-eigen', FREI.eigen, { besitzer: 'team', naechsterSchritt: { text: 'Unterlagen schicken', datum: GESTERN } }),
  ] });
}, 120_000);
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  vi.unstubAllEnvs();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});

describe('(1) Power Hour für Team-Konten — Regelwerk über die Team-Sicht, ohne KI', () => {
  it('Sicht ug bekommt nur eigene Karten aus ug — nichts aus kdv oder Privat, keine Karte der Inhaberin, kein Netz', async () => {
    const vorher = netz;
    const r = await rufe('team/crm', 'GET', 'team');
    expect(r.status).toBe(200);
    const ph = (r.json().powerHour ?? []) as { kontaktId: string; gruende: string[]; dealId?: string }[];
    const ids = ph.map(c => c.kontaktId).sort();
    expect(ids).toEqual(['c-ph-eigen', 'c-ph-ug']);
    const text = JSON.stringify(ph);
    for (const g of Object.values(GEHEIM)) expect(text, g).not.toContain(g);
    expect(text).toContain(FREI.fuUg);
    expect(ph.find(c => c.kontaktId === 'c-ph-ug')?.dealId).toBe('ch-ug');
    // Keine Punkte (sie tragen den Deal-Wert) in der Antwort.
    expect(text).not.toMatch(/"punkte"/);
    expect(netz).toBe(vorher);
  });
  it('Sicht kdv: der Deal gehört dort dem Konto „team“ — „teamb“ bekommt keine fremde Karte', async () => {
    const r = await rufe('team/crm', 'GET', 'teamb');
    expect(r.status).toBe(200);
    expect(r.json().powerHour).toEqual([]);
  });
  it('das Modul enthält keinen Weg zu Modell, Manni oder Heads', async () => {
    const quelle = await fs.readFile(path.join(process.cwd(), 'lib/crm/team-powerhour.ts'), 'utf8');
    expect(quelle).not.toMatch(/from ['"]@\/lib\/(anthropic|zoe|heads)/);
    expect(quelle).not.toMatch(/askText|askJson|fetch\(/);
  });
  it('Inhaber unverändert: die Team-Route ist nicht für ihn, `werIstDran` ohne `gehoert` rechnet wie bisher (alle Gesellschaften)', async () => {
    expect((await rufe('team/crm', 'GET', 'inhaberin')).status).toBe(403);
    const { werIstDran } = await import('@/lib/crm/heute');
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const crm = await ladeCrm();
    const kontakte = (await kartei()) as never;
    const a = werIstDran(kontakte, crm, '2026-11-02', null, 12);
    const b = werIstDran(kontakte, crm, '2026-11-02', null, 12, [], {});
    expect(b.karten.map(c => c.kontakt.id)).toEqual(a.karten.map(c => c.kontakt.id));
    expect(a.karten.map(c => c.kontakt.id)).toEqual(expect.arrayContaining(['c-ph-kdv', 'c-ph-privat']));
  });
});

describe('(2) Brevo-Vorlagen für Team-Konten', () => {
  it('ohne Brevo-Einrichtung: `brevoSenden` ist aus — der Knopf erscheint nicht', async () => {
    expect((await rufe('team/crm', 'GET', 'team')).json().brevoSenden).toBe(false);
  });
  it('mit Einrichtung und Schreib-Schalter: `brevoSenden` an', async () => {
    vi.stubEnv('BREVO_API_KEY', (await import('./fixtures/brevo-fake')).FAKE_SCHLUESSEL);
    vi.stubEnv('BREVO_SCHREIBEN', '1');
    try { expect((await rufe('team/crm', 'GET', 'team')).json().brevoSenden).toBe(true); } finally { vi.unstubAllEnvs(); }
  });
  it('GET /api/brevo/vorlagen: Team mit Modul CRM ja, ohne Modul 403; POST (Abholen/Vorschau) für Team-Konten nie', async () => {
    expect((await rufe('brevo/vorlagen', 'GET', 'team')).status).toBe(200);
    expect((await rufe('brevo/vorlagen', 'GET', 'ohne')).status).toBe(403);
    for (const aktion of ['abholen', 'vorschau']) expect((await rufe('brevo/vorlagen', 'POST', 'team', { aktion, vorlageId: 1, kontaktId: 'c-ph-ug' })).status, aktion).toBe(403);
    expect(netz).toBe(0);
  });
  it('Newsletter bleibt bei Inhabern und vollen Mitgliedern: keine Newsletter-Route in der Team-Whitelist', async () => {
    const { OPERATIV_ROUTEN, operativApiErlaubt, FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    for (const p of Object.keys(OPERATIV_ROUTEN).filter(x => x.startsWith('brevo'))) expect(['brevo/gewonnen', 'brevo/senden', 'brevo/vorlagen'], p).toContain(p);
    expect(Object.keys(OPERATIV_ROUTEN).some(p => /newsletter|kampagne/.test(p))).toBe(false);
    for (const m of ['GET', 'POST', 'PATCH', 'DELETE']) expect(operativApiErlaubt('/api/brevo/newsletter', m, [...FREIGABE_MODULE]), m).toBe(false);
  });
});

describe('(3) Geteilter Kontakt — Notiz ja, Stammdaten nein', () => {
  it('`geteilt: true` nur am Kontakt, der auch an einer nicht freigegebenen Gesellschaft hängt', async () => {
    const r = (await rufe('team/crm', 'GET', 'team')).json();
    const nach = new Map((r.kontakte as { id: string; geteilt?: boolean }[]).map(k => [k.id, k]));
    expect(nach.get('c-ph-geteilt')?.geteilt).toBe(true);
    expect(nach.get('c-ph-ug')?.geteilt).toBeUndefined();
    expect(nach.get('c-ph-eigen')?.geteilt).toBeUndefined();
    // Was den Kontakt teilt (der kdv-Deal, seine Aktivität), steht trotzdem nicht in der Antwort.
    expect(JSON.stringify(r)).not.toContain(GEHEIM.dealKdv);
    expect(JSON.stringify(r)).not.toContain(GEHEIM.aktKdv);
  });
  it('Stammdaten am geteilten Kontakt → 403 mit klarem Satz, nichts gespeichert', async () => {
    for (const felder of [{ email: 'neu@example.invalid' }, { position: 'Neu' }, { notiz: 'X' }, { naechsterSchritt: { text: 'X', datum: '2026-12-01' } }]) {
      const r = await team({ aktion: 'kontakt-teil', id: 'c-ph-geteilt', felder });
      expect(r.status, JSON.stringify(felder)).toBe(403);
      expect(r.json().fehler).toMatch(/auch zu einer anderen Gesellschaft.*Nichts gespeichert/);
    }
    const k = (await kartei()).find(x => x.id === 'c-ph-geteilt')!;
    expect(k.email).toBe('c-ph-geteilt@example.invalid');
  });
  it('Notiz am geteilten Kontakt geht', async () => {
    const r = await team({ aktion: 'aktivitaet', id: 'c-ph-geteilt', art: 'notiz', text: 'PH-NOTIZ-TEAM' });
    expect(r.status, r.text).toBe(200);
    expect((await kartei()).find(x => x.id === 'c-ph-geteilt')!.aktivitaeten.some(a => a.text === 'PH-NOTIZ-TEAM')).toBe(true);
  });
  it('nicht geteilter Kontakt der Sicht bleibt bearbeitbar', async () => {
    const stand = ((await rufe('team/crm', 'GET', 'team')).json().kontakte as { id: string; stand?: string }[]).find(k => k.id === 'c-ph-ug')?.stand;
    const r = await team({ aktion: 'kontakt-teil', id: 'c-ph-ug', felder: { position: 'Leitung' }, stand });
    expect(r.status, r.text).toBe(200);
  });
  it('rein: `darfKontaktSchreiben` — Werbesperre setzen bleibt auch am geteilten Kontakt möglich (Widerspruch festhalten)', async () => {
    const { teamUmfang, darfKontaktSchreiben } = await import('@/lib/crm/team-sicht');
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const u = teamUmfang(await ladeCrm(), (await kartei()) as never, { gesellschaften: ['ug'] }, 'team');
    expect(darfKontaktSchreiben(u, 'c-ph-geteilt', { werbesperre: { grund: 'Widerspruch am Telefon' } }).ok).toBe(true);
    expect(darfKontaktSchreiben(u, 'c-ph-geteilt', { telefon: '+49 30 7654321' }).ok).toBe(false);
    expect(darfKontaktSchreiben(u, 'c-ph-ug', { telefon: '+49 30 7654321' }).ok).toBe(true);
  });
});
