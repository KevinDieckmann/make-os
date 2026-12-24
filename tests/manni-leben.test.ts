// Wächter: Manni · Lebens-Überblick im Modus Privat (`leben_lage`, 24.12.) — reine Rechnung, Sperren, Einwilligung, Sicht X ≠ Y, Bild.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LEBEN_BEREICHE, LEBEN_GRENZEN, LEBEN_WEG, LEBEN_WEG_EINWILLIGUNG, LEBEN_WEG_KI,
  lebenKategorien, lebenLage, lebenText, lebenWoche, type LebenRoh, type Quelle,
} from '@/lib/manni/leben';
import { lebenBildAus, lebenradBild, lebenradGriffe, lebenradTeile, lebenBildSatz } from '@/lib/manni/antwort-bild-leben';
import { WEG } from '@/lib/wege';
import { istEigene } from '@/lib/manni/aufgaben';

const sicht = vi.hoisted(() => ({ wert: { imHaushalt: true, operativ: false, privat: true } as Record<string, unknown> | null }));
const zustimmung = vi.hoisted(() => ({ anKi: false, bereiche: { kalender: false, aufgaben: false, familie: false, finanzen: false, crm: false, brain: false } as Record<string, boolean> }));
const familieRoh = vi.hoisted(() => ({ wert: null as unknown }));
const indexSpy = vi.hoisted(() => vi.fn(async () => ({ index: 81, saeulen: [{ id: 'er', score: 40 }] })));

vi.mock('@/lib/zugang/konto-sicht-server', () => ({ kontoSicht: async () => sicht.wert }));
vi.mock('@/lib/datenschutz/gesundheit-einwilligung', () => ({ gesundheitAnKi: async () => zustimmung.anKi }));
vi.mock('@/lib/datenschutz/ki-einstellungen', () => ({ kiSchalterFuer: async () => ({ bereiche: zustimmung.bereiche }) }));
vi.mock('@/lib/gesundheit/speicher', () => ({ gesundheitsIndexFuer: indexSpy }));
vi.mock('@/lib/finanzen/haushalt/zugriff', () => ({ haushaltFuer: async () => ({ haushalt: 'h-test' }), privatFinanzZugangFuer: async () => null }));
vi.mock('@/lib/familie/speicher', async orig => ({ ...(await orig<typeof import('@/lib/familie/speicher')>()), ladeFamilie: async () => familieRoh.wert }));

const HEUTE = '2026-12-24';
const leer = (): LebenRoh => ({
  heute: HEUTE,
  gesundheit: { z: 'ok', w: { index: 75, erholung: 70 } },
  routinen: { z: 'ok', w: { faellig: 2, erledigt: 2, routinen: 3, haken7: 10 } },
  familie: { z: 'ok', w: { offen: 0, ueberfaellig: 0, naechsterTermin: null, tagInTagen: null, tagVorbereiten: 0, datesWar: 0, datesKommt: 0 } },
  haushalt: { z: 'ok', w: { gemessen: true, ampel: 'gruen' } },
  ziele: { z: 'ok', w: { jahr: 2, jahrSchnitt: 50, msOffen: 1, msUeberfaellig: 0, msNaechster: '2027-01-10', msWoche: 0 } },
  termine: { z: 'ok', w: { woche: 2, belegt: 1, naechster: '2026-12-25T10:00', letzte7: 3 } },
  aufgaben: { z: 'ok', w: { offen: 4, ueberfaellig: 0, heute: 0, woche: 1, kritischUeberfaellig: 0, kritischId: null, erledigt7: 5 } },
});

/** Wert einer geladenen Quelle (im Test immer geladen). */
function wert<T>(q: Quelle<T>): T { if (q.z !== 'ok') throw new Error('Quelle nicht geladen'); return q.w; }

