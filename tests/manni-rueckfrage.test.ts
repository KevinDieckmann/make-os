import { describe, expect, it } from 'vitest';
import { rueckfrageAus, RUECKFRAGE, RUECKFRAGE_WERKZEUGE } from '@/lib/manni/rueckfrage';
import { MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';

describe('Manni: Rückfrage mit Knöpfen', () => {
  it('2–4 verschiedene Antworten, sonst nichts', () => {
    expect(rueckfrageAus({ frage: 'Welcher Monat?', optionen: ['November', 'Dezember'] })).toEqual({ frage: 'Welcher Monat?', optionen: ['November', 'Dezember'] });
    expect(rueckfrageAus({ frage: 'X?', optionen: ['a'] })).toBeNull();
    expect(rueckfrageAus({ frage: 'X?', optionen: ['a', 'a'] })).toBeNull();
    expect(rueckfrageAus({ frage: '', optionen: ['a', 'b'] })).toBeNull();
    expect(rueckfrageAus({ frage: 'X?', optionen: ['a', 'b', 'c', 'd', 'e'] })).toBeNull();
    expect(rueckfrageAus('quatsch')).toBeNull();
  });
  it('Werkzeug liefert die Knöpfe als Daten, ohne Wirkung', async () => {
    const r = await RUECKFRAGE_WERKZEUGE[RUECKFRAGE].lauf({ frage: 'Welche Anna?', optionen: ['Anna aus Köln', 'Anna aus Bonn'] }) as { ok: boolean; daten?: { rueckfrage?: unknown } };
    expect(r.ok).toBe(true);
    expect(r.daten?.rueckfrage).toEqual({ frage: 'Welche Anna?', optionen: ['Anna aus Köln', 'Anna aus Bonn'] });
    expect(((await RUECKFRAGE_WERKZEUGE[RUECKFRAGE].lauf({ frage: 'x' })) as { ok: boolean }).ok).toBe(false);
  });
  it('ist als Oberflächen-Werkzeug immer dabei (zählt nicht in die 20)', () => {
    expect(MANNI_BUEHNE).toContain(RUECKFRAGE);
  });
});
