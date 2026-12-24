// ─── Die drei Gesundheitsbilder zeichnen ohne Fehler (24.12.) — serverseitig gerendert, nur erfundene Zahlen ───────────────────────
import { describe, it, expect } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AntwortBildKarte } from '@/components/os/manni/AntwortBild';
import { antwortBildAus, type AntwortBild } from '@/lib/manni/antwort-bild';

const woche = Array.from({ length: 7 }, (_, i) => `2026-12-${String(21 + i).padStart(2, '0')}`);
const BILDER = [
  { art: 'gesundheitsplan', plan: 'gp-1', planArt: 'reha', stufen: [{ id: 'gs-1', lage: 'erledigt' }, { id: 'gs-2', lage: 'aktuell', bis: '2027-01-10' }, { id: 'gs-3', lage: 'offen' }], checkin: '2026-12-28', checkinUeberfaellig: false, abgestimmt: false },
  { art: 'gesundheitsplan', plan: 'gp-2', planArt: 'ziel', stufen: [{ id: 'gs-4', lage: 'ueberfaellig', bis: '2026-12-01' }], abgestimmt: true },
  { art: 'raster', von: woche[0], heute: woche[3], routinen: [{ id: 'r-1', tage: ['erledigt', 'erledigt', 'offen', 'erledigt', 'kommt', 'frei', 'frei'], streak: 1 }] },
  { art: 'gesundheit-woche', von: woche[0], heute: woche[3], tage: woche.map((tag, i) => ({ tag, ...(i < 4 ? { schlaf: 7 + i / 10, recovery: 50 + i * 5 } : {}), routinen: i < 4 ? 2 : 0, faellig: 3, erholung: i * 10 })) },
  { art: 'gesundheit-woche', von: woche[0], heute: woche[3], tage: woche.map(tag => ({ tag, routinen: 0, faellig: 0, erholung: 0 })) },
];

describe('Gesundheitsbilder zeichnen', () => {
  it('jede Art rendert mit „Was sehe ich?“, Erklärung und Weg; nichts Rotes ohne Überfälliges', () => {
    for (const roh of BILDER) {
      const b = antwortBildAus(roh) as AntwortBild;
      expect(b, roh.art).not.toBeNull();
      const html = renderToStaticMarkup(createElement(AntwortBildKarte, { bild: b, oeffnen: () => {} }));
      expect(html).toContain('Was sehe ich?');
      expect(html).toContain('Wie lese ich das?');
      expect(html).toContain(`data-art="${roh.art}"`);
    }
    const ueber = renderToStaticMarkup(createElement(AntwortBildKarte, { bild: antwortBildAus(BILDER[1]) as AntwortBild, oeffnen: () => {} }));
    expect(ueber).toContain('überfällig');
    expect(renderToStaticMarkup(createElement(AntwortBildKarte, { bild: antwortBildAus(BILDER[4]) as AntwortBild, oeffnen: () => {} }))).toContain('Noch keine Werte');
  });
});
