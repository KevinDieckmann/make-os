// ─── Ablauf-Art „Power Hour“ (18.12., Vision Control F1) ─────────────────────────────────────────────────────────────────────────────────
// starten friert die Karten ein (nur Kennungen + Kategorie) · Ergebnis ruft die Aktivitäts-Route mit den richtigen Feldern · „sperre“ nur als
// Karte · nach fremdem Text nur Vorschlag · Abschluss schreibt die Sitzung mit Notizen · ein Art.-18-Kontakt erscheint nie · Werkzeuge mit
// Vertrag, Bereich aus der Sicht. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-ph-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-power-hour', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
// Der interne Hop läuft echt (die Routen prüfen und schreiben) — hier wird nur mitgeschrieben, WAS gerufen wurde.
const hops = vi.hoisted(() => [] as { pfad: string; methode: string; body: Record<string, unknown>; person: string }[]);
vi.mock('@/lib/manni/innen', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/manni/innen')>();
  return { ...echt, innen: async (pfad: never, methode: never, body: unknown, person: string, params?: never) => { hops.push({ pfad, methode, body: body as Record<string, unknown>, person }); return echt.innen(pfad, methode, body, person, params); } };
});
teamWieKonten('anna', 'bernd');

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { PH, POWER_HOUR, POWER_HOUR_ART, aktivitaetArt, phAnlass, phAnlassText, phDaten, sitzungAus, sitzungId } from '@/lib/ablauf/arten/power-hour';
import { EINORDNUNG } from '@/lib/werkzeuge/einordnung';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const nach = (n: number) => vor(-n);
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(200), geaendertAm: vor(200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(30),
  // Fälliger nächster Schritt → Kategorie „Versprechen“.
  naechsterSchritt: { text: `Rückmeldung an ${id}`, datum: vor(1) },
  ...x,
} as Kontakt);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins', { aufhaenger: 'MARKE-AUFHAENGER', aktivitaeten: [{ am: `${vor(30)}T09:00:00.000Z`, art: 'anruf', text: 'MARKE-AKTIVITAET', von: 'anna' }] as never }),
    k('zwei'), k('drei'), k('vier'),
    // Art. 18: Verarbeitung eingeschränkt — darf nie erscheinen (weder als Karte noch als Name).
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never }),
    // Gehört der anderen Person — steht nicht in Annas Power Hour.
    k('fremd', { besitzer: 'bernd', vorname: 'MARKE-BERND' }),
  ] });
  await db.saveJson('crm', crmLeer());
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id)!;
const starten = async (person = 'anna') => { const r = await kern.ablaufStarten(person, 'business', POWER_HOUR_ART, {}); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };
const aktHops = () => hops.filter(h => h.pfad === '/api/crm/aktivitaet');

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' })], einladungen: [] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  await (await import('@/lib/agenten/spur-server')).spurWarten();
  rmSync(ordner, { recursive: true, force: true });
});

describe('Art (rein)', () => {
  it('steht im Katalog, gehört zu Business, kennt ergebnis · ueberspringen · abschliessen', async () => {
    const { ablaufArt, artenImBereich } = await import('@/lib/ablauf/arten');
    expect(ablaufArt(POWER_HOUR_ART)).toBe(POWER_HOUR);
    expect(POWER_HOUR).toMatchObject({ bereich: 'business', aktionen: ['ergebnis', 'ueberspringen', 'abschliessen'], kategorien: ['crm'] });
    expect(artenImBereich('privat').map(x => x.art)).not.toContain(POWER_HOUR_ART);
    for (const x of artenImBereich('privat')) expect(x.bereich).toBe('privat');
    expect(PH).toMatchObject({ minuten: 60, ziel: { gespraeche: 4, termine: 1 } });
  });
  it('Aktivitäts-Art wie die Seite: Termin → termin; Gespräch am Telefon bzw. ohne Kanal → anruf, sonst gespraech; alles andere → anruf', () => {
    expect(aktivitaetArt('termin', 'mail')).toBe('termin');
    expect(aktivitaetArt('gespraech', 'telefon')).toBe('anruf');
    expect(aktivitaetArt('gespraech', null)).toBe('anruf');
    expect(aktivitaetArt('gespraech', 'linkedin')).toBe('gespraech');
    expect(aktivitaetArt('mailbox', 'linkedin')).toBe('anruf');
    expect(aktivitaetArt('rueckruf', 'telefon', 'gespraech')).toBe('gespraech');
    expect(aktivitaetArt('termin', 'telefon', 'anruf')).toBe('termin');
  });
  it('die Sitzung trägt Ergebnis und eigene Notiz je Karte; ihre Kennung hängt fest am Ablauf', () => {
    const a = { id: 'ab-12345678', person: 'anna', daten: { datum: '2026-12-18', start: '2026-12-18T09:00:00.000Z', minuten: 60, ziel: { gespraeche: 4, termine: 1 }, karten: [{ kontaktId: 'c-a', kategorie: 'pflege', ergebnis: 'gespraech', notiz: 'kurz' }, { kontaktId: 'c-b', kategorie: 'neu' }] } };
    expect(sitzungAus(a, '2026-12-18T10:00:00.000Z', 'gelernt')).toEqual({
      id: 'ph-ab-12345678', person: 'anna', datum: '2026-12-18', start: '2026-12-18T09:00:00.000Z', ende: '2026-12-18T10:00:00.000Z', ziel: { gespraeche: 4, termine: 1 },
      karten: [{ kontaktId: 'c-a', kategorie: 'pflege', ergebnis: 'gespraech', notiz: 'kurz' }, { kontaktId: 'c-b', kategorie: 'neu' }], gelernt: 'gelernt',
    });
    expect(sitzungId('ab-12345678')).toBe('ph-ab-12345678');
  });
});

