// ─── Vision Control: „öffne …“ ohne Modell (13.12., MANNI_PLAN.md › 14 A6/T1) ─────────────────────────────────────────
import { describe, expect, it } from 'vitest';
import { oeffnenBefehl } from '@/lib/manni/oeffnen';

const ids = (t: string, sicht: 'privat' | 'business' = 'business') => oeffnenBefehl(t, sicht)?.map(z => z.id) ?? null;

describe('„öffne …“ wird im Code erkannt — vorsichtig', () => {
  it('einfache Befehle öffnen sofort, mit Bereich der Sicht', () => {
    expect(ids('Öffne Kalender')).toEqual(['kalender']);
    expect(ids('zeig mir die Aufgaben')).toEqual(['aufgaben']);
    const z = oeffnenBefehl('öffne Kalender', 'business')!;
    expect(z[0].href).toContain('space=business');
  });
  it('mehrere Ziele mit „und“ — höchstens vier', () => {
    const r = ids('öffne Kalender und Aufgaben');
    expect(r).toEqual(['kalender', 'aufgaben']);
    expect(ids('öffne Kalender und Aufgaben und Inbox und Kalender und Aufgaben')).toBeNull();
  });
  it('kein Befehl, unbekannt oder mehrdeutig → Manni antwortet wie bisher', () => {
    expect(ids('Wie stehen wir?')).toBeNull();
    expect(ids('öffne den Quatsch')).toBeNull();
    expect(ids('zeig mir offene Rechnungen von letzter Woche')).toBeNull();
  });
  it('in Business nie eine Privat-Seite', () => {
    expect(ids('öffne Tageslauf', 'business')).toBeNull();
    expect(ids('öffne Tageslauf', 'privat')).toEqual(['tageslauf']);
  });
});

describe('prozesse_lage: Textform (rein)', () => {
  it('Fehler und Wartende zuerst, nur Titel, Kennung und Zahlen', async () => {
    const { prozesseText } = await import('@/lib/manni/prozesse-lage');
    const t = prozesseText(
      [{ id: 'pz-a', titel: 'Ruhig', status: 'aktiv', quelle: 'werkstatt' }, { id: 'pz-b', titel: 'Hakt', status: 'aktiv', quelle: 'werkstatt' }],
      { 'pz-a': { offen: 1, wartend: 0, fehler: 0, zurueckgehalten: 0, scharf: true }, 'pz-b': { offen: 2, wartend: 1, fehler: 1, zurueckgehalten: 0, scharf: false } },
      'gelaufen 3');
    expect(t.indexOf('Hakt')).toBeLessThan(t.indexOf('Ruhig'));
    expect(t).toContain('FEHLER 1');
    expect(t).toContain('nicht scharf');
    expect(t).toContain('Heute: gelaufen 3');
  });
});
