// Wächter „Vorlage zuerst“ (19.12.2026): Manni bereitet zuerst eine fertige Vorlage vor; nachgefragt wird nur, wo Raten falsch wäre.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { vorlageZuerstSatz, VORLAGE_NIE_RATEN, ANNAHME_ANFANG } from '@/lib/manni/vorlage-zuerst';
import { aktionWerkzeugDef } from '@/lib/manni/aktion-werkzeug';
import { REGISTER } from '@/lib/manni/register';

const lies = (p: string) => readFileSync(p, 'utf8');

describe('Vorlage zuerst', () => {
  it('der Satz verlangt die fertige Vorlage und nennt die Annahme-Zeile', () => {
    const s = vorlageZuerstSatz('Person', { karten: true });
    expect(s).toContain('VORLAGE ZUERST');
    expect(s).toContain('SOFORT fertig vor');
    expect(s).toContain(ANNAHME_ANFANG);
    expect(s).toContain('Freigabe-Stapel');
  });

  it('nennt jede Stelle, an der nie geraten wird', () => {
    const s = vorlageZuerstSatz('Person', { karten: true });
    for (const w of VORLAGE_NIE_RATEN) expect(s).toContain(w);
    expect(s).toContain('Rückfrage nötig');
    expect(VORLAGE_NIE_RATEN).toContain('Empfänger');
    expect(VORLAGE_NIE_RATEN).toContain('Betrag oder Preis');
  });

  it('vorbereitet ist nie erledigt', () => {
    expect(vorlageZuerstSatz('Person', { karten: true })).toMatch(/„Vorbereitet“ heißt nie „erledigt“/);
  });

  it('ohne Karten-Werkzeug steht die Vorlage in der Antwort, kein Stapel versprochen', () => {
    const s = vorlageZuerstSatz('Person', { karten: false });
    expect(s).toContain('fertig in die Antwort');
    expect(s).not.toContain('Freigabe-Stapel');
  });

  it('hängt nur am Namen (stabiler Teil des Auftrags) und trägt nichts Persönliches', () => {
    expect(vorlageZuerstSatz('Person', { karten: true })).toBe(vorlageZuerstSatz('Person', { karten: true }));
    const quelle = lies('lib/manni/vorlage-zuerst.ts');
    for (const wort of ['Kevin', 'Malin', 'KEMARIS', 'MAKE Innovation', '€']) expect(quelle).not.toContain(wort);
  });

  it('steht im Auftrag des Gesprächs, im stabilen Teil', () => {
    const route = lies('app/api/kimmi/route.ts');
    const ab = route.indexOf('const stabil = [');
    const bis = route.indexOf('return { stabil, variabel }');
    expect(ab).toBeGreaterThan(0);
    expect(route.slice(ab, bis)).toContain('vorlageZuerstSatz(n,');
  });

  it('die Liste der Vorlage-Werkzeuge nennt nur Werkzeuge, die es gibt', () => {
    const route = lies('app/api/kimmi/route.ts');
    const m = route.match(/const VORLAGE_WERKZEUGE = \[([^\]]+)\]/);
    expect(m).toBeTruthy();
    const namen = [...m![1].matchAll(/'([a-z_]+)'/g)].map(x => x[1]);
    const bekannt = new Set(Object.keys(REGISTER));
    expect(namen.length).toBeGreaterThan(5);
    for (const n of namen) expect(bekannt.has(n), n).toBe(true);
  });

  it('das Aktions-Werkzeug sagt dasselbe: ausfüllen statt fragen, Annahme in die Begründung', () => {
    const d = aktionWerkzeugDef();
    expect(d.description).toContain('Vorlage zuerst');
    expect(d.description).toMatch(/Empfänger und Beträge nie raten/);
    expect(JSON.stringify(d.input_schema)).toContain('Angenommen:');
  });
});

import { mehrdeutigNachZuletzt } from '@/lib/manni/gespraech-auswerten';
describe('Vorlage zuerst: mehrere Personen einer Firma (23.12.)', () => {
  it('nimmt die mit der jüngsten Aktivität', () => {
    expect(mehrdeutigNachZuletzt([{ id: 'a', firmaId: 'f', zuletzt: '2026-12-10' }, { id: 'b', firmaId: 'f', zuletzt: '2026-12-18T09:00:00Z' }])).toBe('b');
  });
  it('fragt bei verschiedenen Firmen, Gleichstand oder ohne Aktivität', () => {
    expect(mehrdeutigNachZuletzt([{ id: 'a', firmaId: 'f', zuletzt: '2026-12-10' }, { id: 'b', firmaId: 'g', zuletzt: '2026-12-18' }])).toBeNull();
    expect(mehrdeutigNachZuletzt([{ id: 'a', firmaId: 'f', zuletzt: '2026-12-18' }, { id: 'b', firmaId: 'f', zuletzt: '2026-12-18' }])).toBeNull();
    expect(mehrdeutigNachZuletzt([{ id: 'a', firmaId: 'f' }, { id: 'b', firmaId: 'f' }])).toBeNull();
  });
});
