// ─── Angebot über Brevo (14.11.) — gestellt in MAKE OS, verschickt über Brevo ───────────────────────────────────────────────────────────────
// Kevin 14.11.: „Abschlüsse bzw. Angebot und Vertragserstellung müssen über MAKE OS laufen und dann zu Brevo und die Mail wird geschickt.“
// Geprüft: Absender immer MAKE Innovation (auch für ein Angebot der KD Ventures), Anhang = base64 GENAU dieses PDFs, Antwort-an = die sendende
// Person, Art. 18 → 409 (auch über eine zweite Person mit derselben Adresse), Werbesperre → 409 `rueckfrage`, dann „trotzdem“, verändertes bzw.
// fremdes PDF → 409, dieselbe anfrageId sendet einmal, `BREVO_SCHREIBEN` aus → 409, Dienstweg/„nur Business“ → 403, Stand „unklar“ bei 5xx,
// danach Spur (messageId) an der Aktivität. Nachgebautes Brevo, kein Netz, erfundene Daten (@example.invalid).
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { rmSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Angebot } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-angebot-brevo-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DATEN_SCHLUESSEL: 'pruef-datenschluessel-angebot-brevo', MAKE_OS_KEY: 'dienst-test-angebot-brevo', MAKE_OS_PEPPER: 'pruef-pepper-angebot-brevo-0123456789', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus' });
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const D = 'example.invalid';
const J = '2026-09-01T10:00:00.000Z';
type H = (r: Request) => Promise<Response>;
let route: { POST: H };
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;
/** Was an POST /smtp/email ging (der Fake kennt den Weg nicht — hier nachgebaut). */
let smtp: { koerper: Record<string, any>; kopf: Record<string, string> }[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any
let smtpAntwort: () => Response;
const json = (status: number, d: unknown) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@${D}`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus', ...x });
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': p });
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const post = async (body: Record<string, unknown>, kopf: Record<string, string> = ich('kevin')): Promise<{ status: number; d: Record<string, any> }> => {
  const r = await route.POST(new Request('http://localhost/api/crm/angebot', { method: 'POST', headers: kopf, body: JSON.stringify(body) }));
  return { status: r.status, d: await r.json() };
};
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({ id, vorname: 'Anna', nachname: `Test ${id}`, email: `${id}@kunde.${D}`, eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', anrede: 'Sie', ...x } as Kontakt);
const crm = async () => (await import('@/lib/crm/speicher')).ladeCrm();
const kontakteAendern = async (fn: (k: Kontakt) => Kontakt) => {
  const f = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!;
  await db.saveJson('kontakte', { kontakte: f.kontakte.map(fn) });
};
let n = 0;
const anfrageId = () => `anfrage-${String(++n).padStart(6, '0')}`;

/** Ein gestelltes Angebot (KD Ventures!) an c-anna1. */
async function gestellt(id = 'ang-brevo1'): Promise<Angebot> {
  const e = await post({ aktion: 'speichern', id, felder: { gesellschaft: 'kdv', kontaktId: 'c-anna1', firmaId: 'f-muster', titel: 'Strategie 2027', positionen: [{ id: 'p1', titel: 'Strategie', text: 'Zwei Termine', menge: 1, einheit: 'pauschal', einzelpreisCent: 250000, ustSatz: 19, basis: 'einmalig' }] } });
  expect(e.status, JSON.stringify(e.d)).toBe(200);
  const s = await post({ aktion: 'stellen', id, stand: e.d.angebot.stand });
  expect(s.status, JSON.stringify(s.d)).toBe(200);
  return s.d.angebot as Angebot;
}
const senden = (id: string, x: Record<string, unknown> = {}, kopf: Record<string, string> = ich('kevin')) => post({ aktion: 'brevo-senden', id, anfrageId: anfrageId(), ...x }, kopf);

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  route = await import('../app/api/crm/angebot/route') as unknown as { POST: H };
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
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  fake = brevoFake();
  smtp = [];
  let mid = 0;
  smtpAntwort = () => json(201, { messageId: `<beleg-${++mid}@${D}>` });
  api._fetchSetzen(async (url, init) => {
    const u = new URL(url);
    if (u.pathname.endsWith('/smtp/email') && (init.method ?? 'GET').toUpperCase() === 'POST') {
      smtp.push({ koerper: JSON.parse(String(init.body)), kopf: Object.fromEntries(new Headers(init.headers).entries()) });
      return smtpAntwort();
    }
    return fake.fetch(url, init);
  });
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber'), konto('k2', 'malin', 'mitglied'), konto('k3', 'partner', 'mitglied', { finanzRecht: 'business' }), konto('k4', 'fremd', 'mitglied', { haushalt: 'anderer-haus' }),
  ], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [k('c-anna1', { firmaId: 'f-muster', firma: 'Muster GmbH' }), k('c-dora1')] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-muster', name: 'Muster GmbH', rolle: 'zielkunde', geaendert: J }] });
  await db.saveJson('gesellschaften--test-haus', { gesellschaften: [{ id: 'kdv', firmierung: 'Beispiel Ventures UG (haftungsbeschränkt)', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', email: `info@${D}` }] });
  await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: 'Beispiel Innovation GmbH', anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: `datenschutz@${D}` } });
});

describe('Angebot über Brevo senden', () => {
  it('Absender MAKE Innovation (auch für KD Ventures), Anhang = base64 GENAU dieses PDFs, Antwort-an = sendende Person; danach Stand, Spur, versendet', async () => {
    const { UG_NAME } = await import('@/lib/einheiten');
    const a = await gestellt();
    const vorschau = await post({ aktion: 'brevo-vorschau', id: a.id });
    expect(vorschau.status, JSON.stringify(vorschau.d)).toBe(200);
    expect(vorschau.d).toMatchObject({ ok: true, bereit: true, absender: { name: UG_NAME } });
    expect(vorschau.d.an).not.toContain('c-anna1@'); // maskiert
    expect(smtp).toHaveLength(0); // die Vorschau sendet nichts

    const r = await senden(a.id);
    expect(r.status, JSON.stringify(r.d)).toBe(200);
    expect(smtp).toHaveLength(1);
    const m = smtp[0].koerper;
    expect(m.sender).toEqual({ name: UG_NAME, email: `news@${D}` });
    expect(m.to).toEqual([expect.objectContaining({ email: `c-anna1@kunde.${D}` })]);
    expect(m.replyTo).toMatchObject({ email: `kevin@${D}` });
    expect(m.templateId).toBeUndefined();
    expect(m.htmlContent).toContain(a.nummer!);
    expect(m.htmlContent).not.toMatch(/<script/i);
    expect(m.headers.IdempotencyKey).toMatch(/^anfrage-/);
    const { lesen } = await import('@/lib/dateien/ablage');
    const pdf = (await lesen('test-haus', a.pdfDateiId!))!.bytes;
    expect(m.attachment).toEqual([{ content: Buffer.from(pdf).toString('base64'), name: `Angebot ${a.nummer}.pdf` }]);

    const nach = (await crm()).angebote.find(x => x.id === a.id)!;
    expect(nach.versand?.brevo).toMatchObject({ zustand: 'gesendet', von: 'kevin', messageId: '<beleg-1@example.invalid>' });
    const anna = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === 'c-anna1')!;
    const spur = anna.aktivitaeten.filter(x => x.brevo?.messageId === '<beleg-1@example.invalid>');
    expect(spur).toHaveLength(1);
    expect(spur[0].brevo).toEqual({ messageId: '<beleg-1@example.invalid>', vorlageId: 0 });

    // Zweiter Klick: schon gesendet → 409 bis „trotzdem“ (dann eine eigene Zeile mit eigener Spur).
    const zwei = await senden(a.id);
    expect(zwei.status).toBe(409);
    expect(zwei.d.code).toBe('schon');
    expect(smtp).toHaveLength(1);
    expect((await senden(a.id, { trotzdem: true })).status).toBe(200);
    expect(smtp).toHaveLength(2);
    const anna2 = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === 'c-anna1')!;
    expect(anna2.aktivitaeten.filter(x => x.brevo?.vorlageId === 0)).toHaveLength(2);
  });

  it('Absender-Adresse aus BREVO_ABSENDER_EMAIL (ohne /senders); Name bleibt MAKE Innovation', async () => {
    const { UG_NAME } = await import('@/lib/einheiten');
    vi.stubEnv('BREVO_ABSENDER_EMAIL', `angebote@${D}`);
    const a = await gestellt();
    expect((await senden(a.id)).status).toBe(200);
    expect(smtp[0].koerper.sender).toEqual({ name: UG_NAME, email: `angebote@${D}` });
    expect(fake.aufrufe.some(x => x.pfad.endsWith('/senders'))).toBe(false);
  });

  it('dieselbe anfrageId sendet genau einmal (Doppelklick)', async () => {
    const a = await gestellt();
    const id = anfrageId();
    const [x, y] = await Promise.all([post({ aktion: 'brevo-senden', id: a.id, anfrageId: id }), post({ aktion: 'brevo-senden', id: a.id, anfrageId: id })]);
    // Gleichzeitig: einer wirkt, der andere bekommt 409 „läuft gerade“; danach liefert dieselbe Kennung die gemerkte Antwort.
    expect([x.status, y.status].sort()).toEqual([200, 409]);
    const z = await post({ aktion: 'brevo-senden', id: a.id, anfrageId: id });
    expect(z.status).toBe(200);
    expect(z.d.ok).toBe(true);
    expect(smtp).toHaveLength(1);
  });

  it('Art. 18 → 409, nichts gesendet — auch über eine zweite Person mit derselben Adresse', async () => {
    const a = await gestellt();
    await kontakteAendern(x => (x.id === 'c-anna1' ? { ...x, eingeschraenkt: { seit: '2026-11-01', grund: 'Art. 18', von: 'kevin' } } : x));
    const r = await senden(a.id, { trotzdemWerbesperre: true, trotzdem: true });
    expect(r.status).toBe(409);
    expect(r.d.eingeschraenkt).toBe(true);
    expect(smtp).toHaveLength(0);

    await kontakteAendern(x => (x.id === 'c-anna1' ? { ...x, eingeschraenkt: undefined } : x.id === 'c-dora1' ? { ...x, email: `c-anna1@kunde.${D}`, eingeschraenkt: { seit: '2026-11-01', grund: 'Art. 18', von: 'kevin' } } : x));
    const r2 = await senden(a.id);
    expect(r2.status).toBe(409);
    expect(r2.d.eingeschraenkt).toBe(true);
    expect(smtp).toHaveLength(0);
  });

  it('Werbesperre → 409 `rueckfrage`; mit „trotzdem“ geht die 1:1-Mail raus', async () => {
    const a = await gestellt();
    await kontakteAendern(x => (x.id === 'c-anna1' ? { ...x, werbesperre: { seit: '2026-11-01', grund: 'Widerspruch' } } : x));
    const r = await senden(a.id);
    expect(r.status).toBe(409);
    expect(r.d).toMatchObject({ code: 'rueckfrage', werbesperre: true });
    expect(smtp).toHaveLength(0);
    const v = await post({ aktion: 'brevo-vorschau', id: a.id });
    expect(v.d.werbesperre).toBe(true);
    expect((await senden(a.id, { trotzdemWerbesperre: true })).status).toBe(200);
    expect(smtp).toHaveLength(1);
  });

  it('verändertes PDF (Prüfsumme) bzw. fremdes PDF → 409, nichts gesendet', async () => {
    const a = await gestellt();
    const roh = (await db.loadJson<{ angebote: Angebot[] }>('crm'))!;
    await db.saveJson('crm', { ...roh, angebote: roh.angebote.map(x => (x.id === a.id ? { ...x, pruefsumme: '0'.repeat(64) } : x)) });
    const r = await senden(a.id);
    expect(r.status).toBe(409);
    expect(r.d.grund).toBe('pruefsumme');

    const b = await gestellt('ang-brevo2');
    const roh2 = (await db.loadJson<{ angebote: Angebot[] }>('crm'))!;
    await db.saveJson('crm', { ...roh2, angebote: roh2.angebote.map(x => (x.id === b.id ? { ...x, pdfDateiId: a.pdfDateiId } : x)) }); // PDF eines anderen Angebots
    const r2 = await senden(b.id);
    expect(r2.status).toBe(409);
    expect(r2.d.grund).toBe('pdf');
    expect(smtp).toHaveLength(0);
  });

  it('Entwurf → 409; BREVO_SCHREIBEN aus → 409; Brevo nicht eingerichtet → 409 — nichts gesendet', async () => {
    const e = await post({ aktion: 'speichern', id: 'ang-entwurf', felder: { gesellschaft: 'kdv', kontaktId: 'c-anna1', titel: 'Entwurf' } });
    expect(e.status).toBe(200);
    expect((await senden('ang-entwurf')).status).toBe(409);
    const a = await gestellt();
    vi.stubEnv('BREVO_SCHREIBEN', '0');
    const aus = await senden(a.id);
    expect(aus.status).toBe(409);
    expect(aus.d.fehler).toMatch(/BREVO_SCHREIBEN/);
    expect((await post({ aktion: 'brevo-vorschau', id: a.id })).d.bereit).toBe(false);
    vi.stubEnv('BREVO_SCHREIBEN', '1'); vi.stubEnv('BREVO_API_KEY', '');
    expect((await senden(a.id)).status).toBe(409);
    expect(smtp).toHaveLength(0);
    expect((await crm()).angebote.find(x => x.id === a.id)!.versand?.brevo).toBeUndefined();
  });

  it('Dienstweg, „nur Business“ und fremder Haushalt → 403; ohne anfrageId → 400', async () => {
    const a = await gestellt();
    expect((await senden(a.id, {}, dienst('kevin'))).status).toBe(403);
    expect((await post({ aktion: 'brevo-vorschau', id: a.id }, dienst('kevin'))).status).toBe(403);
    expect((await senden(a.id, {}, ich('partner'))).status).toBe(403);
    expect((await senden(a.id, {}, ich('fremd'))).status).toBe(403);
    expect((await post({ aktion: 'brevo-senden', id: a.id })).status).toBe(400);
    expect(smtp).toHaveLength(0);
  });

  it('Brevo antwortet nicht eindeutig (5xx) → 502 `unklar`, Stand bleibt „unklar“; nächster Klick 409 bis „trotzdem“', async () => {
    const a = await gestellt();
    smtpAntwort = () => json(503, { message: 'Dienst nicht erreichbar' });
    const r = await senden(a.id);
    expect(r.status).toBe(502);
    expect(r.d.code).toBe('unklar');
    expect((await crm()).angebote.find(x => x.id === a.id)!.versand?.brevo?.zustand).toBe('unklar');
    smtpAntwort = () => json(201, { messageId: `<danach@${D}>` });
    const zwei = await senden(a.id);
    expect(zwei.status).toBe(409);
    expect(zwei.d.code).toBe('unklar');
    expect((await senden(a.id, { trotzdem: true })).status).toBe(200);
    expect((await crm()).angebote.find(x => x.id === a.id)!.versand?.brevo?.zustand).toBe('gesendet');
  });

  it('eindeutige Ablehnung (400) → 409, voriger Stand zurück (kein „unklar“)', async () => {
    const a = await gestellt();
    smtpAntwort = () => json(400, { code: 'invalid_parameter', message: 'ungültig' });
    const r = await senden(a.id);
    expect(r.status).toBe(409);
    expect((await crm()).angebote.find(x => x.id === a.id)!.versand?.brevo).toBeUndefined();
  });
});
