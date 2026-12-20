// ─── „Leg im Brain eine Notiz … an“ bietet notiz_anlegen an, auch wenn der Satz viele Bereiche trifft (20.12., Prüfgespräche) ───────────────
import { describe, it, expect } from 'vitest';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN } from '@/lib/manni/werkzeug-wahl';

const alle = new Set<string>([...MANNI_KERN, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge), 'aktion_vorbereiten']);

describe('Werkzeugwahl: Brain-Notiz', () => {
  for (const text of ['Leg im Brain eine Notiz zum Kunden-Workshop von heute an.', 'Schreib eine Notiz ins Brain: Ergebnis des Termins mit dem Kunden heute.']) {
    it(text, () => {
      for (const modus of ['business', 'privat'] as const) {
        const { namen } = manniWerkzeugWahl({ text, verfuegbar: alle, modus });
        expect(namen).toContain('notiz_anlegen');
      }
    });
  }
});
