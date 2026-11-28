// ─── „Euer Start“ — geführter Paar-Einstieg der privaten Instanz (28.11.) ───────────────────────────────────────────────────────
// Ziel: ein neues Paar ist in zehn Minuten startklar. Fünf Schritte, der Fortschritt kommt so weit wie möglich aus VORHANDENEN Daten:
//   partner     — zwei Konten im Haushalt (eingeladen über den vorhandenen Weg /api/konto/einladen, zugeordnet unter Konto › Haushalt)
//   rituale     — 2–3 Rituale gewählt (Familie-Liste `rituale`, geschrieben über PATCH /api/familie); abgeleitet, sobald ein eigenes Ritual
//                 existiert oder ein Start-Ritual archiviert ist, sonst das Häkchen im eigenen Bestand (Auswahl = genau die Start-Rituale)
//   date        — Date-Rhythmus gesetzt (`einstellungen.paar.dateSlot`) oder die Funktion bewusst aus
//   funktionen  — die Paar-Funktionen einmal angesehen: `einstellungen.paar.aus` ist gesetzt (auch leer = „alle an“)
//   tagesfrage  — die eigene erste Antwort auf eine Tagesfrage (oder die Funktion ist aus)
// Häkchen, die sich nicht ableiten lassen, liegen im Bestand `paar-start--<haushalt>` — NUR Zeitpunkte, keine Personen, keine Inhalte.
// Rein (Server UND Browser), ohne Abhängigkeiten außer Typen und dem Katalog. Nichts Persönliches: Vorschläge sind allgemeine Rituale.

import type { Familie, Ritual } from './typen';
import type { ListenOp } from '@/lib/sync';
import { TAGES_RITUALE } from './katalog';

export const START_SCHRITTE = ['partner', 'rituale', 'date', 'funktionen', 'tagesfrage'] as const;
export type StartSchritt = typeof START_SCHRITTE[number];

/** Der kleine Bestand je Haushalt: nur Zeitpunkte (ISO). */
export interface StartHaken { rituale?: string; ausgeblendet?: string }
export const startName = (haushalt: string) => `paar-start--${haushalt}`;

/** Wie weit ist die zweite Person? Nur Zähler, nie Namen oder Adressen. */
export interface PartnerLage { mitglieder: number; eingeladen: number; wartend: number }

export interface StartSchrittStand { id: StartSchritt; fertig: boolean; hinweis?: string }
export interface StartStand { schritte: StartSchrittStand[]; erledigt: number; gesamt: number; fertig: boolean; ausgeblendet: boolean; zeigen: boolean }

/** Ritual-Vorschläge: die Start-Rituale des Bestands + ein paar allgemeine weitere (Kennungen fest, nie ändern). */
export const RITUAL_VORSCHLAEGE: Omit<Ritual, 'von' | 'am'>[] = [
  ...TAGES_RITUALE,
  { id: 'rit-start-wochenrueckblick', titel: 'Am Sonntag: kurzer Wochenrückblick zu zweit', ebene: 'paar', rhythmus: 'woechentlich' },
  { id: 'rit-start-spaziergang', titel: 'Ein gemeinsamer Spaziergang ohne Handy', ebene: 'paar', rhythmus: 'woechentlich' },
  { id: 'rit-start-dank', titel: 'Jeden Abend: einmal Danke sagen', ebene: 'paar', rhythmus: 'taeglich' },
  { id: 'rit-start-neues', titel: 'Einmal im Monat etwas Neues zusammen ausprobieren', ebene: 'paar', rhythmus: 'monatlich' },
];
export const RITUALE_MIN = 2, RITUALE_MAX = 3;
const START_IDS = new Set(TAGES_RITUALE.map(r => r.id));
const VORSCHLAG_IDS = new Set(RITUAL_VORSCHLAEGE.map(r => r.id));

