'use client';

// ─── MAKE OS — Brain als Netz wie Obsidians Graph-Ansicht (18.12.2026, Brain in Vision Control) ──────────────────────────────────────
// Kevin: „Interaktiv sehen, welche Infos miteinander verknüpft sind und wie die Daten zusammenarbeiten — ist halt am Ende ein Brain.“
//   · Knoten = Notizen und Datensätze, Kanten = Verlinkungen (Wikilinks aus Obsidian, Bezüge der Datensätze), Farbe je Gruppe
//     (Notizen nach Ordner-Bereich, Datensätze nach Bereich), Stichworte auf Wunsch als eigene Knoten;
//   · Zeigen hebt den Knoten mit seinen direkten Nachbarn hervor und dunkelt den Rest ab; die Karte rechts oben bleibt beim zuletzt
//     gezeigten stehen (Öffnen · Manni fragen); Mausklick öffnet, am Handy erst zeigen, dann „Öffnen ›“;
//   · frei bewegen: Ziehen verschiebt, Mausrad/Pinch zoomt zum Zeiger, einen Knoten ziehen hält ihn fest (die anderen folgen).
// Eigenes Canvas 2D, keine Abhängigkeit. Rechnung rein in lib/brain/netz.ts (Raster-Abstoßung → tausende Knoten). Gezeichnet wird nur,
// solange sich etwas bewegt oder jemand zeigt; bei „weniger Bewegung“ steht das Netz sofort fertig (kein Einschwingen).
// Daten NUR aus den schon gefilterten Punkten (GET /api/brain/punkte) — hier wird nichts versteckt oder nachgeladen.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FARBE, KUGEL_BEREICH_FARBE, LICHT_GLAS, VISION, mischHex } from '@/lib/make-one/design';
import { ART_NAME, BEREICH_NAME, wegFuer, type BrainPunkt, type GeistPunkt, type KugelBereich } from '@/lib/brain/kugel';
import { GEIST_GRUPPE, gruppeName, netzFertig, netzGraph, netzRahmen, netzSicht, netzStart, netzSchritt, netzSuche, NETZ_RUHE, NOTIZ_GRUPPE_PRAEFIX, type NetzGraph, type NetzLage } from '@/lib/brain/netz';
import { useRuhig } from './Kugel';
import { assistentName } from '@/lib/make-one/assistent';

const ASSISTENT_NAME = assistentName();

export interface BrainNetzProps {
  punkte: readonly BrainPunkt[];
  /** Geisterknoten (19.12.): Links auf Notizen, die es nicht gibt — blass, nicht zu öffnen (vom Server, schon gefiltert). */
  geister?: readonly GeistPunkt[];
  modus: 'business' | 'privat';
  /** Öffnen eines Punkts (Vision Control: auf die Bühne). */
  oeffnen: (href: string, titel: string) => void;
  /** „Manni fragen“ zum gezeigten Punkt. */
  fragen?: (p: BrainPunkt) => void;
  /** Höhe der Fläche (CSS). */
  hoehe?: string;
}

interface Kamera { x: number; y: number; k: number }
/** Zeitbudgets (19.12., Prüfrunde Leistung — ein Schritt kostet bei 11.000 Knoten ~40 ms): Vorlauf beim ersten Bild, Rechenstück je Bild bei „weniger Bewegung“. */
const VORLAUF_MS = 160, STILL_MS = 24;
const K_MIN = 0.08, K_MAX = 6;

/** Farbe je Gruppe — nur aus vorhandenen Token (Bereichsfarben der Kugel, Licht des Modus), keine neuen. */
function farbenFuer(gruppen: readonly string[], modus: 'business' | 'privat'): Map<string, string> {
  const licht = VISION[modus].licht;
  const m = new Map<string, string>();
  let i = 0;
  for (const g of gruppen) {
    if (g === 'tag' || g === GEIST_GRUPPE) m.set(g, FARBE.inkLeise);
    else if (g.startsWith(NOTIZ_GRUPPE_PRAEFIX)) { const basis = licht[i % licht.length]; m.set(g, i < licht.length ? basis : mischHex(basis, FARBE.ink, 0.45)); i++; }
    else m.set(g, KUGEL_BEREICH_FARBE[g as KugelBereich] ?? FARBE.inkDim);
  }
  return m;
}
const radius = (grad: number) => Math.min(14, 2.4 + Math.sqrt(grad) * 1.25);
/** Bildschirm (px in der Fläche) → Welt. */
function weltVon(st: { cam: Kamera; groesse: { w: number; h: number } }, sx: number, sy: number) {
  return { x: (sx - st.groesse.w / 2 - st.cam.x) / st.cam.k, y: (sy - st.groesse.h / 2 - st.cam.y) / st.cam.k };
}

