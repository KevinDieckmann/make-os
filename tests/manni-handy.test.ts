// Vision Control am Handy (19.12., „EIN ruhiger Bildschirm“): die Regeln (components/os/manni/handy.ts), die Vorschläge
// (lib/manni/einstiege.ts), die Werkzeug-Wahl für Sätze unterwegs — und Wächter: Freigaben nur durch Tippen, der Rechner bleibt, wie er ist.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  BLATT_MAX, FREIGABE_NUR_TIPPEN, HALTEN_AB_MS, HANDY_MAX, HANDY_MEDIEN, MIKRO_AUS_TEXT, MIKRO_ERSTES_MAL, TASTATUR_AB_PX,
  blattDazu, blattStand, direktGetan, geraetAus, kartenVolltext, mikroBeimDruecken, mikroBeimLoslassen, mikroHilfe, mikroLage, mikroWort,
  tastaturLage, vorlageMitSatz, vorlageUnberuehrt,
} from '@/components/os/manni/handy';
import { HANDY_EINSTIEGE, HANDY_EINSTIEGE_MAX, handyEinstiegeFuer } from '@/lib/manni/einstiege';
import { manniWerkzeugWahl, bereicheFuer, MANNI_BEREICHE, MANNI_GRENZE } from '@/lib/manni/werkzeug-wahl';

const quelle = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('Mikrofon am Handy: antippen oder halten', () => {
  const ohr = { moeglich: true as boolean | null, hoert: false, wach: false, spricht: false, schreibt: false };
  it('Lage: unbekannt · aus · bereit · hört · spricht · schreibt', () => {
    expect(mikroLage({ ...ohr, moeglich: null })).toBe('unbekannt');
    expect(mikroLage({ ...ohr, moeglich: false })).toBe('aus');
    expect(mikroLage(ohr)).toBe('bereit');
    expect(mikroLage({ ...ohr, hoert: true })).toBe('hoert');
    expect(mikroLage({ ...ohr, hoert: true, spricht: true })).toBe('spricht');
    expect(mikroLage({ ...ohr, schreibt: true })).toBe('schreibt');
  });
  it('im Weckwort-Betrieb (Mikrofon dauernd offen) bleibt der Knopf „bereit“ — ein Tipp startet die Einmal-Aufnahme', () => {
    expect(mikroLage({ ...ohr, hoert: true, wach: true })).toBe('bereit');
  });
  it('Finger drauf: bereit startet, eine laufende Aufnahme endet, sonst passiert nichts', () => {
    expect(mikroBeimDruecken('bereit')).toBe('starten');
    expect(mikroBeimDruecken('hoert')).toBe('beenden');
    expect(mikroBeimDruecken('spricht')).toBe('beenden');
    for (const l of ['schreibt', 'aus', 'unbekannt'] as const) expect(mikroBeimDruecken(l)).toBe('nichts');
  });
  it('kurz getippt läuft die Aufnahme weiter, gehalten endet sie beim Loslassen', () => {
    expect(mikroBeimLoslassen(80)).toBe('weiter');
    expect(mikroBeimLoslassen(HALTEN_AB_MS - 1)).toBe('weiter');
    expect(mikroBeimLoslassen(HALTEN_AB_MS)).toBe('fertig');
    expect(mikroBeimLoslassen(4000)).toBe('fertig');
  });
  it('jede Lage hat ein Wort, das sagt, was der nächste Tipp tut', () => {
    for (const l of ['unbekannt', 'aus', 'bereit', 'hoert', 'spricht', 'schreibt'] as const) expect(mikroWort(l).length).toBeGreaterThan(5);
    expect(mikroWort('bereit')).toBe('Sprechen');
    expect(mikroWort('hoert')).toMatch(/tippen/);
  });
  it('Berechtigung und Fehler stehen in einfachen Worten da — mit dem Weg je Gerät', () => {
    expect(MIKRO_ERSTES_MAL).toMatch(/erlauben/);
    expect(MIKRO_ERSTES_MAL).toMatch(/sofort gelöscht/);
    expect(MIKRO_AUS_TEXT).toMatch(/Tastatur/);
    expect(geraetAus('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)')).toBe('ios');
    expect(geraetAus('Mozilla/5.0 (Linux; Android 15; Pixel 9)')).toBe('android');
    expect(geraetAus('Mozilla/5.0 (Macintosh)')).toBe('sonst');
    expect(mikroHilfe('', 'ios')).toBeNull();
    const ios = mikroHilfe('Mikrofon nicht erlaubt — im Browser freigeben.', 'ios')!;
    expect(ios.titel).toMatch(/nicht erlaubt/);
    expect(ios.text).toMatch(/Einstellungen/);
    expect(ios.text).toMatch(/Tippen geht immer/);
    expect(mikroHilfe('Mikrofon nicht erlaubt — im Browser freigeben.', 'android')!.text).toMatch(/Berechtigungen/);
    expect(mikroHilfe('Ich habe nichts gehört.', 'ios')!.titel).toMatch(/nichts gehört/);
    expect(mikroHilfe('Keine Verbindung.', 'ios')!.titel).toBe('Keine Verbindung');
    // Unbekanntes wird nie verschluckt.
    expect(mikroHilfe('Etwas ganz anderes', 'sonst')).toEqual({ titel: 'Sprechen ging gerade nicht', text: 'Etwas ganz anderes' });
  });
});

