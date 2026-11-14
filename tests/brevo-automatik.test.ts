// Brevo-Automatik (13.11. spät, Paket 2): nur Mails, die der Empfänger SELBST auslöst, gehen automatisch über Brevo raus —
// Double-Opt-in (EINW-01) nach dem Newsletter-Formular, Termin-Bestätigung (TERMIN-01) nach der Freigabe einer Buchung. Alle Prüfungen wie beim
// Senden per Klick; ohne Schalter bit-gleich wie vorher (DOI über das Postfach, keine Termin-Mail); jede Ablehnung → bisheriger Weg.
// Spur `Aktivitaet.brevo.messageId` bzw. `NewsletterAnmeldung.mailBrevo`, nie der Text. Nachgebautes Brevo, kein Netz, erfundene Daten.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FAKE_SCHLUESSEL } from './fixtures/brevo-fake';
import type { BrevoVorlage } from '@/lib/brevo/vorlagen';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-brevo-automatik-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-brevo-automatik';
process.env.MAKE_OS_KEY = 'dienst-test-brevo-automatik';

// Bisheriger Weg der Bestätigungsmail (Postfach) — hier nur mitgezählt.
const postfach = vi.hoisted(() => ({ gesendet: [] as { an: string; betreff?: string }[] }));
vi.mock('@/lib/inbox/senden-server', () => ({
  inboxSenden: async (_p: string, b: { an?: { email: string }[]; neu?: { betreff?: string } }) => {
    postfach.gesendet.push({ an: b.an?.[0]?.email ?? '', betreff: b.neu?.betreff });
    return { status: 200, body: { ok: true } };
  },
}));
// Buchungsbestand: nur „bestätigt“/„angefragt“ mit erfundener Seite — der Freigabe-Ablauf selbst steht in tests/kalender-buchung*.test.ts.
const buchung = vi.hoisted(() => ({ status: 'bestaetigt' as string, email: 'gast-01@example.invalid' }));
vi.mock('@/lib/kalender/buchung-speicher', async () => ({
  ...(await vi.importActual<typeof import('@/lib/kalender/buchung-speicher')>('@/lib/kalender/buchung-speicher')),
  ladeBuchungBestand: async () => ({
    seiten: [{ id: 's-probe', titel: 'Erstgespräch Probe', person: 'pia', ort: 'Online' }],
    buchungen: [{ id: 'bu-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d', seiteId: 's-probe', status: buchung.status, email: buchung.email, name: 'Gerd Gast', start: '2026-11-20T10:30:00' }],
  }),
}));

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let A: typeof import('@/lib/brevo/automatik');
let V: typeof import('@/lib/newsletter/versand');
let SP: typeof import('@/lib/newsletter/speicher');
let B: typeof import('@/lib/kalender/buchung-ablauf');

const BUCHUNG = 'bu-0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d';
const vorlage = (id: number, name: string, platzhalter: string[], aktiv = true): BrevoVorlage =>
  ({ id, name, kuerzel: name.split(' ')[0], gruppe: name.split('-')[0], betreff: `Betreff ${id}`, aktiv, platzhalter, geaendertAm: '2026-11-01T10:00:00Z' });
let vorlagen: BrevoVorlage[] = [];
let sendeAntwort: () => Response;
let gesendet: Record<string, unknown>[] = [];
function fakeFetch(u: string | URL, init?: RequestInit): Promise<Response> {
  const pfad = new URL(String(u)).pathname.replace(/^\/v3/, '');
  if (pfad === '/smtp/email' && init?.method === 'POST') { gesendet.push(JSON.parse(String(init.body)) as Record<string, unknown>); return Promise.resolve(sendeAntwort()); }
  return Promise.resolve(new Response('{}', { status: 404 }));
}
const person = (id: string, o: Record<string, unknown> = {}) => ({ id, vorname: 'Vera', nachname: 'Probe', email: `${id}@example.invalid`, stufe: 'neu', kreis: 'B', aktivitaeten: [], einwilligungen: [], ...o });
const kontakte = async () => ((await db.loadJson<{ kontakte: Record<string, any>[] }>('kontakte'))?.kontakte ?? []); // eslint-disable-line @typescript-eslint/no-explicit-any
const bereit = { marke: 'Probe-Marke', verantwortlich: 'Probe GmbH, Musterweg 1', datenschutzLink: 'https://probe.example/datenschutz', website: 'https://probe.example', absender: { person: 'pia', postfach: 'pf-probe' } } as unknown as import('@/lib/newsletter/server').Bereit;
const TOKEN = 'A'.repeat(43);

