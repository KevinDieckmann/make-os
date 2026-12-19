// ─── Antwort zuerst auf Finanzen, Kalender, Aufgaben, Unternehmen und Gesundheit (18.12., Vision-Stil) ──────────────────────────────────────
// Rein: die gemeinsame Form (lib/make-one/antwort-kopf.ts: EINE Zahl, höchstens zwei daneben, höchstens drei Handgriffe, dringende zuerst), je Bereich
// ein Rechenteil, jede Zahl mit „i“ (lib/erklaerungen/antwort-kopf.ts), die Seiten hängen den Kopf ein — Gesundheit nur in der eigenen Ansicht.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), usePathname: () => '/os', useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));

import { antwortKopf, euroKopf, HANDGRIFFE_MAX, NEBEN_MAX, type AntwortKopfDaten } from '@/lib/make-one/antwort-kopf';
import { finanzKopf } from '@/lib/finanzen/antwort-kopf';
import { kalenderKopf, freieMinuten, dauerText, type KopfTermin } from '@/lib/kalender/antwort-kopf';
import { aufgabenKopf } from '@/lib/aufgaben/antwort-kopf';
import { unternehmenKopf, kopfTon } from '@/lib/gesellschaften/schild/antwort-kopf';
import { gesundheitKopf } from '@/lib/gesundheit/antwort-kopf';
import { ANTWORT_KOPF_TEXTE, antwortKopfErklaerung } from '@/lib/erklaerungen/antwort-kopf';
import { AntwortKopf } from '@/components/os/ui/antwort-kopf';
import type { LageBlick } from '@/lib/gesellschaften/schild/blick';
import type { Task } from '@/types/tasks';

const lies = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const ids = (k: AntwortKopfDaten) => [k.haupt.id, ...k.neben.map(n => n.id)];

describe('Die gemeinsame Form', () => {
  it('höchstens zwei Zahlen daneben und drei Handgriffe, dringende zuerst, der Rest gezählt', () => {
    const k = antwortKopf({ id: 'h', wort: 'H', wert: '1' }, [{ id: 'a', wort: 'A', wert: '1' }, null, { id: 'b', wort: 'B', wert: '2' }, { id: 'c', wort: 'C', wert: '3' }], [
      { id: '1', text: 'eins', href: '/os' },
      { id: '2', text: 'zwei', href: '/os', ton: 'achtung' },
      false,
      { id: '3', text: 'drei', href: '/os', ton: 'kritisch' },
      { id: '4', text: 'vier', href: '/os', ton: 'gut' },
      { id: '5', text: 'fünf', href: '/os' },
    ]);
    expect(k.neben.map(n => n.id)).toEqual(['a', 'b']);
    expect(k.neben.length).toBeLessThanOrEqual(NEBEN_MAX);
    expect(k.handgriffe.map(h => h.id)).toEqual(['3', '2', '1']);
    expect(k.handgriffe.length).toBe(HANDGRIFFE_MAX);
    expect(k.mehr).toBe(2);
  });
  it('Euro ohne Cent, mit Tausenderpunkt', () => {
    expect(euroKopf(12345.67)).toBe('12.346 €');
    expect(euroKopf(-500)).toBe('-500 €');
  });
});

describe('Finanzen', () => {
  it('ohne Startbestand kein Kopf', () => {
    expect(finanzKopf(null, 'business')).toBeNull();
    expect(finanzKopf({ leer: true }, 'privat')).toBeNull();
  });
  it('Business: frei verfügbar oben, reicht + Rücklage daneben, fällige Posten als Handgriff', () => {
    const k = finanzKopf({ freiJetzt: 14000, runwayUG: 2, runwayHorizont: 24, steuerRuecklage: 3000, faelligePosten: 2, offeneBuchungen: 0 }, 'business')!;
    expect(k.haupt).toMatchObject({ id: 'fin.frei', wert: '14.000 €' });
    expect(ids(k)).toEqual(['fin.frei', 'fin.reicht', 'fin.ruecklage']);
    expect(k.neben[0]).toMatchObject({ wert: '2 Mon.', ton: 'achtung' });
    expect(k.handgriffe[0].href).toContain('/os/finanzen');
  });
  it('Business: negatives freies Geld ist kritisch; ohne Kippmonat reicht es bis zum Planende', () => {
    const k = finanzKopf({ freiJetzt: -100, runwayUG: null, runwayHorizont: 24 }, 'business')!;
    expect(k.haupt.ton).toBe('kritisch');
    expect(k.neben[0]).toMatchObject({ wert: '24+ Mon.', ton: 'gut' });
  });
  it('Privat: reicht oben, nie Business-Werte', () => {
    const k = finanzKopf({ runwayPrivat: 8, runwayHorizont: 24, faelligePosten: 1, zieleImPlan: 2, zieleGesamt: 3 }, 'privat')!;
    expect(ids(k)).toEqual(['fin.reicht.privat', 'fin.faellig', 'fin.ziele']);
    expect(k.neben[1].wert).toBe('2/3');
  });
});

