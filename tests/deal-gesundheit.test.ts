// Deal-Gesundheit 0–100 und Prognose je Zeitraum (22.12.) — rein, erfundene Daten.
import { describe, it, expect } from 'vitest';
import { dealGesundheit, dealsInGefahr, DEAL_GESUNDHEIT_SCHWELLEN } from '@/lib/crm/deal-gesundheit';
import { prognoseZeitraum, prognoseSatz, zeitraum, pipelineBedarf, bedarfSatz, noetigeDeals } from '@/lib/crm/prognose';
import type { Chance } from '@/lib/crm/typen';

const HEUTE = '2026-12-15';
const deal = (x: Partial<Chance> & { id: string }): Chance => ({
  titel: 'Beispiel-Deal', kontaktIds: ['c-a', 'c-b'], firma: 'Beispiel GmbH', wert: { betrag: 1000, basis: 'einmalig' }, stufe: 'bedarf',
  historie: [{ stufe: 'bedarf', am: '2026-12-10T10:00:00.000Z', von: 'anna' }], naechsterSchritt: { text: 'Anrufen', datum: '2026-12-20' },
  besitzer: 'anna', angelegt: '2026-12-01T10:00:00.000Z', geaendert: '2026-12-10T10:00:00.000Z', letzteAktivitaet: '2026-12-14T10:00:00.000Z',
  ...x,
} as unknown as Chance);

describe('Deal-Gesundheit', () => {
  it('gesunder Deal: 100, grün, keine Gründe', () => {
    const g = dealGesundheit(deal({ id: 'ch-1' }), { heute: HEUTE })!;
    expect(g.wert).toBe(100);
    expect(g.ampel).toBe('gruen');
    expect(g.gruende).toEqual([]);
  });

  it('geschlossene Deals bekommen keinen Wert', () => {
    expect(dealGesundheit(deal({ id: 'ch-2', stufe: 'gewonnen' }), { heute: HEUTE })).toBeNull();
    expect(dealGesundheit(deal({ id: 'ch-3', stufe: 'geparkt' }), { heute: HEUTE })).toBeNull();
  });

  it('still + ohne Schritt + Abschlussdatum vorbei → rot, höchstens drei Gründe und Schritte', () => {
    const c = deal({ id: 'ch-4', stufe: 'angebot', naechsterSchritt: undefined, letzteAktivitaet: '2026-11-01T10:00:00.000Z', historie: [{ stufe: 'angebot', am: '2026-11-01T10:00:00.000Z', von: 'anna' }], angelegt: '2026-10-01T10:00:00.000Z', erwartetAm: '2026-12-01', kontaktIds: ['c-a'] });
    const g = dealGesundheit(c, { heute: HEUTE })!;
    expect(g.ampel).toBe('rot');
    expect(g.wert).toBeLessThan(DEAL_GESUNDHEIT_SCHWELLEN.ampel.gelb);
    expect(g.gruende.length).toBeLessThanOrEqual(3);
    expect(g.schritte.length).toBeGreaterThan(0);
    expect(g.schritte.length).toBeLessThanOrEqual(3);
    expect(g.arten).toEqual(expect.arrayContaining(['still', 'ohneSchritt', 'abschlussVorbei', 'stufeZuLange', 'einKontakt']));
  });

  it('Kunde antwortet nicht: letzte ausgehende ohne eingehende danach', () => {
    const c = deal({ id: 'ch-5' });
    const g = dealGesundheit(c, { heute: HEUTE, aktivitaeten: [{ art: 'antwort', am: '2026-12-02T09:00:00.000Z' }, { art: 'mail', am: '2026-12-05T09:00:00.000Z' }] })!;
    expect(g.arten).toContain('keineAntwort');
    const ok = dealGesundheit(c, { heute: HEUTE, aktivitaeten: [{ art: 'mail', am: '2026-12-05T09:00:00.000Z' }, { art: 'antwort', am: '2026-12-06T09:00:00.000Z' }] })!;
    expect(ok.arten).not.toContain('keineAntwort');
  });

  it('Angebot ohne Reaktion ersetzt „antwortet nicht“ (kein doppelter Abzug)', () => {
    const g = dealGesundheit(deal({ id: 'ch-6', stufe: 'angebot' }), {
      heute: HEUTE, aktivitaeten: [{ art: 'mail', am: '2026-12-03T09:00:00.000Z' }],
      angebote: [{ status: 'gestellt', gestelltAm: '2026-12-03T09:00:00.000Z' }],
    })!;
    expect(g.arten).toContain('angebotOhneAntwort');
    expect(g.arten).not.toContain('keineAntwort');
  });

  it('Schwellen sind Daten: eigene Schwellen ändern das Ergebnis', () => {
    const c = deal({ id: 'ch-7', letzteAktivitaet: '2026-12-10T10:00:00.000Z' });
    expect(dealGesundheit(c, { heute: HEUTE })!.arten).not.toContain('still');
    const eng = { ...DEAL_GESUNDHEIT_SCHWELLEN, stilleTage: { ...DEAL_GESUNDHEIT_SCHWELLEN.stilleTage, bedarf: 3 } };
    expect(dealGesundheit(c, { heute: HEUTE, schwellen: eng })!.arten).toContain('still');
  });

  it('dealsInGefahr: nur gelb/rot, schlechteste zuerst, Aktivitäten über die Personen des Deals', () => {
    const liste = dealsInGefahr({
      chancen: [deal({ id: 'ch-gut' }), deal({ id: 'ch-schlecht', naechsterSchritt: undefined, erwartetAm: '2026-11-01', kontaktIds: ['c-x'] }), deal({ id: 'ch-mittel', naechsterSchritt: undefined })],
      kontakte: [{ id: 'c-x', aktivitaeten: [] }], heute: HEUTE,
    });
    expect(liste.map(d => d.id)).toEqual(['ch-schlecht', 'ch-mittel']);
    expect(dealsInGefahr({ chancen: [deal({ id: 'ch-gut' })], kontakte: [], heute: HEUTE, mitGruenen: true })).toHaveLength(1);
  });

  it('Texte ohne Namen, Firmen oder Beträge', () => {
    const g = dealGesundheit(deal({ id: 'ch-8', naechsterSchritt: undefined, erwartetAm: '2026-12-01' }), { heute: HEUTE })!;
    expect([...g.gruende, ...g.schritte].join(' ')).not.toMatch(/Beispiel|€|anna/);
  });
});

