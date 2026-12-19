// ─── Wächter: Lead-Fit → A/B/C beim Import fremder Lead-Listen (Kevin 19.12., Klickrunde „Lead-Fit → A/B/C“) ──────────────────────────────
import { describe, it, expect } from 'vitest';
import { spaltenAngleichen, spaltenZuordnung, stufeAusLeadFit } from '@/lib/crm/import-spalten';

describe('Lead-Fit → Einstufung', () => {
  it('Schwellen: ab 70 A, 40–69 B, darunter C, leer/unklar nichts', () => {
    expect(stufeAusLeadFit('70')).toBe('A');
    expect(stufeAusLeadFit('95')).toBe('A');
    expect(stufeAusLeadFit('69')).toBe('B');
    expect(stufeAusLeadFit('40')).toBe('B');
    expect(stufeAusLeadFit('39,5')).toBe('C');
    expect(stufeAusLeadFit('')).toBe('');
    expect(stufeAusLeadFit('k. A.')).toBe('');
  });

  it('Zeile: PRIORITAET aus Lead-Fit, Notiz mit den Zahlen, Notizen Dritter bleiben draußen', () => {
    const kopf = ['Priorität (0-100)', 'Gruppe', 'Firma', 'Ansprechpartner', 'E-Mail', 'Lead-Fit (0-100)', 'Website-Note (0-100)', 'Social-Sichtbarkeit (0-100)', 'Notiz von X'];
    const z = spaltenZuordnung(kopf);
    expect(z.zugeordnet['Lead-Fit (0-100)']).toBe('PRIORITAET + NOTIZ');
    expect(z.ohne).toEqual(['Notiz von X']);
    const [r] = spaltenAngleichen(kopf, [{
      'Priorität (0-100)': '72', Gruppe: 'Handwerk', Firma: 'Beispiel GmbH', Ansprechpartner: 'Erika Beispiel', 'E-Mail': 'erika@example.invalid',
      'Lead-Fit (0-100)': '81', 'Website-Note (0-100)': '40', 'Social-Sichtbarkeit (0-100)': '30', 'Notiz von X': 'GEHEIM-DRITTER',
    }], 'Upload: liste.csv');
    expect(r.PRIORITAET).toBe('A');
    expect(r.KEVIN_NOTIZ).toBe('Aus der Lead-Liste: Priorität 72 · Gruppe Handwerk · Lead-Fit 81 · Website-Note 40 · Social-Sichtbarkeit 30');
    expect(r.KEVIN_NOTIZ).not.toContain('GEHEIM-DRITTER');
  });

  it('Masterliste bleibt bit-gleich', () => {
    const zeilen = [{ VORNAME: 'A', FIRMA: 'B', PRIORITAET: 'C' }];
    expect(spaltenAngleichen(['VORNAME', 'FIRMA', 'PRIORITAET'], zeilen, 'Upload: x.csv')).toBe(zeilen);
  });
});
