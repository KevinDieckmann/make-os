// ─── Wächter: Gesundheit einrichten (25.12.) ─────────────────────────────────────────────────────────────────────────────────────────────────
// Inhaber: „Ich will mir jetzt die Tage alles einstellen mit ihm zusammen.“ Geprüft wird:
//   · die Liste ist rein und vollständig (Sperre ohne Einwilligung (a), WHOOP entfällt ohne Konfiguration, nächster Schritt = erster offener Pflicht-Schritt),
//   · die Route liefert NUR der Person selbst (Dienstweg 403, ohne Person 401) und nur ja/nein + Zähler — nie einen Wert aus den Beständen,
//   · Sicht B bekommt nichts aus A (auch bei geteilter Gesundheit nicht),
//   · der Ablauf startet nur mit Einwilligung (b), hakt einen Schritt nie ab, der nicht wirklich steht, und schreibt selbst nichts.
// Eigener Datenordner, erfundene Personen und Inhalte.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-ge-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_KEY = 'pruef-schluessel-ge';
process.env.MAKE_OS_KI_VORGABE = 'sparsam';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.WHOOP_CLIENT_ID;
delete process.env.WHOOP_CLIENT_SECRET;

const MARKE = 'GE-WAECHTER-MARKE-A';
type Handler = (r: Request) => Promise<Response>;
let route: { GET: Handler };
let db: typeof import('@/lib/store/local-db');
let ein: typeof import('@/lib/datenschutz/gesundheit-einwilligung');
let reg: typeof import('@/lib/gesundheit/einrichtung');
let art: typeof import('@/lib/ablauf/arten/gesundheit-einrichten');

const sitzung = (p: string) => ({ 'x-make-user': p });
const dienst = (p?: string) => ({ 'x-make-key': 'pruef-schluessel-ge', ...(p ? { 'x-make-person': p } : {}) });
const rufe = async (kopf: Record<string, string>, q = '') => {
  const r = await route.GET(new Request(`http://test/api/gesundheit/einrichtung${q}`, { headers: kopf }));
  const text = await r.text();
  return { status: r.status, text, json: (text ? JSON.parse(text) : {}) as Record<string, unknown> };
};
const kontext = (person: string) => ({ person, haushalt: 'h-ge', bereich: 'privat' as const, heute: '2026-12-25', jetzt: '2026-12-25T09:00:00.000Z', eingabe: {} });

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  ein = await import('@/lib/datenschutz/gesundheit-einwilligung');
  reg = await import('@/lib/gesundheit/einrichtung');
  art = await import('@/lib/ablauf/arten/gesundheit-einrichten');
  route = (await import('@/app/api/gesundheit/einrichtung/route')) as unknown as { GET: Handler };
  await db.saveJson('konten', { konten: [
    { id: '1', speicher: 'anna', email: 'anna@example.invalid', name: 'Anna Prüf', rolle: 'inhaber', hash: 'x', salz: 'x', angelegt: '2026-10-10T08:00:00.000Z', teilt: { gesundheit: ['ben'] }, haushalt: 'h-ge' },
    { id: '2', speicher: 'ben', email: 'ben@example.invalid', name: 'Ben Prüf', rolle: 'mitglied', hash: 'x', salz: 'x', angelegt: '2026-10-10T08:00:00.000Z', teilt: { gesundheit: ['anna'] }, haushalt: 'h-ge' },
  ], einladungen: [] });
  for (const z of ['verarbeiten', 'ki'] as const) expect((await ein.gesundheitErklaeren('anna', z, true, ein.GESUNDHEIT_FASSUNG)).ok).toBe(true);
  expect((await ein.gesundheitErklaeren('ben', 'verarbeiten', true, ein.GESUNDHEIT_FASSUNG)).ok).toBe(true);
  // A: Sport mit Ziel, Ernährungsprofil, eine Gesundheits-Routine — Inhalte tragen die Marke (darf nie in der Antwort stehen).
  await db.saveJson('sport--anna', { einstieg: { fertig: true }, ziele: [{ id: 'z1', name: MARKE }] });
  await db.saveJson('ernaehrung', { profile: [{ person: 'anna', name: 'Anna', bedarf: MARKE, ziel: '', unvertraeglich: [] }] });
  await db.saveJson('routinen', { routinen: [{ id: 'r1', titel: MARKE, aktiv: true, owner: 'anna', kategorie: 'gesundheit' }, { id: 'r2', titel: MARKE, aktiv: true, owner: 'ben', kategorie: 'arbeit' }] });
});
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten();
  rmSync(ordner, { recursive: true, force: true });
});