async function anmeldung(email = 'leserin-01@example.invalid'): Promise<string> {
  const id = 'nl-11111111-2222-4333-8444-555555555555';
  await db.saveJson('newsletter-anmeldungen', { anmeldungen: [{ id, email, vorname: 'Lea', tokenHash: SP.tokenHash(TOKEN), angemeldet: '2026-11-13T20:00:00Z', wortlaut: 'Probe-Wortlaut', fassung: 'newsletter-einwilligung-1' }] });
  return id;
}
const anmeldungLesen = async () => (await SP.ladeAnmeldungen()).anmeldungen[0];

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  A = await import('@/lib/brevo/automatik');
  V = await import('@/lib/newsletter/versand');
  SP = await import('@/lib/newsletter/speicher');
  B = await import('@/lib/kalender/buchung-ablauf');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  postfach.gesendet = []; gesendet = [];
  buchung.status = 'bestaetigt'; buchung.email = 'gast-01@example.invalid';
  sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611130002.def@smtp-relay.example>' }), { status: 201 });
  vorlagen = [
    vorlage(21, 'EINW-01 Bitte bestätigen', ['params.link', 'params.vorname', 'params.marke']),
    vorlage(22, 'TERMIN-01 Termin steht', ['params.meeting_name', 'params.datum', 'params.uhrzeit', 'params.vorname']),
  ];
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('BREVO_AUTOMATIK', '1');
  vi.stubEnv('BREVO_VORLAGE_DOI', '');
  vi.stubEnv('BREVO_VORLAGE_TERMIN', '');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(fakeFetch as typeof fetch);
  await db.saveJson('brevo-vorlagen', { vorlagen, abgeholtAm: '2026-11-13T19:00:00Z', vollstaendig: true });
  await db.saveJson('kontakte', { kontakte: [
    person('c-gast-01', { email: 'gast-01@example.invalid', stufe: 'termin', wiedervorlage: '2026-12-01', letzterKontakt: '2026-11-01' }),
    person('c-art18-01', { email: 'art18@example.invalid', eingeschraenkt: { seit: '2026-10-01', grund: 'Antrag', von: 'pia' } }),
    person('c-sperre-01', { email: 'sperre@example.invalid', werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
    person('c-kalt-01', { email: 'kalt@example.invalid', kreis: undefined }),
  ] });
});

describe('Reine Regeln', () => {
  it('Schalter: nur mit BREVO_AUTOMATIK + BREVO_SCHREIBEN + Schlüssel', () => {
    expect(A.automatikAn({ BREVO_AUTOMATIK: '1', BREVO_SCHREIBEN: '1', BREVO_API_KEY: FAKE_SCHLUESSEL })).toBe(true);
    expect(A.automatikAn({ BREVO_SCHREIBEN: '1', BREVO_API_KEY: FAKE_SCHLUESSEL })).toBe(false);
    expect(A.automatikAn({ BREVO_AUTOMATIK: '1', BREVO_API_KEY: FAKE_SCHLUESSEL })).toBe(false);
    expect(A.automatikAn({ BREVO_AUTOMATIK: '1', BREVO_SCHREIBEN: '1' })).toBe(false);
  });
  it('Kürzel je Zweck: Vorgabe, Umgebung nur in gültiger Form', () => {
    expect(A.automatikKuerzel('doi', {})).toBe('EINW-01');
    expect(A.automatikKuerzel('termin', { BREVO_VORLAGE_TERMIN: 'termin-02' })).toBe('TERMIN-02');
    expect(A.automatikKuerzel('termin', { BREVO_VORLAGE_TERMIN: 'kein kürzel' })).toBe('TERMIN-01');
  });
  it('Vorlage taugt nur aktiv, eindeutig, ohne „Anwalt“, mit Pflicht-Platzhalter', () => {
    const ok = vorlage(1, 'EINW-01 Probe', ['params.link']);
    expect(A.automatikVorlage([ok], 'doi', {})).toMatchObject({ ok: true });
    expect(A.automatikVorlage([], 'doi', {})).toEqual({ ok: false, grund: 'vorlage-fehlt' });
    expect(A.automatikVorlage([ok, vorlage(2, 'EINW-01 Doppelt', ['params.link'])], 'doi', {})).toEqual({ ok: false, grund: 'vorlage-fehlt' });
    expect(A.automatikVorlage([vorlage(1, 'EINW-01 Probe', ['params.link'], false)], 'doi', {})).toEqual({ ok: false, grund: 'vorlage-inaktiv' });
    expect(A.automatikVorlage([vorlage(1, 'EINW-01 Anwalt prüfen', ['params.link'])], 'doi', {})).toEqual({ ok: false, grund: 'vorlage-anwalt' });
    expect(A.automatikVorlage([vorlage(1, 'EINW-01 Probe', ['params.vorname'])], 'doi', {})).toEqual({ ok: false, grund: 'platzhalter-fehlt' });
    expect(A.automatikVorlage([vorlage(3, 'TERMIN-01 Probe', [])], 'termin', {})).toMatchObject({ ok: true });
  });
  it('params: nur Platzhalter der Vorlage, ohne Steuerzeichen, über der Grenze weg', () => {
    const v = vorlage(1, 'EINW-01 Probe', ['params.link', 'params.vorname']);
    expect(A.automatikParams(v, { link: 'https://x.example/#t=1', vorname: 'Lea\u0007', fremd: 'nein' })).toEqual({ link: 'https://x.example/#t=1', vorname: 'Lea' });
    expect(A.automatikParams(v, { link: 'x'.repeat(5000) })).toEqual({});
  });
});

