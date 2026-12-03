// ─── Raum „Reden“ (30.11., KOMMUNIKATION_PLAN.md): Regeln, Redezeit, Anfrage, Pause, moderierte Runde, Vereinbarungen. ───────────────
// Rein: gleiche Macht (gilt erst mit allen), Sprecher-Zuhörer-Ablauf, Pause ≤ 24 h, sanfter Einstieg, Art. 15/17. Route mit eigenem
// Datenordner: Wächter „Sicht X bekommt nichts aus Y“ — Anfragen/Runden nur für Beteiligte, anderer Haushalt leer, ohne Sitzung 401,
// Dienstweg 403, Stand 409, Grenzen 413, Glocke ohne Inhalt. Erfundene Personen, keine KI.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import {
  LEER, giltFuer, naechsteRedezeit, wochentag, pauseAktiv, rundeLage, einstiegSatz, einstiegHinweise, themenVorschlaege,
  redenFuerPerson, redenOhnePerson, redenVonPerson, aufnahmeGilt, MAKI, type PaarReden, type Runde,
} from '@/lib/familie/reden';
import { redenAnwenden, redenStand, RedenFehler } from '@/lib/familie/reden-schreiben';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-paar-reden-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-paar-reden';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;
process.env.MAKE_OS_WHISPER_MODELL = path.join(ordner, 'gibt-es-nicht.bin'); // Zuhören hier „nicht eingerichtet“

const A = 'person-a', B = 'person-b', C = 'person-c';
const T0 = '2026-11-30T18:00:00.000Z';
const k = (person: string, jetzt = T0) => ({ person, personen: [A, B], jetzt });
const tue = (g: PaarReden, person: string, roh: Record<string, unknown>, jetzt = T0) => redenAnwenden(g, roh, k(person, jetzt)).reden;
const fehler = (f: () => unknown) => { try { f(); } catch (e) { return e instanceof RedenFehler ? e.status : -1; } return 0; };

describe('Gleiche Macht (rein)', () => {
  it('eine Regel gilt erst mit allen; eine Änderung braucht wieder alle', () => {
    let g = tue(LEER, A, { aktion: 'regel-neu', id: 'rg-1', text: 'Wir werden nicht laut.' });
    expect(giltFuer(g.regeln[0].zustimmung, [A, B])).toBe(false);
    g = tue(g, B, { aktion: 'regel-zustimmen', id: 'rg-1', stand: redenStand(g.regeln[0]) });
    expect(giltFuer(g.regeln[0].zustimmung, [A, B])).toBe(true);
    const alt = redenStand(g.regeln[0]);
    g = tue(g, B, { aktion: 'regel-aendern', id: 'rg-1', text: 'Wir werden nie laut.', stand: alt });
    expect(g.regeln[0].zustimmung).toEqual([B]);
    expect(fehler(() => tue(g, A, { aktion: 'regel-zustimmen', id: 'rg-1', stand: alt }))).toBe(409);
  });
  it('Redezeit: nächster Termin, gilt erst mit allen', () => {
    expect(wochentag('2026-11-30')).toBe(1); // Montag
    expect(naechsteRedezeit({ tag: 7, uhr: '19:30' }, '2026-11-30', '10:00')).toBe('2026-12-06');
    expect(naechsteRedezeit({ tag: 1, uhr: '19:30' }, '2026-11-30', '10:00')).toBe('2026-11-30');
    expect(naechsteRedezeit({ tag: 1, uhr: '19:30' }, '2026-11-30', '20:00')).toBe('2026-12-07');
    const g = tue(LEER, A, { aktion: 'redezeit', tag: 7, uhr: '19:30', minuten: 30 });
    expect(giltFuer(g.redezeit!.zustimmung, [A, B])).toBe(false);
    expect(fehler(() => tue(LEER, A, { aktion: 'redezeit', tag: 8, uhr: '19:30', minuten: 30 }))).toBe(400);
  });
});