describe('starten friert die Karten des Tages ein', () => {
  it('je Karte ein Schritt mit Ziel Kontakt + Kennung, am Ende „Abschluss“; im Bestand nur Kennungen und Kategorie — keine Namen', async () => {
    await saat();
    const a = await starten();
    const d = phDaten(a);
    expect(d.karten.map(x => x.kontaktId).sort()).toEqual(['c-drei', 'c-eins', 'c-vier', 'c-zwei']);
    expect(d).toMatchObject({ datum: HEUTE, minuten: 60, ziel: { gespraeche: 4, termine: 1 } });
    for (const karte of d.karten) expect(Object.keys(karte).sort()).toEqual(['kategorie', 'kontaktId']);
    expect(a.schritte).toHaveLength(5);
    expect(a.schritte.at(-1)).toMatchObject({ id: 'abschluss', zustand: 'offen' });
    expect(a.schritte[0]).toMatchObject({ id: 'k1', zustand: 'laeuft', ziel: { seite: 'kontakt', kennung: d.karten[0].kontaktId } });
    // Die Antwort an die Person zeigt den Namen (Anzeige beim Lesen) — der Bestand nicht.
    expect(a.schritte[0].titel).toMatch(/^Vorname/);
    const gespeichert = JSON.stringify(await roh());
    expect(gespeichert).not.toMatch(/Vorname|Beispiel GmbH|Rückmeldung|example\.invalid|\+49/);
    expect(gespeichert).toContain('"titel":"Karte 1"');
    expect(hops).toEqual([]); // starten schreibt nichts in die Markttraktion
  });
  it('Art.-18-Kontakt und Karten der anderen Person erscheinen nie — weder im Bestand noch in der Antwort noch in der Lage', async () => {
    const l = await kern.ablaeufeLesen('anna', 'business');
    const text = JSON.stringify(l) + JSON.stringify(await roh());
    expect(text).not.toContain('c-gesperrt');
    expect(text).not.toContain('MARKE-EINGESCHRAENKT');
    expect(text).not.toContain('c-fremd');
    expect(text).not.toContain('MARKE-BERND');
  });
  it('anzahl außerhalb 3–30 → 400; niemand dran → 409, nichts gespeichert; fremder Haushalt 403', async () => {
    await saat();
    expect(await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, { anzahl: 2 })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, { anzahl: 31 })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufStarten('fremd', 'business', POWER_HOUR_ART, {})).toMatchObject({ ok: false, status: 403 });
    const drei = await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, { anzahl: 3 });
    expect(drei.ok && phDaten(drei.ablauf).karten).toHaveLength(3);
    await saat();
    await db.saveJson('kontakte', { kontakte: [] });
    expect(await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, {})).toMatchObject({ ok: false, status: 409, leer: true });
    expect(await roh()).toEqual([]);
    // 20.12.: Für Manni ist die leere Runde eine gültige Auskunft (kein Fehlschlag), angelegt wird nichts.
    const { ABLAUF_WERKZEUGE, ABLAUF_STARTEN } = await import('@/lib/manni/ablauf-werkzeuge');
    const w = await ABLAUF_WERKZEUGE[ABLAUF_STARTEN].lauf({ art: POWER_HOUR_ART }, 'http://x', 'anna', { sicht: 'business' } as never);
    expect(w).toMatchObject({ ok: true });
    expect(JSON.stringify(w)).toContain('Nichts zu tun');
    expect(await roh()).toEqual([]);
  });
});