/** Haken säubern (nur gültige Zeitpunkte bleiben). */
export function hakenSaeubern(roh: unknown): StartHaken {
  const r = roh && typeof roh === 'object' ? roh as Record<string, unknown> : {};
  const zeit = (v: unknown) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : undefined);
  const aus: StartHaken = {};
  const ri = zeit(r.rituale), au = zeit(r.ausgeblendet);
  if (ri) aus.rituale = ri;
  if (au) aus.ausgeblendet = au;
  return aus;
}

/** Sind die Rituale gewählt — aus den Daten abgeleitet oder per Häkchen? */
export function ritualeGewaehlt(rituale: readonly Ritual[], haken: StartHaken): boolean {
  if (haken.rituale) return true;
  return rituale.some(r => r.von !== 'system' && !r.archiviertAm) || rituale.some(r => START_IDS.has(r.id) && !!r.archiviertAm);
}

/**
 * Der Stand für eine Person — `f` ist der für sie GEFILTERTE Bestand (`familieFuerPerson`), nie roh. `art` = Instanz-Art: die Karte gibt es
 * nur in der privaten Instanz (`zeigen`), überall sonst ist sie aus.
 */
export function startStand(f: Familie, person: string, partner: PartnerLage, haken: StartHaken, art: string): StartStand {
  const p = f.einstellungen.paar;
  const aus = new Set(p?.aus ?? []);
  const schritte: StartSchrittStand[] = [
    { id: 'partner', fertig: partner.mitglieder >= 2,
      hinweis: partner.mitglieder >= 2 ? undefined : partner.wartend > 0 ? 'Ein neues Konto wartet — unter Konto › Haushalt eurem Haushalt zuordnen.'
        : partner.eingeladen > 0 ? 'Einladung ist unterwegs — sie gilt 48 Stunden.' : undefined },
    { id: 'rituale', fertig: ritualeGewaehlt(f.rituale, haken) },
    { id: 'date', fertig: !!p?.dateSlot || aus.has('date-slot') },
    { id: 'funktionen', fertig: Array.isArray(p?.aus) },
    { id: 'tagesfrage', fertig: aus.has('tagesfrage') || (f.tagesfragen ?? []).some(t => t.von === person) },
  ];
  const erledigt = schritte.filter(s => s.fertig).length;
  const fertig = erledigt === schritte.length;
  const ausgeblendet = !!haken.ausgeblendet;
  return { schritte, erledigt, gesamt: schritte.length, fertig, ausgeblendet, zeigen: art === 'privat' && !fertig && !ausgeblendet };
}

/**
 * Die Änderungen für die gewählten Rituale (über den vorhandenen Schreibweg PATCH /api/familie `ops`): gewählte Vorschläge werden angelegt
 * bzw. aus dem Archiv geholt, nicht gewählte START-Rituale (die der leere Bestand mitbringt) archiviert. Eigene Rituale bleiben unberührt.
 * Ungültige Auswahl (unbekannte Kennung, weniger als 2, mehr als 3) → null.
 */
export function ritualAuswahlOps(rituale: readonly Ritual[], gewaehlt: readonly string[], jetzt: string): ListenOp[] | null {
  const wahl = Array.from(new Set(gewaehlt));
  if (wahl.length < RITUALE_MIN || wahl.length > RITUALE_MAX || wahl.some(id => !VORSCHLAG_IDS.has(id))) return null;
  const nach = new Map(rituale.map(r => [r.id, r]));
  const ops: ListenOp[] = [];
  for (const id of wahl) {
    const alt = nach.get(id);
    const v = RITUAL_VORSCHLAEGE.find(x => x.id === id)!;
    if (!alt) ops.push({ liste: 'rituale', op: 'upsert', eintrag: { ...v } });
    else if (alt.archiviertAm) { const n: Record<string, unknown> = { ...alt }; delete n.archiviertAm; ops.push({ liste: 'rituale', op: 'upsert', eintrag: n }); }
  }
  for (const r of rituale) if (START_IDS.has(r.id) && !wahl.includes(r.id) && !r.archiviertAm) ops.push({ liste: 'rituale', op: 'upsert', eintrag: { ...r, archiviertAm: jetzt } });
  return ops;
}
