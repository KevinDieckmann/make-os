// ─── Gespräche zu zweit (29.11., private App): Fragen-Tiefe, Antwort-Schritt, Stressmodus, Wochengespräch, Reflexion. ─────────────
// Rein: Katalog, Rotation ohne Wiederholung, Stress → leicht, Ebene 4 nur mit beiden, Art. 15/17. Route mit eigenem Datenordner:
// Wächter „Sicht X bekommt nichts aus Y“ — Antwort-Schritt erst nach eigener Antwort, „nur ich“ bleibt beim Absender, anderer Haushalt
// leer, ohne Sitzung 401, Dienstweg 403, Stand 409, Grenzen 413. Erfundene Personen, keine KI.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { FRAGEN_REIHE } from '@/lib/familie/paar-fragen';
import { fragenDerEbene, naechsteFrage, zuletztBenutzt, frageDesTages, ebeneFuerTag, zeigtHinweis } from '@/lib/familie/tiefe';
import {
  LEER, ebene4Offen, gespraecheFuerPerson, gespraecheOhnePerson, gespraecheVonPerson, tertialVon, reflexionAnbieten, entlastenFuer,
  type PaarGespraeche,
} from '@/lib/familie/gespraeche';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-paar-gespraeche-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-paar-gespraeche';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

const A = 'person-a', B = 'person-b', C = 'person-c';

describe('Fragen nach Tiefe (rein)', () => {
  it('Katalog: genug Fragen je Ebene, Kennungen eindeutig', () => {
    const n = (e: 1 | 2 | 3 | 4) => FRAGEN_REIHE.filter(f => f.tiefe === e).length;
    expect(n(1)).toBeGreaterThanOrEqual(40);
    expect(n(2)).toBeGreaterThanOrEqual(40);
    expect(n(3)).toBeGreaterThanOrEqual(25);
    expect(n(4)).toBeGreaterThanOrEqual(25);
    expect(new Set(FRAGEN_REIHE.map(f => f.id)).size).toBe(FRAGEN_REIHE.length);
  });
  it('Rotation: keine Wiederholung, solange die Ebene Unbenutztes hat', () => {
    const benutzt: { frageId: string; datum: string }[] = [];
    for (let i = 0; i < 40; i++) {
      const f = naechsteFrage(1, zuletztBenutzt(benutzt));
      expect(benutzt.some(b => b.frageId === f.id)).toBe(false);
      benutzt.push({ frageId: f.id, datum: `2026-01-${String((i % 28) + 1).padStart(2, '0')}` });
    }
  });
  it('Stress → Ebene 1 ohne belastende Fragen; Ebene 4 nie automatisch; Hinweis ab Ebene 3', () => {
    expect(ebeneFuerTag('2026-11-29', 3, true)).toBe(1);
    for (let t = 1; t <= 28; t++) expect(ebeneFuerTag(`2026-11-${String(t).padStart(2, '0')}`, 3)).toBeLessThan(4);
    expect(fragenDerEbene(1, true).some(f => f.belastend)).toBe(false);
    expect(frageDesTages({ stress: true }, '2026-11-29').tiefe).toBe(1);
    expect(zeigtHinweis({ tiefe: 3 })).toBe(true);
    expect(zeigtHinweis({ tiefe: 2 })).toBe(false);
  });
  it('Ebene 4 erst, wenn beide eingeladen haben', () => {
    expect(ebene4Offen({ hoechste: 2, ebene4: [A] }, [A, B])).toBe(false);
    expect(ebene4Offen({ hoechste: 2, ebene4: [A, B] }, [A, B])).toBe(true);
  });
});