describe('Ergebnis: die Aktivitäts-Route im Namen der Person', () => {
  it('Gespräch mit Notiz und nächstem Schritt → POST /api/crm/aktivitaet mit den richtigen Feldern; Karte fertig, nächste läuft', async () => {
    await saat();
    const a = await starten();
    const erste = phDaten(a).karten[0].kontaktId;
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'gespraech', notiz: 'Will im Januar starten', naechster: { text: 'Angebot schicken', datum: nach(3) } });
    expect(r.ok).toBe(true);
    expect(aktHops()).toHaveLength(1);
    expect(aktHops()[0]).toMatchObject({ methode: 'POST', person: 'anna', body: { id: erste, art: 'anruf', ergebnis: 'gespraech', text: 'Will im Januar starten', naechster: { text: 'Angebot schicken', datum: nach(3) }, anlass: 'Power Hour: Versprechen' } });
    expect(aktHops()[0].body).not.toHaveProperty('vorschlagId');
    const kk = await kontakt(erste);
    const akt = kk.aktivitaeten!.at(-1)!;
    expect(akt).toMatchObject({ art: 'anruf', ergebnis: 'gespraech', von: 'anna', text: 'Will im Januar starten' });
    expect(kk.naechsterSchritt).toEqual({ text: 'Angebot schicken', datum: nach(3) });
    if (!r.ok) return;
    expect(r.ablauf.schritte[0]).toMatchObject({ zustand: 'fertig' });
    expect(r.ablauf.schritte[1]).toMatchObject({ zustand: 'laeuft' });
    expect(r.ablauf.stelle).toBe(1);
    expect(phDaten(r.ablauf).karten[0]).toMatchObject({ ergebnis: 'gespraech', notiz: 'Will im Januar starten' });
    expect(r.meldung).toContain(erste);
    expect(r.meldung).not.toMatch(/Vorname/); // die Meldung an Manni nennt nur Kennungen
  });
  it('ohne nächsten Schritt nach einem Gespräch → 400; falsches Ergebnis → 400; zu lange Notiz → 413 — nichts festgehalten', async () => {
    await saat();
    const a = await starten();
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'gespraech' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'erfunden' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', notiz: 'x'.repeat(PH.notizZeichen + 1) })).toMatchObject({ ok: false, status: 413 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', naechster: { text: 'x', datum: 'morgen' } })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', kontakt: 'c-jemand-anders' })).toMatchObject({ ok: false, status: 409 });
    expect(hops).toEqual([]);
    expect((await roh())[0]).toMatchObject({ stelle: 0 });
  });
  it('nicht erreicht ohne Notiz geht direkt; überspringen ruft keine Route', async () => {
    const a = (await roh())[0];
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' });
    expect(r.ok).toBe(true);
    expect(aktHops()).toHaveLength(1);
    expect(aktHops()[0].body).toMatchObject({ art: 'anruf', ergebnis: 'nicht_erreicht' });
    expect(aktHops()[0].body).not.toHaveProperty('text');
    const s = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ueberspringen' });
    expect(s.ok && s.ablauf.schritte[1]).toMatchObject({ zustand: 'uebersprungen' });
    expect(aktHops()).toHaveLength(1);
  });
  it('wird die Person während des Ablaufs eingeschränkt (Art. 18), wird nichts festgehalten — die Karte fällt ohne Namen heraus', async () => {
    await saat();
    const a = await starten();
    const erste = phDaten(a).karten[0].kontaktId;
    const alle = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte;
    await db.saveJson('kontakte', { kontakte: alle.map(x => (x.id === erste ? { ...x, vorname: 'MARKE-SPAETER', eingeschraenkt: { seit: HEUTE, grund: 'Antrag', von: 'anna' } } : x)) });
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' });
    expect(r.ok && r.ablauf.schritte[0]).toMatchObject({ zustand: 'uebersprungen', titel: 'Eingeschränkter Kontakt' });
    expect(JSON.stringify(r)).not.toContain('MARKE-SPAETER');
    expect(hops).toEqual([]);
    expect((await kontakt(erste)).aktivitaeten).toEqual(alle.find(x => x.id === erste)!.aktivitaeten); // keine neue Aktivität
  });
});

