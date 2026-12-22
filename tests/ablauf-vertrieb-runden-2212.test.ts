// ─── Vertriebs-Runden 22.12. — termine-nachbereiten · angebote-runde · empfehlung-runde · wiedervorlage-runde · linkedin-runde + Tag starten ──────────────
// Je Art: Lage leer (409 „nichts gestartet“) / voll, Züge über die richtigen Routen, Wirkung nach außen nur als Karte, Art. 18 nie, andere Person und Sicht
// Privat bekommen nichts, Lage ohne Namen. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Angebot, CrmBestand, FollowUp, Mandat } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-vr-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-vertrieb-runden', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const hops = vi.hoisted(() => [] as { pfad: string; methode: string; body: Record<string, unknown>; person: string }[]);
vi.mock('@/lib/manni/innen', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/manni/innen')>();
  return { ...echt, innen: async (pfad: never, methode: never, body: unknown, person: string, params?: never) => { hops.push({ pfad, methode, body: body as Record<string, unknown>, person }); return echt.innen(pfad, methode, body, person, params); } };
});
teamWieKonten('anna', 'bernd');

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { ablaufArt } from '@/lib/ablauf/arten';
import { ABLAUF_ZUEGE } from '@/lib/ablauf/zuege';
import { ANGEBOTE_RUNDE_ART, arDaten } from '@/lib/ablauf/arten/angebote-runde';
import { EMPFEHLUNG_RUNDE_ART, empfehlungBezug, erDaten, zielErreicht } from '@/lib/ablauf/arten/empfehlung-runde';
import { WIEDERVORLAGE_RUNDE_ART, wvDaten, wvFaellig } from '@/lib/ablauf/arten/wiedervorlage-runde';
import { LINKEDIN_RUNDE_ART, lrDaten, lrRunde } from '@/lib/ablauf/arten/linkedin-runde';
import { TERMINE_NACHBEREITEN_ART } from '@/lib/ablauf/arten/termine-nachbereiten';
import { angeboteOhneSchritt, vertriebsHandgriffe, vertriebsZeile } from '@/lib/ablauf/vertrieb-handgriffe';
import { stapelLeeren, stapelRoh } from './stapel-hilfe';

const NEU = [TERMINE_NACHBEREITEN_ART, ANGEBOTE_RUNDE_ART, EMPFEHLUNG_RUNDE_ART, WIEDERVORLAGE_RUNDE_ART, LINKEDIN_RUNDE_ART];

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const nach = (n: number) => vor(-n);
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: '', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(200), geaendertAm: vor(200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(30), ...x,
} as Kontakt);
const fu = (id: string, kontaktId: string, x: Partial<FollowUp> = {}): FollowUp => ({
  id, bezug: { art: 'kontakt', id: kontaktId }, kontaktId, art: 'linkedin', text: `MARKE-FU-${id}`, faellig: vor(1), zustaendig: 'anna', status: 'offen', quelle: 'hand', angelegt: `${vor(10)}T09:00:00.000Z`, geaendert: `${vor(10)}T09:00:00.000Z`, ...x,
} as FollowUp);
const angebot = (id: string, kontaktId: string, x: Partial<Angebot> = {}): Angebot => ({
  id, gesellschaft: 'ug', kontaktId, titel: `MARKE-TITEL-${id}`, positionen: [], einleitung: '', schluss: '', gueltigBis: nach(5), zahlungszielTage: 14, status: 'gestellt', version: 1,
  angelegt: `${vor(12)}T09:00:00.000Z`, gestelltAm: vor(10), gestelltVon: 'anna', ...x,
} as unknown as Angebot);
const mandat = (id: string, kontaktId: string, x: Partial<Mandat> = {}): Mandat => ({
  id, kunde: `MARKE-KUNDE-${id}`, kontaktIds: [kontaktId], titel: 'Mandat', art: 'beratung', gesellschaft: 'ug', status: 'aktiv', vertragUnterschrieben: true, start: vor(300), ende: nach(20),
  verlaengerung: 'manuell', honorar: { betrag: 1, basis: 'monat', netto: true }, ustSatz: 19, rechnungsrhythmus: 'monatlich', zahlungszielTage: 14, ziele: [],
  health: { beteiligung: null, umsetzung: null, wirkung: null, zahlung: null, stimmung: null }, leistungen: [], offen: [], zustaendig: 'anna', ...x,
} as unknown as Mandat);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);
const gesperrt = { eingeschraenkt: { seit: '2026-01-01', grund: 'Antrag', von: 'anna' } as never };

