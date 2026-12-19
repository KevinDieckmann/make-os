// ─── Eigene Einwand-Antworten des Haushalts lesen (19.12., Vertrieb mit Manni) ────────────────────────────────────────────────────────────
// Bestand `einwand-antworten--<haushalt>` (Business, Register IN_BUSINESS): je Einwand-Art eigene Sätze, die die Vorgaben aus lib/crm/einwaende.ts
// ersetzen. Bewusst NUR lesen mit Vorgabe — fehlt der Bestand, gelten die Standard-Antworten. Einen Schreibweg (Route, Oberfläche) gibt es noch nicht;
// kommt er, dann mit Stand/409 und Grenzen → 413 (EINWAND_ANTWORT_GRENZEN), nie gekürzt.

import { loadJson } from '@/lib/store/local-db';
import { eigeneAntwortenAus, type EinwandArt } from './einwaende';

const HAUSHALT = /^[a-z0-9][a-z0-9-]{0,60}$/;

/** Der Name des Bestands (unzulässiger Haushalt wirft — nie ein Pfad aus Eingaben). */
export function einwandAntwortenName(haushalt: string): string {
  if (!HAUSHALT.test(haushalt)) throw new Error('Unzulässiger Haushalt.');
  return `einwand-antworten--${haushalt}`;
}

/** Eigene Antworten des Haushalts der Markttraktion (Kartei des Inhabers) — ohne Bestand leer (= Vorgaben). Ein Lesefehler wirft (nie still „leer“). */
export async function eigeneEinwandAntworten(haushalt?: string): Promise<Partial<Record<EinwandArt, string[]>>> {
  const h = haushalt ?? (await (await import('./sperrliste')).karteiHaushalt());
  return eigeneAntwortenAus(await loadJson<unknown>(einwandAntwortenName(h)));
}
