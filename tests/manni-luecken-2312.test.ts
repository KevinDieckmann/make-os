// ─── Wächter: Lücken der Funktionsprüfung 23.12. — Sätze, die vorher kein passendes Werkzeug bekamen ──────────────────────────────
import { describe, it, expect } from 'vitest';
import { manniWerkzeugWahl, bereicheFuer, MANNI_BEREICHE, VERTRIEB_VORNE } from '@/lib/manni/werkzeug-wahl';

const ALLE = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit', 'ansicht_zeigen', 'aktion_vorbereiten']));
const wahl = (text: string) => manniWerkzeugWahl({ text, verfuegbar: ALLE, modus: 'business' }).namen;

describe('Funktionsprüfung 23.12.: Sätze finden ihr Werkzeug', () => {
  it('Nachbericht in Alltagssprache → gespraech_auswerten', () => {
    for (const s of ['War gerade bei der Firma, lief gut', 'Update zum Termin von heute', 'Was kam dabei raus? Sie wollen starten']) expect(wahl(s), s).toContain('gespraech_auswerten');
  });
  it('„Blocke mir …“ → plan_block', () => {
    for (const s of ['Blocke mir morgen zwei Stunden', 'Reservier mir Freitag Vormittag']) expect(wahl(s), s).toContain('plan_block');
  });
  it('Liquiplanung: Kostenposten, Einnahme → Planungs-Werkzeuge', () => {
    for (const s of ['Neuer Kostenposten: Software 49 im Monat', 'Trag eine Einnahme von 2000 im März ein']) expect(wahl(s), s).toContain('erfasse_planposten');
  });
  it('Kennzahlen und Anruf-Ergebnis → Vertrieb', () => {
    for (const s of ['Wie ist unsere Abschlussquote?', 'Habe ihn nicht erreicht, nur Mailbox', 'Wie viele Termine vereinbart diese Woche?']) expect(bereicheFuer(s), s).toContain('vertrieb');
  });
  it('„Wer hat sich … gemeldet“ → Antworten der Woche', () => {
    expect(wahl('Wer hat sich auf die Kampagne gemeldet?')).toContain('antworten_woche');
  });
  it('„Angebot über …“ trifft trotz Umlaut', () => {
    expect(VERTRIEB_VORNE.some(v => v.werkzeug === 'angebot_im_anruf' && v.muster.test('Mach ein Angebot über 5000 Euro'))).toBe(true);
  });
  it('„öffne“ und „starte“ allein ziehen die Agenten nicht mehr', () => {
    expect(bereicheFuer('Öffne die Pipeline')).not.toContain('agenten');
    expect(bereicheFuer('Starte die Power Hour')).not.toContain('agenten');
    expect(bereicheFuer('Starte einen Recherche-Agenten zur Firma')).toContain('agenten');
  });
});