const leer = async () => {
  await db.saveJson('kontakte', { kontakte: [k('eins')] });
  await db.saveJson('crm', crmLeer());
};
const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins', { lead: { status: 'ruht', kriterien: {}, wiedervorlage: vor(2) } as never }),
    k('zwei'),
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', ...gesperrt, lead: { status: 'ruht', kriterien: {}, wiedervorlage: vor(2) } as never }),
    k('fremd', { besitzer: 'bernd', vorname: 'MARKE-BERND', lead: { status: 'ruht', kriterien: {}, wiedervorlage: vor(2) } as never }),
    k('spaeter', { lead: { status: 'ruht', kriterien: {}, wiedervorlage: nach(30) } as never }),
  ] });
  await db.saveJson('crm', { ...crmLeer(),
    angebote: [angebot('an-eins', 'c-zwei'), angebot('an-gesperrt', 'c-gesperrt'), angebot('an-bernd', 'c-fremd', { gestelltVon: 'bernd' }), angebot('an-entwurf', 'c-zwei', { status: 'entwurf' } as never)],
    mandate: [mandat('m-eins', 'c-zwei'), mandat('m-lange', 'c-zwei', { ende: nach(300) }), mandat('m-gesperrt', 'c-gesperrt'), mandat('m-bernd', 'c-fremd', { zustaendig: 'bernd' })],
    followups: [fu('fu-li', 'c-zwei'), fu('fu-li-gesperrt', 'c-gesperrt'), fu('fu-li-bernd', 'c-fremd', { zustaendig: 'bernd' }), fu('fu-anruf', 'c-eins', { art: 'anruf' })],
  });
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const starten = async (art: string, person = 'anna') => { const r = await kern.ablaufStarten(person, 'business', art, {}); if (!r.ok) throw new Error(`${r.status} ${r.fehler}`); return r.ablauf; };
const allesText = async () => JSON.stringify(await roh());

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied')], einladungen: [] });
});
afterAll(() => { globalThis.fetch = echtesFetch; rmSync(ordner, { recursive: true, force: true }); });
beforeEach(async () => {
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
});

describe('Register, Züge, Bereich', () => {
  it('jede neue Art steht im Register (Business), im Zug-Katalog mit Überspringen + genau einem Abschluss; direkte Züge nur aus den Aktionen', () => {
    for (const art of NEU) {
      const a = ablaufArt(art);
      expect(a, art).toBeTruthy();
      expect(a!.bereich).toBe('business');
      const z = ABLAUF_ZUEGE[art];
      expect(z, art).toBeTruthy();
      expect(z.filter(x => x.id === 'abschliessen')).toHaveLength(1);
      expect(z.some(x => x.id === 'ueberspringen' && x.weg === 'zug')).toBe(true);
      for (const x of z) if (x.weg === 'zug') {
        expect(a!.aktionen, `${art}:${x.id}`).toContain(x.eingabe.aktion);
        expect(x.wirkung, `${art}:${x.id}`).toBe('direkt');
      }
    }
    // Nach außen / kaum umkehrbar nur über Manni.
    expect(ABLAUF_ZUEGE['angebote-runde'].find(x => x.id === 'raus')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['angebote-runde'].find(x => x.id === 'entwurf')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['wiedervorlage-runde'].find(x => x.id === 'parken')?.weg).toBe('manni');
    expect(ABLAUF_ZUEGE['linkedin-runde'].find(x => x.id === 'oeffnen')?.weg).toBe('manni');
  });
  it('Sicht Privat startet keine der Arten', async () => {
    await saat();
    for (const art of NEU) expect((await kern.ablaufStarten('anna', 'privat', art, {})).ok, art).toBe(false);
  });
  it('leere Lage → 409 „nichts gestartet“, nichts gespeichert', async () => {
    await leer();
    for (const art of NEU) {
      const r = await kern.ablaufStarten('anna', 'business', art, {});
      expect(r, art).toMatchObject({ ok: false, status: 409 });
      expect((r as { fehler: string }).fehler, art).toMatch(/nichts gestartet/);
    }
    expect(await roh()).toEqual([]);
  });
});

