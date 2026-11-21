// Brevo-Sackgassen M6 (14.11.2026, Kevin: „keine Daten dürfen ins Leere laufen“): die automatische Termin-Bestätigung nach der Freigabe
// (lib/kalender/buchung-ablauf.ts `terminBestaetigungAutomatisch`) hält ihr Ergebnis an der Buchung fest (`bestaetigung`: gesendet · nicht-gesendet ·
// unklar) und meldet ein Scheitern mit GENAU EINER Glocke je Buchung — an die Person der Seite, sonst an den Haushalt. Fehler werden nicht mehr
// verschluckt. Nachgebautes Brevo, kein Netz, nur erfundene Namen.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { mkdtempSync, rmSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FAKE_SCHLUESSEL } from './fixtures/brevo-fake';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-sack-termin-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DATEN_SCHLUESSEL = 'pruef-datenschluessel-sack-termin';
process.env.MAKE_OS_KEY = 'dienst-test-sack-termin';

let db: typeof import('@/lib/store/local-db');
let api: typeof import('@/lib/brevo/api');
let ablauf: typeof import('@/lib/kalender/buchung-ablauf');
let speicher: typeof import('@/lib/kalender/buchung-speicher');

let aktiv = true;
let antwort: 'ok' | '500' = 'ok';
let sendeVersuche = 0;
const vorlagen = () => [{ id: 21, name: 'TERMIN-01 Terminbestätigung', subject: 'Ihr Termin', isActive: aktiv, htmlContent: '<p>{{ params.vorname }} {{ params.datum }}</p>', modifiedAt: '2026-11-01T10:00:00Z' }];
function fakeFetch(u: string | URL, init?: RequestInit): Promise<Response> {
  const pfad = new URL(String(u)).pathname.replace(/^\/v3/, '');
  const methode = init?.method ?? 'GET';
  if (pfad === '/smtp/templates' && methode === 'GET') return Promise.resolve(new Response(JSON.stringify({ templates: vorlagen(), count: 1 }), { status: 200 }));
  if (pfad === '/smtp/email' && methode === 'POST') {
    sendeVersuche++;
    if (antwort === '500') return Promise.resolve(new Response('{"message":"fehler"}', { status: 500 }));
    return Promise.resolve(new Response(JSON.stringify({ messageId: '<202611140001.abc@smtp-relay.example>' }), { status: 201 }));
  }
  return Promise.resolve(new Response('{}', { status: 404 }));
}
const konto = (id: string, speicherName: string, rolle: 'inhaber' | 'mitglied') =>
  ({ id, speicher: speicherName, email: `${speicherName}@example.invalid`, name: `${speicherName} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] as string[] }, haushalt: 'test-haus' });
const JETZT = new Date().toISOString();
const seite = (person: string) => ({ id: 'bs-1', slug: 'probe-0123456789abcdef01234567', titel: 'Erstgespräch', person, dauerMin: 30, fenster: [], vorlaufStunden: 0, maxJeTag: 4, pufferMin: 0, verantwortlich: 'x', fragen: { firma: true, anliegen: true }, aktiv: true, angelegt: JETZT, geaendert: JETZT });
const buchung = (id: string) => ({
  id, seiteId: 'bs-1', start: '2026-12-20T10:00:00', ende: '2026-12-20T10:30:00', status: 'bestaetigt', name: 'Erika Probe', email: 'erika@example.invalid',
  einwilligung: { wortlaut: 'x', version: '1', am: JETZT }, tokenHash: 'h', angelegt: JETZT, reserviertBis: JETZT, statusAm: JETZT, entschiedenAm: JETZT,
});
const meldungen = async (p: string) => ((await db.loadJson<{ eintraege: { titel: string; bezug?: { art: string; id: string } }[] }>(`meldungen--${p}`))?.eintraege ?? [])
  .filter(e => e.bezug?.art === 'buchung-bestaetigung');
const bestaetigung = async (id: string) => (await speicher.ladeBuchungBestand()).buchungen.find(b => b.id === id)?.bestaetigung;
async function bestandSetzen(person: string, ...ids: string[]) {
  await db.saveJson(`buchung--${await speicher.buchungHaushalt()}`, { seiten: [seite(person)], buchungen: ids.map(buchung) });
}

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  api = await import('@/lib/brevo/api');
  ablauf = await import('@/lib/kalender/buchung-ablauf');
  speicher = await import('@/lib/kalender/buchung-speicher');
});
afterAll(() => { api._fetchSetzen(null); vi.unstubAllEnvs(); vi.unstubAllGlobals(); rmSync(ordner, { recursive: true, force: true }); });

beforeEach(async () => {
  for (const f of readdirSync(ordner)) rmSync(path.join(ordner, f), { recursive: true, force: true });
  db.leseCacheLeeren();
  aktiv = true; antwort = 'ok'; sendeVersuche = 0;
  vi.stubEnv('BREVO_API_KEY', FAKE_SCHLUESSEL);
  vi.stubEnv('BREVO_SCHREIBEN', '1');
  vi.stubEnv('BREVO_AUTOMATIK', '1');
  vi.stubGlobal('fetch', async (u: string) => { throw new Error(`Kein Netz im Test: ${u}`); });
  api._fetchSetzen(fakeFetch as typeof fetch);
  await db.saveJson('konten', { konten: [konto('k1', 'pia', 'inhaber'), konto('k2', 'max', 'mitglied')], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [] });
  await (await import('@/lib/brevo/vorlagen-server')).vorlagenAbholen({ person: 'pia' });
});

describe('Termin-Bestätigung: Ergebnis an der Buchung, eine Glocke', () => {
  it('gesendet → `bestaetigung.stand = gesendet`, keine Glocke', async () => {
    await bestandSetzen('pia', 'bu-a');
    await ablauf.terminBestaetigungAutomatisch('bu-a');
    expect(sendeVersuche).toBe(1);
    expect(await bestaetigung('bu-a')).toMatchObject({ stand: 'gesendet' });
    expect(await meldungen('pia')).toHaveLength(0);
  });

  it('sicher nicht gesendet (Vorlage inaktiv) → Stand + Grund als Satz, EINE Glocke an die Person der Seite, nie doppelt', async () => {
    aktiv = false;
    await (await import('@/lib/brevo/vorlagen-server')).vorlagenAbholen({ person: 'pia' });
    await bestandSetzen('pia', 'bu-b');
    await ablauf.terminBestaetigungAutomatisch('bu-b');
    const b = await bestaetigung('bu-b');
    expect(b).toMatchObject({ stand: 'nicht-gesendet', grund: expect.stringMatching(/nicht aktiv/) });
    expect(b?.grund).not.toMatch(/@/);
    expect(await meldungen('pia')).toHaveLength(1);
    expect(await meldungen('max')).toHaveLength(0);
    // Eine Wiederaufnahme darf es erneut versuchen (sicher ungesendet) — klingelt aber nicht noch einmal.
    await ablauf.terminBestaetigungAutomatisch('bu-b');
    expect(await meldungen('pia')).toHaveLength(1);
    expect(sendeVersuche).toBe(0);
  });

  it('unklar (Brevo 500) → Stand „unklar“ + Glocke; eine Wiederaufnahme sendet nicht noch einmal und ändert nichts', async () => {
    antwort = '500';
    await bestandSetzen('pia', 'bu-c');
    await ablauf.terminBestaetigungAutomatisch('bu-c');
    expect(await bestaetigung('bu-c')).toMatchObject({ stand: 'unklar' });
    expect(await meldungen('pia')).toHaveLength(1);
    antwort = 'ok';
    await ablauf.terminBestaetigungAutomatisch('bu-c');
    expect(sendeVersuche).toBe(1);
    expect(await bestaetigung('bu-c')).toMatchObject({ stand: 'unklar' });
    expect(await meldungen('pia')).toHaveLength(1);
  });

  it('Person der Seite nicht im Haushalt → die Glocke geht an den Haushalt', async () => {
    aktiv = false;
    await (await import('@/lib/brevo/vorlagen-server')).vorlagenAbholen({ person: 'pia' });
    await bestandSetzen('fremd', 'bu-d');
    await ablauf.terminBestaetigungAutomatisch('bu-d');
    expect(await meldungen('pia')).toHaveLength(1);
    expect(await meldungen('max')).toHaveLength(1);
  });

  it('Säuberer: gültige Angabe bleibt, kaputte fällt weg', async () => {
    const { bestandSauber } = await import('@/lib/kalender/buchung');
    const s = bestandSauber({ seiten: [], buchungen: [
      { ...buchung('bu-x'), bestaetigung: { stand: 'unklar', am: JETZT, grund: 'g', gemeldet: JETZT } },
      { ...buchung('bu-y'), bestaetigung: { stand: 'quatsch', am: JETZT } },
    ] as never });
    expect(s.buchungen[0].bestaetigung).toEqual({ stand: 'unklar', am: JETZT, grund: 'g', gemeldet: JETZT });
    expect('bestaetigung' in s.buchungen[1]).toBe(false);
  });

  it('Wächter: kein verschluckter Fehler mehr am Ablauf und am Vermerk', () => {
    const a = readFileSync(path.join(process.cwd(), 'lib/kalender/buchung-ablauf.ts'), 'utf8');
    expect(a).not.toMatch(/terminBestaetigungAutomatisch\([^)]*\)\.catch\(\(\) => undefined\)/);
    const m = readFileSync(path.join(process.cwd(), 'lib/brevo/automatik.ts'), 'utf8');
    expect(m).not.toMatch(/catch\(\(\) => \{ \/\* nur der Vermerk \*\/ \}\)/);
  });
});