describe('Nur als Karte: Werbesperre immer, nach fremdem Text jedes Ergebnis', () => {
  it('„sperre“ aus dem Gespräch → Karte im Stapel, Schritt wartet auf Ja, keine Aktivität, keine Werbesperre', async () => {
    await saat();
    const a = await starten();
    const erste = phDaten(a).karten[0].kontaktId;
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre', notiz: 'Möchte keine Anrufe mehr' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.vorschlagId).toMatch(/^v-/);
    expect(r.meldung).toContain('NICHT FESTGEHALTEN');
    expect(r.ablauf).toMatchObject({ zustand: 'wartet', stelle: 0 });
    expect(r.ablauf.schritte[0]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: r.vorschlagId });
    expect(hops).toEqual([]);
    expect((await kontakt(erste)).werbesperre).toBeUndefined();
    const v = (await stapelRoh()).vorschlaege.find(x => x.id === r.vorschlagId)!;
    expect(v).toMatchObject({ werkzeug: 'ablauf_weiter', status: 'offen', person: 'anna', bereich: 'business', rechte: 'loeschen', eingabe: { ablauf: a.id, aktion: 'ergebnis', ergebnis: 'sperre', kontakt: erste } }); // Werbesperre: nur Klick (Gegenprüfung 18.12., Befund 1)
  });
  it('das Ja (Freigabe aus dem Stapel) setzt die Werbesperre über die Aktivitäts-Route — mit der Kennung der Karte, nichts doppelt', async () => {
    const a = (await roh())[0];
    const karte = a.schritte[0].vorschlagId!;
    const erste = phDaten(a).karten[0].kontaktId;
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const v = (await stapelRoh()).vorschlaege.find(x => x.id === karte)!;
    const lauf = await fuehreAus('ablauf_weiter', v.eingabe as Record<string, unknown>, 'http://test', { erzwingen: true, person: 'anna', freigegebenVon: 'anna', vorschlagId: karte, bereich: 'business' });
    expect(lauf.ok).toBe(true);
    expect(aktHops()).toHaveLength(1);
    expect(aktHops()[0].body).toMatchObject({ id: erste, ergebnis: 'sperre', vorschlagId: karte, text: 'Möchte keine Anrufe mehr' });
    const kk = await kontakt(erste);
    expect(kk.werbesperre).toMatchObject({ seit: HEUTE });
    expect(kk.aktivitaeten!.at(-1)).toMatchObject({ vorschlagId: karte, quelle: 'zoe', freigegebenVon: 'anna' });
    expect((await roh())[0]).toMatchObject({ zustand: 'laeuft', stelle: 1 });
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'fertig' });
  });
  it('der Klick der Person in ihrer eigenen Sitzung (Route) wirkt wie der Knopf der Seite — auch bei „sperre“', async () => {
    await saat();
    const a = await starten();
    const erste = phDaten(a).karten[0].kontaktId;
    const { POST } = await import('@/app/api/manni/ablauf/route');
    const res = await POST(new Request('http://test/api/manni/ablauf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-user': 'anna' }, body: JSON.stringify({ aktion: 'weiter', space: 'business', id: a.id, stand: a.stand, schritt: { aktion: 'ergebnis', ergebnis: 'sperre' } }) }));
    expect(res.status).toBe(200);
    expect((await kontakt(erste)).werbesperre).toMatchObject({ seit: HEUTE });
    expect((await stapelRoh()).vorschlaege).toEqual([]);
    // Über den Dienstweg (auch mit Person) zählt das nicht als Klick: nur eine Karte.
    const zweite = phDaten((await roh())[0]).karten[1].kontaktId;
    const dienst = await POST(new Request('http://test/api/manni/ablauf', { method: 'POST', headers: { 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': 'anna' }, body: JSON.stringify({ aktion: 'weiter', space: 'business', id: a.id, schritt: { aktion: 'ergebnis', ergebnis: 'sperre' } }) }));
    expect(dienst.status).toBe(200);
    expect((await dienst.json()).vorschlagId).toMatch(/^v-/);
    expect((await kontakt(zweite)).werbesperre).toBeUndefined();
  });
  it('nach fremdem Text im Gespräch: die Art legt jedes Ergebnis nur als Karte ab (Marke „fremd gelesen“)', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' }, { fremdGelesen: true });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    const v = (await stapelRoh()).vorschlaege[0];
    expect(v).toMatchObject({ werkzeug: 'ablauf_weiter', fremdGelesen: true, titel: expect.stringContaining('Prüfen') });
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'wartet_ja' });
  });
  it('nach fremdem Text über die Hülle (fuehreAus): der ganze Zug wird Karte — nichts läuft; die Anzeige zeigt „wartet auf Ja“; abgelehnt → läuft wieder', async () => {
    await saat();
    const a = await starten();
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const lauf = await fuehreAus('ablauf_weiter', { ablauf: a.id, aktion: 'ergebnis', ergebnis: 'mailbox' }, 'http://test', { person: 'anna', sicht: 'business', bereich: 'business', fremdGelesen: true, zoe: { fremdGelesen: true } });
    expect(lauf).toMatchObject({ ok: true, gestapelt: true });
    expect(hops).toEqual([]);
    expect((await roh())[0].schritte[0].zustand).toBe('laeuft'); // gespeichert unverändert
    const l = await kern.ablaeufeLesen('anna', 'business');
    expect(l.ok && l.laufend[0]).toMatchObject({ zustand: 'wartet' });
    expect(l.ok && l.laufend[0].schritte[0]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: lauf.vorschlagId });
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(lauf.vorschlagId!, 'abgelehnt', { grund: 'doch nicht', von: 'anna' } as never);
    const danach = await kern.ablaeufeLesen('anna', 'business');
    expect(danach.ok && danach.laufend[0].schritte[0].zustand).toBe('laeuft');
  });
});

