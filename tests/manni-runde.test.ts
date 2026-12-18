// ─── Manni von selbst — die Runde „Was hängt“ (14.12.) — erfundene Beispiele, reine Regeln ────────────────────────────────────────────────
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { RUNDE_MAX, rundePunkte, rundeSatz } from '@/lib/manni/runde';

const HEUTE = '2027-01-20';
const leer = { heute: HEUTE, aufgaben: [], deals: [], followups: [], fristen: [] };

describe('Runde „Was hängt“', () => {
  it('nimmt überfällige und heute fällige Aufgaben, nicht künftige oder ohne Datum', () => {
    const p = rundePunkte({ ...leer, aufgaben: [
      { id: 't1', titel: 'Vertrag gegenlesen', faellig: '2027-01-17', prioritaet: 'high', href: '/os/aufgaben?offen=t1' },
      { id: 't2', titel: 'Heute dran', faellig: HEUTE, href: '/os/aufgaben?offen=t2' },
      { id: 't3', titel: 'Nächste Woche', faellig: '2027-01-27', href: '/os/aufgaben?offen=t3' },
      { id: 't4', titel: 'Ohne Datum', href: '/os/aufgaben?offen=t4' },
    ] });
    expect(p.map(x => x.id)).toEqual(['a:t1', 'a:t2']);
    expect(p[0].warum).toBe('3 Tage überfällig');
    expect(p[1].warum).toBe('heute fällig');
    expect(p[0].frage).toContain('Vertrag gegenlesen');
    // Audit 18.12.: die Farbe kommt aus den Daten, nicht aus dem Text.
    expect(p[0].ton).toBe('achtung');
    expect(p[1].ton).toBe('ruhig');
  });

  it('Deals: ohne nächsten Schritt oder mit überfälligem — nicht mit Schritt ab heute', () => {
    const p = rundePunkte({ ...leer, deals: [
      { id: 'd1', titel: 'Beispiel-Deal A', href: '/d1' },
      { id: 'd2', titel: 'Beispiel-Deal B', schrittDatum: '2027-01-10', schritt: 'Anrufen', href: '/d2' },
      { id: 'd3', titel: 'Beispiel-Deal C', schrittDatum: HEUTE, href: '/d3' },
    ] });
    expect(p.map(x => x.id).sort()).toEqual(['d:d1', 'd:d2']);
    expect(p.find(x => x.id === 'd:d1')!.warum).toBe('kein nächster Schritt');
    expect(p.find(x => x.id === 'd:d2')!.frage).toContain('„Anrufen“');
  });

  it('Fristen nur bis drei Tage; Frist heute ist am dringendsten; höchstens fünf Punkte', () => {
    const viele = Array.from({ length: 9 }, (_, i) => ({ id: `t${i}`, titel: `Aufgabe ${i}`, faellig: '2027-01-19', href: `/t${i}` }));
    const p = rundePunkte({ ...leer, aufgaben: viele, fristen: [
      { id: 'f1', titel: 'Voranmeldung', inTagen: 0, href: '/f1' },
      { id: 'f2', titel: 'Später', inTagen: 10, href: '/f2' },
    ] });
    expect(p).toHaveLength(RUNDE_MAX);
    expect(p[0].id).toBe('r:f1');
    expect(p.some(x => x.id === 'r:f2')).toBe(false);
  });

  it('Satz über der Liste', () => {
    expect(rundeSatz([], 0)).toMatch(/hängt nichts/);
    const p = rundePunkte({ ...leer, deals: [{ id: 'd1', titel: 'A', href: '/a' }] });
    expect(rundeSatz(p, 1)).toBe('Eine Sache hängt:');
    expect(rundeSatz([...p, ...p], 7)).toContain('(insgesamt 7)');
  });

  // 18.12. (zwei Modi): die Route filtert je Modus selbst (nicht mehr ROUTEN_BEREICH); die Business-Runde liest weiter nur Business-Quellen,
  // die Privat-Runde nur private (Gegenprobe je Route in tests/manni-modus.test.ts).
  it('nur lesend, ohne KI, je Modus nur dessen Quellen', () => {
    // Route und Morgenlauf lesen an EINER Stelle (lib/manni/runde-server.ts) — beide ohne Modell, ohne Schreiben (außer der Glocke über melde()).
    const route = readFileSync('app/api/manni/runde/route.ts', 'utf8') + readFileSync('lib/manni/runde-server.ts', 'utf8');
    expect(route).not.toMatch(/askText|askJson|askStream|updateJson|saveJson|aufgabenAendern/);
    expect(route).toContain("anstehendFuerSpace(a, 'business')");
    expect(route).toContain("=== 'business'");
    expect(route).toContain("anstehendFuerSpace(a, 'privat')");
    expect(route).toContain("=== 'privat'");
    expect(route).toContain('modusDerAnfrage(req, zugang.person)');
    expect(readFileSync('lib/zugang/sicht-bereich.ts', 'utf8')).not.toContain("'manni/runde': 'business'");
  });
});

describe('Morgen-Glocke „Was hängt“ (14.12.)', () => {
  it('Titel und Telegram-Text neutral: nur Zahl, keine Titel, Namen oder Beträge; Bezug gültig, Art Business', async () => {
    const { rundeGlockenTitel, RUNDE_BEZUG } = await import('@/lib/manni/runde-server');
    const { telegramText } = await import('@/lib/meldungen/speicher');
    const { meldungBereich } = await import('@/lib/meldungen/regeln');
    expect(rundeGlockenTitel(1)).toBe('Manni: eine Sache hängt — er hat sie bereit');
    expect(rundeGlockenTitel(4)).toBe('Manni: 4 Dinge hängen — er hat sie bereit');
    expect(telegramText({ art: 'prozess', titel: rundeGlockenTitel(4), bezug: { ...RUNDE_BEZUG } })).toBe('Manni hat etwas für dich bereit — Details in MAKE OS');
    expect(meldungBereich({ art: 'prozess', bezug: { ...RUNDE_BEZUG } })).toBe('business');
  });
  it('der Morgenlauf ruft den Schritt nur in Business-Instanzen', async () => {
    const { laufInArt } = await import('@/lib/instanz/laeufe');
    expect(laufInArt('manni-runde', 'privat')).toBe(false);
    expect(laufInArt('manni-runde', 'business')).toBe(true);
    expect(readFileSync('app/api/tagesstart/route.ts', 'utf8')).toContain("laufInArt('manni-runde')");
  });
});
