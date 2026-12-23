// Szenarien der Liquidität: unsichere Einnahmen UND die Ausgaben, die an ihnen
// hängen (USt-Zahllast aus geplantem Umsatz), fallen im schlechten Fall weg.
import { describe, it, expect } from 'vitest';
import { vorschau, szenarioGruppen, SZENARIO_LABEL, alsGedacht, istGedacht, type Planposten, type Merkposten } from '../lib/make-one/liquiditaet';

const firmen = [{ id: 'kdv', name: 'KD Ventures', kontostand: 10000, stand: '2026-09-24' }];
const posten: Planposten[] = [
  { id: 'ein', titel: 'Retainer (zu klären)', betrag: 3570, rhythmus: 'einmalig', ab: '2026-10-15', sicher: false, wahrscheinlich: 50, firmaId: 'kdv' },
  { id: 'ust', titel: 'USt-Zahllast', betrag: -570, rhythmus: 'einmalig', ab: '2026-11-10', sicher: false, wahrscheinlich: 50, firmaId: 'kdv' },
  { id: 'miete', titel: 'Büro', betrag: -380, rhythmus: 'einmalig', ab: '2026-10-01', sicher: true, firmaId: 'kdv' },
];
const ende = (sz: 'schlecht' | 'real' | 'gut') => vorschau(firmen, [], [], [], '2026-09-24', 12, false, posten, sz, undefined, true).wochen.at(-1)!.stand;

describe('Szenarien', () => {
  it('gut: Einnahme und ihre Steuer zählen', () => expect(ende('gut')).toBe(10000 + 3570 - 570 - 380));
  it('realistisch/schlecht: beide fallen weg, sichere Kosten bleiben', () => {
    expect(ende('real')).toBe(10000 - 380);
    expect(ende('schlecht')).toBe(10000 - 380);
  });
  it('eine unsichere Ausgabe ohne Wahrscheinlichkeit zählt wie bisher immer', () => {
    const v = vorschau(firmen, [], [], [], '2026-09-24', 12, false, [{ id: 'x', titel: 'Kosten', betrag: -100, rhythmus: 'einmalig', ab: '2026-10-01', sicher: false, firmaId: 'kdv' }], 'schlecht', undefined, true);
    expect(v.wochen.at(-1)!.stand).toBe(9900);
  });
});

describe('Szenarien zusammenfassen (Abnahme 14.10., B11)', () => {
  const drei = (p: Planposten[]) => {
    const f = (sz: 'schlecht' | 'real' | 'gut') => vorschau(firmen, [], [], [], '2026-09-24', 12, false, p, sz, undefined, true);
    return { schlecht: f('schlecht'), real: f('real'), gut: f('gut') };
  };
  it('nur sichere Posten → alle drei gleich → EINE Gruppe (die Ansicht zeigt einen Satz statt drei gleicher Kacheln)', () => {
    expect(szenarioGruppen(drei([posten[2]]))).toEqual([{ szenarien: ['schlecht', 'real', 'gut'], label: `${SZENARIO_LABEL.schlecht} = ${SZENARIO_LABEL.real} = ${SZENARIO_LABEL.gut}` }]);
  });
  it('schlecht = realistisch, gut anders → zwei Kacheln', () => {
    expect(szenarioGruppen(drei(posten)).map(g => g.szenarien)).toEqual([['schlecht', 'real'], ['gut']]);
  });
});

describe('Gedachte Posten (Was-wäre-wenn, Prüfung 23.12.) schalten den Fixkosten-Rückfall nicht ab', () => {
  const fix: Merkposten[] = [{ id: 'm1', titel: 'Fixkosten: Büro', betrag: -1000, art: 'fix', notiz: 'monatlich', firmaId: 'kdv' }];
  const lauf = (p: Planposten[]) => vorschau(firmen, [], [], fix, '2026-09-24', 12, false, p, 'real', undefined, true);
  const gedacht = () => alsGedacht<Planposten>({ id: 'was-waere-wenn-1', titel: 'Was wäre wenn', betrag: -500, rhythmus: 'einmalig', ab: '2026-10-01', sicher: true });

  it('ohne gedachte Posten bit-gleich wie bisher (Rückfall ohne Planposten, kein Rückfall mit echten)', () => {
    const ohne = lauf([]);
    expect(ohne.wochen.at(-1)!.stand).toBe(10000 - 3 * 1000);
    const echt = lauf([posten[2]]);
    expect(echt.wochen.at(-1)!.stand).toBe(10000 - 380);
    expect(istGedacht(posten[2])).toBe(false);
  });

  it('nur gedachte Posten: Fixkosten bleiben drin, der Posten kommt dazu', () => {
    const g = gedacht();
    expect(istGedacht(g)).toBe(true);
    expect(lauf([g]).wochen.at(-1)!.stand).toBe(10000 - 3 * 1000 - 500);
  });

  it('echte + gedachte Posten: wie mit echten allein, plus der gedachte (kein Doppelabzug, kein Rückfall)', () => {
    expect(lauf([posten[2], gedacht()]).wochen.at(-1)!.stand).toBe(10000 - 380 - 500);
  });
});
