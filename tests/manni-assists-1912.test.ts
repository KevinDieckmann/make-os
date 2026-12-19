// ─── Wächter: Manni-Assists 19.12. ─────────────────────────────────────────────────────────────────────────────────────────────────────
// 1 Mandat über den Kunden finden (nur eindeutig, nur sichtbar) · 2 Research über einen Head legt die Notiz-Karte · 3 Research-Hinweis ist ein
// Fehlschlag (keine Karte) · 4 Tasten 1–9 nur für direkte Züge · 5 Qualifizierung: Antwortfelder als Formular (vom Server, nur eigener Ablauf) ·
// 6 „Als Nächstes“ nach einem Ablauf (reine Regel, startet nichts) · 7 Termin: frei genannte Adresse nur, wenn sie wörtlich im Satz der Person steht,
// nur als Karte nach außen · dazu: Schnellwahl „Morgen/In einer Woche“, Vorlagen in der „/“-Liste.
// Eigener Datenordner, erfundene Personen und Firmen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import type { Kontakt } from '@/lib/make-one/crm';
import { teamWieKonten } from './fixtures/team-konten';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-assists-1912-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-assists-1912-abcdefgh', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  for (const v of ['MAKE_OS_DATEN_SCHLUESSEL', 'ANTHROPIC_API_KEY', 'MAKE_OS_INTERN', 'NEXT_PUBLIC_MAKE_OS_EINHEITEN']) delete process.env[v];
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
vi.mock('@/lib/kalender/manni-sicht-server', () => ({ termineFuerManni: async () => ({ termine: [], stand: 'x', quelle: 'icloud', einstellungen: { kalender: { anna: 'Privat Anna' }, space: { 'Firma Anna': 'business' }, google: { 'Firma Anna': 'anna' } } }) }));
type Aufruf = { methode: string; kopf: Record<string, string>; body: Record<string, unknown> | null };
const kalender = vi.hoisted(() => ({ aufrufe: [] as Aufruf[] }));
vi.mock('@/app/api/kalender/termin/route', () => {
  const route = (methode: string) => async (req: Request) => {
    kalender.aufrufe.push({ methode, kopf: Object.fromEntries(req.headers.entries()), body: methode === 'DELETE' ? null : await req.json() as Record<string, unknown> });
    return new Response(JSON.stringify({ ok: true, uid: 'u-neu', gaeste: 1 }), { status: 200, headers: { 'content-type': 'application/json' } });
  };
  return { POST: route('POST'), PATCH: route('PATCH'), DELETE: route('DELETE') };
});
teamWieKonten('anna', 'bernd');

import { ABLAUF_ARTEN, ablaufArt } from '@/lib/ablauf/arten';
import { ABLAUF_ZUEGE, ABSCHLUSS_SCHRITT, schnellSendet, schnellTage, zuegeFuer, zugEingabe, zugFuerTaste, zugMitFeld, zugMitServerFeldern, zugPruefen, zugTasten, type ZugDirekt, type ZugFeld } from '@/lib/ablauf/zuege';
import { NACH_ABLAUF, OHNE_ARBEIT_KEIN_START, kandidatenNach, naechsterSatz } from '@/lib/ablauf/naechstes';
import { ablaeufeName, type Ablauf, type AblaufSchritt } from '@/lib/ablauf/typen';
import { ADRESSEN_IM_SATZ_MAX, adresseGueltig, adresseStehtImSatz, adressenImSatz } from '@/lib/manni/adresse-im-satz';
import { GEGENSTAND_VORLAGEN, gegenstandBefehl, gegenstandVorlagen } from '@/lib/manni/befehle-gegenstand';
import { stapelLeeren } from './stapel-hilfe';

const lies = (f: string) => readFileSync(path.join(process.cwd(), f), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const dienst = (p: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': p });

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
/** Was die Research-Route im Test antwortet. */
let research: Record<string, unknown> = {};
const tag = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const lead = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: '', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: tag(-200), geaendertAm: tag(-200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: tag(-30), ...x,
} as Kontakt);
const mandat = (id: string, kunde: string, titel: string, mehr: Record<string, unknown> = {}) => ({ id, kunde, titel, kontaktIds: [], art: 'beratung', gesellschaft: 'kdv', status: 'aktiv', start: '2026-08-01', geaendert: '2026-09-30', ...mehr });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  HEUTE = (await import('@/lib/zeit')).localDay();
  globalThis.fetch = (async (url: unknown) => {
    if (String(url).endsWith('/api/research')) return new Response(JSON.stringify(research), { status: 200, headers: { 'content-type': 'application/json' } });
    throw new Error(`Netz im Test gesperrt: ${String(url).slice(0, 80)}`);
  }) as typeof fetch;
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' })], einladungen: [] });
  await db.saveJson('kalender-einstellungen', { space: { 'Firma Anna': 'business' } });
  await db.saveJson('kontakte', { kontakte: [
    lead('eins'), lead('zwei'),
    lead('paul', { vorname: 'Paul', nachname: 'Einzel', stufe: 'kunde' as never }),
    lead('erika', { vorname: 'Erika', nachname: 'Beispiel', stufe: 'kunde' as never }),
    lead('gunda', { vorname: 'Gunda', nachname: 'Sperrfeld', email: 'gunda@example.invalid', eingeschraenkt: { seit: tag(-5), grund: 'Antrag', von: 'anna' } as never }),
  ] });
  await db.saveJson('crm', {
    firmen: [
      { id: 'f-1', name: 'Beispiel GmbH', rolle: 'kunde', geaendert: '2026-09-15' }, { id: 'f-2', name: 'Musterwerk Nord AG', rolle: 'kunde', geaendert: '2026-09-15' },
      { id: 'f-3', name: 'Solo Werk KG', rolle: 'kunde', geaendert: '2026-09-15' },
    ],
    chancen: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [],
    mandate: [
      mandat('mand-1', 'Beispiel GmbH', 'Sprint Herbst', { firmaId: 'f-1', kontaktIds: ['c-erika'] }),
      mandat('mand-2', 'Musterwerk Nord AG', 'Retainer Nord', { firmaId: 'f-2' }),
      mandat('mand-3', 'Musterwerk Nord AG', 'Retainer Nord Zusatz', { firmaId: 'f-2' }),
      // Der Kundenname am Mandat weicht ab — die Firma trägt die Verbindung.
      mandat('mand-4', 'Altname Solo', 'Paket Solo', { firmaId: 'f-3' }),
      // Ohne Firma: nur über den Menschen.
      mandat('mand-5', 'Privatkunde', 'Begleitung Einzel', { kontaktIds: ['c-paul'] }),
      // Am eingeschränkten Kontakt: findet sich nie.
      mandat('mand-6', 'Gunda Sperrfeld', 'Stilles Mandat', { kontaktIds: ['c-gunda'] }),
    ],
  });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  await (await import('@/lib/agenten/spur-server')).spurWarten();
  rmSync(ordner, { recursive: true, force: true });
});

