// ─── Sicherheitsprüfung 19.12., dritte Runde (Härtung c) — Wächter für Manni ───────────────────────────────────────────────────────────
//   C1  Bau-Kennung: `/api/kimmi` prüft sie (alter Tab → 409); Telegram/WhatsApp sind NUR über die geprüfte Kanal-Marke ausgenommen
//       (Kanal-Schlüssel gesetzt UND `x-make-kanal-ok`), nie über einen Kopf, den ein Browser setzen kann.
//   C2  `run_agent`/`starte_auftraege`: bei der Freigabe aus dem Stapel gilt der Bereich des Vorschlags als Sicht — kein Fach-Agent des anderen Bereichs.
//   C3  Brain-Chat (POST /api/manni/wissen): kleine Körpergrenze statt 20 MB, Verlauf über der Grenze → 413, nie still gekürzt.
//   C4  Manni-Protokoll und -Gedächtnis: Lesefehler der Konto-Sicht öffnet nie das Privat-Fach (fail-closed).
//   C5  Cockpit-Übernahme aus dem Brain: die Notiz wird nur begrenzt gelesen, zu groß → 413.
// Eigener Datenordner, erfundene Konten (`@example.invalid`), kein Netz.
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { readFileSync, rmSync } from 'node:fs';

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-sicher-1912c-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-sicher-1912c', MAKE_OS_KI_VORGABE: 'kompatibel', ANTHROPIC_API_KEY: 'test-schluessel', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus', MAKE_VAULT_DIR: p.join(o, 'vault') });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  delete process.env.ANTHROPIC_MODEL;
  return o;
});

// Konto-Sicht als Schalter: `kaputt` = der Konten-Bestand ist nicht lesbar (wirft) — sonst das Original.
const sichtStoerung = vi.hoisted(() => ({ kaputt: false }));
vi.mock('@/lib/zugang/konto-sicht-server', async orig => {
  const echt = await orig<typeof import('@/lib/zugang/konto-sicht-server')>();
  return { ...echt, kontoSicht: async (p: string | null | undefined) => { if (sichtStoerung.kaputt) throw new Error('Bestand nicht lesbar'); return echt.kontoSicht(p); } };
});

import { kontenSaeen, rufe, sitzung } from './fixtures/agenten-kern';

type H = (r: Request) => Promise<Response>;
const lies = (p: string) => readFileSync(p, 'utf8');
const KKEY = 'k'.repeat(48);

beforeAll(async () => { await kontenSaeen(); });
afterEach(() => { sichtStoerung.kaputt = false; vi.unstubAllEnvs(); });
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });

