// Mannis Stimme aus der Wolke (21.12., „Conrad“): nur Business, Schlüssel nur aus der Umgebung, Monatsgrenze, SSML sicher, Rückfall aufs Gerät.
import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { imBudget, ssmlFuer, ssmlText, stimmeKurz, verbrauchNach, vorlesenText, wolkenStimmeAus, VORLESEN_MAX_ZEICHEN } from '@/lib/sprache/stimme-wolke';
import { routenBereich } from '@/lib/zugang/sicht-bereich';
import { EMPFAENGER_START } from '@/lib/datenschutz/einrichtung';
import { verarbeitungKiNachtragen, VV_STIMME } from '@/lib/datenschutz/vvt-ki';

// Vor allen Importen (die werden nach oben gezogen): eigener Datenordner.
vi.hoisted(() => { const fs = require('node:fs'); const os = require('node:os'); const p = require('node:path'); process.env.MAKE_OS_DATEN_DIR = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-stimme-')); });
const KEY = 'x'.repeat(32);

describe('Einstellung nur aus der Umgebung', () => {
  it('ohne Schlüssel gibt es die Stimme nicht', () => {
    expect(wolkenStimmeAus({})).toBeNull();
    expect(wolkenStimmeAus({ MAKE_OS_STIMME_AZURE_KEY: 'kurz' })).toBeNull();
  });
  it('Vorgabe: Conrad in Deutschland, Monatsgrenze unter dem Freikontingent', () => {
    const w = wolkenStimmeAus({ MAKE_OS_STIMME_AZURE_KEY: KEY })!;
    expect(w.stimme).toBe('de-DE-ConradNeural');
    expect(w.region).toBe('germanywestcentral');
    expect(w.monatsgrenze).toBeLessThanOrEqual(500_000);
    expect(stimmeKurz(w.stimme)).toBe('Conrad');
  });
  it('ungültige Region oder Stimme → aus (keine fremde Adresse)', () => {
    expect(wolkenStimmeAus({ MAKE_OS_STIMME_AZURE_KEY: KEY, MAKE_OS_STIMME_AZURE_REGION: 'evil.com/x' })).toBeNull();
    expect(wolkenStimmeAus({ MAKE_OS_STIMME_AZURE_KEY: KEY, MAKE_OS_STIMME_NAME: '"><x' })).toBeNull();
  });
  it('kein Schlüssel im Code', () => {
    for (const f of ['lib/sprache/stimme-wolke.ts', 'lib/sprache/stimme-wolke-server.ts', 'app/api/sprache/vorlesen/route.ts', 'hooks/useStimme.ts'])
      expect(readFileSync(f, 'utf8')).not.toMatch(/[0-9a-f]{32}/i);
  });
});

describe('Text und SSML', () => {
  it('Markup im Text wird maskiert', () => {
    expect(ssmlText('<voice name="x">&')).toBe('&lt;voice name=&quot;x&quot;&gt;&amp;');
    const s = ssmlFuer('Hallo <b>', 'de-DE-ConradNeural');
    expect(s).toContain('<voice name="de-DE-ConradNeural">');
    expect(s).toContain('Hallo &lt;b&gt;');
    expect(s.match(/<voice/g)).toHaveLength(1);
  });
  it('leer → null, zu lang → zu-lang', () => {
    expect(vorlesenText('  ')).toBeNull();
    expect(vorlesenText(42)).toBeNull();
    expect(vorlesenText('a'.repeat(VORLESEN_MAX_ZEICHEN + 1))).toBe('zu-lang');
    expect(vorlesenText(' Guten   Morgen ')).toBe('Guten Morgen');
  });
});

describe('Monatsgrenze', () => {
  it('zählt je Monat, neuer Monat beginnt bei null', () => {
    const v = verbrauchNach(null, '2026-12', 400);
    expect(imBudget(v, '2026-12', 100, 500)).toBe(true);
    expect(imBudget(v, '2026-12', 101, 500)).toBe(false);
    expect(imBudget(v, '2027-01', 500, 500)).toBe(true);
    expect(verbrauchNach(v, '2027-01', 10)).toEqual({ monat: '2027-01', zeichen: 10 });
  });
});

describe('nur Business', () => {
  it('Route steht im Bereich Business (Middleware 403 bei Privat)', () => {
    expect(routenBereich('/api/sprache/vorlesen')).toBe('business');
  });
  it('Route verlangt ?space=business auch selbst', () => {
    const r = readFileSync('app/api/sprache/vorlesen/route.ts', 'utf8');
    expect(r.match(/sichtDerAnfrage\(req\) !== 'business'/g)?.length).toBe(2);
  });
  it('Browser fragt die Wolke nur im Bereich Business', () => {
    const h = readFileSync('hooks/useStimme.ts', 'utf8');
    expect(h).toContain("if (bereich !== 'business') { setWolke(null); return; }");
    expect(h).toContain("opt?.bereich ?? 'privat'");
  });
});

describe('Datenschutz', () => {
  it('Empfänger im Register, archiviert bis eingerichtet', () => {
    const e = EMPFAENGER_START.find(x => x.id === 'azure-speech');
    expect(e?.archiviert).toBe(true);
    expect(e?.garantie).toBe('eu');
  });
  it('Verzeichnis-Eintrag nur, wenn eingerichtet', () => {
    expect(verarbeitungKiNachtragen([], '2026-12-21T10:00:00Z', []).some(v => v.id === VV_STIMME)).toBe(false);
    const l = verarbeitungKiNachtragen([], '2026-12-21T10:00:00Z', [], true);
    expect(l.find(v => v.id === VV_STIMME)?.empfaengerIds).toContain('azure-speech');
    expect(verarbeitungKiNachtragen(l, '2026-12-21T10:00:00Z', [], true)).toBe(l);
  });
});

describe('Server: Rückfall statt Fehler', () => {
  const alt = { ...process.env };
  beforeEach(() => { vi.restoreAllMocks(); });
  afterEach(() => { process.env = { ...alt }; vi.unstubAllGlobals(); });
  it('ohne Schlüssel: 404 mit rueckfall, kein Netz', async () => {
    delete process.env.MAKE_OS_STIMME_AZURE_KEY;
    const f = vi.fn(); vi.stubGlobal('fetch', f);
    const { vorlesenAntwort } = await import('@/lib/sprache/stimme-wolke-server');
    const r = await vorlesenAntwort('Hallo');
    expect(r.status).toBe(404);
    expect((await r.json()).rueckfall).toBe(true);
    expect(f).not.toHaveBeenCalled();
  });
  it('Dienst-Fehler: 503 mit rueckfall, Schlüssel nie in der Antwort', async () => {
    process.env.MAKE_OS_STIMME_AZURE_KEY = KEY;
    vi.stubGlobal('fetch', vi.fn(async () => new Response('nein', { status: 401 })));
    const { vorlesenAntwort } = await import('@/lib/sprache/stimme-wolke-server');
    const r = await vorlesenAntwort('Hallo');
    const t = await r.text();
    expect(r.status).toBe(503);
    expect(t).toContain('rueckfall');
    expect(t).not.toContain(KEY);
  });
  it('Erfolg: MP3 durchgereicht, Ziel nur die Region-Adresse des Dienstes', async () => {
    process.env.MAKE_OS_STIMME_AZURE_KEY = KEY;
    const f = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-type': 'audio/mpeg' } }));
    vi.stubGlobal('fetch', f);
    const { vorlesenAntwort } = await import('@/lib/sprache/stimme-wolke-server');
    const r = await vorlesenAntwort('Hallo');
    expect(r.headers.get('content-type')).toBe('audio/mpeg');
    expect(String((f.mock.calls[0] as unknown[])[0])).toBe('https://germanywestcentral.tts.speech.microsoft.com/cognitiveservices/v1');
  });
});
