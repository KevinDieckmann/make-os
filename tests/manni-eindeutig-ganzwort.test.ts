// ─── Manni: Namen eindeutig auflösen — ganzes Wort vor Teilwort (24.12., Prüfgespräche) ─────────────────────────────
// „Beispiel GmbH“ traf vorher auch „Beispielhaus Holzbau GmbH“ (Teilwort) — Manni fragte zurück, obwohl nur eine Firma das ganze Wort trägt.
import { describe, it, expect } from 'vitest';
import { eindeutig, ganzeWoerterPassen } from '@/lib/manni/crm-sicht';
import { suchPasst } from '@/lib/text/such-norm';

const firmen = [
  { id: 'f-a', name: 'Beispielhaus Holzbau GmbH' },
  { id: 'f-b', name: 'Hafenkontor Beispiel GmbH' },
];
const name = (f: { name: string }) => [f.name];

describe('eindeutig: ganzes Wort gewinnt', () => {
  it('„Beispiel GmbH“ → nur die Firma mit dem ganzen Wort', () => {
    expect(eindeutig(firmen, 'Beispiel GmbH', name, suchPasst)).toEqual(firmen[1]);
  });
  it('mehrdeutig bleibt mehrdeutig (zwei ganze Treffer → Liste)', () => {
    const zwei = [...firmen, { id: 'f-c', name: 'Beispiel GmbH Nord' }];
    const r = eindeutig(zwei, 'Beispiel GmbH', name, suchPasst);
    expect(Array.isArray(r) && r.length).toBe(3);
  });
  it('Teilwort allein bleibt Suche (ein Treffer reicht wie bisher)', () => {
    expect(eindeutig(firmen, 'Holzbau', name, suchPasst)).toEqual(firmen[0]);
    expect(eindeutig(firmen, 'Beispielh', name, suchPasst)).toEqual(firmen[0]);
  });
  it('Umlaute und Groß/klein wie in der Suche', () => {
    expect(ganzeWoerterPassen(['Müller Bau GmbH'], 'mueller gmbh')).toBe(true);
    expect(ganzeWoerterPassen(['Müllerei GmbH'], 'mueller gmbh')).toBe(false);
  });
  it('Bindestrich gehört zum Wort: „Person-“ trifft „Person-Zwei“ nicht als ganzes Wort (Rückfrage bleibt)', () => {
    expect(ganzeWoerterPassen(['Person-Zwei', 'Muster'], 'Person-')).toBe(false);
    expect(ganzeWoerterPassen(['Hafenkontor Beispiel GmbH'], 'Beispiel GmbH')).toBe(true);
    expect(ganzeWoerterPassen(['Beispielhaus Holzbau GmbH'], 'Beispiel GmbH')).toBe(false);
  });
});
