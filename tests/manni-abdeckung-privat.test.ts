// ─── Manni bedient den Privat-Bereich (19.12., MANNI_ABDECKUNG.md › Paket P6) ────────────────────────────────────────────────
// Erfundene Konten (`@example.invalid`), eigener Datenordner, kein Netz. Geprüft je Fähigkeit des Katalogs lib/manni/aktionen/privat.ts:
//   · geht NUR im Modus Privat — im Modus Business und ohne Sicht abgelehnt, keine Karte; Business-Aktionen im Modus Privat weiter abgelehnt;
//   · Karte statt Direktwirkung: vorbereiten schreibt nichts, erst das Ja schreibt über die Route der Oberfläche; die Karte liegt im Privat-Fach;
//   · Art. 9: Gesundheits-Aktionen nur mit der EIGENEN Einwilligung „An die KI geben“; geschrieben nur für die Person selbst, nie über den Dienstweg;
//   · Konto „nur Business“ und fremder Haushalt → abgelehnt; die andere Person gibt nicht frei;
//   · Stand-Konflikt: geändert zwischen Vorbereiten und Ja → 409, nichts geschrieben; Grenzen → Fehlersatz, nie gekürzt;
//   · Felder „setzt das System“ kommen nie vom Modell (Empfänger der Wertschätzung, Inhaber der Routine, Kategorie-Stammdaten).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { rmSync, readFileSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-privat-p6-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-privat-p6', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

import { AKTION, AKTIONEN, aktionPruefen } from '@/lib/manni/aktionen';
import { AKTIONEN_PRIVAT, ERHOLUNG_ARTEN_IDS, KOERPER_LISTEN_IDS, PRIVAT_GESUNDHEIT } from '@/lib/manni/aktionen/privat';
import { AKTION_NUR_BUSINESS, AKTION_NUR_PRIVAT, AKTION_ROUTEN, AKTION_WERKZEUGE, AKTION_WERKZEUG, MANNI_STAPEL_ART } from '@/lib/manni/aktion-werkzeug';
import { PRIVAT_KEIN_ZUGANG, PRIVAT_OHNE_EINWILLIGUNG } from '@/lib/manni/privat-aufloesen';
import { PRIVAT_A7_WERKZEUGE } from '@/lib/manni/privat-werkzeuge';
import { kontenSaeen, HAUS } from './fixtures/agenten-kern';

type Vorschlag = import('@/lib/manni/stapel').Vorschlag;
type Kontext = Parameters<typeof AKTION_WERKZEUGE[typeof AKTION_WERKZEUG]['lauf']>[3];
const PRIVAT = { sicht: 'privat' } as Kontext, BUSINESS = { sicht: 'business' } as Kontext;

let db: typeof import('@/lib/store/local-db');
let HEUTE = '';

const vorbereiten = (aktion: string, felder: Record<string, unknown>, person = 'person-a', kontext: Kontext = PRIVAT) =>
  AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion, felder }, 'http://test', person, kontext);
