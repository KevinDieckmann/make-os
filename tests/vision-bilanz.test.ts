// Bilanz-Bild der Schritt-Leiste (Prüf-Schleife 19.12.): rein, ohne Kennungen/Namen, rechnet nicht neu.
import { describe, expect, it } from 'vitest';
import { bilanzBild } from '@/lib/manni/huelle';

describe('bilanzBild', () => {
  it('Power Hour: Ziel gegen Zahlen, „für morgen“ als Summe, keine Kennungen im Bild', () => {
    const b = bilanzBild({ art: 'power-hour', daten: { bilanz: { karten: 6, versuche: 5, gespraeche: 3, termine: 1, rueckrufe: 1, absagen: 1, ohneErgebnis: 1,
      ziel: { gespraeche: 4, termine: 1 }, gespraecheErreicht: false, termineErreicht: true, morgen: { nochmal: ['c-a'], offen: ['c-b'], rueckrufe: ['c-c'] } } } });
    expect(b).toMatchObject({ zielErreicht: false, satz: 'Ziel nicht erreicht', morgen: 3 });
    expect(b!.zahlen[0]).toEqual({ wort: 'Gespräche', wert: '3 / 4' });
    expect(JSON.stringify(b)).not.toMatch(/c-[abc]/);
  });
  it('Follow-up, Pipeline, Qualifizierung haben ihren eigenen Satz', () => {
    expect(bilanzBild({ art: 'followup-runde', daten: { bilanz: { followups: 5, erledigt: 4, verschoben: 1, offen: 0, entwuerfe: 2, morgen: { zuerst: [], nochUeberfaellig: 2 } } } })?.satz).toBe('4 von 5 erledigt');
    expect(bilanzBild({ art: 'pipeline-review', daten: { bilanz: { deals: 3, naechster: 2, stufe: 1, geparkt: 0, verloren: 0, gewonnen: 0, offen: 0, morgen: { ohneSchritt: [], ueberfaellig: [], offen: [] } } } })?.zielErreicht).toBe(true);
    expect(bilanzBild({ art: 'qualifizierung-runde', daten: { bilanz: { leads: 4, qualifiziert: 2, beantwortet: 1, uebernommen: 0, geparkt: 1, raus: 0, offen: 0, morgen: { sql: ['l-1'], offen: [] } } } })?.morgen).toBe(1);
  });
  it('ohne Bilanz kein Bild', () => {
    expect(bilanzBild({ art: 'power-hour', daten: {} })).toBeNull();
  });
});
