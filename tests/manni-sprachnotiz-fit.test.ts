// ─── Manni: Sprachnotiz nach dem Termin → einsortieren → Nachfassen je Fit (22.12., Paket 2.2) ─────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz; das Modell ist nachgestellt. Wächter:
//   · Fit A/B/C rein aus den Kernfragen (Regeln als Daten), Nachfass-Strecke je Fit aus den Stellschrauben (ohne Einstellung bit-gleich)
//   · Segment nur aus vorhandenen Segmenten der Instanz, sonst ein neuer Name NUR als Hinweis; Gesundheitswörter nie als Segment-Name
//   · EINE Karte „So sortiere ich ein“ (crm_vorschlag Art einsortieren) — nichts geschrieben ohne Klick; Privat und fremder Haushalt bekommen nichts
//   · Werkzeug-Wahl: diktierter Nachbericht → gespraech_auswerten
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';
import { fitAus, nachfassPlan, nachfassVorlage, tageZwischen, FIT_SEGMENTE, fitSegment } from '@/lib/crm/fit';
import { fitStrecke } from '@/lib/crm/stellschrauben';
import { einsortierenSchritte, extraktSaeubern, letzterTerminBezug, segmentWaehlen } from '@/lib/manni/gespraech-auswerten';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-manni-sprachnotiz-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_VAULT_DIR = path.join(ordner, 'vault');
process.env.MAKE_OS_KEY = 'pruef-schluessel-manni-sprachnotiz-fit';
process.env.MAKE_OS_OHNE_APPLE = '1';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY', 'NEXT_PUBLIC_MAKE_BAU', 'MAKE_OS_KI_STUFEN', 'MAKE_OS_KI_MODELL_SCHNELL', 'MAKE_OS_KI_MODELL_AUSGEWOGEN']) delete process.env[n];

