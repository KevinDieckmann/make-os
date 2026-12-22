'use client';

// ─── MAKE OS — Die Erde (React-Hülle um den Motor, 18.12.2026 · Vision Control F3a) ───────────────────────────────
// Die echte Erde als wiederverwendbare Fläche: Tagseite, Nachtlichter, Gelände (Normalkarte + Wassermaske) und Wolkendecke (NASA,
// gemeinfrei — public/welt/QUELLE.md, aufbereitet mit scripts/welt-texturen.mjs), Lufthülle; darüber Orte, Bögen und ein leises Grundnetz. Die Fläche füllt ihren Rahmen (Breite/Höhe gibt der Aufrufer);
// `blick` sagt, welcher Ort in der Mitte der Kugel liegt und wo/wie groß die Kugel in dieser Fläche steht (CSS-Pixel) — jede
// Änderung fährt weich. `beiOrt` liefert je Bild die Bildschirmorte der `orte` (für Lichtfäden und Beschriftungen von außen).
//   · Ohne WebGL: eine ruhige Scheibe an derselben Stelle (Rückfall) — nichts bricht, es fehlt nur das Bild.
//   · „Bewegung reduzieren“: Standbild, keine Fahrt, keine laufenden Lichter.
//   · Für Vorleser dekorativ (aria-hidden) — außer `ariaLabel` ist gesetzt (dann role="img").
// Farben der Orte/Bögen nur aus den Token (WELT in lib/make-one/design.ts); Bilder nur aus public/welt (kein fremder Server).

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { WELT } from '@/lib/make-one/design';
import { useRuhig } from '../kugel/Kugel';
import { DPR_MAX, dprDeckel } from '../kugel/dichte';
import { starteErde, type ErdeBogen, type ErdeMotor, type ErdeOrt, type OrtAmSchirm, type WeltBildArt } from './erde-motor';
import { blickVoll, type Blick, type Qualitaet, type Stufe, type Vec3 } from '@/lib/welt/geo';
import { weltNetzKoordinaten } from '@/lib/welt/orte';

/** Wo die Bilder liegen (public/welt) — eigene Dateien, keine fremde Adresse. */
export const WELT_BILDER = '/welt';
/** Die Wolkendecke gibt es nur in einer Stufe (die feinere Struktur rechnet der Shader dazu). */
export const WELT_WOLKEN_STUFE: Stufe = '2k';
export const weltBild = (art: WeltBildArt, stufe: Stufe) => `${WELT_BILDER}/${art}-${art === 'wolken' ? WELT_WOLKEN_STUFE : stufe}.jpg`;
/** Deckel der Pixeldichte am Rechner (derselbe wie für Kugel und Brain-System, kugel/dichte.ts): 2,4 füllt einen 4K-Schirm Punkt für Punkt; am Handy 2. */
export const WELT_DPR_MAX = DPR_MAX;
const KEIN_NETZ: ReturnType<typeof weltNetzKoordinaten> = [];

export interface ErdeProps {
  /** Mittelpunkt (Länge/Breite) und Lage der Kugel in der Fläche (Mittelpunkt und Radius in Pixeln); Änderungen fahren weich. */
  blick: Blick;
  orte?: { id: string; lat: number; lon: number; ton?: 'ruhig' | 'achtung'; puls?: boolean }[];
  /** Bögen über den Großkreis, je Ende [Breite, Länge]. */
  boegen?: { von: [number, number]; nach: [number, number]; ton?: 'ruhig' | 'achtung' }[];
  /** Leises Grundnetz zwischen Weltstädten. */
  netz?: boolean;
  /** Bildschirmorte je Bild (dasselbe Objekt wird wiederverwendet — sofort auswerten, nicht aufbewahren). */
  beiOrt?: (orte: Record<string, { x: number; y: number; vorne: boolean }>) => void;
  qualitaet?: Qualitaet;
  className?: string;
  ariaLabel?: string;
  /** Richtung zur Sonne im Blickraum (x rechts, y oben, z zum Betrachter). Vorgabe: Licht von links oben. */
  sonne?: [number, number, number];
  /** Höchstens so viele Bilder je Sekunde (Vorgabe 60). */
  fps?: number;
  style?: CSSProperties;
  /** Zugriff auf den Motor (z. B. `ort(lat, lon)` für eigene Marken) — null ohne WebGL. */
  onMotor?: (m: ErdeMotor | null) => void;
  /** Messpunkt auch in der Produktion (data-bilder, data-stufe …). */
  messen?: boolean;
  /** Andere Töne für Orte, Bögen und Netz (nur Token, z. B. WELT_PRIVAT) — Vorgabe WELT. Wechselt ohne Neustart. */
  ton?: { ruhig: string; achtung: string; netz: string; kern: string };
}

