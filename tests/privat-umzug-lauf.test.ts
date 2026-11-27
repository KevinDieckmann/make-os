// Privat-Umzug (Etappe 2): Ablauf mit Platte — Probelauf, Ausführen, Schlüssel, Quelle unberührt, Abbrüche. Nur Temp-Ordner.
import { afterAll, describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { promises as fs, mkdtempSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { schluesselRing, huelleImModus } from '@/lib/store/huelle.mjs';
import { binImModus } from '@/lib/store/datei-huelle.mjs';
import { textOeffnen } from '@/lib/neustart/umzug-lauf.mjs';
import { BERICHT_DATEI, privatUmzugLaufen, UmzugAbbruch } from '@/lib/instanz/umzug/lauf';
import { altbestand, ALT_DATEIEN } from './fixtures/privat-umzug-alt';

const wurzel = mkdtempSync(path.join(os.tmpdir(), 'privat-umzug-'));
afterAll(() => fs.rm(wurzel, { recursive: true, force: true }));

const QUELL = 'pruef-datenschluessel-quelle-privat-umzug-nicht-echt';
const ZIEL = 'pruef-datenschluessel-ziel-privat-umzug-nicht-echt-x';
const env = (format: 'v2' | 'kompatibel', zusatz: Record<string, string> = {}) => ({
  MAKE_OS_DATEN_SCHLUESSEL: QUELL, MAKE_OS_FORMAT: format, MAKE_OS_PEPPER: 'pruef-quell-pepper-privat-umzug-nicht-echt-01',
  MAKE_OS_ZIEL_PEPPER: 'pruef-ziel-pepper-privat-umzug-nicht-echt-0123', MAKE_OS_PRUEF_HOST: 'pruef-host', ...zusatz,
}) as unknown as NodeJS.ProcessEnv;
const mitZiel = (format: 'v2' | 'kompatibel') => env(format, { MAKE_OS_ZIEL_DATEN_SCHLUESSEL: ZIEL });

async function quelleAnlegen(name: string, format: 'v2' | 'kompatibel'): Promise<string> {
  const dir = path.join(wurzel, name);
  await fs.mkdir(dir, { recursive: true });
  const e = env(format);
  const ring = schluesselRing(e);
  for (const [n, w] of Object.entries(altbestand())) await fs.writeFile(path.join(dir, `${n}.json`), huelleImModus(JSON.stringify(w), ring.aktiv!, n, e));
  for (const [rel, d] of Object.entries(ALT_DATEIEN)) {
    await fs.mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await fs.writeFile(path.join(dir, rel), binImModus(Buffer.from(d.inhalt), ring.aktiv!, d.ordner, d.id, e));
  }
  return dir;
}
async function abdruck(dir: string): Promise<Record<string, string>> {
  const r: Record<string, string> = {};
  const geh = async (d: string) => {
    for (const x of await fs.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, x.name);
      if (x.isDirectory()) await geh(p); else r[path.relative(dir, p)] = createHash('sha256').update(await fs.readFile(p)).digest('hex');
    }
  };
  await geh(dir);
  return r;
}
const fehler = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e; } throw new Error('kein Abbruch'); };

