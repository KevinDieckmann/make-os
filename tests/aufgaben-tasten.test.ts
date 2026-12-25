// ─── Aufgaben: Tastatur wie Linear (25.12.) — reine Regel lib/aufgaben/tasten.ts ─────────────────────────────
// Welche Taste welche Wirkung hat — und wann nichts passiert (Eingabefeld, ⌘/Strg, offenes Menü, Enter auf einem Knopf …).
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { tasteDeuten, zielArt, naechsteZeile, TASTEN, type TastenLage } from '@/lib/aufgaben/tasten';

const lage = (key: string, extra: Partial<TastenLage> = {}): TastenLage => ({ key, ziel: 'sonst', auswahl: 0, ...extra });

describe('tasteDeuten — die Wirkungen', () => {
  it('j/k und Pfeile wandern, mit Umschalt wird mit ausgewählt', () => {
    expect(tasteDeuten(lage('j'))).toBe('runter');
    expect(tasteDeuten(lage('ArrowDown'))).toBe('runter');
    expect(tasteDeuten(lage('k'))).toBe('hoch');
    expect(tasteDeuten(lage('ArrowUp'))).toBe('hoch');
    expect(tasteDeuten(lage('J', { shift: true }))).toBe('runterWaehlen');
    expect(tasteDeuten(lage('ArrowUp', { shift: true }))).toBe('hochWaehlen');
  });
  it('Enter öffnet, x wählt, e erledigt, c legt neu an', () => {
    expect(tasteDeuten(lage('Enter'))).toBe('oeffnen');
    expect(tasteDeuten(lage('x'))).toBe('auswaehlen');
    expect(tasteDeuten(lage('X'))).toBe('auswaehlen'); // Feststelltaste
    expect(tasteDeuten(lage('e'))).toBe('erledigen');
    expect(tasteDeuten(lage('c'))).toBe('neu');
  });
  it('Esc leert nur, wenn etwas ausgewählt ist — sonst bleibt Esc für Detail und Menüs', () => {
    expect(tasteDeuten(lage('Escape', { auswahl: 3 }))).toBe('leeren');
    expect(tasteDeuten(lage('Escape', { auswahl: 0 }))).toBeNull();
  });
  it('andere Tasten sind nicht unsere', () => {
    for (const k of ['a', 'z', ' ', 'Tab', 'Delete', 'Backspace', 'ArrowLeft', '?']) expect(tasteDeuten(lage(k))).toBeNull();
  });
});

describe('tasteDeuten — wann NIE', () => {
  it('nie im Eingabefeld, Textfeld, contenteditable — auch nicht Esc', () => {
    for (const k of ['j', 'k', 'x', 'e', 'c', 'Enter', 'ArrowDown', 'Escape']) expect(tasteDeuten(lage(k, { ziel: 'eingabe', auswahl: 2 }))).toBeNull();
  });
  it('nie mit ⌘, Strg oder Alt (Browser-Kurzbefehle, ⌘K)', () => {
    for (const m of [{ meta: true }, { ctrl: true }, { alt: true }]) for (const k of ['j', 'x', 'e', 'c', 'k', 'Enter']) expect(tasteDeuten(lage(k, m))).toBeNull();
  });
  it('nie bei offenem Menü/Dialog, beim Zusammensetzen (IME) oder wenn schon jemand reagiert hat', () => {
    expect(tasteDeuten(lage('j', { modal: true }))).toBeNull();
    expect(tasteDeuten(lage('x', { komponiert: true }))).toBeNull();
    expect(tasteDeuten(lage('e', { schonBehandelt: true }))).toBeNull();
  });
  it('Enter auf einem Knopf/Link bleibt dessen Klick; Pfeile auf einem Knopf mit Menü gehören dem Menü', () => {
    expect(tasteDeuten(lage('Enter', { ziel: 'knopf' }))).toBeNull();
    expect(tasteDeuten(lage('Enter', { ziel: 'menue' }))).toBeNull();
    expect(tasteDeuten(lage('ArrowDown', { ziel: 'menue' }))).toBeNull();
    // Buchstaben gehen auch vom Titel-Knopf aus (Fokus steht nach j/k dort).
    expect(tasteDeuten(lage('j', { ziel: 'knopf' }))).toBe('runter');
    expect(tasteDeuten(lage('x', { ziel: 'knopf' }))).toBe('auswaehlen');
    expect(tasteDeuten(lage('j', { ziel: 'menue' }))).toBe('runter');
  });
  it('gehaltene Tasten: wandern ja, umschalten nicht im Takt', () => {
    expect(tasteDeuten(lage('j', { wiederholt: true }))).toBe('runter');
    for (const k of ['x', 'e', 'c', 'Enter']) expect(tasteDeuten(lage(k, { wiederholt: true }))).toBeNull();
  });
  it('Umschalt + Buchstabe (außer J/K) tut nichts — kein Großschreiben-Unfall', () => {
    expect(tasteDeuten(lage('E', { shift: true }))).toBeNull();
    expect(tasteDeuten(lage('C', { shift: true }))).toBeNull();
  });
});

