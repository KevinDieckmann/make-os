// Audit 18.12.: Karten zum Ja im Dock und rechts — Wirkung, Rückgängig, Körper der Entscheidung (Stand + per), Klick-Pflicht.
import { describe, expect, it } from 'vitest';
import { darfRueckgaengig, entscheidKoerper, karteAus, perKlickNoetig, wirkungVon, WIRKUNG_CHIP, KARTE_RUECKNAHME_MS, type StapelZeile } from '@/components/os/manni/karte';
import { schrittNach } from '@/components/os/manni/DockGespraech';

const zeile = (z: Partial<StapelZeile>): StapelZeile => ({ id: 'v-1', werkzeug: 'create_task', eingabe: { title: 'Angebot nachfassen' }, status: 'offen', stand: 's1', ...z } as StapelZeile);

describe('Karten zum Ja (Audit 18.12.)', () => {
  it('Wirkung aus den Rechten: Geld, außen, löschen, sonst intern', () => {
    expect(wirkungVon(zeile({ rechte: 'geld' }))).toBe('geld');
    expect(wirkungVon(zeile({ eingabe: { wirkung: 'aussen' } }))).toBe('aussen');
    expect(wirkungVon(zeile({}))).toBeNull();
    expect(WIRKUNG_CHIP.geld.text).toContain('nicht rückgängig');
  });
  it('der Körper trägt immer Stand und per', () => {
    const k = karteAus(zeile({}));
    expect(entscheidKoerper(k, 'freigeben', 'klick')).toMatchObject({ id: 'v-1', entscheidung: 'freigeben', per: 'klick', stand: 's1' });
    expect(entscheidKoerper(k, 'freigeben', 'wort').per).toBe('wort');
  });
  it('409 auf ein Wort bei Geld/außen = per Klick nötig', () => {
    expect(perKlickNoetig(409, 'wort', { code: 'per-klick' })).toBe(true);
    expect(perKlickNoetig(409, 'wort', { error: 'Schon entschieden (Klick)' })).toBe(false);
    expect(perKlickNoetig(409, 'klick', { code: 'per-klick' })).toBe(false);
    expect(perKlickNoetig(200, 'wort', {})).toBe(false);
  });
  it('Rückgängig nur kurz und nur intern', () => {
    expect(KARTE_RUECKNAHME_MS).toBeLessThanOrEqual(30_000);
    expect(darfRueckgaengig(karteAus(zeile({})))).toBe(true);
    expect(darfRueckgaengig(karteAus(zeile({ rechte: 'geld' })))).toBe(false);
    expect(darfRueckgaengig(karteAus(zeile({ rechte: 'aussen' })))).toBe(false);
  });
  it('Arbeitsschritte: laufend → fertig am jüngsten gleichen Namen', () => {
    let s = schrittNach([], 'ansicht_zeigen', 'laeuft');
    s = schrittNach(s, 'ansicht_zeigen', 'laeuft');
    s = schrittNach(s, 'ansicht_zeigen', 'fertig');
    expect(s.map(x => x.stand)).toEqual(['laeuft', 'fertig']);
  });
});
