/* ═══════════════ NEXO: die Figur auf den Seiten (28.11.) ═══════════════
   Eine leuchtende Glaskugel mit zwei Augen und Lichtring. Die Zeichnung (draw) und die Bewegung (step) stammen aus Kevins eigenem Paket; geändert sind nur die Farben (auf die Marke gebracht) und zwei Angaben beim Zeichnen: o.cols = eigene vier Farben, o.behalten = die Fläche vorher nicht leeren, o.ohneSchatten = ohne Bodenschatten (im Haus schwebt sie frei)
   (ki-charaktere/integration/public/nexo/nexo.js, Stand 28.11.); weggelassen sind die Web Component (ihr <style> im Shadow DOM verträgt sich nicht mit style-src 'self'),
   das Statuswort, das statische SVG und der Chat. Zustände: idle | listen | think | speak | happy | error | sleep.
   NEXO.fresh() = neues Modell · NEXO.step(m, dt, zustand, talk, blick[x, y], lidschlag, seitWechsel) · NEXO.draw(ctx, w, h, m, {}) · NEXO.reduced
   Kommt eine neue Fassung der Figur: draw und step von dort hierher übernehmen, sonst nichts. */
const NEXO = (() => {
const COLS = ["#C4B5FD", "#A78BFA", "#7C3AED", "#F6F4F0"]; // Farben der Marke (css/fokus.css): helles Lavendel, Lavendel, Violett, Papier. Im Paket: "#7ff3ee", "#b9a2ff", "#ff7ac6", "#ffdfa9"
const ERR  = ["#ff5a4e", "#ff9a5a", "#ff6b9a", "#ffb08a"];
const INK = "#0B0C0F", CORE = "#231A52"; // Nacht der Marke; der Kern ein dunkles Violett. Im Paket: "#0b0d26", "#1a1f55"
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const damp = (c, t, l, dt) => c + (t - c) * (1 - Math.exp(-l * dt));
const pulse = (t, at, len) => { const x = Math.abs(t - at) / (len / 2); return x >= 1 ? 0 : 1 - x * x * (3 - 2 * x); };
const rr = (ctx, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
/* Ausgangszustand des Modells */
const fresh = () => ({ t: 0, state: "idle", halo: .25, arc: 1, sc: 1, spin: 0, warn: 0, dim: 0, hap: 0, sleepy: 0, eyeH: 1,
  ex: 0, ey: 0, ring: 0, bob: 0, hop: 0, hopV: 0, shx: 0, lx: 0, ly: 0, blink: 0, talk: 0 });

/* ═════════ Zeichnen ═════════ */
function draw(ctx, w, h, m, o = {}) {
  ctx.save(); if (!o.behalten) ctx.clearRect(0, 0, w, h); const FARBEN = o.cols || COLS;
  const S = Math.min(w, h), small = S < 56, lab = o.label && !small;
  const R = S * (lab ? .27 : .31) * m.sc;
  const cx = w / 2 + m.lx * S * .015 + m.shx * S;
  const cy = h * (lab ? .44 : .5) + (m.bob + m.ly * .01 - m.hop * .05) * S;

  /* Halo */
  if (m.halo > .01) {
    const hc = m.warn > .5 ? ERR : FARBEN, hg = ctx.createConicGradient(m.spin, cx, cy);
    hc.concat(hc[0]).forEach((c, i) => hg.addColorStop(i / 4, c));
    ctx.save(); ctx.globalAlpha = Math.min(1, .2 + .7 * m.halo); ctx.strokeStyle = hg; ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, S * (.006 + .014 * m.halo));
    if (!small) { ctx.shadowColor = m.warn > .5 ? "rgba(255,90,78,.8)" : o.cols ? o.cols[1] : "rgba(167,139,250,.9)"; ctx.shadowBlur = S * .06 * m.halo; }
    const a0 = m.spin * 1.5, rad = R * (1.24 + .06 * (1 - m.arc) + m.ring);
    ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a0 + Math.PI * 2 * Math.max(.05, m.arc)); ctx.stroke(); ctx.restore();
  }
  /* Bodenschatten */
  if (!small && !o.ohneSchatten) { ctx.fillStyle = `rgba(0,0,0,${(.22 * (1 - m.dim * .5)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(cx, cy + R * 1.55, R * .7, R * .1, 0, 0, Math.PI * 2); ctx.fill(); }

  /* Glaskugel mit Kern-Licht */
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = o.kern || CORE; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.globalCompositeOperation = "lighter";
  const blobs = (cols, alpha) => { if (alpha < .01) return; ctx.globalAlpha = alpha;
    cols.forEach((c, i) => { const a = m.spin * (1 + i * .3) + i * 1.7, bx = cx + Math.cos(a) * R * .5, by = cy + Math.sin(a * 1.1) * R * .45 + R * .15;
      const g = ctx.createRadialGradient(bx, by, 0, bx, by, R * .9); g.addColorStop(0, c + "b0"); g.addColorStop(1, c + "00");
      ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); }); };
  blobs(FARBEN, (1 - m.dim) * (1 - m.warn * .85)); blobs(ERR, m.warn * (1 - m.dim));
  if (m.talk > .01) { ctx.globalAlpha = 1; const g = ctx.createRadialGradient(cx, cy + R * .2, 0, cx, cy + R * .2, R);
    g.addColorStop(0, `rgba(255,255,255,${(m.talk * .28).toFixed(3)})`); g.addColorStop(1, "rgba(255,255,255,0)"); ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2); }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over";
  const fr = ctx.createRadialGradient(cx, cy, R * .6, cx, cy, R); fr.addColorStop(0, "rgba(255,255,255,0)"); fr.addColorStop(1, "rgba(255,255,255,.38)");
  ctx.fillStyle = fr; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
  ctx.restore();
  ctx.fillStyle = `rgba(255,255,255,${(.6 * (1 - m.dim * .5)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(cx - R * .4, cy - R * .56, R * .24, R * .09, -.5, 0, Math.PI * 2); ctx.fill();

  /* Augen */
  const ex = cx + (m.lx * .22 + m.ex) * R, ey = cy + (m.ly * .14 + m.ey) * R;
  const ew = R * (small ? .17 : .14), eh = R * .32 * m.eyeH;
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineCap = "round";
  for (const sd of [-1, 1]) {
    const X = ex + sd * R * .25;
    if (m.hap > .5) { ctx.lineWidth = ew * .85; ctx.beginPath(); ctx.arc(X, ey + ew * .5, ew * 1.05, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke(); }
    else if (m.sleepy > .5) { ctx.lineWidth = ew * .7; ctx.beginPath(); ctx.arc(X, ey - ew * .4, ew * 1.05, Math.PI * .15, Math.PI * .85); ctx.stroke(); }
    else {
      const hh = Math.max(ew * .35, eh * (1 - .92 * m.blink)); rr(ctx, X - ew / 2, ey - hh / 2, ew, hh, ew / 2); ctx.fill();
      if (m.warn > .5 && !small) { ctx.lineWidth = ew * .45; ctx.beginPath(); ctx.moveTo(X + sd * ew * 1.1, ey - eh * .62); ctx.lineTo(X - sd * ew * .9, ey - eh * .9); ctx.stroke(); }
    }
  }
  /* Schlaf-Zs */
  if (m.sleepy > .5 && !small) {
    ctx.fillStyle = o.theme === "light" ? "rgba(26,31,85,.7)" : "rgba(193,247,245,.85)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let k = 0; k < 2; k++) { const p = reduced ? .3 + k * .3 : (m.t * .35 + k * .5) % 1;
      ctx.globalAlpha = Math.sin(p * Math.PI); ctx.font = `700 ${Math.round(R * .22 * (.7 + p * .6))}px Audiowide, Urbanist, sans-serif`;
      ctx.fillText("z", cx + R * (.85 + p * .35), cy - R * (.75 + p * .6)); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/* ═════════ Animation ═════════ */
function step(m, dt, st, talk, look, blink, since) {
  m.t += dt; m.state = st; m.talk = damp(m.talk, talk, 18, dt);
  const v = (o, d) => (st in o ? o[st] : d);
  m.halo = damp(m.halo, st === "speak" ? .5 + .5 * talk : v({ idle: .25, listen: 1, think: .85, happy: 1, error: .9, sleep: 0 }, .25), 8, dt);
  m.arc = damp(m.arc, st === "think" ? .6 : 1, 6, dt);
  m.sc = damp(m.sc, v({ listen: 1.06, happy: 1.04, sleep: .96 }, 1) * (st === "speak" ? 1 + talk * .04 : 1), 14, dt);
  m.spin += dt * v({ idle: .5, listen: .8, think: 2.4, speak: 1, happy: 1.8, error: .3, sleep: .12 }, .5) * (reduced ? 0 : 1);
  m.warn = damp(m.warn, st === "error" ? 1 : 0, 6, dt);
  m.dim = damp(m.dim, st === "sleep" ? .55 : 0, 3, dt);
  m.hap = damp(m.hap, st === "happy" ? 1 : 0, 10, dt);
  m.sleepy = damp(m.sleepy, st === "sleep" ? 1 : 0, 6, dt);
  m.eyeH = damp(m.eyeH, st === "speak" ? 1 - talk * .22 : v({ listen: 1.12, think: .7, error: .8 }, 1), 14, dt);
  m.ex = damp(m.ex, st === "think" ? .12 : 0, 6, dt); m.ey = damp(m.ey, st === "think" ? -.16 : 0, 6, dt);
  m.ring = st === "listen" && !reduced ? .05 * Math.sin(m.t * 6) : 0;
  m.bob = reduced ? 0 : Math.sin(m.t * (st === "sleep" ? .8 : 1.5)) * .012;
  m.hopV += (-m.hop * 160 - m.hopV * 9) * dt; m.hop += m.hopV * dt;
  m.shx = st === "error" && since < .6 && !reduced ? Math.sin(m.t * 48) * (.6 - since) * .05 : 0;
  m.lx = damp(m.lx, st === "sleep" ? 0 : look[0], 7, dt); m.ly = damp(m.ly, st === "sleep" ? 0 : look[1], 7, dt);
  m.blink = st === "sleep" || st === "happy" ? 0 : blink;
}
/* Farbstich je Agent (0 blauviolett · 1 die Farben der Marke · 2 rotviolett) und die kleine Marke seiner Arbeit unten rechts an der Kugel (lupe | haken | beitrag | plus | stern | pfeil | wissen); S = Kantenlänge der Fläche, in der die Figur steht. */
const TOENE = [["#C7D2FE", "#818CF8", "#6366F1", "#F6F4F0"], null, ["#F0ABFC", "#C084FC", "#A855F7", "#F6F4F0"],
  ["#FDBA74", "#FB923C", "#F2632A", "#FFF3E6"], ["#93C5FD", "#60A5FA", "#2563EB", "#EEF4FF"]]; // 3 orange = Sichtbarkeit (MAKE Studios) · 4 blau = Vertrieb (MAKE Revenue)
const KERNE = [null, null, null, "#4A1F12", "#14244F"]; // dunkler Kern passend zum Farbstich (sonst der violette der Marke)
function marke(g, S, art, x0 = 0, y0 = 0) {
  const R = S * .31, zx = x0 + S / 2 + R * .86, zy = y0 + S / 2 + R * .8, r = R * .36, T = Math.PI * 2; g.save(); g.lineCap = "round"; g.lineJoin = "round";
  g.fillStyle = INK; g.beginPath(); g.arc(zx, zy, r, 0, T); g.fill(); g.strokeStyle = "#A78BFA"; g.lineWidth = Math.max(1, r * .14); g.stroke();
  g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = Math.max(1, r * .2); g.beginPath();
  if (art === "lupe") { g.arc(zx - r * .12, zy - r * .12, r * .3, 0, T); g.moveTo(zx + r * .12, zy + r * .12); g.lineTo(zx + r * .46, zy + r * .46); g.stroke(); }
  else if (art === "haken") { g.moveTo(zx - r * .42, zy + r * .02); g.lineTo(zx - r * .1, zy + r * .34); g.lineTo(zx + r * .44, zy - r * .3); g.stroke(); }
  else if (art === "beitrag") { g.moveTo(zx - r * .24, zy - r * .36); g.lineTo(zx + r * .38, zy); g.lineTo(zx - r * .24, zy + r * .36); g.closePath(); g.fill(); }
  else if (art === "plus") { g.moveTo(zx - r * .4, zy); g.lineTo(zx + r * .4, zy); g.moveTo(zx, zy - r * .4); g.lineTo(zx, zy + r * .4); g.stroke(); }
  else if (art === "stern") { for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = (i % 2 ? .22 : .5) * r; g[i ? "lineTo" : "moveTo"](zx + Math.cos(a) * q, zy + Math.sin(a) * q); } g.closePath(); g.fill(); }
  else if (art === "pfeil") { g.moveTo(zx - r * .42, zy); g.lineTo(zx + r * .4, zy); g.moveTo(zx + r * .1, zy - r * .3); g.lineTo(zx + r * .4, zy); g.lineTo(zx + r * .1, zy + r * .3); g.stroke(); }
  else if (art === "wissen") { for (const [dx, dy] of [[-.3, .22], [.3, .22], [0, -.3]]) { g.moveTo(zx + dx * r + r * .13, zy + dy * r); g.arc(zx + dx * r, zy + dy * r, r * .13, 0, T); } g.fill(); g.beginPath(); g.lineWidth = Math.max(1, r * .1); g.moveTo(zx - r * .3, zy + r * .22); g.lineTo(zx, zy - r * .3); g.lineTo(zx + r * .3, zy + r * .22); g.closePath(); g.stroke(); }
  g.restore();
}
return { fresh, draw, step, reduced, clamp, rand, pulse, COLS, TOENE, KERNE, marke };
})();
