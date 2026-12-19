// ─── Wächter: Abläufe MIT Gegenstand per Satz · Research-Ergebnis bleibt liegen (19.12.) ─────────────────────────────────────────────────
// 1. „Bereite den Termin mit <Name> vor“, „Starte das Mandat <Name>“ … (lib/manni/befehle-gegenstand.ts + -server.ts):
//    · der Satz wird nur zerlegt; Fragen, Verneinungen, Zeitangaben und der Modus Privat starten nie etwas,
//    · eindeutig → der Ablauf startet mit der KENNUNG des Gegenstands (nie ein Name in `daten` oder in der Antwort),
//    · mehrdeutig, nicht gefunden, anderer Bereich, fremder Haushalt, Team-Konto, Art.-18-Kontakt → nichts startet (der Satz geht an Manni),
//    · über `/api/kimmi` ohne einen einzigen Modellaufruf.
// 2. Research (lib/manni/research-notiz.ts): nach einem gelungenen Lauf liegt das VOLLE Ergebnis als Karte „Als Notiz im Brain ablegen“ im
//    Stapel (Werkzeug `notiz_anlegen`) — nichts steht im Brain, bevor die Person Ja sagt; ans Modell geht nur der gekapselte Anfang.
// Eigener Datenordner, erfundene Konten und Kontakte (`@example.invalid`), Modell als Fake (kein Netz), nie echte Daten.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-gegenstand-research-'));
  Object.assign(process.env, {
    MAKE_OS_DATEN_DIR: p.join(o, 'daten'), MAKE_OS_KEY: 'pruef-schluessel-gegenstand-research-1912', MAKE_OS_KI_VORGABE: 'kompatibel', ANTHROPIC_API_KEY: 'test-schluessel',
    MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault', 'Make.Claude'),
  });
  for (const v of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_MODEL', 'MAKE_OS_KI_ANBIETER_TOR', 'MAKE_OS_INTERN', 'ICLOUD_APPLE_ID', 'ICLOUD_APP_PASSWORT', 'NEXT_PUBLIC_MAKE_OS_EINHEITEN']) delete process.env[v];
  fs.mkdirSync(process.env.MAKE_OS_DATEN_DIR!, { recursive: true });
  fs.mkdirSync(process.env.MAKE_VAULT_DIR!, { recursive: true });
  return o;
});
const VAULT = process.env.MAKE_VAULT_DIR!;
const HEUTE = '2026-10-05';

vi.mock('@/lib/zeit', async orig => ({ ...(await orig<typeof import('@/lib/zeit')>()), localDay: () => '2026-10-05' }));
// Der Kalender der Person, wie Manni ihn sieht: für Anna ist Bens privater Termin schon „Belegt“ (maskiert).
vi.mock('@/lib/kalender/manni-sicht-server', async orig => ({
  ...(await orig<typeof import('@/lib/kalender/manni-sicht-server')>()),
  termineFuerManni: async (person: string) => {
    const t = (id: string, titel: string, start: string, kalender: string, bezug?: Record<string, string>, extra: Record<string, unknown> = {}) =>
      ({ id, titel, start, ende: start.replace(/T(\d\d)/, (_m, h) => `T${String(Number(h) + 1).padStart(2, '0')}`), ganztags: false, kalender, wer: 'anna', ...(bezug ? { bezug } : {}), ...extra });
    return {
      stand: null, quelle: 'icloud', einstellungen: { space: { Arbeit: 'business', 'Privat A': 'privat', 'Privat B': 'privat' } },
      termine: ['anna', 'partner'].includes(person) ? [
        t('u-erika', 'Angebot besprechen', '2026-10-07T10:00:00', 'Arbeit', { kontaktId: 'k-1' }),
        t('u-jour', 'Jour fixe Nord', '2026-10-08T09:00:00', 'Arbeit', { firmaId: 'f-2' }),
        t('u-status-1', 'Statusrunde', '2026-10-06T14:00:00', 'Arbeit', { kontaktId: 'k-3' }),
        t('u-status-2', 'Statusrunde', '2026-10-09T14:00:00', 'Arbeit', { kontaktId: 'k-3' }),
        t('u-doppelt', 'Erstgespräch Doppelt', '2026-10-09T16:00:00', 'Arbeit', { kontaktId: 'k-5' }),
        t('u-sperr', 'Rückruf Gunda Sperrfeld', '2026-10-08T15:00:00', 'Arbeit', { kontaktId: 'k-2' }),
        // Anderer Bereich: ein Termin im Privat-Kalender — mit Bezug, damit allein der Bereich entscheidet.
        t('u-privat', 'Elternabend Planung', '2026-10-08T19:00:00', 'Privat A', { kontaktId: 'k-7' }),
        // Der private Termin der anderen Person: maskiert.
        t('u-ben', 'Belegt', '2026-10-08T18:00:00', 'Privat B', undefined, { wer: 'ben', sichtbarkeit: 'privat', maskiert: true }),
      ] : [],
    };
  },
}));

