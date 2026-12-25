// ─── Manni: Termine komplett über den Stapel — vorschlagen, verschieben, absagen (18.12., lib/manni/termin-werkzeug.ts) ───────────
// Geprüft: die Werkzeuge schreiben nie in den Kalender (nur Karte bzw. lesen); die Karte trägt die Rechteklasse der Wirkung (mit Gästen
// `aussen`, Absagen `loeschen`, sonst `intern`); außen/Löschen nur per Klick aus der eigenen Sitzung (nie Dienstweg, Kanal, Wort); auf
// das Ja läuft die Termin-Route wie ein Klick (mit Stand, `einladungBestaetigt` nur mit Gästen); nur eigene Einzeltermine; Teilnehmer nur
// aus Kartei/Haushalt; Sicht Privat bekommt nichts aus Business; fremder Haushalt 403.
// Eigener Datenordner, erfundene Konten/Kontakte/Termine; Kalender-Leser und Termin-Route sind gemockt (kein iCloud, keine Einladung).
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { ablageRoh, stapelLeeren } from './stapel-hilfe';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-termine-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-termine-karte';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

const tag = (plus: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(Date.now() + plus * 86_400_000));
const MORGEN = tag(1), UEBERMORGEN = tag(2);

// Kalender: „Firma Anna“ = Google-Kalender von anna (Business), „Privat Anna“ = ihr Fach (Privat), „Gemeinsam“ = beide.
const EINST = { kalender: { anna: 'Privat Anna', ben: 'Privat Ben', beide: 'Gemeinsam' }, space: { 'Firma Anna': 'business', 'Firma Ben': 'business' }, google: { 'Firma Anna': 'anna', 'Firma Ben': 'ben' } };
const termin = (id: string, kalender: string, titel: string, extra: Record<string, unknown> = {}) => ({
  id, uid: id.split('|')[1], href: '', titel, start: `${MORGEN}T10:00:00`, ende: `${MORGEN}T11:00:00`, ganztags: false, kalender, kalenderId: kalender, serie: false, mitTeilnehmern: false,
  bearbeitbar: true, art: 'termin', beschaeftigt: true, sichtbarkeit: 'standard', stand: `etag-${id}`, ...extra,
});
const T_FIRMA = 'firma|u-1', T_GAESTE = 'firma|u-2', T_PRIVAT = 'privat|u-3', T_BEN = 'firmaben|u-4', T_SERIE = 'firma|u-5', T_GEMEINSAM = 'gem|u-6';
let termine: ReturnType<typeof termin>[] = [];
const frisch = () => [
  termin(T_FIRMA, 'Firma Anna', 'Abstimmung Angebot'),
  termin(T_GAESTE, 'Firma Anna', 'Kundengespräch', { mitTeilnehmern: true, teilnehmer: [{ email: 'gast@beispiel.invalid', status: 'offen' }], start: `${MORGEN}T14:00:00`, ende: `${MORGEN}T15:00:00` }),
  termin(T_PRIVAT, 'Privat Anna', 'Zahnarzt', { wer: 'anna' }),
  termin(T_BEN, 'Firma Ben', 'Termin von Ben'),
  termin(T_SERIE, 'Firma Anna', 'Wochenrunde', { serie: true }),
  termin(T_GEMEINSAM, 'Gemeinsam', 'Belegt', { maskiert: true, wer: 'beide' }),
];
const termineFuerManni = vi.fn(async (person: string) => ({ termine: person === 'gast' ? [] : termine, stand: 'x', quelle: 'icloud', einstellungen: EINST }));
vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni }));

type Aufruf = { methode: string; url: string; kopf: Record<string, string>; body: Record<string, unknown> | null };
let aufrufe: Aufruf[] = [];
let antwort: { status: number; json: Record<string, unknown> } = { status: 200, json: { ok: true, uid: 'u-neu', gaeste: 0 } };
const route = (methode: string) => async (req: Request) => {
  aufrufe.push({ methode, url: req.url, kopf: Object.fromEntries(req.headers.entries()), body: methode === 'DELETE' ? null : await req.json() as Record<string, unknown> });
  return new Response(JSON.stringify(antwort.json), { status: antwort.status, headers: { 'content-type': 'application/json' } });
};
vi.mock('@/app/api/kalender/termin/route', () => ({ POST: route('POST'), PATCH: route('PATCH'), DELETE: route('DELETE') }));
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));

