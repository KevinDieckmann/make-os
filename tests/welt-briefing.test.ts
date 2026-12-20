// ─── Morgen-Briefing über der Welt (18.12., Vision Control Paket B1) ─────────────────────────────────────────────────────────────────────
// Feeds lesen (RSS 2.0, RDF, Atom — Beispiel-XML, kein Netz), Ortsbestimmung ohne Modell, Kapitel-Bildung, Quellen prüfen, Abruf über ein
// nachgebautes Netz (nie ins eigene Netz, Größe, Weiterleitung), Bestand ersetzt sich, Gesehen je Person, Route (Zugang, fremder Haushalt 403,
// Modus, ETag, Inhaber-Recht). Eigener Datenordner, erfundene Konten, kein Modell (ohne Schlüssel).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-welt-briefing-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-welt-briefing' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_API_KEY;
  return o;
});

import { feedLesen, reinerText, linkSauber, zeitAus } from '@/lib/welt-briefing/feeds';
import { ortAusText } from '@/lib/welt-briefing/orte';
import { kapitelBilden, kapitelWelt, quellenPruefen, angespannt, QUELLEN_VORGABE, KAPITEL_IDS, type Quelle } from '@/lib/welt-briefing/kapitel';
import { briefingBlick } from '@/components/os/manni/welt-fokus';
import { kontenSaeen, rufe, sitzung, dienst } from './fixtures/agenten-kern';

const JETZT = Date.parse('2026-12-18T07:00:00Z');
const vorStunden = (h: number) => new Date(JETZT - h * 3_600_000).toUTCString();

const RSS = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:dc="http://purl.org/dc/elements/1.1/"><channel><title>Beispiel</title>
<item><title><![CDATA[Ukraine: Neue Gespräche in Kiew &amp; Genf]]></title><link>https://beispiel.example/a</link><description>lang &lt;b&gt;fett&lt;/b&gt;</description><pubDate>${vorStunden(1)}</pubDate></item>
<item><title>DAX schließt fester &#8211; Anleger warten auf die EZB</title><link>https://beispiel.example/b</link><dc:date>${new Date(JETZT - 2 * 3_600_000).toISOString()}</dc:date></item>
<item><title>Ohne Link</title></item>
<item><title>Böser Link</title><link>javascript:alert(1)</link></item>
<item><title>Doppelt</title><link>https://beispiel.example/a</link></item>
</channel></rss>`;

const ATOM = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>T</title>
<entry><title type="html"><![CDATA[Chip-Fabrik in Taiwan &lt;i&gt;wächst&lt;/i&gt;]]></title><link rel="alternate" href="https://atom.example/1"/><published>${new Date(JETZT - 3_600_000).toISOString()}</published></entry>
<entry><title>Zweiter</title><link rel="self" href="https://atom.example/self"/><link href="https://atom.example/2"/><updated>${new Date(JETZT - 5 * 3_600_000).toISOString()}</updated></entry>
</feed>`;

const RDF = `<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/"><item rdf:about="x"><title>Wahl in Brasilien</title><link>https://rdf.example/1</link></item></rdf:RDF>`;

