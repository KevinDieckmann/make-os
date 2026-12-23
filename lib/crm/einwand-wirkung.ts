// ─── Einwand-Training: welche Antwort wirkt (23.12.) — rein, ohne Bestand und ohne Modell ───────────────────────────────────────────────
// Nach jeder Gesprächs-Auswertung sagt das Modell je Einwand in EIGENEN Worten, wie wir geantwortet haben und wie es danach weiterging
// (`weiter` = Gespräch ging weiter, nächster Schritt/Interesse · `offen` = unentschieden · `abgelehnt` = Absage bzw. Abbruch). Gespeichert wird
// davon NUR: Einwand-Art · Schlüssel der Antwort aus der EIGENEN Bibliothek (Vorgaben bzw. eigene Sätze des Haushalts) · Ausgang als Zahl.
// Nie der Satz aus dem Gespräch, nie ein Name. Passt die Antwort zu keinem Bibliotheks-Satz, zählt sie unter `frei` (eigene Formulierung).
// Gemessen gilt eine Antwort erst ab `WIRKUNG_MINDEST` Gesprächen — darunter heißt es ehrlich „noch zu wenig Daten“, nie eine erfundene Quote.

import { createHash } from 'node:crypto';
import { einwandNorm, type EinwandArt } from './einwaende';

export type Wirkung = 'weiter' | 'offen' | 'abgelehnt';
export const WIRKUNGEN: readonly Wirkung[] = ['weiter', 'offen', 'abgelehnt'];
export const istWirkung = (x: unknown): x is Wirkung => typeof x === 'string' && (WIRKUNGEN as readonly string[]).includes(x);
export const WIRKUNG_NAME: Record<Wirkung, string> = { weiter: 'ging weiter', offen: 'offen', abgelehnt: 'abgelehnt' };
/** Ab so vielen Gesprächen gilt eine Antwort als gemessen. */
export const WIRKUNG_MINDEST = 3;
/** Schlüssel für eine Antwort, die zu keinem Satz der Bibliothek passt. */
export const FREI = 'frei';
/** Ähnlichkeit (Wort-Überlappung), ab der eine Antwort aus dem Gespräch als Satz der Bibliothek gilt. */
export const ZUORDNUNG_AB = 0.3;

export type WirkungZahlen = Record<Wirkung, number>;
export const leereWirkung = (): WirkungZahlen => ({ weiter: 0, offen: 0, abgelehnt: 0 });

/** Stabiler Schlüssel eines Bibliotheks-Satzes (unabhängig von Groß-/Kleinschreibung, Umlauten, Leerraum). */
export const antwortSchluessel = (text: string): string => `a${createHash('sha256').update(einwandNorm(text)).digest('hex').slice(0, 12)}`;

const woerter = (s: string): Set<string> => new Set(einwandNorm(s).replace(/[^a-z0-9 ]+/g, ' ').split(' ').filter(w => w.length >= 4));

/** Die eigene Antwort aus dem Gespräch (eigene Worte des Modells) → Schlüssel des ähnlichsten Bibliotheks-Satzes, sonst `frei`. */
export function antwortZuordnen(antwort: string, bibliothek: readonly string[]): string {
  const a = woerter(antwort);
  if (!a.size) return FREI;
  let best = { s: 0, text: '' };
  for (const t of bibliothek) {
    const b = woerter(t);
    if (!b.size) continue;
    let schnitt = 0;
    for (const w of a) if (b.has(w)) schnitt++;
    const s = schnitt / Math.min(a.size, b.size);
    if (s > best.s) best = { s, text: t };
  }
  return best.s >= ZUORDNUNG_AB ? antwortSchluessel(best.text) : FREI;
}

export interface WirkungEintrag { art: EinwandArt; schluessel: string; wirkung: Wirkung }
/** Kennung im Bestand: `<art>|<schluessel>`. */
export const wirkungKennung = (art: EinwandArt, schluessel: string) => `${art}|${schluessel}`;

export interface AntwortBewertung { text: string; schluessel: string; n: number; zahlen: WirkungZahlen; quote: number | null; gemessen: boolean }

