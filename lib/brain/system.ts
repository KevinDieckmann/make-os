// ─── MAKE OS — Brain als Sonnensystem: Bahnen und „gerade aktiv“ (rein, Server UND Browser, 22.12.2026) ─────────────────────────────
// Inhaber 22.12.: „Das Brain bzw. wie die Daten gerade alle arbeiten sauber visualisiert — wie das Sonnensystem aufbauen … weil wir auch
// schon die Welt haben, können wir immer auf die Welt schauen.“ Vorbild: eine Obsidian-Ansicht als Sonnensystem (Planet in der Mitte,
// Notizen als Sterne auf Staubahnen, Klick zeigt Karte und Linien).
//   · In der Mitte steht die echte Erde (Vision Control), um sie kreisen die Einträge auf Bahnen — eine Bahn je Bereich bzw. je Ordner der
//     Notizen. Innen das Schnelle (Kalender, Aufgaben), außen das Gewachsene (Unternehmen, Wissen).
//   · „Gerade aktiv“ = Einträge, zu denen in den letzten Stunden ein Ereignis kam (Mail, Deal-Stufe, Rechnung …) — NUR Kennung, Art des
//     Ereignisses und Zeit, und nur für Punkte, die der Betrachter ohnehin bekommt (Schnittmenge, keine neue Sicht).
// Deterministisch: dieselben Daten ergeben dieselben Bahnen. Farben kommen von außen (Token), hier stehen keine.

import type { BrainPunkt, KugelBereich } from './kugel';
import type { Ereignis } from '@/lib/ereignisse/typen';

/** Reihenfolge der Bahnen von innen nach außen: was sich schnell bewegt, kreist innen. */
export const BAHN_REIHE: readonly KugelBereich[] = ['kalender', 'planung', 'markttraktion', 'unternehmen', 'wissen'];
/** Bahnen nach Bereich (fünf) oder Notizen nach ihrem Ordner aufgeteilt. */
export type BahnGruppe = 'bereich' | 'ordner';
/** Höchstens so viele Ordner-Bahnen, der Rest kommt zusammen auf „Weitere Notizen“ — nie still weggelassen. */
export const ORDNER_BAHNEN_MAX = 6;
/** Innerste und äußerste Bahn (Einheiten der Szene; die Erde hat `PLANET_RADIUS`). */
export const BAHN_INNEN = 0.4, BAHN_AUSSEN = 1.0;
export const PLANET_RADIUS = 0.25;

export interface Bahn {
  /** `bereich:<b>` bzw. `ordner:<name>` bzw. `ordner:*` (Rest). */
  key: string;
  name: string;
  /** Bereich (Farbe) — Ordner-Bahnen gehören zu „wissen“. */
  bereich: KugelBereich;
  /** Name des Ordners (nur Ordner-Bahnen, nicht der Rest). */
  ordner?: string;
  radius: number;
  /** Punkt-Kennungen auf der Bahn, neueste zuerst. */
  ids: string[];
}

const neuesteZuerst = (a: BrainPunkt, b: BrainPunkt) => (b.datum ?? '').localeCompare(a.datum ?? '') || a.id.localeCompare(b.id);

