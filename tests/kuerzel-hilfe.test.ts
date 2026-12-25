import { describe, expect, it } from 'vitest';
import { KUERZEL_BEREICHE, kuerzelFuer, kuerzelHilfeAus } from '@/lib/make-one/kuerzel';

describe('Tastenkürzel-Hilfe', () => {
  it('jede Gruppe hat Kürzel, keine Taste doppelt je Gruppe', () => {
    for (const g of KUERZEL_BEREICHE) {
      expect(g.kuerzel.length).toBeGreaterThan(0);
      const tasten = g.kuerzel.map(k => k.taste);
      expect(new Set(tasten).size).toBe(tasten.length);
    }
  });
  it('Pfad wählt den Bereich, „Überall“ steht immer vorn', () => {
    expect(kuerzelFuer('/os/kalender?space=privat').map(g => g.id)).toEqual(['allgemein', 'kalender']);
    expect(kuerzelFuer('/os/aufgaben/projekt/x').map(g => g.id)).toEqual(['allgemein', 'aufgaben']);
    expect(kuerzelFuer('/os').map(g => g.id)).toEqual(['allgemein']);
    expect(kuerzelFuer('/os/kalenderwoche').map(g => g.id)).toEqual(['allgemein']);
  });
  it('in der Prozess-Werkstatt bleibt ihr eigenes Fenster', () => {
    expect(kuerzelHilfeAus('/os/prozesse/werkstatt')).toBe(true);
    expect(kuerzelHilfeAus('/os/kalender')).toBe(false);
  });
});
