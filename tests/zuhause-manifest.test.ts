// Private Instanz (30.11., Klicktest): Tab-Titel und Home-Bildschirm tragen den Namen der Instanz, nicht „MAKE OS“.
import { describe, it, expect, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const vorher = { art: process.env.MAKE_OS_INSTANZ, name: process.env.MAKE_OS_LANDING_NAME };
afterEach(() => {
  if (vorher.art === undefined) delete process.env.MAKE_OS_INSTANZ; else process.env.MAKE_OS_INSTANZ = vorher.art;
  if (vorher.name === undefined) delete process.env.MAKE_OS_LANDING_NAME; else process.env.MAKE_OS_LANDING_NAME = vorher.name;
});

describe('Manifest und Titel je Instanz', () => {
  it('privat: Manifest mit dem Namen der Instanz und Creme', async () => {
    process.env.MAKE_OS_INSTANZ = 'privat';
    process.env.MAKE_OS_LANDING_NAME = 'Probe zu zweit';
    const { GET } = await import('@/app/zuhause.webmanifest/route');
    const r = GET();
    expect(r.status).toBe(200);
    const m = await r.json();
    expect(m.name).toBe('Probe zu zweit');
    expect(m.background_color).toBe('#F5EFE6');
    expect(JSON.stringify(m)).not.toMatch(/MAKE/);
  });

  it('voll und business: kein privates Manifest (404)', async () => {
    const { GET } = await import('@/app/zuhause.webmanifest/route');
    for (const art of ['voll', 'business']) {
      process.env.MAKE_OS_INSTANZ = art;
      expect(GET().status).toBe(404);
    }
  });

  it('Titel: das Wurzel-Layout nimmt in privat den Namen der Instanz und das eigene Manifest', () => {
    // Das Layout lädt Schriften über next/font — im Test nur als Quelltext prüfbar.
    const q = readFileSync(path.resolve(__dirname, '../app/layout.tsx'), 'utf8');
    expect(q).toMatch(/export function generateMetadata\(\)/);
    expect(q).toMatch(/instanzArt\(\) !== 'privat'\) return METADATEN_VOLL/);
    expect(q).toMatch(/title: name/);
    expect(q).toMatch(/manifest: '\/zuhause\.webmanifest'/);
  });
});