describe('Sicht und Betroffenenrechte (rein)', () => {
  const g: PaarGespraeche = {
    ...LEER,
    reaktionen: [{ id: 're-1', von: A, an: B, am: '2026-11-29T10:00:00Z', bezug: { art: 'tagesfrage', id: 'tf-x' }, anstoss: 'nachfrage', text: 'Erzähl mehr' }],
    stressphasen: [
      { id: 'st-1', von: A, am: '2026-11-29T08:00:00Z', ab: '2026-11-29', bis: '2026-12-01', sichtbarkeit: 'nur-ich' },
      { id: 'st-2', von: B, am: '2026-11-29T08:00:00Z', ab: '2026-11-29', bis: '2026-12-01', sichtbarkeit: 'paar' },
    ],
    reflexionen: [
      { id: 'rf-1', von: A, am: '2026-11-29T08:00:00Z', tertial: '2026-T3', text: 'geheim', geteilt: false },
      { id: 'rf-2', von: B, am: '2026-11-29T08:00:00Z', tertial: '2026-T3', text: 'offen', geteilt: true },
    ],
  };
  it('„nur ich“ bleibt beim Absender, Antworten nur zwischen von und an', () => {
    const sB = gespraecheFuerPerson(g, B);
    expect(sB.stressphasen.map(p => p.id)).toEqual(['st-2']);
    expect(sB.reflexionen.map(r => r.id)).toEqual(['rf-2']);
    expect(gespraecheFuerPerson(g, C).reaktionen).toEqual([]);
    expect(entlastenFuer(g.stressphasen, [], A, '2026-11-30')).toEqual([B]);
    expect(entlastenFuer(g.stressphasen, [], B, '2026-11-30')).toEqual([]);
  });
  it('Art. 15/17: Export nur Eigenes, Löschen ohne Spur', () => {
    expect(JSON.stringify(gespraecheVonPerson(g, A))).toContain('geheim');
    expect(JSON.stringify(gespraecheVonPerson(g, A))).not.toContain('offen');
    const o = gespraecheOhnePerson(g, A);
    expect(o.anzahl).toBeGreaterThan(0);
    expect(JSON.stringify(o.gespraeche)).not.toContain(A);
    expect(JSON.stringify(o.gespraeche)).not.toContain('geheim');
  });
  it('Reflexion: dreimal im Jahr, nie direkt nach einem Streit', () => {
    expect(tertialVon('2026-04-30')).toBe('2026-T1');
    expect(tertialVon('2026-12-31')).toBe('2026-T3');
    expect(reflexionAnbieten([], [], A, '2026-11-29')).toBe(true);
    expect(reflexionAnbieten([], [{ datum: '2026-11-28' }], A, '2026-11-29')).toBe(false);
    expect(reflexionAnbieten(g.reflexionen, [], A, '2026-11-29')).toBe(false);
  });
});

