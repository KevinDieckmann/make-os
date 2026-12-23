// ─── Vision Control › Karten zum Ja — rein, client-sicher (Audit 18.12.) ─────────────────────────────────────────────────────────────
// EINE Form für Karten im Dock (links) und in den Freigaben (rechts): was passiert (`vorschlagAnzeige`: Titel · Was · Wofür · Bezug-Link),
// die volle `nachher`-Zeile (Betrag, Empfänger stehen dort) und ein Chip aus der Wirkung (`v.rechte` bzw. `eingabe.wirkung`): „geht nach außen“,
// „Geld – nicht rückgängig“, „Löschen“. Gerechnet wird hier nichts Neues — nur zusammengesetzt, was der Server liefert.
// Entscheiden: IMMER mit `stand` und `per` ('klick' für Knöpfe, 'wort' für gesprochenes/getipptes „ja“/„alle“). Der Server verlangt den Stand bei
// geld/aussen/loeschen und lehnt `per: 'wort'` dort mit 409 ab — `perKlickNoetig` erkennt das, die Oberfläche zeigt `PER_KLICK_TEXT`.

import { vorschlagAnzeige, type VorschlagAnzeige } from '@/lib/manni/vorschlag-anzeige';
import { jaPerWortVorschlag } from '@/lib/manni/ja';
import { prozessBildAus, type ProzessBild } from '@/lib/manni/arbeit-prozess';

export type KartenZustand = 'offen' | 'frei' | 'nein' | 'arbeit' | 'fehlgeschlagen';
export type KartenWirkung = 'aussen' | 'geld' | 'loeschen' | 'intern';
export type Per = 'wort' | 'klick';

export interface Karte {
  id: string;
  titel: string;
  nachher: string;
  anzeige: VorschlagAnzeige;
  wirkung: KartenWirkung | null;
  stand?: string;
  nurKlick?: true;
  sammel?: true;
  /** Bereich fehlt → erst „Bereich wählen“ (Server 409 `bereich-fehlt`). */
  ohneBereich?: true;
  zustand: KartenZustand;
  meldung?: string;
  /** Nach einer internen Freigabe: kurz „Rückgängig“ (bis zu diesem Zeitpunkt, ms). */
  rueckgaengigBis?: number;
  /** Werkzeug, das die Karte vorbereitet hat — nur zur Zuordnung an den Arbeitsschritt (23.12.), nie angezeigt. */
  werkzeug?: string;
  /** Baut die Karte einen Ablauf, sein Bild (23.12., lib/manni/arbeit-prozess.ts — nur feste Knotentexte). */
  prozess?: ProzessBild;
}

/** Was der Stapel (`GET /api/manni/stapel`) je Vorschlag liefert — nur die Felder, die die Karte braucht. */
export interface StapelZeile {
  id: string; titel?: string; nachher?: string; vorher?: string; anlass?: string; quelle?: 'gespraech' | 'lauf'; zeit?: string; status?: string; stand?: string;
  bereich?: string; sammel?: unknown; fremdGelesen?: unknown; rechte?: unknown; werkzeug?: unknown; gruppe?: unknown; beispiel?: unknown;
  bezug?: { art: string; id: string } | null; eingabe?: Record<string, unknown> | null;
}

/** Die Wirkung einer Karte: Rechteklasse des Vertrags, sonst die Marke in der Eingabe. Unbekannt → null (kein Chip). */
export function wirkungVon(v: Pick<StapelZeile, 'rechte' | 'eingabe'>): KartenWirkung | null {
  const w = typeof v.rechte === 'string' ? v.rechte : typeof v.eingabe?.wirkung === 'string' ? v.eingabe.wirkung : '';
  return w === 'aussen' || w === 'geld' || w === 'loeschen' || w === 'intern' ? w : null;
}

/** Text und Bedeutung des Chips — „intern“ bekommt keinen (der Normalfall braucht kein Etikett). */
export const WIRKUNG_CHIP: Readonly<Record<Exclude<KartenWirkung, 'intern'>, { text: string; art: 'achtung' | 'kritisch' }>> = {
  aussen: { text: 'geht nach außen', art: 'achtung' },
  geld: { text: 'Geld – nicht rückgängig', art: 'kritisch' },
  loeschen: { text: 'Löschen', art: 'kritisch' },
};

/** Eine Stapel-Zeile als Karte (offen). */
export function karteAus(v: StapelZeile): Karte {
  const anzeige = vorschlagAnzeige(v);
  return {
    id: v.id,
    titel: anzeige.titel,
    nachher: typeof v.nachher === 'string' ? v.nachher : '',
    anzeige,
    wirkung: wirkungVon(v),
    ...(v.stand ? { stand: v.stand } : {}),
    ...(jaPerWortVorschlag(v) ? {} : { nurKlick: true as const }),
    ...(v.sammel === true ? { sammel: true as const } : {}),
    ...(v.bereich ? {} : { ohneBereich: true as const }),
    ...(typeof v.werkzeug === 'string' && /^[a-z0-9_]{1,80}$/.test(v.werkzeug) ? { werkzeug: v.werkzeug } : {}),
    ...(prozessBildAus(v) ? { prozess: prozessBildAus(v)! } : {}),
    zustand: 'offen',
  };
}

