// ─── Wächter: freier Zeitraum bei Mail-Fragen (22.12., MANNI_5X_PLAN A1; lib/manni/mail-zeitraum.ts, `mails_suchen` › seit) ───────────────
// „seit Montag / letzte Woche / gestern / diese Woche“ → Berliner Tage { von, bis } — rein, mit festen Daten; nie UTC-Tag über toISOString().slice.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { zeitraumAusText, zeitraumAusSuche } from '@/lib/manni/mail-zeitraum';
import { mailsFiltern, INBOX_WERKZEUG_DEFS } from '@/lib/manni/inbox-werkzeuge';
import type { Gespraech } from '@/lib/inbox/strom';

const DI = '2026-12-22'; // Dienstag
const tage = (t: string, heute = DI) => { const z = zeitraumAusText(t, heute); return z ? [z.von, z.bis] : null; };

describe('zeitraumAusText', () => {
  it('Wochentage, Woche, Monat, gestern', () => {
    expect(tage('Welche Mails kamen seit Montag?')).toEqual(['2026-12-21', DI]);
    expect(tage('seit Montag', '2026-12-21')).toEqual(['2026-12-21', '2026-12-21']);
    expect(tage('seit Mittwoch')).toEqual(['2026-12-16', DI]);
    expect(tage('was kam am Freitag')).toEqual(['2026-12-18', '2026-12-18']);
    expect(tage('Mails von letzter Woche')).toEqual(['2026-12-14', '2026-12-20']);
    expect(tage('letzte Woche')).toEqual(['2026-12-14', '2026-12-20']);
    expect(tage('vorige Woche')).toEqual(['2026-12-14', '2026-12-20']);
    expect(tage('diese Woche')).toEqual(['2026-12-21', DI]);
    expect(tage('gestern')).toEqual(['2026-12-21', '2026-12-21']);
    expect(tage('seit gestern')).toEqual(['2026-12-21', DI]);
    expect(tage('vorgestern')).toEqual(['2026-12-20', '2026-12-20']);
    expect(tage('heute')).toEqual([DI, DI]);
    expect(tage('letzten Monat')).toEqual(['2026-11-01', '2026-11-30']);
    expect(tage('diesen Monat')).toEqual(['2026-12-01', DI]);
    expect(tage('letzten Monat', '2027-03-10')).toEqual(['2027-02-01', '2027-02-28']);
  });
  it('Zahlen und Daten', () => {
    expect(tage('in den letzten 10 Tagen')).toEqual(['2026-12-12', DI]);
    expect(tage('seit drei Tagen')).toEqual(['2026-12-19', DI]);
    expect(tage('letzte 2 Wochen')).toEqual(['2026-12-08', DI]);
    expect(tage('seit 15.12.')).toEqual(['2026-12-15', DI]);
    expect(tage('seit dem 1.12.2026')).toEqual(['2026-12-01', DI]);
    expect(tage('ab 2026-12-10')).toEqual(['2026-12-10', DI]);
    // Jahreswechsel: „seit 20.12.“ am 05.01. meint den Dezember davor.
    expect(tage('seit 20.12.', '2027-01-05')).toEqual(['2026-12-20', '2027-01-05']);
    // Montag der Vorwoche über den Jahreswechsel
    expect(tage('letzte Woche', '2027-01-05')).toEqual(['2026-12-28', '2027-01-03']);
  });
  it('Unsinn und Zukunft → null (nie raten)', () => {
    expect(tage('Rechnung Müller')).toBeNull();
    expect(tage('seit 31.02.')).toBeNull();
    expect(tage('seit 2027-01-10')).toBeNull();
    expect(tage('seit 999 Tagen')).toBeNull();
    expect(zeitraumAusText('seit Montag', 'kein-tag')).toBeNull();
  });
  it('aus dem Suchtext herausgelöst', () => {
    expect(zeitraumAusSuche('Rechnung seit Montag', DI)).toMatchObject({ suche: 'Rechnung', tage: { von: '2026-12-21', bis: DI } });
    expect(zeitraumAusSuche('Welche Mails kamen letzte Woche', DI)).toMatchObject({ suche: '', tage: { von: '2026-12-14' } });
    expect(zeitraumAusSuche('Angebot Beispiel', DI)).toEqual({ suche: 'Angebot Beispiel', tage: null });
  });
});

describe('mails_suchen nimmt den freien Zeitraum', () => {
  const g = (id: string, am: string): Gespraech => ({ id, am, betreff: 'x', ausschnitt: '', gegenueber: { email: 'a@b.example' }, vonUns: false, fach: 'arbeit', anzahl: 1, ungelesen: false, inArbeit: true } as unknown as Gespraech);
  it('von/bis filtert nach dem Berliner Tag der jüngsten Nachricht', () => {
    // 2026-12-20T23:30Z = 21.12. 00:30 Berlin → zählt zum Montag
    const liste = [g('a', '2026-12-20T23:30:00Z'), g('b', '2026-12-20T12:00:00Z'), g('c', '2026-12-22T08:00:00Z'), g('d', '2026-12-13T10:00:00Z')];
    expect(mailsFiltern(liste, { von: '2026-12-21', bis: DI }, DI).treffer.map(x => x.id).sort()).toEqual(['a', 'c']);
    expect(mailsFiltern(liste, { von: '2026-12-14', bis: '2026-12-20' }, DI).treffer.map(x => x.id)).toEqual(['b']);
  });
  it('Schema trägt `seit`, die Quelle rechnet den Tag über localDay', () => {
    const def = INBOX_WERKZEUG_DEFS.find(d => d.name === 'mails_suchen')!;
    expect((def.input_schema as { properties: Record<string, unknown> }).properties.seit).toBeTruthy();
    const quelle = readFileSync('lib/manni/mail-zeitraum.ts', 'utf8').split('\n').filter(z => !/^\s*(\/\/|\*|\/\*)/.test(z)).join('\n');
    expect(quelle).not.toMatch(/toISOString\(\)\.slice/);
    expect(quelle).not.toMatch(/new Date\(\)/);
  });
});
