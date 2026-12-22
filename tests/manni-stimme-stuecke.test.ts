import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import { STUECK_MAX, vorlesenStuecke } from '@/lib/sprache/stimme-wolke';

const norm = (t: string) => t.replace(/\s+/g, ' ').trim();

describe('Mannis Stimme — Vorlesen in Stücken (22.12.)', () => {
  it('leerer Text → keine Stücke', () => {
    expect(vorlesenStuecke('')).toEqual([]);
    expect(vorlesenStuecke('   \n ')).toEqual([]);
  });

  it('der erste Satz bleibt allein (schneller Start), danach wird gebündelt', () => {
    const s = vorlesenStuecke('Drei Dinge zuerst. Zwei Rechnungen sind überfällig. Ein Angebot wartet. Der Termin am Donnerstag ist offen.');
    expect(s[0]).toBe('Drei Dinge zuerst.');
    expect(s).toHaveLength(2);
    expect(s[1]).toBe('Zwei Rechnungen sind überfällig. Ein Angebot wartet. Der Termin am Donnerstag ist offen.');
  });

  it('nichts geht verloren und kein Stück ist zu lang', () => {
    const lang = Array.from({ length: 12 }, (_, i) => `Das ist Satz Nummer ${i + 1}, mit etwas mehr Text, damit er nicht zu kurz ausfällt und gebündelt werden muss.`).join(' ')
      + ' ' + 'Ein sehr langer Satz ohne Punkt '.repeat(20);
    const s = vorlesenStuecke(lang);
    expect(norm(s.join(' '))).toBe(norm(lang));
    for (const x of s) expect(x.length).toBeLessThanOrEqual(STUECK_MAX);
  });

  it('teilt nie mitten im Wort', () => {
    const s = vorlesenStuecke('Wort '.repeat(200));
    for (const x of s) expect(x.endsWith('Wor')).toBe(false);
    expect(s.every(x => /^(Wort ?)+$/.test(x))).toBe(true);
  });

  it('Fragen und Ausrufe zählen als Satzende', () => {
    expect(vorlesenStuecke('Soll ich das freigeben? Ja! Dann los.')[0]).toBe('Soll ich das freigeben?');
  });

  it('der Browser holt Stücke vorab, merkt sie und bricht beim Unterbrechen ab', () => {
    const hook = fs.readFileSync('hooks/useStimme.ts', 'utf8');
    expect(hook).toContain('vorlesenStuecke(sauber)');
    expect(hook).toContain('MERK_ANZAHL');
    expect(hook).toMatch(/schweig = useCallback[\s\S]{0,400}ac\.abort\(\)/);
    const modus = fs.readFileSync('components/os/manni/useGespraechModus.ts', 'utf8');
    expect(modus).toContain('vorbereiten?.(');
  });
});