describe('Feeds lesen (rein, ohne Netz)', () => {
  it('RSS 2.0: Titel ohne CDATA/Entitäten, nur http(s)-Links, Doppelte und Einträge ohne Link fallen weg, Zeit als ISO', () => {
    const e = feedLesen(RSS, JETZT);
    expect(e.map(x => x.titel)).toEqual(['Ukraine: Neue Gespräche in Kiew & Genf', 'DAX schließt fester – Anleger warten auf die EZB']);
    expect(e[0].link).toBe('https://beispiel.example/a');
    expect(e[0].zeit).toBe(new Date(JETZT - 3_600_000).toISOString());
    expect(e[1].zeit).toBe(new Date(JETZT - 7_200_000).toISOString());
    expect(JSON.stringify(e)).not.toContain('fett'); // Beschreibung wird nie gelesen
  });
  it('Atom: rel=alternate bzw. ohne rel, nie rel=self; Tags im Titel raus', () => {
    const e = feedLesen(ATOM, JETZT);
    expect(e).toEqual([
      { titel: 'Chip-Fabrik in Taiwan wächst', link: 'https://atom.example/1', zeit: new Date(JETZT - 3_600_000).toISOString() },
      { titel: 'Zweiter', link: 'https://atom.example/2', zeit: new Date(JETZT - 5 * 3_600_000).toISOString() },
    ]);
  });
  it('RDF (RSS 1.0) ohne Zeit; Unsinn und leere Eingaben werfen nie', () => {
    expect(feedLesen(RDF, JETZT)).toEqual([{ titel: 'Wahl in Brasilien', link: 'https://rdf.example/1', zeit: null }]);
    expect(feedLesen('', JETZT)).toEqual([]);
    expect(feedLesen('<html><body>kein Feed</body></html>', JETZT)).toEqual([]);
    expect(feedLesen('<item><title>offen', JETZT)).toEqual([]);
  });
  it('Grenzen: Titel gedeckelt, Steuerzeichen raus, Links mit Zugangsdaten/anderen Protokollen verworfen, Zeit in der Zukunft verworfen', () => {
    expect(reinerText('a'.repeat(500)).length).toBe(240);
    expect(reinerText('A\u0000B‮C')).toBe('A B C');
    expect(linkSauber('https://nutzer:pw@x.example/')).toBeNull();
    expect(linkSauber('ftp://x.example/')).toBeNull();
    expect(zeitAus(new Date(JETZT + 3 * 86_400_000).toISOString(), JETZT)).toBeNull();
    expect(zeitAus('kein Datum', JETZT)).toBeNull();
  });
  it('viele Einträge: höchstens 30 je Feed', () => {
    const viel = `<rss><channel>${Array.from({ length: 80 }, (_, i) => `<item><title>T${i}</title><link>https://v.example/${i}</link></item>`).join('')}</channel></rss>`;
    expect(feedLesen(viel, JETZT)).toHaveLength(30);
  });
});

describe('Ort einer Meldung (Regelwerk, kein Modell)', () => {
  it('Länder, Städte und Gegenden am Wortanfang — der erste Treffer im Titel gewinnt', () => {
    expect(ortAusText('Ukraine: Neue Gespräche in Kiew')?.id).toBe('ua');
    expect(ortAusText('Gespräche in Kiew zur Ukraine')?.id).toBe('kiew');
    expect(ortAusText('Bundestag beschließt Haushalt')?.id).toBe('de');
    expect(ortAusText('Fed hält Zinsen — Wall Street im Plus')?.id).toBe('us');
    expect(ortAusText('Chip-Fabrik in Taiwan wächst')?.id).toBe('tw');
    expect(ortAusText('Irans Führung droht')?.id).toBe('ir');
  });
  it('kein Treffer mitten im Wort, ohne Ort null', () => {
    expect(ortAusText('Flug nach Tirana verspätet')).toBeNull(); // „iran“ steht mitten im Wort
    expect(ortAusText('Neues Rezept des Tages')).toBeNull();
  });
});

