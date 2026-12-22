// ─── „Morgen mit Manni“ — Regeln (22.12., MANNI_5X_PLAN.md › A4) — rein, Server UND Browser ──────────────────────────────────────────────
// EIN ruhiger Morgen-Ablauf in Schritten, die Manni nacheinander auf der Bühne öffnet. Je Bereich eine eigene Art mit fester Kennung:
//   Business (`morgen`)        welt → tag → sales (Sales-Top-3) → freigaben → abschluss
//   Privat   (`morgen-privat`) welt → tag → routinen → familie → freigaben → abschluss
// Streng getrennt: der Business-Morgen kennt keinen Privat-Schritt (Routinen, Familie), der Privat-Morgen keinen Vertrieb — die Zahlen liest je Bereich
// NUR die eigene Leserliste der Art (lib/ablauf/arten/morgen.ts). Hier stehen nur Schritte, Sätze und die Regel „einmal am Tag anbieten“.
// Alles hier sind Zahlen, eigene Kapitelnamen und Orte aus dem eigenen Orts-Verzeichnis — nie Überschriften (Text Dritter), nie Namen, nie Beträge.
// Börse nur als Lage (Zahl der Meldungen, Ton) — nie eine Anlageempfehlung.

import type { AblaufAnfang, AblaufBereich } from './typen';

export const MORGEN_ART = 'morgen';
export const MORGEN_PRIVAT_ART = 'morgen-privat';
export const morgenArtFuer = (b: AblaufBereich): string => (b === 'privat' ? MORGEN_PRIVAT_ART : MORGEN_ART);
export const istMorgenArt = (art: unknown): boolean => art === MORGEN_ART || art === MORGEN_PRIVAT_ART;

export const MORGEN = {
  abschluss: 'abschluss',
  /** Angeboten wird nur morgens (Berliner Stunde ab … bis vor …). */
  abStunde: 4,
  bisStunde: 12,
  /** Höchstens so viele Vertriebs-Handgriffe im Schritt „Sales-Top-3“. */
  salesMax: 3,
} as const;

/** Die Schritte je Bereich in ihrer Reihenfolge (Kennungen fest — sie stehen in gespeicherten Abläufen). */
export const MORGEN_SCHRITTE: Readonly<Record<AblaufBereich, readonly string[]>> = {
  business: ['welt', 'tag', 'sales', 'freigaben', MORGEN.abschluss],
  privat: ['welt', 'tag', 'routinen', 'familie', 'freigaben', MORGEN.abschluss],
};
/** Nur Business bzw. nur Privat — der Wächter prüft, dass sie nie im anderen Bereich auftauchen. */
export const NUR_BUSINESS_SCHRITTE: readonly string[] = ['sales'];
export const NUR_PRIVAT_SCHRITTE: readonly string[] = ['routinen', 'familie'];

/** Bühne je Schritt (feste Seiten der Seitenliste lib/make-one/seiten.ts). „welt“ hat keine Seite: die Erde in der Ruhe zeigt das Welt-Briefing. */
export const MORGEN_SEITEN: Readonly<Record<string, string>> = { tag: 'heute', sales: 'followup', routinen: 'routinen', familie: 'familie', freigaben: 'stapel' };

// ── Zahlen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface MorgenKapitel { id: string; titel: string; meldungen: number; ton: 'ruhig' | 'achtung'; ort: string | null }
export interface MorgenWelt { kapitel: MorgenKapitel[]; geholt: string | null }
export interface MorgenTag {
  termine: number; ersterUhr: string | null; ueberfaellig: number; heuteFaellig: number; kritisch: number;
  top3: 'festgelegt' | 'vorschlag' | 'keine'; fokus: boolean; freigaben: number;
}
export interface MorgenSales { followups: number; termine: number; angeboteOhneSchritt: number; neueLeads: number; dealsRot: number; dealsGelb: number }
export interface MorgenRoutinen { offen: number; gesamt: number }
export interface MorgenFamilie { datesHeute: number; tageBald: number; vereinbarungenFaellig: number }

export type MorgenZahlen =
  | { bereich: 'business'; welt: MorgenWelt; tag: MorgenTag; sales: MorgenSales | null }
  | { bereich: 'privat'; welt: MorgenWelt; tag: MorgenTag; routinen: MorgenRoutinen | null; familie: MorgenFamilie | null };

export interface SalesGriff { was: keyof MorgenSales; anzahl: number; satz: string; ablauf: string }

/** Rein: die Sales-Top-3 in fester Reihenfolge der Dringlichkeit — fällige Follow-ups, rote Deals, Termine, Angebote ohne Schritt, neue Leads; 0 fällt weg. */
export function salesTop3(s: MorgenSales | null): SalesGriff[] {
  if (!s) return [];
  const alle: SalesGriff[] = [
    { was: 'followups', anzahl: s.followups, satz: `${s.followups} Follow-ups fällig`, ablauf: 'followup-runde' },
    { was: 'dealsRot', anzahl: s.dealsRot, satz: `${s.dealsRot} Deals in Gefahr (rot)`, ablauf: 'pipeline-review' },
    { was: 'termine', anzahl: s.termine, satz: `${s.termine} Termine heute vorbereiten`, ablauf: 'termin-vorbereiten' },
    { was: 'angeboteOhneSchritt', anzahl: s.angeboteOhneSchritt, satz: `${s.angeboteOhneSchritt} offene Angebote ohne nächsten Schritt`, ablauf: 'angebote-runde' },
    { was: 'neueLeads', anzahl: s.neueLeads, satz: `${s.neueLeads} neue Leads qualifizieren`, ablauf: 'qualifizierung-runde' },
  ];
  return alle.filter(h => Number.isFinite(h.anzahl) && h.anzahl > 0).slice(0, MORGEN.salesMax);
}

