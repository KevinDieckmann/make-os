// Wächter A3 „Manni zeigt statt erzählt“ (22.12.): Bild-Objekte zu Antworten — nie Fremdtext, Grenzen, höchstens eines je Antwort, Wege über WEG.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import {
  antwortBildAus, bildDerAntwort, bildAusDaten, trichterBild, ampelBild, zielBild, zeitstrahlBild, vergleichBild, vorDreissig,
  bildZiel, bildSatz, bildTitel, trichterZeilen, ampelZeilen, zielTeile, zeitstrahlSaeulen, vergleichTeile, BILD_GRENZEN, BILD_ARTEN,
  liquiditaetBild, lastBild, planBild, wegBild, firmenBild, firmenZeilen,
} from '@/lib/manni/antwort-bild';

const FREMD = 'Beispiel GmbH Geheimprojekt';
const enthaeltFremd = (x: unknown) => JSON.stringify(x).includes('Beispiel') || JSON.stringify(x).includes('Geheim');

describe('Prüfstelle antwortBildAus', () => {
  it('lässt keinen Fremdtext durch — Titel, Namen, unbekannte Felder fallen weg oder das Bild ganz', () => {
    expect(antwortBildAus({ art: 'trichter', stufen: [{ stufe: FREMD, anzahl: 1, wert: 1, gewichtet: 1 }], offen: 1, gewichtet: 1 })).toBeNull();
    const t = antwortBildAus({ art: 'trichter', titel: FREMD, stufen: [{ stufe: 'angebot', anzahl: 2, wert: 5000, gewichtet: 2500, name: FREMD }], offen: 5000, gewichtet: 2500 });
    expect(t).not.toBeNull();
    expect(enthaeltFremd(t)).toBe(false);
    const a = antwortBildAus({ art: 'ampel', zaehler: { rot: 1, gelb: 0 }, punkte: [{ id: 'ch-1', wert: 20, ampel: 'rot', grund: FREMD, titel: FREMD }], weitere: 0 });
    expect(a).not.toBeNull();
    expect(enthaeltFremd(a)).toBe(false);
    expect(antwortBildAus({ art: 'ampel', zaehler: { rot: 1, gelb: 0 }, punkte: [{ id: FREMD, wert: 20, ampel: 'rot' }], weitere: 0 })).toBeNull();
    expect(antwortBildAus({ art: 'ziel', zeitraum: FREMD, gewonnen: 1, gewichtet: 1, best: 1, ziel: 2, urteil: 'knapp' })).toBeNull();
    expect(antwortBildAus({ art: 'vergleich', groesse: FREMD, wann: 'vor-30', vorher: 1, jetzt: 2 })).toBeNull();
    expect(antwortBildAus({ art: 'unbekannt' })).toBeNull();
    expect(antwortBildAus('text')).toBeNull();
  });

  it('hält die Grenzen ein (Stufen, Punkte, Tage, Beträge, Wert 0–100)', () => {
    const stufe = { stufe: 'angebot', anzahl: 1, wert: 1, gewichtet: 1 };
    expect(antwortBildAus({ art: 'trichter', stufen: Array(BILD_GRENZEN.stufen + 1).fill(stufe), offen: 1, gewichtet: 1 })).toBeNull();
    const p = { id: 'ch-a', wert: 10, ampel: 'rot' };
    expect(antwortBildAus({ art: 'ampel', zaehler: { rot: 9, gelb: 0 }, punkte: Array(BILD_GRENZEN.punkte + 1).fill(p), weitere: 0 })).toBeNull();
    expect(antwortBildAus({ art: 'ampel', zaehler: { rot: 1, gelb: 0 }, punkte: [{ ...p, wert: 101 }], weitere: 0 })).toBeNull();
    const tag = { tag: '2026-12-22', anzahl: 1, belegt: 0 };
    expect(antwortBildAus({ art: 'zeitstrahl', von: '2026-12-22', tage: Array(BILD_GRENZEN.tage + 1).fill(tag) })).toBeNull();
    expect(antwortBildAus({ art: 'ziel', zeitraum: '2026-12', gewonnen: -1, gewichtet: 1, best: 1, ziel: null, urteil: 'ohne_ziel' })).toBeNull();
    expect(antwortBildAus({ art: 'ziel', zeitraum: '2026-12', gewonnen: 2e10, gewichtet: 1, best: 1, ziel: null, urteil: 'ohne_ziel' })).toBeNull();
  });

  it('höchstens EIN Bild je Antwort: das zuletzt gelieferte gültige', () => {
    const v = vergleichBild('traktion-index', 'vor-30', 40, 52)!;
    const z = zielBild({ name: 'Q4 2026', gewonnen: 1000, gewichtet: 500, bestCase: 3000, ziel: 2000, urteil: 'luecke' })!;
    expect(bildDerAntwort([v, z, { art: 'kaputt' }])).toEqual(z);
    expect(bildDerAntwort([])).toBeNull();
    expect(bildAusDaten({ bild: v })).toEqual(v);
    expect(bildAusDaten({ extern: {} })).toBeNull();
    expect(bildAusDaten(null)).toBeNull();
  });
});

