// ─── Prüfung vor dem Upload (14.11.): Team-Konten (operativ) — Whitelist lückenlos, Brevo-Karten nur Freigegebenes, Manni nie ───────────────
// Kevin: „Nichts darf schief gehen — auch Manni.“ Ergänzt tests/team-freigabe.test.ts (Messlatte, Middleware) und tests/team-operativ.test.ts:
//   (A1) jede Route außerhalb der Whitelist ist gesperrt — ausdrücklich je Bereich (Manni, Brain, Suche, CRM, Kartei, Gesundheit, Familie,
//        Finanzen, Datenschutz, Inbox, Gmail, WhatsApp, Kalender, Brevo-Versand) und auch mit ALLEN Modulen; Seiten Brain/Gesundheit/Familie/Manni
//        sind nie erlaubt, die echte Middleware leitet /zoe und /jarvis um.
//   (A2) `GET/POST /api/brevo/gewonnen`: eine in einer NICHT freigegebenen Gesellschaft gestartete Karte gibt es für das Team-Konto nicht
//        (auch nicht die eigene); in einer freigegebenen schon; die Inhaberin sieht alles (bit-gleich).
//   (A3) Manni/KI nie im Namen eines Team-Kontos — auch nicht über den Dienstweg (Telegram, WhatsApp, Takt): KI-Tor, askText ohne Netz, /api/kimmi
//        (Dienstweg UND Sitzung), fuehreAus (auch Freigabe aus dem Stapel), Takt-Personen, Power Hour; Konto nicht lesbar → gesperrt (fail-closed).
// Eigener Datenordner, erfundene Werte, kein Netz.
import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { stapelRoh } from './stapel-hilfe';
import { promises as fs } from 'fs';
import os from 'os';
import path from 'path';
import { NextRequest } from 'next/server';

const wurzel = await fs.mkdtemp(path.join(os.tmpdir(), 'make-os-vor-upload-team-zoe-'));
const daten = path.join(wurzel, 'daten');
process.env.MAKE_VAULT_DIR = path.join(wurzel, 'vault');
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_BRAIN_INDEX = 'aus';
process.env.MAKE_OS_EMBEDDINGS = 'aus';
process.env.MAKE_OS_DATEN_DIR = daten;
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_KEY = 'pruef-schluessel-vor-upload-team-zoe-nur-test';
process.env.SESSION_SECRET = 'pruef-sitzungsgeheimnis-vor-upload-team-zoe-0000000';
delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
delete process.env.ANTHROPIC_API_KEY;

const HAUS = 'haus-vu';
const konto = (id: string, sp: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher: sp, email: `${sp}@example.invalid`, name: `${sp[0].toUpperCase()}${sp.slice(1)} Beispiel`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });
const KONTEN = () => [
  konto('k1', 'inhaberin', 'inhaber'),
  konto('k2', 'zweite', 'mitglied'),
  konto('k3', 'partner', 'mitglied', { finanzRecht: 'business' }),
  konto('k4', 'team', 'mitglied', { finanzRecht: 'business', operativ: true, freigabe: { gesellschaften: ['ug'], module: ['aufgaben', 'planung', 'fulfillment', 'websites', 'crm'] } }),
];
const ich = (person: string) => ({ 'content-type': 'application/json', 'x-make-user': person });
const dienst = (person?: string) => ({ 'content-type': 'application/json', 'x-make-key': process.env.MAKE_OS_KEY!, 'x-forwarded-for': '127.0.0.1', ...(person ? { 'x-make-person': person } : {}) });

let db: typeof import('@/lib/store/local-db');
let netz = 0;
const echtesFetch = globalThis.fetch;

beforeAll(async () => {
  db = await import('@/lib/store/local-db');
});
afterAll(async () => {
  globalThis.fetch = echtesFetch;
  vi.unstubAllEnvs();
  await (await import('@/lib/store/leseprotokoll')).leseprotokollWarten().catch(() => {});
  await fs.rm(wurzel, { recursive: true, force: true, maxRetries: 3 });
});
beforeEach(async () => {
  netz = 0;
  globalThis.fetch = (async (u: unknown) => { netz++; throw new Error(`Netz im Test gesperrt: ${String(u)}`); }) as typeof fetch;
  db.leseCacheLeeren();
  await db.saveJson('konten', { konten: KONTEN(), einladungen: [] });
});

