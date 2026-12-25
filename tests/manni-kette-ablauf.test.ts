// ─── Manni · Paket „Kette“ (19.12.) — Bezug aus dem laufenden Ablauf · Uhrzeit am Follow-up · Termin mit Kontakt-Bezug · Werkzeug-Wahl ───────────
// Wächter:
//   · Der Bezug aus dem Ablauf gilt NUR für die eigene Person, nur im Business, nur für sichtbare Datensätze (Art. 18 nie) — und trägt nur Kennungen.
//   · Er steht im VARIABLEN Teil des Auftrags (Quelltext-Wächter; der Cache-Wächter tests/manni-cache.test.ts bleibt daneben grün).
//   · Uhrzeit ungültig → abgelehnt mit Text, keine Karte; gültig → an der Karte und nach dem Ja am Follow-up.
//   · Power Hour: nächster Schritt mit Uhrzeit → Follow-up mit Uhrzeit, nichts doppelt; ungültig → 400, nichts festgehalten.
//   · Termin mit Kontakt-Bezug: nur Business, nur sichtbare Kontakte, ohne Einladung (Rechteklasse intern).
// Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-kette-ablauf-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-manni-kette-ablauf', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_OHNE_APPLE: '1' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.NEXT_PUBLIC_MAKE_BAU;
  return o;
});
vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
teamWieKonten('anna', 'bernd');

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { POWER_HOUR_ART, UHRZEIT as PH_UHRZEIT } from '@/lib/ablauf/arten/power-hour';
import { schrittBezug } from '@/lib/manni/crm-bezug';
import { ablaufBezugAus, ablaufBezugFuer, ablaufBezugHinweis } from '@/lib/manni/ablauf-bezug';
import { uhrzeitAus } from '@/lib/manni/crm-vorschlag';
import { crmWerkzeugDefs } from '@/lib/manni/crm-werkzeug-defs';
import { manniWerkzeugWahl, MANNI_DIREKT, MANNI_GRENZE } from '@/lib/manni/werkzeug-wahl';
import { meldungVon, type WerkzeugRueckgabe } from '@/lib/werkzeuge/vertrag';
import { stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let stapel: typeof import('@/lib/manni/stapel');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const tag = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const NAME_EINS = 'MARKE-NAME-EINS';
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: tag(-200), geaendertAm: tag(-200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: tag(-30), naechsterSchritt: { text: `Rückmeldung an ${id}`, datum: tag(-1) }, ...x,
} as Kontakt);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);
const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins0', { vorname: NAME_EINS }), k('zwei0'), k('drei0'), k('vier0'),
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: tag(-5), grund: 'Antrag', von: 'anna' } as never }),
    k('bernd0', { besitzer: 'bernd' }),
  ] });
  await db.saveJson('crm', crmLeer());
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
};
const ablauf = (id: string, person: string, kontaktId: string, mehr: Partial<Ablauf> = {}): Ablauf => ({
  id, art: POWER_HOUR_ART, bereich: 'business', person, titel: 'Power Hour', zustand: 'laeuft', stelle: 0,
  schritte: [{ id: 'k1', titel: 'Karte 1', zustand: 'offen', ziel: { seite: 'kontakt', kennung: kontaktId } }, { id: 'abschluss', titel: 'Abschluss', zustand: 'offen' }],
  daten: { datum: HEUTE, start: `${HEUTE}T08:00:00.000Z`, minuten: 60, ziel: { gespraeche: 4, termine: 1 }, karten: [{ kontaktId, kategorie: 'versprechen' }] },
  start: `${HEUTE}T08:00:00.000Z`, geaendert: `${HEUTE}T08:00:00.000Z`, ...mehr,
} as Ablauf);
const offene = async (art: string) => (await stapel.lies('offen')).filter(v => v.bezug?.art === art);

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  stapel = await import('@/lib/manni/stapel');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' })], einladungen: [] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => null);
  await (await import('@/lib/agenten/spur-server')).spurWarten().catch(() => null);
  rmSync(ordner, { recursive: true, force: true });
});