const karten = async () => ((await stapelRoh<{ vorschlaege: Vorschlag[] }>())?.vorschlaege ?? []).filter(v => v.bezug?.art === 'manni');
const offene = async () => (await karten()).filter(v => v.status === 'offen');
/** Vorbereiten und die EINE neue Karte zurückgeben (vorher darf keine offen sein). */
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
const lese = async <T,>(name: string) => (await db.loadJson<T>(name)) as T;

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const e = await import('@/lib/datenschutz/gesundheit-einwilligung');
  for (const p of ['person-a', 'person-b']) await e.gesundheitErklaeren(p, 'verarbeiten', true, e.GESUNDHEIT_FASSUNG);
  await e.gesundheitErklaeren('person-a', 'ki', true, e.GESUNDHEIT_FASSUNG); // nur person-a gibt ihre Gesundheit an die KI
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Katalog Privat', () => {
  it('alle Privat-Aktionen: Bereich privat, intern, Route freigeschaltet, nichts Persönliches', () => {
    expect(AKTIONEN_PRIVAT.length).toBeGreaterThanOrEqual(24);
    for (const a of AKTIONEN_PRIVAT) {
      expect(a.bereich, a.id).toBe('privat');
      // 24.12. (Ausbau mt): die Prüfliste nimmt Posten aus dem Firmen-Speicher — strenger als intern (`loeschen`, nur Klick).
      expect(a.wirkung, a.id).toBe(a.id === 'haushalt_pruefliste' ? 'loeschen' : 'intern');
      expect(AKTION.get(a.id), a.id).toBe(a);
      expect(AKTION_ROUTEN[a.route], `${a.id}: Route`).toBeTypeOf('function');
    }
    // Außerhalb der Teil-Liste trägt keine Aktion den Bereich privat — außer den sechs Privat-Punkten aus Runde 2 · D (lib/manni/aktionen/dateien.ts,
    // Wächter tests/manni-abdeckung2-dateien.test.ts): eigene Meilensteine, eigene Business-freie Zeiten, Trainings-Block, Rücklage, Schwelle.
    // 24.12. (Ausbau Kalender & Planung, lib/manni/aktionen/planung.ts): ritual_gehalten — Ritual-Log der eigenen Person (tests/manni-ausbau-kal.test.ts).
    const RUNDE2_D = ['arbeitsrahmen_setzen', 'eigener_meilenstein_aendern', 'eigener_meilenstein_anlegen', 'privat_schwelle', 'ritual_gehalten', 'ruecklage_setzen', 'sport_block'];
    expect(AKTIONEN.filter(a => a.bereich === 'privat' && !AKTIONEN_PRIVAT.includes(a)).map(a => a.id).sort()).toEqual(RUNDE2_D);
    // `sport_block` (Runde 2 · D) zählt als Gesundheit (Einwilligung „An die KI geben“), schreibt aber über /api/sport/kalender ohne Bestands-Stand.
    // `reha_rezept_aufgabe` (24.12., Reha betreuen) zählt als Gesundheit (Einwilligung (b)), legt aber nur eine private Aufgabe „nur ich“ mit festem Titel über /api/tasks/create an.
    expect(AKTION.get('reha_rezept_aufgabe')).toMatchObject({ route: '/api/tasks/create', methode: 'POST' });
    // 25.12. (Karten zum Einrichten): Ernährungsprofil und Sport schreiben über ihre eigenen Routen (ohne Bestands-Stand → Fingerabdruck, tests/manni-gesundheit-karten.test.ts).
    const EIGENE_ROUTE = new Set(['sport_block', 'reha_rezept_aufgabe', 'ernaehrung_profil', 'sport_ziel', 'sport_einstieg']);
    for (const id of [...PRIVAT_GESUNDHEIT].filter(x => !EIGENE_ROUTE.has(x))) { expect(AKTION.get(id)?.route, id).toMatch(/^\/api\/gesundheit\//); expect(AKTION.get(id)?.standDokument, id).toEqual({ pfad: 'stand' }); }
    const roh = readFileSync('lib/manni/aktionen/privat.ts', 'utf8') + readFileSync('lib/manni/privat-aufloesen.ts', 'utf8');
    expect(roh).not.toMatch(/kevin|malin|kemaris|make innovation|@makeinnovation|psoria|bandscheibe/i);
  });

  it('Gleichlauf mit den Regeln der Bereiche (Erholungs-Arten, Körper-Listen)', async () => {
    const { ERHOLUNG_ARTEN } = await import('@/lib/gesundheit/erholung');
    const { KOERPER_LISTEN } = await import('@/lib/gesundheit/koerper');
    expect([...ERHOLUNG_ARTEN_IDS].sort()).toEqual([...ERHOLUNG_ARTEN].sort());
    for (const l of KOERPER_LISTEN_IDS) expect(KOERPER_LISTEN).toContain(l);
  });

  it('Gesundheits-Routen stehen NICHT im Dienstweg (lib/manni/innen.ts) — nur die Person selbst per Sitzung', () => {
    const innen = readFileSync('lib/manni/innen.ts', 'utf8');
    expect(innen).not.toMatch(/api\/gesundheit\/(erholung|koerper|alltag)/);
    expect(innen).not.toMatch(/api\/haushalt/);
  });

  it('Grenzen als Fehlersatz, nie gekürzt', () => {
    expect(aktionPruefen('erholung_fokus', { text: 'x'.repeat(301) }).ok).toBe(false);
    expect(aktionPruefen('erholung_einheit', { tag: '2026-12-19', minuten: 601 })).toMatchObject({ ok: false });
    expect(aktionPruefen('erholung_ziel', { titel: 'Z', zeitraum: 'woche' })).toMatchObject({ ok: false, fehler: expect.stringContaining('einheiten') });
    expect(aktionPruefen('koerper_eintrag', { liste: 'routinenHinweise', name: 'x' }).ok).toBe(false);
    expect(aktionPruefen('koerper_eintrag', { liste: 'zusammenhaenge', name: 'x' })).toMatchObject({ ok: false });
    expect(aktionPruefen('alltag_einstellen', {})).toMatchObject({ ok: false });
    expect(aktionPruefen('alltag_einstellen', { aufstehen: '7 Uhr' })).toMatchObject({ ok: false });
    expect(aktionPruefen('rezept_anlegen', { name: 'G', zutaten: Array.from({ length: 41 }, (_, i) => `Zutat ${i}`).join('\n') })).toMatchObject({ ok: false, fehler: expect.stringContaining('40') });
    expect(aktionPruefen('rezept_anlegen', { name: 'G', zubereitung: 'x'.repeat(401) })).toMatchObject({ ok: false });
    expect(aktionPruefen('familienrunde_festhalten', { datum: '2026-12-19' })).toMatchObject({ ok: false });
    expect(aktionPruefen('zielkarte_fortschritt', { id: 'zk-1', fortschritt: 101 })).toMatchObject({ ok: false });
    expect(aktionPruefen('sparziel_anlegen', { titel: 'S', zielBetrag: 0 })).toMatchObject({ ok: false });
    expect(aktionPruefen('haushalt_budget', { kategorie: 'K', betrag: -1 })).toMatchObject({ ok: false });
    expect(aktionPruefen('mensch_anlegen', { name: 'N', geburtstag: 'im Mai' })).toMatchObject({ ok: false });
  });
});

