// ─── Ablauf-Kern: Befunde der Gegenprüfung 18.12. ──────────────────────────────────────────────────────────────────────────────────────────
// 1 · Werbesperre-Karten tragen die Rechteklasse `loeschen` → nie per Kanal (Telegram/WhatsApp) oder Wort, nur Klick aus der Sitzung mit Stand.
// 2 · Jede Karte trägt die Gegenprobe `schritt`; rückt der Ablauf weiter, trifft ihr Ja nie den nächsten Eintrag (409, nichts geändert).
// 3 · Ein Schritt, dessen Karte abgelehnt wurde, hängt nicht: derselbe Zug lässt sich neu vorschlagen.
// 4 · Ein doppelter Zug wirkt nicht doppelt (Wiederholung → 409; „steht schon“ → nichts neu angelegt).
// 5 · `mitFreigaben` wertet nur Karten der aktuellen Stelle; Pipeline-Summen auf den Cent.
// Eigener Datenordner, erfundene Personen (`@example.invalid`), kein Netz, kein Modell.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';
import type { Kontakt } from '@/lib/make-one/crm';
import type { CrmBestand } from '@/lib/crm/typen';
import { teamWieKonten } from './fixtures/team-konten';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-gegen-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-gegenpruefung', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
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
import { POWER_HOUR_ART, phDaten } from '@/lib/ablauf/arten/power-hour';
import { mitFreigaben, schrittGegenprobe, wartendLoesen, wiederholterZug, WIEDERHOLUNG_MS } from '@/lib/ablauf/regeln';
import { freigabeWegPruefen } from '@/lib/manni/freigabe-schutz';
import { stapelRoh, stapelLeeren } from './stapel-hilfe';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
let HEUTE = '';
const echtesFetch = globalThis.fetch;
const vor = (n: number) => { const d = new Date(`${HEUTE}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
const k = (id: string, x: Partial<Kontakt> = {}): Kontakt => ({
  id: `c-${id}`, vorname: `Vorname${id}`, nachname: 'Beispiel', firma: 'Beispiel GmbH', eignung: '', prio: '', stufe: 'gespraech', aktivitaeten: [], importiertAm: vor(200), geaendertAm: vor(200),
  besitzer: 'anna', telefon: '+49 30 0000000', email: `${id}@example.invalid`, letzterKontakt: vor(30),
  naechsterSchritt: { text: `Rückmeldung an ${id}`, datum: vor(1) },
  ...x,
} as Kontakt);
const crmLeer = (): CrmBestand => ({ firmen: [], chancen: [], mandate: [], leistungen: [], events: [], teilnahmen: [], sitzungen: [], antraege: [], verarbeitungen: [], segmente: [], beitraege: [], newsletter: [], kampagnen: [], followups: [], angebote: [] } as unknown as CrmBestand);
const ZIELE = () => ({
  tag: [], woche: [], monat: [], jahr: [],
  quartal: [
    { id: 'z-eins', titel: 'Ziel eins', fortschritt: 10, space: 'business', rang: 1 },
    { id: 'z-zwei', titel: 'Ziel zwei', fortschritt: 20, space: 'business', rang: 2 },
  ],
  fokus: {},
});

const saat = async () => {
  await db.saveJson('kontakte', { kontakte: [k('eins'), k('zwei'), k('drei')] });
  await db.saveJson('crm', crmLeer());
  await db.saveJson('ziele', ZIELE());
  await db.saveJson('meilensteine', { meilensteine: [] });
  await stapelLeeren();
  for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] });
  hops.length = 0;
};
const roh = async () => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName('haus', 'business')))?.ablaeufe ?? [];
const kontakt = async (id: string) => (await db.loadJson<{ kontakte: Kontakt[] }>('kontakte'))!.kontakte.find(x => x.id === id)!;
const starten = async (art = POWER_HOUR_ART, eingabe: Record<string, unknown> = {}) => { const r = await kern.ablaufStarten('anna', 'business', art, eingabe); if (!r.ok) throw new Error(r.fehler); return r.ablauf; };
const aktHops = () => hops.filter(h => h.pfad === '/api/crm/aktivitaet');
const karte = async (id: string) => (await stapelRoh()).vorschlaege.find(v => v.id === id)!;

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  HEUTE = (await import('@/lib/zeit')).localDay();
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied')], einladungen: [] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await (await import('@/lib/agenten/spur-server')).spurWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true });
});

describe('Befund 1 · Werbesperre nur per Klick aus der eigenen Sitzung', () => {
  it('Power Hour: die Sperr-Karte trägt `loeschen` — Kanal-Ja und Wort-Ja abgelehnt, Klick mit Stand frei', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    if (!r.ok || !r.vorschlagId) throw new Error('keine Karte');
    const v = await karte(r.vorschlagId);
    expect(v).toMatchObject({ rechte: 'loeschen', eingabe: { schritt: 'k1' } });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 'x', kanal: 'telegram' })).toMatchObject({ status: 403, code: 'nur-sitzung' });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 'x', kanal: 'whatsapp' })).toMatchObject({ status: 403, code: 'nur-sitzung' });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: 'x' })).toMatchObject({ status: 409, code: 'nur-klick' });
    expect(freigabeWegPruefen(v, { dienst: true, per: 'klick', stand: 'x' })).toMatchObject({ status: 403 });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: null })).toMatchObject({ code: 'stand-fehlt' });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 'x' })).toBeNull();
    // Ein gewöhnliches Ergebnis bleibt intern (per Wort/Kanal freigebbar wie bisher).
    expect(freigabeWegPruefen({ werkzeug: 'ablauf_weiter', rechte: 'intern', eingabe: {} }, { dienst: false, per: 'wort', stand: null })).toBeNull();
  });
  it('zugAlsKarte (Follow-up-/Netzwerk-Runde): `rechte` geht an die Karte, die Gegenprobe des Schritts kommt aus dem Kontext', async () => {
    await stapelLeeren();
    const { zugAlsKarte } = await import('@/lib/ablauf/zug-karte');
    const z = await zugAlsKarte({ person: 'anna', haushalt: 'haus', heute: HEUTE, jetzt: new Date().toISOString(), schritt: 'n2' }, {
      ablaufId: 'ab-12345678-test', titel: 'Werbesperre setzen', nachher: 'Sperre', eingabe: { aktion: 'ergebnis', ergebnis: 'sperre' }, zusatz: 'wartet', meldung: v => v, rechte: 'loeschen',
    });
    if (!z.ok) throw new Error(z.fehler);
    const v = await karte(z.vorschlagId!);
    expect(v).toMatchObject({ rechte: 'loeschen', eingabe: { ablauf: 'ab-12345678-test', schritt: 'n2', ergebnis: 'sperre' } });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'wort', stand: 'x' })).toMatchObject({ code: 'nur-klick' });
    expect(freigabeWegPruefen(v, { dienst: false, per: 'klick', stand: 'x', kanal: 'telegram' })).toMatchObject({ code: 'nur-sitzung' });
  });
  it('Follow-up- und Netzwerk-Runde setzen `loeschen` nur für die Sperre (Quelltext-Wächter)', async () => {
    const fs = await import('node:fs');
    for (const p of ['lib/ablauf/arten/followup-runde.ts', 'lib/ablauf/arten/netzwerk-runde.ts']) {
      expect(fs.readFileSync(p, 'utf8')).toMatch(/ergebnis === 'sperre' \? \{ rechte: 'loeschen' as const \}/);
    }
  });
});

describe('Befund 2 · Karten mit Gegenprobe treffen nie den nächsten Eintrag', () => {
  it('rein: abweichende Gegenprobe → 409, passende oder fehlende → ok', () => {
    const a = { schritte: [{ id: 'k1', titel: 'x', zustand: 'fertig' as const }, { id: 'k2', titel: 'y', zustand: 'laeuft' as const }], stelle: 1 };
    expect(schrittGegenprobe(a, { schritt: 'k1' })).toMatchObject({ ok: false, status: 409 });
    expect(schrittGegenprobe(a, { schritt: 'k2' })).toEqual({ ok: true });
    expect(schrittGegenprobe(a, {})).toEqual({ ok: true });
  });
  it('Power Hour: Karte für Kontakt A, Ablauf rückt (Klick „überspringen“) zu B, Ja → 409, B unverändert, keine Aktivität', async () => {
    await saat();
    const a = await starten();
    const d = phDaten(a);
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    if (!r.ok || !r.vorschlagId) throw new Error('keine Karte');
    const v = await karte(r.vorschlagId);
    expect((await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ueberspringen' }, { sitzung: true })).ok).toBe(true);
    const ja = await kern.ablaufSchritt('anna', 'business', a.id, v.eingabe as { aktion: string }, { freigegebenVon: 'anna', vorschlagId: v.id as string });
    expect(ja).toMatchObject({ ok: false, status: 409 });
    expect(aktHops()).toHaveLength(0);
    for (const x of d.karten) expect((await kontakt(x.kontaktId)).werbesperre).toBeUndefined();
    const jetzt = (await roh())[0];
    expect(jetzt.stelle).toBe(1);
    expect(jetzt.schritte[1]).toMatchObject({ zustand: 'laeuft' });
  });
  it('Ziele-Review: Fortschritt-Karte für Ziel 1, Ablauf rückt zu Ziel 2, Ja → 409, Ziel 2 unverändert', async () => {
    await saat();
    const a = await starten('ziele-review', { horizont: 'quartal' });
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', fortschritt: 80 });
    if (!r.ok || !r.vorschlagId) throw new Error('keine Karte');
    const v = await karte(r.vorschlagId);
    expect(v.eingabe).toMatchObject({ schritt: a.schritte[0].id, fortschritt: 80 });
    expect((await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ueberspringen' }, { sitzung: true })).ok).toBe(true);
    const ja = await kern.ablaufSchritt('anna', 'business', a.id, v.eingabe as { aktion: string }, { freigegebenVon: 'anna', vorschlagId: v.id as string });
    expect(ja).toMatchObject({ ok: false, status: 409 });
    const ziele = (await db.loadJson<ReturnType<typeof ZIELE>>('ziele'))!.quartal;
    expect(ziele.map(z => z.fortschritt).sort()).toEqual([10, 20]);
    expect(hops.filter(h => h.pfad === '/api/state/ziele' && h.methode === 'PATCH')).toHaveLength(0);
  });
  it('Hülle: ein Zug `ablauf_weiter` als Karte bekommt Ablauf + Gegenprobe des aktuellen Schritts', async () => {
    await saat();
    const a = await starten();
    const { ablaufKarteGegenprobe } = await import('@/lib/manni/ablauf-werkzeuge');
    expect(await ablaufKarteGegenprobe({ aktion: 'ergebnis', ergebnis: 'mailbox' }, 'anna', 'business')).toEqual({ aktion: 'ergebnis', ergebnis: 'mailbox', ablauf: a.id, schritt: 'k1' });
    // Was das Modell angegeben hat, bleibt; ohne Bereich/Person unverändert.
    expect(await ablaufKarteGegenprobe({ aktion: 'ergebnis', schritt: 'k9' }, 'anna', 'business')).toMatchObject({ schritt: 'k9' });
    expect(await ablaufKarteGegenprobe({ aktion: 'ergebnis' }, 'anna', null)).toEqual({ aktion: 'ergebnis' });
  });
});

describe('Befund 3 · abgelehnte Karte lässt den Schritt nicht hängen', () => {
  it('rein: wartet_ja mit „weg“ → läuft wieder ohne Karte; lebt/unbekannt → bleibt', () => {
    const a = { id: 'ab-12345678', art: 'x', bereich: 'business' as const, person: 'anna', titel: 't', zustand: 'wartet' as const, stelle: 0, daten: {}, start: '', geaendert: '', schritte: [{ id: 's1', titel: 't', zustand: 'wartet_ja' as const, vorschlagId: 'v-abcd' }] };
    expect(wartendLoesen(a, 'weg')).toMatchObject({ zustand: 'laeuft', schritte: [{ id: 's1', zustand: 'laeuft' }] });
    expect(wartendLoesen(a, 'weg').schritte[0].vorschlagId).toBeUndefined();
    expect(wartendLoesen(a, 'lebt')).toBe(a);
    expect(wartendLoesen(a, 'unbekannt')).toBe(a);
  });
  it('Power Hour: Karte abgelehnt → derselbe Zug wird neu vorgeschlagen (neue Karte), ohne Klick wirkt nichts', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    if (!r.ok || !r.vorschlagId) throw new Error('keine Karte');
    // Solange die Karte offen ist, legt derselbe Zug keine zweite an.
    const nochmal = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    expect(nochmal).toMatchObject({ ok: true, vorschlagId: r.vorschlagId });
    const { entscheide } = await import('@/lib/manni/stapel');
    await entscheide(r.vorschlagId, 'abgelehnt', { von: 'anna' });
    const neu = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    expect(neu.ok).toBe(true);
    if (!neu.ok) return;
    expect(neu.vorschlagId).toMatch(/^v-/);
    expect(neu.vorschlagId).not.toBe(r.vorschlagId);
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: neu.vorschlagId });
    expect(aktHops()).toHaveLength(0);
  });
  it('Power Hour: Karte abgelehnt → ein anderes Ergebnis wirkt direkt, der Schritt wird fertig', async () => {
    await saat();
    const a = await starten();
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'sperre' });
    if (!r.ok || !r.vorschlagId) throw new Error('keine Karte');
    await (await import('@/lib/manni/stapel')).entscheide(r.vorschlagId, 'abgelehnt', { von: 'anna' });
    const w = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', schritt: 'k1' });
    expect(w).toMatchObject({ ok: true });
    expect(aktHops()).toHaveLength(1);
    expect((await roh())[0]).toMatchObject({ stelle: 1, zustand: 'laeuft' });
    expect((await roh())[0].schritte[0]).toMatchObject({ zustand: 'fertig' });
  });
});

describe('Befund 4 · ein doppelter Zug wirkt nicht doppelt', () => {
  it('rein: dieselbe Eingabe gleich noch einmal an einem späteren Schritt → 409; mit Gegenprobe oder nach Ablauf der Frist → ok', () => {
    const at = '2026-12-18T10:00:00.000Z';
    const a = { schritte: [{ id: 'k1', titel: 'x', zustand: 'fertig' as const }, { id: 'k2', titel: 'y', zustand: 'laeuft' as const }], stelle: 1, letzterZug: { fp: 'f', schritt: 'k1', at } };
    expect(wiederholterZug(a, 'f', {}, '2026-12-18T10:01:00.000Z')).toMatchObject({ ok: false, status: 409 });
    expect(wiederholterZug(a, 'g', {}, '2026-12-18T10:01:00.000Z')).toEqual({ ok: true });
    expect(wiederholterZug(a, 'f', { schritt: 'k2' }, '2026-12-18T10:01:00.000Z')).toEqual({ ok: true });
    expect(wiederholterZug(a, 'f', {}, new Date(Date.parse(at) + WIEDERHOLUNG_MS + 1000).toISOString())).toEqual({ ok: true });
  });
  it('Power Hour: zweimal derselbe Zug → eine Aktivität; mit Gegenprobe ebenso', async () => {
    await saat();
    const a = await starten();
    const zug = { aktion: 'ergebnis', ergebnis: 'mailbox' };
    expect((await kern.ablaufSchritt('anna', 'business', a.id, zug)).ok).toBe(true);
    expect(await kern.ablaufSchritt('anna', 'business', a.id, zug)).toMatchObject({ ok: false, status: 409 });
    expect(aktHops()).toHaveLength(1);
    expect((await roh())[0].stelle).toBe(1);
    // Mit Gegenprobe: die Wiederholung des Zugs für k2 trifft nach dem Weiterrücken nicht k3.
    const mit = { aktion: 'ergebnis', ergebnis: 'nicht_erreicht', schritt: 'k2' };
    expect((await kern.ablaufSchritt('anna', 'business', a.id, mit)).ok).toBe(true);
    expect(await kern.ablaufSchritt('anna', 'business', a.id, mit)).toMatchObject({ ok: false, status: 409 });
    expect(aktHops()).toHaveLength(2);
    // Ausdrücklich für den aktuellen Schritt gemeint (Gegenprobe k3): wirkt.
    expect((await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'nicht_erreicht', schritt: 'k3' })).ok).toBe(true);
    expect(aktHops()).toHaveLength(3);
  });
  it('Power Hour: Abbruch zwischen Wirkung und Festschreiben → die Wiederholung legt keine zweite Aktivität an', async () => {
    await saat();
    const a = await starten();
    const vorher = await roh();
    expect((await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', schritt: 'k1' })).ok).toBe(true);
    // Der Ablauf steht wieder wie vor dem Zug (das Festschreiben ging verloren), die Aktivität steht schon am Kontakt.
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: vorher });
    const erste = phDaten(a).karten[0].kontaktId;
    const n = (await kontakt(erste)).aktivitaeten!.length;
    hops.length = 0;
    const r = await kern.ablaufSchritt('anna', 'business', a.id, { aktion: 'ergebnis', ergebnis: 'mailbox', schritt: 'k1' });
    expect(r).toMatchObject({ ok: true });
    expect(aktHops()).toHaveLength(0);
    expect((await kontakt(erste)).aktivitaeten!.length).toBe(n);
    expect((await roh())[0]).toMatchObject({ stelle: 1 });
  });
  it('Termine vorbereiten: steht die Aufgabe zum Termin schon, wird keine zweite angelegt', async () => {
    await saat();
    const tag = HEUTE;
    await db.saveJson('tasks', { tasks: [{ id: 't-vorhanden', title: `Termin vorbereiten: ${tag} 10:00`, dueDate: tag, status: 'done', priority: 'high', owner: 'anna', space: 'business', createdAt: `${tag}T08:00:00.000Z`, updatedAt: `${tag}T08:00:00.000Z` }], projects: [] });
    const { TERMIN_VORBEREITEN } = await import('@/lib/ablauf/arten/termin-vorbereiten');
    const a: Ablauf = {
      id: 'ab-12345678-tv', art: 'termin-vorbereiten', bereich: 'business', person: 'anna', titel: 'Termine', zustand: 'laeuft', stelle: 0, start: '', geaendert: '',
      daten: { von: tag, termine: [{ schluessel: 'uid-1', tag, uhr: '10:00', kontaktId: 'c-eins' }] },
      schritte: [{ id: 't1', titel: 'Termin 1', zustand: 'laeuft' }, { id: 'abschluss', titel: 'Abschluss', zustand: 'offen' }],
    };
    const r = await TERMIN_VORBEREITEN.weiter(a, { aktion: 'ergebnis' }, { person: 'anna', haushalt: 'haus', heute: tag, jetzt: new Date().toISOString(), schritt: 't1' });
    expect(r).toMatchObject({ ok: true, schritt: 'fertig' });
    expect(hops.filter(h => h.pfad === '/api/tasks/create')).toHaveLength(0);
    if (r.ok) expect((r.daten as { termine: { aufgabe?: string }[] }).termine[0].aufgabe).toBe('t-vorhanden');
  });
});

describe('Befund 5 · Anzeige und Beträge', () => {
  it('mitFreigaben wertet nur Karten der aktuellen Stelle als wartend', () => {
    const a: Ablauf = { id: 'ab-12345678', art: 'x', bereich: 'business', person: 'anna', titel: 't', zustand: 'laeuft', stelle: 1, daten: {}, start: '', geaendert: '',
      schritte: [{ id: 's1', titel: 't', zustand: 'fertig' }, { id: 's2', titel: 't', zustand: 'laeuft' }] };
    const fremd = mitFreigaben(a, [{ id: 'v-alt1', werkzeug: 'ablauf_weiter', eingabe: { ablauf: a.id, schritt: 's1' } }]);
    expect(fremd.schritte[1].zustand).toBe('laeuft');
    const hier = mitFreigaben(a, [{ id: 'v-neu1', werkzeug: 'ablauf_weiter', eingabe: { ablauf: a.id, schritt: 's2' } }]);
    expect(hier.schritte[1]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: 'v-neu1' });
    // Altbestand ohne Gegenprobe: wie bisher.
    expect(mitFreigaben(a, [{ id: 'v-ohne', werkzeug: 'ablauf_weiter', eingabe: { ablauf: a.id } }]).schritte[1].zustand).toBe('wartet_ja');
  });
  it('Pipeline-Review rechnet Summen nicht mehr auf ganze Euro (Quelltext-Wächter)', async () => {
    const s = (await import('node:fs')).readFileSync('lib/ablauf/arten/pipeline-review.ts', 'utf8');
    expect(s).not.toMatch(/Math\.round\(p\.(offen|gewichtet)\)/);
    expect(s).toMatch(/euroText\(/);
  });
});
