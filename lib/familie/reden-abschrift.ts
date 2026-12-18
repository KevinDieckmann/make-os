// ─── Raum „Reden“ — „Maki hört zu“: Abschrift und Spracherkennung (30.11., KOMMUNIKATION_PLAN.md › R3) ──────────────────────────────
// Leitplanken (reports/Erfolgreiche Paarbeziehungen und Paar Apps.md › Zuhören):
//   • Ton verlässt den Server nie: ffmpeg + whisper.cpp laufen HIER (lib/social/werkstatt/werkzeuge.ts), je Stück ein eigener Arbeitsordner
//     (0700), der danach IMMER gelöscht wird — der Ton liegt nur Sekunden im Temp-Ordner, nie im Datenordner, nie in einer Sicherung.
//   • Die Abschrift liegt verschlüsselt im eigenen Bestand `paar-reden-abschrift--<haushalt>` (je Runde) und NUR so lange, bis Maki die
//     Vorschläge gemacht hat — oder die Runde endet, jemand zurückzieht, oder 6 Stunden vergangen sind. Niemand liest sie in der Oberfläche
//     nach (kein Beweismittel, kein „wer hat was gesagt“), sie geht nur pseudonymisiert an das Modell.
import { loadJson, updateJson } from '@/lib/store/local-db';

export const abschriftName = (haushalt: string) => `paar-reden-abschrift--${haushalt}`;

export interface AbschriftTeil { am: string; text: string }
export interface Abschriften { runden: Record<string, { seit: string; teile: AbschriftTeil[] }> }

/** Höchstens so viele Zeichen je Runde (≈ 90 Minuten Gespräch) — darüber 413, nie gekürzt. */
export const ABSCHRIFT_MAX = 120_000;
/** Ein Stück Ton höchstens 8 MB (≈ 1–2 Minuten). */
export const TON_MAX = 8 * 1024 * 1024;
/** Spätestens so lange nach dem ersten Stück ist die Abschrift weg, auch wenn niemand die Runde beendet. */
export const ABSCHRIFT_STUNDEN = 6;

/** Rein: alte Abschriften raus. */
export function abschriftenAufraeumen(a: Abschriften, jetzt: string): Abschriften {
  const grenze = Date.parse(jetzt) - ABSCHRIFT_STUNDEN * 3600_000;
  return { runden: Object.fromEntries(Object.entries(a.runden ?? {}).filter(([, r]) => Date.parse(r.seit) > grenze)) };
}
const leer = (a: Abschriften | null): Abschriften => ({ runden: a?.runden && typeof a.runden === 'object' ? a.runden : {} });

export class AbschriftVoll extends Error { constructor() { super('Die Abschrift dieser Runde ist voll — Maki hört für diese Runde nicht mehr zu.'); } }

export async function abschriftAnhaengen(haushalt: string, runde: string, text: string, jetzt: string): Promise<number> {
  let anzahl = 0;
  await updateJson<Abschriften>(abschriftName(haushalt), cur => {
    const a = abschriftenAufraeumen(leer(cur), jetzt);
    const r = a.runden[runde] ?? { seit: jetzt, teile: [] };
    const summe = r.teile.reduce((n, t) => n + t.text.length, 0) + text.length;
    if (summe > ABSCHRIFT_MAX) throw new AbschriftVoll();
    const teile = text ? [...r.teile, { am: jetzt, text }] : r.teile;
    anzahl = teile.length;
    return { runden: { ...a.runden, [runde]: { ...r, teile } } };
  });
  return anzahl;
}

export async function abschriftLesen(haushalt: string, runde: string, jetzt: string): Promise<string> {
  const a = abschriftenAufraeumen(leer(await loadJson<Abschriften>(abschriftName(haushalt))), jetzt);
  return (a.runden[runde]?.teile ?? []).map(t => t.text).join('\n');
}

/** Eine Runde (oder mit `null` alle abgelaufenen) entfernen. Schreibt nicht, wenn nichts zu tun ist. */
export async function abschriftLoeschen(haushalt: string, runde: string | null, jetzt: string): Promise<void> {
  const cur = await loadJson<Abschriften>(abschriftName(haushalt));
  if (!cur) return;
  const vorher = Object.keys(leer(cur).runden).length;
  const ziel = abschriftenAufraeumen(leer(cur), jetzt);
  if (runde !== null) delete ziel.runden[runde];
  if (Object.keys(ziel.runden).length === vorher) return;
  await updateJson<Abschriften>(abschriftName(haushalt), c => {
    const x = abschriftenAufraeumen(leer(c), jetzt);
    if (runde !== null) delete x.runden[runde];
    return x;
  });
}

// Spracherkennung (14.12.): liegt jetzt neutral in lib/sprache/abschrift.ts — auch Manni hört darüber zu. Gleiche Funktionen, gleiche Leitplanken.
export { tonAbschreiben, zuhoerenMoeglich } from '@/lib/sprache/abschrift';
