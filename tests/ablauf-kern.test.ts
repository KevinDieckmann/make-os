// ─── Ablauf-Kern (18.12., Vision Control F1): Übergänge, Grenzen, Stand/409, Trennung Privat/Business, Zugang, Konto, Löschfrist ─────────────
// Der Kern kennt keine Fachlogik — hier läuft er mit zwei Prüf-Arten (eine je Bereich). Eigener Datenordner, erfundene Konten, kein Netz.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-ablauf-kern-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_KEY: 'pruef-schluessel-ablauf-kern', MAKE_OS_KI_VORGABE: 'kompatibel', MAKE_OS_BRAIN_INDEX: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});
vi.mock('@/lib/meldungen/melden', () => ({ melde: async () => {} }));
// Zwei Prüf-Arten statt des Katalogs: `pruef-b` (Business) und `pruef-p` (Privat), je drei Schritte.
vi.mock('@/lib/ablauf/arten', () => {
  const art = (name: string, bereich: 'business' | 'privat') => ({
    art: name, bereich, titel: `Prüf ${bereich}`, beschreibung: 'Prüf-Art', aktionen: ['weiter', 'ja', 'fehler', 'abschliessen', 'riesig'], kategorien: [],
    schritteFuer: async (s: { eingabe: Record<string, unknown> }) => (s.eingabe.leer ? { ok: false, status: 409, fehler: 'nichts zu tun' } : {
      ok: true, schritte: Array.from({ length: Number(s.eingabe.schritte ?? 3) }, (_, i) => ({ id: `s${i + 1}`, titel: `Schritt ${i + 1}`, ziel: { seite: 'aufgabe', kennung: `t-${i + 1}` } })), daten: { marke: `MARKE-${bereich.toUpperCase()}` },
    }),
    weiter: async (_a: unknown, e: { aktion: string }) => (
      e.aktion === 'weiter' ? { ok: true, schritt: 'fertig', meldung: 'erledigt' }
      : e.aktion === 'ja' ? { ok: true, schritt: 'wartet_ja', vorschlagId: 'v-pruef-0001', meldung: 'wartet' }
      : e.aktion === 'fehler' ? { ok: true, schritt: 'fehler', meldung: 'fehler' }
      : e.aktion === 'riesig' ? { ok: true, daten: { x: 'y'.repeat(30_000) }, meldung: 'zu groß' }
      : { ok: true, fertig: true, meldung: 'fertig' }),
  });
  const ARTEN = [art('pruef-b', 'business'), art('pruef-p', 'privat')];
  return {
    ABLAUF_ARTEN: ARTEN,
    ablaufArt: (n: unknown) => ARTEN.find(a => a.art === n) ?? null,
    artenImBereich: (b: string) => ARTEN.filter(a => a.bereich === b),
    artKurz: (a: { art: string; bereich: string; titel: string; beschreibung: string; aktionen: string[] }) => ({ art: a.art, bereich: a.bereich, titel: a.titel, beschreibung: a.beschreibung, aktionen: a.aktionen }),
  };
});

import { ABLAUF_GRENZEN, ABLAEUFE_MUSTER, ablaeufeName, type Ablauf } from '@/lib/ablauf/typen';
import {
  ABLAUF_UEBERGAENGE, SCHRITT_UEBERGAENGE, abbrechen, ablaufPruefen, ablaufUebergangErlaubt, mitFreigaben, nachFrist, neuerAblauf, ohnePerson, schrittUebergangErlaubt,
  sichtDerPerson, startErlaubt, zugAnwenden,
} from '@/lib/ablauf/regeln';

let db: typeof import('@/lib/store/local-db');
let kern: typeof import('@/lib/ablauf/server');
const echtesFetch = globalThis.fetch;
const JETZT = '2026-12-18T10:00:00.000Z';

beforeAll(async () => {
  globalThis.fetch = (async () => { throw new Error('Netz im Test gesperrt'); }) as typeof fetch;
  db = await import('@/lib/store/local-db');
  kern = await import('@/lib/ablauf/server');
  const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', mehr: Record<string, unknown> = {}) => ({ id, speicher, email: `${speicher}@example.invalid`, name: speicher, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus', ...mehr });
  await db.saveJson('konten', { konten: [
    konto('k1', 'anna', 'inhaber'), konto('k2', 'bernd', 'mitglied'), konto('k3', 'fremd', 'mitglied', { haushalt: 'anderes-haus' }),
    konto('k4', 'partner', 'mitglied', { finanzRecht: 'business' }),
  ], einladungen: [] });
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  rmSync(ordner, { recursive: true, force: true });
});

