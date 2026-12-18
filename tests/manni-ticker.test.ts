// Wächter Vision Control › Live-Ticker (13.12., F5): nur Business, keine Mail/WhatsApp, keine internen Arten, nie Namen oder Inhalte,
// Links nur über WEG; die Route steht im Register und ist als Business-Route gesperrt für die Sicht Privat.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { tickerZeilen, tickerZiel } from '@/lib/manni/ticker';
import { WEG } from '@/lib/wege';
import { ROUTEN_BEREICH } from '@/lib/zugang/sicht-bereich';
import type { Ereignis } from '@/lib/ereignisse/typen';

let nr = 0;
const e = (x: Partial<Ereignis>): Ereignis => ({ nr: ++nr, id: `e-${nr}`, art: 'deal-stufe', quelle: 'crm', bezug: {}, bereich: 'business', am: new Date(Date.UTC(2026, 11, 13, 9, nr)).toISOString(), ...x } as Ereignis);

describe('Live-Ticker', () => {
  it('zeigt nur Business, ohne Mail/WhatsApp/Internes/Automatisches, jüngste zuerst', () => {
    const z = tickerZeilen([
      e({ art: 'zahlungseingang', bezug: { rechnungId: 're-1' } }),
      e({ art: 'deal-stufe', stufe: 'angebot', bezug: { dealId: 'ch-1' } }),
      e({ art: 'zahlungseingang', bereich: 'privat' }),
      e({ art: 'neue-mail', person: 'p1' }),
      e({ art: 'neue-whatsapp' }),
      e({ art: 'aufgabe-zoe' }),
      e({ art: 'antwort-gesendet', automatisch: true }),
      e({ art: 'rechnung-ueberfaellig', stufe: '2', bezug: { rechnungId: 're-2' } }),
    ]);
    expect(z.map(x => x.text)).toEqual(['Rechnung überfällig · Mahnstufe 2', 'Deal in neuer Stufe · Angebot', 'Zahlungseingang']);
    expect(z.map(x => x.ton)).toEqual(['achtung', 'info', 'gut']);
    expect(z[0].href).toBe(WEG.rechnung('re-2'));
    expect(z[1].href).toBe(WEG.deal('ch-1'));
  });

  it('trägt keine Felder außer Art, Stufe, Zeit, Link', () => {
    const [z] = tickerZeilen([e({ art: 'lead-sql', bezug: { kontaktId: 'c-1', firmaId: 'f-1' } })]);
    expect(Object.keys(z).sort()).toEqual(['am', 'href', 'id', 'text', 'ton']);
    expect(z.href).toBe(WEG.firma('f-1'));
  });

  it('nimmt den genauesten Bezug und hat ohne Bezug keinen Link', () => {
    expect(tickerZiel({ bezug: { mandatId: 'm-1', firmaId: 'f-1' } })).toBe(WEG.mandat('m-1'));
    expect(tickerZiel({ bezug: {} })).toBeUndefined();
  });

  it('höchstens 20 Zeilen', () => {
    expect(tickerZeilen(Array.from({ length: 40 }, () => e({ art: 'neuer-lead' }))).length).toBe(20);
  });

  // 18.12. (zwei Modi): die Route steht nicht mehr in ROUTEN_BEREICH — sie filtert mit `?space=` selbst, GENAU der Bereich des Modus.
  it('Route: im Register, filtert je Modus selbst, Sichtregel der Ereignisstelle', () => {
    expect(ROUTEN_BEREICH['manni/ticker']).toBeUndefined();
    expect(readFileSync('lib/zugang/routen-register.ts', 'utf8')).toContain("'manni/ticker': r('GET', 'haushalt'");
    const route = readFileSync('app/api/manni/ticker/route.ts', 'utf8');
    expect(route).toContain('imHaushaltDesInhabers');
    expect(route).toContain('ereignisseFuer');
    expect(route).toContain('modusDerAnfrage(req, zugang.person)');
    expect(route).toContain('tickerZeilen(ereignisseFuer(bestand.eintraege, b, { seit, bereich: m.modus }), 20, m.modus)');
  });
});

describe('Lagebild in einer Runde', () => {
  it('„Was ist los in der Firma?“ holt Finanzen, Aufgaben, Angebote, Mandate und Vertrieb zugleich', async () => {
    const { manniWerkzeugWahl } = await import('@/lib/manni/werkzeug-wahl');
    const alle = ['business_index', 'aufgaben_lage', 'angebote_lage', 'mandate_lage', 'sales_lage', 'pipeline', 'heads_lage', 'crm_lage', 'suche_wissen', 'ansicht_zeigen', 'aktion_vorbereiten'];
    const { namen, bereiche } = manniWerkzeugWahl({ text: 'Was ist los in der Firma?', verfuegbar: new Set(alle) });
    expect(bereiche[0]).toBe('lagebild');
    for (const w of ['business_index', 'aufgaben_lage', 'angebote_lage', 'mandate_lage', 'sales_lage', 'ansicht_zeigen']) expect(namen).toContain(w);
  });
});