describe('Vorlage im Feld + gesprochener Satz', () => {
  const v = { anfang: 'Leg eine Aufgabe an: ', ende: '' };
  const k = { anfang: 'Kontakt notieren: ', ende: '\nBereite Karten vor.' };
  it('der Satz kommt zwischen Anfang und Ende — als EIN Satz', () => {
    expect(vorlageMitSatz(v, 'Leg eine Aufgabe an: ', 'Angebot nachfassen bis Freitag')).toBe('Leg eine Aufgabe an: Angebot nachfassen bis Freitag');
    expect(vorlageMitSatz(k, 'Kontakt notieren: \nBereite Karten vor.', ' eine Person von einer Firma ')).toBe('Kontakt notieren: eine Person von einer Firma\nBereite Karten vor.');
  });
  it('schon Getipptes bleibt, der Satz kommt dahinter', () => {
    expect(vorlageMitSatz(k, 'Kontakt notieren: Messe, Stand 4\nBereite Karten vor.', 'sucht Hilfe im Vertrieb')).toBe('Kontakt notieren: Messe, Stand 4 sucht Hilfe im Vertrieb\nBereite Karten vor.');
  });
  it('ohne Vorlage, mit leerem Satz oder verändertem Rahmen gilt der Satz allein', () => {
    expect(vorlageMitSatz(null, '', 'Hallo')).toBeNull();
    expect(vorlageMitSatz(v, 'Leg eine Aufgabe an: ', '   ')).toBeNull();
    expect(vorlageMitSatz(k, 'Etwas ganz anderes', 'Hallo')).toBeNull();
    expect(vorlageMitSatz(k, 'Kontakt notieren: ', 'Hallo')).toBeNull();
  });
  it('unberührt = genau Anfang + Ende im Feld', () => {
    expect(vorlageUnberuehrt(v, 'Leg eine Aufgabe an: ')).toBe(true);
    expect(vorlageUnberuehrt(v, 'Leg eine Aufgabe an: x')).toBe(false);
    expect(vorlageUnberuehrt(null, '')).toBe(false);
  });
});

describe('Tastatur: das Feld bleibt sichtbar', () => {
  it('zu, solange Fenster und sichtbarer Teil (fast) gleich hoch sind — eine Adressleiste zählt nicht', () => {
    expect(tastaturLage({ fensterHoehe: 844, sichtHoehe: 844, sichtOben: 0 }).offen).toBe(false);
    expect(tastaturLage({ fensterHoehe: 844, sichtHoehe: 844 - TASTATUR_AB_PX + 1, sichtOben: 0 }).offen).toBe(false);
  });
  it('offen: das Gespräch bekommt genau den sichtbaren Teil', () => {
    expect(tastaturLage({ fensterHoehe: 844, sichtHoehe: 508.4, sichtOben: 0 })).toEqual({ offen: true, hoehe: 508, oben: 0 });
    expect(tastaturLage({ fensterHoehe: 844, sichtHoehe: 480, sichtOben: 120.6 })).toEqual({ offen: true, hoehe: 480, oben: 121 });
  });
  it('unsinnige Messwerte gelten als zu (nie ein Gespräch mit Höhe 0)', () => {
    expect(tastaturLage({ fensterHoehe: 844, sichtHoehe: 0, sichtOben: 0 }).offen).toBe(false);
    expect(tastaturLage({ fensterHoehe: NaN, sichtHoehe: 300, sichtOben: 0 }).offen).toBe(false);
  });
});

