// ─── Vision Control · Modus Privat komplett (18.12., Paket A7) ───────────────────────────────────────────────────────────────────────────
// Lesen (Routinen, Einkauf/Essensplan, Familie), tun (Training, Mahlzeit, Familien-Eintrag — über die offiziellen Routen), führen (Tages-Check-in,
// Wochen-Rückblick Privat). Wächter: nichts davon im Modus/in der Sicht Business; keine Namen in gespeicherten Abläufen; „nur ich“ der anderen
// Person nie; Gesundheit nur mit Einwilligung; nach fremdem Text nur Karte. Eigener Datenordner, erfundene Personen, kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import { teamWieKonten } from './fixtures/team-konten';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs'); const os = await import('node:os'); const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-privat-a7-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_VAULT_DIR: p.join(o, 'vault'), MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-privat-a7', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  delete process.env.MAKE_OS_KI_ANBIETER_TOR;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
const hops = vi.hoisted(() => [] as { pfad: string; methode: string; body: Record<string, unknown>; person: string }[]);
vi.mock('@/lib/manni/innen', async importOriginal => {
  const echt = await importOriginal<typeof import('@/lib/manni/innen')>();
  return { ...echt, innen: async (pfad: never, methode: never, body: unknown, person: string, params?: never) => { hops.push({ pfad, methode, body: body as Record<string, unknown>, person }); return echt.innen(pfad, methode, body, person, params); } };
});
teamWieKonten('anna', 'bernd');

import { meldungVon } from '@/lib/werkzeuge/vertrag';
import { PRIVAT_A7_WERKZEUGE_NAMEN } from '@/lib/manni/privat-werkzeuge';
import { ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import { TAGES_CHECK_IN_ART } from '@/lib/ablauf/arten/tages-check-in';
import { WOCHEN_RUECKBLICK_PRIVAT_ART } from '@/lib/ablauf/arten/wochen-rueckblick-privat';
import { stapelLeeren, stapelRoh } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let raum: typeof import('@/lib/manni/raum');
let W: typeof import('@/lib/manni/werkzeuge');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const lauf = (name: string, input: Record<string, unknown>, person: string | undefined, sicht: 'privat' | 'business' = 'privat') =>
  W.WERKZEUGE[name].lauf(input, 'http://test', person, { sicht } as never);

const routine = (id: string, owner: string, x: Record<string, unknown> = {}) => ({ id, label: `MARKE-ROUTINE-${id}`, wann: 'morgen', kategorie: 'leben', dauerMin: 10, aktiv: true, space: 'privat', owner, ...x });

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  raum = await import('@/lib/manni/raum');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'carla', 'mitglied', { finanzRecht: 'business' })], einladungen: [] });
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['anna', 'bernd']) await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  await e.gesundheitErklaeren('anna', 'ki', true, e.GESUNDHEIT_FASSUNG); // nur Anna gibt ihre Gesundheit an die KI
  await db.saveJson('routinen', { routinen: [routine('r1', 'anna'), routine('r2', 'beide'), routine('r3', 'bernd'), routine('rb', 'anna', { space: 'business' })] });
  const { familieName, startBestand } = await import('@/lib/familie/speicher');
  const basis = { am: '2026-12-01T10:00:00.000Z' };
  await db.saveJson(familieName('haus'), {
    ...startBestand('2026-12-01T10:00:00.000Z'),
    vereinbarungen: [
      { id: 'v-gemeinsam', von: 'anna', ...basis, text: 'Gemeinsame Vereinbarung', wer: 'beide', faellig: null, status: 'offen' },
      { id: 'v-geheim', von: 'bernd', ...basis, text: 'MARKE-NUR-ICH-BERND', wer: 'bernd', faellig: null, status: 'offen', sichtbarkeit: 'nur-ich' },
    ],
  });
  await db.saveJson('ernaehrung', { grundsaetze: '', plan: {}, planGerichte: {}, einkauf: [{ id: 'e1', text: 'Haferflocken', erledigt: false }], profile: [{ person: 'anna', name: 'anna', bedarf: 'MARKE-PROFIL', unvertraeglich: [], nie: [], gern: [], ziel: '', konto: true, stand: 'x' }], lebensmittel: [], vorrat: [], gerichte: [{ id: 'g-suppe', name: 'Linsensuppe', zutaten: [], zubereitung: [], dauerMin: 30, portionen: 2, fuer: [], tags: [], quelle: 'hand', angelegt: 'x', favorit: true, notiz: '', bild: '' }] });
  W = await import('@/lib/manni/werkzeuge');
  kern = await import('@/lib/ablauf/server');
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  rmSync(ordner, { recursive: true, force: true });
});

