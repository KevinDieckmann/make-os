// Brevo-Rückmeldungen zu Beleg-Mails (14.11.2026, Paket P4; Kevin: „keine Daten dürfen ins Leere laufen … Angebot und Vertragserstellung müssen über
// MAKE OS laufen und dann zu Brevo“). Geprüft: Zuordnung über message-id bzw. unseren Tag, Stand am Beleg nur vorwärts + idempotent, „kam nicht an“
// → GENAU EIN Follow-up `fu-bb-<beleg>` + Meldung, alte Mail (erneut gesendet) zählt nicht, Spam → eine Werbesperre + Vermerk, Rückmeldung ohne Beleg
// und ohne Kontakt → „ohne Kontakt“, Vertrag, Art. 18, keine Adressen im Log, Team-Sicht („Sicht X bekommt nichts aus Y“), Säuberer. Kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-beleg-rm-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-beleg-rm', MAKE_OS_KEY: 'dienst-test-brevo-beleg-rm', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

const gemeldet = vi.hoisted(() => [] as Array<{ an: string; titel: string; link?: string }>);
vi.mock('@/lib/meldungen/melden', () => ({ melde: async (m: { an: string; titel: string; link?: string }) => { gemeldet.push(m); } }));

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let S: typeof import('@/lib/brevo/rueckmeldung-server');
let R: typeof import('@/lib/brevo/rueckmeldung');
let B: typeof import('@/lib/brevo/beleg');
let route: { POST: H };

const TOKEN = 'rueckmeldung-pruef-token-'.padEnd(40, 'z');
const MAIL = { anna: 'anna.kundin@example.invalid', eva: 'eva.gesperrt@example.invalid', bert: 'bert.zweit@example.invalid', fremd: 'niemand@example.invalid' };
const MID = { ang: '<beleg-1@smtp-relay.example.invalid>', alt: '<beleg-0@smtp-relay.example.invalid>', vtr: '<beleg-2@smtp-relay.example.invalid>', eva: '<beleg-3@smtp-relay.example.invalid>' };
const ANG = 'ang-pruef-1';
const VTR = 'vt-pruef-1';
let netzNr = 0;
const netz = () => `10.78.${Math.floor(++netzNr / 200)}.${netzNr % 200}`;
const post = (body: unknown) =>
  route.POST(new Request('http://localhost/api/brevo/rueckmeldung', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': netz(), authorization: `Bearer ${TOKEN}` }, body: JSON.stringify(body) }));
let ts = 1_794_000_000;
const ev = (event: string, email: string, x: Record<string, unknown> = {}) => ({ event, email, 'message-id': MID.ang, ts_event: (ts += 60), ...x });
const abarbeiten = async () => { await S.rueckmeldungenAbarbeiten(); await S.rueckmeldungenAbarbeiten(); };
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });
const stand = (messageId: string) => ({ zustand: 'gesendet', am: '2026-11-05T10:00:00.000Z', von: 'kevin', messageId, an: 'a***@example.invalid' });
const crmLesen = async () => (await db.loadJson<import('@/lib/crm/typen').CrmBestand>('crm'))!;
const angebot = async () => (await crmLesen()).angebote!.find(a => a.id === ANG)!;
const fuBb = async (id: string) => ((await crmLesen()).followups ?? []).filter(f => f.id === `fu-bb-${id}`);
const vertrag = async () => ((await db.loadJson<{ vertraege: import('@/lib/vertraege/modell').Vertrag[] }>('vertraege--test-haus'))?.vertraege ?? []).find(v => v.id === VTR)!;
const kontakt = async (id: string) => ((await db.loadJson<{ kontakte: import('@/lib/make-one/crm').Kontakt[] }>('kontakte'))?.kontakte ?? []).find(k => k.id === id)!;