describe('Kapitel bilden', () => {
  const q = (kapitel: Quelle['kapitel'], name = 'Quelle A'): Quelle => ({ kapitel, name, url: `https://${kapitel}.example/feed` });
  it('je Kapitel neueste zuerst, höchstens vier, älter als 36 h raus, Doppelte über Titel/Link raus, Ort je Meldung, Kapitel ohne Meldung fehlt', () => {
    const k = kapitelBilden([
      { quelle: q('boerse'), eintraege: [
        { titel: 'DAX schließt fester', link: 'https://b.example/1', zeit: new Date(JETZT - 2 * 3_600_000).toISOString() },
        { titel: 'Tokio: Nikkei im Minus', link: 'https://b.example/2', zeit: new Date(JETZT - 1 * 3_600_000).toISOString() },
        { titel: 'Alt', link: 'https://b.example/3', zeit: new Date(JETZT - 40 * 3_600_000).toISOString() },
      ] },
      { quelle: q('boerse', 'Quelle B'), eintraege: [{ titel: 'DAX  schließt fester!', link: 'https://b2.example/1', zeit: null }] },
      { quelle: q('welt'), eintraege: [{ titel: 'Raketenangriff auf Charkiw', link: 'https://w.example/1', zeit: new Date(JETZT - 3_600_000).toISOString() }, ...Array.from({ length: 6 }, (_, i) => ({ titel: `Meldung ${i} aus Paris`, link: `https://w.example/x${i}`, zeit: new Date(JETZT - (i + 2) * 3_600_000).toISOString() }))] },
    ], JETZT);
    expect(k.map(x => x.id)).toEqual(['boerse', 'welt']);
    expect(k[0].meldungen.map(m => m.titel)).toEqual(['Tokio: Nikkei im Minus', 'DAX schließt fester']);
    expect(k[0].meldungen[0].ort?.id).toBe('tokio');
    expect(k[0].meldungen[1].ort?.id).toBe('de');
    expect(k[1].meldungen).toHaveLength(4);
    expect(k[1].ton).toBe('achtung');
    expect(k[0].ton).toBe('ruhig');
  });
  it('ohne Ort im Titel der Ort des Kapitels; ohne Feeds keine Kapitel (nie erfunden)', () => {
    const k = kapitelBilden([{ quelle: q('tech'), eintraege: [{ titel: 'Neues Sprachmodell vorgestellt', link: 'https://t.example/1', zeit: null }] }], JETZT);
    expect(k[0].meldungen[0].ort?.id).toBe('san-francisco');
    expect(kapitelBilden([], JETZT)).toEqual([]);
    expect(kapitelBilden([{ quelle: q('usa'), eintraege: [] }], JETZT)).toEqual([]);
  });
  it('Erde: Hauptort pulsiert, Bögen vom Hauptort zu den anderen (≤ 3), Weite passt', () => {
    const k = kapitelBilden([{ quelle: q('usa'), eintraege: ['Washington: Haushaltsstreit', 'New York: Börse', 'San Francisco: KI', 'Mexiko: Zölle', 'Kanada: Wahl'].map((t, i) => ({ titel: t, link: `https://u.example/${i}`, zeit: new Date(JETZT - (i + 1) * 60_000).toISOString() })) }], JETZT);
    const w = kapitelWelt(k[0]);
    expect(w.orte[0]).toMatchObject({ id: 'washington', puls: true });
    expect(w.orte.slice(1).every(o => !o.puls)).toBe(true);
    expect(w.boegen.length).toBeLessThanOrEqual(3);
    expect(w.mitte).toEqual([w.orte[0].lat, w.orte[0].lon]);
    expect(w.weite).toBeGreaterThan(18);
    expect(w.weite).toBeLessThanOrEqual(80);
    const b = briefingBlick(w, { breite: 1600, hoehe: 900 });
    expect(b.x).toBeGreaterThan(800);
    expect(b.radius).toBeGreaterThan(0);
  });
  it('angespannt nur am Wortanfang', () => {
    expect(angespannt('Krieg in der Region')).toBe(true);
    expect(angespannt('Kriegsrat tagt')).toBe(true);
    expect(angespannt('Mehrwertsteuer sinkt')).toBe(false);
  });
});

