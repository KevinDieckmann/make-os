import { describe, expect, it } from 'vitest';
import { gleicheSchrittKarten } from '@/lib/ablauf/karte-ersetzen';
import { angebotsKarteSchonDa } from '@/lib/manni/vertrieb-assist-server';

describe('Keine doppelten Karten in der Power Hour (23.12.)', () => {
  const k = (id: string, werkzeug: string, eingabe: Record<string, unknown>, person = 'p1') => ({ id, werkzeug, person, eingabe });
  it('findet ältere Karten desselben Schritts, nicht anderer Schritte/Personen', () => {
    const offen = [k('a', 'ablauf_weiter', { ablauf: 'x', schritt: 's1' }), k('b', 'ablauf_weiter', { ablauf: 'x', schritt: 's2' }),
      k('c', 'ablauf_weiter', { ablauf: 'x', schritt: 's1' }, 'p2'), k('d', 'create_task', { ablauf: 'x', schritt: 's1' })];
    expect(gleicheSchrittKarten(offen, { person: 'p1', ablaufId: 'x', schritt: 's1' })).toEqual(['a']);
  });
  it('erkennt denselben Angebots-Entwurf für Kontakt und Produkt', () => {
    const offen = [k('v1', 'crm_vorschlag', { art: 'angebot_entwurf', kontakt: 'c-1', positionen: [{ produkt: 'Sparring-Tag' }] })];
    expect(angebotsKarteSchonDa(offen, 'p1', 'c-1', 'sparring-tag ')).toBe('v1');
    expect(angebotsKarteSchonDa(offen, 'p1', 'c-1', 'Kennzahlen-Check')).toBeNull();
    expect(angebotsKarteSchonDa(offen, 'p1', 'c-2', 'Sparring-Tag')).toBeNull();
    expect(angebotsKarteSchonDa(offen, 'p2', 'c-1', 'Sparring-Tag')).toBeNull();
  });
});