const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt = 'haus') => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt });
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });
const K_OK = 'c-11111111-aaaa', K_GESPERRT = 'c-22222222-bbbb', K_OHNE = 'c-33333333-cccc';

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'ben', 'mitglied'), konto('k3', 'gast', 'mitglied', 'anderer-haushalt')], einladungen: [] });
  // Dieselbe Zuordnung Kalender → Bereich wie im gemockten Leser (der Stapel liest den Bereich der Karte aus den Einstellungen).
  await db.saveJson('kalender-einstellungen', { space: EINST.space });
  await db.saveJson('kontakte', { kontakte: [
    { id: K_OK, vorname: 'Erika', nachname: 'Beispiel', email: 'erika@beispiel.invalid', stufe: 'lead' },
    { id: K_GESPERRT, vorname: 'Otto', nachname: 'Gesperrt', email: 'otto@beispiel.invalid', stufe: 'lead', eingeschraenkt: true },
    { id: K_OHNE, vorname: 'Ohne', nachname: 'Adresse', stufe: 'lead' },
  ] });
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));
beforeEach(async () => { await stapelLeeren(); termine = frisch(); aufrufe = []; antwort = { status: 200, json: { ok: true, uid: 'u-neu', gaeste: 0 } }; });

const aus = async (name: string, eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus(name, eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
const vor = (eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => aus('termin_vorbereiten', eingabe, opt);
const karten = async () => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === 'termin_vorbereiten');
const stapelPost = async (headers: Record<string, string>, body: Record<string, unknown>) => {
  const { POST } = await import('@/app/api/manni/stapel/route');
  const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers, body: JSON.stringify(body) }));
  return { status: r.status, json: await r.json() as Record<string, unknown> };
};
const standVon = async (id: string) => { const s = await import('@/lib/manni/stapel'); return s.vorschlagStand((await s.hole(id))!); };
const ja = async (id: string, headers: Record<string, string> = sitzung('anna'), extra: Record<string, unknown> = {}) => stapelPost(headers, { id, entscheidung: 'freigeben', stand: await standVon(id), ...extra });
const NEU = { aktion: 'anlegen', titel: 'Erstgespräch', date: UEBERMORGEN, startMin: 600, dauerMin: 45, ort: 'Videocall' };

describe('Verträge und Werkzeug-Wahl', () => {
  it('lesen bzw. nur Vorschlag — nie eine eigene Schreibklasse; Schema, Register, Kategorie Kalender', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    expect(vertragVon('termine_lesen')!.rechteklasse).toBe('lesen');
    expect(vertragVon('termin_vorbereiten')!.rechteklasse).toBe('vorschlag');
    expect((await import('@/lib/manni/fremd')).FREMD_WERKZEUGE.termine_lesen).toBe('kalender');
    const defs = (await import('@/lib/manni/werkzeug-defs')).werkzeugDefs();
    expect(defs.has('termine_lesen') && defs.has('termin_vorbereiten')).toBe(true);
    expect((await import('@/lib/datenschutz/ki-werkzeuge')).kategorieVonWerkzeug('termin_vorbereiten', 'kalender')).toBe('kalender');
  });
  it('„Verschieb den Termin …“ / „Sag den Termin ab“ bieten die Werkzeuge an — nie mehr als 20', async () => {
    const { manniWerkzeugWahl, MANNI_DIREKT, MANNI_GRENZE } = await import('@/lib/manni/werkzeug-wahl');
    for (const text of ['Verschieb den Termin morgen auf 15 Uhr', 'Sag das Meeting ab', 'Lade sie zu einem Treffen am Freitag ein']) {
      const w = manniWerkzeugWahl({ text, verfuegbar: new Set(MANNI_DIREKT) });
      expect(w.namen, text).toEqual(expect.arrayContaining(['termin_vorbereiten', 'termine_lesen']));
      expect(w.namen.filter(n => n !== 'ansicht_zeigen' && n !== 'aktion_vorbereiten' && n !== 'bereich_anfordern' && n !== 'rueckfrage_stellen').length).toBeLessThanOrEqual(MANNI_GRENZE);
    }
  });
  it('terminRechte: Gäste = außen, Absagen = löschen, sonst intern', async () => {
    const { terminRechte } = await import('@/lib/manni/termin-werkzeug');
    expect([terminRechte('anlegen', 0), terminRechte('verschieben', 0), terminRechte('absagen', 0), terminRechte('anlegen', 2), terminRechte('verschieben', 1), terminRechte('absagen', 1)]).toEqual(['intern', 'intern', 'loeschen', 'aussen', 'aussen', 'aussen']);
  });
});

