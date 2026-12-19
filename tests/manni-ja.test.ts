// ─── „Ja“ per Wort (13.12., F2) — nur reine Zustimmung/Ablehnung zählt, alles mit Inhalt geht an Manni ─────────────────────
import { describe, it, expect } from 'vitest';
import { jaNein, kartenFuer } from '@/lib/manni/ja';

describe('jaNein', () => {
  it('erkennt reine Zustimmung, „alle“ und Ablehnung', () => {
    for (const t of ['Ja', 'ja!', 'Ja, mach das.', 'ok', 'Schick ab', 'passt', 'Freigeben']) expect(jaNein(t), t).toBe('ja');
    for (const t of ['alle', 'Ja, alle freigeben', 'beide']) expect(jaNein(t), t).toBe('alle');
    for (const t of ['Nein', 'nee', 'lass es', 'ablehnen', 'verwerfen']) expect(jaNein(t), t).toBe('nein');
  });
  it('alles mit Inhalt ist KEIN Ja', () => {
    for (const t of ['ja, aber den Termin auf Freitag', 'Ja und schick auch die Rechnung', 'was steht heute an?', 'nein, lieber 500 €', '']) expect(jaNein(t), t).toBeNull();
  });
});

describe('kartenFuer', () => {
  it('ein Ja bei genau einer Karte trifft sie', () => expect(kartenFuer('ja', ['a'])).toEqual({ ids: ['a'] }));
  it('ein Ja oder Nein bei mehreren Karten fragt nach', () => {
    expect(kartenFuer('ja', ['a', 'b']).ids).toEqual([]);
    expect(kartenFuer('nein', ['a', 'b']).nachfrage).toMatch(/2 Karten/);
  });
  it('„alle“ trifft alle gezeigten', () => expect(kartenFuer('alle', ['a', 'b']).ids).toEqual(['a', 'b']));
  it('ohne Karten nichts', () => expect(kartenFuer('ja', [])).toEqual({ ids: [] }));
});

describe('Rechte-Prüfung 13.12.: nach fremdem Text kein Ja per Wort für außen/Geld', () => {
  it('jaPerWort sperrt nur fremd + außen/Geld', async () => {
    const { jaPerWort } = await import('@/lib/manni/ja');
    expect(jaPerWort(undefined)).toBe(true);
    expect(jaPerWort({ fremd: true, wirkung: 'intern' })).toBe(true);
    expect(jaPerWort({ fremd: true, wirkung: 'aussen' })).toBe(false);
    expect(jaPerWort({ fremd: true, wirkung: 'geld' })).toBe(false);
    expect(jaPerWort({ wirkung: 'geld' })).toBe(true);
  });
  it('die Vorbereitung markiert die Karte nach fremdem Text (Kontext vom Server, nie aus der Eingabe)', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync('lib/manni/aktion-werkzeug.ts', 'utf8');
    expect(q).toContain('kontext?.zoe?.fremdGelesen === true');
    expect(q).toContain("fremd: true, wirkung: p.def.wirkung");
    // Audit 18.12.: die Karte entsteht an EINER Stelle für Dock und rechte Spalte (karte.ts `karteAus`), das Dock nimmt sie von dort.
    const karte = readFileSync('components/os/manni/karte.ts', 'utf8');
    expect(karte).toContain('jaPerWortVorschlag(v)');
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain('.map(karteAus)');
  });
});

describe('Prüfung 18.12.: „stopp“ lehnt nichts ab', () => {
  it('stopp/stop/abbrechen sind KEIN Nein (man unterbricht damit das Vorlesen)', () => {
    for (const t of ['stopp', 'Stop!', 'abbrechen']) expect(jaNein(t), t).toBeNull();
  });
});

