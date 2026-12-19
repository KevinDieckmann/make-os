// Produkte & Mandate — Antwort zuerst (19.12.).
import { describe, expect, it } from 'vitest';
import { mandateKopf } from '@/lib/crm/mandate-kopf';

describe('mandateKopf', () => {
  it('zählt aktive Mandate, Monatshonorar, Ausläufer und fällige Reviews', () => {
    const k = mandateKopf([
      { id: 'm1', kunde: 'A', status: 'aktiv', honorar: { betrag: 2000, basis: 'monat' }, ende: '2027-01-10' },
      { id: 'm2', kunde: 'B', status: 'aktiv', honorar: { betrag: 900, basis: 'tag' }, naechstesReview: '2026-12-01' },
      { id: 'm3', kunde: 'C', status: 'beendet', honorar: { betrag: 5000, basis: 'monat' } },
    ], 1, '2026-12-19');
    expect(k.haupt.wert).toBe('2');
    expect(k.haupt.unter).toBe('2.000 € Honorar im Monat');
    expect(k.neben.map(n => n.wert)).toEqual(['1', '1']);
    expect(k.handgriffe.map(h => h.id)).toEqual(['man.ohne', 'man.review.m2', 'man.endet.m1']);
  });
  it('leer ohne Mandate', () => {
    const k = mandateKopf([], 0, '2026-12-19');
    expect(k.haupt.unter).toBe('noch kein aktives Mandat');
    expect(k.handgriffe).toEqual([]);
  });
});