// ── (A1) Whitelist: jeder Bereich, den ein Team-Konto nie bekommt ───────────────────────────────────────────────────────────────────
describe('(A1) Whitelist — gesperrte Bereiche, auch mit allen Modulen', () => {
  /** Muster je Bereich: `x` = genau diese Route, `x/*` = alle darunter, `x*` = alle, die so beginnen. Eine eigene Route `suche` gibt es nicht —
   *  `crm/suche` und `inbox/suche` stehen unter crm/* bzw. inbox/* (die Schnellsuche ⌘K liest über diese Routen). */
  const GESPERRT = ['manni/*', 'kimmi', 'brain/*', 'crm/suche', 'inbox/suche', 'lichtfaeden', 'seil', 'heute/*', 'crm/*', 'state/kontakte',
    'gesundheit/*', 'familie', 'finanzplan', 'privat/*', 'datenschutz/*', 'inbox', 'inbox/*', 'gmail*', 'whatsapp/*', 'kalender', 'kalender/*'];
  const trifft = (muster: string, p: string) => (muster.endsWith('/*') ? p.startsWith(muster.slice(0, -1)) : muster.endsWith('*') ? p.startsWith(muster.slice(0, -1)) : p === muster);

  it('jede Route dieser Bereiche (jede Methode) ist für ein Team-Konto mit ALLEN Modulen gesperrt — und jedes Muster trifft das Register', async () => {
    const { operativApiErlaubt, FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    const { ROUTEN_REGISTER } = await import('@/lib/zugang/routen-register');
    const offen: string[] = [];
    const leer: string[] = [];
    let geprueft = 0;
    for (const muster of GESPERRT) {
      const routen = Object.keys(ROUTEN_REGISTER).filter(p => trifft(muster, p));
      if (!routen.length) leer.push(muster);
      for (const p of routen) for (const m of Object.keys(ROUTEN_REGISTER[p].methoden)) {
        geprueft++;
        if (operativApiErlaubt(`/api/${p.replace(/\[[^\]]+\]/g, 'x')}`, m, FREIGABE_MODULE)) offen.push(`${m} ${p}`);
      }
    }
    expect(leer, 'Muster ohne Route — Register umbenannt? Liste nachziehen').toEqual([]);
    expect(offen).toEqual([]);
    expect(geprueft).toBeGreaterThan(100);
  });

  it('Seiten: Brain, Gesundheit, Familie, Manni nie — auch mit allen Modulen', async () => {
    const { operativSeiteErlaubt, FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    for (const p of ['/os/wissen', '/os/gesundheit', '/os/familie', '/os/sport', '/manni', '/jarvis', '/os/zoe', '/os/agenten', '/os/finanzen', '/os/kalender', '/os/inbox']) {
      expect(operativSeiteErlaubt(p, new URLSearchParams(), FREIGABE_MODULE), p).toBe(false);
    }
  });

  it('echte Middleware: /zoe, /jarvis, /os/wissen, /os/gesundheit, /os/familie leiten um; /api/kimmi und /api/manni/stapel 403', async () => {
    const S = await import('@/lib/zugang/sitzung');
    const SP = await import('@/lib/zugang/stand-pruefung');
    const { middleware } = await import('@/middleware');
    const { FREIGABE_MODULE } = await import('@/lib/zugang/freigabe');
    const STAND = 'abcdef012345';
    const lauf = async (pfad: string, methode = 'GET') => {
      SP.standVergessen();
      const vorher = globalThis.fetch;
      globalThis.fetch = (async () => new Response(JSON.stringify({ ok: true, stand: STAND, ab: 0, widerrufen: [], zfOffen: false, zfAb: 0, nurBusiness: true, operativ: true, module: FREIGABE_MODULE }), { status: 200 })) as typeof fetch;
      try {
        const zettel = await S.sitzungAusstellen(process.env.SESSION_SECRET!, 'team', STAND, Date.now());
        return await middleware(new NextRequest(`http://localhost:3001${pfad}`, { method: methode, headers: { cookie: `${S.SITZUNG_COOKIE}=${zettel}`, ...(methode !== 'GET' ? { origin: 'http://localhost:3001', host: 'localhost:3001' } : {}) } } as never));
      } finally { globalThis.fetch = vorher; }
    };
    for (const p of ['/manni', '/jarvis', '/os/wissen', '/os/gesundheit', '/os/familie']) {
      const r = await lauf(p);
      expect(r.status, p).toBe(307);
      expect(r.headers.get('location') ?? '', p).not.toMatch(/\/(zoe|jarvis|os\/wissen|os\/gesundheit|os\/familie)(\?|$)/);
    }
    for (const [p, m] of [['/api/kimmi', 'POST'], ['/api/manni/stapel', 'GET'], ['/api/brevo/vorlagen', 'POST'], ['/api/suche', 'GET']] as const) {
      expect((await lauf(p, m)).status, p).toBe(403);
    }
  });
});

// ── (A2) Brevo „Neuer Kunde“: gestartete Karten nur aus freigegebenen Gesellschaften ──────────────────────────────────────────────────
describe('(A2) /api/brevo/gewonnen — nichts aus nicht freigegebenen Gesellschaften', () => {
  type H = (r: Request) => Promise<Response>;
  let route: { GET: H; POST: H };
  const MARKE = { kdv: 'VU-KDV-KARTE', kdc: 'VU-KDC-KARTE', ug: 'VU-UG-KARTE', offen: 'VU-OFFEN-KARTE', fremd: 'VU-FREMD-KARTE', weg: 'VU-WEG-KARTE' };
  const T = '2026-11-10T09:00:00.000Z';
  const karte = (id: string, dealId: string, name: string, status: 'offen' | 'gestartet', zustaendig: string, mandatId?: string) => ({
    id, dealId, stufe: 's-gew', dealName: name, betrag: 4200, zustaendig, status, erkanntAm: T, geaendert: T,
    ...(mandatId ? { gestartet: { am: T, von: 'inhaberin', mandatId, firmaId: 'f-x', projektId: `p-${id}`, fall: true, hinweise: [] } } : {}),
  });

  beforeAll(async () => {
    route = await import('../app/api/brevo/gewonnen/route') as unknown as typeof route;
  });
  beforeEach(async () => {
    vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', '');
    const { gewonnenBestand } = await import('@/lib/brevo/gewonnen');
    const { leererBestand } = await import('@/lib/crm/speicher');
    await db.saveJson('brevo-einstellungen', { pipelineId: 'p1', newsletterListe: 1, anfragenListe: 2, marketingWerte: [], gespraechTypen: [], crmQuelle: 'brevo', nutzer: {}, gesellschaft: 'ug', stufen: { 's-gew': { kategorie: 'gewonnen' } } });
    await db.saveJson('crm', { ...leererBestand(), mandate: [
      { id: 'm-kdv', kunde: 'Erfunden Nord GmbH', status: 'aktiv', gesellschaft: 'kdv' },
      { id: 'm-kdc', kunde: 'Erfunden Süd GmbH', status: 'aktiv', gesellschaft: 'kdc' },
      { id: 'm-ug', kunde: 'Erfunden Ost GmbH', status: 'aktiv', gesellschaft: 'ug' },
    ] });
    await db.saveJson(gewonnenBestand(HAUS), { gesehen: {}, karten: Object.fromEntries([
      karte('bg-0000000000000001', '101', MARKE.kdv, 'gestartet', 'team', 'm-kdv'),
      karte('bg-0000000000000002', '102', MARKE.kdc, 'gestartet', 'team', 'm-kdc'),
      karte('bg-0000000000000003', '103', MARKE.ug, 'gestartet', 'team', 'm-ug'),
      karte('bg-0000000000000004', '104', MARKE.offen, 'offen', 'team'),
      karte('bg-0000000000000005', '105', MARKE.fremd, 'offen', 'zweite'),
      karte('bg-0000000000000006', '106', MARKE.weg, 'gestartet', 'team', 'm-geloescht'),
    ].map(k => [k.id, k])) });
  });

  it('Team-Konto: nur die eigene offene und die in „ug“ gestartete Karte — kdv/kdc (Selbstständigkeit) und Karten ohne Mandat fehlen; ohne Betrag', async () => {
    const r = await route.GET(new Request('http://test/api/brevo/gewonnen', { headers: ich('team') }));
    expect(r.status).toBe(200);
    const text = await r.text();
    for (const m of [MARKE.kdv, MARKE.kdc, MARKE.weg, MARKE.fremd]) expect(text, m).not.toContain(m);
    expect(text).toContain(MARKE.ug);
    expect(text).toContain(MARKE.offen);
    expect(text).not.toContain('4200');
    expect(text).not.toContain('Erfunden Nord');
  });

  it('Inhaberin sieht alle Karten (Gegenprobe, unverändert)', async () => {
    const text = await (await route.GET(new Request('http://test/api/brevo/gewonnen', { headers: ich('inhaberin') }))).text();
    for (const m of Object.values(MARKE)) expect(text, m).toContain(m);
  });

  it('POST auf eine Karte aus einer nicht freigegebenen Gesellschaft → 404 ohne Inhalt; Dienstweg 403', async () => {
    for (const id of ['bg-0000000000000001', 'bg-0000000000000002']) {
      for (const aktion of ['verwerfen', 'starten']) {
        const r = await route.POST(new Request('http://test/api/brevo/gewonnen', { method: 'POST', headers: ich('team'), body: JSON.stringify({ aktion, id, stand: T, gesellschaft: 'ug' }) }));
        const text = await r.text();
        expect([403, 404], `${aktion} ${id}`).toContain(r.status);
        expect(text).not.toContain(MARKE.kdv);
        expect(text).not.toContain(MARKE.kdc);
      }
    }
    expect((await route.GET(new Request('http://test/api/brevo/gewonnen', { headers: dienst('team') }))).status).toBe(403);
  });
});

// ── (A3) Manni und KI nie im Namen eines Team-Kontos ───────────────────────────────────────────────────────────────────────────────────
describe('(A3) Manni/KI für Team-Konten gesperrt — auch über den Dienstweg', () => {
  it('KI-Tor: Team-Konto → „team-konto“; Inhaberin, Partner, ohne Person nicht', async () => {
    const { kiTor } = await import('@/lib/datenschutz/ki-tor');
    expect(await kiTor({ lauf: 'aufruf', person: 'team', kategorien: ['allgemein'] }, false)).toMatchObject({ ok: false, grund: 'team-konto' });
    for (const p of ['inhaberin', 'partner', null]) {
      const t = await kiTor({ lauf: 'aufruf', person: p, kategorien: ['allgemein'] }, false);
      expect((t as { grund?: string }).grund, String(p)).not.toBe('team-konto');
    }
  });

  it('askText im Namen des Team-Kontos: gesperrt, KEIN Netzaufruf (auch mit Schlüssel)', async () => {
    vi.stubEnv('ANTHROPIC_API_KEY', 'sk-ant-nur-test-vor-upload');
    try {
      const { askText } = await import('@/lib/anthropic');
      const r = await askText({ system: 'x', user: 'Fasse die Pipeline zusammen.', zweck: 'test-team', ki: { lauf: 'aufruf', person: 'team', kategorien: ['crm'] } });
      expect(r.error).toBe('ki-gesperrt:team-konto');
      expect(netz).toBe(0);
    } finally { vi.stubEnv('ANTHROPIC_API_KEY', ''); }
  });

  it('/api/kimmi: Team-Konto über den Dienstweg (Telegram/WhatsApp) UND per Sitzung → 403 mit Satz, vor dem Modell; Inhaberin nicht', async () => {
    const kimmi = await import('../app/api/kimmi/route');
    const { NUR_OHNE_MANNI } = await import('@/lib/zugang/operativ');
    for (const kopf of [dienst('team'), ich('team')]) {
      const r = await kimmi.POST(new Request('http://test/api/kimmi', { method: 'POST', headers: kopf, body: JSON.stringify({ message: 'Was steht heute an?', context: 'telegram' }) }));
      expect(r.status).toBe(403);
      expect((await r.json()).reply).toBe(NUR_OHNE_MANNI);
    }
    expect(netz).toBe(0);
    const r = await kimmi.POST(new Request('http://test/api/kimmi', { method: 'POST', headers: ich('inhaberin'), body: JSON.stringify({}) }));
    expect(r.status).not.toBe(403);
  });

  it('fuehreAus im Namen des Team-Kontos — Gespräch UND Freigabe aus dem Stapel (`erzwingen`): nichts ausgeführt, kein Hop, nichts geschrieben', async () => {
    const { fuehreAus } = await import('@/lib/manni/ausfuehren');
    const { NUR_OHNE_MANNI } = await import('@/lib/zugang/operativ');
    for (const opt of [{ person: 'team' }, { person: 'team', erzwingen: true }, { person: 'team', vorschlagen: true }]) {
      const r = await fuehreAus('create_task', { title: 'Erfundene Aufgabe' }, 'http://test', opt);
      expect(r.ok, JSON.stringify(opt)).toBe(false);
      expect(r.gestapelt).toBe(false);
      expect(r.text).toContain(NUR_OHNE_MANNI);
    }
    expect(netz).toBe(0);
    expect(await db.loadJson('tasks')).toBeNull();
    expect(((await stapelRoh<{ vorschlaege?: unknown[] }>())?.vorschlaege ?? []).length).toBe(0);
  });

  it('Takt-Personen und Power Hour lassen Team-Konten aus; Inhaberin/Partner bleiben', async () => {
    const { ohneTeamKonten } = await import('@/lib/zugang/operativ');
    expect(await ohneTeamKonten(['inhaberin', 'team', 'partner', 'zweite'])).toEqual(['inhaberin', 'partner', 'zweite']);
    const { powerHourPersonen } = await import('@/lib/heads/takt');
    expect(powerHourPersonen([{ id: 'inhaberin' }, { id: 'team' }, { id: 'partner' }], KONTEN())).toEqual(['inhaberin', 'partner']);
    // Ohne Team-Liste: Inhaber + Haushalt — das Team-Konto nie.
    expect(powerHourPersonen([], KONTEN())).not.toContain('team');
  });

  it('Telegram: ein gekoppeltes Team-Konto bekommt nur den Satz — kein /api/kimmi, kein Manni-Verlauf, kein Link; Inhaberin geht weiter an Manni', async () => {
    vi.stubEnv('TELEGRAM_BOT_TOKEN', 'erfunden-nur-test');
    const { NUR_OHNE_MANNI } = await import('@/lib/zugang/operativ');
    const eingang = await import('../app/api/telegram/eingang/route');
    await db.saveJson('telegram', { kopplungen: [{ chatId: 701, person: 'team', seit: '2026-11-01T08:00:00.000Z' }, { chatId: 702, person: 'inhaberin', seit: '2026-11-01T08:00:00.000Z' }], codes: {} });
    const vorherDateien = new Set(await fs.readdir(daten));
    const aufrufe: { url: string; body: string }[] = [];
    globalThis.fetch = (async (u: unknown, init?: RequestInit) => {
      aufrufe.push({ url: String(u), body: String(init?.body ?? '') });
      if (String(u).includes('api.telegram.org')) return new Response(JSON.stringify({ ok: true, result: {} }), { status: 200 });
      return new Response(JSON.stringify({ reply: 'Antwort' }), { status: 200 });
    }) as typeof fetch;
    const senden = (update_id: number, chatId: number, text: string) => eingang.POST(new Request('http://test/api/telegram/eingang', {
      method: 'POST', headers: dienst(), body: JSON.stringify({ update: { update_id, message: { message_id: update_id, chat: { id: chatId, type: 'private' }, text } } }),
    }));
    try {
      for (const [i, text] of ['Was steht heute an?', 'Aufgabe: Erfundenes erledigen'].entries()) {
        const r = await senden(10 + i, 701, text);
        expect((await r.json()).was).toBe('team-konto');
      }
      expect(aufrufe.some(a => a.url.includes('/api/kimmi'))).toBe(false);
      const tg = aufrufe.filter(a => a.url.includes('sendMessage'));
      expect(tg.length).toBe(2);
      for (const a of tg) { expect(JSON.parse(a.body).text).toBe(NUR_OHNE_MANNI); expect(a.body).not.toMatch(/\/os/); }
      // Kein neuer Bestand außer dem Telegram-Stand (letzte update_id): kein Manni-Thread, kein Stapel.
      const neu = (await fs.readdir(daten)).filter(f => !vorherDateien.has(f) && !/^\./.test(f));
      expect(neu.filter(f => /zoe|faden|stapel|tasks/i.test(f))).toEqual([]);
      // Gegenprobe: die Inhaberin geht weiter an Manni.
      aufrufe.length = 0;
      await senden(20, 702, 'Was steht heute an?');
      expect(aufrufe.some(a => a.url.includes('/api/kimmi'))).toBe(true);
    } finally { vi.unstubAllEnvs(); }
  });

  it('fail-closed: ist der Konten-Bestand nicht lesbar, gilt jede Person als gesperrt (nie „frei“ aus Versehen)', async () => {
    const { manniGesperrtFuer } = await import('@/lib/zugang/operativ');
    expect(await manniGesperrtFuer('inhaberin')).toBe(false);
    expect(await manniGesperrtFuer(null)).toBe(false);
    const datei = (await fs.readdir(daten)).find(f => /^konten\.json$/.test(f));
    expect(datei).toBeTruthy();
    await fs.writeFile(path.join(daten, datei!), '{ kaputt');
    db.leseCacheLeeren();
    try {
      expect(await manniGesperrtFuer('inhaberin')).toBe(true);
      expect(await manniGesperrtFuer('team')).toBe(true);
    } finally {
      await fs.rm(path.join(daten, datei!), { force: true });
      db.leseCacheLeeren();
    }
  });
});
