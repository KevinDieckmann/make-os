// ─── Durchgespielt: ein Vertriebstag mit Manni (18.12., Sales zuerst) ─────────────────────────────────────────────────────────────────────
// Ein realistischer Tag einer Vertrieblerin über die vier Vertriebs-Abläufe — morgens Pipeline-Review, dann Follow-up-Runde, Power Hour,
// nachmittags Qualifizierung — von vorne bis hinten über den echten Kern und die echten Routen (innen()). Dazu die Randfälle: leere Pipeline,
// Werbesperre und Art. 18, Kontakt gelöscht während des Ablaufs, zweimal derselbe Zug, zwei Abläufe gleichzeitig (unterbrechen und fortsetzen),
// der andere Bereich. Inhaltlich geprüft wie ein Vertriebsleiter: Reihenfolge, Ziel je Schritt, Ergebnisse im CRM, ehrliche Bilanz, Vorschläge
// für morgen. Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { Chance, CrmBestand, FollowUp } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 90_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-vertrieb-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-vertrieb-tag', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
teamWieKonten('anna', 'bernd');

import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { POWER_HOUR_ART, phBilanz, phDaten, phZaehler } from '@/lib/ablauf/arten/power-hour';
import { FOLLOWUP_RUNDE_ART, frBilanz, frDaten, rundeAus } from '@/lib/ablauf/arten/followup-runde';
import { PIPELINE_REVIEW_ART, dealZiel, prDaten } from '@/lib/ablauf/arten/pipeline-review';
import { QUALIFIZIERUNG_RUNDE_ART, qrBilanz, qrDaten } from '@/lib/ablauf/arten/qualifizierung-runde';
import type { Faellig } from '@/lib/crm/followup';
import { stapelLeeren, stapelRoh } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const nach = (n: number) => vor(-n);
const J = '2026-01-01T09:00:00.000Z';
const NAMEN = /Vorname|MARKE-|example\.invalid|Beispiel GmbH|\+49/;

const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(200), geaendertAm: vor(200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(30), ...x,
} as Kontakt);
const deal = (id: string, x: Partial<Chance> = {}): Chance => ({
  id, titel: `MARKE-TITEL-${id}`, kontaktIds: ['c-deal'], firma: 'Beispiel GmbH', art: 'retainer', wert: { betrag: 1000, basis: 'monat' },
  stufe: 'bedarf', historie: [{ stufe: 'bedarf', am: J, von: 'anna' }], naechsterSchritt: { text: `MARKE-SCHRITT-${id}`, datum: nach(5) },
  gesellschaft: 'kdc', besitzer: 'anna', angelegt: J, geaendert: J, ...x,
} as Chance);
const fu = (id: string, kontaktId: string, x: Partial<FollowUp> = {}): FollowUp => ({
  id, bezug: { art: 'kontakt', id: kontaktId }, kontaktId, art: 'anruf', text: `MARKE-FU-${id}`, faellig: vor(2), zustaendig: 'anna', status: 'offen', quelle: 'hand', angelegt: `${vor(10)}T09:00:00.000Z`, geaendert: `${vor(10)}T09:00:00.000Z`, ...x,
} as FollowUp);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);

