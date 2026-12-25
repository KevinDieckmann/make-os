// ─── Manni: Kennzahl-Wächter „Sag Bescheid, wenn …“ (25.12., Bewertung „Manni von selbst 7/10“) — rein, ohne Platte ──────────────────────
// Die Person sagt Manni z. B. „Sag Bescheid, wenn die Reichweite ohne Umsatz unter 2 Monate fällt“ oder „… wenn die überfälligen Rechnungen über 1
// steigen“. Ein Wächter ist EINE eigene Erinnerung: Kennzahl (nur aus den vorhandenen Registern — Business-Index lib/business/register.ts,
// Privat-Index lib/privat/index.ts, dazu der Index selbst), Richtung (unter · über), Schwelle, Bereich (privat · business) und im Business eine
// Sicht (Gesamt oder eine Business-Gesellschaft). Gesundheit gibt es hier bewusst NICHT (Art. 9 — lieber gar nicht als über einen Umweg).
//
// Regeln (alle hier, getestet in tests/manni-waechter.test.ts):
//   · Nur Kennzahlen des Katalogs des Bereichs — eine Business-Kennzahl nie in einem Privat-Wächter und umgekehrt (`kennzahlFinden`).
//   · Gemeldet wird NUR beim Umschlagen: jetzt erfüllt und vorher nicht (bzw. noch nie gemessen) — nie jeden Tag neu (`umschlag`).
//     Ohne Messung (Lücke) bleibt der Zustand, wie er ist; nichts wird gemeldet.
//   · Glocke ohne Wert und ohne Schwelle im Titel (`meldungTitel`), Telegram nur der feste neutrale Satz (`WAECHTER_TELEGRAM`).
//   · Höchstens `WAECHTER_GRENZEN.jePersonUndBereich` je Person und Bereich — darüber wird abgelehnt, nie still verdrängt.
// Bestände JE PERSON UND BEREICH getrennt (Firma und Privat liegen getrennt, auch in den Daten): `manni-waechter-business--<person>`,
// `manni-waechter-privat--<person>` — Schreibstelle nur lib/manni/waechter-server.ts.

import { KENNZAHLEN, SCOPES, kennzahlenFuer, type Scope } from '@/lib/business/register';
import { PRIVAT_KENNZAHLEN } from '@/lib/privat/index';
import type { Einheit, IndexErgebnis } from '@/lib/kennzahlen/kern';

export type WaechterBereich = 'privat' | 'business';
export type WaechterRichtung = 'unter' | 'ueber';
export const WAECHTER_RICHTUNGEN: readonly WaechterRichtung[] = ['unter', 'ueber'];

export const WAECHTER_GRENZEN = { jePersonUndBereich: 20, schwelleMax: 1e12 } as const;
/** Der Index des Bereichs (Business-Index bzw. Privat-Index) als eigene „Kennzahl“ — Punkte 0–100. */
export const INDEX_KENNUNG = 'index';
/** Kennungen: `wb-<uuid>` (Business) · `wp-<uuid>` (Privat) — der Bereich steht vorn, die Glocke ordnet daran zu (lib/meldungen/regeln.ts). */
export const WAECHTER_ID = /^w[bp]-[a-f0-9-]{36}$/;
export const waechterPraefix = (b: WaechterBereich) => (b === 'business' ? 'wb' : 'wp');
export const bereichVonWaechterId = (id: string): WaechterBereich | null => (id.startsWith('wb-') ? 'business' : id.startsWith('wp-') ? 'privat' : null);

/** Telegram bekommt nie Kennzahl, Wert oder Schwelle — nur diesen Satz. */
export const WAECHTER_TELEGRAM = 'Ein Wächter hat angeschlagen — Details in MAKE OS';

/** Bestandsname — ausgeschrieben (nicht zusammengesetzt), damit das Datenschutz-Register jeden Bestand im Code findet. */
export function waechterSpeicher(bereich: WaechterBereich, person: string): string {
  if (!/^[a-z0-9-]{1,40}$/.test(person)) throw new Error('[waechter] Person ungültig');
  return bereich === 'business' ? `manni-waechter-business--${person}` : `manni-waechter-privat--${person}`;
}