describe('Quellen', () => {
  it('Vorgabe: nur https-Feed-Adressen, jedes Kapitel hat mindestens eine Quelle, keine Schlüssel in den Adressen', () => {
    for (const id of KAPITEL_IDS) expect(QUELLEN_VORGABE.some(x => x.kapitel === id)).toBe(true);
    for (const x of QUELLEN_VORGABE) { expect(x.url.startsWith('https://')).toBe(true); expect(x.url).not.toMatch(/key|token|apikey/i); }
    expect(quellenPruefen(QUELLEN_VORGABE).ok).toBe(true);
  });
  it('eigene Liste: http, IP, localhost, unbekanntes Kapitel → 400; zu viele → 413 (nie still gekürzt)', () => {
    expect(quellenPruefen([{ kapitel: 'tech', url: 'http://x.example/feed' }])).toMatchObject({ ok: false, status: 400 });
    expect(quellenPruefen([{ kapitel: 'tech', url: 'https://10.0.0.1/feed' }])).toMatchObject({ ok: false, status: 400 });
    expect(quellenPruefen([{ kapitel: 'tech', url: 'https://localhost/feed' }])).toMatchObject({ ok: false, status: 400 });
    expect(quellenPruefen([{ kapitel: 'sport', url: 'https://x.example/feed' }])).toMatchObject({ ok: false, status: 400 });
    expect(quellenPruefen(Array.from({ length: 5 }, (_, i) => ({ kapitel: 'tech', url: `https://x${i}.example/feed` })))).toMatchObject({ ok: false, status: 413 });
    expect(quellenPruefen(Array.from({ length: 21 }, (_, i) => ({ kapitel: 'tech', url: `https://x${i}.example/feed` })))).toMatchObject({ ok: false, status: 413 });
    const ok = quellenPruefen([{ kapitel: 'tech', url: 'https://www.fach.example/rss' }]);
    expect(ok).toMatchObject({ ok: true, quellen: [{ kapitel: 'tech', name: 'fach.example', url: 'https://www.fach.example/rss' }] });
  });
});

// ── Server und Route ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
type H = (r: Request) => Promise<Response>;
let route: { GET: H; POST: H };
let server: typeof import('@/lib/welt-briefing/server');
let db: typeof import('@/lib/store/local-db');
const abrufe: string[] = [];

function netzMit(antworten: Record<string, { status?: number; body?: string; location?: string; typ?: string; zuGross?: boolean; ip?: string }>) {
  return {
    aufloesen: async (host: string) => [{ address: antworten[`dns:${host}`]?.ip ?? '93.184.216.34', family: 4 }],
    abrufen: async ({ url }: { url: URL }) => {
      abrufe.push(url.toString());
      const a = antworten[url.toString()];
      if (!a) throw new Error('kein Netz im Test');
      return { status: a.status ?? 200, kopf: { 'content-type': a.typ ?? 'application/rss+xml', ...(a.location ? { location: a.location } : {}) }, bytes: Buffer.from(a.body ?? ''), ...(a.zuGross ? { zuGross: true as const } : {}) };
    },
  };
}

beforeAll(async () => {
  await kontenSaeen();
  db = await import('@/lib/store/local-db');
  server = await import('@/lib/welt-briefing/server');
  route = (await import('@/app/api/manni/welt-briefing/route')) as unknown as typeof route;
});
afterAll(() => { server?._briefingNetzSetzen(null); rmSync(ordner, { recursive: true, force: true }); });