/** Der Bestand am Morgen: eine Vertrieblerin (anna) mit Zusagen, einem heißen Deal, stillen Kontakten, neuen Leads — dazu Sperren und eine Kollegin. */
const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [
    k('zusage', { naechsterSchritt: { text: 'MARKE-ZUSAGE', datum: vor(1) } }),
    k('deal', { naechsterSchritt: { text: 'MARKE-DEAL', datum: vor(3) } }),
    k('still', { letzterKontakt: vor(120), naechsterSchritt: { text: 'MARKE-STILL', datum: vor(2) } }),
    k('loesch', { naechsterSchritt: { text: 'MARKE-LOESCH', datum: vor(1) } }),
    k('lead1', { firma: '', firmaId: undefined, letzterKontakt: undefined }),
    k('lead2', { firma: '', firmaId: undefined, letzterKontakt: undefined }),
    // Werbesperre: darf in keiner Anruf-Runde auftauchen.
    k('sperre', { vorname: 'MARKE-SPERRE', werbesperre: { seit: vor(10), quelle: 'anruf', von: 'anna' } as never, naechsterSchritt: { text: 'MARKE-S', datum: vor(1) } }),
    // Art. 18: nie, nirgends.
    k('art18', { vorname: 'MARKE-ART18', eingeschraenkt: { seit: vor(5), grund: 'Antrag', von: 'anna' } as never, naechsterSchritt: { text: 'MARKE-A', datum: vor(1) } }),
    // Gehört der Kollegin.
    k('bernd', { besitzer: 'bernd', vorname: 'MARKE-BERND', naechsterSchritt: { text: 'MARKE-B', datum: vor(1) } }),
  ] });
  await db.saveJson('crm', { ...crmLeer(),
    chancen: [
      deal('ch-heiss', { stufe: 'angebot', naechsterSchritt: { text: 'MARKE-H', datum: vor(3) } }),
      deal('ch-ohne', { stufe: 'bedarf', naechsterSchritt: undefined }),
      deal('ch-gruen', { stufe: 'diagnose', naechsterSchritt: { text: 'MARKE-G', datum: nach(5) }, geaendert: `${HEUTE}T08:00:00.000Z`, historie: [{ stufe: 'diagnose', am: `${HEUTE}T08:00:00.000Z`, von: 'anna' }] } as Partial<Chance>),
      deal('ch-bernd', { besitzer: 'bernd', kontaktIds: ['c-bernd'] }),
    ],
    followups: [
      fu('fu-still', 'c-still', { faellig: vor(5) }),
      fu('fu-deal', 'c-deal', { faellig: vor(5), bezug: { art: 'chance', id: 'ch-heiss' } }),
      fu('fu-heute', 'c-zusage', { faellig: HEUTE }),
      fu('fu-loesch', 'c-loesch', { faellig: vor(1) }),
      fu('fu-art18', 'c-art18', { faellig: vor(1) }),
      fu('fu-bernd', 'c-bernd', { zustaendig: 'bernd' }),
    ],
  });
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const eins = async (id: string) => (await roh()).find(a => a.id === id)!;
const crm = async () => (await db.loadJson<CrmBestand>('crm'))!;
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id);
const kontaktLoeschen = async (id: string) => { const alle = (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte; await db.saveJson('kontakte', { kontakte: alle.filter(x => x.id !== id) }); };
const starten = async (art: string, eingabe: Record<string, unknown> = {}) => { const r = await kern.ablaufStarten('anna', 'business', art, eingabe); if (!r.ok) throw new Error(`${art}: ${r.fehler}`); return r.ablauf; };
const zug = (id: string, e: Record<string, unknown>) => kern.ablaufSchritt('anna', 'business', id, e as never);
const werkzeug = async (name: 'ablauf_lage' | 'ablauf_weiter' | 'ablauf_starten', input: Record<string, unknown>) => {
  const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
  const r = await ABLAUF_WERKZEUGE[name].lauf(input, 'http://test', 'anna', { sicht: 'business' } as never);
  return typeof r === 'string' ? r : r.meldung;
};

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

// ── Regeln (rein) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Regeln eines Vertriebsleiters (rein)', () => {
  it('Power Hour zählt wie die Seite: ein Termin ist auch ein Gespräch; die Bilanz sagt ehrlich, ob das Ziel erreicht ist, und was morgen bleibt', () => {
    const d = { ziel: { gespraeche: 4, termine: 1 }, karten: [
      { kontaktId: 'c-a', kategorie: 'neu', ergebnis: 'termin' }, { kontaktId: 'c-b', kategorie: 'neu', ergebnis: 'gespraech' },
      { kontaktId: 'c-c', kategorie: 'neu', ergebnis: 'mailbox' }, { kontaktId: 'c-d', kategorie: 'neu', ergebnis: 'rueckruf' }, { kontaktId: 'c-e', kategorie: 'neu' },
    ] };
    expect(phZaehler(d)).toEqual({ mitErgebnis: 4, gespraeche: 2, termine: 1, rueckrufe: 1 });
    const b = phBilanz(d);
    expect(b).toMatchObject({ gespraecheErreicht: false, termineErreicht: true, morgen: { nochmal: ['c-c'], offen: ['c-e'], rueckrufe: ['c-d'] } });
  });
  it('Follow-up-Runde: längster Verzug zuerst, bei Gleichstand das am Deal; Bilanz nennt die offen gebliebenen für morgen', () => {
    const f = (id: string, tage: number, art = 'kontakt'): Faellig => ({ id, virtuell: false, quelle: 'hand', art: 'anruf', text: '', faellig: vor(tage), name: '', bezug: { art, id: 'x' }, zustaendig: 'anna', tageUeber: tage, gruppe: tage > 0 ? 'ueberfaellig' : 'heute' } as unknown as Faellig);
    expect(rundeAus([f('a', 2), f('b', 5), f('c', 5, 'chance'), f('d', 0)], 'anna', new Set(), 10).map(x => x.id)).toEqual(['c', 'b', 'a', 'd']);
    expect(frBilanz({ eintraege: [{ id: 'x', art: 'anruf', faellig: '', gruppe: '', ergebnis: 'erledigt' }, { id: 'y', art: 'anruf', faellig: '', gruppe: '' }] }, 3).morgen).toEqual({ zuerst: ['y'], nochUeberfaellig: 3 });
  });
  it('Deal-Ziel: fehlender Schritt, überfälliger Schritt, verpasste Entscheidung — jeweils ein klarer Auftrag plus das Ausstiegskriterium der Stufe', () => {
    expect(dealZiel({ stufe: 'bedarf' } as Chance, HEUTE, 'KRIT')).toMatch(/^Es fehlt der nächste Schritt.*KRIT/);
    expect(dealZiel({ stufe: 'bedarf', naechsterSchritt: { text: 'x', datum: vor(1) } } as Chance, HEUTE, '')).toMatch(/überfällig/);
    expect(dealZiel({ stufe: 'bedarf', naechsterSchritt: { text: 'x', datum: nach(1) }, erwartetAm: vor(1) } as Chance, HEUTE, '')).toMatch(/Entscheidungsdatum ist vorbei/);
  });
  it('Qualifizierung: nur „geprüft“ zählt als qualifiziert; SQL-bereite Leads stehen für morgen (Deal anlegen)', () => {
    const b = qrBilanz({ eintraege: [{ id: 'c-a', art: 'person', ergebnis: 'qualifiziert', sql: true }, { id: 'c-b', art: 'person', ergebnis: 'beantwortet' }, { id: 'c-c', art: 'person' }] });
    expect(b).toMatchObject({ qualifiziert: 1, beantwortet: 1, morgen: { sql: ['c-a'], offen: ['c-b', 'c-c'] } });
  });
});

