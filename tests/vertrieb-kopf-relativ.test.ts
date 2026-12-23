import { describe, expect, it } from 'vitest';
import { relativ } from '@/lib/crm/vertrieb-kopf';

describe('Letzte Berührung lesbar (23.12.)', () => {
  it('ein Zeitstempel wird als Tag gerechnet, nie roh gezeigt', () => {
    expect(relativ('2026-12-18T09:32:25.576Z', '2026-12-23')).toBe('vor 5 T.');
    expect(relativ('2026-12-23T08:00:00.000Z', '2026-12-23')).toBe('heute');
    expect(relativ('2026-12-20', '2026-12-23')).toBe('vor 3 T.');
  });
});
