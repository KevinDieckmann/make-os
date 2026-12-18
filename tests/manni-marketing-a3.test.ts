// ─── Paket A3 „Marketing, Netzwerken, Events“ (18.12., Vision Control) ────────────────────────────────────────────────────────────────────
// Rein: Pflege-Regel (wie „Wer ist heute dran?“), anstehende/nachzubereitende Events, Redaktionsplan, Kampagnen-Zahlen.
// Werkzeuge: netzwerk_lage nur Kennungen und Zahlen (kein Name, keine Notiz, kein <fremde_daten>), Sicht Privat / fremder Haushalt nichts;
// event_notiz · kampagne_zuordnen · netzwerk_erinnerung über die offiziellen Routen (Werbesperre nie in eine Kampagne, nichts doppelt).
// Abläufe: netzwerk-runde · event-vorbereiten · event-nachbereiten — friert nur Kennungen ein, Wirkungen über die Routen, Entwürfe nur als Karte,
// nach fremdem Text Karte. Werkzeug-Wahl und Bühne. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Beitrag, CrmBestand, Event, Kampagne, Teilnahme } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-a3-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-a3-marketing', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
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
import { eventsAnstehend, eventsNachzubereiten, gaesteZahlen, kampagnenKurz, pflegeKandidaten, redaktionsplan } from '@/lib/manni/marketing-lage';
import { NETZWERK_RUNDE, NETZWERK_RUNDE_ART, nrDaten } from '@/lib/ablauf/arten/netzwerk-runde';
import { EVENT_VORBEREITEN, EVENT_VORBEREITEN_ART, evDaten, offenePunkte } from '@/lib/ablauf/arten/event-vorbereiten';
import { EVENT_NACHBEREITEN, EVENT_NACHBEREITEN_ART, enDaten, nachzufassendeGaeste } from '@/lib/ablauf/arten/event-nachbereiten';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let W: typeof import('@/lib/manni/marketing-werkzeuge');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const nach = (n: number) => vor(-n);
const NAMEN = /Vorname|MARKE-|example\.invalid|Beispiel GmbH|<fremde_daten/;

