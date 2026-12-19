// ─── Eigene Einwand-Antworten des Haushalts lesen (19.12., Vertrieb mit Manni) ────────────────────────────────────────────────────────────
// Bestand `einwand-antworten--<haushalt>` (Business, Register IN_BUSINESS): je Einwand-Art eigene Sätze, die die Vorgaben aus lib/crm/einwaende.ts
// ersetzen. Bewusst NUR lesen mit Vorgabe — fehlt der Bestand, gelten die Standard-Antworten. Schreibweg (19.12.): `einwandAntwortenSchreiben`,
// Route /api/crm/einwaende, Oberfläche Stammdaten › Wertelisten — Stand/409, Grenzen → 413 (EINWAND_ANTWORT_GRENZEN), nie gekürzt.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { EINWAND_ANTWORT_GRENZEN, eigeneAntwortenAus, istEinwandArt, type EinwandAntwortenBestand, type EinwandArt } from './einwaende';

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

// ── Schreibweg (19.12.): eigene Antworten je Einwand-Art pflegen — Stand/409, Grenzen 413, nie gekürzt ─────────────────────────────────────────

/** Stand = Fingerabdruck der wirksamen eigenen Antworten. */
export const einwandStand = (eigene: Partial<Record<EinwandArt, string[]>>): string => fingerabdruck({ antworten: eigene } as Record<string, unknown>);

export type EinwandSchreiben =
  | { ok: true; eigene: Partial<Record<EinwandArt, string[]>>; stand: string }
  | { ok: false; status: 400 | 409 | 413; fehler: string; eigene?: Partial<Record<EinwandArt, string[]>>; stand?: string };

const KONFLIKT = new Error('einwand-konflikt');

/** Setzt die eigenen Sätze EINER Art (`null` oder leere Liste = zurück auf den Standard). Andere Arten bleiben unberührt. */
export async function einwandAntwortenSchreiben(haushalt: string, art: unknown, roh: unknown, stand: unknown): Promise<EinwandSchreiben> {
  if (!istEinwandArt(art)) return { ok: false, status: 400, fehler: 'Unbekannte Einwand-Art.' };
  if (typeof stand !== 'string' || !stand) return { ok: false, status: 400, fehler: 'Stand fehlt — bitte neu laden.' };
  let saetze: string[] | null = null;
  if (roh !== null && roh !== undefined) {
    if (!Array.isArray(roh) || roh.some(x => typeof x !== 'string')) return { ok: false, status: 400, fehler: 'Antworten: Liste von Sätzen.' };
    const l = (roh as string[]).map(x => x.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    if (l.length > EINWAND_ANTWORT_GRENZEN.jeArt) return { ok: false, status: 413, fehler: `Höchstens ${EINWAND_ANTWORT_GRENZEN.jeArt} Sätze je Einwand.` };
    if (l.some(x => x.length > EINWAND_ANTWORT_GRENZEN.zeichen)) return { ok: false, status: 413, fehler: `Ein Satz hat höchstens ${EINWAND_ANTWORT_GRENZEN.zeichen} Zeichen.` };
    saetze = l.length ? l : null;
  }
  let aktuell: Partial<Record<EinwandArt, string[]>> = {};
  try {
    const neu = await updateJson<EinwandAntwortenBestand>(einwandAntwortenName(haushalt), cur => {
      aktuell = eigeneAntwortenAus(cur);
      if (einwandStand(aktuell) !== stand) throw KONFLIKT;
      const alle: Record<string, unknown> = { ...((cur?.antworten as Record<string, unknown> | undefined) ?? {}) };
      if (saetze) alle[art] = saetze; else delete alle[art];
      return { ...(cur ?? {}), antworten: alle as EinwandAntwortenBestand['antworten'] };
    });
    const eigene = eigeneAntwortenAus(neu);
    return { ok: true, eigene, stand: einwandStand(eigene) };
  } catch (e) {
    if (e !== KONFLIKT) throw e;
    return { ok: false, status: 409, fehler: 'Die Antworten wurden inzwischen geändert — neu geladen, bitte noch einmal.', eigene: aktuell, stand: einwandStand(aktuell) };
  }
}
