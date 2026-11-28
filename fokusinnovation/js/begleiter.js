const AGENT = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const sanft = (t) => { t = cl(t); return t * t * t * (t * (t * 6 - 15) + 10); };
  const bogen = (t, hin = 0.3, zurueck = 0.3) => (t <= 0 || t >= 1 ? 0 : t < hin ? sanft(t / hin) : t > 1 - zurueck ? sanft((1 - t) / zurueck) : 1);
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgb = (c, f = 1) => `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})`;
  const zu = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  const KOERPER = { l: hex('#FFFFFF'), m: hex('#ECE8F6'), d: hex('#C6BEDD'), t: hex('#8A82A6') }, GLAS = hex('#17132B'), NACHT = [50, 44, 88], LEUCHT = '205,192,255', LEUCHT_HELL = '236,230,255';
  const TON = [hex('#6F7CF3'), hex('#9A6BF5'), hex('#C46AE6')];
  const RAHMEN = [0.92, 0.98], MITTE = [0.46, 0.5];
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  function pose(zustand, t, o = {}) {
    const w = o.w ?? 1, nr = o.nr ?? 0, s = o.seite ?? 1, P = { hub: 0, neig: 0, al: 16, ar: 16, blinz: 0, laecheln: o.laecheln ?? 0, schau: o.schau || [0, 0], dreh: o.dreh ?? 0 };
    if (!t) { if (zustand === 'arbeitet') { P[s > 0 ? 'ar' : 'al'] = 104; P.dreh = 0.5 * s; } return P; }
    P.hub = 0.012 * Math.sin((t / 4200 + nr * 0.31) * TAU);
    { const per = 3400 + hash(nr + 3) * 2400, u = ((t + nr * 900) % per) / 150; P.blinz = u < 1 ? bogen(u, 0.4, 0.4) : 0; }
    if (zustand === 'fliegt') { P.neig = 0.3 * s * w; P.al = mix(16, s > 0 ? 34 : 6, w); P.ar = mix(16, s > 0 ? 6 : 34, w); P.dreh = 0.6 * s * w; }
    else if (zustand === 'winkt') { const a = mix(16, 148 + 20 * Math.sin((t / 620) * TAU), w); if (s > 0) P.ar = a; else P.al = a; P.laecheln = Math.max(P.laecheln, w); }
    else if (zustand === 'arbeitet') { const a = mix(16, 104 + 7 * Math.sin(Math.min(1, w) * Math.PI * 2), w); if (s > 0) P.ar = a; else P.al = a; P.dreh = 0.5 * s * w; }
    return P;
  }
  const sig = (p, o) => [Math.round((p.neig || 0) * 30), Math.round((p.al ?? 16) / 2), Math.round((p.ar ?? 16) / 2), Math.round((p.blinz || 0) * 3), Math.round((p.laecheln || 0) * 4), Math.round(((p.schau || [0, 0])[0]) * 4), Math.round(((p.schau || [0, 0])[1]) * 3), Math.round((p.dreh || 0) * 5), o.zeichen || '', o.licht ?? 1, Math.round((o.hell ?? 1) * 10)].join(',');
  function malen(g, x, y, k, o = {}) {
    const A = Array.isArray(o.ton) ? o.ton : TON[o.ton ?? 1], L = o.licht ?? 1, hell = o.hell ?? 1, dreh = cl(o.dreh ?? 0, -1, 1), sch = o.schau || [0, 0], bl = cl(o.blinz ?? 0), la = cl(o.laecheln ?? 0);
    const nacht = (c, wie = 1) => rgb(zu(c, NACHT, (1 - hell) * wie));
    const K = { l: nacht(KOERPER.l), m: nacht(KOERPER.m), d: nacht(KOERPER.d), t: nacht(KOERPER.t), arm: nacht(zu(KOERPER.m, KOERPER.d, 0.55)), armd: nacht(zu(KOERPER.d, KOERPER.t, 0.35)) }, AK = { l: nacht(zu(A, [255, 255, 255], 0.35), 0.45), m: nacht(A, 0.45), d: nacht(zu(A, [20, 12, 60], 0.3), 0.45) };
    const kreis = (cx, cy, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
    const rund = (cx, cy, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, r); g.fill(); };
    g.save(); g.translate(x, y - (o.hub || 0) * k); g.scale(k, k); g.globalAlpha *= o.a ?? 1; g.lineCap = 'round'; g.lineJoin = 'round';
    { const s = g.createRadialGradient(0, 0.31 / 0.3, 0.01, 0, 0.31 / 0.3, 0.21); s.addColorStop(0, `rgba(${LEUCHT},${mix(0.75, 0.4, hell)})`); s.addColorStop(1, `rgba(${LEUCHT},0)`); g.save(); g.scale(1, 0.3); g.fillStyle = s; g.beginPath(); g.arc(0, 0.31 / 0.3, 0.21, 0, TAU); g.fill(); g.restore(); }
    g.rotate(o.neig || 0);
    const arm = (s, grad) => { const w = (grad * Math.PI) / 180, sx = s * 0.112, sy = 0.04, ex = sx + s * Math.sin(w) * 0.135, ey = sy + Math.cos(w) * 0.135;
      g.strokeStyle = s * L < 0 ? AK.d : AK.m; g.lineWidth = 0.06; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      const hx = sx + s * Math.sin(w) * 0.168, hy = sy + Math.cos(w) * 0.168; kreis(hx, hy, 0.038, K.d); kreis(hx + L * 0.007, hy - 0.007, 0.029, s * L < 0 ? K.m : K.l); };
    const al = o.al ?? 16, ar = o.ar ?? 16; if (al < 55) arm(-1, al); if (ar < 55) arm(1, ar);
    g.fillStyle = K.m; g.beginPath(); g.moveTo(-0.118, 0.01); g.bezierCurveTo(-0.15, 0.13, -0.1, 0.245, 0, 0.245); g.bezierCurveTo(0.1, 0.245, 0.15, 0.13, 0.118, 0.01); g.closePath(); g.fill();
    g.save(); g.clip(); kreis(-L * 0.19, 0.12, 0.13, K.d); g.restore();
    g.strokeStyle = K.l; g.lineWidth = 0.008; g.beginPath(); g.moveTo(L * 0.119, 0.03); g.bezierCurveTo(L * 0.142, 0.11, L * 0.118, 0.185, L * 0.075, 0.22); g.stroke();
    { const zx = dreh * 0.02, zy = 0.125; rund(zx, zy, 0.092, 0.086, 0.03, AK.m); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 0.011; g.beginPath();
      if (o.zeichen === 'lupe') { g.arc(zx - 0.008, zy - 0.008, 0.017, 0, TAU); g.moveTo(zx + 0.006, zy + 0.006); g.lineTo(zx + 0.024, zy + 0.024); g.stroke(); }
      else if (o.zeichen === 'haken') { g.moveTo(zx - 0.024, zy + 0.002); g.lineTo(zx - 0.007, zy + 0.019); g.lineTo(zx + 0.025, zy - 0.018); g.stroke(); }
      else if (o.zeichen === 'beitrag') { g.moveTo(zx - 0.014, zy - 0.02); g.lineTo(zx + 0.02, zy); g.lineTo(zx - 0.014, zy + 0.02); g.closePath(); g.fill(); }
      else kreis(zx, zy, 0.014, '#fff'); }
    g.fillStyle = AK.d; g.beginPath(); g.ellipse(0, 0.012, 0.105, 0.03, 0, 0, TAU); g.fill(); g.fillStyle = AK.m; g.beginPath(); g.ellipse(0, 0.004, 0.105, 0.026, 0, 0, TAU); g.fill();
    g.strokeStyle = K.t; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0.05, -0.3); g.lineTo(0.074, -0.372); g.stroke(); kreis(0.078, -0.386, 0.036, `rgba(${LEUCHT},.3)`); kreis(0.078, -0.386, 0.021, `rgb(${LEUCHT_HELL})`);
    rund(-0.176, -0.165, 0.042, 0.084, 0.02, L < 0 ? AK.m : AK.d); rund(0.176, -0.165, 0.042, 0.084, 0.02, L > 0 ? AK.m : AK.d);
    g.fillStyle = K.m; g.beginPath(); g.roundRect(-0.168, -0.305, 0.336, 0.275, 0.115); g.fill();
    g.save(); g.clip(); kreis(-L * 0.3, -0.13, 0.2, K.d); g.restore();
    g.strokeStyle = K.l; g.lineWidth = 0.009; g.beginPath(); g.arc(L * (0.168 - 0.115), -0.305 + 0.115, 0.111, L > 0 ? -Math.PI * 0.42 : -Math.PI * 0.98, L > 0 ? -Math.PI * 0.02 : -Math.PI * 0.58); g.stroke();
    const gx = dreh * 0.022, gy = -0.168; rund(gx, gy, 0.262, 0.168, 0.07, rgb(GLAS));
    g.strokeStyle = `rgba(255,255,255,.14)`; g.lineWidth = 0.007; g.beginPath(); g.moveTo(gx - 0.088, gy - 0.062); g.lineTo(gx - 0.02, gy - 0.062); g.stroke();
    const ax = gx + dreh * 0.012 + cl(sch[0], -1, 1) * 0.014, ay = gy - 0.012 + cl(sch[1], -1, 1) * 0.009, au = 0.058, offen = 1 - bl;
    g.fillStyle = `rgb(${LEUCHT_HELL})`; g.strokeStyle = `rgb(${LEUCHT_HELL})`;
    for (const s of [-1, 1]) { const ex = ax + s * au;
      if (la > 0.5) { g.lineWidth = 0.013; g.beginPath(); g.arc(ex, ay + 0.012, 0.021, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }
      else if (offen < 0.25) { g.lineWidth = 0.011; g.beginPath(); g.moveTo(ex - 0.017, ay); g.lineTo(ex + 0.017, ay); g.stroke(); }
      else { g.beginPath(); g.ellipse(ex, ay, 0.0185, 0.0185 * (0.35 + 0.65 * offen) * (1 + 0.12 * (1 - la)), 0, 0, TAU); g.fill(); } }
    g.lineWidth = 0.0105; g.beginPath(); { const mw = mix(0.02, 0.034, la), my = gy + 0.036; g.moveTo(ax - mw, my); g.quadraticCurveTo(ax, my + mix(0.014, 0.03, la), ax + mw, my); } g.stroke();
    if (al >= 55) arm(-1, al); if (ar >= 55) arm(1, ar);
    g.restore();
  }
  const FLAECHEN = new Map(), K_MAX = 300;
  function setzen(g, id, x, y, k, o = {}) {
    const kk = Math.min(K_MAX, Math.max(24, k)), stufe = Math.pow(1.25, Math.ceil(Math.log(kk) / Math.log(1.25))), s = sig(o, o); let F = FLAECHEN.get(id);
    if (!F || F.k !== stufe) { const c = F ? F.c : document.createElement('canvas'); c.width = Math.ceil(RAHMEN[0] * stufe); c.height = Math.ceil(RAHMEN[1] * stufe); F = { c, g: c.getContext('2d'), k: stufe, s: '' }; FLAECHEN.set(id, F); }
    if (F.s !== s) { F.g.clearRect(0, 0, F.c.width, F.c.height); malen(F.g, MITTE[0] * stufe, MITTE[1] * stufe, stufe, { ...o, hub: 0, a: 1 }); F.s = s; F.neu = (F.neu || 0) + 1; }
    const w = RAHMEN[0] * k, h = RAHMEN[1] * k, x0 = x - MITTE[0] * k, y0 = y - MITTE[1] * k - (o.hub || 0) * k, a = g.globalAlpha;
    g.globalAlpha = a * (o.a ?? 1); g.drawImage(F.c, x0, y0, w, h); g.globalAlpha = a;
    return [x0, y0, x0 + w, y0 + h];
  }
  const frei = (id) => { const F = FLAECHEN.get(id); if (F) { F.c.width = F.c.height = 0; FLAECHEN.delete(id); } };
  const megapixel = () => { let n = 0; for (const F of FLAECHEN.values()) n += F.c.width * F.c.height; return n / 1e6; };
  return { malen, setzen, frei, pose, sig, sanft, bogen, megapixel, TON, RAHMEN, MITTE, K_MAX };
})();
(() => {
  const D = (document.currentScript && document.currentScript.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  const los = () => {
    const c = document.createElement('canvas'), g = c.getContext && c.getContext('2d'); if (!g || !g.roundRect) return;
    const weniger = matchMedia('(prefers-reduced-motion: reduce)'), schmal = matchMedia('(max-width: 767px)');
    const B = { HEREIN: 1700, HEREIN_AB: 900, WINK: 1900, WINK_ALLE: 12000, TON: +(D.ton ?? 1) || 0 }, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
    const st = c.style; c.className = 'begleiter-seite'; c.setAttribute('aria-hidden', 'true');
    st.position = 'fixed'; st.zIndex = '39'; st.pointerEvents = 'none'; st.opacity = '0'; st.willChange = 'transform, opacity'; st.transformOrigin = '100% 100%';
    let K = 0, W = 0, H = 0, sigAlt = '';
    const masse = () => {
      K = schmal.matches ? 66 : 104; W = Math.round(AGENT.RAHMEN[0] * K); H = Math.round(AGENT.RAHMEN[1] * K); const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); st.width = W + 'px'; st.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.right = (schmal.matches ? 6 : 14) + 'px'; st.bottom = (schmal.matches ? +(D.untenHandy ?? 12) : +(D.unten ?? 14)) + 'px'; sigAlt = '';
    };
    const male = (p) => { const O = { ...p, hub: 0, ton: B.TON, zeichen: null, licht: 1, hell: 1 }, s = AGENT.sig(O, O); if (s === sigAlt) return; sigAlt = s; g.clearRect(0, 0, W, H); AGENT.malen(g, AGENT.MITTE[0] * K, AGENT.MITTE[1] * K, K, O); };
    masse(); document.body.appendChild(c);
    addEventListener('beforeprint', () => { st.display = 'none'; }); addEventListener('afterprint', () => { st.display = ''; });
    const imHaus = () => root.dataset.begleiter === 'haus';
    const UM = +(D.weichtUm ?? 0) || 0, weicht = () => !!D.weicht && schmal.matches && root.classList.contains(D.weicht);
    if (weniger.matches) {
      const still = () => { male({ ...AGENT.pose('schwebt', 0, {}), laecheln: 1 }); st.opacity = imHaus() ? '0' : '1'; if (D.weicht) st.bottom = ((schmal.matches ? +(D.untenHandy ?? 12) : +(D.unten ?? 14)) + (schmal.matches ? UM : 0)) + 'px'; };
      still(); schmal.addEventListener('change', () => { masse(); still(); }); return;
    }
    let t0 = 0, alt = 0, yAlt = scrollY, v = 0, fw = 0, seite = 1, mx = null, my = 0, sx = 0, sy = 0, wink0 = 0, da = false, a = 0, wz = 0, trAlt = '', opAlt = '0', raf = 0;
    addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; } else mx = null; }, { passive: true });
    schmal.addEventListener('change', masse);
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) t0 = now; if (!alt) { alt = now; yAlt = scrollY; } const dt = Math.min(64, now - alt); alt = now;
      const y = scrollY, roh = dt > 0 ? (y - yAlt) / dt : 0; yAlt = y; v += (roh - v) * (1 - Math.exp(-dt / 120));
      const ziel = imHaus() ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; st.opacity = '0'; } t0 = now; da = false; return; }
      const e = AGENT.sanft((now - t0 - B.HEREIN_AB) / B.HEREIN);
      const tempo = Math.abs(v); if (tempo > 0.05) seite = v > 0 ? 1 : -1; fw += (cl((tempo - 0.15) / 1.4) * 0.75 + (e > 0 && e < 1 ? Math.sin(e * Math.PI) * 0.8 : 0) - fw) * (1 - Math.exp(-dt / 160));
      if (!da && e >= 1) { da = true; wink0 = now + 200; }
      if (da && fw < 0.04 && now - wink0 > B.WINK_ALLE + B.WINK) wink0 = now;
      const wv = da && fw < 0.2 ? AGENT.bogen((now - wink0) / B.WINK, 0.25, 0.3) : 0;
      const px = innerWidth - parseFloat(st.right) - W * (1 - AGENT.MITTE[0]), py = innerHeight - parseFloat(st.bottom) - H * (1 - AGENT.MITTE[1]);
      const tx = mx !== null ? cl((mx - px) / (0.35 * innerWidth), -1, 1) : -0.35, ty = mx !== null ? cl((my - py) / (0.35 * innerHeight), -1, 1) : -0.15, ks = 1 - Math.exp(-dt / 220); sx += (tx - sx) * ks; sy += (ty - sy) * ks;
      const zustand = fw > 0.04 ? 'fliegt' : wv > 0 ? 'winkt' : 'schwebt', p = AGENT.pose(zustand, now, { w: zustand === 'fliegt' ? fw : wv, seite: zustand === 'fliegt' ? (e < 1 ? -1 : seite) : -1, nr: 5, schau: [sx, sy] });
      if (zustand !== 'fliegt') { p.dreh = 0.75 * sx; p.neig = 0.07 * sx; }
      male(p);
      wz += ((weicht() ? UM : 0) - wz) * (1 - Math.exp(-dt / 180));
      const dx = (1 - e) * (W + 40), dy = -Math.sin(e * Math.PI) * 46 - (p.hub || 0) * K - cl(v * 16, -14, 14) - wz;
      const tr = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; st.transform = tr; } if (op !== opAlt) { opAlt = op; st.opacity = op; }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } };
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los, { once: true }); else los();
})();
