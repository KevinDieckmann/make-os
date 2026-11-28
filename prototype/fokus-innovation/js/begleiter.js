const NEXO = (() => {
const COLS = ["#C4B5FD", "#A78BFA", "#7C3AED", "#F6F4F0"];
const ERR  = ["#ff5a4e", "#ff9a5a", "#ff6b9a", "#ffb08a"];
const INK = "#0B0C0F", CORE = "#231A52";
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = -1, b = 1) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random() * (b - a);
const damp = (c, t, l, dt) => c + (t - c) * (1 - Math.exp(-l * dt));
const pulse = (t, at, len) => { const x = Math.abs(t - at) / (len / 2); return x >= 1 ? 0 : 1 - x * x * (3 - 2 * x); };
const rr = (ctx, x, y, w, h, r) => { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); };
const fresh = () => ({ t: 0, state: "idle", halo: .25, arc: 1, sc: 1, spin: 0, warn: 0, dim: 0, hap: 0, sleepy: 0, eyeH: 1,
  ex: 0, ey: 0, ring: 0, bob: 0, hop: 0, hopV: 0, shx: 0, lx: 0, ly: 0, blink: 0, talk: 0 });
function draw(ctx, w, h, m, o = {}) {
  ctx.save(); if (!o.behalten) ctx.clearRect(0, 0, w, h); const FARBEN = o.cols || COLS;
  const S = Math.min(w, h), small = S < 56, lab = o.label && !small;
  const R = S * (lab ? .27 : .31) * m.sc;
  const cx = w / 2 + m.lx * S * .015 + m.shx * S;
  const cy = h * (lab ? .44 : .5) + (m.bob + m.ly * .01 - m.hop * .05) * S;
  if (m.halo > .01) {
    const hc = m.warn > .5 ? ERR : FARBEN, hg = ctx.createConicGradient(m.spin, cx, cy);
    hc.concat(hc[0]).forEach((c, i) => hg.addColorStop(i / 4, c));
    ctx.save(); ctx.globalAlpha = Math.min(1, .2 + .7 * m.halo); ctx.strokeStyle = hg; ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1, S * (.006 + .014 * m.halo));
    if (!small) { ctx.shadowColor = m.warn > .5 ? "rgba(255,90,78,.8)" : "rgba(167,139,250,.9)"; ctx.shadowBlur = S * .06 * m.halo; }
    const a0 = m.spin * 1.5, rad = R * (1.24 + .06 * (1 - m.arc) + m.ring);
    ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a0 + Math.PI * 2 * Math.max(.05, m.arc)); ctx.stroke(); ctx.restore();
  }
  if (!small && !o.ohneSchatten) { ctx.fillStyle = `rgba(0,0,0,${(.22 * (1 - m.dim * .5)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(cx, cy + R * 1.55, R * .7, R * .1, 0, 0, Math.PI * 2); ctx.fill(); }
  ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = CORE; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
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
  if (m.sleepy > .5 && !small) {
    ctx.fillStyle = o.theme === "light" ? "rgba(26,31,85,.7)" : "rgba(193,247,245,.85)"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    for (let k = 0; k < 2; k++) { const p = reduced ? .3 + k * .3 : (m.t * .35 + k * .5) % 1;
      ctx.globalAlpha = Math.sin(p * Math.PI); ctx.font = `700 ${Math.round(R * .22 * (.7 + p * .6))}px Audiowide, Urbanist, sans-serif`;
      ctx.fillText("z", cx + R * (.85 + p * .35), cy - R * (.75 + p * .6)); }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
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
const TOENE = [["#C7D2FE", "#818CF8", "#6366F1", "#F6F4F0"], null, ["#F0ABFC", "#C084FC", "#A855F7", "#F6F4F0"]];
function marke(g, S, art, x0 = 0, y0 = 0) {
  const R = S * .31, zx = x0 + S / 2 + R * .86, zy = y0 + S / 2 + R * .8, r = R * .36, T = Math.PI * 2; g.save(); g.lineCap = "round"; g.lineJoin = "round";
  g.fillStyle = INK; g.beginPath(); g.arc(zx, zy, r, 0, T); g.fill(); g.strokeStyle = "#A78BFA"; g.lineWidth = Math.max(1, r * .14); g.stroke();
  g.strokeStyle = "#fff"; g.fillStyle = "#fff"; g.lineWidth = Math.max(1, r * .2); g.beginPath();
  if (art === "lupe") { g.arc(zx - r * .12, zy - r * .12, r * .3, 0, T); g.moveTo(zx + r * .12, zy + r * .12); g.lineTo(zx + r * .46, zy + r * .46); g.stroke(); }
  else if (art === "haken") { g.moveTo(zx - r * .42, zy + r * .02); g.lineTo(zx - r * .1, zy + r * .34); g.lineTo(zx + r * .44, zy - r * .3); g.stroke(); }
  else if (art === "beitrag") { g.moveTo(zx - r * .24, zy - r * .36); g.lineTo(zx + r * .38, zy); g.lineTo(zx - r * .24, zy + r * .36); g.closePath(); g.fill(); }
  g.restore();
}
return { fresh, draw, step, reduced, clamp, rand, pulse, COLS, TOENE, marke };
})();
(() => {
  const D = (document.currentScript && document.currentScript.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false;
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });
  const bilder = () => {
    const F = [...document.querySelectorAll('canvas[data-nexo]')].map((c, nr) => { const g = c.getContext && c.getContext('2d'); return g && g.createConicGradient ? { c, g, m: NEXO.fresh(), S: 0, da: false, ton: +(c.dataset.ton ?? 1) || 0, zeichen: c.dataset.zeichen || '', zustand: 'idle', seit: 0, blick: [0, 0], blickBis: 0, lidAm: 1200 + nr * 900, lider: [] } : null; }).filter(Boolean);
    if (!F.length) return;
    const fit = (f) => { const b = f.c.clientWidth || 96, dpr = Math.min(2, window.devicePixelRatio || 1); f.S = b; f.c.width = f.c.height = Math.round(b * dpr); f.g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const male = (f) => { NEXO.draw(f.g, f.S, f.S, f.m, { cols: NEXO.TOENE[f.ton] || null, ohneSchatten: f.c.dataset.schatten === 'aus' }); if (f.zeichen) NEXO.marke(f.g, f.S, f.zeichen); };
    for (const f of F) { fit(f); f.m.spin = 0.9 + f.ton * 1.7; male(f); }
    let neu = 0; addEventListener('resize', () => { clearTimeout(neu); neu = setTimeout(() => { for (const f of F) { fit(f); male(f); } }, 200); }, { passive: true });
    if (NEXO.reduced || !('IntersectionObserver' in window)) return;
    let raf = 0, alt = 0;
    const bild = (now) => {
      raf = 0; if (document.hidden || !F.some((f) => f.da)) return; raf = requestAnimationFrame(bild);
      if (now - alt < 30) return; const ds = Math.min(0.1, (now - alt) / 1000); alt = now; const mitZeiger = now - zeigerAm < 5000;
      for (const f of F) { if (!f.da) continue; const r = f.c.getBoundingClientRect(), drin = mitZeiger && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
        const soll = drin ? 'happy' : 'idle'; if (soll !== f.zustand) { f.zustand = soll; f.seit = 0; if (drin) f.m.hopV = 2.6; } f.seit += ds;
        if (!mitZeiger && now > f.blickBis) { f.blick = Math.random() < 0.4 ? [0, 0] : [NEXO.rand(-0.7, 0.7), NEXO.rand(-0.4, 0.4)]; f.blickBis = now + NEXO.rand(1400, 3400); }
        const schau = mitZeiger ? [NEXO.clamp((mx - (r.left + r.width / 2)) / 420), NEXO.clamp((my - (r.top + r.height / 2)) / 420)] : f.blick;
        if (now >= f.lidAm) { f.lider = [now]; f.lidAm = now + NEXO.rand(2200, 5200); }
        let lid = 0; for (const s of f.lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(f.m, ds, f.zustand, 0, schau, lid, f.seit); male(f); }
    };
    const an = () => { if (!raf && !document.hidden) { alt = performance.now(); raf = requestAnimationFrame(bild); } };
    const io = new IntersectionObserver((es) => { for (const e of es) { const f = F.find((x) => x.c === e.target); if (f) f.da = e.isIntersecting; } heldDa = F.some((f) => f.da && f.c.classList.contains('nexo-held')); an(); }, { rootMargin: '80px' });
    for (const f of F) io.observe(f.c); document.addEventListener('visibilitychange', an);
    heldDa = F.some((f) => f.c.classList.contains('nexo-held') && f.c.getBoundingClientRect().bottom > 0 && f.c.getBoundingClientRect().top < innerHeight);
  };
  const los = () => {
    const c = document.createElement('canvas'), g = c.getContext && c.getContext('2d'); if (!g || !g.createConicGradient) return;
    const schmal = matchMedia('(max-width: 767px)'), cl = NEXO.clamp;
    const B = { HEREIN: 1700, HEREIN_AB: 900, FROH: 1500, HUEPF_ALLE: 14000, SCHLAF_AB: 90000, TAKT: 30, TAKT_SCHLAF: 100 };
    const sanft = (t) => { t = cl(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
    const st = c.style; c.className = 'begleiter-seite'; c.setAttribute('aria-hidden', 'true');
    st.position = 'fixed'; st.zIndex = '39'; st.pointerEvents = 'none'; st.opacity = '0'; st.willChange = 'transform, opacity';
    let S = 0;
    const imHaus = () => root.dataset.begleiter === 'haus', MEIDET = D.meidet || '';
    const sichtbar = (el) => (el.checkVisibility ? el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : getComputedStyle(el).visibility !== 'hidden');
    const heben = () => {
      if (!MEIDET) return 0; const unten = parseFloat(st.bottom) || 0, links = innerWidth - (parseFloat(st.right) || 0) - S; let h = 0;
      for (const el of document.querySelectorAll(MEIDET)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.right < links || r.top >= innerHeight - unten || r.bottom <= innerHeight - unten - S || !sichtbar(el)) continue; h = Math.max(h, innerHeight - unten - r.top + 4); }
      return Math.min(h, innerHeight * 0.4);
    };
    const masse = () => {
      S = schmal.matches ? 68 : 104; const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(S * dpr); st.width = st.height = S + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.right = (schmal.matches ? 2 : 8) + 'px'; st.bottom = (schmal.matches ? +(D.untenHandy ?? 8) : +(D.unten ?? 8)) + 'px';
    };
    const m = NEXO.fresh();
    masse(); document.body.appendChild(c);
    addEventListener('beforeprint', () => { st.display = 'none'; }); addEventListener('afterprint', () => { st.display = ''; });
    if (NEXO.reduced) {
      const still = () => { masse(); NEXO.draw(g, S, S, m, {}); st.opacity = imHaus() ? '0' : '1'; const h = heben(); st.transform = h ? `translate3d(0,${-h.toFixed(0)}px,0)` : ''; };
      still(); schmal.addEventListener('change', still); let warte = 0; addEventListener('scroll', () => { if (!warte) warte = setTimeout(() => { warte = 0; still(); }, 300); }, { passive: true }); return;
    }
    let t0 = 0, alt = 0, yAlt = scrollY, v = 0, a = 0, wz = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let heb = 0, hebAm = 0, zustand = 'idle', seit = 0, frohBis = 0, huepfAm = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [];
    schmal.addEventListener('change', masse);
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; yAlt = scrollY; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now;
      const y = scrollY, roh = dt > 0 ? (y - yAlt) / dt : 0; if (y !== yAlt) aktivAm = now; yAlt = y; v += (roh - v) * (1 - Math.exp(-dt / 120));
      const ziel = imHaus() || heldDa ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; st.opacity = '0'; } t0 = now; da = false; return; }
      const e = sanft((now - t0 - B.HEREIN_AB) / B.HEREIN);
      if (!da && e >= 1) { da = true; frohBis = now + B.FROH; huepfAm = now + B.HUEPF_ALLE; aktivAm = now; }
      const soll = !da ? 'idle' : now < frohBis ? 'happy' : now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; if (soll === 'happy') m.hopV = 3.2; }
      if (da && zustand === 'idle' && now > huepfAm) { huepfAm = now + B.HUEPF_ALLE; m.hopV = 2.6; }
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds;
        const r = c.getBoundingClientRect(), mitZeiger = now - zeigerAm < 5000;
        if (!mitZeiger && now > blickBis) { blick = Math.random() < 0.4 ? [0, 0] : [NEXO.rand(-0.8, 0.2), NEXO.rand(-0.4, 0.3)]; blickBis = now + NEXO.rand(1400, 3400); }
        const schau = mitZeiger ? [cl((mx - (r.left + r.width / 2)) / 420), cl((my - (r.top + r.height / 2)) / 420)] : blick;
        if (now >= lidAm) { lider = [now]; if (Math.random() < 0.3) lider.push(now + 260); lidAm = now + NEXO.rand(2200, 5200); }
        let lid = 0; for (const s of lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(m, ds, zustand, 0, schau, lid, seit); NEXO.draw(g, S, S, m, {});
      }
      if (now - hebAm > 250) { hebAm = now; heb = heben(); } wz += (heb - wz) * (1 - Math.exp(-dt / 180));
      const dx = (1 - e) * (S + 40), dy = -Math.sin(e * Math.PI) * 46 - cl(v * 16, -14, 14) - wz;
      const tr = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; st.transform = tr; } if (op !== opAlt) { opAlt = op; st.opacity = op; }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } };
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
