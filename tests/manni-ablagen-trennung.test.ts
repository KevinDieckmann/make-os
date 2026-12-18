// ─── Freigabe-Stapel getrennt nach Haushalt und Bereich (18.12., Audit „Firma und Privat getrennt — auch in der Datenhaltung“) ──────
// Vorher: EINE Datei `zoe-stapel` je Instanz (alle Haushalte, Personen, Privat und Business). Jetzt (lib/manni/stapel-ablage.ts):
//   • neue Vorschläge landen in `zoe-stapel--<haushalt>--business|privat|unklar` — Business nie im Privat-Fach und umgekehrt;
//   • die Sicht Privat liest das Business-Fach nie (auch nicht „nur gefiltert“), ein Konto „nur Business“ liest das Privat-Fach nie;
//   • der Altbestand `zoe-stapel` bleibt lesbar und wird nur durch ausdrückliche Handlungen geändert;
//   • „Bereich wählen“ verschiebt einen Eintrag zwischen den Fächern (Ziel zuerst, dann Quelle; nach Abbruch gewinnt der jüngere Stempel);
//   • Art. 15/17, Konto-Export/-Löschen, Löschfrist und Register kennen die Fächer.
// Eigener Datenordner, erfundene Konten und Kontakte; kein Modell.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { stapelLeeren, stapelRoh, ablageLeeren, ablageRoh } from './stapel-hilfe';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-stapel-ablage-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-stapel-ablage';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
// Welche Bestände wurden gelesen? (Beweis „nie gelesen“ statt „gelesen und gefiltert“.)
const gelesen = vi.hoisted(() => [] as string[]);
vi.mock('@/lib/store/local-db', async orig => {
  const m = await orig<typeof import('@/lib/store/local-db')>();
  return { ...m, loadJson: (n: string, ...r: unknown[]) => { gelesen.push(n); return (m.loadJson as (...a: unknown[]) => unknown)(n, ...r); } };
});

const T = '2026-09-01T08:00:00.000Z';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', haushalt: string, extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@test.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt, ...extra });
type V = import('@/lib/manni/stapel').Vorschlag;
type Stand = { vorschlaege: V[] };

