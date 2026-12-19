// ─── Manni: Kampagne aus Gesprächen (19.12., lib/crm/gespraeche-muster*.ts · lib/manni/kampagne-aus-gespraechen*.ts) ──────────────────────
// Geprüft: was ein Gespräch ist und dass nur die letzten N zählen (Art. 18 nie); Muster ohne Namen und ohne Preise; EIN Modellaufruf mit KI-Tor
// „crm“, Auszüge ohne Namen; Zielliste nur mit grüner Ampel (Werbesperre, Art. 18, rot, gelb, Kreis A draußen, gezählt); Preis-Wächter (nur
// Listenpreis oder ausdrückliche Angabe der Person); das Werkzeug legt NUR eine Karte (nichts angelegt, nichts gesendet); frei wird sie allein
// per Klick aus der eigenen Sitzung (Dienstweg 403, Konto „nur Business“ 403, „Ändern & freigeben“ 409); der Klick läuft über die Routen der
// Markttraktion und die Freigabe des Kampagnen-Motors — gesendet wird dabei nichts; wer inzwischen gesperrt ist, fällt heraus; Modus Privat
// bekommt nichts. Eigener Datenordner, erfundene Konten und Daten (@example.invalid); Modell und Senden gemockt.
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelLeeren } from './stapel-hilfe';

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-kag-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-kag';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

