// 23.12. (Bewertung „Darstellung 6/10“): was Manni zeigt, kommt immer an — Bild bleibt stehen, steht auch im Gesprächsmodus da, die Auswahl ist fest.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RUHE_MS, klarBild, type KlarEingang } from '@/components/os/manni/klar-zustand';
import { BILD_HINWEIS, KARTE_HINWEIS, BILD_RANG, bildDerAntwort, vergleichBild, zielBild, antwortBildAus } from '@/lib/manni/antwort-bild';

const lies = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const T0 = 1_000_000;
const ruhe = (x: Partial<KlarEingang> = {}): KlarEingang => ({
  ansicht: 'klar', rechner: true, jetzt: T0 + RUHE_MS + 5_000, letzteRegung: T0,
  tippt: false, hoert: false, antwortet: false, offeneKarte: false, gespraechFrisch: true, tafel: null, ablauf: false, ablaufOffen: false, kritisch: 0, ...x,
});
const plan = antwortBildAus({ art: 'plan', teile: [{ teil: 'zeit', ampel: 'rot', grund: 'zeit_ueber', wert: 3 }, { teil: 'geld', ampel: 'gruen', grund: 'geld_tiefpunkt', wert: 37826 }, { teil: 'todos', ampel: 'gelb', grund: 'todos_offen', wert: 4 }] });

describe('Bild bleibt auf dem klaren Bildschirm stehen', () => {
  it('ohne Bild: nach der Ruhe blendet die Blase aus (wie bisher)', () => {
    expect(klarBild(ruhe()).blase).toBe(false);
  });
  it('mit Bild: die Blase bleibt nach der Ruhe stehen', () => {
    const b = klarBild(ruhe({ bild: true }));
    expect(b.blase).toBe(true);
    expect(b.ruht).toBe(false);
  });
  it('nie ein altes Gespräch: ohne frischen Wechsel in dieser Sitzung kein Bild', () => {
    expect(klarBild(ruhe({ bild: true, gespraechFrisch: false })).blase).toBe(false);
  });
  it('Gespräch-Blatt offen: keine zweite Blase daneben', () => {
    expect(klarBild(ruhe({ bild: true, tafel: 'gespraech', jetzt: T0 + 1 })).blase).toBe(false);
  });
  it('Gesprächsmodus: das Bild steht unter dem Untertitel, nicht in der Blase', () => {
    expect(klarBild(ruhe({ bild: true, gespraechsModus: true })).blase).toBe(false);
    const dock = lies('components/os/manni/ManniDock.tsx');
    expect(dock).toMatch(/klar-untertitel-bild[\s\S]{0,120}AntwortBildKarte bild=\{letztesBild\}/);
    expect(dock).toMatch(/bild: !!letztesBild/);
  });
});

describe('Bildauswahl fest statt Zufall', () => {
  it('Plan schlägt Einzelteile, unabhängig von der Reihenfolge', () => {
    const v = vergleichBild('traktion-index', 'vor-30', 40, 52)!;
    const z = zielBild({ name: 'Q4 2026', gewonnen: 1000, gewichtet: 500, bestCase: 3000, ziel: 2000, urteil: 'luecke' })!;
    expect(plan).not.toBeNull();
    expect(bildDerAntwort([plan, v, z])).toEqual(plan);
    expect(bildDerAntwort([z, v, plan])).toEqual(plan);
    expect(bildDerAntwort([v, z])).toEqual(z);
    expect(bildDerAntwort([z, v])).toEqual(z);
  });
  it('jede Bildart hat einen Rang, keine zwei gleich', () => {
    const r = Object.values(BILD_RANG);
    expect(new Set(r).size).toBe(r.length);
  });
});

describe('Das Modell weiß vom Bild', () => {
  it('Werkzeug-Ergebnis mit Bild trägt den Hinweis — nie in Telegram', () => {
    const route = lies('app/api/kimmi/route.ts');
    expect(route).toMatch(/bildDa && !telegramKanal \? hw\.BILD_HINWEIS : ''/);
    // Nach einem Vorschlag im Stapel: das Modell sagt „liegt als Karte bereit“, nicht „ich lege an“ (Prüfrunde 23.12.).
    expect(route).toMatch(/lauf\.gestapelt \? hw\.KARTE_HINWEIS : ''/);
    expect(KARTE_HINWEIS).toMatch(/liegt als Karte bereit/);
    expect(BILD_HINWEIS).toMatch(/Bild/);
    expect(BILD_HINWEIS).not.toMatch(/\d/);
  });
});
