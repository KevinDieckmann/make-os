import { describe, it, expect } from 'vitest';
import { inhaltFuerModell, ERGEBNIS_LISTE_MAX } from '@/lib/agenten/schleife';
import { fremd } from '@/lib/anthropic';

describe('Kürzen bricht nie einen Fremd-Rahmen (23.12., Prüfung)', () => {
  const offen = (t: string) => (t.match(/<fremde_daten/g) ?? []).length;
  const zu = (t: string) => (t.match(/<\/fremde_daten>/g) ?? []).length;
  it('selbst gekapseltes Ergebnis zwischen Listen-Grenze und 30.000 Zeichen bleibt ganz, Rahmen geschlossen', () => {
    const roh = fremd('crm', 'Zeile mit Text Dritter. '.repeat(1100));
    expect(roh.length).toBeGreaterThan(ERGEBNIS_LISTE_MAX);
    const t = inhaltFuerModell('deals_haengen', { inhalt: roh, ok: true, quelle: 'crm', gekapselt: true });
    expect(t).toBe(roh);
    expect(offen(t)).toBe(zu(t));
  });
  it('nicht selbst gekapseltes Listen-Ergebnis: erst gekürzt, dann eingepackt — Rahmen geschlossen, Kürzung sichtbar', () => {
    const t = inhaltFuerModell('meine_aufgaben', { inhalt: 'Aufgabe '.repeat(4000), ok: true, quelle: 'aufgaben' });
    expect(t).toMatch(/GEKÜRZT — Teil 1 von \d/);
    expect(offen(t)).toBeGreaterThan(0);
    expect(offen(t)).toBe(zu(t));
  });
});