const OHNE_GEISTER: readonly GeistPunkt[] = [];
/** Geisterknoten zeichnen wie Obsidian: blass (Anteil an der Deckkraft der übrigen Knoten). */
const GEIST_ALPHA = 0.4;

export function BrainNetz({ punkte, geister = OHNE_GEISTER, modus, oeffnen, fragen, hoehe = 'min(720px, calc(100vh - 220px))' }: BrainNetzProps) {
  const ruhig = useRuhig();
  const [tags, setTags] = useState(false);
  const [aus, setAus] = useState<ReadonlySet<string>>(new Set());
  const [suche, setSuche] = useState('');
  const [gezeigt, setGezeigt] = useState<number | null>(null);
  const flaeche = useRef<HTMLDivElement>(null);
  const leinwand = useRef<HTMLCanvasElement>(null);
  const gemessen = useRef(false);

  // Der volle Graph EINMAL (Gruppen, Zahlen je Gruppe); die Sicht mit ausgeblendeten Gruppen über `netzSicht` (blendet auch „Stichworte“ wirklich aus).
  const voll = useMemo(() => netzGraph(punkte, { tags, geister }), [punkte, tags, geister]);
  const graph: NetzGraph = useMemo(() => (aus.size ? netzSicht(punkte, { tags, aus, geister }) : voll), [punkte, tags, aus, geister, voll]);
  const alleGruppen = voll.gruppen;
  const farben = useMemo(() => farbenFuer(alleGruppen, modus), [alleGruppen, modus]);
  const nachId = useMemo(() => new Map(punkte.map(p => [p.id, p])), [punkte]);
  const treffer = useMemo(() => netzSuche(graph, suche), [graph, suche]);

  // Alles, was je Bild gebraucht wird, lebt in einem Ref — React rendert nicht je Bild.
  // `still` (19.12.): bei „weniger Bewegung“ rechnet das Netz je Bild ein Stück weiter (≤ STILL_MS), ohne zu zeichnen — gezeigt wird erst das fertige Bild.
  const s = useRef<{ g: NetzGraph; l: NetzLage; cam: Kamera; hover: number | null; gezeigt: number | null; treffer: Set<number>; dirty: boolean; lauf: number | null; still: boolean; groesse: { w: number; h: number; dpr: number } }>(null!);
  if (!s.current) s.current = { g: graph, l: netzStart(graph), cam: { x: 0, y: 0, k: 1 }, hover: null, gezeigt: null, treffer: new Set(), dirty: true, lauf: null, still: false, groesse: { w: 800, h: 600, dpr: 1 } };

  const passend = useCallback(() => {
    const st = s.current, r = netzRahmen(st.l);
    const bw = Math.max(40, r.maxX - r.minX), bh = Math.max(40, r.maxY - r.minY);
    const k = Math.min(K_MAX, Math.max(K_MIN, Math.min(st.groesse.w / (bw + 80), st.groesse.h / (bh + 80))));
    st.cam = { k, x: -((r.minX + r.maxX) / 2) * k, y: -((r.minY + r.maxY) / 2) * k };
    st.dirty = true;
  }, []);

  const zeichnen = useCallback(() => {
    const c = leinwand.current, st = s.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const { w, h, dpr } = st.groesse, { g, l, cam } = st;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
    ctx.scale(cam.k, cam.k);
    const aktiv = st.hover ?? st.gezeigt;
    const hell = aktiv !== null ? new Set([aktiv, ...g.nachbarn[aktiv]]) : null;
    const suchHell = st.treffer.size ? st.treffer : null;
    const n = g.knoten.length;

    // Kanten: ein Pfad für alle (leise), darüber die des gezeigten Knotens.
    ctx.lineWidth = 0.8 / cam.k;
    ctx.strokeStyle = FARBE.inkDim;
    ctx.globalAlpha = hell || suchHell ? 0.05 : n > 3000 ? 0.1 : n > 800 ? 0.16 : 0.26;
    ctx.beginPath();
    for (const [a, b] of g.kanten) { ctx.moveTo(l.x[a], l.y[a]); ctx.lineTo(l.x[b], l.y[b]); }
    ctx.stroke();
    if (aktiv !== null) {
      ctx.globalAlpha = 0.9; ctx.lineWidth = 1.4 / cam.k; ctx.strokeStyle = farben.get(g.knoten[aktiv].gruppe) ?? FARBE.ink;
      ctx.beginPath();
      for (const b of g.nachbarn[aktiv]) { ctx.moveTo(l.x[aktiv], l.y[aktiv]); ctx.lineTo(l.x[b], l.y[b]); }
      ctx.stroke();
    }

    // Knoten je Gruppe in einem Pfad (schnell); Abgedunkelte zuerst, Hervorgehobene darüber.
    const zeichneGruppe = (nur: (i: number) => boolean, alpha: number) => {
      // Geister (19.12.) als eigene, blasse Schicht — wie Obsidian unaufgelöste Links zeigt.
      const jeFarbe = new Map<string, number[]>();
      for (let i = 0; i < n; i++) if (nur(i)) {
        const f = `${g.knoten[i].art === 'geist' ? 'g' : 'n'}${farben.get(g.knoten[i].gruppe) ?? FARBE.inkDim}`;
        const z = jeFarbe.get(f); if (z) z.push(i); else jeFarbe.set(f, [i]);
      }
      for (const [f, liste] of jeFarbe) {
        ctx.globalAlpha = f[0] === 'g' ? alpha * GEIST_ALPHA : alpha;
        ctx.fillStyle = f.slice(1); ctx.beginPath();
        for (const i of liste) { const r = radius(g.knoten[i].grad); ctx.moveTo(l.x[i] + r, l.y[i]); ctx.arc(l.x[i], l.y[i], r, 0, Math.PI * 2); }
        ctx.fill();
      }
    };
    const vorn = hell ?? suchHell;
    if (vorn) { zeichneGruppe(i => !vorn.has(i), 0.16); zeichneGruppe(i => vorn.has(i), 1); } else zeichneGruppe(() => true, 0.92);
    if (aktiv !== null) {
      ctx.globalAlpha = 1; ctx.strokeStyle = FARBE.ink; ctx.lineWidth = 2 / cam.k;
      ctx.beginPath(); ctx.arc(l.x[aktiv], l.y[aktiv], radius(g.knoten[aktiv].grad) + 3 / cam.k, 0, Math.PI * 2); ctx.stroke();
    }

    // Beschriftungen: immer für den Gezeigten und seine Nachbarn bzw. Suchtreffer; sonst erst ab einer Zoomstufe, die wichtigsten zuerst.
    ctx.font = `${12 / cam.k}px ${getComputedStyle(c).fontFamily}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    const imBild = (i: number) => { const sx = l.x[i] * cam.k + cam.x + w / 2, sy = l.y[i] * cam.k + cam.y + h / 2; return sx > -60 && sx < w + 60 && sy > -20 && sy < h + 20; };
    const schreibe = (i: number, alpha: number) => {
      const t = g.knoten[i].titel;
      ctx.globalAlpha = alpha; ctx.fillStyle = FARBE.ink;
      ctx.fillText(t.length > 42 ? `${t.slice(0, 41)}…` : t, l.x[i], l.y[i] + radius(g.knoten[i].grad) + 3 / cam.k);
    };
    if (vorn) { let z = 0; for (const i of vorn) { if (z++ > 120) break; if (imBild(i)) schreibe(i, i === aktiv ? 1 : 0.85); } }
    else if (cam.k > 1.3) {
      const kandidaten: number[] = [];
      for (let i = 0; i < n; i++) if (imBild(i)) kandidaten.push(i);
      kandidaten.sort((a, b) => g.knoten[b].grad - g.knoten[a].grad);
      for (const i of kandidaten.slice(0, cam.k > 2.4 ? 400 : 160)) schreibe(i, 0.72);
    }
    ctx.globalAlpha = 1;
  }, [farben]);

  const takt = useCallback(() => {
    const st = s.current;
    st.lauf = null;
    let weiter = false;
    if (!ruhig && st.l.alpha > NETZ_RUHE) { netzSchritt(st.g, st.l); weiter = true; }
    else if (ruhig && st.still) {
      netzFertig(st.g, st.l, 400, STILL_MS);
      weiter = st.l.alpha > NETZ_RUHE;
      if (!weiter) { st.still = false; st.dirty = true; }
    }
    if (st.dirty || (weiter && !ruhig)) { st.dirty = false; zeichnen(); }
    if (weiter && document.visibilityState === 'visible') st.lauf = requestAnimationFrame(takt);
  }, [ruhig, zeichnen]);
  const anstossen = useCallback((waerme?: number) => {
    const st = s.current;
    if (waerme !== undefined && !ruhig) st.l.alpha = Math.max(st.l.alpha, waerme);
    st.dirty = true;
    if (st.lauf === null) st.lauf = requestAnimationFrame(takt);
  }, [ruhig, takt]);

  // Neuer Graph (Daten, Gruppen, Tags): Lage übernehmen, wo es den Knoten schon gab, dann einschwingen.
  useEffect(() => {
    const st = s.current, alt = st.g, altL = st.l;
    const l = netzStart(graph);
    let bekannt = 0;
    graph.knoten.forEach((k, i) => { const j = alt.index.get(k.id); if (j !== undefined && j < altL.x.length) { l.x[i] = altL.x[j]; l.y[i] = altL.y[j]; bekannt++; } });
    const erstes = alt === graph || bekannt === 0;
    st.g = graph; st.l = l; st.hover = null; st.gezeigt = null; setGezeigt(null);
    if (bekannt > graph.knoten.length * 0.8) l.alpha = 0.3;
    // Nie die Seite einfrieren (19.12.): fertig rechnen bzw. vorwärmen nur mit Zeitbudget; der Rest läuft je Bild weiter (`still` bzw. Animation).
    if (ruhig) { netzFertig(graph, l, 400, VORLAUF_MS); st.still = l.alpha > NETZ_RUHE; } else st.still = false;
    if (erstes) {
      if (!ruhig) { const t0 = performance.now(); for (let i = 0; i < 40 && performance.now() - t0 < VORLAUF_MS; i++) netzSchritt(graph, l); }
      passend();
    }
    anstossen();
  }, [graph, ruhig, passend, anstossen]);

  useEffect(() => { s.current.treffer = new Set(treffer); anstossen(); }, [treffer, anstossen]);
  useEffect(() => { s.current.gezeigt = gezeigt; anstossen(); }, [gezeigt, anstossen]);
  useEffect(() => { anstossen(); }, [farben, anstossen]);

  // Größe der Fläche (Pixeldichte höchstens 2).
  useEffect(() => {
    const el = flaeche.current, c = leinwand.current;
    if (!el || !c) return;
    const messen = () => {
      const r = el.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
      s.current.groesse = { w: r.width, h: r.height, dpr };
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      if (!gemessen.current && r.width > 0) { gemessen.current = true; passend(); }
      anstossen();
    };
    messen();
    const ro = new ResizeObserver(messen); ro.observe(el);
    const sichtbar = () => { if (document.visibilityState === 'visible') anstossen(); };
    document.addEventListener('visibilitychange', sichtbar);
    return () => { ro.disconnect(); document.removeEventListener('visibilitychange', sichtbar); const st = s.current; if (st.lauf !== null) cancelAnimationFrame(st.lauf); st.lauf = null; };
  }, [anstossen, passend]);

  // ── Eingabe: Zeigen, Ziehen (Fläche oder Knoten), Mausrad/Pinch zoomt zum Zeiger, Klick öffnet ──
  const trifft = useCallback((sx: number, sy: number): number | null => {
    const st = s.current, p = weltVon(st, sx, sy);
    let best: number | null = null, bestD = Infinity;
    for (let i = 0; i < st.g.knoten.length; i++) {
      const dx = st.l.x[i] - p.x, dy = st.l.y[i] - p.y, d = dx * dx + dy * dy;
      const r = radius(st.g.knoten[i].grad) + 6 / st.cam.k;
      if (d < r * r && d < bestD) { best = i; bestD = d; }
    }
    return best;
  }, []);
  const zoomen = useCallback((faktor: number, sx?: number, sy?: number) => {
    const st = s.current, { w, h } = st.groesse;
    const px = sx ?? w / 2, py = sy ?? h / 2;
    const k = Math.min(K_MAX, Math.max(K_MIN, st.cam.k * faktor)), f = k / st.cam.k;
    st.cam = { k, x: (st.cam.x - (px - w / 2)) * f + (px - w / 2), y: (st.cam.y - (py - h / 2)) * f + (py - h / 2) };
    anstossen();
  }, [anstossen]);

  useEffect(() => {
    const el = flaeche.current;
    if (!el) return;
    const rad = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      // Pinch am Trackpad kommt als Mausrad mit Strg; dann feiner.
      zoomen(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener('wheel', rad, { passive: false });
    return () => el.removeEventListener('wheel', rad);
  }, [zoomen]);

  const zug = useRef<{ art: 'flaeche' | 'knoten'; i: number | null; x0: number; y0: number; x: number; y: number; bewegt: boolean; typ: string; id: number } | null>(null);
  const finger = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ d: number } | null>(null);
  const lokal = (e: React.PointerEvent) => { const r = flaeche.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };

  const runter = (e: React.PointerEvent) => {
    const p = lokal(e);
    finger.current.set(e.pointerId, p);
    if (finger.current.size === 2) { const [a, b] = [...finger.current.values()]; pinch.current = { d: Math.hypot(a.x - b.x, a.y - b.y) }; zug.current = null; return; }
    const i = trifft(p.x, p.y);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    zug.current = { art: i !== null ? 'knoten' : 'flaeche', i, x0: p.x, y0: p.y, x: p.x, y: p.y, bewegt: false, typ: e.pointerType, id: e.pointerId };
  };
  const bewegen = (e: React.PointerEvent) => {
    const p = lokal(e), st = s.current;
    if (finger.current.has(e.pointerId)) finger.current.set(e.pointerId, p);
    if (pinch.current && finger.current.size === 2) {
      const [a, b] = [...finger.current.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomen(d / (pinch.current.d || d), (a.x + b.x) / 2, (a.y + b.y) / 2); pinch.current.d = d; return;
    }
    const z = zug.current;
    if (!z) {
      if (e.pointerType !== 'mouse') return;
      const i = trifft(p.x, p.y);
      if (i !== st.hover) { st.hover = i; if (i !== null) setGezeigt(i); anstossen(); }
      flaeche.current!.style.cursor = i !== null ? 'pointer' : 'grab';
      return;
    }
    if (!z.bewegt && Math.hypot(p.x - z.x0, p.y - z.y0) > 4) z.bewegt = true;
    if (!z.bewegt) return;
    if (z.art === 'knoten' && z.i !== null) {
      const w = weltVon(st, p.x, p.y);
      st.l.fest[z.i] = 1; st.l.x[z.i] = w.x; st.l.y[z.i] = w.y; st.hover = z.i;
      anstossen(0.25);
    } else {
      st.cam.x += p.x - z.x; st.cam.y += p.y - z.y;
      flaeche.current!.style.cursor = 'grabbing';
      anstossen();
    }
    z.x = p.x; z.y = p.y;
  };
  const hoch = (e: React.PointerEvent) => {
    finger.current.delete(e.pointerId);
    if (finger.current.size < 2) pinch.current = null;
    const z = zug.current;
    zug.current = null;
    if (!z || z.id !== e.pointerId) return;
    const st = s.current;
    if (z.art === 'knoten' && z.i !== null) {
      if (z.bewegt) { st.l.fest[z.i] = 0; anstossen(0.15); return; }
      const k = st.g.knoten[z.i];
      // Maus: Klick öffnet. Finger: erst zeigen (Nachbarn leuchten), ein zweiter Tipp auf denselben öffnet. Ein Geist (Notiz fehlt) öffnet nie — nur zeigen.
      const p = nachId.get(k.id);
      if (p && (z.typ === 'mouse' || st.gezeigt === z.i)) oeffnen(wegFuer(p), p.titel);
      else { st.gezeigt = z.i; setGezeigt(z.i); anstossen(); }
      return;
    }
    if (!z.bewegt && z.typ !== 'mouse') { st.gezeigt = null; setGezeigt(null); anstossen(); }
    if (flaeche.current) flaeche.current.style.cursor = 'grab';
  };
  const verlassen = () => { const st = s.current; if (st.hover !== null) { st.hover = null; anstossen(); } };

  const zeigeTreffer = (i: number) => {
    const st = s.current;
    st.gezeigt = i; setGezeigt(i);
    const k = Math.max(st.cam.k, 1.6);
    st.cam = { k, x: -st.l.x[i] * k, y: -st.l.y[i] * k };
    anstossen();
  };

  const knoten = gezeigt !== null ? graph.knoten[gezeigt] : null;
  const punkt = knoten ? nachId.get(knoten.id) ?? null : null;
  const nachbarZahl = gezeigt !== null ? graph.nachbarn[gezeigt]?.length ?? 0 : 0;
  const knopf = { minHeight: 44, minWidth: 44, padding: '0 12px', borderRadius: 12, border: `1px solid ${VISION.rand}`, background: VISION.hauch, color: FARBE.ink, fontSize: 14, fontFamily: 'inherit', cursor: 'pointer' } as const;
  const gruppenZahl = useMemo(() => { const z = new Map<string, number>(); for (const k of voll.knoten) z.set(k.gruppe, (z.get(k.gruppe) ?? 0) + 1); return z; }, [voll]);

  return (
    <div style={{ display: 'grid', gap: 10 }}>
      {/* Suche und Gruppen (Filter) — die Gruppen-Knöpfe blenden ein/aus wie in Obsidian. */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <input type="search" value={suche} onChange={e => setSuche(e.target.value)} placeholder="Im Brain suchen …" aria-label="Im Brain suchen"
          onKeyDown={e => { if (e.key === 'Enter' && treffer.length) zeigeTreffer(treffer[0]); }}
          style={{ flex: '1 1 220px', minHeight: 44, padding: '0 14px', borderRadius: 12, border: `1px solid ${VISION.rand}`, background: VISION.hauch, color: FARBE.ink, fontSize: 16, fontFamily: 'inherit' }} />
        <button type="button" onClick={() => setTags(t => !t)} aria-pressed={tags} style={{ ...knopf, borderColor: tags ? VISION[modus].akzent : VISION.rand, color: tags ? VISION[modus].akzent : FARBE.inkDim }}>Stichworte als Knoten</button>
      </div>
      <div role="group" aria-label="Gruppen ein- und ausblenden" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {alleGruppen.map(g => {
          const an = !aus.has(g), f = farben.get(g) ?? FARBE.inkDim;
          return (
            <button key={g} type="button" aria-pressed={an} onClick={() => setAus(a => { const n = new Set(a); if (n.has(g)) n.delete(g); else n.add(g); return n; })}
              style={{ ...knopf, display: 'inline-flex', alignItems: 'center', gap: 8, borderRadius: 999, fontSize: 13, color: an ? FARBE.ink : FARBE.inkLeise, opacity: an ? 1 : 0.6 }}>
              <span aria-hidden style={{ width: 10, height: 10, borderRadius: 999, background: an ? f : 'transparent', border: `1.5px solid ${f}` }} />
              {gruppeName(g, b => BEREICH_NAME[b])} <span style={{ color: FARBE.inkLeise }}>{gruppenZahl.get(g) ?? 0}</span>
            </button>
          );
        })}
      </div>
      {suche.trim() && (
        <div role="list" aria-label="Treffer" style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {treffer.length ? treffer.map(i => (
            <button key={graph.knoten[i].id} role="listitem" type="button" onClick={() => zeigeTreffer(i)} style={{ ...knopf, fontSize: 13 }}>{graph.knoten[i].titel}</button>
          )) : <span style={{ fontSize: 14, color: FARBE.inkDim }}>Nichts gefunden.</span>}
        </div>
      )}

      <div ref={flaeche} onPointerDown={runter} onPointerMove={bewegen} onPointerUp={hoch} onPointerCancel={hoch} onPointerLeave={verlassen}
        style={{ position: 'relative', height: hoehe, minHeight: 320, borderRadius: 18, overflow: 'hidden', border: `1px solid ${VISION.rand}`, background: VISION[modus].buehne, cursor: 'grab', touchAction: 'none', userSelect: 'none' }}>
        <canvas ref={leinwand} aria-hidden style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        {/* Zoom und „Alles zeigen“ */}
        <div style={{ position: 'absolute', left: 10, bottom: 10, display: 'flex', gap: 6 }} onPointerDown={e => e.stopPropagation()}>
          <button type="button" aria-label="Näher" onClick={() => zoomen(1.4)} style={knopf}>+</button>
          <button type="button" aria-label="Weiter weg" onClick={() => zoomen(1 / 1.4)} style={knopf}>−</button>
          <button type="button" aria-label="Alles zeigen" onClick={() => { passend(); anstossen(); }} style={knopf}>⤢</button>
          {!ruhig && <button type="button" aria-label="Neu ordnen" onClick={() => { s.current.l.fest.fill(0); anstossen(0.8); }} style={knopf}>↻</button>}
        </div>
        {/* Die Karte des gezeigten Knotens: bleibt stehen, bis ein anderer gezeigt wird. */}
        {knoten && (
          <div onPointerDown={e => e.stopPropagation()} role="status"
            style={{ position: 'absolute', right: 10, top: 10, width: 'min(320px, calc(100% - 20px))', padding: 14, borderRadius: 14, background: LICHT_GLAS.flaeche, border: `1px solid ${VISION.rand}`, backdropFilter: 'blur(10px)', display: 'grid', gap: 6 }}>
            <div style={{ fontSize: 12, color: farben.get(knoten.gruppe) ?? FARBE.inkDim, fontWeight: 650, letterSpacing: '.04em', textTransform: 'uppercase' }}>
              {knoten.art === 'tag' ? 'Stichwort' : knoten.art === 'geist' ? 'Notiz fehlt' : ART_NAME[knoten.art].ein}{knoten.art === 'geist' ? '' : ` · ${gruppeName(knoten.gruppe, b => BEREICH_NAME[b])}`}
            </div>
            <div style={{ fontSize: 15, fontWeight: 650, color: knoten.art === 'geist' ? FARBE.inkDim : FARBE.ink, lineHeight: 1.35 }}>{knoten.titel}</div>
            <div style={{ fontSize: 13, color: FARBE.inkDim }}>
              {nachbarZahl === 1 ? '1 Verbindung' : `${nachbarZahl} Verbindungen`}{punkt?.tags?.length ? ` · ${punkt.tags.slice(0, 4).map(t => `#${t}`).join(' ')}` : ''}
              {punkt && ((punkt.tags?.length ?? 0) > 4 || punkt.tagsMehr) ? ` +${(Math.max(0, (punkt.tags?.length ?? 0) - 4) + (punkt.tagsMehr ?? 0)).toLocaleString('de-DE')}` : ''}
            </div>
            {knoten.art === 'geist' && <div style={{ fontSize: 13, color: FARBE.inkDim }}>Verlinkt, aber in Obsidian noch nicht angelegt.</div>}
            {punkt?.gross && <div style={{ fontSize: 13, color: FARBE.achtung }}>Große Notiz — ihre Verknüpfungen werden nicht ausgewertet; Öffnen zeigt einen Ausschnitt.</div>}
            {punkt && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                <button type="button" onClick={() => oeffnen(wegFuer(punkt), punkt.titel)} style={{ ...knopf, borderColor: VISION[modus].akzent, color: VISION[modus].akzent, fontWeight: 650 }}>Öffnen ›</button>
                {fragen && <button type="button" onClick={() => fragen(punkt)} style={knopf}>{ASSISTENT_NAME} fragen</button>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
