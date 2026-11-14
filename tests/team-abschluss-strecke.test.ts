// ─── Wächter „Abschluss-Strecke Team-Konto + Brevo-Änderungen nur mit Freigabe“ (P5, 14.11.) ─────────────────────────────────────────
// Kevin 14.11.: „Die Jungs müssen sich perfekt durchklicken können … der Vertrag muss direkt sauber rausgehen“ — „sofort ein Ping an Brevo,
// dass der Lead auf gewonnen geht“ — „Nur MAKE Innovation für sie“ — „Jede Änderung in Brevo bedarf der Freigabe.“ Geprüft:
//   (a) die ganze Strecke als Team-Konto: Entwurf → stellen → senden → angenommen → Vertrag fertigstellen → senden → Unterschrift hochladen
//   (b) Unterschrift der Mails = UG_NAME (nie Personenname, nie Firmierung der Gesellschaft)
//   (c) Schalter AUS → Probelauf (nur Kennungen/Feldnamen, nichts an Brevo); Team sieht nur seine Gesellschaft; Sperren sieht es nie
//   (d) Schalter AN → direkt über den Ausgang: genau EIN PUT /contacts/{email} je Deal und Kontakt (idempotent, kein Ping-Pong)
//   (e) Schalter nur der Inhaber per Sitzung — Team-Konto 403, Dienstweg 403
//   (f) Werbesperre → Rückfrage; Art. 18 → sperrt; Vorlage mit Warnung → bleibt bei den Inhabern (Glocke)
// Eigener Datenordner, erfundene Werte, nachgebautes Brevo, kein Netz.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { brevoFake, FAKE_SCHLUESSEL, type BrevoFake } from './fixtures/brevo-fake';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-team-abschluss-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'dienst-test-team-abschluss', MAKE_OS_PEPPER: 'pruef-pepper-team-abschluss-0123456789', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_OHNE_APPLE: '1' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const glocke = vi.hoisted(() => [] as { titel: string; link: string; bezug?: string; von?: string }[]);
vi.mock('@/lib/crm/team-inhaber', () => ({ anInhaber: async (m: { titel: string; link: string; bezug?: string; von?: string }) => { glocke.push(m); return 1; } }));

const D = 'example.invalid';
const HAUS = 'haus-tas';
const J = '2026-10-01T08:00:00.000Z';
const FIRMIERUNG = 'Beispiel Abschluss GmbH';
const SPERRE = { seit: '2026-11-14', grund: 'Widerspruch' };
type H = (r: Request) => Promise<Response>;

const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', x: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@${D}`, name: `${sp} Testperson`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...x });
const ich = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', 'x-make-person': p });

let teamRoute: { GET: H; POST: H };
let brevoRoute: { GET: H; POST: H };
let vorlagenRoute: { POST: H };
let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let fake: BrevoFake;
const smtp: Record<string, unknown>[] = [];
const kontaktPut: { email: string; koerper: Record<string, unknown> }[] = [];
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Antwort = { status: number; text: string; d: Record<string, any> };
async function antwort(r: Response): Promise<Antwort> { const text = await r.text(); let d = {}; try { d = JSON.parse(text); } catch { /* PDF */ } return { status: r.status, text, d }; }
const team = async (body: Record<string, unknown>, kopf: Record<string, string> = ich('team')) => antwort(await teamRoute.POST(new Request('http://localhost/api/team/angebot', { method: 'POST', headers: kopf, body: JSON.stringify(body) })));
const teamGet = async (kopf: Record<string, string> = ich('team')) => antwort(await teamRoute.GET(new Request('http://localhost/api/team/angebot', { headers: kopf })));
const brevoPost = async (body: Record<string, unknown>, kopf: Record<string, string>) => antwort(await brevoRoute.POST(new Request('http://localhost/api/brevo', { method: 'POST', headers: kopf, body: JSON.stringify(body) })));
const brevoGet = async (q: string, kopf: Record<string, string>) => antwort(await brevoRoute.GET(new Request(`http://localhost/api/brevo${q}`, { headers: kopf })));
let n = 0;
const anfrageId = () => `anfrage-tas-${String(++n).padStart(6, '0')}`;

