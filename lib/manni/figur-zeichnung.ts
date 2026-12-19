// ─── Manni-Figur — Zeichnung und Bewegung (aus dem Zweig check-manni übernommen, 13.12.) (rein, ohne DOM außer dem übergebenen Canvas) ───────────────────────
// Eine leuchtende Glaskugel mit zwei Augen und Lichtring: dieselbe Figur wie auf der Website (dort als Skript, hier als Modul).
// Die Zeichnung (`zeichne`) und die Bewegung (`schritt`) sind von dort übernommen; die Farben kommen als Angabe herein
// (Vorgabe: der Akzent der Check-Seiten), nichts davon ist an eine Marke gebunden. Zustände: ruhig · hoert · denkt · spricht · freut · fehler.
// Kommt eine neue Fassung der Figur: `zeichne` und `schritt` von dort hierher übernehmen, sonst nichts.

export type FigurZustand = 'ruhig' | 'hoert' | 'denkt' | 'spricht' | 'freut' | 'fehler';

/** Vier Farben des Lichts in der Kugel (hell → kräftig → tief → Glanz) und der dunkle Kern. */
export interface FigurFarben { licht: readonly [string, string, string, string]; kern: string; tinte: string }
export const FIGUR_FARBEN: FigurFarben = { licht: ['#C4B5FD', '#A78BFA', '#7C3AED', '#F6F4F0'], kern: '#231A52', tinte: '#0B0C0F' };
/** Kleine Figur im Ton des Vision-Modus (19.12.): dieselbe Lichtfarbe wie der große Lichtmanni — Business petrol, Privat warm. */
export const FIGUR_FARBEN_MODUS: Record<'business' | 'privat', FigurFarben> = {
  business: { licht: ['#8FEDE2', '#4FE0C8', '#21B5AA', '#F6F4F0'], kern: '#0B2E2C', tinte: '#06100F' },
  privat: { licht: ['#FFD9B8', '#F6C08A', '#E8835F', '#F6F4F0'], kern: '#3A1C14', tinte: '#0F0907' },
};
const FEHLER_LICHT = ['#ff5a4e', '#ff9a5a', '#ff6b9a', '#ffb08a'] as const;

export interface FigurModell {
  t: number; halo: number; arc: number; sc: number; spin: number; warn: number; hap: number; eyeH: number;
  ex: number; ey: number; ring: number; bob: number; hop: number; hopV: number; shx: number; lx: number; ly: number; blink: number; talk: number;
}
export const figurNeu = (): FigurModell => ({ t: 0, halo: .25, arc: 1, sc: 1, spin: 0, warn: 0, hap: 0, eyeH: 1, ex: 0, ey: 0, ring: 0, bob: 0, hop: 0, hopV: 0, shx: 0, lx: 0, ly: 0, blink: 0, talk: 0 });

const naeher = (jetzt: number, ziel: number, tempo: number, dt: number) => jetzt + (ziel - jetzt) * (1 - Math.exp(-tempo * dt));
function rund(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const q = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + q, y); g.arcTo(x + w, y, x + w, y + h, q); g.arcTo(x + w, y + h, x, y + h, q); g.arcTo(x, y + h, x, y, q); g.arcTo(x, y, x + w, y, q); g.closePath();
}

