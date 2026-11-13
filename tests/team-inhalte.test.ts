// ─── Wächter „Team bekommt nichts aus Inhalten“ (13.11., Kevin: „Das Team hat mit Inhalten nichts zu tun“) ─────────────────────────
// Inhalte = Social, Redaktion (Beiträge), Positionierung, Newsletter-Texte. Nur volle Mitglieder arbeiten daran; dafür gibt es bewusst KEINE
// Team-Freigabe. Geprüft wird in drei Schichten:
//   (a) statisch: jede Route aus INHALTE_ROUTEN beginnt in jeder Methode mit dem Tor `inhalteGesperrt` (lib/zugang/operativ.ts),
//   (b) rein: die Middleware-Whitelist (OPERATIV_ROUTEN/OPERATIV_SEITEN) lässt keine Inhalts-Route und keine Social-/Marketing-Seite durch —
//       auch nicht mit ALLEN Modulen freigegeben,
//   (c) Laufzeit: ein operatives Team-Konto (alle Module frei) bekommt 403 auf jede Methode; Gegenprobe Inhaberin und volles Mitglied 200.
// Eigener Datenordner, erfundene Konten (`@example.invalid`), kein Netz.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'make-os-inhalte-'));
Object.assign(process.env, {
  MAKE_OS_DATEN_DIR: ordner, MAKE_OS_KEY: 'pruef-schluessel-inhalte', MAKE_OS_EMBEDDINGS: 'aus', MAKE_OS_DOKU_WURZEL: 'aus',
  MAKE_OS_BRAIN_INDEX: path.join(ordner, 'brain-index.sqlite'), MAKE_VAULT_DIR: path.join(ordner, 'vault'),
});
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;
afterAll(async () => {
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  rmSync(ordner, { recursive: true, force: true, maxRetries: 3 });
});

const HAUS = 'haus-inhalte';
const ALLE_MODULE = ['aufgaben', 'planung', 'fulfillment', 'websites'];
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}, angelegt = '2026-01-01') =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher[0].toUpperCase()}${speicher.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt, teilt: { gesundheit: [] }, ...extra });
const KONTEN = [
  konto('k1', 'inhaberin', 'inhaber', { haushalt: HAUS }),
  konto('k2', 'zweite', 'mitglied', { haushalt: HAUS }, '2026-01-02'),
  konto('k3', 'team', 'mitglied', { haushalt: HAUS, finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug', 'kdv'], module: ALLE_MODULE } }, '2026-01-03'),
];
type H = (r: Request, ctx?: unknown) => Promise<Response>;
const rufe = async (h: H, pfad: string, person: string, method = 'GET', body?: unknown) => {
  const r = await h(new Request(`http://test${pfad}`, { method, headers: { 'content-type': 'application/json', 'x-make-user': person }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) }), { params: Promise.resolve({}) });
  return { status: r.status, text: await r.text() };
};

beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: KONTEN, einladungen: [] });
});

const methodenVon = (r: string): string[] => {
  const text = readFileSync(path.join(process.cwd(), 'app/api', r, 'route.ts'), 'utf8');
  return [...text.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g)].map(m => m[1]);
};

