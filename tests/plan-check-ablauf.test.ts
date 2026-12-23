// ─── Wächter: Plan-Check in Woche planen + Ziele-Review, Umsatz gegen Vertriebsziel, Rahmen der To-do-Karten (23.12. spät) ─────────────
// A1 Jahr-Horizont im Ziele-Review · A2 Schritt „Plan-Check“ nur lesend, Karten nur über create_task/setze_meilenstein · A3 Umsatz nur Business,
// ohne Ziel bit-gleich · A4 aufgaben_fehlen trägt Tag + Woche mit freier Zeit, Karten vorgefüllt.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { planPruefung, planKarten, planCheckKurz, umsatzAusPrognose, freieWocheAus, type PlanEingabe, type UmsatzEingabe } from '@/lib/manni/plan-pruefen';
import { WP, wpPlanHorizont, wpSchritte, PLAN_CHECK } from '@/lib/ablauf/arten/woche-planen';
import { ZR, zrDaten, zrPlanHorizont } from '@/lib/ablauf/arten/ziele-review';
import type { ZeitraumPrognose } from '@/lib/crm/prognose';

const E = (x: Partial<PlanEingabe> = {}): PlanEingabe => ({ horizont: 'monat', ziel: null, zusatz: [], stunden: null, ...x });
const HEUTE = '2026-12-23';
const ZEIT = {
  wochen: [
    { woche: '2026-12-21', belastbar: 30, bedarf: 30, stufe: 'eng' },
    { woche: '2026-12-28', belastbar: 30, bedarf: 20, stufe: 'gut' },
    { woche: '2027-01-04', belastbar: 30, bedarf: 40, stufe: 'ueber' },
  ],
  posten: [],
};
const GELD = { art: 'ohne_daten' as const };
const MS = [
  { id: 'ms-alt', titel: 'Erfundenes Vorhaben A', faellig: '2026-12-01', lage: 'ueberfaellig' as const, gesamt: 0, offen: 0 },
  { id: 'ms-neu', titel: 'Erfundenes Vorhaben B', faellig: '2027-01-20', lage: 'frei' as const, gesamt: 0, offen: 0 },
];
const basis = (umsatz?: UmsatzEingabe | null, sicht: 'business' | 'privat' = 'business') =>
  planPruefung({ sicht, heute: HEUTE, eingabe: E(), zeit: ZEIT as never, geld: GELD as never, meilensteine: MS, umsatz });

describe('A4 — aufgaben_fehlen mit Rahmen', () => {
  it('erste Woche mit freier Zeit, Tag = Freitag dieser Woche; überfällig bekommt einen Vorschlagstermin', () => {
    expect(freieWocheAus(ZEIT.wochen as never, HEUTE)).toBe('2026-12-28');
    const r = basis();
    const af = r.vorschlaege.filter(v => v.art === 'aufgaben_fehlen');
    expect(af).toContainEqual({ art: 'aufgaben_fehlen', meilenstein: 'ms-neu', faellig: '2027-01-01', woche: '2026-12-28' });
    expect(r.vorschlaege).toContainEqual({ art: 'ueberfaellig', meilenstein: 'ms-alt', neuFaellig: '2027-01-01' });
    expect(JSON.stringify(r.vorschlaege)).not.toContain('Erfundenes');
  });
  it('ohne freie Woche: Fälligkeit des Meilensteins, keine Woche', () => {
    const voll = { wochen: ZEIT.wochen.map(w => ({ ...w, bedarf: 40, stufe: 'ueber' })), posten: [] };
    const r = planPruefung({ sicht: 'business', heute: HEUTE, eingabe: E(), zeit: voll as never, geld: GELD as never, meilensteine: [MS[1]] });
    expect(r.vorschlaege).toContainEqual({ art: 'aufgaben_fehlen', meilenstein: 'ms-neu', faellig: '2027-01-20' });
  });
  it('Karten vorgefüllt über create_task/setze_meilenstein — Titel nur in der Eingabe der Karte', () => {
    const r = basis();
    const { karten } = planKarten(r.vorschlaege, MS);
    const task = karten.find(k => k.werkzeug === 'create_task')!;
    expect(task.eingabe).toMatchObject({ title: 'Nächster Schritt: Erfundenes Vorhaben B', meilenstein: 'ms-neu', faellig: '2027-01-01' });
    expect(task.titel + task.nachher).not.toContain('Erfundenes');
    const ms = karten.find(k => k.werkzeug === 'setze_meilenstein')!;
    expect(ms.eingabe).toEqual({ titel: 'Erfundenes Vorhaben A', faellig: '2027-01-01' });
    for (const k of karten) expect(['create_task', 'setze_meilenstein']).toContain(k.werkzeug);
  });
});