describe('Sicht serverseitig: Privat nur im Modus Privat, Business nie im Modus Privat', () => {
  it('JEDE Privat-Aktion: im Modus Business und ohne Sicht abgelehnt — keine Karte', async () => {
    const beispiel: Record<string, Record<string, unknown>> = { familie_thema: { titel: 'T' }, erholung_fokus: { text: 'F' }, sparziel_anlegen: { titel: 'S', zielBetrag: 100 } };
    for (const a of AKTIONEN_PRIVAT) {
      const felder = beispiel[a.id];
      if (!felder) continue;
      for (const k of [BUSINESS, undefined, {} as Kontext]) expect(JSON.stringify(await AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: a.id, felder }, 'http://test', 'person-a', k)), a.id).toContain(AKTION_NUR_PRIVAT.slice(0, 40));
    }
    // Die Regel hängt am Bereich, nicht an der einzelnen Aktion: der Quelltext lehnt `bereich: 'privat'` in jeder anderen Sicht ab.
    expect(readFileSync('lib/manni/aktion-werkzeug.ts', 'utf8')).toContain("if (p.def.bereich === 'privat' && kontext?.sicht !== 'privat') return fehlschlag('rechte', AKTION_NUR_PRIVAT);");
    expect(await offene()).toHaveLength(0);
  });

  it('Business-Aktionen bleiben im Modus Privat abgelehnt', async () => {
    expect(JSON.stringify(await vorbereiten('deal_stufe', { id: 'd-1', stufe: 'gewonnen' }))).toContain(AKTION_NUR_BUSINESS.slice(0, 30));
    expect(await offene()).toHaveLength(0);
  });

  it('Konto „nur Business“, fremder Haushalt, ohne Person: keine Karte', async () => {
    expect(JSON.stringify(await vorbereiten('familie_thema', { titel: 'T' }, 'team-c'))).toContain(PRIVAT_KEIN_ZUGANG.slice(0, 30));
    expect(JSON.stringify(await vorbereiten('familie_thema', { titel: 'T' }, 'gast'))).toMatch(/Haushalt/);
    expect(JSON.stringify(await AKTION_WERKZEUGE[AKTION_WERKZEUG].lauf({ aktion: 'familie_thema', felder: { titel: 'T' } }, 'http://test', undefined, PRIVAT))).toMatch(/Keine Person/);
    expect(await offene()).toHaveLength(0);
  });
});

