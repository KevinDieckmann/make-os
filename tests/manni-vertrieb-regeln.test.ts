// Vertrieb 22.12.: EIN Regelwerk im Systemauftrag, EINE Formatregel in Vision Control, Termin als Karte, Kartengrenze nie still.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';

const s = readFileSync('app/api/kimmi/route.ts', 'utf8');

describe('Systemauftrag Vertrieb', () => {
  it('Vertriebs-Regelwerk nur im Business und nur mit Vertriebswerkzeugen', () => {
    expect(s).toMatch(/space !== 'privat' && \(hat\('sales_lage'\) \|\| hat\('ablauf_starten'\)\) \? vertriebsRegeln\(n\)/);
    expect(s).toMatch(/nächsten Schritt MIT Datum/);
    expect(s).toMatch(/Verloren nur mit Grund/);
  });
  it('in Vision Control keine Zwischenüberschriften-Regel neben „zwei, drei Sätze“', () => {
    expect(s).toMatch(/hat\('ansicht_zeigen'\) \? \[\s*'- In Vision Control: die Antwort zuerst/);
    expect(s).toMatch(/Keine Vorrede vor Werkzeugen/);
  });
  it('Termin mit Dritten als Karte, wenn termin_vorbereiten angeboten ist; übrige Karten werden gezählt', () => {
    expect(s).toMatch(/hat\('termin_vorbereiten'\) \? 'Einen Termin mit Dritten legst du nie direkt an/);
    expect(s).toMatch(/nenne die Zahl der übrigen/);
  });
  it('keine Namen, Firmen oder Preise im Regelwerk', () => {
    const regel = s.slice(s.indexOf('function vertriebsRegeln'), s.indexOf('const VORLAGE_WERKZEUGE'));
    expect(regel).not.toMatch(/€|\b\d{3,}\b|GmbH|UG\b/);
  });
});