describe('Wächter: nichts davon im Modus Business', () => {
  it('jedes neue Werkzeug hat einen Vertrag im Bereich Privat — die Sicht Business bekommt es nie', async () => {
    const { vertragVon } = await import('@/lib/werkzeuge/register');
    const { vertragPasstZurSicht } = await import('@/lib/werkzeuge/vertrag');
    for (const n of PRIVAT_A7_WERKZEUGE_NAMEN) {
      const v = vertragVon(n);
      expect(v, n).not.toBeNull();
      expect(v!.bereich, n).toBe('privat');
      expect(vertragPasstZurSicht(v!, 'business'), n).toBe(false);
      expect(vertragPasstZurSicht(v!, 'privat'), n).toBe(true);
    }
  });

  it('die Werkzeug-Wahl bietet sie im Modus Business nie an, im Modus Privat schon', async () => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const verfuegbar = new Set(Object.keys(W.WERKZEUGE));
    const text = 'Was steht auf der Einkaufsliste, welche Routine ist offen, trag mein Training ein und was ist mit der Vereinbarung mit meinem Partner?';
    const b = manniWerkzeugWahl({ text, verfuegbar, modus: 'business' } as never).namen;
    for (const n of PRIVAT_A7_WERKZEUGE_NAMEN) expect(b, n).not.toContain(n);
    // Im Modus Privat je Thema (höchstens 20 Werkzeuge je Zug — viele Themen auf einmal teilen sich den Platz reihum).
    const p = (t: string) => manniWerkzeugWahl({ text: t, verfuegbar, modus: 'privat' } as never).namen;
    expect(p('Welche Routine ist heute noch offen?')).toContain('routinen_lage');
    expect(p('Trag mein Training ein: 40 Minuten laufen')).toContain('training_eintragen');
    expect(p('Was steht auf der Einkaufsliste?')).toEqual(expect.arrayContaining(['einkauf_lage', 'essen_planen']));
    expect(p('Was ist mit der Vereinbarung mit meinem Partner?')).toEqual(expect.arrayContaining(['familie_lage', 'familie_eintrag']));
    expect(p('Lass uns den Check-in machen')).toContain('ablauf_starten');
  });

  it('jedes Werkzeug lehnt die Sicht Business auch selbst ab — ohne zu lesen oder zu schreiben', async () => {
    hops.length = 0;
    for (const n of PRIVAT_A7_WERKZEUGE_NAMEN) {
      const r = await lauf(n, { art: 'vereinbarung', text: 'x', sport: 'x', dauerMin: 10, tag: 'mo', mahlzeit: 'abend', wert: 'x' }, 'anna', 'business');
      expect(meldungVon(r), n).toMatch(/Privat|Business/);
      expect((r as unknown as { ok: boolean }).ok, n).toBe(false);
    }
    expect(hops).toEqual([]);
  });

  it('die Privat-Abläufe starten nie in Business (403) und nie für ein Konto „nur Business“', async () => {
    for (const art of [TAGES_CHECK_IN_ART, WOCHEN_RUECKBLICK_PRIVAT_ART]) {
      const r = await kern.ablaufStarten('anna', 'business', art, {});
      expect(r.ok).toBe(false);
      expect((r as { status: number }).status).toBe(403);
      const c = await kern.ablaufStarten('carla', 'privat', art, {});
      expect(c.ok).toBe(false);
    }
  });
});

describe('lesen', () => {
  it('routinen_lage: nur eigene + gemeinsame Privat-Routinen von heute, mit Kennung; ohne Einwilligung (b) nichts', async () => {
    const t = meldungVon(await lauf('routinen_lage', {}, 'anna'));
    expect(t).toContain('(r1)');
    expect(t).toContain('(r2)');
    expect(t).not.toContain('r3');
    expect(t).not.toContain('(rb)');
    expect(meldungVon(await lauf('routinen_lage', {}, 'bernd'))).toMatch(/Einwilligung/);
    expect(meldungVon(await lauf('routinen_lage', {}, undefined))).toMatch(/^Nicht ausgeführt/);
  });

  it('einkauf_lage: Liste, Plan und Gerichte mit Kennung — nie Profile', async () => {
    const t = meldungVon(await lauf('einkauf_lage', {}, 'anna'));
    expect(t).toContain('Haferflocken');
    expect(t).toContain('g-suppe');
    expect(t).not.toContain('MARKE-PROFIL');
  });

  it('familie_lage: „nur ich“ der anderen Person erscheint nie, Personen ohne Namen', async () => {
    const a = meldungVon(await lauf('familie_lage', {}, 'anna'));
    expect(a).toContain('v-gemeinsam');
    expect(a).not.toContain('MARKE-NUR-ICH-BERND');
    expect(a).not.toContain('v-geheim');
    expect(a).not.toMatch(/bernd/i);
    const b = meldungVon(await lauf('familie_lage', {}, 'bernd'));
    expect(b).toContain('MARKE-NUR-ICH-BERND');
  });
});

