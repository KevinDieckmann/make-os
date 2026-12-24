// ─── Gesundheitspläne (Reha · Wiedereinstieg · Ziel) im Erholungs-Bestand — Modell und Lage (24.12.) ──────────────────────────────
// Rein, ohne Datenordner. Geprüft: additiv (ohne Pläne bit-gleich), Schritte plan · plan-stufe · plan-checkin · weg, Grenzen als Fehler (nie gekürzt),
// die Lage (aktuelle Stufe, überfällig, nächster Check-in) und die Hilfen der Karten. Alle Beispiele neutral erfunden.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { erholungAnwenden, erholungSaeubern, leereErholung, ErholungFehler, ERHOLUNG_GRENZEN, PLAN_HINWEIS, nurEntfernen, erholungFuerBetrachter } from '@/lib/gesundheit/erholung';
import { planLage, planLagen, naechsterCheckin, stufenAusText, planSatz } from '@/lib/gesundheit/plan-lage';
import { PLAN_STUFEN_MAX, wochentageAus } from '@/lib/manni/aktionen/privat';

let n = 0;
const id = (p: string) => `${p}-${++n}`;
const JETZT = '2026-12-24T09:00:00.000Z';

function mitPlan() {
  return erholungAnwenden(leereErholung(), [{ op: 'plan', plan: { titel: 'Zurück in Bewegung', art: 'wiedereinstieg', start: '2026-12-01', checkinAlleTage: 7, stufen: [{ name: 'Stufe 1', bis: '2026-12-10' }, { name: 'Stufe 2', bis: '2026-12-31', kriterium: 'ohne Pause' }, { name: 'Stufe 3' }] } }], JETZT, id);
}

describe('Gesundheitsplan — Modell', () => {
  it('additiv: ein Bestand ohne Pläne trägt kein Feld plaene (rechnet wie vorher)', () => {
    const s = erholungSaeubern({ v: 1, programme: [], einheiten: [], behandlungen: [], ziele: [], fokus: '', einstellungen: {} })!;
    expect('plaene' in s).toBe(false);
    expect(planLagen(s.plaene, '2026-12-24')).toEqual([]);
  });
  it('anlegen mit Stufen, säubern lässt alles stehen', () => {
    const s = mitPlan();
    expect(s.plaene).toHaveLength(1);
    const p = erholungSaeubern(JSON.parse(JSON.stringify(s)))!.plaene![0];
    expect(p).toMatchObject({ titel: 'Zurück in Bewegung', art: 'wiedereinstieg', start: '2026-12-01', checkinAlleTage: 7, status: 'aktiv' });
    expect(p.stufen.map(x => x.name)).toEqual(['Stufe 1', 'Stufe 2', 'Stufe 3']);
  });
  it('Stufe abhaken stempelt den Tag, zurücknehmen nimmt ihn; neue Stufe; Stufe entfernen nur über plan-stufe-weg', () => {
    let s = mitPlan();
    const p = s.plaene![0];
    s = erholungAnwenden(s, [{ op: 'plan-stufe', id: p.id, stufeKennung: p.stufen[0].id, stufe: { erledigt: true, tag: '2026-12-09' } }], JETZT, id);
    expect(s.plaene![0].stufen[0].erledigtAm).toBe('2026-12-09');
    s = erholungAnwenden(s, [{ op: 'plan-stufe', id: p.id, stufe: { name: 'Stufe 4', bis: '2027-01-15' } }], JETZT, id);
    expect(s.plaene![0].stufen).toHaveLength(4);
    s = erholungAnwenden(s, [{ op: 'plan-stufe', id: p.id, stufeKennung: p.stufen[0].id, stufe: { erledigt: false } }], JETZT, id);
    expect(s.plaene![0].stufen[0].erledigtAm).toBeUndefined();
    expect(nurEntfernen([{ op: 'plan-stufe-weg', id: p.id, stufeKennung: p.stufen[2].id }])).toBe(true);
    s = erholungAnwenden(s, [{ op: 'plan-stufe-weg', id: p.id, stufeKennung: p.stufen[2].id }], JETZT, id);
    expect(s.plaene![0].stufen.map(x => x.name)).toEqual(['Stufe 1', 'Stufe 2', 'Stufe 4']);
  });
  it('Check-in: je Tag einer (der neue ersetzt), Werte 1–5, sonst Fehler', () => {
    let s = mitPlan();
    const pid = s.plaene![0].id;
    s = erholungAnwenden(s, [{ op: 'plan-checkin', id: pid, checkin: { tag: '2026-12-08', befinden: 3 } }], JETZT, id);
    s = erholungAnwenden(s, [{ op: 'plan-checkin', id: pid, checkin: { tag: '2026-12-08', befinden: 4, belastbar: 3 } }], JETZT, id);
    expect(s.plaene![0].checkins).toHaveLength(1);
    expect(s.plaene![0].checkins[0]).toMatchObject({ befinden: 4, belastbar: 3 });
    expect(() => erholungAnwenden(s, [{ op: 'plan-checkin', id: pid, checkin: { tag: '2026-12-09', befinden: 6 } }], JETZT, id)).toThrow(ErholungFehler);
  });
  it('geteilte Ansicht (andere Person mit Einwilligung c): Plan ohne Notizen der Check-ins', () => {
    let s = mitPlan();
    s = erholungAnwenden(s, [{ op: 'plan-checkin', id: s.plaene![0].id, checkin: { tag: '2026-12-08', befinden: 3, notiz: 'MARKE-NOTIZ' } }], JETZT, id);
    const fremd = erholungFuerBetrachter(s);
    expect(JSON.stringify(fremd)).not.toContain('MARKE-NOTIZ');
    expect(fremd.plaene![0].checkins[0].befinden).toBe(3);
    expect(JSON.stringify(s)).toContain('MARKE-NOTIZ');
  });
  it('Grenzen: zu viele Stufen → 413, nichts gekürzt; Stufen eines bestehenden Plans nur einzeln', () => {
    const viele = Array.from({ length: ERHOLUNG_GRENZEN.planStufen + 1 }, (_, i) => ({ name: `S${i}` }));
    try { erholungAnwenden(leereErholung(), [{ op: 'plan', plan: { titel: 'P', start: '2026-12-01', stufen: viele } }], JETZT, id); throw new Error('nicht abgelehnt'); }
    catch (e) { expect((e as ErholungFehler).status).toBe(413); }
    const s = mitPlan();
    expect(() => erholungAnwenden(s, [{ op: 'plan', id: s.plaene![0].id, plan: { stufen: [] } }], JETZT, id)).toThrow(/einzeln/);
    expect(PLAN_STUFEN_MAX).toBe(ERHOLUNG_GRENZEN.planStufen);
  });
  it('Plan entfernen über weg — ohne Pläne fällt das Feld wieder weg; Programm entfernen löst die Bindung der Stufe', () => {
    let s = erholungAnwenden(leereErholung(), [{ op: 'programm', programm: { name: 'Übungen' } }], JETZT, id);
    const prog = s.programme[0].id;
    s = erholungAnwenden(s, [{ op: 'plan', plan: { titel: 'P', start: '2026-12-01', stufen: [{ name: 'A', programmId: prog }] } }], JETZT, id);
    expect(s.plaene![0].stufen[0].programmId).toBe(prog);
    s = erholungAnwenden(s, [{ op: 'weg', liste: 'programme', id: prog }], JETZT, id);
    expect(s.plaene![0].stufen[0].programmId).toBeUndefined();
    s = erholungAnwenden(s, [{ op: 'weg', liste: 'plaene', id: s.plaene![0].id }], JETZT, id);
    expect('plaene' in s).toBe(false);
  });
});