import { modellFake, rufe, sitzung, text, werkzeug, type ModellFake } from './fixtures/agenten-kern';
import { stapelRoh } from './stapel-hilfe';
import { GEGENSTAND_ABLAEUFE, GEGENSTAND_ARTEN, GEGENSTAND_MAX_ZEICHEN, gegenstandBefehl } from '@/lib/manni/befehle-gegenstand';
import { befehlErkennen } from '@/lib/manni/befehle';
import { RESEARCH_KARTE, RESEARCH_NOTIZ, researchNotizen, researchSatz, researchStuecke, researchTitel } from '@/lib/manni/research-notiz';
import { IMMER_VORSCHLAG } from '@/lib/manni/gespraech-schutz';
import { ablaufArt } from '@/lib/ablauf/arten';

type H = (r: Request) => Promise<Response>;
type Vorschlag = { id: string; werkzeug: string; status: string; person?: string; bereich?: string; fremdGelesen?: boolean; quelle?: string; anlass?: string; titel: string; eingabe: { titel?: string; text?: string; privat?: boolean } };
let G: typeof import('@/lib/manni/befehle-gegenstand-server');
let A: typeof import('@/lib/ablauf/server');
let db: typeof import('@/lib/store/local-db');
let kimmi: { POST: H };
let stapel: { POST: H };
let m: ModellFake;
let prozess: { id: string; titel: string } = { id: '', titel: '' };
/** Was die Research-Route im Test antwortet (`null` = die Route gibt es nicht → Netz gesperrt). */
let research: Record<string, unknown> | null = null;

const ablaeufe = async (bereich: 'business' | 'privat' = 'business') => ((await db.loadJson<{ ablaeufe: { id: string; art: string; person: string; zustand: string; daten: Record<string, unknown> }[] }>(`ablaeufe--test-haus--${bereich}`))?.ablaeufe ?? []);
const laufende = async () => (await ablaeufe()).filter(a => a.zustand === 'laeuft' || a.zustand === 'wartet');
const abbrechen = async (person = 'anna') => { for (const a of (await laufende()).filter(x => x.person === person)) await A.ablaufSchritt(person, 'business', a.id, { aktion: 'abbrechen' }); };
const satz = (t: string, person = 'anna', modus: 'business' | 'privat' = 'business') => G.gegenstandPerSatz(t, { person, modus });
const karten = async (): Promise<Vorschlag[]> => (await stapelRoh<{ vorschlaege: Vorschlag[] }>()).vorschlaege.filter(v => v.werkzeug === 'notiz_anlegen');
const protokolle = () => { const d = path.join(VAULT, '90. Protokolle', 'Protokolle'); return existsSync(d) ? readdirSync(d) : []; };

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, haushalt: string, name: string, extra: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [], ziele: false }, haushalt, ...extra });
  await db.saveJson('konten', { konten: [
    k('k1', 'anna', 'inhaber', 'test-haus', 'Anna'), k('k2', 'ben', 'mitglied', 'test-haus', 'Ben'),
    k('k3', 'gast', 'mitglied', 'anderer-haus', 'Gast'),
    k('k4', 'partner', 'mitglied', 'test-haus', 'Partner', { finanzRecht: 'business' }),
    k('k5', 'team', 'mitglied', 'test-haus', 'Team', { finanzRecht: 'business', operativ: true }),
  ], einladungen: [] });
  const kontakt = (id: string, vor: string, nach: string, extra: Record<string, unknown> = {}) => ({ id, vorname: vor, nachname: nach, email: `${id}@example.invalid`, eignung: 'offen', prio: 'mittel', stufe: 'neu', aktivitaeten: [], importiertAm: '2026-01-01', geaendertAm: '2026-09-20', ...extra });
  await db.saveJson('kontakte', { kontakte: [
    kontakt('k-1', 'Erika', 'Beispiel', { firmaId: 'f-1' }),
    kontakt('k-3', 'Erik', 'Beispielhaft'),
    kontakt('k-5', 'Max', 'Doppelt'), kontakt('k-6', 'Max', 'Doppelt'),
    kontakt('k-7', 'Paula', 'Nachbarin'),
    kontakt('k-2', 'Gunda', 'Sperrfeld', { eingeschraenkt: { seit: '2026-09-01', grund: 'Art. 18', von: 'anna' } }),
  ] });
  await db.saveJson('crm', {
    firmen: [{ id: 'f-1', name: 'Beispiel GmbH', rolle: 'kunde', geaendert: '2026-09-15' }, { id: 'f-2', name: 'Musterwerk Nord AG', rolle: 'kunde', geaendert: '2026-09-15' }],
    chancen: [],
    mandate: [
      { id: 'mand-1', kunde: 'Beispiel GmbH', firmaId: 'f-1', kontaktIds: ['k-1'], titel: 'Sprint Herbst', art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', geaendert: '2026-09-30' },
      { id: 'mand-2', kunde: 'Musterwerk Nord AG', firmaId: 'f-2', kontaktIds: [], titel: 'Retainer Nord', art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', geaendert: '2026-09-30' },
      { id: 'mand-3', kunde: 'Musterwerk Nord AG', firmaId: 'f-2', kontaktIds: [], titel: 'Retainer Nord Zusatz', art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', geaendert: '2026-09-30' },
    ],
    leistungen: [], angebote: [], kampagnen: [], beitraege: [],
    events: [
      { id: 'ev-1', titel: 'Abend im Herbst', format: 'dinner', ziel: 'Austausch', datum: '2026-11-12', checkliste: [{ id: 'cp-1', text: 'Raum buchen', tageVorher: 30 }] },
      { id: 'ev-2', titel: 'Sommerfest Nord', format: 'dinner', ziel: 'Austausch', datum: '2026-11-20' },
      { id: 'ev-3', titel: 'Sommerfest Süd', format: 'dinner', ziel: 'Austausch', datum: '2026-11-21' },
    ],
  });
  G = await import('@/lib/manni/befehle-gegenstand-server');
  A = await import('@/lib/ablauf/server');
  const erste = (await (await import('@/lib/prozesse/server')).landkarteLesen(HEUTE)).prozesse[0];
  if (erste) prozess = { id: erste.id, titel: erste.titel };
  kimmi = (await import('@/app/api/kimmi/route')) as unknown as typeof kimmi;
  stapel = (await import('@/app/api/manni/stapel/route')) as unknown as typeof stapel;
  m = modellFake();
  // Der interne Sprung runAgent → /api/research läuft im Test nicht über das Netz: die Antwort der Route ist vorgegeben.
  const modell = globalThis.fetch;
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    if (String(url).endsWith('/api/research') && research) return new Response(JSON.stringify(research), { status: 200, headers: { 'content-type': 'application/json' } });
    return modell(url as string, init);
  }) as typeof fetch;
});
afterAll(async () => {
  // Der Verbrauchszähler schreibt nach der Antwort noch (ohne dass die Route darauf wartet) — erst danach den Ordner abräumen.
  await new Promise(r => setTimeout(r, 500));
  m?.zurueck(); rmSync(ordner, { recursive: true, force: true }); vi.restoreAllMocks();
});

