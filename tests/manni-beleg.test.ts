import { describe, expect, it } from 'vitest';
import { belegHinweis, belegPruefen, zahlenAus } from '@/lib/manni/beleg';
import { ANTWORT_GRUENDE, istAntwortGrund } from '@/lib/manni/antwort-gruende';

describe('Belegpflicht für Zahlen', () => {
  it('liest deutsche Zahlen mit Einheit', () => {
    expect(zahlenAus('Offen sind 1.500,50 € und 12 %.').map(z => [z.wert, z.art])).toEqual([[1500.5, 'geld'], [12, 'prozent']]);
    expect(zahlenAus('Umsatz 12 Tsd. Euro')[0].wert).toBe(12000);
  });
  it('lässt Datum, Uhrzeit, Jahr und kleine Mengen aus', () => {
    expect(zahlenAus('Am 03.12.2026 um 14:30 gibt es 3 Punkte, Plan 2027.')).toEqual([]);
  });
  it('belegt ist, was im Werkzeug-Ergebnis steht (auch gerundet)', () => {
    const r = belegPruefen('Offen sind 4.200 € bei 37 % Quote.', ['offen: 4200.4 EUR, quote 37 %']);
    expect(r).toEqual({ geprueft: 2, ohneBeleg: [] });
  });
  it('meldet Zahlen, die nirgends stehen', () => {
    const r = belegPruefen('Der MRR liegt bei 9.900 € und wächst um 15 %.', ['mrr: 8700 EUR']);
    expect(r.ohneBeleg).toEqual(['9.900 €', '15 %']);
    expect(belegHinweis(r.ohneBeleg)).toContain('2 Zahlen');
  });
  it('die Frage selbst ist eine Quelle', () => {
    expect(belegPruefen('Ja, 5.000 € sind notiert.', ['Merke: Budget 5000 Euro']).ohneBeleg).toEqual([]);
  });
  it('ohne Werkzeug ist jede Zahl ohne Beleg; ohne Zahlen kein Hinweis', () => {
    expect(belegPruefen('Das sind 2.500 €.', []).ohneBeleg).toEqual(['2.500 €']);
    expect(belegHinweis(belegPruefen('Alles ruhig.', []).ohneBeleg)).toBeNull();
  });
  it('Gründe: feste Kennungen', () => {
    expect(ANTWORT_GRUENDE.every(g => g.id.startsWith('a-'))).toBe(true);
    expect(istAntwortGrund('a-beleg')).toBe(true);
    expect(istAntwortGrund('frei erfunden')).toBe(false);
  });
});

describe('Merksatz korrigieren', () => {
  it('ersetzt den Satz im selben Bestand, der alte ist nur noch Nachweis', async () => {
    const os = await import('node:os'); const fs = await import('node:fs'); const path = await import('node:path');
    const ordner = fs.mkdtempSync(path.join(os.tmpdir(), 'manni-korr-'));
    process.env.MAKE_OS_DATEN_DIR = ordner;
    const g = await import('@/lib/manni/gedaechtnis');
    const { fakt } = await g.merke({ art: 'vorliebe', thema: 'Berichte', satz: 'Berichte immer montags.', raum: 'gemeinsam', bereich: 'business' });
    const neu = await g.korrigiere(fakt.id, 'Berichte immer freitags.');
    expect(neu?.satz).toBe('Berichte immer freitags.');
    expect(neu?.bereich).toBe('business');
    const alle = await g.lies({ anzahl: 50 });
    expect(alle.map(f => f.satz)).toEqual(['Berichte immer freitags.']);
    expect(await g.korrigiere(fakt.id, 'nochmal')).toBeNull();
    expect(await g.korrigiere(neu!.id, 'x'.repeat(g.SATZ_MAX + 1))).toBeNull();
    fs.rmSync(ordner, { recursive: true, force: true });
  });
});

describe('Beleg aus früheren Antworten (20.12.)', () => {
  it('„Gleicher Stand wie eben“: Zahlen einer früheren belegten Antwort gelten als belegt', async () => {
    const { belegPruefen, fruehereBelege } = await import('@/lib/manni/beleg');
    const frueher = fruehereBelege([{ rolle: 'person', text: 'Wie stehen wir?' }, { rolle: 'agent', von: 'zoe', text: 'Kasse 48.000 €, Pipeline 81.120 € offen.' }]);
    expect(belegPruefen('Gleicher Stand: Kasse 48.000 €, Pipeline 81.120 €.', ['Und jetzt?', ...frueher]).ohneBeleg).toEqual([]);
  });
  it('eine damals unbelegte Zahl wird durch Wiederholen nicht belegt', async () => {
    const { belegPruefen, fruehereBelege } = await import('@/lib/manni/beleg');
    const frueher = fruehereBelege([{ rolle: 'agent', text: 'Umsatz 12.345 € und Kasse 48.000 €.', ohneBeleg: ['12.345 €'] }]);
    expect(belegPruefen('Umsatz 12.345 €, Kasse 48.000 €.', frueher).ohneBeleg).toEqual(['12.345 €']);
  });
});

describe('Einheiten nur als ganzes Wort (20.12.)', () => {
  it('„6 Karten“ ist keine Zahl „6 K“ (= 6.000), „5 Euro“ bleibt Geld', () => {
    expect(zahlenAus('6 Karten warten, 3 Kontakte')).toEqual([]);
    expect(zahlenAus('Es sind 12 k offen').map(z => z.wert)).toEqual([12000]);
    expect(zahlenAus('Preis 5 Euro').map(z => z.art)).toEqual(['geld']);
  });
});
