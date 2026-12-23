// ─── Warum gewinnen/verlieren wir Deals? (23.12., Manni führt den Vertrieb) — rein, nur gezählt, nichts erfunden ──────────────────────────────
// Grundlage ist das VORHANDENE Feld `Chance.grund` (Pflicht bei verloren/geparkt, `wechsleStufe`; bei gewonnen optional — gesetzt über
// `crm_vorschlag` `deal_aendern` mit `grund` bzw. die Deal-Akte). Kein neues Feld, kein neuer Bestand.
// Gezählt wird je Grund-Art: ein Grund, der mit einem festen Wert beginnt („Zeitpunkt — erst 2027“ zählt als „Zeitpunkt“), zählt dort; freie Texte
// zählen gesammelt als „anderer Grund“ (der Wortlaut geht nie an das Modell — er könnte Namen tragen). Entschieden = derselbe Tag wie `winLoss`.

import { tagVon } from '@/lib/zeit';
import type { Chance } from './typen';
import { VERLUSTGRUENDE, gesamtwert } from './pipeline';

/** Die Stellschrauben — an EINER Stelle. */
export const DEAL_GRUENDE = {
  /** Zeitraum der Auswertung in Tagen (Vorgabe). */
  tage: 365,
  tageMax: 1095,
  /** Ab so vielen entschiedenen Deals mit Grund nennt die Antwort einen „häufigsten Grund“ (darunter nur die Zahlen). */
  mindestens: 3,
} as const;

/** Feste Gewinngründe (Vorschläge an der Karte „Warum gewonnen?“) — eigene Werte bleiben als „anderer Grund“ gezählt. */
export const GEWINNGRUENDE = ['Empfehlung', 'Passende Lösung', 'Preis-Leistung', 'Vertrauen', 'Schnelligkeit', 'Referenzen', 'Kompetenz', 'Bestehende Beziehung'] as const;

export const ANDERER_GRUND = 'anderer Grund';
export const OHNE_GRUND = 'ohne Grund';

export interface GrundZahl { grund: string; anzahl: number; wert: number }
export interface DealGruende {
  tage: number;
  gewonnen: { anzahl: number; gruende: GrundZahl[]; ohneGrund: number };
  verloren: { anzahl: number; gruende: GrundZahl[]; ohneGrund: number };
}

const tage = (a: string, b: string) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);

/** Tag der Entscheidung (letzter Eintrag gewonnen/verloren, sonst die letzte Änderung) — wie `winLoss`. Rein. */
export function entschiedenAm(c: Pick<Chance, 'historie' | 'stufe'> & { geaendert?: string }): string | undefined {
  const am = c.historie.filter(h => h.stufe === c.stufe && (h.stufe === 'gewonnen' || h.stufe === 'verloren')).pop()?.am ?? c.geaendert;
  return am ? tagVon(am) : undefined;
}

/** Grund-Art eines Freitexts gegen eine Liste fester Werte (Groß/klein egal, Präfix mit Ergänzung zählt). Rein. */
export function grundArt(grund: string | undefined, feste: readonly string[]): string {
  const g = String(grund ?? '').trim();
  if (!g) return OHNE_GRUND;
  const n = g.toLowerCase();
  const treffer = feste.find(f => { const x = f.toLowerCase(); return n === x || n.startsWith(`${x} `) || n.startsWith(`${x}:`) || n.startsWith(`${x},`) || n.startsWith(`${x} —`) || n.startsWith(`${x} -`); });
  return treffer ?? ANDERER_GRUND;
}

function zaehlen(liste: readonly Chance[], feste: readonly string[]): { anzahl: number; gruende: GrundZahl[]; ohneGrund: number } {
  const je = new Map<string, { anzahl: number; wert: number }>();
  let ohne = 0;
  for (const c of liste) {
    const art = grundArt(c.grund, feste);
    if (art === OHNE_GRUND) { ohne += 1; continue; }
    const alt = je.get(art) ?? { anzahl: 0, wert: 0 };
    je.set(art, { anzahl: alt.anzahl + 1, wert: alt.wert + gesamtwert(c) });
  }
  return {
    anzahl: liste.length, ohneGrund: ohne,
    gruende: [...je.entries()].map(([grund, x]) => ({ grund, anzahl: x.anzahl, wert: Math.round(x.wert * 100) / 100 }))
      .sort((a, b) => b.anzahl - a.anzahl || b.wert - a.wert || a.grund.localeCompare(b.grund)),
  };
}

/** Gewinn- und Verlustgründe der letzten `tageZurueck` Tage (rein). `verlustgruende` = die wirksame Liste (Wertelisten), sonst die festen. */
export function dealGruende(chancen: readonly Chance[], heute: string, o: { tage?: number; verlustgruende?: readonly string[] } = {}): DealGruende {
  const t = Math.min(DEAL_GRUENDE.tageMax, Math.max(1, Math.round(o.tage ?? DEAL_GRUENDE.tage)));
  const im = chancen.filter(c => (c.stufe === 'gewonnen' || c.stufe === 'verloren') && (() => { const d = entschiedenAm(c); return !!d && tage(d, heute) >= 0 && tage(d, heute) <= t; })());
  return {
    tage: t,
    gewonnen: zaehlen(im.filter(c => c.stufe === 'gewonnen'), GEWINNGRUENDE),
    verloren: zaehlen(im.filter(c => c.stufe === 'verloren'), o.verlustgruende?.length ? o.verlustgruende : VERLUSTGRUENDE),
  };
}

/** Die Antwort in Zeilen — nur Grund-Arten (feste Werte bzw. „anderer Grund“) und Zahlen. Rein. */
export function dealGruendeZeilen(g: DealGruende, nur?: 'gewonnen' | 'verloren'): string[] {
  const teil = (wort: string, x: DealGruende['gewonnen']) => {
    if (!x.anzahl) return [`${wort}: keine Deals in den letzten ${g.tage} Tagen.`];
    const mit = x.anzahl - x.ohneGrund;
    const kopf = `${wort}: ${x.anzahl} Deals in ${g.tage} Tagen, ${mit} mit Grund${x.ohneGrund ? `, ${x.ohneGrund} ohne Grund` : ''}.`;
    const top = mit >= DEAL_GRUENDE.mindestens && x.gruende[0] ? [`Häufigster Grund: ${x.gruende[0].grund} (${x.gruende[0].anzahl} von ${mit}).`] : mit ? [`Zu wenige Deals mit Grund für eine Aussage (${mit}, ab ${DEAL_GRUENDE.mindestens}).`] : [];
    return [kopf, ...top, ...x.gruende.map(z => `- ${z.grund}: ${z.anzahl} · ${Math.round(z.wert)} €`)];
  };
  return [
    ...(nur !== 'gewonnen' ? teil('Verloren', g.verloren) : []),
    ...(nur !== 'verloren' ? teil('Gewonnen', g.gewonnen) : []),
  ];
}