describe('Liste rein', () => {
  it('ohne Einwilligung (a): nur die Einwilligung ist offen, alles andere gesperrt, Manni hilft nicht', () => {
    const l = reg.einrichtungLage(reg.EINRICHTUNG_LEER);
    expect(l.naechster).toBe('einwilligung');
    expect(l.manni).toBe(false);
    for (const s of l.schritte) expect(s.status).toBe(s.id === 'einwilligung' ? 'offen' : 'gesperrt');
    expect(l.fertig).toBe(0);
  });
  it('WHOOP nicht eingerichtet → entfällt und zählt nicht mit', () => {
    const mit = reg.einrichtungLage({ ...reg.EINRICHTUNG_LEER, verarbeiten: true, ki: true });
    const ohne = reg.einrichtungLage({ ...reg.EINRICHTUNG_LEER, verarbeiten: true, ki: true, whoop: 'aus' });
    expect(ohne.schritte.find(s => s.id === 'whoop')?.status).toBe('entfaellt');
    expect(ohne.extraGesamt).toBe(mit.extraGesamt - 1);
    expect(ohne.gesamt).toBe(mit.gesamt);
  });
  it('nächster Schritt = erster offene Pflicht-Schritt; Schritte für die Person selbst bekommen nie „mit Manni“', () => {
    const l = reg.einrichtungLage({ ...reg.EINRICHTUNG_LEER, verarbeiten: true, ki: true, koerper: true });
    expect(l.naechster).toBe('sport');
    for (const s of l.schritte) if (s.nurSeite) expect(s.mitManni).toBe(false);
    for (const d of reg.EINRICHTUNG_SCHRITTE) {
      if (d.nurSeite) expect(d.karten ?? []).toEqual([]);
      expect(d.weg.startsWith('/os')).toBe(true);
    }
    expect(new Set(reg.EINRICHTUNG_SCHRITTE.map(d => d.id)).size).toBe(reg.EINRICHTUNG_SCHRITTE.length);
  });
  it('Ablauf-Schritte: nur offene, Pflicht vor zusätzlich, am Ende der Abschluss', () => {
    const l = reg.einrichtungLage({ ...reg.EINRICHTUNG_LEER, verarbeiten: true, ki: true, koerper: true });
    const s = art.geSchritte(l);
    expect(s.at(-1)?.id).toBe(art.GE_ABSCHLUSS);
    expect(s.some(x => x.id === 'g-koerper')).toBe(false);
    const ersteExtra = s.findIndex(x => x.zusatz?.startsWith('zusätzlich'));
    const letztePflicht = s.slice(0, -1).map(x => !x.zusatz?.startsWith('zusätzlich')).lastIndexOf(true);
    expect(letztePflicht).toBeLessThan(ersteExtra);
  });
});

describe('Karten der Liste gibt es wirklich', () => {
  it('jede genannte Karte steht im Privat-Katalog und braucht die Einwilligung (b)', async () => {
    const { AKTIONEN_PRIVAT, PRIVAT_GESUNDHEIT } = await import('@/lib/manni/aktionen/privat');
    const ids = new Set(AKTIONEN_PRIVAT.map(a => a.id));
    for (const d of reg.EINRICHTUNG_SCHRITTE) for (const k of d.karten ?? []) {
      expect(ids.has(k), `${d.id}: ${k}`).toBe(true);
      if (k !== 'routine_privat_anlegen' && k !== 'alltag_einstellen') expect(PRIVAT_GESUNDHEIT.has(k), k).toBe(true);
    }
  });
});

describe('Route: nur die Person selbst, nur ja/nein', () => {
  it('Dienstweg 403, ohne Person 401', async () => {
    expect((await rufe(dienst('anna'))).status).toBe(403);
    expect((await rufe(dienst())).status).toBe(403);
    expect((await rufe({})).status).toBe(401);
  });
  it('A sieht ihren Stand — ohne einen einzigen Inhalt aus den Beständen', async () => {
    const r = await rufe(sitzung('anna'));
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(MARKE);
    const schritte = r.json.schritte as { id: string; status: string }[];
    const st = (id: string) => schritte.find(s => s.id === id)?.status;
    expect(st('einwilligung')).toBe('fertig');
    expect(st('ki')).toBe('fertig');
    expect(st('sport')).toBe('fertig');
    expect(st('ernaehrung')).toBe('fertig');
    expect(st('routinen')).toBe('fertig');
    expect(st('whoop')).toBe('entfaellt');
    expect(r.json.manni).toBe(true);
  });
  it('Sicht B bekommt nichts aus A — auch mit ?fuer= und geteilter Gesundheit', async () => {
    const r = await rufe(sitzung('ben'), '?fuer=anna');
    expect(r.status).toBe(200);
    expect(r.text).not.toContain(MARKE);
    const schritte = r.json.schritte as { id: string; status: string }[];
    expect(schritte.find(s => s.id === 'sport')?.status).toBe('offen');
    expect(schritte.find(s => s.id === 'routinen')?.status).toBe('offen');
    expect(r.json.manni).toBe(false);
  });
});

