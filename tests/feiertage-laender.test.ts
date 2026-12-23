// Feiertage je Bundesland (23.12.): Land der Instanz über MAKE_OS_BUNDESLAND, ohne Einstellung NRW (bit-gleich wie vorher).
import { describe, it, expect, afterEach, vi } from 'vitest';
import { feiertageFuer, feiertageNRW, istFeiertag, istWerktag, landDerInstanz, landKurzname, bundeslandAus, BUNDESLAENDER, type Bundesland } from '@/lib/aufgaben/feiertage';
import { feiertagsHinweis } from '@/lib/zeit/kalender-kern';
import { datumErklaerung } from '@/lib/prozesse/datum-start';
import { wiederholungText } from '@/lib/aufgaben/wiederholung';

const ALT = process.env.MAKE_OS_BUNDESLAND;
afterEach(() => { if (ALT === undefined) delete process.env.MAKE_OS_BUNDESLAND; else process.env.MAKE_OS_BUNDESLAND = ALT; });

const frei = (land: Bundesland, tag: string) => istFeiertag(tag, land);

describe('Feiertage je Bundesland', () => {
  it('ohne Einstellung = NRW, genau die bisherige Liste', () => {
    delete process.env.MAKE_OS_BUNDESLAND;
    expect(landDerInstanz()).toBe('NW');
    expect(feiertageNRW(2026).map(f => f.name)).toEqual(['Neujahr', 'Karfreitag', 'Ostermontag', 'Tag der Arbeit', 'Christi Himmelfahrt', 'Pfingstmontag', 'Fronleichnam', 'Tag der Deutschen Einheit', 'Allerheiligen', '1. Weihnachtstag', '2. Weihnachtstag']);
    expect(istFeiertag('2026-06-04')).toBe(true); // Fronleichnam
    expect(istFeiertag('2026-10-31')).toBe(false); // Reformationstag
    expect(feiertagsHinweis('2026-06-04')).toBe('Feiertag in NRW: Fronleichnam');
    expect(landKurzname()).toBe('NRW');
  });

  it('BB: Reformationstag frei, Fronleichnam nicht; NW umgekehrt', () => {
    expect(frei('BB', '2026-10-30')).toBe(false);
    expect(frei('BB', '2025-10-31')).toBe(true);
    expect(frei('BB', '2026-06-04')).toBe(false);
    expect(frei('NW', '2025-10-31')).toBe(false);
    expect(frei('NW', '2026-06-04')).toBe(true);
  });

  it('mit MAKE_OS_BUNDESLAND=BB rechnen die alten Aufrufe („NRW“) mit Brandenburg', () => {
    process.env.MAKE_OS_BUNDESLAND = 'BB';
    expect(landDerInstanz()).toBe('BB');
    expect(istWerktag('2025-10-31')).toBe(false); // Freitag, Reformationstag
    expect(istWerktag('2026-06-04', 'NRW')).toBe(true); // Donnerstag, Fronleichnam gilt in BB nicht
    expect(feiertagsHinweis('2025-10-31')).toBe('Feiertag in Brandenburg: Reformationstag');
    expect(landKurzname()).toBe('Brandenburg');
  });

  it('ungültige Einstellung fällt auf NRW zurück', () => {
    process.env.MAKE_OS_BUNDESLAND = 'XY';
    expect(landDerInstanz()).toBe('NW');
    expect(bundeslandAus('nrw')).toBe('NW');
    expect(bundeslandAus('Sachsen-Anhalt')).toBe('ST');
  });

  it('je Land ein Unterscheidungsfall', () => {
    const faelle: Array<[Bundesland, string, boolean]> = [
      ['BE', '2026-03-08', true], ['BE', '2026-06-04', false], ['BE', '2025-05-08', true], ['BE', '2026-05-08', false],
      ['MV', '2026-03-08', true], ['MV', '2022-03-08', false], ['MV', '2025-10-31', true],
      ['BW', '2026-01-06', true], ['BW', '2026-11-01', true], ['BW', '2025-10-31', false],
      ['BY', '2026-01-06', true], ['BY', '2026-08-15', false],
      ['ST', '2026-01-06', true], ['ST', '2025-10-31', true], ['ST', '2026-06-04', false],
      ['HE', '2026-06-04', true], ['HE', '2026-11-01', false],
      ['RP', '2026-11-01', true], ['SL', '2026-08-15', true],
      ['SN', '2026-11-18', true], ['SN', '2025-11-19', true], ['SN', '2026-11-01', false],
      ['TH', '2026-09-20', true], ['TH', '2018-09-20', false], ['TH', '2025-10-31', true],
      ['HB', '2025-10-31', true], ['HB', '2017-10-31', true], ['HB', '2016-10-31', false],
      ['HH', '2025-10-31', true], ['NI', '2025-10-31', true], ['SH', '2025-10-31', true],
      ['NW', '2017-10-31', true], ['NW', '2018-10-31', false],
    ];
    for (const [land, tag, erwartet] of faelle) expect(`${land} ${tag} ${frei(land, tag)}`).toBe(`${land} ${tag} ${erwartet}`);
  });

  it('bundesweite Feiertage gelten in allen 16 Ländern, keine Doppel', () => {
    for (const l of BUNDESLAENDER) {
      const tage = feiertageFuer(2026, l).map(f => f.tag);
      for (const t of ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-14', '2026-05-25', '2026-10-03', '2026-12-25', '2026-12-26']) expect(tage).toContain(t);
      expect(new Set(tage).size).toBe(tage.length);
    }
    expect(feiertageFuer(2026, 'BB').map(f => f.name)).toEqual(expect.arrayContaining(['Ostersonntag', 'Pfingstsonntag', 'Reformationstag']));
  });
});

// Texte für Menschen und Modell nennen das Land der Instanz (23.12.) — ohne Einstellung bit-gleich „NRW“.
describe('Texte nennen das Land der Instanz', () => {
  const satz = () => datumErklaerung({ feld: 'lead.wiedervorlage', versatzTage: 2, werktage: true });
  const serie = () => wiederholungText({ regel: 'werktage' } as Parameters<typeof wiederholungText>[0]);
  /** Konstanten der Module (Bausteine, Auslöser, Stellschrauben) entstehen beim Laden — frisch laden. */
  const konstanten = async () => {
    vi.resetModules();
    const { PERSON_TAGE_NAME } = await import('@/lib/prozesse/ausloeser');
    const { CRM_STELLSCHRAUBEN } = await import('@/lib/crm/stellschrauben');
    return [PERSON_TAGE_NAME.werktage, CRM_STELLSCHRAUBEN.find(s => s.id === 'nachfassWerktage')!.erklaerung];
  };

  it('ohne Einstellung: wörtlich wie bisher (NRW)', async () => {
    delete process.env.MAKE_OS_BUNDESLAND;
    expect(satz()).toContain('(Werktage: Mo–Fr ohne Feiertage NRW)');
    expect(serie()).toBe('werktags (Mo–Fr, ohne Feiertage NRW)');
    const [tage, schraube] = await konstanten();
    expect(tage).toBe('Werktage (Mo–Fr ohne Feiertage NRW)');
    expect(schraube).toBe('So viele Werktage (Mo–Fr ohne Feiertage NRW) nach dem Event muss nachgefasst sein — gilt für eigene Abende, besuchte Events und das Follow-up beim Erfassen.');
  });

  it('MAKE_OS_BUNDESLAND=BB: Brandenburg statt NRW', async () => {
    process.env.MAKE_OS_BUNDESLAND = 'BB';
    expect(satz()).toContain('ohne Feiertage Brandenburg');
    expect(serie()).toBe('werktags (Mo–Fr, ohne Feiertage Brandenburg)');
    const [tage, schraube] = await konstanten();
    expect(tage).toBe('Werktage (Mo–Fr ohne Feiertage Brandenburg)');
    expect(schraube).toContain('ohne Feiertage Brandenburg');
    for (const t of [satz(), serie(), tage, schraube]) expect(t).not.toContain('NRW');
  });
});
