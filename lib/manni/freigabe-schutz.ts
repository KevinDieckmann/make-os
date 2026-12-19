// ─── Freigabe von Geld, Außenwirkung und Löschen — die EINE Regel (18.12., Bank-Härtung nach dem Audit) ─────────────────────────────
// Ein Vorschlag, dessen Wirkung Geld bewegt, nach außen geht oder löscht, wird NUR auf einen Klick aus der eigenen Sitzung frei:
//   (a) Dienstweg (Telegram, WhatsApp, Takt — `x-make-key`) → 403 `nur-sitzung`,
//   (b) ein Ja per Wort (Vision Control, Stimme: `per: 'wort'`) → 409 `nur-klick` („Geld/Außenwirkung nur per Klick“); dazu für JEDEN
//       Vorschlag die Regel „nach fremdem Text nur per Klick“ (`jaPerWortVorschlag`, lib/manni/ja.ts) und für Merksätze aus fremdem Text,
//   (c) ohne `stand` (der Stand, den die Karte gezeigt hat) → 409 `stand-fehlt`.
// 19.12. (Runde 2 „Schärfen“): eine Katalog-Aktion kann den Weg selbst verschärfen (`AktionDef.freigabe`): „klick“ = wie Geld, „sitzung“ = nie Dienstweg/Kanal.
// Woher die Rechteklasse kommt (die STRENGSTE zählt): `v.rechte` (setzt `fuehreAus` beim Ablegen aus dem Vertrag) · der Vertrag des Werkzeugs
// (`vertragVon`) · bei `aktion_vorbereiten` die `wirkung` der Aktion im Katalog (lib/manni/aktionen.ts). intern/lesen/vorschlag bleiben wie
// bisher (eigene Aufgaben und Notizen per Telegram/WhatsApp freigeben geht weiter). Rein — getestet in tests/manni-bank-haertung.test.ts.

import { AKTION } from './aktionen';
import { jaPerWortVorschlag } from './ja';
import { vertragVon } from '@/lib/werkzeuge/register';
import type { FreigabeKanal } from './entscheidungen';

/** Rechteklassen, die nur ein Klick aus der eigenen Sitzung freigibt. */
export const NUR_KLICK_KLASSEN: ReadonlySet<string> = new Set(['geld', 'aussen', 'loeschen']);
const RANG: Readonly<Record<string, number>> = { lesen: 0, vorschlag: 1, intern: 2, aussen: 3, geld: 4, loeschen: 5 };
export const AKTION_WERKZEUG_NAME = 'aktion_vorbereiten';

export const NUR_KLICK_TEXT = 'Geld/Außenwirkung nur per Klick — ebenso jede Karte, die nach fremdem Text entstand. Bitte die Karte selbst antippen. Nichts freigegeben.';
export const NUR_SITZUNG_TEXT = 'Geld, Außenwirkung und Löschen gibt nur die Person selbst in ihrer Sitzung frei — nicht über den Dienstweg. Nichts freigegeben.';
export const NUR_SITZUNG_GEWICHT_TEXT = 'Diese Karte gibt nur die Person selbst in ihrer Sitzung frei — nicht über Telegram, WhatsApp oder den Dienstweg. Nichts freigegeben.';
export const STAND_FEHLT_TEXT = 'Ohne den Stand der Karte wird bei Geld, Außenwirkung und Löschen nichts freigegeben — bitte neu laden und erneut antippen.';
export const PROTOKOLL_FEHLT_TEXT = 'Die Freigabe ließ sich nicht im Protokoll festhalten — darum wurde nichts ausgeführt. Bitte gleich noch einmal versuchen.';

export interface VorschlagFuerSchutz {
  werkzeug?: string;
  eingabe?: Record<string, unknown> | null;
  rechte?: unknown;
  fremdGelesen?: unknown;
}

/** Die strengste Rechteklasse eines Vorschlags (oder null, wenn keine Quelle sie kennt). */
export function rechteVon(v: VorschlagFuerSchutz): string | null {
  const kandidaten: string[] = [];
  if (typeof v.rechte === 'string' && v.rechte in RANG) kandidaten.push(v.rechte);
  const vertrag = v.werkzeug ? vertragVon(v.werkzeug) : null;
  if (vertrag) kandidaten.push(vertrag.rechteklasse);
  if (v.werkzeug === AKTION_WERKZEUG_NAME) {
    const def = typeof v.eingabe?.aktion === 'string' ? AKTION.get(v.eingabe.aktion) : undefined;
    if (def) kandidaten.push(def.wirkung);
  }
  if (!kandidaten.length) return null;
  return kandidaten.reduce((a, b) => (RANG[b] > RANG[a] ? b : a));
}

