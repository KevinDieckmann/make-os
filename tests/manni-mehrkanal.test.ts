// ─── Manni: Mehrkanal-Ablauf je Leadgruppe (19.12. spät, lib/manni/mehrkanal*.ts) ─────────────────────────────────────────────────────────
// Geprüft: Schrittfolge → Sequenz des Motors (Instagram = Follow-up, Mail nur mit Wortlaut, keine Preise); Leadgruppe = Segment der Kartei; Zielliste
// ohne Art. 18 (fehlt ganz), ohne Werbesperre (Person und Betrieb, gezählt), ohne alte Kennung, bei Mails ohne Kreis A; je Schritt die Zahl, bei der er
// entsteht; das Werkzeug legt NUR eine Karte; frei wird sie allein per Klick aus der eigenen Sitzung (Dienstweg/Konto „nur Business“/andere Person 403,
// „Ändern & freigeben“ 409); der Klick legt die Kampagne (Kanal „mix“) über die Routen des Motors an — LinkedIn/Anruf werden Follow-ups, gesendet wird
// nichts; Modus Privat/fremder Haushalt bekommen nichts; die Touchpoint-Knöpfe der Follow-up-Runde gehen nur über Manni.
// Eigener Datenordner, erfundene Konten und Daten (@example.invalid); Modell und Senden gemockt.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-mk-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-mk';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

const inboxSenden = vi.fn(async () => ({ status: 200, body: { ok: true } }));
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const askText = vi.fn(async () => ({ ok: true, status: 200, text: '{}' }));
vi.mock('@/lib/anthropic', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/anthropic')>()), askText }));

import * as MK from '@/lib/manni/mehrkanal';
import { ABLAUF_ZUEGE } from '@/lib/ablauf/zuege';
import { bereicheFuer, MANNI_BEREICHE } from '@/lib/manni/werkzeug-wahl';
import { MODUS_INHALT } from '@/lib/manni/modus';

const HAUS = 'haus-mk';
const J = '2026-10-01T10:00:00.000Z';
const PF = 'pf-22222222-2222-4222-8222-222222222222';
const WERKZEUG = MK.MK_WERKZEUG;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const GRUEN = { lebensphase: 'kunde', hinweisBeiErhebung: { am: '2026-01-10', von: 'anna' } };
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const KONTAKTE = () => [
  kontakt('c-erika1', 'Erika', { ...GRUEN, telefon: '+49 30 1111111', linkedin: 'https://www.linkedin.com/in/beispiel-erika' }),
  kontakt('c-gustav1', 'Gustav', { telefon: '+49 30 2222222' }),
  kontakt('c-sperre1', 'Sven', { ...GRUEN, werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } }),
  kontakt('c-bausperre', 'Berta', { ...GRUEN, firmaId: 'f-gesperrt', firma: 'Gesperrt GmbH' }),
  kontakt('c-art18', 'Arne', { ...GRUEN, eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'anna' } }),
  kontakt('c-anton1', 'Anton', { ...GRUEN, kreis: 'A' }),
  kontakt('k-alt-1', 'Olga', { ...GRUEN }),
];
const SEGMENT = { id: 'seg-herbst', name: 'Herbst Leads', kriterien: {}, geaendert: J };
const MAIL = { tag: 5, art: 'mail', betreff: 'Kurz zu unserem Austausch', text: '{{anrede}},\n\nich melde mich kurz nach unserem Kontakt auf LinkedIn.\n\nBeste Grüße\n{{absender}}' };
const SCHRITTE = [{ tag: 0, art: 'linkedin_vernetzen' }, { tag: 3, art: 'anruf', leitfaden: 'Kurz vorstellen.' }, MAIL, { tag: 10, art: 'linkedin_nachricht', text: 'Danke fürs Vernetzen!' }];
const EINGABE = { leadgruppe: 'Herbst Leads', name: 'Herbst über drei Kanäle', ziel: 'Erstgespräche', schritte: SCHRITTE };

