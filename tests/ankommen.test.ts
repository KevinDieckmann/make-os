// ─── Ankommen (29.11.) — der geführte erste Start der privaten App ─────────────────────────────────────────────────────────────────
// Regeln rein (Schritte, Säubern, nächster Schritt), Route nur für die Person selbst (Dienstweg 403, keine fremde Spur, „instanz“ nur
// Inhaber), Seite nur in der Art `privat` (auch nicht in `voll`), Bestand nur Kennungen + Zeitpunkte. Eigener Datenordner, erfundene Personen.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-ankommen-'));
Object.assign(process.env, { MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-ankommen', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_OS_BRAIN_INDEX: 'aus' });
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;

type Handler = (r: Request) => Promise<Response>;
let route: { GET: Handler; POST: Handler };
const sitzung = (p: string) => ({ 'content-type': 'application/json', 'x-make-user': p });
const rufe = async (h: Handler, methode: string, kopf: Record<string, string>, body?: unknown) => {
  const r = await h(new Request('http://test/api/ankommen', { method: methode, headers: kopf, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }));
  const text = await r.text();
  return { status: r.status, text, json: (text ? JSON.parse(text) : {}) as Record<string, any> }; // eslint-disable-line @typescript-eslint/no-explicit-any
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [
    { id: 'k1', speicher: 'olaf', email: 'olaf@example.invalid', name: 'Olaf Prüf', rolle: 'inhaber', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus' },
    { id: 'k2', speicher: 'pia', email: 'pia@example.invalid', name: 'Pia Prüf', rolle: 'mitglied', hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: 'haus' },
  ], einladungen: [] });
  route = (await import('@/app/api/ankommen/route')) as unknown as typeof route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Regeln', () => {
  it('Inhaber sehen den Schritt „Euer Ort“, Mitglieder nicht; „fertig“ ist immer der letzte', async () => {
    const s = await import('@/lib/ankommen/schritte');
    expect(s.schritteFuer(true).map(x => x.id)).toContain('instanz');
    expect(s.schritteFuer(false).map(x => x.id)).not.toContain('instanz');
    expect(s.schritteFuer(false).at(-1)?.id).toBe('fertig');
  });
  it('nächster Schritt = erster ungesehener; nach „fertig“ immer fertig; Fortschritt ohne „fertig“', async () => {
    const s = await import('@/lib/ankommen/schritte');
    let st = s.standAnwenden({ schritte: {} }, { aktion: 'schritt', id: 'willkommen' }, '2026-11-29T10:00:00.000Z');
    expect(s.naechsterSchritt(st, false)).toBe('sicherheit');
    st = s.standAnwenden(st, { aktion: 'schritt', id: 'sicherheit', uebersprungen: true }, '2026-11-29T10:01:00.000Z');
    expect(st.schritte.sicherheit).toEqual({ am: '2026-11-29T10:01:00.000Z', uebersprungen: true });
    expect(s.fortschritt(st, false)).toEqual({ gesehen: 2, gesamt: 6 });
    st = s.standAnwenden(st, { aktion: 'fertig' }, '2026-11-29T10:02:00.000Z');
    expect(s.naechsterSchritt(st, true)).toBe('fertig');
    expect(s.standAnwenden(st, { aktion: 'neu' }, 'x')).toEqual({ schritte: {} });
  });
  it('Säubern behält nur bekannte Kennungen und Zeitpunkte — Fremdes fällt weg', async () => {
    const s = await import('@/lib/ankommen/schritte');
    expect(s.standSaeubern({ schritte: { willkommen: { am: '2026-11-29T10:00:00Z', text: 'geheim' }, boese: { am: '2026-11-29T10:00:00Z' }, paar: { am: 'gestern' } }, fertigAm: 'nie', name: 'x' }))
      .toEqual({ schritte: { willkommen: { am: '2026-11-29T10:00:00Z' } } });
    expect(s.opAus({ aktion: 'schritt', id: 'fertig' })).toBeNull();
    expect(s.opAus({ aktion: 'schritt', id: 'paar', uebersprungen: 'ja' })).toBeNull();
    expect(s.opAus({ aktion: 'loeschen' })).toBeNull();
  });
});