describe('(a) statisch: jede Inhalts-Route hat das Tor in jeder Methode', () => {
  it('INHALTE_ROUTEN', async () => {
    const { INHALTE_ROUTEN, ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const fehlt: string[] = [];
    for (const r of INHALTE_ROUTEN) {
      expect(ROUTEN_REGISTER[r], `${r} im Register`).toBeTruthy();
      const datei = path.join(process.cwd(), 'app/api', r, 'route.ts');
      expect(existsSync(datei), datei).toBe(true);
      const text = readFileSync(datei, 'utf8');
      const methoden = [...text.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\s*\(/g)];
      expect(methoden.length, r).toBeGreaterThan(0);
      for (const m of methoden) {
        const rest = text.slice(m.index! + m[0].length);
        const koerper = rest.slice(rest.indexOf('{') + 1).trimStart();
        if (!koerper.startsWith('if (await inhalteGesperrt(req)) return nurOhneInhalte();')) fehlt.push(`${r} ${m[1]}`);
      }
    }
    expect(fehlt).toEqual([]);
  });

  it('jede Social-Route mit Person steht in der Liste (neue Social-Route = automatisch geprüft)', async () => {
    const { INHALTE_ROUTEN, ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const social = Object.entries(ROUTEN_REGISTER).filter(([k, v]) => k.startsWith('social') && !JSON.stringify(v).includes('"offen"')).map(([k]) => k);
    expect(social.length).toBeGreaterThan(3);
    for (const k of social) expect(INHALTE_ROUTEN as readonly string[], k).toContain(k);
  });
});

describe('(b) rein: die Whitelist lässt keine Inhalte durch — auch mit allen Modulen', () => {
  it('keine Inhalts-Route in OPERATIV_ROUTEN', async () => {
    const { INHALTE_ROUTEN } = await import('@/lib/zugang/routen-register');
    const { OPERATIV_ROUTEN, operativApiErlaubt } = await import('@/lib/zugang/freigabe');
    for (const r of INHALTE_ROUTEN) {
      expect(OPERATIV_ROUTEN[r], r).toBeUndefined();
      for (const m of ['GET', 'POST', 'PATCH', 'PUT', 'DELETE']) expect(operativApiErlaubt(`/api/${r}`, m, ALLE_MODULE), `${m} ${r}`).toBe(false);
    }
    for (const k of Object.keys(OPERATIV_ROUTEN)) expect(/social|marketing|redaktion|positionierung|newsletter/.test(k), k).toBe(false);
  });

  it('keine Social-/Marketing-Seite in OPERATIV_SEITEN', async () => {
    const { OPERATIV_SEITEN, operativSeiteErlaubt } = await import('@/lib/zugang/freigabe');
    for (const s of OPERATIV_SEITEN) {
      expect(/social|marketing|redaktion|positionierung|newsletter/.test(s.muster), s.muster).toBe(false);
      expect(Object.values(s.nurMit ?? {}).some(v => /social|marketing|redaktion|positionierung|newsletter/.test(v)), s.muster).toBe(false);
    }
    const q = (s: string) => new URLSearchParams(s);
    for (const a of ['social', 'redaktion', 'newsletter', 'positionierung', 'uebersicht']) {
      expect(operativSeiteErlaubt('/os/markttraktion', q(`s=marketing&a=${a}`), ALLE_MODULE), a).toBe(false);
    }
    expect(operativSeiteErlaubt('/os/markttraktion', q('s=marketing'), ALLE_MODULE)).toBe(false);
    expect(operativSeiteErlaubt('/os/social', q(''), ALLE_MODULE)).toBe(false);
  });
});

describe('(c) Laufzeit: Team 403 auf jede Methode, Gegenprobe volle Mitglieder', () => {
  it('Team bekommt 403 — nichts gelesen, nichts gespeichert', async () => {
    const { INHALTE_ROUTEN } = await import('@/lib/zugang/routen-register');
    const { NUR_OHNE_INHALTE } = await import('@/lib/zugang/operativ');
    for (const r of INHALTE_ROUTEN) {
      const mod = await import(`@/app/api/${r}/route`) as Record<string, H>;
      for (const m of methodenVon(r)) {
        const body = m === 'GET' ? undefined : { aktion: 'lage', ops: [] };
        const a = await rufe(mod[m], `/api/${r}`, 'team', m, body);
        expect(a.status, `${m} ${r}`).toBe(403);
        expect(a.text, `${m} ${r}`).toContain(NUR_OHNE_INHALTE);
      }
    }
  });

  it('Gegenprobe: Inhaberin und volles Mitglied bekommen 200 auf die lesenden Inhalts-Routen', async () => {
    const lesend: [string, string][] = [
      ['social', '/api/social'], ['social/community', '/api/social/community'], ['social/werkstatt', '/api/social/werkstatt'],
      ['crm/marketing', '/api/crm/marketing'], ['crm/bestand', '/api/crm/bestand'], ['newsletter/intern', '/api/newsletter/intern'],
    ];
    for (const [r, pfad] of lesend) {
      const mod = await import(`@/app/api/${r}/route`) as Record<string, H>;
      for (const p of ['inhaberin', 'zweite']) expect((await rufe(mod.GET, pfad, p)).status, `${p} ${r}`).toBe(200);
    }
  });

  it('Systemlauf ohne Person ist nicht gesperrt (Takt, Veröffentlicher)', async () => {
    const { inhalteGesperrtFuer } = await import('@/lib/zugang/operativ');
    expect(await inhalteGesperrtFuer(null)).toBe(false);
    expect(await inhalteGesperrtFuer('inhaberin')).toBe(false);
    expect(await inhalteGesperrtFuer('zweite')).toBe(false);
    expect(await inhalteGesperrtFuer('team')).toBe(true);
  });
});
