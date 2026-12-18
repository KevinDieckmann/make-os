// Wächter Brain-Übernahme (14.12., MANNI_PLAN.md › 14 A5): offene Punkte einer Aufgaben-Notiz → Vorschau, nie doppelt, nur Klartext.
// Alle Inhalte erfunden.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { brainVorschau, fristAus, juengsteAufgabenNotiz, klartext, punktZerlegen } from '@/lib/manni/brain-import';

const ZU = { firma: {}, wer: {}, vorgabeSpace: 'ug' };
const NOTIZ = `---
id: x
status: aktiv
---

# Aufgaben Beispielmonat

## 🔴 Gesellschaft

- [ ] **Eintragung verfolgen** (beantragt) bis dahin Übergangsname · Anna
- [x] **Erledigtes** · Anna
- [ ] Unterlagen an [[Beispiel_Kanzlei|die Kanzlei]] schicken — bis 14.12. · Anna + Kanzlei

## 🟢 Vertrieb → [[Sales_Zentrale]]

- [ ] **Angebot Musterfirma** fällig 03.01.2027 · Ben
- [ ] **Angebot Musterfirma** doppelt · Ben
`;

describe('Brain-Übernahme (rein)', () => {
  it('nur offene Punkte, Ampel des Abschnitts als Priorität, Frist nur bei „bis/fällig“', () => {
    const v = brainVorschau(NOTIZ, 'Aufgaben_2026-12.md', 2026, ZU, 'p1', ['p1', 'p2']);
    expect(v.fehler).toBeUndefined();
    expect(v.zeilen.map(z => z.titel)).toEqual(['Eintragung verfolgen', 'Unterlagen an die Kanzlei schicken', 'Angebot Musterfirma']);
    expect(v.zeilen[0].priority).toBe('critical');
    expect(v.zeilen[2].priority).toBe('low');
    expect(v.zeilen[0].dueDate).toBeUndefined();
    expect(v.zeilen[1].dueDate).toBe('2026-12-14');
    expect(v.zeilen[2].dueDate).toBe('2027-01-03');
    expect(v.uebersprungen).toEqual([{ zeileNr: expect.any(Number), grund: 'Doppelt in der Notiz.' }]);
    expect(v.firmen).toEqual(['Gesellschaft', 'Vertrieb → Sales_Zentrale']);
    expect(v.wers).toEqual(['Anna', 'Anna + Kanzlei', 'Ben']);
  });

  it('feste Kennung: dieselbe Notiz zweimal = dieselben Kennungen; Zuordnung Abschnitt → Space, Wer → Person', () => {
    const a = brainVorschau(NOTIZ, 'Aufgaben_2026-12.md', 2026, ZU, 'p1', ['p1', 'p2']);
    const b = brainVorschau(NOTIZ, 'Aufgaben_2026-12.md', 2026, { firma: { Gesellschaft: 'kdv' }, wer: { Ben: 'p2', Anna: 'fremd' }, vorgabeSpace: 'ug' }, 'p1', ['p1', 'p2']);
    expect(b.zeilen.map(z => z.id)).toEqual(a.zeilen.map(z => z.id));
    expect(a.zeilen.every(z => z.id.startsWith('bn-'))).toBe(true);
    expect(b.zeilen[0].spaceId).toBe('kdv');
    expect(b.zeilen[2].spaceId).toBe('ug');
    expect(b.zeilen[2].assignee).toBe('p2');
    expect(b.zeilen[0].assignee).toBe('p1'); // unbekannte Person → die übernehmende
    expect(a.zeilen[0].beschreibung).toContain('Wer laut Notiz: Anna');
    expect(a.zeilen.every(z => z.status === 'todo')).toBe(true);
  });

  it('Hilfen: Klartext, Zerlegen, Frist, jüngste Notiz', () => {
    expect(klartext('**A** an [[X|Y]] und [[Z]] `c`')).toBe('A an Y und Z c');
    expect(punktZerlegen('**Titel** Rest — mehr · Wer')).toEqual({ titel: 'Titel', wer: 'Wer', text: 'Titel Rest — mehr' });
    expect(punktZerlegen('Ohne Fett — Erklärung').titel).toBe('Ohne Fett');
    expect(punktZerlegen('Ziel: **3 Gespräche · 1 Angebot** (Plan)').wer).toBe('');
    expect(fristAus('Termin am 10.12. vereinbart', 2026)).toBeUndefined();
    expect(fristAus('bis 31.02.', 2026)).toBeUndefined();
    expect(juengsteAufgabenNotiz(['Aufgaben_2026-09.md', 'Aufgaben_2026-12.md', 'Taskmanagement_Brain.md', 'Aufgaben_2026-10.md'])).toBe('Aufgaben_2026-12.md');
    expect(juengsteAufgabenNotiz(['Notiz.md'])).toBeNull();
  });

  it('leer, ohne offene Punkte, zu groß → Fehlertext statt Absturz', () => {
    expect(brainVorschau('', 'a.md', 2026, ZU, 'p1', []).fehler).toBeTruthy();
    expect(brainVorschau('# nur Text', 'a.md', 2026, ZU, 'p1', []).fehler).toContain('Keine offenen Punkte');
    expect(brainVorschau('x'.repeat(400_001), 'a.md', 2026, ZU, 'p1', []).fehler).toContain('zu groß');
  });

  it('Quelltext: die Route liest den Vault nur (kein Schreiben), ohne Symlinks, über denselben Schreibweg wie die Tabelle', () => {
    const r = readFileSync('app/api/manni/cockpit/route.ts', 'utf8');
    const teil = r.slice(r.indexOf('async function brainUebernahme'));
    expect(teil).toContain('isSymbolicLink');
    expect(teil).not.toMatch(/writeFile|appendFile|rename\(|unlink|atomarSchreiben|saveJson|updateJson/);
    expect(teil).toContain('zeilenSchreiben(');
    expect(readFileSync('lib/manni/brain-import.ts', 'utf8')).not.toMatch(/from 'node:fs|writeFile/);
  });
});