describe('Gesundheit (Art. 9): Erholung, Körper-Profil, Alltag', () => {
  it('ohne eigene Einwilligung „An die KI geben“: keine Karte (auch keine Gesundheits-Routine)', async () => {
    for (const [a, f] of [['erholung_fokus', { text: 'F' }], ['koerper_leitsatz', { leitsatz: 'L' }], ['alltag_einstellen', { essen: false }], ['routine_privat_anlegen', { label: 'R', wann: 'morgen', kategorie: 'gesundheit' }]] as const)
      expect(JSON.stringify(await vorbereiten(a, f, 'person-b')), a).toContain(PRIVAT_OHNE_EINWILLIGUNG.slice(0, 40));
    expect(await offene()).toHaveLength(0);
  });

  it('Erholung: Programm → Karte → Ja schreibt in den EIGENEN Bestand; Einheit zum Programm; Karte im Privat-Fach ohne Dienstweg', async () => {
    const { erholungLaden } = await import('@/lib/gesundheit/erholung-server');
    const k = await karteFuer('erholung_programm', { name: 'Abendrunde', proWoche: 3 });
    expect((await erholungLaden('person-a')).erholung, 'vorbereiten schreibt nichts').toBeNull();
    expect(k.bereich).toBe('privat');
    expect(k.eingabe.stand).toBe('leer');
    // Die andere Person gibt nicht frei; über den Dienstweg (kein Ja aus der Sitzung) schreibt die Gesundheits-Route nichts.
    expect(await ja(k, 'person-b')).toMatchObject({ ok: false, status: 403 });
    expect(await ja(k, 'person-a', false)).toMatchObject({ ok: false });
    expect((await erholungLaden('person-a')).erholung).toBeNull();
    expect(await ja(k)).toMatchObject({ ok: true });
    const nach = (await erholungLaden('person-a')).erholung!;
    expect(nach.programme).toHaveLength(1);
    expect((await erholungLaden('person-b')).erholung, 'nie im Bestand der anderen Person').toBeNull();

    // Unbekanntes Programm → keine Karte.
    expect(JSON.stringify(await vorbereiten('erholung_einheit', { tag: HEUTE, programm: 'ep-gibt-es-nicht' }))).toMatch(/Programm gibt es nicht/);
    const e = await karteFuer('erholung_einheit', { tag: HEUTE, minuten: 15, programm: nach.programme[0].id });
    expect(await ja(e)).toMatchObject({ ok: true });
    expect((await erholungLaden('person-a')).erholung!.einheiten).toHaveLength(1);
  });

  it('Stand-Konflikt: Bestand geändert zwischen Vorbereiten und Ja → 409, nichts geschrieben', async () => {
    const { erholungLaden, erholungAendern } = await import('@/lib/gesundheit/erholung-server');
    const k = await karteFuer('erholung_fokus', { text: 'Ruhig bleiben' });
    const vor = await erholungLaden('person-a');
    expect((await erholungAendern('person-a', vor.stand, [{ op: 'fokus', text: 'Inzwischen von Hand' }])).ok).toBe(true);
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    expect((await erholungLaden('person-a')).erholung!.fokus).toBe('Inzwischen von Hand');
    await ablehnen(k);
  });

  it('Körper-Profil und Alltag: Karte ohne Gesundheitsangabe im Text, Ja schreibt über die Route', async () => {
    const { koerperLaden } = await import('@/lib/gesundheit/koerper-server');
    const k = await karteFuer('koerper_eintrag', { liste: 'beschwerden', name: 'MARKE-BESCHWERDE', ton: 'achtung' });
    expect(`${k.titel} ${k.nachher}`).not.toContain('MARKE-BESCHWERDE');
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await koerperLaden('person-a')).koerper!.beschwerden.map(b => b.name)).toEqual(['MARKE-BESCHWERDE']);

    const { alltagLaden } = await import('@/lib/gesundheit/alltag-server');
    const a = await karteFuer('alltag_einstellen', { aufstehen: '06:30', schlafziel: 8, essen: false });
    expect(await ja(a)).toMatchObject({ ok: true });
    const alltag = (await alltagLaden('person-a')).alltag;
    expect(alltag.schlaf).toMatchObject({ aufstehen: '06:30', schlafziel: 8 });
    expect(alltag.essen.orientierung).toBe(false);
  });

  it('eigene Routine: Inhaber ist die Person der Sitzung — nie eine Angabe des Modells', async () => {
    const k = await karteFuer('routine_privat_anlegen', { label: 'Abendspaziergang', wann: 'abend', kategorie: 'leben', owner: 'person-b' });
    expect((k.eingabe.felder as Record<string, unknown>).owner).toBe('person-a');
    expect(await ja(k)).toMatchObject({ ok: true });
    const r = (await lese<{ routinen: { label: string; owner?: string; space?: string }[] }>('routinen')).routinen.find(x => x.label === 'Abendspaziergang');
    expect(r).toMatchObject({ owner: 'person-a' });
    expect(r?.space ?? 'privat').toBe('privat');
  });
});

