import { describe, it, expect, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { assistentName, istMaki, MAKI_GRUSS, MAKI_PERSONA, MAKI_HALTUNG, MAKI_VORSCHLAEGE } from '../lib/make-one/assistent';
import { MANNI_EINTRAG } from '../lib/make-one/spaces';
import { ZUSTAND, MAKI_ZUSTAENDE, MAKI_SPIEL, makiGruss, zustandAus } from '../components/os/maki/figur';

// Maki (28.11., Private App): nur die private Instanz heißt Maki — voll und Business bleiben Manni (bit-gleich).
afterEach(() => vi.unstubAllEnvs());
const setze = (art: string) => { vi.stubEnv('MAKE_OS_INSTANZ', art); vi.stubEnv('NEXT_PUBLIC_MAKE_OS_INSTANZ', art); };

describe('Maki statt Manni', () => {
  it('volle und Business-Instanz: Manni', () => {
    for (const art of ['', 'voll', 'business']) {
      setze(art);
      expect(istMaki()).toBe(false);
      expect(assistentName()).toBe('Manni');
      expect(MANNI_EINTRAG.label).toBe('Manni');
    }
  });
  it('private Instanz: Maki', () => {
    setze('privat');
    expect(istMaki()).toBe(true);
    expect(assistentName()).toBe('Maki');
    expect(MANNI_EINTRAG.label).toBe('Maki');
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
  it('Prompts schalten nur über istMaki() um — der Manni-Text bleibt im Code', () => {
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

// Wächter (28.11.): in Komponenten, die die private Instanz erreicht, steht kein fester sichtbarer „Manni“-Text — der Name kommt aus
// `assistentName()`. Code-Namen (zoe-Kennungen, ZoePanel, ZOE_EINTRAG) zählen nicht (Wortgrenze), Kommentare und Imports auch nicht.
// Ausnahmen nur mit `zoe-ok: <Grund>` in derselben Zeile. Noch nicht umgestellt (nicht in der Liste): Stapel, Agenten, Brain, ZoePanel.
describe('kein fester Manni-Text in privat erreichbaren Komponenten', () => {
  const ORDNER = ['components/os/planung', 'components/os/kalender', 'components/os/aufgaben', 'components/os/heute', 'components/os/familie',
    'components/os/gesundheit', 'components/os/fokus', 'components/os/datenschutz', 'components/os/maki', 'components/privat'];
  const EINZELN = ['HorizontView', 'HeuteView', 'ErnaehrungView', 'RitualView', 'Glocke', 'SystemView', 'KontoView', 'VerbindungenView',
    'flaeche/widgets', 'austausch/BeitragsVerlauf', 'konten/KontenKarte'].map(n => `components/os/${n}.tsx`);
  it('jede Zeile nimmt assistentName()', async () => {
    const { readdirSync, existsSync } = await import('node:fs');
    const dateien = [...EINZELN];
    for (const o of ORDNER) if (existsSync(o)) for (const f of readdirSync(o)) if (/\.tsx?$/.test(f)) dateien.push(`${o}/${f}`);
    const funde: string[] = [];
    for (const f of dateien) {
      let imKommentar = false;
      readFileSync(f, 'utf8').split('\n').forEach((z, i) => {
        let s = z;
        if (imKommentar) { const e = s.indexOf('*/'); if (e < 0) return; s = s.slice(e + 2); imKommentar = false; }
        s = s.replace(/\{?\/\*.*?\*\/\}?/g, '');
        const a = s.indexOf('/*'); if (a >= 0) { s = s.slice(0, a); imKommentar = true; }
        const t = s.trim();
        if (t.startsWith('//') || t.startsWith('*') || t.startsWith('import ') || /zoe-ok/.test(z)) return;
        s = s.replace(/(^|\s)\/\/\s.*$/, '');
        if (/(?<![A-Za-z_$])ZOE(?![_A-Z0-9])/.test(s)) funde.push(`${f}:${i + 1}`);
      });
    }
    expect(funde).toEqual([]);
  });
});
