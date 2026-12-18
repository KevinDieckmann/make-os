// ─── Ablauf-Art „Qualifizierungsrunde“ (18.12., Paket A1 „Vertrieb komplett“) ──────────────────────────────────────────────────────────────────
// Start friert nur Kennung + Art ein · setze/uebernehmen über POST /api/crm/lead · parken/raus IMMER nur Karte, das Ja wirkt · Fragen nur aus den
// Scoring-Einstellungen · Art. 18 nie · andere Person / Sicht Privat / fremder Haushalt nichts · Werkzeug-Antwort ohne Text Dritter. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-qr-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-qualifizierung', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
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
import { QUALIFIZIERUNG_RUNDE, QUALIFIZIERUNG_RUNDE_ART, qrDaten, qrZiel } from '@/lib/ablauf/arten/qualifizierung-runde';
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
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('eins', { firma: '', firmaId: undefined }), k('zwei', { firma: '', firmaId: undefined }),
    k('gesperrt', { vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never }),
    k('fremd', { besitzer: 'bernd', vorname: 'MARKE-BERND' }),
  ] });
  await db.saveJson('crm', crmLeer());
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const crm = async () => (await db.loadJson<CrmBestand>('crm'))!;
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id)!;
const starten = async (person = 'anna') => { const r = await kern.ablaufStarten(person, 'business', QUALIFIZIERUNG_RUNDE_ART, {}); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };
const lHops = () => hops.filter(h => h.pfad === '/api/crm/lead');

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
  it('steht im Katalog, Business, Aktionen setze · uebernehmen · parken · raus · ueberspringen · abschliessen; Ziel nach Präfix', async () => {
    const { ablaufArt } = await import('@/lib/ablauf/arten');
    expect(ablaufArt(QUALIFIZIERUNG_RUNDE_ART)).toBe(QUALIFIZIERUNG_RUNDE);
    expect(QUALIFIZIERUNG_RUNDE).toMatchObject({ bereich: 'business', aktionen: ['setze', 'uebernehmen', 'parken', 'raus', 'ueberspringen', 'abschliessen'], kategorien: ['crm'] });
    expect(qrZiel({ id: 'f-x', art: 'firma' })).toEqual({ seite: 'firma', kennung: 'f-x' });
    expect(qrZiel({ id: 'c-x', art: 'person' })).toEqual({ seite: 'kontakt', kennung: 'c-x' });
  });
});

describe('starten · setze · parken/raus nur als Karte', () => {
  const frage = async () => {
    const { standardScoring } = await import('@/lib/crm/scoring');
    const k1 = standardScoring().sales.teile.flatMap(t => t.kriterien).find(x => x.quelle === 'frage')!;
    return { id: k1.id, stufe: k1.stufen[0].id };
  };
  it('friert nur Kennung + Art ein; Art. 18 und Leads der anderen Person fehlen; Privat / fremder Haushalt nichts', async () => {
    await saat();
    const r = await kern.ablaufStarten('anna', 'business', QUALIFIZIERUNG_RUNDE_ART, {});
    if (!r.ok) throw new Error(`nicht gestartet: ${r.fehler}`);
    const ids = qrDaten(r.ablauf).eintraege.map(e => e.id);
    expect(ids).not.toContain('c-gesperrt');
    expect(ids).not.toContain('c-fremd');
    for (const e of qrDaten(r.ablauf).eintraege) expect(Object.keys(e).sort()).toEqual(['art', 'id']);
    expect(JSON.stringify(await roh())).not.toMatch(/Vorname|MARKE-|example\.invalid/);
    expect(hops).toEqual([]);
    expect(await kern.ablaufStarten('anna', 'privat', QUALIFIZIERUNG_RUNDE_ART, {})).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufSchritt('bernd', 'business', r.ablauf.id, { aktion: 'ueberspringen' })).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufStarten('fremd', 'business', QUALIFIZIERUNG_RUNDE_ART, {})).toMatchObject({ ok: false, status: 403 });
  });
  it('setze: unbekannte Frage/Stufe 400 ohne Hop; gültig → POST /api/crm/lead setze mit stufen und geprueft', async () => {
    const a = (await roh())[0];
    expect(a).toBeTruthy();
    const id = qrDaten(a).eintraege[0].id;
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'setze', stufen: { gibtsnicht: 'x' } })).toMatchObject({ ok: false, status: 400 });
    const f = await frage();
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'setze', stufen: { [f.id]: 'keine-stufe' } })).toMatchObject({ ok: false, status: 400 });
    expect(hops).toEqual([]);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'setze', stufen: { [f.id]: f.stufe }, geprueft: true });
    expect(r.ok).toBe(true);
    expect(lHops()[0]).toMatchObject({ methode: 'POST', person: 'anna', body: { aktion: 'setze', id, felder: { stufen: { [f.id]: f.stufe }, geprueft: true } } });
    expect(r.ok && r.meldung).toMatch(/Score \d+/);
    expect(r.ok && r.meldung).not.toMatch(/Vorname|MARKE-|example\.invalid/);
  });
  it('parken/raus: immer Karte (auch ohne fremden Text), raus braucht grund_art; das Ja wirkt', async () => {
    await saat();
    const r0 = await kern.ablaufStarten('anna', 'business', QUALIFIZIERUNG_RUNDE_ART, {});
    if (!r0.ok) throw new Error(`nicht gestartet: ${r0.fehler}`);
    const a = r0.ablauf;
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'raus' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'parken', wiedervorlage: vor(1) })).toMatchObject({ ok: false, status: 400 });
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'parken', wiedervorlage: nach(30), grund: 'Später wieder' });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'wartet_ja' });
    const v = (await stapelRoh()).vorschlaege[0];
    expect(v).toMatchObject({ werkzeug: 'ablauf_weiter', rechte: 'intern' });
    expect(JSON.stringify(v)).not.toMatch(/Vorname|MARKE-/);
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const lauf = await fuehreAus('ablauf_weiter', v.eingabe as Record<string, unknown>, 'http://test', { erzwingen: true, person: 'anna', freigegebenVon: 'anna', vorschlagId: String(v.id), bereich: 'business' });
    expect(lauf.ok).toBe(true);
    expect((await roh())[0].schritte[0].zustand).toBe('fertig');
  });
  it('ablauf_lage: Kennung, Status, Score, offene Fragen-Kennungen — kein Name, kein <fremde_daten>', async () => {
    expect((await roh())[0]).toBeTruthy();
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE.ablauf_lage.lauf({}, 'http://test', 'anna', { sicht: 'business' } as never);
    const t = typeof r === 'string' ? r : r.meldung;
    expect(t).not.toMatch(/<fremde_daten|Vorname|MARKE-|example\.invalid/);
  });
});