describe('Double-Opt-in (EINW-01)', () => {
  it('Automatik aus → bit-gleich wie vorher: Postfach, kein Brevo-Aufruf, keine Spur', async () => {
    vi.stubEnv('BREVO_AUTOMATIK', '');
    const id = await anmeldung();
    expect(await V.bestaetigungsmailSenden(id, TOKEN, bereit)).toMatchObject({ ok: true });
    expect(postfach.gesendet).toHaveLength(1);
    expect(gesendet).toHaveLength(0);
    const a = await anmeldungLesen();
    expect(a.mailGesendet).toBeTruthy();
    expect(a.mailBrevo).toBeUndefined();
  });
  it('Automatik an → über Brevo mit Link; messageId an der Anmeldung, kein Postfach', async () => {
    const id = await anmeldung();
    expect(await V.bestaetigungsmailSenden(id, TOKEN, bereit)).toEqual({ ok: true, ueber: 'Brevo' });
    expect(postfach.gesendet).toHaveLength(0);
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]).toMatchObject({ templateId: 21, to: [{ email: 'leserin-01@example.invalid', name: 'Lea' }], params: { link: `https://probe.example/newsletter#t=${TOKEN}`, vorname: 'Lea', marke: 'Probe-Marke' } });
    const a = await anmeldungLesen();
    expect(a.mailBrevo).toEqual({ messageId: '<202611130002.def@smtp-relay.example>', vorlageId: 21 });
    expect(a.mailGesendet).toBeTruthy();
    expect(JSON.stringify(a)).not.toContain('Betreff');
  });
  it.each([
    ['Vorlage inaktiv', () => { vorlagen[0] = { ...vorlagen[0], aktiv: false }; }],
    ['Vorlage „Anwalt“', () => { vorlagen[0] = { ...vorlagen[0], name: 'EINW-01 Anwalt prüfen' }; }],
    ['ohne {{ params.link }}', () => { vorlagen[0] = { ...vorlagen[0], platzhalter: ['params.vorname'] }; }],
    ['Vorlage fehlt', () => { vorlagen.splice(0, 1); }],
  ])('%s → bisheriger Weg über das Postfach, Brevo nicht angefragt', async (_t, aendern) => {
    aendern();
    await db.saveJson('brevo-vorlagen', { vorlagen, abgeholtAm: '2026-11-13T19:00:00Z', vollstaendig: true });
    const id = await anmeldung();
    expect(await V.bestaetigungsmailSenden(id, TOKEN, bereit)).toMatchObject({ ok: true });
    expect(gesendet).toHaveLength(0);
    expect(postfach.gesendet).toHaveLength(1);
    expect((await anmeldungLesen()).mailBrevo).toBeUndefined();
  });
  it('neue Bestätigungsmail nimmt den Rückläufer der alten weg (14.11.) — über Brevo und über das Postfach', async () => {
    const alt = async () => {
      const id = await anmeldung();
      const b = await db.loadJson<{ anmeldungen: Record<string, unknown>[] }>('newsletter-anmeldungen');
      await db.saveJson('newsletter-anmeldungen', { anmeldungen: b!.anmeldungen.map(a => ({ ...a, mailBrevo: { messageId: '<alt@smtp-relay.example>', vorlageId: 21 }, mailZurueck: { art: 'hart', am: '2026-11-13' } })) });
      return id;
    };
    expect(await V.bestaetigungsmailSenden(await alt(), TOKEN, bereit)).toEqual({ ok: true, ueber: 'Brevo' });
    let a = await anmeldungLesen();
    expect(a.mailZurueck).toBeUndefined();
    expect(a.mailBrevo?.messageId).toBe('<202611130002.def@smtp-relay.example>');
    vorlagen.splice(0, 1);
    await db.saveJson('brevo-vorlagen', { vorlagen, abgeholtAm: '2026-11-13T19:00:00Z', vollstaendig: true });
    expect(await V.bestaetigungsmailSenden(await alt(), TOKEN, bereit)).toMatchObject({ ok: true });
    expect(postfach.gesendet).toHaveLength(1);
    a = await anmeldungLesen();
    expect(a.mailZurueck).toBeUndefined();
    expect(a.mailBrevo).toBeUndefined();
  });
  it('Brevo lehnt ab (400) → Postfach springt ein', async () => {
    sendeAntwort = () => new Response(JSON.stringify({ code: 'invalid_parameter', message: 'x' }), { status: 400 });
    const id = await anmeldung();
    expect(await V.bestaetigungsmailSenden(id, TOKEN, bereit)).toMatchObject({ ok: true });
    expect(postfach.gesendet).toHaveLength(1);
  });
  it('Art. 18 / Werbesperre an der Adresse → nie über Brevo', async () => {
    for (const email of ['art18@example.invalid', 'sperre@example.invalid']) {
      gesendet = [];
      const r = await A.automatikSenden({ zweck: 'doi', email, werte: { link: 'https://probe.example/newsletter#t=x' }, ampel: false, person: 'system' });
      expect(r).toMatchObject({ ok: false, ungesendet: true });
      expect(gesendet).toHaveLength(0);
    }
  });
  it('Double-Opt-in fragt die Ampel nicht (die Mail IST der Einwilligungsweg); Vermerk an einer bekannten Adresse ohne Pipeline-Wirkung', async () => {
    const r = await A.automatikSenden({ zweck: 'doi', email: 'kalt@example.invalid', werte: { link: 'https://probe.example/newsletter#t=x' }, ampel: false, person: 'system' });
    expect(r).toMatchObject({ ok: true, kontaktId: 'c-kalt-01' });
    const k = (await kontakte()).find(x => x.id === 'c-kalt-01')!;
    expect(k.stufe).toBe('neu');
    expect(k.aktivitaeten.at(-1)).toMatchObject({ art: 'mail', text: 'EINW-01 · Betreff 21', brevo: { messageId: '<202611130002.def@smtp-relay.example>', vorlageId: 21, kuerzel: 'EINW-01' } });
  });
});