describe('Kalender', () => {
  const t = (titel: string, start: string, ende: string, extra: Partial<KopfTermin> = {}): KopfTermin => ({ titel, start, ende, ganztags: false, ...extra });
  const heute = '2026-12-18';
  it('freie Minuten: überlappende Termine zählen einmal, ganztägige nicht', () => {
    const termine = [t('A', `${heute}T09:00:00`, `${heute}T10:00:00`), t('B', `${heute}T09:30:00`, `${heute}T11:00:00`), { ...t('Urlaub', heute, heute), ganztags: true }];
    expect(freieMinuten(termine, heute, 0)).toBe(10 * 60 - 2 * 60);
    expect(freieMinuten(termine, heute, 19 * 60)).toBe(0);
    expect(dauerText(150)).toBe('2 h 30');
    expect(dauerText(45)).toBe('45 Min.');
  });
  it('als Nächstes der kommende Termin, sonst „frei“; laufend = „jetzt“', () => {
    const termine = [t('Gespräch', `${heute}T11:00:00`, `${heute}T12:00:00`), t('Später', `${heute}T15:00:00`, `${heute}T16:00:00`)];
    const k = kalenderKopf({ termine, heute, jetzt: `${heute}T10:20:00`, aufgabenHeute: 0, aufgabenUeber: 0, ohneTermin: 0 });
    expect(k.haupt).toMatchObject({ id: 'kal.naechster', wert: '11:00', unter: 'Gespräch' });
    expect(k.neben[0]).toMatchObject({ id: 'kal.heute', wert: '2' });
    const l = kalenderKopf({ termine, heute, jetzt: `${heute}T11:30:00`, aufgabenHeute: 0, aufgabenUeber: 0, ohneTermin: 0 });
    expect(l.haupt).toMatchObject({ wort: 'Gerade', wert: 'jetzt' });
    const f = kalenderKopf({ termine, heute, jetzt: `${heute}T17:00:00`, aufgabenHeute: 0, aufgabenUeber: 0, ohneTermin: 0 });
    expect(f.haupt).toMatchObject({ wert: 'frei', ton: 'gut' });
  });
  it('überfällige Aufgaben zuerst, „ohne Termin“ nur mit freier Zeit', () => {
    const k = kalenderKopf({ termine: [], heute, jetzt: `${heute}T09:00:00`, aufgabenHeute: 2, aufgabenUeber: 1, ohneTermin: 4 });
    expect(k.handgriffe.map(h => h.id)).toEqual(['ueber', 'heute', 'planen']);
    expect(k.handgriffe[0].ton).toBe('kritisch');
    expect(k.handgriffe[2].href).toContain('modus=planen');
    const voll = kalenderKopf({ termine: [t('Ganzer Tag', `${heute}T08:00:00`, `${heute}T18:00:00`)], heute, jetzt: `${heute}T09:00:00`, aufgabenHeute: 0, aufgabenUeber: 0, ohneTermin: 4 });
    expect(voll.handgriffe).toEqual([]);
  });
});

describe('Aufgaben', () => {
  const heute = '2026-12-18';
  const a = (id: string, teil: Partial<Task>): Task => ({ id, title: `Aufgabe ${id}`, status: 'todo', priority: 'medium', assignee: 'p1', createdAt: '2026-12-01T00:00:00Z', ...teil } as unknown as Task);
  it('Heute dran = meine heute + überfällig; fremde zählen nicht; Freigaben als Handgriff', () => {
    const tasks = [
      a('1', { dueDate: '2026-12-17' }),
      a('2', { dueDate: heute }),
      a('3', { dueDate: heute, assignee: 'p2' as Task['assignee'] }),
      a('4', {}),
      a('5', { status: 'done', completedAt: '2026-12-16T10:00:00Z' }),
      a('6', { status: 'done', completedAt: '2026-12-01T10:00:00Z' }),
    ];
    const k = aufgabenKopf({ tasks, ich: 'p1', heute, wartetFreigabe: 2 });
    expect(k.haupt).toMatchObject({ id: 'auf.heute', wert: '2', ton: 'achtung', unter: 'davon 1 überfällig' });
    expect(k.neben.map(n => [n.id, n.wert])).toEqual([['auf.offen', '3'], ['auf.erledigt', '1']]);
    expect(k.handgriffe[0]).toMatchObject({ id: 't-1', ton: 'kritisch' });
    expect(k.handgriffe.some(h => h.id === 'freigabe')).toBe(true);
  });
  it('nichts fällig → ruhig grün', () => {
    const k = aufgabenKopf({ tasks: [a('1', {})], ich: 'p1', heute, wartetFreigabe: 0 });
    expect(k.haupt).toMatchObject({ wert: '0', ton: 'gut' });
    expect(k.handgriffe).toEqual([]);
  });
});