const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(400), geaendertAm: vor(400),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(10), ...x,
} as Kontakt);
const ev = (id: string, x: Partial<Event> = {}): Event => ({ id, titel: `MARKE-EVENT-${id}`, format: 'dinner', ziel: 'Austausch', datum: nach(10), status: 'geplant', ...x } as Event);
const tn = (id: string, eventId: string, kontaktId: string, status: Teilnahme['status'], x: Partial<Teilnahme> = {}): Teilnahme => ({ id, eventId, kontaktId, status, ...x } as Teilnahme);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('alte', { kreis: 'A', letzterKontakt: vor(90) }),
    k('still', { kreis: 'B', letzterKontakt: vor(120) }),
    k('frisch', { kreis: 'A', letzterKontakt: vor(3) }),
    k('multi', { lebensphase: 'multiplikator', kreis: 'C', letzterKontakt: vor(200) } as Partial<Kontakt>),
    k('gesperrt', { kreis: 'A', letzterKontakt: vor(300), vorname: 'MARKE-EINGESCHRAENKT', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never }),
    k('bernds', { kreis: 'A', letzterKontakt: vor(300), besitzer: 'bernd' }),
    k('werbung', { kreis: 'C', werbesperre: { seit: vor(10), grund: 'Wunsch' } }),
    k('gast1', { kreis: 'C' }), k('gast2', { kreis: 'C' }),
  ] });
  await db.saveJson('crm', { ...crmLeer(),
    events: [
      ev('ev-bald', { datum: nach(5), kapazitaet: 20, notiz: 'MARKE-NOTIZ-ALT', checkliste: [
        { id: 'p-catering', text: 'MARKE-Catering bestellen', tageVorher: 7, erledigt: false },
        { id: 'p-raum', text: 'MARKE-Raum buchen', tageVorher: 21, erledigt: false },
        { id: 'p-fertig', text: 'Fertig', tageVorher: 30, erledigt: true },
        { id: 'p-spaet', text: 'MARKE-Namensschilder', tageVorher: 1, erledigt: false },
      ] }),
      ev('ev-vorbei', { datum: vor(4), status: 'durchgefuehrt' }),
      ev('ev-abgesagt', { datum: nach(3), status: 'abgesagt' }),
    ],
    teilnahmen: [
      tn('t-1', 'ev-bald', 'c-gast1', 'zugesagt'), tn('t-2', 'ev-bald', 'c-gast2', 'eingeladen'),
      tn('t-3', 'ev-vorbei', 'c-gast1', 'da'), tn('t-4', 'ev-vorbei', 'c-gast2', 'da'), tn('t-5', 'ev-vorbei', 'c-gesperrt', 'da'),
      tn('t-6', 'ev-vorbei', 'c-alte', 'da', { followUpAm: vor(1) }),
    ],
    beitraege: [
      { id: 'b-plan', titel: 'MARKE-BEITRAG', kanal: 'linkedin', status: 'geplant', datum: nach(6), wirkung: [], quellen: [] },
      { id: 'b-alt', titel: 'MARKE-ALT', kanal: 'linkedin', status: 'entwurf', datum: vor(2), wirkung: [], quellen: [] },
      { id: 'b-idee', titel: 'MARKE-IDEE', kanal: 'blog', status: 'idee', wirkung: [], quellen: [] },
    ] as unknown as Beitrag[],
    kampagnen: [
      { id: 'ka-1', name: 'MARKE-KAMPAGNE', playbook: 'frei', ziel: 'Termine', zielgruppe: {}, kanal: 'mail', status: 'aktiv', schritte: [{ id: 's1', text: 'x', tag: 0, erledigt: false }], kontaktIds: ['c-gast1'], ergebnisse: [] },
      { id: 'ka-zu', name: 'Zu', playbook: 'frei', ziel: 'x', zielgruppe: {}, kanal: 'mail', status: 'abgeschlossen', schritte: [], kontaktIds: [], ergebnisse: [] },
    ] as unknown as Kampagne[],
  });
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const crm = async () => (await db.loadJson<CrmBestand>('crm'))!;
const lauf = async (name: string, i: Record<string, unknown>, person = 'anna', sicht: 'business' | 'privat' = 'business') => {
  const r = await W.MARKETING_A3_WERKZEUGE[name].lauf(i, 'http://test', person, { sicht } as never);
  return typeof r === 'string' ? { ok: true, text: r } : { ok: r.ok !== false && !('klasse' in r && r.klasse), text: (r as { meldung?: string }).meldung ?? '', r };
};

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  W = await import('@/lib/manni/marketing-werkzeuge');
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

