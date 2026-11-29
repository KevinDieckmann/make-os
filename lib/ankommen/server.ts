// ─── Ankommen — EINE Schreibstelle der Spur je Person (29.11.) ──────────────────────────────────────────────────────────────────────
// Bestand `ankommen--<speicher>` (immer mit Suffix, nur die Person selbst): welche Schritte gesehen/übersprungen, wann fertig. Keine Inhalte —
// die Einstellungen selbst liegen in ihren eigenen Beständen (Konto, Einwilligung, Familie …). Regeln rein in lib/ankommen/schritte.ts.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { LEER_STAND, standAnwenden, standSaeubern, type AnkommenOp, type AnkommenStand } from './schritte';

export const ANKOMMEN_BASIS = 'ankommen';
const PERSON_OK = /^[a-z0-9-]{1,40}$/;

export function ankommenName(person: string): string {
  if (!PERSON_OK.test(person)) throw new Error('[ankommen] Person ungültig');
  return `${ANKOMMEN_BASIS}--${person}`;
}

export async function ankommenLesen(person: string): Promise<AnkommenStand> {
  const roh = await loadJson<unknown>(ankommenName(person));
  return roh ? standSaeubern(roh) : { ...LEER_STAND, schritte: {} };
}

export async function ankommenAendern(person: string, op: AnkommenOp, jetzt = new Date().toISOString()): Promise<AnkommenStand> {
  return updateJson<AnkommenStand>(ankommenName(person), alt => standAnwenden(standSaeubern(alt), op, jetzt));
}
