import { describe, it, expect } from 'vitest';
import { tagesgrenzeCent, tagesKostenUsdCent, TAGESGRENZE_VORGABE_EURO } from '@/lib/ki/tagesgrenze';
import { kiSperrText } from '@/lib/anthropic';

describe('Tagesgrenze je Lauf-Art (Kosten-Paket 23.12., Punkt 9)', () => {
  it('Vorgabe: nur der Hintergrund hat eine Grenze', () => {
    expect(TAGESGRENZE_VORGABE_EURO.gespraech).toBeNull();
    expect(tagesgrenzeCent('gespraech', {})).toBeNull();
    expect(tagesgrenzeCent('aufruf', {})).toBeNull();
    expect(tagesgrenzeCent('hintergrund', {})).toBe(300);
  });
  it('Umgebung setzt, „aus“/0 hebt auf, Unsinn fällt auf die Vorgabe', () => {
    expect(tagesgrenzeCent('hintergrund', { MAKE_OS_KI_TAG_HINTERGRUND_EURO: '5,5' })).toBe(550);
    expect(tagesgrenzeCent('hintergrund', { MAKE_OS_KI_TAG_HINTERGRUND_EURO: 'aus' })).toBeNull();
    expect(tagesgrenzeCent('hintergrund', { MAKE_OS_KI_TAG_HINTERGRUND_EURO: '0' })).toBeNull();
    expect(tagesgrenzeCent('hintergrund', { MAKE_OS_KI_TAG_HINTERGRUND_EURO: 'viel' })).toBe(300);
    expect(tagesgrenzeCent('gespraech', { MAKE_OS_KI_TAG_GESPRAECH_EURO: '20' })).toBe(2000);
  });
  it('Summe nur der eigenen Lauf-Art und nur erfolgreicher Aufrufe; kostenCent hat Vorrang', () => {
    const preis = (_m: string, e: number, a: number) => e / 1000 + a / 100;
    const zeilen = [
      { lauf: 'hintergrund' as const, modell: 'm', ergebnis: 'ok', tokenEin: 1000, tokenAus: 100 },
      { lauf: 'hintergrund' as const, modell: 'm', ergebnis: 'ok', kostenCent: 7, tokenEin: 999999 },
      { lauf: 'hintergrund' as const, modell: 'm', ergebnis: 'gesperrt', tokenEin: 50000 },
      { lauf: 'gespraech' as const, modell: 'm', ergebnis: 'ok', tokenEin: 50000 },
    ];
    expect(tagesKostenUsdCent(zeilen, 'hintergrund', preis)).toBe(1 + 1 + 7);
    expect(tagesKostenUsdCent(zeilen, 'gespraech', preis)).toBe(50);
  });
  it('Sperrtext ohne Beträge', () => {
    expect(kiSperrText({ error: 'ki-gesperrt:tagesgrenze-hintergrund' })).toMatch(/automatische Läufe/);
    expect(kiSperrText({ error: 'ki-gesperrt:tagesgrenze-hintergrund' })).not.toMatch(/€|\d+ ?Euro/);
  });
});
