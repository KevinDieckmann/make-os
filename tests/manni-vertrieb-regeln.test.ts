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
  it('Regeln/Abläufe sofort als Karte, „vorbereiten“ startet nie, der laufende Kontakt ist gemeint (22.12., Prüfgespräche)', () => {
    expect(s).toMatch(/dann SOFORT die Karte \(followup_regel_vorbereiten bzw\. mehrkanal_ablauf_vorbereiten\)/);
    expect(s).toMatch(/„Bereite … vor“ heißt nie „starte“/);
    expect(s).toMatch(/Der laufende Kontakt einer Runde ist gemeint/);
  });
  it('Person nur über eine Art beschrieben → erst crm_suche, Platzhalter nur ohne Treffer (24.12., Prüfgespräche)', () => {
    expect(s).toMatch(/Person nur über eine Art beschrieben/);
    expect(s).toMatch(/Platzhalter wie \[Vorname\] nur, wenn die Suche niemanden findet/);
  });
  it('Übergeben ohne Empfänger: genau eine wählbare Person wird genommen, Frist drei Werktage (24.12.)', () => {
    expect(s).toMatch(/Übergeben ohne Empfänger/);
    expect(s).toMatch(/Nur bei mehreren wählbaren Personen kurz fragen/);
  });
  it('Laufender Ablauf: fehlendes Pflichtfeld wird mit Vorlage gesetzt und als Annahme genannt (24.12.)', () => {
    expect(s).toMatch(/Verlangt der Schritt ein Pflichtfeld, das nicht genannt wurde/);
    expect(s).toMatch(/Nachfassen in drei Werktagen/);
  });
  it('Privat ohne Einwilligung (b): ruhiger Hinweis mit Weg statt Vermutung (24.12.)', () => {
    expect(s).toMatch(/nicht an dich freigegeben \(Einwilligung „An die KI geben“\)/);
    expect(s).toMatch(/!o\.gesundheit && space === 'privat'/);
  });
  it('Karten nicht einzeln aufzählen, auch außerhalb von Vision Control (24.12.)', () => {
    expect(s).toMatch(/die Karten nicht einzeln aufzählen \(der Stapel zeigt sie\)/);
    expect(s).toMatch(/höchstens etwa 90 Wörter/);
  });
  it('keine Namen, Firmen oder Preise im Regelwerk', () => {
    const regel = s.slice(s.indexOf('function vertriebsRegeln'), s.indexOf('const VORLAGE_WERKZEUGE'));
    expect(regel).not.toMatch(/€|\b\d{3,}\b|GmbH|UG\b/);
  });
});

import { manniWerkzeugWahl as wahl22 } from '@/lib/manni/werkzeug-wahl';
describe('Werkzeuge je laufender Runde (22.12.)', () => {
  const alle = { has: () => true } as unknown as Set<string>;
  it('Angebots-Runde bringt die Follow-up-Regel, Termine nachbereiten die Auswertung', () => {
    expect(wahl22({ text: 'weiter', verfuegbar: alle, ablauf: true, ablaufArt: 'angebote-runde', modus: 'business' }).namen).toContain('followup_regel_vorbereiten');
    expect(wahl22({ text: 'weiter', verfuegbar: alle, ablauf: true, ablaufArt: 'termine-nachbereiten', modus: 'business' }).namen).toContain('gespraech_auswerten');
  });
  it('ohne laufenden Ablauf zieht die Art nichts', () => {
    expect(wahl22({ text: 'weiter', verfuegbar: alle, ablauf: false, ablaufArt: 'linkedin-runde', modus: 'business' }).namen).not.toContain('netzwerk_status');
  });
  it('Laufender Ablauf: Antwort kurz (24.12.)', () => {
    expect(readFileSync('app/api/kimmi/route.ts', 'utf8')).toMatch(/Antwort im Ablauf höchstens etwa 50 Wörter/);
  });
});
