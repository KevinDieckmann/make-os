// Suche über ALLE früheren Gespräche (25.12.): ohne Zeitgrenze, nur eigene Manni-Threads des Bereichs, Antworten nie durchsucht, Marken nur über den Titel.
import { describe, expect, it } from 'vitest';
import { eigeneFragen, gespraecheSuchen, suchWoerter, type VorgangKopf } from '@/lib/manni/vorgaenge';

const alt = (tage: number) => new Date(Date.parse('2026-12-25T10:00:00Z') - tage * 864e5).toISOString();
const kopf = (id: string, x: Partial<VorgangKopf> = {}): VorgangKopf => ({ id, besitzer: 'anna', agent: { art: 'zoe' }, bereich: 'business', titel: `Titel ${id}`, letzte: { zeit: alt(1) }, zaehler: { nachrichten: 2 }, ...x });

describe('Manni: Suche über alle früheren Gespräche', () => {
  it('Suchwörter: klein, ab 3 Zeichen, ohne Doppel', () => {
    expect(suchWoerter('Angebot für die Messe, MESSE!')).toEqual(['angebot', 'für', 'die', 'messe']);
    expect(suchWoerter('a b')).toEqual([]);
  });
  it('findet ohne Zeitgrenze über Titel und eigene Fragen, beste zuerst', () => {
    const koepfe = [kopf('fd-aaaaaaaa1', { titel: 'Angebot Messe', letzte: { zeit: alt(200) } }), kopf('fd-aaaaaaaa2', { titel: 'Wochenplan' }), kopf('fd-aaaaaaaa3', { titel: 'Sonstiges' })];
    const fragen = new Map([['fd-aaaaaaaa3', ['Was kostet das Angebot?']], ['fd-aaaaaaaa2', ['nichts dazu']]]);
    const t = gespraecheSuchen(koepfe, fragen, { person: 'anna', bereich: 'business', suche: 'Angebot Messe' });
    expect(t.map(x => x.id)).toEqual(['fd-aaaaaaaa1', 'fd-aaaaaaaa3']);
    expect(t[1]).toMatchObject({ wo: 'frage', worum: 'Was kostet das Angebot?' });
  });
  it('nie andere Person, anderer Bereich, Head-Thread oder laufendes Gespräch', () => {
    const koepfe = [
      kopf('fd-bbbbbbbb1', { titel: 'Angebot', besitzer: 'ben' }),
      kopf('fd-bbbbbbbb2', { titel: 'Angebot', bereich: 'privat' }),
      kopf('fd-bbbbbbbb3', { titel: 'Angebot', agent: { art: 'head', headId: 'sales' } as unknown as VorgangKopf['agent'] }),
      kopf('fd-bbbbbbbb4', { titel: 'Angebot' }),
    ];
    expect(gespraecheSuchen(koepfe, new Map(), { person: 'anna', bereich: 'business', suche: 'angebot', ausser: 'fd-bbbbbbbb4' })).toEqual([]);
  });
  it('Thread mit Marke: Fragen werden nie durchsucht, Titel schon', () => {
    const koepfe = [kopf('fd-cccccccc1', { titel: 'Rechnung', fremdGelesen: true }), kopf('fd-cccccccc2', { titel: 'X', vertraulich: true })];
    const fragen = new Map([['fd-cccccccc2', ['Rechnung bitte']]]);
    const t = gespraecheSuchen(koepfe, fragen, { person: 'anna', bereich: 'business', suche: 'rechnung' });
    expect(t.map(x => [x.id, x.nurTitel])).toEqual([['fd-cccccccc1', 'fremd']]);
  });
  it('eigene Fragen: nie Antworten, nie fremd markierte, nie bei Marke', () => {
    const ns = [{ rolle: 'person', von: 'anna', text: 'meine Frage' }, { rolle: 'agent', von: 'zoe', text: 'Antwort mit Daten' }, { rolle: 'person', von: 'anna', text: 'zitiert', fremd: true }];
    expect(eigeneFragen({ besitzer: 'anna', nachrichten: ns })).toEqual(['meine Frage']);
    expect(eigeneFragen({ besitzer: 'anna', vertraulich: true, nachrichten: ns })).toEqual([]);
  });
});
