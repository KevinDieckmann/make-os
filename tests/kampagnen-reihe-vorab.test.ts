// ─── Ganze Mail-Reihe vorab freigeben · Kalt-Mail auf eigenes Risiko (19.12., lib/crm/kampagnen-reihe.ts, lib/crm/kampagnen-motor.ts) ─────────────
// Rein: Freemail-Liste, Kalt-Grund, Entscheid der Vorab-Freigabe, Fingerabdrücke. Von Ende zu Ende mit nachgebautem Postfach und erfundenen Daten
// (@example.invalid): kein Versand ohne Vorab-Klick, nur Sitzung + eigenes Postfach, Schalter aus → Einzelklick, geänderter Text/Empfänger → Einzelklick,
// Antwort/Werbesperre stoppen, Kalt-Mail nur geschäftlich und nur mit „eigenes Risiko“, Tageslimit, jede Stufe höchstens einmal.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { PostSpeicher as PS } from '@/lib/postfach/post-speicher';
import type { Kampagne, SequenzSchritt } from '@/lib/crm/typen';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-reihe-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-reihe';
process.env.MAKE_OS_KEY = 'dienst-test-reihe';
process.env.MAKE_OS_PEPPER = 'pruef-pepper-reihe-0123456789abcdef';

const D = 'example.invalid';
const PW = 'Geheim-Postfach-4711';
type R = { GET?: (r: Request) => Promise<Response>; POST?: (r: Request) => Promise<Response> };
let motorRoute: R, postfaecher: R;
let db: typeof import('@/lib/store/local-db');
let T: typeof import('@/lib/postfach/transport');
let P: typeof import('@/lib/postfach/post-speicher');
let M: typeof import('@/lib/crm/kampagnen-motor');
let server: PS;

const sitzung = (person: string) => ({ 'x-make-user': person, 'content-type': 'application/json' });
const dienst = { 'x-make-key': 'dienst-test-reihe', 'x-make-person': 'kevin', 'content-type': 'application/json' };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const j = async (r: Response) => ({ status: r.status, text: await r.clone().text(), d: await r.json().catch(() => ({})) as Record<string, any> });
const GET = (url: string, h: Record<string, string> = sitzung('kevin')) => motorRoute.GET!(new Request(`http://localhost${url}`, { headers: h })).then(j);
const POST = (body: unknown, h: Record<string, string> = sitzung('kevin'), route: R = motorRoute, url = '/api/crm/kampagnen/motor') => route.POST!(new Request(`http://localhost${url}`, { method: 'POST', headers: h, body: JSON.stringify(body) })).then(j);