describe('rein', () => {
  it('Pflege: Kreis A/B und Multiplikatoren über dem Takt, nur der Person, Rang absteigend', async () => {
    await saat();
    const kontakte = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.filter(x => !x.eingeschraenkt);
    const p = pflegeKandidaten(kontakte, undefined, HEUTE, 'anna');
    expect(p.map(x => x.kontaktId)).toEqual(['c-alte', 'c-still', 'c-multi'].sort((a, b) => p.findIndex(y => y.kontaktId === a) - p.findIndex(y => y.kontaktId === b)));
    expect(p.map(x => x.kontaktId)).not.toContain('c-frisch');
    expect(p.map(x => x.kontaktId)).not.toContain('c-bernds');
    expect(p[0].rang).toBeGreaterThanOrEqual(p.at(-1)!.rang);
    expect(pflegeKandidaten(kontakte, undefined, HEUTE, null).map(x => x.kontaktId)).toContain('c-bernds');
  });
  it('Events, Gäste, Redaktion, Kampagnen — nur Zahlen', async () => {
    const c = await crm();
    const an = eventsAnstehend(c.events, c.teilnahmen, HEUTE);
    expect(an.map(e => e.eventId)).toEqual(['ev-bald']);
    expect(an[0]).toMatchObject({ offenePunkte: 3, inTagen: 5, gaeste: { zugesagt: 1, eingeladen: 1 } });
    expect(an[0].faelligePunkte).toBe(2); // Catering (7) und Raum (21) — Namensschilder (1) noch nicht
    expect(eventsNachzubereiten(c.events, c.teilnahmen, HEUTE)).toMatchObject([{ eventId: 'ev-vorbei', gaeste: { da: 4, nachzufassen: 3 } }]); // rein: ohne Art.-18-Filter (das macht die Sicht)
    expect(eventsNachzubereiten(c.events, c.teilnahmen.filter(t => t.kontaktId !== 'c-gesperrt'), HEUTE)).toMatchObject([{ eventId: 'ev-vorbei', gaeste: { da: 3, nachzufassen: 2 } }]);
    expect(gaesteZahlen('ev-vorbei', c.teilnahmen).da).toBe(4);
    const rp = redaktionsplan(c.beitraege, HEUTE);
    expect(rp.geplant.map(b => [b.beitragId, b.ueberfaellig])).toEqual([['b-alt', true], ['b-plan', false]]);
    expect(rp.ohneDatum).toBe(1);
    expect(kampagnenKurz(c.kampagnen)).toEqual([expect.objectContaining({ kampagneId: 'ka-1', kontakte: 1, schritteOffen: 1 })]);
    expect(offenePunkte(c.events[0], HEUTE).map(p => p.punktId)).toEqual(['p-raum', 'p-catering', 'p-spaet']);
    expect(nachzufassendeGaeste('ev-vorbei', c.teilnahmen, new Set(['c-gesperrt'])).map(g => g.kontaktId)).toEqual(['c-gast1', 'c-gast2']);
  });
});

describe('Werkzeuge', () => {
  it('netzwerk_lage: Kennungen und Zahlen, kein Name, kein Titel, keine Notiz; Sicht Privat und fremder Haushalt nichts', async () => {
    await saat();
    const r = await lauf('netzwerk_lage', {});
    expect(r.ok).toBe(true);
    expect(r.text).toContain('kontakt=c-alte');
    expect(r.text).toContain('event=ev-bald');
    expect(r.text).toContain('beitrag=b-plan');
    expect(r.text).toContain('kampagne=ka-1');
    expect(r.text).not.toMatch(NAMEN);
    expect(r.text).not.toContain('c-gesperrt');
    expect((await lauf('netzwerk_lage', {}, 'anna', 'privat')).ok).toBe(false);
    expect((await lauf('netzwerk_lage', {}, 'fremd')).ok).toBe(false);
    expect(hops).toEqual([]);
  });
  it('event_notiz → PATCH /api/crm/bestand mit Stand, angehängt; zweimal derselbe Satz nichts doppelt; zu lang 413-Klasse', async () => {
    await saat();
    const r = await lauf('event_notiz', { event: 'ev-bald', notiz: 'Getränke klären' });
    expect(r.ok).toBe(true);
    expect(hops[0]).toMatchObject({ pfad: '/api/crm/bestand', methode: 'PATCH', person: 'anna' });
    expect((await crm()).events.find(e => e.id === 'ev-bald')!.notiz).toBe(`MARKE-NOTIZ-ALT\n${HEUTE} · Getränke klären`);
    hops.length = 0;
    expect((await lauf('event_notiz', { event: 'ev-bald', notiz: 'Getränke klären' })).text).toMatch(/nichts doppelt/);
    expect(hops).toEqual([]);
    expect((await lauf('event_notiz', { event: 'ev-bald', notiz: 'x'.repeat(700) })).ok).toBe(false);
  });
  it('kampagne_zuordnen: zugeordnet über die Route; Werbesperre, Art. 18, abgeschlossene Kampagne nie', async () => {
    await saat();
    expect((await lauf('kampagne_zuordnen', { kampagne: 'ka-1', kontakt: 'c-alte' })).ok).toBe(true);
    expect((await crm()).kampagnen.find(x => x.id === 'ka-1')!.kontaktIds).toEqual(['c-gast1', 'c-alte']);
    hops.length = 0;
    expect((await lauf('kampagne_zuordnen', { kampagne: 'ka-1', kontakt: 'c-werbung' })).ok).toBe(false);
    expect((await lauf('kampagne_zuordnen', { kampagne: 'ka-1', kontakt: 'c-gesperrt' })).ok).toBe(false);
    expect((await lauf('kampagne_zuordnen', { kampagne: 'ka-zu', kontakt: 'c-alte' })).ok).toBe(false);
    expect(hops).toEqual([]);
  });
  it('netzwerk_erinnerung → Follow-up am Kontakt (Quelle kadenz); am selben Tag nichts doppelt', async () => {
    await saat();
    const r = await lauf('netzwerk_erinnerung', { kontakt: 'c-still', faellig: nach(14) });
    expect(r.ok).toBe(true);
    expect(hops[0]).toMatchObject({ pfad: '/api/crm/followup', body: { aktion: 'anlegen', kontaktId: 'c-still', faellig: nach(14), quelle: 'kadenz' } });
    expect((await crm()).followups.filter(f => f.kontaktId === 'c-still')).toHaveLength(1);
    hops.length = 0;
    expect((await lauf('netzwerk_erinnerung', { kontakt: 'c-still', faellig: nach(14) })).text).toMatch(/nichts doppelt/);
    expect(hops).toEqual([]);
    expect((await lauf('netzwerk_erinnerung', { kontakt: 'c-still', faellig: vor(1) })).ok).toBe(false);
  });
});

