// Vision Control › „Woran Manni arbeitet“ (23.12.): Arbeitsplan je Zug, Fenster mit Schritt-Marke, Ablauf als Fluss.
// Reine Logik (lib/manni/arbeit-plan.ts, lib/manni/arbeit-prozess.ts) + Wächter: kein Text Dritter, keine Daten anderer Personen im Plan.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  artVon, planAusLauf, planBilanz, planKarte, planLage, planNach, planStart, planZu, schrittWirkung, schrittZurAnsicht, dauerText, PLAN_TEXT,
} from '@/lib/manni/arbeit-plan';
import { MK_KNOTEN, PROZESS_WERKZEUGE, prozessBildAus, prozessSatz } from '@/lib/manni/arbeit-prozess';
import { MK_SCHRITT_ARTEN } from '@/lib/manni/mehrkanal';
import { werkzeugWort } from '@/lib/manni/werkzeug-worte';
import { fensterSauber, schrittSauber } from '@/components/os/manni/fenster';
import { karteAus } from '@/components/os/manni/karte';
import { EINSTELLUNGEN } from '@/lib/erklaerungen';

const quelle = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8');

describe('Arbeitsplan — Reihenfolge und Stände', () => {
  it('Start: versteht läuft, Antwort wartet', () => {
    const p = planStart('z-1', 0);
    expect(p.schritte.map(s => [s.art, s.stand])).toEqual([['verstehen', 'laeuft'], ['antwort', 'wartet']]);
  });

  it('Werkzeuge landen vor der Antwort, in Startreihenfolge; der laufende ist der aktuelle', () => {
    let p = planStart('z-1', 0);
    p = planNach(p, { art: 'werkzeug', name: 'pipeline', status: 'laeuft' }, 10);
    p = planNach(p, { art: 'werkzeug', name: 'kontakt_akte', status: 'laeuft' }, 20);
    expect(p.schritte.map(s => s.werkzeug ?? s.art)).toEqual(['verstehen', 'pipeline', 'kontakt_akte', 'antwort']);
    expect(p.schritte.map(s => s.nr)).toEqual([1, 2, 3, 4]);
    expect(p.schritte[0].stand).toBe('fertig');
    expect(planLage(p).laufen).toBe(2);
    expect(planLage(p).satz).toMatch(/2 Schritte laufen gleichzeitig/);
    p = planNach(p, { art: 'werkzeug', name: 'pipeline', status: 'fertig' }, 400);
    expect(p.schritte[1]).toMatchObject({ stand: 'fertig', start: 10, ende: 400 });
    expect(dauerText(p.schritte[1])).toBe('0,4 s');
    expect(planLage(p).satz).toBe(`Schritt 3 von 4 · ${werkzeugWort('kontakt_akte')}`);
  });

  it('parallele Läufe gleichen Namens bleiben getrennt (der jüngste laufende wird fertig)', () => {
    let p = planStart('z', 0);
    p = planNach(p, { art: 'werkzeug', name: 'ansicht_zeigen', status: 'laeuft' }, 1);
    p = planNach(p, { art: 'werkzeug', name: 'ansicht_zeigen', status: 'laeuft' }, 2);
    p = planNach(p, { art: 'werkzeug', name: 'ansicht_zeigen', status: 'fertig' }, 3);
    expect(p.schritte.filter(s => s.werkzeug).map(s => s.stand)).toEqual(['laeuft', 'fertig']);
  });

  it('Text: die Antwort läuft erst, wenn kein Werkzeug mehr läuft', () => {
    let p = planNach(planStart('z', 0), { art: 'werkzeug', name: 'pipeline', status: 'laeuft' }, 1);
    p = planNach(p, { art: 'text' }, 2);
    expect(p.schritte.at(-1)!.stand).toBe('wartet');
    p = planNach(p, { art: 'werkzeug', name: 'pipeline', status: 'fertig' }, 3);
    p = planNach(p, { art: 'text' }, 4);
    expect(p.schritte.at(-1)!.stand).toBe('laeuft');
  });

  it('Bühne: die Ansicht hängt am Öffnen-Schritt, die Nummer gehört dem Fenster', () => {
    let p = planNach(planStart('z', 0), { art: 'werkzeug', name: 'kontakt_akte', status: 'laeuft' }, 1);
    p = planNach(p, { art: 'werkzeug', name: 'ansicht_zeigen', status: 'laeuft' }, 2);
    p = planNach(p, { art: 'buehne', titel: 'Firma', href: '/os/markttraktion?k=f-1' }, 3);
    expect(schrittZurAnsicht(p, '/os/markttraktion?k=f-1')).toBe(3);
    expect(p.schritte[2].ansichten).toEqual([{ titel: 'Firma', href: '/os/markttraktion?k=f-1' }]);
  });

  it('Karte: Stand „wartet auf dein Ja“ und Zuordnung an den Schritt; Bilanz am Ende', () => {
    let p = planNach(planStart('z', 0), { art: 'werkzeug', name: 'crm_suche', status: 'laeuft' }, 1);
    p = planNach(p, { art: 'werkzeug', name: 'crm_suche', status: 'fertig' }, 2);
    p = planNach(p, { art: 'werkzeug', name: 'crm_vorschlag', status: 'laeuft' }, 3);
    p = planNach(p, { art: 'werkzeug', name: 'crm_vorschlag', status: 'vorgeschlagen' }, 4);
    p = planNach(p, { art: 'werkzeug', name: 'termin_vorbereiten', status: 'laeuft' }, 5);
    p = planNach(p, { art: 'werkzeug', name: 'termin_vorbereiten', status: 'fehler' }, 6);
    p = planKarte(p, { id: 'v-1', titel: 'Follow-up anlegen', werkzeug: 'crm_vorschlag' });
    p = planZu(p, 9);
    expect(p.zu).toBe(true);
    expect(p.schritte.find(s => s.werkzeug === 'crm_vorschlag')).toMatchObject({ stand: 'karte', karte: { id: 'v-1' } });
    expect(p.schritte.at(-1)!.stand).toBe('fertig');
    const b = planBilanz(p);
    expect(b.gelesen).toBe(1);
    expect(b.karten).toEqual([{ id: 'v-1', titel: 'Follow-up anlegen', nr: 3 }]);
    expect(b.gescheitert).toBe(1);
    expect(b.satz).toBe('1× gelesen · 1 Karte wartet auf dein Ja · 1 ging nicht');
    expect(schrittWirkung({ art: 'liest', stand: 'fertig' })).toMatch(/nichts geändert/);
    expect(schrittWirkung({ art: 'bearbeitet', stand: 'karte' })).toMatch(/nach deinem Ja/);
  });

  it('nach dem Neuladen: Plan aus den gespeicherten Läufen', () => {
    const p = planAusLauf('n-1', [{ agent: 'pipeline', ok: true }, { agent: 'crm_vorschlag', ok: true, gestapelt: true }, { agent: 'termine_lesen', ok: false }]);
    expect(p.zu).toBe(true);
    expect(p.schritte.map(s => [s.nr, s.stand])).toEqual([[1, 'fertig'], [2, 'fertig'], [3, 'karte'], [4, 'gescheitert'], [5, 'fertig']]);
    expect(planBilanz(p).kartenOhneZuordnung).toBe(1);
  });

  it('Arten werden am Namen erkannt', () => {
    expect(artVon('ansicht_zeigen')).toBe('oeffnet');
    expect(artVon('an_head')).toBe('gibt');
    expect(artVon('pipeline')).toBe('liest');
    expect(artVon('kontakt_akte')).toBe('liest');
    expect(artVon('crm_vorschlag')).toBe('bearbeitet');
  });
});