let db: typeof import('@/lib/store/local-db');
let stapel: typeof import('@/lib/manni/stapel');
let ablage: typeof import('@/lib/manni/stapel-ablage');
const fach = (h: string, f: 'business' | 'privat' | 'unklar') => ablage.stapelName(h, f);
const ids = async (name: string) => ((await db.loadJson<Stand>(name))?.vorschlaege ?? []).map(v => v.id);
const alt = (id: string, extra: Partial<V> = {}): V => ({ id, zeit: T, tag: '2026-09-01', werkzeug: 'fakt_merken', gruppe: 'gedaechtnis', titel: `Alt ${id}`, nachher: 'x', eingabe: { thema: id }, person: 'kevin', quelle: 'gespraech', status: 'offen', ...extra });
/** Business-Vorschlag (Bezug CRM ist IMMER Business). */
const legeBusiness = (person: string, titel = 'CRM-Notiz') => stapel.lege({ werkzeug: 'crm_vorschlag', gruppe: 'crm', titel, nachher: 'x', eingabe: { art: 'aktivitaet', id: `kontakt:c-${titel.length}` }, person, bezug: { art: 'crm', id: `aktivitaet:c-${titel.length}` } });
/** Privat-Vorschlag (Gruppe Gesundheit ist Privat). */
const legePrivat = (person: string, titel = 'Notiz Gesundheit') => stapel.lege({ werkzeug: 'notiz_anlegen', gruppe: 'gesundheit', titel, nachher: 'y', eingabe: { text: titel }, person });
/** Unklar: Gruppe ohne Bereich, kein Gespräch. */
const legeUnklar = (person: string, titel = 'Teamrunde') => stapel.lege({ werkzeug: 'fakt_merken', gruppe: 'gedaechtnis', titel, nachher: 'z', eingabe: { thema: titel, satz: titel }, person });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    konto('k1', 'kevin', 'inhaber', 'haus'),
    konto('k2', 'malin', 'mitglied', 'haus'),
    konto('k3', 'paul', 'mitglied', 'haus', { finanzRecht: 'business' }),
    konto('k4', 'fremd', 'inhaber', 'anderes-haus'),
  ], einladungen: [], einstellungen: { hauptInhaber: 'kevin' } });
  stapel = await import('@/lib/manni/stapel');
  ablage = await import('@/lib/manni/stapel-ablage');
});
beforeEach(async () => { await stapelLeeren(); });
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Schreiben: jedes Fach für sich', () => {
  it('ein Business-Vorschlag landet NUR im Business-Fach des Haushalts — nicht im Privat-Fach, nicht im Klärfach, nicht im Altbestand', async () => {
    const v = await legeBusiness('kevin');
    expect(v.bereich).toBe('business');
    expect(await ids(fach('haus', 'business'))).toEqual([v.id]);
    expect(await ids(fach('haus', 'privat'))).toEqual([]);
    expect(await ids(fach('haus', 'unklar'))).toEqual([]);
    expect(await ids('zoe-stapel')).toEqual([]);
  });
  it('Privat ins Privat-Fach, ohne Bereich ins Klärfach; ein anderer Haushalt bekommt eigene Fächer', async () => {
    const p = await legePrivat('kevin');
    const u = await legeUnklar('kevin');
    const f = await legeBusiness('fremd', 'Fremde Notiz');
    expect(await ids(fach('haus', 'privat'))).toEqual([p.id]);
    expect(await ids(fach('haus', 'unklar'))).toEqual([u.id]);
    expect(await ids(fach('anderes-haus', 'business'))).toEqual([f.id]);
    expect(await ids(fach('haus', 'business'))).toEqual([]);
    // Wer im Haushalt „haus“ liest, bekommt nichts aus „anderes-haus“ — nicht einmal zum Filtern gelesen.
    expect((await stapel.liesFuer('kevin')).map(v => v.id)).not.toContain(f.id);
  });
  it('dieselbe Wirkung kommt nicht doppelt — auch wenn sie schon in einem anderen Fach oder im Altbestand liegt', async () => {
    await db.saveJson('zoe-stapel', { vorschlaege: [alt('v-alt-gleich', { werkzeug: 'notiz_anlegen', gruppe: 'gesundheit', eingabe: { text: 'Notiz Gesundheit' } })] });
    const v = await legePrivat('kevin');
    expect(v.id).toBe('v-alt-gleich');
    expect(await ids(fach('haus', 'privat'))).toEqual([]);
  });
  it('die Grenze gilt je Fach — ein volles Business-Fach kürzt nichts im Privat-Fach', async () => {
    const erledigt = Array.from({ length: 199 }, (_, i) => alt(`v-p-${i}`, { status: 'abgelehnt', entschiedenAm: T, protokolliert: true, bereich: 'privat' }));
    await db.saveJson(fach('haus', 'privat'), { vorschlaege: erledigt });
    for (let i = 0; i < 3; i++) await legeBusiness('kevin', `Business ${'x'.repeat(i)}`);
    expect((await ids(fach('haus', 'privat'))).length).toBe(199);
  });
});

