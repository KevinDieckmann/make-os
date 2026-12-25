// Wächter (25.12., Prüf-Durchlauf): jede Säule des Business-Scores hat eine Farbe — sonst bleibt ihr Balken auf der Score-Seite
// unsichtbar (so war es bei Fokus & Zeit, Kapazität und Prozesse). Neue Säule in lib/business/register.ts → Farbe in SAEULE_FARBE.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { SAEULEN } from '@/lib/business/register';

describe('Business-Score: Säulenfarben', () => {
  it('jede Säule steht in SAEULE_FARBE (components/os/business/teile.tsx)', () => {
    const zeile = readFileSync('components/os/business/teile.tsx', 'utf8').split('\n').find(z => z.startsWith('export const SAEULE_FARBE')) ?? '';
    const fehlt = SAEULEN.map(s => s.id).filter(id => !new RegExp(`\\b${id}: LEUCHT\\.`).test(zeile));
    expect(fehlt).toEqual([]);
  });
});
