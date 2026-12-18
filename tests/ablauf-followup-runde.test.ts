// ─── Ablauf-Art „Follow-up-Runde“ (18.12., Paket A1 „Vertrieb komplett“) ──────────────────────────────────────────────────────────────────
// Start friert nur Kennungen ein · erledigen/verschieben rufen die Follow-up-Route mit den richtigen Feldern · „sperre“ und alles nach fremdem
// Text nur als Karte · Entwurf nur als Karte (nichts versendet) · Art. 18 nie · andere Person / Sicht Privat / fremder Haushalt nichts ·
// Werkzeug-Antwort ohne Text Dritter. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand, FollowUp } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-fr-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-followup-runde', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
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
import { FOLLOWUP_RUNDE, FOLLOWUP_RUNDE_ART, frDaten, rundeAus, zielVon } from '@/lib/ablauf/arten/followup-runde';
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
const fu = (id: string, kontaktId: string, x: Partial<FollowUp> = {}): FollowUp => ({
  id, bezug: { art: 'kontakt', id: kontaktId }, kontaktId, art: 'anruf', text: `MARKE-FU-${id}`, faellig: vor(2), zustaendig: 'anna', status: 'offen', quelle: 'hand', angelegt: `${vor(10)}T09:00:00.000Z`, geaendert: `${vor(10)}T09:00:00.000Z`, ...x,
} as FollowUp);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins'), k('zwei'),
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never }),
    k('fremd', { besitzer: 'bernd', vorname: 'MARKE-BERND' }),
  ] });
  await db.saveJson('crm', { ...crmLeer(), followups: [
    fu('fu-eins', 'c-eins', { faellig: vor(3) }),
    fu('fu-zwei', 'c-zwei', { faellig: HEUTE }),
    fu('fu-gesperrt', 'c-gesperrt'),
    fu('fu-bernd', 'c-fremd', { zustaendig: 'bernd' }),
    fu('fu-spaeter', 'c-eins', { faellig: nach(20) }),
  ] });
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const crm = async () => (await db.loadJson<CrmBestand>('crm'))!;
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id)!;
const starten = async (person = 'anna') => { const r = await kern.ablaufStarten(person, 'business', FOLLOWUP_RUNDE_ART, {}); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };
const fuHops = () => hops.filter(h => h.pfad === '/api/crm/followup');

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
  it('steht im Katalog, Business, Aktionen erledigen · verschieben · entwurf · ueberspringen · abschliessen', async () => {
    const { ablaufArt } = await import('@/lib/ablauf/arten');
    expect(ablaufArt(FOLLOWUP_RUNDE_ART)).toBe(FOLLOWUP_RUNDE);
    expect(FOLLOWUP_RUNDE).toMatchObject({ bereich: 'business', aktionen: ['erledigen', 'verschieben', 'entwurf', 'ueberspringen', 'abschliessen'], kategorien: ['crm'] });
  });
  it('Runde: nur der Person, heute/überfällig, nie Art. 18; Überfälliges zuerst — Ziel Deal vor Kontakt', () => {
    const f = (id: string, x: Record<string, unknown>) => ({ id, art: 'anruf', text: '', faellig: '2026-12-18', name: '', bezug: { art: 'kontakt', id: 'c-a' }, zustaendig: 'anna', tageUeber: 0, gruppe: 'heute', virtuell: false, quelle: 'echt', ...x }) as never;
    const r = rundeAus([f('a', {}), f('b', { tageUeber: 3, gruppe: 'ueberfaellig' }), f('c', { zustaendig: 'bernd' }), f('d', { gruppe: 'woche' }), f('e', { kontaktId: 'c-x' })], 'anna', new Set(['c-x']), 10);
    expect(r.map(x => (x as { id: string }).id)).toEqual(['b', 'a']);
    expect(zielVon({ kontaktId: 'c-a', bezugArt: 'chance', bezugId: 'ch-1' })).toEqual({ seite: 'deal', kennung: 'ch-1' });
    expect(zielVon({ kontaktId: 'c-a', bezugArt: 'kontakt', bezugId: 'c-a' })).toEqual({ seite: 'kontakt', kennung: 'c-a' });
  });
});

