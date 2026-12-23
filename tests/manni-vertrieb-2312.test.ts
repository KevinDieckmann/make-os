// Wächter: Vertrieb & Planung 23.12. (B1–B5 + Planungs-Sätze) — Werkzeug-Wahl, Startsätze, Kalt-Stand. Rein, erfundene Daten.
import { describe, it, expect } from 'vitest';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE, KALT_STAND_FRAGE, bereicheFuer } from '@/lib/manni/werkzeug-wahl';
import { befehlErkennen } from '@/lib/manni/befehle';
import { kaltStand, kaltStandText } from '@/lib/manni/marketing-lage';
import { PH_DIKTAT, PH_DIKTAT_SATZ } from '@/lib/ablauf/arten/power-hour';
import { ABLAUF_ZUEGE } from '@/lib/ablauf/zuege';

const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
const wahl = (text: string, modus: 'business' | 'privat' = 'business') => manniWerkzeugWahl({ text, frueher: [], verfuegbar: alle, modus }).namen;

describe('B1 Kaltakquise — Werkzeug-Wahl', () => {
  it('„Starte die Kaltakquise für das Segment Agenturen, 30 am Tag“ bringt Mehrkanal und Kampagne', () => {
    const n = wahl('Starte die Kaltakquise für das Segment Agenturen, 30 am Tag');
    expect(n).toContain('mehrkanal_ablauf_vorbereiten');
    expect(n).toContain('kampagne_aus_gespraechen_vorbereiten');
  });
  it('im Modus Privat nie', () => {
    const n = wahl('Starte die Kaltakquise für das Segment Agenturen', 'privat');
    expect(n).not.toContain('mehrkanal_ablauf_vorbereiten');
  });
});

describe('B2 Kalt-Mails heute — nur Zahlen', () => {
  it('Frage → marketing_stand, nicht im Modus Privat', () => {
    expect(KALT_STAND_FRAGE.test('Wie viele Kaltmails sind heute noch drin?')).toBe(true);
    expect(wahl('Wie viele Kaltmails sind heute noch drin?')).toContain('marketing_stand');
    expect(wahl('Wie viele Kaltmails sind heute noch drin?', 'privat')).not.toContain('marketing_stand');
  });
  it('Zähler je Kampagne und gesamt; Rest nie unter 0, je Kampagne höchstens der Gesamt-Rest', () => {
    const s = kaltStand({ tage: { '2026-12-23|kalt|*': 95, '2026-12-23|kalt|kp-a': 28, '2026-12-22|kalt|kp-a': 30 }, heute: '2026-12-23', jeKampagne: 30, gesamt: 100, kalt: ['kp-a', 'kp-b', 'kp-a'] });
    expect(s.gesamt).toEqual({ gesendet: 95, grenze: 100, rest: 5 });
    expect(s.kampagnen).toEqual([{ id: 'kp-a', gesendet: 28, grenze: 30, rest: 2 }, { id: 'kp-b', gesendet: 0, grenze: 30, rest: 5 }]);
    const t = kaltStandText(s, '2026-12-23');
    expect(t).toMatch(/95 von 100/);
    expect(kaltStandText(kaltStand({ tage: {}, heute: '2026-12-23', jeKampagne: 30, gesamt: 100, kalt: [] }), '2026-12-23')).toMatch(/Keine Kampagne mit Kalt-Freigabe/);
  });
});

describe('B3 Pipeline gegen Umsatzziel — Werkzeug-Wahl', () => {
  for (const s of ['Reicht die Pipeline für unser Umsatzziel?', 'Wie viele Termine brauche ich diese Woche fürs Ziel?', 'Wie viele Anrufe brauche ich für das Monatsziel?'])
    it(s, () => expect(wahl(s)).toContain('prognose'));
});

describe('B4 Diktat in der Power Hour', () => {
  it('Satz → gespraech_auswerten; Zug „Diktat auswerten“ über Manni', () => {
    expect(wahl('Gutes Gespräch, sie wollen im März starten')).toContain('gespraech_auswerten');
    const z = ABLAUF_ZUEGE['power-hour'].find(x => x.id === 'diktat');
    expect(z?.weg).toBe('manni');
    expect(PH_DIKTAT).toEqual(['gespraech', 'termin']);
    expect(PH_DIKTAT_SATZ).toMatch(/nichts direkt/);
  });
});

describe('B5 + Planung — Startsätze', () => {
  it('Wochenrückblick Vertrieb startet den Wochenabschluss (nur Business)', () => {
    expect(befehlErkennen('Wochenrückblick Vertrieb', 'business')).toEqual({ art: 'wochenabschluss' });
    expect(befehlErkennen('Wochenrückblick Vertrieb', 'privat')?.art).not.toBe('wochenabschluss');
  });
  it('Monat/Quartal/Jahr planen → Ziele-Review mit festem Horizont, je Modus', () => {
    expect(befehlErkennen('Lass uns den Monat planen', 'business')).toEqual({ art: 'ziele-review', eingabe: { horizont: 'monat' } });
    expect(befehlErkennen('Monat planen', 'business')).toEqual({ art: 'ziele-review', eingabe: { horizont: 'monat' } });
    expect(befehlErkennen('Quartal planen', 'business')).toEqual({ art: 'ziele-review', eingabe: { horizont: 'quartal' } });
    expect(befehlErkennen('Jahr planen', 'business')).toEqual({ art: 'ziele-review', eingabe: { horizont: 'jahr' } });
    expect(befehlErkennen('Quartal planen', 'privat')).toEqual({ art: 'ziele-review-privat', eingabe: { horizont: 'quartal' } });
    expect(befehlErkennen('Ziele-Review starten', 'business')).toEqual({ art: 'ziele-review' });
  });
  it('Fragen und Verneinungen starten nie', () => {
    expect(befehlErkennen('Sollen wir den Monat planen?', 'business')).toBeNull();
    expect(befehlErkennen('Nicht den Monat planen', 'business')).toBeNull();
  });
  it('Planungs-Sätze ziehen den Bereich Planung bzw. Ablauf', () => {
    expect(bereicheFuer('Lass uns das Quartal planen')).toEqual(expect.arrayContaining(['ablauf']));
    expect(wahl('Was kommen da für To-dos raus?')).toContain('plan_pruefen');
  });
});