describe('Bauer', () => {
  it('Trichter aus jeStufe — leere Pipeline ohne Bild, unbekannte Stufen weg', () => {
    expect(trichterBild([{ stufe: 'angebot', anzahl: 0, wert: 0, gewichtet: 0 }])).toBeNull();
    const t = trichterBild([
      { stufe: 'qualifiziert', anzahl: 4, wert: 20000, gewichtet: 2000 },
      { stufe: 'angebot', anzahl: 2, wert: 10000, gewichtet: 5000 },
      { stufe: 'gewonnen', anzahl: 9, wert: 1, gewichtet: 1 },
    ])!;
    expect(t.stufen.map(s => s.stufe)).toEqual(['qualifiziert', 'angebot']);
    expect(t.offen).toBe(30000);
    expect(trichterZeilen(t)[0].anteil).toBe(1);
    expect(bildSatz(t)).toContain('6 offene Deals');
  });

  it('Ampel-Liste: nur Kennung, Wert, Ampel, Grund-Schlüssel — grüne raus, Rest gezählt', () => {
    const liste = Array.from({ length: 8 }, (_, i) => ({ id: `ch-${i}`, wert: 10 + i * 10, ampel: (i < 3 ? 'rot' : i < 7 ? 'gelb' : 'gruen') as 'rot' | 'gelb' | 'gruen', arten: ['still'], titel: FREMD, gruende: [FREMD] }));
    const a = ampelBild(liste)!;
    expect(a.punkte).toHaveLength(5);
    expect(a.weitere).toBe(2);
    expect(a.zaehler).toEqual({ rot: 3, gelb: 4 });
    expect(enthaeltFremd(a)).toBe(false);
    expect(ampelZeilen(a)[0].wort).toBe('still');
    expect(ampelBild([{ id: 'ch-x', wert: 90, ampel: 'gruen' }])).toBeNull();
    expect(bildZiel(a, 'ch-0').href).toContain('ch-0');
    expect(bildZiel(a, 'ch-fremd').href).not.toContain('ch-fremd');
  });

  it('Ziel: Lücke ist gelb (nie rot), ohne Ziel kein Ziel-Strich', () => {
    const z = zielBild({ name: '2026-12', gewonnen: 1000, gewichtet: 500, bestCase: 3000, ziel: 4000, urteil: 'luecke' })!;
    expect(zielTeile(z).ton).toBe('achtung');
    expect(bildTitel(z)).toContain('Dezember 2026');
    const o = zielBild({ name: '2026-12', gewonnen: 0, gewichtet: 0, bestCase: 0, ziel: null, urteil: 'ohne_ziel' })!;
    expect(zielTeile(o).ziel).toBeNull();
    expect(bildSatz(o)).toContain('ohne Vertriebsziel');
  });

  it('Zeitstrahl zählt je Tag aus dem Starttag — ohne Termine kein Bild, höchstens 14 Tage', () => {
    expect(zeitstrahlBild('2026-12-22', 7, [])).toBeNull();
    const z = zeitstrahlBild('2026-12-22', 31, [{ start: '2026-12-22' }, { start: '2026-12-22' }, { start: '2026-12-23', belegt: true }, { start: '2027-03-01' }])!;
    expect(z.tage).toHaveLength(BILD_GRENZEN.tage);
    expect(z.tage[0]).toEqual({ tag: '2026-12-22', anzahl: 2, belegt: 0 });
    expect(z.tage[1].belegt).toBe(1);
    expect(zeitstrahlSaeulen(z)[0].wt).toBe('Di');
    expect(bildZiel(z).href).toContain('2026-12-22');
  });

  it('Vergleich: Rückgang gelb, ohne Vorher kein Bild; vor 30 Tagen wie verlaufAus', () => {
    expect(vergleichBild('traktion-index', 'vor-30', null, 50)).toBeNull();
    const v = vergleichBild('traktion-index', 'vor-30', 60, 48)!;
    expect(vergleichTeile(v)).toMatchObject({ richtung: 'ab', ton: 'achtung', delta: '−12' });
    expect(bildSatz(v)).toContain('12 weniger');
    expect(vorDreissig({ '2026-11-01': { index: 40 }, '2026-11-20': { index: 45 }, '2026-12-21': { index: 50 } }, '2026-12-22')).toBe(45);
    expect(vorDreissig({}, '2026-12-22')).toBeNull();
  });

  it('jede Art hat Titel, Satz und einen Weg unter /os', () => {
    const bilder = [
      trichterBild([{ stufe: 'angebot', anzahl: 1, wert: 100, gewichtet: 50 }]),
      ampelBild([{ id: 'ch-1', wert: 30, ampel: 'rot' }]),
      zielBild({ name: 'Q1 2027', gewonnen: 1, gewichtet: 1, bestCase: 1, ziel: 2, urteil: 'knapp' }),
      zeitstrahlBild('2026-12-22', 7, [{ start: '2026-12-24' }]),
      vergleichBild('traktion-index', 'vor-30', 1, 2),
      // 23.12. (Planen per Stimme)
      liquiditaetBild({ start: 1000, wochen: [{ von: '2026-12-21', stand: 900 }, { von: '2026-12-28', stand: -50 }] }),
      lastBild([{ woche: '2026-12-21', belastbar: 30, bedarf: 35, stufe: 'ueber' }]),
      planBild([{ teil: 'zeit', ampel: 'gruen', grund: 'zeit_passt', wert: 4 }, { teil: 'geld', ampel: 'gelb', grund: 'geld_tiefpunkt', wert: 120 }, { teil: 'todos', ampel: 'rot', grund: 'todos_ueberfaellig', wert: 1 }]),
      wegBild('z-1', [{ id: 'ms-1', lage: 'frei', offen: 2 }]),
      // 24.12. (Aufgaben je Firma)
      firmenBild([{ space: 'g-0a1b2c3d-aaaa', offen: 3, ueberfaellig: 1, bald: 1, kritisch: 0, ohneZustaendig: 0 }]),
    ];
    expect(bilder.map(b => b?.art)).toEqual([...BILD_ARTEN]);
    for (const b of bilder) {
      expect(bildZiel(b!).href.startsWith('/os')).toBe(true);
      expect(bildTitel(b!).length).toBeGreaterThan(3);
      expect(bildSatz(b!).length).toBeGreaterThan(10);
    }
  });
});

