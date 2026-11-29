// ─── Ziele & Zukunft zu zweit — gemeinsame Grundbausteine (29.11., Private App Etappe C) — rein, Server UND Browser ───────────────
// Fehler mit Status, Text prüfen statt kürzen (nie still kürzen → 413), Kalendertage, Quartale, der Wenn-dann-Plan. Benutzt von
// lib/familie/zielkarte.ts, traumkarte.ts, zukunft.ts und familienrunde.ts. Nichts Persönliches im Code.

import { istKalendertag, tagePlus } from '@/lib/zeit';

/** Fehler der Zukunft-Bestände — die Route antwortet mit `status` (409 mit `konflikte`). Nie wird dabei etwas gespeichert. */
export class ZukunftFehler extends Error {
  constructor(message: string, public status: 400 | 403 | 404 | 409 | 413, public konflikte?: { bereich: string; id: string; aktuell: unknown }[]) {
    super(message);
    this.name = 'ZukunftFehler';
  }
}

/** Text prüfen statt kürzen: über der Grenze → 413, sonst getrimmt (NFC). `null`/`undefined` → ''. */
export function txt(v: unknown, max: number, name = 'Der Text'): string {
  if (v == null) return '';
  if (typeof v !== 'string' && typeof v !== 'number') throw new ZukunftFehler(`${name}: bitte Text.`, 400);
  const t = String(v).normalize('NFC').replace(/[ \t]+/g, ' ').trim();
  if (t.length > max) throw new ZukunftFehler(`${name} ist zu lang (höchstens ${max} Zeichen) — nichts gespeichert.`, 413);
  return t;
}

/** Ein Kalendertag oder leer; alles andere → 400 (nie still verworfen). */
export function tagOderLeer(v: unknown, name = 'Das Datum'): string {
  if (v == null || v === '') return '';
  if (!istKalendertag(v)) throw new ZukunftFehler(`${name} ist kein gültiger Tag.`, 400);
  return v;
}

/** Eine Wahl aus einer festen Liste — sonst `vorgabe`. */
export const wahl = <T extends string>(v: unknown, liste: readonly T[], vorgabe: T): T => (liste.includes(v as T) ? (v as T) : vorgabe);

/** Speichername einer Person (wie Konten) oder leer. */
export const personOk = (v: unknown): string => (typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v) ? v : '');

/** Kennung eines Eintrags (aus `neueKennung`, auch Altformen) — sonst 400. */
export function kennung(v: unknown): string {
  if (typeof v !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$/.test(v)) throw new ZukunftFehler('Die Kennung des Eintrags fehlt oder ist ungültig.', 400);
  return v;
}

/** Quartal eines Kalendertags: „2026-Q4“. */
export function quartalVon(tag: string): string {
  const m = Number(tag.slice(5, 7));
  return `${tag.slice(0, 4)}-Q${Math.floor((m - 1) / 3) + 1}`;
}

/** Erster Tag des nächsten Quartals nach `tag`. */
export function naechstesQuartal(tag: string): string {
  const j = Number(tag.slice(0, 4));
  const q = Math.floor((Number(tag.slice(5, 7)) - 1) / 3) + 1;
  return q === 4 ? `${j + 1}-01-01` : `${j}-${String(q * 3 + 1).padStart(2, '0')}-01`;
}

/** Der nächste Prüftermin aus einem Takt (Woche, Monat, Quartal) ab `heute`. Monat kappt am Monatsende (über tagePlus/+30 genügt hier nicht). */
export type PruefTakt = 'woche' | 'monat' | 'quartal';
export const PRUEF_TAKTE: readonly PruefTakt[] = ['woche', 'monat', 'quartal'];
export function pruefTerminAus(takt: PruefTakt, heute: string): string {
  if (takt === 'woche') return tagePlus(heute, 7);
  if (takt === 'quartal') return naechstesQuartal(heute);
  const j = Number(heute.slice(0, 4)), m = Number(heute.slice(5, 7)), t = Number(heute.slice(8, 10));
  const nj = m === 12 ? j + 1 : j, nm = m === 12 ? 1 : m + 1;
  const letzter = new Date(Date.UTC(nj, nm, 0)).getUTCDate();
  return `${nj}-${String(nm).padStart(2, '0')}-${String(Math.min(t, letzter)).padStart(2, '0')}`;
}

/** Wenn-dann-Plan („Wenn [Situation], dann [wir/ich] [Handlung]“) — Gollwitzer. */
export interface WennDann { wenn: string; dann: string }
export const WENN_DANN_MAX = 3;
export function wennDannSaeubern(roh: unknown, max = WENN_DANN_MAX): WennDann[] {
  if (roh == null) return [];
  if (!Array.isArray(roh)) throw new ZukunftFehler('Der Wenn-dann-Plan ist ungültig.', 400);
  if (roh.length > max) throw new ZukunftFehler(`Höchstens ${max} Wenn-dann-Pläne — nichts gespeichert.`, 413);
  return roh.map(x => {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    return { wenn: txt(o.wenn, 200, 'Das „Wenn“'), dann: txt(o.dann, 200, 'Das „Dann“') };
  }).filter(w => w.wenn || w.dann);
}

/** „Wenn …, dann …“ als ein Satz (Anzeige, Aufgabe). */
export const wennDannSatz = (w: WennDann): string => `Wenn ${w.wenn.replace(/^wenn\s+/i, '')}, dann ${w.dann.replace(/^dann\s+/i, '')}`;

/** Ein Satz je Person (Warum, Wahrscheinlichkeit …): nur die eigene Zeile ändert die Person selbst — die fremden bleiben, wie sie sind. */
export function eigeneZeileSetzen<T extends { person: string }>(alt: readonly T[], neu: T | null, person: string): T[] {
  const rest = alt.filter(x => x.person !== person);
  return neu ? [...rest, { ...neu, person }] : rest;
}