describe('Ernährung & Einkauf', () => {
  it('Rezept anlegen und Einkaufsposten abhaken — nur als Karte', async () => {
    const k = await karteFuer('rezept_anlegen', { name: 'Linsensuppe', zutaten: 'Linsen – 250 g\nMöhren – 2', zubereitung: '1. Kochen\n2. Würzen', dauerMin: 30 });
    expect(JSON.stringify(await db.loadJson('ernaehrung') ?? {})).not.toContain('Linsensuppe');
    expect(await ja(k)).toMatchObject({ ok: true });
    const g = (await lese<{ gerichte: { name: string; zutaten: { name: string; menge: string }[]; zubereitung: string[]; quelle: string }[] }>('ernaehrung')).gerichte.find(x => x.name === 'Linsensuppe')!;
    expect(g.zutaten).toEqual([{ name: 'Linsen', menge: '250 g' }, { name: 'Möhren', menge: '2' }]);
    expect(g.zubereitung).toEqual(['Kochen', 'Würzen']);
    expect(g.quelle).toBe('hand');

    await db.updateJson<Record<string, unknown>>('ernaehrung', cur => ({ ...(cur ?? {}), einkauf: [{ id: 'e-1', text: 'Hafermilch', erledigt: false, von: 'person-b', am: '2026-12-18T10:00:00.000Z' }] }));
    expect(JSON.stringify(await vorbereiten('einkauf_abhaken', { id: 'e-gibt-es-nicht' }))).toMatch(/Posten gibt es nicht/);
    const e = await karteFuer('einkauf_abhaken', { id: 'e-1', postenText: 'vom Modell' });
    expect(e.nachher).toContain('Hafermilch');
    expect(e.nachher).not.toContain('vom Modell');
    expect((await lese<{ einkauf: { id: string; erledigt: boolean }[] }>('ernaehrung')).einkauf[0].erledigt).toBe(false);
    expect(await ja(e)).toMatchObject({ ok: true });
    const liste = (await lese<{ einkauf: { id: string; text: string; erledigt: boolean }[] }>('ernaehrung')).einkauf;
    expect(liste).toHaveLength(1);
    expect(liste[0]).toMatchObject({ id: 'e-1', text: 'Hafermilch', erledigt: true });
  });

  it('einkauf_lage nennt die Kennung der Posten', async () => {
    await db.updateJson<Record<string, unknown>>('ernaehrung', cur => ({ ...(cur ?? {}), einkauf: [{ id: 'e-2', text: 'Brot', erledigt: false, von: 'person-a', am: '2026-12-18T10:00:00.000Z' }] }));
    expect(JSON.stringify(await PRIVAT_A7_WERKZEUGE.einkauf_lage.lauf({}, 'http://test', 'person-a', PRIVAT as never))).toContain('[e-2]');
  });
});