describe('C1 · Bau-Kennung und Kanäle', () => {
  const anfrage = (kopf: Record<string, string>) => new Request('http://localhost/api/kimmi', { method: 'POST', headers: kopf });

  it('mit Bau-Kennung: Browser ohne/mit fremder Kennung fremd, mit eigener nicht; Dienstweg nie', async () => {
    vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', 'bau-neu');
    const { bauFremd } = await import('@/lib/bau/pruefen');
    expect(bauFremd(anfrage({}))).toBe(true);
    expect(bauFremd(anfrage({ 'x-make-bau': 'bau-alt' }))).toBe(true);
    expect(bauFremd(anfrage({ 'x-make-bau': 'bau-neu' }))).toBe(false);
    expect(bauFremd(anfrage({ 'x-make-key': process.env.MAKE_OS_KEY!, 'x-make-person': 'person-a' }))).toBe(false);
  });

  it('Kanal nur über die geprüfte Marke — mit gesetztem Kanal-Schlüssel; Art/Person/Schlüssel-Kopf allein nie', async () => {
    vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', 'bau-neu');
    vi.stubEnv('MAKE_OS_KANAL_KEY', KKEY);
    const { bauFremd } = await import('@/lib/bau/pruefen');
    expect(bauFremd(anfrage({ 'x-make-kanal-ok': 'telegram', 'x-make-person': 'person-a' }))).toBe(false);
    expect(bauFremd(anfrage({ 'x-make-kanal-ok': 'whatsapp', 'x-make-person': 'person-a' }))).toBe(false);
    expect(bauFremd(anfrage({ 'x-make-kanal-ok': 'mail', 'x-make-person': 'person-a' }))).toBe(true);
    expect(bauFremd(anfrage({ 'x-make-kanal-art': 'telegram', 'x-make-person': 'person-a' }))).toBe(true);
    expect(bauFremd(anfrage({ 'x-make-kanal': KKEY, 'x-make-kanal-art': 'telegram', 'x-make-person': 'person-a' }))).toBe(true);
    // Ohne Kanal-Schlüssel gilt keine Marke (Übergang läuft über den Dienstweg).
    vi.stubEnv('MAKE_OS_KANAL_KEY', '');
    expect(bauFremd(anfrage({ 'x-make-kanal-ok': 'telegram', 'x-make-person': 'person-a' }))).toBe(true);
  });

  it('Middleware: eine Kanal-Marke aus dem Browser kommt nie bei der Route an', async () => {
    vi.stubEnv('SESSION_SECRET', 's'.repeat(40));
    vi.stubEnv('MAKE_OS_KANAL_KEY', KKEY);
    const { NextRequest } = await import('next/server');
    const { middleware } = await import('@/middleware');
    const r = await middleware(new NextRequest('https://app.example.test/api/kimmi', { method: 'POST', headers: { 'x-make-kanal-ok': 'telegram', 'x-make-person': 'person-a' } }));
    expect(r.headers.get('x-middleware-request-x-make-kanal-ok')).toBeNull();
  });

  it('kimmi: Bau-Prüfung nach dem Haushalts-Tor, vor jeder Wirkung; ein alter Tab bekommt 409', async () => {
    const t = lies('app/api/kimmi/route.ts');
    const tor = t.indexOf('if (!(await personImHaushaltDesInhabers(person))) return nurHaushalt();');
    const bau = t.indexOf('const alterBau = bauPruefen(req); if (alterBau) return alterBau;');
    expect(tor).toBeGreaterThan(0);
    expect(bau).toBeGreaterThan(tor);
    expect(bau).toBeLessThan(t.indexOf('befehlErkennen(message'));
    expect(lies('lib/bau/pruefen.ts')).toMatch(/istDienst\(req\) \|\| kanalDerAnfrage\(req\)/);

    vi.stubEnv('NEXT_PUBLIC_MAKE_BAU', 'bau-neu');
    const route = (await import('@/app/api/kimmi/route')) as unknown as { POST: H };
    const r = await rufe(route.POST, '/api/kimmi', { ...sitzung('person-a'), 'x-make-bau': 'bau-alt' }, { message: 'Hallo', space: 'business' });
    expect(r.status).toBe(409);
    expect(r.d.neuLaden).toBe(true);
  });
});

