// 23.12. (Bewertung Lücke 4): Manni kann EINEN Bereich nachfordern, wenn das Regelwerk ihn verfehlt hat — nur Erlaubtes, nur im Modus.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ANFORDERN_JE_ZUG, NEU_JE_ANFORDERUNG, anforderungPruefen, bereichAnfordernDef } from '@/lib/manni/bereich-anfordern';
import { MANNI_BEREICHE, manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';
import { werkzeugBereichImModus } from '@/lib/manni/modus';
import { vertragVon } from '@/lib/werkzeuge/register';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const von = (id: string) => MANNI_BEREICHE.find(b => b.id === id)?.werkzeuge ?? [];
const basis = { erlaubt: ['finanzen', 'kalender'], werkzeugeVon: von, darf: () => true, angeboten: new Set<string>(), bisher: 0 };

describe('Bereich anfordern — Regeln', () => {
  it('liefert die Werkzeuge des Bereichs, ohne Doppelte, höchstens 10', () => {
    const r = anforderungPruefen({ ...basis, bereich: 'finanzen' });
    expect(r.ok).toBe(true);
    if (r.ok) { expect(r.neu.length).toBeGreaterThan(0); expect(r.neu.length).toBeLessThanOrEqual(NEU_JE_ANFORDERUNG); expect(new Set(r.neu).size).toBe(r.neu.length); }
  });
  it('nur Erlaubtes: was die Person nicht haben darf, kommt nie dazu', () => {
    const r = anforderungPruefen({ ...basis, bereich: 'finanzen', darf: () => false });
    expect(r.ok).toBe(false);
  });
  it('nur Bereiche dieses Zugs (Modus): fremder Bereich → nichts', () => {
    expect(anforderungPruefen({ ...basis, bereich: 'vertrieb' }).ok).toBe(false);
    expect(anforderungPruefen({ ...basis, bereich: 42 }).ok).toBe(false);
  });
  it('Schon Angebotenes zählt nicht neu; Grenze je Zug', () => {
    const alle = new Set(von('kalender'));
    expect(anforderungPruefen({ ...basis, bereich: 'kalender', angeboten: alle }).ok).toBe(false);
    expect(anforderungPruefen({ ...basis, bereich: 'kalender', bisher: ANFORDERN_JE_ZUG }).ok).toBe(false);
  });
  it('Privat-Modus bietet keinen Business-Bereich an und umgekehrt', () => {
    const privat = MANNI_BEREICHE.map(b => b.id).filter(id => werkzeugBereichImModus(id, 'privat'));
    const business = MANNI_BEREICHE.map(b => b.id).filter(id => werkzeugBereichImModus(id, 'business'));
    expect(privat).not.toContain('vertrieb');
    expect(business).not.toContain('lagebild-privat');
  });
});

describe('Bereich anfordern — Verdrahtung', () => {
  it('hat einen Vertrag (reine Steuerung, lesen, beide Sichten) und ein Schema mit Auswahl', () => {
    const v = vertragVon('bereich_anfordern');
    expect(v?.rechteklasse).toBe('lesen');
    const d = bereichAnfordernDef(['finanzen']);
    expect(JSON.stringify(d.input_schema)).toContain('"enum":["finanzen"]');
  });
  it('Route: angeboten, prüft den Vertrag und die Rechte (`verfuegbar`), Liste je Runde neu', () => {
    const r = lies('app/api/kimmi/route.ts');
    expect(r).toMatch(/angebotenSet\.add\(BEREICH_ANFORDERN\)/);
    expect(r).toMatch(/name === BEREICH_ANFORDERN\) \{\s*const p = vertragsPruefung/);
    expect(r).toMatch(/darf: n => verfuegbar\.has\(n\)/);
    expect(r).toMatch(/werkzeugBereichImModus\(id, buehnenModus\)/);
    expect(lies('lib/agenten/schleife.ts')).toMatch(/tools: mitWerkzeugen \? \[\.\.\.e\.tools\]/);
  });
});

describe('Fokus-Satz mit vielen Bereichen (Prüfrunde 23.12.)', () => {
  it('„Starte einen Fokus … für das Angebot an …“ bietet fokus_schalten an', () => {
    const alle = new Set(MANNI_BEREICHE.flatMap(b => b.werkzeuge).concat(['an_head', 'head_fragen', 'suche_arbeit', 'lies_notiz', 'create_task', 'meine_aufgaben', 'freie_zeit', 'ansicht_zeigen', 'aktion_vorbereiten']));
    const w = manniWerkzeugWahl({ text: 'Starte einen Fokus von 60 Minuten für das Angebot an Atlas Software.', verfuegbar: alle, modus: 'business' });
    expect(w.namen).toContain('fokus_schalten');
  });
});