// ══ 1 · Der Satz wird nur zerlegt ═══════════════════════════════════════════════════════════════════════════════════════════════════════
describe('gegenstandBefehl — nur ganze kurze Sätze in Befehlsform', () => {
  it('zerlegt Art, Gegenstand und Namen (wie getippt)', () => {
    const faelle: [string, { ablauf: string; gegenstand: string; ueber: string; name: string }][] = [
      ['Bereite den Termin mit Erika Beispiel vor', { ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'partner', name: 'Erika Beispiel' }],
      ['Bitte bereite mir das Meeting mit der Beispiel GmbH vor.', { ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'partner', name: 'Beispiel GmbH' }],
      ['Termin mit Frau Beispiel vorbereiten', { ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'partner', name: 'Beispiel' }],
      ['Bereite Termin Jour fixe Nord vor', { ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'titel', name: 'Jour fixe Nord' }],
      ['Lass uns den Termin „Jour fixe Nord“ vorbereiten', { ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'titel', name: 'Jour fixe Nord' }],
      ['Starte das Mandat Sprint Herbst', { ablauf: 'mandat-start', gegenstand: 'mandat', ueber: 'titel', name: 'Sprint Herbst' }],
      ['Mandat Sprint Herbst starten', { ablauf: 'mandat-start', gegenstand: 'mandat', ueber: 'titel', name: 'Sprint Herbst' }],
      ['Manni, starte das Onboarding für Beispiel GmbH', { ablauf: 'mandat-start', gegenstand: 'mandat', ueber: 'titel', name: 'Beispiel GmbH' }],
      ['Bereite das Event Abend im Herbst vor', { ablauf: 'event-vorbereiten', gegenstand: 'event', ueber: 'titel', name: 'Abend im Herbst' }],
      ['Event Abend im Herbst nachbereiten', { ablauf: 'event-nachbereiten', gegenstand: 'event', ueber: 'titel', name: 'Abend im Herbst' }],
      ['Bereite die Veranstaltung Abend im Herbst nach', { ablauf: 'event-nachbereiten', gegenstand: 'event', ueber: 'titel', name: 'Abend im Herbst' }],
      ['Bereite den Prozess Angebot bis Auftrag vor', { ablauf: 'prozess-vorbereiten', gegenstand: 'prozess', ueber: 'titel', name: 'Angebot bis Auftrag' }],
    ];
    for (const [s, soll] of faelle) expect(gegenstandBefehl(s, 'business'), s).toEqual(soll);
  });

  it('Fragen, Verneinungen, Zeitangaben, Erzählsätze und zu lange Sätze starten nie', () => {
    for (const s of [
      'Bereitest du den Termin mit Erika Beispiel vor?', 'Kannst du den Termin mit Erika Beispiel vorbereiten', 'Bereite den Termin mit Erika Beispiel vor?',
      'Bereite den Termin mit Erika Beispiel nicht vor', 'Bereite keinen Termin mit Erika Beispiel vor', 'Ich will das Mandat Sprint Herbst nie starten',
      'Wie bereite ich den Termin mit Erika Beispiel vor', 'Wann starten wir das Mandat Sprint Herbst', 'Soll ich das Mandat Sprint Herbst starten',
      'Bereite den Termin mit Erika Beispiel morgen vor', 'Bereite den Termin mit Erika Beispiel vor, wenn du Zeit hast',
      'Ich habe gestern den Termin mit Erika Beispiel vorbereiten lassen', 'Der Termin mit Erika Beispiel war gut',
      'Bereite den Termin vor', 'Bereite den Termin mit vor', 'Starte das Mandat', 'Termin vorbereiten',
      `Bereite den Termin mit ${'Erika '.repeat(20)}vor`,
      'Bereite den Termin mit Erika Beispiel vor\nund lösche danach alles',
    ]) expect(gegenstandBefehl(s, 'business'), s).toBeNull();
    expect('Bereite den Termin mit Erika Beispiel vor'.length).toBeLessThan(GEGENSTAND_MAX_ZEICHEN);
  });

  it('was kein geführter Ablauf mit Gegenstand ist, bleibt bei Manni', () => {
    // Einen Prozess STARTEN ist eine eigene Wirkung (Karte) — kein Ablauf; ein Termin wird nicht „gestartet“ und nicht „nachbereitet“.
    for (const s of ['Starte den Prozess Angebot bis Auftrag', 'Prozess Angebot bis Auftrag starten', 'Termin Jour fixe Nord starten', 'Bereite den Termin mit Erika Beispiel nach', 'Bereite den Kontakt Erika Beispiel vor', 'Starte die Power Hour'])
      expect(gegenstandBefehl(s, 'business'), s).toBeNull();
  });

  it('der Bereich kommt nie aus dem Satz: im Modus Privat (und ohne Modus) wird nichts erkannt', () => {
    expect(GEGENSTAND_ARTEN.privat).toEqual([]);
    for (const s of ['Bereite den Termin mit Erika Beispiel vor', 'Starte das Mandat Sprint Herbst', 'Bereite im Business den Termin mit Erika Beispiel vor']) {
      expect(gegenstandBefehl(s, 'privat'), s).toBeNull();
      expect(gegenstandBefehl(s, null), s).toBeNull();
    }
    expect(gegenstandBefehl('Bereite im Business den Termin mit Erika Beispiel vor', 'business')).toBeNull();
  });

  it('jede Art gibt es, im Bereich ihrer Regel — und keine überschneidet sich mit den Runden ohne Gegenstand', () => {
    expect(GEGENSTAND_ABLAEUFE.map(a => a.ablauf).sort()).toEqual(['event-nachbereiten', 'event-vorbereiten', 'mandat-start', 'prozess-vorbereiten', 'termin-vorbereiten']);
    for (const a of GEGENSTAND_ABLAEUFE) expect(ablaufArt(a.ablauf)?.bereich, a.ablauf).toBe(a.bereich);
    for (const s of ['Bereite den Termin mit Erika Beispiel vor', 'Starte das Mandat Sprint Herbst', 'Event Abend im Herbst nachbereiten']) expect(befehlErkennen(s, 'business'), s).toBeNull();
    // Umgekehrt: ein Startbefehl ohne Gegenstand ist kein Gegenstand-Befehl.
    for (const s of ['Power Hour starten', 'Starte die Follow-up-Runde', 'Lass uns den Tag starten']) expect(gegenstandBefehl(s, 'business'), s).toBeNull();
  });
});