describe('Freigaben am Handy: eine nach der anderen', () => {
  const k = (id: string, zustand: 'offen' | 'frei' | 'nein' | 'arbeit' | 'fehlgeschlagen' = 'offen') => ({ id, zustand });
  it('ohne Wahl die erste offene; gezählt wird über alle Karten des Durchgangs', () => {
    const s = blattStand([k('a', 'frei'), k('b'), k('c')], null);
    expect(s.karte?.id).toBe('b');
    expect([s.nr, s.von]).toEqual([2, 3]);
    expect(s.naechste).toBe('c');
    expect(s.vorige).toBe('a');
  });
  it('eine gerade entschiedene Karte bleibt stehen (Ergebnis, Rückgängig) — weiter geht es zur nächsten OFFENEN, reihum', () => {
    const s = blattStand([k('a'), k('b', 'frei'), k('c', 'nein')], 'b');
    expect(s.karte?.id).toBe('b');
    expect(s.naechste).toBe('a');
    expect(blattStand([k('a', 'frei'), k('b', 'frei')], 'b').naechste).toBeNull();
  });
  it('eine Kennung, die es nicht (mehr) gibt, fällt auf die erste offene; ohne offene Karte steht nichts da', () => {
    expect(blattStand([k('a'), k('b')], 'weg').karte?.id).toBe('a');
    expect(blattStand([k('a', 'frei')], null).karte).toBeNull();
    expect(blattStand([], null)).toEqual({ karte: null, nr: 0, von: 0, naechste: null, vorige: null });
  });
  it('der ganze Text zum Ausklappen: Vorher · Nachher · Betreff · Text — nichts doppelt, nichts mit „_“', () => {
    const v = kartenVolltext({ vorher: 'alt', nachher: 'neu', eingabe: { betreff: 'Unser Gespräch', text: 'Hallo,\nwie besprochen …', _an: ['x@example.invalid'], _stand: 'abc' } });
    expect(v.map(x => x.wort)).toEqual(['Vorher', 'Nachher', 'Betreff', 'Text']);
    expect(JSON.stringify(v)).not.toContain('example.invalid');
    // Was die Karte schon ganz zeigt, steht nicht noch einmal da.
    expect(kartenVolltext({ nachher: 'neu', eingabe: null }, 'neu')).toEqual([]);
    expect(kartenVolltext({ nachher: 'gleich', eingabe: { text: 'gleich' } }).length).toBe(1);
  });
  it('WÄCHTER: entschieden wird nur durch Tippen — das Blatt kennt keine Wisch- oder Zieh-Geste', () => {
    expect(FREIGABE_NUR_TIPPEN).toBe(true);
    for (const datei of ['components/os/manni/FreigabenBlatt.tsx', 'components/os/manni/FreigabeKarte.tsx']) {
      const s = quelle(datei);
      expect(s, datei).not.toMatch(/onTouch(Start|Move|End)|onPointer(Down|Move|Up)|onDrag|onWheel|onSwipe|addEventListener\('(touch|pointer|wheel)/);
    }
    // Entschieden wird über denselben Weg wie am Rechner: Route mit Stand, als Klick.
    const blatt = quelle('components/os/manni/FreigabenBlatt.tsx');
    expect(blatt).toContain("from './entscheiden'");
    expect(blatt).toContain('karteEntscheiden(k, entscheidung, per)');
    expect(blatt).not.toMatch(/karteEntscheiden\([^)]*'wort'\)/);
    expect(blatt).not.toMatch(/fetch\([^)]*method: 'POST'/);
  });
});

describe('Das Besprochene als Blatt', () => {
  const a = { href: '/os/aufgaben', titel: 'Aufgaben' }, b = { href: '/os/kalender', titel: 'Kalender' };
  it('eine neue Ansicht ersetzt, „dazu“ hängt einen Reiter an — schon offen kommt nur nach vorn', () => {
    expect(blattDazu([], a, false)).toEqual({ seiten: [a], vorn: 0 });
    expect(blattDazu([a], b, false)).toEqual({ seiten: [b], vorn: 0 });
    expect(blattDazu([a], b, true)).toEqual({ seiten: [a, b], vorn: 1 });
    expect(blattDazu([a, b], a, true)).toEqual({ seiten: [a, b], vorn: 0 });
    expect(blattDazu([], a, true)).toEqual({ seiten: [a], vorn: 0 });
  });
  it('höchstens vier Reiter — die älteste fällt weg', () => {
    let l = [a];
    for (let i = 0; i < 6; i++) l = blattDazu(l, { href: `/os/x${i}`, titel: `X${i}` }, true).seiten;
    expect(l.length).toBe(BLATT_MAX);
    expect(l.at(-1)!.href).toBe('/os/x5');
  });
  it('WÄCHTER: am Handy öffnet das Gespräch Ansichten als Blatt (kein Seitenwechsel), Zurück führt ins Gespräch', () => {
    const dock = quelle('components/os/manni/ManniDock.tsx');
    expect(dock).toContain("if (handyGespraech()) { buehneOeffnen(router, f.href, f.titel, { dazu: geoeffnet.length > 1 }); return; }");
    const huelle = quelle('components/os/manni/VisionHuelle.tsx');
    expect(huelle).toContain('aria-label="Zurück zum Gespräch"');
    expect(huelle).toContain("window.addEventListener('popstate', leeren)");
    // Der eigene Verlaufsschritt entsteht nur beim ersten Öffnen und trägt den Stand des Rahmens weiter.
    expect(huelle).toMatch(/if \(!warOffen\) \{ try \{ window\.history\.pushState\(\{ \.\.\.\(\(window\.history\.state/);
    const oeffner = quelle('components/os/manni/buehne-oeffnen.ts');
    expect(oeffner).toMatch(/export function imBlattOeffnen[\s\S]{0,200}!handyGespraech\(\)\) return false/);
  });
});

describe('Direkt erledigt → „Rückgängig“ erreichbar', () => {
  it('eine direkt angelegte eigene Aufgabe zählt; Karten, Fehlschläge und reines Lesen nicht', () => {
    expect(direktGetan([{ agent: 'create_task', ok: true }])).toBe(true);
    expect(direktGetan([{ agent: 'create_task', ok: true, gestapelt: true }])).toBe(false);
    expect(direktGetan([{ agent: 'create_task', ok: false }])).toBe(false);
    expect(direktGetan([{ agent: 'aufgaben_lage', ok: true }])).toBe(false);
    expect(direktGetan(undefined)).toBe(false);
  });
  it('WÄCHTER: der Knopf erscheint nur, wo das Gespräch den Weg dafür mitgibt (am Handy)', () => {
    const g = quelle('components/os/manni/DockGespraech.tsx');
    expect(g).toContain('{aktionen.rueckgaengig && direktGetan(z.ran) && (');
    expect(quelle('components/os/manni/ManniDock.tsx')).toContain('...(handy ? { rueckgaengig:');
  });
});

describe('Vorschläge über dem Feld', () => {
  it('je Modus höchstens vier — und jeder ist vollständig', () => {
    expect(HANDY_EINSTIEGE_MAX).toBe(4);
    for (const modus of ['business', 'privat'] as const) {
      const l = handyEinstiegeFuer(modus);
      expect(l.length, modus).toBeGreaterThan(0);
      expect(l.length, modus).toBeLessThanOrEqual(4);
      expect(new Set(l.map(e => e.id)).size).toBe(l.length);
      for (const e of l) {
        expect(e.etikett.length, e.id).toBeLessThanOrEqual(18);
        if (e.art === 'frage') expect(e.frage, e.id).toBeTruthy();
        if (e.art === 'vorlage') { expect(e.anfang, e.id).toBeTruthy(); expect(e.hinweis, e.id).toBeTruthy(); }
      }
    }
    expect(handyEinstiegeFuer(null)).toEqual(handyEinstiegeFuer('business'));
  });
  it('Business: Was steht an · Neue Aufgabe · Kontakt notieren · Freigaben; Privat ohne die Kartei der Firma', () => {
    expect(HANDY_EINSTIEGE.business.map(e => e.etikett)).toEqual(['Was steht an?', 'Neue Aufgabe', 'Kontakt notieren', 'Freigaben']);
    expect(HANDY_EINSTIEGE.privat.map(e => e.id)).not.toContain('kontakt');
  });
  it('nichts Persönliches: keine Mail-Adresse, kein Betrag, keine Rechtsform in den Texten', () => {
    const alles = JSON.stringify(HANDY_EINSTIEGE);
    expect(alles).not.toMatch(/@|€|\bGmbH\b|\bUG\b|\d{3,}/);
  });
});

// ── Die Werkzeug-Wahl für Sätze unterwegs ───────────────────────────────────────────────────────────────────────────────────────────────
const ALLE = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit', 'ansicht_zeigen', 'aktion_vorbereiten']));
const wahl = (text: string, modus: 'business' | 'privat') => manniWerkzeugWahl({ text, verfuegbar: ALLE, modus });

describe('Aufgaben per Sprache: das Werkzeug ist immer dabei', () => {
  for (const satz of ['Erinner mich morgen an den Rückruf', 'Leg eine Aufgabe an: Angebot nachfassen bis Freitag', 'Gib der Kollegin die Aufgabe, die Unterlagen zu prüfen']) {
    for (const modus of ['business', 'privat'] as const) {
      it(`${modus}: „${satz}“`, () => {
        const w = wahl(satz, modus);
        expect(w.namen).toContain('create_task');
        expect(w.namen.filter(n => n !== 'ansicht_zeigen' && n !== 'aktion_vorbereiten' && n !== 'bereich_anfordern' && n !== 'rueckfrage_stellen').length).toBeLessThanOrEqual(MANNI_GRENZE);
      });
    }
  }
});

describe('Netzwerken unterwegs: „Ich habe gerade … getroffen“', () => {
  const SAETZE = [
    'Ich habe gerade eine Person von einem Maschinenbauer getroffen, sie sucht Unterstützung im Vertrieb',
    'Hab eben auf der Messe jemanden kennen gelernt, der ein Angebot möchte',
    'Ich habe mich gerade mit einem Geschäftsführer unterhalten mit Interesse an einem Workshop',
    'Gerade mit einer Gründerin gesprochen mit viel Interesse',
  ];
  for (const satz of SAETZE) {
    it(`Business bekommt die Kartei: „${satz.slice(0, 48)}…“`, () => {
      const w = wahl(satz, 'business');
      expect(w.bereiche).toContain('vertrieb');
      // Wiedererkennung (suchen), Notiz/Einordnung/Follow-up (Vorschlag) und neu anlegen (Aktion) — alles als Karte.
      // (Trifft der Satz noch einen zweiten Bereich, teilen sich beide die Plätze — die drei hier sind immer dabei.)
      for (const n of ['crm_suche', 'crm_vorschlag', 'aktion_vorbereiten']) expect(w.namen, n).toContain(n);
    });
  }
  it('der Vorschlag „Kontakt notieren“ führt mit jedem eingesprochenen Satz in den Vertrieb', () => {
    const e = HANDY_EINSTIEGE.business.find(x => x.id === 'kontakt')!;
    const satz = vorlageMitSatz({ anfang: e.anfang!, ende: e.ende! }, `${e.anfang}${e.ende}`, 'eine Person, will nächste Woche telefonieren')!;
    expect(satz.startsWith(e.anfang!)).toBe(true);
    const w = wahl(satz, 'business');
    for (const n of ['crm_suche', 'crm_vorschlag', 'aktion_vorbereiten']) expect(w.namen, n).toContain(n);
  });
  it('„Entscheidung getroffen“ und Ähnliches ist kein Kontakt', () => {
    for (const satz of ['Wir haben eine Entscheidung getroffen', 'Die Vereinbarung getroffen haben wir gestern', 'Welche Maßnahmen getroffen wurden']) {
      expect(bereicheFuer(satz), satz).not.toContain('vertrieb');
    }
  });
  it('im Modus Privat kommt die Kartei der Firma nie mit', () => {
    const w = wahl(SAETZE[0], 'privat');
    expect(w.bereiche).not.toContain('vertrieb');
    for (const n of ['crm_suche', 'crm_vorschlag', 'kontakt_akte']) expect(w.namen, n).not.toContain(n);
  });
});

// ── Wächter: Darstellung ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
describe('WÄCHTER: der Rechner bleibt, wie er ist', () => {
  const css = quelle('app/globals.css');
  const von = css.lastIndexOf('/*', css.indexOf('Vision Control · Handy (19.12.'));
  const bis = css.lastIndexOf('/*', css.indexOf('Vision-Stil für die ganze Software', von));
  const abschnitt = css.slice(von, bis);
  it('der Abschnitt steht da, nach den übrigen Vision-Regeln (er überschreibt sie am Handy)', () => {
    expect(von).toBeGreaterThan(css.indexOf('Vision Control am Handy (18.12.'));
    expect(bis).toBeGreaterThan(von);
    expect(HANDY_MEDIEN).toBe(`(max-width: ${HANDY_MAX}px)`);
    expect(abschnitt).toContain(`@media (max-width: ${HANDY_MAX}px)`);
  });
  it('außerhalb der Handy-Abfrage stehen nur neue, eigene Klassen und Bewegungen — keine Regel für bestehende Bausteine', () => {
    const auf = abschnitt.indexOf(`@media (max-width: ${HANDY_MAX}px) {`);
    // Ende der Abfrage: die schließende Klammer am Zeilenanfang.
    const zu = abschnitt.indexOf('\n}\n', auf);
    const aussen = abschnitt.slice(0, auf) + abschnitt.slice(zu + 3);
    const regeln = aussen.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(z => z.trim()).filter(Boolean);
    for (const z of regeln) expect(z, z).toMatch(/^(\.manni-handy-blatt \{ display: none; \}|@keyframes manni-handy-|@media \(prefers-reduced-motion: reduce\) \{ \.manni-handy-blatt, \.mission-dock\[data-handy='an'\])/);
  });
  it('innerhalb gilt jede Regel nur im Vollbild-Gespräch am Handy oder für Klassen, die es nur dort gibt', () => {
    const auf = abschnitt.indexOf(`@media (max-width: ${HANDY_MAX}px) {`);
    const zu = abschnitt.indexOf('\n}\n', auf);
    const innen = abschnitt.slice(auf, zu).replace(/\/\*[\s\S]*?\*\//g, '');
    const koepfe = innen.split('\n').map(z => z.trim()).filter(z => /^[.h][^{]*[{,]$|^[.h][^{]*\{/.test(z)).map(z => z.split('{')[0]);
    expect(koepfe.length).toBeGreaterThan(10);
    for (const kopf of koepfe) for (const teil of kopf.split(',').map(t => t.trim()).filter(Boolean)) {
      expect(teil, teil).toMatch(/data-mission-chat='an'|data-manni-tastatur='an'|\.mission-dock\[data-handy='an'\]|^\.manni-handy-|^\.vision-blatt/);
    }
  });
  it('Tastatur, Notch und Home-Balken sind bedacht', () => {
    expect(abschnitt).toContain('env(safe-area-inset-top, 0px)');
    expect(abschnitt).toContain('var(--manni-sicht-hoehe, 100dvh)');
    expect(abschnitt).toContain("[data-manni-tastatur='an'] .mission-dock");
    expect(quelle('components/os/manni/HandyTeile.tsx')).toContain('window.visualViewport');
  });
  it('im Gespräch hängt jeder Handy-Zweig an `handy` — die Zweige des Rechners sind unverändert vorhanden', () => {
    const dock = quelle('components/os/manni/ManniDock.tsx');
    expect(dock).toContain('const handy = useHandyGespraech();');
    expect(dock).toContain('{!handy && <VisionModusSchalter />}');
    expect(dock).toContain('{handy && <HandySchritt modus={space} />}');
    expect(dock).toContain('{handy && blatt && <FreigabenBlatt');
    expect(dock).toContain('{!handy && blatt && (');
    // Rechner: Leertaste halten, Weckwort- und Vorlese-Knopf, „Senden“ wie bisher.
    expect(dock).toContain("if (e.key === ' ' && !eingabe && ohr.moeglich && !denkt) {");
    expect(dock).toContain('titel="Einmal sprechen (oder Leertaste halten)');
    // Dieselbe Bedingung wie das CSS: Adresse ?chat=1 UND Handybreite.
    const teile = quelle('components/os/manni/HandyTeile.tsx');
    expect(teile).toMatch(/export function useHandyGespraech[\s\S]{0,400}useMedien\(HANDY_MEDIEN\)[\s\S]{0,200}get\('chat'\) === '1'/);
  });
  it('eine Kopfzeile statt zweier: die alte Leiste über dem Gespräch gibt es nicht mehr, das Brain steht im Menü', () => {
    expect(quelle('components/os/manni/MissionStart.tsx')).not.toContain('className="mission-handy-leiste"');
    const teile = quelle('components/os/manni/HandyTeile.tsx');
    expect(teile).toMatch(/export function HandyMenue[\s\S]*<VisionModusSchalter \/>/);
    expect(teile).toContain('aria-label="Zur Übersicht"');
  });
  it('am Handy folgt die Akte nicht von selbst — die Leiste unter der Bühne liest dort gar nicht', () => {
    expect(quelle('components/os/manni/SchrittLeiste.tsx')).toContain('useAblauf(modus, !handy)');
    // Die Schritt-Karte nimmt die Ergebnis-Knöpfe unverändert (kein eigener Schreibweg).
    const teile = quelle('components/os/manni/HandyTeile.tsx');
    expect(teile).toContain('<SchrittZuege key=');
    expect(teile).not.toMatch(/method: 'POST'/);
  });
});

describe('WÄCHTER: Design-Standard am Handy', () => {
  const DATEIEN = ['components/os/manni/HandyTeile.tsx', 'components/os/manni/FreigabenBlatt.tsx'];
  it('jedes Tippziel ist mindestens 44 px hoch', () => {
    for (const d of DATEIEN) {
      const hoehen = [...quelle(d).matchAll(/minHeight: (\d+)/g)].map(m => Number(m[1]));
      expect(hoehen.length, d).toBeGreaterThan(1);
      for (const h of hoehen) expect(h, `${d}: minHeight ${h}`).toBeGreaterThanOrEqual(44);
    }
    // Der Mikrofon-Knopf ist die größte Fläche der Zeile.
    expect(quelle('components/os/manni/HandyTeile.tsx')).toContain('minWidth: 52, minHeight: 52');
  });
  it('keine Farb-Literale in den Bausteinen — Farben kommen aus den Token', () => {
    for (const d of DATEIEN) expect(quelle(d), d).not.toMatch(/#[0-9A-Fa-f]{3,8}\b|rgba?\(/);
  });
  it('das Eingabefeld hat 16 px (kein Zoom beim Antippen am iPhone)', () => {
    expect(quelle('components/os/manni/ManniDock.tsx')).toMatch(/<textarea ref=\{feld\}[\s\S]{0,900}fontSize: 16/);
  });
  it('Bilder werden nicht „gelesen“: kein Baustein behauptet eine Texterkennung für Visitenkarten', () => {
    for (const d of [...DATEIEN, 'lib/manni/einstiege.ts']) expect(quelle(d), d).not.toMatch(/Visitenkarte|Texterkennung|OCR|scannen/i);
  });
});