describe('Abschluss schreibt die Sitzung über den vorhandenen Weg', () => {
  it('PATCH /api/crm/bestand (Liste sitzungen) mit Ergebnis und Notiz je Karte; der Ablauf ist fertig; ein zweites Mal schreibt nichts doppelt', async () => {
    await saat();
    const a = await starten();
    await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'gespraech', notiz: 'Notiz eins', naechster: { text: 'Nachfassen', datum: nach(2) } });
    await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox' });
    hops.length = 0;
    const r = await kern.ablaufAbschliessen('anna', 'business', a.id, { gelernt: 'Vormittags erreiche ich mehr' });
    expect(r.ok).toBe(true);
    expect(hops).toHaveLength(1);
    expect(hops[0]).toMatchObject({ pfad: '/api/crm/bestand', methode: 'PATCH', person: 'anna' });
    const crm = (await db.loadJson<CrmBestand>('crm'))!;
    expect(crm.sitzungen).toHaveLength(1);
    const karten = phDaten(a).karten;
    expect(crm.sitzungen[0]).toMatchObject({
      id: sitzungId(a.id), person: 'anna', datum: HEUTE, ziel: { gespraeche: 4, termine: 1 }, gelernt: 'Vormittags erreiche ich mehr',
      karten: [
        { kontaktId: karten[0].kontaktId, kategorie: karten[0].kategorie, ergebnis: 'gespraech', notiz: 'Notiz eins' },
        { kontaktId: karten[1].kontaktId, kategorie: karten[1].kategorie, ergebnis: 'mailbox' },
        { kontaktId: karten[2].kontaktId, kategorie: karten[2].kategorie },
        { kontaktId: karten[3].kontaktId, kategorie: karten[3].kategorie },
      ],
    });
    expect(crm.sitzungen[0].ende).toBeTruthy();
    if (!r.ok) return;
    expect(r.ablauf).toMatchObject({ zustand: 'fertig' });
    expect(r.ablauf.schritte.map(s => s.zustand)).toEqual(['fertig', 'fertig', 'uebersprungen', 'uebersprungen', 'fertig']);
    expect(r.meldung).toContain('2 von 4');
    // Abbruch zwischen Sitzung und Ablauf nachgestellt: der Ablauf steht wieder auf „läuft“, die Sitzung gibt es schon → kein zweiter Eintrag.
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [{ ...a, stand: undefined }] });
    hops.length = 0;
    const nochmal = await kern.ablaufAbschliessen('anna', 'business', a.id);
    expect(nochmal.ok).toBe(true);
    expect(hops).toEqual([]);
    expect((await db.loadJson<CrmBestand>('crm'))!.sitzungen).toHaveLength(1);
  });
  it('abbrechen schreibt keine Sitzung', async () => {
    await saat();
    const a = await starten();
    expect((await kern.ablaufAbbrechen('anna', 'business', a.id)).ok).toBe(true);
    expect((await db.loadJson<CrmBestand>('crm'))!.sitzungen).toEqual([]);
    expect(hops).toEqual([]);
  });
});