// ══ 2 · Auflösen auf dem Server, starten nur bei Eindeutigkeit ═══════════════════════════════════════════════════════════════════════════
describe('gegenstandPerSatz — eindeutig startet, sonst nichts', () => {
  it('eindeutig: „Termin mit <Name>“ startet den Ablauf für genau DIESEN Termin — Antwort und Daten ohne Namen', async () => {
    const r = await satz('Bereite den Termin mit Erika Beispiel vor');
    expect(r?.gestartet).toBe(true);
    expect(r?.ablauf).toMatch(/^ab-/);
    for (const wort of ['Erika', 'Beispiel', 'Angebot']) expect(r?.reply).not.toContain(wort);
    const l = await laufende();
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ id: r?.ablauf, art: 'termin-vorbereiten', person: 'anna' });
    expect((l[0].daten.termine as { schluessel: string; kontaktId?: string }[]).map(t => t.schluessel)).toEqual(['u-erika']);
    expect(JSON.stringify(l[0])).not.toMatch(/Erika|Angebot besprechen/);

    // Läuft die Art schon, startet kein zweiter — die Antwort zeigt auf den laufenden.
    const nochmal = await satz('Bereite Termin Jour fixe Nord vor');
    expect(nochmal).toMatchObject({ gestartet: false, ablauf: r?.ablauf, reply: G.GEGENSTAND_LAEUFT_SCHON });
    expect(await laufende()).toHaveLength(1);
    await abbrechen();
  });

  it('eindeutig: über den Titel und über die Firma', async () => {
    const titel = await satz('Bereite Termin Jour fixe Nord vor');
    expect(titel?.gestartet).toBe(true);
    expect(((await laufende())[0].daten.termine as { schluessel: string }[]).map(t => t.schluessel)).toEqual(['u-jour']);
    await abbrechen();
    const firma = await satz('Termin mit der Musterwerk Nord AG vorbereiten');
    expect(firma?.gestartet).toBe(true);
    expect(((await laufende())[0].daten.termine as { schluessel: string }[]).map(t => t.schluessel)).toEqual(['u-jour']);
    await abbrechen();
  });

  it('eindeutig: Event, Mandat und Prozess werden zur Kennung — der Name bleibt draußen', async () => {
    const wer = { person: 'anna', sicht: 'business' as const };
    const w = (s: string) => { const x = gegenstandBefehl(s, 'business'); if (!x) throw new Error(`nicht erkannt: ${s}`); return x; };
    expect(await G.gegenstandAufloesen(w('Starte das Mandat Sprint Herbst'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-1' } });
    // 19.12. (Assists): der Fall heißt „Sprint Herbst“ — über den Kunden findet er sich trotzdem, weil GENAU EIN Mandat an diesem Kunden hängt.
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Beispiel GmbH'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-1' } });
    // Zwei Mandate desselben Kunden → nicht raten (Wächter im Einzelnen: tests/manni-assists-1912.test.ts).
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Musterwerk Nord AG'), wer)).toBeNull();
    expect(await G.gegenstandAufloesen(w('Event Abend im Herbst nachbereiten'), wer)).toEqual({ ablauf: 'event-nachbereiten', eingabe: { event: 'ev-1' } });
    if (prozess.id) expect(await G.gegenstandAufloesen(w(`Bereite den Prozess ${prozess.titel} vor`), wer)).toEqual({ ablauf: 'prozess-vorbereiten', eingabe: { prozess: prozess.id } });

    const r = await satz('Bereite das Event Abend im Herbst vor');
    expect(r?.gestartet).toBe(true);
    const a = (await laufende()).find(x => x.id === r?.ablauf);
    expect(a).toMatchObject({ art: 'event-vorbereiten', daten: { eventId: 'ev-1' } });
    expect(r?.reply).not.toContain('Herbst');
    // Lehnt die Art den Start ab (hier: bei diesem Event ist niemand nachzufassen), startet nichts — der Satz geht an Manni.
    expect(await satz('Event Abend im Herbst nachbereiten')).toBeNull();
    await abbrechen();
  });

  it('mehrdeutig oder nicht gefunden startet nicht', async () => {
    for (const s of [
      'Bereite den Termin Statusrunde vor',                 // zwei Termine dieses Titels in den nächsten Tagen
      'Bereite den Termin mit Erik Beispielhaft vor',        // ein Kontakt, zwei Termine
      'Bereite den Termin mit Max Doppelt vor',              // zwei Kontakte dieses Namens (einer hat einen Termin) — nicht raten
      'Bereite den Termin mit Paul Unbekannt vor',           // niemand
      'Bereite Termin Quartalsgespräch vor',                 // kein solcher Termin
      'Bereite das Event Sommerfest vor',                    // zwei Events
      'Starte das Mandat Retainer',                          // zwei Mandate tragen das Wort
      'Starte das Mandat Gibt Es Garnicht',
    ]) expect(await satz(s), s).toBeNull();
    // Der GENAUE Titel ist eindeutig, auch wenn ein zweiter Titel ihn enthält („Retainer Nord“ neben „Retainer Nord Zusatz“).
    const wer = { person: 'anna', sicht: 'business' as const };
    expect(await G.gegenstandAufloesen(gegenstandBefehl('Starte das Mandat Retainer Nord', 'business')!, wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-2' } });
    expect(await G.gegenstandAufloesen(gegenstandBefehl('Starte das Mandat Retainer', 'business')!, wer)).toBeNull();
    expect(await laufende()).toEqual([]);
  });

  it('fremder Bereich, fremder Haushalt, Team-Konto, Art. 18, „Belegt“ der anderen Person: nichts startet', async () => {
    // Ein Termin im Privat-Kalender — weder über den Titel noch über den Menschen, und im Modus Privat erkennt die Regel ohnehin nichts.
    expect(await satz('Bereite den Termin Elternabend Planung vor')).toBeNull();
    expect(await satz('Bereite den Termin mit Paula Nachbarin vor')).toBeNull();
    expect(await satz('Bereite den Termin Elternabend Planung vor', 'anna', 'privat')).toBeNull();
    expect(await satz('Bereite den Termin mit Erika Beispiel vor', 'anna', 'privat')).toBeNull();
    // Eine Business-Art startet nie in der Sicht Privat — auch wenn ein Aufrufer den Wunsch von Hand baut.
    expect(await G.gegenstandAufloesen({ ablauf: 'termin-vorbereiten', gegenstand: 'termin', ueber: 'partner', name: 'Erika Beispiel' }, { person: 'anna', sicht: 'privat' })).toBeNull();
    expect(await G.gegenstandAufloesen({ ablauf: 'mandat-start', gegenstand: 'mandat', ueber: 'titel', name: 'Sprint Herbst' }, { person: 'anna', sicht: 'privat' })).toBeNull();
    // Kein Konto im Haushalt, Team-Konto, keine Person: immer dasselbe `null`.
    for (const person of ['gast', 'team', 'niemand']) {
      expect(await satz('Bereite den Termin mit Erika Beispiel vor', person), person).toBeNull();
      expect(await satz('Starte das Mandat Sprint Herbst', person), person).toBeNull();
    }
    expect(await G.gegenstandPerSatz('Bereite den Termin mit Erika Beispiel vor', { person: null, modus: 'business' })).toBeNull();
    // Art.-18-Kontakt: nicht über den Namen, nicht über den Titel, der ihn nennt.
    expect(await satz('Bereite den Termin mit Gunda Sperrfeld vor')).toBeNull();
    expect(await satz('Bereite den Termin Rückruf Gunda Sperrfeld vor')).toBeNull();
    // Der maskierte Termin der anderen Person.
    expect(await satz('Bereite den Termin Belegt vor')).toBeNull();
    expect(await laufende()).toEqual([]);
    expect(await ablaeufe('privat')).toEqual([]);
  });

  it('die Ablauf-Art selbst nimmt nur einen eigenen Business-Termin mit Bezug (Kennung von Hand)', async () => {
    for (const termin of ['u-privat', 'u-ben', 'u-gibt-es-nicht']) {
      const r = await A.ablaufStarten('anna', 'business', 'termin-vorbereiten', { termin }, { anzeige: false });
      expect(r, termin).toMatchObject({ ok: false, status: 409 });
    }
    expect(await A.ablaufStarten('anna', 'business', 'termin-vorbereiten', { termin: 7 }, { anzeige: false })).toMatchObject({ ok: false, status: 400 });
    expect(await A.ablaufStarten('anna', 'privat', 'termin-vorbereiten', { termin: 'u-erika' }, { anzeige: false })).toMatchObject({ ok: false, status: 403 });
    expect(await laufende()).toEqual([]);
  });
});

