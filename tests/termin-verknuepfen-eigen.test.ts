// termin_verknuepfen hängt nur EIGENE Termine an einen Kontakt (19.12.) — dieselbe Regel wie verschieben/absagen.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { terminIstEigen } from '@/lib/manni/termin-werkzeug';

describe('termin_verknuepfen · nur eigene Termine', () => {
  it('prüft terminIstEigen vor dem Schreiben', () => {
    const q = readFileSync('lib/manni/termin-verknuepfen.ts', 'utf8');
    const pruefung = q.indexOf('terminIstEigen(t, person, fach, google)');
    expect(pruefung).toBeGreaterThan(0);
    expect(pruefung).toBeLessThan(q.indexOf("innen('/api/kalender/termin'"));
  });
  it('Regel: Termin einer anderen Person ist nicht eigen', () => {
    expect(terminIstEigen({ von: 'b', kalender: 'k' }, 'a', null)).toBe(false);
    expect(terminIstEigen({ von: 'a', kalender: 'k' }, 'a', null)).toBe(true);
    expect(terminIstEigen({ wer: 'beide', kalender: 'k' }, 'a', null)).toBe(false);
  });
});
