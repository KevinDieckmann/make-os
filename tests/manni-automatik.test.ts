// Manni: Automatik-Lage, Deals in Gefahr, Prognose, Vorlage übernehmen (22.12.).
//   · Sicht Privat, fremder Haushalt und „ohne Person“ bekommen nichts.
//   · Haushalt + Business: Antworten tragen Zahlen/Kennungen im Kopf, Titel nur gekapselt.
//   · Vorlage per Nummer/Kennung/Name; mehrere → Rückfrage; Aktion `prozess_aus_vorlage` → Werkstatt `aus-vorlage`.
//   · Werkzeug-Wahl: passende Sätze bringen die Werkzeuge nach vorn.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

const ordner = mkdtempSync(path.join(tmpdir(), 'manni-automatik-'));
process.env.MAKE_OS_DATEN_DIR = ordner;
process.env.MAKE_OS_DOKU_WURZEL = 'aus';
process.env.MAKE_OS_OHNE_APPLE = '1';
process.env.MAKE_OS_PEPPER = 'pruef-pepper-manni-automatik-0123456789abcdef';
for (const n of ['MAKE_OS_DATEN_SCHLUESSEL', 'NEXT_PUBLIC_MAKE_BAU']) delete process.env[n];

const HAUS = 'haus-auto';
const konto = (id: string, speicher: string, rolle: 'inhaber' | 'mitglied', extra: Record<string, unknown> = {}) =>
  ({ id, speicher, email: `${speicher}@example.invalid`, name: `${speicher} Test`, rolle, hash: 'x', salz: 'y', angelegt: '2026-01-01', teilt: { gesundheit: [] }, haushalt: HAUS, ...extra });

let W: typeof import('@/lib/manni/automatik-werkzeuge');
beforeAll(async () => {
  const db = await import('@/lib/store/local-db');
  await db.saveJson('konten', { konten: [konto('k1', 'anna', 'inhaber'), konto('k3', 'gast', 'mitglied', { haushalt: 'anderer-haushalt' })], einladungen: [] });
  await db.saveJson('kontakte', { kontakte: [{ id: 'c-eins', vorname: 'Erika', nachname: 'Beispiel', email: 'e@example.invalid', stufe: 'gespraech', aktivitaeten: [], importiertAm: '2026-08-01', geaendertAm: '2026-08-01' }] });
  const { localDay } = await import('@/lib/zeit');
  const heute = localDay();
  await db.saveJson('crm', {
    chancen: [
      { id: 'ch-gefahr', titel: 'Geheimer Deal-Titel', kontaktIds: ['c-eins'], firma: '', wert: { betrag: 1000, basis: 'einmalig' }, stufe: 'angebot', historie: [{ stufe: 'angebot', am: '2026-01-01T10:00:00.000Z', von: 'anna' }], besitzer: 'anna', angelegt: '2026-01-01T10:00:00.000Z', geaendert: '2026-01-01T10:00:00.000Z', erwartetAm: heute, gesellschaft: 'ug' },
    ],
    wertelisten: { ziele: { umsatzNeuMonat: 5000 } },
  });
  W = await import('@/lib/manni/automatik-werkzeuge');
}, 60_000);
afterAll(() => rmSync(ordner, { recursive: true, force: true }));

const lauf = (name: string, person: string | undefined, sicht: 'business' | 'privat', input: Record<string, unknown> = {}) =>
  W.AUTOMATIK_WERKZEUGE[name].lauf(input, 'http://test', person, { sicht } as never);
const text = (r: unknown) => (typeof r === 'string' ? r : JSON.stringify(r));

describe('Rechte: Sicht Privat, fremder Haushalt, ohne Person bekommen nichts', () => {
  for (const name of ['automatik_lage', 'deals_in_gefahr', 'prognose']) {
    it(name, async () => {
      for (const [p, s] of [[undefined, 'business'], ['anna', 'privat'], ['gast', 'business']] as const) {
        const r = await lauf(name, p, s);
        expect(typeof r === 'object' && r !== null && 'ok' in r ? r.ok : true, `${name} ${p} ${s}`).toBe(false);
        expect(text(r)).not.toMatch(/Geheimer Deal-Titel|ch-gefahr/);
      }
    }, 30_000);
  }
});

