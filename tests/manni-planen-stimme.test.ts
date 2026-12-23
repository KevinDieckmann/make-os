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
import { vorschau, zahltage, istGedacht } from '@/lib/make-one/liquiditaet';
import { FOLLOWUP_ERLEDIGT_FRAGE, KG_KARTE_FRAGE } from '@/lib/manni/werkzeug-wahl';
import { marketingStartLage } from '@/components/os/crm/marketing/Start';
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
    const p = zusatzAlsPlanposten([{ betrag: -3000, rhythmus: 'monatlich', ab: '2027-03', bis: '2027-05' }], '2026-12-23');
    expect(p[0]).toMatchObject({ id: 'was-waere-wenn-1', titel: 'Was wäre wenn', betrag: -3000, rhythmus: 'monatlich', ab: '2027-03-01', bis: '2027-05-31' });
    expect(istGedacht(p[0])).toBe(true);
  });

  it('Befund 1: laufender Monat → ab = heute (nie vor der Vorschau); einmalig diesen Monat 20.000 € Ausgabe senkt den Tiefpunkt', () => {
    const heute = '2026-12-23';
    const [einmal, monat] = zusatzAlsPlanposten([{ betrag: -20000, rhythmus: 'einmal', ab: '2026-12' }, { betrag: -1000, rhythmus: 'monatlich', ab: '2026-12' }], heute);
    expect(einmal.ab).toBe(heute);
    expect(monat.ab).toBe(heute);
    const firmen = [{ id: 'kdv', name: 'Beispiel', kontostand: 50000, stand: heute }];
    const ohne = vorschau(firmen, [], [], [], heute, 12, false, [], 'real', undefined, true);
    const mit = vorschau(firmen, [], [], [], heute, 12, false, [einmal], 'real', undefined, true);
    expect(ohne.tiefpunkt.stand).toBe(50000);
    expect(mit.tiefpunkt.stand).toBe(30000);
    // Der monatliche zahlt im laufenden Monat schon (12 Wochen ab 23.12. → Dezember, Januar, Februar, März).
    expect(vorschau(firmen, [], [], [], heute, 12, false, [monat], 'real', undefined, true).wochen.at(-1)!.stand).toBe(50000 - 3000);
    expect(zahltage(monat, heute, '2026-12-31')).toEqual([heute]);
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
      // 23.12. spät (A4): Rahmen der Karte als feste Schlüssel — Tag, Woche mit freier Zeit bzw. Vorschlagstermin; nie ein Titel.
      const erlaubt = v.art === 'woche_ueber' || v.art === 'engpass' ? ['art', 'woche'] : v.art === 'aufgaben_fehlen' ? ['art', 'meilenstein', 'faellig', 'woche'] : ['art', 'meilenstein', 'neuFaellig'];
      for (const k of Object.keys(v)) expect(erlaubt, k).toContain(k);
      expect(JSON.stringify(v)).not.toContain('Beispiel');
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
    // 23.12. (Vorlage zuerst): der gedachte Posten kommt als erster Vorschlag — als Karte über erfasse_planposten, nie selbst angelegt.
    expect(r.vorschlaege[0]).toEqual({ art: 'zusatz_festhalten', posten: 0 });
    expect(r.text).toMatch(/zusatz_festhalten posten=1 → als Karte über erfasse_planposten/);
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

describe('plan_pruefen — Ampeln (Prüfung 23.12.)', () => {
  const geldPrivat = (luft: number, zusatzEinmal: number, zusatzMonat = 0) => planPruefung({ sicht: 'privat', heute: '2026-12-23',
    eingabe: E({ zusatz: [{ betrag: zusatzEinmal || zusatzMonat, rhythmus: zusatzEinmal ? 'einmal' : 'monatlich', ab: '2027-01' }] }), zeit: ZEIT,
    geld: { art: 'privat', luft, ampel: 'gruen', zusatzMonat, zusatzEinmal }, meilensteine: [] }).teile.find(t => t.teil === 'geld')!;

  it('Befund 3: Privat — einmalige Ausgabe über eine Monatsluft gelb, ab einem Jahr Luft (oder ohne Luft) rot, darunter grün', () => {
    expect(geldPrivat(500, -200).ampel).toBe('gruen');
    expect(geldPrivat(500, -800).ampel).toBe('gelb');
    expect(geldPrivat(500, -6000).ampel).toBe('rot');
    expect(geldPrivat(0, -100).ampel).toBe('rot');
    expect(geldPrivat(500, 800).ampel).toBe('gruen');
  });

  it('Befund 4: Business — die Ampel schaut auch auf den Was-wäre-wenn-Verlauf (unter 25 % → gelb)', () => {
    const r = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E({ zusatz: [{ betrag: -3000, rhythmus: 'monatlich', ab: '2027-01' }] }), zeit: ZEIT,
      geld: { art: 'business', start: 10000, staende: [{ von: '2026-12-23', stand: 9000 }, { von: '2026-12-30', stand: 8000 }], mitPlan: [{ von: '2026-12-23', stand: 9000 }, { von: '2026-12-30', stand: 1000 }], szenario: 'ok' }, meilensteine: [] });
    expect(r.teile.find(t => t.teil === 'geld')).toMatchObject({ ampel: 'gelb', grund: 'geld_tiefpunkt', wert: 1000 });
    const ohne = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E(), zeit: ZEIT,
      geld: { art: 'business', start: 10000, staende: [{ von: '2026-12-23', stand: 9000 }, { von: '2026-12-30', stand: 8000 }], mitPlan: null, szenario: null }, meilensteine: [] });
    expect(ohne.teile.find(t => t.teil === 'geld')).toMatchObject({ ampel: 'gruen', wert: 8000 });
  });

  it('Befund 7: zeit_eng zählt Wochen, nur eng gemeldete Posten → zeit_eng_posten mit deren Zahl', () => {
    const wochen = [{ woche: '2026-12-21', belastbar: 30, bedarf: 20, stufe: 'gut' }];
    const r = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E({ horizont: 'woche' }), zeit: { wochen, posten: [{ art: 'aufgabe', id: 'a-1', status: 'eng' }, { art: 'aufgabe', id: 'a-2', status: 'eng' }] },
      geld: { art: 'ohne_daten' }, meilensteine: [] });
    expect(r.teile[0]).toMatchObject({ ampel: 'gelb', grund: 'zeit_eng_posten', wert: 2 });
    expect(antwortBildAus(r.bild)).not.toBeNull();
    const w = planPruefung({ sicht: 'business', heute: '2026-12-23', eingabe: E({ horizont: 'woche' }), zeit: { wochen: [{ ...wochen[0], stufe: 'eng' }], posten: [] }, geld: { art: 'ohne_daten' }, meilensteine: [] });
    expect(w.teile[0]).toMatchObject({ grund: 'zeit_eng', wert: 1 });
  });
});

