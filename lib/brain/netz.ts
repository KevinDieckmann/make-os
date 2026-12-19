// ─── MAKE OS — Brain als Netz wie Obsidians Graph-Ansicht: Graph und Kräfte-Layout (rein, 18.12.2026) ─────────────────────────────────
// Kevin (18.12.): „Interaktiv sehen, welche Infos miteinander verknüpft sind und wie die Daten zusammenarbeiten — ist halt am Ende ein Brain.“
// Vorbild Obsidian: Knoten = Notizen und Datensätze, Kanten = Verlinkungen, Gruppen/Farben nach Ordner-Bereich und Bereich, Tags auf Wunsch als
// eigene Knoten. Hier steht NUR Rechnung (kein DOM, keine Daten vom Server außer den schon gefilterten Punkten aus GET /api/brain/punkte):
//   · `netzGraph`  — Knoten, Kanten (entdoppelt, beide Richtungen eine Kante), Gruppen, Grad; optional Tag-Knoten (`tag:<name>`),
//   · `netzStart`  — Startlage: Gruppen auf einem Kreis, Knoten um ihre Gruppe (deterministisch, kein Zufall → gleiche Lage bei gleichem Stand),
//   · `netzSchritt`— ein Schritt der Kräfte: Abstoßung über ein Raster (nur Nachbarzellen — O(n) statt O(n²), trägt tausende Knoten),
//                    Federn entlang der Kanten, leiser Zug zur eigenen Gruppe und zur Mitte; festgehaltene Knoten (gezogen) bewegen sich nicht.
// Der Zeichner (components/os/kugel/BrainNetz.tsx) rechnet nichts davon selbst.

import type { BrainPunkt, GeistPunkt, KugelBereich } from './kugel';

export interface NetzKnoten {
  id: string;
  titel: string;
  /** `notiz` · eine Datensatz-Art · `tag` · `geist` (19.12.: Link auf eine Notiz, die es nicht gibt — blass, nicht zu öffnen). */
  art: BrainPunkt['art'] | 'tag' | 'geist';
  /** Gruppe für Farbe und Zug: Notizen nach Ordner-Bereich (`notiz:Wissen`), Datensätze nach Bereich (`markttraktion`), Tags `tag`, Geister `geist`. */
  gruppe: string;
  bereich: KugelBereich | 'tag' | 'geist';
  /** Zahl der Verbindungen. */
  grad: number;
}
export interface NetzGraph {
  knoten: NetzKnoten[];
  /** Kanten als Index-Paare in `knoten` (a < b, jede einmal). */
  kanten: [number, number][];
  /** Nachbarn je Index. */
  nachbarn: number[][];
  gruppen: string[];
  index: Map<string, number>;
}

export const TAG_PRAEFIX = 'tag:';
/** Gruppe der Geisterknoten (19.12.) — eigener Filter-Knopf „Fehlende Notizen“ wie Obsidians „Nur existierende Dateien“. */
export const GEIST_GRUPPE = 'geist';
export const NOTIZ_GRUPPE_PRAEFIX = 'notiz:';

/** Gruppe eines Punkts (Farbe und Zug). */
export function gruppeVon(p: Pick<BrainPunkt, 'art' | 'bereich' | 'gruppe'>): string {
  return p.art === 'notiz' ? `${NOTIZ_GRUPPE_PRAEFIX}${p.gruppe || 'Sonstiges'}` : p.bereich;
}
/** Lesbarer Name einer Gruppe. */
export function gruppeName(g: string, bereichName: (b: KugelBereich) => string): string {
  if (g === 'tag') return 'Stichworte';
  if (g === GEIST_GRUPPE) return 'Fehlende Notizen';
  if (g.startsWith(NOTIZ_GRUPPE_PRAEFIX)) return `Notizen · ${g.slice(NOTIZ_GRUPPE_PRAEFIX.length)}`;
  return bereichName(g as KugelBereich);
}

/**
 * Der Graph aus den Punkten (nur Kanten zwischen gelieferten Punkten); `tags` = Stichworte als eigene Knoten wie in Obsidian; `geister` = Links auf
 * Notizen, die es nicht gibt (19.12.) — ein Knoten je Geist, Kanten nur zu Notizen, die im Graph stehen (ohne solche fällt der Geist weg).
 */