const roh = async (bereich: 'business' | 'privat', haushalt = 'haus') => (await db.loadJson<{ ablaeufe: Ablauf[] }>(ablaeufeName(haushalt, bereich)))?.ablaeufe ?? [];
const leeren = async () => { for (const b of ['business', 'privat'] as const) await db.saveJson(ablaeufeName('haus', b), { ablaeufe: [] }); };
const bau = (id: string, person = 'anna', n = 3): Ablauf => {
  const r = neuerAblauf({ id, art: { art: 'pruef-b', titel: 'Prüf' }, bereich: 'business', person, jetzt: JETZT, anfang: { schritte: Array.from({ length: n }, (_, i) => ({ id: `s${i + 1}`, titel: `Schritt ${i + 1}` })), daten: {} } });
  if (!r.ok) throw new Error(r.fehler);
  return r.ablauf;
};

describe('Regeln (rein): Übergänge', () => {
  it('Ablauf: fertig und abgebrochen sind endgültig', () => {
    expect(ABLAUF_UEBERGAENGE.fertig).toEqual([]);
    expect(ABLAUF_UEBERGAENGE.abgebrochen).toEqual([]);
    expect(ablaufUebergangErlaubt('laeuft', 'wartet')).toBe(true);
    expect(ablaufUebergangErlaubt('wartet', 'laeuft')).toBe(true);
    expect(ablaufUebergangErlaubt('fertig', 'laeuft')).toBe(false);
  });
  it('Schritt: fertig und übersprungen sind endgültig, ein Fehler lässt sich wiederholen', () => {
    expect(SCHRITT_UEBERGAENGE.fertig).toEqual([]);
    expect(SCHRITT_UEBERGAENGE.uebersprungen).toEqual([]);
    expect(schrittUebergangErlaubt('offen', 'fertig')).toBe(false);
    expect(schrittUebergangErlaubt('laeuft', 'wartet_ja')).toBe(true);
    expect(schrittUebergangErlaubt('fehler', 'laeuft')).toBe(true);
  });
  it('neuer Ablauf: erster Schritt läuft, die anderen sind offen', () => {
    const a = bau('ab-regel-00000001');
    expect(a.schritte.map(s => s.zustand)).toEqual(['laeuft', 'offen', 'offen']);
    expect(a).toMatchObject({ zustand: 'laeuft', stelle: 0, start: JETZT, geaendert: JETZT });
    expect(neuerAblauf({ id: 'falsch', art: { art: 'x', titel: 'X' }, bereich: 'business', person: 'anna', jetzt: JETZT, anfang: { schritte: [{ id: 's1', titel: 'S' }], daten: {} } }).ok).toBe(false);
  });
  it('ein Zug rückt weiter: fertig → der nächste offene läuft; am Ende ist kein Schritt mehr offen', () => {
    let a = bau('ab-regel-00000002');
    for (let i = 0; i < 3; i++) { const r = zugAnwenden(a, { schritt: 'fertig', meldung: '' }, JETZT); expect(r.ok).toBe(true); if (r.ok) a = r.ablauf; }
    expect(a.schritte.map(s => s.zustand)).toEqual(['fertig', 'fertig', 'fertig']);
    expect(a.stelle).toBe(3);
    expect(a.zustand).toBe('laeuft'); // erst „fertig“ der Art schließt ab
    expect(zugAnwenden(a, { schritt: 'fertig', meldung: '' }, JETZT)).toMatchObject({ ok: false, status: 409 });
    const zu = zugAnwenden(a, { fertig: true, meldung: '' }, JETZT);
    expect(zu.ok && zu.ablauf).toMatchObject({ zustand: 'fertig', ende: JETZT });
  });
  it('wartet_ja hält den Ablauf auf „wartet“ und braucht die Kennung der Karte; danach geht es weiter', () => {
    const a = bau('ab-regel-00000003');
    expect(zugAnwenden(a, { schritt: 'wartet_ja', meldung: '' }, JETZT)).toMatchObject({ ok: false, status: 400 });
    const w = zugAnwenden(a, { schritt: 'wartet_ja', vorschlagId: 'v-1234', meldung: '' }, JETZT);
    expect(w.ok && w.ablauf).toMatchObject({ zustand: 'wartet', stelle: 0 });
    expect(w.ok && w.ablauf.schritte[0]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: 'v-1234' });
    const f = w.ok ? zugAnwenden(w.ablauf, { schritt: 'fertig', meldung: '' }, JETZT) : w;
    expect(f.ok && f.ablauf).toMatchObject({ zustand: 'laeuft', stelle: 1 });
    expect(f.ok && f.ablauf.schritte[0].vorschlagId).toBeUndefined();
  });
  it('fertig mitten im Ablauf: offene Schritte gelten als übersprungen, der Abschluss-Schritt als erledigt', () => {
    const a = bau('ab-regel-00000004');
    const r = zugAnwenden(a, { fertig: true, abschlussSchritt: 's3', meldung: '' }, JETZT);
    expect(r.ok && r.ablauf.schritte.map(s => s.zustand)).toEqual(['uebersprungen', 'uebersprungen', 'fertig']);
    expect(r.ok && zugAnwenden(r.ablauf, { schritt: 'fertig', meldung: '' }, JETZT)).toMatchObject({ ok: false, status: 409 });
  });
  it('abbrechen: Erledigtes bleibt, der Rest ist übersprungen; ein zweites Mal 409', () => {
    const a = bau('ab-regel-00000005');
    const e = zugAnwenden(a, { schritt: 'fertig', meldung: '' }, JETZT);
    const r = e.ok ? abbrechen(e.ablauf, JETZT) : e;
    expect(r.ok && r.ablauf.schritte.map(s => s.zustand)).toEqual(['fertig', 'uebersprungen', 'uebersprungen']);
    expect(r.ok && r.ablauf).toMatchObject({ zustand: 'abgebrochen', ende: JETZT });
    expect(r.ok && abbrechen(r.ablauf, JETZT)).toMatchObject({ ok: false, status: 409 });
  });
});