describe('Termin-Bestätigung (TERMIN-01) nach der Freigabe', () => {
  it('Automatik aus → keine Mail', async () => {
    vi.stubEnv('BREVO_AUTOMATIK', '');
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(0);
  });
  it('bestätigte Buchung → TERMIN-01 mit Platzhaltern; Spur an der Aktivität, Stufe/Wiedervorlage/letzter Kontakt bleiben', async () => {
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
    expect(gesendet[0]).toMatchObject({ templateId: 22, to: [{ email: 'gast-01@example.invalid', name: 'Gerd Gast' }], params: { meeting_name: 'Erstgespräch Probe', datum: '20.11.2026', uhrzeit: '10:30', vorname: 'Gerd' } });
    const k = (await kontakte()).find(x => x.id === 'c-gast-01')!;
    expect(k).toMatchObject({ stufe: 'termin', wiedervorlage: '2026-12-01', letzterKontakt: '2026-11-01' });
    expect(k.aktivitaeten.at(-1)).toMatchObject({ art: 'mail', von: 'pia', brevo: { messageId: '<202611130002.def@smtp-relay.example>', vorlageId: 22 } });
    expect(JSON.stringify(k.aktivitaeten)).not.toContain('<p>');
  });
  it('je Buchung höchstens einmal (Wiederaufnahme sendet nicht doppelt)', async () => {
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
    expect((await kontakte()).find(x => x.id === 'c-gast-01')!.aktivitaeten).toHaveLength(1);
  });
  it('abgelehnter Versuch wird nicht gemerkt — nach dem Beheben geht sie bei der nächsten Wiederaufnahme', async () => {
    vorlagen[1] = { ...vorlagen[1], aktiv: false };
    await db.saveJson('brevo-vorlagen', { vorlagen, abgeholtAm: '2026-11-13T19:00:00Z', vollstaendig: true });
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(0);
    vorlagen[1] = { ...vorlagen[1], aktiv: true };
    await db.saveJson('brevo-vorlagen', { vorlagen, abgeholtAm: '2026-11-13T19:00:00Z', vollstaendig: true });
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
  });
  it('nur bestätigte Buchungen', async () => {
    buchung.status = 'angefragt';
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(0);
  });
  it.each([
    ['Art. 18', 'art18@example.invalid'],
    ['Werbesperre', 'sperre@example.invalid'],
    ['Mail-Ampel rot', 'kalt@example.invalid'],
  ])('%s → keine Termin-Mail', async (_t, email) => {
    buchung.email = email;
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(0);
  });
  it('wirft nie (Brevo überlastet)', async () => {
    sendeAntwort = () => new Response('{}', { status: 429 });
    await expect(B.terminBestaetigungAutomatisch(BUCHUNG)).resolves.toBeUndefined();
  });
});

