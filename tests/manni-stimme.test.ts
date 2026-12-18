// ─── Manni bekommt eine Stimme (14.12., MANNI_PLAN.md › Stimme) ──────────────────────────────────────────────────────────────────────────
// Erfundene Konten, eigener Datenordner, die Spracherkennung ist ersetzt (kein whisper, kein Netz). Geprüft:
//   · Weckwort: nur wenn der Name vorne steht (auch so, wie whisper ihn schreibt), sonst null.
//   · Sprechen nur mit Stimmen auf dem Gerät.
//   · Route: nur Haushalt des Inhabers mit Person; mit Weckwort ohne Namen KEIN Text in der Antwort; nichts wird gespeichert.
//   · Das Dock hört nie über die Browser-Erkennung (Chrome → Google).
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { readFileSync, readdirSync, rmSync } from 'node:fs';

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 });

const ordner = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-manni-stimme-'));
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: o, MAKE_OS_KEY: 'pruef-schluessel-manni-stimme', MAKE_OS_BRAIN_INDEX: 'aus', MAKE_OS_DOKU_WURZEL: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return o;
});

const gehoert = vi.hoisted(() => ({ text: '' }));
vi.mock('@/lib/sprache/abschrift', () => ({
  zuhoerenMoeglich: async () => true,
  tonAbschreiben: async () => ({ ok: true, text: gehoert.text }),
}));

import { nurGeraeteStimmen, weckVarianten, weckwortBefehl } from '@/lib/manni/stimme';
import { kontenSaeen, sitzung } from './fixtures/agenten-kern';

afterAll(() => rmSync(ordner, { recursive: true, force: true }));

describe('Weckwort', () => {
  it('Name vorne (auch mit Anrede und so, wie whisper ihn schreibt) → Auftrag danach', () => {
    expect(weckwortBefehl('Manni, öffne den Kalender.', 'Manni')).toBe('öffne den Kalender.');
    expect(weckwortBefehl('Hey Manny was steht heute an?', 'Manni')).toBe('was steht heute an?');
    expect(weckwortBefehl('Okay, Mani. Zeig mir die Pipeline', 'Manni')).toBe('Zeig mir die Pipeline');
    expect(weckwortBefehl('Manni?', 'Manni')).toBe('');
    expect(weckVarianten('Manni')).toEqual(expect.arrayContaining(['manni', 'manny', 'mani']));
  });
  it('Name nicht vorne oder gar nicht → null (verworfen)', () => {
    expect(weckwortBefehl('Ich hab Manni gestern gesagt …', 'Manni')).toBeNull();
    expect(weckwortBefehl('Was gibt es heute zu essen?', 'Manni')).toBeNull();
    expect(weckwortBefehl('', 'Manni')).toBeNull();
    expect(weckwortBefehl('Manni', '')).toBeNull();
  });
  it('anderer Name der Instanz wirkt genauso', () => {
    expect(weckwortBefehl('Hallo Maki, was steht an', 'Maki')).toBe('was steht an');
    expect(weckwortBefehl('Manni, was steht an', 'Maki')).toBeNull();
  });
});

describe('Sprechen nur mit Stimmen auf dem Gerät', () => {
  it('Netz-Stimmen fallen heraus', () => {
    const s = [{ name: 'Anna', localService: true }, { name: 'Google Deutsch', localService: false }, { name: 'Ohne Angabe' }];
    expect(nurGeraeteStimmen(s).map(v => v.name)).toEqual(['Anna', 'Ohne Angabe']);
  });
});

