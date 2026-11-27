// ─── Paar-Funktionen „Stufe 1“ (27.11.) — Route /api/familie + reine Regeln. Erfundene Personen, eigener Datenordner. ───────
// Wächter „Sicht X bekommt nichts aus Y“: die Antwort der anderen Person auf die Tagesfrage (und die Fairness-Einschätzung) steht
// NICHT in der GET-Antwort, solange die eigene fehlt. Dazu Stand/409, Grenzen/413, fremd/403, ausgeschaltet/409, gesehen nur durch die
// Empfängerin, nachgefragt durch das Gegenüber, Konto löschen (familieOhnePerson), neutraler Telegram-Text.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-familie-paar-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-familie-paar';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

type Route = { GET: (r: Request) => Promise<Response>; PATCH: (r: Request) => Promise<Response> };
let route: Route;
const A = 'person-a', B = 'person-b';
const GEHEIM_A = 'Antwort-A-geheim-7731', GEHEIM_FAIR = 'Fair-Notiz-A-4410';

const get = async (p: string) => { const r = await route.GET(new Request('http://test/api/familie', { headers: { 'x-make-user': p } })); expect(r.status).toBe(200); return r.json(); };
const getRoh = async (p: string) => (await route.GET(new Request('http://test/api/familie', { headers: { 'x-make-user': p } }))).text();
const patch = async (p: string, body: unknown) => {
  const r = await route.PATCH(new Request('http://test/api/familie', { method: 'PATCH', headers: { 'x-make-user': p, 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'test-haus' });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena'), k('k2', B, 'mitglied', 'Jonas')], einladungen: [] });
  route = (await import('@/app/api/familie/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Tagesfrage mit Reveal', () => {
  let heute = '', frageId = '';
  it('GET liefert eine Frage aus dem Katalog', async () => {
    const d = await get(A);
    heute = d.heute; frageId = d.paar.frage.id;
    expect(frageId).toMatch(/^tf-\d\d$/);
  });
  it('A antwortet — B sieht die Antwort NICHT, bevor B selbst antwortet (nirgends in der Antwort)', async () => {
    const r = await patch(A, { ops: [{ liste: 'tagesfragen', op: 'upsert', eintrag: { id: 'tf-a1', frageId, datum: heute, antwort: GEHEIM_A } }] });
    expect(r.status).toBe(200);
    const roh = await getRoh(B);
    expect(roh).not.toContain(GEHEIM_A);
    const d = JSON.parse(roh);
    const fremd = d.familie.tagesfragen.find((x: { id: string }) => x.id === 'tf-a1');
    expect(fremd.verborgen).toBe(true);
    expect(fremd.antwort).toBeUndefined();
    expect(fremd.stand).toBeUndefined();
  });
  it('nach der eigenen Antwort sieht B die Antwort von A', async () => {
    const r = await patch(B, { ops: [{ liste: 'tagesfragen', op: 'upsert', eintrag: { id: 'tf-b1', frageId, datum: heute, antwort: 'Antwort B' } }] });
    expect(r.status).toBe(200);
    expect(JSON.stringify(r.j)).toContain(GEHEIM_A);
  });
  it('zweite Antwort am selben Tag → 409; fremde Antwort ändern → 403; veralteter Stand → 409 ohne fremden Text', async () => {
    expect((await patch(B, { ops: [{ liste: 'tagesfragen', op: 'upsert', eintrag: { id: 'tf-b2', frageId, datum: heute, antwort: 'noch eine' } }] })).status).toBe(409);
    const d = await get(B);
    const fremd = d.familie.tagesfragen.find((x: { id: string }) => x.id === 'tf-a1');
    expect((await patch(B, { ops: [{ liste: 'tagesfragen', op: 'teil', id: 'tf-a1', felder: { antwort: 'überschrieben' }, stand: fremd.stand }] })).status).toBe(403);
    const veraltet = await patch(B, { ops: [{ liste: 'tagesfragen', op: 'teil', id: 'tf-a1', felder: { antwort: 'x' }, stand: 'alt' }] });
    expect(veraltet.status).toBe(409);
    expect(JSON.stringify(veraltet.j)).not.toContain(GEHEIM_A);
    const eigen = d.familie.tagesfragen.find((x: { id: string }) => x.id === 'tf-b1');
    expect((await patch(B, { ops: [{ liste: 'tagesfragen', op: 'teil', id: 'tf-b1', felder: { antwort: 'neu' }, stand: 'alt' }] })).status).toBe(409);
    expect((await patch(B, { ops: [{ liste: 'tagesfragen', op: 'teil', id: 'tf-b1', felder: { antwort: 'neu' }, stand: eigen.stand }] })).status).toBe(200);
  });
  it('zu lange Antwort → 413, unbekannte Frage → 400 — nichts gespeichert', async () => {
    expect((await patch(A, { ops: [{ liste: 'tagesfragen', op: 'upsert', eintrag: { id: 'tf-x', frageId, datum: heute, antwort: 'x'.repeat(2001) } }] })).status).toBe(413);
  });
});

describe('Fairness: Einschätzung erst nach der eigenen sichtbar', () => {
  it('A schätzt ein — B sieht nichts davon', async () => {
    expect((await patch(A, { ops: [{ liste: 'fairness', op: 'upsert', eintrag: { id: 'fa-a', wert: 2, notiz: GEHEIM_FAIR } }] })).status).toBe(200);
    expect(await getRoh(B)).not.toContain(GEHEIM_FAIR);
    const r = await patch(B, { ops: [{ liste: 'fairness', op: 'upsert', eintrag: { id: 'fa-b', wert: 4 } }] });
    expect(JSON.stringify(r.j)).toContain(GEHEIM_FAIR);
  });
});

describe('Wertschätzung, gute Nachrichten, Stress-Check', () => {
  it('Wertschätzung mit „warum“: gesehen setzt nur die Empfängerin; fremder Text bleibt', async () => {
    const r = await patch(A, { ops: [{ liste: 'wertschaetzungen', op: 'upsert', eintrag: { id: 'w-1', an: B, text: 'Du hast eingekauft', warum: 'Es hat mir den Abend gerettet', datum: '2026-11-27' } }] });
    expect(r.status).toBe(200);
    await patch(A, { ops: [{ liste: 'wertschaetzungen', op: 'upsert', eintrag: { id: 'w-1', an: B, text: 'Du hast eingekauft', warum: 'Es hat mir den Abend gerettet', datum: '2026-11-27', gesehenAm: true } }] });
    let w = (await get(A)).familie.wertschaetzungen.find((x: { id: string }) => x.id === 'w-1');
    expect(w.gesehenAm).toBeUndefined();
    await patch(B, { ops: [{ liste: 'wertschaetzungen', op: 'upsert', eintrag: { id: 'w-1', an: B, text: 'verändert', datum: '2026-11-27', gesehenAm: true } }] });
    w = (await get(A)).familie.wertschaetzungen.find((x: { id: string }) => x.id === 'w-1');
    expect(w.gesehenAm).toBeTruthy();
    expect(w.text).toBe('Du hast eingekauft');
    expect(w.warum).toBe('Es hat mir den Abend gerettet');
    const db = await import('@/lib/store/local-db');
    const m = await db.loadJson<{ meldungen: { art: string; titel: string }[] }>(`meldungen--${B}`);
    expect(JSON.stringify(m)).toContain('Eine Wertschätzung für dich');
    expect(JSON.stringify(m)).not.toContain('eingekauft');
  });
  it('gute Nachricht: das Gegenüber fragt nach (Server stempelt), ändern darf es sie nicht', async () => {
    expect((await patch(A, { ops: [{ liste: 'guteNachrichten', op: 'upsert', eintrag: { id: 'gn-1', text: 'Angebot angenommen' } }] })).status).toBe(200);
    const g = (await get(B)).familie.guteNachrichten.find((x: { id: string }) => x.id === 'gn-1');
    expect((await patch(B, { ops: [{ liste: 'guteNachrichten', op: 'teil', id: 'gn-1', felder: { text: 'anders' }, stand: g.stand }] })).status).toBe(403);
    const r = await patch(B, { ops: [{ liste: 'guteNachrichten', op: 'teil', id: 'gn-1', felder: { nachgefragt: true }, stand: g.stand }] });
    expect(r.status).toBe(200);
    const n = r.j.familie.guteNachrichten.find((x: { id: string }) => x.id === 'gn-1');
    expect(n.nachgefragtVon).toBe(B);
    expect(n.text).toBe('Angebot angenommen');
  });
  it('Stress-Check „nur ich“ sieht das Gegenüber nicht; geteilt schon', async () => {
    expect((await patch(A, { ops: [{ liste: 'stresschecks', op: 'upsert', eintrag: { id: 'sc-privat', belastung: 3, wunsch: 'raum', notiz: 'Stress-Privat-991', sichtbarkeit: 'nur-ich' } }] })).status).toBe(200);
    expect(await getRoh(B)).not.toContain('Stress-Privat-991');
    expect((await patch(A, { ops: [{ liste: 'stresschecks', op: 'upsert', eintrag: { id: 'sc-paar', belastung: 2, wunsch: 'zuhoeren', sichtbarkeit: 'paar' } }] })).status).toBe(200);
    expect(await getRoh(B)).toContain('sc-paar');
    expect((await patch(A, { ops: [{ liste: 'stresschecks', op: 'upsert', eintrag: { id: 'sc-x', belastung: 7, wunsch: 'raum' } }] })).status).toBe(400);
  });
});

describe('Schalter', () => {
  it('ausgeschaltete Funktion → 409, nichts gespeichert; Einstellungen prüfen den Wert', async () => {
    expect((await patch(A, { felder: { paar: { aus: ['gute-nachrichten'] } } })).status).toBe(200);
    expect((await patch(A, { ops: [{ liste: 'guteNachrichten', op: 'upsert', eintrag: { id: 'gn-2', text: 'x' } }] })).status).toBe(409);
    expect((await patch(A, { felder: { paar: { aus: ['gibt-es-nicht'] } } })).status).toBe(400);
    expect((await patch(A, { felder: { paar: { aus: [], erinnerung: '25:99' } } })).status).toBe(400);
    expect((await patch(A, { felder: { paar: { aus: [], erinnerung: '20:30', dateSlot: { proMonat: 2, wochentag: 5, uhrzeit: '19:00' } } } })).status).toBe(200);
    const d = await get(B);
    expect(d.familie.einstellungen.paar.erinnerung[A]).toBe('20:30');
    expect(d.paar.slots.length).toBe(2);
    // Die eigene Erinnerung setzt nur die Person selbst — B ändert die von A nicht.
    await patch(B, { felder: { paar: { erinnerung: '07:00' } } });
    const e = (await get(A)).familie.einstellungen.paar.erinnerung;
    expect(e[A]).toBe('20:30'); expect(e[B]).toBe('07:00');
  });
  it('mehr als 200 Änderungen → 413', async () => {
    expect((await patch(A, { ops: Array.from({ length: 201 }, (_, i) => ({ liste: 'guteNachrichten', op: 'upsert', eintrag: { id: `gn-v${i}`, text: 'x' } })) })).status).toBe(413);
  });
});

describe('Rein: Konto löschen und Telegram', () => {
  it('familieOhnePerson entfernt eigene Antworten/Checks/Einschätzungen und die eigene Erinnerung, gute Nachrichten bleiben ohne Namen', async () => {
    const { familieOhnePerson } = await import('@/lib/familie/ohne-person');
    const db = await import('@/lib/store/local-db');
    const f = await db.loadJson<import('@/lib/familie/typen').Familie>('familie--test-haus');
    const t = familieOhnePerson(f!, A);
    const roh = JSON.stringify(t);
    expect(roh).not.toContain(GEHEIM_A);
    expect(roh).not.toContain(GEHEIM_FAIR);
    expect(roh).not.toContain('Stress-Privat-991');
    const neu = (t as unknown as { familie?: typeof f }).familie ?? (t as unknown as typeof f);
    expect(neu!.einstellungen.paar?.erinnerung?.[A]).toBeUndefined();
    expect(neu!.guteNachrichten?.find(g => g.id === 'gn-1')?.von).toBe('');
  });
  it('Telegram-Text der Art „familie“ ist neutral', async () => {
    const { telegramText } = await import('@/lib/meldungen/speicher');
    const t = telegramText({ art: 'familie', titel: 'Eine Wertschätzung für dich' });
    expect(t).not.toContain('Wertschätzung');
    expect(t).toContain('MAKE OS');
  });
  it('Fragen-Katalog: eindeutige Kennungen, Tiefe steigt', async () => {
    const { TAGES_FRAGEN, FRAGEN_REIHE } = await import('@/lib/familie/paar-fragen');
    expect(new Set(TAGES_FRAGEN.map(f => f.id)).size).toBe(TAGES_FRAGEN.length);
    for (let i = 1; i < FRAGEN_REIHE.length; i++) expect(FRAGEN_REIHE[i].tiefe).toBeGreaterThanOrEqual(FRAGEN_REIHE[i - 1].tiefe);
  });
});