describe('Abruf (nachgebautes Netz) und Bestand', () => {
  it('nie ins eigene Netz, nur https, Größe/Weiterleitung geprüft — Fehler als kurzer Grund ohne fremden Text', async () => {
    server._briefingNetzSetzen(netzMit({ 'dns:intern.example': { ip: '10.0.0.5' }, 'https://gross.example/f': { zuGross: true }, 'https://um.example/f': { status: 301, location: 'http://um.example/neu' }, 'https://html.example/f': { typ: 'image/png', body: 'x' } }));
    await expect(server.feedHolen('https://intern.example/f')).rejects.toThrow('keine öffentliche Adresse');
    await expect(server.feedHolen('http://x.example/f')).rejects.toThrow('nur https');
    await expect(server.feedHolen('https://127.0.0.1/f')).rejects.toThrow('keine IP-Adresse');
    await expect(server.feedHolen('https://gross.example/f')).rejects.toThrow('zu groß');
    await expect(server.feedHolen('https://um.example/f')).rejects.toThrow('nur https');
    await expect(server.feedHolen('https://html.example/f')).rejects.toThrow('kein Feed');
  });
  it('holen: Kapitel aus den Quellen, Fehler je Quelle gezählt, ohne KI keine Sätze, Bestand wird ersetzt und hält nur Titel/Link/Zeit/Quelle/Ort', async () => {
    const quellen: Quelle[] = [{ kapitel: 'boerse', name: 'Quelle A', url: 'https://a.example/rss' }, { kapitel: 'tech', name: 'Quelle B', url: 'https://b.example/atom' }, { kapitel: 'welt', name: 'Quelle C', url: 'https://c.example/weg' }];
    await db.saveJson('welt-briefing', { quellen, kapitel: [{ id: 'usa', titel: 'USA', meldungen: [{ titel: 'ALT', link: 'https://alt.example', zeit: null, quelle: 'x', ort: null }], ton: 'ruhig' }] });
    server._briefingNetzSetzen(netzMit({ 'https://a.example/rss': { body: RSS }, 'https://b.example/atom': { body: ATOM, typ: 'application/atom+xml; charset=utf-8' } }));
    const r = await server.briefingHolen({ jetzt: new Date(JETZT) });
    expect(r).toMatchObject({ kapitel: 2, meldungen: 4, fehler: 1, ki: false });
    const d = await db.loadJson<Record<string, unknown>>('welt-briefing');
    expect(d!.quellen).toEqual(quellen);
    expect(JSON.stringify(d)).not.toContain('ALT');
    expect(JSON.stringify(d)).not.toContain('fett');
    const k = (d!.kapitel as { meldungen: Record<string, unknown>[] }[])[0];
    expect(Object.keys(k.meldungen[0]).sort()).toEqual(['link', 'ort', 'quelle', 'titel', 'zeit']);
    expect(d!.fehler).toEqual([{ quelle: 'Quelle C', grund: 'kein Netz im Test' }]);
  });
  it('Morgenlauf holt höchstens alle 3 h; „Neu holen“ frühestens nach 10 Minuten', async () => {
    abrufe.length = 0;
    expect(await server.briefingMorgenlauf(new Date(JETZT + 3_600_000))).toEqual({ uebersprungen: 'vor kurzem geholt' });
    expect(abrufe).toEqual([]);
    expect(server.holenErlaubt(new Date(JETZT).toISOString(), JETZT + 5 * 60_000)).toBe(false);
    expect(server.holenErlaubt(new Date(JETZT).toISOString(), JETZT + 11 * 60_000)).toBe(true);
  });
  it('gesehen je Person und Berliner Tag', async () => {
    const morgen = new Date('2026-12-18T06:30:00Z');
    expect(await server.gesehenHeute('person-b', morgen)).toBe(false);
    await server.gesehenMerken('person-b', morgen);
    expect(await server.gesehenHeute('person-b', morgen)).toBe(true);
    expect(await server.gesehenHeute('person-b', new Date('2026-12-19T06:30:00Z'))).toBe(false);
    expect(await server.gesehenHeute('person-a', morgen)).toBe(false);
  });
});