describe('Haushalt + Business', () => {
  it('deals_in_gefahr: Kennung im Kopf, Titel nur gekapselt', async () => {
    const t = text(await lauf('deals_in_gefahr', 'anna', 'business'));
    expect(t).toMatch(/DEALS IN GEFAHR/);
    expect(t).toMatch(/ch-gefahr/);
    const kopf = t.split('<fremde_daten')[0];
    expect(kopf).not.toMatch(/Geheimer Deal-Titel/);
  }, 30_000);

  it('prognose: Ziel, Lücke, Hebel', async () => {
    const t = text(await lauf('prognose', 'anna', 'business'));
    expect(t).toMatch(/PROGNOSE/);
    expect(t).toMatch(/Lücke|Knapp/);
    expect(t).toMatch(/Hebel/);
    expect(text(await lauf('prognose', 'anna', 'business', { zeitraum: 'jahr' }))).not.toMatch(/PROGNOSE/);
  }, 30_000);

  it('automatik_lage: Schalter und Vorlagen', async () => {
    const t = text(await lauf('automatik_lage', 'anna', 'business'));
    expect(t).toMatch(/Follow-up-Automatik (AN|AUS)/);
    expect(t).toMatch(/V01/);
  }, 60_000);
});

describe('Vorlage übernehmen', () => {
  it('Nummer, Kennung, Name; mehrere → Rückfrage; keine → Ablehnung', async () => {
    const { vorlageAufloesen } = await import('@/lib/manni/automatik-vorlage');
    const { KUNDENGEWINNUNG_VORLAGEN } = await import('@/lib/prozesse/kundengewinnung/bibliothek');
    const v9 = KUNDENGEWINNUNG_VORLAGEN.find(v => v.nr === 'V09')!;
    for (const e of ['V09', 'v9', '9', v9.id]) { const r = vorlageAufloesen(e); expect(r.ok && r.vorlage.id, e).toBe(v9.id); }
    const r = vorlageAufloesen(v9.titel); expect(r.ok && r.vorlage.id).toBe(v9.id);
    const mehrere = vorlageAufloesen('x', [{ id: 'a', nr: 'V01', titel: 'Deal x eins' }, { id: 'b', nr: 'V02', titel: 'Deal x zwei' }]);
    expect(!mehrere.ok && mehrere.satz).toMatch(/Rückfrage nötig.*V01.*V02/);
    expect(vorlageAufloesen('V77').ok).toBe(false);
    expect(vorlageAufloesen('gibt es sicher nicht qqq').ok).toBe(false);
  });

  it('Aktion: Werkstatt aus-vorlage mit Karten-Kennung, nie aktiv', async () => {
    const { AKTION, aktionPruefen } = await import('@/lib/manni/aktionen');
    const a = AKTION.get('prozess_aus_vorlage')!;
    expect(a.route).toBe('/api/prozesse/werkstatt');
    expect(a.freigabe).toBe('sitzung');
    const p = aktionPruefen('prozess_aus_vorlage', { vorlage: 'V09' });
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(a.anfrage(p.felder, 'mk-1', undefined)).toMatchObject({ aktion: 'aus-vorlage', vorlageId: expect.stringMatching(/^kg-v09/), anfrageId: 'mk-1' });
      expect(a.vorschau(p.felder)).toMatch(/scharf schaltet nur die Person/);
    }
    const nein = aktionPruefen('prozess_aus_vorlage', { vorlage: 'V77' });
    expect(nein.ok).toBe(false);
  });
});

describe('Werkzeug-Wahl', () => {
  it('passende Sätze bringen die Werkzeuge nach vorn', async () => {
    const { manniWerkzeugWahl, MANNI_BUEHNE, MANNI_GRENZE } = await import('@/lib/manni/werkzeug-wahl');
    const { werkzeugDefs } = await import('@/lib/manni/werkzeug-defs');
    const alle = new Set(werkzeugDefs().keys());
    const w = (t: string) => manniWerkzeugWahl({ text: t, verfuegbar: alle, modus: 'business' }).namen;
    expect(w('Welche Deals sind in Gefahr?')).toContain('deals_in_gefahr');
    expect(w('Schaffen wir den Monat?')).toContain('prognose');
    expect(w('Wie sieht das Monatsziel aus?')).toContain('prognose');
    expect(w('Was läuft im Vertrieb automatisch?')).toContain('automatik_lage');
    expect(w('Übernimm die Vorlage V09')).toContain('automatik_lage');
    for (const t of ['Welche Deals sind in Gefahr?', 'Schaffen wir den Monat?', 'Was läuft automatisch?']) expect(w(t).filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
    const privat = manniWerkzeugWahl({ text: 'Schaffen wir den Monat?', verfuegbar: alle, modus: 'privat' }).namen;
    expect(privat).not.toContain('prognose');
  });
});
