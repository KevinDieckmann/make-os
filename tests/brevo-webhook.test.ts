// Brevo-Rückmeldungen (13.11.2026; Kevin: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand“) — Webhook `/api/brevo/rueckmeldung`:
// ohne Token aus (404), falsches Token 401, idempotent, Abmeldung/Spam → Werbesperre + Sperrliste, Art.-18-Kontakt nur die Sperre,
// unbekannte Adresse/Sammeladresse → nichts am Kontakt, Hard-Bounce → „Adresse prüfen“, Akte liest nur Kennungen — und nie eine Adresse in
// Antwort, Änderungsprotokoll oder Log. Kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-webhook-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-brevo-rueckmeldung', MAKE_OS_KEY: 'dienst-test-brevo-rueckmeldung', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

type H = (r: Request) => Promise<Response>;
let db: typeof import('@/lib/store/local-db');
let S: typeof import('@/lib/brevo/rueckmeldung-server');
let R: typeof import('@/lib/brevo/rueckmeldung');
let route: { POST: H };
let akte: { GET: H };

const TOKEN = 'rueckmeldung-pruef-token-'.padEnd(40, 'z');
const MAIL = { anna: 'anna.kundin@example.invalid', eva: 'eva.gesperrt@example.invalid', bert: 'bert.zweit@example.invalid', fremd: 'niemand@example.invalid', info: 'info@firma-beispiel.invalid' };
const ALLE_ADRESSEN = Object.values(MAIL);
let netzNr = 0;
const netz = () => `10.77.${Math.floor(++netzNr / 200)}.${netzNr % 200}`;
const post = (body: unknown, kopf: Record<string, string> = { authorization: `Bearer ${TOKEN}` }) =>
  route.POST(new Request('http://localhost/api/brevo/rueckmeldung', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': netz(), ...kopf }, body: typeof body === 'string' ? body : JSON.stringify(body) }));
// Ereigniszeit relativ zu jetzt: gesehene Ereignisse gelten nur `GESEHEN_TAGE` (30) lang — ein fester Zeitpunkt fällt irgendwann heraus.
const TS0 = Math.floor(Date.now() / 1000) - 86_400; // gestern, Abstände bis +7000 s bleiben in der Vergangenheit
const ev = (event: string, email: string, x: Record<string, unknown> = {}) => ({ event, email, 'message-id': '<m1@smtp-relay.example.invalid>', ts_event: TS0, ...x });
const kontakte = async () => ((await db.loadJson<{ kontakte: import('@/lib/make-one/crm').Kontakt[] }>('kontakte'))?.kontakte ?? []);
const kontakt = async (id: string) => (await kontakte()).find(k => k.id === id)!;
const abarbeiten = async () => { await S.rueckmeldungenAbarbeiten(); await S.rueckmeldungenAbarbeiten(); };
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, ...x });

const log: string[] = [];

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  S = await import('@/lib/brevo/rueckmeldung-server');
  R = await import('@/lib/brevo/rueckmeldung');
  route = await import('../app/api/brevo/rueckmeldung/route') as typeof route;
  akte = await import('../app/api/brevo/rueckmeldung/kontakt/route') as typeof akte;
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
  vi.stubEnv('BREVO_API_KEY', 'brevo-pruef-schluessel-'.padEnd(40, 'k'));
  vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN);
  vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  log.length = 0;
  for (const f of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, f).mockImplementation((...a: unknown[]) => { log.push(a.map(String).join(' ')); });
  await db.saveJson('konten', { konten: [konto('k1', 'kevin', 'inhaber', { haushalt: 'test-haus' }), konto('k5', 'fremd', 'mitglied', { haushalt: 'anderer-haus' })], einladungen: [] });
  await db.saveJson('crm', { ...(await import('@/lib/crm/speicher')).leererBestand(), firmen: [{ id: 'f-beispiel', name: 'Firma Beispiel', email: MAIL.info }] });
  await db.saveJson('kontakte', { kontakte: [
    { id: 'c-anna', vorname: 'Anna', nachname: 'Kundin', email: MAIL.anna, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01',
      einwilligungen: [{ kanal: 'newsletter', am: '2026-09-01', grundlage: 'einwilligung' }] },
    { id: 'c-eva', vorname: 'Eva', nachname: 'Gesperrt', email: MAIL.eva, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01',
      eingeschraenkt: { seit: '2026-09-01', grund: 'Antrag', von: 'kevin' } },
    { id: 'c-bert', vorname: 'Bert', nachname: 'Zweit', email: MAIL.bert, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
    { id: 'c-info', vorname: 'Info', nachname: 'Postfach', email: MAIL.info, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' },
  ] });
});
afterEach(() => { vi.restoreAllMocks(); });