describe('Route /api/ankommen', () => {
  it('ohne Person 401, Dienstweg 403', async () => {
    expect((await rufe(route.GET, 'GET', {})).status).toBe(401);
    expect((await rufe(route.GET, 'GET', { 'x-make-key': 'pruef-schluessel-ankommen' })).status).toBe(403);
    expect((await rufe(route.POST, 'POST', { 'content-type': 'application/json', 'x-make-key': 'pruef-schluessel-ankommen', 'x-make-person': 'olaf' }, { aktion: 'fertig' })).status).toBe(403);
  });
  it('jede Person sieht und schreibt nur ihre eigene Spur (Sicht X bekommt nichts aus Y)', async () => {
    expect((await rufe(route.POST, 'POST', sitzung('pia'), { aktion: 'schritt', id: 'willkommen' })).status).toBe(200);
    const olaf = await rufe(route.GET, 'GET', sitzung('olaf'));
    expect(olaf.json.stand).toEqual({ schritte: {} });
    expect(olaf.json.inhaber).toBe(true);
    const pia = await rufe(route.GET, 'GET', sitzung('pia'));
    expect(Object.keys(pia.json.stand.schritte)).toEqual(['willkommen']);
    expect(pia.json.inhaber).toBe(false);
    // ?fuer= wird nie beachtet
    const r = await route.GET(new Request('http://test/api/ankommen?fuer=pia&person=pia', { headers: sitzung('olaf') }));
    expect((await r.json()).stand).toEqual({ schritte: {} });
  });
  it('„Euer Ort“ nur für Inhaber; Unbekanntes 400', async () => {
    expect((await rufe(route.POST, 'POST', sitzung('pia'), { aktion: 'schritt', id: 'instanz' })).status).toBe(403);
    expect((await rufe(route.POST, 'POST', sitzung('olaf'), { aktion: 'schritt', id: 'instanz' })).status).toBe(200);
    expect((await rufe(route.POST, 'POST', sitzung('olaf'), { aktion: 'schritt', id: 'gibtsnicht' })).status).toBe(400);
  });
  it('der Bestand liegt je Person mit Suffix und trägt keine Inhalte', async () => {
    await rufe(route.POST, 'POST', sitzung('olaf'), { aktion: 'fertig' });
    const roh = readFileSync(path.join(ordner, 'ankommen--olaf.json'), 'utf8');
    expect(roh).not.toMatch(/Olaf|Prüf|example/);
    expect(existsSync(path.join(ordner, 'ankommen.json'))).toBe(false);
  });
});

describe('Seite nur in der privaten App', () => {
  it('/os/ankommen gibt es nur in `privat` — nicht in `voll`, nicht in `business`; Route in voll und privat', async () => {
    const a = await import('@/lib/instanz/routen-arten');
    expect(a.seiteInArt('/os/ankommen', 'privat')).toBe(true);
    expect(a.seiteInArt('/os/ankommen', 'voll')).toBe(false);
    expect(a.seiteInArt('/os/ankommen', 'business')).toBe(false);
    // die Einrichtung bleibt in privat (Entscheidung „private App ohne Maschinerie“), nur die Zusammenarbeit nicht
    expect(a.seiteInArt('/os/onboarding', 'privat')).toBe(true);
    expect(a.seiteInArt('/os/onboarding/zusammenarbeit', 'privat')).toBe(false);
    // die Route gilt in voll und privat, nie in business
    const r = await import('@/lib/zugang/routen-register');
    expect(r.apiInArt('/api/ankommen', 'privat')).toBe(true);
    expect(r.apiInArt('/api/ankommen', 'voll')).toBe(true);
    expect(r.apiInArt('/api/ankommen', 'business')).toBe(false);
  });
  it('die Texte nennen keine Personen und keine Software-Namen', () => {
    for (const f of ['lib/ankommen/schritte.ts', 'components/privat/ankommen/Ankommen.tsx', 'components/privat/ankommen/GesundheitStufen.tsx', 'components/privat/ankommen/ZweiFaktorEinrichten.tsx']) {
      const t = readFileSync(path.join(process.cwd(), f), 'utf8');
      expect(t, f).not.toMatch(/\b(Kevin|Malin)\b/);
      expect(t, f).not.toMatch(/MAKE OS/);
    }
  });
});
