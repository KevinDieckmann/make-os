'use client';

// ─── MAKE OS — Kugel (React-Hülle um den Motor, 05.10.2026) ─────────────────
// Der wiederverwendbare Kern für Manni (ZoeKugel) und das Brain (BrainKugel): eine Leinwand, ein Motor, ein Rückfall.
//   · Ohne WebGL zeigt sie `rueckfall` (Manni: das bisherige ZoeHirn-SVG bzw. das Symbol; Brain: nur die Liste).
//   · „Bewegung reduzieren“ (System) → ruhiges Standbild, ohne Einstieg, ohne Schleife.
//   · Die Leinwand ist dekorativ (aria-hidden) — was sie zeigt, steht immer zusätzlich als Text daneben.
// Farben kommen nur aus den Token (KUGEL in lib/make-one/design.ts) — Wächter tests/kugeln.test.ts.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { KUGEL } from '@/lib/make-one/design';
import { alsRgb, type KugelZustand } from './geometrie';
import { starteMotor, type KameraStand, type KugelDaten, type Motor, type MotorOptionen } from './motor';

/** Voreinstellungen: groß (Manni-Empfang), Symbol (unten im ZoePanel), Brain (Datenpunkte in der Partikel-Hülle). */
// Ohne `bedienbar`: Zoom, Drehen und Verschieben schaltet nur eine Ansicht ein (Brain) — Vorgabe aus, die Manni-Kugel bleibt, wie sie ist.
export const KUGEL_VORGABEN: Record<'gross' | 'symbol' | 'brain', Omit<MotorOptionen, 'ruhig' | 'farben' | 'nachBild' | 'beiKamera'>> = {
  gross: { fps: 60, punktPx: 1.5, verlauf: true, drehTempo: 0.06, neigung: 0.3, fuellung: 0.74, einstieg: true, zeigerRadius: 0.4, flare: 0.34, grund: 0.06, tiefe: 0.6, bloom: 1.15, bloomAuto: true, bloomNurSterne: false },
  symbol: { fps: 24, punktPx: 1.15, verlauf: true, drehTempo: 0.14, neigung: 0.3, fuellung: 0.9, einstieg: true, zeigerRadius: 0, flare: 0, grund: 0.05, tiefe: 0.55, bloom: 0, bloomAuto: false, bloomNurSterne: false },
  brain: { fps: 60, punktPx: 4.4, verlauf: false, drehTempo: 0.03, neigung: 0.26, fuellung: 0.84, einstieg: true, zeigerRadius: 0.07, flare: 0.05, grund: 0.55, tiefe: 0.7, bloom: 1.35, bloomAuto: true, bloomNurSterne: true },
};

export const KUGEL_FARBEN = { a: alsRgb(KUGEL.smaragd), b: alsRgb(KUGEL.granat), glut: alsRgb(KUGEL.glut) };

/** Bevorzugt das System weniger Bewegung? (Hook, folgt Änderungen.) */
export function useRuhig(): boolean {
  const [ruhig, setRuhig] = useState(false);
  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)');
    setRuhig(m.matches);
    const hoere = () => setRuhig(m.matches);
    m.addEventListener('change', hoere);
    return () => m.removeEventListener('change', hoere);
  }, []);
  return ruhig;
}

export interface KugelProps {
  daten: KugelDaten;
  zustand: KugelZustand;
  art: keyof typeof KUGEL_VORGABEN;
  /** Einzelne Vorgaben überschreiben (z. B. fps). */
  optionen?: Partial<Omit<MotorOptionen, 'ruhig' | 'farben' | 'nachBild' | 'beiKamera' | 'bedienbar'>>;
  /** Nach jedem Bild (Beschriftungen, Bögen) — im Takt des Motors. */
  nachBild?: () => void;
  /** Ohne WebGL (und solange es geprüft wird, nichts). */
  rueckfall: ReactNode;
  /** Zeiger-Ausbruch an der Stelle des Zeigers (Manni groß). Die Brain-Kugel steuert den Zeiger selbst über `onMotor`. */
  zeiger?: boolean;
  onMotor?: (m: Motor | null) => void;
  /** Zoom, Drehen, Verschieben (Brain, 16.10.) — die Eingabe hängt die Ansicht selbst an ihre Fläche (eingabe.ts). Vorgabe aus. */
  bedienbar?: boolean;
  /** Nach jeder Bedienung (nie je Bild) — Knöpfe der Ansicht schalten. */
  beiKamera?: (k: KameraStand) => void;
  style?: CSSProperties;
  className?: string;
  /** Messpunkt auch in der Produktion (data-bilder, data-mittel-ms …). */
  messen?: boolean;
  /** Kennung für Prüfungen (data-kugel). */
  name: string;
}

export function Kugel({ daten, zustand, art, optionen, rueckfall, zeiger, onMotor, nachBild, bedienbar, beiKamera, style, className, messen, name }: KugelProps) {
  const leinwand = useRef<HTMLCanvasElement>(null);
  const motor = useRef<Motor | null>(null);
  const [ohne, setOhne] = useState(false);
  const ruhig = useRuhig();
  const zustandRef = useRef(zustand);
  zustandRef.current = zustand;
  const onMotorRef = useRef(onMotor);
  onMotorRef.current = onMotor;
  const nachBildRef = useRef(nachBild);
  nachBildRef.current = nachBild;
  const beiKameraRef = useRef(beiKamera);
  beiKameraRef.current = beiKamera;
  const opt = { ...KUGEL_VORGABEN[art], ...optionen, ...(bedienbar ? { bedienbar: true } : {}) };
  const optSchluessel = JSON.stringify(opt);

  useEffect(() => {
    const c = leinwand.current;
    if (!c) return;
    let m: Motor | null = null;
    try { m = starteMotor(c, daten, { ...JSON.parse(optSchluessel), ruhig, farben: KUGEL_FARBEN, nachBild: () => nachBildRef.current?.(), beiKamera: k => beiKameraRef.current?.(k) }, zustandRef.current); } catch { m = null; }
    if (!m) { setOhne(true); onMotorRef.current?.(null); return; }
    motor.current = m;
    onMotorRef.current?.(m);
    return () => { m?.zerstoere(); motor.current = null; onMotorRef.current?.(null); };
    // Daten wechseln über setzeDaten (eigener Effekt) — hier nur, was den Motor grundsätzlich ändert.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ruhig, optSchluessel]);

  useEffect(() => { motor.current?.setzeDaten(daten); }, [daten]);
  useEffect(() => { motor.current?.setzeZustand(zustand); }, [zustand]);

  if (ohne) return <>{rueckfall}</>;

  const zeigerAn = zeiger && !ruhig;
  return (
    <canvas
      ref={leinwand}
      aria-hidden="true"
      data-kugel={name}
      {...(messen ? { 'data-messen': '' } : {})}
      className={className}
      onPointerMove={zeigerAn ? e => { const r = e.currentTarget.getBoundingClientRect(); motor.current?.zeiger(e.clientX - r.left, e.clientY - r.top); } : undefined}
      onPointerLeave={zeigerAn ? () => motor.current?.zeiger(null) : undefined}
      style={{ display: 'block', width: '100%', height: '100%', touchAction: zeigerAn ? 'pan-y' : undefined, ...style }}
    />
  );
}
