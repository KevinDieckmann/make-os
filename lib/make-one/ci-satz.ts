// ─── Token-Satz eines Erscheinungsbilds (19.12.2026) ────────────────────────────────────────────────────────────────────────────────
// EINE Form für jedes Erscheinungsbild neben der Vorgabe: dieselben ROLLEN wie FARBE/LEUCHT/ECKE in design.ts, dazu die Flächen, der
// Hauptknopf, Vision Control im Modus Business und — für helle Erscheinungsbilder — die Tinte der Halbtöne. design.ts liest NUR hierüber;
// eine Ansicht liest nie einen Satz direkt. Die private Instanz („Zuhause“) hat ihr eigenes Erscheinungsbild und bekommt nie einen Satz.
// Rein, client- und serversicher (keine Importe aus design.ts — sonst Kreis).

import { istZuhause } from './zuhause';
import { ciName, type CiName } from './ci';
import { AURORA } from './aurora';
import { GRAPHIT } from './graphit';
import { PAPIER } from './papier';

export interface CiVision { akzent: string; licht: readonly [string, string, string, string, string]; glas: string; buehne: string; himmel: string; strom: string }

export interface CiSatz {
  /** Heller Grund (Tinte auf Papier)? Dann sind Halbtöne Tinte mit Alpha, Glas ist aus, Zustandsfarben tief statt leuchtend. */
  hell: boolean;
  /** Die Farbe der Halbtöne als „r,g,b“ — Linien und Hauchflächen über `hauch()` und die CSS-Variable `--ci-hauch-rgb`. */
  hauchRgb: string;
  /** Schrift der Überschriften (optional; sonst die Display-Schrift der Vorgabe). */
  titelSchrift?: string;
  farbe: { grund: string; flaeche: string; flaecheHoch: string; linie: string; linieWeich: string; ink: string; inkDim: string; inkLeise: string; aktiv: string; aktivSanft: string; lavendel: string; gut: string; achtung: string; kritisch: string };
  leucht: { gut: string; achtung: string; kritisch: string; schlaf: string; puls: string; geld: string; business: string; planung: string; beziehung: string; agenten: string };
  ecke: { eingabe: number; knopf: number; flach: number; karte: number };
  flaeche: { gehoben: { background: string; boxShadow: string }; eingabe: string; flach: string; glas: string; lichtGlas: string; lichtKarte: string; fokusGrund: string };
  /** Gelten die Glas-Bausteine des Vision-Stils? (aus = flache Karten aus `flaeche`). */
  glasAn: boolean;
  /** Werkzeug-Stil (Graphit, 24.12.): Symbole frei ohne getönte Kachel, die aktive Zeile eine ruhige Fläche statt Ring mit Schein. */
  werkzeug?: boolean;
  /** Farben der Bereiche Privat/Business, wenn sie vom Satz abweichen (Graphit: Business im ruhigen Blau statt Lila). */
  spaceFarbe?: { privat: string; business: string };
  fokusLicht: string;
  fadenToene: { finanzen: string; belegt: string };
  /** Der Hauptknopf zu einer Farbe. */
  knopf: (f: string) => { background: string; border: string; color: string; boxShadow?: string };
  visionBusiness: CiVision;
  /** Vision Control im Modus Privat — nur nötig, wenn der warme Ton der Vorgabe auf diesem Grund nicht trägt (helle Erscheinungsbilder). */
  visionPrivat?: CiVision;
  /** Lesefläche über der Erde (Morgen-Briefing). */
  lese: { oben: string; unten: string };
}

const SAETZE: Record<Exclude<CiName, 'klar'>, CiSatz> = { aurora: AURORA, graphit: GRAPHIT, papier: PAPIER };

/** Der Satz zu einem Namen (rein) — `klar` hat keinen: dort gelten die Werte der Vorgabe in design.ts. */
export function ciSatzZu(name: CiName): CiSatz | null { return name === 'klar' ? null : SAETZE[name]; }

/** Der Satz DIESER Instanz — null bei der Vorgabe und immer in der privaten Instanz. */
export function ciSatz(): CiSatz | null { return istZuhause() ? null : ciSatzZu(ciName()); }

/** Ist diese Instanz hell (Zuhause oder ein helles Erscheinungsbild)? */
export function istHell(): boolean { return istZuhause() || !!ciSatz()?.hell; }
