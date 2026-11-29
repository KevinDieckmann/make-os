// ─── Familie — Stand je Eintrag der geteilten Listen (29.11., Go-live privat) ─────────────────────────────────────────────────
// Nur Server (Fingerabdruck über node:crypto). Regel aus CLAUDE.md „Geteilte Listen nur per Einzeländerung mit Stand“, Vorbild
// lib/familie/paar-schreiben.ts — für die allgemeinen Listen (`LISTEN`: Gespräche, Themen, Dates, Menschen, Karten …):
// - GET liefert je Eintrag `stand` = Fingerabdruck des Eintrags, WIE DIE PERSON IHN SIEHT (Reparaturen: nur eigene + geteilte Reflexionen —
//   eine ungeteilte Reflexion der anderen Person verändert so nie den eigenen Stand und verrät nichts).
// - Upsert/Teil/Löschen MIT Stand auf einen vorhandenen Eintrag: veraltet → `konflikte[]` (Route 409, nichts gespeichert).
// - Upsert OHNE Stand auf einen vorhandenen Eintrag = Teil-Merge NUR der mitgeschickten Felder (nie ganzer Ersatz).
// - Das Feld `stand` wird nie gespeichert (die Datenform bleibt, wie sie ist — Live-Daten-Regel: additiv, Altbestand bleibt lesbar).

import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { LISTEN, type Familie, type Liste } from './typen';

type Roh = Record<string, unknown>;

/** Der Eintrag, wie `person` ihn sieht (dieselbe Regel wie `familieFuerPerson` für die Reflexionen). Rein. */
export function eintragInSicht(liste: Liste | string, e: Roh, person: string): Roh {
  if (liste !== 'reparaturen' || !Array.isArray(e.reflexionen)) return e;
  return { ...e, reflexionen: (e.reflexionen as { person?: string; geteilt?: boolean }[]).filter(x => x?.person === person || !!x?.geteilt) };
}

/** Stand eines Eintrags für `person`. */
export const standFuer = (liste: Liste | string, e: Roh, person: string): string => fingerabdruck(eintragInSicht(liste, e, person));

/** Die (schon gefilterte) Sicht mit `stand` je Eintrag der allgemeinen Listen — so geht sie an den Browser. */
export function familieMitStand(s: Familie, person: string): Familie {
  const aus = { ...s } as Familie & Record<string, unknown>;
  for (const l of LISTEN) {
    const liste = s[l] as unknown as Roh[] | undefined;
    if (Array.isArray(liste)) (aus as Record<string, unknown>)[l] = liste.map(x => ({ ...x, stand: standFuer(l, x, person) }));
  }
  return aus;
}

/** `stand` (und andere reine Antwort-Felder) nie mitspeichern. */
export function ohneStand(e: Roh): Roh {
  const { stand: _s, ...rest } = e;
  return rest;
}
