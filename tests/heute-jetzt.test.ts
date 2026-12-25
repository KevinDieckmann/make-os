import { describe, expect, it } from 'vitest';
import { jetztZeile } from '@/lib/heute/jetzt';

const top3 = { art: 'festgelegt' as const, titel: ['A', 'B'], erledigt: 1, naechstes: 'B' };

describe('Heute: Jetzt · als Nächstes', () => {
  it('kommender Termin mit Abstand', () => {
    const z = jetztZeile({ termine: { anzahl: 1, erster: { uhr: '16:00', titel: 'Wochenrückblick', bis: '17:00' } }, top3 }, '15:25');
    expect(z.termin).toMatchObject({ titel: 'Wochenrückblick', text: 'in 35 Min.', laeuft: false });
    expect(z.naechstes).toBe('B');
  });
  it('Stunden und Minuten, ab drei Stunden die Uhrzeit', () => {
    expect(jetztZeile({ termine: { anzahl: 1, erster: { uhr: '11:20', titel: 'x' } }, top3 }, '10:00').termin?.text).toBe('in 1 Std. 20 Min.');
    expect(jetztZeile({ termine: { anzahl: 1, erster: { uhr: '16:00', titel: 'x' } }, top3 }, '09:00').termin?.text).toBe('um 16:00');
  });
  it('laufender Termin zeigt die Restzeit', () => {
    const z = jetztZeile({ termine: { anzahl: 1, erster: { uhr: '16:00', titel: 'x', bis: '17:00', laeuft: true } }, top3 }, '16:45');
    expect(z.termin).toMatchObject({ text: 'läuft noch 15 Min.', laeuft: true });
  });
  it('ganztags ohne Uhr: „heute“', () => {
    expect(jetztZeile({ termine: { anzahl: 1, erster: { uhr: '', titel: 'Feiertag' } }, top3 }, '10:00').termin?.text).toBe('heute');
  });
  it('nichts → leer; alte Antworten ohne naechstes', () => {
    expect(jetztZeile({ termine: { anzahl: 0 }, top3: { art: 'keine', titel: [], erledigt: 0 } }, '10:00')).toEqual({});
  });
});
