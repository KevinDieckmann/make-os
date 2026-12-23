import { describe, it, expect } from 'vitest';
import { tagesbilanzText, buchungslinkZeilen } from '@/lib/manni/brain-auftraege';
import { manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';

describe('Werkzeug tagesbilanz_lesen (23.12.)', () => {
  it('Text: Satz, Blöcke mit Zahl und Weg, „mindestens“ bleibt sichtbar, leere Blöcke fallen weg', () => {
    const t = tagesbilanzText({
      satz: 'Guter Tag.',
      bloecke: [
        { art: 'erledigt', zeilen: [{ anzahl: 3, wort: 'Aufgaben erledigt', href: '/os/aufgaben' }, { anzahl: 2, wort: 'Power Hours', href: '/os/manni', mindestens: true, zahlen: [{ wort: 'Anrufe', anzahl: 9 }] }] },
        { art: 'offen', zeilen: [] },
        { art: 'morgen', zeilen: [{ anzahl: 1, wort: 'Angebot nachfassen', href: '/os/aufgaben?k=a', zeit: '09:00' }], weitere: 4 },
      ],
    });
    expect(t).toContain('Guter Tag.');
    expect(t).toContain('- 3 Aufgaben erledigt → /os/aufgaben');
    expect(t).toContain('mindestens 2 Power Hours (9 Anrufe)');
    expect(t).not.toContain('Noch offen');
    expect(t).toContain('- 09:00 Angebot nachfassen');
    expect(t).toContain('und 4 weitere');
  });
  it('Wahl: typische Sätze bekommen das Werkzeug angeboten', () => {
    const verfuegbar = new Set(['tagesbilanz_lesen', 'liste_aufgaben', 'lernsatz_merken', 'manni_woche']);
    for (const text of ['Wie war mein Tag?', 'Was habe ich heute geschafft?', 'Was ist heute noch offen?', 'Tagesabschluss bitte']) {
      expect(manniWerkzeugWahl({ text, frueher: [], bezug: null, verfuegbar, ablauf: false }).namen, text).toContain('tagesbilanz_lesen');
    }
  });
  it('Buchungslinks: nur eigene und aktive Seiten, nur Titel/Dauer/Link', () => {
    const z = buchungslinkZeilen([
      { slug: 'erst-abc', titel: 'Erstgespräch', dauerMin: 30, person: 'a', aktiv: true },
      { slug: 'alt-def', titel: 'Alt', dauerMin: 15, person: 'a', aktiv: false },
      { slug: 'fremd-ghi', titel: 'Fremd', dauerMin: 30, person: 'b', aktiv: true },
    ], 'a', 'https://beispiel.test');
    expect(z).toEqual(['- Erstgespräch (30 Min.): https://beispiel.test/buchen/erst-abc']);
    expect(buchungslinkZeilen([{ slug: 'x', titel: 'X', dauerMin: 30, person: 'a', aktiv: true }], 'a', null)).toBeNull();
    const bereich = buchungslinkZeilen([
      { slug: 'b', titel: 'Firma', dauerMin: 30, person: 'a', aktiv: true, zielKalender: 'Arbeit' },
      { slug: 'p', titel: 'Privat', dauerMin: 30, person: 'a', aktiv: true, zielKalender: 'Zuhause' },
    ], 'a', 'https://beispiel.test', 'business', k => (k === 'Arbeit' ? 'business' : 'privat'));
    expect(bereich).toEqual(['- Firma (30 Min.): https://beispiel.test/buchen/b']);
    const verfuegbar = new Set(['buchungslinks_lesen', 'mail_neu_vorbereiten']);
    expect(manniWerkzeugWahl({ text: 'Schreib ihm eine Mail mit meinem Buchungslink', frueher: [], bezug: null, verfuegbar, ablauf: false }).namen).toContain('buchungslinks_lesen');
  });
});