describe('Pause und Runde (rein)', () => {
  it('Pause: 20–60 Min., Rückkehr höchstens 24 h, eine je Person', () => {
    expect(fehler(() => tue(LEER, A, { aktion: 'pause-start', id: 'rp-1', minuten: 5 }))).toBe(400);
    expect(fehler(() => tue(LEER, A, { aktion: 'pause-start', id: 'rp-1', minuten: 30, zurueck: '2026-12-02T18:00:00.000Z' }))).toBe(400);
    let g = tue(LEER, A, { aktion: 'pause-start', id: 'rp-1', minuten: 30 });
    expect(pauseAktiv(g.pausen, '2026-11-30T18:10:00.000Z')?.id).toBe('rp-1');
    g = tue(g, A, { aktion: 'pause-start', id: 'rp-2', minuten: 20 }, '2026-11-30T18:40:00.000Z');
    expect(g.pausen.filter(p => !p.beendetAm).map(p => p.id)).toEqual(['rp-2']);
    expect(pauseAktiv(g.pausen, '2026-12-01T18:00:00.000Z')).toBeNull();
  });
  it('Sprecher-Zuhörer: wer spricht, wer zusammenfasst, nur der Sprecher bestätigt', () => {
    let g = tue(LEER, A, { aktion: 'anfrage-neu', id: 'ra-1', thema: 'Abende', schwere: 'schwer' });
    g = tue(g, B, { aktion: 'runde-neu', id: 'rr-1', anfrage: 'ra-1' });
    expect(fehler(() => tue(g, A, { aktion: 'runde-bereit', id: 'rr-1' }))).toBe(400); // „nur wir zwei“ muss bestätigt sein
    g = tue(g, A, { aktion: 'runde-bereit', id: 'rr-1', nurZuZweit: true });
    expect(g.runden[0].phase).toBe('bereit');
    g = tue(g, B, { aktion: 'runde-bereit', id: 'rr-1', nurZuZweit: true });
    const r = () => g.runden[0] as Runde;
    expect(r().phase).toBe('laeuft');
    expect(r().zug?.sprecher).toBe(A); // wer das Thema mitbringt, beginnt
    expect(rundeLage(r(), B).schritt).toBe('zuhoeren');
    expect(fehler(() => tue(g, B, { aktion: 'runde-schritt', id: 'rr-1', stand: redenStand(r()), schritt: 'zusammenfassen' }))).toBe(403);
    g = tue(g, A, { aktion: 'runde-schritt', id: 'rr-1', stand: redenStand(r()), schritt: 'zusammenfassen' });
    expect(rundeLage(r(), B).schritt).toBe('zusammenfassen');
    expect(rundeLage(r(), A).schritt).toBe('bestaetigen');
    expect(fehler(() => tue(g, B, { aktion: 'runde-schritt', id: 'rr-1', stand: redenStand(r()), schritt: 'passt' }))).toBe(403);
    g = tue(g, A, { aktion: 'runde-schritt', id: 'rr-1', stand: redenStand(r()), schritt: 'passt' });
    expect(r().zug).toMatchObject({ sprecher: B, schritt: 'sprechen', runde: 2 });
    g = tue(g, A, { aktion: 'runde-schritt', id: 'rr-1', stand: redenStand(r()), schritt: 'abschluss' });
    g = tue(g, A, { aktion: 'runde-vorschlag', id: 'rr-1', vid: 'rv-1', text: 'Sonntags 20 Minuten über die Woche' });
    expect(g.vereinbarungen).toEqual([]);
    g = tue(g, B, { aktion: 'runde-freigeben', id: 'rr-1', vid: 'rv-1' });
    expect(g.vereinbarungen.map(v => v.text)).toEqual(['Sonntags 20 Minuten über die Woche']);
    g = tue(g, B, { aktion: 'runde-ende', id: 'rr-1' });
    expect(r().phase).toBe('fertig');
    expect(g.anfragen[0].erledigtAm).toBeTruthy();
  });
  it('höchstens eine offene Runde; abbrechen darf jeder', () => {
    let g = tue(LEER, A, { aktion: 'runde-neu', id: 'rr-1' });
    expect(fehler(() => tue(g, A, { aktion: 'runde-neu', id: 'rr-2' }))).toBe(409);
    g = tue(g, B, { aktion: 'runde-abbrechen', id: 'rr-1' });
    expect(g.runden[0].phase).toBe('abgebrochen');
  });
  it('Fremde Person und Grenzen', () => {
    expect(fehler(() => redenAnwenden(LEER, { aktion: 'regel-neu', id: 'rg-1', text: 'x' }, { person: C, personen: [A, B], jetzt: T0 }))).toBe(403);
    expect(fehler(() => tue(LEER, A, { aktion: 'regel-neu', id: 'rg-1', text: 'x'.repeat(201) }))).toBe(413);
    expect(fehler(() => tue(LEER, A, { aktion: 'gibt-es-nicht' }))).toBe(400);
  });
});