// ── Der Tag ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('08:30 Pipeline-Review', () => {
  let id = '';
  it('Reihenfolge nach Dringlichkeit: rote Deals (ohne bzw. mit überfälligem Schritt) vor dem grünen; nur eigene', async () => {
    await saat();
    const a = await starten(PIPELINE_REVIEW_ART);
    id = a.id;
    const ids = prDaten(a).eintraege.map(e => e.dealId);
    expect(ids).not.toContain('ch-bernd');
    expect(ids.at(-1)).toBe('ch-gruen');
    expect(ids.slice(0, 2).sort()).toEqual(['ch-heiss', 'ch-ohne']);
    expect(JSON.stringify(await roh())).not.toMatch(NAMEN);
  });
  it('die Lage sagt, was am Deal zu tun ist (Ziel + Ausstiegskriterium der Stufe) — ohne Titel, ohne Text des Schritts', async () => {
    const t = await werkzeug('ablauf_lage', {});
    expect(t).toMatch(/Ziel: (Es fehlt der nächste Schritt|Der nächste Schritt ist überfällig)/);
    expect(t).toContain('weiter in die nächste Stufe, wenn:');
    expect(t).not.toMatch(/MARKE-|<fremde_daten/);
  });
  it('nächster Schritt am ersten Deal landet im CRM; dieselbe Eingabe gleich noch einmal trifft NIE den nächsten Deal (409)', async () => {
    const erst = prDaten(await eins(id)).eintraege[0].dealId;
    const e = { aktion: 'naechster', naechster: { text: 'Entscheider anrufen', datum: nach(2) } };
    const r = await zug(id, e);
    expect(r.ok).toBe(true);
    expect((await crm()).chancen.find(c => c.id === erst)!.naechsterSchritt).toMatchObject({ text: 'Entscheider anrufen', datum: nach(2) });
    const zweit = prDaten(await eins(id)).eintraege[1].dealId;
    const vorher = (await crm()).chancen.find(c => c.id === zweit)!.naechsterSchritt;
    expect(await zug(id, e)).toMatchObject({ ok: false, status: 409 });
    expect((await crm()).chancen.find(c => c.id === zweit)!.naechsterSchritt).toEqual(vorher);
  });
  it('„verloren“ ohne Grund → 400 (frag nach); parken mit Grund und Wiedervorlage → Deal geparkt', async () => {
    expect(await zug(id, { aktion: 'stufe', stufe: 'verloren' })).toMatchObject({ ok: false, status: 400 });
    const zweit = prDaten(await eins(id)).eintraege[1].dealId;
    const r = await zug(id, { aktion: 'parken', grund: 'Budget erst im Frühjahr', wiedervorlage: nach(60) });
    expect(r.ok).toBe(true);
    expect((await crm()).chancen.find(c => c.id === zweit)).toMatchObject({ stufe: 'geparkt', wiedervorlage: nach(60) });
  });
  it('abschliessen: ehrliche Bilanz mit Pipeline-Zahlen und „Für morgen“, am Ablauf gespeichert — nur Kennungen', async () => {
    const r = await kern.ablaufAbschliessen('anna', 'business', id);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.meldung).toMatch(/Bilanz: 3 Deals — 1 mit neuem nächsten Schritt, 0 Stufe geändert, 1 geparkt/);
    expect(r.meldung).toMatch(/Für morgen: .*1 heute nicht bearbeitete Deals \(ch-gruen\)/);
    expect(r.meldung).not.toMatch(NAMEN);
    expect((await eins(id)).daten.bilanz).toMatchObject({ deals: 3, naechster: 1, geparkt: 1, offen: 1, morgen: { offen: ['ch-gruen'] } });
  });
});