const KONTEN = { konten: [
  { id: 'k1', speicher: 'kevin', email: `kevin@${D}`, name: 'Kevin Beispiel', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'h' },
  { id: 'k2', speicher: 'malin', email: `malin@${D}`, name: 'Malin Beispiel', rolle: 'mitglied', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'h' },
  { id: 'k3', speicher: 'partner', email: `partner@${D}`, name: 'Probe Partner', rolle: 'mitglied', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'h', finanzRecht: 'business' },
], einladungen: [] };
const EINW = { kanal: 'mail', grundlage: 'einwilligung', erteiltAm: '2026-10-01', zeitpunkt: '2026-10-01T10:00:00.000Z', erfasstVon: 'kevin', wortlaut: 'Ja, gern per Mail.', belegRef: 'Gespräch vom 2026-10-01' };
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) => ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@kunde.${D}`, stufe: 'neu', aktivitaeten: [], importiertAm: '2026-10-01', ...extra });
const SEQ: SequenzSchritt[] = [
  { id: 'q1', tagAbstand: 0, kanal: 'mail', betreff: 'Kurze Frage an {{betrieb}}', text: '{{anrede}},\n\nwir haben eine Idee.\n\nViele Grüße\n{{absender}}' },
  { id: 'q2', tagAbstand: 3, kanal: 'mail', betreff: 'Nachgefragt', text: '{{anrede}},\n\nkurz nachgefragt.\n\n{{absender}}' },
  { id: 'q3', tagAbstand: 5, kanal: 'mail', betreff: 'Letzte Nachricht', text: '{{anrede}},\n\nzum letzten Mal.\n\n{{absender}}' },
];
const MONTAG = new Date('2026-11-02T09:00:00Z');      // Mo 10:00 Berlin
const DONNERSTAG = new Date('2026-11-05T09:00:00Z');  // Tag 3
const DIENSTAG = new Date('2026-11-10T09:00:00Z');    // Tag 3 + 5
const FUSS = 'Beispiel Innovation GmbH · Beispielweg 1 · Impressum';

beforeAll(async () => {
  db = await import('@/lib/store/local-db'); T = await import('@/lib/postfach/transport'); P = await import('@/lib/postfach/post-speicher');
  M = await import('@/lib/crm/kampagnen-motor');
  motorRoute = await import('../app/api/crm/kampagnen/motor/route') as R;
  postfaecher = await import('../app/api/inbox/postfaecher/route') as R;
});
afterAll(() => { T.transportSetzen(null); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  M._motorZuruecksetzen();
  vi.stubEnv('GOOGLE_CLIENT_ID', ''); vi.stubEnv('GOOGLE_CLIENT_SECRET', ''); vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
  vi.stubEnv('MAKE_OS_ADRESSE', `https://os.${D}`); vi.stubEnv('ANTHROPIC_API_KEY', '');
  vi.stubGlobal('fetch', async () => { throw new Error('kein Netz im Test'); });
  server = new P.PostSpeicher({ passwort: PW, ordner: [{ pfad: 'INBOX' }, { pfad: 'Gesendete Objekte' }] });
  T.transportSetzen({ imap: z => server.sitzung(z), smtp: (z, u, roh) => server.senden(z, u, roh), waechter: async () => ({ stop: async () => {} }) });
  await db.saveJson('konten', KONTEN);
  await db.saveJson('kontakte', { kontakte: [
    kontakt('c-anna-0001', 'Anna', { einwilligungen: [EINW], firma: 'Anna GmbH' }),
    kontakt('c-dora-0004', 'Dora', { einwilligungen: [EINW], firma: 'Dora KG' }),
    // Ohne Einwilligung (Ampel rot) mit geschäftlicher Adresse: Kalt-Kandidaten.
    kontakt('c-cora-0003', 'Cora', { firma: 'Cora AG', herkunft: 'recherche' }),
    kontakt('c-ida-0006', 'Ida', { firma: 'Ida OHG', herkunft: 'veranstaltung' }),
    // Freemail ohne Einwilligung: nie kalt.
    kontakt('c-gina-0007', 'Gina', { email: 'gina.beispiel@gmail.com' }),
    // Einwilligung widerrufen: Widerspruch, nie kalt.
    kontakt('c-hans-0008', 'Hans', { einwilligungen: [{ ...EINW, widerrufenAm: '2026-10-20', widerrufenVon: 'kevin' }] }),
    kontakt('c-bert-0002', 'Bert', { werbesperre: { seit: '2026-10-02', grund: 'Widerspruch' } }),
    kontakt('c-emil-0005', 'Emil', { eingeschraenkt: { seit: '2026-10-03', grund: 'Art. 18', von: 'kevin' } }),
  ] });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', leererBestand());
  await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: 'Beispiel Innovation GmbH', anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: `datenschutz@${D}` } });
});

async function kampagneAnlegen(k: Partial<Kampagne> = {}) {
  const neu: Kampagne = { id: 'kp-reihe', name: 'Reihe', playbook: 'eigen', ziel: 'Gespräche', zielgruppe: {}, kanal: 'mail', status: 'aktiv', schritte: [], kontaktIds: ['c-anna-0001', 'c-dora-0004'], firmaIds: [], ergebnisse: [], von: 'hand', sequenz: SEQ, neuJeTag: 20, zustaendig: 'kevin', geaendert: '2026-10-01T10:00:00.000Z', ...k };
  await db.updateJson<{ kampagnen: Kampagne[] }>('crm', c => ({ ...c!, kampagnen: [...(c!.kampagnen ?? []).filter(x => x.id !== neu.id), neu] }));
}
async function postfachAnlegen(person = 'kevin') {
  const pf = await POST({ aktion: 'hinzufuegen', anbieter: 'ionos', adresse: `vertrieb-${person}@firma.${D}`, passwort: PW, bereich: 'ug', anzeigename: 'Vertrieb', absenderName: 'Vertrieb Beispiel' }, sitzung(person), postfaecher, '/api/inbox/postfaecher');
  expect(pf.status, pf.text).toBe(200);
  return pf.d.id as string;
}
async function vorbereiten(opt: { schalter?: boolean } = {}) {
  await kampagneAnlegen();
  const pf = await postfachAnlegen();
  expect((await POST({ aktion: 'einstellungen', fusszeile: FUSS })).status).toBe(200);
  if (opt.schalter !== false) expect((await POST({ aktion: 'reihen-schalter', an: true })).status).toBe(200);
  return pf;
}
const reiheFrei = (pf: string, extra: Record<string, unknown> = {}, h: Record<string, string> = sitzung('kevin')) => POST({ aktion: 'reihe-freigeben', kampagneId: 'kp-reihe', postfach: pf, ...extra }, h);
const eintraege = async (schritt?: string) => (await M.ladePost()).eintraege.filter(x => !schritt || x.schrittId === schritt);
const risikoAn = () => db.saveJson('kampagne-funde--h', { funde: [], bekannt: [], einstellungen: { eigenesRisiko: { an: true, seit: '2026-11-01T10:00:00.000Z', von: 'kevin' } } });