/** Die Aktion des Katalogs hinter einer Karte von `aktion_vorbereiten` (sonst undefined). */
const aktionVon = (v: VorschlagFuerSchutz) => (v.werkzeug === AKTION_WERKZEUG_NAME && typeof v.eingabe?.aktion === 'string' ? AKTION.get(v.eingabe.aktion) : undefined);

/**
 * Geld, Außenwirkung oder Löschen? Dazu (19.12., Runde 2 „Schärfen“) jede Aktion des Katalogs mit `freigabe: 'klick'` — intern, aber mit Gewicht
 * (Beschluss als gefasst vermerken, Gesellschafter eintragen): derselbe Weg wie Geld — nur der Klick aus der eigenen Sitzung, mit Stand.
 */
export const brauchtSitzungsKlick = (v: VorschlagFuerSchutz): boolean => NUR_KLICK_KLASSEN.has(rechteVon(v) ?? '') || aktionVon(v)?.freigabe === 'klick';

/**
 * 19.12. (Runde 2): Aktionen mit `freigabe: 'sitzung'` (Schild: Risiko, Marke, Domain, Versicherung, Ereignis) — nie über den Dienstweg oder einen
 * Kanal (Telegram, WhatsApp); in der eigenen Sitzung wie jede interne Karte (Klick, Wort oder Taste).
 */
export const nurInSitzung = (v: VorschlagFuerSchutz): boolean => brauchtSitzungsKlick(v) || !!aktionVon(v)?.freigabe;

/** Ein Merksatz, den Manni nach fremdem Text vorgeschlagen hat (18.12.) — gibt nur der Klick frei. */
export const fremderMerksatz = (v: VorschlagFuerSchutz): boolean => v.werkzeug === 'fakt_merken' && v.fremdGelesen === true;

/** Nimmt dieser Vorschlag ein Ja per Wort an? (Geld/Außen/Löschen nie; nach fremdem Text nie — Regel aus ja.ts, seit 19.12. für jede Klasse.) */
export function wortErlaubt(v: VorschlagFuerSchutz): boolean {
  if (brauchtSitzungsKlick(v) || fremderMerksatz(v)) return false;
  return jaPerWortVorschlag({ eingabe: v.eingabe as { fremd?: unknown; wirkung?: unknown } | null, fremdGelesen: v.fremdGelesen, rechte: v.rechte });
}

/**
 * `kanal` (18.12., lib/zugang/kanal.ts): das Ja kam über Telegram/WhatsApp — zählt wie der Dienstweg (nie Geld/Außen/Löschen, nie aus der
 * Sitzung) und steht als dieser Kanal im Protokoll.
 */
export type FreigabeWeg = { dienst: boolean; per: 'wort' | 'klick'; stand: string | null; kanal?: 'telegram' | 'whatsapp' | null };
export type FreigabeNein = { status: 403 | 409; code: 'nur-sitzung' | 'nur-klick' | 'stand-fehlt'; fehler: string };

/** `per` aus dem Körper: nur 'wort' oder 'klick' — fehlt/anderes = 'klick' (Altbestand der Oberflächen). */
export const perAus = (x: unknown): 'wort' | 'klick' => (x === 'wort' ? 'wort' : 'klick');

/** Darf dieser Weg den Vorschlag freigeben? null = ja. Reihenfolge: Dienstweg → Wort → Stand. */
export function freigabeWegPruefen(v: VorschlagFuerSchutz, w: FreigabeWeg): FreigabeNein | null {
  const streng = brauchtSitzungsKlick(v);
  if ((streng || nurInSitzung(v)) && (w.dienst || !!w.kanal)) return { status: 403, code: 'nur-sitzung', fehler: streng ? NUR_SITZUNG_TEXT : NUR_SITZUNG_GEWICHT_TEXT };
  if (w.per === 'wort' && !wortErlaubt(v)) return { status: 409, code: 'nur-klick', fehler: NUR_KLICK_TEXT };
  if (streng && !w.stand) return { status: 409, code: 'stand-fehlt', fehler: STAND_FEHLT_TEXT };
  return null;
}

/** Kanal fürs Protokoll (rein). */
export const kanalVon = (w: { dienst: boolean; per: 'wort' | 'klick'; kanal?: 'telegram' | 'whatsapp' | null }): FreigabeKanal => (w.kanal ? w.kanal : w.dienst ? 'dienst' : w.per === 'wort' ? 'stimme' : 'sitzung');