describe('Prüfung 18.12.: Marken am Vorschlag selbst (fuehreAus → lege)', () => {
  it('jaPerWortVorschlag sperrt fremd + außen/Geld/Löschen auch ohne Marke in der Eingabe', async () => {
    const { jaPerWortVorschlag } = await import('@/lib/manni/ja');
    expect(jaPerWortVorschlag({ eingabe: { betrag: 100 } as Record<string, unknown>, fremdGelesen: true, rechte: 'geld' })).toBe(false);
    expect(jaPerWortVorschlag({ eingabe: {}, fremdGelesen: true, rechte: 'aussen' })).toBe(false);
    expect(jaPerWortVorschlag({ eingabe: {}, fremdGelesen: true, rechte: 'loeschen' })).toBe(false);
    // seit 19.12. (Sicherheitsprüfung M1): nach fremdem Text auch interne Karten nur per Klick
    expect(jaPerWortVorschlag({ eingabe: {}, fremdGelesen: true, rechte: 'intern' })).toBe(false);
    expect(jaPerWortVorschlag({ eingabe: { fremd: true, wirkung: 'intern' } })).toBe(false);
    expect(jaPerWortVorschlag({ eingabe: {}, rechte: 'intern' })).toBe(true);
    expect(jaPerWortVorschlag({ eingabe: {}, rechte: 'geld' })).toBe(true);
    expect(jaPerWortVorschlag({ eingabe: { fremd: true, wirkung: 'geld' } })).toBe(false);
    expect(jaPerWortVorschlag(undefined)).toBe(true);
  });
  it('fuehreAus legt die Marken an den Vorschlag (fremd gelesen + Rechteklasse aus dem Vertrag)', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync('lib/manni/ausfuehren.ts', 'utf8');
    expect(q).toContain('fremdGelesen: true as const');
    expect(q).toContain('rechte: pruefung.vertrag.rechteklasse');
  });
  it('„alle“ nur für sammeltaugliche Karten — dieselbe Regel wie der Server', async () => {
    const { sammelTauglich } = await import('@/lib/manni/ja');
    expect(sammelTauglich({ werkzeug: 'create_task', eingabe: { titel: 'x' } })).toBe(false);
    expect(sammelTauglich({ werkzeug: 'erfasse_rechnung', eingabe: { betrag: 1 } })).toBe(false);
    expect(sammelTauglich({ werkzeug: 'crm_vorschlag', bezug: { art: 'crm', id: 'firma:f-1' }, eingabe: { art: 'firma_felder', _uebernahme: 'sammel' } })).toBe(true);
    const { readFileSync } = await import('node:fs');
    const route = readFileSync('app/api/manni/stapel/route.ts', 'utf8');
    expect(route).toContain("import { sammelTauglich } from '@/lib/manni/ja'");
    // 18.12. (Bank-Härtung): dieselbe Regel, dazu nie Geld/Außenwirkung/Löschen und per Wort nur, was ein Wort freigeben darf.
    expect(route).toContain('alleOffen.filter(v => sammelTauglich(v) && !brauchtSitzungsKlick(v)');
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain('offen.filter(k => k.sammel)');
    expect(dock).toContain('offenHier.filter(k => k.sammel)');
  });
});

describe('Prüfung 18.12.: Ja per Wort trifft die jüngste Antwort MIT Karten', () => {
  it('eine Rückfrage ohne Karten dazwischen lenkt das Wort nicht ans Modell', async () => {
    const { readFileSync } = await import('node:fs');
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain("find(z => z.wer === 'manni' && !!z.karten?.length)");
    expect(dock).not.toMatch(/find\(z => z\.wer === 'manni'\);/);
  });
});

describe('Prüfung 18.12.: Karten dieses Zugs per Kennung (kimmi `vorschlagIds`)', () => {
  it('kimmi meldet die Vorschläge des Zugs in JSON und im `ende` des Stroms (derselbe Körper)', async () => {
    const { readFileSync } = await import('node:fs');
    const q = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(q).toContain('const vorschlagIds = [...new Set(werkzeuge.map(w => w.vorschlagId)');
    expect(q).toContain('body: { reply, handoffs, vorschlagIds,');
    expect(q).toMatch(/body: \{ reply, fehler: satz, error: roh, [^\n]*ran: [^\n]*vorschlagIds,/);
    const dock = readFileSync('components/os/manni/ManniDock.tsx', 'utf8');
    expect(dock).toContain('Array.isArray(d.vorschlagIds)');
  });
});
