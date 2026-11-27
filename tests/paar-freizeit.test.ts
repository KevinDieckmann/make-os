// Paar „Neues zu zweit“ (27.11.): freie Zeit für Dates abends/am Wochenende, ein Vorschlag je Tag — nie mitten in der Arbeitszeit.
import { describe, expect, it } from 'vitest';
import { freieZeiten, type Belegung } from '@/lib/kalender/verfuegbar';
import { FREIZEIT_FENSTER } from '@/lib/kalender/freie-zeit';

describe('Freizeit-Fenster für Dates', () => {
  const lauf = (belegungen: Belegung[] = []) => freieZeiten({
    personen: ['a', 'b'], belegungen, arbeitszeiten: { a: FREIZEIT_FENSTER, b: FREIZEIT_FENSTER },
    dauerMin: 120, von: '2026-11-30', tage: 7, jetzt: new Date('2026-11-29T12:00:00Z'), vorlaufMin: 0, pufferMin: 0, rasterMin: 30, feiertage: {}, grenze: 50, maxJeTag: 1,
  });
  it('werktags ab 18 Uhr, am Wochenende ab 10 Uhr, je Tag einmal', () => {
    const f = lauf();
    expect(f.map(x => x.start.slice(0, 16))).toEqual([
      '2026-11-30T18:00', '2026-12-01T18:00', '2026-12-02T18:00', '2026-12-03T18:00', '2026-12-04T18:00', '2026-12-05T10:00', '2026-12-06T10:00',
    ]);
  });
  it('ein Termin am Abend schiebt den Vorschlag, statt ihn zu überlagern', () => {
    const f = lauf([{ wer: 'b', start: '2026-11-30T18:00:00', ende: '2026-11-30T19:30:00', art: 'belegt' as const }]);
    expect(f[0].start.slice(0, 16)).toBe('2026-11-30T19:30');
  });
});