// ══ 1 · Mandat über den Kundennamen ══════════════════════════════════════════════════════════════════════════════════════════════════
describe('1 · Mandat über den Kunden finden — nur eindeutig, nur sichtbar', () => {
  const wer = { person: 'anna', sicht: 'business' as const };
  const w = (s: string) => { const x = gegenstandBefehl(s, 'business'); if (!x) throw new Error(`nicht erkannt: ${s}`); return x; };
  let G: typeof import('@/lib/manni/befehle-gegenstand-server');
  let S: typeof import('@/lib/manni/buehne-datensatz-server');
  beforeAll(async () => { G = await import('@/lib/manni/befehle-gegenstand-server'); S = await import('@/lib/manni/buehne-datensatz-server'); });

  it('Kundenname am Mandat, die EINE Firma, der EINE Kontakt — die Antwort trägt nur die Kennung', async () => {
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Beispiel GmbH'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-1' } });
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Solo Werk KG'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-4' } });
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Paul Einzel'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-5' } });
    // Der eigene Titel gewinnt weiter.
    expect(await G.gegenstandAufloesen(w('Starte das Mandat Sprint Herbst'), wer)).toEqual({ ablauf: 'mandat-start', eingabe: { mandat: 'mand-1' } });
  });
  it('mehrdeutig, unbekannt, Art. 18, andere Sicht, fremder Haushalt → nichts (immer dasselbe null)', async () => {
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Musterwerk Nord AG'), wer)).toBeNull();
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Unbekannt AG'), wer)).toBeNull();
    expect(await G.gegenstandAufloesen(w('Starte das Onboarding für Gunda Sperrfeld'), wer)).toBeNull();
    expect(await S.mandateZuKunde('fall', 'Gunda Sperrfeld', wer)).toEqual([]);
    expect(await S.mandateZuKunde('fall', 'Beispiel GmbH', { person: 'anna', sicht: 'privat' })).toEqual([]);
    expect(await S.mandateZuKunde('fall', 'Beispiel GmbH', { person: 'fremd', sicht: 'business' })).toEqual([]);
    expect(await S.mandateZuKunde('fall', 'Beispiel GmbH', { person: null, sicht: 'business' })).toEqual([]);
    expect(await S.mandateZuKunde('fall', '   ', wer)).toEqual([]);
  });
  it('mehrere Treffer über den TITEL → es wird nicht über den Kunden weitergesucht', async () => {
    // „Retainer Nord“ trifft genau mand-2 (genauer Titel) — „Retainer“ zwei Mandate: dann nichts, auch wenn ein Kunde so hieße.
    expect((await S.datensatzSuchenMitKunde('fall', 'Retainer Nord', wer))?.kennung).toBe('mand-2');
    expect(await S.datensatzSuchenMitKunde('fall', 'Retainer', wer)).toBeNull();
    // Andere Arten bekommen den Umweg nie.
    expect(await S.datensatzSuchenMitKunde('firma', 'Sprint Herbst', wer)).toBeNull();
  });
  it('„öffne Mandat <Kunde>“ nutzt denselben Weg; ans Modell geht nur die Art', async () => {
    const ziele = await S.oeffnenAufloesen('öffne Mandat Beispiel GmbH', { person: 'anna', sicht: 'business', nurBusiness: false });
    expect(ziele).toHaveLength(1);
    expect(ziele![0].neutral).toBe('Mandat');
    expect(ziele![0].ziel.href).toContain('mand-1');
    expect(await S.oeffnenAufloesen('öffne Mandat Musterwerk Nord AG', { person: 'anna', sicht: 'business', nurBusiness: false })).toBeNull();
  });
  it('rein: `nachNamen` — erst genau, dann „alle Wörter kommen vor“', () => {
    const l = [{ t: 'Beispiel GmbH' }, { t: 'Beispiel Holding GmbH' }];
    expect(S.nachNamen(l, x => x.t, 'beispiel gmbh')).toEqual([{ t: 'Beispiel GmbH' }]);
    expect(S.nachNamen(l, x => x.t, 'Holding')).toEqual([{ t: 'Beispiel Holding GmbH' }]);
    expect(S.nachNamen(l, x => x.t, '')).toEqual([]);
  });
});

