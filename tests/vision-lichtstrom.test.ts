import { describe, expect, it } from 'vitest';
import { lichtstromSinnvoll } from '@/lib/manni/lichtstrom';

const B = { breite: 1920, hoehe: 1080 };
describe('Lichtstrom nie quer über den Bildschirm (23.12.)', () => {
  it('kurzer Weg vom Gespräch zur Fläche: ja', () => {
    expect(lichtstromSinnvoll({ x1: 480, y1: 300, x2: 560, y2: 160, ...B })).toBe(true);
  });
  it('Ziel unterhalb des Fensters oder links vom Start: nein', () => {
    expect(lichtstromSinnvoll({ x1: 1920, y1: 100, x2: 200, y2: 1200, ...B })).toBe(false);
    expect(lichtstromSinnvoll({ x1: 900, y1: 100, x2: 300, y2: 400, ...B })).toBe(false);
  });
  it('steil über mehr als ein Drittel der Höhe: nein', () => {
    expect(lichtstromSinnvoll({ x1: 480, y1: 100, x2: 700, y2: 900, ...B })).toBe(false);
  });
});
