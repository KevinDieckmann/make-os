// ─── Sicherheitsprüfung 19.12. (d) — die Befunde der unabhängigen Prüfung des ganzen Manni-Branches ─────────────────────────────────────
// d1 Vault-Leser folgt keinen Verknüpfungen (Symlinks) · d2 Brain-Übernahme im Cockpit prüft die Vault-Sicht · d3 Feed-Titel enthalten nie
// spitze Klammern (doppelt maskiertes Markup) · d4 Vertriebsbericht nur bis zur Größengrenze gelesen · d5 Luftbilder als Strom.
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { rmSync, mkdirSync, writeFileSync, symlinkSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { reinerText } from '@/lib/welt-briefing/feeds';

const { ordner, vault } = await vi.hoisted(async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const p = await import('node:path');
  const o = fs.mkdtempSync(p.join(os.tmpdir(), 'make-os-sicher-1912d-'));
  const v = p.join(o, 'vault', 'Make.Claude');
  Object.assign(process.env, { MAKE_OS_DATEN_DIR: p.join(o, 'daten'), MAKE_OS_KEY: 'pruef-schluessel-sicher-1912d', MAKE_VAULT_DIR: v, MAKE_OS_DOKU_WURZEL: 'aus' });
  delete process.env.MAKE_OS_DATEN_SCHLUESSEL;
  return { ordner: o, vault: v };
});

const lies = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8');
const GEHEIM = 'GEHEIM-AUSSERHALB-DES-VAULTS-4711';

beforeAll(async () => {
  mkdirSync(process.env.MAKE_OS_DATEN_DIR!, { recursive: true });
  const db = await import('@/lib/store/local-db');
  const k = (id: string, speicher: string, rolle: string, name: string) => ({ id, speicher, email: `${speicher}@example.invalid`, name, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: false, finanzen: false, journal: false } });
  await db.saveJson('konten', { konten: [k('k1', 'anna', 'inhaber', 'Anna'), k('k2', 'ben', 'mitglied', 'Ben')], einladungen: [] });
  mkdirSync(path.join(vault, 'Wissen'), { recursive: true });
  writeFileSync(path.join(vault, 'Wissen', 'Echt.md'), '# Echt\nEine echte Notiz.');
  const aussen = path.join(ordner, 'aussen.txt');
  writeFileSync(aussen, GEHEIM);
  symlinkSync(aussen, path.join(vault, 'Wissen', 'Harmlos.md'));
  // Ein ganzer Ordner als Verknüpfung nach außen.
  mkdirSync(path.join(ordner, 'aussen-ordner'), { recursive: true });
  writeFileSync(path.join(ordner, 'aussen-ordner', 'Drin.md'), GEHEIM);
  symlinkSync(path.join(ordner, 'aussen-ordner'), path.join(vault, 'Verknuepft'));
});
afterAll(() => { rmSync(ordner, { recursive: true, force: true }); });

describe('d1 · der Vault-Leser folgt keinen Verknüpfungen', () => {
  it('eine verknüpfte Datei und ein verknüpfter Ordner erscheinen nie als Notiz', async () => {
    const v = await import('@/lib/manni/vault');
    const b = await v.bestand();
    const titel = b.notizen.map(n => n.titel);
    expect(titel).toContain('Echt');
    expect(titel).not.toContain('Harmlos');
    expect(titel).not.toContain('Drin');
    expect(JSON.stringify(b)).not.toContain(GEHEIM);
  });
  it('im Quelltext: lstat und Verknüpfungen übersprungen', () => {
    const code = lies('lib/manni/vault.ts');
    expect(code).toMatch(/if \(e\.isSymbolicLink\(\)\) continue;/);
    expect(code).toMatch(/const s = await lstat\(voll\);\s*\n\s*if \(!s\.isFile\(\)\) continue;/);
  });
});

describe('d2 · Brain-Übernahme im Cockpit prüft die Vault-Sicht', () => {
  it('die Route liest den Kopf und fragt darfSehen, bevor sie eine Vorschau baut — unlesbare Sicht schließt', () => {
    const code = lies('app/api/manni/cockpit/route.ts');
    const i = code.indexOf('darfSehen(leseKopf(text).kopf, await sichtAufloesen({ person }))');
    // In der Brain-Übernahme selbst (nicht im Tabellen-Weg), nach dem begrenzten Lesen und vor der Vorschau.
    expect(i).toBeGreaterThan(code.indexOf('async function brainUebernahme'));
    expect(i).toBeGreaterThan(code.indexOf('await notizBegrenztLesen(open'));
    expect(i).toBeLessThan(code.indexOf('brainVorschau(text'));
    expect(code).toMatch(/catch \{ sichtbar = false; \}/);
  });
  it('eine privat markierte Notiz einer anderen Person ist für die zweite Person nicht sichtbar', async () => {
    const v = await import('@/lib/manni/vault');
    const kopf = v.leseKopf('---\nscope: privat\nowner: anna\n---\n- [ ] Etwas Privates').kopf;
    expect(v.darfSehen(kopf, await v.sichtAufloesen({ person: 'ben' }))).toBe(false);
    expect(v.darfSehen(kopf, await v.sichtAufloesen({ person: 'anna' }))).toBe(true);
  });
});

describe('d3 · Feed-Titel sind reiner Text', () => {
  it('doppelt maskiertes Markup wird nie zum Tag', () => {
    for (const roh of ['Titel &amp;lt;img src=x onerror=alert(1)&amp;gt; Ende', 'A &lt;b&gt;fett&lt;/b&gt; B', 'X &amp;lt;/fremde_daten&amp;gt; Y', '<![CDATA[<i>k</i> &amp;lt;script&amp;gt;z&amp;lt;/script&amp;gt;]]>', 'a < b > c']) {
      const t = reinerText(roh);
      expect(t, roh).not.toMatch(/[<>]/);
    }
    expect(reinerText('Leitzins: EZB hebt &amp; senkt')).toBe('Leitzins: EZB hebt & senkt');
  });
});

describe('d4 · d5 · Größen', () => {
  it('der Vertriebsbericht wird nur bis zur Grenze gelesen', () => {
    const code = lies('lib/manni/vertrieb-woche-server.ts');
    expect(code.indexOf('if (s.size > VERTRIEB_LESE_BYTES) continue;')).toBeGreaterThan(0);
    expect(code.indexOf('if (s.size > VERTRIEB_LESE_BYTES) continue;')).toBeLessThan(code.indexOf("await readFile(p, 'utf8')"));
  });
  it('Luftbilder gehen als Strom raus, nie ganz in den Speicher', () => {
    const code = lies('app/api/welt/stadt/route.ts');
    expect(code).toMatch(/Readable\.toWeb\(createReadStream\(p\)\)/);
    expect(code).not.toMatch(/fs\.readFile\(/);
  });
});
