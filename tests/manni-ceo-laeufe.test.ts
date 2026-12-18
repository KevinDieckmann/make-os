// Wächter: Manni als digitaler CEO (13.12., MANNI_PLAN.md › 8) — die festen Läufe sind neutral, passen in die Grenzen des Plans,
// laufen beim Business-Head CEO-Office und berühren nie Privates.
import { describe, expect, it } from 'vitest';
import { CEO_HEAD, CEO_LAEUFE, ceoAuftrag, ceoLaufVon } from '@/lib/manni/ceo-laeufe';
import { zeitplanPruefen } from '@/lib/agenten/zeitplan';
import { headDef } from '@/lib/agenten/katalog';
import { GRENZEN } from '@/lib/agenten/typen';
import { missionMoeglich } from '@/components/os/manni/useMission';
import { readFileSync } from 'node:fs';

describe('CEO-Läufe', () => {
  it('liegen beim CEO-Office, einem Business-Head', () => {
    const h = headDef(CEO_HEAD);
    expect(h?.bereich).toBe('business');
    expect(h?.werkzeuge.length).toBeLessThanOrEqual(GRENZEN.werkzeugeJeHead);
    // Was die Läufe lesen, hat der Head auch.
    for (const w of ['suche_arbeit', 'lies_notiz', 'lies_postfach', 'freie_zeit', 'sales_lage', 'create_task']) expect(h?.werkzeuge).toContain(w);
    for (const k of ['kalender', 'postfach', 'crm', 'finanzen', 'aufgaben', 'brain']) expect(h?.kategorien).toContain(k);
    expect(h?.kategorien).not.toContain('gesundheit');
    expect(h?.kategorien).not.toContain('familie');
  });

  it('vier feste Läufe, eindeutige Kennungen und Titel, gültige Zeitpläne', () => {
    expect(CEO_LAEUFE.map(l => l.kennung)).toEqual(['morgen', 'wochenstart', 'check', 'weekly']);
    expect(new Set(CEO_LAEUFE.map(l => l.titel)).size).toBe(CEO_LAEUFE.length);
    for (const l of CEO_LAEUFE) {
      const z = zeitplanPruefen(l.zeitplan, '2026-12-13T09:00:00');
      expect(z.ok, l.titel).toBe(true);
      expect(l.titel.length).toBeLessThanOrEqual(120);
      expect(ceoLaufVon(l.titel)).toBe(l);
    }
    expect(ceoLaufVon('Etwas anderes')).toBeNull();
  });

  it('Auftrag: Ziel, Format, Grenzen, Quellen — unter der Grenze, nie gekürzt', () => {
    for (const l of CEO_LAEUFE) {
      const a = ceoAuftrag(l);
      expect(a.length, l.titel).toBeLessThanOrEqual(GRENZEN.auftragZeichen);
      for (const teil of ['ZIEL:', 'FORMAT:', 'GRENZEN:', 'QUELLEN:']) expect(a).toContain(teil);
      expect(a).toMatch(/nie private Termine, Gesundheit, Familie/);
      expect(a).toMatch(/keine Mail senden/);
      expect(a).toMatch(/Akquise-System/);
    }
  });

  it('Plattform-Regel: keine Namen, Firmen oder Beträge im Code der Läufe', () => {
    const quelle = readFileSync('lib/manni/ceo-laeufe.ts', 'utf8');
    for (const verboten of [/kevin/i, /malin/i, /vincenzo/i, /KD Ventures/, /MAKE Innovation/, /\d+[.,]?\d*\s?€/]) expect(quelle).not.toMatch(verboten);
  });

  // 18.12. (zwei Modi, lib/manni/modus.ts): Vision Control gibt es in Business UND Privat — die festen CEO-Läufe aber NUR im Business.
  it('Vision Control in beiden Modi; feste Läufe nur im Business', async () => {
    const { MODUS_INHALT } = await import('@/lib/manni/modus');
    expect(missionMoeglich('business')).toBe(true);
    expect(missionMoeglich('privat')).toBe(true);
    expect(missionMoeglich('alles')).toBe(false);
    expect(MODUS_INHALT.business.festeLaeufe).toBe(true);
    expect(MODUS_INHALT.privat.festeLaeufe).toBe(false);
  });
});
