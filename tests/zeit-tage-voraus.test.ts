import { describe, expect, it } from 'vitest';
import { jetztSatz, tageVoraus } from '@/lib/zeit';

describe('Wochentage voraus (20.12.)', () => {
  it('nennt die richtigen Wochentage der nächsten 14 Tage', () => {
    const s = tageVoraus('2026-12-20');
    expect(s).toContain('Mo 21.12.');
    expect(s).toContain('Fr 25.12.');
    expect(s).toContain('Sa 26.12.');
    expect(s).toContain('So 03.01.');
    expect(s.match(/·/g)).toHaveLength(13);
  });
  it('steht im Zeit-Satz jedes Auftrags', () => {
    expect(jetztSatz(new Date('2026-12-20T10:00:00Z'))).toContain('Fr 25.12.');
  });
});