describe('termine_lesen', () => {
  it('Business-Sicht: nur Business-Kalender, eigene mit Kennung, fremde und Serien ohne, „Belegt“ nur als Zahl', async () => {
    const lauf = await aus('termine_lesen', { von: MORGEN, tage: 3 });
    expect(lauf.ok).toBe(true);
    expect(lauf.text).toContain(`termin=${T_FIRMA}`);
    expect(lauf.text).toContain(`termin=${T_GAESTE}`);
    expect(lauf.text).not.toContain(T_BEN);
    expect(lauf.text).toContain('(nicht dein Termin)');
    expect(lauf.text).not.toContain(T_SERIE);
    // Sicht Business bekommt nichts aus Privat.
    expect(lauf.text).not.toContain('Zahnarzt');
    expect(lauf.text).not.toContain(T_PRIVAT);
    expect(aufrufe).toHaveLength(0);
  });
  it('Privat-Sicht bekommt nichts aus Business', async () => {
    const lauf = await aus('termine_lesen', { von: MORGEN, tage: 3 }, { sicht: 'privat' });
    expect(lauf.text).toContain('Zahnarzt');
    expect(lauf.text).not.toMatch(/Abstimmung Angebot|Kundengespräch|Termin von Ben|Wochenrunde/);
    expect(lauf.text).toContain('„Belegt“');
  });
  it('fremder Haushalt und ohne Person: abgelehnt', async () => {
    expect((await aus('termine_lesen', {}, { person: 'gast' })).ergebnis.klasse).toBe('rechte');
    const { TERMIN_WERKZEUGE } = await import('@/lib/manni/termin-werkzeug');
    expect(await TERMIN_WERKZEUGE.termine_lesen.lauf({}, 'http://test', undefined)).toMatchObject({ ok: false, klasse: 'rechte' });
  });
});