// ── Rein ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Regeln (rein)', () => {
  it('Freemail-Liste als Daten: bekannte Anbieter und ihre Unterdomains sind Freemail, Firmen-Domains nicht', async () => {
    const R = await import('@/lib/crm/kampagnen-reihe');
    for (const d of ['gmail.com', 'googlemail.com', 'gmx.de', 'gmx.net', 'web.de', 't-online.de', 'yahoo.com', 'yahoo.de', 'outlook.com', 'outlook.de', 'hotmail.com', 'icloud.com', 'me.com', 'freenet.de', 'aol.com', 'posteo.de', 'mail.de']) {
      expect(R.FREEMAIL_DOMAINS, d).toContain(d);
      expect(R.istFreemail(`x@${d}`), d).toBe(true);
    }
    expect(R.istFreemail('x@mail.GMX.de')).toBe(true);
    expect(R.istGeschaeftlich(`vertrieb@firma.${D}`)).toBe(true);
    expect(R.istGeschaeftlich('kaputt')).toBe(false);
  });

  it('kaltGrund: Schalter, Sperre, Widerspruch, Freemail — sonst null', async () => {
    const { kaltGrund } = await import('@/lib/crm/kampagnen-reihe');
    const gut = { kalt: true, risikoAn: true, email: `a@firma.${D}` };
    expect(kaltGrund(gut)).toBeNull();
    expect(kaltGrund({ ...gut, risikoAn: false })).toMatch(/eigenes Risiko/);
    expect(kaltGrund({ ...gut, sperre: 'Werbesperre' })).toBe('Werbesperre');
    expect(kaltGrund({ ...gut, widerspruch: true })).toMatch(/Widerspruch/);
    expect(kaltGrund({ ...gut, email: 'a@web.de' })).toMatch(/Freemail/);
  });

  it('reiheEntscheid: jede Abweichung → Grund (Einzelklick); passend → null', async () => {
    const R = await import('@/lib/crm/kampagnen-reihe');
    const vorlage = { kampagneId: 'kp-x', schrittId: 'q2', betreff: 'B', text: 'T' };
    const ziel = { art: 'kontakt', id: 'c-a' };
    const email = `a@firma.${D}`;
    const werte = R.werteAbdruck({ kampagneId: 'kp-x', ziel, werte: { anrede: 'Guten Tag Frau Beispiel', vorname: 'Anna', heute: '2026-11-02' }, fremddaten: false });
    const fuss = R.fussAbdruck({ kampagneId: 'kp-x', fusszeile: 'Fuß', art14: 'Art. 14' });
    const reihe = { von: 'kevin', am: '2026-11-02T09:00:00.000Z', postfach: 'pf-1', automatik: true, stufen: { q2: R.vorlageAbdruck(vorlage) }, ziele: { [R.zielKey(ziel)]: R.zielAbdruck({ kampagneId: 'kp-x', ziel, email, postfach: 'pf-1' }) }, werte: { [R.zielKey(ziel)]: werte }, fuss };
    const e = { reihe, schalterAn: true, angehalten: false, darf: true, postfachOk: true, vorlage, ziel, email, ampel: 'gruen' as const, kaltOk: false, werte, fuss };
    expect(R.reiheEntscheid(e)).toBeNull();
    // Sicherheitsprüfung 20.12.: eingesetzte Werte, Fußzeile, Art.-14-Text — jede Abweichung und jeder fehlende Abdruck (Altbestand) → „Werte geändert“.
    expect(R.werteAbdruck({ kampagneId: 'kp-x', ziel, werte: { anrede: 'Guten Tag Frau Beispiel', vorname: 'Anna', heute: '2026-12-24' }, fremddaten: false }), 'das Datum zählt nicht').toBe(werte);
    expect(R.reiheEntscheid({ ...e, werte: R.werteAbdruck({ kampagneId: 'kp-x', ziel, werte: { anrede: 'Guten Tag Frau Beispiel', vorname: 'Anne' }, fremddaten: false }) })).toBe(R.WERTE_GEAENDERT);
    expect(R.reiheEntscheid({ ...e, werte: R.werteAbdruck({ kampagneId: 'kp-x', ziel, werte: { anrede: 'Guten Tag Frau Beispiel', vorname: 'Anna' }, fremddaten: true }) })).toBe(R.WERTE_GEAENDERT);
    expect(R.reiheEntscheid({ ...e, fuss: R.fussAbdruck({ kampagneId: 'kp-x', fusszeile: 'Fuß neu', art14: 'Art. 14' }) })).toBe(R.WERTE_GEAENDERT);
    expect(R.reiheEntscheid({ ...e, fuss: R.fussAbdruck({ kampagneId: 'kp-x', fusszeile: 'Fuß', art14: 'Art. 14 neu' }) })).toBe(R.WERTE_GEAENDERT);
    const { werte: _w, fuss: _f, ...altbestand } = reihe;
    expect(R.reiheEntscheid({ ...e, reihe: altbestand }), 'Altbestand ohne Abdrücke').toBe(R.WERTE_GEAENDERT);
    expect(R.reihenSaeubern({ kp: { ...reihe } }).kp).toMatchObject({ werte: reihe.werte, fuss });
    expect(R.reihenSaeubern({ kp: altbestand }).kp).not.toHaveProperty('werte');
    expect(R.reiheEntscheid({ ...e, reihe: undefined })).toMatch(/keine Vorab/);
    expect(R.reiheEntscheid({ ...e, reihe: { ...reihe, zurueck: { am: 'x', von: 'kevin' } } })).toMatch(/keine Vorab/);
    expect(R.reiheEntscheid({ ...e, reihe: { ...reihe, automatik: false } })).toMatch(/ohne Automatik/);
    expect(R.reiheEntscheid({ ...e, schalterAn: false })).toMatch(/Schalter/);
    expect(R.reiheEntscheid({ ...e, angehalten: true })).toMatch(/Not-Aus/);
    expect(R.reiheEntscheid({ ...e, darf: false })).toMatch(/darf nicht/);
    expect(R.reiheEntscheid({ ...e, postfachOk: false })).toMatch(/Postfach/);
    expect(R.reiheEntscheid({ ...e, bearbeitet: true })).toMatch(/von Hand/);
    expect(R.reiheEntscheid({ ...e, vorlage: { ...vorlage, text: 'T anders' } })).toMatch(/Wortlaut/);
    expect(R.reiheEntscheid({ ...e, email: `b@firma.${D}` })).toMatch(/Empfänger/);
    expect(R.reiheEntscheid({ ...e, reihe: { ...reihe, postfach: 'pf-2' } })).toMatch(/Empfänger/); // anderes Postfach → anderer Abdruck
    expect(R.reiheEntscheid({ ...e, ampel: 'rot' })).toMatch(/rot/);
    expect(R.reiheEntscheid({ ...e, ampel: 'rot', kaltOk: true })).toBeNull();
    expect(R.kaltReihePruefen(4)).toBeNull();
    expect(R.kaltReihePruefen(5)).toMatch(/höchstens 4/);
  });

  it('Einstellungen: Kalt-Grenzen 1–100, Vorgaben 30/100; Unsinn → 400', async () => {
    const K = await import('@/lib/crm/kampagnen-post');
    expect(K.kaltJeKampagneVon({} as never)).toBe(30);
    expect(K.kaltGesamtVon({} as never)).toBe(100);
    expect((await POST({ aktion: 'einstellungen', kaltJeKampagne: 101 })).status).toBe(400);
    expect((await POST({ aktion: 'einstellungen', kaltGesamt: 0 })).status).toBe(400);
  });
});