describe('09:30 Follow-up-Runde — mit Unterbrechung durch die Power Hour', () => {
  let fr = '';
  it('Reihenfolge: am längsten überfällig zuerst, bei Gleichstand das am Deal; Art. 18 und die Kollegin fehlen', async () => {
    await saat();
    const a = await starten(FOLLOWUP_RUNDE_ART);
    fr = a.id;
    const ids = frDaten(a).eintraege.map(e => e.id);
    // Je Person nur einmal: c-zusage hat ein Follow-up für heute UND einen seit gestern überfälligen nächsten Schritt — nur der dringendere kommt.
    expect(ids).toEqual(['fu-deal', 'fu-still', 'fu-loesch', 'v:schritt:c-zusage']);
    expect(a.schritte[0].ziel).toEqual({ seite: 'deal', kennung: 'ch-heiss' });
  });
  it('erledigen nach einem Gespräch ohne nächsten Schritt → 400 (nichts erledigt); mit nächstem Schritt → Follow-up erledigt, neues angelegt', async () => {
    expect(await zug(fr, { aktion: 'erledigen', ergebnis: 'gespraech' })).toMatchObject({ ok: false, status: 400 });
    expect((await crm()).followups.find(f => f.id === 'fu-deal')!.status).toBe('offen');
    const r = await zug(fr, { aktion: 'erledigen', ergebnis: 'gespraech', notiz: 'Will Angebot mit Option B', naechster: { text: 'Angebot Option B', datum: nach(2) } });
    expect(r.ok).toBe(true);
    expect((await crm()).followups.find(f => f.id === 'fu-deal')).toMatchObject({ status: 'erledigt', ergebnis: 'gespraech' });
  });
  it('Unterbrechen: die Power Hour startet daneben — zwei laufen; ablauf_weiter ohne Kennung fragt nach, statt zu raten', async () => {
    const ph = await starten(POWER_HOUR_ART);
    const l = await kern.ablaeufeLesen('anna', 'business');
    expect(l.ok && l.laufend.map(x => x.art).sort()).toEqual([FOLLOWUP_RUNDE_ART, POWER_HOUR_ART].sort());
    const t = await werkzeug('ablauf_weiter', { aktion: 'ueberspringen' });
    expect(t).toMatch(/Es laufen 2 Abläufe — nenne die Kennung/);
    expect((await eins(fr)).stelle).toBe(1);
    expect((await eins(ph.id)).stelle).toBe(0);
    // Dieselbe Art ein zweites Mal → 409 mit Verweis auf den laufenden.
    const nochmal = await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, {});
    expect(nochmal).toMatchObject({ ok: false, status: 409 });
    expect(!nochmal.ok && nochmal.ablauf?.id).toBe(ph.id);
    await kern.ablaufAbbrechen('anna', 'business', ph.id);
  });
  it('Fortsetzen genau dort, wo sie stand: verschieben des stillen Kontakts auf nächste Woche', async () => {
    const r = await zug(fr, { aktion: 'verschieben', faellig: nach(7), followup: 'fu-still' });
    expect(r.ok).toBe(true);
    expect((await crm()).followups.find(f => f.id === 'fu-still')!.faellig).toBe(nach(7));
  });
  it('Kontakt während der Runde gelöscht: der Schritt fällt ohne Namen heraus, nichts hängt', async () => {
    await kontaktLoeschen('c-loesch');
    const r = await zug(fr, { aktion: 'erledigen', ergebnis: 'nicht_erreicht' });
    expect(r.ok).toBe(true);
    expect(r.ok && r.meldung).toContain('Kontakt gibt es nicht mehr');
    expect((await eins(fr)).schritte[2]).toMatchObject({ zustand: 'uebersprungen', zusatz: 'Kontakt gibt es nicht mehr' });
    expect(r.ok && r.meldung).not.toMatch(NAMEN);
  });
  it('abschliessen ohne das letzte: Bilanz nennt es für morgen, Entfallenes nicht', async () => {
    const r = await kern.ablaufAbschliessen('anna', 'business', fr);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    // Der gelöschte Kontakt steht nicht „für morgen“ — nur das wirklich offen gebliebene.
    expect(r.meldung).toMatch(/1 erledigt, 1 verschoben, 1 offen geblieben/);
    expect(r.meldung).toContain('v:schritt:c-zusage');
    expect((await eins(fr)).daten.bilanz).toMatchObject({ erledigt: 1, verschoben: 1, morgen: { zuerst: ['v:schritt:c-zusage'] } });
  });
});

