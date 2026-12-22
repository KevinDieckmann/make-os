// Klarheit 22.12. (Inhaber: „Ich will nicht immer viel sehen, sondern das Wichtigste — mit Klarheit, nicht mit Masse.“)
// Wächter für die sechs Punkte: Dock deckt nichts zu · Score eingeklappt · Pipeline Board zuerst · Mandate ohne Doppeltes ·
// Rot nur bei Dringlichkeit · Marketing-Start als Zeile — dazu das deutsche Kurzdatum im Vertriebskopf.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { mandateKopf } from '@/lib/crm/mandate-kopf';
import { ablaufSatz, datumeKurz } from '@/lib/crm/vertrieb-kopf';
import { erklaerungFuer } from '@/lib/erklaerungen';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

describe('1 · Manni-Dock deckt keinen Inhalt zu', () => {
  const css = lies('app/globals.css');
  const dock = lies('components/os/manni/ManniDock.tsx');
  it('zugeklappt eine Zeile: Formular trägt data-zu, CSS klappt Feld und Symbole weg', () => {
    expect(dock).toMatch(/data-zu=\{eingabeZu \? 'an' : undefined\}/);
    expect(css).toContain(".manni-eingabe[data-zu='an'] > textarea { height: 40px");
    expect(css).toContain(".manni-eingabe[data-zu='an'] > .manni-eingabe-knoepfe { display: none");
  });
  it('die Seite bekommt unten Platz in Dock-Höhe', () => {
    expect(css).toMatch(/html\[data-vision-ansicht='klar'\] \{ --klar-dock: \d+px; \}/);
    expect(css).toContain(".os-shell > main { padding-bottom: var(--klar-dock); box-sizing: border-box; }");
  });
  it('am Handy kein eigener Streifen für den Ring — vor dem Abschnitt „Vision Control · Handy, klar“', () => {
    const ring = css.indexOf('html:root { --os-ablage: 0px');
    const handy = css.indexOf('Vision Control · Handy, klar (22.12.');
    expect(ring).toBeGreaterThan(0);
    expect(handy).toBeGreaterThan(ring);
  });
});

describe('2 · Heute: Score eingeklappt, Einrichtung als Zeile', () => {
  const score = lies('components/os/scores/BereichScores.tsx');
  it('die Säulen liegen in einer Klappbar (zu), Kennung heute-score-saeulen', () => {
    expect(score).toContain("klappId = 'heute-score-saeulen'");
    expect(score).toMatch(/<Klappbar id=\{klappId\}[\s\S]{0,300}?erklaerung="heute\.score-saeulen"/);
    expect(score).toMatch(/useState\(false\)/);
  });
  it('Einrichtung „x von y“ ist eine schmale Hinweis-Zeile mit „Als Nächstes ›“', () => {
    const w = lies('components/os/flaeche/widgets.tsx');
    const i = w.indexOf('className="einrichtung-zeile"');
    expect(i).toBeGreaterThan(0);
    const stueck = w.slice(i, i + 1200);
    expect(stueck).toContain('<Hinweis art="info"');
    expect(stueck).toContain('Als Nächstes');
  });
});

describe('3 · Pipeline: Board zuerst', () => {
  const p = lies('components/os/crm/Pipeline.tsx');
  it('Prognose eingeklappt unter dem Board, Head darunter', () => {
    const prognose = p.indexOf('<Klappbar id="deals-prognose"');
    expect(prognose).toBeGreaterThan(0);
    expect(p).not.toContain('prognoseKarte(true)');
    const board = p.lastIndexOf('<WerFilter', prognose);
    expect(board).toBeGreaterThan(0);
    const head = p.indexOf('<HeadPanel', prognose);
    expect(head).toBeGreaterThan(prognose);
  });
  it('ISO-Tage im Vertriebskopf stehen deutsch kurz', () => {
    expect(datumeKurz('nächster Schritt 2026-12-20')).toBe('nächster Schritt 20.12.');
    expect(ablaufSatz({ ablaufId: 'a', art: 'pipeline-review', titel: 'Pipeline-Review', schritt: 'Deal 1', zusatz: 'fällig 2026-12-20', zustand: 'offen' as never, nummer: 1, gesamt: 3 }))
      .toBe('Pipeline-Review · Schritt 1 von 3 · Deal 1 (fällig 20.12.)');
  });
});

describe('4 · Mandate: Doppeltes weg, nächster Schritt oben', () => {
  it('Kacheln mit 0 entfallen', () => {
    const k = mandateKopf([{ id: 'm1', kunde: 'A', status: 'aktiv', honorar: { betrag: 1000, basis: 'monat' } }], 0, '2026-12-19');
    expect(k.neben.map(n => n.id)).toEqual([]);
  });
  it('„Neue Kunden — Fall starten“ ist die Aktion im Antwort-Kopf, der Überblick eingeklappt', () => {
    expect(lies('components/os/mandate/ProdukteMandate.tsx')).toMatch(/aktion=\{<NeueKundenAktion /);
    expect(lies('components/os/crm/Kunden.tsx')).toMatch(/<Klappbar id="mandate-ueberblick"[\s\S]{0,300}?erklaerung="mandate\.ueberblick"/);
  });
});

describe('5 · Rot nur bei Dringlichkeit', () => {
  it('Score-Farben kennen kein Rot', () => {
    const schlank = lies('components/os/schlank.tsx');
    const zeile = schlank.split('\n').find(z => z.includes('export const scoreZoneFarbe')) ?? '';
    expect(zeile).not.toBe('');
    expect(zeile).not.toContain('kritisch');
    const teile = lies('components/os/business/teile.tsx').split('\n').find(z => z.includes('export const scoreFarbe')) ?? '';
    expect(teile).not.toBe('');
    expect(teile).not.toContain('kritisch');
  });
  it('Score-Ansichten nehmen scoreZoneFarbe, ein fallender Trend ist leise', () => {
    const score = lies('components/os/scores/BereichScores.tsx');
    expect(score).toContain('scoreZoneFarbe');
    expect(score).not.toMatch(/\bzoneFarbe\(/);
    expect(score).not.toContain('LEUCHT.kritisch');
  });
});

describe('6 · Marketing-Start als Zeile', () => {
  const s = lies('components/os/crm/marketing/Start.tsx');
  it('zugeklappt eine Hinweis-Zeile „Marketing aufsetzen · Schritt n von 3“', () => {
    expect(s).toMatch(/useState\(false\)/);
    expect(s).toContain('<Hinweis art="info"');
    expect(s).toMatch(/Marketing aufsetzen<\/span> · Schritt \{schritt\} von \{SCHRITTE\.length\}/);
  });
  it('die Lage zählt nur, was über null ist', () => {
    expect(s).toContain('liste.filter(e => Number(e.wert) > 0)');
  });
});

describe('Erklärungen der neuen Überschriften', () => {
  it.each(['heute.score-saeulen', 'pipeline.prognose', 'mandate.ueberblick', 'marketing.aufsetzen'])('%s hat Text und Beispiel', k => {
    const t = erklaerungFuer(k);
    expect(t?.was.length).toBeGreaterThan(40);
    expect(t?.beispiel.length).toBeGreaterThan(40);
  });
});