// Prüfung 14.11. (Fund 2): eine Adresse kann an mehreren Akten hängen — gesperrt ist sie, sobald EINE Akte sie sperrt (nicht nur die erste).
describe('Sperren über ALLE Akten mit derselben Adresse', () => {
  const geteilt = 'geteilt@example.invalid';
  const zweiAkten = async (zweite: Record<string, unknown>) => db.saveJson('kontakte', { kontakte: [
    person('c-frei-01', { email: geteilt }),
    // Die zweite Akte trägt die Adresse nur als weitere Adresse — der Adress-Index hält die erste.
    person('c-zweit-01', { email: 'andere@example.invalid', emails: [{ adresse: 'andere@example.invalid', haupt: true }, { adresse: geteilt }], ...zweite }),
  ] });
  it.each([
    ['Art. 18', { eingeschraenkt: { seit: '2026-10-01', grund: 'Antrag', von: 'pia' } }, 'eingeschraenkt'],
    ['Werbesperre', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }, 'werbesperre'],
  ])('Double-Opt-in: zweite Akte %s → nichts über Brevo', async (_t, zweite, grund) => {
    await zweiAkten(zweite);
    const r = await A.automatikSenden({ zweck: 'doi', email: geteilt, werte: { link: 'https://probe.example/newsletter#t=x' }, ampel: false, person: 'system' });
    expect(r).toMatchObject({ ok: false, grund, ungesendet: true });
    expect(gesendet).toHaveLength(0);
  });
  it.each([
    ['Art. 18', { eingeschraenkt: { seit: '2026-10-01', grund: 'Antrag', von: 'pia' } }],
    ['Werbesperre', { werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }],
    ['Mail-Ampel rot', { kreis: undefined }],
  ])('Termin: zweite Akte %s → keine Termin-Mail', async (_t, zweite) => {
    await zweiAkten(zweite);
    buchung.email = geteilt;
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(0);
  });
  it('Gegenprobe: zwei freie Akten → Termin-Mail geht', async () => {
    await zweiAkten({});
    buchung.email = geteilt;
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
  });
});