describe('Zugang', () => {
  it('ohne Token (oder zu kurz) bzw. ohne Schlüssel: aus — 404, nichts angenommen', async () => {
    for (const t of ['', 'zu-kurz']) { vi.stubEnv('BREVO_WEBHOOK_TOKEN', t); expect((await post(ev('unsubscribed', MAIL.anna))).status).toBe(404); }
    vi.stubEnv('BREVO_WEBHOOK_TOKEN', TOKEN); vi.stubEnv('BREVO_API_KEY', '');
    expect((await post(ev('unsubscribed', MAIL.anna))).status).toBe(404);
    expect(await S.eingangAnzahl()).toBe(0);
  });

  it('fehlendes oder falsches Token → 401 leer, gezählt, nichts angenommen', async () => {
    for (const kopf of <Record<string, string>[]>[{}, { authorization: `Bearer ${TOKEN}-falsch` }, { authorization: TOKEN }, { authorization: `Basic ${TOKEN}` }, { 'x-make-brevo-token': 'falsch' }]) {
      const r = await post(ev('unsubscribed', MAIL.anna), kopf);
      expect(r.status).toBe(401);
      expect(await r.text()).toBe('');
    }
    expect(S.rmAufrufe().abgelehnt).toBe(5);
    expect(await S.eingangAnzahl()).toBe(0);
    expect((await kontakt('c-anna')).werbesperre).toBeUndefined();
  });

  it('eigener Kopf X-Make-Brevo-Token gilt wie Bearer; kaputter Körper 400, zu viele Ereignisse 413', async () => {
    expect((await post(ev('delivered', MAIL.anna), { 'x-make-brevo-token': TOKEN })).status).toBe(200);
    expect((await post('{kaputt')).status).toBe(400);
    expect((await post(Array.from({ length: R.EREIGNISSE_JE_AUFRUF + 1 }, (_, i) => ev('delivered', MAIL.anna, { ts_event: TS0 + i })))).status).toBe(413);
  });
});