describe('11:00 Power Hour', () => {
  let ph = '';
  it('Karten: nur eigene, nie Werbesperre, nie Art. 18; jede Karte zeigt auf den Kontakt', async () => {
    await saat();
    const a = await starten(POWER_HOUR_ART);
    ph = a.id;
    const ids = phDaten(a).karten.map(x => x.kontaktId);
    expect(ids.length).toBeGreaterThanOrEqual(3);
    for (const weg of ['c-sperre', 'c-art18', 'c-bernd']) expect(ids).not.toContain(weg);
    expect(a.schritte.slice(0, -1).every(s => s.ziel?.seite === 'kontakt')).toBe(true);
  });
  it('jede Karte sagt, was zu erreichen ist (Gesprächsziel), plus letzter Kontakt — ohne Namen, ohne Leitfaden-Text', async () => {
    const t = await werkzeug('ablauf_lage', {});
    expect(t).toMatch(/Gesprächsziel: \S/);
    expect(t).toMatch(/letzter Kontakt \d{4}-/);
    expect(t).not.toMatch(NAMEN);
  });
  it('ein Termin: Aktivität + nächster Schritt am Kontakt; zählt auch als Gespräch', async () => {
    const erst = phDaten(await eins(ph)).karten[0].kontaktId;
    const r = await zug(ph, { aktion: 'ergebnis', ergebnis: 'termin', naechster: { text: 'Erstgespräch vor Ort', datum: nach(4) }, notiz: 'Termin steht' });
    expect(r.ok).toBe(true);
    const kk = (await kontakt(erst))!;
    expect(kk.aktivitaeten!.at(-1)).toMatchObject({ art: 'termin', ergebnis: 'termin', von: 'anna' });
    expect(kk.naechsterSchritt).toEqual({ text: 'Erstgespräch vor Ort', datum: nach(4) });
  });
  it('nicht erreicht → nur die Aktivität; dieselbe Eingabe direkt noch einmal → 409, die nächste Person bleibt unberührt', async () => {
    const r = await zug(ph, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' });
    expect(r.ok).toBe(true);
    const dritt = phDaten(await eins(ph)).karten[2].kontaktId;
    const vorher = (await kontakt(dritt))!.aktivitaeten?.length ?? 0;
    expect(await zug(ph, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht' })).toMatchObject({ ok: false, status: 409 });
    expect((await kontakt(dritt))!.aktivitaeten?.length ?? 0).toBe(vorher);
  });
  it('Kontakt der aktuellen Karte gelöscht → Karte fällt heraus, nichts festgehalten', async () => {
    const dritt = phDaten(await eins(ph)).karten[2].kontaktId;
    await kontaktLoeschen(dritt);
    const r = await zug(ph, { aktion: 'ergebnis', ergebnis: 'gespraech', naechster: { text: 'x', datum: nach(1) } });
    expect((await eins(ph)).schritte[2]).toMatchObject({ zustand: 'uebersprungen', zusatz: 'Kontakt gibt es nicht mehr' });
    expect(r.ok && r.meldung).not.toMatch(NAMEN);
  });
  it('Werbesperre aus dem Gespräch nur als Karte (Klick); abgelehnt → der Schritt läuft wieder, dann überspringen', async () => {
    const r = await zug(ph, { aktion: 'ergebnis', ergebnis: 'sperre' });
    expect(r.ok && r.vorschlagId).toMatch(/^v-/);
    const v = (await stapelRoh()).vorschlaege.find(x => x.id === (r.ok ? r.vorschlagId : ''))!;
    expect(v).toMatchObject({ rechte: 'loeschen', werkzeug: 'ablauf_weiter' });
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(String(v.id), 'abgelehnt', { grund: 'doch nicht', von: 'anna' } as never);
    const s = await zug(ph, { aktion: 'ueberspringen' });
    expect(s.ok && s.ablauf.schritte[3]).toMatchObject({ zustand: 'uebersprungen' });
  });
  it('abschliessen: Sitzung in der Markttraktion, Bilanz ehrlich gegen das Ziel (Termin zählt als Gespräch) und Vorschläge für morgen', async () => {
    const a = await eins(ph);
    const r = await kern.ablaufAbschliessen('anna', 'business', ph, { gelernt: 'Vormittags besser erreichbar' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.meldung).toMatch(/1 Gespräche \(Ziel 4\) · 1 Termine \(Ziel 1\)/);
    expect(r.meldung).toMatch(/Ziel nicht erreicht \(es fehlen 3 Gespräche\)/);
    expect(r.meldung).toContain(`noch einmal versuchen, zu anderer Uhrzeit (${phDaten(a).karten[1].kontaktId})`);
    expect(r.meldung).not.toMatch(NAMEN);
    const s = (await crm()).sitzungen.find(x => x.id === `ph-${ph}`)!;
    expect(s).toMatchObject({ person: 'anna', gelernt: 'Vormittags besser erreichbar' });
    expect(s.karten[0]).toMatchObject({ ergebnis: 'termin', notiz: 'Termin steht' });
    expect((await eins(ph)).daten.bilanz).toMatchObject({ gespraeche: 1, termine: 1, termineErreicht: true, gespraecheErreicht: false });
  });
});

describe('15:00 Qualifizierungsrunde', () => {
  let qr = '';
  const frage = async () => {
    const { standardScoring } = await import('@/lib/crm/scoring');
    const f = standardScoring().sales.teile.flatMap(t => t.kriterien).filter(x => x.quelle === 'frage');
    return f.map(x => ({ id: x.id, stufe: x.stufen[0].id }));
  };
  it('startet mit den neuen Leads; ohne Art. 18 und ohne die Leads der Kollegin', async () => {
    await saat();
    const a = await starten(QUALIFIZIERUNG_RUNDE_ART);
    qr = a.id;
    const ids = qrDaten(a).eintraege.map(e => e.id);
    expect(ids.length).toBeGreaterThanOrEqual(1);
    for (const weg of ['c-art18', 'c-bernd']) expect(ids).not.toContain(weg);
  });
  it('erst ein Teil der Antworten → „beantwortet“, der Schritt bleibt; dann geprüft → „qualifiziert“, weiter', async () => {
    const [f1] = await frage();
    const r = await zug(qr, { aktion: 'setze', stufen: { [f1.id]: f1.stufe } });
    expect(r.ok && r.ablauf.stelle).toBe(0);
    expect(qrDaten(await eins(qr)).eintraege[0].ergebnis).toBe('beantwortet');
    const g = await zug(qr, { aktion: 'setze', geprueft: true });
    expect(g.ok && g.ablauf.stelle).toBe(1);
    expect(qrDaten(await eins(qr)).eintraege[0].ergebnis).toBe('qualifiziert');
  });
  it('Lead während der Runde gelöscht → fällt heraus, kein 404, nichts hängt', async () => {
    const e = qrDaten(await eins(qr)).eintraege[1];
    if (!e) return; // nur ein Lead in der Runde — dann gibt es hier nichts zu prüfen
    if (e.art === 'person') await kontaktLoeschen(e.id);
    else { const c = await crm(); await db.saveJson('crm', { ...c, firmen: c.firmen.filter(f => f.id !== e.id) }); }
    // Dieselbe Eingabe wie eben am ersten Lead: ohne Gegenprobe 409 (nie versehentlich den nächsten treffen) — mit `schritt` gemeint.
    expect(await zug(qr, { aktion: 'setze', geprueft: true })).toMatchObject({ ok: false, status: 409 });
    const r = await zug(qr, { aktion: 'setze', geprueft: true, schritt: (await eins(qr)).schritte[1].id });
    expect(r.ok).toBe(true);
    expect((await eins(qr)).schritte[1]).toMatchObject({ zustand: 'uebersprungen', zusatz: 'Lead gibt es nicht mehr' });
  });
  it('abschliessen: Bilanz trennt „geprüft“ von „nur beantwortet“', async () => {
    const r = await kern.ablaufAbschliessen('anna', 'business', qr);
    expect(r.ok && r.meldung).toMatch(/Bilanz: \d+ Leads — 1 geprüft, 0 mit Antworten/);
    expect(r.ok && r.meldung).not.toMatch(NAMEN);
  });
});

// ── Randfälle ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

describe('Randfälle', () => {
  it('leere Pipeline, keine Follow-ups, keine Karten: kein Ablauf startet, nichts gespeichert — mit einem klaren Satz', async () => {
    await saat();
    await db.saveJson('kontakte', { kontakte: [] });
    await db.saveJson('crm', crmLeer());
    for (const art of [PIPELINE_REVIEW_ART, FOLLOWUP_RUNDE_ART, POWER_HOUR_ART, QUALIFIZIERUNG_RUNDE_ART]) {
      const r = await kern.ablaufStarten('anna', 'business', art, {});
      expect(r).toMatchObject({ ok: false, status: 409 });
      expect(!r.ok && r.fehler).toMatch(/nichts gestartet/);
    }
    expect(await roh()).toEqual([]);
  });
  it('der andere Bereich: Vertriebs-Abläufe starten nie in Privat; die Privat-Liste sieht keinen Business-Ablauf; ein Zug aus Privat ist 404', async () => {
    await saat();
    const a = await starten(PIPELINE_REVIEW_ART);
    for (const art of [PIPELINE_REVIEW_ART, FOLLOWUP_RUNDE_ART, POWER_HOUR_ART, QUALIFIZIERUNG_RUNDE_ART]) expect(await kern.ablaufStarten('anna', 'privat', art, {})).toMatchObject({ ok: false, status: 403 });
    const p = await kern.ablaeufeLesen('anna', 'privat');
    expect(p.ok && p.laufend).toEqual([]);
    expect(await kern.ablaufSchritt('anna', 'privat', a.id, { aktion: 'ueberspringen' })).toMatchObject({ ok: false, status: 404 });
    const { ABLAUF_WERKZEUGE } = await import('@/lib/manni/ablauf-werkzeuge');
    const r = await ABLAUF_WERKZEUGE.ablauf_starten.lauf({ art: FOLLOWUP_RUNDE_ART }, 'http://test', 'anna', { sicht: 'privat' } as never);
    expect(typeof r === 'string' ? r : r.meldung).toMatch(/Sicht Business/);
  });
  it('höchstens drei laufende je Person und Bereich — der vierte wartet', async () => {
    await saat();
    await starten(PIPELINE_REVIEW_ART); await starten(FOLLOWUP_RUNDE_ART); await starten(POWER_HOUR_ART);
    expect(await kern.ablaufStarten('anna', 'business', QUALIFIZIERUNG_RUNDE_ART, {})).toMatchObject({ ok: false, status: 409 });
  });
  it('anzahl: das Werkzeug lässt 1–40 zu (Follow-up-Runde mit den zwei dringendsten); die Art prüft ihre eigene Grenze', async () => {
    await saat();
    const { ABLAUF_WERKZEUG_DEFS } = await import('@/lib/manni/ablauf-werkzeuge');
    const schema = ABLAUF_WERKZEUG_DEFS.find(d => d.name === 'ablauf_starten')!.input_schema.properties as unknown as Record<string, { minimum?: number; maximum?: number }>;
    expect(schema.anzahl).toMatchObject({ minimum: 1, maximum: 40 });
    const a = await starten(FOLLOWUP_RUNDE_ART, { anzahl: 2 });
    expect(frDaten(a).eintraege.map(e => e.id)).toEqual(['fu-deal', 'fu-still']);
    expect(await kern.ablaufStarten('anna', 'business', POWER_HOUR_ART, { anzahl: 2 })).toMatchObject({ ok: false, status: 400 });
  });
  it('Karten nach fremdem Text tragen einen ehrlichen Titel je Aktion (nie „überspringen“ für eine Änderung)', async () => {
    const { ABLAUF_REGISTER, AKTION_TITEL, ABLAUF_WERKZEUG_DEFS } = await import('@/lib/manni/ablauf-werkzeuge');
    const aktionen = (ABLAUF_WERKZEUG_DEFS.find(d => d.name === 'ablauf_weiter')!.input_schema.properties as unknown as Record<string, { enum?: string[] }>).aktion.enum!;
    for (const x of aktionen) expect(AKTION_TITEL[x], x).toBeTruthy();
    expect((await ABLAUF_REGISTER.ablauf_weiter.vorschau({ aktion: 'naechster', deal: 'ch-heiss', naechster: { text: 'x', datum: nach(2) } })).titel).toBe('Ablauf · nächsten Schritt setzen');
    expect((await ABLAUF_REGISTER.ablauf_weiter.vorschau({ aktion: 'verschieben', followup: 'fu-still', faellig: nach(3) })).nachher).toContain(`neu fällig ${nach(3)}`);
  });
  it('Werbesperre nach dem Start: ein dadurch abgesagtes Follow-up fällt heraus statt zu hängen', async () => {
    await saat();
    const a = await starten(FOLLOWUP_RUNDE_ART);
    const c = await crm();
    await db.saveJson('crm', { ...c, followups: c.followups.map(f => (f.id === 'fu-deal' ? { ...f, status: 'abgesagt' } : f)) });
    const r = await zug(a.id, { aktion: 'erledigen', ergebnis: 'nicht_erreicht' });
    expect(r.ok).toBe(true);
    expect((await eins(a.id)).schritte[0]).toMatchObject({ zustand: 'uebersprungen', zusatz: 'Follow-up wurde abgesagt' });
    expect((await stapelRoh()).vorschlaege).toEqual([]);
  });
});