describe('Bezug aus dem laufenden Ablauf', () => {
  it('rein: nur Art + Kennung aus dem Ziel des AKTUELLEN Schritts; kein Datensatz der Markttraktion, beendet oder am Abschluss → nichts', () => {
    expect(schrittBezug(ablauf('ab-1', 'anna', 'c-eins0'))).toEqual({ art: 'kontakt', id: 'c-eins0' });
    expect(schrittBezug(ablauf('ab-1', 'anna', 'c-eins0', { zustand: 'wartet' }))).toEqual({ art: 'kontakt', id: 'c-eins0' });
    expect(schrittBezug(ablauf('ab-1', 'anna', 'c-eins0', { zustand: 'fertig' }))).toBeNull();
    expect(schrittBezug(ablauf('ab-1', 'anna', 'c-eins0', { stelle: 1 }))).toBeNull(); // Abschluss hat kein Ziel
    expect(schrittBezug({ zustand: 'laeuft', stelle: 0, schritte: [{ ziel: { seite: 'rechnung', kennung: 're-1' } }] })).toBeNull();
    expect(schrittBezug({ zustand: 'laeuft', stelle: 0, schritte: [{ ziel: { seite: 'kontakt', kennung: 'Kein Name Hier' } }] })).toBeNull();
    expect(schrittBezug(null)).toBeNull();
    // Power Hour: der Deal der aktuellen Karte kommt als Kennung dazu.
    const mitDeal = ablauf('ab-2', 'anna', 'c-eins0');
    (mitDeal.daten as { karten: Record<string, unknown>[] }).karten[0].bezug = 'ch-abc123';
    expect(ablaufBezugAus(mitDeal)).toEqual({ ablauf: 'ab-2', art: POWER_HOUR_ART, bezug: { art: 'kontakt', id: 'c-eins0' }, dealId: 'ch-abc123' });
  });

  it('Server: nur der EIGENE Ablauf, nur Business, nur sichtbare Datensätze — fremde Person, fremder Haushalt, Privat, Art. 18 bekommen nichts', async () => {
    await saat();
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [ablauf('ab-anna0001', 'anna', 'c-eins0'), ablauf('ab-bernd001', 'bernd', 'c-bernd0')] });
    expect(await ablaufBezugFuer('anna', 'business')).toMatchObject({ ablauf: 'ab-anna0001', bezug: { art: 'kontakt', id: 'c-eins0' } });
    // Jede Person nur ihren eigenen Schritt — nie den der anderen.
    expect(await ablaufBezugFuer('bernd', 'business')).toMatchObject({ ablauf: 'ab-bernd001', bezug: { id: 'c-bernd0' } });
    expect(JSON.stringify(await ablaufBezugFuer('bernd', 'business'))).not.toContain('c-eins0');
    expect(await ablaufBezugFuer('fremd', 'business')).toBeNull();
    expect(await ablaufBezugFuer('anna', 'privat')).toBeNull();
    expect(await ablaufBezugFuer(null, 'business')).toBeNull();
    expect(await ablaufBezugFuer('anna', null)).toBeNull();
    // Ohne laufenden Ablauf: nichts.
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [ablauf('ab-anna0001', 'anna', 'c-eins0', { zustand: 'fertig' })] });
    expect(await ablaufBezugFuer('anna', 'business')).toBeNull();
    // Art. 18 bzw. gelöscht: kein Bezug (auch keine Kennung).
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [ablauf('ab-anna0002', 'anna', 'c-gesperrt')] });
    expect(await ablaufBezugFuer('anna', 'business')).toBeNull();
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [ablauf('ab-anna0003', 'anna', 'c-gibtesnicht')] });
    expect(await ablaufBezugFuer('anna', 'business')).toBeNull();
  });

  it('der Deal der Karte nur, wenn es ihn in der Sicht gibt; der Hinweis trägt nur Kennungen — keinen Namen, kein „lies zuerst nach“', async () => {
    await saat();
    const a = ablauf('ab-anna0004', 'anna', 'c-eins0');
    (a.daten as { karten: Record<string, unknown>[] }).karten[0].bezug = 'ch-gibtesnicht';
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [a] });
    const b = await ablaufBezugFuer('anna', 'business');
    expect(b).toMatchObject({ bezug: { art: 'kontakt', id: 'c-eins0' } });
    expect(b?.dealId).toBeUndefined();
    const satz = ablaufBezugHinweis(b!);
    expect(satz).toContain('c-eins0');
    expect(satz).not.toContain(NAME_EINS);
    expect(satz).not.toMatch(/lies zuerst/i);
    expect(satz).toMatch(/Karte zum Ja/);
    expect(ablaufBezugHinweis({ ...b!, dealId: 'ch-1' })).toContain('Deal ch-1');
  });

  it('Gespräch: der Server liest den Bezug selbst, nur ohne Browser-Bezug, nur im Business — und er steht im VARIABLEN Teil des Auftrags', () => {
    const roh = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(roh).toMatch(/const ablaufBezug = !crmBezug && !payload\.noTools && crmErlaubt && kiS\.bereiche\.crm && werkzeugSicht === 'business' \?/);
    expect(roh).toMatch(/ablaufBezugFuer\(person, 'business'\)/);
    // Im flüchtigen Teil — nie im stabilen (Cache).
    expect(roh).toMatch(/const variabel = \[sp\.variabel,[^\n]*ablaufBezugHinweis\(ablaufBezug\)/);
    expect(roh).not.toMatch(/stabil[^\n]*ablaufBezug/);
    // Nie aus dem Körper der Anfrage.
    expect(readFileSync('lib/manni/ablauf-bezug.ts', 'utf8')).not.toMatch(/payload|req\.|x-make-user/);
  });
});