describe('starten · erledigen · verschieben', () => {
  it('friert nur Kennungen ein (nie Text, nie Namen), Überfälliges zuerst; Art. 18 und die andere Person fehlen', async () => {
    await saat();
    const a = await starten();
    const d = frDaten(a);
    const echte = d.eintraege.filter(e => e.id.startsWith('fu-')).map(e => e.id);
    expect(echte).toEqual(['fu-eins', 'fu-zwei']);
    expect(a.schritte.at(-1)).toMatchObject({ id: 'abschluss' });
    expect(a.schritte[0]).toMatchObject({ zustand: 'laeuft', ziel: { seite: 'kontakt', kennung: 'c-eins' } });
    const gespeichert = JSON.stringify(await roh());
    expect(gespeichert).not.toMatch(/Vorname|MARKE-|example\.invalid|Beispiel GmbH/);
    expect(hops).toEqual([]);
    // Andere Person / Sicht Privat / fremder Haushalt: nichts.
    expect((await kern.ablaufStarten('anna', 'privat', FOLLOWUP_RUNDE_ART, {}))).toMatchObject({ ok: false, status: 403 });
    expect((await kern.ablaufSchritt('bernd', 'business', a.id, { aktion: 'ueberspringen' }))).toMatchObject({ ok: false, status: 404 });
    expect((await kern.ablaufStarten('fremd', 'business', FOLLOWUP_RUNDE_ART, {}))).toMatchObject({ ok: false, status: 403 });
  });
  it('erledigen → POST /api/crm/followup erledigen mit Ergebnis, Notiz, nächstem Schritt; das Follow-up ist erledigt', async () => {
    const a = (await roh())[0];
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'erledigen', ergebnis: 'gespraech', notiz: 'Kurz gesprochen', naechster: { text: 'Angebot nachfassen', datum: nach(5) } });
    expect(r.ok).toBe(true);
    expect(fuHops()).toHaveLength(1);
    expect(fuHops()[0]).toMatchObject({ methode: 'POST', person: 'anna', body: { aktion: 'erledigen', id: 'fu-eins', ergebnis: 'gespraech', notiz: 'Kurz gesprochen', naechster: { text: 'Angebot nachfassen', faellig: nach(5) } } });
    expect((await crm()).followups.find(f => f.id === 'fu-eins')).toMatchObject({ status: 'erledigt', ergebnis: 'gespraech' });
    expect(r.ok && r.meldung).not.toMatch(/Vorname|MARKE-/);
    expect((await roh())[0]).toMatchObject({ stelle: 1 });
  });
  it('verschieben → POST verschieben mit neuem Tag; Vergangenheit → 400 ohne Hop', async () => {
    const a = (await roh())[0];
    hops.length = 0;
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'verschieben', faellig: vor(1) })).toMatchObject({ ok: false, status: 400 });
    expect(hops).toEqual([]);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'verschieben', faellig: nach(7) });
    expect(r.ok).toBe(true);
    expect(fuHops()[0]).toMatchObject({ body: { aktion: 'verschieben', id: 'fu-zwei', faellig: nach(7) } });
    expect((await crm()).followups.find(f => f.id === 'fu-zwei')!.faellig).toBe(nach(7));
  });
  it('abschliessen: Bilanz nur mit Zahlen, schreibt nichts', async () => {
    const a = (await roh())[0];
    hops.length = 0;
    const r = await kern.ablaufAbschliessen('anna', 'business', a.id);
    expect(r.ok && r.meldung).toMatch(/1 erledigt, 1 verschoben/);
    expect(hops).toEqual([]);
  });
});

describe('Außenwirkung und Sperren nur als Karte', () => {
  it('Ergebnis „sperre“ → Karte (wartet_ja), keine Route; das Ja setzt die Werbesperre über die Follow-up-Route', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'erledigen', ergebnis: 'sperre' });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'wartet_ja' });
    const v = (await stapelRoh()).vorschlaege[0];
    expect(v).toMatchObject({ werkzeug: 'ablauf_weiter', rechte: 'loeschen' }); // Werbesperre: nur Klick (Gegenprüfung 18.12., Befund 1)
    expect(JSON.stringify(v)).not.toMatch(/Vorname|MARKE-/);
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const lauf = await fuehreAus('ablauf_weiter', v.eingabe as Record<string, unknown>, 'http://test', { erzwingen: true, person: 'anna', freigegebenVon: 'anna', vorschlagId: String(v.id), bereich: 'business' });
    expect(lauf.ok).toBe(true);
    expect(fuHops()[0].body).toMatchObject({ aktion: 'erledigen', id: 'fu-eins', ergebnis: 'sperre' });
    expect((await kontakt('c-eins')).werbesperre).toBeTruthy();
  });
  it('nach fremdem Text: erledigen und verschieben nur als Karte', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'verschieben', faellig: nach(3) }, { fremdGelesen: true });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    expect((await stapelRoh()).vorschlaege[0]).toMatchObject({ fremdGelesen: true, titel: expect.stringContaining('Prüfen') });
  });
  it('entwurf → Karte „Nachricht“ (crm_vorschlag), nichts versendet, Schritt läuft weiter; Antwort ohne Namen', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'entwurf', kanal: 'mail', text: 'Hallo, kurz nachgefasst.', betreff: 'Nachfassen' });
    expect(r.ok).toBe(true);
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(r.ok && r.meldung).not.toMatch(/Vorname|MARKE-|example\.invalid/);
    expect(hops).toEqual([]);
    expect((await stapelRoh()).vorschlaege[0]).toMatchObject({ werkzeug: 'crm_vorschlag' });
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'laeuft' });
    expect(frDaten((await roh())[0]).eintraege[0].entwurf).toBe(1);
  });
});

describe('Manni-Werkzeug: ablauf_lage ohne Text Dritter', () => {
  it('nur Kennungen, Art, Fälligkeit, Zähler — kein Follow-up-Text, kein Name, kein <fremde_daten>', async () => {
    await saat();
    await starten();
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE.ablauf_lage.lauf({}, 'http://test', 'anna', { sicht: 'business' } as never);
    const t = typeof r === 'string' ? r : r.meldung;
    expect(t).toContain('fu-eins');
    expect(t).not.toMatch(/<fremde_daten|Vorname|MARKE-|example\.invalid|Beispiel GmbH/);
  });
});