describe('Gesundheitsplan — Lage', () => {
  it('aktuelle Stufe, überfällig nur bei vorbeigegangenem Datum, Anteil', () => {
    const s = mitPlan();
    const l = planLage(s.plaene![0], '2026-12-15');
    expect(l.stufen.map(x => x.lage)).toEqual(['ueberfaellig', 'offen', 'offen']);
    expect(l.aktuell).toBe(0);
    const s2 = erholungAnwenden(s, [{ op: 'plan-stufe', id: s.plaene![0].id, stufeKennung: s.plaene![0].stufen[0].id, stufe: { erledigt: true, tag: '2026-12-09' } }], JETZT, id);
    const l2 = planLage(s2.plaene![0], '2026-12-15');
    expect(l2.stufen.map(x => x.lage)).toEqual(['erledigt', 'aktuell', 'offen']);
    expect(l2.anteil).toBeCloseTo(1 / 3);
    expect(planSatz(l2)).toContain('1 von 3 Stufen erledigt');
  });
  it('nächster Check-in = letzter (sonst Start) + Abstand; überfällig; pausiert → keiner', () => {
    const s = mitPlan();
    const p = s.plaene![0];
    expect(naechsterCheckin(p, '2026-12-05')).toBe('2026-12-08');
    expect(planLage(p, '2026-12-10').checkinUeberfaellig).toBe(true);
    const s2 = erholungAnwenden(s, [{ op: 'plan-checkin', id: p.id, checkin: { tag: '2026-12-09', befinden: 4 } }], JETZT, id);
    expect(naechsterCheckin(s2.plaene![0], '2026-12-10')).toBe('2026-12-16');
    const s3 = erholungAnwenden(s2, [{ op: 'plan', id: p.id, plan: { status: 'pausiert' } }], JETZT, id);
    expect(naechsterCheckin(s3.plaene![0], '2026-12-10')).toBeNull();
  });
  it('Stufen aus Text und Wochentage aus Worten', () => {
    expect(stufenAusText('Stufe 1 | 2027-01-10 | ohne Pause\nStufe 2 | locker\n\n;Stufe 3')).toEqual([
      { name: 'Stufe 1', bis: '2027-01-10', kriterium: 'ohne Pause' }, { name: 'Stufe 2', kriterium: 'locker' }, { name: 'Stufe 3' },
    ]);
    expect(wochentageAus('mo, mi, fr')).toEqual([1, 3, 5]);
    expect(wochentageAus('Montag und Donnerstag')).toEqual([1, 4]);
    expect(wochentageAus('flexibel')).toEqual([]);
    expect(wochentageAus('irgendwann')).toBeNull();
  });
  it('nichts Persönliches im Code; der Hinweis zur Abstimmung steht da', () => {
    const roh = readFileSync('lib/gesundheit/plan-lage.ts', 'utf8') + readFileSync('lib/gesundheit/erholung.ts', 'utf8');
    expect(roh).not.toMatch(/kevin|malin|psoria|bandscheibe|cannabis/i);
    expect(PLAN_HINWEIS).toMatch(/Ärztin\/Arzt bzw\. Therapie abstimmen/);
  });
});