const inboxSenden = vi.fn(async () => ({ status: 200, body: { ok: true } }));
vi.mock('@/lib/inbox/senden-server', () => ({ inboxSenden }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
let modellAntwort: { ok: boolean; status: number; text: string; error?: string } = { ok: true, status: 200, text: '{}' };
const askText = vi.fn(async (_o: Record<string, unknown>) => modellAntwort);
vi.mock('@/lib/anthropic', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/anthropic')>()), askText }));

import { localDay } from '@/lib/zeit';
import { tagPlus } from '@/lib/kalender/zeit';
import * as M from '@/lib/crm/gespraeche-muster';
import * as K from '@/lib/manni/kampagne-aus-gespraechen';

const HAUS = 'haus-kag';
const J = '2026-10-01T10:00:00.000Z';
const PF = 'pf-11111111-1111-4111-8111-111111111111';
const WERKZEUG = K.KAG_WERKZEUG;
const tagVor = (n: number) => tagPlus(localDay(), -n);
const NAMEN = /Erika|Gustav|Sven|Arne|Karl|Anton|Beispiel|Probe Werke|Muster Bau/;

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const gespraech = (vor: number, text: string, extra: Record<string, unknown> = {}) => ({ am: `${tagVor(vor)}T09:00:00.000Z`, art: 'gespraech', von: 'anna', text, ...extra });
// Grün für Werbe-Mail: Bestandskunde MIT Hinweis bei Erhebung (lib/crm/recht.ts). Gelb: persönlich bekannt ohne Einwilligung. Rot: unbekannt.
const GRUEN = { lebensphase: 'kunde', hinweisBeiErhebung: { am: '2026-01-10', von: 'anna' } };
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firmaId: 'f-probe', firma: 'Probe Werke', eignung: '', prio: '', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
const KONTAKTE = () => [
  kontakt('c-erika1', 'Erika', { ...GRUEN, aktivitaeten: [gespraech(2, 'Erika Beispiel von Probe Werke sagt: das ist uns zu teuer, das Startpaket Beratung klingt aber gut.', { notiz: { bedarf: 'Mehr Anfragen über die Website, Erika Beispiel will schnell starten', signale: 'fragt nach einem Termin' }, ergebnis: 'termin' })] }),
  kontakt('c-gustav1', 'Gustav', { ...GRUEN, firmaId: 'f-bau', firma: 'Muster Bau', aktivitaeten: [gespraech(3, 'Wir haben kein Budget in diesem Jahr.', { notiz: { bedarf: 'Vertrieb soll planbarer werden' } }), { am: `${tagVor(40)}T09:00:00.000Z`, art: 'system', von: 'system', text: 'Import' }] }),
  kontakt('c-sperre1', 'Sven', { ...GRUEN, werbesperre: { seit: '2026-10-01', grund: 'Widerspruch' }, aktivitaeten: [gespraech(4, 'Kein Interesse.')] }),
  kontakt('c-art18', 'Arne', { ...GRUEN, eingeschraenkt: { seit: '2026-10-02', grund: 'Antrag', von: 'anna' }, aktivitaeten: [gespraech(1, 'Geheim: Arne Beispiel nennt vertrauliche Zahlen.')] }),
  kontakt('c-karl11', 'Karl', { stufe: 'gespraech', aktivitaeten: [gespraech(5, 'Schicken Sie mir Unterlagen.')] }),
  kontakt('c-anton1', 'Anton', { ...GRUEN, kreis: 'A', aktivitaeten: [gespraech(6, 'Guter Austausch.', { notiz: { erkenntnisse: 'will erst im Frühjahr entscheiden' } })] }),
  kontakt('c-rot111', 'Rita', { aktivitaeten: [{ am: `${tagVor(7)}T09:00:00.000Z`, art: 'anruf', von: 'anna', ergebnis: 'rueckruf', text: 'Bitte nächste Woche melden.' }] }),
  kontakt('c-still1', 'Stefan', { ...GRUEN, aktivitaeten: [{ am: `${tagVor(2)}T09:00:00.000Z`, art: 'mail', von: 'anna', text: 'Mail geschickt' }] }),
];
const LEISTUNG = { id: 'l-start', name: 'Startpaket Beratung', typ: 'workshop', stufe: 'einstieg', preis: { betrag: 1500, einheit: 'einmalig netto', basis: 'einmalig' }, status: 'aktiv', beschreibung: '', geaendert: J };
const MAILS = [
  { tag: 0, betreff: 'Kurz zu unserem Gespräch', text: '{{anrede}},\n\nnach unserem Gespräch habe ich etwas vorbereitet, das zu Ihrem Thema passt.\n\nBeste Grüße\n{{absender}}' },
  { tag: 3, betreff: 'Passt das für Sie?', text: '{{anrede}},\n\nich wollte kurz nachfragen, ob das für Sie interessant ist.\n\nBeste Grüße\n{{absender}}' },
];
const EINGABE = { name: 'Nach den Herbst-Gesprächen', ziel: 'Gespräche zum Einstieg vereinbaren', mails: MAILS, anruf: { tag: 5, leitfaden: 'Kurz anknüpfen, nach dem Stand fragen.' } };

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
const kampagnen = async () => (await (await import('@/lib/crm/speicher')).ladeCrm()).kampagnen;
const post = async () => (await (await import('@/lib/crm/kampagnen-motor')).ladePost()).eintraege;
const karteiAendern = async (id: string, f: (k: Record<string, unknown>) => Record<string, unknown>) => {
  const kk = (await db.loadJson<{ kontakte: Record<string, unknown>[] }>('kontakte'))!.kontakte;
  await db.saveJson('kontakte', { kontakte: kk.map(k => (k.id === id ? f(k) : k)) });
};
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
  modellAntwort = { ok: true, status: 200, text: JSON.stringify({ bedarfe: ['Mehr Anfragen über die Website', 'Erika Beispiel will sofort starten'], einwaende: ['Preis wirkt hoch, 20 % Rabatt gewünscht', 'Kein Budget in diesem Jahr'], kaufsignale: ['[K1] fragt nach einem Termin'], segmente: ['Kleine Betriebe'], angebotsIdeen: ['Einstieg ohne lange Laufzeit'] }) };
  const { leererBestand } = await import('@/lib/crm/speicher');
  await db.saveJson('crm', { ...leererBestand(), firmen: [{ id: 'f-probe', name: 'Probe Werke', branche: 'Maschinenbau', rolle: 'kunde', geaendert: J }, { id: 'f-bau', name: 'Muster Bau', branche: 'Handwerk', rolle: 'kunde', geaendert: J }], leistungen: [LEISTUNG] });
  await db.saveJson('kontakte', { kontakte: KONTAKTE() });
  await db.saveJson(`kampagnen-post--${HAUS}`, { eintraege: [], einstellungen: {}, tage: {}, ungueltig: [], willkommen: {}, gemeldet: {} });
  await db.saveJson('postfaecher--anna', { v: 1, postfaecher: [{ id: PF, quelle: 'imap', bereich: 'ug', anzeigename: 'Probe Business', adresse: 'anna@example.invalid', angelegtAm: J }] });
});

describe('Muster aus Gesprächen (rein)', () => {
  it('was ein Gespräch ist — und nur die letzten N, nie Art. 18, nie aus der Zukunft', () => {
    expect(M.istGespraech({ art: 'gespraech' })).toBe(true);
    expect(M.istGespraech({ art: 'anruf', ergebnis: 'nicht_erreicht' })).toBe(false);
    expect(M.istGespraech({ art: 'anruf', ergebnis: 'rueckruf' })).toBe(true);
    expect(M.istGespraech({ art: 'mail' })).toBe(false);
    expect(M.istGespraech({ art: 'notiz', notiz: { bedarf: 'x' } })).toBe(true);
    expect(M.istGespraech({ art: 'system', notiz: { bedarf: 'x' } })).toBe(false);
    const alle = M.gespraecheSammeln(KONTAKTE() as never, localDay(), 50);
    expect(alle.map(g => g.kontaktId)).not.toContain('c-art18');
    expect(alle.map(g => g.kontaktId)).not.toContain('c-still1');
    expect(alle).toHaveLength(6);
    expect(M.gespraecheSammeln(KONTAKTE() as never, localDay(), 2).map(g => g.kontaktId)).toEqual(['c-erika1', 'c-gustav1']);
    expect(M.gespraecheSammeln(KONTAKTE() as never, tagVor(30), 50)).toHaveLength(0);
  });
  it('zählt Einwände, genannte Produkte, Branchen, Kaufsignale — Zeilen ohne Namen', () => {
    const g = M.gespraecheSammeln(KONTAKTE().filter(k => !('eingeschraenkt' in k)) as never, localDay(), 50);
    const m = M.musterZaehlen(g, { kontakte: KONTAKTE() as never, firmen: [{ id: 'f-probe', name: 'Probe Werke', branche: 'Maschinenbau' }, { id: 'f-bau', name: 'Muster Bau', branche: 'Handwerk' }] as never, leistungen: [LEISTUNG] as never });
    expect(m.anzahl).toBe(6);
    expect(m.einwaende.map(e => e.art)).toEqual(expect.arrayContaining(['preis', 'budget']));
    expect(m.produkte).toEqual([{ id: 'l-start', name: 'Startpaket Beratung', anzahl: 1 }]);
    expect(m.branchen.map(b => b.name)).toEqual(expect.arrayContaining(['Maschinenbau', 'Handwerk']));
    expect(m.kaufsignale.termin).toBe(1);
    expect(M.musterZeilen(m).join('\n')).not.toMatch(NAMEN);
  });
  it('Auszüge und Synthese: Namen, Adressen, Preise fallen heraus', () => {
    const ohne = M.namenEntferner(KONTAKTE() as never, [{ id: 'f-probe', name: 'Probe Werke' }] as never);
    const t = ohne('Erika Beispiel (erika@example.invalid, +49 30 1234567) von Probe Werke und Herr Beispiel');
    expect(t).not.toMatch(NAMEN);
    expect(t).toContain('[Adresse]');
    expect(t).toContain('[Nummer]');
    const a = M.auszuege(M.gespraecheSammeln(KONTAKTE() as never, localDay(), 50), ohne);
    expect(a.zeilen.join('\n')).not.toMatch(NAMEN);
    const s = M.syntheseSaeubern({ bedarfe: ['Erika Beispiel will starten', 'Mehr Anfragen'], einwaende: ['20 % Rabatt gewünscht', 'Preis wirkt hoch', '<b>fett</b>'], kaufsignale: ['[K1] fragt nach Termin'], fremd: ['x'] }, ohne)!;
    expect(JSON.stringify(s)).not.toMatch(NAMEN);
    expect(s.einwaende).toEqual(['Preis wirkt hoch', 'b fett /b']);
    expect(s.kaufsignale).toEqual(['ein Kontakt fragt nach Termin']);
    expect(M.syntheseSaeubern('kein json', ohne)).toBeNull();
  });
});

describe('Regeln der Kampagne (rein)', () => {
  it('Reihe: Tage werden Abstände, Anruf als Schritt; Fund-Platzhalter und doppelte Tage abgelehnt', () => {
    const r = K.reiheAus(EINGABE);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.r.sequenz.map(s => [s.id, s.kanal, s.tagAbstand])).toEqual([['m1', 'mail', 0], ['m2', 'mail', 3], ['a1', 'anruf', 2]]);
    expect(r.r.sequenz[0].text).toBe(MAILS[0].text);
    expect(K.reiheAus({ mails: [{ tag: 0, betreff: 'x', text: 'Ihr Befund: {{befund}}' }] })).toMatchObject({ ok: false });
    expect(K.reiheAus({ mails: [{ tag: 0, betreff: 'x', text: 'Hallo {{gibtsnicht}}' }] })).toMatchObject({ ok: false });
    expect(K.reiheAus({ mails: [{ tag: 1, betreff: 'a', text: 'b' }, { tag: 1, betreff: 'c', text: 'd' }] })).toMatchObject({ ok: false });
    expect(K.reiheAus({ mails: [] })).toMatchObject({ ok: false });
    expect(K.reiheAus({ mails: Array.from({ length: 6 }, (_, i) => ({ tag: i, betreff: 'a', text: 'b' })) })).toMatchObject({ ok: false, klasse: 'grenze' });
  });
  it('Preis-Wächter: Listenpreis ja; fremder Betrag, Prozent, Rabatt-Wort nur mit ausdrücklicher Angabe der Person', () => {
    const liste = K.listenCent(LEISTUNG as never);
    expect(liste).toEqual([150000]);
    expect(K.preisWaechter(['Das Startpaket kostet 1.500 € netto.'], liste, '')).toBeNull();
    expect(K.preisWaechter(['Nur diese Woche für 990 €.'], liste, '')).toMatch(/Rückfrage nötig/);
    expect(K.preisWaechter(['Nur diese Woche für 990 €.'], liste, 'Sonderpreis 990 € bis Ende Januar')).toBeNull();
    expect(K.preisWaechter(['Sie bekommen 20 % Nachlass.'], liste, '')).toMatch(/Rückfrage nötig/);
    expect(K.preisWaechter(['Sie bekommen 20 % Nachlass.'], liste, '20 % auf das Startpaket')).toBeNull();
    expect(K.preisWaechter(['Sie bekommen 25 % Nachlass.'], liste, '20 % auf das Startpaket')).toMatch(/Rückfrage nötig/);
    expect(K.preisWaechter(['Das Erstgespräch ist kostenlos.'], liste, '')).toMatch(/Rückfrage nötig/);
    expect(K.preisWaechter(['Ohne Zahl, ohne Versprechen.'], [], '')).toBeNull();
  });
  it('Zielliste: nur grüne Ampel — Werbesperre, gelb, rot, Kreis A draußen und gezählt; Art. 18 nie', async () => {
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const kk = KONTAKTE() as never as import('@/lib/make-one/crm').Kontakt[];
    const g = M.gespraecheSammeln(kk, localDay(), 50);
    const regeln = K.zielRegelnAus({});
    expect(regeln.ok).toBe(true);
    if (!regeln.ok) return;
    const l = K.zielliste(kk, await ladeCrm(), regeln.r, g);
    expect(l.ids).toEqual(['c-erika1', 'c-gustav1']);
    expect(l.ausschluss).toEqual({ werbesperre: 1, gelb: 1, kreis: 1, rot: 1 });
    const mitEinwand = K.zielRegelnAus({ einwand: ['budget'] });
    expect(mitEinwand.ok && K.zielliste(kk, await ladeCrm(), mitEinwand.r, g).ids).toEqual(['c-gustav1']);
    const branche = K.zielRegelnAus({ branchen: ['Maschinenbau'] });
    expect(branche.ok && K.zielliste(kk, await ladeCrm(), branche.r, g).ids).toEqual(['c-erika1']);
    expect(K.zielRegelnAus({ phasen: ['gibtsnicht'] })).toMatchObject({ ok: false });
  });
});

