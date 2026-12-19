// Ziel dieses Schritts (19.12.): die Schritt-Leiste zeigt groß, was im aktuellen Schritt zu erreichen ist — aus der Anzeige der Art, nie gespeichert.
import { describe, it, expect } from 'vitest';
import { phAuftrag, GESPRAECHSZIEL } from '@/lib/ablauf/arten/power-hour';
import { schrittBild } from '@/lib/manni/huelle';

describe('Ziel dieses Schritts', () => {
  it('Power Hour: Gesprächsziel je Kategorie, groß geschrieben; mit Deal dazu, wann er weiter darf', () => {
    expect(phAuftrag('neu')).toBe('Erstkontakt: Bedarf klären und einen Termin vereinbaren');
    expect(phAuftrag('unbekannt')).toBe('Nächsten Schritt mit Datum vereinbaren');
    for (const k of Object.keys(GESPRAECHSZIEL)) expect(phAuftrag(k).charAt(0)).toMatch(/[A-ZÄÖÜ]/);
    expect(phAuftrag('chancen', 'gibt-es-nicht')).not.toMatch(/Deal weiter/);
  });
  it('das Schritt-Bild trägt den Auftrag (gekappt), ohne Auftrag leer', () => {
    expect(schrittBild({ id: 'k1', titel: 'Karte 1', zustand: 'laeuft', auftrag: 'Termin vereinbaren' }, 0, 3).auftrag).toBe('Termin vereinbaren');
    expect(schrittBild({ id: 'k1', titel: 'Karte 1', zustand: 'laeuft' }, 0, 3).auftrag).toBe('');
    expect(schrittBild({ id: 'k1', titel: 'x', zustand: 'laeuft', auftrag: 'a'.repeat(500) }, 0, 1).auftrag.length).toBe(240);
  });
});