type Route = { GET: (r: Request) => Promise<Response>; POST: (r: Request) => Promise<Response> };
let route: Route;
let heute = '';
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (p?: string, h: Record<string, string> = {}) => {
  const r = await route.GET(new Request('http://test/api/familie/gespraeche', { headers: { ...kopf(p), ...h } }));
  return { status: r.status, roh: await r.text() };
};
const post = async (p: string | undefined, body: unknown) => {
  const r = await route.POST(new Request('http://test/api/familie/gespraeche', { method: 'POST', headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: r.status, j: await r.json() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  heute = (await import('@/lib/finanzen/haushalt/monat')).heuteBerlin();
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt?: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}) });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2')], einladungen: [] });
  const { startBestand } = await import('@/lib/familie/speicher');
  await db.saveJson('familie--haus-1', { ...startBestand(new Date().toISOString()), tagesfragen: [{ id: 'ta-1', von: A, am: new Date().toISOString(), datum: heute, frageId: 'tf-01', antwort: 'Ein ruhiger Morgen' }] });
  route = (await import('@/app/api/familie/gespraeche/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Route /api/familie/gespraeche', () => {
  it('ohne Sitzung 401, Dienstweg 403', async () => {
    expect((await get()).status).toBe(401);
    expect((await get(undefined, { 'x-make-key': process.env.MAKE_OS_KEY! })).status).toBe(403);
  });
  it('Antwort-Schritt erst nach der eigenen Antwort', async () => {
    const vorher = await post(B, { aktion: 'reaktion', id: 're-b1', bezug: { art: 'tagesfrage', id: 'ta-1' }, anstoss: 'nachfrage', text: 'Erzähl mehr' });
    expect(vorher.status).toBe(403);
    const db = await import('@/lib/store/local-db');
    await db.updateJson<{ tagesfragen: unknown[] }>('familie--haus-1', f => ({ ...f!, tagesfragen: [...f!.tagesfragen, { id: 'ta-2', von: B, am: new Date().toISOString(), datum: heute, frageId: 'tf-01', antwort: 'Viel Arbeit' }] }));
    const r = await post(B, { aktion: 'reaktion', id: 're-b1', bezug: { art: 'tagesfrage', id: 'ta-1' }, anstoss: 'nachfrage', text: 'Erzähl mehr' });
    expect(r.status).toBe(200);
    expect((await post(B, { aktion: 'reaktion', id: 're-b2', bezug: { art: 'tagesfrage', id: 'ta-1' }, anstoss: 'freude', text: 'Noch eine' })).status).toBe(409);
    const a = JSON.parse((await get(A)).roh);
    expect(a.gespraeche.reaktionen.map((x: { id: string }) => x.id)).toContain('re-b1');
  });
  it('anderer Haushalt bekommt nichts', async () => {
    const c = await get(C);
    expect(c.status).toBe(200);
    expect(c.roh).not.toContain('re-b1');
    expect(c.roh).not.toContain('Erzähl mehr');
  });
  it('Stressphase „nur ich“ bleibt beim Absender, geteilte gibt dem anderen einen Hinweis', async () => {
    expect((await post(A, { aktion: 'stress-an', id: 'st-a', tage: 3, sichtbarkeit: 'nur-ich' })).status).toBe(200);
    const b = JSON.parse((await get(B)).roh);
    expect(JSON.stringify(b)).not.toContain('st-a');
    expect(b.stress.entlasten).toEqual([]);
    const ich = JSON.parse((await get(A)).roh);
    expect(ich.stress.eigen.id).toBe('st-a');
    expect(ich.frage.tiefe).toBe(1);
    expect((await post(A, { aktion: 'stress-aus', id: 'st-a', stand: 'falsch' })).status).toBe(409);
    const stand = ich.gespraeche.stressphasen.find((p: { id: string }) => p.id === 'st-a').stand;
    expect((await post(A, { aktion: 'stress-aus', id: 'st-a', stand })).status).toBe(200);
    expect((await post(B, { aktion: 'stress-an', id: 'st-b', tage: 2, sichtbarkeit: 'paar' })).status).toBe(200);
    const a2 = JSON.parse((await get(A)).roh);
    expect(a2.stress.entlasten.map((e: { person: string }) => e.person)).toEqual([B]);
  });
  it('Reflexion „nur für mich“ unsichtbar für den Partner; Grenzen → 413', async () => {
    expect((await post(A, { aktion: 'reflexion', id: 'rf-a', text: 'nur meine Sicht', geteilt: false })).status).toBe(200);
    expect((await get(B)).roh).not.toContain('nur meine Sicht');
    expect((await post(A, { aktion: 'reflexion', id: 'rf-a2', text: 'zweite', geteilt: false })).status).toBe(409);
    expect((await post(B, { aktion: 'reflexion', id: 'rf-b', text: 'x'.repeat(4001), geteilt: false })).status).toBe(413);
  });
  it('Tiefe: Stand nötig, Ebene 4 nur für sich selbst', async () => {
    expect((await post(A, { aktion: 'tiefe', hoechste: 3 })).status).toBe(200);
    expect((await post(B, { aktion: 'tiefe', hoechste: 1, stand: 'alt' })).status).toBe(409);
    const s = JSON.parse((await get(B)).roh).gespraeche.tiefe.stand;
    expect((await post(B, { aktion: 'tiefe', ebene4: true, stand: s })).status).toBe(200);
    const b = JSON.parse((await get(B)).roh);
    expect(b.gespraeche.tiefe.ebene4).toEqual([B]);
    expect(b.ebene4Offen).toBe(false);
  });
});
