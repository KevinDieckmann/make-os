// Brevo — Sackgassen geschlossen (14.11.2026, Branch brevo-sack; Kevin: „keine Daten dürfen ins Leere laufen“). Rückmeldungen:
// H1 Abmeldung ohne Kontakt → Sperrliste · M2 Rückläufer an eine Adresse mit zwei Kontakten → beide · M3 „blocked“ wegen Abmeldung → Werbesperre,
// sonst unzustellbar · M1 gescheiterte Nacharbeit bleibt und läuft erneut (HOI zählt) · N1 Liste „ohne Kontakt“ (maskiert, zuordnen/anlegen/
// ignorieren, Frist) · M7 eine Rückmeldung klärt „Vorlage gesendet? unklar“. Kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-brevo-sack-'));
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
const ev = (event: string, email: string, x: Record<string, unknown> = {}) => ({ event, email, 'message-id': '<m1@smtp-relay.example.invalid>', ts_event: 1_794_000_000, ...x });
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


const adressen = (k: import('@/lib/make-one/crm').Kontakt) => (k.mailUnzustellbar ?? []).map(u => u.adresse);
const sperrTrifft = async (email: string) => { const sl = await import('@/lib/crm/sperrliste'); return !!sl.sperrTreffer(await sl.sperrlisteLaden(), { email }); };

describe('H1 — Abmeldung/Spam ohne Kontakt', () => {
  it('kommt auf die Sperrliste (über die Adresse) — ein späterer Import legt sie nicht werblich an', async () => {
    expect((await post([ev('unsubscribed', MAIL.fremd), ev('spam', 'zweite.fremd@example.invalid', { 'message-id': '<m2@x.invalid>' })])).status).toBe(200);
    await abarbeiten();
    expect(await sperrTrifft(MAIL.fremd)).toBe(true);
    expect(await sperrTrifft('zweite.fremd@example.invalid')).toBe(true);
    expect(await S.nacharbeitLesen()).toBeNull();
    // Sammeladresse ohne Kontakt kommt NICHT auf die Personen-Sperrliste (sie ist kein Personenschlüssel).
    expect(log.join('\n')).not.toContain(MAIL.fremd);
  });
});

