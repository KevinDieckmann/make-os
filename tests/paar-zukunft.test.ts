// ─── Ziele & Zukunft zu zweit (29.11., Private App Etappe C) — rein + Routen. Erfundene Personen, eigener Ordner. ─────────────────
// Wächter „Sicht X bekommt nichts aus Y“: persönliche Ziele anderer nur geteilt, Traum-Entwürfe anderer nie (nur die Anzahl), versiegelte
// Briefe ohne Text, Fotos nur zu sichtbaren Karten (sonst 404), anderer Haushalt bekommt nichts. Dazu Stand/409, 413 statt Kürzen,
// Art. 15/17 samt Fotos, Quartalsrückblick, Familienrunde ohne Zähler und getrennt von den Paarfragen.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { zielkarteSetzen, zielGrenzeVerletzt, zielKonflikte, istVermeidung, zielSichtbar, type Zielkarte } from '../lib/familie/zielkarte';
import { traumkarteSetzen, aufdeckenAnwenden, naechsteFrage, makiZurKarte, ueberschneidungen, INTERVIEW } from '../lib/familie/traumkarte';
import { ZUKUNFT_LEER, zukunftAnwenden, zukunftFuerPerson, zukunftOhnePerson, zukunftVonPerson, jahrePlus, briefSicht, type Zukunft } from '../lib/familie/zukunft';
import { ZukunftFehler, quartalVon, naechstesQuartal, pruefTerminAus } from '../lib/familie/zukunft-grund';
import { LEER, quartalAnwenden, quartalFuerPerson, FRAGEN } from '../lib/familie/monats-check';
import { rundeAnwenden, rundenOhnePerson, RUNDE_LEER } from '../lib/familie/familienrunde';

const { ordner } = vi.hoisted(() => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const fs = require('node:fs'), os = require('node:os'), p = require('node:path');
  const ordner = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-paar-zukunft-')) as string;
  process.env.MAKE_OS_DATEN_DIR = ordner;
  process.env.MAKE_OS_KEY = 'pruef-schluessel-paar-zukunft';
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return { ordner };
});

const T = '2026-11-29T10:00:00.000Z', H = '2026-11-29';
const A = 'person-a', B = 'person-b', C = 'person-c';
const fp = (v: unknown) => JSON.stringify(v);
const an = (z: Zukunft, ops: Parameters<typeof zukunftAnwenden>[1], p: string) => zukunftAnwenden(z, ops, p, [A, B], T, H, fp).zukunft;

describe('Zielkarte rein', () => {
  it('Annäherung, Grenze 3 gemeinsam + 1 persönlich, Konflikt, Prüftermin', () => {
    expect(istVermeidung('Weniger streiten')).toBe(true);
    expect(istVermeidung('Jeden Sonntag Familienzeit')).toBe(false);
    const k = (id: string, art: Zielkarte['art'], extra: Record<string, unknown> = {}) => zielkarteSetzen(undefined, { id, titel: `Ziel ${id}`, art, ...extra }, A, T, H);
    const drei = [k('a', 'gemeinsam'), k('b', 'familie'), k('c', 'neues')];
    expect(zielGrenzeVerletzt(drei, k('d', 'gemeinsam'))).toMatch(/drei|3/);
    expect(zielGrenzeVerletzt(drei, k('e', 'meins'))).toBeNull();
    expect(zielGrenzeVerletzt([...drei, k('e', 'meins')], k('f', 'meins'))).not.toBeNull();
    const viel = [k('x', 'gemeinsam', { bedarf: { abende: 3 } }), k('y', 'neues', { bedarf: { abende: 3 } })];
    expect(zielKonflikte(viel, 4).some(x => x.art === 'abende')).toBe(true);
    expect(pruefTerminAus('monat', H) > H).toBe(true);
    expect(() => zielkarteSetzen(undefined, { id: 'z', titel: 'x'.repeat(161) }, A, T, H)).toThrow(ZukunftFehler);
    const meins = k('m', 'meins');
    expect(zielSichtbar(meins, B)).toBe(false);
    expect(zielSichtbar({ ...meins, sicht: 'wir' }, B)).toBe(true);
  });
});

