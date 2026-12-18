// ─── Design-Standard · Kern (03.10., DESIGN_STANDARD.md › Umgestellt: Kern) ─────
// Globale Shell (Kopf, Leiste, Manni-Fenster), Aufgaben, Kalender und Inbox hängen an den gemeinsamen Bausteinen aus components/os/ui.
// Der Test hält fest, was umgestellt wurde — und dass nichts zurückfällt (kleine Tippziele, alte Importe, Mini-Schrift).
import { describe, it, expect, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { FADEN_FARBEN, LEUCHT } from '@/lib/make-one/design';
import { bezugNachListe, bezugVonAufgabe } from '@/lib/aufgaben/ziel-bezug';
import { zielFarben } from '@/lib/lichtfaeden/modell';
import { meilensteinListeId } from '@/lib/planung/meilenstein-aufgaben';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, replace: () => {}, back: () => {} }), useSearchParams: () => new URLSearchParams(), usePathname: () => '/os/aufgaben' }));

const h = (c: unknown, props: unknown, ...kids: unknown[]) => createElement(c as never, props as never, ...(kids as never[]));
const wurzel = path.resolve(__dirname, '..');
const lies = (p: string) => readFileSync(path.join(wurzel, p), 'utf8');
function dateien(dir: string, ende = /\.tsx$/): string[] {
  return readdirSync(path.join(wurzel, dir)).flatMap(n => {
    const rel = `${dir}/${n}`;
    return statSync(path.join(wurzel, rel)).isDirectory() ? dateien(rel, ende) : ende.test(n) ? [rel] : [];
  });
}

/** Rasterzellen (Zeitraster, Monat, Jahr, 4 Tage): dichte Fläche, der Block ist das Tippziel, Schrift mindestens 12 px. */
const RASTER = ['Zeitraster', 'Monat', 'Jahr', 'VierTage'].map(n => `components/os/kalender/${n}.tsx`);
const BEREICH = [
  ...dateien('components/os/aufgaben'), ...dateien('components/os/kalender'), ...dateien('components/os/inbox'),
  'components/os/KalenderAufgabenSchalter.tsx', // AufgabenView/AufgabenBoard (alter Bau /os/aufgaben/board) sind seit 08.10. weg
];
const SHELL = ['components/os/Kopf.tsx', 'components/os/Leiste.tsx', 'components/os/Glocke.tsx', 'components/os/ManniPanel.tsx'];
/** Ohne eigene schlank-Importe (auch der Zeitstrahl — Achsenbeschriftung darf aber klein bleiben wie Rasterzellen). */
const OHNE_SCHLANK = [...SHELL, 'components/os/Zeitstrahl.tsx'];