describe('Regeln (rein): Grenzen — nichts wird still gekürzt', () => {
  it('höchstens drei laufende je Person, je Art einer', () => {
    const drei = ['a', 'b', 'c'].map((x, i) => ({ ...bau(`ab-grenze-0000000${i}`), art: x }));
    expect(startErlaubt(drei, 'anna', 'd')).toMatchObject({ ok: false, status: 409 });
    expect(startErlaubt(drei, 'bernd', 'd').ok).toBe(true); // die Grenze gilt je Person
    expect(startErlaubt(drei.slice(0, 2), 'anna', 'a')).toMatchObject({ ok: false, status: 409 }); // dieselbe Art läuft schon
    expect(startErlaubt(drei.slice(0, 2), 'anna', 'd').ok).toBe(true);
    const beendet = drei.map(a => ({ ...a, zustand: 'fertig' as const }));
    expect(startErlaubt(beendet, 'anna', 'a').ok).toBe(true);
  });
  it('zu viele Schritte, zu lange Texte, zu große Daten → 413 mit Satz', () => {
    const viele = Array.from({ length: ABLAUF_GRENZEN.schritte + 1 }, (_, i) => ({ id: `s${i}`, titel: 'S', zustand: 'offen' as const }));
    expect(ablaufPruefen({ titel: 'T', schritte: viele, daten: {} })).toMatchObject({ ok: false, status: 413 });
    expect(ablaufPruefen({ titel: 'T'.repeat(ABLAUF_GRENZEN.titel + 1), schritte: viele.slice(0, 1), daten: {} })).toMatchObject({ ok: false, status: 413 });
    expect(ablaufPruefen({ titel: 'T', schritte: [{ id: 's', titel: 'S', zusatz: 'z'.repeat(ABLAUF_GRENZEN.zusatz + 1), zustand: 'offen' }], daten: {} })).toMatchObject({ ok: false, status: 413 });
    expect(ablaufPruefen({ titel: 'T', schritte: viele.slice(0, 1), daten: { x: 'y'.repeat(ABLAUF_GRENZEN.datenZeichen) } })).toMatchObject({ ok: false, status: 413 });
    expect(ablaufPruefen({ titel: 'T', schritte: [], daten: {} })).toMatchObject({ ok: false, status: 400 });
    expect(ablaufPruefen({ titel: 'T', schritte: [viele[0], viele[0]], daten: {} })).toMatchObject({ ok: false, status: 400 });
  });
  it('Sicht der Person: nur eigene, laufende und die letzten beendeten — mit der Zahl der weiteren', () => {
    const liste: Ablauf[] = [
      bau('ab-sicht-000000001'), bau('ab-sicht-000000002', 'bernd'),
      ...Array.from({ length: 12 }, (_, i) => ({ ...bau(`ab-sicht-0000001${String(i).padStart(2, '0')}`), zustand: 'fertig' as const, ende: `2026-12-${String(i + 1).padStart(2, '0')}T08:00:00.000Z` })),
    ];
    const s = sichtDerPerson(liste, 'anna');
    expect(s.laufend.map(a => a.id)).toEqual(['ab-sicht-000000001']);
    expect(s.beendet).toHaveLength(ABLAUF_GRENZEN.beendetZeigen);
    expect(s.beendet[0].ende).toBe('2026-12-12T08:00:00.000Z');
    expect(s.weitereBeendet).toBe(2);
    expect(sichtDerPerson(liste, 'bernd')).toMatchObject({ laufend: [{ id: 'ab-sicht-000000002' }], beendet: [], weitereBeendet: 0 });
  });
  it('Freigaben abgleichen: abgelehnte Karte → der Schritt läuft wieder; offene Karte der Hülle → wartet auf Ja', () => {
    const a = bau('ab-freigabe-0000001');
    const w = zugAnwenden(a, { schritt: 'wartet_ja', vorschlagId: 'v-1', meldung: '' }, JETZT);
    if (!w.ok) throw new Error('x');
    expect(mitFreigaben(w.ablauf, [{ id: 'v-1', werkzeug: 'ablauf_weiter' }]).schritte[0].zustand).toBe('wartet_ja');
    const zurueck = mitFreigaben(w.ablauf, []);
    expect(zurueck).toMatchObject({ zustand: 'laeuft' });
    expect(zurueck.schritte[0]).toEqual({ id: 's1', titel: 'Schritt 1', zustand: 'laeuft' });
    const huelle = mitFreigaben(a, [{ id: 'v-9', werkzeug: 'ablauf_weiter', eingabe: { ablauf: a.id } }, { id: 'v-8', werkzeug: 'ablauf_weiter', eingabe: { ablauf: 'ab-anderer-000001' } }]);
    expect(huelle).toMatchObject({ zustand: 'wartet' });
    expect(huelle.schritte[0]).toMatchObject({ zustand: 'wartet_ja', vorschlagId: 'v-9' });
    expect(mitFreigaben(a, [{ id: 'v-8', werkzeug: 'crm_vorschlag', eingabe: { ablauf: a.id } }])).toBe(a);
  });
  it('Löschfrist: nur BEENDETE vor der Grenze fallen weg — laufende nie; Konto löschen nimmt nur die eigenen', () => {
    const alt = { ...bau('ab-frist-00000001'), zustand: 'fertig' as const, ende: '2026-08-01T10:00:00.000Z' };
    const jung = { ...bau('ab-frist-00000002'), zustand: 'abgebrochen' as const, ende: '2026-12-01T10:00:00.000Z' };
    const laeuftAlt = { ...bau('ab-frist-00000003'), start: '2026-01-01T10:00:00.000Z', geaendert: '2026-01-01T10:00:00.000Z' };
    const r = nachFrist([alt, jung, laeuftAlt], '2026-09-19');
    expect(r.weg).toBe(1);
    expect(r.bleiben.map(a => a.id)).toEqual(['ab-frist-00000002', 'ab-frist-00000003']);
    expect(ohnePerson([alt, { ...jung, person: 'bernd' }], 'anna')).toMatchObject({ weg: 1, bleiben: [{ person: 'bernd' }] });
  });
});

