// ─── Bühnen-Fassung einer Seite (`?fenster=1`) — Wächter (18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ────────────────────────────────────
// Mit `?fenster=1` zeigt eine Seite NUR ihren Inhalt — eingebettet in die Bühne UND direkt geöffnet, ohne Aufblitzen. Der Test hält fest:
//   · die Marke allein genügt (vorher: nur im iframe und erst nach der Hydration),
//   · der Rahmen wird schon auf dem Server nicht gebaut (HTML ohne Leiste, Kopf, Manni, Hinweise) und die Hülle trägt das Merkmal,
//   · der Software-Rahmen hängt JEDES Rahmen-Teil daran, der Inhalt (`children`) bleibt immer,
//   · die Regeln in app/globals.css greifen an Hülle und <html>, der zweite Titel-Block fällt nur weg, wenn der Rahmen ihn trägt,
//   · `fenster` ist reine Darstellung: weder Middleware noch Zugang noch eine Route liest den Parameter — an Rechten ändert er nichts.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

let abfrage = '';
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(abfrage), usePathname: () => '/os/aufgaben', useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));

import { fensterAdresse, fensterMarke, rahmenTraegtTitel, imFenster } from '@/components/os/manni/fenster';
import { OsHuelle, NurMitRahmen } from '@/components/os/BuehnenFassung';

const wurzel = process.cwd();
const lies = (rel: string) => readFileSync(path.join(wurzel, rel), 'utf8');
const q = (s: string) => new URLSearchParams(s);

afterEach(() => { abfrage = ''; vi.unstubAllGlobals(); });

describe('Adresse und Marke (rein)', () => {
  it('fensterAdresse setzt die Marken einmal, behält Abfrage und Anker', () => {
    expect(fensterAdresse('/os/aufgaben')).toBe('/os/aufgaben?fenster=1&rahmen=1');
    expect(fensterAdresse('/os/finanzen?s=rechnungen&space=business#fristen')).toBe('/os/finanzen?s=rechnungen&space=business&fenster=1&rahmen=1#fristen');
    expect(fensterAdresse('/os/aufgaben?fenster=1&rahmen=1')).toBe('/os/aufgaben?fenster=1&rahmen=1');
    expect(fensterAdresse('/os/aufgaben?rahmen=1', { titelImRahmen: false })).toBe('/os/aufgaben?fenster=1');
    // Eine Datensatz-Adresse der Bühne bleibt vollständig (Kennung mit Sonderzeichen).
    const akte = fensterAdresse('/os/markttraktion?s=kontakte&a=akte&k=c-1');
    expect(q(akte.split('?')[1]).get('k')).toBe('c-1');
  });
  it('die Marke ist genau `fenster=1`; der Titel im Rahmen zählt nur zusammen mit ihr', () => {
    expect(fensterMarke(q('fenster=1'))).toBe(true);
    expect(fensterMarke(q('fenster=0'))).toBe(false);
    expect(fensterMarke(q('fenster=true'))).toBe(false);
    expect(fensterMarke(q(''))).toBe(false);
    expect(fensterMarke(null)).toBe(false);
    expect(rahmenTraegtTitel(q('fenster=1&rahmen=1'))).toBe(true);
    expect(rahmenTraegtTitel(q('rahmen=1'))).toBe(false);
    expect(rahmenTraegtTitel(q('fenster=1'))).toBe(false);
  });
  it('imFenster: die Marke genügt — auch direkt geöffnet (nicht eingebettet)', () => {
    const fenster = (suche: string, eingebettet: boolean) => { const w: Record<string, unknown> = { location: { search: suche } }; w.self = w; w.top = eingebettet ? {} : w; vi.stubGlobal('window', w); };
    fenster('?fenster=1', false);
    expect(imFenster()).toBe(true);
    fenster('?fenster=1&space=business', true);
    expect(imFenster()).toBe(true);
    fenster('?space=business', false);
    expect(imFenster()).toBe(false);
    fenster('', false);
    expect(imFenster()).toBe(false);
  });
});

describe('Schon auf dem Server: kein Rahmen im HTML', () => {
  const seite = () => renderToStaticMarkup(createElement(OsHuelle, { style: { display: 'flex' } },
    createElement(NurMitRahmen, null, createElement('nav', { className: 'leiste-desktop' }, 'LEISTE')),
    createElement('main', null, createElement(NurMitRahmen, null, createElement('header', { className: 'wachstum-kopf' }, 'KOPF')), 'INHALT'),
    createElement(NurMitRahmen, null, createElement('div', { className: 'zoe-fab' }, 'KUGEL'))));
  it('ohne Marke: alles da, kein Merkmal', () => {
    const html = seite();
    for (const t of ['LEISTE', 'KOPF', 'KUGEL', 'INHALT']) expect(html, t).toContain(t);
    expect(html).toContain('class="os-shell"');
    expect(html).not.toContain('data-fenster');
  });
  it('mit `?fenster=1`: nur der Inhalt, die Hülle trägt das Merkmal — der Titel bleibt, solange kein Rahmen ihn trägt', () => {
    abfrage = 'fenster=1&space=business';
    const html = seite();
    expect(html).toContain('INHALT');
    for (const t of ['LEISTE', 'KOPF', 'KUGEL', 'leiste-desktop', 'wachstum-kopf', 'zoe-fab']) expect(html, t).not.toContain(t);
    expect(html).toContain('data-fenster="an"');
    expect(html).not.toContain('data-fenster-titel');
  });
  it('mit `&rahmen=1`: zusätzlich „Titel aus“', () => {
    abfrage = 'fenster=1&rahmen=1';
    expect(seite()).toContain('data-fenster-titel="aus"');
    abfrage = 'rahmen=1';
    expect(seite()).not.toContain('data-fenster');
  });
});