// ══ 2 + 3 · Research ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('2 + 3 · Research: Hinweis statt Ergebnis ist ein Fehlschlag; über einen Head bleibt das Ergebnis als Karte liegen', () => {
  let A: typeof import('@/lib/manni/agenten');
  beforeAll(async () => { A = await import('@/lib/manni/agenten'); });

  it('ein Hinweis der Route („kein Schlüssel“, „gerade nicht“, kein Thema) → ok:false, ohne `research` (also ohne Karte)', async () => {
    for (const antwort of [
      { reply: 'Konnte gerade nicht recherchieren — versuch es nochmal.' },
      { reply: 'Der KI-Zugang fehlt noch. Dann recherchiere ich mit Quellen für dich.', needsKey: true },
      { reply: 'Sag mir, was ich recherchieren soll.' },
    ]) {
      research = antwort;
      const l = await A.runAgent('research', 'Marktlage Beispielbranche', 'http://test', 'anna');
      expect(l.ok, antwort.reply).toBe(false);
      expect(l.research, antwort.reply).toBeUndefined();
      expect(l.text).toContain(A.RESEARCH_NICHT_GELAUFEN);
      expect(l.text).not.toContain('RESEARCH-ERGEBNIS');
      // Ohne Schlüssel ist es eine Entscheidung — die Warteschlange reiht nicht neu ein.
      expect(!!l.endgueltig).toBe(antwort.needsKey === true);
    }
  });
  it('ein wirklich gelaufener Research bleibt ein Erfolg mit vollem Ergebnis', async () => {
    research = { reply: 'Erfundener Befund. Quelle: beispiel.invalid', webUsed: true };
    const l = await A.runAgent('research', 'Marktlage Beispielbranche', 'http://test', 'anna');
    expect(l).toMatchObject({ ok: true, research: { thema: 'Marktlage Beispielbranche', web: true } });
    research = { reply: 'Erfundener Befund ohne Web.', webUsed: false };
    expect((await A.runAgent('research', 'Thema', 'http://test', 'anna')).research).toMatchObject({ web: false });
  });
  it('`fach_agent` eines Heads legt die Notiz-Karte wie der direkte Research — nur nach einem Erfolg, Satz außerhalb der Kapsel', () => {
    const code = ohneKommentare(lies('lib/agenten/delegation.ts'));
    const fall = code.slice(code.indexOf("case 'fach_agent'"), code.indexOf('default: return { text: \'Nicht angeboten.\''));
    expect(fall).toContain('if (l.ok && l.research)');
    expect(fall).toMatch(/researchNotizVorschlagen\(l\.research, \{ origin: ctx\.origin, person, bereich: ctx\.head\.bereich, sicht: ctx\.head\.bereich \}\)/);
    // Der Satz zur Karte hängt HINTER dem gekapselten Ergebnis — nie darin.
    expect(fall).toContain("`${quelle ? fremd(quelle, l.text) : l.text}${karte?.satz ?");
    // Die Karte selbst: über notiz_anlegen als Vorschlag, mit der Marke „fremd gelesen“ — nie direkt ins Brain.
    const notiz = ohneKommentare(lies('lib/manni/research-notiz.ts'));
    expect(notiz).toMatch(/fuehreAus\('notiz_anlegen'[\s\S]*vorschlagen: true[\s\S]*fremdGelesen: true/);
  });
  it('die Karte landet im Bereich des Heads (Business) und gehört der auslösenden Person', async () => {
    await stapelLeeren();
    const { researchNotizVorschlagen } = await import('@/lib/manni/research-notiz');
    const k = await researchNotizVorschlagen({ thema: 'Beispielthema', text: 'Erfundener Befund.', web: true }, { origin: 'http://test', person: 'anna', bereich: 'business', sicht: 'business' });
    expect(k.vorschlagIds).toHaveLength(1);
    const v = await (await import('@/lib/manni/stapel')).hole(k.vorschlagIds[0]);
    expect(v).toMatchObject({ werkzeug: 'notiz_anlegen', status: 'offen', person: 'anna', bereich: 'business', fremdGelesen: true });
    // Die Warteschlange gibt den Bereich der Lauf-Spur mit (sonst Klärfach).
    expect(ohneKommentare(lies('app/api/manni/auftraege/lauf/route.ts'))).toContain('...(spurBereich ? { bereich: spurBereich, sicht: spurBereich } : {})');
  });
});