describe('Wirkung', () => {
  it('Abmeldung → Werbesperre, Werbe-Einwilligung widerrufen, Sperrliste — Antwort leer', async () => {
    const r = await post(ev('unsubscribed', MAIL.anna));
    expect(r.status).toBe(200);
    expect(await r.text()).toBe('');
    await abarbeiten();
    const a = await kontakt('c-anna');
    expect(a.werbesperre?.grund).toMatch(/Brevo/);
    expect(a.einwilligungen?.[0]).toMatchObject({ widerrufenVon: 'brevo' });
    expect(a.aktivitaeten.at(-1)?.text).toMatch(/abgemeldet/);
    const { sperrlisteLaden } = await import('@/lib/crm/sperrliste');
    expect((await sperrlisteLaden()).length).toBeGreaterThan(0);
    expect(await S.eingangAnzahl()).toBe(0);
  });

  it('Spam-Beschwerde aus einer Kampagne (Marketing-Webhook, „unsubscribe“/„spam“) → Werbesperre', async () => {
    await post({ event: 'spam', email: MAIL.bert, camp_id: 42, campaign_name: 'Herbst', ts_event: TS0 + 100 });
    await abarbeiten();
    expect((await kontakt('c-bert')).werbesperre?.grund).toMatch(/Spam/);
  });

  it('idempotent: dasselbe Ereignis zweimal (auch im Bündel) → eine Zeile, Zähler einmal', async () => {
    const e = ev('unsubscribed', MAIL.anna);
    await post([e, e]); await abarbeiten();
    await post(e); await abarbeiten();
    const a = await kontakt('c-anna');
    expect(a.aktivitaeten.filter(x => /abgemeldet/.test(x.text ?? ''))).toHaveLength(1);
    expect((await S.rueckmeldungLage()).zaehler.abmeldung).toBe(1);
  });

  it('Art.-18-Kontakt: nur die Werbesperre — keine Zeile, keine Zähler, kein Rückläufer', async () => {
    await post([ev('delivered', MAIL.eva), ev('opened', MAIL.eva), ev('hard_bounce', MAIL.eva, { ts_event: TS0 + 200 }), ev('spam', MAIL.eva, { ts_event: TS0 + 300 })]);
    await abarbeiten();
    const e = await kontakt('c-eva');
    expect(e.werbesperre).toBeTruthy();
    expect(e.aktivitaeten).toHaveLength(0);
    expect(e.mailUnzustellbar).toBeUndefined();
    expect((await S.ladeRueckmeldungen()).kontakte['c-eva']).toBeUndefined();
  });

  it('unbekannte Adresse und Sammeladresse → kein Kontakt geändert, nur gezählt; Sammeladresse sperrt nur die Firma', async () => {
    const vorher = JSON.stringify(await kontakte());
    await post([ev('delivered', MAIL.fremd), ev('unsubscribed', MAIL.fremd, { ts_event: TS0 + 400 }), ev('unsubscribed', MAIL.info, { ts_event: TS0 + 500 })]);
    await abarbeiten();
    expect(JSON.stringify(await kontakte())).toBe(vorher);
    expect((await S.rueckmeldungLage()).ohneKontakt).toBe(3);
    const crm = await db.loadJson<{ firmen: { id: string; werbesperre?: unknown }[] }>('crm');
    expect(crm?.firmen.find(f => f.id === 'f-beispiel')?.werbesperre).toBeTruthy();
  });

  it('zugestellt/geöffnet/geklickt → Stufen an der Mail; Akte liest sie nur mit Kennung, ohne Adresse', async () => {
    await post([ev('delivered', MAIL.anna), ev('unique_opened', MAIL.anna, { ts_event: TS0 + 600 }), ev('click', MAIL.anna, { ts_event: TS0 + 700, link: 'https://example.invalid/x' }), ev('proxy_open', MAIL.anna, { ts_event: TS0 + 800 })]);
    await abarbeiten();
    const r = await akte.GET(new Request('http://localhost/api/brevo/rueckmeldung/kontakt?id=c-anna', { headers: { 'x-make-user': 'kevin' } }));
    expect(r.status).toBe(200);
    const text = await r.text();
    const j = JSON.parse(text) as { mails: { stufen: string[] }[] };
    expect(j.mails[0].stufen).toEqual(['zugestellt', 'geöffnet', 'geklickt']);
    for (const a of ALLE_ADRESSEN) expect(text).not.toContain(a);
    expect(text).not.toContain('example.invalid/x');
    // fremder Haushalt bekommt nichts
    expect((await akte.GET(new Request('http://localhost/api/brevo/rueckmeldung/kontakt?id=c-anna', { headers: { 'x-make-user': 'fremd' } }))).status).toBe(403);
  });

  it('Spur an der gesendeten Mail: Ereignisse landen an der Aktivität mit derselben message-id (idempotent), fremde Aktivitäten bleiben', async () => {
    const mid = '<m1@smtp-relay.example.invalid>';
    const k = await kontakt('c-anna');
    await db.saveJson('kontakte', { kontakte: (await kontakte()).map(x => x.id !== k.id ? x : { ...x, aktivitaeten: [
      { art: 'mail', am: '2026-11-01T10:00:00.000Z', text: 'Vorlage A', von: 'kevin', brevo: { messageId: mid, vorlageId: 7 } },
      { art: 'mail', am: '2026-11-02T10:00:00.000Z', text: 'Vorlage B', von: 'kevin', brevo: { messageId: '<anders@smtp-relay.example.invalid>', vorlageId: 8 } },
    ] }) });
    await post([ev('delivered', MAIL.anna), ev('unique_opened', MAIL.anna, { ts_event: TS0 + 600 })]);
    await abarbeiten();
    await post([ev('delivered', MAIL.anna)]);
    await abarbeiten();
    const akt = (await kontakt('c-anna')).aktivitaeten as unknown as { brevo?: { messageId: string; ereignisse?: { art: string }[] } }[];
    const a = akt.find(x => x.brevo?.messageId === mid)!;
    expect(a.brevo!.ereignisse!.map(e => e.art)).toEqual(['zugestellt', 'geoeffnet']);
    expect(akt.find(x => x.brevo?.messageId !== mid)!.brevo!.ereignisse).toBeUndefined();
  });

  it('Hard-Bounce → „Adresse prüfen“ (Kanal-Ampel gelb), wieder zugestellt hebt es auf; Soft-Bounce zählt nur', async () => {
    await post(ev('soft_bounce', MAIL.bert)); await abarbeiten();
    expect((await kontakt('c-bert')).mailUnzustellbar).toBeUndefined();
    await post(ev('hard_bounce', MAIL.bert, { ts_event: TS0 + 1000 })); await abarbeiten();
    const b = await kontakt('c-bert');
    expect(b.mailUnzustellbar?.[0]?.adresse).toBe(MAIL.bert);
    expect(b.aktivitaeten.at(-1)?.text).toMatch(/Adresse prüfen/);
    expect(b.aktivitaeten.at(-1)?.text).not.toContain(MAIL.bert);
    const { kanalStatus } = await import('@/lib/crm/recht');
    const mail = kanalStatus(b, 'mail');
    if (mail.farbe !== 'rot') { expect(mail.farbe).toBe('gelb'); expect(mail.grund).toMatch(/unzustellbar/); }
    await post(ev('delivered', MAIL.bert, { 'message-id': '<m2@smtp-relay.example.invalid>', ts_event: TS0 + 2000 })); await abarbeiten();
    expect((await kontakt('c-bert')).mailUnzustellbar ?? []).toHaveLength(0);
  });

  it('Rückläufer der Bestätigungsmail (14.11.): Hard-Bounce mit derselben message-id → Anmeldung „Mail kam nicht an“ + Tag, auch ohne Kontakt; idempotent; Protokoll ohne Adresse', async () => {
    const { ANMELDUNGEN } = await import('@/lib/newsletter/regeln');
    const a = (id: string, email: string, mid: string, x: Record<string, unknown> = {}) => ({ id, email, angemeldet: '2026-11-05T09:00:00.000Z',
      gueltigBis: '2026-11-30T09:00:00.000Z', wortlaut: 'Ja, bitte.', fassung: 'newsletter-einwilligung-1', mailBrevo: { messageId: mid, vorlageId: 3 }, ...x });
    await db.saveJson(ANMELDUNGEN, { anmeldungen: [
      a('na-1', MAIL.fremd, '<m1@smtp-relay.example.invalid>'),
      a('na-2', MAIL.anna, '<m9@smtp-relay.example.invalid>'),                                              // andere Mail
      a('na-3', MAIL.bert, '<m1@smtp-relay.example.invalid>', { bestaetigt: '2026-11-05T10:00:00.000Z' }), // bestätigt → bleibt
    ] });
    const vorher = (await db.loadJson<{ anmeldungen: Record<string, unknown>[] }>(ANMELDUNGEN))!.anmeldungen;
    await post([ev('hard_bounce', MAIL.fremd), ev('hard_bounce', MAIL.anna, { ts_event: TS0 + 50 }), ev('hard_bounce', MAIL.bert, { ts_event: TS0 + 60 })]);
    await abarbeiten();
    const nach = (await db.loadJson<{ anmeldungen: { id: string; mailZurueck?: { art: string; am: string } }[] }>(ANMELDUNGEN))!.anmeldungen;
    const tag = Object.values((await db.loadJson<{ gesehen: Record<string, string> }>('brevo-rueckmeldungen'))!.gesehen)[0];
    expect(nach[0].mailZurueck).toEqual({ art: 'hart', am: tag });
    expect(nach[1]).toEqual(vorher[1]);
    expect(nach[2]).toEqual(vorher[2]);
    // dasselbe Ereignis noch einmal: nichts mehr geändert
    const einmal = JSON.stringify(await db.loadJson(ANMELDUNGEN));
    await post(ev('hard_bounce', MAIL.fremd)); await abarbeiten();
    expect(JSON.stringify(await db.loadJson(ANMELDUNGEN))).toBe(einmal);
    const protokolle = readdirSync(ordner).filter(f => f.startsWith('aenderungsprotokoll--')).map(f => f.replace(/\.json$/, ''));
    const texte = await Promise.all(protokolle.map(async p => JSON.stringify(await db.loadJson(p))));
    expect(texte.join('').match(/mailZurueck/g)?.length).toBe(1);
    for (const t of texte) for (const ad of ALLE_ADRESSEN) expect(t).not.toContain(ad);
    // Liste im Haushalt zeigt den Rückläufer
    const intern = await import('../app/api/newsletter/intern/route') as unknown as { GET: H };
    const r = await intern.GET(new Request('http://localhost/api/newsletter/intern', { headers: { 'x-make-user': 'kevin' } }));
    expect(r.status).toBe(200);
    const text = await r.text();
    const j = JSON.parse(text) as { liste: { id: string; stand?: string; mailZurueck?: { art: string } }[] };
    const z = j.liste.find(x => x.id === 'na-1')!;
    expect(z.mailZurueck?.art).toBe('hart');
    expect(z.stand).toBe('mail-zurueck');
    expect(j.liste.find(x => x.id === 'na-3')!.mailZurueck).toBeUndefined();
    for (const ad of ALLE_ADRESSEN) expect(text).not.toContain(ad);
  });

  it('Kampagnen-Motor (14.11.): Brevo-Hard-Bounce am Kontakt zählt wie „ungültig“ — Senden gesperrt; wieder zugestellt → frei', async () => {
    const M = await import('@/lib/crm/kampagnen-motor');
    const { FUND_SCHRITT } = await import('@/lib/crm/kampagnen-post');
    await post(ev('hard_bounce', MAIL.bert, { ts_event: TS0 + 6000 })); await abarbeiten();
    const ziel = { art: 'person', id: 'c-bert' } as const;
    const x = { schrittId: FUND_SCHRITT, ziel, an: { email: MAIL.bert } } as unknown as Parameters<typeof M.sendeSperre>[0];
    const k = { id: 'kp-1', status: 'aktiv' } as unknown as Parameters<typeof M.sendeSperre>[1];
    const lage = { ziel, name: 'B', email: MAIL.bert, fremddaten: false, ampel: () => ({ farbe: 'gruen', grund: '' }) } as unknown as Parameters<typeof M.sendeSperre>[2];
    const mit = M.ungueltigMitRuecklaeufern([], await kontakte());
    expect(M.sendeSperre(x, k, lage, null, mit)?.text).toBe('Die Adresse ist als unzustellbar vermerkt.');
    // gespeicherte eigene Fingerabdrücke bleiben drin
    expect(M.ungueltigMitRuecklaeufern(['eigener-fingerabdruck'], []).has('eigener-fingerabdruck')).toBe(true);
    await post(ev('delivered', MAIL.bert, { 'message-id': '<m3@smtp-relay.example.invalid>', ts_event: TS0 + 7000 })); await abarbeiten();
    expect(M.sendeSperre(x, k, lage, null, M.ungueltigMitRuecklaeufern([], await kontakte()))).toBeNull();
  });
});

