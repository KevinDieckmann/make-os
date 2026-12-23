import { describe, it, expect } from 'vitest';
import { hintergrundModellNoetig } from '@/lib/anthropic';

describe('Hintergrund-Läufe nehmen die schnelle Stufe (Kosten-Paket 23.12., Punkt 7)', () => {
  it('nur Hintergrund ohne eigene Modellwahl', () => {
    expect(hintergrundModellNoetig('hintergrund', undefined, undefined)).toBe(true);
    expect(hintergrundModellNoetig('hintergrund', 'claude-opus-5-5', undefined)).toBe(false);
    expect(hintergrundModellNoetig('gespraech', undefined, undefined)).toBe(false);
    expect(hintergrundModellNoetig('aufruf', undefined, undefined)).toBe(false);
    expect(hintergrundModellNoetig(undefined, undefined, undefined)).toBe(false);
  });
  it('Rückweg je Instanz', () => {
    expect(hintergrundModellNoetig('hintergrund', undefined, 'gespraech')).toBe(false);
    expect(hintergrundModellNoetig('hintergrund', undefined, ' GESPRAECH ')).toBe(false);
    expect(hintergrundModellNoetig('hintergrund', undefined, 'irgendwas')).toBe(true);
  });
});