describe('Follow-up mit Uhrzeit (crm_vorschlag)', () => {
  let W: typeof import('@/lib/manni/werkzeuge');
  let stapelRoute: { POST: (r: Request) => Promise<Response> };
  const lauf = (eingabe: Record<string, unknown>, person = 'anna') =>
    (W.WERKZEUGE.crm_vorschlag.lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<WerkzeugRueckgabe>)({ art: 'followup', ...eingabe }, 'http://test', person);
  beforeAll(async () => {
    W = await import('@/lib/manni/werkzeuge');
    stapelRoute = await import('@/app/api/manni/stapel/route') as unknown as typeof stapelRoute;
  });

  it('rein: HH:MM im 24-Stunden-Format oder nichts — alles andere ist ein Fehler mit Satz', () => {
    expect(uhrzeitAus(undefined)).toEqual({ ok: true });
    expect(uhrzeitAus('')).toEqual({ ok: true });
    expect(uhrzeitAus('14:00')).toEqual({ ok: true, uhrzeit: '14:00' });
    expect(uhrzeitAus('09:30')).toEqual({ ok: true, uhrzeit: '09:30' });
    for (const falsch of ['14', '14 Uhr', '24:00', '9:30', '14:60', '14:00:00', 14, 'nachmittags']) {
      const r = uhrzeitAus(falsch);
      expect(r.ok, String(falsch)).toBe(false);
      if (!r.ok) expect(r.fehler).toMatch(/HH:MM/);
    }
    expect(PH_UHRZEIT.test('14:00')).toBe(true);
    expect(PH_UHRZEIT.test('25:00')).toBe(false);
  });

  it('Schema und Beschreibung: uhrzeit und danach stehen im Werkzeug; „Anruf am … um …“ ist als EIN Follow-up beschrieben', () => {
    const def = crmWerkzeugDefs().find(d => d.name === 'crm_vorschlag')!;
    const p = (def.input_schema as unknown as { properties: Record<string, { pattern?: string; enum?: string[] }> }).properties;
    expect(new RegExp(p.uhrzeit.pattern!).test('14:00')).toBe(true);
    expect(new RegExp(p.uhrzeit.pattern!).test('14 Uhr')).toBe(false);
    expect(p.danach.enum).toEqual(['stellen', 'senden']);
    expect(def.description).toMatch(/Anruf\/Rückruf\/Telefonat/);
    expect(def.description).toMatch(/termin_vorbereiten mit kontakt/);
  });

  it('ungültige Uhrzeit → abgelehnt mit Text, KEINE Karte', async () => {
    await saat();
    const r = meldungVon(await lauf({ kontakt: 'c-eins0', text: 'Anrufen', faellig: tag(3), followup_art: 'anruf', uhrzeit: '14 Uhr' }));
    expect(r).toMatch(/uhrzeit ist HH:MM/);
    expect(r).not.toMatch(/VORGESCHLAGEN/);
    expect(await offene('crm')).toHaveLength(0);
  });

  it('gültige Uhrzeit: steht an der Karte; erst das Ja legt das Follow-up an — mit Art anruf, Tag und Uhrzeit', async () => {
    await saat();
    const { ladeCrm } = await import('@/lib/crm/speicher');
    expect(meldungVon(await lauf({ kontakt: 'c-eins0', text: 'Anrufen wegen Rückmeldung', faellig: tag(3), followup_art: 'anruf', uhrzeit: '14:00' }))).toMatch(/VORGESCHLAGEN, NICHT AUSGEFÜHRT/);
    const [v] = await offene('crm');
    expect(v.nachher).toContain(`${tag(3)} um 14:00 Uhr`);
    expect(v.eingabe).toMatchObject({ followupArt: 'anruf', faellig: tag(3), uhrzeit: '14:00', kontaktId: 'c-eins0' });
    // Vor dem Ja steht nichts im Bestand.
    expect((await ladeCrm()).followups).toHaveLength(0);
    const res = await stapelRoute.POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'anna' }, body: JSON.stringify({ id: v.id, entscheidung: 'freigeben' }) }));
    expect(res.status, JSON.stringify(await res.clone().json())).toBe(200);
    const fu = (await ladeCrm()).followups;
    expect(fu).toHaveLength(1);
    expect(fu[0]).toMatchObject({ art: 'anruf', faellig: tag(3), uhrzeit: '14:00', kontaktId: 'c-eins0', quelle: 'zoe' });
  });

  it('ohne Uhrzeit bleibt alles wie bisher (kein Feld an Karte und Follow-up)', async () => {
    await saat();
    await lauf({ kontakt: 'c-eins0', text: 'Melden', faellig: tag(2) });
    const [v] = await offene('crm');
    expect(v.nachher).not.toMatch(/Uhr/);
    expect('uhrzeit' in v.eingabe).toBe(false);
  });
});