describe('Schreibstelle: starten, weiter, Stand/409, Grenzen', () => {
  it('startet im Bestand des Bereichs und des Haushalts — Kennung ab-<uuid>, erster Schritt läuft', async () => {
    await leeren();
    const r = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.ablauf.id).toMatch(/^ab-[a-z0-9-]{8,60}$/);
    expect(r.ablauf).toMatchObject({ art: 'pruef-b', bereich: 'business', person: 'anna', zustand: 'laeuft', stelle: 0 });
    expect(typeof r.ablauf.stand).toBe('string');
    expect((await roh('business')).map(a => a.id)).toEqual([r.ablauf.id]);
    expect(await roh('privat')).toEqual([]);
    expect((await roh('business'))[0]).not.toHaveProperty('stand'); // der Stand wird nie gespeichert
    expect(ABLAEUFE_MUSTER.test(ablaeufeName('haus', 'business'))).toBe(true);
  });
  it('dieselbe Art ein zweites Mal → 409 mit dem laufenden Ablauf; die Art lehnt ab → nichts gespeichert', async () => {
    const z = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    expect(z).toMatchObject({ ok: false, status: 409 });
    expect(!z.ok && z.ablauf?.art).toBe('pruef-b');
    await leeren();
    expect(await kern.ablaufStarten('anna', 'business', 'pruef-b', { leer: true })).toMatchObject({ ok: false, status: 409, fehler: 'nichts zu tun' });
    expect(await kern.ablaufStarten('anna', 'business', 'gibt-es-nicht', {})).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufStarten('anna', 'business', 'pruef-b', { schritte: ABLAUF_GRENZEN.schritte + 1 })).toMatchObject({ ok: false, status: 413 });
    expect(await roh('business')).toEqual([]);
  });
  it('höchstens drei laufende je Person und Bereich (in der Sperre geprüft) — die andere Person startet trotzdem', async () => {
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: ['x1', 'x2', 'x3'].map((art, i) => ({ ...bau(`ab-voll-000000000${i}`), art })) });
    expect(await kern.ablaufStarten('anna', 'business', 'pruef-b', {})).toMatchObject({ ok: false, status: 409, fehler: expect.stringContaining('höchstens 3') });
    expect((await kern.ablaufStarten('bernd', 'business', 'pruef-b', {})).ok).toBe(true);
    expect(await roh('business')).toHaveLength(4);
  });
  it('weiter: Zug der Art wird angewendet; veralteter Stand → 409 mit dem aktuellen Ablauf, nichts geändert', async () => {
    await leeren();
    const s = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    if (!s.ok) throw new Error(s.fehler);
    const e = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'weiter' }, { stand: s.ablauf.stand });
    expect(e.ok && e.ablauf).toMatchObject({ stelle: 1, zustand: 'laeuft' });
    expect(e.ok && e.meldung).toBe('erledigt');
    const alt = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'weiter' }, { stand: s.ablauf.stand });
    expect(alt).toMatchObject({ ok: false, status: 409 });
    expect(!alt.ok && alt.ablauf?.stelle).toBe(1);
    expect((await roh('business'))[0].stelle).toBe(1);
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'gibt-es-nicht' })).toMatchObject({ ok: false, status: 400 });
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'riesig' })).toMatchObject({ ok: false, status: 413 });
    expect(await kern.ablaufSchritt('anna', 'business', 'kaputt', { aktion: 'weiter' })).toMatchObject({ ok: false, status: 400 });
  });
  it('wartet auf Ja → Fehler → abschließen; danach nimmt der Ablauf keinen Zug mehr an', async () => {
    await leeren();
    const s = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    if (!s.ok) throw new Error(s.fehler);
    const w = await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'ja' });
    expect(w.ok && w.vorschlagId).toBe('v-pruef-0001');
    expect((await roh('business'))[0]).toMatchObject({ zustand: 'wartet' });
    // Die Karte v-pruef-0001 liegt nicht (mehr) offen im Stapel → die Anzeige zeigt den Schritt wieder als laufend; gespeichert bleibt „wartet“.
    expect(w.ok && w.ablauf).toMatchObject({ zustand: 'laeuft' });
    expect((await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'fehler' })).ok).toBe(true);
    const zu = await kern.ablaufAbschliessen('anna', 'business', s.ablauf.id);
    expect(zu.ok && zu.ablauf).toMatchObject({ zustand: 'fertig' });
    expect(await kern.ablaufSchritt('anna', 'business', s.ablauf.id, { aktion: 'weiter' })).toMatchObject({ ok: false, status: 409 });
    expect(await kern.ablaufAbbrechen('anna', 'business', s.ablauf.id)).toMatchObject({ ok: false, status: 409 });
    const l = await kern.ablaeufeLesen('anna', 'business');
    expect(l.ok && [l.laufend.length, l.beendet.length]).toEqual([0, 1]);
  });
  it('abbrechen macht der Kern allein', async () => {
    await leeren();
    const s = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    if (!s.ok) throw new Error(s.fehler);
    const r = await kern.ablaufAbbrechen('anna', 'business', s.ablauf.id);
    expect(r.ok && r.ablauf).toMatchObject({ zustand: 'abgebrochen' });
    expect((await kern.ablaufStarten('anna', 'business', 'pruef-b', {})).ok).toBe(true); // danach wieder frei
  });
});