describe('zielArt', () => {
  it('Eingaben: input (Text/Datum/Zahl), textarea, select, contenteditable, Rolle textbox', () => {
    expect(zielArt({ tagName: 'INPUT', type: 'text' })).toBe('eingabe');
    expect(zielArt({ tagName: 'input', type: 'date' })).toBe('eingabe');
    expect(zielArt({ tagName: 'INPUT', type: '' })).toBe('eingabe');
    expect(zielArt({ tagName: 'TEXTAREA' })).toBe('eingabe');
    expect(zielArt({ tagName: 'SELECT' })).toBe('eingabe');
    expect(zielArt({ tagName: 'DIV', isContentEditable: true })).toBe('eingabe');
    expect(zielArt({ tagName: 'DIV', rolle: 'textbox' })).toBe('eingabe');
  });
  it('Knöpfe, Links, Häkchen; Menü-Knöpfe eigen; sonst', () => {
    expect(zielArt({ tagName: 'BUTTON' })).toBe('knopf');
    expect(zielArt({ tagName: 'A' })).toBe('knopf');
    expect(zielArt({ tagName: 'INPUT', type: 'checkbox' })).toBe('knopf');
    expect(zielArt({ tagName: 'BUTTON', hatMenue: true })).toBe('menue');
    expect(zielArt({ tagName: 'DIV' })).toBe('sonst');
    expect(zielArt({ tagName: 'BODY' })).toBe('sonst');
    expect(zielArt(null)).toBe('sonst');
  });
});

describe('naechsteZeile', () => {
  const r = ['a', 'b', 'c'];
  it('wandert und bleibt am Rand stehen', () => {
    expect(naechsteZeile(r, 'a', 1)).toBe('b');
    expect(naechsteZeile(r, 'c', 1)).toBe('c');
    expect(naechsteZeile(r, 'b', -1)).toBe('a');
    expect(naechsteZeile(r, 'a', -1)).toBe('a');
  });
  it('ohne (sichtbare) Zeile: runter → erste, hoch → letzte; leer → null', () => {
    expect(naechsteZeile(r, null, 1)).toBe('a');
    expect(naechsteZeile(r, 'weg', -1)).toBe('c');
    expect(naechsteZeile([], 'a', 1)).toBeNull();
  });
});

describe('Einbau', () => {
  const lies = (p: string) => readFileSync(path.join(process.cwd(), p), 'utf8');
  it('die Tastenliste nennt jede Wirkung', () => {
    expect(TASTEN.map(t => t.tasten).join(' ')).toMatch(/j[\s\S]*k[\s\S]*Enter[\s\S]*x[\s\S]*e[\s\S]*c[\s\S]*Esc/);
  });
  it('Liste und Tabelle tragen die Zeilen-Marke und den Titel-Knopf, Schnell-Anlegen die Marke für c', () => {
    for (const f of ['components/os/aufgaben/BaumAnsicht.tsx', 'components/os/aufgaben/AnsichtTabelle.tsx']) {
      const t = lies(f);
      expect(t).toContain('data-aufgabe-zeile={t.id}');
      expect(t).toContain('aufgabe-titel');
      expect(t).toContain('auswahlKlick(auswahl, e, t.id)');
    }
    expect(lies('components/os/aufgaben/SchnellAnlegen.tsx')).toContain('data-aufgaben-schnell');
    expect(lies('components/os/aufgaben/AufgabenRaum.tsx')).toContain('<AuswahlSteuerung');
  });
  it('der Fokusrahmen ist ruhig (Hauch-Linie, kein Akzent-Ring) und die Leiste liegt über der unteren Leiste', () => {
    const css = lies('app/globals.css');
    expect(css).toContain('[data-aufgabe-zeile] .aufgabe-titel:focus-visible { outline: none; }');
    expect(css).toMatch(/\.aufgaben-massen \{[^}]*bottom: calc\(var\(--os-leiste-handy\) \+ var\(--os-ablage\)/);
  });
});