export function netzGraph(punkte: readonly BrainPunkt[], o: { tags?: boolean; geister?: readonly GeistPunkt[] } = {}): NetzGraph {
  const knoten: NetzKnoten[] = [];
  const index = new Map<string, number>();
  for (const p of punkte) {
    if (index.has(p.id)) continue;
    index.set(p.id, knoten.length);
    knoten.push({ id: p.id, titel: p.titel, art: p.art, gruppe: gruppeVon(p), bereich: p.bereich, grad: 0 });
  }
  const paare = new Set<string>();
  const kanten: [number, number][] = [];
  const kante = (a: number, b: number) => {
    if (a === b) return;
    const [x, y] = a < b ? [a, b] : [b, a];
    const k = `${x}|${y}`;
    if (paare.has(k)) return;
    paare.add(k); kanten.push([x, y]);
  };
  for (const p of punkte) {
    const a = index.get(p.id)!;
    for (const l of p.links) { const b = index.get(l); if (b !== undefined) kante(a, b); }
    if (o.tags) for (const t of p.tags ?? []) {
      const id = `${TAG_PRAEFIX}${t.toLowerCase()}`;
      let b = index.get(id);
      if (b === undefined) { b = knoten.length; index.set(id, b); knoten.push({ id, titel: `#${t}`, art: 'tag', gruppe: 'tag', bereich: 'tag', grad: 0 }); }
      kante(a, b);
    }
  }
  for (const g of o.geister ?? []) {
    const von = g.von.map(v => index.get(v)).filter((i): i is number => i !== undefined);
    if (!von.length || index.has(g.id)) continue;
    const b = knoten.length;
    index.set(g.id, b);
    knoten.push({ id: g.id, titel: g.titel, art: 'geist', gruppe: GEIST_GRUPPE, bereich: 'geist', grad: 0 });
    for (const a of von) kante(a, b);
  }
  const nachbarn: number[][] = knoten.map(() => []);
  for (const [a, b] of kanten) { nachbarn[a].push(b); nachbarn[b].push(a); knoten[a].grad++; knoten[b].grad++; }
  const gruppen = Array.from(new Set(knoten.map(k => k.gruppe))).sort();
  return { knoten, kanten, nachbarn, gruppen, index };
}

/**
 * Der Graph mit ausgeblendeten Gruppen (Filter-Knöpfe wie in Obsidian). 19.12. (Prüfrunde): Die Gruppe „Stichworte“ (`tag`) blendet die Tag-Knoten
 * wirklich aus — vorher baute der zweite `netzGraph`-Aufruf sie aus den Stichworten der Punkte gleich wieder auf. Rein.
 */
export function netzSicht(punkte: readonly BrainPunkt[], o: { tags: boolean; aus: ReadonlySet<string>; geister?: readonly GeistPunkt[] }): NetzGraph {
  const tags = o.tags && !o.aus.has('tag');
  // Geister (19.12.): ihr Knopf blendet sie aus; sind ihre Notizen ausgeblendet, fallen sie mit (netzGraph braucht eine sichtbare Quelle).
  const geister = o.aus.has(GEIST_GRUPPE) ? undefined : o.geister;
  if (!o.aus.size) return netzGraph(punkte, { tags, geister });
  return netzGraph(punkte.filter(p => !o.aus.has(gruppeVon(p))), { tags, geister });
}

/** Lage und Bewegung — flache Felder (Float32Array) für viele Knoten. */
export interface NetzLage {
  x: Float32Array; y: Float32Array; vx: Float32Array; vy: Float32Array;
  /** 1 = festgehalten (wird gezogen) — die Kräfte bewegen ihn nicht. */
  fest: Uint8Array;
  /** Gruppen-Mitten (Index in `graph.gruppen`). */
  gx: Float32Array; gy: Float32Array;
  gruppeVonKnoten: Uint16Array;
  /** Hitze: 1 am Anfang, sinkt je Schritt; unter `NETZ_RUHE` steht das Netz. */
  alpha: number;
}

