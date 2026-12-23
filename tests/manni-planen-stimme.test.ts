// ─── Wächter: Planen per Stimme (23.12.) — Werkzeug-Wahl, plan_pruefen (nur lesen), Bereichsgrenzen, Bild-Säuberer ─────────────────────
// (1) Die Sätze aus dem Befehls-Katalog (Gruppen planung · finanzen · fokus) bekommen ihr Werkzeug — die alten Fehlgriffe
//     („produktiv“ → Produkte, „schaffen wir das zeitlich“ → Prognose) sind weg, die Umsatz-Frage „Schaffen wir den Monat?“ bleibt Prognose.
// (2) plan_pruefen schreibt nichts: keine Schreibaufrufe im Modul, Ergebnis ohne Speicherwege.
// (3) Privat bekommt keine Business-Finanzen (Wahl und Prüfung), ein Konto „nur Business“ bekommt kein Was-wäre-wenn.
// (4) Die neuen Bilder lassen keinen Text durch.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE } from '@/lib/manni/werkzeug-wahl';
import { WERKZEUG_WORTE } from '@/lib/manni/werkzeug-worte';
import { planEingabe, planPruefung, zusatzAlsPlanposten, mitStunden, type PlanEingabe } from '@/lib/manni/plan-pruefen';
import { antwortBildAus, liquiditaetBild, lastBild, planBild, wegBild, bildZiel } from '@/lib/manni/antwort-bild';
import { wegZeilen, produktivZeilen } from '@/lib/manni/planung-werkzeuge';
import { PRUEF_GESPRAECHE } from '@/lib/manni/pruefung/gespraeche';

const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge), ...Object.keys(WERKZEUG_WORTE)]);
const wahl = (text: string, modus: 'business' | 'privat' = 'business') => manniWerkzeugWahl({ text, verfuegbar: alle, modus }).namen;

describe('Werkzeug-Wahl — Sätze zum Planen', () => {
  const FAELLE: [string, string[], ('business' | 'privat')[]][] = [
    ['Passt der Plan mit den Finanzen?', ['plan_pruefen'], ['business', 'privat']],
    ['Wie lange reicht das Geld?', ['finanzen_lage'], ['business']],
    ['Zeig die Liquidität der nächsten 12 Wochen', ['finanzen_lage', 'liquiplan_lage'], ['business']],
    ['Was ist diese Woche zu viel?', ['kapazitaet_lage', 'plan_pruefen'], ['business', 'privat']],
    ['Schaffen wir das zeitlich?', ['kapazitaet_lage', 'plan_pruefen'], ['business', 'privat']],
    ['Wie produktiv war ich diese Woche?', ['kapazitaet_lage'], ['business', 'privat']],
    ['Was wäre, wenn wir ab März 3.000 € mehr ausgeben?', ['plan_pruefen'], ['business', 'privat']],
    ['Können wir uns eine neue Stelle leisten?', ['plan_pruefen'], ['business']],
    ['Zeig mir den Weg zum Jahresziel', ['planung_lage'], ['business', 'privat']],
    ['Welche To-dos fehlen für den Meilenstein Relaunch?', ['plan_pruefen', 'planung_lage'], ['business', 'privat']],
    ['Plane meine Woche', ['planung_lage', 'ablauf_starten'], ['business']],
    ['Was ist heute dran?', ['heute_lage', 'aufgaben_lage'], ['business', 'privat']],
    ['Fokus starten', ['fokus_schalten'], ['business', 'privat']],
    ['Wie steht das Quartal?', ['planung_lage'], ['business', 'privat']],
    ['Ziele durchgehen', ['planung_lage'], ['business', 'privat']],
  ];
  for (const [satz, erwartet, modi] of FAELLE) for (const modus of modi) {
    it(`[${modus}] „${satz}“ → ${erwartet.join(' | ')}`, () => {
      const n = wahl(satz, modus);
      expect(erwartet.some(w => n.includes(w)), n.join(', ')).toBe(true);
    });
  }

  it('alte Fehlgriffe: „produktiv“ nie Produkte, „zeitlich“ nie Prognose; Umsatz-Fragen bleiben Prognose', () => {
    const p = wahl('Wie produktiv war ich?');
    expect(p).not.toContain('produkte_lage');
    expect(wahl('Schaffen wir das zeitlich?')).not.toContain('prognose');
    expect(wahl('Schaffen wir den Monat?')).toContain('prognose');
    expect(wahl('Schaffen wir das Monatsziel?')).toContain('prognose');
  });

  it('Plan-Fragen stehen vorn (plan_pruefen im Angebot)', () => {
    for (const s of ['Passt der Plan mit den Finanzen?', 'Was wäre, wenn ein großer Kunde wegfällt?', 'Prüf den Plan für das Quartal']) expect(wahl(s), s).toContain('plan_pruefen');
  });

  it('setze_ziele (Controlling-Umsatzziele) ist kein Planungs-Werkzeug mehr', () => {
    const planung = MANNI_BEREICHE.find(b => b.id === 'planung')!;
    expect(planung.werkzeuge).not.toContain('setze_ziele');
    expect(wahl('Leg ein neues Quartalsziel an')).not.toContain('setze_ziele');
  });

  it('Privat: Geld-Sätze bekommen nie die Business-Finanzen', () => {
    for (const s of ['Wie lange reicht das Geld?', 'Zeig die Liquidität der nächsten 12 Wochen', 'Was wäre, wenn wir ab März 3.000 € mehr ausgeben?', 'Reicht unser Geld diesen Monat?']) {
      const n = wahl(s, 'privat');
      for (const w of ['finanzen_lage', 'liquiplan_lage', 'setze_ziele']) expect(n, `${s}: ${w}`).not.toContain(w);
    }
  });
});