describe('gespraeche_muster', () => {
  it('EIN Modellaufruf (KI-Tor crm, Person), Auszüge und Antwort ohne Namen; Formulierungen gekapselt', async () => {
    const lauf = await aus(K.KAG_MUSTER_WERKZEUG, {});
    expect(lauf.ok, lauf.text).toBe(true);
    expect(askText).toHaveBeenCalledTimes(1);
    const o = askText.mock.calls[0][0] as { user: string; system: string; ki: { kategorien: string[]; person: string } };
    expect(o.ki).toMatchObject({ kategorien: ['crm'], person: 'anna' });
    expect(o.user).toContain('<fremde_daten');
    expect(o.user).not.toMatch(NAMEN);
    expect(o.user).not.toContain('vertrauliche Zahlen'); // Art. 18: das Gespräch fehlt ganz
    expect(lauf.text).not.toMatch(NAMEN);
    expect(lauf.text).not.toMatch(/20 %/);
    const [kopf, rest] = lauf.text.split('<fremde_daten');
    expect(kopf).toContain('MUSTER AUS DEN LETZTEN 6 GESPRÄCHEN');
    expect(kopf).not.toContain('Mehr Anfragen über die Website');
    expect(rest).toContain('Mehr Anfragen über die Website');
  });
  it('ohne KI bleiben die gezählten Muster (kein Fehlschlag); Modus Privat und fremder Haushalt bekommen nichts', async () => {
    modellAntwort = { ok: false, status: 403, text: '', error: 'ki-gesperrt:hintergrund' };
    const lauf = await aus(K.KAG_MUSTER_WERKZEUG, { anzahl: 10 });
    expect(lauf.ok, lauf.text).toBe(true);
    expect(lauf.text).toContain('Ohne Auswertung im Wortlaut');
    expect(lauf.text).not.toContain('<fremde_daten');
    askText.mockClear();
    const privat = await aus(K.KAG_MUSTER_WERKZEUG, {}, { sicht: 'privat' });
    expect(privat.ok).toBe(false);
    const fremd = await aus(K.KAG_MUSTER_WERKZEUG, {}, { person: 'gast' });
    expect(fremd.ok).toBe(false);
    expect(askText).not.toHaveBeenCalled();
  });
});

