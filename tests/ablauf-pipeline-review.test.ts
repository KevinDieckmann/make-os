// ─── Ablauf-Art „Pipeline-Review“ (18.12., Paket A1 „Vertrieb komplett“) ──────────────────────────────────────────────────────────────────
// Start friert nur Kennungen ein · naechster/stufe/parken über PATCH /api/crm/bestand (teil, mit Stand) · verloren nur mit Grund · offene Stufe nur
// mit nächstem Schritt · nach fremdem Text nur Karte · andere Person / Sicht Privat / fremder Haushalt nichts · Werkzeug-Antwort ohne Text Dritter. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Chance, CrmBestand } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-pr-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-pipeline-review', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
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
import { PIPELINE_REVIEW, PIPELINE_REVIEW_ART, dealsDerRunde, prDaten } from '@/lib/ablauf/arten/pipeline-review';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const nach = (n: number) => vor(-n);
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(200), geaendertAm: vor(200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(30), ...x,
} as Kontakt);
const J = '2026-01-01T09:00:00.000Z';
const deal = (id: string, x: Partial<Chance> = {}): Chance => ({
  id, titel: `MARKE-TITEL-${id}`, kontaktIds: ['c-eins'], firma: 'Beispiel GmbH', art: 'retainer', wert: { betrag: 1000, basis: 'monat' },
  stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: J, von: 'anna' }], naechsterSchritt: { text: `MARKE-SCHRITT-${id}`, datum: vor(2) },
  gesellschaft: 'kdc', besitzer: 'anna', angelegt: J, geaendert: J, ...x,
} as Chance);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins'), k('zwei'),
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never }),
    k('fremd', { besitzer: 'bernd', vorname: 'MARKE-BERND' }),
  ] });
  await db.saveJson('crm', { ...crmLeer(), chancen: [
    deal('ch-eins'), deal('ch-zwei', { kontaktIds: ['c-zwei'], naechsterSchritt: { text: 'MARKE-SCHRITT', datum: nach(3) } }),
    deal('ch-bernd', { besitzer: 'bernd', kontaktIds: ['c-fremd'] }), deal('ch-zu', { stufe: 'gewonnen' }),
  ] });
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const crm = async () => (await db.loadJson<CrmBestand>('crm'))!;
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id)!;
const starten = async (person = 'anna') => { const r = await kern.ablaufStarten(person, 'business', PIPELINE_REVIEW_ART, {}); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };
const bHops = () => hops.filter(h => h.pfad === '/api/crm/bestand');
const chance = async (id: string) => (await crm()).chancen.find(c => c.id === id)!;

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
  it('steht im Katalog, Business; Runde nur offene Deals der Person, rot vor gelb vor grün', async () => {
    const { ablaufArt } = await import('@/lib/ablauf/arten');
    expect(ablaufArt(PIPELINE_REVIEW_ART)).toBe(PIPELINE_REVIEW);
    expect(PIPELINE_REVIEW).toMatchObject({ bereich: 'business', aktionen: ['naechster', 'stufe', 'parken', 'ueberspringen', 'abschliessen'], kategorien: ['crm'] });
    const c = (id: string, x: Partial<Chance> = {}) => ({ id, stufe: 'bedarf', besitzer: 'anna', ...x }) as Chance;
    const amp: Record<string, string> = { a: 'gruen', b: 'rot', c: 'gelb' };
    expect(dealsDerRunde([c('a'), c('b'), c('c'), c('d', { besitzer: 'bernd' }), c('e', { stufe: 'gewonnen' })], 'anna', x => amp[x.id] ?? 'gruen', ['bedarf'], 10).map(x => x.c.id)).toEqual(['b', 'c', 'a']);
  });
});