describe('Aufgaben, Kalender und Inbox hängen am Standard', () => {
  it('der Bereich hat die erwarteten Dateien', () => { expect(BEREICH.length).toBeGreaterThanOrEqual(60); });

  it('keine Datei holt Bausteine mehr aus schlank.tsx (alles über ui) — auch die Shell nicht (Kopf, Leiste, Glocke, Manni, Zeitstrahl)', () => {
    expect([...BEREICH, ...OHNE_SCHLANK].filter(f => /from '(\.\.\/|\.\/)+schlank'/.test(lies(f)))).toEqual([]);
  });

  it('Handy/Spalten: EIN Hook (ui/medien.ts) — kein hooks/useHandy, kein eigenes matchMedia für die Breite in ui/ und der Shell', () => {
    expect(() => lies('hooks/useHandy.ts')).toThrow();
    // Ein eigener Breiten-Hook = matchMedia(…width…) mit Hörer auf 'change'.
    const breite = /matchMedia\([^)]*width[^)]*\)[\s\S]{0,240}addEventListener\('change'/;
    const fremd = [...dateien('components/os/ui', /\.tsx?$/), ...OHNE_SCHLANK, 'components/os/crm/Akte.tsx', 'components/os/crm/SchnellErfassen.tsx', 'components/os/crm/quali/hilfen.ts']
      .filter(f => !f.endsWith('ui/medien.ts') && breite.test(lies(f)));
    expect(fremd).toEqual([]);
  });

  it('Manni: „Normalgröße“ wird über eine Klasse versteckt, nicht über den title-Text', () => {
    const css = lies('app/globals.css');
    expect(css).not.toContain('[title="Normalgröße"]');
    expect(css).toContain('.zoe-normalgroesse { display: none !important; }');
    expect(lies('components/os/ManniPanel.tsx')).toContain('className="zoe-normalgroesse"');
  });

  it('Fließtext steht nicht unter 13 px — außer Beschriftungen in Großbuchstaben', () => {
    const funde: string[] = [];
    for (const f of [...BEREICH.filter(x => !RASTER.includes(x)), ...SHELL]) {
      lies(f).split('\n').forEach((z, i) => { if (/fontSize: (10|10\.5|11|11\.5|12|12\.5)(?![\d.])/.test(z) && !/uppercase|MIKRO|TYP\.mikro/.test(z)) funde.push(`${f}:${i + 1}`); });
    }
    expect(funde).toEqual([]);
  });

  it('Rasterzellen gehen nicht unter 12 px', () => {
    const funde: string[] = [];
    for (const f of RASTER) lies(f).split('\n').forEach((z, i) => { if (/fontSize: (9|10|10\.5|11|11\.5)(?![\d.])/.test(z) && !/uppercase|MIKRO/.test(z)) funde.push(`${f}:${i + 1}`); });
    expect(funde).toEqual([]);
  });

  it('Seitenkopf über den Baustein Seite (kein eigenes h1)', () => {
    expect(BEREICH.filter(f => /<h1[ >]/.test(lies(f)))).toEqual([]);
  });

  it('Schließen, Entfernen und Hinweis-Kreuze sind SymbolKnöpfe (40/44 px), keine nackten ×/✕-Knöpfe', () => {
    const funde = BEREICH.filter(f => />\s*[×✕]\s*<\/button>/.test(lies(f)));
    expect(funde).toEqual([]);
  });

  it('Abhaken-Kreise haben echte Trefferfläche (HakenZiel) in Baum, Detail, Überblick, Akte, Notiz, Kalender', () => {
    for (const f of ['components/os/aufgaben/BaumAnsicht.tsx', 'components/os/aufgaben/AufgabeDetail.tsx', 'components/os/aufgaben/Ueberblick.tsx', 'components/os/aufgaben/AufgabenAkte.tsx', 'components/os/kalender/aufgaben.tsx', 'components/os/kalender/AufgabenModus.tsx']) {
      const t = lies(f);
      expect(t, f).toContain('<HakenZiel ');
      expect(t, f).not.toMatch(/<Haken /);
    }
  });
});

