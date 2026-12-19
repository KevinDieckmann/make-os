'use client';

// ─── Vision Control › Licht-Manni (18.12., Paket F3b) ─────────────────────────────────────────────────────────────────────────────────
// Manni als lebendiges, pulsierendes Licht (Motor: ./licht-motor.ts). Dieselben Zustände wie die Figur (ruhig · hört · denkt · spricht · freut ·
// Fehler) — die Komponente zeichnet nur, was die Seite ihr sagt. Reine Anzeige: kein Abruf, nichts gespeichert, für Vorleser unsichtbar.
//   · Ohne WebGL: die vorhandene Figur (`ManniFigur`) an derselben Stelle.
//   · „Weniger Bewegung“: ein ruhiges Standbild, das nur beim Zustandswechsel neu gezeichnet wird.
//   · Leistung: gezeichnet wird nur, solange der Tab sichtbar UND die Figur im Bild ist; Auflösung nach Pixeldichte (bis 3×, höchstens 2048 px).
//   · Stimmung: die Farben des Modus (VISION in lib/make-one/design.ts), beim Wechsel weich überblendet.
//   · Gleiten (`anker`): verschwindet Manni groß aus der Mitte, gleitet die kleine Figur im Gespräch von dort an ihren Platz — und umgekehrt.

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ManniFigur } from './Figur';
import { LICHT_HOF, paletteAus, paletteMischen, starteLicht, type LichtMotor, type LichtPalette } from './licht-motor';
import { lichtKante, lichtRegler, naehern } from '@/lib/manni/huelle';
import type { FigurZustand } from '@/lib/manni/figur-zeichnung';
import type { MissionModus } from '@/lib/manni/modus';
import { VISION } from '@/lib/make-one/design';
import { bewegtGerade, bewegungMelden, DROSSEL_FAKTOR } from '@/lib/make-one/bewegungs-takt';
import { useRuhig } from '../kugel/Kugel';

export type LichtAnker = 'gross' | 'dock' | 'kopf';

interface Props {
  zustand: FigurZustand;
  /** Durchmesser der Blase in CSS-Punkten (der Lichthof reicht darüber hinaus, ohne Platz zu nehmen). */
  groesse: number;
  modus: MissionModus;
  huepfer?: number;
  anker?: LichtAnker;
  className?: string;
  style?: CSSProperties;
}

// ── Gleiten zwischen den Ankern (FLIP, ohne Bibliothek) ─────────────────────────────────────────────────────────────────────────
/** Dauer des Gleitens von Manni zwischen Mitte und Gespräch (nur transform/opacity, Web Animations — läuft auf dem Compositor). */
const GLEITEN_MS = 820;
const zuletzt = new Map<LichtAnker, { x: number; y: number; b: number; am: number }>();
const merken = (anker: LichtAnker, el: Element | null) => {
  if (!el) return;
  const r = el.getBoundingClientRect();
  if (r.width > 0) zuletzt.set(anker, { x: r.left + r.width / 2, y: r.top + r.height / 2, b: r.width, am: Date.now() });
};
/** Lässt die Figur am Anker `nach` von der zuletzt gesehenen Lage des Ankers `von` herübergleiten (nur, wenn die frisch ist). */
export function lichtGleiten(von: LichtAnker, nach: LichtAnker) {
  if (typeof window === 'undefined') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const quelle = zuletzt.get(von);
  requestAnimationFrame(() => {
    const ziel = document.querySelector<HTMLElement>(`[data-licht-anker="${nach}"]`);
    if (!quelle || !ziel || Date.now() - quelle.am > 4000 || typeof ziel.animate !== 'function') return;
    const r = ziel.getBoundingClientRect();
    if (!r.width) return;
    const dx = quelle.x - (r.left + r.width / 2), dy = quelle.y - (r.top + r.height / 2), s = quelle.b / r.width;
    bewegungMelden(GLEITEN_MS);
    ziel.animate([{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, opacity: 0.6 }, { transform: 'none', opacity: 1 }], { duration: GLEITEN_MS, easing: 'cubic-bezier(.2,.8,.2,1)' });
  });
}

