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
    if (!small) { ctx.shadowColor = m.warn > .5 ? "rgba(255,90,78,.8)" : o.cols ? o.cols[1] : "rgba(167,139,250,.9)"; ctx.shadowBlur = S * .06 * m.halo; }
    const a0 = m.spin * 1.5, rad = R * (1.24 + .06 * (1 - m.arc) + m.ring);
    ctx.beginPath(); ctx.arc(cx, cy, rad, a0, a0 + Math.PI * 2 * Math.max(.05, m.arc)); ctx.stroke(); ctx.restore();
  }
  if (!small && !o.ohneSchatten) { ctx.fillStyle = `rgba(0,0,0,${(.22 * (1 - m.dim * .5)).toFixed(3)})`; ctx.beginPath(); ctx.ellipse(cx, cy + R * 1.55, R * .7, R * .1, 0, 0, Math.PI * 2); ctx.fill(); }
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
const TOENE = [["#C7D2FE", "#818CF8", "#6366F1", "#F6F4F0"], null, ["#F0ABFC", "#C084FC", "#A855F7", "#F6F4F0"],
  ["#FDBA74", "#FB923C", "#F2632A", "#FFF3E6"], ["#93C5FD", "#60A5FA", "#2563EB", "#EEF4FF"]];
const KERNE = [null, null, null, "#4A1F12", "#14244F"];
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
(() => {
  const SKRIPT = document.currentScript, D = (SKRIPT && SKRIPT.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false;
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });
  const Z = (() => {
    let z = {}; try { const j = JSON.parse(sessionStorage.getItem('nexo-z') || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) z = j; } catch (e) {  }
    return { get: (k) => z[k], set: (k, v) => { if (v === undefined || v === null || v === '') delete z[k]; else z[k] = String(v); try { sessionStorage.setItem('nexo-z', JSON.stringify(z)); } catch (e) {  } } };
  })();
  const VERMERK_FELDER = 'bwrt', WERT = /^[a-z0-9-]{1,24}$/;
  try {
    const u = new URL(location.href), n = u.searchParams.get('n');
    if (n !== null) {
      if (/^[a-z0-9.-]{1,60}$/.test(n)) for (const tok of n.split('.')) { const k = tok[0], v = tok.slice(1).replace(/^-/, ''); if (VERMERK_FELDER.includes(k) && WERT.test(v) && (k === 't' || v === '1')) Z.set(k, v); }
      u.searchParams.delete('n'); history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  } catch (e) {  }
  const vermerkText = () => { const t = []; for (const k of 'bwr') if (Z.get(k) === '1') t.push(`${k}1`); const th = Z.get('t'); if (th && WERT.test(th)) t.push(`t-${th}`); return t.join('.'); };
  const MARKEN = [];
  const lokal = (h) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);
  const andereMarke = (u) => { if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return false; const h = u.hostname.replace(/^www\./, ''); return lokal(location.hostname) ? lokal(u.hostname) || MARKEN.includes(h) : MARKEN.includes(h); };
  const WEGE_DER_ANWENDUNG = /^\/(erstgespraech|check|anfrage|newsletter|buchen|api)(\/|$)/;
  const mitVermerk = (href) => { try { const u = new URL(href, location.href), v = vermerkText(); if (!v || !andereMarke(u) || WEGE_DER_ANWENDUNG.test(u.pathname)) return href; u.searchParams.set('n', v); return u.href; } catch (e) { return href; } };
  const vermerkAnLink = (ev) => { const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null; if (!a || !MARKEN.length) return; const neu = mitVermerk(a.href); if (neu !== a.href) a.href = neu; };
  document.addEventListener('click', vermerkAnLink, true); document.addEventListener('auxclick', vermerkAnLink, true);
  const bilder = () => {
    const F = [...document.querySelectorAll('canvas[data-nexo]')].map((c, nr) => { const g = c.getContext && c.getContext('2d'); return g && g.createConicGradient ? { c, g, m: NEXO.fresh(), S: 0, da: false, ton: +(c.dataset.ton ?? 1) || 0, zeichen: c.dataset.zeichen || '', zustand: 'idle', seit: 0, blick: [0, 0], blickBis: 0, lidAm: 1200 + nr * 900, lider: [] } : null; }).filter(Boolean);
    if (!F.length) return;
    const fit = (f) => { const b = f.c.clientWidth || 96, dpr = Math.min(2, window.devicePixelRatio || 1); f.S = b; f.c.width = f.c.height = Math.round(b * dpr); f.g.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const male = (f) => { NEXO.draw(f.g, f.S, f.S, f.m, { cols: NEXO.TOENE[f.ton] || null, kern: NEXO.KERNE[f.ton] || null, ohneSchatten: f.c.dataset.schatten === 'aus' }); if (f.zeichen) NEXO.marke(f.g, f.S, f.zeichen); };
    for (const f of F) { fit(f); f.m.spin = 0.9 + f.ton * 1.7; male(f); }
    let neu = 0; addEventListener('resize', () => { clearTimeout(neu); neu = setTimeout(() => { for (const f of F) { fit(f); male(f); } }, 200); }, { passive: true });
    if (NEXO.reduced || !('IntersectionObserver' in window)) return;
    let raf = 0, alt = 0;
    const bild = (now) => {
      raf = 0; if (document.hidden || !F.some((f) => f.da)) return; raf = requestAnimationFrame(bild);
      if (now - alt < 30) return; const ds = Math.min(0.1, (now - alt) / 1000); alt = now; const mitZeiger = now - zeigerAm < 5000;
      for (const f of F) { if (!f.da) continue; const r = f.c.getBoundingClientRect(), drin = mitZeiger && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
        const wunsch = f.c.dataset.zustand, soll = drin ? 'happy' : wunsch === 'think' || wunsch === 'speak' || wunsch === 'listen' || wunsch === 'happy' || wunsch === 'sleep' ? wunsch : 'idle';
        if (soll !== f.zustand) { f.zustand = soll; f.seit = 0; if (soll === 'happy') f.m.hopV = 2.6; } f.seit += ds;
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
  const STIL = `
.nexo-figur{position:fixed;left:0;top:0;z-index:39;pointer-events:none;opacity:0;will-change:transform,opacity}
.nexo-figur canvas{display:block;width:100%;height:100%}
.nexo-knopf{position:absolute;left:19%;top:19%;width:62%;height:62%;padding:0;border:0;border-radius:50%;background:transparent;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.nexo-knopf:focus-visible{outline:2px solid var(--nexo-akzent);outline-offset:5px}
.nexo-blase{position:fixed;left:0;top:0;z-index:39;max-width:230px;padding:9px 13px;border-radius:14px 14px 4px 14px;background:#0B0C0F;color:#F6F4F0;font-family:inherit;font-size:14px;line-height:1.35;font-weight:600;letter-spacing:0;opacity:0;pointer-events:none;transition:opacity .25s ease;box-shadow:0 12px 30px -14px rgba(11,12,15,.55)}
.nexo-blase.links{border-radius:14px 14px 14px 4px}
.nexo-blase.da{opacity:1}
.nexo-btext{margin:0}
.nexo-blase.mit{box-sizing:border-box;z-index:60;width:min(320px,calc(100vw - 16px));max-width:none;padding:14px 14px 12px;border-radius:16px;background:#FCFBF9;color:#111316;border:1px solid rgba(17,19,22,.12);box-shadow:0 26px 64px -26px rgba(11,12,15,.5);font-size:15px;line-height:1.45;font-weight:500;text-align:left;pointer-events:auto}
.nexo-blase.mit:not(.da){visibility:hidden;transition:opacity .25s ease,visibility 0s linear .25s}
.nexo-blase.lose::after{display:none}
.nexo-blase.mit::after{content:'';position:absolute;left:calc(var(--nexo-pf,40px) - 6px);bottom:-7px;width:12px;height:12px;background:#FCFBF9;border:solid rgba(17,19,22,.12);border-width:0 1px 1px 0;transform:rotate(45deg)}
.nexo-bk{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.nexo-bk button{flex:1 1 auto;box-sizing:border-box;min-height:44px;margin:0;padding:10px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:#111316;font-family:inherit;font-size:15px;line-height:1.2;font-weight:700;text-align:center;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-bk button:hover{border-color:var(--nexo-akzent)}
.nexo-bk button.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-bk button:focus-visible{outline:2px solid #111316;outline-offset:2px}
.nexo-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
html[data-nexo-blase] .begleiter-blase{visibility:hidden}
@media (prefers-reduced-motion:reduce){.nexo-blase,.nexo-blase.mit:not(.da){transition:none}}
.nexo-tafel{position:fixed;z-index:61;right:16px;bottom:124px;box-sizing:border-box;width:340px;max-width:calc(100vw - 24px);max-height:min(72vh,580px);overflow:auto;padding:18px 18px 14px;border-radius:16px;background:#FCFBF9;color:#111316;border:1px solid rgba(17,19,22,.12);box-shadow:0 26px 64px -26px rgba(11,12,15,.5);font-family:inherit;font-size:15px;line-height:1.45;letter-spacing:0;text-align:left;opacity:0;visibility:hidden;translate:0 8px;transition:opacity .2s ease,translate .25s ease,visibility 0s linear .25s}
.nexo-tafel.schmal{left:12px;right:12px;width:auto;bottom:92px}
.nexo-tafel.offen{opacity:1;visibility:visible;translate:0 0;transition:opacity .2s ease,translate .25s ease}
.nexo-tafel *{box-sizing:border-box}
.nexo-titel{margin:0 32px 12px 0;font-size:17px;line-height:1.25;font-weight:700;color:inherit}
.nexo-zu{position:absolute;right:10px;top:10px;width:34px;height:34px;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font-family:inherit;font-size:22px;line-height:1;cursor:pointer}
.nexo-zu:hover{background:rgba(17,19,22,.08)}
.nexo-liste{display:grid;gap:6px;margin:0 0 12px;padding:0;list-style:none}
.nexo-frage{display:block;width:100%;min-height:44px;margin:0;padding:10px 12px;border:1px solid rgba(17,19,22,.16);border-radius:10px;background:#fff;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:600;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-frage:hover{border-color:var(--nexo-akzent)}
.nexo-antwort{margin:0 0 10px;font-size:15px;line-height:1.5;color:inherit}
.nexo-mehr{display:inline-block;margin:0 0 12px;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.nexo-zurueck{display:block;margin:0 0 12px;padding:4px 0;border:0;background:none;color:inherit;font-family:inherit;font-size:14px;opacity:.72;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-wege{display:grid;gap:8px;padding-top:12px;border-top:1px solid rgba(17,19,22,.12)}
.nexo-weg{display:block;width:100%;min-height:46px;margin:0;padding:11px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:700;text-align:center;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-weg.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-ruhe{display:block;margin:10px auto 0;padding:4px;border:0;background:none;color:inherit;font-family:inherit;font-size:13px;opacity:.62;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
`;
  const stileSetzen = () => {
    try { const b = new CSSStyleSheet(); b.replaceSync(STIL); document.adoptedStyleSheets = [...document.adoptedStyleSheets, b]; return true; } catch (e) {  }
    try { const b = [...document.styleSheets].find((x) => { try { return !!x.cssRules; } catch (e) { return false; } }); if (!b) return false;
      for (const regel of STIL.split('}\n')) { const r = regel.trim(); if (r) b.insertRule(r.endsWith('}') ? r : `${r}}`, b.cssRules.length); } return true; } catch (e) { return false; }
  };
  const los = () => {
    const c = document.createElement('canvas'), g = c.getContext && c.getContext('2d'); if (!g || !g.createConicGradient || !stileSetzen()) return;
    const schmal = matchMedia('(max-width: 767px)'), cl = NEXO.clamp, rand = NEXO.rand, basis = (SKRIPT && SKRIPT.src) || location.href;
    const TON = D.ton != null ? +D.ton || 0 : 1, cols = NEXO.TOENE[TON] || null, kern = NEXO.KERNE[TON] || null;
    const B = { HEREIN_AB: 900, FROH: 1500, SCHLAF_AB: 90000, TAKT: 30, TAKT_SCHLAF: 100, FANG: 2, FANG_NAH: 0.6, PLAN: [20000, 40000], ZEIGEN_MAX: 2, VERSTECK_ALLE: 70000, SAETZE_MAX: 3, IMPULS_ABSTAND: 12000, IMPULS_STEHT: 4000, GRUSS_AB: 2500, TIPP_AB: 45000 };
    const sanft = (t) => { t = cl(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
    const el = (tag, klasse, text) => { const x = document.createElement(tag); if (klasse) x.className = klasse; if (text != null) x.textContent = text; return x; };
    const figur = el('div', 'nexo-figur'), knopf = el('button', 'nexo-knopf'), blase = el('div', 'nexo-blase'), tafel = el('div', 'nexo-tafel'), sage = el('div', 'nexo-sr');
    knopf.type = 'button'; knopf.setAttribute('aria-expanded', 'false'); knopf.hidden = true; c.setAttribute('aria-hidden', 'true'); blase.setAttribute('aria-hidden', 'true');
    sage.setAttribute('aria-live', 'polite'); sage.setAttribute('aria-atomic', 'true'); tafel.setAttribute('role', 'dialog'); tafel.id = 'nexo-tafel'; knopf.setAttribute('aria-controls', 'nexo-tafel');
    figur.append(c, knopf); const fs = figur.style, bs = blase.style;
    root.style.setProperty('--nexo-akzent', cols ? cols[2] : '#7C3AED'); root.style.setProperty('--nexo-akzent-text', TON === 3 ? '#111316' : '#fff');
    let S = 0, W = innerWidth, H = innerHeight;
    const masse = () => { S = schmal.matches ? 68 : 104; W = innerWidth; H = innerHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(S * dpr); fs.width = fs.height = `${S}px`; g.setTransform(dpr, 0, 0, dpr, 0, 0); tafel.classList.toggle('schmal', schmal.matches); };
    const m = NEXO.fresh(), male = () => NEXO.draw(g, S, S, m, { cols, kern });
    const hausSeite = !!document.querySelector('meta[name="haus-js"]');
    const imHaus = () => root.dataset.begleiter === 'haus' || (hausSeite && root.dataset.bereit !== '1' && !root.classList.contains('statisch') && !root.classList.contains('fahrt-aus')), MEIDET = D.meidet || '';
    const sichtbar = (x) => (x.checkVisibility ? x.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : getComputedStyle(x).visibility !== 'hidden');
    const RAND = () => (schmal.matches ? 2 : 8), UNTEN = () => (schmal.matches ? +(D.untenHandy ?? 8) : +(D.unten ?? 8));
    const heben = (x0) => {
      if (!MEIDET) return 0; const unten = UNTEN(); let h = 0;
      for (const x of document.querySelectorAll(MEIDET)) { const r = x.getBoundingClientRect(); if (!r.width || !r.height || r.right < x0 || r.left > x0 + S || r.top >= H - unten || r.bottom <= H - unten - S || !sichtbar(x)) continue; h = Math.max(h, H - unten - r.top + 4); }
      return Math.min(h, H * 0.4);
    };
    let hebR = 0, hebL = 0, hebAm = 0;
    let ort = 'eckeR', anker = null, ankerOben = false;
    const platz = (name) => {
      if (name === 'anker' && anker) { const r = anker.getBoundingClientRect(); return r.right + S * 0.72 < W && !ankerOben ? { x: r.right + S * 0.4, y: r.top + r.height / 2 - 4 } : { x: Math.min(W - S / 2, r.right - S * 0.1), y: r.top - S * 0.36 }; }
      if (name === 'neben' && anker) { const r = anker.getBoundingClientRect(); return { x: W - RAND() - S / 2, y: cl(r.top + S * 0.3, 96 + S / 2, H - UNTEN() - S * 1.6) }; }
      if (name === 'eckeL') return { x: RAND() + S / 2, y: H - UNTEN() - S / 2 - hebL };
      if (name === 'randR') return { x: W - S / 2 - 2, y: H * 0.48 };
      return { x: W - RAND() - S / 2, y: H - UNTEN() - S / 2 - hebR };
    };
    const belegt = (name) => { const p = platz(name); for (const [dx, dy] of [[0, 0], [S * 0.3, 0], [-S * 0.3, 0], [0, -S * 0.3]]) for (const x of document.elementsFromPoint(p.x + dx, p.y + dy)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x)) continue; if (x.closest('a[href], button, input, select, textarea, summary, [role="button"]')) return true; } return false; };
    const eigen = 'a[href], button, input, select, textarea, summary, [role="button"]';
    const rechtsBelegt = () => { if (!anker) return false; const r = anker.getBoundingClientRect(), selbst = anker.closest(eigen); for (const dx of [S * 0.2, S * 0.6]) for (const x of document.elementsFromPoint(r.right + dx, r.top + r.height / 2)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x === anker || anker.contains(x)) continue; const k = x.closest(eigen); if (k && k !== selbst) return true; } return false; };
    let engL = false, rollAm = 0;
    const plaetze = () => (schmal.matches ? ['eckeR', 'eckeL'] : ['eckeR', 'eckeL', 'randR']).filter((x) => x !== 'eckeL' || !engL);
    masse(); document.body.append(figur, tafel, sage); document.body.prepend(blase);
    addEventListener('beforeprint', () => { fs.display = bs.display = 'none'; tafel.style.display = 'none'; }); addEventListener('afterprint', () => { fs.display = bs.display = ''; tafel.style.display = ''; });
    let I = null, offen = false, ruhe = Z.get('r') === '1';
    const adresse = (href) => { try { return new URL(href, basis).href; } catch (e) { return href; } };
    const wegGehen = (w) => { const x = w.selektor ? [...document.querySelectorAll(w.selektor)].find((y) => y.getClientRects().length) || document.querySelector(w.selektor) : null; schliessen(); if (x) x.click(); else if (w.href) location.href = mitVermerk(adresse(w.href)); };
    const tafelBauen = (frage) => {
      tafel.textContent = ''; tafel.setAttribute('aria-label', I.titel);
      const zu = el('button', 'nexo-zu', '×'); zu.type = 'button'; zu.setAttribute('aria-label', I.zu || 'Schließen'); zu.addEventListener('click', () => schliessen(true));
      tafel.append(zu, el('p', 'nexo-titel', frage ? frage.frage : I.titel));
      if (frage) {
        tafel.append(el('p', 'nexo-antwort', frage.antwort));
        if (frage.mehr) { const a = el('a', 'nexo-mehr', frage.mehr.text); a.href = adresse(frage.mehr.href); a.addEventListener('click', () => schliessen()); tafel.append(a); }
        const z = el('button', 'nexo-zurueck', I.zurueck || 'Andere Frage'); z.type = 'button'; z.addEventListener('click', () => { tafelBauen(null); const erste = tafel.querySelector('.nexo-frage'); if (erste) erste.focus(); }); tafel.append(z);
        sprichtBis = performance.now() + 1800;
      } else {
        const liste = el('ul', 'nexo-liste');
        for (const f of I.fragen) { const li = el('li'), k = el('button', 'nexo-frage', f.frage); k.type = 'button'; k.addEventListener('click', () => { tafelBauen(f); const z = tafel.querySelector('.nexo-zurueck'); if (z) z.focus(); }); li.append(k); liste.append(li); }
        tafel.append(liste);
      }
      const wege = el('div', 'nexo-wege');
      for (const w of I.wege || []) { const k = el('button', `nexo-weg${w.haupt ? ' haupt' : ''}`, w.text); k.type = 'button'; k.addEventListener('click', () => wegGehen(w)); wege.append(k); }
      tafel.append(wege);
      if (!NEXO.reduced && I.ruhe) { const r = el('button', 'nexo-ruhe', I.ruhe[ruhe ? 1 : 0]); r.type = 'button'; r.addEventListener('click', () => { ruhe = !ruhe; Z.set('r', ruhe ? '1' : null); if (ruhe) Z.set('b', '1'); aktiv(); schliessen(true); }); tafel.append(r); }
    };
    let sprichtBis = 0, fang = 0, fangAm = 0, plan = 0;
    const oeffnen = () => { if (!I || offen) return; offen = true; root.dataset.nexoBlase = '1'; tafelBauen(null); hebR = heben(W - RAND() - S); tafel.style.bottom = `${Math.round(UNTEN() + hebR + S + 6)}px`; tafel.classList.add('offen'); knopf.setAttribute('aria-expanded', 'true'); blaseWeg(); if (!NEXO.reduced) fliege('eckeR', 500); const erste = tafel.querySelector('.nexo-frage'); if (erste) erste.focus({ preventScroll: true }); };
    function schliessen(fokus) { if (!offen) return; offen = false; if (!mitBlase) delete root.dataset.nexoBlase; tafel.classList.remove('offen'); knopf.setAttribute('aria-expanded', 'false'); fang = 0; plan = performance.now() + 6000; if (fokus && !imHaus()) knopf.focus({ preventScroll: true }); }
    knopf.addEventListener('click', () => (offen ? schliessen(true) : oeffnen()));
    addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (mitBlase) blaseWeg('esc'); else if (offen) schliessen(true); });
    addEventListener('pointerdown', (e) => { if (offen && !tafel.contains(e.target) && !figur.contains(e.target)) schliessen(); if (mitBlase && mitBlase.aussen && !blase.contains(e.target) && !figur.contains(e.target)) blaseWeg('aussen'); }, { passive: true });
    fetch(adresse('nexo-inhalt.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.titel && Array.isArray(j.fragen)) { I = j; if (Array.isArray(j.marken)) for (const h of j.marken) if (typeof h === 'string' && /^[a-z0-9.-]+$/.test(h)) MARKEN.push(h.replace(/^www\./, '')); knopf.setAttribute('aria-label', j.knopf || j.titel); knopf.hidden = false; impulseBeobachten(); } }).catch(() => {  });
    const imFormular = () => { const x = document.activeElement; return !!x && x !== knopf && !tafel.contains(x) && !blase.contains(x) && (x.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)); };
    const sperreLesen = () => root.classList.contains('menue-offen') || root.classList.contains('dialog-offen') || !!document.querySelector('dialog[open]');
    const sichtbarInSeite = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 96 && r.bottom < H - 70 && r.left > 0 && r.right < W && sichtbar(x); };
    let formBild = false;
    const formLesen = () => { formBild = [...document.querySelectorAll('form')].some((f) => { const r = f.getBoundingClientRect(); return r.height > 0 && r.bottom > H * 0.15 && r.top < H * 0.85 && sichtbar(f); }); };
    const ruheOrt = () => imFormular() || formBild;
    let impulsWartet = null, impulsAm = -1e9; const gesagt = new Set();
    const impulseBeobachten = () => { if (NEXO.reduced || !I.impulse || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver((es) => { for (const e of es) { const x = e.target; clearTimeout(x.nexoT); x.nexoT = 0; if (impulsWartet === x && !e.isIntersecting) impulsWartet = null;
        if (e.isIntersecting && !gesagt.has(x)) x.nexoT = setTimeout(() => { x.nexoT = 0; if (!gesagt.has(x)) impulsWartet = x; }, B.IMPULS_STEHT); } }, { rootMargin: '-30% 0px -45% 0px' });
      for (const x of I.impulse) { const ziel = document.querySelector(x.selektor); if (ziel) { ziel.nexoSatz = x.satz; io.observe(ziel); } } };
    let blaseBis = 0, mitBlase = null, saetzeN = 0;
    const satzFrei = () => saetzeN < B.SAETZE_MAX;
    const ansagen = (text) => { sage.textContent = ''; setTimeout(() => { sage.textContent = text; }, 60); };
    const blaseMit = (o) => {
      if (!o || !o.text) return false; if (mitBlase) blaseWeg('ersetzt');
      blase.textContent = ''; blase.classList.remove('links'); blase.append(el('p', 'nexo-btext', o.text));
      const kn = (o.knoepfe || []).slice(0, 3); blase.classList.toggle('mit', kn.length > 0);
      if (kn.length) {
        const reihe = el('div', 'nexo-bk');
        for (const k of kn) { const b = el('button', k.haupt ? 'haupt' : '', k.text); b.type = 'button'; b.addEventListener('click', () => { blaseWeg('knopf'); if (k.tun) k.tun(); }); reihe.append(b); }
        blase.append(reihe); blase.setAttribute('role', 'group'); blase.setAttribute('aria-label', o.name || (I && I.titel) || ''); blase.removeAttribute('aria-hidden');
        mitBlase = { zu: o.zu, aussen: o.aussen !== false, scroll: scrollY, t0: performance.now() }; hinwegAm = 0; hinweg = hinwegIst = 0; root.dataset.nexoBlase = '1'; blaseBis = 0;
      } else { blase.removeAttribute('role'); blase.removeAttribute('aria-label'); blase.setAttribute('aria-hidden', 'true'); }
      ansagen(o.text); return true;
    };
    const blaseZeigen = (text, ms = 3600, reaktion = false) => {
      if (!text || offen || NEXO.reduced || mitBlase || (!reaktion && !satzFrei())) return false;
      if (!reaktion) saetzeN++; blaseMit({ text }); blase.classList.add('da'); blaseBis = performance.now() + ms; return true; };
    function blaseWeg(grund) {
      const m = mitBlase; blase.classList.remove('da'); blaseBis = 0;
      if (m) { mitBlase = null; if (!offen) delete root.dataset.nexoBlase; if (blase.contains(document.activeElement) && !knopf.hidden && !imHaus()) knopf.focus({ preventScroll: true }); if (m.zu) m.zu(grund || 'weg'); }
    }
    const BEDIENBAR = 'a[href], button, input, select, textarea, summary, [role="button"]'; let hinweg = 0, hinwegIst = 0, hinwegAm = 0;
    const HAUPT = (w) => ['a.knopf, button.knopf, a.cta, [data-buchen], button[type="submit"], input, textarea, select', ...((I && I.wege) || []).filter((x) => x.haupt).flatMap((x) => [x.selektor, x.href && !/["\\]/.test(x.href) ? `a[href^="${x.href}"]` : '']).filter(Boolean)].join(', ');
    const versatz = (bx, by, bw, bh) => { const R = [], haupt = HAUPT();
      for (const x of document.querySelectorAll(BEDIENBAR)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x.closest('[aria-hidden="true"], [inert]')) continue; const q = x.getBoundingClientRect(); if (q.width * q.height < 576 || q.bottom < 0 || q.top > H || q.right < 0 || q.left > W || !sichtbar(x)) continue; let h = false; try { h = x.matches(haupt); } catch (e) {  } R.push([q, h ? 100 : 1]); }
      const kosten = (v) => { let f = v * 0.3; for (const [q, g] of R) { const w = Math.min(bx + bw, q.right) - Math.max(bx, q.left), h = Math.min(by - v + bh, q.bottom) - Math.max(by - v, q.top); if (g > 1 ? w > -4 && h > -4 : w > 0 && h > 0 && (w * h) / (q.width * q.height) >= 0.25) f += g; } return f; };
      let beste = 0, bestK = kosten(0); for (let v = 12; by - v >= 96; v += 12) { const k = kosten(v); if (k < bestK) { bestK = k; beste = v; } }
      return beste; };
    const blaseSetzen = (x, y, s = S) => { const bw = blase.offsetWidth, bh = blase.offsetHeight;
      if (mitBlase) {
        const bx = cl(x < W / 2 ? x - s / 2 : x + s / 2 - bw, 8, W - bw - 8), by0 = Math.max(8, y - s * 0.36 - bh - 6), jetzt = performance.now();
        if (jetzt - hinwegAm > 250) { const neu = versatz(bx, by0, bw, bh); if (!hinwegAm) hinwegIst = neu; hinweg = neu; hinwegAm = jetzt; }
        hinwegIst += (hinweg - hinwegIst) * 0.25; if (Math.abs(hinweg - hinwegIst) < 0.5) hinwegIst = hinweg;
        blase.classList.toggle('lose', hinwegIst > 20); bs.transform = `translate3d(${bx.toFixed(0)}px,${(by0 - hinwegIst).toFixed(0)}px,0)`; bs.setProperty('--nexo-pf', `${cl(x - bx, 24, bw - 24).toFixed(0)}px`); return; }
      const links = x < W / 2; blase.classList.toggle('links', links);
      const bx = cl(links ? x + s * 0.2 : x - s * 0.2 - bw, 6, W - bw - 6), by = Math.max(6, y - s * 0.36 - bh); bs.transform = `translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`; };
    const ortFuerBlase = () => {
      if (NEXO.reduced) { if (imHaus()) return null; const p = platz('eckeR'); return { x: p.x, y: p.y, s: S, eigen: true }; }
      const von = (x) => { const r = x.getBoundingClientRect(); return r.width > 40 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width } : null; };
      if (imHaus()) { const x = document.getElementById('begleiter'); return x && +getComputedStyle(x).opacity > 0.9 ? von(x) : null; }
      if (heldDa) { const x = [...document.querySelectorAll('canvas.nexo-held')].find((y) => { const r = y.getBoundingClientRect(); return r.bottom > 0 && r.top < H && r.width > 40; }); return x ? von(x) : null; }
      return a > 0.9 && da && !flug && !weg ? { x: px, y: py, s: S, eigen: true } : null;
    };
    const blaseFolgt = (now, gesperrt) => {
      if (!mitBlase) return; const o = ortFuerBlase();
      if (o && !gesperrt) { blaseSetzen(o.x, o.y, o.s); blase.classList.add('da'); } else blase.classList.remove('da');
      if (blase.contains(document.activeElement)) mitBlase.t0 = now; else if (Math.abs(scrollY - mitBlase.scroll) > H * 0.6 || now - mitBlase.t0 > 40000) blaseWeg('weg');
    };
    const lauf = [], merke = (n) => { lauf.push([Math.round(performance.now()), n]); if (lauf.length > 60) lauf.shift(); };
    const API = window.nexoBegleiter = { lauf, fuehrung: null, hausFahrt: null, blase: blaseMit, blaseWeg: () => blaseWeg('api'), tafelOeffnen: () => oeffnen(), zustand: Z, vermerk: mitVermerk, hausSeite };
    const zeigeEsMir = (von) => { const f = hausSeite && typeof API.hausFahrt === 'function' ? API.hausFahrt : API.fuehrung; if (typeof f === 'function' && f(von) !== false) return; oeffnen(); };
    const G_NICHT = () => ((I && I.begruessung && I.begruessung.nicht) || []).some((x) => location.pathname.split('/').includes(x));
    let gruss = !Z.get('b') && !ruhe && D.begruessung !== 'aus' ? { x: 0, y: 0, t: 0 } : null, wiederOffen = Z.get('b') === '1' && !Z.get('w') && !ruhe;
    const grussZeigen = () => {
      const G = I.begruessung; gruss = null; Z.set('b', '1');
      blaseMit({ text: G.text, name: G.name || I.titel, knoepfe: [{ text: G.ja, haupt: true, tun: () => zeigeEsMir('begruessung') }, { text: G.spaeter }], zu: () => { plan = performance.now() + 12000; } });
      m.hopV = 2.4; sprichtBis = performance.now() + 2200; merke('gruss');
    };
    const grussBereit = (now, gesperrt) => {
      if (!gruss || !I || !I.begruessung || mitBlase || offen || document.hidden || now < B.GRUSS_AB || gesperrt || imFormular()) return;
      if (G_NICHT()) { gruss = null; return; }
      const o = ortFuerBlase(); if (!o) { gruss.t = 0; return; }
      if (!o.eigen) { if (!gruss.t || Math.hypot(o.x - gruss.x, o.y - gruss.y) > 1.5) { gruss.x = o.x; gruss.y = o.y; gruss.t = now; return; } if (now - gruss.t < 300) return; }
      grussZeigen();
    };
    if (NEXO.reduced) {
      const still = () => { masse(); hebR = heben(W - RAND() - S); const p = platz('eckeR'); male(); fs.transform = `translate3d(${(p.x - S / 2).toFixed(0)}px,${(p.y - S / 2).toFixed(0)}px,0)`; fs.opacity = imHaus() ? '0' : '1'; };
      still(); schmal.addEventListener('change', still); let warte = 0; const spaeter = () => { if (!warte) warte = setTimeout(() => { warte = 0; still(); }, 300); };
      addEventListener('scroll', spaeter, { passive: true }); addEventListener('resize', spaeter, { passive: true });
      const takt = setInterval(() => { const now = performance.now(), g = sperreLesen(); grussBereit(now, g); blaseFolgt(now, g); if ((!gruss && !mitBlase) || (now > 60000 && !mitBlase)) clearInterval(takt); }, 300);
      return;
    }
    let px = W + S, py = H - UNTEN() - S / 2, flug = null, t0 = 0, alt = 0, a = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let zustand = 'idle', seit = 0, frohBis = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [], zeigN = 0, versteckAm = 0, ankerBis = 0, weg = false, wiederAm = 0, gefragt = Z.get('g') === '1', zurueck = false, yAlt = scrollY;
    let zuletzt = '', umsehen = null, schauZu = null, nickAm = -1e9, tippGesagt = false, tippEingabe = -1, gefreut = false;
    function fliege(nach, dauer = 1300, dann = null, ziel = null) { ort = nach; if (nach !== 'anker' && nach !== 'neben') anker = null; flug = { x0: px, y0: py, t0: performance.now(), dauer, dann, ziel, bogen: rand(-0.12, 0.12) }; }
    let sperre = false, sperreAm = 0;
    const gesagtZ = new Set();
    const zeigZiel = () => { if (!I || !I.saetze) return null; for (const z of I.saetze.zeigen || []) { if (gesagtZ.has(z)) continue; const x = [...document.querySelectorAll(z.selektor)].find(sichtbarInSeite); if (x) return [z, x]; } return null; };
    const zeigen = (now, z) => { zeigN++; gesagtZ.add(z[0]); anker = z[1]; ankerBis = now + 6200; fliege('anker', 1200, () => { frohBis = performance.now() + B.FROH; m.hopV = 3; blaseZeigen(z[0].satz, 4200); }); };
    const tun = (now) => {
      plan = now + rand(B.PLAN[0], B.PLAN[1]);
      if (ort !== 'eckeR' && ort !== 'eckeL' && ort !== 'randR') return;
      const ruhig = ruheOrt(), z = !ruhig && satzFrei() && zeigN < B.ZEIGEN_MAX && now - t0 > 12000 ? zeigZiel() : null;
      const frei = { umsehen: true, platz: plaetze().length > 1, hervor: now - versteckAm > B.VERSTECK_ALLE && now - t0 > 15000, zeigen: !!z, frage: !!I && !!I.saetze && !gefragt && !Z.get('b') && !ruhig && satzFrei() && now - t0 > 20000 };
      const liste = Object.keys(frei).filter((k) => frei[k] && k !== zuletzt); if (!liste.length) return;
      const wahl = liste[Math.floor(Math.random() * liste.length)]; zuletzt = wahl; merke(wahl);
      if (wahl === 'umsehen') umsehen = { bis: now + 2600, n: Math.random() < 0.5 ? 0 : 1 };
      else if (wahl === 'platz') { const andere = plaetze().filter((x) => x !== ort); fliege(andere[Math.floor(Math.random() * andere.length)], rand(1300, 1900)); }
      else if (wahl === 'hervor') { versteckAm = now; weg = true; wiederAm = now + rand(2600, 5200); fliege(ort, 650, null, { x: px, y: H + S }); }
      else if (wahl === 'zeigen') zeigen(now, z);
      else { gefragt = true; Z.set('g', '1'); blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    const tipp = (now) => {
      tippGesagt = true; tippEingabe = aktivAm; zuletzt = 'tipp'; merke('tipp'); const z = zeigZiel();
      if (z) zeigen(now, z); else if (I.saetze && I.saetze.frage && !gefragt) { gefragt = true; Z.set('g', '1'); blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    const hinschauen = () => da && !offen && !mitBlase && !ruhe && !weg && !flug;
    document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || !hinschauen()) return; const x = e.target instanceof Element ? e.target.closest('a.knopf, button.knopf, a.cta, a[data-buchen], button[data-buchen]') : null; const now = performance.now();
      if (!x || figur.contains(x) || tafel.contains(x) || blase.contains(x) || now - nickAm < 20000) return; nickAm = now; const r = x.getBoundingClientRect(); schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 1600 }; m.hopV = 1.8; }, { passive: true });
    document.addEventListener('play', (e) => { if (!(e.target instanceof HTMLVideoElement) || !hinschauen()) return; const r = e.target.getBoundingClientRect(), now = performance.now(); if (r.bottom < 0 || r.top > H) return; schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 4500 }; m.hopV = 1.4; }, true);
    const freuen = () => { if (gefreut || !da || ruhe) return; gefreut = true; setTimeout(() => { frohBis = performance.now() + B.FROH * 1.6; m.hopV = 3.2; }, 700); };
    document.addEventListener('submit', freuen, true); addEventListener('nexo:gesendet', freuen);
    schmal.addEventListener('change', masse); addEventListener('resize', masse, { passive: true });
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now; if (scrollY !== yAlt) { yAlt = scrollY; aktivAm = now; rollAm = now; }
      if (now - sperreAm > 300) { sperreAm = now; sperre = sperreLesen(); formLesen(); hebR = heben(W - RAND() - S); hebL = heben(RAND()); engL = !schmal.matches && belegt('eckeL'); ankerOben = ort === 'anker' && rechtsBelegt(); }
      const ziel = imHaus() || heldDa || sperre ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      grussBereit(now, sperre); blaseFolgt(now, sperre);
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; fs.opacity = '0'; if (!mitBlase) blaseWeg(); if (offen && !imHaus()) schliessen(); } t0 = now; da = false; flug = null; weg = false; ort = 'eckeR'; px = W + S; py = H - UNTEN() - S / 2; return; }
      if (!da && !flug && now - t0 > B.HEREIN_AB) { fliege('eckeR', 1700, () => { da = true; frohBis = performance.now() + B.FROH; m.hopV = 3.2; plan = performance.now() + 7000; aktivAm = performance.now(); }); flug.bogen = -0.1; }
      let schauFlug = null;
      if (flug) { const f = flug, t = (now - f.t0) / f.dauer, e = sanft(t), p = f.ziel || platz(ort), dx = p.x - f.x0, dy = p.y - f.y0, b = Math.sin(Math.PI * cl(t, 0, 1)) * f.bogen;
        px = f.x0 + dx * e - dy * b; py = f.y0 + dy * e + dx * b; schauFlug = [cl(dx / 200), cl(dy / 200)];
        if (t >= 1) { flug = null; if (f.dann) f.dann(); } }
      else if (!weg) { const p = platz(ort), k = 1 - Math.exp(-dt / (ort === 'anker' ? 90 : 220)); px += (p.x - px) * k; py += (p.y - py) * k; }
      const still = !ruhe && !offen && !mitBlase && da && !flug && !weg, nahZeit = now - zeigerAm < 250, dist = Math.hypot(mx - px, my - py);
      if (weg && !flug && now > wiederAm) { weg = false; const andere = plaetze().filter((x) => x !== ort && x !== 'randR'), nach = andere[0] || 'eckeR', p = (ort = nach, platz(nach)); px = p.x; py = H + S; fliege(nach, 900, () => { if (zurueck === false && I && I.saetze && !ruheOrt()) { zurueck = true; blaseZeigen(I.saetze.zurueck, 2600); } }); }
      if (ort === 'anker' && !flug && (now > ankerBis || !anker || !sichtbarInSeite(anker))) fliege('eckeR', 1300);
      if (ort === 'neben' && !flug && (now > ankerBis || !anker || !sichtbarInSeite(anker))) fliege('eckeR', 1400);
      if (still && impulsWartet && satzFrei() && now - impulsAm > B.IMPULS_ABSTAND && now - t0 > 6000 && now - rollAm > 1800 && !ruheOrt() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) {
        const x = impulsWartet, r = x.getBoundingClientRect(); impulsWartet = null;
        if (!gesagt.has(x) && r.bottom > 120 && r.top < H - 120) { gesagt.add(x); impulsAm = now; plan = now + rand(B.PLAN[0], B.PLAN[1]); const satz = x.nexoSatz;
          if (schmal.matches) { m.hopV = 2.2; }
          else { anker = x.querySelector('h1, h2') || x; ankerBis = now + 7000; fliege('neben', 1200, () => { m.hopV = 2.2; if (anker && sichtbarInSeite(anker)) blaseZeigen(satz, 4600); }); } }
      }
      if (still && imFormular() && ort !== 'eckeR') fliege('eckeR', 900);
      if (still && ort === 'eckeL' && engL && now - rollAm > 700) fliege('eckeR', 1100);
      if (still && !schmal.matches && nahZeit && dist < S * B.FANG_NAH && now - fangAm > 700) {
        if (fang < B.FANG) { fang++; fangAm = now; const weit = plaetze().filter((x) => x !== ort).map((x) => [x, Math.hypot(platz(x).x - mx, platz(x).y - my)]).sort((u, v) => v[1] - u[1])[0][0];
          fliege(weit, 520); if (I && I.saetze) blaseZeigen((I.saetze.weg || [])[fang - 1], 2200, true); }
        else if (fang === B.FANG) { fang++; fangAm = now; frohBis = now + B.FROH; m.hopV = 2.6; if (I && I.saetze) blaseZeigen(I.saetze.gefangen, 3200, true); }
      }
      if (fang && now - fangAm > 45000) fang = 0;
      if (still && wiederOffen && now - t0 > 3500 && I && I.begruessung && !ruheOrt() && satzFrei()) { wiederOffen = false; Z.set('w', '1'); merke('wieder'); if (I.begruessung.wieder) { blaseZeigen(I.begruessung.wieder, 3400); m.hopV = 2; } }
      if (still && !tippGesagt && now - aktivAm > B.TIPP_AB && !ruheOrt() && satzFrei() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) tipp(now);
      if (still && now > plan && aktivAm !== tippEingabe && !imFormular() && !(nahZeit && dist < S * 1.6)) tun(now);
      const soll = !da ? 'idle' : offen || mitBlase ? (now < sprichtBis ? 'speak' : 'listen') : now < frohBis ? 'happy' : ruhe || now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; if (soll === 'sleep') merke('schlaf'); }
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds; const mitZeiger = now - zeigerAm < 5000;
        const umAn = !!umsehen && now < umsehen.bis, zuAn = !!schauZu && now < schauZu.bis;
        if (umAn) { if (now > blickBis) { blick = [(umsehen.n++ % 2 ? 0.85 : -0.85) + rand(-0.1, 0.1), rand(-0.3, 0.2)]; blickBis = now + 800; } }
        else if (!mitZeiger && now > blickBis) { blick = Math.random() < 0.4 ? [0, 0] : [rand(-0.8, 0.8) * (px > W / 2 ? 1 : -1) - (px > W / 2 ? 0.3 : -0.3), rand(-0.4, 0.3)]; blickBis = now + rand(1400, 3400); }
        const schau = schauFlug || (zuAn ? [cl((schauZu.x - px) / 420), cl((schauZu.y - py) / 420)] : umAn ? blick : (ort === 'anker' || ort === 'neben') && anker ? [-0.9, 0.1] : mitZeiger ? [cl((mx - px) / 420), cl((my - py) / 420)] : blick);
        if (now >= lidAm) { lider = [now]; if (Math.random() < 0.3) lider.push(now + 260); lidAm = now + rand(2200, 5200); }
        let lid = 0; for (const s of lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(m, ds, zustand, 0, schau, lid, seit); male();
      }
      const tr = `translate3d(${(px - S / 2).toFixed(1)}px,${(py - S / 2).toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; fs.transform = tr; } if (op !== opAlt) { opAlt = op; fs.opacity = op; }
      if (!mitBlase && blaseBis) { if (now > blaseBis || offen) blaseWeg(); else blaseSetzen(px, py); }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } };
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
