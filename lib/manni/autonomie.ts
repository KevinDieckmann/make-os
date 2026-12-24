// Autonomie-Stufen je Bereich und Person (24.12., MANNI_AUTONOMIE_PLAN.md › Phase A, Schritt 1).
// Rein, ohne Speicher: entscheidet nur, OB eine Karte aus dem eigenen Gespräch von selbst erledigt werden darf.
//
// Grundregel (bleibt): Nichts geht ohne Freigabe an Dritte. Autonomie gilt NUR für interne, kleine Handgriffe,
// die die Person selbst für einen Bereich eingeschaltet hat — und nie, wenn das Gespräch Text Dritter gelesen hat
// (Rule of Two), nie für Geld, nach außen, Löschen, Gesundheit, Familie, Finanzen, Kalender, CRM.

export type AutonomieStufe = 'vorschlag' | 'selbst';
export type AutonomieSpace = 'business' | 'privat';

/** Bereiche, die man auf „selbst“ stellen kann — je Bereich die Werkzeuge, die dann ohne Karte laufen. */
export const AUTONOMIE_BEREICHE = {
  aufgaben: {
    name: 'Aufgaben anlegen',
    werkzeuge: ['create_task'],
    erklaerung: 'Eigene Aufgaben, die du Manni im Gespräch nennst, legt er direkt an. Für eine andere Person bleibt es immer eine Karte. Beispiel: „Leg mir die Aufgabe Belege sortieren für Freitag an“ steht sofort in deinem Board.',
  },
  notizen: {
    name: 'Notizen im Brain',
    werkzeuge: ['notiz_anlegen', 'notiz_ergaenzen'],
    erklaerung: 'Notizen, die du Manni diktierst, legt er direkt im Brain ab statt als Karte. Beispiel: „Notiere: Idee für das Event im März“ steht sofort als Notiz.',
  },
} as const;

export type AutonomieBereich = keyof typeof AUTONOMIE_BEREICHE;
export const AUTONOMIE_BEREICH_IDS = Object.keys(AUTONOMIE_BEREICHE) as AutonomieBereich[];

/** Gruppen, die NIE von selbst laufen — gleich welche Stufe gespeichert ist. */
export const NIE_SELBST_GRUPPEN = new Set(['gesundheit', 'familie', 'finanzen', 'finanzen-privat', 'haushalt', 'kalender', 'kontakte', 'markttraktion', 'crm']);
/** Werkzeuge, die NIE von selbst laufen (Merksätze prägen künftige Antworten — immer Karte). */
export const NIE_SELBST_WERKZEUGE = new Set(['fakt_merken', 'lernsatz_merken', 'claude_auftrag']);

/** Gespeicherte Einstellung einer Person: Schlüssel `<space>:<bereich>`. Fehlt ein Schlüssel → „vorschlag“. */
export interface AutonomieEinstellung {
  stufen: Partial<Record<string, AutonomieStufe>>;
  stand?: string;
}

export function stufenSchluessel(space: AutonomieSpace, bereich: AutonomieBereich): string {
  return `${space}:${bereich}`;
}

export function stufeVon(e: AutonomieEinstellung | null | undefined, space: AutonomieSpace, bereich: AutonomieBereich): AutonomieStufe {
  return e?.stufen?.[stufenSchluessel(space, bereich)] === 'selbst' ? 'selbst' : 'vorschlag';
}

export function bereichFuerWerkzeug(werkzeug: string): AutonomieBereich | null {
  for (const id of AUTONOMIE_BEREICH_IDS) {
    if ((AUTONOMIE_BEREICHE[id].werkzeuge as readonly string[]).includes(werkzeug)) return id;
  }
  return null;
}

/** Was eine Karte für die Entscheidung tragen muss (Teilmenge von `Vorschlag`). */
export interface KarteFuerAutonomie {
  werkzeug: string;
  gruppe: string;
  status: string;
  person?: string;
  quelle?: string;
  bezug?: unknown;
  bereich?: string;
  rechte?: string;
  fremdGelesen?: boolean;
}

/**
 * Darf Manni diese Karte selbst erledigen? Nur wenn ALLES stimmt — sonst bleibt sie eine Karte.
 * `person` = die Person, für die das Gespräch läuft (aus der Sitzung, nie vom Modell).
 */