// ══ 4 · Tasten 1–9 ══════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('4 · Tasten 1–9 an der Schritt-Leiste', () => {
  const s = (id: string, zustand: AblaufSchritt['zustand']): AblaufSchritt => ({ id, titel: id, zustand });
  const ablauf = (art: string, schritte: AblaufSchritt[], stelle = 0) => ({ art, schritte, stelle, zustand: 'laeuft' as const });
  const frei = { zusatz: false, imFeld: false, dialog: false, laeuft: false };

  it('Ziffern nur an direkten internen Zügen, in der Reihenfolge der Leiste — nie „→ Karte“, nie über Manni, nie am Abschluss oder wartend', () => {
    for (const art of ABLAUF_ARTEN) {
      for (const schritt of ['k1', 'top3', 'bilanz', 'start', 'r-x', 'befinden', 'dankbar', 'gut']) {
        const jetzt = zuegeFuer(ablauf(art.art, [s(schritt, 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]));
        const tasten = zugTasten(jetzt);
        expect(tasten.size).toBeLessThanOrEqual(9);
        for (const k of jetzt.knoepfe) {
          const direkt = k.weg === 'zug' && k.wirkung === 'direkt';
          if (!direkt) expect(tasten.has(k.id), `${art.art} · ${k.id}`).toBe(false);
        }
        expect(Array.from(tasten.values())).toEqual(Array.from({ length: tasten.size }, (_x, i) => String(i + 1)));
      }
      const ende = zuegeFuer(ablauf(art.art, [s('k1', 'fertig'), s(ABSCHLUSS_SCHRITT, 'laeuft')], 1));
      expect(zugTasten(ende).size, `${art.art} Abschluss`).toBe(0);
      const wartet = zuegeFuer(ablauf(art.art, [s('k1', 'wartet_ja'), s(ABSCHLUSS_SCHRITT, 'offen')]));
      expect(zugTasten(wartet).size, `${art.art} wartet`).toBe(0);
    }
    const ph = zuegeFuer(ablauf('power-hour', [s('k1', 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]));
    expect(zugFuerTaste({ key: '1', ...frei }, ph)?.id).toBe('nicht_erreicht');
    expect(zugFuerTaste({ key: '3', ...frei }, ph)?.id).toBe('gespraech');
    // „Sperre“ (über Manni, kaum umkehrbar) trägt keine Ziffer.
    expect(zugTasten(ph).has('sperre')).toBe(false);
    const fl = zuegeFuer(ablauf('forderungs-lauf', [s('k1', 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]));
    expect(zugTasten(fl).has('mahnen')).toBe(false);
    expect(zugTasten(fl).has('bezahlt')).toBe(false);
  });
  it('nie beim Tippen, mit Zusatztaste, über einem Dialog, während ein Zug läuft, bei anderen Tasten', () => {
    const ph = zuegeFuer(ablauf('power-hour', [s('k1', 'laeuft'), s(ABSCHLUSS_SCHRITT, 'offen')]));
    for (const lage of [{ imFeld: true }, { zusatz: true }, { dialog: true }, { laeuft: true }]) expect(zugFuerTaste({ key: '1', ...frei, ...lage }, ph)).toBeNull();
    for (const key of ['0', 'a', 'Enter', '10', ' ', 'j', 'n']) expect(zugFuerTaste({ key, ...frei }, ph), key).toBeNull();
    expect(zugFuerTaste({ key: '9', ...frei }, ph)).toBeNull(); // so viele direkte Züge gibt es dort nicht
  });
  it('die Leiste fragt nur diese Regel und tut, was der Klick tut', () => {
    const c = ohneKommentare(lies('components/os/manni/SchrittZuege.tsx'));
    expect(c).toContain('zugFuerTaste({');
    expect(c).toMatch(/imFeld: !!z && \(z\.isContentEditable \|\| \['INPUT', 'TEXTAREA', 'SELECT'\]\.includes\(z\.tagName\)\)/);
    expect(c).toMatch(/zusatz: e\.metaKey \|\| e\.ctrlKey \|\| e\.altKey \|\| e\.shiftKey \|\| e\.repeat/);
    expect(c).toContain('void tastenStand.current.klick(k);');
    // Kein zweiter Schreibweg: geschrieben wird weiter nur in `senden` über die Route mit Stand.
    expect(c.match(/method: 'POST'/g)).toHaveLength(1);
    expect(c).toContain("body: JSON.stringify({ aktion: 'weiter', space: modus, id: ablauf.id, stand: ablauf.stand, schritt: zugEingabe(k, eingaben) })");
  });
});

// ══ 5 · Qualifizierung: Antworten als Formular ═════════════════════════════════════════════════════════════════════════════════════
describe('5 · Qualifizierung — Antwortfelder an der Leiste', () => {
  const antworten = ABLAUF_ZUEGE['qualifizierung-runde'].find(k => k.id === 'antworten') as ZugDirekt;
  const FELDER: ZugFeld[] = [
    { pfad: 'stufen.bedarf', wort: 'Bedarf', art: 'wahl', optionen: [{ wert: 'hoch', wort: 'Hoch' }, { wert: 'kein', wort: 'Kein' }], vorgabe: 'hoch' },
    { pfad: 'stufen.budget', wort: 'Budget', art: 'wahl', optionen: [{ wert: 'ja', wort: 'Ja' }, { wert: 'nein', wort: 'Nein' }] },
  ];

  it('Katalog: ein direkter Zug `setze` mit Feldern vom Server — kein fester Lead, keine feste Frage', () => {
    expect(antworten).toMatchObject({ weg: 'zug', wirkung: 'direkt', eingabe: { aktion: 'setze' }, felderVomServer: true, mindestensEins: true });
    expect(ablaufArt('qualifizierung-runde')!.aktionen).toContain('setze');
    expect(zugMitFeld(antworten)).toBe(true);
    expect(Object.keys(antworten.eingabe)).toEqual(['aktion']);
    // Nur diese Art holt Felder vom Server — und sie kann sie liefern.
    const mit = Object.entries(ABLAUF_ZUEGE).flatMap(([art, z]) => z.filter(k => k.weg === 'zug' && k.felderVomServer).map(k => `${art}:${k.id}`));
    expect(mit).toEqual(['qualifizierung-runde:antworten']);
    expect(typeof ablaufArt('qualifizierung-runde')!.felder).toBe('function');
  });
  it('rein: nur Geändertes geht mit, „geprüft“ als true, mindestens eine Angabe, nur Antworten aus der Liste', () => {
    const z = zugMitServerFeldern(antworten, FELDER);
    expect(zugPruefen(z, {}, '2026-12-19')).toMatch(/mindestens eine Angabe/);
    // Die Vorgabe unverändert zählt nicht als Angabe.
    expect(zugPruefen(z, { 'stufen.bedarf': 'hoch' }, '2026-12-19')).toMatch(/mindestens eine Angabe/);
    expect(zugPruefen(z, { 'stufen.budget': 'vielleicht' }, '2026-12-19')).toMatch(/diese Antwort gibt es nicht/);
    expect(zugEingabe(z, { 'stufen.bedarf': 'hoch', 'stufen.budget': 'ja' })).toEqual({ aktion: 'setze', stufen: { budget: 'ja' } });
    expect(zugEingabe(z, { 'stufen.bedarf': 'kein', geprueft: 'ja' })).toEqual({ aktion: 'setze', stufen: { bedarf: 'kein' }, geprueft: true });
    expect(zugPruefen(z, { geprueft: 'ja' }, '2026-12-19')).toBeNull();
    expect(zugEingabe(z, { geprueft: '' })).toEqual({ aktion: 'setze' });
  });

  describe('Server: Felder nur für den eigenen laufenden Ablauf, Fragen aus den eigenen Einstellungen', () => {
    let route: { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
    let id = '';
    const hole = async (person: string, q: string, kopf = sitzung(person)) => { const r = await route.GET(new Request(`http://test/api/manni/ablauf?${q}`, { headers: kopf })); return { status: r.status, d: await r.json() as Record<string, unknown> }; };
    beforeAll(async () => {
      route = (await import('@/app/api/manni/ablauf/route')) as unknown as typeof route;
      const r = await kern.ablaufStarten('anna', 'business', 'qualifizierung-runde', {});
      if (!r.ok) throw new Error(`nicht gestartet: ${r.fehler}`);
      id = r.ablauf.id;
    });
    afterAll(async () => { await kern.ablaufSchritt('anna', 'business', id, { aktion: 'abbrechen' }); });

    it('liefert je Frage eine Wahl mit den Stufen der Einstellungen; festgehalten wird über den normalen Zug', async () => {
      const r = await hole('anna', `space=business&id=${id}&felder=antworten`);
      expect(r.status).toBe(200);
      const felder = r.d.felder as ZugFeld[];
      const { standardScoring } = await import('@/lib/crm/scoring');
      const fragen = standardScoring().sales.teile.flatMap(t => t.kriterien).filter(x => x.quelle === 'frage');
      expect(felder.map(f => f.pfad)).toEqual(fragen.map(f => `stufen.${f.id}`));
      expect(felder.every(f => f.art === 'wahl' && (f.optionen ?? []).length > 0)).toBe(true);
      expect(felder[0].optionen!.map(o => o.wert)).toEqual(fragen[0].stufen.map(st => st.id));
      // Die Antwort trägt keinen Namen und keine Adresse des Leads.
      expect(JSON.stringify(r.d)).not.toMatch(/Vorname|example\.invalid/);

      // Ein Klick „festhalten“: derselbe Zug wie im Gespräch, aus der Sitzung, mit Stand.
      const a = await kern.ablaufHolen('anna', 'business', id);
      if (!a.ok) throw new Error(a.fehler);
      const zug = zugMitServerFeldern(antworten, felder);
      const eingabe = zugEingabe(zug, { [felder[0].pfad]: felder[0].optionen![0].wert });
      const p = await route.POST(new Request('http://test/api/manni/ablauf', { method: 'POST', headers: sitzung('anna'), body: JSON.stringify({ aktion: 'weiter', space: 'business', id, stand: a.ablauf.stand, schritt: eingabe }) }));
      expect(p.status).toBe(200);
      // Danach steht die Antwort als Vorgabe da.
      const nach = await hole('anna', `space=business&id=${id}&felder=antworten`);
      expect((nach.d.felder as ZugFeld[])[0].vorgabe).toBe(felder[0].optionen![0].wert);
    });
    it('andere Person, andere Sicht, fremder Haushalt, unbekannter Zug → nichts', async () => {
      expect((await hole('bernd', `space=business&id=${id}&felder=antworten`)).status).toBe(404);
      expect((await hole('anna', `space=privat&id=${id}&felder=antworten`)).status).toBe(404);
      expect((await hole('fremd', `space=business&id=${id}&felder=antworten`)).status).toBe(403);
      expect((await hole('anna', `space=business&id=${id}&felder=geprueft`)).status).toBe(404);
      expect((await hole('anna', `space=business&id=${id}&felder=raus`)).status).toBe(404);
      expect((await hole('anna', `id=${id}&felder=antworten`)).status).toBe(400);
    });
  });
});

// ══ 6 · „Als Nächstes“ ═════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('6 · „Als Nächstes“ nach einem Ablauf', () => {
  it('Regel: Kandidaten sind Arten desselben Bereichs, starten ohne Gegenstand und lehnen ohne Arbeit selbst ab; nie die Art selbst', () => {
    for (const [art, kandidaten] of Object.entries(NACH_ABLAUF)) {
      const a = ablaufArt(art);
      expect(a, art).toBeTruthy();
      expect(kandidaten.length, art).toBeLessThanOrEqual(3);
      expect(kandidaten, art).not.toContain(art);
      for (const k of kandidaten) {
        expect(ablaufArt(k)?.bereich, `${art} → ${k}`).toBe(a!.bereich);
        expect(OHNE_ARBEIT_KEIN_START, `${art} → ${k}`).toContain(k);
      }
    }
    for (const k of OHNE_ARBEIT_KEIN_START) {
      expect(ablaufArt(k), k).toBeTruthy();
      // Die Art lehnt den Start von selbst ab, wenn nichts zu tun ist — sonst wäre der Vorschlag leer.
      const datei = k.replace(/-privat$/, '');
      expect(lies(`lib/ablauf/arten/${datei}.ts`), k).toMatch(/nichts gestartet|Nichts gestartet/);
    }
    expect(kandidatenNach('power-hour')).toEqual(['followup-runde', 'qualifizierung-runde']);
    expect(kandidatenNach('power-hour', ['followup-runde'])).toEqual(['qualifizierung-runde']);
    expect(kandidatenNach('gibt-es-nicht')).toEqual([]);
    expect(naechsterSatz({ titel: 'Follow-up-Runde', anzahl: 1 })).toBe('Follow-up-Runde — 1 Eintrag wartet');
  });

  describe('Server: der erste Kandidat, der wirklich starten würde — startet nichts', () => {
    const fertig = (id: string, art: string, zustand: Ablauf['zustand'] = 'fertig', person = 'anna'): Ablauf => ({
      id, art, bereich: 'business', person, titel: art, zustand, schritte: [], stelle: 0, daten: {}, start: `${HEUTE}T08:00:00.000Z`, geaendert: `${HEUTE}T09:00:00.000Z`, ende: `${HEUTE}T09:00:00.000Z`,
    });
    const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
    beforeEach(async () => {
      await stapelLeeren();
      await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [fertig('ab-11111111', 'power-hour'), fertig('ab-22222222', 'tag-starten'), fertig('ab-33333333', 'power-hour', 'abgebrochen'), fertig('ab-44444444', 'power-hour', 'fertig', 'bernd')] });
    });

    it('nach der Power Hour: kein Follow-up fällig → die Qualifizierungsrunde (Leads sind dran); nichts wird gestartet', async () => {
      const r = await kern.naechsterAblaufFuer('anna', 'business', 'ab-11111111');
      expect(r).toMatchObject({ ok: true, naechstes: { art: 'qualifizierung-runde', bereich: 'business', titel: 'Qualifizierungsrunde' } });
      if (r.ok) expect(r.naechstes!.anzahl).toBeGreaterThan(0);
      expect(JSON.stringify(r)).not.toMatch(/Vorname|example\.invalid|c-eins/);
      expect((await roh()).filter(a => a.zustand === 'laeuft' || a.zustand === 'wartet')).toHaveLength(0);
      // Läuft die Art schon, wird sie nicht noch einmal vorgeschlagen.
      const s = await kern.ablaufStarten('anna', 'business', 'qualifizierung-runde', {});
      if (!s.ok) throw new Error(s.fehler);
      expect(await kern.naechsterAblaufFuer('anna', 'business', 'ab-11111111')).toMatchObject({ ok: true, naechstes: null });
      await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'abbrechen' });
    });
    it('nach „Tag starten“: nichts in Inbox und Stapel → kein Vorschlag; liegt eine Karte, der Freigaben-Durchgang', async () => {
      expect(await kern.naechsterAblaufFuer('anna', 'business', 'ab-22222222')).toMatchObject({ ok: true, naechstes: null });
      const { lege } = await import('@/lib/manni/stapel');
      await lege({ werkzeug: 'create_task', gruppe: 'aufgaben', titel: 'Aufgabe anlegen', nachher: 'Erfundene Aufgabe', eingabe: { titel: 'Erfundene Aufgabe' }, person: 'anna', quelle: 'gespraech' }, { gespraech: 'business' });
      expect(await kern.naechsterAblaufFuer('anna', 'business', 'ab-22222222')).toMatchObject({ ok: true, naechstes: { art: 'freigaben-durchgang', anzahl: 1 } });
    });
    it('abgebrochen → kein Vorschlag; fremder Ablauf, andere Sicht, fremder Haushalt → 404/403', async () => {
      expect(await kern.naechsterAblaufFuer('anna', 'business', 'ab-33333333')).toMatchObject({ ok: true, naechstes: null });
      expect(await kern.naechsterAblaufFuer('anna', 'business', 'ab-44444444')).toMatchObject({ ok: false, status: 404 });
      expect(await kern.naechsterAblaufFuer('anna', 'privat', 'ab-11111111')).toMatchObject({ ok: false, status: 404 });
      expect(await kern.naechsterAblaufFuer('fremd', 'business', 'ab-11111111')).toMatchObject({ ok: false, status: 403 });
      expect(await kern.naechsterAblaufFuer(null, 'business', 'ab-11111111')).toMatchObject({ ok: false, status: 401 });
    });
    it('die Route antwortet nur lesend; die Leiste startet erst per Klick über den vorhandenen Weg', async () => {
      const route = (await import('@/app/api/manni/ablauf/route')) as unknown as { GET: (r: Request) => Promise<Response> };
      const r = await route.GET(new Request('http://test/api/manni/ablauf?space=business&id=ab-11111111&naechstes=1', { headers: sitzung('anna') }));
      expect(r.status).toBe(200);
      expect((await r.json() as { naechstes: { art: string } }).naechstes.art).toBe('qualifizierung-runde');
      const leiste = ohneKommentare(lies('components/os/manni/SchrittLeiste.tsx'));
      expect(leiste).toContain('ablaufPerKnopf(modus, n.art)');
      // Kein Start ohne Klick: `ablaufPerKnopf` steht nur im onClick des Knopfs.
      expect(leiste.match(/ablaufPerKnopf\(/g)).toHaveLength(1);
      expect(leiste).toMatch(/onClick=\{async \(\) => \{ setMeldung\(''\); const r = await ablaufPerKnopf\(modus, n\.art\)/);
      expect(leiste).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(/);
    });
  });
});

