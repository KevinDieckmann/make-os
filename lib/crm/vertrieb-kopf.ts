// ─── Vertriebs-Seiten: Kopfzeile „Antwort zuerst“ und der laufende Manni-Ablauf (18.12., Paket D2, VISION_CONTROL_PLAN.md › Etappe 6) ──────
// Rein und client-sicher. Oben auf Power Hour, Deals, Kontakt-Akte und Angebote stehen HÖCHSTENS drei Zahlen: eine große (`haupt`, Baustein
// `EineZahl`) und bis zu zwei daneben. Gerechnet wird hier nichts Neues, wo es eine Rechnung schon gibt — die Seiten reichen ihre vorhandenen
// Werte herein (Prognose, nächster Schritt, Verlauf, Angebots-Summen, Win/Loss). Neu sind nur zwei Zählungen: „nächste Schritte fällig“ (offene
// Deals mit Schritt ≤ heute) und „wartet auf Antwort“ (gestellt seit ≥ NACHFASSEN_WERKTAGE Werktagen).
// Läuft ein Ablauf über /api/manni/ablauf (Power Hour, Follow-up-Runde, Pipeline-Review …), sagt `ablaufAufSeite`, ob er diese Seite betrifft und
// welcher Datensatz gerade dran ist — die Seite hebt ihn dezent hervor. Der Bestand eines Ablaufs trägt nur Kennungen; Namen löst die Seite selbst auf.

import type { Ablauf, AblaufSchritt, SchrittZustand } from '@/lib/ablauf/typen';
import type { Angebot, Chance } from '@/lib/crm/typen';
import { angebotSummen, euroCent, NACHFASSEN_WERKTAGE, werktagePlus } from '@/lib/crm/angebote';
import { winLoss } from '@/lib/crm/deal-auswertung';
import { tagVon } from '@/lib/zeit';
import type { VertriebKopfSchluessel } from '@/lib/erklaerungen/vertrieb';

export type VertriebSeite = 'powerhour' | 'pipeline' | 'akte' | 'angebote';
export type KachelTon = 'gut' | 'achtung' | 'kritisch';

export interface KopfKachel { id: VertriebKopfSchluessel; wort: string; wert: string; unter?: string; ton?: KachelTon }
/** Höchstens drei Zahlen: eine große, bis zu zwei daneben. */
export interface VertriebKopfDaten { haupt: KopfKachel; neben: KopfKachel[] }
export const KOPF_MAX = 3;