describe('Prognose je Zeitraum', () => {
  const gewonnen = (id: string, am: string, betrag: number) => deal({ id, stufe: 'gewonnen', wert: { betrag, basis: 'einmalig' }, historie: [{ stufe: 'gewonnen', am, von: 'anna' }] } as never);

  it('Zeitraum Monat und Quartal', () => {
    expect(zeitraum('monat', HEUTE)).toMatchObject({ von: '2026-12-01', bis: '2026-12-31' });
    expect(zeitraum('quartal', '2026-11-03')).toMatchObject({ von: '2026-10-01', bis: '2026-12-31', name: 'Q4 2026' });
  });

  it('gewonnen + gewichtet gegen Ziel, Lücke und Hebel', () => {
    const chancen = [
      gewonnen('ch-g', '2026-12-05T10:00:00.000Z', 1000),
      gewonnen('ch-alt', '2026-11-05T10:00:00.000Z', 9000),
      deal({ id: 'ch-a', stufe: 'angebot', wert: { betrag: 2000, basis: 'einmalig' }, erwartetAm: '2026-12-20' }),
      deal({ id: 'ch-b', stufe: 'qualifiziert', wert: { betrag: 1000, basis: 'einmalig' }, erwartetAm: '2026-12-28' }),
      deal({ id: 'ch-o', stufe: 'bedarf', wert: { betrag: 500, basis: 'einmalig' } }),
    ];
    const p = prognoseZeitraum(chancen, HEUTE, { zielMonat: 5000 });
    expect(p.gewonnen).toBe(1000);
    expect(p.gewichtet).toBe(2000 * 0.75 + 1000 * 0.3);
    expect(p.erwartet).toBe(1000 + 1800);
    expect(p.luecke).toBe(5000 - 2800);
    expect(p.urteil).toBe('luecke');
    expect(p.hebel.length).toBeGreaterThan(0);
    expect(p.hebel.length).toBeLessThanOrEqual(3);
    expect(p.hebel[0].art).toBe('abschliessen');
    expect(p.hebel.some(h => h.art === 'datum_setzen' && h.deals.includes('ch-o'))).toBe(true);
    expect(prognoseSatz(p, n => `${n} €`)).toMatch(/Lücke/);
  });

  it('ohne Ziel nur Summen; Quartal × 3', () => {
    const chancen = [deal({ id: 'ch-a', stufe: 'abschluss', wert: { betrag: 1000, basis: 'einmalig' }, erwartetAm: '2026-12-20' })];
    const ohne = prognoseZeitraum(chancen, HEUTE, {});
    expect(ohne.ziel).toBeNull();
    expect(ohne.luecke).toBeNull();
    expect(ohne.urteil).toBe('ohne_ziel');
    const q = prognoseZeitraum(chancen, HEUTE, { art: 'quartal', zielMonat: 100 });
    expect(q.ziel).toBe(300);
    expect(q.urteil).toBe('auf_kurs');
  });

  it('eigene Wahrscheinlichkeiten der Instanz zählen', () => {
    const chancen = [deal({ id: 'ch-a', stufe: 'angebot', wert: { betrag: 1000, basis: 'einmalig' }, erwartetAm: '2026-12-20' })];
    expect(prognoseZeitraum(chancen, HEUTE, { eigene: { angebot: 50 } as never }).gewichtet).toBe(500);
  });
});