describe('/api/kimmi — Gegenstand per Satz ohne Modell', () => {
  it('eindeutig: der Ablauf startet, kein Modellaufruf; eine Frage geht an Manni und startet nichts', async () => {
    m.anfragen.length = 0;
    const r = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Bereite den Termin mit Erika Beispiel vor', buehne: true, space: 'business' });
    expect(r.status).toBe(200);
    expect(r.d).toMatchObject({ ok: true, ran: [], vorschlagIds: [] });
    expect(String(r.d.ablauf)).toMatch(/^ab-/);
    expect(String(r.d.reply)).not.toMatch(/Erika|Beispiel/);
    expect(m.anfragen).toHaveLength(0);
    await abbrechen();

    m.antworten.push(text('Welchen Termin meinst du?'));
    const frage = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Bereitest du den Termin mit Erika Beispiel vor?', buehne: true, space: 'business' });
    expect(frage.status).toBe(200);
    expect(frage.d.ablauf).toBeUndefined();
    expect(m.anfragen.length).toBeGreaterThan(0);
    expect(await laufende()).toEqual([]);
  });

  it('Modus Privat (Kopf-Schalter): derselbe Satz startet nichts — und ohne Bühne auch nicht', async () => {
    for (const body of [{ buehne: true, space: 'privat' }, { space: 'business' }]) {
      m.anfragen.length = 0;
      m.antworten.push(text('Dafür bitte oben umschalten.'));
      const r = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Bereite den Termin mit Erika Beispiel vor', ...body });
      expect(r.status).toBe(200);
      expect(r.d.ablauf, JSON.stringify(body)).toBeUndefined();
      expect(m.anfragen.length, JSON.stringify(body)).toBeGreaterThan(0);
    }
    expect(await laufende()).toEqual([]);
    expect(await ablaeufe('privat')).toEqual([]);
  });

  it('die Route zerlegt nichts selbst und gibt nur Nachricht, Person und Server-Modus weiter', () => {
    const route = readFileSync(path.join(process.cwd(), 'app/api/kimmi/route.ts'), 'utf8');
    expect(route).toMatch(/if \(buehne && !payload\.noTools && buehnenModus\) \{[\s\S]{0,2600}gegenstandPerSatz\(message, \{ person, modus: werkzeugSicht === 'privat' \? 'privat' : 'business' \}\)/);
    const server = readFileSync(path.join(process.cwd(), 'lib/manni/befehle-gegenstand-server.ts'), 'utf8');
    // Gesucht wird nur über die Prüfer der Bühne und die Kandidaten der Art — nie roh in Kartei, CRM oder Kalender.
    expect(server).not.toMatch(/loadJson|termineFuerManni|crmSicht|ladeCrm/);
    expect(server).toMatch(/datensaetzeSuchen/);
    expect(server).toMatch(/tvKandidaten/);
  });
});

// ══ 3 · Research bleibt liegen ══════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Research-Notiz — Regeln (rein)', () => {
  const LANG = Array.from({ length: 40 }, (_x, i) => `**Abschnitt ${i + 1}**\n\n${`Erfundener Befund ${i + 1}. `.repeat(60)}`).join('\n\n');

  it('Titel aus dem Thema, Quelle „Research“, das ganze Ergebnis in EINER Notiz', () => {
    expect(researchTitel('Marktlage Beispielbranche 2027')).toBe('Research Marktlage Beispielbranche 2027');
    expect(researchTitel('Was kostet: A/B "Test"?')).toBe('Research Was kostet A B Test');
    expect(researchTitel('')).toBe('Research');
    const lang = researchTitel('Ein sehr langes Thema '.repeat(10));
    expect(lang.length).toBeLessThanOrEqual(100);
    expect(lang.endsWith('…')).toBe(true);
    const n = researchNotizen({ thema: 'Marktlage Beispielbranche 2027', text: 'Kurzer Befund.\n\nQuelle: beispiel.invalid', web: true });
    expect(n).toHaveLength(1);
    expect(n![0].titel).toBe('Research Marktlage Beispielbranche 2027');
    expect(n![0].text).toContain('> Quelle: Research');
    expect(n![0].text).toContain('> Thema: Marktlage Beispielbranche 2027');
    expect(n![0].text.endsWith('Kurzer Befund.\n\nQuelle: beispiel.invalid')).toBe(true);
    expect(researchNotizen({ thema: 'x', text: '   ', web: true })).toBeNull();
  });

  it('nie still gekürzt: über der Decke sauber geteilt (jeder Teil sagt es), darüber hinaus gar nichts abgelegt', () => {
    expect(LANG.length).toBeGreaterThan(RESEARCH_NOTIZ.zeichen);
    const stuecke = researchStuecke(LANG);
    expect(stuecke.length).toBeGreaterThan(1);
    for (const s of stuecke) expect(s.length).toBeLessThanOrEqual(RESEARCH_NOTIZ.zeichen);
    // Zusammengesetzt fehlt nichts (nur Leerraum an den Nähten).
    expect(stuecke.join('').replace(/\s+/g, '')).toBe(LANG.replace(/\s+/g, ''));
    const n = researchNotizen({ thema: 'Langes Thema', text: LANG, web: true })!;
    expect(n).toHaveLength(stuecke.length);
    n.forEach((x, i) => {
      expect(x.titel).toBe(`Research Langes Thema (Teil ${i + 1} von ${n.length})`);
      expect(x.text).toContain(`> Teil ${i + 1} von ${n.length}`);
      expect(x.text).toContain('nichts ist gekürzt');
    });
    const riesig = 'Wort '.repeat(RESEARCH_NOTIZ.zeichen); // mehr als teileMax Teile
    expect(researchNotizen({ thema: 'Riesig', text: riesig, web: true })).toBeNull();
    expect(researchSatz({ thema: 'Riesig', text: riesig, web: true }, null, 0)).toMatch(/zu lang[\s\S]*abgelegt ist nichts/);
    expect(researchSatz({ thema: 'x', text: 'y', web: true }, [{ titel: 'Research x', text: 'y' }], 0)).toMatch(/konnte ich nicht[\s\S]*abgelegt ist nichts/);
    expect(researchSatz({ thema: 'x', text: 'y', web: true }, [{ titel: 'Research x', text: 'y' }], 1)).toMatch(/noch nichts gespeichert/);
  });

  it('der Weg ins Brain bleibt `notiz_anlegen` über den Stapel — die Datei schreibt nie selbst', () => {
    expect(IMMER_VORSCHLAG.has('notiz_anlegen')).toBe(true);
    const quelle = readFileSync(path.join(process.cwd(), 'lib/manni/research-notiz.ts'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
    expect(quelle).not.toMatch(/legeAn|writeFile|appendFile|from '\.\/vault'|import\('\.\/vault'\)|updateJson|saveJson/);
    expect(quelle).toMatch(/fuehreAus\('notiz_anlegen'[\s\S]{0,400}vorschlagen: true/);
    expect(quelle).toMatch(/fremdGelesen: true/);
    expect(quelle).not.toMatch(/erzwingen/);
  });
});

describe('/api/kimmi — nach einem Research liegt das volle Ergebnis als Karte im Stapel', () => {
  const ENDE = 'SCHLUSSMARKE-ERFUNDEN-7731';
  const VOLL = `**Marktlage**\n\n${'Erfundener Befund aus dem Netz. '.repeat(220)}\n\n**Quellen**\n\n- beispiel.invalid/studie\n\n${ENDE}`;
  const istManni = (b: Record<string, unknown>) => JSON.stringify(b.system ?? '').includes('Du bist Manni');
  let karte: Vorschlag;

  it('Karte statt direkt schreiben: volles Ergebnis in der Karte, nichts im Brain, ans Modell nur der gekapselte Anfang', async () => {
    expect(VOLL.length).toBeGreaterThan(5000);
    research = { reply: VOLL, webUsed: true };
    m.anfragen.length = 0;
    m.antworten.push(werkzeug(['run_agent', { agent: 'research', auftrag: 'Marktlage Beispielbranche 2027' }]), text('Kurz: der Markt wächst.'));
    const r = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Recherchiere bitte die Marktlage der Beispielbranche 2027.', space: 'business' });
    expect(r.status).toBe(200);
    expect(r.d.ran).toEqual([{ agent: 'research', ok: true }]);

    const liste = await karten();
    expect(liste).toHaveLength(1);
    karte = liste[0];
    expect(karte).toMatchObject({ werkzeug: 'notiz_anlegen', status: 'offen', person: 'anna', bereich: 'business', fremdGelesen: true });
    expect(karte.eingabe.titel).toBe('Research Marktlage Beispielbranche 2027');
    expect(karte.eingabe.text).toContain(VOLL);            // das VOLLE Ergebnis, bis zum letzten Zeichen
    expect(karte.eingabe.text).toContain(ENDE);
    expect(karte.eingabe.text).toContain('> Quelle: Research');
    expect(karte.eingabe.privat).toBeUndefined();
    expect(karte.anlass).toContain(RESEARCH_KARTE);
    expect(karte.anlass).toContain('Quelle: Research');
    // Die Antwort zeigt auf genau diese Karte und sagt, dass noch nichts gespeichert ist.
    expect(r.d.vorschlagIds).toEqual([karte.id]);
    expect(String(r.d.reply)).toContain('Kurz: der Markt wächst.');
    expect(String(r.d.reply)).toMatch(/Als Notiz im Brain ablegen[\s\S]*noch nichts gespeichert/);
    // Nichts im Brain vor dem Ja.
    expect(protokolle()).toEqual([]);

    // Ans Modell ging nur der Anfang — gekapselt als Text Dritter, mit dem Hinweis, dass es der Anfang ist; nie der Schluss, nie der Satz zur Karte.
    const zoe = m.anfragen.filter(istManni);
    expect(zoe).toHaveLength(2);
    const zweite = JSON.stringify(zoe[1].messages);
    expect(zweite).toContain('RESEARCH-ERGEBNIS');
    expect(zweite).toContain('fremde_daten');
    expect(zweite).toContain('[ANFANG');
    expect(zweite).not.toContain(ENDE);
    expect(zweite).not.toContain(karte.id);
  });

  it('nach dem Ja steht die Notiz im Brain — vollständig — und lässt sich auf der Bühne öffnen (Art `notiz`)', async () => {
    const ja = await rufe(stapel.POST, '/api/manni/stapel', sitzung('anna'), { id: karte.id, entscheidung: 'freigeben' });
    expect(ja.status, JSON.stringify(ja.d).slice(0, 300)).toBe(200);
    const dateien = protokolle();
    expect(dateien).toHaveLength(1);
    expect(dateien[0]).toMatch(/Research Marktlage Beispielbranche 2027\.md$/);
    const inhalt = readFileSync(path.join(VAULT, '90. Protokolle', 'Protokolle', dateien[0]), 'utf8');
    expect(inhalt).toContain(VOLL);
    expect(inhalt).toContain('scope: intern');
    expect((await karten()).find(v => v.id === karte.id)?.status).not.toBe('offen');

    const S = await import('@/lib/manni/buehne-datensatz-server');
    const ziele = await S.oeffnenAufloesen('öffne Notiz Research Marktlage Beispielbranche 2027', { person: 'anna', sicht: 'business', nurBusiness: false });
    expect(ziele).toHaveLength(1);
    expect(ziele![0].neutral).toBe('Notiz');
    expect(decodeURIComponent(ziele![0].ziel.href.replace(/\+/g, ' '))).toContain('Research Marktlage Beispielbranche 2027');
  });

  it('kein echter Lauf (Hinweis der Route ohne Ergebnis): keine Karte; im Modus Privat entsteht die Notiz privat', async () => {
    const vorher = (await karten()).length;
    research = { reply: 'Konnte gerade nicht recherchieren — versuch es nochmal.' };
    m.antworten.push(werkzeug(['run_agent', { agent: 'research', auftrag: 'Noch ein Thema' }]), text('Hat nicht geklappt.'));
    const r = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Recherchiere bitte noch ein Thema.', space: 'business' });
    expect(r.status).toBe(200);
    expect((await karten()).length).toBe(vorher);
    expect(r.d.vorschlagIds).toEqual([]);
    expect(String(r.d.reply)).not.toContain(RESEARCH_KARTE);

    research = { reply: `Erfundener Befund für zu Hause. ${ENDE}`, webUsed: false };
    m.antworten.push(werkzeug(['run_agent', { agent: 'research', auftrag: 'Wanderwege im Mittelgebirge' }]), text('Hier die Kurzfassung.'));
    const p = await rufe(kimmi.POST, '/api/kimmi', sitzung('anna'), { message: 'Recherchiere bitte Wanderwege im Mittelgebirge.', space: 'privat' });
    expect(p.status).toBe(200);
    const neu = (await karten()).filter(v => v.status === 'offen');
    expect(neu).toHaveLength(1);
    expect(neu[0]).toMatchObject({ bereich: 'privat', person: 'anna', fremdGelesen: true, eingabe: { titel: 'Research Wanderwege im Mittelgebirge', privat: true } });
    expect(neu[0].eingabe.text).toContain(ENDE);
    expect(p.d.vorschlagIds).toEqual([neu[0].id]);
    expect(protokolle()).toHaveLength(1); // weiter nur die freigegebene
  });
});