describe('Verdrahtung', () => {
  const lies = (p: string) => readFileSync(p, 'utf8');
  it('Werkzeuge liefern das Bild über daten.bild, die Route nur über die Prüfstelle', () => {
    expect(lies('lib/manni/automatik-werkzeuge.ts')).toMatch(/ampelBild\(liste\)/);
    expect(lies('lib/manni/automatik-werkzeuge.ts')).toMatch(/zielBild\(pr\)/);
    expect(lies('lib/manni/crm-werkzeuge.ts')).toMatch(/trichterBild\(pr\.jeStufe\)/);
    expect(lies('lib/manni/crm-werkzeuge.ts')).toMatch(/vergleichBild\('traktion-index'/);
    expect(lies('lib/manni/termin-werkzeug.ts')).toMatch(/zeitstrahlBild\(/);
    const r = lies('app/api/kimmi/route.ts');
    expect(r).toMatch(/bildAusDaten\(lauf\.ergebnis\.daten\)/);
    expect(r).toMatch(/bildDerAntwort\(bildKandidaten\)/);
    expect(lies('components/os/manni/ManniDock.tsx')).toMatch(/antwortBildAus\(d\.bild\)/);
  });
  it('der Zeichner rechnet nichts und nimmt keine Farb-Literale', () => {
    const z = lies('components/os/manni/AntwortBild.tsx');
    expect(z).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(z).not.toMatch(/rgba?\(/);
    expect(z).not.toMatch(/Math\.(max|min)\(/);
    expect(z).not.toMatch(/router\.push|window\.open/);
  });
});

describe('Bild „firmen“ (24.12., Aufgaben je Firma)', () => {
  const G = 'g-0a1b2c3d-aaaa';
  it('nur Spaces mit Offenem, Überfälliges zuerst, ohne Namen', () => {
    const b = firmenBild([
      { space: 'kdv', offen: 5, ueberfaellig: 0, bald: 2, kritisch: 0, ohneZustaendig: 1 },
      { space: G, offen: 2, ueberfaellig: 2, bald: 0, kritisch: 1, ohneZustaendig: 0 },
      { space: 'ug', offen: 0, ueberfaellig: 0, bald: 0, kritisch: 0, ohneZustaendig: 0 },
    ])!;
    expect(b.zeilen.map(z => z.space)).toEqual([G, 'kdv']);
    expect(antwortBildAus(b)).toEqual(b);
    const z = firmenZeilen(b);
    expect(z[0].wort).toBe('Gesellschaft');
    expect(z[0].ton).toBe('kritisch');
    expect(enthaeltFremd(b)).toBe(false);
    expect(bildZiel(b).href).toContain('/os/aufgaben');
  });
  it('Prüfstelle verwirft fremde Kennungen und Texte', () => {
    expect(antwortBildAus({ art: 'firmen', zeilen: [{ space: FREMD, offen: 1, ueberfaellig: 0, bald: 0, kritisch: 0, ohneZustaendig: 0 }], weitere: 0 })).toBeNull();
    expect(firmenBild([])).toBeNull();
  });
});