export interface Waechter {
  id: string;
  kennzahl: string;
  richtung: WaechterRichtung;
  schwelle: number;
  /** Nur Business: Gesamt oder eine Business-Gesellschaft (Vorgabe Gesamt). */
  sicht?: Scope;
  angelegt: string;
  /** Zuletzt gemessener Zustand: erfüllt · nicht erfüllt · null = noch nie gemessen (Lücke). */
  erfuellt: boolean | null;
  /** Seit wann der Zustand `erfuellt` gilt (ISO) — geschrieben nur beim Wechsel, nie bei jeder Prüfung (kein Schreiben ohne Änderung). */
  seit?: string;
  /** Zeitpunkt der letzten Meldung (ISO). */
  gemeldet?: string;
}
export interface WaechterDatei { eintraege: Waechter[] }

export interface KatalogEintrag { id: string; label: string; einheit: Einheit }

/** Die Kennzahlen, die ein Wächter dieses Bereichs beobachten darf — nur vorhandene Register, nie Gesundheit. */
export function katalog(bereich: WaechterBereich, sicht: Scope = 'gesamt'): KatalogEintrag[] {
  const index: KatalogEintrag = { id: INDEX_KENNUNG, label: bereich === 'business' ? 'Business-Index' : 'Privat-Index', einheit: 'punkte' };
  const liste = bereich === 'business' ? kennzahlenFuer(sicht) : PRIVAT_KENNZAHLEN;
  return [index, ...liste.map(k => ({ id: k.id, label: k.label, einheit: k.einheit }))];
}
/** Alle Kennungen eines Bereichs (ohne Sicht-Einschränkung) — für den Wächtertest „Bereiche getrennt“. */
export const katalogKennungen = (bereich: WaechterBereich): Set<string> =>
  new Set([INDEX_KENNUNG, ...(bereich === 'business' ? KENNZAHLEN : PRIVAT_KENNZAHLEN).map(k => k.id)]);

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

/** Kennzahl aus Kennung oder Namen (ohne Groß-/Kleinschreibung) — nur im Katalog des Bereichs, sonst null. */
export function kennzahlFinden(bereich: WaechterBereich, roh: unknown, sicht: Scope = 'gesamt'): KatalogEintrag | null {
  if (typeof roh !== 'string' || !roh.trim()) return null;
  const k = katalog(bereich, sicht);
  const r = roh.trim();
  return k.find(x => x.id === r) ?? k.find(x => norm(x.label) === norm(r)) ?? null;
}

/** Ein Wert in Worten der Einheit (für Antworten an die Person — nie für Glocke oder Telegram). */
export function wertText(n: number, einheit: Einheit): string {
  const zahl = (x: number, st = 1) => new Intl.NumberFormat('de-DE', { maximumFractionDigits: st }).format(x);
  switch (einheit) {
    case 'eur': return new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(Math.round(n));
    case 'prozent': return `${zahl(n)} %`;
    case 'monate': return `${zahl(n)} ${n === 1 ? 'Monat' : 'Monate'}`;
    case 'tage': return `${zahl(n, 0)} ${n === 1 ? 'Tag' : 'Tage'}`;
    case 'stunden': return `${zahl(n)} Std.`;
    case 'faktor': return `${zahl(n, 2)}×`;
    case 'punkte': return `${zahl(n, 0)} Punkte`;
    default: return zahl(n, 2);
  }
}

export type WaechterEingabe = { kennzahl: KatalogEintrag; richtung: WaechterRichtung; schwelle: number; sicht?: Scope };