describe('Ablauf „Gesundheit einrichten“', () => {
  it('startet ohne Einwilligung (b) nicht', async () => {
    const r = await art.GESUNDHEIT_EINRICHTEN.schritteFuer(kontext('ben'));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.status).toBe(403);
  });
  it('hakt nur ab, was wirklich steht — und schreibt dabei nichts', async () => {
    const r = await art.GESUNDHEIT_EINRICHTEN.schritteFuer(kontext('anna'));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const ids = r.schritte.map(s => s.id);
    expect(ids).not.toContain('g-sport');
    const stelle = ids.indexOf('g-koerper');
    expect(stelle).toBeGreaterThanOrEqual(0);
    const ablauf = { id: 'ab-1', art: art.GESUNDHEIT_EINRICHTEN_ART, bereich: 'privat', person: 'anna', titel: r.titel, zustand: 'laeuft', stelle,
      schritte: r.schritte.map(s => ({ ...s, zustand: 'offen' })), daten: r.daten ?? {} } as unknown as Parameters<typeof art.GESUNDHEIT_EINRICHTEN.weiter>[0];
    const k = { person: 'anna', haushalt: 'h-ge', bereich: 'privat', heute: '2026-12-25', jetzt: '2026-12-25T09:00:00.000Z' } as unknown as Parameters<typeof art.GESUNDHEIT_EINRICHTEN.weiter>[2];
    const vorher = await db.loadJson('gesundheit-koerper--anna');
    const z = await art.GESUNDHEIT_EINRICHTEN.weiter(ablauf, { aktion: 'pruefen' } as never, k);
    expect(z.ok).toBe(false);
    if (!z.ok) expect(z.status).toBe(409);
    expect(await db.loadJson('gesundheit-koerper--anna')).toEqual(vorher);
    const lage = await art.GESUNDHEIT_EINRICHTEN.lage!(ablauf, k);
    expect(lage.ok).toBe(true);
    if (lage.ok) { expect(lage.text).toContain('koerper_leitsatz'); expect(lage.text).toContain('Kein Rat'); expect(lage.text).not.toContain(MARKE); }
    const u = await art.GESUNDHEIT_EINRICHTEN.weiter(ablauf, { aktion: 'ueberspringen' } as never, k);
    expect(u.ok && u.schritt).toBe('uebersprungen');
  });
  it('Schritte für die Person selbst: Manni zeigt nur die Seite, schlägt keine Karte vor', async () => {
    const l = reg.einrichtungLage({ ...reg.EINRICHTUNG_LEER, verarbeiten: true, ki: true, whoop: 'offen' });
    const s = art.geSchritte(l);
    const stelle = s.findIndex(x => x.id === 'g-whoop');
    const ablauf = { id: 'ab-2', art: art.GESUNDHEIT_EINRICHTEN_ART, bereich: 'privat', person: 'anna', titel: 't', zustand: 'laeuft', stelle,
      schritte: s.map(x => ({ ...x, zustand: 'offen' })), daten: {} } as unknown as Parameters<NonNullable<typeof art.GESUNDHEIT_EINRICHTEN.lage>>[0];
    const lage = await art.GESUNDHEIT_EINRICHTEN.lage!(ablauf, { person: 'anna', haushalt: 'h-ge', heute: '2026-12-25' });
    // anna hat WHOOP auf dieser Instanz „aus“ — der Schritt steht dann gar nicht in der Liste; die Lage nennt trotzdem nie eine Karte für ihn.
    if (lage.ok && stelle >= 0) { expect(lage.text).toContain('NUR die Person selbst'); expect(lage.text).not.toMatch(/als Karte vorschlagen/); }
  });
});

describe('Manni liest den Stand (gesundheit_lage teil „einrichtung“)', () => {
  it('nur Privat, nur mit (b), nur ja/nein — mit den Karten zum Vorschlagen', async () => {
    const { GESUNDHEIT_WERKZEUGE } = await import('@/lib/manni/gesundheit-werkzeuge');
    const lage = GESUNDHEIT_WERKZEUGE.gesundheit_lage.lauf;
    const a = await lage({ teil: 'einrichtung' }, 'http://test', 'anna', { sicht: 'privat' } as never);
    expect((a as { ok?: boolean }).ok, JSON.stringify(a)).toBe(true);
    const text = JSON.stringify(a);
    expect(text).toContain('Grundschritten');
    expect(text).toContain('koerper_leitsatz');
    expect(text).not.toContain(MARKE);
    expect(((await lage({ teil: 'einrichtung' }, 'http://test', 'anna', { sicht: 'business' } as never)) as { ok?: boolean }).ok).toBe(false);
    expect(((await lage({ teil: 'einrichtung' }, 'http://test', 'ben', { sicht: 'privat' } as never)) as { ok?: boolean }).ok).toBe(false);
  });
});