export function darfSelbst(v: KarteFuerAutonomie, e: AutonomieEinstellung | null | undefined, person: string): boolean {
  if (v.status !== 'offen') return false;
  if (v.quelle !== 'gespraech') return false;
  if (!person || v.person !== person) return false;
  if (v.fremdGelesen) return false;
  if (v.bezug) return false;
  if (v.rechte !== 'intern') return false;
  if (NIE_SELBST_WERKZEUGE.has(v.werkzeug) || NIE_SELBST_GRUPPEN.has(v.gruppe)) return false;
  if (v.bereich !== 'business' && v.bereich !== 'privat') return false;
  const bereich = bereichFuerWerkzeug(v.werkzeug);
  if (!bereich) return false;
  return stufeVon(e, v.bereich, bereich) === 'selbst';
}

/** Säubert eine Einstellung aus dem Browser: nur bekannte Schlüssel, nur die zwei Werte. */
export function stufenSaeubern(roh: unknown): Record<string, AutonomieStufe> | { fehler: string } {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return { fehler: 'stufen fehlt.' };
  const raus: Record<string, AutonomieStufe> = {};
  for (const [k, w] of Object.entries(roh as Record<string, unknown>)) {
    const [space, bereich] = k.split(':');
    if ((space !== 'business' && space !== 'privat') || !AUTONOMIE_BEREICH_IDS.includes(bereich as AutonomieBereich)) return { fehler: `Unbekannter Bereich: ${k.slice(0, 40)}` };
    if (w !== 'vorschlag' && w !== 'selbst') return { fehler: `Unbekannte Stufe für ${k}.` };
    raus[k] = w;
  }
  return raus;
}

/** Eintrag im Protokoll „Was Manni heute selbst gemacht hat“ — nur Kennungen, Werkzeug, eigener Titel der Karte. */
export interface SelbstEintrag {
  id: string;
  zeit: string;
  tag: string;
  vorschlagId: string;
  werkzeug: string;
  titel: string;
  space: AutonomieSpace;
  ok: boolean;
}

/** Grenze je Tag und Person — darüber bleibt alles Karte (kein stilles Abschneiden: der Rest wartet im Stapel). */
export const SELBST_JE_TAG = 30;

/**
 * Vertrauen messen (Schritt 3): Annahmequote je Bereich aus den eigenen entschiedenen Karten der letzten 30 Tage.
 * Vorschlag zum Hochstufen erst ab `MIN_ENTSCHEIDUNGEN` und ≥ 90 % angenommen — nur ein Hinweis, umgestellt wird per Klick.
 */
export const VERTRAUEN_MIN = 10;
export const VERTRAUEN_QUOTE = 0.9;

export interface VertrauenZeile { bereich: AutonomieBereich; space: AutonomieSpace; angenommen: number; abgelehnt: number; vorschlagen: boolean }

export function vertrauenRechnen(
  karten: { werkzeug: string; status: string; bereich?: string; entschiedenAm?: string; entschiedenVon?: string; fremdGelesen?: boolean }[],
  person: string, heute: string, e: AutonomieEinstellung | null | undefined,
): VertrauenZeile[] {
  const ab = new Date(`${heute}T00:00:00Z`).getTime() - 30 * 86_400_000;
  const zaehler = new Map<string, { a: number; n: number }>();
  for (const k of karten) {
    if (k.entschiedenVon !== person || !k.entschiedenAm || k.fremdGelesen) continue;
    if (new Date(k.entschiedenAm).getTime() < ab) continue;
    const bereich = bereichFuerWerkzeug(k.werkzeug);
    if (!bereich || (k.bereich !== 'business' && k.bereich !== 'privat')) continue;
    const key = stufenSchluessel(k.bereich, bereich);
    const z = zaehler.get(key) ?? { a: 0, n: 0 };
    if (k.status === 'freigegeben') z.a++; else if (k.status === 'abgelehnt') z.n++;
    zaehler.set(key, z);
  }
  const raus: VertrauenZeile[] = [];
  for (const space of ['business', 'privat'] as const) for (const bereich of AUTONOMIE_BEREICH_IDS) {
    const z = zaehler.get(stufenSchluessel(space, bereich)) ?? { a: 0, n: 0 };
    const summe = z.a + z.n;
    raus.push({ bereich, space, angenommen: z.a, abgelehnt: z.n, vorschlagen: stufeVon(e, space, bereich) === 'vorschlag' && summe >= VERTRAUEN_MIN && z.a / summe >= VERTRAUEN_QUOTE });
  }
  return raus;
}

/** Fester Satz an der Antwort, wenn Manni Karten selbst erledigt hat (nie vom Modell). */
export function selbstSatz(n: number): string {
  return n === 1
    ? 'Das habe ich gleich selbst erledigt (deine Autonomie-Stufe) — rückgängig unter „Heute selbst gemacht“.'
    : `${n} Dinge habe ich gleich selbst erledigt (deine Autonomie-Stufe) — rückgängig unter „Heute selbst gemacht“.`;
}
