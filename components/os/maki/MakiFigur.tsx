'use client';

// ─── Maki — die Figur (28.11., Private App) ─────────────────────────────────────────────────────────────────────────────────────
// SVG-Nachbau der Studio-Figur (Klasse `Figure` in ~/Claude/ki-charaktere/studio.html): schwebt, blinzelt, schaut dem Zeiger nach,
// hüpft beim Antippen, schüttelt sich bei Fehlern, schläft ein (Zzz) und wacht beim Antippen auf. Gezeichnet in EINEM rAF-Takt über Refs —
// kein React-Zustand je Bild. Außerhalb des Bildes und im Hintergrund-Tab ruht sie; bei „weniger Bewegung“ steht sie still (nur Zustände).

import { useEffect, useId, useRef, type SVGProps } from 'react';
import { MAKI, ZUSTAND, begrenzen, daempfen, mische, puls, type MakiAugen, type MakiMund, type MakiZustand } from './figur';

const ST = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Auge({ art, seite }: { art: MakiAugen; seite: 1 | -1 }) {
  switch (art) {
    case 'lachen': return <path d="M -11 -3 A 11 11 0 0 0 11 -3" {...ST} strokeWidth={6.5} />;
    case 'kneifen': return <path d={`M ${-8 * -seite} -8 L ${8 * -seite} 0 L ${-8 * -seite} 8`} {...ST} strokeWidth={5.5} />;
    case 'zu': return <path d="M -10 1 Q 0 7 10 1" {...ST} strokeWidth={5} />;
    default: return <path d="M -11 4 A 11 11 0 0 1 11 4" {...ST} strokeWidth={6.5} />;
  }
}

function Mund({ art }: { art: MakiMund }) {
  switch (art) {
    case 'oh': return <ellipse rx={5.5} ry={6.5} {...ST} strokeWidth={4.5} />;
    case 'punkte': return <>{[-10, 0, 10].map(x => <circle key={x} className="maki-punkt" cx={x} r={3.6} />)}</>;
    case 'reden': return <g className="maki-reden"><path d="M -12 -4 H 12 A 12 12 0 0 1 -12 -4 Z" /></g>;
    case 'grinsen': return <path d="M -19 -2 H 19 A 19 14 0 0 1 -19 -2 Z" />;
    case 'wackel': return <path d="M -12 0 Q -6 -5 0 0 Q 6 5 12 0" {...ST} strokeWidth={4.5} />;
    case 'klein': return <path d="M -7 -1 Q 0 4.5 7 -1" {...ST} strokeWidth={4.5} />;
    default: return <path d="M -13 0 H 13 A 13 11 0 0 1 -13 0 Z" />;
  }
}

export interface MakiFigurProps {
  /** Breite in px (die Höhe folgt dem Seitenverhältnis). */
  groesse: number;
  zustand?: MakiZustand;
  /** Antippen: Maki hüpft (und wacht auf). Der Aufrufer bekommt den Klick zusätzlich. */
  onAntippen?: () => void;
  /** Stoß von außen (z. B. „freut sich“): jede Änderung der Zahl lässt Maki einmal hüpfen. */
  stoss?: number;
  titel?: string;
}