describe('Familie, Menschen, Zielkarten, Familienrunde', () => {
  const familie = async () => { const { familieName } = await import('@/lib/familie/speicher'); return lese<import('@/lib/familie/typen').Familie>(familieName(HAUS)); };

  it('Date planen → Karte → Ja; Planer ist die Person; Status mit Stand (Konflikt → 409)', async () => {
    const k = await karteFuer('familie_date', { titel: 'Abend zu zweit', datum: '2027-01-15', planer: 'person-b' });
    expect((await familie())?.dates ?? []).toHaveLength(0);
    expect(await ja(k)).toMatchObject({ ok: true });
    const d = (await familie()).dates[0];
    expect(d).toMatchObject({ titel: 'Abend zu zweit', planer: 'person-a', von: 'person-a', status: 'geplant' });

    const s = await karteFuer('familie_date_status', { id: d.id, status: 'stattgefunden' });
    // Inzwischen in der Oberfläche geändert → der festgehaltene Stand passt nicht mehr.
    const { familieName } = await import('@/lib/familie/speicher');
    await db.updateJson<import('@/lib/familie/typen').Familie>(familieName(HAUS), cur => ({ ...cur!, dates: cur!.dates.map(x => ({ ...x, titel: 'Abend zu zweit, verschoben' })) }));
    expect(await ja(s)).toMatchObject({ ok: false, status: 409 });
    expect((await familie()).dates[0].status).toBe('geplant');
    await ablehnen(s);
    const s2 = await karteFuer('familie_date_status', { id: d.id, status: 'stattgefunden' });
    expect(await ja(s2)).toMatchObject({ ok: true });
    expect((await familie()).dates[0].status).toBe('stattgefunden');
  });

  it('Wertschätzung: Empfänger ist die andere Person des Haushalts — nie aus der Eingabe, nie das Konto „nur Business“', async () => {
    const k = await karteFuer('familie_wertschaetzung', { text: 'Danke fürs Kochen', an: 'gast' });
    expect((k.eingabe.felder as Record<string, unknown>).an).toBe('person-b');
    expect(k.nachher).not.toMatch(/person-b/);
    expect(await ja(k)).toMatchObject({ ok: true });
    expect((await familie()).wertschaetzungen[0]).toMatchObject({ an: 'person-b', von: 'person-a', text: 'Danke fürs Kochen', datum: HEUTE });
  });

  it('Thema „nur ich“ und Wunsch: angelegt mit der Sichtbarkeit der Karte', async () => {
    const t = await karteFuer('familie_thema', { titel: 'Urlaubsplanung', nurIch: true });
    expect(await ja(t)).toMatchObject({ ok: true });
    expect((await familie()).themen[0]).toMatchObject({ titel: 'Urlaubsplanung', sichtbarkeit: 'nur-ich', von: 'person-a', status: 'offen' });
    const w = await karteFuer('familie_wunsch', { text: 'Mehr Zeit draußen', kategorie: 'zeit' });
    expect(await ja(w)).toMatchObject({ ok: true });
    expect((await familie()).wuensche[0]).toMatchObject({ text: 'Mehr Zeit draußen', kategorie: 'zeit', sichtbarkeit: 'paar' });
    // Die andere Person sieht das „nur ich“-Thema in familie_lage nicht.
    const b = JSON.stringify(await PRIVAT_A7_WERKZEUGE.familie_lage.lauf({ teil: 'listen' }, 'http://test', 'person-b', PRIVAT as never));
    expect(b).not.toContain('Urlaubsplanung');
    expect(b).toContain('Mehr Zeit draußen');
  });

  it('Menschen (Kontakte privat): anlegen, lesen, notieren — die alte Notiz bleibt, Konflikt → 409, Grenze → Fehlersatz', async () => {
    const k = await karteFuer('mensch_anlegen', { name: 'Erfundene Tante', rolle: 'sonstig', notiz: 'mag Tee' });
    expect(await ja(k)).toMatchObject({ ok: true });
    const m = (await familie()).menschen[0];
    const lage = JSON.stringify(await PRIVAT_A7_WERKZEUGE.familie_lage.lauf({ teil: 'menschen' }, 'http://test', 'person-a', PRIVAT as never));
    expect(lage).toContain(m.id);
    expect(lage).toContain('Erfundene Tante');
    // Im Modus Business liest das Werkzeug nichts.
    expect(JSON.stringify(await PRIVAT_A7_WERKZEUGE.familie_lage.lauf({ teil: 'menschen' }, 'http://test', 'person-a', BUSINESS as never))).not.toContain('Erfundene Tante');

    expect(JSON.stringify(await vorbereiten('mensch_notiz', { id: 'gibt-es-nicht', notiz: 'x' }))).toMatch(/nicht/);
    expect(JSON.stringify(await vorbereiten('mensch_notiz', { id: m.id, notiz: 'x'.repeat(1000), notizGanz: 'vom Modell' }))).toMatch(/NICHT AUSGEFÜHRT/);
    const [gross] = await offene();
    expect(String((gross.eingabe.felder as Record<string, unknown>).notizGanz)).toMatch(/^mag Tee\n\d{4}-\d{2}-\d{2}: x+$/);
    await ablehnen(gross);

    const n = await karteFuer('mensch_notiz', { id: m.id, notiz: 'hat angerufen', kontaktHeute: true });
    expect(await ja(n)).toMatchObject({ ok: true });
    const nach = (await familie()).menschen[0];
    expect(nach.notiz).toBe(`mag Tee\n${HEUTE}: hat angerufen`);
    expect(nach.letzterKontakt).toBe(HEUTE);
    expect(nach.name).toBe('Erfundene Tante');
  });

  it('Zielkarte anlegen, Fortschritt mit Stand; Familienrunde festhalten', async () => {
    const { ladeZukunft, ladeRunden } = await import('@/lib/familie/zukunft-server');
    const k = await karteFuer('zielkarte_anlegen', { titel: 'Garten anlegen', art: 'gemeinsam' });
    expect((await ladeZukunft(HAUS)).zielkarten).toHaveLength(0);
    expect(await ja(k)).toMatchObject({ ok: true });
    const z = (await ladeZukunft(HAUS)).zielkarten[0];
    expect(z).toMatchObject({ titel: 'Garten anlegen', von: 'person-a', fortschritt: 0 });
    const f = await karteFuer('zielkarte_fortschritt', { id: z.id, fortschritt: 40 });
    expect(typeof f.eingabe.stand).toBe('string');
    expect(await ja(f)).toMatchObject({ ok: true });
    expect((await ladeZukunft(HAUS)).zielkarten[0].fortschritt).toBe(40);
    expect(JSON.stringify(await PRIVAT_A7_WERKZEUGE.familie_lage.lauf({ teil: 'zukunft' }, 'http://test', 'person-a', PRIVAT as never))).toContain(z.id);

    const r = await karteFuer('familienrunde_festhalten', { wer: 'Kind', highlight: 'Schlittenfahren', wunsch: 'Pfannkuchen' });
    expect(await ja(r)).toMatchObject({ ok: true });
    expect((await ladeRunden(HAUS)).runden[0]).toMatchObject({ von: 'person-a', beitraege: [{ wer: 'Kind', highlight: 'Schlittenfahren', wunsch: 'Pfannkuchen' }] });
  });
});