describe('Traumkarte rein', () => {
  it('Entwurf fremd 404, aktiv braucht Hindernis, Aufdecken erst wenn alle bereit, Maki fragt', () => {
    const k = traumkarteSetzen(undefined, { id: 't1', wunsch: 'Segeln an der Küste' }, A, T);
    expect(() => traumkarteSetzen(k, { warum: 'x' }, B, T)).toThrow(/Nicht gefunden/);
    expect(() => traumkarteSetzen(k, { status: 'aktiv' }, A, T)).toThrow(/Hindernis/);
    expect(naechsteFrage(k, A)?.feld).toBe('tun');
    expect(naechsteFrage(null, A)).toBe(INTERVIEW[0]);
    const bereit = { ...k, bereit: true };
    let r = aufdeckenAnwenden([bereit], [], A, [A, B], T);
    expect(r.aufgedeckt).toBe(0);
    r = aufdeckenAnwenden(r.karten, r.runde, B, [A, B], T);
    expect(r.aufgedeckt).toBe(1);
    expect(r.karten[0].aufgedecktAm).toBe(T);
    const tief = traumkarteSetzen(r.karten[0], { wahrscheinlich: 2 }, B, T);
    expect(makiZurKarte(tief, B)).toMatch(/umbauen|loslassen/);
    const b2 = { ...traumkarteSetzen(undefined, { id: 't2', wunsch: 'Segeln in Skandinavien' }, B, T), aufgedecktAm: T };
    expect(ueberschneidungen([r.karten[0], b2])[0]?.woerter).toContain('segel');
  });
});

describe('Zukunft rein — Sicht, Stand, Brief, Art. 15/17', () => {
  const basis = (): Zukunft => {
    let z = an(ZUKUNFT_LEER, [
      { bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'g1', titel: 'Sonntag Familienzeit', art: 'gemeinsam', warum: 'Nähe' } },
      { bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'p1', titel: 'GEHEIMES-ZIEL Marathon', art: 'meins' } },
      { bereich: 'traeume', op: 'upsert', eintrag: { id: 'e1', wunsch: 'ENTWURF-TRAUM Haus am See', bereit: true } },
      { bereich: 'woher', op: 'upsert', eintrag: { id: 'w1', titel: 'Kennengelernt', art: 'kennenlernen', datum: '2019-06' } },
    ], A);
    z = an(z, [{ bereich: 'briefe', op: 'upsert', eintrag: { id: 'br1', text: 'BRIEF-INHALT an uns', versiegeln: true } }], A);
    return z;
  };
  it('B sieht weder das persönliche Ziel noch den Entwurf noch den Brieftext — nur die Anzahl der Entwürfe', () => {
    const s = zukunftFuerPerson(basis(), B, H, fp);
    const roh = JSON.stringify(s);
    expect(roh).not.toContain('GEHEIMES-ZIEL');
    expect(roh).not.toContain('ENTWURF-TRAUM');
    expect(roh).not.toContain('BRIEF-INHALT');
    expect(s.aufdecken.vorbereitet).toEqual([{ person: A, anzahl: 1 }]);
    expect(s.briefe[0].zu).toBe(true);
    expect(zukunftFuerPerson(basis(), A, H, fp).briefe[0].zu).toBe(true);
  });
  it('versiegelter Brief: unveränderbar 409, einer je Jahr 409, offen ab zehn Jahre', () => {
    const z = basis();
    expect(z.briefe[0].offenAb).toBe(jahrePlus(H, 10));
    expect(jahrePlus('2028-02-29', 1)).toBe('2029-02-28');
    expect(() => an(z, [{ bereich: 'briefe', op: 'upsert', eintrag: { id: 'br1', text: 'neu' } }], B)).toThrow(expect.objectContaining({ status: 409 }));
    expect(() => an(z, [{ bereich: 'briefe', op: 'upsert', eintrag: { id: 'br2', text: 'zweiter' } }], B)).toThrow(expect.objectContaining({ status: 409 }));
    expect(briefSicht(z.briefe[0], jahrePlus(H, 10)).text).toBe('BRIEF-INHALT an uns');
  });
  it('Stand veraltet → 409 mit Konflikt; zu viele Änderungen → 413; fremdes persönliches Ziel ändern → 404', () => {
    const z = basis();
    expect(() => an(z, [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'g1', fortschritt: 20 }, stand: 'alt' }], B)).toThrow(expect.objectContaining({ status: 409 }));
    const ops = Array.from({ length: 21 }, (_, i) => ({ bereich: 'woher' as const, op: 'upsert' as const, eintrag: { id: `w${i + 9}`, titel: 'x' } }));
    expect(() => an(z, ops, A)).toThrow(expect.objectContaining({ status: 413 }));
    expect(() => an(z, [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'p1', titel: 'übernommen' } }], B)).toThrow(expect.objectContaining({ status: 404 }));
  });
  it('Art. 17: persönliches Ziel und Entwurf weg, Gemeinsames ohne Namen; Art. 15 nur Eigenes', () => {
    const z = basis();
    const r = zukunftOhnePerson(z, A);
    expect(r.zukunft.zielkarten.map(k => k.id)).toEqual(['g1']);
    expect(r.zukunft.traeume).toHaveLength(0);
    expect(JSON.stringify(r.zukunft)).not.toContain(A);
    const aus = JSON.stringify(zukunftVonPerson(z, B, H));
    expect(aus).not.toContain('GEHEIMES-ZIEL');
    expect(JSON.stringify(zukunftVonPerson(z, A, H))).not.toContain('BRIEF-INHALT');
  });
});