const log: string[] = [];

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  S = await import('@/lib/brevo/rueckmeldung-server');
  R = await import('@/lib/brevo/rueckmeldung');
  B = await import('@/lib/brevo/beleg');
  route = await import('../app/api/brevo/rueckmeldung/route') as typeof route;
});
afterAll(async () => {
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  S._rmZuruecksetzen();
  gemeldet.length = 0;
  vi.stubEnv('BREVO_API_KEY', 'brevo-pruef-schluessel-'.padEnd(40, 'k'));
  vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN);
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  log.length = 0;
  for (const f of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(' ')); });
  await db.saveJson('konten', { konten: [konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k2', 'malin', 'mitglied', { haushalt: 'test-haus' })], einladungen: [] });
  const leer = (await import('@/lib/crm/speicher')).leererBestand();
  await db.saveJson('crm', {
    ...leer,
    firmen: [{ id: 'f-beispiel', name: 'Firma Beispiel' }],
    chancen: [{ id: 'ch-pruef-1', titel: 'Beratung', firma: 'Firma Beispiel', firmaId: 'f-beispiel', kontaktIds: ['c-anna'], stufe: 'angebot', wert: 1000, besitzer: 'malin', gesellschaft: 'ug', angelegt: '2026-10-01', geaendert: '2026-10-01', historie: [] }],
    angebote: [
      { id: ANG, nummer: 'MI-A-2026-0001', titel: 'Beratung', gesellschaft: 'ug', status: 'gestellt', positionen: [], kontaktId: 'c-anna', firmaId: 'f-beispiel', dealId: 'ch-pruef-1', versand: { brevo: stand(MID.ang) } },
      { id: 'ang-pruef-eva', nummer: 'MI-A-2026-0002', titel: 'Beratung', gesellschaft: 'ug', status: 'gestellt', positionen: [], kontaktId: 'c-eva', versand: { brevo: stand(MID.eva) } },
    ],
  });
  await db.saveJson('vertraege--test-haus', { vertraege: [{ id: VTR, nummer: 'MI-V-2026-0001', titel: 'Rahmenvertrag', gesellschaft: 'ug', status: 'versendet', kontaktId: 'c-bert', versand: { brevo: stand(MID.vtr) } }] });
  await db.saveJson('kontakte', { kontakte: [
    { id: 'c-anna', vorname: 'Anna', nachname: 'Kundin', email: MAIL.anna, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
    { id: 'c-eva', vorname: 'Eva', nachname: 'Gesperrt', email: MAIL.eva, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01',
      eingeschraenkt: { seit: '2026-09-01', grund: 'Antrag', von: 'kevin' } },
    { id: 'c-bert', vorname: 'Bert', nachname: 'Zweit', email: MAIL.bert, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
  ] });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Zuordnung (rein)', () => {
  it('message-id zuerst (mit/ohne spitze Klammern), sonst unser Tag; zwei verschiedene Beleg-Tags zählen nicht', () => {
    const idx = R.belegIndex([{ art: 'angebot', id: ANG, kontaktId: 'c-anna', messageId: MID.ang }, { art: 'vertrag', id: VTR }]);
    const e = (x: Record<string, unknown>) => R.ereignisAus({ event: 'delivered', email: MAIL.anna, ts_event: 1_794_000_000, ...x }, 1_794_000_100_000)!;
    expect(R.belegFuer(e({ 'message-id': MID.ang.slice(1, -1) }), idx)).toMatchObject({ art: 'angebot', id: ANG });
    expect(R.belegFuer(e({ tags: [`vertrag:${VTR}`] }), idx)).toMatchObject({ art: 'vertrag', id: VTR });
    expect(R.belegFuer(e({ tag: `["vertrag:${VTR}"]` }), idx)).toMatchObject({ art: 'vertrag', id: VTR });
    expect(R.belegFuer(e({ tags: [`vertrag:${VTR}`, `angebot:${ANG}`] }), idx)).toBeNull();
    // Mit Index zählt ein Tag nur für einen vorhandenen Beleg.
    expect(R.belegFuer(e({ tags: ['angebot:ang-gibt-es-nicht'] }), idx)).toBeNull();
  });
  it('nur vorwärts: der erste Tag gewinnt, Öffnung zählt als zugestellt, nichts wird zurückgenommen', () => {
    const s0 = stand(MID.ang) as import('@/lib/brevo/beleg').BelegBrevoStand;
    const s1 = B.belegRueckmeldungAnwenden(s0, 'geoeffnet', '2026-11-06');
    expect(s1).toMatchObject({ geoeffnetAm: '2026-11-06', zugestelltAm: '2026-11-06' });
    const s2 = B.belegRueckmeldungAnwenden(s1, 'zugestellt', '2026-11-07');
    expect(s2).toBe(s1);
    const s3 = B.belegRueckmeldungAnwenden(s1, 'hard', '2026-11-08');
    expect(s3.kamNichtAn).toEqual({ am: '2026-11-08', art: 'hard' });
    expect(B.belegRueckmeldungAnwenden(s3, 'blockiert', '2026-11-09').kamNichtAn).toEqual({ am: '2026-11-08', art: 'hard' });
    expect(B.belegRueckText(s3)).toMatchObject({ art: 'kritisch' });
    expect(B.belegRueckText(s1)).toMatchObject({ art: 'gut' });
  });
  it('Säuberer behält die neuen Felder und verwirft Unsinn (Rückweg: alter Stand kennt sie nicht)', () => {
    const roh = { ...stand(MID.ang), zugestelltAm: '2026-11-06', geoeffnetAm: 'gestern', kamNichtAn: { am: '2026-11-07', art: 'hard' }, widerspruch: { am: '2026-11-07', art: 'werbung' }, fremd: 1 };
    const s = B.belegBrevoStandSaeubern(roh)!;
    expect(s.zugestelltAm).toBe('2026-11-06');
    expect(s.geoeffnetAm).toBeUndefined();
    expect(s.kamNichtAn).toEqual({ am: '2026-11-07', art: 'hard' });
    expect(s.widerspruch).toBeUndefined();
    expect('fremd' in s).toBe(false);
  });
  it('eine Rückmeldung einer früheren Mail (erneut gesendet → neue message-id) zählt nicht', () => {
    const r = S.belegStandFortschreiben(stand(MID.ang) as never, [{ art: 'angebot', id: ANG, messageId: MID.alt, ereignis: 'hard', am: '2026-11-06' }]);
    expect(r.bounce).toBe(false);
    expect(r.stand?.kamNichtAn).toBeUndefined();
  });
});

describe('Angebot — von der Route bis zum Beleg', () => {
  it('zugestellt → geöffnet: Stand am Angebot, idempotent bei Wiederholung', async () => {
    const d = ev('delivered', MAIL.anna); const o = ev('opened', MAIL.anna);
    expect((await post([d, o])).status).toBe(200);
    await abarbeiten();
    const a1 = (await angebot()).versand!.brevo!;
    expect(a1.zugestelltAm).toMatch(/^2026-11-\d\d$/);
    expect(a1.geoeffnetAm).toBe(a1.zugestelltAm);
    await post([d, o]); await abarbeiten();
    expect((await angebot()).versand!.brevo).toEqual(a1);
    expect(await fuBb(ANG)).toHaveLength(0);
    expect(gemeldet).toHaveLength(0);
  });
  it('Hard-Bounce → GENAU EIN Follow-up an die zuständige Person + EINE Meldung, auch bei Wiederholung und weiterem Fehler', async () => {
    await post([ev('hard_bounce', MAIL.anna)]); await abarbeiten();
    await post([ev('hard_bounce', MAIL.anna), ev('blocked', MAIL.anna, { reason: 'Mailbox does not exist' })]); await abarbeiten();
    const f = await fuBb(ANG);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ status: 'offen', zustaendig: 'malin', bezug: { art: 'chance', id: 'ch-pruef-1' }, kontaktId: 'c-anna', art: 'mail' });
    expect(f[0].text).toBe('Angebot MI-A-2026-0001 kam nicht an — Adresse prüfen');
    expect(gemeldet).toHaveLength(1);
    expect(gemeldet[0]).toMatchObject({ an: 'malin', titel: f[0].text });
    expect(gemeldet[0].link).toContain(ANG);
    expect((await angebot()).versand!.brevo!.kamNichtAn?.art).toBe('hard');
    // Kein Werbe-Follow-up (keine Kanal-Ampel-Sperre für „Adresse prüfen“).
    const { keineWerbung } = await import('@/lib/crm/followup');
    expect(keineWerbung(f[0])).toBe(true);
  });
  it('ein erledigtes Follow-up wird nicht neu geöffnet, solange dieselbe Mail gilt', async () => {
    await post([ev('hard_bounce', MAIL.anna)]); await abarbeiten();
    const b = await crmLesen();
    await db.saveJson('crm', { ...b, followups: b.followups!.map(f => (f.id === `fu-bb-${ANG}` ? { ...f, status: 'erledigt', erledigtAm: '2026-11-08' } : f)) });
    await post([ev('hard_bounce', MAIL.anna)]); await abarbeiten();
    expect((await fuBb(ANG))[0].status).toBe('erledigt');
  });
  it('Spam über die Beleg-Mail → EINE Werbesperre in der Kartei + Vermerk am Angebot', async () => {
    await post([ev('spam', MAIL.anna)]); await abarbeiten();
    await post([ev('spam', MAIL.anna)]); await abarbeiten();
    const k = await kontakt('c-anna');
    expect(k.werbesperre).toBeTruthy();
    expect((await angebot()).versand!.brevo!.widerspruch?.art).toBe('spam');
    expect(await fuBb(ANG)).toHaveLength(0);
  });
  it('Art. 18: eingeschränkte Person → Stand am Beleg ja, KEIN Follow-up, keine Meldung', async () => {
    await post([ev('hard_bounce', MAIL.eva, { 'message-id': MID.eva })]); await abarbeiten();
    const a = (await crmLesen()).angebote!.find(x => x.id === 'ang-pruef-eva')!;
    expect(a.versand!.brevo!.kamNichtAn?.art).toBe('hard');
    expect(await fuBb('ang-pruef-eva')).toHaveLength(0);
    expect(gemeldet).toHaveLength(0);
  });
  it('keine Adresse, kein Name im Log', async () => {
    await post([ev('hard_bounce', MAIL.anna), ev('delivered', MAIL.bert, { 'message-id': MID.vtr })]); await abarbeiten();
    const alles = log.join('\n');
    for (const m of Object.values(MAIL)) expect(alles).not.toContain(m);
    expect(alles).not.toContain('Kundin');
  });
});

describe('ohne Kontakt', () => {
  it('Beleg-Mail an eine Adresse ohne Kontakt → am Beleg vermerkt, nicht in „ohne Kontakt“', async () => {
    await post([ev('delivered', MAIL.fremd)]); await abarbeiten();
    expect((await angebot()).versand!.brevo!.zugestelltAm).toBeTruthy();
    const u = await (await import('@/lib/brevo/unzugeordnet-server')).unzugeordnetLesen();
    expect(u.zeilen).toHaveLength(0);
  });
  it('kein Beleg und kein Kontakt → „ohne Kontakt“, nie verworfen', async () => {
    await post([ev('hard_bounce', MAIL.fremd, { 'message-id': '<irgendwas@example.invalid>' })]); await abarbeiten();
    const u = await (await import('@/lib/brevo/unzugeordnet-server')).unzugeordnetLesen();
    expect(u.zeilen).toHaveLength(1);
    expect(JSON.stringify(u)).not.toContain(MAIL.fremd);
  });
});

describe('Vertrag', () => {
  it('über unseren Tag (ohne passende message-id) zugeordnet; Hard-Bounce → Stand + ein Follow-up mit Anlass „vertrag“', async () => {
    await post([ev('hard_bounce', MAIL.bert, { 'message-id': undefined, tags: [`vertrag:${VTR}`] })]); await abarbeiten();
    await post([ev('hard_bounce', MAIL.bert, { 'message-id': MID.vtr })]); await abarbeiten();
    expect((await vertrag()).versand!.brevo!.kamNichtAn?.art).toBe('hard');
    const f = await fuBb(VTR);
    expect(f).toHaveLength(1);
    expect(f[0]).toMatchObject({ anlass: 'vertrag', zustaendig: 'kevin', bezug: { art: 'kontakt', id: 'c-bert' } });
    expect(f[0].text).toBe('Vertrag MI-V-2026-0001 kam nicht an — Adresse prüfen');
    expect(gemeldet.filter(m => m.titel === f[0].text)).toHaveLength(1);
  });
});

describe('Team-Sicht — „Sicht X bekommt nichts aus Y“', () => {
  it('ein Team-Konto der Gesellschaft kdv sieht das Follow-up zu einem ug-Beleg nicht; eins mit ug sieht es', async () => {
    await post([ev('hard_bounce', MAIL.anna)]); await abarbeiten();
    const { crmFuerTeam } = await import('@/lib/crm/team-sicht');
    const b = await crmLesen();
    const kartei = ((await db.loadJson<{ kontakte: import('@/lib/make-one/crm').Kontakt[] }>('kontakte'))?.kontakte ?? []);
    const fremd = crmFuerTeam(b, kartei, { gesellschaften: ['kdv'] }, 'mira');
    expect(JSON.stringify(fremd)).not.toContain('fu-bb-');
    expect(JSON.stringify(fremd)).not.toContain(ANG);
    const eigen = crmFuerTeam(b, kartei, { gesellschaften: ['ug'] }, 'malin');
    expect(eigen.followups.map(f => f.id)).toContain(`fu-bb-${ANG}`);
    // Belege selbst trägt die Team-Sicht nie (Angebote/Verträge laufen über ihre eigenen Wege).
    expect('angebote' in eigen).toBe(false);
  });
});