describe('reine Rechnung', () => {
  it('alles im Lot: keine Handgriffe, kein Rot, sieben Felder in fester Reihenfolge', () => {
    const l = lebenLage(leer());
    expect(l.felder.map(f => f.id)).toEqual([...LEBEN_BEREICHE]);
    expect(l.handgriffe).toEqual([]);
    expect(l.felder.some(f => f.ampel === 'rot')).toBe(false);
  });

  it('rot NUR bei kritisch überfällig oder wichtigem Tag heute/morgen ohne Vorbereitung', () => {
    const r = leer();
    r.aufgaben = { z: 'ok', w: { ...wert(leer().aufgaben), ueberfaellig: 3, kritischUeberfaellig: 0 } };
    r.haushalt = { z: 'ok', w: { gemessen: true, ampel: 'rot' } };
    r.gesundheit = { z: 'ok', w: { index: 20, erholung: 10 } };
    const l = lebenLage(r);
    expect(l.felder.find(f => f.id === 'aufgaben')?.ampel).toBe('gelb');
    expect(l.felder.find(f => f.id === 'haushalt')?.ampel).toBe('gelb'); // nie Rot für Geld
    expect(l.felder.find(f => f.id === 'gesundheit')?.ampel).toBe('gelb'); // nie Rot für Gesundheit
    r.aufgaben = { z: 'ok', w: { ...wert(leer().aufgaben), kritischUeberfaellig: 1, kritischId: 't-1' } };
    r.familie = { z: 'ok', w: { ...wert(leer().familie), tagInTagen: 1, tagVorbereiten: 1 } };
    const l2 = lebenLage(r);
    expect(l2.felder.filter(f => f.ampel === 'rot').map(f => f.id).sort()).toEqual(['aufgaben', 'familie']);
  });

  it('höchstens drei Handgriffe — rot vor gelb, dann feste Reihenfolge, Rest gezählt', () => {
    const r = leer();
    r.routinen = { z: 'ok', w: { faellig: 3, erledigt: 0, routinen: 3, haken7: 0 } };
    r.ziele = { z: 'ok', w: { jahr: 1, jahrSchnitt: 10, msOffen: 2, msUeberfaellig: 1, msNaechster: null, msWoche: 0 } };
    r.haushalt = { z: 'ok', w: { gemessen: true, ampel: 'gelb' } };
    r.gesundheit = { z: 'ok', w: { index: 50, erholung: 50 } };
    r.familie = { z: 'ok', w: { offen: 1, ueberfaellig: 0, naechsterTermin: null, tagInTagen: 0, tagVorbereiten: 1, datesWar: 0, datesKommt: 0 } };
    const l = lebenLage(r);
    expect(l.handgriffe.length).toBe(LEBEN_GRENZEN.handgriffe);
    expect(l.handgriffe[0]).toMatchObject({ bereich: 'familie', ampel: 'rot', dran: 'tag' });
    expect(l.handgriffe.slice(1).map(h => h.bereich)).toEqual(['routinen', 'haushalt']);
    expect(l.weitere).toBe(2); // ziele + gesundheit
  });

  it('Lücken sind grau, ohne Zahl, mit Weg zur Einwilligung bzw. zu den KI-Schaltern', () => {
    const r = leer();
    r.gesundheit = { z: 'gesperrt' }; r.familie = { z: 'aus' }; r.termine = { z: 'fehler' };
    const l = lebenLage(r);
    const g = l.felder.find(f => f.id === 'gesundheit')!;
    expect(g).toMatchObject({ ampel: 'grau', zahl: null, luecke: 'gesperrt', weg: LEBEN_WEG_EINWILLIGUNG });
    expect(l.felder.find(f => f.id === 'familie')?.weg).toBe(LEBEN_WEG_KI);
    expect(lebenKategorien(r)).toEqual(['aufgaben', 'finanzen-privat', 'gesundheit']);
    expect(lebenWoche(r).liegen.some(x => x.startsWith('Gesundheit'))).toBe(true);
  });

  it('Wochenrückblick: was lief · was blieb liegen · was kommt', () => {
    const r = leer();
    r.aufgaben = { z: 'ok', w: { offen: 3, ueberfaellig: 1, heute: 1, woche: 1, kritischUeberfaellig: 0, kritischId: null, erledigt7: 4 } };
    const w = lebenWoche(r);
    expect(w.lief).toContain('4 Privat-Aufgaben erledigt');
    expect(w.liegen).toContain('1 Aufgabe überfällig');
    expect(w.kommt.some(x => x.startsWith('2 Aufgaben fällig'))).toBe(true);
    expect(lebenText(r, 'woche')).toMatch(/^Wochenrückblick Privat/);
  });

  it('Wege laufen über WEG', () => {
    expect(LEBEN_WEG.aufgaben).toBe(WEG.aufgaben({ space: 'privat' }));
    expect(LEBEN_WEG.haushalt).toBe(WEG.privat());
    expect(LEBEN_WEG_EINWILLIGUNG).toBe(WEG.datenschutz('gesundheit'));
  });
});