/** Die Farben der Ebene: Vorgabe WELT, sonst die übergebenen Töne — der dunkle Grund unter Punkten und Bögen bleibt immer derselbe. */
function farbenAus(ton?: ErdeProps['ton']) {
  const t = ton ?? WELT;
  return { ruhig: t.ruhig, achtung: t.achtung, netz: t.netz, kern: t.kern, grund: WELT.rueckfallRand };
}

const voll: CSSProperties = { position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block' };

export function Erde({ blick, orte, boegen, netz, beiOrt, qualitaet = 'auto', className, ariaLabel, sonne, fps = 60, style, onMotor, messen, ton }: ErdeProps) {
  const leinwand = useRef<HTMLCanvasElement>(null), ebene = useRef<HTMLCanvasElement>(null);
  const motor = useRef<ErdeMotor | null>(null);
  const [ohne, setOhne] = useState(false);
  const ruhig = useRuhig();
  const beiOrtRef = useRef(beiOrt); beiOrtRef.current = beiOrt;
  const onMotorRef = useRef(onMotor); onMotorRef.current = onMotor;
  const stand = useRef({ blick, orte, boegen, netz, sonne, ton });
  stand.current = { blick, orte, boegen, netz, sonne, ton };
  const grundnetz = useMemo(() => (netz ? weltNetzKoordinaten() : KEIN_NETZ), [netz]);

  useEffect(() => {
    const c = leinwand.current;
    if (!c) return;
    const s = stand.current;
    let m: ErdeMotor | null = null;
    try {
      m = starteErde(c, ebene.current, {
        fps, ruhig, dprMax: dprDeckel(), qualitaet, bild: weltBild,
        farben: farbenAus(s.ton),
        netz: s.netz ? weltNetzKoordinaten() : KEIN_NETZ, sonne: s.sonne as Vec3 | undefined,
        beiOrt: (o: Record<string, OrtAmSchirm>) => beiOrtRef.current?.(o),
      }, { blick: s.blick, orte: s.orte as ErdeOrt[] | undefined, boegen: s.boegen as ErdeBogen[] | undefined });
    } catch { m = null; }
    if (!m) { setOhne(true); onMotorRef.current?.(null); return; }
    motor.current = m;
    onMotorRef.current?.(m);
    return () => { m?.zerstoere(); motor.current = null; onMotorRef.current?.(null); };
    // Blick, Orte, Bögen, Netz und Sonne wechseln über eigene Effekte — hier nur, was den Motor grundsätzlich ändert.
  }, [ruhig, fps, qualitaet]);

  const { lon, lat, radius, x, y, alpha } = blick;
  useEffect(() => { motor.current?.setzeBlick({ lon, lat, radius, x, y, alpha }); }, [lon, lat, radius, x, y, alpha]);
  useEffect(() => { motor.current?.setzeOrte((orte ?? []) as ErdeOrt[]); }, [orte]);
  useEffect(() => { motor.current?.setzeBoegen((boegen ?? []) as ErdeBogen[]); }, [boegen]);
  useEffect(() => { motor.current?.setzeNetz(grundnetz); }, [grundnetz]);
  const tonSchluessel = ton ? `${ton.ruhig}|${ton.achtung}|${ton.netz}|${ton.kern}` : '';
  useEffect(() => { motor.current?.setzeFarben(farbenAus(stand.current.ton)); }, [tonSchluessel]);
  const [sx, sy, sz] = sonne ?? [];
  useEffect(() => { motor.current?.setzeSonne(sx === undefined || sy === undefined || sz === undefined ? undefined : [sx, sy, sz]); }, [sx, sy, sz]);

  const zugang = ariaLabel ? { role: 'img' as const, 'aria-label': ariaLabel } : { 'aria-hidden': true as const };
  const b = blickVoll(blick);
  return (
    <div className={className} data-welt={ohne ? 'rueckfall' : 'erde'} {...zugang} style={{ position: 'relative', overflow: 'hidden', ...style }}>
      {ohne ? (
        // Rückfall ohne WebGL: eine ruhige Scheibe an derselben Stelle.
        <div data-welt-rueckfall style={{
          position: 'absolute', left: b.x - b.radius, top: b.y - b.radius, width: b.radius * 2, height: b.radius * 2, borderRadius: '50%', opacity: b.alpha,
          background: `radial-gradient(circle at 36% 30%, ${WELT.rueckfallMitte}, ${WELT.rueckfallRand} 78%)`, boxShadow: `0 0 ${Math.round(b.radius * 0.35)}px ${WELT.rueckfallSchein}`,
        }} />
      ) : (
        <>
          <canvas ref={leinwand} aria-hidden="true" data-welt-bild {...(messen ? { 'data-messen': '' } : {})} style={voll} />
          <canvas ref={ebene} aria-hidden="true" data-welt-ebene style={{ ...voll, pointerEvents: 'none' }} />
        </>
      )}
    </div>
  );
}
