import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { assistentName, istMaki, MAKI_GRUSS, MAKI_PERSONA, MAKI_HALTUNG, MAKI_VORSCHLAEGE } from '../lib/make-one/assistent';
import { ZOE_EINTRAG } from '../lib/make-one/spaces';
import { ZUSTAND, MAKI_ZUSTAENDE, MAKI_SPIEL, makiGruss, zustandAus } from '../components/os/maki/figur';

// Maki (28.11., Private App): nur die private Instanz heißt Maki — voll und Business bleiben ZOE (bit-gleich).
afterEach(() => vi.unstubAllEnvs());
const setze = (art: string) => { vi.stubEnv('MAKE_OS_INSTANZ', art); vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', art); };

describe('Maki statt ZOE', () => {
  it('volle und Business-Instanz: ZOE', () => {
    for (const art of ['', 'voll', 'business']) {
      setze(art);
      expect(istMaki()).toBe(false);
      expect(assistentName()).toBe('ZOE');
      expect(ZOE_EINTRAG.label).toBe('ZOE');
    }
  });
  it('private Instanz: Maki', () => {
    setze('privat');
    expect(istMaki()).toBe(true);
    expect(assistentName()).toBe('Maki');
    expect(ZOE_EINTRAG.label).toBe('Maki');
  });
  it('Maki grüßt immer mit „Hi, ich bin Maki.“', () => {
    expect(MAKI_GRUSS).toBe('Hi, ich bin Maki.');
    for (let h = 0; h < 24; h++) expect(makiGruss(h).startsWith(MAKI_GRUSS)).toBe(true);
  });
  it('jeder Zustand ist beschrieben, Chat-Stand wird abgebildet', () => {
    for (const z of MAKI_ZUSTAENDE) expect(ZUSTAND[z].label).toBeTruthy();
    expect(zustandAus({ hoert: true })).toBe('hoert');
    expect(zustandAus({ denkt: true })).toBe('denkt');
    expect(zustandAus({ schreibt: true })).toBe('spricht');
    expect(zustandAus({})).toBe('bereit');
  });
  it('Texte ohne Namen von Personen (Plattform-Regel)', () => {
    const alle = [...MAKI_PERSONA, ...MAKI_HALTUNG, ...MAKI_VORSCHLAEGE, ...MAKI_SPIEL, ...Object.values(ZUSTAND).map(z => z.sagt)].join(' ');
    expect(alle).not.toMatch(/kevin|malin/i);
  });
  it('Prompts schalten nur über istMaki() um — der ZOE-Text bleibt im Code', () => {
    const kimmi = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(kimmi).toContain('istMaki() ? MAKI_PERSONA');
    expect(kimmi).toContain('istMaki() ? MAKI_HALTUNG');
  });
});

describe('Maki-Gruß nach Tageszeit', () => {
  it('mittags kein „Schon spät“, auch bei unlesbarer Stunde', () => {
    expect(makiGruss(12)).toContain('reinschaut');
    expect(makiGruss(NaN)).toContain('reinschaut');
    expect(makiGruss(23)).toContain('spät');
  });
});
