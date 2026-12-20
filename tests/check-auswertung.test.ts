// Innovations-Check — Auswertung (24.10.): der Nachbau in lib/check/auswertung.ts liefert für dieselben Eingaben dieselben Werte
// wie die verbindliche Referenz der Bauanleitung (Kopie: tests/fixtures/check-referenz/scoring.cjs). Erst die vier Testfälle der
// Anleitung wörtlich, dann viele Zufallsfälle gegen die Referenz.
import { describe, it, expect } from 'vitest';
import { createRequire } from 'node:module';
import { VORLAGEN, alleFragen, vorlageVon } from '@/lib/check/katalog';
import { auswerten, luecken, leadPunkte, punkteFuer, profilAus, zeitPotenzial, saeulenAuswerten, naechsteSchritte, schrittBand } from '@/lib/check/auswertung';
import { ergebnisSaetze, saeulenSaetze } from '@/lib/check/manni-texte';
import { kurzSequenz, langeStrecke } from '@/lib/check/ablauf';
import { ergebnisAnsicht } from '@/lib/check/ergebnis';
import type { CheckAntworten, CheckProfil } from '@/lib/check/typen';

const require = createRequire(import.meta.url);
const referenz = require('./fixtures/check-referenz/scoring.cjs') as {
  score: (c: unknown, r: unknown, p: unknown, a: unknown) => Record<string, unknown>;
  gaps: (r: unknown, b: unknown, branche: string) => unknown[];
  leadScore: (ls: unknown, p: unknown, r: unknown, v: unknown) => { punkte: number; klasse: string };
};
const V = VORLAGEN['innovations-check'];
const VV = VORLAGEN['vertriebs-check'];
const { katalog, regeln, benchmarks, leadScoring } = V;
const pick = (id: string, i: number | string) => ({ optionIds: [`${id}_${i}`] });

describe('Testfälle der Bauanleitung (test_scoring.js)', () => {
  it('Fall 1: Handwerk, nur Kurzcheck, niedrige Werte', () => {
    const a: CheckAntworten = { B1: pick('B1', 1), B3: pick('B3', 1), C1: pick('C1', 1), C2: pick('C2', 1), C5: { belegScore: 1 }, C7: pick('C7', 1),
      D1: pick('D1', 1), D7: pick('D7', 1), D8: pick('D8', 1), E1: pick('E1', 1), E4: pick('E4', 2), G1: pick('G1', 0) };
    const r = auswerten(katalog, regeln, { branche: 'handwerk' }, a);
    expect(r.dimensionen).toEqual({ strategie: 25, ki: 25, automatisierung: 25, daten: 38, team: 0 });
    expect(r.robotik_gewertet).toBe(false);
    expect(r.gewichte.team).toBe(15);
    expect(r.gesamt).toBe(23);
    expect(r.stufe).toBe(2);
    expect(r.genauigkeit).toBe('vorlaeufig');
    expect(luecken(r, benchmarks, 'handwerk')[0].dimension).toBe('team');
    expect(leadPunkte(leadScoring, { groesse: '10-49', umsatz: '1-5m', rolle: 'inhaber_gf', budgetPunkte: 2, branche: 'handwerk' }, r, { gespraechGebucht: true, gratisProdukte: 1 }))
      .toEqual({ punkte: 31, klasse: 'A' });
  });
  it('Fall 2: hohe Klickwerte ohne Beleg → KI höchstens 60', () => {
    const r = auswerten(katalog, regeln, { branche: 'tech' }, { C1: pick('C1', 4), C2: pick('C2', 4), C5: { belegScore: 0 }, C7: pick('C7', 4) });
    expect(r.dimensionen.ki).toBe(60);
  });
  it('Fall 3: Robotik relevant und beantwortet → 5 % Robotik, 10 % Team', () => {
    const r = auswerten(katalog, regeln, { branche: 'produktion' }, { F1: pick('F1', 4), G1: pick('G1', 4), B1: pick('B1', 4) });
    expect(r.gewichte.robotik).toBe(5);
    expect(r.gewichte.team).toBe(10);
    expect(r.gesamt).toBe(100);
    expect(r.stufe).toBe(5);
  });
  it('Fall 4: Mehrfachauswahl', () => {
    expect(auswerten(katalog, regeln, { branche: 'tech' }, { C4: { optionIds: ['C4_0', 'C4_1', 'C4_2', 'C4_3'] } }).dimensionen.ki).toBe(75);
    expect(auswerten(katalog, regeln, { branche: 'tech' }, { C4: { optionIds: ['C4_keine'] } }).dimensionen.ki).toBe(0);
  });
});

