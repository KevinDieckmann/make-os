// Wächter (24.12., Prüfgespräch „Chance anlegen“): „der Kontakt aus dem letzten Erstgespräch“ bringt termine_lesen und chance_anlegen
// ins Angebot, und der Systemtext sagt, dass die Person der Bezug am Termin ist (nicht in der Kartei raten).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';

const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
const namen = (text: string) => manniWerkzeugWahl({ text, frueher: [], verfuegbar: alle, modus: 'business' }).namen;

describe('Kontakt aus dem letzten Termin', () => {
  it.each([
    'Leg für den Kontakt aus dem letzten Erstgespräch eine neue Chance in der Pipeline an.',
    'Schreib dem Kontakt aus dem letzten Call eine kurze Mail.',
    'Wer war das im letzten Termin?',
  ])('„%s“ bietet termine_lesen an', satz => {
    expect(namen(satz)).toContain('termine_lesen');
  });
  it('Chance-Satz bietet auch chance_anlegen an', () => {
    expect(namen('Leg für den Kontakt aus dem letzten Erstgespräch eine neue Chance in der Pipeline an.')).toContain('chance_anlegen');
  });
  it('Systemtext: Bezug am Termin, nicht raten', () => {
    const s = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(s).toMatch(/Der Kontakt aus dem letzten Termin \/ Erstgespräch \/ Call“: termine_lesen/);
    expect(s).toMatch(/nicht in der Kartei raten/);
  });
});