describe('Trennung und Zugang', () => {
  it('eine Art startet nur in ihrem Bereich — Privat-Art nie in Business und umgekehrt', async () => {
    await leeren();
    expect(await kern.ablaufStarten('anna', 'business', 'pruef-p', {})).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufStarten('anna', 'privat', 'pruef-b', {})).toMatchObject({ ok: false, status: 403 });
    expect(await roh('business')).toEqual([]);
    expect(await roh('privat')).toEqual([]);
  });
  it('Sicht Privat bekommt nichts aus Business und umgekehrt — getrennte Bestände, getrennte Antworten', async () => {
    await leeren();
    const b = await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    const p = await kern.ablaufStarten('anna', 'privat', 'pruef-p', {});
    if (!b.ok || !p.ok) throw new Error('start');
    const lb = await kern.ablaeufeLesen('anna', 'business'), lp = await kern.ablaeufeLesen('anna', 'privat');
    expect(JSON.stringify(lb)).toContain('MARKE-BUSINESS');
    expect(JSON.stringify(lb)).not.toContain('MARKE-PRIVAT');
    expect(JSON.stringify(lp)).toContain('MARKE-PRIVAT');
    expect(JSON.stringify(lp)).not.toContain('MARKE-BUSINESS');
    expect(JSON.stringify(await roh('business'))).not.toContain('MARKE-PRIVAT');
    expect(JSON.stringify(await roh('privat'))).not.toContain('MARKE-BUSINESS');
    // Der Ablauf des anderen Bereichs ist in dieser Sicht „nicht gefunden“ — auch nicht per Kennung.
    expect(await kern.ablaufHolen('anna', 'privat', b.ablauf.id)).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufSchritt('anna', 'business', p.ablauf.id, { aktion: 'weiter' })).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufZuletzt('anna', 'privat')).toEqual({ id: p.ablauf.id });
    expect(await kern.ablaufZuletzt('anna', null)).toBeNull();
  });
  it('nur der eigene Ablauf: eine andere Person im selben Haushalt sieht und führt ihn nicht (404)', async () => {
    const l = await kern.ablaeufeLesen('anna', 'business');
    if (!l.ok) throw new Error('lesen');
    const id = l.laufend[0].id;
    expect(await kern.ablaeufeLesen('bernd', 'business')).toMatchObject({ ok: true, laufend: [], beendet: [] });
    expect(await kern.ablaufHolen('bernd', 'business', id)).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufSchritt('bernd', 'business', id, { aktion: 'weiter' })).toMatchObject({ ok: false, status: 404 });
    expect(await kern.ablaufAbbrechen('bernd', 'business', id)).toMatchObject({ ok: false, status: 404 });
    expect((await roh('business'))[0]).toMatchObject({ zustand: 'laeuft', stelle: 0 });
  });
  it('ohne Person 401 · fremder Haushalt 403 · Konto „nur Business“ nie Privat', async () => {
    expect(await kern.ablaufZugang(null, 'business')).toMatchObject({ ok: false, status: 401 });
    expect(await kern.ablaufZugang('', 'business')).toMatchObject({ ok: false, status: 401 });
    expect(await kern.ablaufZugang('fremd', 'business')).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufZugang('niemand', 'business')).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufZugang('partner', 'business')).toMatchObject({ ok: true, haushalt: 'haus' });
    expect(await kern.ablaufZugang('partner', 'privat')).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufStarten('fremd', 'business', 'pruef-b', {})).toMatchObject({ ok: false, status: 403 });
    expect(await kern.ablaufStarten(undefined, 'business', 'pruef-b', {})).toMatchObject({ ok: false, status: 401 });
    expect(await kern.ablaufStarten('partner', 'privat', 'pruef-p', {})).toMatchObject({ ok: false, status: 403 });
  });
});