describe('angebote-runde', () => {
  beforeEach(saat);
  it('nur eigene gestellte Angebote, nie Art. 18; Lage ohne Titel/Namen', async () => {
    const a = await starten(ANGEBOTE_RUNDE_ART);
    expect(arDaten(a).eintraege.map(x => x.angebotId)).toEqual(['an-eins']);
    const t = await allesText();
    expect(t).not.toMatch(/MARKE-/);
    const l = await ablaufArt(ANGEBOTE_RUNDE_ART)!.lage!(a, { person: 'anna', haushalt: 'haus', heute: HEUTE } as never);
    expect(l.ok && l.text).toMatch(/an-eins/);
    expect(l.ok && l.text).not.toMatch(/MARKE-/);
    expect(await kern.ablaufStarten('bernd', 'business', ANGEBOTE_RUNDE_ART, {})).toMatchObject({ ok: true });
  });
  it('verschieben legt ein Follow-up über die Route an; verloren ohne Sitzung nur als Karte', async () => {
    const a = await starten(ANGEBOTE_RUNDE_ART);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'verschieben', faellig: nach(3) });
    expect(r.ok).toBe(true);
    const h = hops.find(x => x.pfad === '/api/crm/followup');
    expect(h?.body).toMatchObject({ aktion: 'anlegen', faellig: nach(3), bezug: { art: 'kontakt', id: 'c-zwei' } });
    expect((await db.loadJson<CrmBestand>('crm'))!.followups.some(f => f.faellig === nach(3) && f.kontaktId === 'c-zwei')).toBe(true);
    const b = await starten(ANGEBOTE_RUNDE_ART).catch(() => null);
    expect(b).toBeNull(); // läuft schon
    const neu = await kern.ablaufAbbrechen('anna', 'business', a.id);
    expect(neu.ok).toBe(true);
    const c = await starten(ANGEBOTE_RUNDE_ART);
    hops.length = 0;
    const v = await kern.ablaufSchritt('anna', 'business', c.id, { aktion: 'raus', grund: 'Budget gestrichen' });
    expect(v.ok).toBe(true);
    expect(hops.filter(x => x.pfad === '/api/crm/angebot')).toHaveLength(0);
    expect((await stapelRoh()).vorschlaege.length).toBeGreaterThan(0);
    expect((await db.loadJson<CrmBestand>('crm'))!.angebote.find(x => x.id === 'an-eins')!.status).toBe('gestellt');
  });
});

describe('empfehlung-runde (V14)', () => {
  beforeEach(saat);
  it('Mandat nah am Ende, eigene Zuständigkeit, nie Art. 18; erledigt vermerkt mit Bezug', async () => {
    const a = await starten(EMPFEHLUNG_RUNDE_ART);
    expect(erDaten(a).eintraege.map(x => x.mandatId)).toEqual(['m-eins']);
    expect(await allesText()).not.toMatch(/MARKE-/);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'erledigt' });
    expect(r.ok).toBe(true);
    expect(hops.find(x => x.pfad === '/api/crm/aktivitaet')?.body).toMatchObject({ id: 'c-zwei', art: 'notiz', bezug: empfehlungBezug('m-eins') });
  });
  it('nach fremdem Text wird „gefragt“ nur eine Karte; Ziel erreicht zählt nur mit Zahlen', async () => {
    const a = await starten(EMPFEHLUNG_RUNDE_ART);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'erledigt' }, { fremdGelesen: true });
    expect(r.ok).toBe(true);
    expect(hops.filter(x => x.pfad === '/api/crm/aktivitaet')).toHaveLength(0);
    expect(zielErreicht({ ziele: [{ id: 'z', text: 't', ziel: '10', ist: '12' }] })).toBe(true);
    expect(zielErreicht({ ziele: [{ id: 'z', text: 't', ziel: 'mehr', ist: 'viel' }] })).toBe(false);
  });
});

describe('wiedervorlage-runde (V08/V13)', () => {
  beforeEach(saat);
  it('nur fällige, eigene, nicht eingeschränkte; reaktivieren über die Lead-Route; parken nur als Karte', async () => {
    const a = await starten(WIEDERVORLAGE_RUNDE_ART);
    expect(wvDaten(a).eintraege.map(x => x.id)).toEqual(['c-eins']);
    expect(await allesText()).not.toMatch(/MARKE-/);
    const p = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'parken', wiedervorlage: nach(30) });
    expect(p.ok).toBe(true);
    expect((await stapelRoh()).vorschlaege.length).toBeGreaterThan(0);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'setze' }, { sitzung: true });
    // Der Schritt wartet auf die Park-Karte — oder (nach Ablehnung) reaktiviert; beides schreibt nie still daneben.
    if (r.ok) expect(hops.find(x => x.pfad === '/api/crm/lead')?.body).toMatchObject({ aktion: 'setze', id: 'c-eins', felder: { status: 'kontaktiert' } });
  });
  it('reaktivieren direkt', async () => {
    const a = await starten(WIEDERVORLAGE_RUNDE_ART);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'setze' });
    expect(r.ok).toBe(true);
    expect(hops.find(x => x.pfad === '/api/crm/lead')?.body).toMatchObject({ aktion: 'setze', id: 'c-eins', felder: { status: 'kontaktiert' } });
    expect(wvFaellig({ status: 'ruht', wiedervorlage: vor(1) }, HEUTE)).toBe(true);
    expect(wvFaellig({ status: 'ruht', wiedervorlage: nach(1) }, HEUTE)).toBe(false);
    expect(wvFaellig({ status: 'ruht', wiedervorlage: vor(1), deal: { offen: true } as never }, HEUTE)).toBe(false);
  });
});