// ── Von Ende zu Ende ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('Vorab-Freigabe der ganzen Reihe', () => {
  it('ohne Vorab-Klick: spätere Mails bleiben Entwurf, der Takt sendet nichts', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    const ids = (await eintraege('q1')).map(x => x.id);
    expect((await POST({ aktion: 'freigeben', kampagneId: 'kp-reihe', ids, postfach: pf })).status).toBe(200);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    const q2 = await eintraege('q2');
    expect(q2).toHaveLength(2);
    expect(q2.every(x => x.status === 'entwurf')).toBe(true);
    expect(server.gesendet).toHaveLength(2);
  });

  it('nur aus der Sitzung, nur wer steuern darf, nur mit eigenem Postfach; Schalter nur Inhaber', async () => {
    const pf = await vorbereiten({ schalter: false });
    expect((await reiheFrei(pf, {}, dienst)).status, 'Dienstweg').toBe(403);
    expect((await reiheFrei(pf, {}, sitzung('partner'))).status, 'nur Business').toBe(403);
    expect((await reiheFrei(pf, {}, sitzung('malin'))).status, 'fremdes Postfach').toBe(403);
    expect((await POST({ aktion: 'reihen-schalter', an: true }, sitzung('malin'))).status, 'Mitglied ohne Inhaber').toBe(403);
    expect((await POST({ aktion: 'reihen-schalter', an: true }, dienst)).status, 'Dienstweg Schalter').toBe(403);
    expect((await M.ladePost()).reihen ?? {}).toEqual({});
    // Ein „nur Business“-Konto sieht nichts aus der Reihe — der GET ist ihm ohnehin verschlossen oder ohne Abdrücke.
    expect((await reiheFrei(pf)).status).toBe(200);
    const g = await GET('/api/crm/kampagnen/motor?kampagneId=kp-reihe');
    expect(g.d.reihe).toMatchObject({ stufen: 3, ziele: 2, automatik: false });
    expect(JSON.stringify(g.d.reihe)).not.toMatch(/stufen":\{|ziele":\{/);
  });

  it('Schalter an + Vorab-Klick: jede Stufe geht genau einmal ohne weiteren Klick; Antwort-freie Ziele laufen durch', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    const r = await reiheFrei(pf);
    expect(r.status, r.text).toBe(200);
    expect(r.d).toMatchObject({ stufen: 3, ziele: 2, automatik: true, freigegeben: 2 });
    expect((await eintraege('q1')).every(x => x.status === 'freigegeben' && x.freigabe?.vorab)).toBe(true);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    expect((await eintraege('q2')).map(x => x.status)).toEqual(['gesendet', 'gesendet']);
    // Noch einmal: nichts doppelt.
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    expect(await M.reihenFreigeben(DONNERSTAG)).toEqual({ freigegeben: 0, einzeln: 0 });
    expect((await M.versenden(DONNERSTAG)).gesendet).toBe(0);
    expect(server.gesendet).toHaveLength(4);
    await M.motorImTakt(DIENSTAG, { sofort: true });
    expect(server.gesendet).toHaveLength(6);
    expect((await eintraege()).filter(x => x.status === 'gesendet')).toHaveLength(6);
  });

  it('Schalter aus (bzw. erst nach dem Klick eingeschaltet) → Einzelklick, kein automatischer Versand', async () => {
    const pf = await vorbereiten({ schalter: false });
    await M.sequenzenFortschreiben(MONTAG);
    expect((await reiheFrei(pf)).d.automatik).toBe(false);
    expect((await eintraege('q1')).every(x => x.status === 'entwurf')).toBe(true);
    expect((await POST({ aktion: 'reihen-schalter', an: true })).status).toBe(200);
    await M.reihenFreigeben(MONTAG);
    const q1 = await eintraege('q1');
    expect(q1.every(x => x.status === 'entwurf' && /Vorab-Freigabe greift nicht/.test(x.hinweis ?? ''))).toBe(true);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    // Schalter an, aber später wieder aus → nach dem Ausschalten wird nichts mehr ohne Klick freigegeben.
    await reiheFrei(pf);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
    expect((await POST({ aktion: 'reihen-schalter', an: false })).status).toBe(200);
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    expect((await eintraege('q2')).every(x => x.status === 'entwurf')).toBe(true);
    expect(server.gesendet).toHaveLength(2);
  });

  it('geänderter Text, Empfänger oder von Hand bearbeiteter Entwurf → Einzelklick', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    await reiheFrei(pf);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
    // Vorlage von Schritt 2 geändert (Wortlaut weicht vom freigegebenen ab).
    const seq = SEQ.map(s => (s.id === 'q2' ? { ...s, text: `${s.text}\n\nPS: neu` } : s));
    expect((await POST({ aktion: 'sequenz', kampagneId: 'kp-reihe', sequenz: seq })).status).toBe(200);
    // Doras Adresse geändert.
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', c => ({ kontakte: c!.kontakte.map(x => (x.id === 'c-dora-0004' ? { ...x, email: `dora.neu@kunde.${D}` } : x)) }));
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    const q2 = await eintraege('q2');
    expect(q2).toHaveLength(2);
    expect(q2.every(x => x.status === 'entwurf')).toBe(true);
    expect(q2.find(x => x.ziel.id === 'c-anna-0001')?.hinweis).toMatch(/Wortlaut/);
    expect(server.gesendet).toHaveLength(2);
  });

  it('Sicherheitsprüfung 20.12.: Wert in der Kartei nach dem Klick geändert → kein automatischer Versand, Einzelklick „Werte geändert“', async () => {
    const pf = await vorbereiten();
    await reiheFrei(pf);
    // Annas Vorname (Platzhalter {{anrede}}) ändert sich nach dem Klick, bevor der Entwurf entsteht.
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', c => ({ kontakte: c!.kontakte.map(x => (x.id === 'c-anna-0001' ? { ...x, vorname: 'Annabell' } : x)) }));
    await M.sequenzenFortschreiben(MONTAG);
    await M.reihenFreigeben(MONTAG);
    const q1 = await eintraege('q1');
    const anna = q1.find(x => x.ziel.id === 'c-anna-0001')!;
    expect(anna.status).toBe('entwurf');
    expect(anna.hinweis).toMatch(/Werte geändert/);
    expect(q1.find(x => x.ziel.id === 'c-dora-0004')?.status).toBe('freigegeben');
    expect((await M.versenden(MONTAG)).gesendet).toBe(1);
    expect(server.gesendet.map(g => g.roh.toString('utf8')).join('\n')).not.toMatch(/anna@kunde/);
  });

  it('Sicherheitsprüfung 20.12.: Fußzeile nach der Freigabe geändert → die vorab freigegebene Mail geht zurück zum Einzelklick', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    await reiheFrei(pf);
    expect((await eintraege('q1')).every(x => x.status === 'freigegeben' && x.freigabe?.vorab)).toBe(true);
    expect((await POST({ aktion: 'einstellungen', fusszeile: `${FUSS} · geändert` })).status).toBe(200);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    const q1 = await eintraege('q1');
    expect(q1.every(x => x.status === 'entwurf' && !x.freigabe && /Werte geändert/.test(x.hinweis ?? ''))).toBe(true);
    expect(server.gesendet).toHaveLength(0);
    // Ein neuer Klick mit dem neuen Stand gibt sie wieder frei.
    await reiheFrei(pf);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
  });

  it('Sicherheitsprüfung 20.12.: Altbestand ohne Werte-Abdrücke → nichts geht automatisch raus', async () => {
    const pf = await vorbereiten();
    await reiheFrei(pf);
    await M.aenderePost(b => ({ ...b, reihen: Object.fromEntries(Object.entries(b.reihen ?? {}).map(([id, r]) => { const { werte: _w, fuss: _f, ...rest } = r; return [id, rest]; })) }));
    await M.sequenzenFortschreiben(MONTAG);
    await M.reihenFreigeben(MONTAG);
    expect((await eintraege('q1')).every(x => x.status === 'entwurf' && /Werte geändert/.test(x.hinweis ?? ''))).toBe(true);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
  });

  it('Werbesperre, Art. 18 und Antwort stoppen — keine weitere Mail', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    await reiheFrei(pf);
    expect((await M.versenden(MONTAG)).gesendet).toBe(2);
    const anna = (await eintraege('q1')).find(x => x.ziel.id === 'c-anna-0001')!;
    // Anna antwortet.
    const spaeter = new Date(Date.now() + 120_000).toISOString();
    server.ablegen('INBOX', P.rohNachricht({ von: `Anna <anna@kunde.${D}>`, an: `vertrieb-kevin@firma.${D}`, betreff: `Re: ${anna.betreff}`, text: 'Gern.', messageId: `<antwort-1@kunde.${D}>`, inReplyTo: anna.gesendet!.messageId, datum: spaeter }), { am: spaeter });
    const { imapAbgleichen } = await import('@/lib/postfach/abgleich');
    await imapAbgleichen('kevin', pf, { erzwingen: true });
    // Dora bekommt eine Werbesperre.
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', c => ({ kontakte: c!.kontakte.map(x => (x.id === 'c-dora-0004' ? { ...x, werbesperre: { seit: '2026-11-03', grund: 'Widerspruch' } } : x)) }));
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    await M.motorImTakt(DIENSTAG, { sofort: true });
    // Nichts von Stufe 2 geht hinaus: Doras Ziel endet (Werbesperre), ein Entwurf für Anna wird mit „Antwort kam“ verworfen.
    const q2 = await eintraege('q2');
    expect(q2.every(x => x.status === 'verworfen')).toBe(true);
    expect(q2.some(x => x.ziel.id === 'c-dora-0004')).toBe(false);
    expect(server.gesendet).toHaveLength(2);
  });

  it('Art. 18 nach dem Vorab-Klick: kein Versand', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    await reiheFrei(pf);
    await db.updateJson<{ kontakte: Record<string, unknown>[] }>('kontakte', c => ({ kontakte: c!.kontakte.map(x => (x.id === 'c-anna-0001' ? { ...x, eingeschraenkt: { seit: '2026-11-02', grund: 'Art. 18', von: 'kevin' } } : x)) }));
    expect((await M.versenden(MONTAG)).gesendet).toBe(1);
    expect(server.gesendet.map(g => g.roh.toString('utf8')).join('\n')).not.toMatch(/anna@kunde/);
  });
});