describe('Route /api/manni/hoeren', () => {
  beforeAll(async () => { await kontenSaeen(); });
  const ton = () => new Uint8Array(4000).fill(7);
  const post = async (kopf: Record<string, string>, weck: boolean) => {
    const { POST } = await import('@/app/api/manni/hoeren/route');
    const r = await POST(new Request(`http://test/api/manni/hoeren${weck ? '?weckwort=1' : ''}`, { method: 'POST', headers: { ...kopf, 'content-type': 'audio/webm' }, body: ton() }));
    return { status: r.status, d: await r.json() };
  };

  it('fremder Haushalt und ohne Person: nichts', async () => {
    gehoert.text = 'Manni, öffne den Kalender';
    expect((await post(sitzung('gast'), false)).status).toBe(403);
    expect((await post({}, false)).status).toBe(403);
  });

  it('ohne Weckwort: der Text kommt zurück', async () => {
    gehoert.text = 'Zeig mir die Pipeline';
    expect(await post(sitzung('person-a'), false)).toMatchObject({ status: 200, d: { ok: true, text: 'Zeig mir die Pipeline' } });
  });

  it('mit Weckwort: ohne Namen vorne KEIN Text in der Antwort; mit Namen nur der Auftrag; nichts gespeichert', async () => {
    const vorher = readdirSync(ordner).sort();
    gehoert.text = 'Das ist ein privates Gespräch am Tisch';
    const leer = await post(sitzung('person-a'), true);
    expect(leer).toMatchObject({ status: 200, d: { ok: true, geweckt: false } });
    expect(JSON.stringify(leer.d)).not.toContain('privates');
    gehoert.text = 'Hey Manni, öffne den Kalender';
    expect((await post(sitzung('person-a'), true)).d).toEqual({ ok: true, geweckt: true, befehl: 'öffne den Kalender' });
    expect(readdirSync(ordner).sort()).toEqual(vorher);
  });
});

describe('Das Dock hört nur über unseren Server', () => {
  it('ManniDock nutzt useManniOhr, nie die Browser-Erkennung', () => {
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain('useManniOhr');
    expect(dock).not.toMatch(/stimme\.hoerZu|stimme\.kannHoeren/);
    const ohr = readFileSync('hooks/useManniOhr.ts', 'utf8');
    expect(ohr).not.toMatch(/SpeechRecognition/);
    expect(ohr).toContain('/api/manni/hoeren');
  });
});

describe('Diktat überall über unseren Server (/api/sprache/hoeren)', () => {
  const ton = () => new Uint8Array(4000).fill(7);
  const post = async (kopf: Record<string, string>, frage = '') => {
    const { POST } = await import('@/app/api/sprache/hoeren/route');
    const r = await POST(new Request(`http://test/api/sprache/hoeren${frage}`, { method: 'POST', headers: { ...kopf, 'content-type': 'audio/webm' }, body: ton() }));
    return { status: r.status, d: await r.json() };
  };

  it('fremder Haushalt und ohne Person: nichts; im Haushalt nur der Text, nie ein Weckwort, nichts gespeichert', async () => {
    gehoert.text = 'Termin mit dem Steuerbüro notieren';
    expect((await post(sitzung('gast'))).status).toBe(403);
    expect((await post({})).status).toBe(403);
    const vorher = readdirSync(ordner).sort();
    expect((await post(sitzung('person-a'), '?weckwort=1')).d).toEqual({ ok: true, text: 'Termin mit dem Steuerbüro notieren' });
    expect(readdirSync(ordner).sort()).toEqual(vorher);
  });

  it('kein Mikrofon in MAKE OS nutzt mehr die Browser-Erkennung', () => {
    const stimme = readFileSync('hooks/useStimme.ts', 'utf8');
    expect(stimme).not.toMatch(/SpeechRecognition/);
    expect(stimme).toContain('/api/sprache/hoeren');
    const treffer: string[] = [];
    const lauf = (d: string) => {
      for (const e of readdirSync(d, { withFileTypes: true })) {
        const p = `${d}/${e.name}`;
        if (e.isDirectory()) lauf(p);
        else if (/\.(tsx?|jsx?)$/.test(e.name) && /SpeechRecognition/.test(readFileSync(p, 'utf8'))) treffer.push(p);
      }
    };
    for (const d of ['components', 'hooks', 'app', 'lib']) lauf(d);
    expect(treffer).toEqual([]);
  });

  it('Diktat fasst den Weckwort-Merker des Docks nicht an', () => {
    const ohr = readFileSync('hooks/useManniOhr.ts', 'utf8');
    expect(ohr).toMatch(/if \(weckwort\) \{ setWach\(false\); try \{ localStorage\.removeItem\(MERKER_WECK\)/);
  });
});