// ══ 7 · Termin: frei genannte Adresse ══════════════════════════════════════════════════════════════════════════════════════════════
describe('7 · Termin — frei genannte Adresse nur wörtlich aus dem Satz der Person, nur als Karte nach außen', () => {
  const NEU = () => ({ aktion: 'anlegen', titel: 'Erstgespräch', date: tag(2), startMin: 600, dauerMin: 45 });
  const vor = async (eingabe: Record<string, unknown>, opt: Record<string, unknown> = {}) => (await import('@/lib/manni/ausfuehren')).fuehreAus('termin_vorbereiten', eingabe, 'http://test', { person: 'anna', sicht: 'business', ...opt });
  const karten = async () => (await (await import('@/lib/manni/stapel')).lies()).filter(v => v.werkzeug === 'termin_vorbereiten');
  const ja = async (id: string, kopf: Record<string, string>) => {
    const s = await import('@/lib/manni/stapel');
    const { POST } = await import('@/app/api/manni/stapel/route');
    const r = await POST(new Request('http://test/api/manni/stapel', { method: 'POST', headers: kopf, body: JSON.stringify({ id, entscheidung: 'freigeben', stand: s.vorschlagStand((await s.hole(id))!) }) }));
    return { status: r.status, json: await r.json() as Record<string, unknown> };
  };
  beforeEach(async () => { await stapelLeeren(); kalender.aufrufe.length = 0; });

  it('rein: Adressen aus dem Satz — klein, ohne Doppelte, nur gültige Form, mit Deckel', () => {
    expect(adressenImSatz('Lade bitte Neu.Person@Example.invalid ein, und neu.person@example.invalid.')).toEqual(['neu.person@example.invalid']);
    expect(adressenImSatz('ohne adresse')).toEqual([]);
    expect(adressenImSatz(null)).toEqual([]);
    expect(adressenImSatz(Array.from({ length: 20 }, (_x, i) => `p${i}@example.invalid`).join(' '))).toHaveLength(ADRESSEN_IM_SATZ_MAX);
    for (const a of ['a@b', 'a..b@example.invalid', '@example.invalid', 'a b@example.invalid', 'a@-example.invalid', 'A@example.invalid', `${'x'.repeat(260)}@example.invalid`]) expect(adresseGueltig(a), a).toBe(false);
    expect(adresseGueltig('a.b+c@sub.example.invalid')).toBe(true);
    expect(adresseStehtImSatz('a@example.invalid', ['a@example.invalid'])).toBe(true);
    expect(adresseStehtImSatz('a@example.invalid', undefined)).toBe(false);
    expect(adresseStehtImSatz('b@example.invalid', ['a@example.invalid'])).toBe(false);
  });
  it('steht die Adresse im Satz der Person → Karte „aussen“, Adresse und „frei genannt“ sichtbar; hinaus erst mit dem Klick aus der Sitzung', async () => {
    const l = await vor({ ...NEU(), adressen: ['Neu@Example.invalid'] }, { zoe: { adressen: ['neu@example.invalid'] } });
    expect(l.gestapelt).toBe(true);
    const [v] = await karten();
    expect(v).toMatchObject({ rechte: 'aussen', bereich: 'business', person: 'anna', eingabe: { gaeste: [{ email: 'neu@example.invalid', frei: true }] } });
    expect(v.nachher).toContain('neu@example.invalid (frei genannte Adresse — nicht aus der Kartei)');
    expect(v.titel).not.toContain('@');
    expect(kalender.aufrufe).toHaveLength(0);
    // Über den Dienstweg (auch mit Person) geht nichts hinaus.
    expect((await ja(v.id, dienst('anna'))).status).toBeGreaterThanOrEqual(400);
    expect(kalender.aufrufe).toHaveLength(0);
    // Der Klick der Person: die Route bekommt die Adresse und die Bestätigung — ohne Dienstschlüssel.
    expect((await ja(v.id, sitzung('anna'))).status).toBe(200);
    expect(kalender.aufrufe).toHaveLength(1);
    expect(kalender.aufrufe[0]).toMatchObject({ methode: 'POST', body: { gaeste: [{ email: 'neu@example.invalid' }], einladungBestaetigt: true } });
    expect(kalender.aufrufe[0].kopf['x-make-key']).toBeUndefined();
    expect(kalender.aufrufe[0].kopf['x-make-user']).toBe('anna');
  });
  it('nicht im Satz, ohne Gespräch, ungültige Form, zu viele → abgelehnt, keine Karte', async () => {
    const faelle: [Record<string, unknown>, Record<string, unknown>][] = [
      [{ adressen: ['erfunden@example.invalid'] }, { zoe: { adressen: ['neu@example.invalid'] } }],
      [{ adressen: ['neu@example.invalid'] }, {}],
      [{ adressen: ['neu@example.invalid'] }, { zoe: { fremdGelesen: true } }],
      [{ adressen: ['kein-at-zeichen'] }, { zoe: { adressen: ['kein-at-zeichen'] } }],
      [{ adressen: 'neu@example.invalid' }, { zoe: { adressen: ['neu@example.invalid'] } }],
      [{ adressen: Array.from({ length: 9 }, (_x, i) => `p${i}@example.invalid`) }, { zoe: { adressen: Array.from({ length: 9 }, (_x, i) => `p${i}@example.invalid`) } }],
    ];
    for (const [eingabe, opt] of faelle) {
      const l = await vor({ ...NEU(), ...eingabe }, opt);
      expect(l.ok, JSON.stringify(eingabe)).toBe(false);
      expect(l.ergebnis.klasse, JSON.stringify(eingabe)).toBe('eingabe');
    }
    expect(await karten()).toHaveLength(0);
    // Der Satz nennt die Regel — und nie eine Adresse, die das Modell genannt hat.
    const l = await vor({ ...NEU(), adressen: ['erfunden@example.invalid'] }, { zoe: { adressen: [] } });
    expect(l.text).toContain('nicht wörtlich in der Nachricht der Person');
    expect(l.text).not.toContain('erfunden@example.invalid');
  });
  it('Art. 18: die Adresse eines eingeschränkten Kontakts wird nie eingeladen — auch frei genannt, ohne Namen im Satz', async () => {
    const l = await vor({ ...NEU(), adressen: ['gunda@example.invalid'] }, { zoe: { adressen: ['gunda@example.invalid'] } });
    expect(l).toMatchObject({ ok: false, ergebnis: { klasse: 'sperre' } });
    expect(l.text).not.toMatch(/Gunda|Sperrfeld|gunda@/);
    expect(await karten()).toHaveLength(0);
  });
  it('gehört die Adresse zu genau einem Kontakt, hängt er an der Einladung (Business) — in Privat bleibt sie frei', async () => {
    await vor({ ...NEU(), adressen: ['paul@example.invalid'] }, { zoe: { adressen: ['paul@example.invalid'] } });
    expect((await karten())[0].eingabe).toMatchObject({ gaeste: [{ email: 'paul@example.invalid', kontaktId: 'c-paul' }] });
    await stapelLeeren();
    await vor({ ...NEU(), adressen: ['paul@example.invalid'] }, { sicht: 'privat', zoe: { adressen: ['paul@example.invalid'] } });
    const [v] = await karten();
    expect(v).toMatchObject({ bereich: 'privat', rechte: 'aussen', eingabe: { gaeste: [{ email: 'paul@example.invalid', frei: true }] } });
    expect((v.eingabe.gaeste as { kontaktId?: string }[])[0].kontaktId).toBeUndefined();
  });
  it('die Adressen des Zugs liest nur der Server aus der Nachricht der Person — nie aus der Eingabe des Modells', () => {
    const kimmi = ohneKommentare(lies('app/api/kimmi/route.ts'));
    expect(kimmi).toContain('const adressenDesZugs = adressenImSatz(message);');
    expect(kimmi).toContain("const message = String(payload.message ?? '').trim();");
    expect(kimmi).toContain('...(adressenDesZugs.length ? { adressen: adressenDesZugs } : {})');
    // `adressen` im Kontext setzt sonst niemand (kein Head-Lauf, keine Warteschlange, kein Kanal mit eigenem Weg).
    const andere = ['lib/agenten/delegation.ts', 'lib/agenten/gespraech.ts', 'lib/agenten/schleife.ts', 'app/api/manni/auftraege/lauf/route.ts', 'lib/manni/stapel-arten.ts'];
    for (const f of andere) expect(ohneKommentare(lies(f)), f).not.toMatch(/zoe: \{[^}]*adressen/);
    // Bei der Freigabe aus dem Stapel gibt `fuehreAus` den Gesprächs-Kontext nicht weiter.
    expect(ohneKommentare(lies('lib/manni/ausfuehren.ts'))).toContain('...(opt.zoe && !opt.erzwingen ? { zoe: opt.zoe } : {})');
    // Das Schema begrenzt Zahl und Länge; die Beschreibung nennt die Regel.
    const def = lies('lib/manni/termin-werkzeug.ts');
    expect(def).toContain("adressen: { type: 'array', maxItems: TEILNEHMER_MAX, items: { type: 'string', maxLength: 254 }");
  });
});