// Prüfung 14.11. (Fund 3): nimmt Brevo die DOI-Anfrage an und antwortet nicht eindeutig (5xx, Zeitüberschreitung), kann die Mail raus sein —
// dann KEIN Postfach-Rückfall (zweite Mail mit neuem Link), die Anmeldung zeigt „unklar“ und wird nicht nachgeholt; `mailBrevo` bleibt.
describe('Double-Opt-in: Brevo-Antwort unklar → kein Zweitversand', () => {
  it('rein: nur Abgelehntes/nie Gesendetes gilt als sicher ungesendet', async () => {
    const { BrevoApiFehler, BrevoUeberlastet, BrevoSchreibGrenze, BrevoBudgetErschoepft } = await import('@/lib/brevo/api');
    expect(A.sicherUngesendet(new BrevoApiFehler('x', 400))).toBe(true);
    expect(A.sicherUngesendet(new BrevoApiFehler('x', 401, false, true))).toBe(true);
    expect(A.sicherUngesendet(new BrevoUeberlastet('x', 60))).toBe(true);
    expect(A.sicherUngesendet(new BrevoSchreibGrenze(60))).toBe(true);
    expect(A.sicherUngesendet(new BrevoBudgetErschoepft())).toBe(true);
    expect(A.sicherUngesendet(new BrevoApiFehler('x', 502, true))).toBe(false);
    expect(A.sicherUngesendet(new BrevoApiFehler('x', 504, true))).toBe(false);
    expect(A.sicherUngesendet(new Error('unbekannt'))).toBe(false);
  });
  it.each([
    ['5xx', () => new Response('{}', { status: 502 })],
    ['Zeitüberschreitung/Netz', () => { throw new DOMException('Zeit', 'TimeoutError'); }],
  ])('%s → kein Postfach, „unklar“ an der Anmeldung, mailBrevo unverändert', async (_t, antwort) => {
    sendeAntwort = antwort as () => Response;
    const id = await anmeldung();
    const b = await db.loadJson<{ anmeldungen: Record<string, unknown>[] }>('newsletter-anmeldungen');
    await db.saveJson('newsletter-anmeldungen', { anmeldungen: b!.anmeldungen.map(a => ({ ...a, mailBrevo: { messageId: '<alt@smtp-relay.example>', vorlageId: 21 } })) });
    const r = await V.bestaetigungsmailSenden(id, TOKEN, bereit);
    expect(r).toMatchObject({ ok: false, unklar: true });
    expect(gesendet).toHaveLength(1);
    expect(postfach.gesendet).toHaveLength(0);
    const a = await anmeldungLesen();
    expect(a.mailUnklar?.grund).toContain('Unklar');
    expect(a.versandFehler).toBeUndefined(); // sonst holte der Morgenlauf sie mit neuem Link nach
    expect(a.mailBrevo).toEqual({ messageId: '<alt@smtp-relay.example>', vorlageId: 21 });
  });
  it('die Anmeldung meldet keinen Versandfehler (Website-Eingang wiederholt nicht)', async () => {
    sendeAntwort = () => new Response('{}', { status: 503 });
    const SV = await import('@/lib/newsletter/server');
    expect(await SV.anmeldungVerarbeiten({ email: 'leserin-02@example.invalid', vorname: 'Lia' }, { ...bereit, wortlaut: 'Probe-Wortlaut', fassung: 'newsletter-einwilligung-1' } as typeof bereit)).toBe('gesendet');
    expect(gesendet).toHaveLength(1);
    expect(postfach.gesendet).toHaveLength(0);
  });
});

// Prüfung 14.11. (Fund 4): Termin-Bestätigung — nahm Brevo an und antwortete unklar, sendet die Wiederaufnahme nicht noch einmal.
describe('Termin: Wiederaufnahme nach unklarer Brevo-Antwort sendet nicht doppelt', () => {
  it.each([
    ['5xx', () => new Response('{}', { status: 500 })],
    ['Zeitüberschreitung/Netz', () => { throw new DOMException('Zeit', 'TimeoutError'); }],
  ])('%s → gemerkt, zweiter Lauf fragt Brevo nicht mehr', async (_t, antwort) => {
    sendeAntwort = antwort as () => Response;
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
    sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611130003.ghi@smtp-relay.example>' }), { status: 201 });
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(1);
  });
  it('Gegenprobe: Brevo lehnt ab (400, sicher nicht gesendet) → Wiederaufnahme darf senden', async () => {
    sendeAntwort = () => new Response(JSON.stringify({ code: 'invalid_parameter' }), { status: 400 });
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    sendeAntwort = () => new Response(JSON.stringify({ messageId: '<202611130003.ghi@smtp-relay.example>' }), { status: 201 });
    await B.terminBestaetigungAutomatisch(BUCHUNG);
    expect(gesendet).toHaveLength(2);
  });
});