describe('Power Hour: nächster Schritt mit Uhrzeit', () => {
  const starten = async () => { const r = await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, {}); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };

  it('ungültige Uhrzeit → 400 mit Text, nichts festgehalten', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'rueckruf', naechster: { text: 'Rückruf', datum: tag(2), uhrzeit: '14 Uhr' } }, { stand: a.stand });
    expect(r).toMatchObject({ ok: false, status: 400 });
    if (!r.ok) expect(r.fehler).toMatch(/uhrzeit ist HH:MM/);
    const { ladeCrm } = await import('@/lib/crm/speicher');
    expect((await ladeCrm()).followups).toHaveLength(0);
    const kontakte = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte;
    expect(kontakte.every(x => (x.aktivitaeten ?? []).length === 0)).toBe(true);
  });

  it('„Rückruf am <Tag> um 14 Uhr“: Ergebnis festgehalten UND ein Follow-up (anruf) mit Uhrzeit am Kontakt der aktuellen Karte', async () => {
    await saat();
    const a = await starten();
    const kid = (a.schritte[0].ziel as { kennung: string }).kennung;
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'rueckruf', naechster: { text: 'Rückruf wegen Angebot', datum: tag(2), uhrzeit: '14:00' } }, { stand: a.stand });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    if (r.ok) expect(r.meldung).toMatch(new RegExp(`Follow-up am ${tag(2)} um 14:00 Uhr`));
    const { ladeCrm } = await import('@/lib/crm/speicher');
    const mit = (await ladeCrm()).followups.filter(f => f.uhrzeit === '14:00');
    expect(mit).toHaveLength(1);
    expect(mit[0]).toMatchObject({ art: 'anruf', faellig: tag(2), kontaktId: kid, text: 'Rückruf wegen Angebot' });
    expect(mit[0].id).toMatch(/^fu-v-[a-z0-9]{4,40}$/);
    // Der nächste Schritt am Kontakt trägt weiter nur Text und Tag (Form des Bestands bleibt).
    const kontakt = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === kid)!;
    expect(kontakt.naechsterSchritt).toEqual({ text: 'Rückruf wegen Angebot', datum: tag(2) });
  });

  it('ohne Uhrzeit entsteht kein zusätzliches Follow-up (wie bisher)', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'gespraech', naechster: { text: 'Unterlagen schicken', datum: tag(2) } }, { stand: a.stand });
    expect(r.ok, JSON.stringify(r)).toBe(true);
    const { ladeCrm } = await import('@/lib/crm/speicher');
    expect((await ladeCrm()).followups.filter(f => f.uhrzeit)).toHaveLength(0);
  });

  it('das Schema von ablauf_weiter nimmt die Uhrzeit an', async () => {
    const roh = readFileSync('lib/manni/ablauf-werkzeuge.ts', 'utf8');
    expect(roh).toMatch(/uhrzeit: \{ type: 'string', pattern:/);
  });
});