/** Zeichnet die Figur in die Fläche w × h (in Bildpunkten des Canvas). */
export function zeichne(g: CanvasRenderingContext2D, w: number, h: number, m: FigurModell, farben: FigurFarben = FIGUR_FARBEN): void {
  g.save(); g.clearRect(0, 0, w, h);
  const S = Math.min(w, h), klein = S < 56;
  const R = S * .31 * m.sc;
  const cx = w / 2 + m.lx * S * .015 + m.shx * S;
  const cy = h * .5 + (m.bob + m.ly * .01 - m.hop * .05) * S;
  const licht = farben.licht;

  // Lichtring
  if (m.halo > .01) {
    const hc = m.warn > .5 ? FEHLER_LICHT : licht, hg = g.createConicGradient(m.spin, cx, cy);
    [...hc, hc[0]].forEach((c, i) => hg.addColorStop(i / 4, c));
    g.save(); g.globalAlpha = Math.min(1, .2 + .7 * m.halo); g.strokeStyle = hg; g.lineCap = 'round';
    g.lineWidth = Math.max(1, S * (.006 + .014 * m.halo));
    if (!klein) { g.shadowColor = m.warn > .5 ? 'rgba(255,90,78,.8)' : licht[1]; g.shadowBlur = S * .06 * m.halo; }
    const a0 = m.spin * 1.5, rad = R * (1.24 + .06 * (1 - m.arc) + m.ring);
    g.beginPath(); g.arc(cx, cy, rad, a0, a0 + Math.PI * 2 * Math.max(.05, m.arc)); g.stroke(); g.restore();
  }
  // Bodenschatten
  if (!klein) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(cx, cy + R * 1.55, R * .7, R * .1, 0, 0, Math.PI * 2); g.fill(); }

  // Glaskugel mit Licht im Kern
  g.save(); g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.clip();
  g.fillStyle = farben.kern; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.globalCompositeOperation = 'lighter';
  const flecken = (cols: readonly string[], alpha: number) => {
    if (alpha < .01) return; g.globalAlpha = alpha;
    cols.forEach((c, i) => {
      const a = m.spin * (1 + i * .3) + i * 1.7, bx = cx + Math.cos(a) * R * .5, by = cy + Math.sin(a * 1.1) * R * .45 + R * .15;
      const v = g.createRadialGradient(bx, by, 0, bx, by, R * .9); v.addColorStop(0, `${c}b0`); v.addColorStop(1, `${c}00`);
      g.fillStyle = v; g.fillRect(cx - R, cy - R, R * 2, R * 2);
    });
  };
  flecken(licht, 1 - m.warn * .85); flecken(FEHLER_LICHT, m.warn);
  if (m.talk > .01) {
    g.globalAlpha = 1; const v = g.createRadialGradient(cx, cy + R * .2, 0, cx, cy + R * .2, R);
    v.addColorStop(0, `rgba(255,255,255,${(m.talk * .28).toFixed(3)})`); v.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = v; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  }
  g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  const rand = g.createRadialGradient(cx, cy, R * .6, cx, cy, R); rand.addColorStop(0, 'rgba(255,255,255,0)'); rand.addColorStop(1, 'rgba(255,255,255,.38)');
  g.fillStyle = rand; g.fillRect(cx - R, cy - R, R * 2, R * 2);
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(cx - R * .4, cy - R * .56, R * .24, R * .09, -.5, 0, Math.PI * 2); g.fill();

  // Augen
  const ex = cx + (m.lx * .22 + m.ex) * R, ey = cy + (m.ly * .14 + m.ey) * R;
  const ew = R * (klein ? .17 : .14), eh = R * .32 * m.eyeH;
  g.fillStyle = farben.tinte; g.strokeStyle = farben.tinte; g.lineCap = 'round';
  for (const seite of [-1, 1]) {
    const X = ex + seite * R * .25;
    if (m.hap > .5) { g.lineWidth = ew * .85; g.beginPath(); g.arc(X, ey + ew * .5, ew * 1.05, Math.PI * 1.15, Math.PI * 1.85); g.stroke(); }
    else {
      const hh = Math.max(ew * .35, eh * (1 - .92 * m.blink)); rund(g, X - ew / 2, ey - hh / 2, ew, hh, ew / 2); g.fill();
      if (m.warn > .5 && !klein) { g.lineWidth = ew * .45; g.beginPath(); g.moveTo(X + seite * ew * 1.1, ey - eh * .62); g.lineTo(X - seite * ew * .9, ey - eh * .9); g.stroke(); }
    }
  }
  g.restore();
}

/**
 * Ein Zeitschritt der Bewegung. `rede` = wie stark sie gerade spricht (0 … 1), `blick` = wohin sie schaut (−1 … 1 je Achse),
 * `lid` = Lidschlag (0 offen … 1 zu), `seit` = Sekunden seit dem Wechsel des Zustands, `still` = „weniger Bewegung“.
 */
export function schritt(m: FigurModell, dt: number, z: FigurZustand, rede: number, blick: readonly [number, number], lid: number, seit: number, still: boolean): void {
  m.t += dt; m.talk = naeher(m.talk, rede, 18, dt);
  const von = (o: Partial<Record<FigurZustand, number>>, sonst: number) => o[z] ?? sonst;
  m.halo = naeher(m.halo, z === 'spricht' ? .5 + .5 * rede : von({ ruhig: .25, hoert: 1, denkt: .85, freut: 1, fehler: .9 }, .25), 8, dt);
  m.arc = naeher(m.arc, z === 'denkt' ? .6 : 1, 6, dt);
  m.sc = naeher(m.sc, von({ hoert: 1.06, freut: 1.04 }, 1) * (z === 'spricht' ? 1 + rede * .04 : 1), 14, dt);
  m.spin += dt * von({ ruhig: .5, hoert: .8, denkt: 2.4, spricht: 1, freut: 1.8, fehler: .3 }, .5) * (still ? 0 : 1);
  m.warn = naeher(m.warn, z === 'fehler' ? 1 : 0, 6, dt);
  m.hap = naeher(m.hap, z === 'freut' ? 1 : 0, 10, dt);
  m.eyeH = naeher(m.eyeH, z === 'spricht' ? 1 - rede * .22 : von({ hoert: 1.12, denkt: .7, fehler: .8 }, 1), 14, dt);
  m.ex = naeher(m.ex, z === 'denkt' ? .12 : 0, 6, dt); m.ey = naeher(m.ey, z === 'denkt' ? -.16 : 0, 6, dt);
  m.ring = z === 'hoert' && !still ? .05 * Math.sin(m.t * 6) : 0;
  m.bob = still ? 0 : Math.sin(m.t * 1.5) * .012;
  m.hopV += (-m.hop * 160 - m.hopV * 9) * dt; m.hop += m.hopV * dt;
  m.shx = z === 'fehler' && seit < .6 && !still ? Math.sin(m.t * 48) * (.6 - seit) * .05 : 0;
  m.lx = naeher(m.lx, blick[0], 7, dt); m.ly = naeher(m.ly, blick[1], 7, dt);
  m.blink = z === 'freut' ? 0 : lid;
}

/** Ein kleiner Hüpfer (z. B. wenn eine Antwort ankommt). */
export const huepfen = (m: FigurModell, kraft = 1): void => { m.hopV += 2.6 * kraft; };