/** Eingabe des Werkzeugs prüfen (rein). Nie kürzen oder raten — Unpassendes wird mit Satz abgelehnt. */
export function waechterPruefen(bereich: WaechterBereich, input: Record<string, unknown>): { ok: true; w: WaechterEingabe } | { ok: false; fehler: string } {
  let sicht: Scope | undefined;
  if (input.sicht !== undefined && input.sicht !== null && input.sicht !== '') {
    if (bereich !== 'business') return { ok: false, fehler: 'Eine Sicht (Gesamt oder Gesellschaft) gibt es nur bei Business-Wächtern.' };
    const s = SCOPES.find(x => x.id === input.sicht || norm(x.label) === norm(String(input.sicht)));
    if (!s) return { ok: false, fehler: `Diese Sicht gibt es im Business-Index nicht (möglich: ${SCOPES.map(x => x.label).join(', ')}).` };
    sicht = s.id;
  }
  const k = kennzahlFinden(bereich, input.kennzahl, sicht ?? 'gesamt');
  if (!k) {
    const anders = kennzahlFinden(bereich === 'business' ? 'privat' : 'business', input.kennzahl);
    if (anders) return { ok: false, fehler: `„${anders.label}“ ist eine Kennzahl des Bereichs ${bereich === 'business' ? 'Privat' : 'Business'} — ein ${bereich === 'business' ? 'Business' : 'Privat'}-Wächter beobachtet sie nicht.` };
    return { ok: false, fehler: `Diese Kennzahl gibt es im ${bereich === 'business' ? 'Business' : 'Privat'}-Index nicht. Möglich: ${katalog(bereich, sicht ?? 'gesamt').map(x => `${x.label} [${x.id}]`).join(', ')}.` };
  }
  if (input.richtung !== 'unter' && input.richtung !== 'ueber') return { ok: false, fehler: 'Richtung: „unter“ (fällt unter) oder „ueber“ (steigt über).' };
  const schwelle = typeof input.schwelle === 'number' ? input.schwelle : Number(String(input.schwelle ?? '').replace(/\./g, '').replace(',', '.'));
  if (!Number.isFinite(schwelle) || Math.abs(schwelle) > WAECHTER_GRENZEN.schwelleMax) return { ok: false, fehler: 'Die Schwelle muss eine Zahl sein.' };
  return { ok: true, w: { kennzahl: k, richtung: input.richtung, schwelle: Math.round(schwelle * 1000) / 1000, ...(sicht && sicht !== 'gesamt' ? { sicht } : {}) } };
}

/** Gleicher Wächter (Kennzahl, Richtung, Schwelle, Sicht) — ein zweites Anlegen legt nichts doppelt an. */
export const gleicherWaechter = (a: Pick<Waechter, 'kennzahl' | 'richtung' | 'schwelle' | 'sicht'>, b: Pick<Waechter, 'kennzahl' | 'richtung' | 'schwelle' | 'sicht'>) =>
  a.kennzahl === b.kennzahl && a.richtung === b.richtung && a.schwelle === b.schwelle && (a.sicht ?? 'gesamt') === (b.sicht ?? 'gesamt');

/** Ist die Bedingung erfüllt? `null` = keine Messung (Lücke). */
export function erfuelltBei(w: Pick<Waechter, 'richtung' | 'schwelle'>, wert: number | null | undefined): boolean | null {
  if (typeof wert !== 'number' || !Number.isFinite(wert)) return null;
  return w.richtung === 'unter' ? wert < w.schwelle : wert > w.schwelle;
}

/**
 * Umschlagen (rein): erfüllt jetzt und vorher nicht erfüllt bzw. noch nie gemessen → melden. Ohne Messung bleibt der alte Zustand, nichts
 * wird gemeldet. Bleibt er erfüllt, kommt keine zweite Meldung (nicht jeden Tag) — erst nach einem „nicht mehr erfüllt“ wieder.
 */
export function umschlag(w: Pick<Waechter, 'erfuellt' | 'richtung' | 'schwelle'>, wert: number | null | undefined): { erfuellt: boolean | null; melden: boolean; gemessen: boolean } {
  const jetzt = erfuelltBei(w, wert);
  if (jetzt === null) return { erfuellt: w.erfuellt, melden: false, gemessen: false };
  return { erfuellt: jetzt, melden: jetzt && w.erfuellt !== true, gemessen: true };
}