describe('Werkzeug-Wahl — Prüfung 23.12. (Befunde 5 und 6)', () => {
  it('Befund 5: Geld-Fragen mit „jeden Monat“/„monatlich“ sind kein Aufgaben-Extra; mit Aufgaben-Wort schon', () => {
    for (const s of ['Was geben wir jeden Monat aus?', 'Was kostet uns das monatlich?']) {
      const r = manniWerkzeugWahl({ text: s, verfuegbar: alle, modus: 'business' });
      expect(r.bereiche, s).not.toContain('aufgaben-extras');
      expect(r.bereiche[0], s).toBe('finanzen');
      expect(r.namen, s).toContain('finanzen_lage');
    }
    for (const s of ['Mach die Aufgabe X monatlich', 'Wiederhole das To-do jede Woche', 'Die Aufgabe ist abhängig von Y']) {
      expect(manniWerkzeugWahl({ text: s, verfuegbar: alle, modus: 'business' }).bereiche, s).toContain('aufgaben-extras');
    }
  });

  it('Befund 6: Lesefragen ziehen kein schreibendes Werkzeug nach vorn; Handlungen weiter', () => {
    for (const s of ['Welche Follow-ups stehen ab Montag an?', 'Welche Leads kamen ab Montag?', 'Welche Follow-ups sind nicht erledigt?', 'Zeig mir die Follow-ups, die erledigt sind', 'Was sind unsere Säulen?']) {
      expect(FOLLOWUP_ERLEDIGT_FRAGE.test(s), s).toBe(false);
      expect(KG_KARTE_FRAGE.test(s), s).toBe(false);
      const n = wahl(s);
      expect(n.indexOf('followup_erledigen'), s).toBe(-1);
    }
    expect(FOLLOWUP_ERLEDIGT_FRAGE.test('Hak das Follow-up für Firma X ab')).toBe(true);
    expect(FOLLOWUP_ERLEDIGT_FRAGE.test('Das Follow-up mit Firma X ist erledigt')).toBe(true);
    expect(FOLLOWUP_ERLEDIGT_FRAGE.test('Erledige das Follow-up mit Firma X')).toBe(true);
    expect(KG_KARTE_FRAGE.test('Gib den Lead an Person Y ab')).toBe(true);
    expect(KG_KARTE_FRAGE.test('Schärf die Marketing-Säulen')).toBe(true);
    expect(KG_KARTE_FRAGE.test('Säulen ohne Bezug')).toBe(false);
    expect(wahl('Hak das Follow-up für Firma X ab')).toContain('followup_erledigen');
    expect(wahl('Gib den Lead an Person Y ab')).toContain('crm_vorschlag');
  });
});

describe('Marketing-Start — Anfragen nach Berliner Tag (Befund 8)', () => {
  it('eine Anfrage am 22.12. um 23:30 Uhr UTC zählt zum 23.12. (Berlin)', () => {
    const b = { id: 'b1', titel: 'Erfundener Beitrag', kanal: 'linkedin', status: 'veroeffentlicht', wirkung: [{ art: 'anfrage', am: '2026-12-22T23:30:00.000Z' }] } as never;
    const lage = marketingStartLage({ beitraege: [b] }, '2026-12-23', '2026-12-29', '2026-12-23');
    expect(lage.find(e => e.id === 'anfragen')?.wert).toBe('1');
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
    expect(quelle).toMatch(/if \(!person\) return (\{ ok: false, r: )?fehlschlag\('rechte'/);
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