describe('Haushalt: Budget, Sparziele, Fixkosten', () => {
  it('Sparziel anlegen und vermerken (Titel wird nachgeschlagen, Stand aus dem Bestand, Konflikt → 409); ein zweites Ja wirkt nicht doppelt', async () => {
    const { ladeSparziele, sparzieleSchreiben } = await import('@/lib/finanzen/sparziele-server');
    const k = await karteFuer('sparziel_anlegen', { titel: 'Erfundene Reise', zielBetrag: 1000, monatlich: 100 });
    expect((await ladeSparziele(HAUS)).ziele).toHaveLength(0);
    expect(await ja(k)).toMatchObject({ ok: true });
    expect(await ja(k)).toMatchObject({ ok: false, status: 409 });
    const [z] = (await ladeSparziele(HAUS)).ziele;
    expect(z).toMatchObject({ titel: 'Erfundene Reise', zielBetrag: 1000, bisher: 0, angelegtVon: 'person-a' });
    expect((await ladeSparziele(HAUS)).ziele).toHaveLength(1);

    expect(JSON.stringify(await vorbereiten('sparziel_einzahlen', { ziel: 'Gibt es nicht', betrag: 50 }))).toMatch(/gibt es nicht/);
    const e = await karteFuer('sparziel_einzahlen', { ziel: 'erfundene reise', betrag: 50, zielId: 'sz-vom-modell', zielStand: 'x' });
    expect(e.eingabe.felder).toMatchObject({ zielId: z.id, zielStand: z.geaendert, ziel: 'Erfundene Reise' });
    await sparzieleSchreiben(HAUS, [{ op: 'einzahlen', id: z.id, stand: z.geaendert, betrag: 10 }], 'person-b');
    expect(await ja(e)).toMatchObject({ ok: false, status: 409 });
    expect((await ladeSparziele(HAUS)).ziele[0].bisher).toBe(10);
    await ablehnen(e);
    const e2 = await karteFuer('sparziel_einzahlen', { ziel: z.id, betrag: 50 });
    expect(await ja(e2)).toMatchObject({ ok: true });
    expect((await ladeSparziele(HAUS)).ziele[0].bisher).toBe(60);
  });

  it('Monatsbudget: Kategorie über den Namen, Stammdaten vom Server, Konflikt → 409; Fixkosten markieren', async () => {
    const { patchen, ladeHaushalt } = await import('@/lib/finanzen/haushalt/speicher');
    expect((await patchen(HAUS, 'kategorien', [{ op: 'upsert', eintrag: { name: 'Erfundene Kategorie', typ: 'ausgabe', sortierung: 10, monatsbudget: null } }])).ok).toBe(true);
    const kat = (await ladeHaushalt(HAUS)).stamm.kategorien.find(k => k.name === 'Erfundene Kategorie')!;
    expect(JSON.stringify(await vorbereiten('haushalt_budget', { kategorie: 'Gibt es nicht', betrag: 100 }))).toMatch(/gibt es nicht/);
    const k = await karteFuer('haushalt_budget', { kategorie: 'erfundene kategorie', betrag: 250.5, katId: 'vom-modell', katTyp: 'einnahme', zeilenStand: 99 });
    expect(k.eingabe.felder).toMatchObject({ kategorie: 'Erfundene Kategorie', katId: kat.id, katTyp: 'ausgabe', katSortierung: 10, zeilenStand: kat.stand });
    expect(await ja(k)).toMatchObject({ ok: true });
    const nach = (await ladeHaushalt(HAUS)).stamm.kategorien.find(x => x.id === kat.id)!;
    expect(nach).toMatchObject({ name: 'Erfundene Kategorie', typ: 'ausgabe', sortierung: 10, monatsbudget: 25050 });

    // Karte auf dem alten Stand → 409.
    const alt = await karteFuer('haushalt_budget', { kategorie: 'Erfundene Kategorie', betrag: 300 });
    expect((await patchen(HAUS, 'kategorien', [{ op: 'upsert', stand: nach.stand, eintrag: { ...nach, monatsbudget: 100 } }])).ok).toBe(true);
    expect(await ja(alt)).toMatchObject({ ok: false, status: 409 });
    expect((await ladeHaushalt(HAUS)).stamm.kategorien.find(x => x.id === kat.id)!.monatsbudget).toBe(100);
    await ablehnen(alt);

    const f = await karteFuer('fixkosten_markieren', { name: 'Erfundener Anbieter', turnus: 'jahr' });
    expect(await ja(f)).toMatchObject({ ok: true });
  });

  it('ohne privaten Finanzzugang liest der Server nichts: Konto „nur Business“ bekommt keine Karte', async () => {
    expect(JSON.stringify(await vorbereiten('sparziel_einzahlen', { ziel: 'Erfundene Reise', betrag: 5 }, 'team-c'))).toContain(PRIVAT_KEIN_ZUGANG.slice(0, 30));
    expect(JSON.stringify(await vorbereiten('haushalt_budget', { kategorie: 'Erfundene Kategorie', betrag: 5 }, 'team-c'))).not.toContain('Erfundene Kategorie');
    expect(await offene()).toHaveLength(0);
  });
});

describe('Lese-Werkzeuge: Erholung nur die eigene, nur mit Einwilligung', () => {
  it('routinen_lage teil „erholung“ nennt die Programme der Person mit Kennung — nie die einer anderen, nie ohne Einwilligung, nie im Business', async () => {
    const { erholungLaden } = await import('@/lib/gesundheit/erholung-server');
    const p = (await erholungLaden('person-a')).erholung!.programme[0];
    const a = JSON.stringify(await PRIVAT_A7_WERKZEUGE.routinen_lage.lauf({ teil: 'erholung' }, 'http://test', 'person-a', PRIVAT as never));
    expect(a).toContain(p.id);
    expect(JSON.stringify(await PRIVAT_A7_WERKZEUGE.routinen_lage.lauf({ teil: 'erholung' }, 'http://test', 'person-b', PRIVAT as never))).not.toContain(p.id);
    expect(JSON.stringify(await PRIVAT_A7_WERKZEUGE.routinen_lage.lauf({ teil: 'erholung' }, 'http://test', 'person-a', BUSINESS as never))).not.toContain(p.id);
  });
});