const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });
let db: typeof import('@/lib/store/local-db');
type Karte = import('@/lib/manni/stapel').Vorschlag;
const aus = async (werkzeug: string, eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(werkzeug, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const karten = async (): Promise<Karte[]> => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === WERKZEUG);
const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};
const standVon = async (id: string) => { const s = await import('@/lib/manni/stapel'); return s.vorschlagStand((await s.hole(id))!); };
const crmJetzt = async () => (await import('@/lib/crm/speicher')).ladeCrm();
const vorbereitet = async (eingabe: Record<string, unknown> = EINGABE, opt: Record<string, unknown> = {}) => {
  const lauf = await aus(WERKZEUG, eingabe, opt);
  expect(lauf.ok, lauf.text).toBe(true);
  return (await karten())[0];
};
const freigeben = async (v: Karte, kopf: Record<string, string> = sitzung('anna'), extra: Record<string, unknown> = {}) => stapelPost(kopf, { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id), ...extra });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied', { finanzRecht: 'business' }), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  await db.saveJson('tasks', { tasks: [], projects: [] });
  await db.saveJson(`gesellschaften--${HAUS}`, { gesellschaften: [{ id: 'ug', firmierung: 'Beispiel Betrieb GmbH', strasse: 'Beispielweg 1', plz: '12345', ort: 'Musterstadt', kurz: 'BSP' }] });
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
  rmSync(ordner, { recursive: true, force: true });
});
beforeEach(async () => {
  await stapelLeeren();
  inboxSenden.mockClear(); askText.mockClear();
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', branche: 'Maschinenbau', rolle: 'kunde', geaendert: J }, { id: 'f-gesperrt', name: 'Gesperrt GmbH', branche: 'Handel', rolle: 'kunde', werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' }, geaendert: J }], segmente: [SEGMENT, { id: 'seg-alt', name: 'Alt', kriterien: {}, geaendert: J, archiviertAm: J }] });
  await db.saveJson('kontakte', { kontakte: KONTAKTE() });
  await db.saveJson(`kampagnen-post--${HAUS}`, { eintraege: [], einstellungen: {}, tage: {}, ungueltig: [], willkommen: {}, gemeldet: {} });
  await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [{ id: PF, quelle: 'imap', bereich: 'ug', anzeigename: 'Probe Business', adresse: 'anna@example.invalid', angelegtAm: J }] });
});

describe('Schrittfolge und Leadgruppe (rein)', () => {
  it('LinkedIn vernetzen → Anruf → Mail → LinkedIn-Nachricht wird eine Sequenz des Motors mit Abständen; Touchpoints mit „nie automatisch“', () => {
    const r = MK.mkReiheAus({ schritte: SCHRITTE });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.r.sequenz.map(s => [s.id, s.kanal, s.tagAbstand])).toEqual([['lv1', 'linkedin', 0], ['a1', 'anruf', 3], ['m1', 'mail', 2], ['ln1', 'linkedin', 5]]);
    expect(r.r.sequenz[0].leitfaden).toMatch(/nie automatisch/);
    expect(r.r.sequenz[3].leitfaden).toMatch(/Danke fürs Vernetzen!/);
    expect(r.r.sequenz[2]).toMatchObject({ betreff: MAIL.betreff, text: MAIL.text });
  });
  it('Instagram-Schritt wird Follow-up (Kanal instagram, Leitfaden „nie automatisch“), nichts gesendet', () => {
    for (const art of ['instagram_nachricht', 'instagram']) {
      const i = MK.mkReiheAus({ schritte: [{ tag: 0, art, text: 'Hallo, danke fürs Folgen!' }] });
      expect(i.ok).toBe(true);
      if (!i.ok) continue;
      expect(i.r.sequenz).toHaveLength(1);
      expect(i.r.sequenz[0]).toMatchObject({ id: 'ig1', kanal: 'instagram' });
      expect(i.r.sequenz[0].betreff).toBeUndefined();
      expect(i.r.sequenz[0].text).toBeUndefined(); // kein Mail-Wortlaut → der Motor legt nur ein Follow-up an
      expect(i.r.sequenz[0].leitfaden).toMatch(/nie automatisch/);
      expect(i.r.sequenz[0].leitfaden).toMatch(/Hallo, danke fürs Folgen!/);
    }
  });
  it('Mail ohne Text, falscher Tag, zu viele Schritte → abgelehnt', () => {
    expect(MK.mkReiheAus({ schritte: [{ tag: 0, art: 'mail', betreff: 'x' }] }).ok).toBe(false);
    expect(MK.mkReiheAus({ schritte: [{ tag: -1, art: 'anruf' }] }).ok).toBe(false);
    expect(MK.mkReiheAus({ schritte: [{ tag: 0, art: 'anruf', text: 'x' }] }).ok).toBe(false);
    expect(MK.mkReiheAus({ schritte: Array.from({ length: MK.MK.schritte + 1 }, (_, n) => ({ tag: n, art: 'anruf' })) })).toMatchObject({ ok: false, klasse: 'grenze' });
  });
  it('Leadgruppe nur aus vorhandenen, nicht archivierten Segmenten', () => {
    const seg = [SEGMENT, { id: 'seg-alt', name: 'Alt', kriterien: {}, geaendert: J, archiviertAm: J }] as never;
    expect(MK.segmentFinden(seg, 'seg-herbst')).toMatchObject({ ok: true });
    expect(MK.segmentFinden(seg, 'herbst')).toMatchObject({ ok: true });
    expect(MK.segmentFinden(seg, 'Alt')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(MK.segmentFinden(seg, '')).toMatchObject({ ok: false, klasse: 'eingabe' });
  });
});