/** Je Satz der Bibliothek die gemessene Wirkung — gemessene zuerst nach Quote „ging weiter“, dann ungemessene in der Reihenfolge der Bibliothek. */
export function antwortenBewerten(art: EinwandArt, bibliothek: readonly string[], wirkung: Readonly<Record<string, WirkungZahlen>>): { antworten: AntwortBewertung[]; frei: WirkungZahlen & { n: number }; gesamt: number } {
  const antworten = bibliothek.map((text, i) => {
    const schluessel = antwortSchluessel(text);
    const zahlen = { ...leereWirkung(), ...(wirkung[wirkungKennung(art, schluessel)] ?? {}) };
    const n = zahlen.weiter + zahlen.offen + zahlen.abgelehnt;
    return { text, schluessel, n, zahlen, quote: n ? zahlen.weiter / n : null, gemessen: n >= WIRKUNG_MINDEST, i };
  });
  antworten.sort((x, y) => (x.gemessen === y.gemessen ? (x.gemessen ? (y.quote! - x.quote!) || (y.n - x.n) : x.i - y.i) : x.gemessen ? -1 : 1));
  const f = { ...leereWirkung(), ...(wirkung[wirkungKennung(art, FREI)] ?? {}) };
  const frei = { ...f, n: f.weiter + f.offen + f.abgelehnt };
  return { antworten: antworten.map(({ i: _i, ...r }) => r), frei, gesamt: antworten.reduce((s, a) => s + a.n, 0) + frei.n };
}

const prozent = (q: number) => `${Math.round(q * 100)} %`;

/** Text für Manni (rein): nur eigene Bibliotheks-Sätze und Zahlen — ohne Daten der ehrliche Satz, keine erfundene Quote. */
export function wirkungZeilen(name: string, b: ReturnType<typeof antwortenBewerten>): string[] {
  if (!b.gesamt) return [`WAS BISHER WIRKTE (${name}): noch keine gemessenen Gespräche — gemessen wird, sobald Gespräche mit diesem Einwand ausgewertet sind (gespraech_auswerten). Die Vorschläge sind noch nicht erprobt.`];
  const gemessen = b.antworten.filter(a => a.gemessen);
  const zeilen = [`WAS BISHER WIRKTE (${name}) · ${b.gesamt} ausgewertete Gespräche mit diesem Einwand · „ging weiter“ = danach nächster Schritt bzw. Interesse · gemessen ab ${WIRKUNG_MINDEST} Gesprächen je Antwort`];
  if (gemessen.length) zeilen.push(...gemessen.map((a, i) => `${i + 1}. ${prozent(a.quote!)} ging weiter (${a.zahlen.weiter} von ${a.n}; offen ${a.zahlen.offen}, abgelehnt ${a.zahlen.abgelehnt}): ${a.text}`));
  else zeilen.push(`Noch keine Antwort mit mindestens ${WIRKUNG_MINDEST} Gesprächen — zu wenig Daten für eine Rangfolge.`);
  const wenig = b.antworten.filter(a => !a.gemessen && a.n);
  if (wenig.length) zeilen.push(`Zu wenig Daten (unter ${WIRKUNG_MINDEST}): ${wenig.map(a => `${a.n}× „${a.text.slice(0, 60)}${a.text.length > 60 ? '…' : ''}“ (${a.zahlen.weiter} ging weiter)`).join(' · ')}`);
  if (b.frei.n) zeilen.push(`In eigenen Worten geantwortet (keinem Satz der Bibliothek zuzuordnen): ${b.frei.n}×, davon ${b.frei.weiter} ging weiter${b.frei.n >= WIRKUNG_MINDEST ? ` (${prozent(b.frei.weiter / b.frei.n)})` : ''}.`);
  return zeilen;
}

/** Montag der Woche eines Tages (YYYY-MM-DD, kalendarisch). */
export function wochenStart(tag: string): string {
  const d = new Date(`${tag}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wt);
  return d.toISOString().slice(0, 10);
}
