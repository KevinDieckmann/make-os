// ─── Karten zum Einrichten der Gesundheit (25.12., lib/manni/aktionen/privat.ts; Regeln lib/gesundheit/CLAUDE.md › „Karten zum Einrichten“) ───────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft je Karte (tages_check_fragen · koerper_modul · erholung_einstellungen ·
// ernaehrung_profil · sport_ziel · sport_einstieg):
//   · Feld-Prüfung gültig/ungültig (nie gekürzt, nie geraten);
//   · nur Modus Privat, nur mit der EIGENEN Einwilligung „An die KI geben“, nie für ein Konto „nur Business“;
//   · vorbereiten schreibt nichts; erst das Ja aus der EIGENEN Sitzung schreibt über die Route der Oberfläche — nie in den Bestand der anderen Person;
//   · der Körper der Anfrage ist genau der Schritt, den die Oberfläche schickt.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-gesundheit-karten-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-gesundheit-karten', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION, aktionPruefen, aktionenFuerSicht } from '@/lib/manni/aktionen';
import { PRIVAT_GESUNDHEIT, SPORT_ARTEN, checkFragenAus, profilListeAus, zeitSekAus } from '@/lib/manni/aktionen/privat';
import { AKTION_NUR_PRIVAT, AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { PRIVAT_KEIN_ZUGANG, PRIVAT_OHNE_EINWILLIGUNG } from '@/lib/manni/privat-aufloesen';
import { liestAusVon } from '@/lib/manni/aktionen/liest-aus';
import { kontenSaeen } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;

const NEU = ['tages_check_fragen', 'koerper_modul', 'erholung_einstellungen', 'ernaehrung_profil', 'sport_ziel', 'sport_einstieg'] as const;
const BEISPIEL: Record<(typeof NEU)[number], Record<string, unknown>> = {
  tages_check_fragen: { fragen: 'alkohol, getrunken' },
  koerper_modul: { modul: 'serie', an: true },
  erholung_einstellungen: { vorschlag: false },
  ernaehrung_profil: { ziel: 'Mehr Gemüse am Abend' },
  sport_ziel: { art: 'lauf', titel: '10 km unter 55 Minuten', distanzKm: 10, zielzeit: '54:59' },
  sport_einstieg: { art: 'lauf', tageProWoche: 3 },
};

let db: typeof import('@/lib/store/local-db');

const vorbereiten = (aktion: string, felder: Record<string, unknown>, person = 'person-a', kontext: Kontext = PRIVAT) =>
  AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, kontext);
const offene = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni' && v.status === 'offen');
async function karteFuer(aktion: string, felder: Record<string, unknown>, person = 'person-a'): Promise<Vorschlag> {
  expect(await offene(), 'vorher keine offene Karte').toHaveLength(0);
  const r = await vorbereiten(aktion, felder, person);
  expect(JSON.stringify(r), aktion).toMatch(/NICHT AUSGEFÜHRT/);
  const [k] = await offene();
  expect(k, `${aktion}: Karte`).toBeTruthy();
  return k;
}
const ja = (k: Vorschlag, person = 'person-a', sitzung = true) => MANNI_STAPEL_ART.freigeben(k, person, { sitzung });
const ablehnen = async (k: Vorschlag) => { const { entscheide } = await import('@/lib/manni/stapel'); await entscheide(k.id, 'abgelehnt', { von: k.person ?? 'person-a' }); };

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['person-a', 'person-b']) await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG); // nur person-a gibt ihre Gesundheit an die KI
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Katalog', () => {
  it('alle sechs: Gesundheit (Art. 9), Privat, intern, nur aus der eigenen Sitzung, Route freigeschaltet, Lese-Werkzeug genannt', () => {
    for (const id of NEU) {
      const a = AKTION.get(id)!;
      expect(a, id).toBeTruthy();
      expect(PRIVAT_GESUNDHEIT.has(id), id).toBe(true);
      expect(a).toMatchObject({ bereich: 'privat', wirkung: 'intern', freigabe: 'sitzung' });
      expect(AKTION_ROUTEN[a.route], `${id}: Route`).toBeTypeOf('function');
      expect(liestAusVon(a), id).toBeTruthy();
      // Business-Sicht und Konto „nur Business“ sehen die Karten gar nicht im Katalog.
      expect(aktionenFuerSicht('business').map(x => x.id)).not.toContain(id);
      expect(aktionenFuerSicht('privat').map(x => x.id)).toContain(id);
    }
  });

  it('Gleichlauf mit den Regeln der Bereiche (Disziplinen, Module, Fragen-Katalog)', async () => {
    const { DISZIPLIN_LABEL } = await import('@/lib/sport/modell');
    const { GESUNDHEIT_MODULE } = await import('@/lib/gesundheit/module');
    const { CHECK_FRAGEN } = await import('@/lib/gesundheit/tages-check');
    expect([...SPORT_ARTEN].sort()).toEqual(Object.keys(DISZIPLIN_LABEL).sort());
    expect(AKTION.get('koerper_modul')!.felder.modul.werte).toEqual([...GESUNDHEIT_MODULE]);
    for (const f of CHECK_FRAGEN) expect(AKTION.get('tages_check_fragen')!.beschreibung).toContain(f.id);
  });
});