describe('Gegenprüfung 20.12.: Spiegel, Rückfluss, Not-Aus', () => {
  const spiegelAlt = async (pf: string) => db.updateJson<Record<string, any>>('imap-stand--kevin', c => ({ v: 1, person: 'kevin', koepfe: c?.koepfe ?? {}, postfaecher: { ...(c?.postfaecher ?? {}), [pf]: { ...(c?.postfaecher?.[pf] ?? { ordner: {} }), at: '2000-01-01T00:00:00.000Z' } } })); // eslint-disable-line @typescript-eslint/no-explicit-any
  it('Spiegel des Absenders nicht frisch → keine Vorab-Freigabe, schon freigegebene Mails warten (nichts gesendet)', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    expect((await reiheFrei(pf)).status).toBe(200);
    await spiegelAlt(pf);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    expect((await eintraege('q1')).every(x => x.status === 'freigegeben' && /Antwort-Prüfung/.test(x.hinweis ?? ''))).toBe(true);
    expect(server.gesendet).toHaveLength(0);
  });
  it('Rückfluss gescheitert → der Takt gibt nichts frei und sendet keine Vorab-Mail', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    expect((await reiheFrei(pf)).status).toBe(200);
    expect(await M.reihenFreigeben(MONTAG, { rueckflussOk: false })).toEqual({ freigegeben: 0, einzeln: 0 });
    expect((await M.versenden(MONTAG, { rueckflussOk: false })).gesendet).toBe(0);
    expect(server.gesendet).toHaveLength(0);
  });
  it('Not-Aus nach der Vorab-Freigabe → schon freigegebene Mails gehen zurück in den Entwurf, nichts gesendet', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    expect((await reiheFrei(pf)).status).toBe(200);
    await db.saveJson('agenten-einstellung--h', { heads: {}, notAus: { seit: MONTAG.toISOString(), von: 'kevin' } });
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    expect((await eintraege('q1')).every(x => x.status === 'entwurf' && !x.freigabe)).toBe(true);
    expect(server.gesendet).toHaveLength(0);
  });
  it('Schalter nach der Vorab-Freigabe ausgeschaltet → ebenso Entwurf, nichts gesendet', async () => {
    const pf = await vorbereiten();
    await M.sequenzenFortschreiben(MONTAG);
    expect((await reiheFrei(pf)).status).toBe(200);
    expect((await POST({ aktion: 'reihen-schalter', an: false })).status).toBe(200);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    expect((await eintraege('q1')).every(x => x.status === 'entwurf')).toBe(true);
  });
});