describe('Quartalsrückblick und Familienrunde rein', () => {
  it('Quartal: Antworten der anderen erst nach den eigenen; Monat hat „gestresst“', () => {
    expect(quartalVon('2026-11-29')).toBe('2026-Q4');
    expect(naechstesQuartal('2026-11-29') > '2026-12-31').toBe(true);
    expect(FRAGEN).toContain('stress');
    let c = quartalAnwenden(LEER, { quartal: '2026-Q4', antworten: { getragen: 'QUARTAL-GEHEIM' } }, A, T);
    expect(JSON.stringify(quartalFuerPerson(c.quartale![0], B))).not.toContain('QUARTAL-GEHEIM');
    c = quartalAnwenden(c, { quartal: '2026-Q4', antworten: { ziele: 'gut' } }, B, T);
    expect(JSON.stringify(quartalFuerPerson(c.quartale![0], B))).toContain('QUARTAL-GEHEIM');
  });
  it('Familienrunde: keine Zähler, Art. 17 leert nur „von“, getrennt von Paarfragen', () => {
    const b = rundeAnwenden(RUNDE_LEER, { op: 'upsert', eintrag: { id: 'r1', datum: H, beitraege: [{ wer: 'Kleine', highlight: 'Zoo', wunsch: 'Pizza' }] } }, A, T, H);
    expect(Object.keys(b)).toEqual(['runden']);
    expect(rundenOhnePerson(b, A).bestand.runden[0].von).toBe('');
    const quellen = ['lib/familie/paar-fragen.ts', 'lib/familie/zukunft.ts', 'lib/familie/monats-check.ts'].filter(f => existsSync(path.join(process.cwd(), f)));
    for (const f of quellen) expect(readFileSync(path.join(process.cwd(), f), 'utf8')).not.toMatch(/familienrunde/);
    const ui = readFileSync(path.join(process.cwd(), 'components/privat/zukunft/Familienrunde.tsx'), 'utf8');
    expect(ui).toContain('Praxis');
    expect(ui).not.toMatch(/\bSerie\b|Streak|\bPunkte\b|Score|\bin Folge\b/);
  });
});