const E = (x: Partial<PlanEingabe> = {}): PlanEingabe => ({ horizont: 'monat', ziel: null, zusatz: [], stunden: null, ...x });
const ZEIT = {
  wochen: [
    { woche: '2026-12-21', belastbar: 30, bedarf: 20, stufe: 'gut' },
    { woche: '2026-12-28', belastbar: 30, bedarf: 28, stufe: 'eng' },
    { woche: '2027-01-04', belastbar: 30, bedarf: 40, stufe: 'ueber' },
  ],
  posten: [],
};
const MS = [
  { id: 'ms-a', titel: 'Beispiel GmbH Geheimprojekt', faellig: '2026-12-01', lage: 'ueberfaellig' as const, gesamt: 0, offen: 0 },
  { id: 'ms-b', titel: 'Konzept', faellig: '2027-01-10', lage: 'frei' as const, gesamt: 3, offen: 2 },
];

describe('plan_pruefen — rein', () => {
  it('Eingabe: Fehler als Satz, nie still gekürzt', () => {
    expect(planEingabe({})).toEqual(E());
    expect('fehler' in planEingabe({ horizont: 'jahr' })).toBe(true);
    expect('fehler' in planEingabe({ zusatz: Array.from({ length: 6 }, () => ({ betrag: -1, rhythmus: 'monatlich', ab: '2027-03' })) })).toBe(true);
    expect('fehler' in planEingabe({ zusatz: [{ betrag: 0, rhythmus: 'monatlich', ab: '2027-03' }] })).toBe(true);
    expect('fehler' in planEingabe({ zusatz: [{ betrag: -3000, rhythmus: 'monatlich', ab: 'März' }] })).toBe(true);
    expect('fehler' in planEingabe({ ziel: 'Das große Ziel mit Leerzeichen' })).toBe(true);
    const ok = planEingabe({ zusatz: [{ betrag: -3000.127, rhythmus: 'monatlich', ab: '2027-03' }] }) as PlanEingabe;
    expect(ok.zusatz[0].betrag).toBe(-3000.13);
  });

  it('Zusatzposten: feste Kennungen, kein Titel aus der Eingabe', () => {
    const p = zusatzAlsPlanposten([{ betrag: -3000, rhythmus: 'monatlich', ab: '2027-03', bis: '2027-05' }]);
    expect(p[0]).toMatchObject({ id: 'was-waere-wenn-1', titel: 'Was wäre wenn', betrag: -3000, rhythmus: 'monatlich', ab: '2027-03-01', bis: '2027-05-31' });
  });

  it('hypothetische Stunden stufen die Woche neu ein', () => {
    const w = mitStunden(ZEIT.wochen, { proWoche: 15, ab: '2026-12' });
    expect(w[0].bedarf).toBe(35);
    expect(w[0].stufe).toBe('ueber');
  });

  it('Business: drei Teile, Rot nur bei echter Dringlichkeit, Vorschläge nur mit festen Schlüsseln, Titel nur im fremd-Block', () => {
    const r = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E(), zeit: ZEIT,
      geld: { art: 'business', start: 1000, staende: [{ von: '2026-12-21', stand: 800 }, { von: '2026-12-28', stand: -100 }], mitPlan: null, szenario: null }, meilensteine: MS });
    expect(r.teile.map(t => t.teil)).toEqual(['zeit', 'geld', 'todos']);
    expect(r.teile.map(t => t.ampel)).toEqual(['rot', 'rot', 'rot']);
    for (const v of r.vorschlaege) {
      expect(['aufgaben_fehlen', 'woche_ueber', 'engpass', 'ueberfaellig']).toContain(v.art);
      expect(Object.keys(v).sort()).toEqual(['art', v.art === 'woche_ueber' || v.art === 'engpass' ? 'woche' : 'meilenstein'].sort());
    }
    // Titel Dritter stehen nur im fremd()-Block, nie in den Zeilen davor und nie im Bild.
    const vorFremd = r.text.split('Titel der Meilensteine')[0];
    expect(vorFremd).not.toContain('Beispiel');
    expect(JSON.stringify(r.bild)).not.toContain('Beispiel');
    expect(r.bild?.art).toBe('plan');
  });

  it('Was-wäre-wenn Business: zwei Linien, nichts gespeichert (Text sagt es), Engpass nur mit Plan → Vorschlag', () => {
    const r = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E({ zusatz: [{ betrag: -3000, rhythmus: 'monatlich', ab: '2027-03' }] }), zeit: ZEIT,
      geld: { art: 'business', start: 5000, staende: [{ von: '2026-12-21', stand: 4000 }, { von: '2026-12-28', stand: 3500 }], mitPlan: [{ von: '2026-12-21', stand: 4000 }, { von: '2026-12-28', stand: -500 }], szenario: 'ok' }, meilensteine: [] });
    expect(r.bild?.art).toBe('liquiditaet');
    expect((r.bild as { mitPlan?: number[] }).mitPlan).toEqual([4000, -500]);
    expect(r.text).toMatch(/nur gedacht, nicht gespeichert/);
    expect(r.vorschlaege).toContainEqual({ art: 'engpass', woche: '2026-12-28' });
  });

  it('Konto „nur Business“: Was-wäre-wenn nicht gerechnet, klarer Satz, keine zweite Linie', () => {
    const r = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E({ zusatz: [{ betrag: -3000, rhythmus: 'monatlich', ab: '2027-03' }] }), zeit: ZEIT,
      geld: { art: 'business', start: 5000, staende: [{ von: '2026-12-21', stand: 4000 }], mitPlan: null, szenario: 'ohne_zugang' }, meilensteine: [] });
    expect(r.text).toMatch(/nicht gerechnet/);
    expect(r.bild?.art).toBe('plan');
  });

  it('Privat: nur die Luft des Haushalts — keine Business-Zahlen, kein Liquiditätsbild', () => {
    const r = planPruefung({ sicht: 'privat', heute: '2026-12-23', eingabe: E({ zusatz: [{ betrag: -300, rhythmus: 'monatlich', ab: '2027-03' }] }), zeit: ZEIT,
      geld: { art: 'privat', luft: 200, ampel: 'gruen', zusatzMonat: -300, zusatzEinmal: 0 }, meilensteine: [] });
    expect(r.text).toMatch(/Bereich Privat/);
    expect(r.text).not.toMatch(/Liquidität Business|Kasse heute/);
    expect(r.teile.find(t => t.teil === 'geld')).toMatchObject({ ampel: 'rot', grund: 'geld_luft', wert: -100 });
    expect(r.bild?.art).toBe('plan');
  });
});