/** Werte eines Index-Ergebnisses je Kennung, dazu der Index selbst (`index`). Nicht gemessen → null. */
export function werteAusIndex(e: Pick<IndexErgebnis, 'index' | 'saeulen'>): Record<string, number | null> {
  const raus: Record<string, number | null> = { [INDEX_KENNUNG]: typeof e.index === 'number' ? e.index : null };
  for (const s of e.saeulen) for (const k of s.kennzahlen) raus[k.id] = k.gemessen && typeof k.wert === 'number' ? k.wert : null;
  return raus;
}

/** Name der Kennzahl eines gespeicherten Wächters (aus dem Katalog; verschwundene Kennzahl → ihre Kennung). */
export const labelVon = (bereich: WaechterBereich, w: Pick<Waechter, 'kennzahl' | 'sicht'>) => kennzahlFinden(bereich, w.kennzahl, w.sicht ?? 'gesamt')?.label ?? w.kennzahl;

/** Der Wächter in einem Satz — für Antworten an die Person (mit Schwelle, ohne aktuellen Wert). */
export function waechterSatz(bereich: WaechterBereich, w: Pick<Waechter, 'kennzahl' | 'richtung' | 'schwelle' | 'sicht'>): string {
  const k = kennzahlFinden(bereich, w.kennzahl, w.sicht ?? 'gesamt');
  const sicht = w.sicht && w.sicht !== 'gesamt' ? ` (${SCOPES.find(s => s.id === w.sicht)?.label ?? w.sicht})` : '';
  return `„${k?.label ?? w.kennzahl}“${sicht} ${w.richtung === 'unter' ? 'fällt unter' : 'steigt über'} ${k ? wertText(w.schwelle, k.einheit) : w.schwelle}`;
}

/** Titel der Glocke — ohne Wert, ohne Schwelle (Meldungen tragen keine vertraulichen Werte). */
export function meldungTitel(bereich: WaechterBereich, w: Pick<Waechter, 'kennzahl' | 'richtung' | 'sicht'>): string {
  return `Wächter: „${labelVon(bereich, w)}“ ist ${w.richtung === 'unter' ? 'unter deine Schwelle gefallen' : 'über deine Schwelle gestiegen'}`;
}

/**
 * Datei teilen (rein): `gueltig` = Wächter dieses Bereichs, `rest` = alles andere roh. Schreiber geben `rest` unverändert zurück — beim Lesen wird
 * nie etwas verworfen (Live-Daten-Regel); nur gezählt und gemeldet wird allein mit `gueltig`.
 */
export function dateiTeilen(roh: unknown, bereich: WaechterBereich): { gueltig: Waechter[]; rest: unknown[] } {
  const liste: unknown[] = Array.isArray((roh as WaechterDatei | null)?.eintraege) ? (roh as WaechterDatei).eintraege : [];
  const gueltig = dateiSaeubern({ eintraege: liste }, bereich).eintraege;
  const g = new Set<unknown>(gueltig);
  return { gueltig, rest: liste.filter(x => !g.has(x)) };
}

/** Datei tolerant lesen — Unbrauchbares und fremder Bereich (falsches Präfix) zählen nicht (zum Schreiben `dateiTeilen`). */
export function dateiSaeubern(roh: unknown, bereich: WaechterBereich): WaechterDatei {
  const liste = Array.isArray((roh as WaechterDatei | null)?.eintraege) ? (roh as WaechterDatei).eintraege : [];
  return {
    eintraege: liste.filter((w): w is Waechter => !!w && typeof w === 'object' && typeof w.id === 'string' && WAECHTER_ID.test(w.id)
      && bereichVonWaechterId(w.id) === bereich && typeof w.kennzahl === 'string' && (w.richtung === 'unter' || w.richtung === 'ueber')
      && typeof w.schwelle === 'number' && Number.isFinite(w.schwelle) && typeof w.angelegt === 'string'
      && (w.erfuellt === true || w.erfuellt === false || w.erfuellt === null)),
  };
}
