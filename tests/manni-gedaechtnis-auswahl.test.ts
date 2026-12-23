// 23.12. (Bewertung Lücke 9): das Gedächtnis im Prompt wählt nach der Frage aus und kürzt nie still.
import { describe, expect, it } from 'vitest';
import { fuerPrompt, type Fakt } from '@/lib/manni/gedaechtnis';

const f = (i: number, thema: string, satz: string): Fakt => ({ id: `f-${i}`, zeit: '2026-12-01T10:00:00Z', tag: '2026-12-01', art: 'sonstiges', thema, satz, raum: 'p' });
const viele = Array.from({ length: 60 }, (_, i) => f(i, `Thema ${i}`, `Ein längerer Merksatz Nummer ${i}, damit die Grenze greift und nicht alles hineinpasst.`));

describe('Gedächtnis im Prompt', () => {
  it('ohne Frage: wie bisher, neueste zuerst', () => {
    const t = fuerPrompt([f(1, 'A', 'eins'), f(2, 'B', 'zwei')]);
    expect(t.indexOf('- A')).toBeLessThan(t.indexOf('- B'));
  });
  it('mit Frage: das passende Thema steht vorn, auch wenn es weit hinten lag', () => {
    const liste = [...viele, f(99, 'Grünfeld Bau', 'Entscheidet erst im Februar.')];
    expect(fuerPrompt(liste).split('\n')[0]).not.toContain('Grünfeld Bau');
    const t = fuerPrompt(liste, 1800, 'Was weißt du über Grünfeld Bau?');
    expect(t.split('\n')[0]).toContain('Grünfeld Bau');
  });
  it('nie still gekürzt: die letzte Zeile nennt, wie viele Themen fehlen', () => {
    const t = fuerPrompt(viele, 1800);
    expect(t).toMatch(/\(\+\d+ weitere Themen im Gedächtnis — frag_gedaechtnis findet sie\)$/);
  });
  it('kurze Wörter zählen nicht (kein Treffer über „ist“, „der“)', () => {
    const t = fuerPrompt([f(1, 'A', 'eins'), f(2, 'B', 'der ist zwei')], 1800, 'Wer ist der Chef?');
    expect(t.indexOf('- A')).toBeLessThan(t.indexOf('- B'));
  });
});