describe('Software-Rahmen (app/os/layout.tsx)', () => {
  const layout = lies('app/os/layout.tsx');
  /** Steht dieses Bauteil innerhalb eines `<NurMitRahmen>`-Blocks? */
  const imRahmenBlock = (bauteil: string) => {
    const i = layout.indexOf(`<${bauteil}`);
    if (i < 0) return false;
    const davor = layout.slice(0, i);
    return (davor.match(/<NurMitRahmen>/g) ?? []).length > (davor.match(/<\/NurMitRahmen>/g) ?? []).length;
  };
  it('jedes Rahmen-Teil hängt an der Bühnen-Fassung', () => {
    for (const b of ['ManniDock />', 'Leiste />', 'Kopf />', 'MissionInstrumente />', 'MissionRaster />', 'MissionRechts />', 'ManniPanelAusserMission />', 'Schnellsuche />', 'IdeeErfassen />', 'Mitarbeit />', 'NetzwerkenPopup />', 'Willkommen ', 'UpdateHinweis />']) {
      expect(imRahmenBlock(b), b).toBe(true);
    }
  });
  it('der Inhalt der Seite steht nie in einem Rahmen-Block, die Hülle ist die Bühnen-Hülle', () => {
    // `{children}` kommt zweimal vor (private Instanz, Software) — keiner davon in `NurMitRahmen`.
    let ab = 0;
    for (;;) {
      const i = layout.indexOf('{children}', ab);
      if (i < 0) break;
      const davor = layout.slice(0, i);
      expect((davor.match(/<NurMitRahmen>/g) ?? []).length).toBe((davor.match(/<\/NurMitRahmen>/g) ?? []).length);
      ab = i + 1;
    }
    expect(ab).toBeGreaterThan(0);
    expect(layout).toContain('<OsHuelle');
    expect(layout).not.toMatch(/<div className="os-shell"/);
    // Die Wache (Konto, Sitzung) läuft VOR allem — unabhängig von der Fassung.
    expect(layout.indexOf("await wache('/os')")).toBeGreaterThan(0);
    expect(layout.indexOf("await wache('/os')")).toBeLessThan(layout.indexOf('<OsHuelle'));
  });
});

describe('Regeln (app/globals.css)', () => {
  const css = lies('app/globals.css');
  it('alle Rahmen-Klassen fallen in der Fassung weg — an der Hülle wie am <html>', () => {
    const block = css.slice(css.indexOf('/* Bühnen-Fassung einer Seite'));
    for (const k of ['.leiste-desktop', '.leiste-mobil', '.wachstum-kopf', '.zoe-fab', '.zoe-fenster', '.os-mitarbeit', '.mission-dock', '.mission-rechts', '.mission-instrumente', '.mission-raster']) {
      expect(block, k).toContain(`[data-fenster='an'] ${k}`);
    }
    // Kein Selektor hängt mehr NUR am <html> (das Merkmal steht vom Server an der Hülle).
    expect(css).not.toMatch(/html\[data-fenster='an'\] \./);
    expect(block).toMatch(/\.os-shell\[data-fenster='an'\] \{[^}]*--os-ablage: 0px/);
  });
  it('der zweite Titel-Block fällt nur weg, wenn der Rahmen den Titel trägt — über den Baustein `Seite`, ohne Umbau einzelner Seiten', () => {
    expect(css).toContain("[data-fenster-titel='aus'] .ui-seite > .ui-kopf > .ui-kopf-text { display: none; }");
    expect(css).not.toMatch(/\[data-fenster='an'\] \.ui-kopf/);
    const baustein = lies('components/os/ui/flaechen.tsx');
    expect(baustein).toContain('className="ui-kopf-text"');
    expect(baustein).toContain('className="ui-kopf-aktion"');
  });
});

describe('Sicherheit: `fenster` ist nur Darstellung', () => {
  const dateien = (ordner: string, aus: string[] = []): string[] => {
    for (const n of readdirSync(path.join(wurzel, ordner))) {
      const rel = path.join(ordner, n);
      if (statSync(path.join(wurzel, rel)).isDirectory()) dateien(rel, aus);
      else if (/\.(ts|tsx|mjs)$/.test(n)) aus.push(rel);
    }
    return aus;
  };
  it('Middleware, Zugang und Routen lesen den Parameter nie', () => {
    const liest = /get\(\s*['"](?:fenster|rahmen)['"]\s*\)|FENSTER_PARAMETER|RAHMEN_PARAMETER|fensterMarke|rahmenTraegtTitel|useBuehnenFassung/;
    for (const f of ['middleware.ts', ...dateien('lib/zugang'), ...dateien('app/api')]) expect(liest.test(lies(f)), f).toBe(false);
  });
  it('die Marke wird nur an zwei Stellen gelesen: dem Hook und den Rahmen-Bausteinen', () => {
    const liest = /useBuehnenFassung|fensterMarke\(|FENSTER_PARAMETER/;
    const treffer = [...dateien('components'), ...dateien('app'), ...dateien('hooks'), ...dateien('lib')].filter(f => liest.test(lies(f))).sort();
    expect(treffer).toEqual(['components/os/BuehnenFassung.tsx', 'components/os/manni/fenster.ts']);
  });
  it('eine eingebettete Adresse bleibt eine eigene Seite unter /os (nie eine fremde Adresse)', () => {
    const quelle = lies('components/os/manni/fenster.ts');
    expect(quelle).toMatch(/const eigen = \(href: string\) => \/\^\\\/os/);
    expect(lies('next.config.mjs')).toContain("frame-ancestors 'self'");
  });
});