export function MakiFigur({ groesse, zustand = 'bereit', onAntippen, stoss = 0, titel = 'Maki' }: MakiFigurProps) {
  const roh = useId().replace(/[^a-zA-Z0-9]/g, '');
  const u = `maki${roh}`;
  const huelle = useRef<HTMLSpanElement>(null);
  const zustandRef = useRef(zustand);
  const anim = useRef({ happyBis: 0, jump: 0, jv: 0, schuettelnAb: -9, poke: false, hover: false });

  // Zustandswechsel: Hüpfen/Schütteln anstoßen wie `setState` im Studio.
  useEffect(() => {
    zustandRef.current = zustand;
    const st = ZUSTAND[zustand];
    const t = performance.now() / 1000;
    if (st.huepfen) { anim.current.happyBis = t + 1.1; anim.current.jv = -170; }
    if (st.schuetteln) anim.current.schuettelnAb = t;
  }, [zustand]);
  useEffect(() => {
    if (!stoss) return;
    const t = performance.now() / 1000;
    anim.current.happyBis = t + 1.1; anim.current.jv = -170; anim.current.poke = true;
  }, [stoss]);

  useEffect(() => {
    const el = huelle.current;
    if (!el) return;
    const ruhig = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = <T extends Element>(s: string) => el.querySelector<T>(s);
    const zeiger = { x: 0, y: 0, aktiv: false, am: 0 };
    const bewegt = (e: PointerEvent) => { zeiger.x = e.clientX; zeiger.y = e.clientY; zeiger.aktiv = true; zeiger.am = performance.now() / 1000; };
    window.addEventListener('pointermove', bewegt, { passive: true });
    const rein = () => { anim.current.hover = true; };
    const raus = () => { anim.current.hover = false; };
    el.addEventListener('pointerenter', rein);
    el.addEventListener('pointerleave', raus);

    const phase = Math.random() * 6.28;
    let lx = 0, ly = 0, gx = 0, gy = 0, blickBis = 0, naechstesBlinzeln = 0.8 + Math.random() * 2.2, es = 1, g = 1;
    let blinzeln: number[] = [];
    let zuletzt = performance.now() / 1000;
    let raf = 0;

    const bild = () => {
      raf = requestAnimationFrame(bild);
      const t = performance.now() / 1000;
      const dt = Math.min(0.1, t - zuletzt);
      zuletzt = t;
      const r = el.getBoundingClientRect();
      if (r.bottom < -60 || r.top > innerHeight + 60) return;
      const st = ZUSTAND[zustandRef.current];
      const a = anim.current;
      if (a.poke) { blinzeln = [t]; a.poke = false; }

      // Blick: fester Blick des Zustands, schlafend nach unten, sonst Zeiger (5 s), sonst ab und zu umsehen.
      let tx: number, ty: number;
      if (st.blick) [tx, ty] = st.blick;
      else if (zustandRef.current === 'schlaeft') { tx = 0; ty = 0.2; }
      else if (zeiger.aktiv && !ruhig && t - zeiger.am < 5) {
        const R = Math.max(280, r.width * 3);
        tx = begrenzen((zeiger.x - (r.left + r.width / 2)) / R); ty = begrenzen((zeiger.y - (r.top + r.height * 0.45)) / R);
      } else {
        if (t > blickBis) { const heim = Math.random() < 0.4; gx = heim ? 0 : Math.random() * 1.2 - 0.6; gy = heim ? 0 : Math.random() * 0.6 - 0.3; blickBis = t + 1.4 + Math.random() * 2; }
        tx = ruhig ? 0 : gx; ty = ruhig ? 0 : gy;
      }
      lx = daempfen(lx, tx, st.blick ? 4 : 7, dt); ly = daempfen(ly, ty, st.blick ? 4 : 7, dt);

      if (t >= naechstesBlinzeln && zustandRef.current !== 'schlaeft') {
        blinzeln = [t]; if (Math.random() < 0.3) blinzeln.push(t + 0.26); naechstesBlinzeln = t + 2.2 + Math.random() * 3;
      }
      let b = 0; for (const s of blinzeln) b = Math.max(b, puls(t, s + 0.09, 0.18));
      const sy = ruhig ? 1 : 1 - 0.88 * b;
      es = daempfen(es, st.augenGroesse ?? 1, 10, dt);

      const froh = t < a.happyBis;
      g = daempfen(g, 1 + (a.hover ? 0.18 : 0) + (froh ? 0.25 : 0), 10, dt);
      const h = Math.min(dt, 1 / 30), acc = -140 * a.jump - 11 * a.jv; a.jv += acc * h; a.jump += a.jv * h;

      const langsam = st.matt ? 0.45 : 1;
      const wippen = ruhig ? 0 : Math.sin(t * 1.7 * langsam + phase) * (st.matt ? 2 : 3.4) + a.jump;
      const schuetteln = ruhig ? 0 : Math.sin(t * 38) * 7 * Math.max(0, 1 - (t - a.schuettelnAb) / 0.6);
      q('.maki-wippen')?.setAttribute('transform', `translate(${lx * 3 + schuetteln * 0.4} ${wippen})`);
      q('.maki-neigung')?.setAttribute('transform', `rotate(${lx * 4.5 + schuetteln + (st.neigung ?? 0) * 10})`);
      q('.maki-schatten')?.setAttribute('rx', String(62 - wippen * 1.1));
      const gesicht = q<SVGGElement>('.maki-gesicht');
      if (gesicht) { gesicht.setAttribute('transform', `translate(${lx * 8} ${ly * 6})`); gesicht.style.opacity = st.matt ? '.55' : '1'; }
      const ey = froh ? -2.5 : 0;
      el.querySelectorAll<SVGGElement>('.maki-auge').forEach(e => {
        const seite = Number(e.dataset.seite);
        e.setAttribute('transform', `translate(${seite * 24} ${-6 + ey}) scale(${es} ${sy * es})`);
      });
      q('.maki-mund')?.setAttribute('transform', `translate(${-lx * 3} 20) scale(${g})`);
      const reden = q('.maki-reden');
      if (reden) reden.setAttribute('transform', `scale(1 ${ruhig ? 0.6 : 0.25 + 0.75 * Math.abs(Math.sin(t * 13) * Math.sin(t * 7.3 + 1))})`);
      el.querySelectorAll('.maki-punkt').forEach((d, i) => d.setAttribute('cy', String(ruhig ? 0 : -4 * Math.max(0, Math.sin(t * 7 - i * 0.9)))));
      const mond = q<SVGCircleElement>('.maki-mond');
      if (mond) { const an = ruhig ? 0.8 : t * 0.9; mond.setAttribute('transform', `translate(${Math.cos(an) * 124} ${Math.sin(an) * 24})`); mond.style.display = Math.sin(an) > 0 ? 'inline' : 'none'; }
      q('.maki-ringe')?.setAttribute('opacity', String(ruhig ? 0.6 : 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t * 6))));
      el.querySelectorAll<SVGTextElement>('.maki-zzz text').forEach((z, i) => {
        const p = (t * 0.45 + i / 3) % 1;
        z.setAttribute('x', String(60 + p * 40 + i * 4)); z.setAttribute('y', String(-70 - p * 60));
        z.setAttribute('opacity', String(Math.sin(p * Math.PI))); z.setAttribute('font-size', String(14 + p * 16));
      });
    };
    raf = requestAnimationFrame(bild);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', bewegt);
      el.removeEventListener('pointerenter', rein);
      el.removeEventListener('pointerleave', raus);
    };
  }, []);

  const st = ZUSTAND[zustand];
  const hi = mische(MAKI.schale, '#ffffff', 0.6), lo = mische(MAKI.schale, '#000000', 0.38);
  const vOben = mische(MAKI.visier, '#ffffff', 0.14);
  const gluehen = `url(#g${u})`;
  const visier = (props: SVGProps<SVGEllipseElement>) => <ellipse cx={0} cy={-4} rx={70} ry={52} {...props} />;
  const antippen = () => {
    const t = performance.now() / 1000;
    anim.current.happyBis = t + 1.1; anim.current.jv = -170; anim.current.poke = true;
    onAntippen?.();
  };

  return (
    <span ref={huelle} onClick={antippen} role={onAntippen ? 'button' : 'img'} aria-label={titel} title={titel}
      tabIndex={onAntippen ? 0 : undefined} onKeyDown={onAntippen ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); antippen(); } } : undefined}
      style={{ display: 'inline-block', width: groesse, height: groesse * (258 / 264), flex: '0 0 auto', cursor: onAntippen ? 'pointer' : 'default', lineHeight: 0 }}>
      <svg viewBox="-132 -142 264 258" width="100%" height="100%" aria-hidden="true" style={{ overflow: 'visible' }}>
        <defs>
          <filter id={`g${u}`} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.2" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
          <radialGradient id={`s${u}`} cx="35%" cy="22%" r="85%"><stop offset="0" stopColor={hi} /><stop offset=".55" stopColor={MAKI.schale} /><stop offset="1" stopColor={lo} /></radialGradient>
          <linearGradient id={`v${u}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={vOben} /><stop offset="1" stopColor={MAKI.visier} /></linearGradient>
          <clipPath id={`c${u}`}>{visier({})}</clipPath>
        </defs>
        <ellipse className="maki-schatten" cx={0} cy={110} rx={62} ry={7} fill="#000" opacity={0.35} />
        <g className="maki-wippen"><g className="maki-neigung">
          <g className="maki-ringe" fill="none" stroke={MAKI.akzent} strokeLinecap="round" strokeWidth={3} style={{ display: st.ringe ? 'inline' : 'none' }}>
            {[-1, 1].map(s => <g key={s}><path d={`M ${s * 112} -14 A 20 20 0 0 ${s > 0 ? 1 : 0} ${s * 112} 14`} /><path d={`M ${s * 120} -26 A 32 32 0 0 ${s > 0 ? 1 : 0} ${s * 120} 26`} /></g>)}
          </g>
          <g transform="translate(0 26) rotate(-10)"><path d="M -124 0 A 124 24 0 0 1 124 0" fill="none" stroke={MAKI.akzent} strokeWidth={4} opacity={0.55} filter={gluehen} /></g>
          <circle r={88} fill={`url(#s${u})`} />
          <path d="M -56 -72 Q -30 -84 4 -82" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={5} strokeLinecap="round" />
          {visier({ fill: `url(#v${u})` })}
          {visier({ fill: 'none', stroke: MAKI.akzent, strokeWidth: 2.6, opacity: 0.9, filter: gluehen })}
          <g clipPath={`url(#c${u})`}>
            <g transform="translate(0 -4)"><g className="maki-gesicht" color={MAKI.akzent} fill="currentColor" filter={gluehen}>
              <ellipse cx={-42} cy={14} rx={8} ry={4.5} fill={MAKI.wange} opacity={0.5} />
              <ellipse cx={42} cy={14} rx={8} ry={4.5} fill={MAKI.wange} opacity={0.5} />
              <g className="maki-auge" data-seite="-1"><Auge art={st.augen ?? 'bogen'} seite={-1} /></g>
              <g className="maki-auge" data-seite="1"><Auge art={st.augen ?? 'bogen'} seite={1} /></g>
              <g className="maki-mund"><Mund art={st.mund ?? 'd'} /></g>
            </g></g>
          </g>
          <path d="M -54 -32 Q -46 -48 -20 -50" fill="none" stroke="#fff" strokeOpacity={0.16} strokeWidth={6} strokeLinecap="round" />
          <g transform="translate(0 26) rotate(-10)">
            <path d="M 124 0 A 124 24 0 0 1 -124 0" fill="none" stroke={MAKI.akzent} strokeWidth={4.5} opacity={0.9} filter={gluehen} />
            <circle className="maki-mond" r={6} fill={MAKI.akzent} filter={gluehen} />
          </g>
          <g className="maki-zzz" fill={MAKI.akzent} fontWeight={700} fontSize={22} style={{ display: st.zzz ? 'inline' : 'none' }}><text>z</text><text>z</text><text>Z</text></g>
        </g></g>
      </svg>
    </span>
  );
}