describe('Ablauf als Fluss — nur feste Knoten', () => {
  it('Mehrkanal: jede Schritt-Art hat einen Knoten (gleiche Liste wie mehrkanal.ts)', () => {
    expect(Object.keys(MK_KNOTEN).sort()).toEqual([...MK_SCHRITT_ARTEN].sort());
  });

  it('alle vier Werkzeuge ergeben ein Bild', () => {
    const mk = prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe: { _art: 'mehrkanal', _plan: [{ tag: 0, art: 'linkedin_vernetzen', id: 's1' }, { tag: 3, art: 'anruf', id: 's2' }, { tag: 7, art: 'mail', id: 's3' }] } });
    expect(mk?.knoten.map(k => k.art)).toEqual(['start', 'schritt', 'schritt', 'schritt', 'ende']);
    expect(mk?.knoten[2]).toMatchObject({ kanal: 'anruf', wann: 'Tag 3' });
    expect(prozessSatz(mk!)).toMatch(/^Mehrkanal-Ablauf in 3 Schritten/);
    expect(prozessBildAus({ werkzeug: 'kampagne_aus_gespraechen_vorbereiten', eingabe: { _art: 'neu', _plan: [{ tag: 0, kanal: 'mail', id: 'a' }, { tag: 4, kanal: 'anruf', id: 'b' }] } })?.knoten).toHaveLength(4);
    expect(prozessBildAus({ werkzeug: 'kampagne_aus_gespraechen_vorbereiten', eingabe: { _art: 'folge' } })?.art).toBe('kampagne');
    expect(prozessBildAus({ werkzeug: 'followup_regel_vorbereiten', eingabe: { _tage: [3, 7], _arten: ['mail', 'anruf'] } })?.knoten[2]).toMatchObject({ kanal: 'anruf', wann: 'nach 7 Tagen' });
    expect(prozessBildAus({ werkzeug: 'regel_anlegen', eingabe: { rhythmus: 'werktags', uhrzeit: '08:30', regel: 'x' } })?.knoten[1]).toMatchObject({ kanal: 'takt', wann: '08:30' });
  });

  it('unklare Form → kein Bild (nie geraten)', () => {
    expect(prozessBildAus({ werkzeug: 'crm_vorschlag', eingabe: {} })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe: { _art: 'mehrkanal', _plan: [{ tag: 1.5, art: 'mail' }] } })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe: { _art: 'mehrkanal', _plan: [{ tag: 1, art: 'fax' }] } })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe: { _art: 'mehrkanal', _plan: [{ tag: 1, art: '__proto__' }] } })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'followup_regel_vorbereiten', eingabe: { _tage: [3], _arten: ['mail', 'mail'] } })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'regel_anlegen', eingabe: { rhythmus: 'stündlich' } })).toBeNull();
    expect(prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe: { _art: 'mehrkanal', _plan: Array.from({ length: 9 }, (_, i) => ({ tag: i, art: 'mail' })) } })).toBeNull();
  });

  it('die Karte trägt ihr Bild und ihr Werkzeug', () => {
    const k = karteAus({ id: 'v-9', titel: 'Reihe', status: 'offen', bereich: 'business', werkzeug: 'followup_regel_vorbereiten', eingabe: { _tage: [2], _arten: ['mail'] } });
    expect(k.werkzeug).toBe('followup_regel_vorbereiten');
    expect(k.prozess?.art).toBe('followup');
    expect(karteAus({ id: 'v-8', titel: 'x', status: 'offen', bereich: 'business', werkzeug: 'Böse Name!' }).werkzeug).toBeUndefined();
  });
});

