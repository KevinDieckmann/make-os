// ─── Vertriebs-Seiten im neuen Stil (18.12., Paket D2) — Kopf „Antwort zuerst“ und der laufende Manni-Ablauf ────────────────────────────────
// Rein: lib/crm/vertrieb-kopf.ts (höchstens drei Zahlen, gerechnet aus den vorhandenen Lesern), Texte lib/erklaerungen/vertrieb.ts (jede Zahl ein „i“),
// und die vier Seiten hängen den Kopf ein.
import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), usePathname: () => '/os/markttraktion', useRouter: () => ({ push: () => undefined, replace: () => undefined }) }));

import {
  ablaufAufSeite, ablaufSatz, aktuellerSchritt, akteKopf, angeboteKopf, erledigtHeute, faelligeSchritte, pipelineKopf, powerHourKopf, relativ, restText,
  wartetAufAntwort, KOPF_MAX, type VertriebKopfDaten,
} from '@/lib/crm/vertrieb-kopf';
import { VERTRIEB_KOPF_TEXTE, vertriebKopfErklaerung } from '@/lib/erklaerungen/vertrieb';
import type { Ablauf } from '@/lib/ablauf/typen';
import type { Angebot, Chance } from '@/lib/crm/typen';

const lies = (rel: string) => readFileSync(path.join(process.cwd(), rel), 'utf8');
const anzahl = (k: VertriebKopfDaten) => 1 + k.neben.length;

const ablauf = (teil: Partial<Ablauf>): Ablauf => (({
  id: 'ab-1', art: 'power-hour', bereich: 'business', person: 'p1', titel: 'Power Hour', zustand: 'laeuft', stelle: 1, daten: {}, start: '2026-12-18T08:00:00Z', geaendert: '2026-12-18T08:10:00Z',
  schritte: [
    { id: 'k1', titel: 'Karte 1', zustand: 'fertig', ziel: { seite: 'kontakt', kennung: 'c-aaaa' } },
    { id: 'k2', titel: 'Karte 2', zusatz: 'Pflege', zustand: 'laeuft', ziel: { seite: 'kontakt', kennung: 'c-bbbb' } },
    { id: 'abschluss', titel: 'Abschluss', zustand: 'offen' },
  ],
  ...teil,
}) as unknown as Ablauf);

describe('Der laufende Ablauf auf einer Seite', () => {
  it('Power Hour: die Art gehört zur Seite, die Kennung der aktuellen Karte kommt mit', () => {
    const h = ablaufAufSeite(ablauf({}), 'powerhour');
    expect(h).toMatchObject({ nummer: 2, gesamt: 3, kennung: 'c-bbbb', schritt: 'Karte 2', zusatz: 'Pflege' });
    expect(ablaufSatz(h!)).toBe('Power Hour · Schritt 2 von 3 · Karte 2 (Pflege)');
  });
  it('Akte: nur, wenn der Schritt GENAU diese Person zeigt', () => {
    expect(ablaufAufSeite(ablauf({}), 'akte', 'c-bbbb')?.kennung).toBe('c-bbbb');
    expect(ablaufAufSeite(ablauf({}), 'akte', 'c-aaaa')).toBeNull();
    expect(ablaufAufSeite(ablauf({ schritte: [{ id: 'k1', titel: 'Karte 1', zustand: 'laeuft', ziel: { seite: 'deal', kennung: 'ch-1' } }], stelle: 0 }), 'akte', 'ch-1')).toBeNull(); // ein Deal ist keine Person
  });
  it('fremde Art und fremdes Ziel → nichts; Deals über das Ziel „deal“', () => {
    expect(ablaufAufSeite(ablauf({}), 'pipeline')).toBeNull();
    expect(ablaufAufSeite(ablauf({}), 'angebote')).toBeNull();
    const review = ablauf({ art: 'pipeline-review', titel: 'Pipeline-Review', stelle: 0, schritte: [{ id: 'd1', titel: 'Deal 1', zustand: 'wartet_ja', ziel: { seite: 'deal', kennung: 'ch-1' } }] });
    const h = ablaufAufSeite(review, 'pipeline');
    expect(h?.kennung).toBe('ch-1');
    expect(ablaufSatz(h!)).toContain('wartet auf dein Ja');
  });
  it('beendet, abgebrochen oder ohne offenen Schritt → kein Hinweis', () => {
    expect(ablaufAufSeite(ablauf({ zustand: 'fertig' }), 'powerhour')).toBeNull();
    expect(ablaufAufSeite(ablauf({ zustand: 'abgebrochen' }), 'powerhour')).toBeNull();
    expect(aktuellerSchritt(ablauf({ stelle: 3 }))).toBeNull();
    expect(ablaufAufSeite(null, 'powerhour')).toBeNull();
  });
});

