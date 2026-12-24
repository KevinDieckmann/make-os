// Kalender-Maske und Raster für die Nutzung zu zweit (24.12.): Schnellwahl für Tag und Dauer (rein, lib/kalender/formular.ts),
// Datum im Tageskopf öffnet den Tag, Kürzel der Person in der Sicht „Alle“, keine festen Farben/Personen im Raster.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DAUER_SCHNELL, dauerMinuten, mitDauer, dauerText, tagSchnell } from '@/lib/kalender/formular';

const datei = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('Maske · Dauer-Schnellwahl', () => {
  it('rechnet die Dauer aus Anfang und Ende', () => {
    expect(dauerMinuten({ von: '10:00', bis: '11:30' })).toBe(90);
    expect(dauerMinuten({ von: '11:00', bis: '10:00' })).toBe(0);
  });
  it('setzt das Ende aus Anfang + Dauer, höchstens 23:59', () => {
    expect(mitDauer({ von: '09:15' }, 45)).toEqual({ bis: '10:00' });
    expect(mitDauer({ von: '23:30' }, 120)).toEqual({ bis: '23:59' });
  });
  it('beschriftet in ganzen Wörtern', () => {
    expect(DAUER_SCHNELL.map(dauerText)).toEqual(['15 Min.', '30 Min.', '45 Min.', '1 Std.', '1 Std. 30 Min.', '2 Std.']);
    expect(dauerText(0)).toBe('–');
  });
});

describe('Maske · Tag-Schnellwahl', () => {
  it('Heute · Morgen · Nächster Montag', () => {
    // 24.12.2026 ist ein Donnerstag
    expect(tagSchnell('2026-12-24').map(t => t.tag)).toEqual(['2026-12-24', '2026-12-25', '2026-12-28']);
  });
  it('am Sonntag ist „Morgen“ schon der Montag — kein Eintrag doppelt', () => {
    const l = tagSchnell('2026-12-27');
    expect(l.map(t => t.id)).toEqual(['heute', 'morgen']);
  });
  it('am Montag ist der nächste Montag eine Woche später', () => {
    expect(tagSchnell('2026-12-28').find(t => t.id === 'montag')?.tag).toBe('2027-01-04');
  });
});

describe('Oberfläche · zu zweit', () => {
  const raster = datei('components/os/kalender/Zeitraster.tsx');
  const monat = datei('components/os/kalender/Monat.tsx');
  const maske = datei('components/os/kalender/NeuerTermin.tsx');
  it('Raster: Datum öffnet den Tag, Kürzel der Person, keine Personenfarbe fest im Code', () => {
    expect(raster).toMatch(/onTag\(tag\)/);
    expect(raster).toMatch(/werZeigen && ev\.wer !== 'beide'/);
    expect(raster).not.toMatch(/WER_FARBE\.kevin|WER_FARBE\.malin/);
  });
  it('keine Farb-Literale für „heute“ in Raster, Monat und Jahr', () => {
    for (const q of [raster, monat, datei('components/os/kalender/Jahr.tsx'), datei('components/os/kalender/Kalender.tsx')]) {
      expect(q).not.toMatch(/#0b0b0c|rgba\(79,195,247/);
    }
  });
  it('Maske: Schnellwahl und Bereich am Kalender', () => {
    expect(maske).toMatch(/DAUER_SCHNELL/);
    expect(maske).toMatch(/tagSchnell\(heute\)/);
    expect(maske).toMatch(/bereichVonKalender\(kalName\)/);
    // „Für wen · Kalender“ steht vor dem Ort
    expect(maske.indexOf('Für wen · Kalender · Farbe')).toBeLessThan(maske.indexOf('placeholder="Ort hinzufügen"'));
  });
});