describe('Kaltakquise (rein, 23.12.)', () => {
  const KALT_ID = 'c-kalt-1';
  const kaltKontakt = (extra: Record<string, unknown> = {}) => kontakt(KALT_ID, 'Karla', { email: 'karla@beispiel-werke.de', ...extra }) as never;
  it('ohne kalt bleibt eine rote Mail-Ampel draußen, mit kalt nur eine geschäftliche Adresse ohne Widerruf', () => {
    expect(MK.mkKaltDrin(kaltKontakt(), 'karla@beispiel-werke.de', false)).toBe(false);
    expect(MK.mkKaltDrin(kaltKontakt(), 'karla@beispiel-werke.de', true)).toBe(true);
    expect(MK.mkKaltDrin(kaltKontakt(), 'karla@gmail.com', true)).toBe(false);
    expect(MK.mkKaltDrin(kaltKontakt({ einwilligungen: [{ kanal: 'mail', am: '2026-01-01', widerrufenAm: '2026-02-01' }] }), 'karla@beispiel-werke.de', true)).toBe(false);
  });
  it('Grenzen: ohne Mail, über vier Mails, je_tag über der Kalt-Grenze → abgelehnt, nie gekürzt', () => {
    expect(MK.mkKaltPruefen(0, 10, 30)).toMatchObject({ klasse: 'eingabe' });
    expect(MK.mkKaltPruefen(5, 10, 30)).toMatchObject({ klasse: 'grenze' });
    expect(MK.mkKaltPruefen(2, 31, 30)).toMatchObject({ klasse: 'grenze' });
    expect(MK.mkKaltPruefen(2, 30, 30)).toBeNull();
  });
  it('mkZiele mit kalt: Werbesperre und Art. 18 bleiben draußen, Kalt-Empfänger gezählt (einmal je Person)', () => {
    const crm = { firmen: [{ id: 'f-probe', name: 'Probe Werke', geaendert: J }], kampagnen: [], chancen: [], mandate: [] } as never;
    const liste = [kaltKontakt(), kaltKontakt({ id: 'c-kalt-2', werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' } })] as never;
    const plan = [{ tag: 0, art: 'mail' }, { tag: 5, art: 'mail' }] as never;
    const ohne = MK.mkZiele(liste, crm, { kriterien: {} } as never, '2026-12-23', plan);
    expect(ohne.kalt).toBeUndefined();
    const mit = MK.mkZiele(liste, crm, { kriterien: {} } as never, '2026-12-23', plan, undefined, { kalt: true });
    expect(mit.ids).toEqual([KALT_ID]);
    expect(mit.kalt?.anzahl).toBe(1);
    expect(mit.ausschluss.werbesperre).toBe(1);
  });
  it('Karte: Leitplanken wörtlich, ungültiges _kalt → keine Karte', () => {
    const r = MK.mkReiheAus({ schritte: [MAIL] });
    if (!r.ok) throw new Error('Reihe');
    const karte = { name: 'K', ziel: '', segment: 'seg-herbst', segmentName: 'Herbst', kontakte: [KALT_ID], ausschluss: '', erreichbar: '', sequenz: r.r.sequenz, plan: r.r.plan, jeTag: 20, postfach: PF, postfachName: 'P', kalt: { anzahl: 1, herkunft: { Recherche: 1 }, gesamt: 100 } } as never;
    const t = MK.mkNachher(karte);
    for (const w of [/EIGENES RISIKO/i, /Tageslimit 20/, /Abmeldelink/, /stoppen sofort/, /Vermerk/, /GANZE Mail-Reihe/]) expect(t).toMatch(w);
    const e = MK.mkEingabe(karte);
    expect(MK.mkKarteLesen({ eingabe: e })?.kalt?.anzahl).toBe(1);
    expect(MK.mkKarteLesen({ eingabe: { ...e, _kalt: { anzahl: -1, gesamt: 100 } } })).toBeNull();
  });
});

describe('Werkzeug — legt NUR eine Karte', () => {
  it('Karte mit Zielliste: Art. 18 fehlt ganz, Werbesperre (Person und Betrieb), alte Kennung, Kreis A draußen und gezählt; nichts angelegt, nichts gesendet', async () => {
    const v = await vorbereitet();
    expect(v.rechte).toBe('aussen');
    expect(v.bezug).toEqual({ art: 'mehrkanal', id: 'neu' });
    const k = MK.mkKarteLesen(v)!;
    expect(k.kontakte.slice().sort()).toEqual(['c-erika1', 'c-gustav1']);
    expect(k.ausschluss).toMatch(/2 × Werbesperre/);
    expect(k.ausschluss).toMatch(/1 × ältere Kennung/);
    expect(k.ausschluss).toMatch(/1 × engster Kreis/);
    expect(JSON.stringify(v)).not.toContain('c-art18');
    expect(JSON.stringify(v)).not.toContain('Arne');
    expect(k.erreichbar).toMatch(/Tag 0 LinkedIn vernetzen: 2/);
    // Gustav (unbekannt): Anruf und Mail ohne Rechtsgrundlage → übersprungen; die LinkedIn-Nachricht nur „vernetzen“.
    expect(k.erreichbar).toMatch(/Tag 3 Anruf: 1, 1 übersprungen/);
    expect(k.erreichbar).toMatch(/Tag 5 Mail: 1, 1 übersprungen/);
    expect(k.erreichbar).toMatch(/Tag 10 LinkedIn-Nachricht: 1, 1 nur vernetzen/);
    expect(k.postfach).toBe(PF);
    expect((await crmJetzt()).kampagnen).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('23.12.: kalt gewünscht, Schalter „eigenes Risiko“ aus → Vorlage für grüne Ampel mit Hinweis statt Ablehnung', async () => {
    const lauf = await aus(WERKZEUG, { ...EINGABE, kalt: true });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toMatch(/Schalter „Kalt-Mail auf eigenes Risiko“ ist aus/);
    const k = MK.mkKarteLesen((await karten())[0])!;
    expect(k.kalt).toBeUndefined();
  });
  it('ohne Mail kein Postfach und Kreis A bleibt drin', async () => {
    const v = await vorbereitet({ ...EINGABE, schritte: [{ tag: 0, art: 'linkedin_vernetzen' }, { tag: 2, art: 'anruf' }] });
    const k = MK.mkKarteLesen(v)!;
    expect(k.postfach).toBeUndefined();
    expect(k.kontakte).toContain('c-anton1');
  });
  it('Preis in der Mail, Empfänger/URL in der Eingabe, unbekannte Leadgruppe → keine Karte', async () => {
    expect((await aus(WERKZEUG, { ...EINGABE, schritte: [{ ...MAIL, text: 'Nur jetzt für 990 €.' }] })).ok).toBe(false);
    expect((await aus(WERKZEUG, { ...EINGABE, kontakte: ['c-erika1'] })).ok).toBe(false);
    expect((await aus(WERKZEUG, { ...EINGABE, instagram: 'beispiel' })).ok).toBe(false);
    expect((await aus(WERKZEUG, { ...EINGABE, leadgruppe: 'gibt es nicht' })).ok).toBe(false);
    expect(await karten()).toHaveLength(0);
  });
  it('Modus Privat, fremder Haushalt und Konto „nur Business“ bekommen keine Karte', async () => {
    expect((await aus(WERKZEUG, EINGABE, { sicht: 'privat' })).ok).toBe(false);
    expect((await aus(WERKZEUG, EINGABE, { person: 'gast' })).ok).toBe(false);
    expect((await aus(WERKZEUG, EINGABE, { person: 'ben' })).ok).toBe(false);
    expect(await karten()).toHaveLength(0);
  });
});

describe('Freigabe — nur der Klick aus der eigenen Sitzung', () => {
  it('Dienstweg 403, andere Person, Sitzung fehlt, „Ändern & freigeben“ 409 — nichts angelegt', async () => {
    const v = await vorbereitet();
    expect((await freigeben(v, dienst('anna'))).status).toBe(403);
    expect([403, 404]).toContain((await freigeben(v, sitzung('ben'))).status);
    const { MEHRKANAL_STAPEL_ART } = await import('@/lib/manni/mehrkanal-server');
    expect(await MEHRKANAL_STAPEL_ART.freigeben(v, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await MEHRKANAL_STAPEL_ART.freigeben(v, 'ben', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(await MEHRKANAL_STAPEL_ART.freigeben(v, 'anna', { sitzung: true, eingabe: { _kontakte: ['c-sperre1'] } })).toMatchObject({ ok: false, status: 409 });
    expect((await crmJetzt()).kampagnen).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
  });
  it('der Klick legt die Kampagne (Kanal mix, Segment) mit der Schrittfolge an — LinkedIn wird ein Follow-up, nichts wird gesendet', async () => {
    const v = await vorbereitet();
    const r = await freigeben(v);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const crm = await crmJetzt();
    const [k] = crm.kampagnen;
    expect(k).toMatchObject({ name: EINGABE.name, status: 'aktiv', kanal: 'mix', segmentId: 'seg-herbst' });
    expect(k.kontaktIds.slice().sort()).toEqual(['c-erika1', 'c-gustav1']);
    expect(k.notiz).toContain(v.id);
    expect(k.sequenz!.map(s => s.kanal)).toEqual(['linkedin', 'anruf', 'mail', 'linkedin']);
    const fus = (crm.followups ?? []).filter(f => f.quelle === 'kampagne');
    expect(fus.map(f => f.art)).toEqual(['linkedin', 'linkedin']);
    expect(fus.map(f => f.kontaktId).sort()).toEqual(['c-erika1', 'c-gustav1']);
    expect(inboxSenden).not.toHaveBeenCalled();
    const fertig = (await karten())[0];
    expect(fertig.status).toBe('freigegeben');
    expect(fertig.ergebnis).toMatch(/nie automatisch/);
    expect(fertig.ergebnis).toContain(k.id);
  });
  it('wer seit dem Vorbereiten eingeschränkt wurde (Art. 18), fällt heraus; alle weg → 409 und nichts angelegt', async () => {
    const v = await vorbereitet();
    const kk = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte;
    await db.saveJson('kontakte', { kontakte: kk.map(k => (k.id === 'c-erika1' || k.id === 'c-gustav1' ? { ...k, eingeschraenkt: { seit: '2026-12-19', grund: 'Antrag', von: 'anna' } } : k)) });
    expect((await freigeben(v)).status).toBe(409);
    expect((await crmJetzt()).kampagnen).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
  });
});

describe('Touchpoints und Werkzeug-Wahl', () => {
  it('Follow-up-Runde: LinkedIn/Instagram/Anruf öffnen gehen nur über Manni (füllt das Eingabefeld) — nie ein direkter Zug', () => {
    const z = ABLAUF_ZUEGE['followup-runde'];
    expect(z.find(x => x.id === 'oeffnen')?.weg).toBe('manni');
    // Der Satz geht an Manni (Bereich extern) — kein Öffnen-Befehl ohne Modell, kein Startbefehl.
    const satz = (z.find(x => x.id === 'oeffnen') as { satz: string }).satz;
    expect(bereicheFuer(satz)).toContain('extern');
    expect(z.find(x => x.id === 'erledigt')?.weg).toBe('zug');
  });
  it('Sätze zu Mehrkanal/Leadgruppe/Touchpoints bekommen das Werkzeug — nur im Modus Business', () => {
    for (const t of ['Lass uns die Leadgruppe Herbst über LinkedIn, Anruf und Mail angehen', 'Bau mir einen Mehrkanal-Ablauf', 'Erst LinkedIn vernetzen, dann anrufen, dann Mail', 'Wie kriegen wir die Touchpoints rein?'])
      expect(bereicheFuer(t), t).toContain('mehrkanal');
    expect(MANNI_BEREICHE.find(b => b.id === 'mehrkanal')?.werkzeuge).toEqual(expect.arrayContaining([WERKZEUG, 'extern_oeffnen']));
    expect(MODUS_INHALT.business.werkzeugBereiche.has('mehrkanal')).toBe(true);
    expect(MODUS_INHALT.privat.werkzeugBereiche.has('mehrkanal')).toBe(false);
  });
});