/** Nur intern Wirkendes bekommt nach der Freigabe kurz „Rückgängig“ (Geld, Außen, Löschen lassen sich nicht still zurücknehmen). */
export const KARTE_RUECKNAHME_MS = 12_000;
export const darfRueckgaengig = (k: Pick<Karte, 'wirkung'>): boolean => k.wirkung === null || k.wirkung === 'intern';

/** Der Körper der Entscheidung — Stand IMMER mit, `per` sagt, wie entschieden wurde. */
export function entscheidKoerper(k: Pick<Karte, 'id' | 'stand'>, entscheidung: 'freigeben' | 'ablehnen', per: Per): Record<string, unknown> {
  return { id: k.id, entscheidung, per, ...(k.stand ? { stand: k.stand } : {}) };
}

export const PER_KLICK_TEXT = 'Geld oder Außenwirkung bitte per Klick freigeben.';

/** Lehnt der Server ein „ja“ per Wort ab, weil die Karte einen Klick braucht? (409, nicht „schon entschieden“, nicht „veraltet“.) */
export function perKlickNoetig(status: number, per: Per, d: { error?: unknown; code?: unknown; nurKlick?: unknown }): boolean {
  if (status !== 409 || per !== 'wort') return false;
  if (d.nurKlick === true || d.code === 'per-klick' || d.code === 'nur-klick') return true;
  const e = typeof d.error === 'string' ? d.error : '';
  return /klick/i.test(e) && !/schon entschieden/i.test(e);
}

// ── Durcharbeiten per Taste (19.12., Bewertung „Tempo der Freigaben“) ─────────────────────────────────────────────────────────────────
// J = Ja, N = Nein auf der fokussierten Karte — aber NIE auf einer Karte mit Klick-Pflicht. Die Regel ist dieselbe wie beim Ja per Wort
// (lib/manni/freigabe-schutz.ts, lib/manni/ja.ts): Geld, Außenwirkung und Löschen gibt nur der Klick frei, ebenso jede Karte, die nach fremdem
// Text entstand (`nurKlick`). Dort bleibt es beim Knopf bzw. ⌘↵ wie bisher. Zusätzlich geht die Taste als `per: 'wort'` an den Server — er lehnt
// sie bei Klick-Pflicht selbst ab (409 `nur-klick`), auch wenn die Karte ihre Wirkung nicht kennt (Rechteklasse aus dem Vertrag des Werkzeugs).

/** Braucht diese Karte den ausdrücklichen Klick (bzw. ⌘↵)? Geld · nach außen · Löschen · nach fremdem Text entstanden. */
export const klickPflicht = (k: Pick<Karte, 'wirkung' | 'nurKlick'>): boolean => !!k.nurKlick || (!!k.wirkung && k.wirkung !== 'intern');

/** Wie eine Taste entscheidet: nie als Klick — der Server prüft die Klick-Pflicht damit selbst noch einmal. */
export const TASTE_PER: Per = 'wort';

export interface TastenDruck { key: string; metaKey?: boolean; ctrlKey?: boolean; altKey?: boolean; repeat?: boolean }

/**
 * Was J bzw. N auf dieser Karte tut — oder null (dann tut die Taste nichts). Null bei: Klick-Pflicht · nicht mehr offen · Bereich fehlt
 * (erst Business/Privat wählen) · gehaltener Taste (`repeat` — sonst liefe ein gehaltenes J durch den ganzen Stapel) · ⌘/Strg/Alt dazu.
 */
export function tasteFuerKarte(e: TastenDruck, k: Pick<Karte, 'wirkung' | 'nurKlick' | 'zustand' | 'ohneBereich'>): 'freigeben' | 'ablehnen' | null {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return null;
  const t = e.key.length === 1 ? e.key.toLowerCase() : '';
  if (t !== 'j' && t !== 'n') return null;
  if (k.zustand !== 'offen' || k.ohneBereich || klickPflicht(k)) return null;
  return t === 'j' ? 'freigeben' : 'ablehnen';
}

/** Die nächste offene Karte nach der gerade entschiedenen — erst die folgenden, dann von vorn; keine mehr → null. */
export function naechsteOffene(karten: readonly Pick<Karte, 'id' | 'zustand'>[], nach: string): string | null {
  const i = karten.findIndex(k => k.id === nach);
  const reihe = i < 0 ? karten : [...karten.slice(i + 1), ...karten.slice(0, i)];
  return reihe.find(k => k.zustand === 'offen' && k.id !== nach)?.id ?? null;
}