const PROG = (x: Partial<ZeitraumPrognose> = {}): ZeitraumPrognose => ({
  art: 'monat', von: '2026-12-01', bis: '2026-12-31', name: 'Dezember 2026', gewonnen: 1000, gewonnenAnzahl: 1, offen: 5000, gewichtet: 1500, offenAnzahl: 3,
  erwartet: 2500, bestCase: 6000, ziel: 10000, luecke: 7500, urteil: 'luecke',
  hebel: [{ art: 'abschliessen', satz: 'Zwei Deals abschließen', deals: ['d-1', 'd-2'], wert: 3000 }], ...x,
});

describe('A3 — Umsatz gegen Vertriebsziel', () => {
  it('ohne Ziel kein Umsatz-Teil', () => {
    expect(umsatzAusPrognose(PROG({ ziel: null, luecke: null, urteil: 'ohne_ziel' }))).toBeNull();
  });
  it('ohne Umsatz bit-gleich zu vorher', () => {
    expect(basis(null)).toEqual(basis(undefined));
    expect('umsatz' in basis(null)).toBe(false);
  });
  it('Lücke → rote Ampel, Vorschlag pipeline_luecke mit Hebel-Schlüsseln, keine Deal-Kennungen im Vorschlag', () => {
    const u = umsatzAusPrognose(PROG())!;
    const r = basis(u);
    expect(r.umsatz).toEqual({ ampel: 'rot', grund: 'umsatz_luecke', wert: 7500 });
    expect(r.vorschlaege).toContainEqual({ art: 'pipeline_luecke', zeitraum: 'Dezember 2026', luecke: 7500, hebel: ['abschliessen'] });
    expect(r.text).toMatch(/UMSATZ — /);
    expect(r.text).toMatch(/power-hour/);
    expect(r.teile.map(t => t.teil)).toEqual(['zeit', 'geld', 'todos']);
  });
  it('auf Kurs → grün, kein Vorschlag', () => {
    const r = basis(umsatzAusPrognose(PROG({ urteil: 'auf_kurs', luecke: 0, erwartet: 11000, hebel: [] })));
    expect(r.umsatz?.ampel).toBe('gruen');
    expect(r.vorschlaege.some(v => v.art === 'pipeline_luecke')).toBe(false);
  });
  it('Sicht Privat bekommt nie einen Umsatz-Teil — auch wenn einer übergeben würde', () => {
    const r = basis(umsatzAusPrognose(PROG()), 'privat');
    expect(r.umsatz).toBeUndefined();
    expect(r.text).not.toMatch(/UMSATZ/);
  });
  it('Server liest Umsatz nur im Business, über crmSicht, Schalter crm fail-closed', () => {
    const q = readFileSync('lib/manni/plan-pruefen.ts', 'utf8');
    const f = q.slice(q.indexOf('async function umsatzLesen'), q.indexOf('export async function planPruefenLesen'));
    expect(f).toMatch(/if \(sicht !== 'business'\) return null/);
    expect(f).toMatch(/werkzeugSperreFuer\('crm', person\)\.catch\(\(\) => 'gesperrt'\)/);
    expect(f).toMatch(/crmSicht\(person\)/);
    expect(f).not.toMatch(/loadJson/);
  });
});

describe('A2 — Schritt Plan-Check', () => {
  it('Woche planen: Plan-Check nach der Bilanz; Horizont woche bzw. monat für kommende Wochen', () => {
    const s = wpSchritte({ montag: '2026-12-28', freiMin: 0, bedarfMin: 0, geplantMin: 0, bloecke: [], top3: [] });
    expect(s.map(x => x.id)).toEqual([WP.bilanz, PLAN_CHECK, WP.top3]);
    expect(wpPlanHorizont('2026-12-21', HEUTE)).toBe('woche');
    expect(wpPlanHorizont('2026-12-28', HEUTE)).toBe('monat');
  });
  it('Ziele-Review: Jahr als Horizont, Plan-Check vor dem Abschluss', () => {
    expect(ZR.horizonte).toContain('jahr');
    expect(zrDaten({ daten: { horizont: 'jahr', ziele: [] } } as never).horizont).toBe('jahr');
    expect(zrDaten({ daten: { horizont: 'x', ziele: [] } } as never).horizont).toBe('quartal');
    expect(zrPlanHorizont('jahr')).toBe('quartal');
    expect(zrPlanHorizont('monat')).toBe('monat');
    expect(ZR.planCheck).toBe(PLAN_CHECK);
  });
  it('Kurzfassung ohne Titel', () => {
    const k = planCheckKurz(basis(umsatzAusPrognose(PROG())));
    expect(k).not.toContain('Erfundenes');
    expect(k).toMatch(/Umsatz/);
  });
  it('der Schritt schreibt nie selbst: nur lege() und der Lese-Weg', () => {
    const q = readFileSync('lib/ablauf/arten/woche-planen.ts', 'utf8');
    const f = q.slice(q.indexOf('export async function planCheckZug'), q.indexOf('export function wpSchritte'));
    expect(f).toMatch(/planPruefenLesen/);
    expect(f).toMatch(/lege\(/);
    expect(f).not.toMatch(/updateJson|saveJson|innen\(|blockAnlegen|erfassePlanposten|method:/);
  });
});
