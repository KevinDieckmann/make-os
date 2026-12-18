'use client';

// ─── Manni — die Figur des Assistenten in MAKE OS (13.12., Kevin: „diese Figur wird reingenommen und verbaut“) ───────────────────────
// Dieselbe leuchtende Kugel mit Augen wie auf der Website und im Innovations-Check (Zweig check-manni). Reine Anzeige: kein Modellaufruf, kein Abruf, nichts gespeichert. Sie zeigt nur, was die Seite ihr sagt (`zustand`), schaut dem Zeiger
// nach und blinzelt. Gezeichnet wird nur, solange die Seite zu sehen ist; mit „weniger Bewegung“ steht sie still und wechselt nur den Ausdruck.
// Für Vorleser ist sie unsichtbar (was sie sagt, steht als Text daneben).

import { useEffect, useRef } from 'react';
import { figurNeu, huepfen, schritt, zeichne, type FigurFarben, type FigurZustand } from '@/lib/manni/figur-zeichnung';

interface Props {
  zustand: FigurZustand;
  /** Kantenlänge in CSS-Punkten; ohne Angabe bestimmt die Klasse die Breite (die Fläche bleibt quadratisch). */
  groesse?: number;
  farben?: FigurFarben;
  /** Zählt hoch, wenn sie kurz hüpfen soll (eine Antwort ist angekommen). */
  huepfer?: number;
  className?: string;
}

export function ManniFigur({ zustand, groesse, farben, huepfer = 0, className }: Props) {
  const flaeche = useRef<HTMLCanvasElement>(null);
  const stand = useRef({ zustand, seit: 0, huepfer, farben });
  const huepferRef = useRef(huepfer);
  useEffect(() => { huepferRef.current = huepfer; }, [huepfer]);
  // Der neue Zustand wirkt im nächsten Bild; die Schleife selbst läuft weiter.
  useEffect(() => { if (stand.current.zustand !== zustand) { stand.current.zustand = zustand; stand.current.seit = 0; } stand.current.farben = farben; }, [zustand, farben]);

  useEffect(() => {
    const c = flaeche.current, g = c?.getContext('2d');
    if (!c || !g || typeof g.createConicGradient !== 'function') return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const m = figurNeu();
    let rahmen = 0, zuletzt = 0, naechsterLid = 2 + Math.random() * 3, lidSeit = -1, kante = 0;
    const blick: [number, number] = [0, 0];
    const messen = () => { const r = c.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1), k = Math.max(1, Math.round(Math.min(r.width, r.height) * d)); if (k !== kante) { kante = k; c.width = k; c.height = k; } };
    const zeiger = (e: PointerEvent) => { const r = c.getBoundingClientRect(); blick[0] = Math.max(-1, Math.min(1, (e.clientX - (r.left + r.width / 2)) / 420)); blick[1] = Math.max(-1, Math.min(1, (e.clientY - (r.top + r.height / 2)) / 320)); };
    const bild = (t: number) => {
      rahmen = requestAnimationFrame(bild);
      if (document.hidden) { zuletzt = t; return; }
      const dt = Math.min(.05, zuletzt ? (t - zuletzt) / 1000 : .016); zuletzt = t;
      const s = stand.current; s.seit += dt;
      if (s.huepfer !== huepferRef.current) { s.huepfer = huepferRef.current; if (!still) huepfen(m); }
      // Lidschlag: alle paar Sekunden kurz zu
      naechsterLid -= dt; if (naechsterLid <= 0) { lidSeit = 0; naechsterLid = 2.4 + Math.random() * 3.6; }
      let lid = 0; if (lidSeit >= 0) { lidSeit += dt; lid = lidSeit < .07 ? lidSeit / .07 : lidSeit < .16 ? 1 - (lidSeit - .07) / .09 : 0; if (lidSeit >= .16) lidSeit = -1; }
      const rede = s.zustand === 'spricht' && !still ? .5 + .5 * Math.sin(t / 70) * Math.sin(t / 190) : 0;
      // Beim Nachdenken schaut sie nach oben weg, sonst dem Zeiger nach
      schritt(m, still ? 1 : dt, s.zustand, Math.max(0, rede), s.zustand === 'denkt' ? [0, 0] : blick, still ? 0 : lid, s.seit, still);
      messen(); zeichne(g, kante, kante, m, s.farben);
    };
    messen(); rahmen = requestAnimationFrame(bild);
    window.addEventListener('pointermove', zeiger, { passive: true });
    return () => { cancelAnimationFrame(rahmen); window.removeEventListener('pointermove', zeiger); };
  }, []);

  return <canvas ref={flaeche} className={className} aria-hidden="true" style={groesse ? { width: groesse, height: groesse, display: 'block' } : { aspectRatio: '1 / 1', display: 'block' }} />;
}