describe('Bausteine HakenZiel und SymbolKnopf', () => {
  it('HakenZiel: Knopf mit 44-px-Fläche, sichtbares 24-px-Feld, sagt Zustand und Titel', async () => {
    const { HakenZiel } = await import('@/components/os/ui');
    const offen = renderToStaticMarkup(h(HakenZiel, { an: false, onChange: () => {}, label: 'Steuer' }));
    expect(offen).toContain('ui-haken-ziel');
    expect(offen).toContain('aria-pressed="false"');
    expect(offen).toContain('als erledigt markieren');
    expect(offen).toContain('width:24px');
    expect(renderToStaticMarkup(h(HakenZiel, { an: true, onChange: () => {} }))).toContain('✓');
  });

  it('SymbolKnopf: Pflicht-Beschriftung, getrennt vom Nachbarn, Gefahr rot', async () => {
    const { SymbolKnopf } = await import('@/components/os/ui');
    const x = renderToStaticMarkup(h(SymbolKnopf, { ariaLabel: 'Löschen', gefahr: true }, '✕'));
    expect(x).toContain('aria-label="Löschen"');
    expect(x).toContain('ui-symbol');
    expect(x).toContain(LEUCHT.kritisch);
    expect(renderToStaticMarkup(h(SymbolKnopf, { ariaLabel: 'Weg', eingebettet: true }, '×'))).toContain('ui-symbol-ein');
  });

  it('globals.css kennt die Ziele: Haken, Symbole, Kopf-Kreise, Monatsblatt, Manni-Fenster', () => {
    const css = lies('app/globals.css');
    for (const k of ['.ui-haken-ziel', '.ui-symbol', '.ui-symbole', '.kopf-rund', '.kopf-space', '.ui-monat-punkte', '.ui-mini-monat', '.ui-ziel-text']) expect(css, k).toContain(k);
    expect(css).toMatch(/\.kopf-rund \{ width: 40px; height: 40px;/);
    expect(css).toMatch(/\.zoe-fenster \{ right: 8px !important; width: calc\(100vw - 16px\) !important;/);
  });
});

describe('Globale Shell', () => {
  // 08.10. (Aufräumen Etappe 1): der Kopf trägt nur Space-Schalter, Suche, Glocke, Fokus — kein Index-Schalter mehr (eigene Zeile am Handy fällt weg).
  it('Kopf: runde Knöpfe über .kopf-rund (kein festes 34 px mehr), Space-Schalter statt Index-Schalter', () => {
    const k = lies('components/os/Kopf.tsx');
    expect(k).not.toMatch(/width: 34/);
    expect(k).toContain('className="kopf-rund"');
    expect(k).toContain('className="kopf-space"');
    expect(k).not.toContain('kopf-index-zeile');
    expect(lies('components/os/Glocke.tsx')).toContain('kopf-rund');
  });

  // Nachbesserung 08.10.: unten fünf Einträge; „Menü“ leuchtet bei offenem Blatt oder auf einem Punkt der Leiste, der unten nicht steht (N3 sinngemäß).
  it('Leiste unten: Menü leuchtet nur auf Seiten der Leiste ohne eigenen Knopf und trägt den offenen Blattkasten mit', () => {
    const l = lies('components/os/Leiste.tsx');
    // Seit 22.10. abends gehört Netzwerken zu Business (Punkt Markttraktion) — dort leuchtet unten nur „Netzwerken“, nicht zusätzlich „Menü“.
    // Private Instanz (27.11.): dort gilt die eigene Handy-Leiste (HANDY_LEISTE_PRIVAT), sonst unverändert Heute · Inbox · Manni.
    expect(l).toContain("an: offen || einstellungenAn || (!!punktAn && !netzwerkenAn && !aufgabenAn && !(instanzArt() === 'privat' ? HANDY_LEISTE_PRIVAT as readonly string[] : ['Heute', 'Inbox', 'Manni']).includes(punktAn.label))");
    expect(l).not.toContain("an: space === s.id && pfad !== '/os'");
  });

  it('Blatt und Leistenzeilen: Tippziele, Typo-Stufen aus den Token', () => {
    const l = lies('components/os/Leiste.tsx');
    expect(l).toContain('minHeight: 44');
    expect(l).toContain('fontSize: TYP.body');
    expect(l).toContain('fontSize: TYP.bedien');
  });

  it('Manni-Fenster: Breite und Höhe ziehen den Rand ab (nicht mehr 6 px links abgeschnitten)', () => {
    const z = lies('components/os/ManniPanel.tsx');
    expect(z).toContain('calc(100vw - ${fenster.right + 8}px)');
    expect(z).not.toContain('calc(100vw - 16px))`, height');
  });
});

describe('Ziel-Bezug (Aufgabe → Meilenstein → Ziel)', () => {
  const ziele = [
    { id: 'z2', titel: 'B-Ziel', space: 'business' as const, rang: 2 },
    { id: 'z1', titel: 'A-Ziel', space: 'business' as const, rang: 1 },
    { id: 'zp', titel: 'Fit', space: 'privat' as const, rang: 1 },
    { id: 'zx', titel: 'Fertig', space: 'business' as const, rang: 3, erledigt: true },
  ];
  it('Farbregel (lib/lichtfaeden/modell.ts, NUR serverseitig genutzt): je Space nach Rang durch FADEN_FARBEN', () => {
    const f = zielFarben(ziele);
    expect(f.get('z1')).toBe(FADEN_FARBEN.business[0]);
    expect(f.get('z2')).toBe(FADEN_FARBEN.business[1]);
    expect(f.get('zp')).toBe(FADEN_FARBEN.privat[0]);
    // Erledigte Ziele behalten ihren Platz — Farben springen beim Abhaken nicht.
    expect(f.get('zx')).toBe(FADEN_FARBEN.business[2]);
  });
  it('findet das Ziel über die Liste des Meilensteins — ohne Meilenstein-Liste kein Bezug; Farbe wie geliefert', () => {
    const farben = zielFarben(ziele);
    const karte = bezugNachListe(ziele.map(z => ({ ...z, farbe: farben.get(z.id)! })), [{ id: 'ms1', titel: 'Vorlage', zielId: 'z1' }, { id: 'ms2', titel: 'Ohne', zielId: 'gibtsnicht' }, { id: 'ms3', titel: 'Abgeleitet', abgeleitetVon: 'zp' }]);
    const b = bezugVonAufgabe({ listeId: meilensteinListeId('ms1') }, karte);
    expect(b?.zielTitel).toBe('A-Ziel');
    expect(b?.meilensteinTitel).toBe('Vorlage');
    expect(b?.farbe).toBe(farben.get('z1'));
    expect(bezugVonAufgabe({ listeId: meilensteinListeId('ms2') }, karte)).toBeNull();
    expect(bezugVonAufgabe({ listeId: meilensteinListeId('ms3') }, karte)?.zielId).toBe('zp');
    expect(bezugVonAufgabe({ listeId: 'l-normal' }, karte)).toBeNull();
    expect(bezugVonAufgabe(undefined, karte)).toBeNull();
  });
  it('ZielChip zeigt Titel und Meilenstein in der Ziel-Farbe, rein als Anzeige', async () => {
    const { ZielChip } = await import('@/components/os/ui');
    const html = renderToStaticMarkup(h(ZielChip, { bezug: { zielId: 'z1', zielTitel: 'A-Ziel', farbe: FADEN_FARBEN.business[0], meilensteinId: 'ms1', meilensteinTitel: 'Vorlage' }, mitMeilenstein: true }));
    expect(html).toContain('A-Ziel');
    expect(html).toContain('Vorlage');
    expect(html).toContain('ui-chip');
    expect(html).not.toContain('<button');
  });
  it('Aufgaben-Baum und Detail zeigen den Ziel-Chip', () => {
    expect(lies('components/os/aufgaben/BaumAnsicht.tsx')).toContain('<ZielChip');
    expect(lies('components/os/aufgaben/AufgabeDetail.tsx')).toContain('<ZielChip');
  });
});

describe('Kalender', () => {
  it('Mini-Monat: Vor-/Folgemonat als SymbolKnopf, Tage mit 40-px-Fläche und Beschriftung', () => {
    const k = lies('components/os/kalender/Kalender.tsx');
    expect(k).toContain('ariaLabel="Vormonat"');
    expect(k).toContain('ariaLabel="Folgemonat"');
    expect(k).toContain('ui-mini-monat');
    expect(k).toMatch(/minHeight: 40,/);
  });
  it('Monatsblatt: Zelle ist ein Tippziel mit Beschriftung, am Handy Punkte statt Pillen', () => {
    const m = lies('components/os/kalender/Monat.tsx');
    expect(m).toContain('role="button"');
    expect(m).toContain('ui-monat-punkte');
    expect(m).toContain('ui-monat-pillen');
  });
  it('Einstellungen: freie Tage entfernen ist ein SymbolKnopf', () => {
    expect(lies('components/os/kalender/EinstellungenBelegt.tsx')).toContain('<SymbolKnopf');
  });
});

describe('Inbox (Inbox 2, 06.10.)', () => {
  it('Gespräch bricht lange Adressen um (kein Überlauf), Vorschläge sind eine ruhige Fläche mit ganzen Knöpfen', () => {
    const g = lies('components/os/inbox/Gespraech.tsx');
    expect(g).toContain("overflowWrap: 'anywhere'");
    expect(g).toContain('aria-label="Manni schlägt vor"');
  });
  it('Antwort im Standard-Feld (`eingabe`), Meldungen als Hinweis-Karte bzw. Rückgängig-Leiste, Fehler kritisch mit Weg', () => {
    const a = lies('components/os/inbox/Antwort.tsx');
    expect(a).toContain('aria-label="Text"');
    expect(a).toContain('<Hinweis art="kritisch" rolle="alert"');
    const i = lies('components/os/inbox/InboxZwei.tsx');
    expect(i).toContain('useRueckgaengig');
    expect(i).toContain('<Hinweis art="kritisch" rolle="alert"');
    expect(i).toContain('<Leerzustand');
  });
});

describe('Praxis-Funde 04.10. (Handy-Tippziele, Kopf, Abschneiden)', () => {
  it('Tippziele ≥ 44 px: Planer-Reiter, Rückgängig, „Alle gelesen“, Sport-Kopfknöpfe, Finanzplan-Datei, Website-Login', () => {
    // Seit 22.10. abends stehen die Horizonte im Menü des Werkzeugs Planung — die Planer-Leiste trägt nur noch die Tage (ein Ziel-Stil für alle).
    expect(lies('components/os/PlanerLeiste.tsx').match(/className="planer-reiter"/g)?.length).toBe(1);
    expect(lies('app/globals.css')).toMatch(/\.planer-reiter \{ display: inline-flex !important; align-items: center; min-height: 44px;/);
    // Rückgängig: seit 04.10. EINE Leiste für alle Listen (components/os/ui/zeile-aktionen.tsx, Klasse in globals.css).
    expect(lies('components/os/planung/ZieleMeilensteine.tsx')).toMatch(/useRueckgaengig[^\n]*from '\.\.\/ui'/); // planung/Rueckgaengig.tsx ist darin aufgegangen
    expect(lies('app/globals.css')).toMatch(/\.ui-rueckgaengig-knopf \{[^}]*min-height: 44px;/);
    expect(lies('components/os/Glocke.tsx')).toMatch(/padding: '4px 10px', minHeight: 44/);
    for (const f of ['ZielePlan', 'RunningTeil', 'GymTeil', 'HyroxTeil']) expect(lies(`components/os/sport/${f}.tsx`), f).toContain('minHeight: 44, minWidth: 44');
    expect(lies('components/os/finanzplan/Einrichtung.tsx')).toMatch(/type="file"[\s\S]{0,300}minHeight: 44/);
    expect(readFileSync(path.join(wurzel, 'website/css/seite.css'), 'utf8')).toContain('.kopf .anmelden { padding: 0 12px; min-height: 44px; }');
  });
  it('Tagesplan und Produkte & Mandate hängen am Standard (ui-seite: Eingaben 16 px, Reiter 44 px am Handy)', () => {
    expect(lies('components/os/TagesplanView.tsx')).toMatch(/from '\.\/ui';/);
    // Seit 22.10. abends ohne Segmente im Kopf — Mandate · Produkte · Fulfillment stehen im Menü des Werkzeugs.
    expect(lies('components/os/mandate/ProdukteMandate.tsx')).toMatch(/import \{ Seite, (Hinweis, )?LEUCHT \} from '\.\.\/ui';/);
  });
  it('Kopf-Suche wird am schmalen Rechner nicht zerquetscht; Manni sendet nichts Leeres; Fokus-Frage nicht abgeschnitten', () => {
    expect(lies('components/os/Kopf.tsx')).toContain("flex: '1 1000 520px', minWidth: 150,");
    expect(lies('app/globals.css')).toContain('.wachstum-kopf-suche .kopf-kuerzel { display: none; }');
    expect(lies('components/os/ManniPanel.tsx')).toContain('disabled={thinking || !ask.trim()}');
    // Seit 09.10. steht die Fokus-Karte in der FokusTafel: die Frage als Text über den Feldern, im Feld nur ein kurzer Platzhalter.
    expect(lies('components/os/FokusView.tsx')).toContain('<FokusTafel');
    expect(lies('components/os/planung/FokusTafel.tsx')).toContain('lineHeight: 1.4 }}>{FOKUS_FRAGE[h]}</span>');
    expect(lies('components/os/planung/FokusTafel.tsx')).toContain("platzhalter={sicht.darfUnser ? 'gemeinsam eintragen …' : 'noch keiner gesetzt'}");
  });
});

describe('Reiter liegen immer in der wischbaren Zeile (04.10., Fund Handy-Prüfung Unternehmen)', () => {
  it('jede <Reiter>-Verwendung steht in einer .ui-reiter-zeile', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const funde: string[] = [];
    const lauf = (o: string) => { for (const n of readdirSync(o)) { const p = join(o, n); if (statSync(p).isDirectory()) lauf(p); else if (n.endsWith('.tsx') && !p.includes(join('ui', 'knoepfe'))) { const t = readFileSync(p, 'utf8'); if (/<Reiter\s+(liste|aktiv|onWahl)=/.test(t) && !t.includes('ui-reiter-zeile')) funde.push(p); } } };
    lauf('components/os');
    expect(funde).toEqual([]);
  });
});