describe('Unternehmen', () => {
  const lb = (teil: Partial<LageBlick>): LageBlick => ({
    ton: 'gelb', satz: '2 Gesellschaften — 1 mit bald fälligen Dingen, 1 im Lot.', zaehler: { rot: 0, gelb: 1, ruhig: 0, gruen: 1 },
    je: [
      { id: 'g1', name: 'Eins', ton: 'gelb', dimensionen: [], handgriffe: [{} as never, {} as never], wichtigste: [], satz: '', mengen: { dokumenteFehlen: 1, pflichtDokumenteFehlen: 0, verstrichen: 0, bald: 1, risikenOffen: 0, schutzOffen: 0, ohneEile: 0 } },
      { id: 'g2', name: 'Zwei', ton: 'gruen', dimensionen: [], handgriffe: [], wichtigste: [], satz: '', mengen: { dokumenteFehlen: 0, pflichtDokumenteFehlen: 0, verstrichen: 0, bald: 0, risikenOffen: 0, schutzOffen: 0, ohneEile: 0 } },
    ],
    wichtigste: [{ id: 'h1', gesellschaftId: 'g1', gesellschaft: 'Eins', art: 'pflicht', ton: 'gelb', titel: 'Abschluss einreichen', gewicht: 1, weg: '/os/unternehmen?s=pflichten' } as never],
    ...teil,
  });
  it('Ton des Schilds: rot nur bei drohender Folge, grau bleibt ruhig', () => {
    expect(kopfTon('rot')).toBe('kritisch');
    expect(kopfTon('gelb')).toBe('achtung');
    expect(kopfTon('ruhig')).toBeUndefined();
  });
  it('EINE Zahl aus dem Blick, die wichtigsten Handgriffe mit Gesellschaft vorne', () => {
    const k = unternehmenKopf(lb({}));
    expect(k.haupt).toMatchObject({ id: 'unt.offen', wert: '2', ton: 'achtung' });
    expect(k.neben.map(n => [n.id, n.wert])).toEqual([['unt.lot', '1/2'], ['unt.fristen', '1']]);
    expect(k.handgriffe[0]).toMatchObject({ text: 'Eins: Abschluss einreichen', href: '/os/unternehmen?s=pflichten', ton: 'achtung' });
  });
});