// 23.12. (B3): Hebel „neue Pipeline“ und Bedarf an Deals/Gesprächen/Anrufen — nur aus Daten, sonst ehrlich ohne Zahl.
describe('Neue Pipeline gegen das Umsatzziel', () => {
  const verloren = (id: string) => deal({ id, stufe: 'verloren', historie: [{ stufe: 'verloren', am: '2026-11-20T10:00:00.000Z', von: 'anna' }] as never });
  const gew = (id: string) => deal({ id, stufe: 'gewonnen', wert: { betrag: 1000, basis: 'einmalig' }, historie: [{ stufe: 'gewonnen', am: '2026-11-20T10:00:00.000Z', von: 'anna' }] as never });
  // 4 gewonnen (Ø 1000) + 6 verloren → Win Rate 40 %
  const basis = [...['g1', 'g2', 'g3', 'g4'].map(gew), ...['v1', 'v2', 'v3', 'v4', 'v5', 'v6'].map(verloren)];
  const eur = (n: number) => `${n} €`;
  it('Rechnung: Lücke ÷ (Ø-Deal × Win Rate), aufgerundet; ohne Grundlage null', () => {
    expect(noetigeDeals(1000, { wert: 1000, quote: 40 })).toBe(3);
    expect(noetigeDeals(1000, { wert: null, quote: 40 })).toBeNull();
    expect(noetigeDeals(0, { wert: 1000, quote: 40 })).toBeNull();
  });
  it('ohne Ziel: kein Bedarf, keine Zahl', () => {
    const p = prognoseZeitraum(basis, HEUTE, {});
    const b = pipelineBedarf(p, basis, [], HEUTE);
    expect(b.stand).toBe('ohne_ziel');
    expect(b.deals).toBeNull();
    expect(bedarfSatz(b, eur)).toMatch(/kein Vertriebsziel/);
  });
  it('zu wenig Daten (keine Win Rate): ehrlich, ohne geschätzte Zahl', () => {
    const wenig = basis.slice(0, 4);
    const p = prognoseZeitraum(wenig, HEUTE, { zielMonat: 5000 });
    const b = pipelineBedarf(p, wenig, [], HEUTE);
    expect(b.stand).toBe('zu_wenig_daten');
    expect(b.deals).toBeNull();
    expect(bedarfSatz(b, eur)).toMatch(/zu wenig Daten/);
    expect(bedarfSatz(b, eur)).not.toMatch(/\d+ neue Deals/);
    expect(p.hebel.some(h => h.art === 'neue_pipeline')).toBe(false);
  });
  it('mit Daten: neue Deals + Gespräche + Anrufe je Woche gegen das Wochenziel; Hebel neue_pipeline', () => {
    const p = prognoseZeitraum(basis, HEUTE, { zielMonat: 2000 });
    expect(p.luecke).toBe(2000);
    expect(p.hebel.some(h => h.art === 'neue_pipeline')).toBe(true);
    const neu = Array.from({ length: 5 }, (_, i) => deal({ id: `n${i}`, angelegt: '2026-12-01T10:00:00.000Z' }));
    const kontakte = [{ aktivitaeten: [
      ...Array.from({ length: 10 }, () => ({ am: '2026-12-02', art: 'gespraech' })),
      ...Array.from({ length: 30 }, () => ({ am: '2026-12-02', art: 'anruf' })),
    ] }];
    const b = pipelineBedarf(p, [...basis, ...neu], kontakte as never, HEUTE, { gespraecheWoche: 2 });
    expect(b.stand).toBe('bedarf');
    expect(b.deals).toBe(5); // 2000 ÷ (1000 × 0,4)
    expect(b.gespraecheJeDeal).not.toBeNull();
    expect(b.zielGespraecheWoche).toBe(2);
    expect(bedarfSatz(b, eur)).toMatch(/5 neue Deals/);
    expect(bedarfSatz(b, eur)).toMatch(/Vertriebsziel 2 je Woche/);
  });
});