/** Die Bahnen aus den Punkten (leere Bahnen gibt es nicht). Radien gleichmäßig zwischen `BAHN_INNEN` und `BAHN_AUSSEN`. */
export function bahnenBilden(punkte: readonly BrainPunkt[], gruppe: BahnGruppe): Bahn[] {
  const jeBereich = new Map<KugelBereich, BrainPunkt[]>();
  for (const p of punkte) jeBereich.set(p.bereich, [...(jeBereich.get(p.bereich) ?? []), p]);
  const roh: Omit<Bahn, 'radius'>[] = [];
  for (const b of BAHN_REIHE) {
    const liste = jeBereich.get(b);
    if (!liste?.length) continue;
    if (gruppe === 'ordner' && b === 'wissen') {
      const notizen = liste.filter(p => p.art === 'notiz');
      const andere = liste.filter(p => p.art !== 'notiz');
      const jeOrdner = new Map<string, BrainPunkt[]>();
      for (const p of notizen) { const o = p.gruppe || 'Ohne Ordner'; jeOrdner.set(o, [...(jeOrdner.get(o) ?? []), p]); }
      const ordner = [...jeOrdner.entries()].sort((x, y) => y[1].length - x[1].length || x[0].localeCompare(y[0]));
      const gross = ordner.slice(0, ORDNER_BAHNEN_MAX), rest = ordner.slice(ORDNER_BAHNEN_MAX).flatMap(([, l]) => l).concat(andere);
      // Kleine Ordner innen, große außen — die großen Bahnen haben den meisten Umfang.
      for (const [o, l] of [...gross].reverse()) roh.push({ key: `ordner:${o}`, name: o, bereich: 'wissen', ordner: o, ids: [...l].sort(neuesteZuerst).map(p => p.id) });
      if (rest.length) roh.push({ key: 'ordner:*', name: 'Weitere Notizen', bereich: 'wissen', ids: [...rest].sort(neuesteZuerst).map(p => p.id) });
      continue;
    }
    roh.push({ key: `bereich:${b}`, name: '', bereich: b, ids: [...liste].sort(neuesteZuerst).map(p => p.id) });
  }
  const n = roh.length;
  return roh.map((r, i) => ({ ...r, radius: n <= 1 ? (BAHN_INNEN + BAHN_AUSSEN) / 2 : BAHN_INNEN + ((BAHN_AUSSEN - BAHN_INNEN) * i) / (n - 1) }));
}

/** Einträge mit einem frischen Ereignis: nur Kennung, Art des Ereignisses, Zeitpunkt. */
export interface AktivPunkt { id: string; ereignis: string; am: string }
/** Höchstens so viele „gerade aktiv“ in der Antwort, so lange zurück. */
export const AKTIV_MAX = 40;
export const AKTIV_STUNDEN = 72;

/** Welches Bezugsfeld eines Ereignisses auf welche Punkt-Art zeigt. */
const BEZUG_ART = [['kontaktId', 'kontakt'], ['firmaId', 'firma'], ['dealId', 'deal'], ['mandatId', 'mandat'], ['aufgabeId', 'aufgabe']] as const;

/**
 * Aus Ereignissen (schon für den Betrachter gefiltert) die Punkte, die gerade arbeiten — neueste zuerst, je Punkt einmal, nur Punkte aus `ids`
 * (die der Betrachter bekommt). Ein Ereignis mit mehreren Bezügen (Deal + Firma) lässt beide leuchten.
 */
export function aktivePunkte(ereignisse: readonly Pick<Ereignis, 'art' | 'am' | 'bezug'>[], ids: ReadonlySet<string>, max = AKTIV_MAX): AktivPunkt[] {
  const aus: AktivPunkt[] = [];
  const gesehen = new Set<string>();
  for (const e of [...ereignisse].sort((a, b) => b.am.localeCompare(a.am))) {
    for (const [feld, art] of BEZUG_ART) {
      const k = e.bezug?.[feld];
      if (!k) continue;
      const id = `${art}:${k}`;
      if (!ids.has(id) || gesehen.has(id)) continue;
      gesehen.add(id);
      aus.push({ id, ereignis: e.art, am: e.am });
      if (aus.length >= max) return aus;
    }
  }
  return aus;
}

/** „vor 12 Min.“ · „vor 3 Std.“ · „gestern“ — für die Live-Zeile. */
export function vorWann(am: string, jetzt: number): string {
  const min = Math.max(0, Math.round((jetzt - Date.parse(am)) / 60000));
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'gerade eben';
  if (min < 60) return `vor ${min} Min.`;
  const std = Math.round(min / 60);
  if (std < 24) return `vor ${std} Std.`;
  return std < 48 ? 'gestern' : `vor ${Math.round(std / 24)} Tagen`;
}