describe('Anlegen', () => {
  it('ohne Teilnehmer: Karte „intern“ im Bereich der Sicht — nichts im Kalender; das Ja ruft die Termin-Route wie ein Klick', async () => {
    const lauf = await vor(NEU);
    expect(lauf.gestapelt).toBe(true);
    expect(lauf.text).toContain('NICHT AUSGEFÜHRT');
    expect(aufrufe).toHaveLength(0);
    const [v] = await karten();
    expect(v).toMatchObject({ gruppe: 'kalender', person: 'anna', rechte: 'intern', bereich: 'business', bezug: { art: 'kalender' }, eingabe: { aktion: 'anlegen', titel: 'Erstgespräch', start: `${UEBERMORGEN}T10:00:00`, ende: `${UEBERMORGEN}T10:45:00`, bereich: 'business' } });
    expect(v.titel).not.toContain('Erstgespräch');
    expect(v.nachher).toContain('Erstgespräch');
    const r = await ja(v.id);
    expect(r.status).toBe(200);
    expect(aufrufe).toHaveLength(1);
    // Wie ein Klick: Person der Sitzung im Kopf, KEIN Dienstschlüssel; kein Kalendername (die Route wählt den eigenen aus dem Bereich); keine Einladung.
    expect(aufrufe[0].methode).toBe('POST');
    expect(aufrufe[0].kopf['x-make-user']).toBe('anna');
    expect(aufrufe[0].kopf['x-make-key']).toBeUndefined();
    expect(aufrufe[0].body).toMatchObject({ titel: 'Erstgespräch', start: `${UEBERMORGEN}T10:00:00`, ende: `${UEBERMORGEN}T10:45:00`, bereich: 'business', ort: 'Videocall', uid: v.eingabe.uid });
    expect(aufrufe[0].body).not.toHaveProperty('kalender');
    expect(aufrufe[0].body).not.toHaveProperty('einladungBestaetigt');
    expect(aufrufe[0].body).not.toHaveProperty('gaeste');
    const s = await import('@/lib/manni/stapel');
    expect(await s.hole(v.id)).toMatchObject({ status: 'freigegeben', entschiedenVon: 'anna' });
    // Zweiter Klick: schon entschieden; Protokoll ohne Titel.
    expect((await ja(v.id)).status).toBe(409);
    expect(aufrufe).toHaveLength(1);
    expect(JSON.stringify(await ablageRoh('zoe-protokoll'))).not.toContain('Erstgespräch');
  });
  it('ohne Gäste darf der Dienstweg freigeben (intern) — dann über den internen Hop mit Dienstschlüssel und Person', async () => {
    await vor(NEU);
    const [v] = await karten();
    expect((await ja(v.id, dienst('anna'))).status).toBe(200);
    expect(aufrufe[0].kopf['x-make-key']).toBe(process.env.MAKE_OS_KEY);
    expect(aufrufe[0].kopf['x-make-person']).toBe('anna');
    expect(aufrufe[0].body).not.toHaveProperty('einladungBestaetigt');
  });
  it('mit Teilnehmern: Adresse aus der Kartei bzw. dem Haushalt, Karte „aussen“ mit Empfängern; Einladung erst auf den Klick aus der Sitzung', async () => {
    const lauf = await vor({ ...NEU, teilnehmer: [K_OK, 'ben'] });
    expect(lauf.gestapelt).toBe(true);
    // An das Modell: Anzahl, keine Adresse.
    expect(lauf.text).not.toContain('erika@beispiel.invalid');
    const [v] = await karten();
    expect(v.rechte).toBe('aussen');
    expect(v.nachher).toContain('erika@beispiel.invalid');
    expect(v.nachher).toContain('ben@example.invalid');
    expect(v.titel).toContain('Einladung');
    const S = await import('@/lib/manni/freigabe-schutz');
    const stand = await standVon(v.id);
    // Kanal gibt nie frei, Dienstweg nicht, Wort nicht, ohne Stand nicht.
    for (const kanal of ['telegram', 'whatsapp'] as const) expect(S.freigabeWegPruefen(v, { dienst: false, per: 'klick', stand, kanal })).toMatchObject({ status: 403, code: 'nur-sitzung' });
    expect(await stapelPost(dienst('anna'), { id: v.id, entscheidung: 'freigeben', stand })).toMatchObject({ status: 403, json: { code: 'nur-sitzung' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' })).toMatchObject({ status: 409, json: { code: 'nur-klick' } });
    expect(await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben' })).toMatchObject({ status: 409, json: { code: 'stand-fehlt' } });
    // Auch an der Route vorbei: die Art selbst lädt nur aus der Sitzung ein.
    const { KALENDER_STAPEL_ART } = await import('@/lib/manni/kalender-vorschlag');
    expect(await KALENDER_STAPEL_ART.freigeben(v, 'anna', { sitzung: false })).toMatchObject({ ok: false, status: 403 });
    expect(aufrufe).toHaveLength(0);
    expect((await (await import('@/lib/manni/stapel')).hole(v.id))?.status).toBe('offen');
    antwort = { status: 200, json: { ok: true, uid: 'u-neu', gaeste: 2 } };
    const r = await ja(v.id);
    expect(r.status).toBe(200);
    expect(aufrufe).toHaveLength(1);
    expect(aufrufe[0].kopf['x-make-key']).toBeUndefined();
    expect(aufrufe[0].body).toMatchObject({ einladungBestaetigt: true, gaeste: [{ email: 'erika@beispiel.invalid', kontaktId: K_OK }, { email: 'ben@example.invalid' }] });
    // Ergebnis (steht dauerhaft in den Entscheidungen): Anzahl, keine Adresse.
    expect(String(r.json.ergebnis)).toContain('Einladung an 2 Personen');
    expect(String(r.json.ergebnis)).not.toContain('@');
  });
  it('Teilnehmer nie frei erfunden: Adresse, unbekannte Kennung, Art. 18, Kontakt ohne Adresse → typisiert abgelehnt, keine Karte', async () => {
    expect((await vor({ ...NEU, teilnehmer: ['jemand@irgendwo.invalid'] })).ergebnis.klasse).toBe('eingabe');
    expect((await vor({ ...NEU, teilnehmer: ['c-99999999-zzzz'] })).ergebnis.klasse).toBe('nicht_gefunden');
    const gesperrt = await vor({ ...NEU, teilnehmer: [K_GESPERRT] });
    expect(gesperrt.ergebnis.klasse).toBe('sperre');
    expect(gesperrt.text).not.toMatch(/Otto|Gesperrt/);
    expect((await vor({ ...NEU, teilnehmer: [K_OHNE] })).ergebnis.klasse).toBe('eingabe');
    expect((await vor({ ...NEU, teilnehmer: ['gast'] })).ergebnis.klasse).toBe('eingabe'); // Konto eines anderen Haushalts
    expect(await karten()).toHaveLength(0);
  });
  it('nach fremdem Text nie ohne Klick: die Karte trägt die Marke, mit Gästen nimmt sie kein Ja per Wort', async () => {
    await vor({ ...NEU, teilnehmer: [K_OK] }, { zoe: { fremdGelesen: true } });
    const [v] = await karten();
    expect(v).toMatchObject({ fremdGelesen: true, rechte: 'aussen' });
    expect(v.titel.startsWith('Prüfen · ')).toBe(true);
    const { wortErlaubt } = await import('@/lib/manni/freigabe-schutz');
    expect(wortErlaubt(v)).toBe(false);
    // Das Werkzeug selbst schreibt auch nach fremdem Text nichts — es legt nur die Karte.
    expect(aufrufe).toHaveLength(0);
  });
  it('typisierte Fehlschläge: Vergangenheit, Raster, Titel, ohne Bereich, ohne Person, fremder Haushalt', async () => {
    expect((await vor({ ...NEU, date: tag(-1) })).ergebnis.klasse).toBe('eingabe');
    expect((await vor({ ...NEU, startMin: 601 })).ergebnis.klasse).toBe('eingabe');
    expect((await vor({ ...NEU, titel: '' })).ergebnis.klasse).toBe('eingabe');
    expect((await vor({ aktion: 'loeschen' })).ergebnis.klasse).toBe('eingabe');
    expect((await vor(NEU, { person: 'gast' })).ergebnis.klasse).toBe('rechte');
    const { TERMIN_WERKZEUGE } = await import('@/lib/manni/termin-werkzeug');
    expect(await TERMIN_WERKZEUGE.termin_vorbereiten.lauf(NEU, 'http://test', 'anna', {})).toMatchObject({ ok: false, klasse: 'eingabe' });
    expect(await TERMIN_WERKZEUGE.termin_vorbereiten.lauf(NEU, 'http://test', undefined)).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await karten()).toHaveLength(0);
  });
  it('Privat-Sicht: die Karte liegt im Privat-Fach; Kontakte der Markttraktion gibt es dort nicht', async () => {
    expect((await vor({ ...NEU, teilnehmer: [K_OK] }, { sicht: 'privat' })).ergebnis.klasse).toBe('rechte');
    await vor(NEU, { sicht: 'privat' });
    const [v] = await karten();
    expect(v).toMatchObject({ bereich: 'privat', eingabe: { bereich: 'privat' } });
    const { liesFuer } = await import('@/lib/manni/stapel');
    const { passtZurSicht } = await import('@/lib/manni/bereich');
    expect((await liesFuer('anna', 'offen', { space: 'business', privat: true })).filter(x => passtZurSicht(x, 'business'))).toHaveLength(0);
  });
  it('lehnt die Route ab (Business-frei, kein Kalender verbunden) → Karte bleibt offen, mit Grund', async () => {
    await vor(NEU);
    const [v] = await karten();
    antwort = { status: 409, json: { ok: false, businessFrei: true, fehler: 'x' } };
    const r = await ja(v.id);
    expect(r.status).toBe(409);
    expect(String(r.json.error)).toContain('Business-freien Zeit');
    expect((await (await import('@/lib/manni/stapel')).hole(v.id))?.status).toBe('offen');
  });
});

describe('Verschieben und Absagen', () => {
  it('verschieben ohne Gäste: Karte „intern“ mit Vorher/Nachher; das Ja schickt PATCH mit dem Stand vom Vorbereiten', async () => {
    const lauf = await vor({ aktion: 'verschieben', termin: T_FIRMA, date: UEBERMORGEN, startMin: 900 });
    expect(lauf.gestapelt).toBe(true);
    // An das Modell geht der Titel des Termins nicht zurück (er kann von Dritten stammen).
    expect(lauf.text).not.toContain('Abstimmung Angebot');
    const [v] = await karten();
    expect(v).toMatchObject({ rechte: 'intern', bereich: 'business', eingabe: { aktion: 'verschieben', termin: T_FIRMA, stand: `etag-${T_FIRMA}`, start: `${UEBERMORGEN}T15:00:00`, ende: `${UEBERMORGEN}T16:00:00` } });
    expect(v.vorher).toContain('Abstimmung Angebot');
    expect((await ja(v.id)).status).toBe(200);
    expect(aufrufe).toHaveLength(1);
    expect(aufrufe[0]).toMatchObject({ methode: 'PATCH', body: { uid: T_FIRMA, stand: `etag-${T_FIRMA}`, start: `${UEBERMORGEN}T15:00:00`, ende: `${UEBERMORGEN}T16:00:00` } });
    expect(aufrufe[0].body).not.toHaveProperty('einladungBestaetigt');
  });
  it('verschieben mit Gästen: „aussen“ — nur der Klick aus der Sitzung, dann mit Bestätigung der Benachrichtigung', async () => {
    await vor({ aktion: 'verschieben', termin: T_GAESTE, date: UEBERMORGEN, startMin: 540 });
    const [v] = await karten();
    expect(v.rechte).toBe('aussen');
    expect(v.nachher).toContain('gast@beispiel.invalid');
    expect((await ja(v.id, dienst('anna'))).status).toBe(403);
    expect(aufrufe).toHaveLength(0);
    expect((await ja(v.id)).status).toBe(200);
    expect(aufrufe[0]).toMatchObject({ methode: 'PATCH', body: { uid: T_GAESTE, einladungBestaetigt: true } });
    expect(aufrufe[0].kopf['x-make-key']).toBeUndefined();
  });
  it('absagen: „loeschen“ bzw. mit Gästen „aussen“ — nie per Dienstweg, Kanal oder Wort; der Klick schickt DELETE mit Stand', async () => {
    await vor({ aktion: 'absagen', termin: T_FIRMA });
    await vor({ aktion: 'absagen', termin: T_GAESTE });
    const liste = await karten();
    const ohne = liste.find(v => v.eingabe.termin === T_FIRMA)!, mit = liste.find(v => v.eingabe.termin === T_GAESTE)!;
    expect(ohne.rechte).toBe('loeschen');
    expect(mit.rechte).toBe('aussen');
    const S = await import('@/lib/manni/freigabe-schutz');
    for (const v of [ohne, mit]) {
      const stand = await standVon(v.id);
      expect(S.freigabeWegPruefen(v, { dienst: false, per: 'klick', stand, kanal: 'telegram' })).toMatchObject({ code: 'nur-sitzung' });
      expect((await stapelPost(dienst('anna'), { id: v.id, entscheidung: 'freigeben', stand })).status).toBe(403);
      expect((await stapelPost(sitzung('anna'), { id: v.id, entscheidung: 'freigeben', stand, per: 'wort' })).status).toBe(409);
    }
    expect(aufrufe).toHaveLength(0);
    expect((await ja(ohne.id)).status).toBe(200);
    expect(aufrufe[0].methode).toBe('DELETE');
    const q = new URL(aufrufe[0].url).searchParams;
    expect([q.get('uid'), q.get('stand'), q.get('einladungBestaetigt')]).toEqual([T_FIRMA, `etag-${T_FIRMA}`, null]);
    expect((await ja(mit.id)).status).toBe(200);
    expect(new URL(aufrufe[1].url).searchParams.get('einladungBestaetigt')).toBe('1');
  });
  it('nur eigene Einzeltermine: Termin einer anderen Person, „Belegt“, Serie, unbekannte Kennung → abgelehnt, keine Karte', async () => {
    expect((await vor({ aktion: 'absagen', termin: T_BEN })).ergebnis.klasse).toBe('rechte');
    expect((await vor({ aktion: 'absagen', termin: T_GEMEINSAM })).ergebnis.klasse).toBe('nicht_gefunden');
    expect((await vor({ aktion: 'verschieben', termin: T_SERIE, date: UEBERMORGEN, startMin: 600 })).ergebnis.klasse).toBe('sperre');
    expect((await vor({ aktion: 'absagen', termin: 'x|gibt-es-nicht' })).ergebnis.klasse).toBe('nicht_gefunden');
    expect((await vor({ aktion: 'absagen' })).ergebnis.klasse).toBe('eingabe');
    expect(await karten()).toHaveLength(0);
  });
  it('Sicht Privat bekommt nichts aus Business: ein Business-Termin lässt sich dort nicht einmal ansprechen', async () => {
    expect((await vor({ aktion: 'absagen', termin: T_FIRMA }, { sicht: 'privat' })).ergebnis.klasse).toBe('nicht_gefunden');
    expect((await vor({ aktion: 'absagen', termin: T_PRIVAT }, { sicht: 'business' })).ergebnis.klasse).toBe('nicht_gefunden');
    await vor({ aktion: 'verschieben', termin: T_PRIVAT, date: UEBERMORGEN, startMin: 600 }, { sicht: 'privat' });
    expect((await karten())[0]).toMatchObject({ bereich: 'privat' });
  });
  it('Stand/409: inzwischen geändert, Gäste dazugekommen oder Termin weg → nichts geändert, Karte bleibt offen', async () => {
    await vor({ aktion: 'verschieben', termin: T_FIRMA, date: UEBERMORGEN, startMin: 900 });
    const [v] = await karten();
    termine = frisch().map(t => (t.id === T_FIRMA ? { ...t, stand: 'etag-neu' } : t));
    expect((await ja(v.id)).status).toBe(409);
    termine = frisch().map(t => (t.id === T_FIRMA ? { ...t, mitTeilnehmern: true } : t));
    expect((await ja(v.id)).status).toBe(409);
    termine = frisch().filter(t => t.id !== T_FIRMA);
    expect((await ja(v.id)).status).toBe(404);
    expect(aufrufe).toHaveLength(0);
    // Die Route selbst meldet einen Konflikt (ETag) → ebenfalls 409 mit klarem Satz.
    termine = frisch(); antwort = { status: 409, json: { ok: false, konflikt: true, fehler: 'x' } };
    const r = await ja(v.id);
    expect(r.status).toBe(409);
    expect(String(r.json.error)).toContain('inzwischen geändert');
    expect((await (await import('@/lib/manni/stapel')).hole(v.id))?.status).toBe('offen');
  });
  it('eine andere Person bzw. ein fremder Haushalt gibt die Karte nicht frei', async () => {
    await vor({ aktion: 'verschieben', termin: T_FIRMA, date: UEBERMORGEN, startMin: 900 });
    const [v] = await karten();
    expect((await ja(v.id, sitzung('gast'))).status).toBe(403);
    const { KALENDER_STAPEL_ART } = await import('@/lib/manni/kalender-vorschlag');
    expect(await KALENDER_STAPEL_ART.freigeben(v, 'ben', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(await KALENDER_STAPEL_ART.freigeben(v, 'gast', { sitzung: true })).toMatchObject({ ok: false, status: 403 });
    expect(aufrufe).toHaveLength(0);
  });
});

describe('Rein', () => {
  it('terminIstEigen: Anleger, eigene Verbindung, eigener Google-Kalender, eigenes Fach — nie „Belegt“, nie der gemeinsame Kalender ohne Anleger', async () => {
    const { terminIstEigen } = await import('@/lib/manni/termin-werkzeug');
    const g = { 'Firma Anna': 'anna' };
    expect(terminIstEigen({ kalender: 'Firma Anna' }, 'anna', null, g)).toBe(true);
    expect(terminIstEigen({ kalender: 'Firma Anna' }, 'ben', null, g)).toBe(false);
    expect(terminIstEigen({ kalender: 'Gemeinsam', wer: 'beide' }, 'anna', 'anna')).toBe(false);
    expect(terminIstEigen({ kalender: 'Gemeinsam', wer: 'beide', von: 'anna' }, 'anna', null)).toBe(true);
    expect(terminIstEigen({ kalender: 'Gemeinsam', wer: 'beide', von: 'ben' }, 'anna', null)).toBe(false);
    expect(terminIstEigen({ kalender: 'x', persoenlich: 'ben', von: 'anna' }, 'anna', null)).toBe(false);
    expect(terminIstEigen({ kalender: 'Firma Anna', maskiert: true }, 'anna', null, g)).toBe(false);
  });
  it('terminZeit: über Mitternacht → Folgetag; nichts wird still geklemmt', async () => {
    const { terminZeit } = await import('@/lib/manni/termin-werkzeug');
    expect(terminZeit('2027-01-10', 1410, 60, '2027-01-01')).toEqual({ ok: true, start: '2027-01-10T23:30:00', ende: '2027-01-11T00:30:00' });
    expect(terminZeit('2027-01-10', 600, 10, '2027-01-01').ok).toBe(false);
    expect(terminZeit('10.01.2027', 600, 60, '2027-01-01').ok).toBe(false);
  });
});
