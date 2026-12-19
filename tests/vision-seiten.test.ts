// Vision Control › Seiten einklappen (19.12.): Gespräch links und „Wartet auf dich“ rechts lassen sich je Gerät einklappen — die Bühne
// bekommt den Platz zum Arbeiten. Nichts wird abgebaut, eine Schiene bleibt, Tasten ⌥1 · ⌥2 · ⌥0.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';

const lies = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const css = lies('app/globals.css');
const dock = lies('components/os/manni/ManniDock.tsx');
const rechts = lies('components/os/manni/MissionRechts.tsx');
const seiten = lies('components/os/manni/vision-seiten.ts');

describe('Vision Control › Seiten einklappen', () => {
  it('beide Seiten tragen Griff und Schiene, mit sagendem Namen und Zustand', () => {
    for (const [datei, seite] of [[dock, 'links'], [rechts, 'rechts']] as const) {
      expect(datei).toMatch(new RegExp(`className="vision-griff vision-griff-${seite}"`));
      expect(datei).toMatch(new RegExp(`aria-expanded=\\{!seiten\\.${seite}\\}`));
      expect(datei).toMatch(/className="vision-schiene"/);
    }
  });
  it('eingeklappt wird der Inhalt nur ausgeblendet (Gespräch und Freigaben bleiben geladen), die Schiene bleibt', () => {
    expect(css).toMatch(/\[data-vision-links='zu'\] \.mission-dock > :not\(\.vision-schiene\):not\(\.vision-griff\) \{ display: none !important; \}/);
    expect(css).toMatch(/\[data-vision-rechts='zu'\] \.mission-rechts > :not\(\.vision-schiene\):not\(\.vision-griff\) \{ display: none !important; \}/);
    // Kein bedingtes Abbauen des Gesprächs im Dock: der Verlauf hängt nie an `seiten.links`.
    expect(dock).not.toMatch(/!seiten\.links && <DockGespraech|seiten\.links \? null/);
  });
  it('je Gerät gemerkt (kein Bestand), Tasten über `code`, ⌘J klappt das Gespräch auf', () => {
    expect(seiten).toMatch(/localStorage\.setItem\(MERKER\[seite\], 'zu'\)/);
    expect(seiten).not.toMatch(/fetch\(/);
    expect(seiten).toMatch(/e\.code === 'Digit1'/);
    expect(seiten).toMatch(/e\.code === 'Digit0'/);
    expect(dock).toMatch(/key\.toLowerCase\(\) === 'j'\) \{ e\.preventDefault\(\); visionSeiteSetzen\('links', false\)/);
  });
  it('nur ein Licht zur selben Zeit (kein doppeltes WebGL), der Lichtstrom nimmt den sichtbaren Anker', () => {
    expect(dock).toMatch(/\{seiten\.links && <LichtManni/);
    expect(dock).toMatch(/\{!seiten\.links && <LichtManni/);
    expect(lies('components/os/manni/VisionHuelle.tsx')).toMatch(/querySelectorAll\('\[data-licht-anker="dock"\]'\)\)\.map\(el => el\.getBoundingClientRect\(\)\)\.find\(r => r\.width > 0\)/);
  });
  it('„weniger Bewegung“: kein Gleiten der Breite', () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\) \{ html\[data-mission='an'\] \.mission-dock, html\[data-mission='an'\] \.mission-rechts \{ transition: none; \}/);
  });
});