describe('Abläufe', () => {
  it('stehen im Katalog, Business, mit ihren Aktionen', async () => {
    const { ablaufArt } = await import('@/lib/ablauf/arten');
    expect(ablaufArt(NETZWERK_RUNDE_ART)).toBe(NETZWERK_RUNDE);
    expect(ablaufArt(EVENT_VORBEREITEN_ART)).toBe(EVENT_VORBEREITEN);
    expect(ablaufArt(EVENT_NACHBEREITEN_ART)).toBe(EVENT_NACHBEREITEN);
    for (const a of [NETZWERK_RUNDE, EVENT_VORBEREITEN, EVENT_NACHBEREITEN]) expect(a.bereich).toBe('business');
  });
  it('netzwerk-runde: nur Kennungen eingefroren; ergebnis → Aktivität; verschieben → Erinnerung; sperre nur Karte; Privat 403', async () => {
    await saat();
    const s = await kern.ablaufStarten('anna', 'business', NETZWERK_RUNDE_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const d = nrDaten(s.ablauf);
    expect(d.eintraege.map(e => e.kontaktId)).not.toContain('c-gesperrt');
    expect(JSON.stringify(await roh())).not.toMatch(/Vorname|MARKE-|example\.invalid/);
    expect(s.ablauf.schritte[0].ziel).toEqual({ seite: 'kontakt', kennung: d.eintraege[0].kontaktId });
    expect(await kern.ablaufStarten('anna', 'privat', NETZWERK_RUNDE_ART, {})).toMatchObject({ ok: false, status: 403 });
    // Gespräch ohne nächsten Schritt → 400, nichts geschrieben.
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ergebnis', ergebnis: 'gespraech' })).toMatchObject({ ok: false, status: 400 });
    const r1 = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ergebnis', ergebnis: 'gespraech', notiz: 'Kurz gesprochen', naechster: { text: 'Kaffee', datum: nach(20) } });
    expect(r1.ok).toBe(true);
    expect(hops.find(h => h.pfad === '/api/crm/aktivitaet')).toMatchObject({ body: { id: d.eintraege[0].kontaktId, ergebnis: 'gespraech' } });
    expect(r1.ok && r1.meldung).not.toMatch(NAMEN);
    const r2 = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'verschieben', faellig: nach(30) });
    expect(r2.ok).toBe(true);
    expect(hops.find(h => h.pfad === '/api/crm/followup')).toMatchObject({ body: { aktion: 'anlegen', kontaktId: d.eintraege[1].kontaktId, quelle: 'kadenz' } });
    hops.length = 0;
    const r3 = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    expect(r3.ok && r3.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    expect(JSON.stringify((await stapelRoh()).vorschlaege)).not.toMatch(/Vorname|MARKE-/);
  });
  it('event-vorbereiten: nächstes eigenes Event; Punkt abhaken über /api/crm/events; Einladung nur Karte; nach fremdem Text Karte', async () => {
    await saat();
    const s = await kern.ablaufStarten('anna', 'business', EVENT_VORBEREITEN_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const d = evDaten(s.ablauf);
    expect(d.eventId).toBe('ev-bald');
    expect(d.punkte.map(p => p.punktId)).toEqual(['p-raum', 'p-catering', 'p-spaet']);
    expect(s.ablauf.schritte.map(x => x.id)).toEqual(['p1', 'p2', 'p3', 'gaeste', 'abschluss']);
    expect(JSON.stringify(await roh())).not.toMatch(/MARKE-/);
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt', punkt: 'p-falsch' })).toMatchObject({ ok: false, status: 409 });
    const r = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt', punkt: 'p-raum' });
    expect(r.ok).toBe(true);
    expect(hops[0]).toMatchObject({ pfad: '/api/crm/events', body: { aktion: 'punkt', eventId: 'ev-bald', aenderung: { op: 'aendern', id: 'p-raum', felder: { erledigt: true } } } });
    expect((await crm()).events.find(e => e.id === 'ev-bald')!.checkliste!.find(p => p.id === 'p-raum')!.erledigt).toBe(true);
    hops.length = 0;
    const karte = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'erledigt' }, { fremdGelesen: true });
    expect(karte.ok && karte.vorschlagId).toMatch(/^v-/);
    expect(hops).toEqual([]);
    // Der fremde Ablauf und Event-Start mit unbekannter Kennung.
    expect(await kern.ablaufStarten('anna', 'business', EVENT_VORBEREITEN_ART, { event: 'ev-abgesagt' })).toMatchObject({ ok: false, status: 409 });
  });
  it('event-vorbereiten: Einladung als Karte (crm_vorschlag), nichts versendet, Schritt läuft weiter', async () => {
    await saat();
    const s = await kern.ablaufStarten('anna', 'business', EVENT_VORBEREITEN_ART, { event: 'ev-bald' });
    if (!s.ok) throw new Error(s.fehler);
    const r = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'entwurf', kontakt: 'c-gast2', text: 'Herzliche Einladung zum Abend.' });
    // Je nach Kanal-Ampel des erfundenen Kontakts: Karte oder Ablehnung — nie ein Hop, nie Versand.
    expect(hops).toEqual([]);
    if (r.ok) { expect(r.vorschlagId).toMatch(/^v-/); expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'laeuft' }); }
    else expect(r.status).toBe(409);
  });
  it('event-nachbereiten: jüngstes Event mit Offenem, Art. 18 und Nachgefasste fehlen; nachfassen + Follow-up; abschliessen mit Notiz', async () => {
    await saat();
    const s = await kern.ablaufStarten('anna', 'business', EVENT_NACHBEREITEN_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const d = enDaten(s.ablauf);
    expect(d.eventId).toBe('ev-vorbei');
    expect(d.gaeste.map(g => g.kontaktId)).toEqual(['c-gast1', 'c-gast2']);
    expect(JSON.stringify(await roh())).not.toMatch(/Vorname|MARKE-|example\.invalid/);
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ergebnis', ergebnis: 'mailbox' })).toMatchObject({ ok: false, status: 400 });
    const r = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ergebnis', ergebnis: 'gespraech', naechster: { text: 'Angebot schicken', datum: nach(7) } });
    expect(r.ok).toBe(true);
    expect(hops.find(h => h.pfad === '/api/crm/events')).toMatchObject({ body: { aktion: 'nachfassen', eventId: 'ev-vorbei', teilnahmeId: 't-3', ergebnis: 'gespraech' } });
    expect(hops.find(h => h.pfad === '/api/crm/followup')).toMatchObject({ body: { aktion: 'anlegen', kontaktId: 'c-gast1', bezug: { art: 'event', id: 'ev-vorbei' }, quelle: 'event' } });
    const c = await crm();
    expect(c.teilnahmen.find(t => t.id === 't-3')!.followUpAm).toBe(HEUTE);
    expect(r.ok && r.meldung).not.toMatch(NAMEN);
    const r2 = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'verschieben', faellig: nach(3) });
    expect(r2.ok).toBe(true);
    const ende = await kern.ablaufAbschliessen('anna', 'business', s.ablauf.id, { gelernt: 'Kleinere Runde war besser' });
    expect(ende.ok).toBe(true);
    expect((await crm()).events.find(e => e.id === 'ev-vorbei')!.notiz).toContain('Nachbereitung: Kleinere Runde war besser');
  });
  it('ablauf_lage ohne Text Dritter', async () => {
    await saat();
    await kern.ablaufStarten('anna', 'business', EVENT_VORBEREITEN_ART, {});
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE.ablauf_lage.lauf({}, 'http://test', 'anna', { sicht: 'business' } as never);
    const t = typeof r === 'string' ? r : r.meldung;
    expect(t).toContain('ev-bald');
    expect(t).not.toMatch(NAMEN);
  });
});

