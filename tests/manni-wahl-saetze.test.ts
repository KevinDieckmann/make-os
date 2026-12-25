// Was Manni wirklich kann (19.12., Prüfung „Was kann Manni“): echte Sätze → die Werkzeug-Wahl bietet das nötige Werkzeug an. Vorher endeten diese
// Sätze ohne passendes Werkzeug (nur der Kern) — der Wächter hält fest, dass sie es jetzt bekommen und die Modi getrennt bleiben.
import { describe, it, expect } from 'vitest';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_GRENZE } from '@/lib/manni/werkzeug-wahl';

const ALLE = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit', 'ansicht_zeigen', 'aktion_vorbereiten']));
const wahl = (text: string, modus: 'business' | 'privat') => manniWerkzeugWahl({ text, verfuegbar: ALLE, modus });

const FAELLE: [string, 'business' | 'privat', string][] = [
  ['Wer schuldet uns Geld?', 'business', 'rechnungen_lage'],
  ['Welche Produkte haben wir?', 'business', 'stammdaten_lage'],
  ['Wie stehen unsere Jahresziele?', 'business', 'planung_lage'],
  ['Wie stehen unsere Jahresziele?', 'privat', 'planung_lage'],
  ['Lege einen Fokusblock morgen 9 bis 11 an', 'business', 'plan_block'],
  ['Leg mir einen Sportblock an', 'privat', 'plan_block'],
  ['Hake die Meditation ab', 'privat', 'aufgaben_lage'],
  ['Wie viel Geld haben wir diesen Monat noch?', 'privat', 'haushalt_stand'],
  ['Trag die Rechnung vom Zahnarzt über 120 € ein', 'privat', 'haushalt_rechnung_erfassen'],
  ['Was kostet uns das Abo?', 'privat', 'haushalt_stand'],
  ['Wie war meine Woche?', 'privat', 'routinen_lage'],
  ['Mach den Monatsabschluss', 'business', 'ablauf_starten'],
  ['Bereite das Event morgen vor', 'business', 'ablauf_starten'],
  ['Lass uns die Mahnungen machen', 'business', 'ablauf_starten'],
  ['Was hat das Meeting mit der Beispiel GmbH ergeben?', 'business', 'run_agent'],
  ['Schau, was auf WhatsApp liegt', 'business', 'inbox_lage'],
  ['Hm.', 'business', 'was_haengt'],
  ['Hm.', 'privat', 'heute_lage'],
];

describe('Werkzeug-Wahl: echte Sätze bekommen ihr Werkzeug', () => {
  for (const [satz, modus, werkzeug] of FAELLE) {
    it(`${modus}: „${satz}“ → ${werkzeug}`, () => {
      const w = wahl(satz, modus);
      expect(w.namen).toContain(werkzeug);
      expect(w.namen.filter(n => n !== 'ansicht_zeigen' && n !== 'aktion_vorbereiten' && n !== 'bereich_anfordern' && n !== 'rueckfrage_stellen').length).toBeLessThanOrEqual(MANNI_GRENZE);
    });
  }
  it('Modi bleiben getrennt: Privat bekommt nie Firmen-Finanzen oder Vertrieb, Business nie Haushalt', () => {
    for (const [satz] of FAELLE) {
      const p = wahl(satz, 'privat').namen, b = wahl(satz, 'business').namen;
      for (const n of ['rechnungen_lage', 'finanzen_lage', 'crm_lage', 'sales_lage', 'pipeline', 'stammdaten_lage']) expect(p).not.toContain(n);
      for (const n of ['haushalt_stand', 'haushalt_rechnung_erfassen', 'familie_lage', 'gesundheits_index']) expect(b).not.toContain(n);
    }
  });
  it('ohne Modus (Chat außerhalb von Vision Control): kein Privat-Lagebild', () => {
    expect(manniWerkzeugWahl({ text: 'Was ist los?', verfuegbar: ALLE }).bereiche).not.toContain('lagebild-privat');
  });
});

describe('Aktion vorbereiten im Modus Privat', () => {
  it('nennt einen klaren Satz statt einer Business-Karte', async () => {
    const { AKTION_NUR_BUSINESS } = await import('@/lib/manni/aktion-werkzeug');
    expect(AKTION_NUR_BUSINESS).toMatch(/Business/);
  });
});