describe('Termin mit Kontakt-Bezug (termin_vorbereiten)', () => {
  let T: typeof import('@/lib/manni/termin-werkzeug');
  const vorbereiten = (eingabe: Record<string, unknown>, person: string, kontext: Record<string, unknown>) =>
    (T.TERMIN_WERKZEUGE[T.TERMIN_WERKZEUG].lauf as (e: unknown, o: string, p?: string, k?: unknown) => Promise<WerkzeugRueckgabe>)({ aktion: 'anlegen', titel: 'Anruf', date: tag(3), startMin: 840, dauerMin: 30, ...eingabe }, 'http://test', person, kontext);
  beforeAll(async () => { T = await import('@/lib/manni/termin-werkzeug'); });

  it('nur Business, nur sichtbare Kontakte, Art. 18 nie (ohne Namen), Deal nur am Kontakt — sonst keine Karte', async () => {
    await saat();
    expect(await T.terminBezugPruefen(undefined, undefined, 'anna', 'business')).toEqual({ ok: true });
    expect(await T.terminBezugPruefen('c-eins0', undefined, 'anna', 'privat')).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await T.terminBezugPruefen('Vorname Beispiel', undefined, 'anna', 'business')).toMatchObject({ ok: false, klasse: 'eingabe' });
    const a18 = await T.terminBezugPruefen('c-gesperrt', undefined, 'anna', 'business');
    expect(a18).toMatchObject({ ok: false, klasse: 'sperre' });
    expect(JSON.stringify(a18)).not.toContain('MARKE-EINGESCHRAENKT');
    expect(await T.terminBezugPruefen('c-gibtesnicht', undefined, 'anna', 'business')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await T.terminBezugPruefen('c-eins0', 'ch-fremd', 'anna', 'business')).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
    expect(await T.terminBezugPruefen(undefined, 'ch-1', 'anna', 'business')).toMatchObject({ ok: false, klasse: 'eingabe' });
    // Fremder Haushalt: keine Sicht auf die Markttraktion.
    expect(await T.terminBezugPruefen('c-eins0', undefined, 'fremd', 'business')).toMatchObject({ ok: false });
    expect(meldungVon(await vorbereiten({ kontakt: 'c-eins0' }, 'anna', { sicht: 'privat' }))).toBe(T.TERMIN_BEZUG_NUR_BUSINESS);
    expect(meldungVon(await vorbereiten({ kontakt: 'c-gesperrt' }, 'anna', { sicht: 'business' }))).toBe(T.TERMIN_BEZUG_ART18);
    expect(await offene('kalender')).toHaveLength(0);
  });

  it('mit Kontakt: Karte trägt den Bezug (nur Kennung), lädt niemanden ein (Rechteklasse intern) — und es steht noch nichts im Kalender', async () => {
    await saat();
    const r = meldungVon(await vorbereiten({ kontakt: 'c-eins0' }, 'anna', { sicht: 'business' }));
    expect(r).toMatch(/VORBEREITET, NICHT AUSGEFÜHRT/);
    const [v] = await offene('kalender');
    expect(v.eingabe).toMatchObject({ aktion: 'anlegen', bezug: { kontaktId: 'c-eins0' }, bereich: 'business' });
    expect(v.eingabe.gaeste).toBeUndefined();
    expect(v.rechte ?? 'intern').toBe('intern');
    expect(v.nachher).toMatch(/niemand wird eingeladen/);
    // Der Titel der Karte nennt keinen Namen (er steht dauerhaft in den Entscheidungen).
    expect(v.titel).not.toContain(NAME_EINS);
  });

  it('beim Ja wird der Bezug noch einmal geprüft: inzwischen eingeschränkt → 409, nichts eingetragen', async () => {
    await saat();
    await vorbereiten({ kontakt: 'c-zwei0' }, 'anna', { sicht: 'business' });
    const [v] = await offene('kalender');
    const kartei = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte;
    await db.saveJson('kontakte', { kontakte: kartei.map(x => (x.id === 'c-zwei0' ? { ...x, eingeschraenkt: { seit: HEUTE, grund: 'Antrag', von: 'anna' } } : x)) });
    const erg = await T.terminKarteAusfuehren(v, 'anna', true);
    expect(erg).toMatchObject({ ok: false, status: 409 });
  });

  it('Schema: kontakt und deal stehen im Werkzeug, die Beschreibung nennt den Anruf-Fall', () => {
    const def = T.TERMIN_WERKZEUG_DEFS.find(d => d.name === T.TERMIN_WERKZEUG)!;
    const p = (def.input_schema as { properties: Record<string, unknown> }).properties;
    expect(p.kontakt).toBeTruthy();
    expect(p.deal).toBeTruthy();
    expect(def.description).toMatch(/Anruf\/Rückruf\/Telefonat/);
    expect(def.description).toMatch(/ohne dass jemand eingeladen wird/);
  });
});