/** Ein Katalog-Angebot stellen und (optional) senden, dann annehmen → Vertragsentwurf. */
async function bisAngenommen(kontaktId: string, dealId: string, senden = true): Promise<{ angebotId: string; vertragId: string }> {
  const e = await team({ aktion: 'speichern', felder: { gesellschaft: 'ug', kontaktId, dealId }, produkt: { leistungId: 'l-ug' } });
  expect(e.status, e.text).toBe(200);
  expect(e.d.angebot.dealId).toBe(dealId);
  const s = await team({ aktion: 'stellen', id: e.d.angebot.id, stand: e.d.angebot.stand });
  expect(s.status, s.text).toBe(200);
  let stand = s.d.angebot.stand as string;
  if (senden) {
    const r = await team({ aktion: 'brevo-senden', id: s.d.angebot.id, anfrageId: anfrageId() });
    expect(r.status, r.text).toBe(200);
    stand = (await teamGet()).d.angebote.find((a: { id: string }) => a.id === s.d.angebot.id).stand;
  }
  const an = await team({ aktion: 'angenommen', id: s.d.angebot.id, stand });
  expect(an.status, an.text).toBe(200);
  return { angebotId: s.d.angebot.id, vertragId: an.d.vertragId };
}
async function vertragVonGet(id: string, kopf = ich('team')) {
  const g = await teamGet(kopf);
  return { v: g.d.vertraege.find((x: { id: string }) => x.id === id), wer: g.d.fertigstellen?.[id], g };
}
async function vorlagePruefen(loeschen = false) {
  const { vorlagenLaden } = await import('@/lib/vertraege/server');
  const { mitStand } = await import('@/lib/vertraege/server');
  const v = (await vorlagenLaden(HAUS)).vorlagen[0];
  const stand = (mitStand(v as never) as { stand?: string }).stand;
  const r = await antwort(await vorlagenRoute.POST(new Request('http://localhost/api/vertraege/vorlagen', { method: 'POST', headers: ich('inhaberin'), body: JSON.stringify({ aktion: 'pruefung', id: v.id, stand, am: '2026-10-01', ...(loeschen ? { loeschen: true } : {}) }) })));
  expect(r.status, r.text).toBe(200);
}
async function schalter(an: { gewonnen?: boolean; sperre?: boolean }, kopf: Record<string, string> = ich('inhaberin')) {
  const { ladeBrevoEinstellungen } = await import('@/lib/brevo/einstellungen-server');
  const { einstellungen, stand } = await ladeBrevoEinstellungen();
  return brevoPost({ aktion: 'einstellungen', einstellungen: { ...einstellungen, aenderungen: an }, stand }, kopf);
}
async function ausgangSenden() { return (await import('@/lib/brevo/ausgang-server')).ausgangSenden(); }
async function sperreSetzen(id: string) {
  const { aendereKontakte } = await import('@/lib/crm/kartei-schreiben');
  await aendereKontakte(cur => ({ ...cur!, kontakte: cur!.kontakte.map(k => (k.id === id ? { ...k, werbesperre: SPERRE } : k)) }));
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
    const m = (init.method ?? 'GET').toUpperCase();
    if (u.pathname.endsWith('/smtp/email') && m === 'POST') {
      smtp.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify({ messageId: `<tas-${++mid}@${D}>` }), { status: 201, headers: { 'content-type': 'application/json' } });
    }
    const k = /^\/v3\/contacts\/([^/]+)$/.exec(u.pathname);
    if (k && m === 'PUT') { kontaktPut.push({ email: decodeURIComponent(k[1]), koerper: JSON.parse(String(init.body)) }); return new Response(null, { status: 204 }); }
    return fake.fetch(url, init);
  });
  await db.saveJson('konten', { konten: [
    konto('k1', 'inhaberin', 'inhaber'),
    konto('k3', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['crm'] } }),
    konto('k4', 'teamb', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['kdv'], module: ['crm'] } }),
  ], einladungen: [] });
  const kt = (id: string, vorname: string, x: Record<string, unknown> = {}) =>
    ({ id, vorname, nachname: 'Probe', email: `${id}@kunde.${D}`, anrede: 'Sie', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-09-01', geaendertAm: '2026-09-01', firmaId: 'f-ug', ...x });
  await db.saveJson('kontakte', { kontakte: [
    kt('c-ute-ug', 'Ute'), kt('c-ws-ug', 'Wanda'), kt('c-a18-ug', 'Arno'), kt('c-neu1-ug', 'Nele'), kt('c-neu2-ug', 'Nora'),
  ] });
  const deal = (id: string, kontaktId: string) => ({
    id, titel: `Deal ${id}`, kontaktIds: [kontaktId], firmaId: 'f-ug', art: 'projekt', wert: { betrag: 1000, basis: 'einmal' }, stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: J, von: 'inhaberin' }],
    qualifizierung: { schmerz: 'ja', entscheider: 'ja', budget: 'offen', zeitpunkt: 'offen', wirkung: 'offen', alternative: 'offen' }, gesellschaft: 'ug', besitzer: 'inhaberin', angelegt: J, geaendert: J,
    naechsterSchritt: { text: 'Termin', datum: '2026-12-01' },
  });
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', {
    ...leererBestand(),
    firmen: [{ id: 'f-ug', name: 'Ute GmbH', rolle: 'zielkunde', geaendert: J }],
    chancen: [deal('ch-1', 'c-ute-ug'), deal('ch-2', 'c-ute-ug'), deal('ch-ws', 'c-ws-ug'), deal('ch-a18', 'c-a18-ug'), deal('ch-3', 'c-ute-ug')],
    leistungen: [{
      id: 'l-ug', name: 'Klarheitstag', typ: 'workshop', stufe: 'kern', preis: { betrag: 2500, einheit: 'pauschal' }, lieferumfang: [], gesellschaft: 'ug', status: 'aktiv', geaendert: J,
      preise: [{ id: 'pt-l-ug', art: 'fest', rolle: 'grund', betragCent: 250_000 }], angebot: { leistungstext: 'Leistung Klarheitstag — ein Tag.' },
    }],
  });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: FIRMIERUNG, strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', email: `info@${D}` }] });
  await db.saveJson('datenschutz-einrichtung', { verantwortlicher: { name: FIRMIERUNG, anschrift: 'Beispielweg 1, 12345 Musterstadt', mail: `datenschutz@${D}` } });
  teamRoute = (await import('../app/api/team/angebot/route')) as unknown as { GET: H; POST: H };
  brevoRoute = (await import('../app/api/brevo/route')) as unknown as { GET: H; POST: H };
  vorlagenRoute = (await import('../app/api/vertraege/vorlagen/route')) as unknown as { POST: H };
  const v = await antwort(await vorlagenRoute.POST(new Request('http://localhost/api/vertraege/vorlagen', { method: 'POST', headers: ich('inhaberin'), body: JSON.stringify({ aktion: 'speichern', felder: {
    titel: 'Beispielvertrag', art: 'dienstleistung', felder: [], paragraphen: [{ id: 'p-1', nr: '§ 1', titel: 'Gegenstand', text: '{{absender.firmierung}} erbringt Leistungen.' }],
  } }) })));
  expect(v.status, v.text).toBe(200);
  await vorlagePruefen(); // anwaltlich geprüft → keine Warnung beim Fertigstellen
}, 120_000);
afterAll(async () => {
  api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => undefined);
  rmSync(ordner, { recursive: true, force: true });
});