describe('starten · Handgriffe über die offizielle Route', () => {
  it('friert nur Kennung/Stufe/Ampel ein — kein Titel, kein Name; andere Person / Privat / fremder Haushalt nichts', async () => {
    await saat();
    const a = await starten();
    expect(prDaten(a).eintraege.map(e => e.dealId).sort()).toEqual(['ch-eins', 'ch-zwei']);
    expect(a.schritte[0]).toMatchObject({ zustand: 'laeuft', ziel: { seite: 'deal' } });
    expect(JSON.stringify(await roh())).not.toMatch(/MARKE-|Beispiel GmbH|Vorname/);
    expect(hops).toEqual([]);
    expect(await kern.ablaufStarten('anna', 'privat', PIPELINE_REVIEW_ART, {})).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufSchritt('bernd', 'business', a.id, { aktion: 'ueberspringen' })).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufStarten('fremd', 'business', PIPELINE_REVIEW_ART, {})).toMatchObject({ ok: false, status: 403 });
  });
  it('naechster → PATCH /api/crm/bestand teil chancen mit Stand; Vergangenheit 400; Gegenprobe deal', async () => {
    const a = (await roh())[0];
    const id = prDaten(a).eintraege[0].dealId;
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'naechster', naechster: { text: 'Termin', datum: vor(1) } })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'naechster', deal: 'ch-falsch', naechster: { text: 'Termin', datum: nach(4) } })).toMatchObject({ ok: false, status: 409 });
    expect(hops).toEqual([]);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'naechster', naechster: { text: 'Termin abstimmen', datum: nach(4) } });
    expect(r.ok).toBe(true);
    expect(bHops()).toHaveLength(1);
    const op = (bHops()[0].body.ops as Record<string, unknown>[])[0];
    expect(op).toMatchObject({ liste: 'chancen', op: 'teil', id, felder: { naechsterSchritt: { text: 'Termin abstimmen', datum: nach(4) } } });
    expect(typeof op.stand).toBe('string');
    expect((await chance(id)).naechsterSchritt).toMatchObject({ datum: nach(4) });
    expect(r.ok && r.meldung).not.toMatch(/MARKE-|Beispiel/);
  });
  it('stufe verloren nur mit Grund; offene Stufe nur mit nächstem Schritt; dann wirkt sie über die Deal-Regeln', async () => {
    const a = (await roh())[0];
    const id = prDaten(a).eintraege[1].dealId;
    hops.length = 0;
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'stufe', stufe: 'verloren' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'stufe', stufe: 'diagnose' })).toMatchObject({ ok: false, status: 400 });
    expect(hops).toEqual([]);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'stufe', stufe: 'verloren', grund: 'Budget gestrichen' });
    expect(r.ok).toBe(true);
    expect((await chance(id)).stufe).toBe('verloren');
    const ab = await kern.ablaufAbschliessen('anna', 'business', a.id);
    expect(ab.ok && ab.meldung).toMatch(/1 verloren/);
  });
});

describe('nach fremdem Text nur als Karte', () => {
  it('naechster → Karte, keine Route; das Ja führt sie aus', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'naechster', naechster: { text: 'Nachfassen', datum: nach(2) } }, { fremdGelesen: true });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    const v = (await stapelRoh()).vorschlaege[0];
    expect(v).toMatchObject({ werkzeug: 'ablauf_weiter', fremdGelesen: true });
    expect(JSON.stringify(v)).not.toMatch(/MARKE-|Beispiel/);
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const lauf = await fuehreAus('ablauf_weiter', v.eingabe as Record<string, unknown>, 'http://test', { erzwingen: true, person: 'anna', freigegebenVon: 'anna', vorschlagId: String(v.id), bereich: 'business' });
    expect(lauf.ok).toBe(true);
    expect(bHops()).toHaveLength(1);
  });
  it('ablauf_lage: nur Kennung, Stufe, Ampel, Zähler — kein Titel, kein Schritt-Text, kein <fremde_daten>', async () => {
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE.ablauf_lage.lauf({}, 'http://test', 'anna', { sicht: 'business' } as never);
    const t = typeof r === 'string' ? r : r.meldung;
    expect(t).toMatch(/ch-/);
    expect(t).not.toMatch(/<fremde_daten|MARKE-|Beispiel GmbH|Vorname/);
  });
});
