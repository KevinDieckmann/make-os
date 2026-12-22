// Wächter: geführte Runden per Satz ohne Modell (19.12., lib/manni/befehle.ts) — nur ganze Startbefehle, nur Arten des Modus, nie Fragen/Verneinungen.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { BEFEHL_ARTEN, befehlErkennen } from '@/lib/manni/befehle';
import { ABLAUF_ARTEN } from '@/lib/ablauf/arten';

describe('Befehle ohne Modell', () => {
  it('erkennt ganze Startbefehle im Modus Business', () => {
    for (const [satz, art] of [
      ['Power Hour starten', 'power-hour'], ['Starte die Power Hour', 'power-hour'], ['power hour', 'power-hour'],
      ['Lass uns die Follow-up-Runde machen', 'followup-runde'], ['Pipeline-Review starten', 'pipeline-review'],
      ['Starte meinen Tag', 'tag-starten'], ['Tag starten', 'tag-starten'], ['Mahnlauf starten', 'forderungs-lauf'],
      ['Freigaben durchgehen', 'freigaben-durchgang'], ['Bitte den Monatsabschluss starten', 'monatsabschluss'],
    ] as const) expect(befehlErkennen(satz, 'business'), satz).toEqual({ art });
  });
  it('derselbe Name startet die Art des Modus — der Satz wählt nie den Bereich', () => {
    expect(befehlErkennen('Tag starten', 'privat')).toEqual({ art: 'tag-starten-privat' });
    expect(befehlErkennen('Freigaben durchgehen', 'privat')).toEqual({ art: 'freigaben-durchgang-privat' });
    expect(befehlErkennen('Power Hour starten', 'privat')).toBeNull();
    expect(befehlErkennen('Check-in', 'business')).toBeNull();
  });
  it('Fragen, Verneinungen, längere Sätze und andere Aufträge starten nichts', () => {
    for (const satz of ['Wie lief die Power Hour?', 'Ich will heute keine Power Hour', 'Power Hour nicht starten', 'Power Hour morgen',
      'Starte die Power Hour und schreib danach allen Kontakten eine Mail mit dem Angebot', 'Was war gestern in der Pipeline los', 'Öffne die Pipeline bitte jetzt mal kurz und zeig mir alles', '']) {
      expect(befehlErkennen(satz, 'business'), satz).toBeNull();
    }
    expect(befehlErkennen('Power Hour starten', null)).toBeNull();
  });
  it('„Pipeline“ und „Mahnungen“ allein starten nichts — nur mit Startverb (22.12.)', () => {
    for (const satz of ['Pipeline', 'pipeline', 'Die Pipeline', 'Mahnungen', 'Meine Mahnungen', 'Pipeline bitte', 'Mahnungen jetzt']) {
      expect(befehlErkennen(satz, 'business'), satz).toBeNull();
    }
    for (const [satz, art] of [
      ['Starte die Pipeline', 'pipeline-review'], ['Mach die Pipeline', 'pipeline-review'], ['Pipeline durchgehen', 'pipeline-review'],
      ['Pipeline starten', 'pipeline-review'], ['Lass uns die Pipeline machen', 'pipeline-review'], ['Pipeline-Review', 'pipeline-review'],
      ['Starte die Mahnungen', 'forderungs-lauf'], ['Mahnungen durchgehen', 'forderungs-lauf'], ['Mahnlauf', 'forderungs-lauf'],
    ] as const) expect(befehlErkennen(satz, 'business'), satz).toEqual({ art });
  });
  it('die fünf Vertriebs-Runden (22.12.) — Sammelworte nur mit Startverb, nie im Modus Privat', () => {
    for (const [satz, art] of [
      ['Termine nachbereiten', 'termine-nachbereiten'], ['Angebote durchgehen', 'angebote-runde'], ['Starte die Angebotsrunde', 'angebote-runde'],
      ['Empfehlungen anfragen', 'empfehlung-runde'], ['Wiedervorlagen durchgehen', 'wiedervorlage-runde'], ['LinkedIn-Runde starten', 'linkedin-runde'],
      ['Starte LinkedIn', 'linkedin-runde'], ['Offene Angebote durchgehen', 'angebote-runde'],
    ] as const) expect(befehlErkennen(satz, 'business'), satz).toEqual({ art });
    for (const satz of ['Angebote', 'Offene Angebote', 'Wiedervorlagen', 'LinkedIn', 'Welche Angebote sind offen?', 'Keine Angebote durchgehen']) expect(befehlErkennen(satz, 'business'), satz).toBeNull();
    for (const satz of ['Termine nachbereiten', 'Angebote durchgehen', 'Empfehlungen anfragen', 'Wiedervorlagen durchgehen', 'LinkedIn-Runde starten']) expect(befehlErkennen(satz, 'privat'), satz).toBeNull();
  });
  it('jede Art der Liste gibt es und sie gehört zu ihrem Bereich', () => {
    for (const bereich of ['business', 'privat'] as const) {
      for (const a of BEFEHL_ARTEN[bereich]) {
        const art = ABLAUF_ARTEN.find(x => x.art === a.art);
        expect(art, a.art).toBeTruthy();
        expect(art!.bereich, a.art).toBe(bereich);
      }
    }
  });
  it('die Chat-Route startet nur mit Bühne, im Modus des Servers, vor dem Modell', () => {
    const route = readFileSync(path.join(process.cwd(), 'app/api/kimmi/route.ts'), 'utf8');
    const i = route.indexOf('befehlErkennen(message');
    expect(i).toBeGreaterThan(0);
    const block = route.slice(route.lastIndexOf('if (buehne', i), i + 600);
    expect(block).toContain('buehnenModus');
    expect(block).toContain('werkzeugSicht');
    expect(i).toBeLessThan(route.indexOf('await liveContext('));
  });
  it('kann die Runde aus klarem Grund nicht starten (409/403), sagt Manni den Grund — ohne Modell, ohne Karte (20.12.)', () => {
    const route = readFileSync(path.join(process.cwd(), 'app/api/kimmi/route.ts'), 'utf8');
    const i = route.indexOf('befehlErkennen(message');
    const block = route.slice(i, i + 2200);
    expect(block).toMatch(/r\.status === 409 \|\| r\.status === 403\)\) return NextResponse\.json\(\{ ok: true, reply: r\.fehler/);
  });
});