describe('Fenster mit Schritt-Marke', () => {
  it('nur gültige Marken bleiben', () => {
    expect(schrittSauber({ lauf: 'abc-1', nr: 2 })).toEqual({ lauf: 'abc-1', nr: 2 });
    expect(schrittSauber({ lauf: '<script>', nr: 2 })).toBeNull();
    expect(schrittSauber({ lauf: 'a', nr: 0 })).toBeNull();
    expect(fensterSauber({ titel: 'A', href: '/os/x', schritt: { lauf: 'a', nr: 1.5 } } as never).schritt).toBeUndefined();
    expect(fensterSauber({ titel: 'A', href: '/os/x', schritt: { lauf: 'a', nr: 1 } }).schritt).toEqual({ lauf: 'a', nr: 1 });
  });
});

describe('Wächter — kein Text Dritter, keine fremden Daten im Plan', () => {
  const BOESE = ['Max Mustermann <max@beispiel.de>', 'IBAN DE00 1234', 'Betreff: Ihr Angebot über 9.999 €', 'https://evil.example/', '+49 170 1234567'];

  it('ein Bild trägt nie Freitext aus der Eingabe', () => {
    const eingabe = {
      _art: 'mehrkanal', _name: BOESE[0], _segmentName: BOESE[1], _betreff: BOESE[2], _text: BOESE[3], _an: [BOESE[4]], _postfachName: BOESE[0],
      _plan: [{ tag: 0, art: 'mail', id: BOESE[3], betreff: BOESE[2] }, { tag: 2, art: 'anruf', id: 'x', text: BOESE[4] }],
    };
    const json = JSON.stringify(prozessBildAus({ werkzeug: 'mehrkanal_ablauf_vorbereiten', eingabe }));
    for (const b of BOESE) expect(json).not.toContain(b);
    const fu = JSON.stringify(prozessBildAus({ werkzeug: 'followup_regel_vorbereiten', eingabe: { _tage: [3], _arten: ['mail'], _an: [BOESE[0]], betreff: BOESE[2], text: BOESE[3] } }));
    for (const b of BOESE) expect(fu).not.toContain(b);
    const re = JSON.stringify(prozessBildAus({ werkzeug: 'regel_anlegen', eingabe: { rhythmus: 'taeglich', uhrzeit: BOESE[2], regel: BOESE[0] } }));
    for (const b of BOESE) expect(re).not.toContain(b);
  });

  it('Schritt-Texte kommen nur aus werkzeugWort bzw. festen Sätzen — nie aus Ereignissen', () => {
    let p = planStart('z', 0);
    p = planNach(p, { art: 'werkzeug', name: 'crm_suche', status: 'laeuft' }, 1);
    p = planNach(p, { art: 'text' }, 2);
    const erlaubt = new Set([werkzeugWort('crm_suche'), PLAN_TEXT.verstehen, PLAN_TEXT.antwort]);
    for (const s of p.schritte) expect(erlaubt.has(s.text)).toBe(true);
    // Ein Werkzeugname, den es nicht gibt, wird nie als Rohtext gezeigt.
    expect(planNach(planStart('z', 0), { art: 'werkzeug', name: BOESE[0], status: 'laeuft' }, 1).schritte[1].text).toBe('arbeitet');
  });

  it('die Oberfläche zeigt nichts Rohes: kein HTML aus Daten, kein Markdown, keine Eingaben/Ergebnisse', () => {
    const ui = quelle('components/os/manni/ArbeitsPlan.tsx');
    expect(ui).not.toMatch(/dangerouslySetInnerHTML|<Rich\b|innerHTML/);
    expect(ui).not.toMatch(/\.eingabe\b|\.nachher\b|\.vorher\b|\.ergebnis\b|\.ausgabe\b/);
    expect(ui).not.toMatch(/fetch\(/);
    const plan = quelle('lib/manni/arbeit-plan.ts');
    expect(plan).not.toMatch(/fetch\(|loadJson|from '@\/lib\/store/);
    const prozess = quelle('lib/manni/arbeit-prozess.ts');
    expect(prozess).not.toMatch(/_name|_betreff|_text|_an\b|_segmentName|_postfachName/);
  });

  it('keine Namen/Firmen im Code der Ansicht', () => {
    for (const d of ['components/os/manni/ArbeitsPlan.tsx', 'lib/manni/arbeit-plan.ts', 'lib/manni/arbeit-prozess.ts']) {
      expect(quelle(d)).not.toMatch(/kevin|malin|kemaris|kd ventures/i);
    }
  });

  it('der Plan lebt nur im Browser — keine Route, kein neuer Bestand', () => {
    const dock = quelle('components/os/manni/ManniDock.tsx');
    expect(dock).toMatch(/planNach\(/);
    expect(dock).not.toMatch(/arbeit-plan['"][^\n]*\n[^\n]*saveJson/);
    expect(quelle('lib/manni/arbeit-plan.ts')).not.toMatch(/speicher-register|updateJson|saveJson/);
  });

  it('jede neue Bild-Ansicht hat ihre Erklärung', () => {
    const e = EINSTELLUNGEN as Record<string, { was: string; beispiel: string }>;
    expect(e['manni.arbeit']?.beispiel).toMatch(/Beispiel GmbH/);
    expect(e['manni.arbeitProzess']?.was).toBeTruthy();
    expect(quelle('components/os/manni/ArbeitsPlan.tsx')).toMatch(/Was sehe ich\?/);
    expect(PROZESS_WERKZEUGE.length).toBe(4);
  });
});