describe('Route /api/manni/ablauf', () => {
  const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
  const dienst = (p?: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, ...(p ? { 'x-make-person': p } : {}) });
  const holen = async (q: string, kopf: Record<string, string>) => { const { GET } = await import('@/app/api/manni/ablauf/route'); return GET(new Request(`http://test/api/manni/ablauf${q}`, { headers: kopf })); };
  const senden = async (body: unknown, kopf: Record<string, string>) => { const { POST } = await import('@/app/api/manni/ablauf/route'); return POST(new Request('http://test/api/manni/ablauf', { method: 'POST', headers: kopf, body: JSON.stringify(body) })); };

  it('GET ohne Bereich 400 · mit Bereich nur die Abläufe der Person in diesem Bereich + die Arten des Bereichs', async () => {
    await leeren();
    await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    await kern.ablaufStarten('anna', 'privat', 'pruef-p', {});
    await kern.ablaufStarten('bernd', 'business', 'pruef-b', {});
    expect((await holen('', sitzung('anna'))).status).toBe(400);
    expect((await holen('?space=quatsch', sitzung('anna'))).status).toBe(400);
    const b = await (await holen('?space=business', sitzung('anna'))).json();
    expect(b).toMatchObject({ ok: true, bereich: 'business', weitereBeendet: 0 });
    expect(b.laufend).toHaveLength(1);
    expect(b.laufend[0].person).toBe('anna');
    expect(b.arten.map((a: { art: string }) => a.art)).toEqual(['pruef-b']);
    expect(JSON.stringify(b)).not.toContain('MARKE-PRIVAT');
    const p = await (await holen('?space=privat', sitzung('anna'))).json();
    expect(p.arten.map((a: { art: string }) => a.art)).toEqual(['pruef-p']);
    expect(JSON.stringify(p)).not.toContain('MARKE-BUSINESS');
    expect((await holen(`?space=privat&id=${b.laufend[0].id}`, sitzung('anna'))).status).toBe(404);
    expect((await (await holen(`?space=business&id=${b.laufend[0].id}`, sitzung('anna'))).json()).ablauf.id).toBe(b.laufend[0].id);
  });
  it('fremder Haushalt 403 · Dienstweg ohne Person 403 · ohne Sitzung 403 · „nur Business“ in Privat 403', async () => {
    expect((await holen('?space=business', sitzung('fremd'))).status).toBe(403);
    expect((await holen('?space=business', dienst())).status).toBe(403);
    expect((await holen('?space=business', { 'content-type': 'application/json' })).status).toBe(403);
    expect((await holen('?space=business', dienst('fremd'))).status).toBe(403);
    expect((await holen('?space=privat', sitzung('partner'))).status).toBe(403);
    expect((await senden({ aktion: 'starten', space: 'business', art: 'pruef-b' }, sitzung('fremd'))).status).toBe(403);
    expect((await senden({ aktion: 'starten', space: 'business', art: 'pruef-b' }, dienst())).status).toBe(403);
    expect((await senden({ aktion: 'starten', space: 'privat', art: 'pruef-p' }, sitzung('partner'))).status).toBe(403);
  });
  it('POST starten · weiter mit Stand (409 bei veraltetem) · abbrechen; ohne Bereich 400; zu großer Körper 413', async () => {
    await leeren();
    expect((await senden({ aktion: 'starten', art: 'pruef-b' }, sitzung('anna'))).status).toBe(400);
    expect((await senden({ aktion: 'starten', space: 'business', art: 'pruef-p' }, sitzung('anna'))).status).toBe(403);
    const s = await (await senden({ aktion: 'starten', space: 'business', art: 'pruef-b' }, sitzung('anna'))).json();
    expect(s).toMatchObject({ ok: true, ablauf: { zustand: 'laeuft', stelle: 0 } });
    const w = await senden({ aktion: 'weiter', space: 'business', id: s.ablauf.id, stand: s.ablauf.stand, schritt: { aktion: 'weiter' } }, sitzung('anna'));
    expect(w.status).toBe(200);
    const alt = await senden({ aktion: 'weiter', space: 'business', id: s.ablauf.id, stand: s.ablauf.stand, schritt: { aktion: 'weiter' } }, sitzung('anna'));
    expect(alt.status).toBe(409);
    expect(await alt.json()).toMatchObject({ ok: false, konflikt: true, ablauf: { stelle: 1 } });
    expect((await senden({ aktion: 'weiter', space: 'business', id: s.ablauf.id }, sitzung('anna'))).status).toBe(400);
    expect((await senden({ aktion: 'weiter', space: 'business', id: s.ablauf.id, schritt: { aktion: 'weiter' } }, sitzung('bernd'))).status).toBe(404);
    expect((await senden({ aktion: 'abbrechen', space: 'business', id: s.ablauf.id }, sitzung('anna'))).status).toBe(200);
    expect((await senden({ aktion: 'quatsch', space: 'business' }, sitzung('anna'))).status).toBe(400);
    expect((await senden({ aktion: 'starten', space: 'business', art: 'pruef-b', fuell: 'x'.repeat(ABLAUF_GRENZEN.koerper + 10) }, sitzung('anna'))).status).toBe(413);
  });
  it('steht im Routen-Register und filtert selbst nach ?space= (kein Eintrag in ROUTEN_BEREICH)', async () => {
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const { ROUTEN_BEREICH } = await import('@/lib/zugang/sicht-bereich');
    expect(ROUTEN_REGISTER['manni/ablauf']).toBeTruthy();
    expect(ROUTEN_BEREICH['manni/ablauf']).toBeUndefined();
  });
});

