// ─── Rolle „operativ“ (05.11., Kevin: „Sie sind in der operativen … aber niemals was mit Finanzen“) ─────────────────────────────────
// Wächter „Sicht operativ bekommt nichts aus Firmenfinanzen/Management“: ein Konto mit `finanzRecht: 'business'` + `operativ: true` arbeitet
// im Business mit (Markttraktion, Produkte, Aufgaben, Planung), bekommt aber keine Finanzplanung, Rechnungen, Konten, Steuern, Index/Cockpit,
// Head of Finance, Gesellschafts-Register. Statisch (jede Route aus FIRMENFINANZ_ROUTEN hat das Tor in jeder Methode), rein (Konto-Sicht,
// Leiste, Werkzeug, Team) und zur Laufzeit (403 für operativ, Gegenprobe Partner „nur Business“ unverändert).
// Eigener Datenordner, erfundene Konten (`@example.invalid`), kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-operativ-'));
Object.assign(process.env, {
  MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-operativ', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus',
  MAKE_OS_BRAIN_INDEX: path.join(ordner, 'brain-index.sqlite'), MAKE_VAULT_DIR: path.join(ordner, 'vault'),
});
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true, maxRetries: 3 });
});

const HAUS = 'haus-op';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}, angelegt = '2026-01-01') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher[0].toUpperCase()}${speicher.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt, teilt: { gesundheit: [] }, ...extra });
const KONTEN = [
  konto('k1', 'inhaberin', 'inhaber', { haushalt: HAUS }),
  konto('k2', 'zweite', 'mitglied', { haushalt: HAUS }, '2026-01-02'),
  konto('k3', 'partner', 'mitglied', { haushalt: HAUS, finanzRecht: 'business' }, '2026-01-03'),
  konto('k4', 'vertrieb', 'mitglied', { haushalt: HAUS, finanzRecht: 'business', operativ: true }, '2026-01-04'),
  konto('k5', 'vertrieb-zwei', 'mitglied', { haushalt: HAUS, finanzRecht: 'business', operativ: true }, '2026-01-05'),
  // `operativ` ohne finanzRecht zählt nicht — volles Mitglied wie vorher.
  konto('k6', 'falsch', 'mitglied', { haushalt: HAUS, operativ: true }, '2026-01-06'),
];
type H = (r: Request, ctx?: unknown) => Promise<Response>;
const rufe = async (h: H, pfad: string, person: string, method = 'GET', body?: unknown) => {
  const r = await h(new Request(`http://test${pfad}`, { method, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  return { status: r.status, text: await r.text() };
};

let db: typeof import('@/lib/store/local-db');
beforeAll(async () => {
  db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
});

describe('statisch: jede Route der Firmenfinanzen hat das Tor in jeder Methode', () => {
  it('FIRMENFINANZ_ROUTEN', async () => {
    const { FIRMENFINANZ_ROUTEN, ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    expect(FIRMENFINANZ_ROUTEN.length).toBeGreaterThan(10);
    const fehlt: string[] = [];
    for (const r of FIRMENFINANZ_ROUTEN) {
      expect(ROUTEN_REGISTER[r], `${r} im Register`).toBeTruthy();
      const datei = path.join(process.cwd(), 'app/api', r, 'route.ts');
      expect(existsSync(datei), datei).toBe(true);
      const text = readFileSync(datei, 'utf8');
      const methoden = [...text.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g)];
      expect(methoden.length, r).toBeGreaterThan(0);
      for (const m of methoden) {
        // Die erste Anweisung im Körper ist das Tor.
        const rest = text.slice(m.index! + m[0].length);
        const koerper = rest.slice(rest.indexOf('{') + 1).trimStart();
        if (!koerper.startsWith('if (await firmenFinanzenGesperrt(req)) return nurOperativ();')) fehlt.push(`${r} ${m[1]}`);
      }
    }
    expect(fehlt).toEqual([]);
  });
});

describe('rein: Konto-Sicht, Leiste, Werkzeug, Team', () => {
  it('Konto-Sicht', async () => {
    const { kontoSichtAus, firmenFinanzenAus } = await import('@/lib/zugang/konto-sicht');
    const st = { konten: KONTEN as never[] };
    const v = kontoSichtAus(st, 'vertrieb');
    expect(v).toMatchObject({ imHaushalt: true, nurBusiness: true, operativ: true, firmenFinanzen: false, privat: false, business: true, vollesMitglied: false });
    expect(firmenFinanzenAus(v)).toBe(true);
    expect(kontoSichtAus(st, 'partner')).toMatchObject({ nurBusiness: true, operativ: false, firmenFinanzen: true });
    expect(kontoSichtAus(st, 'inhaberin')).toMatchObject({ operativ: false, firmenFinanzen: true, privat: true });
    expect(kontoSichtAus(st, 'falsch')).toMatchObject({ operativ: false, firmenFinanzen: true, nurBusiness: false });
  });
  it('Leiste und Werkzeug ohne Finanzen', async () => {
    const { leisteFuer } = await import('@/lib/make-one/spaces');
    const { werkzeugFuer, werkzeugFuerKonto } = await import('@/lib/make-one/werkzeuge');
    const labels = (op: boolean) => leisteFuer('business', true, op).map(e => e.label);
    expect(labels(false)).toContain('Finanzen');
    expect(labels(true)).not.toContain('Finanzen');
    expect(labels(true)).toContain('Markttraktion');
    const w = werkzeugFuer('/os/finanzen', '?s=business');
    expect(w).toBeTruthy();
    expect(werkzeugFuerKonto(w, true, false)).toBeTruthy();
    expect(werkzeugFuerKonto(w, true, true)).toBeNull();
  });
  it('Team: operative Konten gehören dazu, Partner nicht', async () => {
    const { teamAusKonten } = await import('@/lib/crm/team-liste');
    const t = teamAusKonten(KONTEN)!;
    expect(t.map(m => m.id)).toEqual(['inhaberin', 'zweite', 'vertrieb', 'vertrieb-zwei', 'falsch']);
    expect(t[0].verantwortet).toEqual(['sales']);
    expect(t[1].verantwortet).toEqual(['marketing', 'event']);
    expect(t[2].verantwortet).toEqual([]);
    expect(new Set(t.map(m => m.farbe)).size).toBe(t.length);
  });
});

describe('Laufzeit: operativ → 403, Partner wie bisher', () => {
  it('Finanzplanung (finanz-business) über planZugangFuer', async () => {
    const { planZugangFuer } = await import('@/lib/finanzen/haushalt/zugriff');
    expect(await planZugangFuer('vertrieb')).toBeNull();
    expect((await planZugangFuer('partner'))?.sicht).toBe('business');
    expect((await planZugangFuer('inhaberin'))?.sicht).toBe('privat');
    const R = (await import('@/app/api/finanzplan/route')) as unknown as { GET: H };
    expect((await rufe(R.GET, '/api/finanzplan', 'vertrieb')).status).toBe(403);
  });
  it('Routen der Firmenfinanzen: 403 mit Hinweis, nichts gelesen', async () => {
    const wege: [string, () => Promise<unknown>][] = [
      ['/api/business', () => import('@/app/api/business/route')],
      ['/api/steuern', () => import('@/app/api/steuern/route')],
      ['/api/finanzchef', () => import('@/app/api/finanzchef/route')],
      ['/api/gesellschaften', () => import('@/app/api/gesellschaften/route')],
      ['/api/state/finance', () => import('@/app/api/state/finance/route')],
    ];
    for (const [pfad, lade] of wege) {
      const R = (await lade()) as { GET: H };
      const r = await rufe(R.GET, pfad, 'vertrieb');
      expect(r.status, pfad).toBe(403);
      expect(r.text, pfad).toContain('operativ');
    }
  });
  it('Gegenprobe: Partner „nur Business“ wird vom neuen Tor nicht gesperrt', async () => {
    const { firmenFinanzenGesperrtFuer } = await import('@/lib/zugang/operativ');
    expect(await firmenFinanzenGesperrtFuer('partner')).toBe(false);
    expect(await firmenFinanzenGesperrtFuer('inhaberin')).toBe(false);
    expect(await firmenFinanzenGesperrtFuer('vertrieb')).toBe(true);
    expect(await firmenFinanzenGesperrtFuer(null)).toBe(false);
  });
  it('Manni: Bereich Finanzen aus, keine Finanz-Heads', async () => {
    const { kiSchalterFuer } = await import('@/lib/datenschutz/ki-einstellungen');
    expect((await kiSchalterFuer('vertrieb')).bereiche.finanzen).toBe(false);
    expect((await kiSchalterFuer('partner')).bereiche.finanzen).toBe((await kiSchalterFuer('inhaberin')).bereiche.finanzen);
    const { kontoSichtAus } = await import('@/lib/zugang/konto-sicht');
    const { headsFuer } = await import('@/lib/agenten/sicht');
    const st = { konten: KONTEN as never[] };
    const op = headsFuer(kontoSichtAus(st, 'vertrieb')).map(h => h.id);
    const partner = headsFuer(kontoSichtAus(st, 'partner')).map(h => h.id);
    expect(op).toContain('sales');
    expect(op).toContain('marketing');
    for (const id of ['finanzen', 'strategie', 'recht']) { expect(op).not.toContain(id); expect(partner).toContain(id); }
  });
  it('Fristen (Kalender, Heute, Glocke): keine Zahlungen/Rechnungen für operativ, Partner unverändert', async () => {
    await db.saveJson('finanzplan', {
      firmen: [], zahlungen: [{ id: 'z1', titel: 'Miete Büro', betrag: 1000, faellig: '2026-11-20', status: 'offen', firmaId: 'ug' }],
      rechnungen: [{ id: 'r1', titel: 'Rechnung Beispiel', betrag: 2000, faellig: '2026-11-22', status: 'gestellt', firmaId: 'ug' }],
    });
    const { fristenQuellenLesen } = await import('@/lib/kalender/fristen-server');
    const op = await fristenQuellenLesen('vertrieb');
    expect(op.zahlungen).toBeUndefined();
    expect(op.rechnungen).toBeUndefined();
    expect(op.steuer ?? []).toEqual([]);
    const partner = await fristenQuellenLesen('partner');
    expect(partner.zahlungen?.length).toBe(1);
    expect(partner.rechnungen?.length).toBe(1);
  });
  it('Fluss und Startfläche: keine Business-Liquidität, keine Kontostände für operativ', async () => {
    const { flussLaden } = await import('@/lib/fluss/server');
    expect(await flussLaden({ bereich: 'finanzen-business', person: 'vertrieb', heute: '2026-11-05' } as never)).toBeNull();
    expect(await flussLaden({ bereich: 'finanzen-business', person: 'partner', heute: '2026-11-05' } as never)).not.toBeNull();
    const { GET } = await import('@/app/api/startflaeche/route');
    const r = await rufe(GET as H, '/api/startflaeche', 'vertrieb');
    expect(r.status).toBe(200);
    expect(r.text).toContain('nicht freigegeben');
    expect(r.text).not.toContain('auf den Konten');
  });
  it('Business-Score nicht für operativ', async () => {
    const { scoreRechteFuer } = await import('@/lib/scores/server');
    expect((await scoreRechteFuer('vertrieb')).business).toBe(false);
  });
  it('Haushalt-Route: operativ nur auf „nur Business“, nie Inhaber, fällt mit finanzRecht', async () => {
    const R = (await import('@/app/api/konto/haushalt/route')) as unknown as { PUT: H };
    const lies = async (s: string) => ((await db.loadJson<{ konten: Record<string, unknown>[] }>('konten'))!.konten.find(k => k.speicher === s))!;
    expect((await rufe(R.PUT, '/api/konto/haushalt', 'inhaberin', 'PUT', { speicher: 'partner', haushalt: HAUS, finanzRecht: 'business', operativ: true })).status).toBe(200);
    expect((await lies('partner')).operativ).toBe(true);
    expect((await rufe(R.PUT, '/api/konto/haushalt', 'inhaberin', 'PUT', { speicher: 'partner', haushalt: HAUS, finanzRecht: null })).status).toBe(200);
    expect((await lies('partner')).operativ).toBeUndefined();
    expect((await rufe(R.PUT, '/api/konto/haushalt', 'inhaberin', 'PUT', { speicher: 'inhaberin', haushalt: HAUS, finanzRecht: 'business', operativ: true })).status).toBe(200);
    expect((await lies('inhaberin')).operativ).toBeUndefined();
    expect((await rufe(R.PUT, '/api/konto/haushalt', 'inhaberin', 'PUT', { speicher: 'partner', haushalt: HAUS, operativ: 'ja' })).status).toBe(400);
    expect((await rufe(R.PUT, '/api/konto/haushalt', 'vertrieb', 'PUT', { speicher: 'vertrieb', haushalt: HAUS, finanzRecht: null })).status).toBe(403);
  });
});