let extraktAntwort: unknown = {};
vi.mock('@/lib/anthropic', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/anthropic')>();
  return {
    ...echt, hasAnthropicKey: () => true, guthabenLeer: () => false,
    askText: vi.fn(async (o: { zweck?: string }) => ({ ok: true, status: 200, text: JSON.stringify(o.zweck === 'gespraech-auswerten-mail' ? { betreff: 'Danke', text: 'Guten Tag,\n\ndanke.\n\nViele Grüße' } : extraktAntwort) })),
  };
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/manni/vault', async importOriginal => ({ ...(await importOriginal<typeof import('@/lib/manni/vault')>()), brainAnweisung: async () => '' }));

const J = '2026-10-01T10:00:00.000Z';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...extra });
const kontakt = (id: string, vorname: string, extra: Record<string, unknown> = {}) =>
  ({ id, vorname, nachname: 'Beispiel', email: `${vorname.toLowerCase()}@example.invalid`, firma: 'Probe Werke', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01', ...extra });
type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
const offene = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.status === 'offen');
const text = (r: unknown) => (typeof r === 'string' ? r : (r as { meldung?: string; text?: string })?.meldung ?? (r as { text?: string })?.text ?? JSON.stringify(r));
const klasse = (r: unknown) => (r as { klasse?: string })?.klasse;

const NOTIZ = 'Termin war gut, die wollen im nächsten Monat starten. Der Geschäftsführer war dabei und entscheidet selbst, Budget ist eingeplant.';
const EXTRAKT = {
  titel: 'Nachbericht', zusammenfassung: 'Das Gegenüber möchte im nächsten Monat beginnen; die Entscheidung liegt beim Gesprächspartner.',
  vereinbart: ['Start im nächsten Monat'], unsereSchritte: [], ihreSchritte: [], einwaende: [], kaufsignale: ['Startwunsch'],
  angebotsWunsch: false, produkte: [],
  kernfragen: { schmerz: 'ja', entscheider: 'ja', budget: 'ja', zeitpunkt: 'ja', fit: 'ja', zeitpunktMonate: 1 },
  segmentVorschlag: 'Werkstätten Nord',
};
const PLUS = { werktagePlus: (t: string, n: number) => tPlus(t, n + Math.floor(n / 5) * 2), tagePlus: (t: string, n: number) => tPlus(t, n) };
function tPlus(t: string, n: number) { const d = new Date(`${t}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }

describe('Fit A/B/C (rein)', () => {
  it('A = Bedarf + Entscheider + Zeitpunkt ≤ 3 Monate', () => {
    expect(fitAus({ schmerz: 'ja', entscheider: 'ja', zeitpunkt: 'ja', zeitpunktMonate: 2 }).stufe).toBe('A');
    expect(fitAus({ schmerz: 'ja', entscheider: 'ja', zeitpunkt: 'ja', zeitpunktMonate: 6 }).stufe).toBe('B');
  });
  it('C = kein Bedarf, passt nicht oder ICP C', () => {
    expect(fitAus({ schmerz: 'nein', entscheider: 'ja', zeitpunkt: 'ja' }).stufe).toBe('C');
    expect(fitAus({ schmerz: 'ja', fit: 'nein' }).stufe).toBe('C');
    expect(fitAus({ schmerz: 'ja', entscheider: 'ja', zeitpunkt: 'ja' }, { icpStufe: 'C' }).stufe).toBe('C');
  });
  it('sonst B — mit Grund, „vorläufig“ ohne klare Antwort', () => {
    const r = fitAus({ schmerz: 'ja' });
    expect(r.stufe).toBe('B'); expect(r.grund).toMatch(/für A fehlt/); expect(r.belastbar).toBe(true);
    expect(fitAus({}).belastbar).toBe(false);
  });
});

describe('Nachfass-Strecke je Fit', () => {
  it('Vorgabe: A Anruf in 2 Werktagen · B Mail nach 3 Werktagen + Anruf eine Woche später · C Pflege + Mail nach 30 Tagen', () => {
    const w = fitStrecke(null);
    expect(w).toEqual({ fitAAnrufWerktage: 2, fitBMailWerktage: 3, fitBAnrufTage: 7, fitCMailTage: 30 });
    const a = nachfassPlan('A', '2026-12-21', w, PLUS);
    expect(a.schritte).toEqual([expect.objectContaining({ art: 'anruf', tag: '2026-12-23' })]);
    const b = nachfassPlan('B', '2026-12-21', w, PLUS);
    expect(b.schritte.map(s => s.art)).toEqual(['mail', 'anruf']);
    expect(tageZwischen(b.schritte[0].tag, b.schritte[1].tag)).toBe(7);
    const c = nachfassPlan('C', '2026-12-21', w, PLUS);
    expect(c.pflege).toBe(true); expect(c.schritte[0]).toMatchObject({ art: 'mail', tag: '2027-01-20' });
  });
  it('Einstellung der Instanz wirkt', () => {
    const w = fitStrecke({ stellschrauben: { fitCMailTage: 14 } } as never);
    expect(nachfassPlan('C', '2026-12-21', w, PLUS).schritte[0].tag).toBe('2027-01-04');
  });
  it('23.12.: Strecke A 2 · B 5 · C 14 Tage lässt sich als Einstellung der Instanz setzen (Vorgabe bleibt unverändert)', () => {
    const w = fitStrecke({ stellschrauben: { fitAAnrufWerktage: 2, fitBMailWerktage: 5, fitCMailTage: 14 } } as never);
    expect(w).toMatchObject({ fitAAnrufWerktage: 2, fitBMailWerktage: 5, fitCMailTage: 14 });
    expect(nachfassPlan('B', '2026-12-21', w, PLUS).schritte[0]).toMatchObject({ art: 'mail', wie: 'Mail nach 5 Werktagen' });
    expect(nachfassPlan('C', '2026-12-21', w, PLUS).schritte[0]).toMatchObject({ art: 'mail', tag: '2027-01-04' });
  });
  it('Vorlage ohne Preis, ohne Platzhalter, Du/Sie', () => {
    const v = nachfassVorlage('B', { anrede: 'Du', absender: 'Vorname' });
    expect(v.text).toMatch(/dir/); expect(v.text).not.toMatch(/€|\{\{/);
    expect(nachfassVorlage('C', { anrede: 'Sie', absender: '' }).text).toMatch(/Ihnen/);
  });
});

describe('Segment und Einordnung (rein)', () => {
  const segmente = [
    { id: 'seg-nord', name: 'Werkstätten Nord', kriterien: { label: ['nord'] } },
    { id: 'seg-fa', name: 'Fit A', kriterien: { prio: ['A'] } },
    { id: 'seg-alt', name: 'Alt', kriterien: {}, archiviertAm: J },
  ];
  it('nur vorhandene, aktive Segmente; sonst neuer Name als Vorschlag', () => {
    expect(segmentWaehlen('werkstätten nord', segmente)).toMatchObject({ art: 'label', label: 'nord' });
    expect(segmentWaehlen('Alt', segmente)).toMatchObject({ art: 'neu' });
    expect(segmentWaehlen(undefined, segmente)).toEqual({ art: 'keins' });
    expect(fitSegment(segmente, 'A')?.id).toBe('seg-fa');
  });
  it('Schritte: Prio + Label, Qualifizierung, fehlendes Fit-Segment, Follow-ups ohne Regel-Karte', () => {
    const fit = fitAus({ schmerz: 'ja', entscheider: 'unklar' });
    const plan = nachfassPlan(fit.stufe, '2026-12-21', fitStrecke(null), PLUS);
    const r = einsortierenSchritte({ kontaktId: 'c-x', kontaktLabels: ['alt'], fit, kern: { schmerz: 'ja', entscheider: 'unklar' }, segmente, segmentWahl: segmentWaehlen('Werkstätten Nord', segmente), plan, regelKarte: false, mitQualifizierung: true, leadId: 'f-x' });
    const arten = r.schritte.map(s => s.art);
    expect(arten).toEqual(['kontakt_felder', 'qualifizierung', 'segment', 'followup', 'followup']);
    expect(r.schritte[0]).toMatchObject({ felder: { prio: 'B', labels: ['alt', 'nord'] } });
    expect(r.schritte[1]).toMatchObject({ lead: 'f-x', kriterien: { schmerz: 'ja' } });
    expect(r.schritte[2]).toMatchObject({ name: FIT_SEGMENTE.B.name, kriterien: { prio: ['B'] } });
    const mitRegel = einsortierenSchritte({ kontaktId: 'c-x', kontaktPrio: 'A', kontaktLabels: [], fit: fitAus({ schmerz: 'ja', entscheider: 'ja', zeitpunkt: 'ja' }), kern: {}, segmente, segmentWahl: { art: 'neu', name: 'Neu' }, plan, regelKarte: true, mitQualifizierung: false });
    expect(mitRegel.schritte).toHaveLength(0);
    expect(mitRegel.hinweise.join(' ')).toMatch(/Neues Segment vorgeschlagen/);
  });
  it('Gesundheitswörter werden nie Segment-Name; unklar überschreibt kein klares Wort', () => {
    const { extrakt } = extraktSaeubern({ zusammenfassung: 'x', segmentVorschlag: 'Diagnose Bandscheibe', kernfragen: { schmerz: 'ja', entscheider: 'vielleicht' } }, { heute: '2026-12-22', produktIds: new Set(), transkript: '' });
    expect(extrakt.segmentVorschlag).toBeUndefined();
    expect(extrakt.kernfragen).toEqual({ schmerz: 'ja' });
  });
  it('letzter schon begonnener Termin mit Bezug', () => {
    const t = [
      { id: 't1', start: '2026-12-22T09:00:00', bezug: { kontaktId: 'c-a' } },
      { id: 't2', start: '2026-12-22T11:00:00', bezug: { kontaktId: 'c-b' } },
      { id: 't3', start: '2026-12-22T15:00:00', bezug: { kontaktId: 'c-c' } },
      { id: 't4', start: '2026-12-22T12:00:00' },
    ];
    expect(letzterTerminBezug(t, '2026-12-22T13:00:00')).toMatchObject({ id: 't2', kontaktId: 'c-b' });
    expect(letzterTerminBezug(t, '2026-12-22T08:00:00')).toBeNull();
  });
});

describe('Werkzeug-Wahl: diktierter Nachbericht', () => {
  it.each(['Notiz zum Termin mit der Probe Werke: die wollen starten', 'Termin war gut, die wollen ein Angebot', 'Nachbericht vom Termin heute', 'Sprachnotiz nach dem Termin'])('%s → gespraech_auswerten', async satz => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const { werkzeugDefs } = await import('@/lib/manni/werkzeug-defs');
    const verfuegbar = new Set([...werkzeugDefs().values()].map(d => d.name));
    expect(manniWerkzeugWahl({ text: satz, verfuegbar, modus: 'business' } as never).namen).toContain('gespraech_auswerten');
    expect(manniWerkzeugWahl({ text: satz, verfuegbar, modus: 'privat' } as never).namen).not.toContain('gespraech_auswerten');
  });
});

describe('Server: EINE Karte „So sortiere ich ein“', () => {
  let db: typeof import('@/lib/store/local-db');
  const lauf = async (input: Record<string, unknown>, person: string | undefined, sicht?: 'privat' | 'business') =>
    (await import('@/lib/manni/gespraech-auswerten-server')).GESPRAECH_AUSWERTEN_WERKZEUGE.gespraech_auswerten.lauf(input, 'http://test', person, sicht ? { sicht } as never : undefined);
  beforeAll(async () => {
    db = await import('@/lib/store/local-db');
    await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
    await db.saveJson('kontakte', { kontakte: [kontakt('c-erika1', 'Erika', { labels: ['bestand'] })] });
    const { leererBestand } = await import('@/lib/crm/speicher');
    await db.saveJson('crm', { ...leererBestand(), segmente: [{ id: 'seg-nord', name: 'Werkstätten Nord', kriterien: { label: ['nord'] }, geaendert: J }] });
  });
  afterAll(() => rmSync(ordner, { recursive: true, force: true }));
  beforeEach(async () => { await stapelLeeren(); extraktAntwort = EXTRAKT; });

  it('Sprachnotiz-Text mit Kontakt → Sammelkarte mit Prio A, Label des Segments, Fit-Segment, Follow-up; nichts in der Kartei geändert', async () => {
    const vorher = JSON.stringify(await db.loadJson('kontakte'));
    const r = await lauf({ text: NOTIZ, kontakt: 'c-erika1', mail: false }, 'anna', 'business');
    expect(text(r)).toMatch(/Fit A/);
    const karte = (await offene()).find(v => v.eingabe.art === 'einsortieren');
    expect(karte).toBeTruthy();
    expect(karte!.person).toBe('anna');
    const schritte = karte!.eingabe.schritte as Record<string, unknown>[];
    expect(schritte.map(s => s.art)).toEqual(expect.arrayContaining(['kontakt_felder', 'qualifizierung', 'segment']));
    // Der Anruf in 2 Werktagen ist ein Teil der Karte — ohne Rechtsgrundlage für einen Anruf lässt die Kanal-Ampel ihn aus und die Karte sagt es.
    if (!schritte.some(s => s.art === 'followup')) expect(JSON.stringify(karte)).toMatch(/Nicht dabei: Follow-up/);
    expect(schritte.find(s => s.art === 'kontakt_felder')).toMatchObject({ felder: { prio: 'A', labels: ['bestand', 'nord'] } });
    expect((await offene()).filter(v => v.eingabe.art === 'einsortieren')).toHaveLength(1);
    expect(JSON.stringify(await db.loadJson('kontakte'))).toBe(vorher);
  });
  it('ohne besprochene Kernfragen keine Einordnungs-Karte', async () => {
    extraktAntwort = { ...EXTRAKT, kernfragen: undefined };
    await lauf({ text: NOTIZ, kontakt: 'c-erika1', mail: false }, 'anna', 'business');
    expect((await offene()).some(v => v.eingabe.art === 'einsortieren')).toBe(false);
  });
  it('Sicht Privat bekommt nichts, fremder Haushalt nichts', async () => {
    const p = await lauf({ text: NOTIZ, kontakt: 'c-erika1' }, 'anna', 'privat');
    expect(klasse(p)).toBeTruthy();
    const g = await lauf({ text: NOTIZ, kontakt: 'c-erika1' }, 'gast', 'business');
    expect(klasse(g)).toBeTruthy();
    expect(await offene()).toHaveLength(0);
  });
  it('unbekannte Person → Hinweis auf kontakt_anlegen bzw. netzwerk_erfassen', async () => {
    const r = await lauf({ text: NOTIZ }, 'anna', 'business');
    expect(text(r)).toMatch(/kontakt_anlegen|netzwerk_erfassen|Rückfrage/);
  });
});