describe('Lebensrad', () => {
  it('Bild trägt nur Kennungen und Zahlen; Prüfstelle nimmt es an und weist Fremdes ab', () => {
    const b = lebenradBild(lebenLage(leer()));
    expect(lebenBildAus(JSON.parse(JSON.stringify(b)))).toEqual(b);
    expect(lebenradTeile(b)).toHaveLength(7);
    expect(lebenBildSatz(b)).toMatch(/von 7 Bereichen im Lot/);
    expect(lebenBildAus({ ...b, segmente: b.segmente.slice(1) })).toBeNull();
    expect(lebenBildAus({ ...b, segmente: b.segmente.map((s, i) => (i === 0 ? { ...s, mass: 'Name einer Person' } : s)) })).toBeNull();
    const mitText = lebenBildAus({ ...b, handgriffe: [{ bereich: 'aufgaben', ampel: 'gelb', dran: 'heute', satz: 'fremder Text' }] });
    expect(JSON.stringify(mitText)).not.toContain('fremder Text');
  });

  it('Lücke trägt nie eine Zahl', () => {
    const r = leer(); r.gesundheit = { z: 'gesperrt' };
    const b = lebenradBild(lebenLage(r));
    expect(lebenBildAus({ ...b, segmente: b.segmente.map(s => (s.id === 'gesundheit' ? { ...s, zahl: 80 } : s)) })).toBeNull();
    expect(lebenradTeile(b)[0].weg).toBe(LEBEN_WEG_EINWILLIGUNG);
    expect(lebenradGriffe(b)).toEqual([]);
  });
});

describe('Sicht X bekommt nichts aus Y', () => {
  it('Aufgaben zählen nur die eigenen (und gemeinsame)', async () => {
    const { aufgabenZahlen } = await import('@/lib/manni/leben-server');
    const t = (id: string, assignee: string) => ({ id, status: 'todo', priority: 'critical', dueDate: '2026-12-01', assignee }) as never;
    const z = aufgabenZahlen([t('a', 'person-x'), t('b', 'person-y'), t('c', 'both')], 'person-x', HEUTE, istEigene);
    expect(z.ueberfaellig).toBe(2);
    expect(z.kritischId).not.toBe('b');
  });

  it('Termine: „Belegt“ der anderen Person nur gezählt, nie als eigener Termin', async () => {
    const { termineZahlen } = await import('@/lib/manni/leben-server');
    const z = termineZahlen([
      { start: '2026-12-25T09:00', kalender: 'privat-k' },
      { start: '2026-12-25T08:00', kalender: 'privat-k', maskiert: true },
      { start: '2026-12-26T08:00', kalender: 'firma-k' },
    ] as never, HEUTE, '2026-12-24T12:00', k => k === 'privat-k');
    expect(z).toMatchObject({ woche: 1, belegt: 1, naechster: '2026-12-25T09:00' });
  });

  it('Familie: „nur ich“ der anderen Person zählt nie mit', async () => {
    const { startBestand } = await vi.importActual<typeof import('@/lib/familie/speicher')>('@/lib/familie/speicher');
    const f = startBestand(`${HEUTE}T08:00:00Z`);
    f.vereinbarungen = [
      { id: 'v1', von: 'person-x', am: HEUTE, text: 'a', wer: 'person-x', faellig: null, status: 'offen' },
      { id: 'v2', von: 'person-y', am: HEUTE, text: 'b', wer: 'person-y', faellig: '2026-12-01', status: 'offen', sichtbarkeit: 'nur-ich' },
    ];
    familieRoh.wert = f;
    zustimmung.bereiche = { ...zustimmung.bereiche, familie: true };
    const { lebenRohFuer } = await import('@/lib/manni/leben-server');
    const roh = await lebenRohFuer('person-x', HEUTE);
    expect(roh.familie).toMatchObject({ z: 'ok', w: { offen: 1, ueberfaellig: 0 } });
    const rohY = await lebenRohFuer('person-y', HEUTE);
    expect(rohY.familie).toMatchObject({ z: 'ok', w: { offen: 2, ueberfaellig: 1 } });
  });
});