const kapitelText = (w: MorgenWelt): string => (w.kapitel.length
  ? `${w.kapitel.length} Kapitel · ${w.kapitel.map(k => k.titel).join(' · ')}${w.kapitel.some(k => k.ton === 'achtung') ? ' · Weltlage angespannt' : ''}`
  : 'noch keine Meldungen geholt');

const tagText = (t: MorgenTag): string =>
  `${t.termine} Termine${t.ersterUhr ? ` · erster ${t.ersterUhr}` : ''} · Fokus ${t.fokus ? 'gesetzt' : 'offen'} · Top 3 ${t.top3 === 'festgelegt' ? 'festgelegt' : t.top3 === 'vorschlag' ? 'vorgeschlagen' : 'leer'}`;

/** Rein (getestet): die Schritte aus den Zahlen — die Reihenfolge kommt aus `MORGEN_SCHRITTE`, nie aus den Zahlen. */
export function morgenSchritte(z: MorgenZahlen): AblaufAnfang['schritte'] {
  const s: AblaufAnfang['schritte'] = [];
  for (const id of MORGEN_SCHRITTE[z.bereich]) {
    const ziel = MORGEN_SEITEN[id] ? { ziel: { seite: MORGEN_SEITEN[id] } } : {};
    if (id === 'welt') s.push({ id, titel: 'Welt', zusatz: kapitelText(z.welt) });
    else if (id === 'tag') s.push({ id, titel: 'Dein Tag', zusatz: tagText(z.tag), ...ziel });
    else if (id === 'sales' && z.bereich === 'business') {
      const g = salesTop3(z.sales);
      s.push({ id, titel: 'Sales-Top-3', zusatz: z.sales === null ? 'Vertrieb gerade nicht lesbar' : g.length ? g.map(x => x.satz).join(' · ') : 'nichts drängt im Vertrieb', ...ziel });
    } else if (id === 'routinen' && z.bereich === 'privat') {
      s.push({ id, titel: 'Routinen', zusatz: z.routinen === null ? 'Zahl nur mit Einwilligung „An die KI geben“' : z.routinen.gesamt ? `${z.routinen.offen} von ${z.routinen.gesamt} offen` : 'heute keine fällig', ...ziel });
    } else if (id === 'familie' && z.bereich === 'privat') {
      const f = z.familie;
      s.push({ id, titel: 'Familie', zusatz: f === null ? 'Zahl nur mit KI-Bereich „Familie“' : `${f.datesHeute} Dates heute · ${f.tageBald} wichtige Tage in 7 Tagen · ${f.vereinbarungenFaellig} Vereinbarungen fällig`, ...ziel });
    } else if (id === 'freigaben') s.push({ id, titel: 'Freigaben', zusatz: z.tag.freigaben ? `${z.tag.freigaben} warten auf dein Ja` : 'keine offene Karte', ...ziel });
    else if (id === MORGEN.abschluss) s.push({ id, titel: 'Abschluss', zusatz: 'Morgen abschließen' });
  }
  return s;
}

// ── Einmal am Tag anbieten ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface MorgenAngebotEingabe {
  bereich: AblaufBereich;
  /** Berliner Tag (YYYY-MM-DD) und Stunde (0–23). */
  heute: string;
  stunde: number;
  /** Die Abläufe der Person im Bereich (laufende und zuletzt beendete) — `startTag` = Berliner Tag des Starts. */
  ablaeufe: readonly { art: string; startTag: string; zustand: string }[];
  /** Tag, an dem die Person „Heute nicht“ gesagt hat (nur Merker im Gerät). */
  neinAm?: string | null;
}

/**
 * Rein (getestet): Soll Vision Control den Morgen anbieten? Nur morgens, nur wenn heute in DIESEM Bereich noch kein Morgen gestartet wurde (egal wie
 * er endete), nie, solange schon ein Ablauf läuft (nicht aufdrängen), nie nach „Heute nicht“ am selben Tag. Gestartet wird erst per Klick.
 */
export function morgenAnbieten(e: MorgenAngebotEingabe): boolean {
  if (!Number.isFinite(e.stunde) || e.stunde < MORGEN.abStunde || e.stunde >= MORGEN.bisStunde) return false;
  if (e.neinAm && e.neinAm === e.heute) return false;
  const art = morgenArtFuer(e.bereich);
  if (e.ablaeufe.some(a => a.art === art && a.startTag === e.heute)) return false;
  if (e.ablaeufe.some(a => a.zustand === 'laeuft' || a.zustand === 'wartet')) return false;
  return true;
}

/** Merker „Heute nicht“ im Gerät — je Bereich (der Server bleibt die Wahrheit über gestartete Abläufe). */
export const morgenNeinSchluessel = (b: AblaufBereich): string => `make-morgen-nein-${b}`;