describe('Werkzeug-Wahl: Anruf, Rückruf, Telefonat', () => {
  const alle = async () => new Set<string>(MANNI_DIREKT);
  it('„Anruf am Dienstag um 14 Uhr“ in der laufenden Power Hour: Follow-up-Karte UND Termin-Karte sind im Zug — innerhalb der Grenze', async () => {
    const verfuegbar = await alle();
    for (const text of ['Anruf am Dienstag um 14 Uhr', 'Rückruf am Donnerstag um 9:30', 'Telefonat mit ihm nächsten Montag um 11 Uhr', 'Ruf ihn am Freitag um 15 Uhr an']) {
      const w = manniWerkzeugWahl({ text, verfuegbar, ablauf: true, modus: 'business', crmGenannt: true });
      expect(w.namen, text).toContain('crm_vorschlag');
      expect(w.namen, text).toContain('termin_vorbereiten');
      expect(w.namen, text).toContain('ablauf_weiter');
      expect(w.namen.filter(n => n !== 'ansicht_zeigen' && n !== 'aktion_vorbereiten' && n !== 'bereich_anfordern' && n !== 'rueckfrage_stellen').length, text).toBeLessThanOrEqual(MANNI_GRENZE);
    }
  });
  it('auch ohne Bezug und ohne Uhrzeit: „Rückruf morgen“ bietet die Follow-up-Karte an; im Modus Privat nie', async () => {
    const verfuegbar = await alle();
    expect(manniWerkzeugWahl({ text: 'Rückruf morgen', verfuegbar, modus: 'business' }).namen).toContain('crm_vorschlag');
    expect(manniWerkzeugWahl({ text: 'Bitte ein Telefonat einplanen', verfuegbar, modus: 'business' }).namen).toContain('crm_vorschlag');
    expect(manniWerkzeugWahl({ text: 'Rückruf morgen um 14 Uhr', verfuegbar, modus: 'privat' }).namen).not.toContain('crm_vorschlag');
  });
  it('läuft ein Ablauf mit Kontakt-Schritt, kommt crm_vorschlag auch bei „ich brauche ein Angebot“ und „Follow-up in 3 Tagen“ sicher mit', async () => {
    const verfuegbar = await alle();
    for (const text of ['ich brauche ein Angebot', 'Follow-up in 3 Tagen', 'schick ihm nächste Woche die Unterlagen']) {
      expect(manniWerkzeugWahl({ text, verfuegbar, ablauf: true, modus: 'business', crmGenannt: true }).namen, text).toContain('crm_vorschlag');
    }
  });
});
