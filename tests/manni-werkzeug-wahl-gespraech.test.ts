// Wächter: die Werkzeug-Wahl bleibt im Gespräch stehen (19.12.2026) — sonst schreibt jeder Zug den Cache neu.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { wahlImGespraech, GESPRAECH_GRENZE } from '@/lib/manni/werkzeug-wahl-gespraech';
import { manniWerkzeugWahl, MANNI_BEREICHE, MANNI_KERN, MANNI_BUEHNE, MANNI_GRENZE } from '@/lib/manni/werkzeug-wahl';

const alle = new Set<string>([...MANNI_KERN, ...MANNI_BUEHNE, ...MANNI_BEREICHE.flatMap(b => b.werkzeuge)]);
const waehle = (verfuegbar: ReadonlySet<string>) => (text: string, frueher: readonly string[] = []) => manniWerkzeugWahl({ text, frueher, verfuegbar, modus: 'business' });
const gespraech = (fragen: string[], verfuegbar: ReadonlySet<string> = alle) => {
  const w = waehle(verfuegbar);
  return wahlImGespraech(w(fragen[fragen.length - 1], fragen.slice(-3, -1)), fragen.slice(0, -1), w, { fest: MANNI_BUEHNE });
};

describe('Werkzeug-Wahl im Gespräch', () => {
  const fragen = ['Wie stehen wir diese Woche im Vertrieb?', 'Ich brauche ein Angebot für sie über die Diagnose.', 'Erreicht. Nächster Schritt: Rückruf am 23.12.', 'Und welche Rechnungen sind offen?', 'Danke, und was ist mit dem Angebot?'];

  it('es kommen nur Werkzeuge dazu — oder die Liste beginnt an der Grenze einmal neu, nie anders gemischt', () => {
    let vorher: string[] = [];
    let neuanfaenge = 0;
    for (let i = 1; i <= fragen.length; i++) {
      const jetzt = gespraech(fragen.slice(0, i)).namen;
      const verloren = vorher.filter(n => !jetzt.includes(n));
      if (verloren.length) neuanfaenge++;
      vorher = jetzt;
    }
    expect(neuanfaenge).toBeLessThanOrEqual(1);
  });

  it('eine Folgefrage ohne neuen Bereich ändert die Liste nicht (gleiche Bytes → Cache trägt)', () => {
    const a = gespraech(fragen.slice(0, 2));
    const b = gespraech([...fragen.slice(0, 2), 'Ok, und was noch zum Angebot?']);
    expect([...b.namen].sort()).toEqual([...a.namen].sort());
    expect(b.bereiche).toEqual(a.bereiche);
  });

  it('die Wahl dieses Zugs fehlt nie, auch wenn die Grenze greift', () => {
    const w = waehle(alle);
    const jetzt = w('Welche Rechnungen sind offen?');
    const viele = MANNI_BEREICHE.map(b => `Frage zu ${b.id}: ${b.werkzeuge[0]}`);
    const r = wahlImGespraech(jetzt, [...viele, ...fragen], w, { fest: MANNI_BUEHNE });
    for (const n of jetzt.namen) expect(r.namen).toContain(n);
    expect(r.namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(GESPRAECH_GRENZE);
  });

  it('die Wahl EINES Zugs bleibt bei 20', () => {
    for (const f of fragen) expect(waehle(alle)(f).namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
  });

  it('nichts kommt herein, was die Person gerade nicht haben darf', () => {
    const ohne = new Set([...alle].filter(n => n !== 'crm_vorschlag' && n !== 'pipeline'));
    const r = gespraech(fragen, ohne);
    expect(r.namen).not.toContain('crm_vorschlag');
    expect(r.namen).not.toContain('pipeline');
  });

  it('im Modus Privat kommt kein Vertriebs-Werkzeug aus einer früheren Frage herein', () => {
    const w = (text: string, frueher: readonly string[] = []) => manniWerkzeugWahl({ text, frueher, verfuegbar: alle, modus: 'privat' });
    const r = wahlImGespraech(w('Was steht heute an?'), ['Wie steht die Pipeline im Vertrieb?', 'Mach ein Angebot.'], w, { fest: MANNI_BUEHNE });
    for (const n of ['pipeline', 'crm_vorschlag', 'sales_lage', 'angebote_lage']) expect(r.namen, n).not.toContain(n);
  });

  it('die Route nutzt die Gesprächs-Wahl und rechnet frühere Fragen mit den Rechten von jetzt', () => {
    const route = readFileSync('app/api/kimmi/route.ts', 'utf8');
    expect(route).toContain('wahlImGespraech(wahlZug');
    expect(route).toContain('manniWerkzeugWahl({ text: frage, frueher: davor, ...wahlBasis, bezug: null })');
  });
});

describe('Vertrieb führen (22.12.): vorbereiten ≠ starten, Plätze im Modus Business', () => {
  const w = (text: string, modus: 'business' | 'privat' | null = 'business', mehr: Record<string, unknown> = {}) => manniWerkzeugWahl({ text, verfuegbar: alle, modus, ...mehr });

  it('„Bereite die Power Hour / Telefonate / Anrufe vor“ → sales_lage vor ablauf_starten', () => {
    for (const satz of ['Bereite die Power Hour vor', 'Bereite mir die Telefonate für heute vor', 'Bereite die Anrufe vor', 'Power Hour vorbereiten', 'Vorbereitung der Power Hour bitte']) {
      const { namen } = w(satz);
      expect(namen, satz).toContain('sales_lage');
      const i = namen.indexOf('ablauf_starten');
      if (i >= 0) expect(namen.indexOf('sales_lage'), satz).toBeLessThan(i);
    }
    // Starten bleibt starten: ablauf_starten ist dabei und steht nicht am Ende des Ablauf-Bereichs.
    const s = w('Starte die Power Hour').namen;
    expect(s).toContain('ablauf_starten');
    expect(s.indexOf('ablauf_starten')).toBeLessThan(s.indexOf('einwand_antwort'));
  });

  it('Business + Vertrieb: Aufgaben-Lage und freie Zeit weichen, Qualifizierung/Einwand/Kunde setzen haben Platz — Grenze bleibt', () => {
    const { namen } = w('Wie sieht es im Vertrieb mit dem Kontakt aus?');
    for (const n of ['qualifizierung_lage', 'einwand_antwort']) expect(namen, n).toContain(n);
    // Genannt („ist jetzt Kunde“) kommt setze_kunde sicher mit.
    expect(w('Der Kontakt ist jetzt Kunde, trag das ein').namen).toContain('setze_kunde');
    expect(namen).not.toContain('meine_aufgaben');
    expect(namen).not.toContain('freie_zeit');
    expect(namen.filter(n => !(MANNI_BUEHNE as readonly string[]).includes(n)).length).toBeLessThanOrEqual(MANNI_GRENZE);
    // Ein Einwand im Vertrieb: einwand_antwort ist dabei.
    expect(w('Der Kunde hat gesagt, das ist zu teuer').namen).toContain('einwand_antwort');
    // Kern ohne Vertrieb bzw. außerhalb des Modus Business: unverändert.
    expect(w('Was steht heute im Kalender?').namen).toEqual(expect.arrayContaining(['meine_aufgaben', 'freie_zeit']));
    expect(w('Wie sieht es im Vertrieb mit dem Kontakt aus?', null).namen).toEqual(expect.arrayContaining(['meine_aufgaben', 'freie_zeit']));
    // Vertrieb nur weit hinten in einem Satz über vieles: der Kern bleibt.
    expect(w('Gesellschaft Rechnung Kampagne Event Termin Lead').namen).toEqual(expect.arrayContaining(['meine_aufgaben', 'freie_zeit']));
    // Bleibt nach dem Vertrieb Platz (wenige verfügbar), kommen die gewichenen wieder dazu.
    const wenig = new Set(['an_head', 'head_fragen', 'meine_aufgaben', 'freie_zeit', 'crm_lage', 'sales_lage']);
    expect(manniWerkzeugWahl({ text: 'Wie läuft der Vertrieb?', verfuegbar: wenig, modus: 'business' }).namen).toEqual(['an_head', 'head_fragen', 'crm_lage', 'sales_lage', 'meine_aufgaben', 'freie_zeit']);
  });
});