describe('tun — über die offiziellen Routen', () => {
  it('training_eintragen: PUT /api/sport im Namen der Person; Grenzen ohne Kürzen; ohne (b) nichts', async () => {
    hops.length = 0;
    const r = await lauf('training_eintragen', { sport: 'Laufen', dauerMin: 40, art: 'lauf', distanzKm: 7.5 }, 'anna');
    expect(meldungVon(r)).toMatch(/Training eingetragen/);
    expect(hops.map(h => [h.pfad, h.methode, h.person])).toEqual([['/api/sport', 'PUT', 'anna']]);
    const stand = await db.loadJson<{ trainings?: { sport: string; dauerMin: number }[] }>(raum.speicherFuer('sport', 'anna'));
    expect(JSON.stringify(stand)).toContain('Laufen');
    expect(meldungVon(await lauf('training_eintragen', { sport: 'Laufen', dauerMin: 40, art: 'lauf', notiz: 'x'.repeat(601) }, 'anna'))).toMatch(/höchstens 600/);
    expect(meldungVon(await lauf('training_eintragen', { sport: 'Laufen', dauerMin: 40, art: 'lauf' }, 'bernd'))).toMatch(/Einwilligung/);
  });

  it('essen_planen: PATCH /api/state/ernaehrung (Feld plan), mit Gericht', async () => {
    const r = await lauf('essen_planen', { tag: 'mi', mahlzeit: 'abend', gericht: 'g-suppe' }, 'anna');
    expect(meldungVon(r)).toMatch(/Essensplan/);
    const f = await db.loadJson<{ plan: Record<string, Record<string, string>>; planGerichte: Record<string, Record<string, string>> }>('ernaehrung');
    expect(f!.plan.mi.abend).toBe('Linsensuppe');
    expect(f!.planGerichte.mi.abend).toBe('g-suppe');
    expect(meldungVon(await lauf('essen_planen', { tag: 'mi', mahlzeit: 'abend', gericht: 'g-gibtsnicht' }, 'anna'))).toMatch(/gibt es nicht/);
  });

  it('familie_eintrag: Vereinbarung anlegen und erledigen; fremde „nur ich“ nicht erreichbar', async () => {
    const r = await lauf('familie_eintrag', { art: 'vereinbarung', text: 'Sonntags gemeinsam kochen', wer: 'beide' }, 'anna');
    expect(meldungVon(r)).toMatch(/Vereinbarung angelegt/);
    const { familieName } = await import('@/lib/familie/speicher');
    const f = await db.loadJson<{ vereinbarungen: { id: string; text: string; status: string }[] }>(familieName('haus'));
    const neu = f!.vereinbarungen.find(v => v.text === 'Sonntags gemeinsam kochen')!;
    expect(neu).toBeTruthy();
    expect(meldungVon(await lauf('familie_eintrag', { art: 'vereinbarung_erledigt', id: neu.id }, 'anna'))).toMatch(/erledigt/);
    expect(meldungVon(await lauf('familie_eintrag', { art: 'vereinbarung_erledigt', id: 'v-geheim' }, 'anna'))).toMatch(/gibt es für dich nicht/);
    const g = await db.loadJson<{ vereinbarungen: { id: string; status: string }[] }>(familieName('haus'));
    expect(g!.vereinbarungen.find(v => v.id === 'v-geheim')!.status).toBe('offen');
    expect(meldungVon(await lauf('familie_eintrag', { art: 'date_idee', titel: 'x'.repeat(301) }, 'anna'))).toMatch(/höchstens 300/);
  });
});