describe('plan_pruefen — Server-Wege', () => {
  const quelle = readFileSync('lib/manni/plan-pruefen.ts', 'utf8');
  it('schreibt nichts: keine Schreibaufrufe, kein POST/PATCH, keine Schreibstellen', () => {
    for (const verboten of [/updateJson|saveJson|updateJsonAsync|listePatchen|aufgabenSchreiben|crmSchreiben|bestandEntfernen/, /method:\s*['"](POST|PATCH|PUT|DELETE)/, /\bmelde\(|\bereignis\(/, /blockAnlegen|erfassePlanposten/]) {
      expect(quelle, String(verboten)).not.toMatch(verboten);
    }
  });
  it('Bereich nur vom Server, ohne Person abgelehnt, Was-wäre-wenn nur mit privatem Finanzzugang, Schalter fail-closed', () => {
    expect(quelle).toMatch(/planungZugang\(person, kontext\)/);
    expect(quelle).toMatch(/if \(!person\) return fehlschlag\('rechte'/);
    expect(quelle).toMatch(/if \(!privatZugang\) szenario = 'ohne_zugang'/);
    expect(quelle).toMatch(/werkzeugSperreFuer\([^)]*\)\.catch\(\(\) => 'gesperrt'\)/);
    // Kein Schema-Feld für Bereich/Space.
    const defs = quelle.slice(quelle.indexOf('PLAN_PRUEFEN_DEFS'));
    expect(defs).not.toMatch(/\b(space|sicht|bereich)\s*:/);
  });
});

describe('Bilder — keine Texte', () => {
  it('liquiditaet/last/plan/weg: Fremdtext, unbekannte Felder und Schlüssel fallen weg oder das Bild ganz', () => {
    expect(antwortBildAus({ art: 'liquiditaet', von: '2026-12-21', start: 1, staende: [1, 'Beispiel GmbH'] })).toBeNull();
    expect(antwortBildAus({ art: 'last', wochen: [{ woche: 'Beispiel', belastbar: 1, bedarf: 1, stufe: 'gut' }] })).toBeNull();
    expect(antwortBildAus({ art: 'plan', teile: [{ teil: 'zeit', ampel: 'gruen', grund: 'Beispiel GmbH', wert: 1 }, { teil: 'geld', ampel: 'gruen', grund: 'geld_luft', wert: 1 }, { teil: 'todos', ampel: 'gruen', grund: 'todos_leer', wert: null }] })).toBeNull();
    const w = antwortBildAus({ art: 'weg', ziel: 'z-1', punkte: [{ id: 'ms-1', lage: 'frei', offen: 1, titel: 'Beispiel GmbH' }], weitere: 0 });
    expect(JSON.stringify(w)).not.toContain('Beispiel');
    expect(antwortBildAus({ art: 'weg', ziel: 'Beispiel GmbH Geheimprojekt', punkte: [{ id: 'ms-1', lage: 'frei', offen: 1 }], weitere: 0 })).toBeNull();
  });
  it('Bauer: leere Lagen ohne Bild, Grenzen gehalten, Bühne öffnet die passende Seite', () => {
    expect(liquiditaetBild({ start: 0, wochen: [] })).toBeNull();
    expect(lastBild([{ woche: '2026-12-21', belastbar: 0, bedarf: 0, stufe: 'leer' }])).toBeNull();
    expect(wegBild('z-1', [])).toBeNull();
    const l = lastBild(Array.from({ length: 20 }, (_, i) => ({ woche: `2027-01-${String(4 + (i % 20)).padStart(2, '0')}`, belastbar: 30, bedarf: 20, stufe: 'gut' })), 20);
    expect((l as { wochen: unknown[] } | null)?.wochen.length).toBeLessThanOrEqual(12);
    const p = planBild([{ teil: 'zeit', ampel: 'gruen', grund: 'zeit_passt', wert: 4 }, { teil: 'geld', ampel: 'gelb', grund: 'geld_ohne_zugang', wert: null }, { teil: 'todos', ampel: 'gruen', grund: 'todos_leer', wert: null }]);
    for (const b of [p, wegBild('z-1', [{ id: 'ms-1', lage: 'wartet', offen: 0 }]), liquiditaetBild({ start: 1, wochen: [{ von: '2026-12-21', stand: 1 }] })]) {
      expect(b).not.toBeNull();
      expect(bildZiel(b!).href.startsWith('/os')).toBe(true);
    }
  });
});

describe('planung_lage (ziel) und kapazitaet_lage (teil zeit) — rein', () => {
  it('Weg: Reihenfolge nach Fälligkeit, Lage frei/wartet/überfällig/erledigt, Punkte ohne Titel', () => {
    const w = wegZeilen([
      { id: 'b', titel: 'Zwei', faellig: '2027-02-01', zielId: 'z', wartetAuf: ['a'] },
      { id: 'a', titel: 'Eins', faellig: '2026-12-01', zielId: 'z' },
      { id: 'c', titel: 'Drei', faellig: '2026-11-01', zielId: 'z', erledigt: true },
      { id: 'x', titel: 'Fremd', zielId: 'anderes' },
    ], 'z', '2026-12-23', id => (id === 'a' ? { gesamt: 2, offen: 1 } : { gesamt: 0, offen: 0 }));
    expect(w.punkte.map(p => [p.id, p.lage])).toEqual([['c', 'erledigt'], ['a', 'ueberfaellig'], ['b', 'wartet']]);
    expect(JSON.stringify(w.punkte)).not.toMatch(/Eins|Zwei|Drei/);
  });
  it('Produktivität: Plan-Treue mit Quelle, ohne Messung ehrlich „noch nicht messbar“', () => {
    expect(produktivZeilen({ planTreue: 82, istStdWoche: 24.5, planStdWoche: 30, planTreueQuelle: 'festgehalten', treueWochen: [{ woche: '2026-12-14', geplant: 30, ist: 25 }], pufferStdWoche: null }).join('\n')).toMatch(/Plan-Treue: 82 % \(festgehaltene Wochenpläne\)/);
    expect(produktivZeilen({ planTreue: null, istStdWoche: null, planStdWoche: 0, pufferStdWoche: null }).join('\n')).toMatch(/noch nicht messbar/);
  });
});

describe('Prüfgespräche', () => {
  it('die vier Plan-Fälle stehen drin und erwarten ihre Werkzeuge', () => {
    const f = (id: string) => PRUEF_GESPRAECHE.find(g => g.id === id);
    expect(f('pg-plan-passt')?.erwartet).toContain('plan_pruefen');
    expect(f('pg-plan-geld-reicht')?.erwartet).toContain('finanzen_lage');
    expect(f('pg-plan-zu-viel')?.erwartet).toEqual(expect.arrayContaining(['kapazitaet_lage']));
    expect(f('pg-plan-was-waere-wenn')?.erwartet).toContain('plan_pruefen');
  });
});