describe('Manni-Werkzeuge: Vertrag, Bereich aus der Sicht, Lage gekapselt', () => {
  const lauf = async (name: string, eingabe: Record<string, unknown>, person: string | undefined, kontext?: Record<string, unknown>) => {
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE[name].lauf(eingabe, 'http://test', person, kontext as never);
    return typeof r === 'string' ? { ok: true, klasse: undefined, meldung: r, art: 'erfolg', vorschlagId: undefined } : r;
  };
  it('Einordnung: starten/weiter intern, Lage lesen OHNE Fremd-Quelle (A1: nur selbst gerechnete Angaben); Register frei; Bereich beide', async () => {
    expect(EINORDNUNG.ablauf_starten).toMatchObject({ rechte: 'intern', kategorie: null });
    expect(EINORDNUNG.ablauf_weiter).toMatchObject({ rechte: 'intern', kategorie: null });
    expect(EINORDNUNG.ablauf_lage).toMatchObject({ rechte: 'lesen', kategorie: null });
    expect(EINORDNUNG.ablauf_lage.fremd).toBeUndefined();
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    for (const n of ['ablauf_starten', 'ablauf_weiter', 'ablauf_lage']) expect(vertragVon(n)).toMatchObject({ bereich: 'beide', risiko: 'frei', gruppe: 'ablauf' });
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set(['ablauf_starten', 'ablauf_weiter', 'ablauf_lage', 'an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit']);
    expect(manniWerkzeugWahl({ text: 'Lass uns die Power Hour machen', verfuegbar: alle }).namen).toEqual(expect.arrayContaining(['ablauf_starten', 'ablauf_lage', 'ablauf_weiter']));
    expect(manniWerkzeugWahl({ text: 'Was steht heute im Kalender?', verfuegbar: alle }).namen).not.toContain('ablauf_weiter');
    // Läuft ein Ablauf, kommen die Werkzeuge sicher mit — auch wenn der Satz kein Stichwort trägt, und in beiden Modi.
    expect(manniWerkzeugWahl({ text: 'Hat abgesagt, in zwei Wochen wieder', verfuegbar: alle, ablauf: true }).namen).toEqual(expect.arrayContaining(['ablauf_weiter', 'ablauf_lage']));
    expect(manniWerkzeugWahl({ text: 'Nächster Schritt bitte', verfuegbar: alle, modus: 'privat' }).namen).toContain('ablauf_weiter');
  });
  it('ohne Person bzw. ohne Bereich läuft nichts; der Bereich kommt aus der Sicht — eine Eingabe „bereich“ lässt das Schema gar nicht zu', async () => {
    await saat();
    expect(await lauf('ablauf_starten', { art: POWER_HOUR_ART }, undefined, { sicht: 'business' })).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await lauf('ablauf_starten', { art: POWER_HOUR_ART }, 'anna', {})).toMatchObject({ ok: false, klasse: 'sperre' });
    // In der Sicht Privat startet die Business-Art nicht — Manni wechselt den Modus nie selbst.
    const privat = await lauf('ablauf_starten', { art: POWER_HOUR_ART }, 'anna', { sicht: 'privat' });
    expect(privat).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(privat.meldung).toContain('Schalter');
    expect(await roh()).toEqual([]);
    const { pruefeEingabe } = await import('@/lib/werkzeuge/schema');
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    for (const n of ['ablauf_starten', 'ablauf_weiter', 'ablauf_lage']) {
      const schema = vertragVon(n)!.eingabe as { properties: Record<string, unknown> };
      for (const feld of ['bereich', 'space', 'modus', 'sicht', 'person']) expect(schema.properties[feld], `${n}.${feld}`).toBeUndefined();
      expect(pruefeEingabe(schema as never, { art: POWER_HOUR_ART, aktion: 'ergebnis', bereich: 'privat' }).ok).toBe(false);
    }
  });
  it('ablauf_starten und ablauf_weiter geben den neuen Stand zurück — nur Kennungen, keine Namen, kein Text Dritter', async () => {
    await saat();
    const s = await lauf('ablauf_starten', { art: POWER_HOUR_ART }, 'anna', { sicht: 'business' });
    expect(s).toMatchObject({ ok: true });
    expect(s.meldung).toMatch(/Ablauf ab-[a-z0-9-]+ · Art power-hour · läuft/);
    expect(s.meldung).toContain('→ kontakt c-');
    expect(s.meldung).not.toMatch(/Vorname|Beispiel GmbH|MARKE-|fremde_daten/);
    // Ohne „ablauf“ gilt der eine laufende.
    const w = await lauf('ablauf_weiter', { aktion: 'ergebnis', ergebnis: 'mailbox' }, 'anna', { sicht: 'business' });
    expect(w).toMatchObject({ ok: true, art: 'erfolg' });
    expect(w.meldung).toContain('Festgehalten');
    expect(w.meldung).toContain('2. [läuft] k2');
    expect(w.meldung).not.toMatch(/Vorname|Beispiel GmbH|MARKE-/);
    expect(aktHops()).toHaveLength(1);
    // Werbesperre: die Antwort ist „braucht Freigabe“ mit der Kennung der Karte.
    const sp = await lauf('ablauf_weiter', { aktion: 'ergebnis', ergebnis: 'sperre' }, 'anna', { sicht: 'business' });
    expect(sp).toMatchObject({ ok: true, art: 'braucht_freigabe' });
    expect(sp.vorschlagId).toMatch(/^v-/);
    expect(aktHops()).toHaveLength(1);
    // Fremdtext im Gespräch (Marke des Servers) → nur Karte, auch für ein harmloses Ergebnis.
    await saat();
    await lauf('ablauf_starten', { art: POWER_HOUR_ART }, 'anna', { sicht: 'business' });
    const f = await lauf('ablauf_weiter', { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' }, 'anna', { sicht: 'business', zoe: { fremdGelesen: true } });
    expect(f).toMatchObject({ art: 'braucht_freigabe' });
    expect(hops).toEqual([]);
  });
  it('ablauf_lage: nur selbst gerechnete Angaben (A1) — Kennung, Kategorie, Kanal-Farben, Zähler, Restzeit; nie Name, Telefon, Notiz, nie Art.-18', async () => {
    await saat();
    await lauf('ablauf_starten', { art: POWER_HOUR_ART }, 'anna', { sicht: 'business' });
    // Die Karte „eins“ nach vorn holen: bis sie die aktuelle ist, überspringen.
    for (let i = 0; i < 4 && phDaten((await roh())[0]).karten[(await roh())[0].stelle]?.kontaktId !== 'c-eins'; i++) await lauf('ablauf_weiter', { aktion: 'ueberspringen' }, 'anna', { sicht: 'business' });
    const r = await lauf('ablauf_lage', {}, 'anna', { sicht: 'business' });
    expect(r.ok).toBe(true);
    expect(r.meldung).toMatch(/^Abläufe in Business: 1 laufend · Ablauf ab-/);
    expect(r.meldung).not.toContain('<fremde_daten');
    expect(r.meldung).toContain('Kontakt c-eins');
    expect(r.meldung).toMatch(/Zähler: \d+ von \d+ Karten mit Ergebnis/);
    expect(r.meldung).toMatch(/Restzeit \d+ Minuten/);
    for (const marke of ['Vornameeins', 'Beispiel GmbH', '+49 30 0000000', 'eins@example.invalid', 'MARKE-AUFHAENGER', 'MARKE-AKTIVITAET', 'MARKE-EINGESCHRAENKT', 'MARKE-BERND']) expect(r.meldung, marke).not.toContain(marke);
    // 22.12.: der Anlass steht selbst gerechnet in der Lage — ohne den Text des nächsten Schritts, ohne Aktivitäts-Text.
    expect(r.meldung).toContain('Anlass: Zugesagter nächster Schritt seit 1 Tag überfällig');
    expect(r.meldung).toContain(`letzte Aktivität Anruf am ${vor(30)}`);
    expect(r.meldung).toContain(`nächster Schritt fällig am ${vor(1)}`);
    expect(r.meldung).toContain('offene Angebote 0');
    expect(r.meldung).not.toContain('Rückmeldung an');
    // Die Inhalte der Karte liest Manni über sales_lage mit kontakt — gekapselt, mit allem der Power-Hour-Karte.
    const { CRM_LESE_LAEUFE } = await import('@/lib/manni/crm-werkzeuge');
    const sl = await CRM_LESE_LAEUFE.sales_lage({ kontakt: 'c-eins' }, '', 'anna');
    const slText = typeof sl === 'string' ? sl : sl.meldung;
    expect(slText).toMatch(/^SALES-KARTE c-eins/);
    const innenTeil = slText.slice(slText.indexOf('<fremde_daten'));
    for (const marke of ['Vornameeins Beispiel', 'Beispiel GmbH', 'Kanal-Ampel', 'Telefon: +49 30 0000000', 'E-Mail: eins@example.invalid', 'MARKE-AUFHAENGER', 'MARKE-AKTIVITAET', 'Letzte Aktivitäten']) expect(innenTeil, marke).toContain(marke);
    expect(slText.slice(0, slText.indexOf('<fremde_daten'))).not.toMatch(/Vornameeins|MARKE-/);
    const gesperrt = await CRM_LESE_LAEUFE.sales_lage({ kontakt: 'c-gesperrt' }, '', 'anna');
    expect(typeof gesperrt === 'string' ? gesperrt : gesperrt.meldung).not.toContain('MARKE-EINGESCHRAENKT');
    // In der Sicht Privat gibt es davon nichts; die andere Person sieht keinen Ablauf.
    const p = await lauf('ablauf_lage', {}, 'anna', { sicht: 'privat' });
    expect(p.meldung).not.toMatch(/ab-|power-hour|Vorname|MARKE-/);
    expect((await lauf('ablauf_lage', {}, 'bernd', { sicht: 'business' })).meldung).toContain('keiner läuft');
    expect((await lauf('ablauf_weiter', { aktion: 'ueberspringen' }, 'bernd', { sicht: 'business' }))).toMatchObject({ ok: false, klasse: 'nicht_gefunden' });
  });
  it('KI-Schalter: ist die Markttraktion für Manni aus, liefert die Lage keine Karte', async () => {
    const mod = await import('@/lib/datenschutz/ki-werkzeuge');
    const spion = vi.spyOn(mod, 'werkzeugSperreFuer').mockResolvedValue('Nicht ausgeführt: Der Bereich ist für Manni ausgeschaltet.');
    try {
      const r = await lauf('ablauf_lage', {}, 'anna', { sicht: 'business' });
      expect(r.ok).toBe(false);
      expect(r.meldung).not.toMatch(/Vornameeins|MARKE-AUFHAENGER/);
    } finally { spion.mockRestore(); }
    expect((await kern.ablaufKategorien('anna', 'business'))).toEqual(['crm']);
    expect(await kern.ablaufKategorien('anna', 'privat')).toEqual([]);
    expect(await kern.ablaufLaeuftFuer('anna', 'business')).toBe(true);
    expect(await kern.ablaufLaeuftFuer('bernd', 'business')).toBe(false);
  });
});

describe('Anlass ohne Text Dritter (22.12., phAnlass — rein)', () => {
  const HEUTE_FEST = '2026-12-22';
  const kon = (x: Partial<Kontakt> = {}) => ({ id: 'c-a', aktivitaeten: [], ...x }) as unknown as Kontakt;
  it('Angebot ohne Antwort: Tage seit dem Angebot, Zahl offener Angebote, Deal mit Stufe und Wert', () => {
    const a = phAnlass(kon({ aktivitaeten: [{ am: '2026-12-16T10:00:00.000Z', art: 'mail', text: 'MARKE-MAILTEXT', von: 'anna' }] as never, naechsterSchritt: { text: 'MARKE-SCHRITT', datum: '2026-12-28' } }), 'chancen', HEUTE_FEST, {
      angebote: [
        { kontaktId: 'c-a', status: 'gestellt', gestelltAm: '2026-12-16T09:00:00.000Z' },
        { kontaktId: 'c-a', status: 'entwurf' },
        { kontaktId: 'c-b', status: 'gestellt', gestelltAm: '2026-12-01' },
      ] as never,
      deal: { id: 'ch-1', stufe: 'angebot', wert: { betrag: 1500, basis: 'einmalig' }, historie: [{ stufe: 'angebot', am: '2026-12-10T08:00:00.000Z', von: 'anna' }], naechsterSchritt: { text: 'MARKE-DEAL', datum: '2026-12-23' } } as never,
    });
    expect(a).toMatchObject({ grund: 'Angebot ohne Antwort seit 6 Tagen', offeneAngebote: 1, tageSeitAngebot: 6, naechsterFaellig: '2026-12-28', deal: { id: 'ch-1', stufe: 'angebot', wert: 1500, stufeSeitTagen: 12 } });
    const t = phAnlassText(a);
    expect(t).toContain('Anlass: Angebot ohne Antwort seit 6 Tagen');
    expect(t).toContain('letzte Aktivität Mail am 2026-12-16 (vor 6 T.)');
    expect(t).toContain('Deal ch-1 · Stufe angebot · Wert 1.500 €');
    expect(t).toContain('offene Angebote 1 · seit dem Angebot 6 T.');
    expect(t).not.toMatch(/MARKE-/);
  });
  it('nach einer Antwort zählt das Angebot nicht mehr als unbeantwortet; ohne alles der Grund der Kategorie', () => {
    const a = phAnlass(kon({ aktivitaeten: [{ am: '2026-12-18T10:00:00.000Z', art: 'antwort', text: 'MARKE-ANTWORT', von: 'anna' }] as never }), 'signale', HEUTE_FEST, {
      angebote: [{ kontaktId: 'c-a', status: 'gestellt', gestelltAm: '2026-12-16' }] as never,
    });
    expect(a.grund).toBe('Hat sich gemeldet (Antwort vor 4 Tagen), noch nicht nachgefasst');
    expect(phAnlass(kon(), 'neu', HEUTE_FEST).grund).toBe('Neu in der Pipeline — noch keine Aktivität');
    expect(phAnlass(kon({ letzterKontakt: '2026-11-22' }), 'pflege', HEUTE_FEST).grund).toBe('Letzter Kontakt vor 30 Tagen');
    expect(phAnlass(kon({ naechsterSchritt: { text: 'x', datum: HEUTE_FEST } }), 'versprechen', HEUTE_FEST).grund).toBe('Zugesagter nächster Schritt ist heute fällig');
    expect(phAnlass(kon(), 'versprechen', HEUTE_FEST, { followup: true }).grund).toBe('Follow-up ist fällig');
    // Gelöschte/archivierte Angebote zählen nicht.
    expect(phAnlass(kon(), 'chancen', HEUTE_FEST, { angebote: [{ kontaktId: 'c-a', status: 'gestellt', gestelltAm: '2026-12-01', geloeschtAm: '2026-12-02' }] as never }).offeneAngebote).toBe(0);
  });
});