describe('führen — Tages-Check-in und Wochen-Rückblick', () => {
  const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'privat')))?.ablaeufe ?? [];

  it('Tages-Check-in: Routinen abhaken, Befinden, Dankbar — Abschluss ins eigene Journal; gespeichert ohne Namen', async () => {
    const s = await kern.ablaufStarten('anna', 'privat', TAGES_CHECK_IN_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const id = s.ablauf.id;
    expect(s.ablauf.schritte.map(x => x.id)).toEqual(['r-r1', 'r-r2', 'befinden', 'dankbar', 'abschluss']);
    // Anzeige mit Namen, gespeichert nur Kennungen.
    expect(s.ablauf.schritte[0].titel).toBe('MARKE-ROUTINE-r1');
    expect(JSON.stringify(await roh())).not.toContain('MARKE-ROUTINE');
    const z1 = await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'erledigt' }, { anzeige: false });
    expect(z1.ok).toBe(true);
    expect(JSON.stringify(z1)).not.toContain('MARKE-ROUTINE');
    const log = await db.loadJson<Record<string, string[]>>(raum.speicherFuer('health-log', 'anna'));
    expect(log![HEUTE]).toContain('r1');
    await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ueberspringen' });
    expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ergebnis' })).ok).toBe(false); // ohne Angaben
    expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ergebnis', stimmung: 4, energie: 3 })).ok).toBe(true);
    expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ergebnis', notiz: 'Ruhiger Abend' })).ok).toBe(true);
    const ende = await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'abschliessen' });
    expect(ende.ok).toBe(true);
    const j = await db.loadJson<Record<string, { mood?: number; energy?: number; dankbar?: string }>>(raum.speicherFuer('journal', 'anna'));
    expect(j![HEUTE]).toMatchObject({ mood: 4, energy: 3, dankbar: 'Ruhiger Abend' });
  });

  it('Tages-Check-in: ohne Einwilligung (b) kein Start; nach fremdem Text nur Karte', async () => {
    expect((await kern.ablaufStarten('bernd', 'privat', TAGES_CHECK_IN_ART, {})).ok).toBe(false);
    await stapelLeeren();
    await db.saveJson(raum.speicherFuer('health-log', 'anna'), {});
    const s = await kern.ablaufStarten('anna', 'privat', TAGES_CHECK_IN_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const z = await kern.ablaufSchritt('anna', 'privat', s.ablauf.id, { aktion: 'erledigt' }, { fremdGelesen: true });
    expect(z.ok && z.vorschlagId).toBeTruthy();
    expect((await db.loadJson<Record<string, string[]>>(raum.speicherFuer('health-log', 'anna')))?.[HEUTE] ?? []).not.toContain('r1');
    expect((await stapelRoh()).vorschlaege.some(v => v.werkzeug === 'ablauf_weiter' && v.bereich === 'privat')).toBe(true);
    await kern.ablaufAbbrechen('anna', 'privat', s.ablauf.id);
  });

  it('Wochen-Rückblick: „gut“ ins Journal, Vorsatz als private Aufgabe „nur ich“', async () => {
    const s = await kern.ablaufStarten('anna', 'privat', WOCHEN_RUECKBLICK_PRIVAT_ART, {});
    if (!s.ok) throw new Error(s.fehler);
    const id = s.ablauf.id;
    const ids = s.ablauf.schritte.map(x => x.id);
    expect(ids).toEqual(['routinen', 'familie', 'finanzen', 'gut', 'vorsatz', 'abschluss']);
    for (const _ of ['routinen', 'familie', 'finanzen']) expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'erledigt' })).ok).toBe(true);
    expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ergebnis', notiz: 'Viel draußen gewesen' })).ok).toBe(true);
    expect((await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'ergebnis', notiz: 'Früher schlafen gehen' })).ok).toBe(true);
    hops.length = 0;
    const ende = await kern.ablaufSchritt('anna', 'privat', id, { aktion: 'abschliessen' });
    if (!ende.ok) throw new Error(ende.fehler);
    expect(hops.map(h => h.pfad)).toEqual(['/api/tasks/create', '/api/state/journal']);
    expect(hops[0].body).toMatchObject({ space: 'privat', sichtbarkeit: 'nur-ich', owner: 'anna' });
    const j = await db.loadJson<Record<string, { gut?: string }>>(raum.speicherFuer('journal', 'anna'));
    expect(j![HEUTE].gut).toBe('Viel draußen gewesen');
  });

  it('Wochen-Rückblick: ohne Zugang zu den Privat-Finanzen gibt es den Finanz-Schritt nicht', async () => {
    const { wrSchritte } = await import('@/lib/ablauf/arten/wochen-rueckblick-privat');
    const ohne = wrSchritte({ haken: null, routinen: null, vereinbarungen: 0, datesWar: 0, datesKommt: 0, finanzen: false }).map(s => s.id);
    expect(ohne).not.toContain('finanzen');
  });
});