export function LichtManni({ zustand, groesse, modus, huepfer = 0, anker, className, style }: Props) {
  const huelle = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);
  const [ohne, setOhne] = useState(false);
  const ruhig = useRuhig();
  const ziel = useRef({ zustand, modus, huepfer, freuBis: 0 });
  const einmal = useRef<(() => void) | null>(null);
  useEffect(() => {
    const z = ziel.current;
    if (z.huepfer !== huepfer) { z.huepfer = huepfer; z.freuBis = performance.now() + 900; }
    z.zustand = zustand; z.modus = modus;
    einmal.current?.();
  }, [zustand, modus, huepfer]);

  // Lage merken (für das Gleiten): beim Erscheinen, bei Größenänderung, beim Verschwinden.
  useEffect(() => {
    if (!anker) return;
    const el = huelle.current;
    merken(anker, el);
    const neu = () => merken(anker, el);
    window.addEventListener('resize', neu);
    const iv = window.setInterval(neu, 2000);
    return () => { window.removeEventListener('resize', neu); window.clearInterval(iv); };
  }, [anker]);

  useEffect(() => {
    const c = flaeche.current;
    if (!c) return;
    let motor: LichtMotor | null = null;
    try { motor = starteLicht(c); } catch { motor = null; }
    if (!motor) { setOhne(true); return; }
    const m = motor;
    const regler = { sprech: 0, denkt: 0, fehler: 0 };
    let palette: LichtPalette = paletteAus(VISION[ziel.current.modus].licht);
    let rahmen = 0, vorher = 0, imBild = true, gedrosselt = 0;
    const start = performance.now();
    const messen = () => {
      const k = lichtKante(c.clientWidth || groesse * LICHT_HOF, window.devicePixelRatio || 1);
      if (c.width !== k) { c.width = k; c.height = k; }
    };
    const bild = (t: number, still: boolean) => {
      const z = ziel.current;
      const dt = still ? 10 : Math.min(0.1, vorher ? (t - vorher) / 1000 : 0.016);
      vorher = t;
      const soll = lichtRegler(z.freuBis > t && z.zustand === 'ruhig' ? 'freut' : z.zustand);
      regler.sprech = naehern(regler.sprech, soll.sprech, dt, 0.25);
      regler.denkt = naehern(regler.denkt, soll.denkt, dt, 0.5);
      regler.fehler = naehern(regler.fehler, soll.fehler, dt, 0.4);
      palette = paletteMischen(palette, paletteAus(VISION[z.modus].licht), still ? 1 : 1 - Math.exp(-dt / 0.45));
      messen();
      m.zeichne({ zeit: still ? 7.5 : (t - start) / 1000 + 40, sprech: regler.sprech, denkt: regler.denkt, fehler: regler.fehler, alpha: 1, palette });
    };
    if (ruhig) {
      // Standbild: nur beim Zustandswechsel neu zeichnen.
      einmal.current = () => bild(performance.now(), true);
      einmal.current();
      return () => { einmal.current = null; m.zerstoere(); };
    }
    const schleife = (t: number) => {
      rahmen = 0;
      if (document.hidden || !imBild) { vorher = 0; return; }
      // Während Fenster über die Bühne gleiten (lib/make-one/bewegungs-takt.ts) nur jedes dritte Bild — die Bewegung bekommt die GPU.
      if (!bewegtGerade(t) || ++gedrosselt % DROSSEL_FAKTOR === 0) bild(t, false);
      rahmen = requestAnimationFrame(schleife);
    };
    const anwerfen = () => { if (!rahmen && !document.hidden && imBild) rahmen = requestAnimationFrame(schleife); };
    const beob = typeof IntersectionObserver === 'function' ? new IntersectionObserver(e => { imBild = e.some(x => x.isIntersecting); anwerfen(); }) : null;
    beob?.observe(c);
    document.addEventListener('visibilitychange', anwerfen);
    anwerfen();
    return () => {
      if (rahmen) cancelAnimationFrame(rahmen);
      beob?.disconnect();
      document.removeEventListener('visibilitychange', anwerfen);
      m.zerstoere();
    };
  }, [ruhig, groesse]);

  const kante = groesse * LICHT_HOF;
  return (
    <div ref={huelle} className={className} data-licht-anker={anker} data-licht={ohne ? 'rueckfall' : 'licht'} aria-hidden="true"
      style={{ position: 'relative', width: groesse, height: groesse, flex: '0 0 auto', ...style }}>
      {ohne
        ? <ManniFigur zustand={zustand} groesse={groesse} huepfer={huepfer} />
        : <canvas ref={flaeche} style={{ position: 'absolute', left: (groesse - kante) / 2, top: (groesse - kante) / 2, width: kante, height: kante, pointerEvents: 'none', display: 'block' }} />}
    </div>
  );
}