describe('Lesen: die Sicht liest nur ihre Fächer', () => {
  it('Sicht Privat liest das Business-Fach NIE (nicht einmal geöffnet); Sicht Business ebenso umgekehrt', async () => {
    const b = await legeBusiness('kevin');
    const p = await legePrivat('kevin');
    const u = await legeUnklar('kevin');
    const privat = await stapel.vorschlaegeFuer('kevin', 'offen', 'privat');
    expect(privat.map(v => v.id).sort()).toEqual([p.id, u.id].sort());
    const business = await stapel.vorschlaegeFuer('kevin', 'offen', 'business');
    expect(business.map(v => v.id).sort()).toEqual([b.id, u.id].sort());
    // Beweis „nie gelesen“: die Sicht Privat öffnet das Business-Fach gar nicht — die Sicht Business das Privat-Fach nicht.
    gelesen.length = 0;
    await stapel.vorschlaegeFuer('kevin', 'offen', 'privat');
    expect(gelesen).not.toContain(fach('haus', 'business'));
    expect(gelesen).toContain(fach('haus', 'privat'));
    gelesen.length = 0;
    await stapel.vorschlaegeFuer('kevin', 'offen', 'business');
    expect(gelesen).not.toContain(fach('haus', 'privat'));
  });
  it('Konto „nur Business“ liest das Privat-Fach nie — auch ohne Sicht', async () => {
    const b = await legeBusiness('paul');
    await legePrivat('kevin');
    gelesen.length = 0;
    const sicht = await stapel.vorschlaegeFuer('paul', 'offen');
    expect(gelesen).not.toContain(fach('haus', 'privat'));
    expect(sicht.map(v => v.id)).toEqual([b.id]);
    expect(JSON.stringify(sicht)).not.toMatch(/Gesundheit/);
  });
  it('der Altbestand bleibt lesbar (Übergang) — gefiltert wie bisher; entscheiden ändert ihn an Ort und Stelle', async () => {
    await db.saveJson('zoe-stapel', { vorschlaege: [
      alt('v-alt-b', { bereich: 'business' }), alt('v-alt-p', { bereich: 'privat' }), alt('v-alt-u'), alt('v-alt-malin', { person: 'malin', bereich: 'business' }),
    ] });
    expect((await stapel.vorschlaegeFuer('kevin', 'offen', 'privat')).map(v => v.id).sort()).toEqual(['v-alt-p', 'v-alt-u']);
    expect((await stapel.vorschlaegeFuer('kevin', 'offen', 'business')).map(v => v.id).sort()).toEqual(['v-alt-b', 'v-alt-u']);
    expect(await stapel.hole('v-alt-b')).toMatchObject({ status: 'offen' });
    expect(await stapel.entscheide('v-alt-b', 'abgelehnt', { von: 'kevin', grund: 'passt nicht' })).toMatchObject({ status: 'abgelehnt' });
    expect(await ids('zoe-stapel')).toEqual(['v-alt-b', 'v-alt-p', 'v-alt-u', 'v-alt-malin']);
    expect(await ids(fach('haus', 'business'))).toEqual([]);
  });
});

describe('„Bereich wählen“ verschiebt zwischen den Fächern', () => {
  it('Klärfach → Business: in der Sperre beider Fächer, danach nur noch im Business-Fach; Freigabe danach möglich', async () => {
    const u = await legeUnklar('kevin');
    const r = await stapel.bereichSetzen(u.id, 'business', { von: 'kevin', stand: stapel.vorschlagStand(u) });
    expect(r).toMatchObject({ ok: true, v: { bereich: 'business', bereichQuelle: 'hand', bereichVon: 'kevin' } });
    expect(await ids(fach('haus', 'unklar'))).toEqual([]);
    expect(await ids(fach('haus', 'business'))).toEqual([u.id]);
    expect((await stapel.beanspruche(u.id, 'kevin')).ok).toBe(true);
    expect(await stapel.entscheide(u.id, 'freigegeben', { von: 'kevin', ausArbeit: true })).toMatchObject({ status: 'freigegeben' });
    expect((await db.loadJson<Stand>(fach('haus', 'business')))!.vorschlaege[0]).toMatchObject({ id: u.id, status: 'freigegeben' });
  });
  it('Altbestand ohne Bereich → Privat: wandert aus dem Altbestand ins Privat-Fach (ausdrückliche Handlung), der Rest bleibt unberührt', async () => {
    await db.saveJson('zoe-stapel', { vorschlaege: [alt('v-alt-1'), alt('v-alt-2', { status: 'abgelehnt' })] });
    expect((await stapel.bereichSetzen('v-alt-1', 'privat', { von: 'kevin' })).ok).toBe(true);
    expect(await ids('zoe-stapel')).toEqual(['v-alt-2']);
    expect(await ids(fach('haus', 'privat'))).toEqual(['v-alt-1']);
  });
  it('Business → Privat und veralteter Stand → 409 ohne Bewegung', async () => {
    const b = await legeBusiness('kevin');
    const veraltet = await stapel.bereichSetzen(b.id, 'privat', { von: 'kevin', stand: 'alt' });
    expect(veraltet).toMatchObject({ ok: false, status: 409 });
    expect(await ids(fach('haus', 'business'))).toEqual([b.id]);
    expect((await stapel.bereichSetzen(b.id, 'privat', { von: 'kevin' })).ok).toBe(true);
    expect(await ids(fach('haus', 'business'))).toEqual([]);
    expect(await ids(fach('haus', 'privat'))).toEqual([b.id]);
  });
  it('Abbruch zwischen den beiden Schreibungen: der Eintrag steht doppelt — Leser und Entscheidungen nehmen den mit dem jüngeren Stempel', async () => {
    const v = alt('v-doppelt', { bereich: 'business' });
    await db.saveJson(fach('haus', 'unklar'), { vorschlaege: [{ ...v, bereich: undefined }] });
    await db.saveJson(fach('haus', 'business'), { vorschlaege: [{ ...v, bereichQuelle: 'hand', verschobenAm: '2026-12-18T10:00:00.000Z' }] });
    const l = (await stapel.lies()).filter(x => x.id === 'v-doppelt');
    expect(l).toHaveLength(1);
    expect(l[0].bereich).toBe('business');
    expect(await stapel.entscheide('v-doppelt', 'abgelehnt', { von: 'kevin' })).toMatchObject({ status: 'abgelehnt' });
    expect((await db.loadJson<Stand>(fach('haus', 'business')))!.vorschlaege[0].status).toBe('abgelehnt');
  });
  it('rein: stapelVereinen nimmt je Kennung einen, offene zuerst', () => {
    const a = alt('v-a', { status: 'abgelehnt', zeit: '2026-12-02T00:00:00.000Z' });
    const b = alt('v-b', { zeit: '2026-12-01T00:00:00.000Z' });
    const b2 = { ...b, verschobenAm: '2026-12-03T00:00:00.000Z', bereich: 'privat' as const };
    expect(stapel.stapelVereinen([[a, b], [b2]]).map(v => [v.id, v.bereich ?? null])).toEqual([['v-b', 'privat'], ['v-a', null]]);
  });
});