describe('Werkzeug leben_lage', () => {
  beforeEach(() => {
    sicht.wert = { imHaushalt: true, operativ: false, privat: true };
    zustimmung.anKi = false;
    zustimmung.bereiche = { kalender: false, aufgaben: false, familie: false, finanzen: false, crm: false, brain: false };
    indexSpy.mockClear();
  });

  it('ohne Person → rechte; Business und ohne Bereich → sperre', async () => {
    const { lebenLageLauf } = await import('@/lib/manni/leben-server');
    expect(await lebenLageLauf({}, '', undefined, { sicht: 'privat' } as never)).toMatchObject({ ok: false, klasse: 'rechte' });
    expect(await lebenLageLauf({}, '', 'person-x', { sicht: 'business' } as never)).toMatchObject({ ok: false, klasse: 'sperre' });
    expect(await lebenLageLauf({}, '', 'person-x', {} as never)).toMatchObject({ ok: false, klasse: 'sperre' });
    expect(await lebenLageLauf({}, '', 'person-x')).toMatchObject({ ok: false, klasse: 'sperre' });
  });

  it('Konto „nur Business“/operativ oder fremder Haushalt → rechte', async () => {
    const { lebenLageLauf } = await import('@/lib/manni/leben-server');
    sicht.wert = { imHaushalt: true, operativ: false, privat: false };
    expect(await lebenLageLauf({}, '', 'person-x', { sicht: 'privat' } as never)).toMatchObject({ ok: false, klasse: 'rechte' });
    sicht.wert = { imHaushalt: false, operativ: false, privat: true };
    expect(await lebenLageLauf({}, '', 'person-x', { sicht: 'privat' } as never)).toMatchObject({ ok: false, klasse: 'rechte' });
  });

  it('ohne Einwilligung (b) wird Gesundheit gar nicht gelesen — kein Wert im Text, Bild mit Lücke', async () => {
    const { lebenLageLauf } = await import('@/lib/manni/leben-server');
    const e = await lebenLageLauf({}, '', 'person-x', { sicht: 'privat' } as never) as { ok: boolean; meldung: string; daten: { bild: ReturnType<typeof lebenradBild>; kategorien: string[] } };
    expect(e.ok).toBe(true);
    expect(indexSpy).not.toHaveBeenCalled();
    expect(e.meldung).not.toMatch(/81|Gesundheits-Index/);
    expect(e.daten.bild.segmente[0]).toMatchObject({ id: 'gesundheit', luecke: 'gesperrt', zahl: null });
    expect(e.daten.kategorien).not.toContain('gesundheit');
  });

  it('mit Einwilligung kommt der Index — und die Kategorie gesundheit', async () => {
    zustimmung.anKi = true;
    const { lebenLageLauf } = await import('@/lib/manni/leben-server');
    const e = await lebenLageLauf({ teil: 'ueberblick' }, '', 'person-x', { sicht: 'privat' } as never) as { ok: boolean; daten: { bild: ReturnType<typeof lebenradBild>; kategorien: string[] } };
    expect(indexSpy).toHaveBeenCalled();
    expect(e.daten.bild.segmente[0]).toMatchObject({ zahl: 81 });
    expect(e.daten.kategorien).toContain('gesundheit');
  });

  it('falscher Teil → eingabe; woche ohne Bild', async () => {
    const { lebenLageLauf } = await import('@/lib/manni/leben-server');
    expect(await lebenLageLauf({ teil: 'alles' }, '', 'person-x', { sicht: 'privat' } as never)).toMatchObject({ ok: false, klasse: 'eingabe' });
    const w = await lebenLageLauf({ teil: 'woche' }, '', 'person-x', { sicht: 'privat' } as never) as { ok: boolean; daten: Record<string, unknown> };
    expect(w.ok).toBe(true);
    expect(w.daten.bild).toBeUndefined();
  });

  it('Definition: nur Feld teil, ohne Zusatzfelder; Register frei', async () => {
    const { LEBEN_DEFS, LEBEN_REGISTER, LEBEN_WERKZEUGE } = await import('@/lib/manni/leben-server');
    expect(LEBEN_DEFS[0].input_schema.additionalProperties).toBe(false);
    expect(Object.keys(LEBEN_DEFS[0].input_schema.properties)).toEqual(['teil']);
    expect(LEBEN_REGISTER.leben_lage.risiko).toBe('frei');
    expect(LEBEN_WERKZEUGE.leben_lage.gruppe).toBe('familie');
  });
});

describe('nichts Persönliches im Code', () => {
  it('keine Personennamen, keine Euro-Beträge, keine Farb-Literale', () => {
    for (const p of ['lib/manni/leben.ts', 'lib/manni/leben-server.ts', 'lib/manni/antwort-bild-leben.ts', 'components/os/manni/AntwortBildLeben.tsx', 'lib/erklaerungen/manni-leben.ts']) {
      const s = readFileSync(p, 'utf8');
      expect(s, p).not.toMatch(/\b(kevin|malin)\b/i);
      expect(s, p).not.toMatch(/\d\s?€|€\s?\d|EUR\s?\d/);
      if (p.endsWith('.tsx')) expect(s, p).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
    }
  });
});