describe.each(['v2', 'kompatibel'] as const)('Privat-Umzug · Ablauf (Quelle im Format %s)', format => {
  it('Probelauf schreibt nichts und zählt ohne Werte', async () => {
    const q = await quelleAnlegen(`q-probe-${format}`, format);
    const z = path.join(wurzel, `z-probe-${format}`);
    const b = await privatUmzugLaufen({ quelle: q, ziel: z, env: env(format), businessBereinigen: true });
    expect(b.probelauf).toBe(true);
    await expect(fs.stat(z)).rejects.toThrow();
    expect(b.bestaende.every(x => x.verloren === 0)).toBe(true);
    expect(b.businessBereinigen?.find(x => x.name === 'vitals--anna')?.entfernt).toBe(1);
    expect(b.kalenderNachGoogle).toEqual(['home|uid-2']);
    const t = JSON.stringify(b);
    for (const geheim of ['Solokunde', 'Beidekunde', 'Musterweg', 'hash-a', 'example.invalid', 'erfunden']) expect(t, geheim).not.toContain(geheim);
  });

  it('Ausführen: Ziel nur mit dem neuen Schlüssel lesbar, Quelle Bit für Bit unverändert', async () => {
    const q = await quelleAnlegen(`q-aus-${format}`, format);
    const vorher = await abdruck(q);
    const z = path.join(wurzel, `z-aus-${format}`);
    const b = await privatUmzugLaufen({ quelle: q, ziel: z, env: mitZiel(format), ausfuehren: true });
    expect(b.geschrieben?.bestaende).toBeGreaterThan(5);
    expect(b.dateien).toMatchObject({ ablage: 1, bilder: 1 });
    expect(await abdruck(q)).toEqual(vorher);

    const namen = (await fs.readdir(z)).filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).sort();
    expect(namen).toContain('vitals--anna');
    expect(namen).toContain('crm');
    for (const n of ['zoe-gedaechtnis', 'apple-mail-cache', 'aenderungsprotokoll--2026-11', 'gmail-stand--anna', 'geheimnis-unbekannt']) expect(namen).not.toContain(n);
    const zEnv = { MAKE_OS_DATEN_SCHLUESSEL: ZIEL, MAKE_OS_FORMAT: 'v2' } as unknown as NodeJS.ProcessEnv;
    const qEnv = env(format);
    const roh = await fs.readFile(path.join(z, 'konten.json'), 'utf8');
    const konten = JSON.parse(textOeffnen(roh, 'konten', schluesselRing(zEnv), zEnv));
    expect(konten.konten.map((k: { speicher: string }) => k.speicher)).toEqual(['anna', 'ben']);
    expect(() => textOeffnen(roh, 'konten', schluesselRing(qEnv), qEnv)).toThrow();
    // Dateien: privat mitgenommen und neu verschlüsselt, Business-Dateien nicht.
    expect((await fs.readdir(path.join(z, 'dateien', 'haus')))).toEqual(['d-kdcvertrag1.bin']);
    await expect(fs.stat(path.join(z, 'bauplan-bilder'))).rejects.toThrow();
    const bild = await fs.readFile(path.join(z, 'bilder-gerichte', 'gericht-0001.jpg'));
    expect(bild.includes(Buffer.from('bild gericht'))).toBe(false);
    // Bericht liegt im Ziel, ohne Werte; kein Lockfile bleibt.
    const bericht = await fs.readFile(path.join(z, BERICHT_DATEI), 'utf8');
    expect(bericht).not.toContain('Solokunde');
    await expect(fs.stat(path.join(z, '.schreiber'))).rejects.toThrow();
  });
});

describe('Privat-Umzug · Abbrüche', () => {
  it('nicht leeres Ziel bricht ab', async () => {
    const q = await quelleAnlegen('q-voll', 'v2');
    const z = path.join(wurzel, 'z-voll');
    await fs.mkdir(z); await fs.writeFile(path.join(z, 'irgendwas.json'), '{}');
    const e = await fehler(privatUmzugLaufen({ quelle: q, ziel: z, env: mitZiel('v2'), ausfuehren: true }));
    expect(e).toBeInstanceOf(UmzugAbbruch);
    expect((e as UmzugAbbruch).code).toBe(2);
  });
  it('.data als Ziel, fehlender oder gleicher Ziel-Schlüssel brechen ab', async () => {
    const q = await quelleAnlegen('q-schl', 'v2');
    expect(await fehler(privatUmzugLaufen({ quelle: q, ziel: path.join(wurzel, '.data', 'x'), env: mitZiel('v2') }))).toBeInstanceOf(UmzugAbbruch);
    expect(await fehler(privatUmzugLaufen({ quelle: q, ziel: path.join(wurzel, 'z-ohne'), env: env('v2'), ausfuehren: true }))).toBeInstanceOf(UmzugAbbruch);
    expect(await fehler(privatUmzugLaufen({ quelle: q, ziel: path.join(wurzel, 'z-gleich'), env: env('v2', { MAKE_OS_ZIEL_DATEN_SCHLUESSEL: QUELL }), ausfuehren: true }))).toBeInstanceOf(UmzugAbbruch);
  });
  it('falscher Quell-Schlüssel: nichts geschrieben', async () => {
    const q = await quelleAnlegen('q-falsch', 'v2');
    const z = path.join(wurzel, 'z-falsch');
    const e = await fehler(privatUmzugLaufen({ quelle: q, ziel: z, env: { ...mitZiel('v2'), MAKE_OS_DATEN_SCHLUESSEL: 'ein-ganz-anderer-schluessel-nicht-echt-xyz' }, ausfuehren: true }));
    expect(e).toBeInstanceOf(UmzugAbbruch);
    await expect(fs.stat(z)).rejects.toThrow();
  });
});