describe('Datenschutz und Betrieb kennen die Fächer', () => {
  it('Register: Business-Fach IN_BUSINESS, Privat-Fach IN_PRIVAT, Klärfach nie automatisch einer Instanz — Altbestand bleibt gemischt', async () => {
    const R = await import('@/lib/crm/speicher-register');
    expect(R.bereichVonBestand(fach('haus', 'business'))).toBe('business');
    expect(R.bereichVonBestand(fach('haus', 'privat'))).toBe('privat');
    expect(R.registerEintrag(fach('haus', 'unklar'))?.instanz).toBe('gemischt');
    expect(R.bereichVonBestand('zoe-stapel')).toBe('gemischt');
    for (const f of ['business', 'privat', 'unklar'] as const) {
      const e = R.registerEintrag(fach('h-x', f))!;
      expect(e.rechtsgrundlage && e.art15 && e.loeschfrist, f).toBeTruthy();
      expect(e.frist).toBe('zoe-arbeitslisten');
    }
  });
  it('Art. 17 (Kontakt): Vorschläge, die die Person nennen, fallen in JEDEM Fach weg; Art. 15 zählt sie', async () => {
    await stapel.lege({ werkzeug: 'notiere_kontakt', gruppe: 'kontakte', titel: 'Notiz an Zora Probestein', nachher: 'Zora Probestein', eingabe: { kontakt: 'c-zora' }, person: 'kevin', bezug: { art: 'crm', id: 'aktivitaet:c-zora' } });
    await db.saveJson('zoe-stapel', { vorschlaege: [alt('v-alt-zora', { titel: 'Zora Probestein anrufen', eingabe: { kontakt: 'c-zora' } })] });
    const W = await import('@/lib/crm/person-weitere');
    expect(W.WEITERE_SPEICHER.find(x => x.muster.test(fach('haus', 'business')))?.name).toBe('zoe-stapel--*--business');
    const m = W.merkmaleVon('c-zora', { vorname: 'Zora', nachname: 'Probestein' });
    const r = await W.weitereEntfernen(m);
    expect(r.speicher[fach('haus', 'business')]).toBe(1);
    expect(r.speicher['zoe-stapel']).toBe(1);
    expect(JSON.stringify(await stapelRoh())).not.toMatch(/Zora|c-zora/);
  });
  it('Konto-Export und Konto löschen (Art. 15/17 je Konto) erfassen die Fächer', async () => {
    const eigen = await legeBusiness('malin', 'Malins Vorschlag');
    const p = await legePrivat('malin', 'Malins Privatvorschlag');
    const sys = await stapel.lege({ werkzeug: 'notiz_anlegen', gruppe: 'gesundheit', titel: 'System', nachher: 'x', eingabe: {} });
    await stapel.entscheide(sys.id, 'abgelehnt', { von: 'malin' });
    const kd = await import('@/lib/datenschutz/konto-daten');
    const ex = (await kd.kontoExport('malin'))!;
    expect((ex.eintraege[fach('haus', 'business')] as V[]).map(v => v.id)).toEqual([eigen.id]);
    expect((ex.eintraege[fach('haus', 'privat')] as V[]).map(v => v.id)).toEqual([p.id]);
    await kd.kontoLoeschen('malin');
    const rest = (await stapelRoh<Stand>()).vorschlaege;
    expect(rest.map(v => v.id)).toEqual([sys.id]);
    expect(rest[0].entschiedenVon).toBe('[gelöscht]');
  });
  it('Löschfrist (zoe-arbeitslisten): entschiedene Vorschläge vor der Grenze fallen in jedem Fach und im Altbestand weg — offene nie', async () => {
    const a = (id: string, extra: Partial<V>) => alt(id, { status: 'abgelehnt', entschiedenAm: '2026-01-01T00:00:00.000Z', protokolliert: true, ...extra });
    await db.saveJson(fach('haus', 'business'), { vorschlaege: [a('v-fb', { bereich: 'business' }), alt('v-fb-offen', { bereich: 'business' })] });
    await db.saveJson(fach('haus', 'privat'), { vorschlaege: [a('v-fp', { bereich: 'privat' })] });
    await db.saveJson('zoe-stapel', { vorschlaege: [a('v-falt', {})] });
    expect(await stapel.stapelFrist('2026-06-01')).toBe(3);
    expect((await stapelRoh<Stand>()).vorschlaege.map(v => v.id)).toEqual(['v-fb-offen']);
  });
});