describe('C2 · Fach-Agenten nie im anderen Bereich — auch bei der Freigabe aus dem Stapel', () => {
  const starte = async (agent: string, kontext: { sicht?: 'privat' | 'business'; bereich?: 'privat' | 'business'; freigegebenVon?: string }) => {
    const { WERKZEUGE } = await import('@/lib/manni/werkzeuge');
    return WERKZEUGE.starte_auftraege.lauf({ auftraege: [{ agent }] }, 'http://127.0.0.1:9', 'person-a', kontext);
  };
  const abgelehnt = (r: unknown) => expect(JSON.stringify(r)).toMatch(/gehört nicht in die Sicht/);

  it('Freigabe (nur Bereich des Vorschlags, keine Sicht): Privat startet keinen Business-Agenten, Business keinen Privat-Agenten', async () => {
    abgelehnt(await starte('board', { bereich: 'privat', freigegebenVon: 'person-a' }));
    abgelehnt(await starte('controlling', { bereich: 'privat', freigegebenVon: 'person-a' }));
    abgelehnt(await starte('okr', { bereich: 'business', freigegebenVon: 'person-a' }));
    abgelehnt(await starte('inbox', { bereich: 'business', freigegebenVon: 'person-a' }));
  });
  it('im Gespräch gilt weiter die Sicht (vor dem Bereich)', async () => {
    abgelehnt(await starte('board', { sicht: 'privat', bereich: 'business' }));
    abgelehnt(await starte('okr', { sicht: 'business' }));
  });
  it('kimmi: run_agent als Karte trägt die Sicht des Gesprächs; das Angebot filtert über fachAgentInSicht', () => {
    const t = lies('app/api/kimmi/route.ts');
    expect(t).toMatch(/fuehreAus\('starte_auftraege', \{ auftraege: \[\{ agent: agentId[^\n]*vorschlagen: true, bereich: gespraechBereich, sicht: werkzeugSicht \}\)/);
    expect(t).toMatch(/const agentenAngebot = [^\n]*fachAgentInSicht\(a, werkzeugSicht\)/);
    expect(lies('lib/manni/werkzeuge.ts')).toMatch(/const laufSicht = kontext\?\.sicht \?\? kontext\?\.bereich \?\? null;/);
  });
});

describe('C3 · Brain-Chat: Grenzen statt 20 MB und stillem Kürzen', () => {
  it('rein: Verlauf über der Zahl der Züge oder ein zu langer Zug → Satz; sonst null', async () => {
    const { WISSEN_GRENZEN, wissenVerlaufZuGross } = await import('@/lib/manni/wissen-grenzen');
    const zug = (text = 'x') => ({ rolle: 'ich', text });
    expect(wissenVerlaufZuGross(Array.from({ length: WISSEN_GRENZEN.verlaufZuege }, () => zug()))).toBeNull();
    expect(wissenVerlaufZuGross(Array.from({ length: WISSEN_GRENZEN.verlaufZuege + 1 }, () => zug()))).toMatch(/Zu viel Verlauf/);
    expect(wissenVerlaufZuGross([zug('x'.repeat(WISSEN_GRENZEN.zugZeichen + 1))])).toMatch(/zu lang/);
    expect(wissenVerlaufZuGross(undefined)).toBeNull();
  });

  it('Route: 13 Züge → 413; zu großer Körper → 413; Quelltext ohne JSON_GROSS und ohne stilles Kürzen', async () => {
    const route = (await import('@/app/api/manni/wissen/route')) as unknown as { POST: H };
    const viele = Array.from({ length: 13 }, (_, i) => ({ rolle: i % 2 ? 'brain' : 'ich', text: 'kurz' }));
    const a = await rufe(route.POST, '/api/manni/wissen', sitzung('person-a'), { frage: 'Was steht an?', verlauf: viele });
    expect(a.status).toBe(413);
    expect(String(a.d.fehler)).toMatch(/Zu viel Verlauf/);
    const b = await rufe(route.POST, '/api/manni/wissen', sitzung('person-a'), { frage: 'x', verlauf: [], fuell: 'y'.repeat(600 * 1024) });
    expect(b.status).toBe(413);
    const t = lies('app/api/manni/wissen/route.ts');
    expect(t).not.toMatch(/JSON_GROSS/);
    expect(t).toMatch(/jsonBegrenzt\(req, WISSEN_GRENZEN\.koerper\)/);
    expect(t).not.toMatch(/\.slice\(-12\)/);
    expect(t).not.toMatch(/String\(z\.text\)\.slice\(/);
    expect(lies('components/os/WissenView.tsx')).toMatch(/\.slice\(-WISSEN_GRENZEN\.verlaufZuege\)/);
  });
});

describe('C4 · Konto-Sicht nicht lesbar → kein Privat-Fach (fail-closed)', () => {
  it('Protokoll: der Privat-Eintrag ist mit lesbarer Sicht da, bei Lesefehler nicht', async () => {
    const { notiere, lies: protokollLies, eintrag } = await import('@/lib/manni/protokoll');
    const e = await notiere({ werkzeug: 'w-gesundheit-1912c', gruppe: 'gesundheit', risiko: 'frei', eingabe: {}, ergebnis: 'PRIVAT-1912C', ok: true, quelle: 'zoe', person: 'person-a' });
    expect((await eintrag(e.id, { person: 'person-a' }))?.id).toBe(e.id);
    expect((await protokollLies(200, { person: 'person-a' })).some(x => x.id === e.id)).toBe(true);
    sichtStoerung.kaputt = true;
    expect(await eintrag(e.id, { person: 'person-a' })).toBeNull();
    expect((await protokollLies(200, { person: 'person-a' })).some(x => x.id === e.id)).toBe(false);
  });

  it('Gedächtnis: der Privat-Merksatz ist mit lesbarer Sicht da, bei Lesefehler nicht', async () => {
    const { merke, lies: gedLies } = await import('@/lib/manni/gedaechtnis');
    const MARKE = 'PRIVAT-MERKSATZ-1912C';
    await merke({ art: 'sonstiges', thema: 'Test', satz: MARKE, raum: 'person-a', bereich: 'privat' }, { person: 'person-a' });
    expect((await gedLies({ raum: 'person-a', bereich: 'privat' })).some(f => f.satz === MARKE)).toBe(true);
    sichtStoerung.kaputt = true;
    expect((await gedLies({ raum: 'person-a', bereich: 'privat' })).some(f => f.satz === MARKE)).toBe(false);
    expect((await gedLies({ raum: 'person-a' })).some(f => f.satz === MARKE)).toBe(false);
  });

  it('Quelltext: kein `.catch(() => null)` mehr vor `!k?.nurBusiness` in den Lesestellen', () => {
    for (const f of ['lib/manni/protokoll.ts', 'lib/manni/gedaechtnis.ts']) {
      const t = lies(f);
      expect(t, f).not.toMatch(/kontoSicht\([^)]*\)\.catch\(\(\) => null\)/);
      expect(t, f).toMatch(/kontoSicht\([^)]*\)\.then\(k => !!k && !k\.nurBusiness, \(\) => false\)/);
    }
  });
});

describe('C5 · Cockpit: Aufgaben-Notiz aus dem Brain nur begrenzt gelesen', () => {
  it('Quelltext: kein readFile ohne Grenze, Lesen über notizBegrenztLesen, zu groß → 413', () => {
    const t = lies('app/api/manni/cockpit/route.ts');
    expect(t).not.toMatch(/readFile\(/);
    expect(t).toMatch(/const text = await notizBegrenztLesen\(open, path\.join\(ordner, name\)\);\n\s*if \(text === null\) return fehler\(413,/);
    expect(t).toMatch(/const NOTIZ_BYTES_MAX = BRAIN_GRENZEN\.zeichen \* 4;/);
    // Der CSV-Weg liest seinen Körper begrenzt (die Grenze folgt aus der Zeichen-Grenze der CSV).
    expect(t).toMatch(/jsonBegrenzt<Record<string, unknown>>\(req, COCKPIT_GRENZEN\.csvZeichen \* 2 \+ 64 \* 1024\)/);
  });

  it('Route: eine zu große Aufgaben-Notiz im Brain → 413, nichts übernommen', async () => {
    const fs = await import('node:fs/promises');
    const path = (await import('node:path')).default;
    const { BRAIN } = await import('@/lib/manni/vault');
    const { BRAIN_AUFGABEN_ORDNER, BRAIN_GRENZEN } = await import('@/lib/manni/brain-import');
    const ziel = path.join(BRAIN, ...BRAIN_AUFGABEN_ORDNER);
    await fs.mkdir(ziel, { recursive: true });
    await fs.writeFile(path.join(ziel, 'Aufgaben_2026-12.md'), '- [ ] x\n'.repeat(Math.ceil((BRAIN_GRENZEN.zeichen * 4 + 10) / 8)));
    const route = (await import('@/app/api/manni/cockpit/route')) as unknown as { POST: H };
    const r = await rufe(route.POST, '/api/manni/cockpit', sitzung('person-a'), { aktion: 'vorschau', quelle: 'brain', zuordnung: {} });
    expect(r.status).toBe(413);
    expect(String(r.d.fehler)).toMatch(/zu groß/);
  });
});

describe('C6 · Übernahmen aus Tabelle und Notiz kürzen nie still', () => {
  it('langer Titel steht ganz in der Beschreibung, Überlänge ist markiert', async () => {
    const { inGrenzen, COCKPIT_GRENZEN } = await import('@/lib/manni/cockpit-import');
    const t = 'T'.repeat(COCKPIT_GRENZEN.titel + 50);
    const g = inGrenzen(t, 'kurz');
    expect(g.titel.length).toBe(COCKPIT_GRENZEN.titel);
    expect(g.beschreibung).toContain(t);
    expect(g.gekuerzt).toBeUndefined();
    const h = inGrenzen('x', 'B'.repeat(COCKPIT_GRENZEN.beschreibung + 10));
    expect(h.beschreibung.length).toBe(COCKPIT_GRENZEN.beschreibung);
    expect(h.gekuerzt).toBe(true);
    expect(inGrenzen('x', 'y')).toEqual({ titel: 'x', beschreibung: 'y' });
  });
});