describe('Abschluss-Strecke als Team-Konto', () => {
  it('(e) Schalter nur der Inhaber per Sitzung: Team-Konto 403, Dienstweg 403, Probelauf-Sicht nur volle Mitglieder', async () => {
    expect((await schalter({ gewonnen: true }, ich('team'))).status).toBe(403);
    expect((await schalter({ gewonnen: true }, dienst('inhaberin'))).status).toBe(403);
    expect((await brevoPost({ aktion: 'probelauf-leeren' }, ich('team'))).status).toBe(403);
    expect((await brevoPost({ aktion: 'probelauf-leeren' }, dienst('inhaberin'))).status).toBe(403);
    expect((await brevoGet('?nur=probelauf', ich('team'))).status).toBe(403);
    expect((await brevoGet('?nur=probelauf', dienst('inhaberin'))).status).toBe(403);
    const { ladeBrevoEinstellungen } = await import('@/lib/brevo/einstellungen-server');
    expect((await ladeBrevoEinstellungen()).einstellungen.aenderungen).toBeUndefined(); // Vorgabe: alles aus
  });

  it('(a)(b)(c) ganze Strecke mit Schalter AUS: Probelauf statt Brevo, Unterschrift MAKE Innovation, Vertrag raus, Unterschrift hochgeladen', async () => {
    const { UG_NAME } = await import('@/lib/einheiten');
    const { strecke } = await import('@/lib/crm/team-strecke');
    const { angebotId, vertragId } = await bisAngenommen('c-ute-ug', 'ch-1');
    // Angebots-Mail: Unterschrift UG_NAME, nie die Person, nie die Firmierung.
    const mail = smtp.at(-1) as { sender: { name: string }; textContent?: string; htmlContent?: string };
    expect(mail.sender.name).toBe(UG_NAME);
    // Antworten gehen an die Person (replyTo) — im Text selbst steht nur UG_NAME.
    expect(`${mail.textContent}\n${mail.htmlContent}`).not.toContain('Testperson');
    expect(mail.textContent).toContain(`Mit freundlichen Grüßen\n${UG_NAME}`);
    // Gewonnen → Probelauf (Schalter aus), nichts an Brevo.
    expect(kontaktPut).toHaveLength(0);
    const p = await brevoGet('?nur=probelauf', ich('inhaberin'));
    expect(p.status, p.text).toBe(200);
    const gewonnen = p.d.eintraege.filter((e: { funktion: string; dealId?: string }) => e.funktion === 'gewonnen' && e.dealId === 'ch-1');
    expect(gewonnen).toHaveLength(1);
    expect(gewonnen[0]).toMatchObject({ kontaktId: 'c-ute-ug', gesellschaft: 'ug', grund: 'schalter-aus', felder: ['MAKE_STATUS', 'MAKE_GEWONNEN_AM'] });
    expect(p.text).not.toContain('@kunde'); // nur Kennungen und Feldnamen
    // Das Team-Konto sieht den Probelauf seiner Gesellschaft, Team B (kdv) nicht.
    const g0 = await teamGet();
    expect(g0.d.probelauf.map((e: { dealId?: string }) => e.dealId)).toContain('ch-1');
    expect((await teamGet(ich('teamb'))).d.probelauf).toEqual([]);
    // Vertragsentwurf: das Team stellt ihn fertig („Als Nächstes“ sagt es).
    const { v: v0, wer } = await vertragVonGet(vertragId);
    expect(wer).toBe('team');
    const a0 = g0.d.angebote.find((a: { id: string }) => a.id === angebotId);
    expect(strecke(a0, v0, wer).naechstes).toContain('Vertrag fertigstellen');
    const f = await team({ aktion: 'vertrag-fertigstellen', id: vertragId, stand: v0.stand });
    expect(f.status, f.text).toBe(200);
    expect(f.d.vertrag.status).toBe('fertig');
    expect(f.d.vertrag.nummer).toBeTruthy();
    expect(strecke(a0, f.d.vertrag, 'team').naechstes).toContain('Vertrag über Brevo senden');
    // Vertrags-Mail: Unterschrift UG_NAME.
    const vs = await team({ aktion: 'vertrag-brevo-vorschau', id: vertragId });
    expect(vs.status, vs.text).toBe(200);
    expect(vs.d.absender.name).toBe(UG_NAME);
    const raus = await team({ aktion: 'vertrag-brevo-senden', id: vertragId, anfrageId: anfrageId() });
    expect(raus.status, raus.text).toBe(200);
    const vm = smtp.at(-1) as { sender: { name: string }; textContent: string; htmlContent: string };
    expect(vm.sender.name).toBe(UG_NAME);
    expect(vm.textContent).toContain(`Viele Grüße\n${UG_NAME}`);
    expect(vm.textContent).not.toContain(`Viele Grüße\n${FIRMIERUNG}`);
    expect(`${vm.textContent}\n${vm.htmlContent}`).not.toContain('Testperson');
    const { v: v1 } = await vertragVonGet(vertragId);
    expect(strecke(a0, v1, 'team').naechstes).toContain('hochladen');
    // Unterschrift hochladen (multipart) → komplett.
    const form = new FormData();
    form.set('aktion', 'vertrag-unterschrift'); form.set('id', vertragId); form.set('stand', v1.stand);
    form.set('datei', new File([Buffer.from('%PDF-1.4\n% unterschrieben\n%%EOF\n')], 'unterschrieben.pdf', { type: 'application/pdf' }));
    const u = await antwort(await teamRoute.POST(new Request('http://localhost/api/team/angebot', { method: 'POST', headers: { 'x-make-user': 'team' }, body: form })));
    expect(u.status, u.text).toBe(200);
    expect(u.d.vertrag.status).toBe('unterschrieben');
    const s = strecke(a0, u.d.vertrag, 'team');
    expect(s.fertig).toBe(true);
    expect(s.schritte.every(x => x.stand === 'fertig' || x.stand === 'entfaellt')).toBe(true);
    // Fremder Vertrag / fremdes Konto: Team B sieht und lädt nichts hoch.
    expect((await team({ aktion: 'vertrag-fertigstellen', id: vertragId, stand: 'x' }, ich('teamb'))).status).toBe(404);
  });

  it('(c) Sperre mit Schalter AUS → Probelauf ohne Gesellschaft — Team-Konten sehen sie nie', async () => {
    await sperreSetzen('c-neu1-ug');
    const p = await brevoGet('?nur=probelauf', ich('inhaberin'));
    const sp = p.d.eintraege.filter((e: { funktion: string; kontaktId: string }) => e.funktion === 'sperre' && e.kontaktId === 'c-neu1-ug');
    expect(sp).toHaveLength(1);
    expect(sp[0].felder).toEqual(['emailBlacklisted']);
    expect(sp[0].gesellschaft).toBeUndefined();
    expect((await teamGet()).d.probelauf.some((e: { funktion: string }) => e.funktion === 'sperre')).toBe(false);
    expect(kontaktPut).toHaveLength(0);
  });

  it('(d) Schalter AN → genau EIN Ping „gewonnen“ an Brevo, auch bei erneutem Anstoß; Sperre direkt; kein Ping-Pong', async () => {
    const an = await schalter({ gewonnen: true, sperre: true });
    expect(an.status, an.text).toBe(200);
    const vorProbe = (await brevoGet('?nur=probelauf', ich('inhaberin'))).d.eintraege.length;
    await bisAngenommen('c-ute-ug', 'ch-2', false);
    await ausgangSenden();
    const ping = kontaktPut.filter(x => x.koerper.attributes);
    expect(ping).toHaveLength(1);
    expect(ping[0].email).toBe(`c-ute-ug@kunde.${D}`);
    expect(ping[0].koerper).toMatchObject({ attributes: { MAKE_STATUS: 'gewonnen' } });
    expect(String((ping[0].koerper.attributes as Record<string, string>).MAKE_GEWONNEN_AM)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    // Erneut anstoßen (gleicher Wechsel noch einmal gemeldet, zweiter Lauf) → kein zweiter Ping.
    const { gewonnenAusCrm, ohneBrevoSpiegel } = await import('@/lib/brevo/aenderung-freigabe');
    const crm = (await db.loadJson<{ chancen: { id: string; stufe: string; kontaktIds: string[]; gesellschaft: string; historie: { stufe: string; am: string }[] }[] }>('crm'))!;
    const ch2 = crm.chancen.find(c => c.id === 'ch-2')!;
    expect(ch2.stufe).toBe('gewonnen');
    await gewonnenAusCrm([{ ...ch2, stufe: 'angebot' }], [ch2]);
    await ausgangSenden(); await ausgangSenden();
    expect(kontaktPut.filter(x => x.koerper.attributes)).toHaveLength(1);
    // Mit Schalter an landet nichts Neues im Probelauf.
    expect((await brevoGet('?nur=probelauf', ich('inhaberin'))).d.eintraege.length).toBe(vorProbe);
    // Sperre: direkt; unter `ohneBrevoSpiegel` (Rückmeldung aus Brevo) kein Auftrag.
    await sperreSetzen('c-neu2-ug');
    await ausgangSenden();
    const gesperrt = kontaktPut.filter(x => x.koerper.emailBlacklisted === true);
    expect(gesperrt.map(x => x.email)).toEqual([`c-neu2-ug@kunde.${D}`]);
    const { aendereKontakte } = await import('@/lib/crm/kartei-schreiben');
    await ohneBrevoSpiegel(() => aendereKontakte(cur => ({ ...cur!, kontakte: cur!.kontakte.map(k => (k.id === 'c-ute-ug' ? { ...k, werbesperre: SPERRE } : k)) })));
    await ausgangSenden();
    expect(kontaktPut.filter(x => x.koerper.emailBlacklisted === true)).toHaveLength(1);
    await aendereKontakte(cur => ({ ...cur!, kontakte: cur!.kontakte.map(k => (k.id === 'c-ute-ug' ? { ...k, werbesperre: undefined } : k)) }));
  });

  it('(f) Werbesperre → Rückfrage, dann fertig; Art. 18 → gesperrt; Vorlage mit Warnung → bei den Inhabern (Glocke)', async () => {
    // Werbesperre (nach der Annahme gesetzt — vorher lässt „stellen“ sie gar nicht durch): erst 409 mit Rückfrage, mit „trotzdem“ fertig.
    const ws = await bisAngenommen('c-ws-ug', 'ch-ws', false);
    const k0 = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!;
    await db.saveJson('kontakte', { ...k0, kontakte: k0.kontakte.map(x => (x.id === 'c-ws-ug' ? { ...x, werbesperre: SPERRE } : x)) });
    const { v: vw } = await vertragVonGet(ws.vertragId);
    const r1 = await team({ aktion: 'vertrag-fertigstellen', id: ws.vertragId, stand: vw.stand });
    expect(r1.status).toBe(409);
    expect(r1.d.grund).toBe('werbesperre');
    const r2 = await team({ aktion: 'vertrag-fertigstellen', id: ws.vertragId, stand: vw.stand, trotzdemWerbesperre: true });
    expect(r2.status, r2.text).toBe(200);
    // Art. 18: nach der Annahme eingeschränkt → nichts fertiggestellt.
    const a18 = await bisAngenommen('c-a18-ug', 'ch-a18', false);
    const { v: va } = await vertragVonGet(a18.vertragId);
    const k = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!;
    await db.saveJson('kontakte', { ...k, kontakte: k.kontakte.map(x => (x.id === 'c-a18-ug' ? { ...x, eingeschraenkt: { seit: '2026-11-14', grund: 'Antrag', von: 'inhaberin' } } : x)) });
    const r3 = await team({ aktion: 'vertrag-fertigstellen', id: a18.vertragId, stand: va.stand });
    expect(r3.status).toBe(409);
    expect(r3.d.grund).toBe('eingeschraenkt');
    const { vertraegeLaden } = await import('@/lib/vertraege/server');
    expect((await vertraegeLaden(HAUS)).find(x => x.id === a18.vertragId)?.status).toBe('entwurf');
    // Vorlage ungeprüft → Warnung → die Inhaber stellen fertig (Glocke), nichts fertiggestellt.
    await vorlagePruefen(true);
    const w = await bisAngenommen('c-ute-ug', 'ch-3', false);
    const { v: vv } = await vertragVonGet(w.vertragId);
    glocke.length = 0;
    const r4 = await team({ aktion: 'vertrag-fertigstellen', id: w.vertragId, stand: vv.stand });
    expect(r4.status).toBe(409);
    expect(r4.d.grund).toBe('inhaber');
    expect(glocke).toHaveLength(1);
    expect(glocke[0]).toMatchObject({ bezug: `vf-${w.vertragId}`, von: 'team' });
    expect((await vertraegeLaden(HAUS)).find(x => x.id === w.vertragId)?.status).toBe('entwurf');
  });
});

describe('Strecke (rein)', () => {
  it('Entwurf ohne Abweichung → „Stellen“, mit Abweichung → „Freigabe anfragen“, wartend → wartet', async () => {
    const { strecke } = await import('@/lib/crm/team-strecke');
    expect(strecke({ status: 'entwurf', abweichungen: [], freigabeGilt: false } as never).naechstes).toContain('Stellen');
    expect(strecke({ status: 'entwurf', abweichungen: ['Rabatt'], freigabeGilt: false } as never).naechstes).toContain('Freigabe anfragen');
    const w = strecke({ status: 'entwurf', abweichungen: ['Rabatt'], freigabeGilt: false, freigabe: { angefragtAm: J } } as never);
    expect(w.schritte.find(s => s.id === 'freigabe')?.stand).toBe('wartet');
    const inh = strecke({ status: 'angenommen', abweichungen: [] } as never, { status: 'entwurf' } as never, 'inhaber');
    expect(inh.schritte.find(s => s.id === 'vertrag')?.stand).toBe('wartet');
    expect(strecke({ status: 'abgelehnt', abweichungen: [] } as never).fertig).toBe(true);
  });
});
