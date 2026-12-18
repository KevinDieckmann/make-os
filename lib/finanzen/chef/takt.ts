// ─── Head of Finance im Takt ────────────────────────────────────────────────
// Je echtem Haushalt ein Lauf mit Haushalt (benannt über ein Mitglied — so
// greift dieselbe strenge Prüfung wie bei jedem anderen Zugriff). Gibt es
// keinen Haushalt, läuft er nur für Business. Ohne Schlüssel oder
// ausgeschaltet: gar nicht — sonst stünde jede Minute ein Auftrag an, der
// scheitert. Der Test-Haushalt und Probeläufe bekommen nie einen Takt.

import { loadJson } from '@/lib/store/local-db';
import { hasAnthropicKey } from '@/lib/anthropic';
import { resolveAgent } from '@/lib/agent-config';
import { ladeKonten } from '@/lib/zugang/konten';
import type { Faellig } from '@/lib/manni/takt';
import { HAUSHALT_OK } from '../haushalt/zugriff';
import { istEchterHaushalt } from '../haushalt/aufgaben';
import { heuteBerlin } from '../haushalt/monat';
import { faelligerModus } from './plan';
import { fristenAusSteuern } from './lauf';
import { leererStand, standName, type ChefStand } from './stand';
import { wandzeit, wochentag as isoWochentag } from '@/lib/zeit/kalender-kern';

/**
 * Wochentag (wie getDay(): 0 = Sonntag) und Stunde in Berliner Wandzeit (09.10., Takt robust) — über den Kalender-Kern, nie die Zone
 * der Maschine. Rein, getestet (tests/takt-robust.test.ts, auch mit MAKE_OS_TEST_TZ=UTC).
 */
export function berlinerUhr(jetzt: Date): { wochentag: number; stunde: number } {
  const w = wandzeit(jetzt);
  return { wochentag: isoWochentag(w.slice(0, 10)) % 7, stunde: Number(w.slice(11, 13)) };
}

/** Haushalt → ein Mitglied (alphabetisch erstes Konto), nur echte Haushalte. */
export function haushalteAus(konten: { speicher: string; haushalt?: string }[]): Map<string, string> {
  const raus = new Map<string, string>();
  for (const k of konten.slice().sort((a, b) => a.speicher.localeCompare(b.speicher))) {
    if (k.haushalt && HAUSHALT_OK.test(k.haushalt) && istEchterHaushalt(k.haushalt) && !raus.has(k.haushalt)) raus.set(k.haushalt, k.speicher);
  }
  return raus;
}

export async function finanzchefFaellig(jetzt: Date): Promise<Faellig[]> {
  if (!hasAnthropicKey()) return [];
  if (!(await resolveAgent('finanzchef')).enabled) return [];
  const heute = heuteBerlin(jetzt);
  // Steuer-Fristen aus EINER Quelle (17.10., L2 S1): das Steuer-Modul (Finanzen › Steuern, je Gesellschaft) — wie Finanzbild und Vorschau.
  // Vorher die eigenen Steuer-Annahmen des Head of Finance (ein Profil für alle Gesellschaften). Business ohne Haushalt: ohne Privat.
  const fristenFuer = new Map<boolean, Promise<{ datum: string }[]>>();
  const termineFuer = (nurBusiness: boolean) => {
    if (!fristenFuer.has(nurBusiness)) fristenFuer.set(nurBusiness, fristenAusSteuern(heute, nurBusiness).catch(() => []));
    return fristenFuer.get(nurBusiness)!;
  };
  const haushalte = haushalteAus((await ladeKonten()).konten);
  const ziele: [string | null, string | null][] = haushalte.size ? Array.from(haushalte.entries()) : [[null, null]];
  const raus: Faellig[] = [];
  // Stellschraube (22.10.): Fenster des Monatsabschlusses — nicht lesbar = ab dem 3. Werktag bis zum 20. (wie vorher).
  const { stellschraubenWerte } = await import('@/lib/prozesse/stellschrauben-werte-server');
  const { abschlussFenster } = await import('@/lib/prozesse/stellschrauben-werte');
  const fenster = abschlussFenster(await stellschraubenWerte());
  // Business-frei (08.10., Lücke 7): in einer Business-freien Zeit des Haushalts ruht der Head of Finance — seine Modi holen von
  // selbst nach (Monatsabschluss bis zum 20., Wochenreview ab 8 Tagen, Tagescheck „heute noch nicht“).
  const { haushaltBusinessFreiJetzt, businessFreiJetzt } = await import('@/lib/arbeitsrahmen/server');
  if ((await haushaltBusinessFreiJetzt(jetzt).catch(() => ({ frei: false }))).frei) return [];
  for (const [haushalt, person] of ziele) {
    if (person && (await businessFreiJetzt(person, jetzt).catch(() => ({ frei: false }))).frei) continue;
    const stand = { ...leererStand(), ...((await loadJson<ChefStand>(standName(haushalt))) ?? {}) };
    // Berliner Wandzeit (09.10., Takt robust) — vorher getDay()/getHours() der Maschine.
    const { wochentag, stunde } = berlinerUhr(jetzt);
    const m = faelligerModus(stand, heute, wochentag, stunde, await termineFuer(!haushalt), jetzt, fenster);
    if (!m) continue;
    raus.push({
      id: `finanzchef-${haushalt ?? 'business'}`,
      grund: `Head of Finance: ${m.grund}`,
      auftrag: { art: 'agent', name: 'finanzchef', auftrag: `modus:${m.modus}${person ? ` person:${person}` : ''}`, anlass: `Takt: Head of Finance (${m.grund})` },
    });
  }
  return raus;
}
