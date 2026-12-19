// Vision Control › Ansichten per Satz (19.12.): Stadt-Blick, Briefing, Brain-Netz — erkannt im Code, vorsichtig.
import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { sichtBefehl, SICHT_BEFEHL_MAX } from '@/lib/manni/sicht-befehle';
import { STAEDTE } from '@/lib/welt/staedte';
import { AKTIONEN } from '@/lib/manni/aktionen';
import { manniWerkzeugWahl } from '@/lib/manni/werkzeug-wahl';

const lies = (p: string) => fs.readFileSync(path.join(process.cwd(), p), 'utf8');
const stadt = STAEDTE[0];

describe('Ansichten per Satz', () => {
  it('die Stadt und ihre Orte gehen per Satz auf', () => {
    expect(sichtBefehl(`Zeig mir ${stadt.name}`)).toMatchObject({ art: 'stadt', stadt: stadt.id });
    expect(sichtBefehl(`Was ist los in ${stadt.name}?`)).toMatchObject({ art: 'stadt', stadt: stadt.id });
    expect(sichtBefehl(`Starte den Rundgang durch ${stadt.name}`)).toMatchObject({ art: 'stadt', stadt: stadt.id, rundgang: true });
    const o = stadt.orte[0];
    expect(sichtBefehl(`Öffne den ${o.name}`)).toMatchObject({ art: 'stadt', stadt: stadt.id, ort: o.id });
    expect(sichtBefehl(`flieg zum ${o.name} bitte`)).toMatchObject({ art: 'stadt', ort: o.id });
  });
  it('jeder Ort der Stadt ist über seinen ganzen Namen erreichbar', () => {
    for (const o of stadt.orte) expect(sichtBefehl(`zeig mir ${o.name}`), o.name).toMatchObject({ art: 'stadt', ort: o.id });
  });
  it('Briefing und Brain', () => {
    for (const s of ['Briefing', 'Starte das Briefing', 'zeig mir das Morgen-Briefing', 'Was ist los in der Welt?']) expect(sichtBefehl(s), s).toEqual({ art: 'briefing' });
    for (const s of ['Öffne das Brain', 'zeig mir das Netz', 'öffne Brain als Netz']) expect(sichtBefehl(s), s).toEqual({ art: 'brain' });
  });
  it('vorsichtig: Fragen, lange Sätze und Unbekanntes gehen an Manni', () => {
    expect(sichtBefehl(`Wie viele Kunden haben wir in ${stadt.name}?`)).toBeNull();
    expect(sichtBefehl(`Zeig mir die Kontakte aus ${stadt.name}`)).toBeNull();
    expect(sichtBefehl('Zeig mir Entenhausen')).toBeNull();
    expect(sichtBefehl('Schreib mir ein Briefing für den Termin morgen')).toBeNull();
    expect(sichtBefehl(`zeig mir ${stadt.name} ${'x'.repeat(SICHT_BEFEHL_MAX)}`)).toBeNull();
    expect(sichtBefehl('öffne Kalender')).toBeNull();
  });
  it('das Dock prüft, dass die Stadt auf dieser Instanz Bilder hat, und nennt keine Orte fest', () => {
    const dock = lies('components/os/manni/ManniDock.tsx');
    expect(dock).toMatch(/staedte\.some\(st => st\.id === sicht\.stadt/);
    const rein = lies('lib/manni/sicht-befehle.ts');
    for (const o of stadt.orte) expect(rein).not.toContain(o.name);
  });
});

describe('Ziele und Meilensteine tragen den Bereich des Modus', () => {
  it('die Anfrage nimmt den Bereich aus dem Feld, das nur der Server setzt', () => {
    for (const id of ['ziel_anlegen', 'meilenstein_anlegen']) {
      const def = AKTIONEN.find(a => a.id === id)!;
      const privat = def.anfrage({ horizont: 'jahr', titel: 'T', space: 'privat' }, 'k-1') as { ops: { eintrag: { space: string } }[] };
      const business = def.anfrage({ horizont: 'jahr', titel: 'T' }, 'k-1') as { ops: { eintrag: { space: string } }[] };
      expect(privat.ops[0].eintrag.space, id).toBe('privat');
      expect(business.ops[0].eintrag.space, id).toBe('business');
    }
    expect(lies('lib/manni/aktion-werkzeug.ts')).toMatch(/p\.felder\.space = kontext\?\.sicht === 'privat' \? 'privat' : 'business'/);
  });
});

describe('Research wird auch beim Wort „Research“ angeboten', () => {
  it('der Bereich Agenten greift', () => {
    const verfuegbar = new Set(['run_agent', 'starte_auftraege', 'fach_agent']);
    const wahl = manniWerkzeugWahl({ text: 'Mach mir ein Research zu Wärmepumpen-Herstellern', verfuegbar });
    expect(wahl.bereiche).toContain('agenten');
  });
});

describe('Befehle ohne Modell laufen auch ohne KI-Zugang', () => {
  it('der Kurzweg „kein Zugang“ steht in der Chat-Route NACH „öffne …“ und den Startbefehlen', () => {
    const code = lies('app/api/kimmi/route.ts');
    const kurzweg = code.indexOf('if (ohneKiZugang) {');
    expect(kurzweg).toBeGreaterThan(code.indexOf('befehlErkennen(message'));
    expect(kurzweg).toBeGreaterThan(code.indexOf('oeffnenAufloesen(message'));
    expect(kurzweg).toBeLessThan(code.indexOf('const sichtTeile = lageFuerSicht('));
  });
});