// ─── Weitere Manni-Bestände (18.12., lib/manni/ablagen.ts): Gedächtnis, Protokoll, Warteschlange, Empfang ────────────────────────────
describe('Gedächtnis, Protokoll, Warteschlange: je Haushalt und Bereich', () => {
  let ab: typeof import('@/lib/manni/ablagen');
  type F = import('@/lib/manni/gedaechtnis').Fakt;
  const fakten = async (n: string) => ((await db.loadJson<{ fakten: F[] }>(n))?.fakten ?? []).map(f => f.satz);
  beforeAll(async () => { ab = await import('@/lib/manni/ablagen'); });
  beforeEach(async () => { for (const b of ['zoe-gedaechtnis', 'zoe-protokoll', 'zoe-auftraege', 'zoe-empfang'] as const) await ablageLeeren(b); });

  it('Merksatz: Business ins Business-Fach, Privat ins Privat-Fach, ohne Bereich ins neutrale — nie in den Altbestand', async () => {
    const g = await import('@/lib/manni/gedaechtnis');
    await g.merke({ art: 'sonstiges', thema: 'Firma', satz: 'MERK-BUSINESS', raum: 'kevin', bereich: 'business' });
    await g.merke({ art: 'sonstiges', thema: 'Zuhause', satz: 'MERK-PRIVAT', raum: 'kevin', bereich: 'privat' });
    await g.merke({ art: 'sonstiges', thema: 'Allgemein', satz: 'MERK-NEUTRAL', raum: 'kevin' });
    expect(await fakten(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'business'))).toEqual(['MERK-BUSINESS']);
    expect(await fakten(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'privat'))).toEqual(['MERK-PRIVAT']);
    expect(await fakten(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'neutral'))).toEqual(['MERK-NEUTRAL']);
    expect(await db.loadJson('zoe-gedaechtnis')).toBeNull();
    // derselbe Satz kommt nicht doppelt — auch nicht aus einem anderen Fach
    expect((await g.merke({ art: 'sonstiges', thema: 'Firma', satz: 'MERK-BUSINESS', raum: 'kevin' })).neu).toBe(false);
  });
  it('Merksätze lesen: Sicht Privat öffnet das Business-Fach nie, „nur Business“ das Privat-Fach nie; Altbestand bleibt lesbar; vergessen an Ort und Stelle', async () => {
    const g = await import('@/lib/manni/gedaechtnis');
    await g.merke({ art: 'sonstiges', thema: 'Firma', satz: 'B-SATZ', raum: 'kevin', bereich: 'business' });
    await g.merke({ art: 'sonstiges', thema: 'Zuhause', satz: 'P-SATZ', raum: 'kevin', bereich: 'privat' });
    await db.saveJson('zoe-gedaechtnis', { fakten: [{ id: 'f-alt-1', zeit: T, tag: '2026-09-01', art: 'sonstiges', thema: 'Alt', satz: 'ALT-SATZ', raum: 'kevin' }] });
    gelesen.length = 0;
    const p = (await g.lies({ raum: 'kevin', bereich: 'privat' })).map(f => f.satz);
    expect(p).toEqual(expect.arrayContaining(['P-SATZ', 'ALT-SATZ']));
    expect(p).not.toContain('B-SATZ');
    expect(gelesen).not.toContain(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'business'));
    await g.merke({ art: 'sonstiges', thema: 'Paul', satz: 'PAUL-PRIVAT', raum: 'paul', bereich: 'privat' });
    gelesen.length = 0;
    expect((await g.lies({ raum: 'paul' })).map(f => f.satz)).not.toContain('PAUL-PRIVAT');
    expect(gelesen).not.toContain(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'privat'));
    const b = (await g.lies({ raum: 'kevin', bereich: 'business' })).find(f => f.satz === 'B-SATZ')!;
    expect(await g.vergiss(b.id)).toBe(true);
    expect(JSON.stringify(await db.loadJson(ab.ablageName(ab.GEDAECHTNIS, 'haus', 'business')))).not.toContain('B-SATZ');
    expect(await fakten('zoe-gedaechtnis')).toEqual(['ALT-SATZ']); // Altbestand unberührt
  });
  it('Protokoll: je Bereich der Werkzeug-Gruppe; die Sicht Privat öffnet das Business-Fach nie', async () => {
    const P = await import('@/lib/manni/protokoll');
    const e = (gruppe: string, ergebnis: string) => P.notiere({ werkzeug: 'w', gruppe, risiko: 'frei', eingabe: {}, ergebnis, ok: true, quelle: 'zoe', person: 'kevin' });
    await e('crm', 'PROT-BUSINESS');
    await e('gesundheit', 'PROT-PRIVAT');
    const erg = async (n: string) => ((await db.loadJson<{ eintraege: { ergebnis: string }[] }>(n))?.eintraege ?? []).map(x => x.ergebnis);
    expect(await erg(ab.ablageName(ab.PROTOKOLL, 'haus', 'business'))).toEqual(['PROT-BUSINESS']);
    expect(await erg(ab.ablageName(ab.PROTOKOLL, 'haus', 'privat'))).toEqual(['PROT-PRIVAT']);
    expect(await db.loadJson('zoe-protokoll')).toBeNull();
    gelesen.length = 0;
    expect((await P.lies(60, { person: 'kevin', space: 'privat' })).map(x => x.ergebnis)).toEqual(['PROT-PRIVAT']);
    expect(gelesen).not.toContain(ab.ablageName(ab.PROTOKOLL, 'haus', 'business'));
    expect((await P.lies(60, { person: 'fremd' })).map(x => x.ergebnis)).toEqual([]);
  });
  it('Warteschlange: Bereich aus der Eingabe, ohne Bereich ins Klärfach; Idempotenz über alle Bestände; der Altbestand wird weiter abgearbeitet', async () => {
    const q = await import('@/lib/manni/auftraege');
    await db.saveJson('zoe-auftraege', { auftraege: [{ id: 'a-alt', zeit: T, tag: '2026-09-01', art: 'agent', name: 'alt-lauf', eingabe: {}, schluessel: q.schluesselFuer('agent', 'alt-lauf', {}), status: 'offen', versuche: 0 }] });
    await q.reihe([{ art: 'agent', name: 'b-lauf', eingabe: { bereich: 'business' }, person: 'kevin' }, { art: 'agent', name: 'u-lauf', person: 'kevin' }]);
    const namen = async (n: string) => ((await db.loadJson<{ auftraege: { name: string }[] }>(n))?.auftraege ?? []).map(a => a.name);
    expect(await namen(ab.ablageName(ab.AUFTRAEGE, 'haus', 'business'))).toEqual(['b-lauf']);
    expect(await namen(ab.ablageName(ab.AUFTRAEGE, 'haus', 'unklar'))).toEqual(['u-lauf']);
    expect(await namen('zoe-auftraege')).toEqual(['alt-lauf']);
    expect((await q.reihe([{ art: 'agent', name: 'alt-lauf' }])).schonDa).toBe(1);
    const genommen = await q.nimm(5, 60);
    expect(genommen.map(a => a.name).sort()).toEqual(['alt-lauf', 'b-lauf', 'u-lauf']);
    for (const a of genommen) expect(await q.melde(a.id, a.pachtToken!, 'fertig', 'ok')).toBe(true);
    expect((await q.lies()).every(a => a.status === 'fertig')).toBe(true);
  });
  it('Register, Art. 17, Konto-Export/-Löschen und Löschfrist kennen die neuen Fächer', async () => {
    const R = await import('@/lib/crm/speicher-register');
    for (const [art, ohne] of [[ab.GEDAECHTNIS, 'neutral'], [ab.PROTOKOLL, 'unklar'], [ab.AUFTRAEGE, 'unklar'], [ab.EMPFANG, 'beide']] as const) {
      expect(R.bereichVonBestand(`${art.basis}--h-x--business`), art.basis).toBe('business');
      expect(R.bereichVonBestand(`${art.basis}--h-x--privat`), art.basis).toBe('privat');
      expect(R.registerEintrag(`${art.basis}--h-x--${ohne}`)?.instanz, art.basis).toBe('gemischt');
      expect(R.registerEintrag(`${art.basis}--h-x--business`)?.rechtsgrundlage, art.basis).toBeTruthy();
      expect(R.bereichVonBestand(art.basis), art.basis).toBe('gemischt');
    }
    // Malins Konto (ein früherer Fall hat es gelöscht) wieder anlegen
    await db.updateJson<{ konten: unknown[] }>('konten', k => ({ ...k!, konten: [...k!.konten.filter(x => (x as { speicher: string }).speicher !== 'malin'), konto('k2', 'malin', 'mitglied', 'haus')] }));
    const g = await import('@/lib/manni/gedaechtnis');
    await g.merke({ art: 'person', thema: 'Zora Probestein', satz: 'Zora Probestein mag Tee', raum: 'malin', bereich: 'business' });
    await g.merke({ art: 'sonstiges', thema: 'Malin', satz: 'MALIN-PRIVAT', raum: 'malin', bereich: 'privat' });
    const P = await import('@/lib/manni/protokoll');
    await P.notiere({ werkzeug: 'w', gruppe: 'crm', risiko: 'frei', eingabe: {}, ergebnis: 'MALIN-PROT', ok: true, quelle: 'zoe', person: 'malin' });
    const W = await import('@/lib/crm/person-weitere');
    const r = await W.weitereEntfernen(W.merkmaleVon('c-zora', { vorname: 'Zora', nachname: 'Probestein' }));
    expect(r.speicher[ab.ablageName(ab.GEDAECHTNIS, 'haus', 'business')]).toBe(1);
    const kd = await import('@/lib/datenschutz/konto-daten');
    const ex = (await kd.kontoExport('malin'))!;
    expect(JSON.stringify(ex.eintraege[ab.ablageName(ab.GEDAECHTNIS, 'haus', 'privat')])).toContain('MALIN-PRIVAT');
    expect(JSON.stringify(ex.eintraege[ab.ablageName(ab.PROTOKOLL, 'haus', 'business')])).toContain('MALIN-PROT');
    await kd.kontoLoeschen('malin');
    expect(JSON.stringify(await ablageRoh('zoe-gedaechtnis'))).not.toContain('MALIN-PRIVAT');
    // Protokoll bleibt als Nachweis — ohne die Person
    const prot = (await ablageRoh<{ eintraege: { ergebnis: string; person?: string }[] }>('zoe-protokoll'))!.eintraege.find(e => e.ergebnis === 'MALIN-PROT')!;
    expect(prot.person).toBe('[gelöscht]');
    // Frist: dauerhaft Festgehaltenes vor der Grenze fällt in jedem Fach und im Altbestand
    const alt = (id: string) => ({ id, zeit: T, tag: '2026-01-01', werkzeug: 'w', gruppe: 'crm', risiko: 'frei', eingabe: {}, ergebnis: id, ok: true, quelle: 'zoe', dauerhaft: true });
    await db.saveJson(ab.ablageName(ab.PROTOKOLL, 'haus', 'business'), { eintraege: [alt('p-fb')] });
    await db.saveJson('zoe-protokoll', { eintraege: [alt('p-falt')] });
    expect(await P.protokollFrist('2026-06-01')).toBe(2);
  });
});