describe('Datenschutz: Register, Konto-Export, Konto-Löschen, Art. 17, Löschfrist', () => {
  it('beide Muster stehen im Speicher-Register in genau einer Bereichs-Liste, mit Rechtsgrundlage, Art. 15 und Löschfrist', async () => {
    const { registerEintrag, bereichVonBestand } = await import('@/lib/crm/speicher-register');
    for (const [name, bereich] of [[ablaeufeName('haus', 'business'), 'business'], [ablaeufeName('haus', 'privat'), 'privat']] as const) {
      const e = registerEintrag(name);
      expect(e, name).toBeTruthy();
      expect(e).toMatchObject({ rechtsgrundlage: expect.any(String), art15: expect.any(String), loeschfrist: expect.any(String), frist: 'zoe-arbeitslisten' });
      expect(bereichVonBestand(name)).toBe(bereich);
    }
  });
  it('Konto-Export enthält die eigenen Abläufe (beider Bereiche), nie die einer anderen Person; Konto-Löschen entfernt nur die eigenen', async () => {
    await leeren();
    await kern.ablaufStarten('bernd', 'business', 'pruef-b', {});
    await kern.ablaufStarten('bernd', 'privat', 'pruef-p', {});
    await kern.ablaufStarten('anna', 'business', 'pruef-b', {});
    const { kontoExport, kontoLoeschen } = await import('@/lib/datenschutz/konto-daten');
    const text = JSON.stringify(await kontoExport('bernd'));
    expect(text).toContain(ablaeufeName('haus', 'business'));
    expect(text).toContain(ablaeufeName('haus', 'privat'));
    expect(text).toContain('MARKE-PRIVAT');
    const annas = (await roh('business')).find(a => a.person === 'anna')!.id;
    expect(text).not.toContain(annas);
    await kontoLoeschen('bernd');
    expect((await roh('business')).map(a => a.person)).toEqual(['anna']);
    expect(await roh('privat')).toEqual([]);
  });
  it('Art. 17 eines Kontakts: seine Kennung in Schritten und Daten wird getilgt, der Ablauf bleibt', async () => {
    const { WEITERE_SPEICHER, merkmaleVon } = await import('@/lib/crm/person-weitere') as unknown as { WEITERE_SPEICHER: { name: string; muster: RegExp; wirkung: (cur: unknown, m: unknown) => { wert: unknown; n: number } }[]; merkmaleVon: (id: string) => unknown };
    const regel = WEITERE_SPEICHER.find(s => s.muster.test(ablaeufeName('haus', 'business')));
    expect(regel?.name).toBe('ablaeufe--*--business');
    expect(WEITERE_SPEICHER.find(s => s.muster.test(ablaeufeName('haus', 'privat')))?.name).toBe('ablaeufe--*--privat');
    const a = { ...bau('ab-art17-00000001'), daten: { karten: [{ kontaktId: 'c-weg-0001', kategorie: 'pflege' }] } };
    a.schritte[0].ziel = { seite: 'kontakt', kennung: 'c-weg-0001' };
    const r = regel!.wirkung({ ablaeufe: [a] }, merkmaleVon('c-weg-0001'));
    expect(JSON.stringify(r)).not.toContain('c-weg-0001');
    expect(JSON.stringify(r)).toContain('ab-art17-00000001');
  });
  it('Löschfrist über alle Bestände: beendete vor der Grenze weg, laufende und jüngere bleiben', async () => {
    const alt = { ...bau('ab-lf-0000000001'), zustand: 'fertig' as const, ende: '2026-07-01T10:00:00.000Z' };
    const jung = { ...bau('ab-lf-0000000002'), zustand: 'fertig' as const, ende: '2026-12-10T10:00:00.000Z' };
    const laeuft = { ...bau('ab-lf-0000000003'), geaendert: '2026-01-01T10:00:00.000Z' };
    await db.saveJson(ablaeufeName('haus', 'business'), { ablaeufe: [alt, jung, laeuft] });
    await db.saveJson(ablaeufeName('haus', 'privat'), { ablaeufe: [{ ...alt, id: 'ab-lf-0000000004', bereich: 'privat' }] });
    expect(await kern.ablaeufeAlle()).toEqual(expect.arrayContaining([ablaeufeName('haus', 'business'), ablaeufeName('haus', 'privat')]));
    expect(await kern.ablaeufeFrist('2026-09-19')).toBe(2);
    expect((await roh('business')).map(a => a.id)).toEqual(['ab-lf-0000000002', 'ab-lf-0000000003']);
    expect(await roh('privat')).toEqual([]);
    expect(await kern.ablaeufeFrist('2026-09-19')).toBe(0);
    // Der Morgenlauf ruft sie im Schritt der Manni-Arbeitslisten (90 Tage).
    const quelle = (await import('node:fs')).readFileSync('lib/crm/loeschfristen-lauf.ts', 'utf8');
    expect(quelle).toContain('ablaeufeFrist(grenze)');
  });
});