describe('Route /api/manni/welt-briefing', () => {
  it('Zugang: ohne Person, fremder Haushalt und ohne Haushalt → 403; Dienstweg ohne Person → 403', async () => {
    for (const p of ['gast', 'kunde']) expect((await rufe(route.GET, '/api/manni/welt-briefing?space=business', sitzung(p))).status).toBe(403);
    expect((await rufe(route.GET, '/api/manni/welt-briefing?space=business', {})).status).toBe(403);
    expect((await rufe(route.GET, '/api/manni/welt-briefing?space=business', dienst())).status).toBe(403);
    expect((await rufe(route.POST, '/api/manni/welt-briefing', sitzung('gast'), { aktion: 'gesehen' })).status).toBe(403);
  });
  it('GET: Modus Pflicht; „nur Business“ bekommt Privat nie; liest ohne Netz; ETag → 304', async () => {
    expect((await rufe(route.GET, '/api/manni/welt-briefing', sitzung('person-a'))).status).toBe(400);
    expect((await rufe(route.GET, '/api/manni/welt-briefing?space=privat', sitzung('team-c'))).status).toBe(403);
    abrufe.length = 0;
    const r = await route.GET(new Request('http://test/api/manni/welt-briefing?space=business', { headers: sitzung('person-a') }));
    expect(r.status).toBe(200);
    const d = await r.json() as Record<string, unknown>;
    expect(abrufe).toEqual([]);
    expect((d.kapitel as unknown[]).length).toBe(2);
    expect(d).toMatchObject({ ok: true, modus: 'business', gesehenHeute: false, inhaber: true, eigeneQuellen: true });
    const etag = r.headers.get('etag')!;
    const r2 = await route.GET(new Request('http://test/api/manni/welt-briefing?space=business', { headers: { ...sitzung('person-a'), 'if-none-match': etag } }));
    expect(r2.status).toBe(304);
    const t = await rufe(route.GET, '/api/manni/welt-briefing?space=privat', sitzung('person-b'));
    expect(t.status).toBe(200);
    expect(t.d.inhaber).toBe(false);
  });
  it('POST gesehen: nur aus der eigenen Sitzung (Dienstweg 403); quellen: nur Inhaber; holen: Pause 429', async () => {
    const g = await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-a'), { aktion: 'gesehen' });
    expect(g.status).toBe(200);
    expect(await server.gesehenHeute('person-a')).toBe(true);
    expect((await rufe(route.POST, '/api/manni/welt-briefing', dienst('person-a'), { aktion: 'gesehen' })).status).toBe(403);
    expect((await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-b'), { aktion: 'quellen', quellen: [] })).status).toBe(403);
    expect((await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-a'), { aktion: 'quellen', quellen: [{ kapitel: 'tech', url: 'http://x.example' }] })).status).toBe(400);
    const zurueck = await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-a'), { aktion: 'quellen', quellen: [] });
    expect(zurueck.status).toBe(200);
    expect(zurueck.d.quellen).toEqual(QUELLEN_VORGABE);
    await db.saveJson('welt-briefing', { kapitel: [], geholt: new Date().toISOString() });
    expect((await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-a'), { aktion: 'holen' })).status).toBe(429);
    expect((await rufe(route.POST, '/api/manni/welt-briefing', sitzung('person-a'), { aktion: 'loeschen' })).status).toBe(400);
  });
});

describe('Stadt-Kapitel ohne Blaulicht (20.12.)', () => {
  it('lässt Gewalt- und Unfallmeldungen im Stadt-Kapitel weg, Welt bleibt', async () => {
    const { kapitelBilden, blaulicht } = await import('@/lib/welt-briefing/kapitel');
    expect(blaulicht('Mutter spricht über Mord an ihrer Tochter')).toBe(true);
    expect(blaulicht('Tödlicher Unfall auf der A100')).toBe(true);
    expect(blaulicht('Neue Ausstellung im Museum eröffnet')).toBe(false);
    expect(blaulicht('Raubtierhaus im Zoo wird saniert')).toBe(false);
    const jetzt = Date.parse('2026-12-20T10:00:00Z');
    const zeit = '2026-12-20T08:00:00Z';
    const k = kapitelBilden([
      { quelle: { kapitel: 'stadt', name: 'Q', url: 'https://example.invalid/a' }, eintraege: [{ titel: 'Mord in einer Wohnung', link: 'https://example.invalid/1', zeit }, { titel: 'Weihnachtsmarkt öffnet länger', link: 'https://example.invalid/2', zeit }] },
      { quelle: { kapitel: 'welt', name: 'Q', url: 'https://example.invalid/b' }, eintraege: [{ titel: 'Mord an Politiker erschüttert Land', link: 'https://example.invalid/3', zeit }] },
    ] as never, jetzt);
    expect(k.find(x => x.id === 'stadt')?.meldungen.map(m => m.titel)).toEqual(['Weihnachtsmarkt öffnet länger']);
    expect(k.find(x => x.id === 'welt')?.meldungen.length).toBe(1);
  });
});