describe('Datenschutz', () => {
  it('keine Adresse im Änderungsprotokoll, im Zähler-Bestand oder im Log', async () => {
    await post([ev('delivered', MAIL.anna), ev('hard_bounce', MAIL.bert, { ts_event: TS0 + 3000 }), ev('unsubscribed', MAIL.anna, { ts_event: TS0 + 3100 }), ev('spam', MAIL.fremd), ev('spam', MAIL.eva)]);
    await post(ev('delivered', MAIL.anna), { authorization: 'Bearer falsch' });
    await abarbeiten();
    const protokolle = readdirSync(ordner).filter(f => f.startsWith('aenderungsprotokoll--')).map(f => f.replace(/\.json$/, ''));
    expect(protokolle.length).toBeGreaterThan(0);
    for (const p of protokolle) {
      const t = JSON.stringify(await db.loadJson(p));
      for (const a of ALLE_ADRESSEN) expect(t).not.toContain(a);
    }
    const stand = JSON.stringify(await db.loadJson('brevo-rueckmeldungen'));
    for (const a of ALLE_ADRESSEN) expect(stand).not.toContain(a);
    const l = log.join('\n');
    for (const a of ALLE_ADRESSEN) expect(l).not.toContain(a);
  });

  it('Art. 17: Eintrag der Person im Zähler-Bestand und wartende Ereignisse fallen weg', async () => {
    await post([ev('delivered', MAIL.anna), ev('opened', MAIL.anna, { ts_event: TS0 + 4000 })]); await abarbeiten();
    await S.einreihen(R.ereignisseAus([ev('click', MAIL.anna, { ts_event: TS0 + 5000 })], Date.now()).ereignisse);
    const { WEITERE_SPEICHER } = await import('@/lib/crm/person-weitere');
    const { merkmaleVon } = await import('@/lib/crm/person-weitere');
    const m = merkmaleVon('c-anna', await kontakt('c-anna'));
    for (const name of ['brevo-rueckmeldungen', 'brevo-rueckmeldung-eingang']) {
      const sp = WEITERE_SPEICHER.find(x => x.muster.test(name))!;
      expect(sp).toBeTruthy();
      const cur = (await db.loadJson(name)) as Record<string, unknown>;
      const { neu, n } = sp.wirkung(cur, m);
      expect(n).toBeGreaterThan(0);
      expect(JSON.stringify(neu)).not.toContain(MAIL.anna);
      if (name === 'brevo-rueckmeldungen') expect((neu as { kontakte: Record<string, unknown> }).kontakte['c-anna']).toBeUndefined();
    }
  });
});
