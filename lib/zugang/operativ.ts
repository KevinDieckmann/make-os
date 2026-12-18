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

/** Dieselbe Regel für eine Person (Speichername) — für Leser außerhalb einer Route (Manni-Werkzeuge, Kalender-Fristen, Heute). */
export async function firmenFinanzenGesperrtFuer(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  return firmenFinanzenAus(await kontoSicht(person));
}

/** 403 für operative Konten. */
export const nurOperativ = () => NextResponse.json({ ok: false, fehler: NUR_OPERATIV, error: NUR_OPERATIV, operativ: true }, { status: 403 });

// ─── Inhalte: Social, Redaktion, Positionierung, Newsletter-Texte (13.11., Kevin) ───────────────────────────────────────────────
// „Das Team hat mit Inhalten nichts zu tun“ — nur volle Mitglieder (Kevin, Malin) arbeiten daran; es gibt bewusst KEINE Team-Freigabe dafür.
// Die Middleware sperrt operative Konten schon über die Whitelist (lib/zugang/freigabe.ts); dieses Tor ist die zweite Schicht in jeder
// Methode der Routen aus `INHALTE_ROUTEN` (lib/zugang/routen-register.ts, Wächter tests/team-inhalte.test.ts):
//
//   if (await inhalteGesperrt(req)) return nurOhneInhalte();
//
// Partner „nur Business“ (nicht operativ) bleiben, wie sie sind. Systemlauf ohne Person: nicht gesperrt (Takt, Veröffentlicher).

export const NUR_OHNE_INHALTE = 'Inhalte (Social, Redaktion, Positionierung, Newsletter) gehören nicht zum Team-Konto. Nichts gelesen, nichts gespeichert.';

/** Ist die anfragende Person ein operatives Konto (→ Inhalte gesperrt)? */
export async function inhalteGesperrt(req: Request): Promise<boolean> {
  return inhalteGesperrtFuer(personStreng(req));
}

/** Dieselbe Regel für eine Person (Speichername). */
export async function inhalteGesperrtFuer(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  return !!(await kontoSicht(person))?.operativ;
}

/** 403 für operative Konten auf Inhalts-Routen. */
export const nurOhneInhalte = () => NextResponse.json({ ok: false, fehler: NUR_OHNE_INHALTE, error: NUR_OHNE_INHALTE, operativ: true }, { status: 403 });

// ─── Manni und KI: nie im Namen eines Team-Kontos (14.11., Prüfung vor dem Upload) ─────────────────────────────────────────────────
// Kevin: „Nichts darf schief gehen — auch Manni.“ Die Middleware sperrt Manni für die SITZUNG eines operativen Kontos (Whitelist), aber Manni läuft
// auch über den Dienstweg MIT Person: Telegram und Manni auf WhatsApp (`/api/kimmi` mit `x-make-person`), Takt-Läufe je Person (Markttraktion-
// Nachricht), Agenten-Threads, Manni-Aufträge, die Freigabe aus dem Stapel. Eine Kopplung von früher (bevor das Konto operativ wurde) hätte dort
// Manni mit allen Werkzeugen im Namen des Team-Kontos geöffnet — an der Freigabe vorbei. Regel (fail-closed): ein operatives Konto bekommt
// KEINE Manni und KEINE KI — weder Gespräch noch Werkzeug noch Modellaufruf. Durchgesetzt an den EINEN Stellen: `/api/kimmi` (Gespräch),
// `fuehreAus` (jedes Werkzeug), `kiTor` (jeder Modellaufruf, Grund `team-konto`) und der Markttraktion-Takt (`ohneTeamKonten`).
// Kann die Konto-Sicht nicht gelesen werden, gilt die Person als gesperrt. Systemlauf ohne Person: nicht betroffen.

export const NUR_OHNE_MANNI = 'Manni und KI sind für dein Konto nicht freigegeben. Nichts gelesen, nichts gespeichert.';

/** Darf Manni/KI für diese Person arbeiten? Nein für operative Konten; Lesefehler → nein (fail-closed). Ohne Person: kein Team-Konto. */
export async function manniGesperrtFuer(person: string | null | undefined): Promise<boolean> {
  if (!person) return false;
  try { return !!(await kontoSicht(person))?.operativ; } catch { return true; }
}

/** Die Personen ohne Team-Konten (Takt-Läufe je Person, die Inhalte über alle Gesellschaften bauen). */
export async function ohneTeamKonten(personen: readonly string[]): Promise<string[]> {
  const aus: string[] = [];
  for (const p of personen) if (!(await manniGesperrtFuer(p))) aus.push(p);
  return aus;
}

/** 403 für operative Konten an Manni (Gespräch, Kanäle). `reply` für Telegram/WhatsApp, die nur diesen Satz weitergeben. */
export const nurOhneManni = () => NextResponse.json({ ok: false, reply: NUR_OHNE_MANNI, fehler: NUR_OHNE_MANNI, error: NUR_OHNE_MANNI, operativ: true }, { status: 403 });