const kopf = (haupt: KopfKachel, ...neben: KopfKachel[]): VertriebKopfDaten => ({ haupt, neben: neben.slice(0, KOPF_MAX - 1) });
const zahl = (n: number) => n.toLocaleString('de-DE');
/** „1.234 €“ ohne Cent (Kopfzahl) — Beträge sind Euro-Dezimalzahlen wie im Rechenkern. */
export const euroKurz = (eur: number) => `${Math.round(eur).toLocaleString('de-DE')} €`;
const tagKurz = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.`;
const tageZwischen = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 864e5);
/** „heute“, „gestern“, „vor 5 T.“, „in 3 T.“ bzw. das Datum. */
export function relativ(tag: string, heute: string): string {
  // 23.12.: auch ein Zeitstempel („Letzte Berührung“) zählt nach seinem Berliner Tag — nie die Rohform zeigen.
  if (/^\d{4}-\d{2}-\d{2}T/.test(tag)) tag = tagVon(tag);
  const d = tageZwischen(heute, tag);
  if (!Number.isFinite(d)) return tag;
  if (d === 0) return 'heute';
  if (d === -1) return 'gestern';
  if (d === 1) return 'morgen';
  if (d < 0 && d > -60) return `vor ${-d} T.`;
  if (d > 0 && d < 60) return `in ${d} T.`;
  return tagKurz(tag);
}

// ── Der laufende Ablauf auf einer Seite ─────────────────────────────────────────────────────────────────────────────────────────────────────
/** Welche Ablauf-Arten eine Seite betreffen — bzw. welche Datensatz-Art (Ziel des Schritts) auf ihr steht. */
export const SEITE_ABLAEUFE: Readonly<Record<VertriebSeite, { arten: readonly string[]; ziele: readonly string[] }>> = {
  powerhour: { arten: ['power-hour'], ziele: [] },
  pipeline: { arten: ['pipeline-review'], ziele: ['deal'] },
  akte: { arten: [], ziele: ['kontakt'] },
  angebote: { arten: [], ziele: ['angebot'] },
};

export interface AblaufAufSeite {
  ablaufId: string; art: string; titel: string;
  schritt: string; zusatz?: string; zustand: SchrittZustand;
  /** 1-basiert, und die Zahl aller Schritte. */
  nummer: number; gesamt: number;
  /** Kennung des Datensatzes, der gerade dran ist (Kontakt, Deal, Angebot) — falls der Schritt eine hat. */
  kennung?: string;
}

/** Der aktuelle Schritt eines Ablaufs — nur solange er läuft bzw. auf ein Ja wartet. */
export function aktuellerSchritt(a: Pick<Ablauf, 'zustand' | 'schritte' | 'stelle'> | null | undefined): AblaufSchritt | null {
  if (!a || (a.zustand !== 'laeuft' && a.zustand !== 'wartet')) return null;
  return a.stelle >= 0 && a.stelle < a.schritte.length ? a.schritte[a.stelle] : null;
}

/**
 * Betrifft der Ablauf diese Seite? Ja, wenn seine Art zur Seite gehört oder der aktuelle Schritt einen Datensatz ihrer Art zeigt. Mit `kennung`
 * (Akte, ein offenes Angebot) nur, wenn der Schritt GENAU diesen Datensatz zeigt — sonst wäre der Hinweis auf jeder Akte.
 */
export function ablaufAufSeite(a: Pick<Ablauf, 'id' | 'art' | 'titel' | 'zustand' | 'schritte' | 'stelle'> | null | undefined, seite: VertriebSeite, kennung?: string | null): AblaufAufSeite | null {
  const s = aktuellerSchritt(a);
  if (!a || !s) return null;
  const regel = SEITE_ABLAEUFE[seite];
  const zielPasst = !!s.ziel && regel.ziele.includes(s.ziel.seite);
  const artPasst = regel.arten.includes(a.art);
  if (kennung) { if (!zielPasst || s.ziel?.kennung !== kennung) return null; }
  else if (!artPasst && !zielPasst) return null;
  return {
    ablaufId: a.id, art: a.art, titel: a.titel, schritt: s.titel, ...(s.zusatz ? { zusatz: s.zusatz } : {}), zustand: s.zustand,
    nummer: a.stelle + 1, gesamt: a.schritte.length, ...(s.ziel?.kennung ? { kennung: s.ziel.kennung } : {}),
  };
}

/** Ein Satz für den Hinweis: „Manni führt die Power Hour · Schritt 3 von 13 · Karte 3 (Pflege)“. */
export function ablaufSatz(h: AblaufAufSeite): string {
  const warten = h.zustand === 'wartet_ja' ? ' · wartet auf dein Ja' : '';
  return `${h.titel} · Schritt ${h.nummer} von ${h.gesamt} · ${h.schritt}${h.zusatz ? ` (${datumeKurz(h.zusatz)})` : ''}${warten}`;
}

/** ISO-Tage in einem Anzeigesatz deutsch kurz („fällig 2026-12-20“ → „fällig 20.12.“) — nur Anzeige, der Ablauf speichert weiter ISO. */
export const datumeKurz = (text: string) => text.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (_m, _j, m, t) => `${t}.${m}.`);

// ── Power Hour ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface PhKarteKurz { id: string; name: string; kategorie?: string }
/** Ergebnisse von heute: abgeschlossene Sitzungen des Tages plus die laufende (noch nicht gespeicherte). */
export function erledigtHeute(sitzungen: readonly { datum: string; karten: readonly { ergebnis?: string }[] }[], heute: string, laufend = 0): number {
  return sitzungen.filter(s => s.datum === heute).reduce((n, s) => n + s.karten.filter(k => !!k.ergebnis).length, 0) + laufend;
}
/** „42:07“ bzw. „0:00“. */
export const restText = (ms: number) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function powerHourKopf(e: {
  karten: readonly PhKarteKurz[]; erledigt: number; minuten: number;
  /** Laufende Power Hour der Seite: Index der aktuellen Karte und Restzeit in ms. */
  fokus?: { index: number; restMs: number } | null;
  /** Karte, die der laufende Manni-Ablauf gerade zeigt. */
  ablaufKennung?: string | null;
  nurLesen?: boolean;
}): VertriebKopfDaten {
  const vomAblauf = e.ablaufKennung ? e.karten.find(k => k.id === e.ablaufKennung) : undefined;
  const dran = vomAblauf ?? (e.fokus ? e.karten[e.fokus.index] : e.karten[0]);
  const pos = dran ? e.karten.indexOf(dran) + 1 : 0;
  return kopf(
    { id: 'ph.dran', wort: e.nurLesen ? 'Dran auf dieser Liste' : 'Wer ist dran', wert: dran ? dran.name : 'niemand', unter: dran ? `Karte ${pos} von ${e.karten.length}${dran.kategorie ? ` · ${dran.kategorie}` : ''}` : 'Heute liegt keine Karte bereit.' },
    { id: 'ph.erledigt', wort: 'Erledigt heute', wert: zahl(e.erledigt), unter: e.erledigt === 1 ? 'Ergebnis festgehalten' : 'Ergebnisse festgehalten', ...(e.erledigt > 0 ? { ton: 'gut' as const } : {}) },
    e.fokus
      ? { id: 'ph.rest', wort: 'Restzeit', wert: restText(e.fokus.restMs), unter: 'Power Hour läuft', ...(e.fokus.restMs <= 5 * 60_000 ? { ton: 'achtung' as const } : {}) }
      : { id: 'ph.rest', wort: 'Restzeit', wert: `${e.minuten}:00`, unter: e.karten.length ? 'bereit — eine Stunde' : 'keine Karte' },
  );
}

// ── Deals / Pipeline ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Offene Deals, deren nächster Schritt heute fällig oder überfällig ist. */
export function faelligeSchritte(chancen: readonly Pick<Chance, 'stufe' | 'naechsterSchritt'>[], offeneStufen: readonly string[], heute: string): number {
  return chancen.filter(c => offeneStufen.includes(c.stufe) && !!c.naechsterSchritt?.datum && c.naechsterSchritt.datum <= heute).length;
}

export function pipelineKopf(e: { gewichtet: number; offen: number; chancen: readonly Chance[]; offeneStufen: readonly string[]; heute: string; ohneSchritt: number }): VertriebKopfDaten {
  const faellig = faelligeSchritte(e.chancen, e.offeneStufen, e.heute);
  const verloren = winLoss([...e.chancen], e.heute, 30).verloren;
  return kopf(
    { id: 'pipe.gewichtet', wort: 'Gewichteter Wert', wert: euroKurz(e.gewichtet), unter: `${euroKurz(e.offen)} offen, gewichtet mit der Stufen-Wahrscheinlichkeit` },
    { id: 'pipe.faellig', wort: 'Nächste Schritte fällig', wert: zahl(faellig), unter: e.ohneSchritt ? `dazu ${e.ohneSchritt} ohne nächsten Schritt` : 'heute oder überfällig', ...(faellig || e.ohneSchritt ? { ton: 'achtung' as const } : {}) },
    { id: 'pipe.verloren', wort: 'Verloren · 30 Tage', wert: zahl(verloren), unter: verloren === 1 ? 'Deal mit Grund geschlossen' : 'Deals mit Grund geschlossen' },
  );
}

// ── Kontakt-Akte ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function akteKopf(e: { heute: string; naechster?: { text: string; datum: string }; zuletzt?: string; eintraege: number; offeneDeals: number; dealWertJahr: number; aktivesMandat: boolean }): VertriebKopfDaten {
  const ueber = !!e.naechster && e.naechster.datum < e.heute;
  return kopf(
    e.naechster
      ? { id: 'akte.naechster', wort: 'Nächster Schritt', wert: relativ(e.naechster.datum, e.heute), unter: e.naechster.text, ...(ueber ? { ton: 'kritisch' as const } : {}) }
      : { id: 'akte.naechster', wort: 'Nächster Schritt', wert: 'keiner', unter: 'Ohne Schritt verliert sich die Person — einen mit Datum festhalten.', ton: 'achtung' },
    { id: 'akte.zuletzt', wort: 'Letzte Berührung', wert: e.zuletzt ? relativ(e.zuletzt, e.heute) : 'noch keine', unter: e.eintraege ? `${e.eintraege} ${e.eintraege === 1 ? 'Eintrag' : 'Einträge'} im Verlauf` : 'Verlauf leer' },
    e.offeneDeals
      ? { id: 'akte.deal', wort: 'Deal-Stand', wert: `${e.offeneDeals} offen`, unter: e.dealWertJahr ? `${euroKurz(e.dealWertJahr)} im Jahr` : 'ohne Wert', ton: 'gut' }
      : { id: 'akte.deal', wort: 'Deal-Stand', wert: e.aktivesMandat ? 'Mandat aktiv' : 'kein Deal', ...(e.aktivesMandat ? { ton: 'gut' as const } : {}) },
  );
}

// ── Angebote ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
type AngebotKurz = Pick<Angebot, 'status' | 'positionen' | 'gestelltAm' | 'archiviertAm'> & { absender?: { kleinunternehmer?: boolean } };
/** Gestellt und seit mindestens NACHFASSEN_WERKTAGE Werktagen beim Kunden. */
export const wartetAufAntwort = (a: Pick<Angebot, 'status' | 'gestelltAm'>, heute: string) => a.status === 'gestellt' && !!a.gestelltAm && werktagePlus(tagVon(a.gestelltAm), NACHFASSEN_WERKTAGE) <= heute;

export function angeboteKopf(angebote: readonly AngebotKurz[], heute: string): VertriebKopfDaten {
  const offen = angebote.filter(a => !a.archiviertAm && a.status === 'gestellt');
  const wert = offen.reduce((s, a) => s + angebotSummen(a, { kleinunternehmer: !!a.absender?.kleinunternehmer }).gesamt.netto, 0);
  const wartet = offen.filter(a => wartetAufAntwort(a, heute)).length;
  return kopf(
    { id: 'ang.offen', wort: 'Offene Angebote', wert: zahl(offen.length), unter: offen.length ? 'beim Kunden, noch ohne Antwort' : 'Kein Angebot beim Kunden.' },
    { id: 'ang.wert', wort: 'Wert · netto', wert: euroCent(wert).replace(/,00\s?€$/, ' €'), unter: 'Summe der offenen Angebote' },
    { id: 'ang.wartet', wort: 'Wartet auf Antwort', wert: zahl(wartet), unter: `seit ${NACHFASSEN_WERKTAGE} Werktagen oder länger`, ...(wartet ? { ton: 'achtung' as const } : {}) },
  );
}