describe('Einstieg, Themen, Sicht, Betroffenenrechte (rein)', () => {
  it('sanfter Einstieg: Satz aus drei Teilen, Hinweise bei „immer/nie“ und „du bist“', () => {
    expect(einstiegSatz({ gefuehl: 'allein', anlass: 'abends noch Mails kommen', wunsch: 'eine Stunde nur für uns' }))
      .toBe('Ich fühle mich allein, wenn abends noch Mails kommen. Ich wünsche mir eine Stunde nur für uns.');
    expect(einstiegHinweise('Du bist immer am Handy')).toHaveLength(2);
    expect(einstiegHinweise('Mir fehlt Zeit mit dir')).toEqual([]);
  });
  it('Themen: zuerst Anfragen an mich, dann Ideen — nie alte Runden', () => {
    let g = tue(LEER, B, { aktion: 'anfrage-neu', id: 'ra-1', thema: 'Urlaub', schwere: 'leicht' });
    g = tue(g, A, { aktion: 'runde-neu', id: 'rr-1', thema: 'Altes Streitthema' });
    const t = themenVorschlaege(g, A, '2026-11-30');
    expect(t[0]).toMatchObject({ text: 'Urlaub', quelle: 'anfrage' });
    expect(t.some(x => x.text.includes('Altes Streitthema'))).toBe(false);
  });
  it('Sicht: Anfragen/Runden nur für Beteiligte, fremde Person bekommt nichts', () => {
    let g = tue(LEER, A, { aktion: 'anfrage-neu', id: 'ra-1', thema: 'Geheim', schwere: 'schwer' });
    g = tue(g, A, { aktion: 'regel-neu', id: 'rg-1', text: 'Wir werden nicht laut.' });
    expect(redenFuerPerson(g, B, [A, B, C]).anfragen).toHaveLength(1);
    expect(redenFuerPerson(g, C, [A, B, C]).anfragen).toEqual([]);
    expect(redenFuerPerson(g, C, [A, B])).toEqual(LEER);
  });
  it('Art. 15/17: Export nur Beteiligtes, Löschen ohne Spur', () => {
    let g = tue(LEER, A, { aktion: 'anfrage-neu', id: 'ra-1', thema: 'Thema A', schwere: 'schwer' });
    g = tue(g, A, { aktion: 'regel-neu', id: 'rg-1', text: 'Regel A' });
    g = tue(g, A, { aktion: 'pause-start', id: 'rp-1', minuten: 20 });
    expect(JSON.stringify(redenVonPerson(g, A))).toContain('Thema A');
    const o = redenOhnePerson(g, A);
    expect(o.anzahl).toBeGreaterThan(0);
    expect(JSON.stringify(o.reden)).not.toContain(A);
    expect(JSON.stringify(o.reden)).not.toContain('Thema A');
    expect(o.reden.regeln.map(r => r.text)).toEqual(['Regel A']); // gemeinsame Regel bleibt ohne Namen
  });
});