export const NETZ_RUHE = 0.004;
const ABSTAND = 34;   // Federlänge entlang einer Kante
const ZELLE = 70;     // Raster der Abstoßung (Reichweite)
const STOSS = 900;    // Stärke der Abstoßung
const FEDER = 0.06;
const ZUG_GRUPPE = 0.012;
const ZUG_MITTE = 0.0025;
const DAEMPFUNG = 0.58;

/** Kleiner, fester Pseudozufall aus der Kennung (gleiche Lage bei gleichem Stand). */
function streu(id: string): [number, number] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) { h ^= id.charCodeAt(i); h = Math.imul(h, 16777619); }
  const a = ((h >>> 0) % 10_000) / 10_000, b = (((h >>> 0) / 10_000 | 0) % 10_000) / 10_000;
  return [a, b];
}

/** Startlage: Gruppen gleichmäßig auf einem Kreis (Radius wächst mit der Knotenzahl), Knoten als Scheibe um ihre Gruppe. */
export function netzStart(g: NetzGraph): NetzLage {
  const n = g.knoten.length;
  const lage: NetzLage = {
    x: new Float32Array(n), y: new Float32Array(n), vx: new Float32Array(n), vy: new Float32Array(n), fest: new Uint8Array(n),
    gx: new Float32Array(g.gruppen.length), gy: new Float32Array(g.gruppen.length), gruppeVonKnoten: new Uint16Array(n), alpha: 1,
  };
  const R = g.gruppen.length > 1 ? 120 + Math.sqrt(n) * 9 : 0;
  const gi = new Map(g.gruppen.map((x, i) => [x, i]));
  g.gruppen.forEach((_, i) => { const w = (i / g.gruppen.length) * Math.PI * 2 - Math.PI / 2; lage.gx[i] = Math.cos(w) * R; lage.gy[i] = Math.sin(w) * R; });
  const jeGruppe = new Map<number, number>();
  g.knoten.forEach(k => { const i = gi.get(k.gruppe)!; jeGruppe.set(i, (jeGruppe.get(i) ?? 0) + 1); });
  g.knoten.forEach((k, j) => {
    const i = gi.get(k.gruppe)!;
    lage.gruppeVonKnoten[j] = i;
    const [a, b] = streu(k.id);
    const r = Math.sqrt(a) * (20 + Math.sqrt(jeGruppe.get(i) ?? 1) * 14), w = b * Math.PI * 2;
    lage.x[j] = lage.gx[i] + Math.cos(w) * r; lage.y[j] = lage.gy[i] + Math.sin(w) * r;
  });
  return lage;
}