describe('Power Hour: wer ist dran · erledigt heute · Restzeit', () => {
  const karten = [{ id: 'c-1', name: 'Erste', kategorie: 'Zusagen' }, { id: 'c-2', name: 'Zweite' }, { id: 'c-3', name: 'Dritte' }];
  it('ohne Lauf: die erste Karte, volle Stunde', () => {
    const k = powerHourKopf({ karten, erledigt: 0, minuten: 60 });
    expect(anzahl(k)).toBe(KOPF_MAX);
    expect(k.haupt).toMatchObject({ wert: 'Erste', unter: 'Karte 1 von 3 · Zusagen' });
    expect(k.neben[1].wert).toBe('60:00');
  });
  it('eigene Power Hour: aktuelle Karte und Restzeit; Manni-Ablauf gewinnt', () => {
    expect(powerHourKopf({ karten, erledigt: 2, minuten: 60, fokus: { index: 1, restMs: 4 * 60_000 + 5_000 } }).haupt.wert).toBe('Zweite');
    const k = powerHourKopf({ karten, erledigt: 2, minuten: 60, fokus: { index: 1, restMs: 245_000 }, ablaufKennung: 'c-3' });
    expect(k.haupt.wert).toBe('Dritte');
    expect(k.neben[1]).toMatchObject({ wert: '4:05', ton: 'achtung' });
    expect(k.neben[0]).toMatchObject({ wert: '2', ton: 'gut' });
  });
  it('leere Liste: „niemand“, nie eine erfundene Karte', () => {
    expect(powerHourKopf({ karten: [], erledigt: 0, minuten: 60 }).haupt.wert).toBe('niemand');
  });
  it('erledigt heute = Ergebnisse der Sitzungen des Tages + laufende', () => {
    const s = [{ datum: '2026-12-18', karten: [{ ergebnis: 'gespraech' }, {}, { ergebnis: 'mailbox' }] }, { datum: '2026-12-17', karten: [{ ergebnis: 'termin' }] }];
    expect(erledigtHeute(s, '2026-12-18', 3)).toBe(5);
    expect(restText(-5)).toBe('0:00');
    expect(restText(61_000)).toBe('1:01');
  });
});

describe('Deals: gewichteter Wert · fällige Schritte · verloren 30 Tage', () => {
  const ch = (id: string, stufe: string, teil: Partial<Chance> = {}) => ({ id, stufe, titel: id, historie: [], geaendert: '2026-12-10T10:00:00Z', angelegt: '2026-10-01', wert: { betrag: 0, basis: 'einmalig' }, kontaktIds: [], ...teil }) as unknown as Chance;
  const chancen = [
    ch('a', 'angebot', { naechsterSchritt: { text: 'x', datum: '2026-12-17' } }),
    ch('b', 'angebot', { naechsterSchritt: { text: 'x', datum: '2026-12-18' } }),
    ch('c', 'qualifiziert', { naechsterSchritt: { text: 'x', datum: '2026-12-30' } }),
    ch('d', 'verloren', { historie: [{ stufe: 'verloren', am: '2026-12-01T10:00:00Z' }] as Chance['historie'] }),
    ch('e', 'verloren', { historie: [{ stufe: 'verloren', am: '2026-09-01T10:00:00Z' }] as Chance['historie'] }),
  ];
  it('fällig = offen und Schritt ≤ heute; verloren nur im 30-Tage-Fenster', () => {
    expect(faelligeSchritte(chancen, ['qualifiziert', 'angebot'], '2026-12-18')).toBe(2);
    const k = pipelineKopf({ gewichtet: 12345.6, offen: 30000, ohneSchritt: 0, chancen, offeneStufen: ['qualifiziert', 'angebot'], heute: '2026-12-18' });
    expect(anzahl(k)).toBe(3);
    expect(k.haupt.wert).toBe('12.346 €');
    expect(k.neben[0]).toMatchObject({ wert: '2', ton: 'achtung' });
    expect(k.neben[1].wert).toBe('1');
  });
});