/** Eine laufende Runde zwischen A und B. */
function laufend(): PaarReden {
  let g = tue(LEER, A, { aktion: 'runde-neu', id: 'rr-z' });
  g = tue(g, A, { aktion: 'runde-bereit', id: 'rr-z', nurZuZweit: true });
  return tue(g, B, { aktion: 'runde-bereit', id: 'rr-z', nurZuZweit: true });
}

describe('Maki hört zu (rein)', () => {
  it('nur mit Zustimmung BEIDER, nur ein Gerät, Pause und Zurückziehen stoppen sofort', () => {
    let g = laufend();
    const r = () => g.runden[0] as Runde;
    expect(fehler(() => tue(g, A, { aktion: 'runde-aufnahme-start', id: 'rr-z' }))).toBe(409);
    g = tue(g, A, { aktion: 'runde-aufnahme', id: 'rr-z', ja: true });
    expect(aufnahmeGilt(r())).toBe(false);
    expect(fehler(() => tue(g, A, { aktion: 'runde-aufnahme-start', id: 'rr-z' }))).toBe(409);
    g = tue(g, B, { aktion: 'runde-aufnahme', id: 'rr-z', ja: true });
    expect(aufnahmeGilt(r())).toBe(true);
    g = tue(g, A, { aktion: 'runde-aufnahme-start', id: 'rr-z' });
    expect(r().aufnahme?.laeuftBei).toBe(A);
    expect(fehler(() => tue(g, B, { aktion: 'runde-aufnahme-start', id: 'rr-z' }))).toBe(409); // nie zwei Geräte
    const mitPause = tue(g, B, { aktion: 'pause-start', id: 'rp-z', minuten: 20 });
    expect(mitPause.runden[0].aufnahme?.laeuftBei).toBeUndefined();
    expect(fehler(() => tue(mitPause, A, { aktion: 'runde-aufnahme-start', id: 'rr-z' }))).toBe(409);
    g = tue(g, B, { aktion: 'runde-aufnahme', id: 'rr-z', ja: false });
    expect(r().aufnahme).toEqual({ zustimmung: [A], teile: 0 });
    expect(aufnahmeGilt(r())).toBe(false);
  });
  it('Fremde Person kann nicht zustimmen; im Browser kann niemand „Maki“ sein', () => {
    const g = laufend();
    expect(fehler(() => redenAnwenden(g, { aktion: 'runde-aufnahme', id: 'rr-z', ja: true }, { person: C, personen: [A, B, C], jetzt: T0 }))).toBe(404);
    let h = tue(g, A, { aktion: 'runde-schritt', id: 'rr-z', stand: redenStand(g.runden[0]), schritt: 'abschluss' });
    h = tue(h, A, { aktion: 'runde-vorschlag', id: 'rr-z', vid: 'rv-x', text: 'Test', von: MAKI });
    expect(h.runden[0].vorschlaege[0].von).toBe(A);
  });
});

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (p?: string, h: Record<string, string> = {}) => {
  const r = await route.GET(new Request('http://test/api/familie/reden', { headers: { ...kopf(p), ...h } }));
  return { status: r.status, roh: await r.text() };
};
const post = async (p: string | undefined, body: unknown) => {
  const r = await route.POST(new Request('http://test/api/familie/reden', { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const kt = (id: string, speicher: string, rolle: string, name: string, haushalt?: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}) });
  await db.saveJson('konten', { konten: [kt('k1', A, 'inhaber', 'Lena', 'haus-1'), kt('k2', B, 'mitglied', 'Jonas', 'haus-1'), kt('k3', C, 'mitglied', 'Mira', 'haus-2')], einladungen: [] });
  route = (await import('@/app/api/familie/reden/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Route /api/familie/reden', () => {
  it('ohne Sitzung 401, Dienstweg 403', async () => {
    expect((await get()).status).toBe(401);
    expect((await get(undefined, { 'x-make-key': process.env.MAKE_OS_KEY! })).status).toBe(403);
  });
  it('Anfrage: an die Partnerin, Glocke ohne Thema; anderer Haushalt sieht nichts', async () => {
    const r = await post(A, { aktion: 'anfrage-neu', id: 'ra-r1', thema: 'Streng geheimes Thema', schwere: 'schwer' });
    expect(r.status).toBe(200);
    expect(r.j.anfragen.map((a: { an: string }) => a.an)).toEqual([B]);
    const b = JSON.parse((await get(B)).roh);
    expect(b.anfragen.map((a: { id: string }) => a.id)).toEqual(['ra-r1']);
    const c = await get(C);
    expect(c.status).toBe(200);
    expect(c.roh).not.toContain('Streng geheimes Thema');
    const glocke = await (await import('@/lib/store/local-db')).loadJson<unknown>(`meldungen--${B}`);
    expect(JSON.stringify(glocke)).toContain('Gesprächs-Anfrage');
    expect(JSON.stringify(glocke)).not.toContain('Streng geheimes Thema');
  });
  it('Stand 409, Grenzen 413', async () => {
    await post(A, { aktion: 'regel-neu', id: 'rg-r1', text: 'Wir reden ruhig.' });
    expect((await post(B, { aktion: 'regel-zustimmen', id: 'rg-r1', stand: 'alt' })).status).toBe(409);
    expect((await post(A, { aktion: 'anfrage-neu', id: 'ra-r2', thema: 'x'.repeat(201), schwere: 'leicht' })).status).toBe(413);
  });
});

describe('Routen „Maki hört zu“ und Maki', () => {
  type R2 = { POST: (r: Request) => Promise<Response>; DELETE?: (r: Request) => Promise<Response> };
  const auf = async (p: string | undefined, runde: string, methode: 'POST' | 'DELETE' = 'POST', h: Record<string, string> = {}) => {
    const m = (await import('@/app/api/familie/reden/aufnahme/route')) as unknown as Required<R2>;
    const r = await m[methode](new Request(`http://test/api/familie/reden/aufnahme?runde=${runde}`, { method: methode, headers: { ...kopf(p), ...h, 'content-type': 'audio/webm' }, ...(methode === 'POST' ? { body: new Uint8Array(4000) } : {}) }));
    return { status: r.status, j: await r.json() };
  };
  const maki = async (p: string | undefined, body: unknown, h: Record<string, string> = {}) => {
    const m = (await import('@/app/api/familie/reden/maki/route')) as unknown as R2;
    const r = await m.POST(new Request('http://test/api/familie/reden/maki', { method: 'POST', headers: { ...kopf(p), ...h, 'content-type': 'application/json' }, body: JSON.stringify(body) }));
    return { status: r.status, j: await r.json() };
  };
  it('Aufnahme: ohne Sitzung 401, Dienstweg 403, fremde Runde 404, ohne Zustimmung beider 409, ohne whisper 503', async () => {
    await post(A, { aktion: 'runde-neu', id: 'rr-a1' });
    await post(A, { aktion: 'runde-bereit', id: 'rr-a1', nurZuZweit: true });
    await post(B, { aktion: 'runde-bereit', id: 'rr-a1', nurZuZweit: true });
    expect((await auf(undefined, 'rr-a1')).status).toBe(401);
    expect((await auf(undefined, 'rr-a1', 'POST', { 'x-make-key': process.env.MAKE_OS_KEY! })).status).toBe(403);
    expect((await auf(C, 'rr-a1')).status).toBe(404); // anderer Haushalt: diese Runde gibt es für C nicht
    expect((await auf(A, 'rr-a1')).status).toBe(409);
    await post(A, { aktion: 'runde-aufnahme', id: 'rr-a1', ja: true });
    await post(B, { aktion: 'runde-aufnahme', id: 'rr-a1', ja: true });
    expect((await auf(A, 'rr-a1')).status).toBe(409); // dieses Gerät nimmt nicht auf
    await post(A, { aktion: 'runde-aufnahme-start', id: 'rr-a1' });
    expect((await auf(B, 'rr-a1')).status).toBe(409); // nur das eine Gerät
    expect((await auf(A, 'rr-a1')).status).toBe(503); // Zuhören hier nicht eingerichtet — es wird nichts vorgetäuscht
  });
  it('Zurückziehen löscht die Abschrift im selben Zug; Antworten tragen nie Text', async () => {
    const ab = await import('@/lib/familie/reden-abschrift');
    await ab.abschriftAnhaengen('haus-1', 'rr-a1', 'Ganz privater Satz', new Date().toISOString());
    expect(await ab.abschriftLesen('haus-1', 'rr-a1', new Date().toISOString())).toContain('Ganz privater Satz');
    const r = await post(B, { aktion: 'runde-aufnahme', id: 'rr-a1', ja: false });
    expect(JSON.stringify(r.j)).not.toContain('Ganz privater Satz');
    expect(await ab.abschriftLesen('haus-1', 'rr-a1', new Date().toISOString())).toBe('');
    expect((await get(A)).roh).not.toContain('Ganz privater Satz');
  });
  it('Abschrift höchstens 6 Stunden', async () => {
    const ab = await import('@/lib/familie/reden-abschrift');
    const alt = { runden: { x: { seit: '2026-11-30T10:00:00.000Z', teile: [{ am: '2026-11-30T10:00:00.000Z', text: 'alt' }] } } };
    expect(ab.abschriftenAufraeumen(alt, '2026-11-30T15:59:00.000Z').runden.x).toBeDefined();
    expect(ab.abschriftenAufraeumen(alt, '2026-11-30T16:01:00.000Z').runden.x).toBeUndefined();
  });
  it('Maki: ohne Sitzung 401, Dienstweg 403, zusammenfassen nur mit Zustimmung im Abschluss, Einstieg ohne KI ehrlich 503', async () => {
    expect((await maki(undefined, { aktion: 'einstieg', text: 'x' })).status).toBe(401);
    expect((await maki(undefined, { aktion: 'einstieg', text: 'x' }, { 'x-make-key': process.env.MAKE_OS_KEY! })).status).toBe(403);
    expect((await maki(A, { aktion: 'einstieg', text: '' })).status).toBe(400);
    expect((await maki(A, { aktion: 'einstieg', text: 'Du räumst nie auf.' })).status).toBe(503);
    expect((await maki(C, { aktion: 'zusammenfassen', runde: 'rr-a1' })).status).toBe(404);
    expect((await maki(A, { aktion: 'zusammenfassen', runde: 'rr-a1' })).status).toBe(409);
  });
  it('Makis Vorschläge brauchen die Freigabe beider', async () => {
    const srv = await import('@/lib/familie/reden-server');
    await post(A, { aktion: 'runde-aufnahme', id: 'rr-a1', ja: true });
    await post(B, { aktion: 'runde-aufnahme', id: 'rr-a1', ja: true });
    await srv.makiVorschlaegeEintragen('haus-1', 'rr-a1', [{ art: 'vereinbarung', text: 'Sonntags zwanzig Minuten reden' }], new Date().toISOString());
    let g = await srv.ladeReden('haus-1');
    const v = g.runden.find(r => r.id === 'rr-a1')!.vorschlaege.find(x => x.von === MAKI)!;
    expect(v.freigabe).toEqual([]);
    expect(g.runden.find(r => r.id === 'rr-a1')!.aufnahme?.makiAm).toBeTruthy();
    await post(A, { aktion: 'runde-freigeben', id: 'rr-a1', vid: v.id });
    g = await srv.ladeReden('haus-1');
    expect(g.vereinbarungen.some(x => x.text === 'Sonntags zwanzig Minuten reden')).toBe(false);
    await post(B, { aktion: 'runde-freigeben', id: 'rr-a1', vid: v.id });
    g = await srv.ladeReden('haus-1');
    expect(g.vereinbarungen.some(x => x.text === 'Sonntags zwanzig Minuten reden')).toBe(true);
  });
});