describe('Verdrahtung', () => {
  it('Werkzeug-Wahl: Netzwerk- und Event-Fragen bringen die Werkzeuge, ≤ 20; Abläufe über ihre Wörter', async () => {
    const { manniWerkzeugWahl, MANNI_GRENZE } = await import('@/lib/manni/werkzeug-wahl');
    const alle = new Set([...Object.keys(W.MARKETING_A3_WERKZEUGE), 'events_lage', 'besuche_lage', 'crm_vorschlag', 'kennzahlen', 'marketing_lage', 'kampagnen_lage', 'ablauf_starten', 'ablauf_weiter', 'ablauf_lage', 'an_head', 'create_task']);
    const w1 = manniWerkzeugWahl({ text: 'Wen sollte ich mal wieder anrufen, wer ist lange nicht kontaktiert?', verfuegbar: alle, modus: 'business' }).namen;
    expect(w1).toEqual(expect.arrayContaining(['netzwerk_lage', 'netzwerk_erinnerung']));
    expect(w1.length).toBeLessThanOrEqual(MANNI_GRENZE);
    expect(manniWerkzeugWahl({ text: 'Ordne sie der Kampagne zu', verfuegbar: alle, modus: 'business' }).namen).toContain('kampagne_zuordnen');
    expect(manniWerkzeugWahl({ text: 'Lass uns das Event vorbereiten', verfuegbar: alle, modus: 'business' }).namen).toContain('ablauf_starten');
    expect(manniWerkzeugWahl({ text: 'Lass uns das Event vorbereiten', verfuegbar: alle, modus: 'privat' }).namen).not.toContain('netzwerk_lage');
  });
  it('Verträge: Bereich Business, lesen/intern, kein Schema-Feld für Bereich oder Modus', async () => {
    const { EINORDNUNG } = await import('@/lib/werkzeuge/einordnung');
    expect(EINORDNUNG.netzwerk_lage.rechte).toBe('lesen');
    for (const n of ['event_notiz', 'kampagne_zuordnen', 'netzwerk_erinnerung']) expect(EINORDNUNG[n].rechte).toBe('intern');
    for (const d of W.MARKETING_A3_WERKZEUG_DEFS) for (const f of Object.keys(d.input_schema.properties)) expect(['space', 'bereich', 'modus', 'sicht']).not.toContain(f);
  });
  it('Bühne: Beitrag ist eine Business-Art mit Adresse in den Redaktionsplan', async () => {
    const { BUEHNEN_DATENSATZ } = await import('@/lib/manni/buehne-datensatz');
    expect(BUEHNEN_DATENSATZ.beitrag.bereich).toBe('business');
    expect(BUEHNEN_DATENSATZ.beitrag.weg({ kennung: 'b-1' } as never)).toMatch(/redaktion.*b-1/);
  });
});