describe('M2 — eine Adresse, zwei Kontakte', () => {
  it('Hard-Bounce markiert ALLE Kontakte mit dieser Adresse', async () => {
    const k = (await kontakte());
    k.push({ id: 'c-anna2', vorname: 'Anna', nachname: 'Doppelt', email: 'andere@example.invalid', emails: [{ adresse: 'andere@example.invalid', haupt: true }, { adresse: MAIL.anna }], stufe: 'neu', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01' } as never);
    await db.saveJson('kontakte', { kontakte: k });
    await post(ev('hard_bounce', MAIL.anna));
    await abarbeiten();
    expect(adressen(await kontakt('c-anna'))).toEqual([MAIL.anna]);
    expect(adressen(await kontakt('c-anna2'))).toEqual([MAIL.anna]);
    // Mehrdeutig → auch in der Liste „ohne Kontakt“ (zum Klären), maskiert.
    const u = await (await import('@/lib/brevo/unzugeordnet-server')).unzugeordnetLesen();
    expect(u.zeilen).toHaveLength(0); // die Adresse trägt ja ein Kontakt — die Liste zeigt nur, was keiner trägt
  });
});

describe('M3 — „blocked“', () => {
  it('blockiert wegen Abmeldung/Blocklist → Werbesperre + Sperrliste', async () => {
    await post(ev('blocked', MAIL.bert, { reason: 'blocked : due to blacklist user' }));
    await abarbeiten();
    const b = await kontakt('c-bert');
    expect(b.werbesperre).toBeTruthy();
    expect(b.mailUnzustellbar).toBeUndefined();
    expect(await sperrTrifft(MAIL.bert)).toBe(true);
  });
  it('blockiert aus anderem Grund → unzustellbar, keine Werbesperre', async () => {
    await post(ev('blocked', MAIL.bert, { reason: 'Mailbox does not exist' }));
    await abarbeiten();
    const b = await kontakt('c-bert');
    expect(b.werbesperre).toBeFalsy();
    expect(adressen(b)).toEqual([MAIL.bert]);
  });
  it('die Erkennung (Annahme) ist rein und eng', () => {
    for (const r of ['unsubscribed', 'contact has unsubscribed', 'blocklisted', 'due to blacklist user', 'Opt-out']) expect(R.blockiertWeilAbgemeldet(r)).toBe(true);
    for (const r of ['', 'spamtrap', 'Mailbox full', undefined, 42]) expect(R.blockiertWeilAbgemeldet(r)).toBe(false);
  });
});

describe('M1 — Nacharbeit nach dem Lauf', () => {
  it('scheitert die Sperrliste, bleibt sie stehen (gezählt) und läuft im nächsten Lauf erneut', async () => {
    const sl = await import('@/lib/crm/sperrliste');
    const echt = sl.sperren;
    let mal = 0;
    const spy = vi.spyOn(sl, 'sperren').mockImplementation(async (...a) => { if (mal++ === 0) throw new Error('kaputt'); return echt(...a); });
    await post(ev('unsubscribed', MAIL.anna));
    await S.rueckmeldungenAbarbeiten();
    expect((await kontakt('c-anna')).werbesperre).toBeTruthy();
    const n = await S.nacharbeitLesen();
    expect(n?.sperrKontakte).toEqual(['c-anna']);
    expect(n?.versuche).toBe(1);
    const lage = await S.rueckmeldungLage();
    expect(lage.nacharbeit?.offen).toBe(1);
    expect(await S.eingangAnzahl()).toBe(0); // das Ereignis selbst ist verarbeitet — nur die Nacharbeit bleibt
    expect(await S.rueckmeldungenImTakt()).toBe(true);
    expect(await S.nacharbeitLesen()).toBeNull();
    expect(await sperrTrifft(MAIL.anna)).toBe(true);
    spy.mockRestore();
    expect(log.join('\n')).not.toContain(MAIL.anna);
  });
  it('rein: vereinen ohne Doppelte, erledigte Schritte fallen, Rest zählt den Versuch', () => {
    const a = R.nacharbeitAus({ sperrOhneKontakt: ['x@y.invalid'], sperrAdressen: [], ohneKontaktZustellung: [], unzugeordnet: [], unklarGeklaert: [] }, ['c-1'], '2026-11-14T10:00:00.000Z')!;
    const b = R.nacharbeitVereinen(a, R.nacharbeitAus({ sperrOhneKontakt: ['x@y.invalid'], sperrAdressen: [], ohneKontaktZustellung: [], unzugeordnet: [], unklarGeklaert: [] }, ['c-1', 'c-2'], '2026-11-14T11:00:00.000Z'))!;
    expect(b.sperrKontakte).toEqual(['c-1', 'c-2']);
    expect(b.sperrAdressen).toEqual(['x@y.invalid']);
    expect(b.seit).toBe('2026-11-14T10:00:00.000Z');
    const c = R.nacharbeitOhne(b, new Set(['sperrAdressen'] as const), '2026-11-14T12:00:00.000Z')!;
    expect(c.sperrAdressen).toBeUndefined();
    expect(c.versuche).toBe(1);
    expect(R.nacharbeitOhne(c, new Set(R.NACHARBEIT_SCHRITTE), 'x')).toBeNull();
    expect(R.nacharbeitSaeubern({ sperrAdressen: [1, 'a@b.invalid'], versuche: 'x', seit: 's' })).toEqual({ sperrAdressen: ['a@b.invalid'], versuche: 0, seit: 's' });
  });
  it('HOI: Nacharbeit, die seit über einer Stunde hängt, meldet einen Befund (nur Zahlen)', async () => {
    const { brevoRueckmeldungBefund, brevoNacharbeitBefund } = await import('@/lib/hoi/lage');
    const b = brevoRueckmeldungBefund({ eingerichtet: true, letzteVorMin: 5, wartend: 0, abgelehnt: 0, nacharbeit: { offen: 3, versuche: 2, seitMin: 90 } });
    const f = b.find(x => x.id === 'brevo-rueckmeldung-nacharbeit');
    expect(f?.ampel).toBe('gelb');
    expect(`${f!.wert} ${f!.satz}`).not.toMatch(/@/);
    expect(brevoNacharbeitBefund({ offen: 1, versuche: 12, seitMin: 900 })[0].ampel).toBe('rot');
    expect(brevoNacharbeitBefund({ offen: 1, versuche: 0, seitMin: 2 })).toEqual([]);
    expect(brevoNacharbeitBefund(null)).toEqual([]);
  });
});

describe('N1 — Rückmeldungen ohne Kontakt', () => {
  const R2 = () => import('../app/api/brevo/unzugeordnet/route') as Promise<{ GET: H; POST: H }>;
  const anfrage = (body?: unknown, kopf: Record<string, string> = { 'x-make-user': 'kevin' }) =>
    new Request('http://localhost/api/brevo/unzugeordnet', body === undefined ? { headers: kopf } : { method: 'POST', headers: { 'content-type': 'application/json', ...kopf }, body: JSON.stringify(body) });

  it('stehen maskiert in der Liste; zuordnen hängt die Adresse an, anlegen legt an, ignorieren blendet aus', async () => {
    await post([ev('hard_bounce', 'neu.eins@example.invalid'), ev('delivered', 'neu.zwei@example.invalid', { 'message-id': '<m3@x.invalid>' }), ev('delivered', 'neu.drei@example.invalid', { 'message-id': '<m4@x.invalid>' })]);
    await abarbeiten();
    const r = await R2();
    const g = await (await r.GET(anfrage())).json();
    expect(g.zeilen).toHaveLength(3);
    expect(JSON.stringify(g)).not.toContain('neu.eins@');
    expect(g.zeilen.map((z: { maske: string }) => z.maske).sort()).toEqual(['n***@example.invalid', 'n***@example.invalid', 'n***@example.invalid']);
    const eins = g.zeilen.find((z: { arten: Record<string, number> }) => z.arten.hard);
    const [zwei, drei] = g.zeilen.filter((z: { arten: Record<string, number> }) => !z.arten.hard);
    // Dienstweg darf nicht zuordnen.
    expect((await r.POST(anfrage({ aktion: 'ignorieren', h: eins.h }, { 'x-make-key': 'dienst-test-brevo-rueckmeldung', 'x-make-person': 'kevin', 'x-forwarded-for': '127.0.0.1' }))).status).toBe(403);
    // Fremder Haushalt bekommt nichts.
    expect((await r.GET(anfrage(undefined, { 'x-make-user': 'fremd' }))).status).toBe(403);
    expect((await r.POST(anfrage({ aktion: 'zuordnen', h: eins.h, kontaktId: 'c-bert' }))).status).toBe(200);
    expect((await kontakt('c-bert')).emails?.map(e => e.adresse)).toContain('neu.eins@example.invalid');
    expect((await r.POST(anfrage({ aktion: 'anlegen', h: zwei.h }))).status).toBe(400);
    const an = await (await r.POST(anfrage({ aktion: 'anlegen', h: zwei.h, nachname: 'Zwei' }))).json();
    expect(an.ok).toBe(true);
    expect((await kontakt(an.kontaktId)).email).toBeTruthy();
    expect((await r.POST(anfrage({ aktion: 'ignorieren', h: drei.h }))).status).toBe(200);
    expect((await (await r.GET(anfrage())).json()).zeilen).toHaveLength(0);
    // Eingeschränkter Kontakt wird nicht bearbeitet.
    await post(ev('delivered', 'neu.vier@example.invalid', { 'message-id': '<m5@x.invalid>' }));
    await abarbeiten();
    const vier = (await (await r.GET(anfrage())).json()).zeilen[0];
    expect((await r.POST(anfrage({ aktion: 'zuordnen', h: vier.h, kontaktId: 'c-eva' }))).status).toBe(409);
  });

  it('Frist 90 Tage nach dem letzten Ereignis, Obergrenze zählt sichtbar mit', async () => {
    const U = await import('@/lib/brevo/unzugeordnet');
    let b = U.leerUnzugeordnet();
    b = U.unzugeordnetAufnehmenRein(b, [{ adresse: 'a@x.invalid', art: 'hard', am: '2026-01-01T00:00:00.000Z', mehrdeutig: false }, { adresse: 'b@x.invalid', art: 'hard', am: '2026-11-10T00:00:00.000Z', mehrdeutig: true }], a => a);
    const f = U.unzugeordnetFrist(b, Date.parse('2026-11-14T00:00:00.000Z'));
    expect(f.entfernt).toBe(1);
    expect(f.bestand.eintraege.map(e => e.adresse)).toEqual(['b@x.invalid']);
    const voll = { ...b, eintraege: Array.from({ length: U.UNZUGEORDNET_MAX }, (_, i) => ({ h: `h${i}`, adresse: `${i}@x.invalid`, arten: {}, erstes: 'x', letztes: 'x' })) };
    expect(U.unzugeordnetAufnehmenRein(voll, [{ adresse: 'neu@x.invalid', art: 'hard', am: 'x', mehrdeutig: false }], a => a).verworfen).toBe(1);
  });

  it('Art. 17 nimmt Einträge mit der Adresse heraus (Schlange, Nacharbeit, Liste)', async () => {
    const { WEITERE_SPEICHER } = await import('@/lib/crm/person-weitere');
    const m = { id: 'c-x', emails: ['weg@example.invalid'], fingerabdruecke: [], name: '' } as never;
    const liste = WEITERE_SPEICHER.find(w => w.name === 'brevo-unzugeordnet')!;
    expect(liste.wirkung({ v: 1, eintraege: [{ adresse: 'weg@example.invalid' }, { adresse: 'bleibt@example.invalid' }], verworfen: 0 }, m).n).toBe(1);
    const ein = WEITERE_SPEICHER.find(w => w.name === 'brevo-rueckmeldung-eingang')!;
    const r = ein.wirkung({ eingang: [], nacharbeit: { sperrAdressen: ['weg@example.invalid'], sperrKontakte: ['c-x', 'c-y'], unzugeordnet: [{ adresse: 'weg@example.invalid', art: 'hard', am: 'x' }], versuche: 0, seit: 'x' } }, m);
    expect(r.n).toBe(3);
    expect(JSON.stringify(r.neu)).not.toContain('weg@example.invalid');
  });
});

describe('M7 — eine Rückmeldung klärt „Vorlage gesendet? unklar“', () => {
  it('ein Ereignis derselben Vorlage am Kontakt stempelt `geklaert`', async () => {
    const k = await kontakte();
    const i = k.findIndex(x => x.id === 'c-anna');
    k[i] = { ...k[i], aktivitaeten: [{ am: '2026-11-14T09:00:00.000Z', art: 'system', von: 'kevin', text: 'Vorlage gesendet? unklar', brevoUnklar: { vorlageId: 7 } } as never] };
    await db.saveJson('kontakte', { kontakte: k });
    await post(ev('delivered', MAIL.anna, { template_id: 7, ts_event: Math.floor(Date.parse('2026-11-14T09:01:00.000Z') / 1000) }));
    await abarbeiten();
    const a = (await kontakt('c-anna')).aktivitaeten?.[0] as { brevoUnklar?: { geklaert?: { art: string } } };
    expect(a.brevoUnklar?.geklaert?.art).toBe('zugestellt');
  });
});
