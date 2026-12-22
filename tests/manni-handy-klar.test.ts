// Vision Control am Handy, klar (22.12., Kevin: „Am Handy muss das ganze auch laufen, einfacher … nicht Masse, das Wichtigste klar“).
// Statische Wächter: das Gespräch ist die Hauptsache (Kopf = Manni klein + Schalter kompakt), die Ruhe ist klein und „Mit … sprechen“ immer
// erreichbar, Ergebnisse liegen als EIN Blatt von unten — und der Rechner bleibt, wie er ist (alles Neue nur ≤ 720 px).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HANDY_MAX } from '@/components/os/manni/handy';

const quelle = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const ohneKommentare = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

describe('Kopfzeile des Gesprächs: Manni klein + Schalter Business/Privat kompakt', () => {
  const teile = ohneKommentare(quelle('components/os/manni/HandyTeile.tsx'));
  const kopf = teile.slice(teile.indexOf('export function HandyKopf('), teile.indexOf('export function HandyMenue('));
  it('der Kopf trägt den kompakten Schalter, die Zahl der Freigaben und das Menü — keinen Zurück-Pfeil mehr', () => {
    expect(kopf).toContain('<VisionModusKurz />');
    expect(kopf).toContain('aria-label="Menü des Gesprächs"');
    expect(kopf).not.toContain('Zur Übersicht');
    expect(kopf).not.toContain('onZurueck');
    // Ein Fehler (offline) steht ganz lesbar in einer eigenen Zeile, nicht abgeschnitten neben dem Schalter.
    expect(kopf).toMatch(/\{achtung && <div role="status"/);
  });
  it('„Zur Übersicht“ steht im Menü', () => {
    const menue = teile.slice(teile.indexOf('export function HandyMenue('));
    expect(menue).toContain('aria-label="Zur Übersicht"');
    expect(menue).toContain('onClick={onUebersicht}');
    expect(quelle('components/os/manni/ManniDock.tsx')).toContain('onUebersicht={() => { setMenue(false); router.push(WEG.manni(space)); }}');
  });
  it('der kompakte Schalter: nur per Tippen, bleibt im Gespräch, 44 px, „nur Business“ ohne Wahl', () => {
    const s = ohneKommentare(quelle('components/os/manni/VisionModusSchalter.tsx'));
    const kurz = s.slice(s.indexOf('export function VisionModusKurz('));
    expect(kurz).toContain('router.push(WEG.manniChat(m));');
    expect(kurz).toContain('if (nurBusiness) return null;');
    expect(kurz).toMatch(/minHeight: 44, minWidth: 44/);
    expect(kurz).not.toMatch(/useEffect|addEventListener|keydown/);
    // Der Schalter des Rechners bleibt unverändert (führt in die Ruhe des neuen Modus).
    expect(s.slice(0, s.indexOf('export function VisionModusKurz('))).toContain('router.push(WEG.manni(m));');
  });
});

describe('Ruhe am Handy: klein, und „Mit … sprechen“ immer erreichbar', () => {
  const s = ohneKommentare(quelle('components/os/manni/MissionStart.tsx'));
  it('Manni am Handy klein — die Größen am Rechner unverändert', () => {
    expect(s).toContain("groesse={handy ? 96 : gross ? 300 : 220}");
  });
  it('der Einstieg ist eine Zeile mit der Hauptaktion und der Zahl der Freigaben', () => {
    expect(s).toMatch(/className="mission-handy"[^>]*><div className="vision-handy-einstieg">/);
  });
});

describe('CSS: alles Neue nur am Handy, Desktop bit-gleich', () => {
  const css = quelle('app/globals.css');
  const von = css.lastIndexOf('/*', css.indexOf('Vision Control · Handy, klar (22.12.'));
  const abschnitt = css.slice(von);
  const auf = abschnitt.indexOf(`@media (max-width: ${HANDY_MAX}px) {`);
  const zu = abschnitt.indexOf('\n}\n', auf);
  const innen = abschnitt.slice(auf, zu);
  it('der Abschnitt steht am Ende (überschreibt die älteren Handy-Regeln) und hat seine Abfrage', () => {
    expect(von).toBeGreaterThan(css.indexOf('Vision Control · Handy (19.12.'));
    expect(auf).toBeGreaterThan(0);
    expect(zu).toBeGreaterThan(auf);
  });
  it('außerhalb der Abfrage nur die zwei neuen Klassen', () => {
    const aussen = (abschnitt.slice(0, auf) + abschnitt.slice(zu + 3)).replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map(z => z.trim()).filter(Boolean);
    expect(aussen).toEqual(['.vision-handy-einstieg { display: flex; align-items: center; gap: 8px; }', '.vision-blatt-hinter { display: none; }']);
  });
  it('„Mit … sprechen“ fest über der Handy-Leiste, mit sicheren Rändern; die doppelte Kugel entfällt', () => {
    expect(innen).toMatch(/\.vision-ruhe \.vision-handy-einstieg \{[\s\S]*position: fixed;[\s\S]*bottom: var\(--os-leiste-handy, 0px\)/);
    expect(innen).toContain('env(safe-area-inset-left, 0px)');
    expect(innen).toContain('body:has(.vision-handy-einstieg) .zoe-fab { display: none !important; }');
    // Der Satz „… links“ passt am Handy nicht.
    expect(innen).toContain('.vision-ruhe .vision-hinweis { display: none; }');
    const gruss = Number(/\.vision-ruhe \.vision-gruss \{ font-size: (\d+)px; \}/.exec(innen)?.[1]);
    expect(gruss).toBeLessThanOrEqual(32);
  });
  it('Ergebnisse: EIN Blatt von unten, oben ein gedimmter Streifen, ein Tipp darauf schließt', () => {
    expect(innen).toMatch(/\.vision-blatt \{ top: calc\(env\(safe-area-inset-top, 0px\) \+ \d+px\); border-radius: 20px 20px 0 0;/);
    expect(innen).toContain('.vision-blatt-hinter { display: block; position: fixed; inset: 0; z-index: 89;');
    const huelle = ohneKommentare(quelle('components/os/manni/VisionHuelle.tsx'));
    expect(huelle).toContain('<div className="vision-blatt-hinter" onClick={schliessen} aria-hidden />');
    // Höchstens eine Ansicht vorn, weitere als Reiter (unverändert).
    expect(huelle).toContain('role="tablist" aria-label="Geöffnete Ansichten"');
  });
});

describe('Eingabe am Handy (Design-Standard)', () => {
  it('Feld 16 px, Mikrofon und Senden ≥ 52 px, Mikrofon fest unten über sicheren Rändern bzw. der Tastatur', () => {
    const dock = quelle('components/os/manni/ManniDock.tsx');
    expect(dock).toMatch(/<textarea ref=\{feld\}[\s\S]{0,900}fontSize: 16/);
    expect(dock).toMatch(/type="submit"[^\n]{0,120}minHeight: 52/);
    expect(quelle('components/os/manni/HandyTeile.tsx')).toContain('minWidth: 52, minHeight: 52');
    const css = quelle('app/globals.css');
    expect(css).toContain("[data-manni-tastatur='an'] .mission-dock");
    expect(css).toContain('var(--manni-sicht-hoehe, 100dvh)');
  });
});