// ══ Weitere Assists ════════════════════════════════════════════════════════════════════════════════════════════════════════════════
describe('Schnellwahl „Morgen / In einer Woche“ und Vorlagen in der „/“-Liste', () => {
  it('Schnellwahl nur an Tag-Feldern in die Zukunft; mit genau einem Feld geht der Zug sofort', () => {
    const verschieben = ABLAUF_ZUEGE['followup-runde'].find(k => k.id === 'verschieben') as ZugDirekt;
    expect(schnellTage(verschieben.felder![0], '2026-12-31')).toEqual([{ wort: 'Morgen', tag: '2027-01-01' }, { wort: 'In einer Woche', tag: '2027-01-07' }]);
    expect(schnellSendet(verschieben)).toBe(true);
    expect(zugPruefen(verschieben, { faellig: '2027-01-01' }, '2026-12-31')).toBeNull();
    expect(zugEingabe(verschieben, { faellig: '2027-01-01' })).toEqual({ aktion: 'verschieben', faellig: '2027-01-01' });
    const gespraech = ABLAUF_ZUEGE['power-hour'].find(k => k.id === 'gespraech') as ZugDirekt;
    expect(schnellSendet(gespraech)).toBe(false);
    expect(schnellTage({ pfad: 'notiz', wort: 'Notiz', art: 'text' }, '2026-12-31')).toEqual([]);
    expect(schnellTage({ pfad: 'am', wort: 'Am', art: 'tag', bis: 'heute' }, '2026-12-31')).toEqual([]);
    // Jeder Tag der Schnellwahl besteht die Prüfung des Felds (ab heute bzw. ab morgen).
    for (const zuege of Object.values(ABLAUF_ZUEGE)) for (const k of zuege) {
      if (k.weg !== 'zug') continue;
      for (const f of k.felder ?? []) for (const t of schnellTage(f, '2026-12-31')) expect(t.tag > '2026-12-31', `${k.id} · ${f.pfad}`).toBe(true);
    }
  });
  it('Vorlagen: jede wird mit einem Namen als ihre Art erkannt, nur im Business; das Dock füllt nur vor', () => {
    expect(gegenstandVorlagen('privat')).toEqual([]);
    expect(gegenstandVorlagen(null)).toEqual([]);
    for (const v of GEGENSTAND_VORLAGEN.business) {
      expect(gegenstandBefehl(`${v.anfang}Beispiel Nord${v.ende}`, 'business'), v.id).toMatchObject({ ablauf: v.ablauf, name: 'Beispiel Nord' });
      // Ohne Namen ist die Vorlage kein Befehl — ein versehentliches Enter startet nichts.
      expect(gegenstandBefehl(`${v.anfang}${v.ende}`.trim(), 'business'), v.id).toBeNull();
      expect(ablaufArt(v.ablauf)?.bereich).toBe('business');
    }
    const dock = ohneKommentare(lies('components/os/manni/ManniDock.tsx'));
    expect(dock).toContain("if (b.art === 'vorlage') {");
    const zweig = dock.slice(dock.indexOf("if (b.art === 'vorlage') {"), dock.indexOf("if (b.art === 'frage') { void frag(b.wert); return; }"));
    expect(zweig).toContain('setEingabe(text);');
    expect(zweig).not.toContain('frag(');
  });
});