// ── Routen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
type Route = { GET: (r: Request) => Promise<Response>; PATCH?: (r: Request) => Promise<Response>; POST?: (r: Request) => Promise<Response>; DELETE?: (r: Request) => Promise<Response> };
let zukunft: Route, bild: Route, runde: Route;
const kopf = (p?: string) => (p ? { 'x-make-user': p } : {}) as Record<string, string>;
const get = async (r: Route, url: string, p?: string) => { const x = await r.GET(new Request(`http://test${url}`, { headers: kopf(p) })); return { status: x.status, roh: await x.text() }; };
const schick = async (fn: (r: Request) => Promise<Response>, methode: string, url: string, p: string | undefined, body: unknown) => {
  const x = await fn(new Request(`http://test${url}`, { method: methode, headers: { ...kopf(p), 'content-type': 'application/json' }, body: JSON.stringify(body) }));
  return { status: x.status, j: await x.json() };
};
// 1×1-PNG (echte Signatur)
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string, haushalt?: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, ...(haushalt ? { haushalt } : {}) });
  await db.saveJson('konten', { konten: [k('k1', A, 'inhaber', 'Lena', 'haus-1'), k('k2', B, 'mitglied', 'Jonas', 'haus-1'), k('k3', C, 'mitglied', 'Mira', 'haus-2'), k('k4', 'person-d', 'mitglied', 'Ohne')], einladungen: [] });
  zukunft = (await import('@/app/api/familie/zukunft/route')) as unknown as Route;
  bild = (await import('@/app/api/familie/zukunft/bild/route')) as unknown as Route;
  runde = (await import('@/app/api/familie/runde/route')) as unknown as Route;
});
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Routen Ziele & Zukunft', () => {
  const U = '/api/familie/zukunft';
  it('ohne Sitzung 401, ohne Haushalt 403', async () => {
    expect((await get(zukunft, U)).status).toBe(401);
    expect((await get(zukunft, U, 'person-d')).status).toBe(403);
    expect((await get(runde, '/api/familie/runde', 'person-d')).status).toBe(403);
  });
  it('Entwurf + Foto: B und anderer Haushalt sehen nichts, Foto 404; nach dem Aufdecken sichtbar', async () => {
    const r1 = await schick(zukunft.PATCH!, 'PATCH', U, A, { ops: [{ bereich: 'traeume', op: 'upsert', eintrag: { id: 'tr1', wunsch: 'ROUTE-TRAUM Bergsommer', bereit: true } }] });
    expect(r1.status).toBe(200);
    const f = await schick(bild.POST!, 'POST', '/api/familie/zukunft/bild', A, { id: 'tr1', daten: PNG });
    expect(f.status).toBe(200);
    const name = f.j.bild as string;
    expect(name).toMatch(/^tb-/);
    expect((await get(bild, `/api/familie/zukunft/bild?name=${name}`, A)).status).toBe(200);
    expect((await get(bild, `/api/familie/zukunft/bild?name=${name}`, B)).status).toBe(404);
    expect((await get(bild, `/api/familie/zukunft/bild?name=${name}`, C)).status).toBe(404);
    expect((await get(zukunft, U, B)).roh).not.toContain('ROUTE-TRAUM');
    expect((await get(zukunft, U, C)).roh).not.toContain('ROUTE-TRAUM');
    await schick(zukunft.PATCH!, 'PATCH', U, A, { ops: [{ bereich: 'aufdecken', op: 'upsert' }] });
    await schick(zukunft.PATCH!, 'PATCH', U, B, { ops: [{ bereich: 'aufdecken', op: 'upsert' }] });
    expect((await get(zukunft, U, B)).roh).toContain('ROUTE-TRAUM');
    expect((await get(bild, `/api/familie/zukunft/bild?name=${name}`, B)).status).toBe(200);
    expect((await get(zukunft, U, C)).roh).not.toContain('ROUTE-TRAUM');
  });
  it('Foto zu groß → 413, kein echtes Foto → 400', async () => {
    const gross = `data:image/png;base64,${Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.alloc(2 * 1024 * 1024 + 10)]).toString('base64')}`;
    expect((await schick(bild.POST!, 'POST', '/api/familie/zukunft/bild', A, { id: 'tr1', daten: gross })).status).toBe(413);
    expect((await schick(bild.POST!, 'POST', '/api/familie/zukunft/bild', A, { id: 'tr1', daten: `data:image/png;base64,${Buffer.from('kein bild').toString('base64')}` })).status).toBe(400);
  });
  it('Stand veraltet → 409 mit aktuellem Stand; zu langer Text → 413', async () => {
    const neu = await schick(zukunft.PATCH!, 'PATCH', U, A, { ops: [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'zg', titel: 'Jeden Sonntag gemeinsam frühstücken', art: 'gemeinsam' } }] });
    expect(neu.status).toBe(200);
    const k409 = await schick(zukunft.PATCH!, 'PATCH', U, B, { ops: [{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: 'zg', fortschritt: 30 }, stand: 'veraltet' }] });
    expect(k409.status).toBe(409);
    expect(k409.j.aktuell?.zielkarten?.some((z: { id: string }) => z.id === 'zg')).toBe(true);
    const lang = await schick(zukunft.PATCH!, 'PATCH', U, A, { ops: [{ bereich: 'woher', op: 'upsert', eintrag: { id: 'wl', titel: 'x'.repeat(161) } }] });
    expect(lang.status).toBe(413);
  });
  it('Art. 15/17: Export ohne Fremdes, Konto-Löschen nimmt eigenes Foto und Entwurf mit', async () => {
    await schick(zukunft.PATCH!, 'PATCH', U, B, { ops: [{ bereich: 'traeume', op: 'upsert', eintrag: { id: 'trb', wunsch: 'B-ENTWURF Fahrradtour' } }] });
    const fb = await schick(bild.POST!, 'POST', '/api/familie/zukunft/bild', B, { id: 'trb', daten: PNG });
    expect(fb.status).toBe(200);
    const kd = await import('@/lib/datenschutz/konto-daten');
    const exA = JSON.stringify(await kd.kontoExport(A));
    expect(exA).toContain('ROUTE-TRAUM');
    expect(exA).not.toContain('B-ENTWURF');
    const datei = path.join(ordner, 'traumkarten-bilder', fb.j.bild);
    expect(existsSync(datei)).toBe(true);
    await kd.kontoLoeschen(B);
    expect(existsSync(datei)).toBe(false);
    const roh = (await get(zukunft, U, A)).roh;
    expect(roh).not.toContain('B-ENTWURF');
    expect(roh).not.toContain(B);
  });
  it('Familienrunde über die Route: Stand/409, anderer Haushalt sieht nichts', async () => {
    const r = await schick(runde.PATCH!, 'PATCH', '/api/familie/runde', A, { op: 'upsert', eintrag: { id: 'fr1', datum: H, beitraege: [{ wer: 'RUNDE-NAME', highlight: 'Zoo', wunsch: '' }] } });
    expect(r.status).toBe(200);
    expect((await get(runde, '/api/familie/runde', C)).roh).not.toContain('RUNDE-NAME');
    expect((await schick(runde.PATCH!, 'PATCH', '/api/familie/runde', A, { op: 'upsert', eintrag: { id: 'fr1', notiz: 'x' }, stand: 'alt' })).status).toBe(409);
  });
});
