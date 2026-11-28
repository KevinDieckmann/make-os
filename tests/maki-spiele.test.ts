import { describe, it, expect } from 'vitest';
import {
  LEER, spielAnwenden, spieleFuerPerson, kennenErgebnis, kennenQuote, SpielFehler, wocheVon,
  kennenVorschlagPruefen, radIdeenPruefen, spieleOhnePerson, spieleVonPerson, KENNEN_VORRAT, MUTPROBEN_VORRAT, RAD_VORRAT, ausVorrat,
  type MakiSpiele,
} from '../lib/familie/spiele';

const P = ['a', 'b'];
const T = '2026-11-28T10:00:00.000Z';
const neu = (s: MakiSpiele, id = 'kr-runde-0001') =>
  spielAnwenden(s, { art: 'kennen-neu', id, frage: 'Lieblingsfarbe?', optionen: ['Rot', 'Blau', 'Grün', 'Gelb'], quelle: 'vorrat' }, 'a', P, T);

describe('Maki-Spiele: Wie gut kennst du mich?', () => {
  it('Sicht X bekommt die Wahl von Y erst nach dem eigenen Eintrag', () => {
    let s = neu(LEER);
    s = spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 1, tipp: 2 }, 'a', P, T);
    const sichtB = spieleFuerPerson(s, 'b');
    expect(sichtB.kennen[0].eintraege[0]).toEqual({ person: 'a', am: T, verborgen: true });
    expect(JSON.stringify(sichtB)).not.toContain('"selbst"');
    s = spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 2, tipp: 1 }, 'b', P, T);
    expect(spieleFuerPerson(s, 'b').kennen[0].eintraege).toHaveLength(2);
    expect(spieleFuerPerson(s, 'b').kennen[0].eintraege.every(e => !('verborgen' in e))).toBe(true);
    const erg = kennenErgebnis(s.kennen[0], P);
    expect(erg.fertig).toBe(true);
    expect(erg.treffer).toEqual([{ person: 'a', ueber: 'b', richtig: true }, { person: 'b', ueber: 'a', richtig: true }]);
    expect(kennenQuote(s.kennen, P)).toEqual({ richtig: 2, gesamt: 2, runden: 1 });
  });
  it('einmal je Person, gültige Indizes, höchstens drei offene', () => {
    let s = neu(LEER);
    s = spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 0, tipp: 0 }, 'a', P, T);
    expect(() => spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 0, tipp: 0 }, 'a', P, T)).toThrow(SpielFehler);
    expect(() => spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 4, tipp: 0 }, 'b', P, T)).toThrow(/Antwort/);
    s = neu(neu(s, 'kr-runde-0002'), 'kr-runde-0003');
    try { neu(s, 'kr-runde-0004'); throw new Error('nicht abgelehnt'); } catch (e) { expect((e as SpielFehler).status).toBe(409); }
    expect(neu(s, 'kr-runde-0001')).toBe(s); // gleiche Kennung = schon da
  });
  it('Vorschlag braucht vier verschiedene Antworten', () => {
    expect(kennenVorschlagPruefen({ frage: 'x?', optionen: ['a', 'b', 'c'] })).toBeNull();
    expect(kennenVorschlagPruefen({ frage: 'x?', optionen: ['a', 'A', 'c', 'd'] })).toBeNull();
    expect(KENNEN_VORRAT.every(v => kennenVorschlagPruefen(v))).toBe(true);
  });
});

describe('Maki-Spiele: Mutprobe und Rad', () => {
  it('Woche, abhaken je Person, ersetzen nur vor dem ersten Haken', () => {
    expect(wocheVon('2026-11-28')).toBe('2026-W48');
    expect(wocheVon('2027-01-01')).toBe('2026-W53');
    let s = spielAnwenden(LEER, { art: 'mutprobe-neu', woche: '2026-W48', text: MUTPROBEN_VORRAT[0], quelle: 'vorrat' }, 'a', P, T);
    s = spielAnwenden(s, { art: 'mutprobe-neu', woche: '2026-W48', text: MUTPROBEN_VORRAT[1], quelle: 'vorrat' }, 'b', P, T);
    expect(s.mutproben).toHaveLength(1);
    s = spielAnwenden(s, { art: 'mutprobe-erledigt', woche: '2026-W48', erledigt: true }, 'b', P, T);
    expect(s.mutproben[0].erledigt.map(e => e.person)).toEqual(['b']);
    expect(() => spielAnwenden(s, { art: 'mutprobe-neu', woche: '2026-W48', text: 'neu', quelle: 'maki' }, 'a', P, T)).toThrow(/bleibt/);
    s = spielAnwenden(s, { art: 'mutprobe-erledigt', woche: '2026-W48', erledigt: false }, 'b', P, T);
    expect(s.mutproben[0].erledigt).toEqual([]);
  });
  it('Rad: drei bis acht Ideen, der Zufall wählt', () => {
    expect(radIdeenPruefen([{ titel: 'x' }])).toBeNull();
    const ideen = RAD_VORRAT.map((i, n) => ({ id: `ri-test-${n}`, ...i }));
    let s = spielAnwenden(LEER, { art: 'rad-neu', ideen, quelle: 'vorrat' }, 'a', P, T);
    expect(() => spielAnwenden(LEER, { art: 'rad-drehen', zufall: 0.5 }, 'a', P, T)).toThrow(SpielFehler);
    s = spielAnwenden(s, { art: 'rad-drehen', zufall: 0.99 }, 'b', P, T);
    expect(s.rad?.gedreht?.ideeId).toBe(`ri-test-${ideen.length - 1}`);
    expect(ausVorrat(['x', 'y'], v => v, ['x'], 0)).toBe('y');
  });
});

describe('Maki-Spiele: Konto löschen und Export', () => {
  it('Einträge der Person weg, „von“ getilgt', () => {
    let s = neu(LEER);
    s = spielAnwenden(s, { art: 'kennen-spielen', id: 'kr-runde-0001', selbst: 0, tipp: 1 }, 'a', P, T);
    s = spielAnwenden(s, { art: 'mutprobe-neu', woche: '2026-W48', text: 'Eine Probe', quelle: 'vorrat' }, 'a', P, T);
    s = spielAnwenden(s, { art: 'mutprobe-erledigt', woche: '2026-W48', erledigt: true }, 'a', P, T);
    expect(spieleVonPerson(s, 'a').kennen[0].eigene).toBe('Rot');
    const { spiele, anzahl } = spieleOhnePerson(s, 'a');
    expect(anzahl).toBe(4);
    expect(JSON.stringify(spiele)).not.toContain('"a"');
  });
});