describe('Gesundheit (nur eigene Ansicht)', () => {
  it('Tagesform mit Wort, nie rot; fehlende Werte → Morgen-Check', () => {
    const k = gesundheitKopf({ rec: 30, schlaf: 7.24, routinen: [{ label: 'Gehen', heute: true }, { label: 'Dehnen', heute: false }] });
    expect(k.haupt).toMatchObject({ id: 'ges.form', wert: '30 %', ton: 'achtung' });
    expect(k.neben.map(n => [n.id, n.wert])).toEqual([['ges.schlaf', '7,2 h'], ['ges.routinen', '1/2']]);
    expect(k.handgriffe.map(h => h.id)).toEqual(['routinen']);
    const leer = gesundheitKopf({ routinen: [] });
    expect(leer.haupt.wert).toBe('—');
    expect(leer.handgriffe.map(h => h.id)).toEqual(['morgen']);
    expect(JSON.stringify([k, leer])).not.toContain('kritisch');
  });
  it('die Seite zeigt den Kopf NUR in der eigenen Ansicht', () => {
    expect(lies('components/os/GesundheitView.tsx')).toMatch(/\{eigeneSicher && <GesundheitKopf /);
  });
});

describe('Erklärungen und Einbau', () => {
  it('jede Zahl jedes Kopfs hat ein „i“', () => {
    const alle = [
      finanzKopf({ freiJetzt: 1, runwayUG: 1, runwayHorizont: 24, steuerRuecklage: 1 }, 'business')!,
      finanzKopf({ freiJetzt: 1, runwayUG: 1, runwayHorizont: 24, zieleImPlan: 0, zieleGesamt: 1 }, 'business')!,
      finanzKopf({ runwayPrivat: 1, runwayHorizont: 24, zieleImPlan: 1, zieleGesamt: 1 }, 'privat')!,
      kalenderKopf({ termine: [], heute: '2026-12-18', jetzt: '2026-12-18T09:00:00', aufgabenHeute: 0, aufgabenUeber: 0, ohneTermin: 0 }),
      aufgabenKopf({ tasks: [], ich: 'p1', heute: '2026-12-18', wartetFreigabe: 0 }),
      gesundheitKopf({ rec: 70, schlaf: 7, routinen: [{ label: 'x', heute: true }] }),
    ];
    for (const k of alle) for (const id of ids(k)) expect(antwortKopfErklaerung(id), id).toBeTruthy();
    for (const id of Object.keys(ANTWORT_KOPF_TEXTE)) expect(antwortKopfErklaerung(id)!.length).toBeGreaterThanOrEqual(2);
  });
  it('die Seiten hängen den Kopf ein', () => {
    expect(lies('components/os/FinanzenView.tsx')).toContain('<FinanzKopf');
    expect(lies('components/os/kalender/Kalender.tsx')).toContain('<KalenderKopf');
    expect(lies('components/os/aufgaben/Ueberblick.tsx')).toContain('<AufgabenKopf');
    expect(lies('components/os/unternehmen/blick/Blick.tsx')).toContain('unternehmenKopf(lb)');
    expect(lies('components/os/unternehmen/blick/Blick.tsx')).toContain('unternehmen.blick.schild');
  });
  it('der Zeichner: EINE Zahl, Handgriffe als Links ≥ 44 px, keine Literale-Farben', () => {
    const k = antwortKopf({ id: 'kal.heute', wort: 'Termine heute', wert: '3' }, [], [{ id: 'x', text: 'Etwas tun', href: '/os/aufgaben' }]);
    const html = renderToStaticMarkup(createElement(AntwortKopf, { daten: k, erklaerung: antwortKopfErklaerung }));
    expect(html).toContain('Termine heute');
    expect(html).toContain('href="/os/aufgaben"');
    expect(html).toContain('min-height:44px');
    expect(lies('components/os/ui/antwort-kopf.tsx')).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('Woche planen: wochenKopf (19.12.)', () => {
  // Mi 16.12.2026 · 12:00. Woche Mo 14.–So 20.12.
  const tage = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
  const t = (tag: string, von: string, bis: string) => ({ titel: 'Termin', start: `${tag}T${von}:00`, ende: `${tag}T${bis}:00`, ganztags: false });
  it('zählt freie Zeit nur an Werktagen ab heute, heute erst ab jetzt; nennt den Tag mit der meisten Luft und den vollen Tag', async () => {
    const { wochenKopf } = await import('@/lib/kalender/antwort-kopf');
    const k = wochenKopf({
      termine: [t('2026-12-14', '09:00', '10:00'), t('2026-12-17', '08:00', '17:30'), t('2026-12-18', '09:00', '11:00')],
      tage, heute: '2026-12-16', jetzt: '2026-12-16T12:00:00', aufgabenUeber: 1, ohneTermin: 2,
    });
    // heute 6 h + Do 30 Min. + Fr 8 h = 14 h 30
    expect(k.haupt).toMatchObject({ id: 'woche.frei', wert: '14 h 30' });
    expect(k.neben[0]).toMatchObject({ id: 'woche.termine', wert: '3' });
    expect(k.neben[1]).toMatchObject({ id: 'woche.ohne', wert: '2' });
    const texte = k.handgriffe.map(g => g.text).join(' | ');
    expect(texte).toMatch(/überfällig/);
    expect(texte).toMatch(/Freitag hat am meisten Luft/);
    expect(texte).toMatch(/Donnerstag ist voll — nur 30 Min\. frei/);
  });
  it('am Wochenende: kein Werktag mehr, keine Zahl erfunden', async () => {
    const { wochenKopf } = await import('@/lib/kalender/antwort-kopf');
    const k = wochenKopf({ termine: [], tage, heute: '2026-12-19', jetzt: '2026-12-19T10:00:00', aufgabenUeber: 0, ohneTermin: 0 });
    expect(k.haupt).toMatchObject({ wert: '—', unter: 'Diese Woche hat keinen Werktag mehr.' });
  });
});
