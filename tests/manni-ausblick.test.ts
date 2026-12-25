import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { ausblickRechnen } from '@/lib/heute/ausblick';
import { ausblickBild, ausblickBildAus } from '@/lib/manni/antwort-bild-ausblick';
import { antwortBildAus, bildSatz, bildZiel, bildTitel } from '@/lib/manni/antwort-bild';

const a = ausblickRechnen({ heute: '2026-12-28', termine: [{ start: '2026-12-28T09:00:00', ende: '2026-12-28T11:00:00', ganztags: false }],
  fristen: [{ id: 's', art: 'steuer', tag: '2027-01-10', titel: 'Name einer Firma GmbH', href: '/os/kalender' }], aufgaben: [] });

describe('Manni: Bild „Ausblick“', () => {
  it('trägt nur Tage, Zahlen und Töne — nie einen Titel', () => {
    const b = ausblickBild(a);
    expect(JSON.stringify(b)).not.toContain('Firma');
    expect(b.tage).toHaveLength(14);
    expect(b.tage.find(t => t.tag === '2027-01-10')?.ton).toBe('brennt');
  });
  it('geht durch die eine Prüfstelle; Unbekanntes fällt weg', () => {
    const b = ausblickBild(a);
    expect(antwortBildAus(b)).toEqual(b);
    expect(antwortBildAus({ ...b, tage: b.tage.slice(0, 3) })).toBeNull();
    expect(ausblickBildAus({ ...b, tage: b.tage.map((t, i) => (i === 2 ? { ...t, ton: 'lila' } : t)) })).toBeNull();
    expect(ausblickBildAus({ ...b, von: '2026-12-27' })).toBeNull();
    const mitTitel = antwortBildAus({ ...b, titel: 'Geheim', tage: b.tage.map(t => ({ ...t, titel: 'x' })) });
    expect(JSON.stringify(mitTitel)).not.toContain('Geheim');
    expect(JSON.stringify(mitTitel)).not.toContain('"titel"');
  });
  it('Weg, Titel und „Was sehe ich?“', () => {
    const b = ausblickBild(a);
    expect(bildZiel(b).href.startsWith('/os/kalender')).toBe(true);
    expect(bildTitel(b)).toBe('Die nächsten 14 Tage');
    expect(bildSatz(b)).toContain('1 Tag brennt');
  });
  it('Werkzeug: Titel nur im fremd-Block, ohne Sicht keine Antwort', () => {
    const s = readFileSync('lib/manni/ausblick-werkzeug.ts', 'utf8');
    expect(s).toContain("fremd('ausblick'");
    expect(s).toContain("sicht !== 'privat' && sicht !== 'business'");
    expect(s).toContain('ausblickLesen(person, sicht)');
  });
});