describe('Kontakt-Akte: nächster Schritt · letzte Berührung · Deal-Stand', () => {
  it('überfällig ist rot (echte Dringlichkeit), fehlend gelb', () => {
    const k = akteKopf({ heute: '2026-12-18', naechster: { text: 'Unterlagen', datum: '2026-12-15' }, zuletzt: '2026-12-17', eintraege: 4, offeneDeals: 1, dealWertJahr: 10800, aktivesMandat: false });
    expect(k.haupt).toMatchObject({ wert: 'vor 3 T.', ton: 'kritisch', unter: 'Unterlagen' });
    expect(k.neben[0].wert).toBe('gestern');
    expect(k.neben[1]).toMatchObject({ wert: '1 offen', unter: '10.800 € im Jahr' });
    expect(akteKopf({ heute: '2026-12-18', eintraege: 0, offeneDeals: 0, dealWertJahr: 0, aktivesMandat: true })).toMatchObject({ haupt: { wert: 'keiner', ton: 'achtung' }, neben: [{ wert: 'noch keine' }, { wert: 'Mandat aktiv' }] });
    expect(relativ('2026-12-18', '2026-12-18')).toBe('heute');
    expect(relativ('2027-06-01', '2026-12-18')).toBe('01.06.');
  });
});

describe('Angebote: offen · Wert · wartet auf Antwort', () => {
  const ang = (teil: Partial<Angebot>) => ({ status: 'gestellt', positionen: [{ menge: 1, einzelpreisCent: 100000, ustSatz: 19, basis: 'einmalig' }], ...teil }) as unknown as Angebot;
  it('nur gestellte, ohne Archiv; „wartet“ ab fünf Werktagen', () => {
    const liste = [ang({ gestelltAm: '2026-12-10T09:00:00Z' }), ang({ gestelltAm: '2026-12-17T09:00:00Z' }), ang({ status: 'entwurf' }), ang({ gestelltAm: '2026-12-01T09:00:00Z', archiviertAm: '2026-12-02' })];
    const k = angeboteKopf(liste, '2026-12-18');
    expect(anzahl(k)).toBe(3);
    expect(k.haupt.wert).toBe('2');
    expect(k.neben[0].wert).toMatch(/^2\.000 €$/);
    expect(k.neben[1]).toMatchObject({ wert: '1', ton: 'achtung' });
    expect(wartetAufAntwort(ang({ gestelltAm: '2026-12-17T09:00:00Z' }), '2026-12-18')).toBe(false);
  });
});

describe('Erklärung überall und die Seiten hängen den Kopf ein', () => {
  it('jede Kopf-Zahl hat „wie gerechnet“, ein Beispiel und „was ihr tun könnt“', () => {
    for (const s of Object.keys(VERTRIEB_KOPF_TEXTE) as (keyof typeof VERTRIEB_KOPF_TEXTE)[]) expect(vertriebKopfErklaerung(s).length, s).toBe(3);
  });
  it('Power Hour, Deals, Akte und Angebote zeigen oben den Kopf und kennen den Ablauf', () => {
    for (const f of ['components/os/crm/Heute.tsx', 'components/os/crm/Pipeline.tsx', 'components/os/crm/Akte.tsx', 'components/os/crm/angebot/Liste.tsx']) {
      const q = lies(f);
      expect(q, f).toContain('<VertriebKopf');
      expect(q, f).toMatch(/useVertriebAblauf\('(powerhour|pipeline|akte|angebote)'/);
      expect(q, f).not.toMatch(/'rgba\(255,255,255/);
    }
  });
  it('in der Bühne: kein „Manni fragen“ im Kopf der Markttraktion, kein Zurück-Knopf in der Akte', () => {
    expect(lies('components/os/crm/Markttraktion.tsx')).toContain('const manniKnopf = <NurMitRahmen><ManniFragenKnopf');
    expect(lies('components/os/crm/Akte.tsx')).toMatch(/<NurMitRahmen>\s*<div[^>]*>\s*\{zurueckKnopf\}/);
  });
  it('der Kopf rendert die große Zahl mit „i“ und die Ablauf-Zeile im Akzent', async () => {
    const { VertriebKopf } = await import('@/components/os/crm/VertriebKopf');
    const html = renderToStaticMarkup(createElement(VertriebKopf, { daten: powerHourKopf({ karten: [{ id: 'c-1', name: 'Erste' }], erledigt: 1, minuten: 60 }), ablauf: ablaufAufSeite(ablauf({}), 'powerhour') }));
    expect(html).toContain('Wer ist dran');
    expect(html).toContain('Manni führt');
    expect(html).toContain('aria-expanded');
    expect(html).not.toMatch(/var\([^)]*\)[0-9A-F]{2}/i); // nie Hex-Alpha an eine Variable gehängt
  });
});