/** Ein Schritt der Kräfte. Gibt die neue Hitze zurück (auch in `lage.alpha`). */
export function netzSchritt(g: NetzGraph, l: NetzLage, abkuehlen = 0.985): number {
  const n = g.knoten.length;
  const a = l.alpha;
  if (n === 0) { l.alpha = 0; return 0; }
  // Abstoßung über ein Raster: jede Zelle kennt ihre Knoten; geprüft werden nur die 3 × 3 Nachbarzellen.
  const zellen = new Map<number, number[]>();
  const schluessel = (cx: number, cy: number) => (cx + 32768) * 65536 + (cy + 32768);
  for (let i = 0; i < n; i++) {
    const k = schluessel(Math.floor(l.x[i] / ZELLE), Math.floor(l.y[i] / ZELLE));
    const z = zellen.get(k); if (z) z.push(i); else zellen.set(k, [i]);
  }
  const R2 = ZELLE * ZELLE;
  for (let i = 0; i < n; i++) {
    const cx = Math.floor(l.x[i] / ZELLE), cy = Math.floor(l.y[i] / ZELLE);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      const z = zellen.get(schluessel(cx + dx, cy + dy));
      if (!z) continue;
      for (const j of z) {
        if (j <= i) continue;
        let ex = l.x[i] - l.x[j], ey = l.y[i] - l.y[j];
        let d2 = ex * ex + ey * ey;
        if (d2 > R2) continue;
        if (d2 < 0.01) { const [p, q] = streu(`${i}:${j}`); ex = p - 0.5; ey = q - 0.5; d2 = ex * ex + ey * ey + 0.01; }
        const f = (STOSS * a) / d2;
        const fx = ex * f, fy = ey * f;
        l.vx[i] += fx; l.vy[i] += fy; l.vx[j] -= fx; l.vy[j] -= fy;
      }
    }
  }
  // Federn entlang der Kanten.
  for (const [i, j] of g.kanten) {
    const ex = l.x[j] - l.x[i], ey = l.y[j] - l.y[i];
    const d = Math.sqrt(ex * ex + ey * ey) || 0.01;
    // Knoten mit vielen Verbindungen ziehen weniger je Kante (wie bei d3: Stärke ~ 1/min(Grad)).
    const s = (FEDER * a * (d - ABSTAND)) / d / Math.max(1, Math.min(g.knoten[i].grad, g.knoten[j].grad) * 0.5);
    const fx = ex * s, fy = ey * s;
    l.vx[i] += fx; l.vy[i] += fy; l.vx[j] -= fx; l.vy[j] -= fy;
  }
  // Zug zur Gruppe und zur Mitte; dann bewegen und dämpfen.
  for (let i = 0; i < n; i++) {
    const gr = l.gruppeVonKnoten[i];
    l.vx[i] += (l.gx[gr] - l.x[i]) * ZUG_GRUPPE * a - l.x[i] * ZUG_MITTE * a;
    l.vy[i] += (l.gy[gr] - l.y[i]) * ZUG_GRUPPE * a - l.y[i] * ZUG_MITTE * a;
    if (l.fest[i]) { l.vx[i] = 0; l.vy[i] = 0; continue; }
    l.vx[i] *= DAEMPFUNG; l.vy[i] *= DAEMPFUNG;
    // Sprünge begrenzen (ein frisch losgelassener Knoten fliegt nicht davon).
    const v = Math.hypot(l.vx[i], l.vy[i]);
    if (v > 40) { l.vx[i] *= 40 / v; l.vy[i] *= 40 / v; }
    l.x[i] += l.vx[i]; l.y[i] += l.vy[i];
  }
  l.alpha = a * abkuehlen;
  return l.alpha;
}

/**
 * Das Netz ohne Animation fertig rechnen (bei „weniger Bewegung“ und für Tests) — höchstens `max` Schritte und (19.12., Prüfrunde) höchstens
 * `budgetMs` Millisekunden: bei 11.000 Knoten kostet ein Schritt ~40 ms, 200+ Schritte am Stück froren die Seite für Sekunden ein. Wer das
 * Budget nutzt, ruft erneut auf, bis `l.alpha` unter `NETZ_RUHE` ist (die Oberfläche je Bild ein Stück, ohne zu zeichnen).
 */
export function netzFertig(g: NetzGraph, l: NetzLage, max = 400, budgetMs = Infinity): number {
  let s = 0;
  const t0 = Number.isFinite(budgetMs) ? performance.now() : 0;
  while (l.alpha > NETZ_RUHE && s < max) {
    netzSchritt(g, l, 0.975); s++;
    if (Number.isFinite(budgetMs) && performance.now() - t0 >= budgetMs) break;
  }
  return s;
}

/** Ausdehnung der Lage (für „Alles zeigen“). */
export function netzRahmen(l: NetzLage): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < l.x.length; i++) { minX = Math.min(minX, l.x[i]); maxX = Math.max(maxX, l.x[i]); minY = Math.min(minY, l.y[i]); maxY = Math.max(maxY, l.y[i]); }
  return l.x.length ? { minX, minY, maxX, maxY } : { minX: -1, minY: -1, maxX: 1, maxY: 1 };
}

/** Treffer der Suche im Netz: Titel enthält alle Wörter (ohne Groß/Klein) — höchstens `max`. */
export function netzSuche(g: NetzGraph, frage: string, max = 8): number[] {
  const w = frage.toLowerCase().split(/\s+/).filter(Boolean);
  if (!w.length) return [];
  const aus: number[] = [];
  for (let i = 0; i < g.knoten.length && aus.length < max; i++) { const t = g.knoten[i].titel.toLowerCase(); if (w.every(x => t.includes(x))) aus.push(i); }
  return aus;
}