describe('Kalt-Mail auf eigenes Risiko', () => {
  it('ohne „eigenes Risiko“ → 409; mit Schalter nur geschäftliche Adressen ohne Widerspruch, Herkunft vermerkt, Hinweis sichtbar', async () => {
    const pf = await vorbereiten();
    const alle = ['c-anna-0001', 'c-cora-0003', 'c-ida-0006', 'c-gina-0007', 'c-hans-0008', 'c-bert-0002', 'c-emil-0005'];
    await kampagneAnlegen({ kontaktIds: alle });
    expect((await reiheFrei(pf, { kalt: true })).status).toBe(409);
    await risikoAn();
    const r = await reiheFrei(pf, { kalt: true });
    expect(r.status, r.text).toBe(200);
    expect(r.d.kalt).toBe(2);
    expect(r.d.hinweis).toMatch(/§ 7 UWG, keine Rechtsberatung/);
    expect(r.d.herkunft).toEqual({ 'Recherche / Liste': 1, Veranstaltung: 1 });
    expect(Object.keys(r.d.draussen).join(' ')).toMatch(/Freemail/);
    expect(Object.keys(r.d.draussen).join(' ')).toMatch(/Widerspruch/);
    await M.sequenzenFortschreiben(MONTAG);
    await M.reihenFreigeben(MONTAG);
    const q1 = await eintraege('q1');
    expect(q1.map(x => x.ziel.id).sort()).toEqual(['c-anna-0001', 'c-cora-0003', 'c-ida-0006']);
    const cora = q1.find(x => x.ziel.id === 'c-cora-0003')!;
    expect(cora).toMatchObject({ kalt: true, herkunft: 'Recherche / Liste', status: 'freigegeben' });
    expect(cora.freigabe?.eigenesRisiko?.von).toBe('kevin');
    expect((await M.versenden(MONTAG)).gesendet).toBe(3);
    const g = await GET('/api/crm/kampagnen/motor?kampagneId=kp-reihe');
    expect(g.d.reihe.kalt.hinweis).toMatch(/Kalt-Mail auf eigenes Risiko/);
    // Freemail/Widerspruch bekamen nie etwas.
    const raus = server.gesendet.map(x => x.roh.toString('utf8')).join('\n');
    expect(raus).not.toMatch(/gmail\.com|hans@kunde|bert@kunde|emil@kunde/);
    // „eigenes Risiko“ wieder aus → die Kalt-Mails der nächsten Stufe gehen nicht.
    await db.saveJson('kampagne-funde--h', { funde: [], bekannt: [], einstellungen: {} });
    await M.motorImTakt(DONNERSTAG, { sofort: true });
    expect((await eintraege('q2')).map(x => x.ziel.id)).toEqual(['c-anna-0001']);
    expect(server.gesendet).toHaveLength(4);
  });

  it('Tageslimit je Kampagne (Einstellung) greift zusätzlich zur Grenze je Postfach', async () => {
    const pf = await vorbereiten();
    await kampagneAnlegen({ kontaktIds: ['c-cora-0003', 'c-ida-0006'] });
    await risikoAn();
    expect((await POST({ aktion: 'einstellungen', kaltJeKampagne: 1 })).status).toBe(200);
    expect((await reiheFrei(pf, { kalt: true })).status).toBe(200);
    await M.sequenzenFortschreiben(MONTAG);
    await M.reihenFreigeben(MONTAG);
    expect((await M.versenden(MONTAG)).gesendet).toBe(1);
    expect((await M.versenden(MONTAG)).gesendet).toBe(0);
    expect((await M.ladePost()).tage[`2026-11-02|kalt|kp-reihe`]).toBe(1);
    expect((await M.versenden(new Date('2026-11-03T09:00:00Z'))).gesendet).toBe(1);
  });

  it('Tageslimit insgesamt je Instanz', async () => {
    const pf = await vorbereiten();
    await kampagneAnlegen({ kontaktIds: ['c-cora-0003', 'c-ida-0006'] });
    await risikoAn();
    expect((await POST({ aktion: 'einstellungen', kaltGesamt: 1 })).status).toBe(200);
    await reiheFrei(pf, { kalt: true });
    await M.sequenzenFortschreiben(MONTAG);
    await M.reihenFreigeben(MONTAG);
    expect((await M.versenden(MONTAG)).gesendet).toBe(1);
    expect((await M.ladePost()).tage['2026-11-02|kalt|*']).toBe(1);
  });

  it('Kalt-Reihe mit mehr als vier Mails → 409', async () => {
    const pf = await vorbereiten();
    await risikoAn();
    const lang = [...SEQ, { ...SEQ[1], id: 'q4' }, { ...SEQ[1], id: 'q5' }];
    expect((await POST({ aktion: 'sequenz', kampagneId: 'kp-reihe', sequenz: lang })).status).toBe(200);
    expect((await reiheFrei(pf, { kalt: true })).status).toBe(409);
  });
});

describe('Kanal Instagram im Motor (19.12. spät)', () => {
  it('Instagram-Schritt legt nur ein Follow-up an — nichts im Mail-Stapel, nichts gesendet; Werbesperre → keins', async () => {
    const pf = await vorbereiten();
    await kampagneAnlegen({ kontaktIds: ['c-cora-0003', 'c-bert-0002'], sequenz: [{ id: 'ig1', tagAbstand: 0, kanal: 'instagram', leitfaden: 'Profil öffnen, selbst schreiben.' }] });
    await M.sequenzenFortschreiben(MONTAG);
    await reiheFrei(pf);
    await M.motorImTakt(MONTAG, { sofort: true });
    expect(await eintraege()).toHaveLength(0);
    expect(server.gesendet).toHaveLength(0);
    const fu = ((await (await import('@/lib/crm/speicher')).ladeCrm()).followups ?? []).filter(f => f.id.startsWith('fu-ks-'));
    expect(fu.map(f => f.kontaktId)).toEqual(['c-cora-0003']);
    expect(fu[0]).toMatchObject({ art: 'sonstig', quelle: 'kampagne' });
    expect(fu[0].text).toMatch(/Instagram: Profil öffnen und selbst schreiben\/folgen/);
  });
});