/** Kleiner, fester Zufall (Mulberry32) — dieselben Fälle bei jedem Lauf. */
function zufall(saat: number) {
  let s = saat >>> 0;
  return () => { s += 0x6d2b79f5; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

describe('gleich wie die Referenz (600 Zufallsfälle)', () => {
  const fragen = alleFragen(katalog);
  const branchen = ['handwerk', 'dienstleistung', 'tech', 'produktion', 'handel', 'gesundheit', 'immobilien', 'sonstige'];
  it('score, gaps und leadScore stimmen überein', () => {
    const z = zufall(20261024);
    for (let n = 0; n < 600; n++) {
      const a: CheckAntworten = {};
      for (const f of fragen) {
        if (z() < 0.35) continue;
        if (f.typ === 'einfach' && f.optionen?.length) a[f.id] = { optionIds: [f.optionen[Math.floor(z() * f.optionen.length)].id] };
        else if (f.typ === 'mehrfach' && f.optionen?.length) {
          const ids = f.optionen.filter(() => z() < 0.4).map(o => o.id);
          a[f.id] = { optionIds: ids.includes('C4_keine') ? ['C4_keine'] : ids };
        } else if (f.typ === 'beleg' && z() < 0.8) a[f.id] = { belegScore: Math.floor(z() * 5) };
      }
      const profil: CheckProfil = { branche: branchen[Math.floor(z() * branchen.length)], ...(z() < 0.1 ? { logistik: true } : {}) };
      const mein = auswerten(katalog, regeln, profil, a);
      const ref = referenz.score(katalog, regeln, profil, a);
      expect(mein).toEqual(ref);
      expect(luecken(mein, benchmarks, profil.branche)).toEqual(referenz.gaps(ref, benchmarks, profil.branche!));
      const lp = { ...profil, groesse: ['solo', '2-9', '10-49', '50-249', '250+'][Math.floor(z() * 5)], rolle: ['inhaber_gf', 'innovation_ki', 'it'][Math.floor(z() * 3)], ...(z() < 0.5 ? { budgetPunkte: Math.floor(z() * 5) } : {}) };
      const v = { gespraechGebucht: z() < 0.3, berichtGeoeffnet: z() < 0.5, gratisProdukte: Math.floor(z() * 3) };
      expect(leadPunkte(leadScoring, lp, mein, v)).toEqual(referenz.leadScore(leadScoring, lp, ref, v));
    }
  });
});

describe('Hilfen', () => {
  it('Katalog: 66 Fragen, 20 im Kurzcheck (seit 30.10. nur Innovation; seit 31.10. mit einer Pflichtfrage in eigenen Worten)', () => {
    expect(alleFragen(katalog)).toHaveLength(katalog.anzahl_fragen);
    expect(katalog.anzahl_fragen).toBe(66);
    expect(alleFragen(katalog).filter(f => f.kurzcheck)).toHaveLength(katalog.anzahl_kurzcheck);
    expect(kurzSequenz(V).map(f => f.id)).toEqual(['A1', 'A2', 'A6', 'B1', 'B2', 'B4', 'C1', 'C2', 'C3', 'C5', 'D1', 'D2', 'D7', 'E1', 'E4', 'E6', 'G1', 'G2', 'G6', 'W1']);
    expect(katalog.abschnitte.some(x => x.id === 'S' || x.id === 'V')).toBe(false);
    // Jede Frage eines Säulen-Checks hat fünf Antworten mit 0 bis 4 Punkten, in dieser Reihenfolge.
    for (const f of alleFragen(VV.katalog).filter(x => x.abschnitt.startsWith('V'))) expect(f.optionen?.map(o => o.punkte), f.id).toEqual([0, 1, 2, 3, 4]);
  });
  it('Innovations-Check: nächste Schritte je Dimension in allen drei Bändern, neutral formuliert', () => {
    for (const d of ['strategie', 'ki', 'automatisierung', 'daten', 'robotik', 'team'] as const)
      for (const b of ['niedrig', 'mittel', 'hoch'] as const) expect(regeln.dimension_schritte?.[d]?.[b], `${d}/${b}`).toBeTruthy();
    expect(regeln.saeulen).toBeUndefined();
    expect(JSON.stringify(regeln.dimension_schritte)).not.toMatch(/MAKE|Fokus Innovation|KD Ventures|KEMARIS|Kevin|Malin/i);
  });
  it('unbewerteter Beleg zählt nicht', () => {
    const c5 = alleFragen(katalog).find(f => f.id === 'C5')!;
    expect(punkteFuer(c5, { freitext: 'Wir schreiben Angebote mit KI.' })).toBeNull();
  });
  it('Profil aus den A-Fragen, Budget aus B2, Phase aus J1', () => {
    const p = profilAus(katalog, { A1: { optionIds: ['A1_2'], zusatz: true }, A2: pick('A2', 2), A5: pick('A5', 0), B2: pick('B2', 3), J1: pick('J1', 0) });
    expect(p).toEqual({ branche: 'tech', startup: true, groesse: '10-49', rolle: 'inhaber_gf', budgetPunkte: 3, phase: 0 });
    expect(profilAus(katalog, { A1: { optionIds: ['A1_7'], optionText: 'Logistik' } })).toEqual({ branche: 'sonstige', branche_sonstige: 'Logistik' });
  });
  it('Zeit-Potenzial aus D7 als Spanne', () => {
    expect(zeitPotenzial(regeln, { D7: pick('D7', 0) })).toEqual({ stunden: 10, von: 7, bis: 13 });
    expect(zeitPotenzial(regeln, {})).toBeNull();
  });
  it('Zoes Sätze: gleichauf statt „am stärksten“, Lücke nur bei echtem Abstand', () => {
    const basis = { stufe: 3, stufe_name: 'Anwender', gesamt: 50, genauigkeit: 'genau' as const };
    const gleich = ergebnisSaetze({ ...basis, dimensionen: { strategie: 50, ki: 50, automatisierung: 50, daten: 50, team: 50 } }, []);
    expect(gleich[1]).toBe('In allen Bereichen liegst du gleichauf bei 50 Punkten.');
    expect(gleich[2]).toBe('In keinem Bereich liegst du unter dem Branchenwert.');
    const ungleich = ergebnisSaetze({ ...basis, dimensionen: { strategie: 70, ki: 30, automatisierung: 50, daten: 50, team: 50 } },
      [{ dimension: 'ki', wert: 30, branche: 45, abstand: 15 }]);
    expect(ungleich[1]).toBe('Am stärksten bist du bei Strategie und Führung mit 70 Punkten.');
    expect(ungleich[2]).toContain('KI im Alltag: 30 gegenüber 45 Punkten');
  });
});

describe('Säulen-Checks (Vertriebscheck) — eigene Bereiche, Innovation läuft getrennt', () => {
  const R = VV.regeln, K = VV.katalog;
  const ohneInno = { gesamt: 0, dimensionen: {}, stufe: 1, stufe_name: '' };
  it('jeder Bereich wie ein Dimensionswert, Gesamt = Mittel der beantworteten Bereiche', () => {
    const a: CheckAntworten = { V1: pick('V1', 4), V6: pick('V6', 2), V2: pick('V2', 1), V3: pick('V3', 0) };
    const r = saeulenAuswerten(K, R, a, ohneInno);
    expect(r.werte).toEqual({ organisation: 75, zahlen: 13 });
    expect(r.gesamt).toBe(Math.round((75 + 13) / 2));
    expect(r.stufe_name).toBe('Auf Kurs');
  });
  it('unbeantwortete Bereiche zählen nicht', () => {
    const r = saeulenAuswerten(K, R, { V5: pick('V5', 4) }, ohneInno);
    expect(r.werte).toEqual({ neukunden: 100 });
    expect(r.gesamt).toBe(100);
    expect(r.stufe_name).toBe('Vorreiter');
  });
  it('ohne Säulen in der Vorlage gilt die Innovation allein (Innovations-Check)', () => {
    const r = saeulenAuswerten(katalog, regeln, { B1: pick('B1', 4) }, { gesamt: 42, dimensionen: { ki: 42 }, stufe: 3, stufe_name: 'Anwender' });
    expect(r).toEqual({ werte: { innovation: 42 }, gesamt: 42, stufe: 3, stufe_name: 'Anwender' });
  });
  it('nächste Schritte: die zwei schwächsten Bereiche, Band nach Wert, Gleichstand in der Reihenfolge der Bereiche', () => {
    expect(schrittBand(40)).toBe('niedrig'); expect(schrittBand(41)).toBe('mittel'); expect(schrittBand(70)).toBe('mittel'); expect(schrittBand(71)).toBe('hoch');
    const x = naechsteSchritte(R, { organisation: 30, zahlen: 30, neukunden: 80 });
    expect(x.map(y => [y.saeule, y.band])).toEqual([['organisation', 'niedrig'], ['zahlen', 'niedrig']]);
    expect(x[0].text).toBe(R.naechste_schritte!.organisation!.niedrig);
    expect(naechsteSchritte(R, { neukunden: 55 }).map(y => y.band)).toEqual(['mittel']);
  });
  it('Zoe: Stufe, stärkster Bereich, größter Hebel — Zahlen nur aus dem Ergebnis', () => {
    const z = saeulenSaetze({ werte: { organisation: 70, zahlen: 20, neukunden: 45 }, gesamt: 45, stufe: 3, stufe_name: 'Auf Kurs' }, 'vorlaeufig', { organisation: 'Organisation', zahlen: 'Zahlen', neukunden: 'Neukunden' });
    expect(z[0]).toBe('Du stehst auf Stufe 3: Auf Kurs (45 von 100 Punkten).');
    expect(z[1]).toBe('Am stärksten bist du bei Organisation mit 70 Punkten.');
    expect(z[2]).toContain('Den größten Hebel hat Zahlen mit 20 Punkten.');
    expect(z[3]).toContain('vorläufiges Ergebnis');
  });
  it('Vorlagen bleiben neutral: keine Firmen, Marken oder Personen in Bereichen, Stufen und Schritten', () => {
    for (const W of [VV, VORLAGEN['sichtbarkeits-test'], VORLAGEN['sichtbarkeit-vertrieb']]) {
      const texte = JSON.stringify([W.katalog.abschnitte, W.regeln.naechste_schritte, W.regeln.saeulen_stufen, W.regeln.siegel]);
      expect(texte).not.toMatch(/MAKE|Fokus Innovation|KD Ventures|KEMARIS|Kevin|Malin/i);
    }
  });
});

// ── 13.12.: mehr Substanz — zu jedem nächsten Schritt drei Handgriffe und ein Wirkungs-Merkmal ───────────────────────────
describe('Check: Schritte mit Handgriffen (schritte_mehr)', () => {
  const BAENDER = ['niedrig', 'mittel', 'hoch'] as const;
  it('beide aktiven Checks: je Bereich und Band drei Handgriffe und ein Satz zur Wirkung, neutral und ohne Gedankenstriche', () => {
    const inno = VORLAGEN['innovations-check'].regeln, sv = VORLAGEN['sichtbarkeit-vertrieb'].regeln;
    const paare: [typeof inno, string[]][] = [[inno, Object.keys(inno.dimension_schritte ?? {})], [sv, Object.keys(sv.naechste_schritte ?? {}).filter(k => k !== 'regel')]];
    for (const [r, bereiche] of paare) {
      expect(bereiche.length).toBe(6);
      for (const b of bereiche) for (const band of BAENDER) {
        const m = r.schritte_mehr?.[b]?.[band];
        expect(m?.so.length, `${b}/${band}`).toBe(3);
        expect((m?.woran ?? '').length, `${b}/${band}`).toBeGreaterThan(20);
      }
      const texte = JSON.stringify(r.schritte_mehr);
      expect(texte).not.toMatch(/MAKE|Fokus Innovation|KD Ventures|KEMARIS|Kevin|Malin/i);
      expect(texte).not.toMatch(/[—–]/);
      expect(texte).not.toMatch(/\b(Sie|Ihre|Ihnen|Ihr)\b/);
    }
  });
  it('das Ergebnis trägt die Handgriffe am Schritt; ohne Angabe steht der Schritt allein', async () => {
    const { ergebnisAnsicht } = await import('@/lib/check/ergebnis');
    const V = VORLAGEN['sichtbarkeit-vertrieb'];
    const antworten: CheckAntworten = Object.fromEntries(alleFragen(V.katalog).filter(f => f.optionen?.length).map((f, i) => [f.id, { optionIds: [f.optionen![i % 3].id] }]));
    const { ansicht } = ergebnisAnsicht(V, antworten);
    expect(ansicht.schritte.length).toBeGreaterThan(0);
    for (const x of ansicht.schritte) {
      expect(x.mehr?.so.length, x.name).toBe(3);
      expect(x.mehr).toEqual(V.regeln.schritte_mehr?.[x.saeule]?.[x.band]);
    }
    const ohne = ergebnisAnsicht({ ...V, regeln: { ...V.regeln, schritte_mehr: undefined } }, antworten).ansicht;
    expect(ohne.schritte.every(x => x.mehr === undefined)).toBe(true);
    expect(ohne.schritte.map(x => x.text)).toEqual(ansicht.schritte.map(x => x.text));
  });
  it('Startbild: höchstens drei Karten „Das bekommst du“ je aktivem Check', () => {
    for (const id of ['innovations-check', 'sichtbarkeit-vertrieb']) {
      const b = VORLAGEN[id].seite.bekommst ?? [];
      expect(b.length, id).toBe(3);
      expect(b.map(x => x.bild)).toEqual(['stufe', 'vergleich', 'schritte']);
      expect(JSON.stringify(b)).not.toMatch(/[—–]|MAKE|Kevin|Malin/);
    }
  });
});

// ── Sichtbarkeits- und Vertriebs-Check: ausführliche Fassung (13.12., Kevin: „einen größeren … viel tiefer“) ──
describe('Sichtbarkeits- und Vertriebs-Check: kurz oder ausführlich', () => {
  const v = vorlageVon('sichtbarkeit-vertrieb')!;
  const fragen = alleFragen(v.katalog);
  const mitPunkten = fragen.filter(f => f.optionen?.some(o => typeof o.punkte === 'number'));
  const alle = (stufe: number): CheckAntworten => Object.fromEntries(fragen.map(f => [f.id, f.typ === 'offen' ? { freitext: 'x', am: 'jetzt' } : { optionIds: [f.optionen![Math.min(stufe, f.optionen!.length - 1)].id], am: 'jetzt' }]));

  it('der Kurzcheck bleibt, je Bereich kommen fünf Vertiefungsfragen dazu, und jede hat fünf Antworten mit 0 bis 4 Punkten', () => {
    expect(fragen).toHaveLength(v.katalog.anzahl_fragen);
    expect(fragen.filter(f => f.kurzcheck)).toHaveLength(17);
    for (const a of v.katalog.abschnitte.filter(x => !!x.saeule)) {
      expect(a.fragen.filter(f => f.kurzcheck), a.id).toHaveLength(2);
      expect(a.fragen.filter(f => !f.kurzcheck), a.id).toHaveLength(5);
      expect(a.satz_tiefer, a.id).toBeTruthy();
    }
    for (const f of mitPunkten) expect(f.optionen!.map(o => o.punkte), f.id).toEqual([0, 1, 2, 3, 4]);
    expect(v.seite.umfang?.lang.name).toBe('Ausführlich');
    // Website-Regel: keine Gedankenstriche in Fragen und Antworten.
    expect(JSON.stringify(v.katalog.abschnitte)).not.toMatch(/[—–]/);
  });

  it('ausführlich: erst der Kurzcheck, dann die Vertiefung in der Reihenfolge der Bereiche, keine Zusatzfragen am Ende', () => {
    const strecke = langeStrecke(v, { antworten: alle(2) });
    expect(strecke.filter(x => x.phase === 'kurzcheck')).toHaveLength(17);
    expect(strecke.filter(x => x.phase === 'vertiefung')).toHaveLength(30);
    expect(strecke.filter(x => x.phase === 'branche')).toHaveLength(0);
    expect(strecke.some(x => x.f.id === 'A5' || x.f.abschnitt === 'X')).toBe(false);
    expect(strecke.findIndex(x => x.phase === 'vertiefung')).toBe(17);
  });

  it('Ergebnis: kurz vorläufig mit zwei Schritten, ausführlich genau mit drei Schritten samt Handgriffen', () => {
    const kurz = Object.fromEntries(Object.entries(alle(1)).filter(([id]) => fragen.find(f => f.id === id)!.kurzcheck));
    const a = ergebnisAnsicht(v, kurz).ansicht;
    expect(a.genauigkeit).toBe('vorlaeufig');
    expect(a.schritte).toHaveLength(2);
    const b = ergebnisAnsicht(v, alle(1)).ansicht;
    expect(b.genauigkeit).toBe('genau');
    expect(b.gesamt).toBe(25);
    expect(b.schritte).toHaveLength(3);
    for (const s of b.schritte) expect(s.mehr?.so).toHaveLength(3);
  });
});