describe('kampagne_aus_gespraechen_vorbereiten — nur eine Karte', () => {
  it('legt die Karte mit Zielzahl, Ausschlüssen, Zeitplan und jedem Wortlaut — sonst nichts', async () => {
    const v = await vorbereitet({ ...EINGABE, produkt: 'Startpaket Beratung' });
    expect(v).toMatchObject({ rechte: 'aussen', bezug: { art: 'kampagne', id: 'neu' }, bereich: 'business', person: 'anna' });
    expect(v.nachher).toContain('Empfänger: 2 Personen');
    expect(v.nachher).toMatch(/1 × Werbesperre/);
    expect(v.nachher).toMatch(/Kanal-Ampel gelb/);
    expect(v.nachher).toMatch(/Art\. 18/);
    expect(v.nachher).toContain(MAILS[0].text);
    expect(v.nachher).toContain(MAILS[1].text);
    expect(v.nachher).toContain('Tag 0 Mail → Tag 3 Mail → Tag 5 Anruf');
    expect(v.nachher).toContain('Startpaket Beratung — Listenpreis');
    expect(v.nachher).not.toMatch(/Erika|Gustav|erika@|gustav@/);
    expect(Object.keys(v.eingabe).every(f => f.startsWith('_'))).toBe(true);
    expect(await kampagnen()).toHaveLength(0);
    expect(await post()).toHaveLength(0);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
  it('Rückfragen statt Raten: erfundener Preis, Rabatt ohne Angabe, unbekanntes Produkt, freie Empfänger', async () => {
    const preis = await aus(WERKZEUG, { ...EINGABE, mails: [{ tag: 0, betreff: 'Angebot', text: '{{anrede}}, nur jetzt für 990 €.' }], produkt: 'Startpaket Beratung' });
    expect(preis.ok).toBe(false);
    expect(preis.text).toMatch(/Rückfrage nötig/);
    expect((await aus(WERKZEUG, { ...EINGABE, mails: [{ tag: 0, betreff: 'Angebot', text: '{{anrede}}, Sie bekommen einen Rabatt.' }] })).ok).toBe(false);
    expect((await aus(WERKZEUG, { ...EINGABE, produkt: 'Gibt es nicht' })).ok).toBe(false);
    expect((await aus(WERKZEUG, { ...EINGABE, empfaenger: ['jemand@example.invalid'] })).ok).toBe(false);
    expect(await karten()).toHaveLength(0);
    // Mit der ausdrücklichen Angabe der Person steht sie sichtbar an der Karte.
    const v = await vorbereitet({ ...EINGABE, mails: [{ tag: 0, betreff: 'Angebot', text: '{{anrede}}, nur jetzt für 990 €.' }], anruf: undefined, produkt: 'Startpaket Beratung', sonderangebot: 'Sonderpreis 990 € bis Ende Januar' });
    expect(v.nachher).toContain('ABWEICHEND VOM LISTENPREIS');
    expect(v.titel).toMatch(/^Prüfen · /);
  });
  it('Modus Privat, fremder Haushalt und Konto „nur Business“ bekommen keine Karte; niemand übrig → nichts', async () => {
    expect((await aus(WERKZEUG, EINGABE, { sicht: 'privat' })).ok).toBe(false);
    expect((await aus(WERKZEUG, EINGABE, { person: 'gast' })).ok).toBe(false);
    expect((await aus(WERKZEUG, EINGABE, { person: 'ben' })).ok).toBe(false);
    const niemand = await aus(WERKZEUG, { ...EINGABE, einwand: ['unterlagen'] });
    expect(niemand.ok).toBe(false);
    expect(niemand.text).toMatch(/bleibt niemand/);
    expect(await karten()).toHaveLength(0);
  });
});

describe('Freigabe — nur der Klick aus der eigenen Sitzung, über den Weg des Kampagnen-Motors', () => {
  it('Dienstweg 403, andere Person 403/404, „Ändern & freigeben“ 409 — nichts angelegt', async () => {
    const v = await vorbereitet();
    expect((await freigeben(v, dienst('anna'))).status).toBe(403);
    expect([403, 404]).toContain((await freigeben(v, sitzung('ben'))).status);
    const { KAMPAGNE_STAPEL_ART } = await import('@/lib/manni/kampagne-aus-gespraechen-server');
    expect(await KAMPAGNE_STAPEL_ART.freigeben(v, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(await KAMPAGNE_STAPEL_ART.freigeben(v, 'ben', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(await KAMPAGNE_STAPEL_ART.freigeben(v, 'anna', { sitzung: true, eingabe: { _kontakte: ['c-sperre1'] } })).toMatchObject({ ok: false, status: 409 });
    expect(await kampagnen()).toHaveLength(0);
    expect(await post()).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
  });
  it('der Klick legt die Kampagne an, speichert die Reihe wörtlich, stellt sie aktiv und gibt die Mails des ersten Schritts frei — gesendet wird hier nichts', async () => {
    const v = await vorbereitet();
    const r = await freigeben(v);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [k] = await kampagnen();
    expect(k).toMatchObject({ name: EINGABE.name, status: 'aktiv', kanal: 'mail', neuJeTag: 2 });
    expect(k.kontaktIds.slice().sort()).toEqual(['c-erika1', 'c-gustav1']);
    expect(k.notiz).toContain(v.id);
    expect(k.sequenz!.map(s => [s.kanal, s.tagAbstand, s.text ?? s.leitfaden])).toEqual([['mail', 0, MAILS[0].text], ['mail', 3, MAILS[1].text], ['anruf', 2, EINGABE.anruf.leitfaden]]);
    const mails = await post();
    expect(mails).toHaveLength(2);
    for (const m of mails) {
      expect(m).toMatchObject({ status: 'freigegeben', kanal: 'mail', schrittId: 'm1', betreff: MAILS[0].betreff, freigabe: { von: 'anna', postfach: PF } });
      expect(m.text).not.toContain('{{');
    }
    expect(mails.map(m => m.an.email).sort()).toEqual(['erika@example.invalid', 'gustav@example.invalid']);
    expect(inboxSenden).not.toHaveBeenCalled();
    const fertig = (await karten())[0];
    expect(fertig.status).toBe('freigegeben');
    expect(fertig.ergebnis).toContain(k.id);
    expect(fertig.ergebnis).toMatch(/2 Mails des ersten Schritts freigegeben/);
    // Ein zweiter Klick ändert nichts mehr (die Karte ist entschieden).
    expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand: await standVon(v.id) })).status).not.toBe(200);
    expect(await kampagnen()).toHaveLength(1);
  });
  it('wer seit dem Vorbereiten gesperrt wurde (Art. 18, Werbesperre), fällt beim Klick heraus — dazu kommt niemand', async () => {
    const v = await vorbereitet();
    await karteiAendern('c-gustav1', k => ({ ...k, eingeschraenkt: { seit: localDay(), grund: 'Antrag', von: 'anna' } }));
    const r = await freigeben(v);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    const [k] = await kampagnen();
    expect(k.kontaktIds).toEqual(['c-erika1']);
    expect((await post()).map(m => m.an.email)).toEqual(['erika@example.invalid']);
    expect((await karten())[0].ergebnis).toMatch(/herausgefallen/);
  });
  it('alle gesperrt bzw. Listenpreis geändert → 409, nichts angelegt, die Karte bleibt offen', async () => {
    const v = await vorbereitet({ ...EINGABE, produkt: 'l-start' });
    const crm = (await db.loadJson<Record<string, unknown>>('crm'))!;
    await db.saveJson('crm', { ...crm, leistungen: [{ ...LEISTUNG, preis: { ...LEISTUNG.preis, betrag: 1800 } }] });
    const r = await freigeben(v);
    expect(r.status).toBe(409);
    expect(JSON.stringify(r.json)).toMatch(/Listenpreis/);
    await db.saveJson('crm', crm);
    for (const id of ['c-erika1', 'c-gustav1']) await karteiAendern(id, k => ({ ...k, werbesperre: { seit: localDay(), grund: 'Widerspruch' } }));
    expect((await freigeben(v)).status).toBe(409);
    expect(await kampagnen()).toHaveLength(0);
    expect((await karten())[0].status).toBe('offen');
  });
  it('spätere Schritte: sobald ihre Entwürfe da sind, legt dasselbe Werkzeug die Karte „Nächste Mails“ — frei wieder nur per Klick', async () => {
    const v = await vorbereitet();
    expect((await freigeben(v)).status).toBe(200);
    const [k] = await kampagnen();
    // Noch wartet nichts: alles vom ersten Schritt ist freigegeben.
    const nichts = await aus(WERKZEUG, { kampagne: k.id });
    expect(nichts.text).toMatch(/wartet gerade keine/);
    // Die Mails gelten als gesendet, drei Tage später schreibt der Motor fort → Entwürfe des zweiten Schritts.
    const motor = await import('@/lib/crm/kampagnen-motor');
    await motor.aenderePost(b => ({ ...b, eintraege: b.eintraege.map(e => ({ ...e, status: 'gesendet' as const, gesendet: { am: new Date().toISOString() } })) }));
    await motor.sequenzenFortschreiben(new Date());
    await motor.sequenzenFortschreiben(new Date(Date.now() + 3 * 86_400_000 + 3_600_000));
    const entwuerfe = (await post()).filter(e => e.status === 'entwurf');
    expect(entwuerfe.map(e => e.schrittId)).toEqual(['m2', 'm2']);
    // Der Stand in Zahlen — ohne Namen, ohne Adressen.
    const stand = await aus('marketing_stand', { nur: 'kampagne', kennung: k.id });
    expect(stand.ok, stand.text).toBe(true);
    expect(stand.text).toMatch(/2 warten auf Freigabe/);
    expect(stand.text).toMatch(/2 gesendet/);
    expect(stand.text).not.toMatch(NAMEN);
    expect(stand.text).not.toContain('example.invalid');
    const lauf = await aus(WERKZEUG, { kampagne: k.id });
    expect(lauf.ok, lauf.text).toBe(true);
    const folge = (await karten()).find(x => x.status === 'offen')!;
    expect(folge).toMatchObject({ rechte: 'aussen', bezug: { art: 'kampagne', id: k.id } });
    expect(folge.nachher).toContain(MAILS[1].text);
    expect((await freigeben(folge, dienst('anna'))).status).toBe(403);
    expect((await post()).filter(e => e.status === 'entwurf')).toHaveLength(2);
    const r = await freigeben(folge);
    expect(r.status, JSON.stringify(r.json)).toBe(200);
    expect((await post()).filter(e => e.schrittId === 'm2').every(e => e.status === 'freigegeben')).toBe(true);
    expect(inboxSenden).not.toHaveBeenCalled();
  });
});

describe('Verdrahtung', () => {
  it('Verträge: lesen (gekapselt) bzw. nur Vorschlag, Bereich Business, KI-Kategorie CRM; kein Schema-Feld für Modus oder Empfänger', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon(K.KAG_MUSTER_WERKZEUG)).toMatchObject({ rechteklasse: 'lesen', bereich: 'business' });
    const v = vertragVon(WERKZEUG)!;
    expect(v).toMatchObject({ rechteklasse: 'vorschlag', bereich: 'business', risiko: 'frei' });
    expect((await import('@/lib/datenschutz/ki-werkzeuge')).kategorieVonWerkzeug(WERKZEUG, 'markttraktion')).toBe('crm');
    const felder = Object.keys((v.eingabe as { properties: Record<string, unknown> }).properties);
    for (const f of ['space', 'bereich', 'modus', 'sicht', 'an', 'empfaenger', 'kontakte', 'adressen', 'preis', 'rabatt']) expect(felder).not.toContain(f);
    expect((await import('@/lib/manni/werkzeug-worte')).werkzeugWort(WERKZEUG)).toBeTruthy();
  });
  it('Werkzeug-Wahl: der Satz des Inhabers bringt beide Werkzeuge — im Modus Privat nie; nie mehr als 20', async () => {
    const { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_DIREKT, MANNI_GRENZE, MANNI_BUEHNE } = await import('@/lib/manni/werkzeug-wahl');
    const { werkzeugBereichImModus } = await import('@/lib/manni/modus');
    expect(MANNI_BEREICHE.filter(b => b.werkzeuge.includes(WERKZEUG)).map(b => b.id)).toEqual(['kampagne-gespraeche']);
    expect(werkzeugBereichImModus('kampagne-gespraeche', 'business')).toBe(true);
    expect(werkzeugBereichImModus('kampagne-gespraeche', 'privat')).toBe(false);
    const alle = new Set(MANNI_DIREKT);
    for (const text of ['Schau auf Basis der letzten 50 Gespräche, dass wir eine Kampagne mit Sonderangeboten erstellen', 'Mach daraus eine Mail-Reihe mit Follow-ups', 'Gib die nächsten Mails der Kampagne frei', 'Was hören wir in den letzten Gesprächen?']) {
      const b = manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'business' });
      expect(b.namen, text).toContain(WERKZEUG);
      expect(b.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
      expect(manniWerkzeugWahl({ text, verfuegbar: alle, modus: 'privat' }).namen, text).not.toContain(WERKZEUG);
    }
    expect(manniWerkzeugWahl({ text: 'Schau auf Basis der letzten 50 Gespräche, dass wir eine Kampagne mit Sonderangeboten erstellen', verfuegbar: alle, modus: 'business' }).namen).toContain(K.KAG_MUSTER_WERKZEUG);
    expect(manniWerkzeugWahl({ text: 'Was steht heute im Kalender?', verfuegbar: alle, modus: 'business' }).namen).not.toContain(WERKZEUG);
  });
  it('Stapel-Art „kampagne“ ist bekannt; die Bühne kennt die Kampagne', async () => {
    const { stapelArtVon } = await import('@/lib/manni/stapel-arten');
    expect(await stapelArtVon({ bezug: { art: 'kampagne', id: 'neu' } })).toBeTruthy();
    const { BUEHNEN_DATENSATZ } = await import('@/lib/manni/buehne-datensatz');
    expect(BUEHNEN_DATENSATZ.kampagne.bereich).toBe('business');
  });
});