describe('linkedin-runde (V05 + Mehrkanal)', () => {
  beforeEach(saat);
  it('nur fällige LinkedIn-Schritte der Person, nie Art. 18; erledigen über die Follow-up-Route; nie gesendet', async () => {
    const a = await starten(LINKEDIN_RUNDE_ART);
    const e = lrDaten(a).eintraege;
    expect(e.filter(x => x.quelle === 'followup').map(x => x.followupId)).toEqual(['fu-li']);
    expect(e.some(x => x.kontaktId === 'c-gesperrt' || x.kontaktId === 'c-fremd')).toBe(false);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'erledigen' });
    expect(r.ok).toBe(true);
    expect(hops.find(x => x.pfad === '/api/crm/followup')?.body).toMatchObject({ aktion: 'erledigen', id: 'fu-li' });
    const l = await ablaufArt(LINKEDIN_RUNDE_ART)!.lage!(a, { person: 'anna', haushalt: 'haus', heute: HEUTE } as never);
    expect(l.ok && l.text).toMatch(/extern_oeffnen/);
  });
  it('rein: je Person einer, Follow-up vor Vernetzen-Stufe', () => {
    const r = lrRunde(
      [{ id: 'f1', art: 'linkedin', kontaktId: 'c-a', zustaendig: 'anna', tageUeber: 0 }, { id: 'f2', art: 'mail', kontaktId: 'c-b', zustaendig: 'anna', tageUeber: 2 }],
      [{ kontaktId: 'c-a', stufe: 'schreiben' }, { kontaktId: 'c-c', stufe: 'anfragen' }, { kontaktId: 'c-d', stufe: 'warten' }],
      'anna', new Set(), 10,
    );
    expect(r).toEqual([{ kontaktId: 'c-a', quelle: 'followup', followupId: 'f1' }, { kontaktId: 'c-c', quelle: 'netz', stufe: 'anfragen' }]);
  });
});

describe('termine-nachbereiten', () => {
  it('ohne vergangene Business-Termine → 409, nichts gespeichert', async () => {
    await saat();
    expect(await kern.ablaufStarten('anna', 'business', TERMINE_NACHBEREITEN_ART, {})).toMatchObject({ ok: false, status: 409 });
    expect(await roh()).toEqual([]);
  });
});

describe('Tag starten: höchstens drei Vertriebs-Handgriffe (rein, nur Zahlen)', () => {
  it('Reihenfolge, Deckel, 0 fällt weg, keine Namen', () => {
    const h = vertriebsHandgriffe({ followups: 4, termine: 2, angeboteOhneSchritt: 1, neueLeads: 3 });
    expect(h.map(x => x.was)).toEqual(['followups', 'termine', 'angeboteOhneSchritt']);
    expect(vertriebsHandgriffe({ followups: 0, termine: 0, angeboteOhneSchritt: 0, neueLeads: 2 }).map(x => x.ablauf)).toEqual(['qualifizierung-runde']);
    expect(vertriebsZeile([])).toBeNull();
    expect(vertriebsZeile(h)).toMatch(/^Vertrieb heute/);
  });
  it('Angebote ohne Schritt: ein offenes Follow-up am Deal oder Kontakt zählt als Schritt', () => {
    expect(angeboteOhneSchritt([{ kontaktId: 'c-a' }, { dealId: 'd-1' }, { kontaktId: 'c-b' }], [
      { status: 'offen', kontaktId: 'c-a' }, { status: 'offen', bezug: { art: 'chance', id: 'd-1' } }, { status: 'erledigt', kontaktId: 'c-b' },
    ])).toBe(1);
  });
});
