// ─── Vision Control: Instrumente und Bühnen-Ereignis (13.12., B1/B2) — rein ──────────────────────────────────────────────────
import { describe, it, expect } from 'vitest';
import { instrumenteAus, nordsternAus } from '@/lib/manni/instrumente';
import { ereignisAus, ereignisZeile, sseZerlegen } from '@/lib/http/sse';

const bi = { saeulen: [
  { kennzahlen: [{ id: 'runway', gemessen: true, anzeige: '7,5 Monate', ampel: 'gruen' }, { id: 'ueberfaellig', gemessen: false, anzeige: null, quelle: 'Noch keine Rechnung gestellt', ampel: 'grau' }] },
  { kennzahlen: [{ id: 'pipeline', gemessen: true, anzeige: '1,2×', ampel: 'gelb' }] },
] };

describe('Instrumente', () => {
  it('Werte kommen aus dem Index, Lücken sagen, was fehlt — nie geschätzt', () => {
    const l = instrumenteAus({ bi, mrr: 5000, jahresziele: [{ titel: 'Nordstern', messgroesse: 'mrr', zielwert: 20000, jahr: 2027 }], jahr: 2026 });
    expect(l.map(i => i.id)).toEqual(['nordstern', 'mrr', 'runway', 'pipeline', 'ueberfaellig']);
    // Audit 18.12.: der Nordstern ist nie rot — ein Jahresziel ist ein Weg, kein Alarm.
    expect(l[0]).toMatchObject({ anzeige: '25 %', anteil: 0.25, ton: 'gelb' });
    expect(l[1].anzeige).toMatch(/5\.000 € \/ 20\.000 €/);
    expect(l[2]).toMatchObject({ anzeige: '7,5 Monate', ton: 'gruen' });
    expect(l[3]).toMatchObject({ anzeige: '1,2×', ton: 'gelb' });
    expect(l[4]).toMatchObject({ anzeige: null, luecke: 'Noch keine Rechnung gestellt', ton: 'grau' });
    for (const i of l) expect(i.href.startsWith('/os')).toBe(true);
  });
  it('Audit 18.12.: nicht geladen heißt „nicht geladen“ — nie eine falsche Lücke; Nordstern nie rot', async () => {
    const { NICHT_GELADEN } = await import('@/lib/manni/instrumente');
    const z = [{ titel: 'Nordstern', messgroesse: 'mrr', zielwert: 20000, jahr: 2026 }];
    const beide = instrumenteAus({ bi: null, mrr: null, jahresziele: [], jahr: 2026, nichtGeladen: { index: true, ziele: true } });
    expect(beide.every(i => i.anzeige === null && i.luecke === NICHT_GELADEN)).toBe(true);
    const index = instrumenteAus({ bi: null, mrr: null, jahresziele: z, jahr: 2026, nichtGeladen: { index: true } });
    expect(index.map(i => i.luecke)).toEqual(Array(5).fill(NICHT_GELADEN));
    const ziele = instrumenteAus({ bi, mrr: 100, jahresziele: [], jahr: 2026, nichtGeladen: { ziele: true } });
    expect(ziele[0].luecke).toBe(NICHT_GELADEN);
    expect(ziele[2].anzeige).toBe('7,5 Monate');
    expect(instrumenteAus({ bi, mrr: 1, jahresziele: z, jahr: 2026 })[0].ton).toBe('gelb');
  });
  it('ohne Ziel bzw. ohne MRR: Lücke statt Zahl', () => {
    const l = instrumenteAus({ bi: null, mrr: null, jahresziele: [], jahr: 2026 });
    expect(l.every(i => i.anzeige === null && !!i.luecke)).toBe(true);
  });
  it('Nordstern: laufendes Jahr vor späteren, erledigte zählen nicht', () => {
    const z = [{ titel: 'A', messgroesse: 'mrr', zielwert: 1, jahr: 2028 }, { titel: 'B', messgroesse: 'mrr', zielwert: 2, jahr: 2027 }, { titel: 'C', messgroesse: 'mrr', zielwert: 3, jahr: 2026, erledigt: true }];
    expect(nordsternAus(z, 2026)?.titel).toBe('B');
    expect(nordsternAus(z, 2028)?.titel).toBe('A');
  });
});

describe('Strom-Ereignis „buehne“', () => {
  it('geht hin und zurück — nur eigene Seiten', () => {
    const { ereignisse } = sseZerlegen(ereignisZeile({ art: 'buehne', titel: 'Liquidität', href: '/os/finanzen?s=liquiditaet' }));
    expect(ereignisAus(ereignisse[0])).toEqual({ art: 'buehne', titel: 'Liquidität', href: '/os/finanzen?s=liquiditaet' });
    for (const href of ['https://fremd.example/os', '//fremd.example', '/api/konto/abmelden', 'javascript:alert(1)']) {
      expect(ereignisAus({ name: 'buehne', daten: { titel: 'x', href } }), href).toBeNull();
    }
  });
});
