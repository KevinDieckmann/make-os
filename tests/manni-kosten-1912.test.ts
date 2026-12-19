// Wächter „günstig bei gleicher Qualität“ (19.12.2026, gemessen im ersten Lauf mit echtem Modell):
// der Cache von Werkzeugen + Grundauftrag muss über das ganze Gespräch halten, und ein Zug endet immer mit einem Satz.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const lies = (p: string) => readFileSync(p, 'utf8');

describe('Manni: Kosten und Antwort', () => {
  const route = lies('app/api/kimmi/route.ts');
  const ab = route.indexOf('const stabil = [');
  const bis = route.indexOf('return { stabil, variabel }');
  const stabil = route.slice(ab, bis);
  const variabel = route.slice(route.indexOf('const variabel = ['), ab);

  it('der Fortsetzungs-Satz steht im variablen Teil — sonst schreibt der zweite Zug den Cache neu', () => {
    expect(ab).toBeGreaterThan(0);
    expect(stabil).not.toContain('GEDÄCHTNIS: Die vorherigen Züge');
    expect(variabel).toContain('GEDÄCHTNIS: Die vorherigen Züge');
  });

  it('nichts im stabilen Teil hängt an `fortsetzung`, `live`, `gedaechtnis` oder der Uhrzeit', () => {
    for (const w of ['fortsetzung', 'jetztSatz()', 'live ?', 'gedaechtnis ?']) expect(stabil, w).not.toContain(w);
  });

  it('ein Zug hat vier Runden mit Werkzeugen und endet mit einer Runde nur für den Text', () => {
    expect(route).toMatch(/runden: 5, letzteRundeOhneWerkzeuge: true, letzteRundeNurText: true/);
  });

  it('die Text-Runde behält die Werkzeugliste (tool_choice none) — der Cache bleibt', () => {
    const schleife = lies('lib/agenten/schleife.ts');
    expect(schleife).toContain("toolChoice: 'none' as const");
    expect(schleife).toMatch(/letzteRundeOhneWerkzeuge && !e\.letzteRundeNurText \? \[\] : \[\.\.\.e\.tools\]/);
    const a = lies('lib/anthropic.ts');
    expect(a).toContain("body.tool_choice = { type: 'none' }");
  });

  it('die Begrüßung nimmt das schnelle Modell', () => {
    expect(lies('app/api/manni/empfang/route.ts')).toContain('model: MODEL_BY_TIER.schnell');
  });
});