describe('Feld-Prüfung: gültig und ungültig — nie gekürzt, nie geraten', () => {
  it('tages_check_fragen', () => {
    expect(aktionPruefen('tages_check_fragen', BEISPIEL.tages_check_fragen)).toMatchObject({ ok: true });
    expect(aktionPruefen('tages_check_fragen', { alleAus: true })).toMatchObject({ ok: true });
    expect(aktionPruefen('tages_check_fragen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('tages_check_fragen', { fragen: 'gibt-es-nicht' })).toMatchObject({ ok: false, fehler: expect.stringContaining('Unbekannte Frage') });
    expect(aktionPruefen('tages_check_fragen', { fragen: 'stress' })).toMatchObject({ ok: false, fehler: expect.stringContaining('Anspannung') });
    expect(aktionPruefen('tages_check_fragen', { fragen: 'koffein-spaet, alkohol, getrunken, bildschirm-spaet, spaet-gegessen, training-spaet, draussen' })).toMatchObject({ ok: false, fehler: expect.stringContaining('Höchstens 6') });
    expect(aktionPruefen('tages_check_fragen', { fragen: 'alkohol', alleAus: true })).toMatchObject({ ok: false });
    expect(checkFragenAus('Alkohol, alkohol\ngetrunken')).toEqual(['alkohol', 'getrunken']);
  });

  it('koerper_modul', () => {
    expect(aktionPruefen('koerper_modul', { modul: 'haut', an: false })).toMatchObject({ ok: true });
    expect(aktionPruefen('koerper_modul', { modul: 'haut' })).toMatchObject({ ok: false, fehler: expect.stringContaining('an') });
    expect(aktionPruefen('koerper_modul', { modul: 'anderes', an: true })).toMatchObject({ ok: false });
    expect(aktionPruefen('koerper_modul', { modul: 'serie', an: 'ja' })).toMatchObject({ ok: false });
  });

  it('erholung_einstellungen', () => {
    expect(aktionPruefen('erholung_einstellungen', { pausen: true, pausenAlleMin: 60, pausenVon: '08:30', pausenBis: '16:30' })).toMatchObject({ ok: true });
    expect(aktionPruefen('erholung_einstellungen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('erholung_einstellungen', { pausenAlleMin: 10 })).toMatchObject({ ok: false });
    expect(aktionPruefen('erholung_einstellungen', { pausenVon: '9 Uhr' })).toMatchObject({ ok: false });
    expect(aktionPruefen('erholung_einstellungen', { pausenVon: '17:00', pausenBis: '09:00' })).toMatchObject({ ok: false });
    // Die Erinnerungen gehören nicht hierher (reha_erinnerung).
    expect(Object.keys(AKTION.get('erholung_einstellungen')!.felder)).not.toContain('erinnerungen');
  });

  it('ernaehrung_profil', () => {
    expect(aktionPruefen('ernaehrung_profil', { bedarf: 'abends leicht', unvertraeglich: 'Beispielzutat A, Beispielzutat B' })).toMatchObject({ ok: true });
    expect(aktionPruefen('ernaehrung_profil', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('ernaehrung_profil', { bedarf: 'x'.repeat(1201) })).toMatchObject({ ok: false });
    expect(aktionPruefen('ernaehrung_profil', { gern: Array.from({ length: 41 }, (_, i) => `G${i}`).join(', ') })).toMatchObject({ ok: false, fehler: expect.stringContaining('40') });
    expect(aktionPruefen('ernaehrung_profil', { nie: 'y'.repeat(61) })).toMatchObject({ ok: false, fehler: expect.stringContaining('60') });
    // Wem das Profil gehört, steht in keinem Feld — die Route nimmt die Person der Sitzung.
    expect(Object.keys(AKTION.get('ernaehrung_profil')!.felder)).not.toContain('person');
    expect(profilListeAus('keine')).toEqual([]);
    expect(profilListeAus('A, B\nA')).toEqual(['A', 'B']);
  });

  it('sport_ziel und sport_einstieg', () => {
    expect(aktionPruefen('sport_ziel', BEISPIEL.sport_ziel)).toMatchObject({ ok: true });
    expect(aktionPruefen('sport_ziel', { art: 'kraft', titel: 'Kniebeuge', uebung: 'kniebeuge', zielKg: 100 })).toMatchObject({ ok: true });
    expect(aktionPruefen('sport_ziel', { art: 'lauf' })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_ziel', { art: 'schwimmen', titel: 'T' })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_ziel', { art: 'lauf', titel: 'T', zielzeit: '55' })).toMatchObject({ ok: false, fehler: expect.stringContaining('h:mm:ss') });
    expect(aktionPruefen('sport_ziel', { art: 'kraft', titel: 'T', zielzeit: '1:00:00' })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_ziel', { art: 'lauf', titel: 'T', zielKg: 80 })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_ziel', { art: 'kraft', titel: 'T', uebung: 'gibt-es-nicht' })).toMatchObject({ ok: false });
    expect(zeitSekAus('1:02:03')).toBe(3723);
    expect(zeitSekAus('45')).toBeNull();
    expect(aktionPruefen('sport_einstieg', BEISPIEL.sport_einstieg)).toMatchObject({ ok: true });
    expect(aktionPruefen('sport_einstieg', { art: 'lauf', tageProWoche: 7 })).toMatchObject({ ok: false });
    expect(aktionPruefen('sport_einstieg', { art: 'lauf', tageProWoche: 3, lauf5k: '2:00' })).toMatchObject({ ok: false });
  });

  it('Körper der Anfrage = der Schritt der Oberfläche', () => {
    const a = (id: string, f: Record<string, unknown>, k = 'mk-1', stand = 'st-1') => AKTION.get(id)!.anfrage(f, k, stand);
    expect(a('tages_check_fragen', { fragen: 'getrunken, alkohol' })).toEqual({ stand: 'st-1', ops: [{ op: 'check', fragen: ['getrunken', 'alkohol'] }] });
    expect(a('tages_check_fragen', { alleAus: true })).toEqual({ stand: 'st-1', ops: [{ op: 'check', fragen: [] }] });
    expect(a('koerper_modul', { modul: 'haut', an: false })).toEqual({ stand: 'st-1', ops: [{ op: 'modul', modul: 'haut', an: false }] });
    expect(a('erholung_einstellungen', { vorschlag: true, pausen: true, pausenAlleMin: 60, pausenVon: '08:00', pausenBis: '16:00' }))
      .toEqual({ stand: 'st-1', ops: [{ op: 'einstellungen', einstellungen: { vorschlag: true, pausen: { an: true, alleMin: 60, von: '08:00', bis: '16:00' } } }] });
    expect(a('ernaehrung_profil', { ziel: 'Z', gern: 'A, B' })).toEqual({ ops: [{ liste: 'profile', op: 'upsert', eintrag: { ziel: 'Z', gern: ['A', 'B'] } }] });
    expect(a('sport_ziel', { art: 'lauf', titel: 'T', zielzeit: '50:00', distanzKm: 10 }, 'mk-abc')).toEqual({ ops: [{ op: 'ziel', eintrag: { id: 'mk-abc', art: 'lauf', titel: 'T', zielzeitSek: 3000, distanzKm: 10 } }] });
    const e = a('sport_einstieg', { art: 'kraft', tageProWoche: 2, lauf5k: '25:00', heute: '2026-12-24' }) as { ops: { op: string; [k: string]: unknown }[] };
    expect(e.ops.map(o => o.op)).toEqual(['ausgang', 'woche', 'einstieg']);
    expect(e.ops[0]).toEqual({ op: 'ausgang', werte: { tageProWoche: 2, lauf5kSek: 1500 } });
    expect(e.ops[1].planStart).toBe('2026-12-21');
    expect(e.ops[2]).toEqual({ op: 'einstieg', fertig: true });
    // Art. 9: die Vorschau des Ernährungsprofils nennt nur die Felder, nie den Inhalt.
    expect(AKTION.get('ernaehrung_profil')!.vorschau({ unvertraeglich: 'MARKE-INHALT' })).not.toContain('MARKE-INHALT');
  });
});

describe('Rechte: nur Modus Privat, nur mit eigener Einwilligung, nie „nur Business“', () => {
  it('Modus Business und ohne Sicht → abgelehnt, keine Karte', async () => {
    for (const id of NEU) for (const k of [BUSINESS, {} as Kontext]) expect(JSON.stringify(await vorbereiten(id, BEISPIEL[id], 'person-a', k)), id).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    expect(await offene()).toHaveLength(0);
  });

  it('ohne eigene Einwilligung „An die KI geben“ → keine Karte; Konto „nur Business“ → keine Karte', async () => {
    for (const id of NEU) expect(JSON.stringify(await vorbereiten(id, BEISPIEL[id], 'person-b')), id).toContain(PRIVAT_OHNE_EINWILLIGUNG.slice(0, 40));
    for (const id of NEU) expect(JSON.stringify(await vorbereiten(id, BEISPIEL[id], 'team-c')), id).toContain(PRIVAT_KEIN_ZUGANG.slice(0, 30));
    expect(await offene()).toHaveLength(0);
  });
});

describe('Karte → Ja → Route: nur der eigene Bestand', () => {
  it('Tages-Check-Fragen: vorbereiten schreibt nichts; Dienstweg und die andere Person geben nicht frei; Ja schreibt die Liste', async () => {
    const { alltagLaden } = await import('@/lib/gesundheit/alltag-server');
    const k = await karteFuer('tages_check_fragen', { fragen: 'getrunken, alkohol' });
    expect(k.bereich).toBe('privat');
    expect(k.nachher).toContain('Genug getrunken');
    expect((await alltagLaden('person-a')).alltag.check, 'vorbereiten schreibt nichts').toBeUndefined();
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false });
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await alltagLaden('person-a')).alltag.check?.fragen).toEqual(['alkohol', 'getrunken']);
    expect((await alltagLaden('person-b')).alltag.check, 'nie bei der anderen Person').toBeUndefined();
  });

  it('Modul an und aus', async () => {
    const { koerperLaden } = await import('@/lib/gesundheit/koerper-server');
    expect(await ja(await karteFuer('koerper_modul', { modul: 'serie', an: true }))).toMatchObject({ ok: true });
    expect((await koerperLaden('person-a')).koerper?.module).toMatchObject({ serie: true });
    expect(await ja(await karteFuer('koerper_modul', { modul: 'serie', an: false }))).toMatchObject({ ok: true });
    expect((await koerperLaden('person-a')).koerper?.module).toMatchObject({ serie: false });
    expect((await koerperLaden('person-b')).koerper).toBeNull();
  });

  it('Erholung: Vorschlag und Pausen — nicht genannte Pausen-Werte bleiben aus dem Bestand', async () => {
    const { erholungLaden } = await import('@/lib/gesundheit/erholung-server');
    expect(await ja(await karteFuer('erholung_einstellungen', { pausen: true, pausenAlleMin: 60, pausenVon: '08:00', pausenBis: '16:00' }))).toMatchObject({ ok: true });
    expect((await erholungLaden('person-a')).erholung!.einstellungen.pausen).toEqual({ an: true, alleMin: 60, von: '08:00', bis: '16:00' });
    const k = await karteFuer('erholung_einstellungen', { pausen: false, vorschlag: false });
    expect((k.eingabe.felder as Record<string, unknown>)).toMatchObject({ pausenAlleMin: 60, pausenVon: '08:00', pausenBis: '16:00' });
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await erholungLaden('person-a')).erholung!.einstellungen).toMatchObject({ vorschlag: false, pausen: { an: false, alleMin: 60, von: '08:00', bis: '16:00' } });
    expect((await erholungLaden('person-b')).erholung).toBeNull();
    // Ein Ende vor dem Beginn (mit dem Bestand zusammen) → keine Karte.
    expect(JSON.stringify(await vorbereiten('erholung_einstellungen', { pausenVon: '17:00' }))).toMatch(/beginnt dann nicht vor seinem Ende/);
    expect(await offene()).toHaveLength(0);
  });

  it('Ernährungsprofil: nur das eigene, mit dem Vornamen aus dem Konto; geändert bis zum Ja → nichts geschrieben', async () => {
    const lese = async () => ((await db.loadJson<{ profile?: { person: string; name: string; ziel: string; unvertraeglich: string[] }[] }>('ernaehrung'))?.profile ?? []);
    // Ein Profil der anderen Person liegt schon da — es bleibt unberührt.
    await db.updateJson<Record<string, unknown>>('ernaehrung', cur => ({ ...(cur ?? {}), profile: [{ person: 'person-b', name: 'B', bedarf: 'BLEIBT', unvertraeglich: [], nie: [], gern: [], ziel: '', konto: true, stand: '2026-12-01T00:00:00.000Z' }] }));
    const k = await karteFuer('ernaehrung_profil', { ziel: 'Mehr Gemüse am Abend', unvertraeglich: 'Beispielzutat A' });
    expect(k.nachher).not.toContain('Beispielzutat');
    expect((k.eingabe.felder as Record<string, unknown>).name).toBe('Person-a');
    expect((await lese()).some(p => p.person === 'person-a'), 'vorbereiten schreibt nichts').toBe(false);
    expect(await ja(k)).toMatchObject({ ok: true });
    const p = await lese();
    expect(p.find(x => x.person === 'person-a')).toMatchObject({ name: 'Person-a', ziel: 'Mehr Gemüse am Abend', unvertraeglich: ['Beispielzutat A'] });
    expect(p.find(x => x.person === 'person-b')).toMatchObject({ bedarf: 'BLEIBT', ziel: '' });

    // Stand: das Profil ändert sich zwischen Vorbereiten und Ja → 409.
    const z = await karteFuer('ernaehrung_profil', { ziel: 'Neu' });
    await db.updateJson<{ profile: { person: string; ziel: string }[] }>('ernaehrung', cur => ({ ...cur!, profile: cur!.profile.map(x => (x.person === 'person-a' ? { ...x, ziel: 'Inzwischen von Hand' } : x)) }));
    expect(await ja(z)).toMatchObject({ ok: false, status: 409 });
    expect((await lese()).find(x => x.person === 'person-a')?.ziel).toBe('Inzwischen von Hand');
    await ablehnen(z);
  });

  it('Sport: Ziel anlegen; Einstieg einmal — danach keine Karte mehr', async () => {
    const { speicherFuer } = await import('@/lib/manni/raum');
    const sport = async (p: string) => (await db.loadJson<{ ziele?: { id: string; art: string; titel: string; zielzeitSek?: number }[]; einstieg?: { fertig: boolean }; ausgang?: { tageProWoche?: number }; planStart?: string }>(speicherFuer('sport', p))) ?? {};
    const k = await karteFuer('sport_ziel', BEISPIEL.sport_ziel);
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await sport('person-a')).ziele).toEqual([expect.objectContaining({ art: 'lauf', titel: '10 km unter 55 Minuten', zielzeitSek: 3299 })]);
    expect((await sport('person-b')).ziele ?? []).toHaveLength(0);

    const e = await karteFuer('sport_einstieg', { art: 'lauf', tageProWoche: 3, lauf10k: '58:00' });
    expect(await ja(e)).toMatchObject({ ok: true });
    const s = await sport('person-a');
    expect(s.einstieg?.fertig).toBe(true);
    expect(s.ausgang?.tageProWoche).toBe(3);
    expect(s.planStart).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.stringify(await vorbereiten('sport_einstieg', { art: 'kraft', tageProWoche: 4 }))).toMatch(/schon abgeschlossen/);
    expect(await offene()).toHaveLength(0);
  });
});
