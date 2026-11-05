// ─── Tor „operativ“: keine Firmenfinanzen, kein Management (05.11., Kevin) ─────────────────────────────────────────────────────
// Ein Konto „operativ“ (lib/zugang/konten.ts `operativ`, nur mit `finanzRecht: 'business'`) arbeitet im Business mit — Markttraktion,
// Produkte, Planung, Aufgaben —, sieht aber nie die Firmenfinanzen und nie das Management. Die Regel steht in lib/zugang/konto-sicht.ts
// (`firmenFinanzenAus`); hier nur das Tor für die Routen, in EINER Zeile am Anfang:
//
//   if (await firmenFinanzenGesperrt(req)) return nurOperativ();
//
// Welche Routen es tragen müssen, steht in `FIRMENFINANZ_ROUTEN` (lib/zugang/routen-register.ts) — der Wächter tests/team-operativ.test.ts
// prüft, dass jede dieser Routen das Tor in jeder Methode trägt. Die Klasse `finanz-business` ist schon über `planZugangFuer` zu.
// Systemlauf ohne Person: nicht gesperrt (die Läufe filtern selbst, wie bisher).

import { NextResponse } from 'next/server';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { kontoSicht } from './konto-sicht-server';
import { firmenFinanzenAus, NUR_OPERATIV } from './konto-sicht';

/** Ist die anfragende Person ein operatives Konto (→ Firmenfinanzen/Management gesperrt)? */
export async function firmenFinanzenGesperrt(req: Request): Promise<boolean> {
  return firmenFinanzenGesperrtFuer(personStreng(req));
}

/** Dieselbe Regel für eine Person (Speichername) — für Leser außerhalb einer Route (ZOE-Werkzeuge, Kalender-Fristen, Heute). */
export async function firmenFinanzenGesperrtFuer(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  return firmenFinanzenAus(await kontoSicht(person));
}

/** 403 für operative Konten. */
export const nurOperativ = () => NextResponse.json({ ok: false, fehler: NUR_OPERATIV, error: NUR_OPERATIV, operativ: true }, { status: 403 });
