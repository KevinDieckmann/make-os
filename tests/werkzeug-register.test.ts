// ─── Die Risiko-Stufen sind das Sicherheitsnetz ─────────────────────────────
// Kevins Festlegung vom 06.09.: Geld, Ziele, Kompass und alles Ausgehende
// gehen nie ohne ihn. Diese Regel steht bewusst im Register und nicht im
// Prompt — ein Prompt lässt sich überreden, eine Tabelle nicht.
//
// Der wichtigste Test ist der erste: ein neues Werkzeug ohne Eintrag im
// Register würde sonst mit der Standardstufe laufen. Der Standard ist zwar
// fail-closed (freigabe), aber unbemerkt bleiben soll es trotzdem nicht.

import { meldungVon } from '@/lib/werkzeuge/vertrag';
import { describe, it, expect } from 'vitest';
import { WERKZEUGE } from '../lib/manni/werkzeuge';
import { REGISTER, risikoVon, fehlendeStufen } from '../lib/manni/register';

describe('Werkzeug-Register', () => {
  it('kennt jedes Werkzeug, das es gibt', () => {
    expect(fehlendeStufen(), 'ohne Risiko-Stufe').toEqual([]);
  });

  it('stuft alles mit Geld, Zielen und Kompass als freigabepflichtig ein', () => {
    for (const name of [
      'setze_kontostand', 'erfasse_rechnung', 'erfasse_zahlung', 'erfasse_planposten',
      'setze_ziele', 'setze_meilenstein', 'setze_fokus',
      // F2 M8 (29.09., Kevin): Manni schreibt in den Kalender nur über den Stapel — auch Blöcke im eigenen Kalender.
      'plan_block',
    ]) {
      expect(risikoVon(name), name).toBe('freigabe');
    }
  });

  it('lässt Postfach und Tagesform durchlaufen', () => {
    for (const name of ['lies_postfach', 'setze_vitalwerte']) {
      expect(risikoVon(name), name).toBe('frei');
    }
    // 26.09.: Honorare wirken auf MRR und Business-Index — Freigabe.
    expect(risikoVon('setze_kunde')).toBe('freigabe');
  });

  it('behandelt ein unbekanntes Werkzeug als freigabepflichtig, nicht als frei', () => {
    expect(risikoVon('gibt_es_nicht')).toBe('freigabe');
  });

  it('hat für jedes Werkzeug auch eine Implementierung', () => {
    for (const name of Object.keys(REGISTER)) {
      expect(WERKZEUGE[name], `${name} steht im Register, hat aber keine Wirkung`).toBeTruthy();
    }
  });
});

describe('Haushaltsfinanzen-Werkzeuge (24.09.)', () => {
  it('Ändern braucht die Freigabe, Lesen läuft durch', () => {
    for (const n of ['haushalt_zuordnen', 'haushalt_rechnung_bezahlt', 'haushalt_rechnung_erfassen']) expect(risikoVon(n), n).toBe('freigabe');
    for (const n of ['haushalt_stand', 'haushalt_buchungen']) expect(risikoVon(n), n).toBe('frei');
  });
  it('ohne benannte Person (Hintergrund, Rücknahme) verweigern alle — private Finanzen nie im Auftrag von niemandem', async () => {
    for (const n of ['haushalt_stand', 'haushalt_buchungen', 'haushalt_zuordnen', 'haushalt_rechnung_bezahlt', 'haushalt_rechnung_erfassen']) {
      expect(meldungVon(await WERKZEUGE[n].lauf({}, 'http://localhost', undefined)), n).toMatch(/^Nicht verfügbar/);
    }
  });
});
