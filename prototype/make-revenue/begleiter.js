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
  const Suche = (() => {
    const falte = (s) => String(s).toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/([aou])e/g, '$1');
    const woerter = (s) => falte(s).split(/[^a-z0-9]+/).filter(Boolean);
    const ENDEN = ['ungen', 'ung', 'keiten', 'keit', 'heiten', 'heit', 'lichen', 'licher', 'liche', 'lich', 'ern', 'en', 'er', 'es', 'em', 'et', 'e', 'n', 's', 't'];
    const stamm = (w) => { for (let r = 0; r < 4; r++) { const e = w.length >= 5 ? ENDEN.find((x) => w.endsWith(x) && w.length - x.length >= 4) : null; if (!e) break; w = w.slice(0, -e.length); } return w; };
    const STOPP = new Set(woerter('der die das den dem des ein eine einen einem einer eines und oder aber auch nicht kein keine keinen wie was wer wo wann warum wieso weshalb welche welcher welches welchen wenn dass ob ist sind war bin bist seid wird werden wurde kann kannst koennen koennt muss muessen soll sollen darf duerfen hat haben habe hast hatte mir mich mein meine meinen meinem meiner ich du er sie es wir ihr ihre ihren ihrem ihrer ihnen euch dich dir dein deine deinen uns sich zu zum zur von vom mit bei fuer auf aus nach ueber um an im in am ab bis noch nur schon ja nein bitte mal denn dann da hier dort gibt geben macht machen man einfach so sehr viel viele mehr gern gerne moechte moechten wuerde wuerden will wollen etwas alles alle sein seine seiner dies diese dieser dieses jetzt immer wirklich eigentlich eigene eigenen eigener unter vor durch ohne gegen oder'));
    const GRUPPEN = [
      ['preis', 'preise', 'kosten', 'kostet', 'teuer', 'honorar', 'gebuehr', 'gebuehren', 'euro', 'bezahlen', 'bezahlung', 'budget', 'angebotspreis', 'netto', 'rabatt'],
      ['website', 'homepage', 'webseite', 'webseiten', 'seite', 'seiten', 'webauftritt', 'internetseite', 'internetauftritt', 'onlineauftritt', 'webdesign'],
      ['video', 'videos', 'film', 'filme', 'clip', 'clips', 'dreh', 'videoproduktion', 'erklaervideo'],
      ['social', 'instagram', 'linkedin', 'tiktok', 'facebook', 'sozial', 'soziale', 'beitrag', 'beitraege', 'posts', 'post'],
      ['presse', 'medien', 'pr', 'oeffentlichkeitsarbeit', 'journalisten', 'kommunikation'],
      ['agent', 'agenten', 'ki', 'kuenstliche', 'intelligenz', 'automatisierung', 'automatisieren'],
      ['erstgespraech', 'kennenlernen', 'termin', 'beratung', 'gespraech', 'telefonat', 'beratungsgespraech'],
      ['vertrieb', 'verkauf', 'verkaufen', 'sales', 'akquise', 'kundengewinnung', 'neukunden'],
      ['dauer', 'lange', 'dauert', 'schnell', 'fertig', 'lieferzeit', 'wochen', 'zeitplan'],
      ['ablauf', 'laeuft', 'prozess', 'vorgehen', 'schritte', 'zusammenarbeit', 'vorgehensweise'],
      ['team', 'kevin', 'malin', 'dahinter', 'steckt', 'gruender', 'gruenderin', 'inhaber', 'ansprechpartner', 'arbeitet', 'projektleiter', 'mitarbeiter'],
      ['check', 'test', 'schnelltest', 'analyse', 'pruefen', 'bewertung'],
      ['event', 'events', 'veranstaltung', 'abend', 'netzwerk', 'netzwerken', 'netzwerkabend'],
      ['kontakt', 'erreichen', 'melden', 'anrufen', 'mail', 'email', 'schreiben', 'telefon', 'nachricht'],
      ['vertrag', 'vertraege', 'laufzeit', 'kuendigen', 'kuendigung', 'kuendbar', 'mindestlaufzeit'],
      ['crm', 'kundenverwaltung', 'kontaktverwaltung', 'kundendatenbank'],
    ];
    const KLASSE = new Map(); GRUPPEN.forEach((g, i) => { for (const w of g) KLASSE.set(stamm(falte(w)), `#${i}`); });
    const abstand = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return max + 1; let v = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) { const n = [i]; let kleinst = i; for (let j = 1; j <= b.length; j++) { const k = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); n.push(k); if (k < kleinst) kleinst = k; } if (kleinst > max) return max + 1; v = n; }
      return v[b.length]; };
    const KL_WOERTER = [...KLASSE.keys()].filter((w) => w.length >= 6);
    const schluessel = (text) => [...new Set(woerter(text).filter((w) => !STOPP.has(w) && (w.length > 1 || /\d/.test(w))).map((w) => { const s = stamm(w); let k = KLASSE.get(s);
      if (!k && s.length >= 6) { const n = s.length >= 9 ? 2 : 1, g = KL_WOERTER.find((x) => abstand(s, x, n) <= n); if (g) k = KLASSE.get(g); } return k || s; }))];
    const bauen = (fragen) => { const dok = fragen.map((f) => ({ f, kf: new Set(schluessel(f.frage)), ka: new Set(schluessel(f.antwort || '')), sf: new Set(woerter(f.frage).filter((w) => !STOPP.has(w)).map(stamm)) })), df = new Map();
      for (const d of dok) for (const k of new Set([...d.kf, ...d.ka])) df.set(k, (df.get(k) || 0) + 1);
      return { dok, df, vokabel: [...df.keys()], n: dok.length }; };
    const gewicht = (x, k) => Math.log(1 + x.n / (x.df.get(k) || 0.5));
    const suche = (x, text) => {
      const q = schluessel(String(text).slice(0, 160)), qs = woerter(String(text).slice(0, 160)).filter((w) => !STOPP.has(w)).map(stamm); if (!q.length || !x.n) return { art: 'leer' };
      const ahnlich = new Map(); for (const k of q) if (k.length >= 5 && !k.startsWith('#')) ahnlich.set(k, x.vokabel.filter((v) => v !== k && !v.startsWith('#') && ((Math.min(v.length, k.length) >= 5 && (v.startsWith(k) || k.startsWith(v))) || abstand(k, v, k.length >= 9 ? 2 : 1) <= (k.length >= 9 ? 2 : 1))));
      const wertung = x.dok.map((d, i) => { let s = 0, summe = 0, unscharf = false; const in_f = new Set();
        for (const k of q) { const g = gewicht(x, k); summe += g * 3; let w = d.kf.has(k) ? 3 : d.ka.has(k) ? 1 : 0; if (d.kf.has(k)) in_f.add(k);
          if (!w) for (const v of ahnlich.get(k) || []) { const u = d.kf.has(v) ? 2.4 : d.ka.has(v) ? 0.8 : 0; if (u > w) { w = u; unscharf = true; } if (d.kf.has(v)) in_f.add(v); }
          s += g * w; }
        const roh = qs.filter((w) => d.sf.has(w)).length;
        return { i, unscharf, anteil: in_f.size / q.length, p: summe ? (d.kf.size === q.length && in_f.size === q.length && roh ? 1.2 + 0.3 * (roh / Math.max(1, d.sf.size)) : (s / summe) * (0.85 + 0.15 * (in_f.size / Math.max(1, d.kf.size))) + 0.25 * (roh / Math.max(1, qs.length))) : 0 }; }).sort((a, b) => b.p - a.p || a.i - b.i);
      const [a, b] = wertung; if (!a || a.p < 0.34) return { art: 'keine' };
      if (a.p >= 0.66 && !a.unscharf && a.anteil >= 0.66 && (!b || b.p < a.p * 0.8 || a.p - b.p > 0.25)) return { art: 'antwort', i: a.i };
      return { art: 'auswahl', liste: wertung.filter((w) => w.p >= Math.max(0.34, a.p * 0.55)).slice(0, 3).map((w) => w.i) };
    };
    return { bauen, suche };
  })();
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
@media (max-width:767px){.nexo-blase.mit{width:min(358px,calc(100vw - 16px));padding:11px 12px 10px;font-size:14px;line-height:1.36;border-radius:14px}.nexo-blase.mit .nexo-bk{margin-top:9px;gap:8px}.nexo-blase.mit .nexo-bk button{padding:8px 10px;font-size:14px}.nexo-leiste{margin-top:9px}.nexo-leiste button{padding:8px 11px;font-size:14px}}
.nexo-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
html[data-nexo-blase] .begleiter-blase{visibility:hidden}
@media (prefers-reduced-motion:reduce){.nexo-blase,.nexo-blase.mit:not(.da){transition:none}}
.nexo-tafel{position:fixed;z-index:61;right:16px;bottom:124px;box-sizing:border-box;width:364px;max-width:calc(100vw - 24px);max-height:min(calc(100vh - 190px),720px);overflow:auto;overscroll-behavior:contain;padding:18px 18px 10px;border-radius:18px;background:#FCFBF9;color:#111316;border:1px solid rgba(17,19,22,.12);box-shadow:0 26px 64px -26px rgba(11,12,15,.5);font-family:inherit;font-size:15px;line-height:1.45;letter-spacing:0;text-align:left;opacity:0;visibility:hidden;translate:0 8px;transition:opacity .2s ease,translate .25s ease,visibility 0s linear .25s}
.nexo-tafel.schmal{left:0;right:0;bottom:0;width:auto;max-width:none;max-height:88vh;max-height:88dvh;padding:26px 16px calc(14px + env(safe-area-inset-bottom));border-radius:22px 22px 0 0;border-width:1px 0 0;box-shadow:0 -18px 50px -20px rgba(11,12,15,.45);translate:0 28px}
.nexo-tafel.schmal::before{content:'';position:absolute;left:50%;top:9px;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:rgba(17,19,22,.2)}
.nexo-tafel.offen{opacity:1;visibility:visible;translate:0 0;transition:opacity .2s ease,translate .25s ease}
.nexo-tafel *{box-sizing:border-box}
.nexo-titel{margin:0 36px 12px 0;font-size:18px;line-height:1.25;font-weight:700;color:inherit}
.nexo-zu{position:absolute;right:8px;top:8px;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font-family:inherit;font-size:24px;line-height:1;cursor:pointer}
.nexo-tafel.schmal .nexo-zu{top:14px}
.nexo-zu:hover{background:rgba(17,19,22,.08)}
.nexo-zu:focus-visible,.nexo-karte:focus-visible,.nexo-frage:focus-visible,.nexo-weg:focus-visible,.nexo-zurueck:focus-visible,.nexo-ruhe:focus-visible,.nexo-mehr:focus-visible,.nexo-eingabe button:focus-visible,.nexo-lz:focus-visible,.nexo-beenden:focus-visible{outline:2px solid #111316;outline-offset:2px}
.nexo-eingabe input:focus-visible{outline:2px solid #111316;outline-offset:1px;border-color:#111316}
.nexo-karten{display:grid;gap:8px;margin:0 0 12px}
.nexo-karte{display:block;width:100%;min-height:54px;margin:0;padding:9px 14px;border:1px solid rgba(17,19,22,.18);border-radius:12px;background:#fff;color:inherit;font-family:inherit;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-karte b{display:block;font-size:16px;line-height:1.25;font-weight:700}
.nexo-karte span{display:block;margin-top:2px;font-size:14px;line-height:1.35;font-weight:400;opacity:.78}
.nexo-karte:hover{border-color:var(--nexo-akzent)}
.nexo-karte.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-karte.haupt span{opacity:.95}
.nexo-formular{margin:0 0 12px}
.nexo-formular label{display:block;margin:0 0 6px;font-size:14px;line-height:1.3;font-weight:700}
.nexo-eingabe{display:flex;gap:8px}
.nexo-eingabe input{flex:1 1 auto;min-width:0;height:46px;margin:0;padding:0 12px;border:1px solid rgba(17,19,22,.34);border-radius:10px;background:#fff;color:#111316;font-family:inherit;font-size:16px;line-height:1.2;letter-spacing:0;text-transform:none}
.nexo-eingabe button{flex:0 0 auto;height:46px;min-width:46px;margin:0;padding:0 14px;border:1px solid #111316;border-radius:10px;background:#111316;color:#F6F4F0;font-family:inherit;font-size:15px;font-weight:700;letter-spacing:0;text-transform:none;cursor:pointer}
.nexo-ausgabe{margin-top:10px;font-size:15px;line-height:1.5}
.nexo-ausgabe:empty{display:none}
.nexo-ausgabe p{margin:0 0 8px}
.nexo-ausgabe .nexo-q{font-weight:700}
.nexo-abschnitt{margin:0 0 6px;font-size:13px;line-height:1.3;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.66}
.nexo-liste{display:grid;gap:5px;margin:0 0 10px;padding:0;list-style:none}
.nexo-frage{display:block;width:100%;min-height:44px;margin:0;padding:10px 12px;border:1px solid rgba(17,19,22,.16);border-radius:10px;background:#fff;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:600;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-frage:hover{border-color:var(--nexo-akzent)}
.nexo-antwort{margin:0 0 10px;font-size:15px;line-height:1.5;color:inherit}
.nexo-mehr{display:inline-block;margin:0 0 12px;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.nexo-zurueck{display:block;margin:0 0 10px;padding:8px 0;min-height:44px;border:0;background:none;color:inherit;font-family:inherit;font-size:14px;opacity:.8;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-schritt{margin:0 0 4px;font-size:13px;line-height:1.3;font-weight:700;opacity:.66}
.nexo-wege{display:grid;gap:8px;padding-top:12px;border-top:1px solid rgba(17,19,22,.12)}
.nexo-weg{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;margin:0;padding:11px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:700;text-align:center;text-decoration:none;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-weg.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-weg:hover{border-color:var(--nexo-akzent)}
.nexo-ruhe{display:block;margin:4px auto 0;padding:10px 8px;min-height:44px;border:0;background:none;color:inherit;font-family:inherit;font-size:13px;opacity:.7;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-leiste{display:flex;align-items:center;gap:8px;margin-top:12px}
.nexo-leiste button{flex:0 0 auto;min-width:44px;min-height:44px;margin:0;padding:8px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:#111316;font-family:inherit;font-size:15px;font-weight:700;letter-spacing:0;text-transform:none;cursor:pointer}
.nexo-leiste button:disabled{opacity:.4;cursor:default}
.nexo-leiste .nexo-lw{border-color:var(--nexo-akzent);background:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-zaehler{flex:1 1 auto;text-align:center;font-size:14px;font-weight:700;opacity:.75}
.nexo-lz:focus-visible,.nexo-lw:focus-visible{outline:2px solid #111316;outline-offset:2px}
.nexo-beenden{display:block;margin:2px auto 0;min-height:44px;padding:8px 12px;border:0;background:none;color:#111316;font-family:inherit;font-size:14px;opacity:.78;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-licht{position:absolute;box-sizing:border-box;z-index:38;border:3px solid #111316;box-shadow:0 0 0 3px rgba(255,255,255,.92),0 6px 24px rgba(11,12,15,.25);border-radius:14px;opacity:0;pointer-events:none;transition:opacity .5s ease}
.nexo-licht.an{opacity:1}
@media (prefers-reduced-motion:reduce){.nexo-licht{transition:none}.nexo-tafel,.nexo-tafel.offen{transition:none}}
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
    let sy = scrollY, syAlt = false; const syJetzt = () => { if (syAlt) { syAlt = false; sy = scrollY; } return sy; };
    let blMass = null, blGen = 0, blTr = '', blPf = '', blLose = null, blLinks = null;
    const blaseNeuMessen = () => { blMass = null; blGen++; };
    const masse = () => { blaseNeuMessen(); S = schmal.matches ? 68 : 104; W = innerWidth; H = innerHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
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
    let engL = false, rollAm = 0, schwerAm = 0;
    const plaetze = () => (schmal.matches ? ['eckeR', 'eckeL'] : ['eckeR', 'eckeL', 'randR']).filter((x) => x !== 'eckeL' || !engL);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', blaseNeuMessen);
    masse(); document.body.append(figur, tafel, sage); document.body.prepend(blase);
    addEventListener('beforeprint', () => { fs.display = bs.display = 'none'; tafel.style.display = 'none'; }); addEventListener('afterprint', () => { fs.display = bs.display = ''; tafel.style.display = ''; });
    let I = null, offen = false, ruhe = Z.get('r') === '1', fragenLaden = null, takteAn = () => {};
    const tour = { halte: [], i: 0, an: false, pause: false, y: 0, kopf: 0, faehrt: false, faehrtT: 0, licht: null, lichtT: 0, fokus: '', fokusBis: 0, letzter: '' };
    const adresse = (href) => { try { return new URL(href, basis).href; } catch (e) { return href; } };
    const zielHref = (z) => { const m = /^([a-z]+):(\/.*)$/.exec(z || ''); if (!m) return adresse(z || '');
      if (m[1] === I.ich) return I.wurzel ? new URL(m[2], location.origin).href : adresse(`./${m[2].slice(1)}`);
      const host = (I.hosts || {})[m[1]], lok = lokal(location.hostname) && (I.lokal || {})[m[1]];
      return host || lok ? `${lok ? String(lok).replace(/\/+$/, '') : `https://${host}`}${m[2]}` : adresse(`./${m[2].slice(1)}`); };
    const TX = () => (I && I.tafel) || {};
    const hauptWeg = () => ((I && I.wege) || []).find((w) => w.haupt) || ((I && I.wege) || [])[0];
    const wegGehen = (w) => { const x = w.selektor ? [...document.querySelectorAll(w.selektor)].find((y) => y.getClientRects().length) || document.querySelector(w.selektor) : null; schliessen(); if (x) x.click(); else if (w.href) location.href = mitVermerk(adresse(w.href)); };
    const knopfLink = (text, href, haupt, tun) => { const a = el('a', `nexo-weg${haupt ? ' haupt' : ''}`, text); a.href = href; a.addEventListener('click', (e) => { if (tun) { e.preventDefault(); tun(); } else schliessen(); }); return a; };
    const karte = (t, tun, haupt) => { const b = el('button', `nexo-karte${haupt ? ' haupt' : ''}`); b.type = 'button'; b.append(el('b', '', t.titel)); if (t.text) b.append(el('span', '', t.text)); b.addEventListener('click', tun); return b; };
    const tafelKopf = () => { tafel.textContent = ''; tafel.setAttribute('aria-label', I.titel); tafel.setAttribute('aria-modal', 'false');
      const zu = el('button', 'nexo-zu', '×'); zu.type = 'button'; zu.setAttribute('aria-label', I.zu || 'Schließen'); zu.addEventListener('click', () => schliessen(true)); tafel.append(zu); };
    const zurueckKnopf = (tun) => { const z = el('button', 'nexo-zurueck', (I.tafel && I.tafel.zurueck) || I.zurueck || 'Zurück'); z.type = 'button'; z.addEventListener('click', tun); return z; };
    const erstesFokus = () => { const x = tafel.querySelector('.nexo-zurueck, .nexo-karte, .nexo-frage, .nexo-weg'); if (x) x.focus({ preventScroll: true }); };
    const wegeUndRuhe = () => {
      const wege = el('div', 'nexo-wege');
      for (const w of I.wege || []) { const k = el('button', `nexo-weg${w.haupt ? ' haupt' : ''}`, w.text); k.type = 'button'; k.addEventListener('click', () => wegGehen(w)); wege.append(k); }
      tafel.append(wege);
      if (!NEXO.reduced && I.ruhe) { const r = el('button', 'nexo-ruhe', I.ruhe[ruhe ? 1 : 0]); r.type = 'button'; r.addEventListener('click', () => { ruhe = !ruhe; Z.set('r', ruhe ? '1' : null); if (ruhe) Z.set('b', '1'); aktiv(); schliessen(true); }); tafel.append(r); }
    };
    const frageDatei = () => fragenLaden || (fragenLaden = fetch(adresse(I.fragenDatei || 'nexo-fragen.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && Array.isArray(j.fragen) && j.fragen.length) return { fragen: j.fragen, x: Suche.bauen(j.fragen) }; fragenLaden = null; return null; }).catch(() => { fragenLaden = null; return null; }));
    const beantworten = async (eingabe) => { const d = await frageDatei(); if (!d) return { art: 'fehler' }; const r = Suche.suche(d.x, eingabe);
      if (r.art === 'antwort') return { art: 'antwort', ...d.fragen[r.i] }; if (r.art === 'auswahl') return { art: 'auswahl', fragen: r.liste.map((i) => d.fragen[i]) }; return { art: r.art === 'leer' ? 'leer' : 'keine' }; };
    const antwortZeigen = (ort, r) => {
      const F = TX().frage || {}; ort.textContent = '';
      const eine = (f) => { ort.textContent = ''; ort.append(el('p', 'nexo-q', f.frage), el('p', '', f.antwort || F.keinKurz || ''));
        if (f.href) { const a = el('a', 'nexo-mehr', F.ganze || 'Zur ganzen Antwort'); a.href = adresse(f.href); a.addEventListener('click', () => schliessen()); ort.append(a); } };
      if (r.art === 'antwort') eine(r);
      else if (r.art === 'auswahl') { const l = el('ul', 'nexo-liste'); for (const f of r.fragen) { const li = el('li'), b = el('button', 'nexo-frage', f.frage); b.type = 'button'; b.addEventListener('click', () => eine(f)); li.append(b); l.append(li); } ort.append(el('p', '', F.treffer || ''), l); }
      else { ort.append(el('p', 'nexo-q', r.art === 'fehler' ? F.fehler : F.keine), el('p', '', F.keineWeiter || '')); const w = hauptWeg(), k = TX().kontakt;
        if (w) { const b = el('button', 'nexo-weg haupt', w.text); b.type = 'button'; b.addEventListener('click', () => wegGehen(w)); ort.append(b); }
        if (k) ort.append(knopfLink(k.text, adresse(k.href), false)); }
    };
    const formular = () => { const F = TX().frage || {}, f = el('form', 'nexo-formular'), l = el('label', '', F.label), zeile = el('div', 'nexo-eingabe'), inp = el('input'), b = el('button', '', F.senden), aus = el('div', 'nexo-ausgabe');
      l.htmlFor = inp.id = 'nexo-eingabe'; inp.type = 'text'; inp.maxLength = 120; inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = F.platzhalter || ''; inp.setAttribute('enterkeyhint', 'search'); inp.setAttribute('autocapitalize', 'off'); b.type = 'submit'; aus.setAttribute('aria-live', 'polite');
      inp.addEventListener('focus', () => { frageDatei(); }, { once: true });
      f.addEventListener('submit', async (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) { aus.textContent = ''; inp.focus(); return; } aus.textContent = F.suche || ''; const r = await beantworten(t); antwortZeigen(aus, r); aus.scrollIntoView({ block: 'nearest' }); });
      zeile.append(inp, b); f.append(l, zeile, aus); return f; };
    const wegweiserFrage = (n, antw) => { const W = I.wegweiser, Tx = W.texte || {}, q = n === 1 ? W.frage1 : n === 2 ? W.frage2[antw[0]] : W.frage3;
      tafelKopf(); tafel.append(zurueckKnopf(() => { if (n === 1) { tafelBauen(null); erstesFokus(); } else { wegweiserFrage(n - 1, antw.slice(0, n - 2)); erstesFokus(); } }), el('p', 'nexo-schritt', (Tx.schritt || 'Frage {n} von 3').replace('{n}', n)), el('p', 'nexo-titel', q.frage));
      const l = el('ul', 'nexo-liste'); for (const a of q.antworten) { const li = el('li'), b = el('button', 'nexo-frage', a.text); b.type = 'button';
        b.addEventListener('click', () => { const neu = [...antw.slice(0, n - 1), a.wert]; if (n === 1 && a.wert === 'offen') wegweiserErgebnis('offen', null, () => wegweiserFrage(1, [])); else if (n === 3) wegweiserErgebnis(neu[1], a.wert, () => wegweiserFrage(3, neu.slice(0, 2))); else wegweiserFrage(n + 1, neu); erstesFokus(); }); li.append(b); l.append(li); }
      tafel.append(l); };
    const wegweiserErgebnis = (key, stand, zurueck) => { const W = I.wegweiser, Tx = W.texte || {}, E = W.ergebnisse[key]; if (!E) return; if (WERT.test(key)) Z.set('t', key);
      tafelKopf(); tafel.append(zurueckKnopf(() => { zurueck(); erstesFokus(); }), el('p', 'nexo-schritt', Tx.ergebnis || ''));
      const satz = key === 'offen' ? Tx.offen : (stand === 'starten' ? Tx.starten : Tx.umsehen), ziel = E.ziel || '', gespr = E.gespraech || W.gespraech || '';
      tafel.append(el('p', 'nexo-titel', (satz || '').replace('{ansehen}', E.ansehen || E.name).replace('{thema}', E.thema || E.name)));
      const eigenesGespraech = gespr === `${I.ich}:${(hauptWeg() || {}).href}`;
      const wege = el('div', 'nexo-wege'), starten = stand === 'starten' || key === 'offen';
      const zielK = knopfLink((Tx.knopf || '{name}').replace('{name}', E.name), zielHref(ziel), !starten || key === 'offen'), gesprK = knopfLink(Tx.gespraech || 'Erstgespräch buchen', zielHref(gespr), starten && key !== 'offen', eigenesGespraech ? () => wegGehen(hauptWeg()) : null);
      wege.append(...(starten && key !== 'offen' ? [gesprK, zielK] : [zielK, gesprK])); tafel.append(wege);
      const neu = el('button', 'nexo-ruhe', Tx.neu || 'Von vorn'); neu.type = 'button'; neu.addEventListener('click', () => { wegweiserFrage(1, []); erstesFokus(); }); tafel.append(neu); };
    const wegweiserText = () => { const t = Z.get('t'), E = I.wegweiser && I.wegweiser.ergebnisse[t]; return E && I.wegweiser.texte && I.wegweiser.texte.weiter ? { titel: I.wegweiser.texte.weiter.replace('{name}', E.name), text: TX().wegweiser && TX().wegweiser.text } : TX().wegweiser; };
    const tafelBauen = (ansicht) => { tafelKopf();
      if (ansicht && ansicht.frage) { const frage = ansicht.frage;
        tafel.append(zurueckKnopf(() => { tafelBauen(null); const e = tafel.querySelector('.nexo-frage'); if (e) e.focus({ preventScroll: true }); }), el('p', 'nexo-titel', frage.frage), el('p', 'nexo-antwort', frage.antwort));
        if (frage.mehr) { const a = el('a', 'nexo-mehr', frage.mehr.text); a.href = adresse(frage.mehr.href); a.addEventListener('click', () => schliessen()); tafel.append(a); }
        sprichtBis = performance.now() + 1800; wegeUndRuhe(); return; }
      tafel.append(el('p', 'nexo-titel', I.titel));
      const karten = el('div', 'nexo-karten'), tx = TX(), halte = fuehrungHalte(), haus = hausMoeglich() && tx.haus;
      if (halte && tx.fuehrung) karten.append(karte(tx.fuehrung, () => { schliessen(); fuehrungStart('tafel'); }, true));
      if (haus) karten.append(karte(tx.haus, () => { schliessen(); hausStart('tafel'); }, true));
      if (I.wegweiser && tx.wegweiser) { const t = Z.get('t'); karten.append(karte(wegweiserText(), () => { if (t && I.wegweiser.ergebnisse[t]) wegweiserErgebnis(t, null, () => wegweiserFrage(1, [])); else wegweiserFrage(1, []); erstesFokus(); }, !halte && !haus)); }
      if (karten.children.length) tafel.append(karten);
      if (tx.frage) tafel.append(formular());
      if (I.fragen.length) { tafel.append(el('p', 'nexo-abschnitt', tx.fragenTitel || ''));
        const liste = el('ul', 'nexo-liste'); for (const f of I.fragen) { const li = el('li'), k = el('button', 'nexo-frage', f.frage); k.type = 'button'; k.addEventListener('click', () => { tafelBauen({ frage: f }); const z = tafel.querySelector('.nexo-zurueck'); if (z) z.focus({ preventScroll: true }); }); li.append(k); liste.append(li); }
        tafel.append(liste); }
      wegeUndRuhe();
    };
    let sprichtBis = 0, fang = 0, fangAm = 0, plan = 0;
    const oeffnen = () => { if (!I || offen) return; offen = true; root.dataset.nexoBlase = '1'; tafelBauen(null); hebR = heben(W - RAND() - S); if (schmal.matches) tafel.style.removeProperty('bottom'); else tafel.style.bottom = `${Math.round(UNTEN() + hebR + S + 6)}px`; tafel.classList.add('offen'); knopf.setAttribute('aria-expanded', 'true'); blaseWeg(); if (!NEXO.reduced) fliege('eckeR', 500); erstesFokus(); };
    function schliessen(fokus) { if (!offen) return; offen = false; if (!mitBlase) delete root.dataset.nexoBlase; tafel.classList.remove('offen'); knopf.setAttribute('aria-expanded', 'false'); fang = 0; plan = performance.now() + 6000; if (fokus && !imHaus()) knopf.focus({ preventScroll: true }); }
    knopf.addEventListener('click', () => (offen ? schliessen(true) : oeffnen()));
    addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (e.nexoKarte) return; if (mitBlase) blaseWeg('esc'); else if (offen) schliessen(true); });
    addEventListener('pointerdown', (e) => { if (offen && !tafel.contains(e.target) && !figur.contains(e.target)) schliessen(); if (mitBlase && mitBlase.aussen && !blase.contains(e.target) && !figur.contains(e.target)) blaseWeg('aussen'); }, { passive: true });
    fetch(adresse('nexo-inhalt.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.titel && Array.isArray(j.fragen)) { I = j; if (Array.isArray(j.marken)) for (const h of j.marken) if (typeof h === 'string' && /^[a-z0-9.-]+$/.test(h)) MARKEN.push(h.replace(/^www\./, '')); knopf.setAttribute('aria-label', j.knopf || j.titel); knopf.hidden = false; impulseBeobachten(); } }).catch(() => {  });
    const imFormular = () => { const x = document.activeElement; return !!x && x !== knopf && !tafel.contains(x) && !blase.contains(x) && (x.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)); };
    const sperreLesen = () => root.classList.contains('menue-offen') || root.classList.contains('dialog-offen') || !!document.querySelector('dialog[open]');
    const sichtbarInSeite = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 96 && r.bottom < H - 70 && r.left > 0 && r.right < W && sichtbar(x); };
    let formBild = false;
    const formLesen = () => { formBild = [...document.querySelectorAll('form')].some((f) => { if (tafel.contains(f)) return false; const r = f.getBoundingClientRect(); return r.height > 0 && r.bottom > H * 0.15 && r.top < H * 0.85 && sichtbar(f); }); };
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
      blase.textContent = ''; blase.classList.remove('links'); blLinks = false; blase.append(el('p', 'nexo-btext', o.text)); blaseNeuMessen();
      const kn = (o.knoepfe || []).slice(0, 3), bedienbar = kn.length > 0 || !!o.leiste; blase.classList.toggle('mit', bedienbar);
      if (bedienbar) {
        if (kn.length) { const reihe = el('div', 'nexo-bk');
          for (const k of kn) { const b = el('button', k.haupt ? 'haupt' : '', k.text); b.type = 'button'; b.addEventListener('click', () => { blaseWeg('knopf'); if (k.tun) k.tun(); }); reihe.append(b); }
          blase.append(reihe); }
        if (o.leiste) blase.append(o.leiste);
        blase.setAttribute('role', 'group'); blase.setAttribute('aria-label', o.name || (I && I.titel) || ''); blase.removeAttribute('aria-hidden');
        mitBlase = { zu: o.zu, aussen: o.aussen !== false, fest: !!o.fest, frei: !!o.frei, pos: null, scroll: scrollY, t0: performance.now() }; hinwegAm = 0; hinweg = hinwegIst = 0; root.dataset.nexoBlase = '1'; blaseBis = 0; takteAn();
      } else { blase.removeAttribute('role'); blase.removeAttribute('aria-label'); blase.setAttribute('aria-hidden', 'true'); }
      blaseNeuMessen(); ansagen(o.text); return true;
    };
    const blaseZeigen = (text, ms = 3600, reaktion = false) => {
      if (!text || offen || NEXO.reduced || mitBlase || (!reaktion && !satzFrei())) return false;
      if (!reaktion) saetzeN++; blaseMit({ text }); blase.classList.add('da'); blaseBis = performance.now() + ms; return true; };
    function blaseWeg(grund) {
      const m = mitBlase; blase.classList.remove('da'); blaseBis = 0;
      if (m) { mitBlase = null; if (!offen) delete root.dataset.nexoBlase; if (blase.contains(document.activeElement) && !knopf.hidden && !imHaus()) knopf.focus({ preventScroll: true }); if (m.zu) m.zu(grund || 'weg'); }
    }
    const BEDIENBAR = 'a[href], button, input, select, textarea, summary, [role="button"]'; let hinweg = 0, hinwegIst = 0, hinwegAm = 0, hinwegSchl = '';
    const HAUPT = (w) => ['a.knopf, button.knopf, a.cta, [data-buchen], button[type="submit"], input, textarea, select', ...((I && I.wege) || []).filter((x) => x.haupt).flatMap((x) => [x.selektor, x.href && !/["\\]/.test(x.href) ? `a[href^="${x.href}"]` : '']).filter(Boolean)].join(', ');
    const versatz = (bx, by, bw, bh) => { const R = [], haupt = HAUPT();
      for (const x of document.querySelectorAll(BEDIENBAR)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x.closest('[aria-hidden="true"], [inert]')) continue; const q = x.getBoundingClientRect(); if (q.width * q.height < 576 || q.bottom < 0 || q.top > H || q.right < 0 || q.left > W || !sichtbar(x)) continue; let h = false; try { h = x.matches(haupt); } catch (e) {  } R.push([q, h ? 100 : 1]); }
      const kosten = (v) => { let f = v * 0.3; for (const [q, g] of R) { const w = Math.min(bx + bw, q.right) - Math.max(bx, q.left), h = Math.min(by - v + bh, q.bottom) - Math.max(by - v, q.top); if (g > 1 ? w > -4 && h > -4 : w > 0 && h > 0 && (w * h) / (q.width * q.height) >= 0.25) f += g; } return f; };
      let beste = 0, bestK = kosten(0); for (let v = 12; by - v >= 96; v += 12) { const k = kosten(v); if (k < bestK) { bestK = k; beste = v; } }
      return beste; };
    let hindSchl = '', hindAm = -1e9, hindR = null, hindOben = 0;
    const hausHindernisse = () => { const jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}`; if (hindR && schl === hindSchl && jetzt - hindAm < 1000) return hindR; hindSchl = schl; hindAm = jetzt; const kopf = document.querySelector('.kopf'); hindOben = (kopf ? Math.max(0, kopf.getBoundingClientRect().bottom) : 0) + 6; return (hindR = hausHindernisseLesen()); };
    const hausHindernisseLesen = () => { const R = [], add = (q, g) => { if (q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W) R.push([q.left, q.top, q.right, q.bottom, g]); };
      for (const x of document.querySelectorAll(`${BEDIENBAR}, .schild.da`)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || (!x.classList.contains('schild') && x.closest('[aria-hidden="true"], [inert]')) || !sichtbar(x)) continue; const q = x.getBoundingClientRect(); add(q, x.classList.contains('schild') ? 35 : q.width < 50 ? 15 : 60); }
      for (const x of document.querySelectorAll('.sz.an h1, .sz.an h2, .sz.an p')) { if (!x.getClientRects().length || !sichtbar(x)) continue; const r = document.createRange(); r.selectNodeContents(x); for (const q of r.getClientRects()) add(q, /^H[1-6]$/.test(x.tagName) ? 120 : 30); }
      return R; };
    const hausPlatz = (x, y, s, bw, bh) => {
      const R = hausHindernisse(), oben = hindOben, f = [x - s * 0.32, y - s * 0.32, x + s * 0.32, y + s * 0.32];
      const hx = [[x < W / 2 ? x - s / 2 : x + s / 2 - bw, 0], [x - s / 2, 1], [x + s / 2 - bw, 1], [x - bw / 2, 1]], seite = [[x - s / 2 - 10 - bw, 2], [x + s / 2 + 10, 2]], C = [];
      for (const [bx, p] of hx) { C.push([bx, y - s * 0.36 - bh - 6, p, true]); C.push([bx, y + s * 0.5 + 10, p + 4, false]); }
      for (const [bx, p] of seite) for (const [by, q] of [[y - bh / 2, 0], [y - s / 2, 1], [y + s / 2 - bh, 1]]) C.push([bx, by, p + q, false]);
      const bew = C.map(([bx0, by0, p, ob], k) => { const bx = cl(bx0, 8, W - bw - 8), by = cl(by0, oben, H - bh - 8); let n = 0; for (const [l, t, r, u, g] of R) if (bx < r && bx + bw > l && by < u && by + bh > t) n += g;
        if (bx < f[2] && bx + bw > f[0] && by < f[3] && by + bh > f[1]) n += 300;
        return { k, dx: bx - x, dy: by - y, oben: ob && Math.abs(by - by0) < 2, kost: n + p * 2 + (Math.abs(bx - bx0) + Math.abs(by - by0)) * 0.05 }; }).sort((a, b) => a.kost - b.kost);
      const alt = mitBlase && mitBlase.pos && bew.find((c) => c.k === mitBlase.pos.k);
      return alt && alt.kost <= bew[0].kost + 12 ? alt : bew[0]; };
    const blaseSetzen = (x, y, s = S) => { if (!blMass) blMass = [blase.offsetWidth, blase.offsetHeight]; const bw = blMass[0], bh = blMass[1];
      const stil = (tr, pf) => { if (tr !== blTr) { blTr = tr; bs.transform = tr; } if (pf !== blPf) { blPf = pf; bs.setProperty('--nexo-pf', pf); } }, kl = (k, an) => { if ((k === 'lose' ? blLose : blLinks) !== an) { if (k === 'lose') blLose = an; else blLinks = an; blase.classList.toggle(k, an); } };
      if (mitBlase && mitBlase.frei) { const jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}|${x.toFixed(0)}|${y.toFixed(0)}|${s.toFixed(0)}`;
        if (!mitBlase.pos || (jetzt - hinwegAm > 250 && (schl !== hinwegSchl || jetzt - hinwegAm > 1000))) { mitBlase.pos = hausPlatz(x, y, s, bw, bh); hinwegAm = jetzt; hinwegSchl = schl; }
        const p = mitBlase.pos, bx = cl(x + p.dx, 8, W - bw - 8), by = Math.max(8, y + p.dy); kl('lose', !p.oben); stil(`translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`, `${cl(x - bx, 24, bw - 24).toFixed(0)}px`); return; }
      if (mitBlase) {
        const bx = cl(x < W / 2 ? x - s / 2 : x + s / 2 - bw, 8, W - bw - 8), by0 = Math.max(8, y - s * 0.36 - bh - 6), jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}|${bx.toFixed(0)}|${by0.toFixed(0)}`;
        if (jetzt - hinwegAm > 250 && (!hinwegAm || schl !== hinwegSchl || jetzt - hinwegAm > 1000)) { const neu = versatz(bx, by0, bw, bh); if (!hinwegAm) hinwegIst = neu; hinweg = neu; hinwegAm = jetzt; hinwegSchl = schl; }
        hinwegIst += (hinweg - hinwegIst) * 0.25; if (Math.abs(hinweg - hinwegIst) < 0.5) hinwegIst = hinweg;
        kl('lose', hinwegIst > 20); stil(`translate3d(${bx.toFixed(0)}px,${(by0 - hinwegIst).toFixed(0)}px,0)`, `${cl(x - bx, 24, bw - 24).toFixed(0)}px`); return; }
      const links = x < W / 2; kl('links', links);
      const bx = cl(links ? x + s * 0.2 : x - s * 0.2 - bw, 6, W - bw - 6), by = Math.max(6, y - s * 0.36 - bh); stil(`translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`, blPf); };
    let ortAm = -1e9, ortWert = null, ortHaus = false;
    const ortFuerBlase = () => {
      if (NEXO.reduced) { if (imHaus()) return null; const p = platz('eckeR'); return { x: p.x, y: p.y, s: S, eigen: true }; }
      const von = (x) => { const r = x.getBoundingClientRect(); return r.width > 40 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width } : null; };
      if (imHaus() || heldDa) {
        const jetzt = performance.now(), hh = imHaus(); if (jetzt - ortAm < 70 && ortHaus === hh && ortWert !== undefined) return ortWert; ortAm = jetzt; ortHaus = hh;
        if (hh) { const x = document.getElementById('begleiter'); return (ortWert = x && +getComputedStyle(x).opacity > 0.9 ? von(x) : null); }
        const x = [...document.querySelectorAll('canvas.nexo-held')].find((y) => { const r = y.getBoundingClientRect(); return r.bottom > 0 && r.top < H && r.width > 40; }); return (ortWert = x ? von(x) : null); }
      return a > 0.9 && da && !flug && !weg ? { x: px, y: py, s: S, eigen: true } : null;
    };
    const blaseFolgt = (now, gesperrt) => {
      if (!mitBlase) return; const o = ortFuerBlase();
      const warDa = blase.classList.contains('da');
      if (o && !gesperrt) { blaseSetzen(o.x, o.y, o.s); blase.classList.add('da'); } else blase.classList.remove('da');
      if (!warDa && o && !gesperrt && tour.an && !tour.fokus && document.activeElement === document.body && tour.letzter) { tour.fokus = tour.letzter; tour.fokusBis = now + 2000; }
      if (o && !gesperrt && tour.fokus && blase.classList.contains('da')) { const x = blase.querySelector(tour.fokus); if (x && !x.disabled) { x.focus({ preventScroll: true }); if (document.activeElement === x || now > tour.fokusBis) { if (document.activeElement === x) tour.letzter = tour.fokus; tour.fokus = ''; } } else tour.fokus = ''; }
      if (mitBlase.fest) return; if (blase.contains(document.activeElement)) mitBlase.t0 = now; else if (Math.abs(syJetzt() - mitBlase.scroll) > H * 0.6 || now - mitBlase.t0 > 40000) blaseWeg('weg');
    };
    const lauf = [], merke = (n) => { lauf.push([Math.round(performance.now()), n]); if (lauf.length > 60) lauf.shift(); };
    const API = window.nexoBegleiter = { lauf, fuehrung: null, hausFahrt: null, blase: blaseMit, blaseWeg: () => blaseWeg('api'), tafelOeffnen: () => oeffnen(), zustand: Z, vermerk: mitVermerk, hausSeite };
    const zeigeEsMir = (von) => { const f = hausSeite && typeof API.hausFahrt === 'function' ? API.hausFahrt : API.fuehrung; if (typeof f === 'function' && f(von) !== false) return; oeffnen(); };
    const kopfVon = (x) => (/^H[1-6]$/.test(x.tagName) ? x : x.querySelector('h1, h2, h3') || x);
    const sauber = (t) => String(t || '').replace(/­/g, '').replace(/\s+/g, ' ').trim();
    function fuehrungHalte() {
      const F = I && I.fuehrung; if (!F || hausSeite || G_NICHT() || (F.ohne || []).some((p) => location.pathname.split('/').includes(p))) return null;
      const pfad = location.pathname.replace(/index\.html$/, ''), eigene = F.seiten && F.seiten[pfad];
      if (eigene) { const l = []; for (const h of eigene) { const x = document.querySelector(h.selektor); if (x && x.getClientRects().length) l.push({ x, satz: h.satz }); } return l.length ? l : null; }
      const l = [], gesehen = new Set();
      for (const h of document.querySelectorAll('main h2, #inhalt h2')) { const t = sauber(h.textContent); if (!t || gesehen.has(t) || h.closest('nav, footer, aside, details, [aria-hidden="true"], dialog') || !h.getClientRects().length) continue; gesehen.add(t); l.push({ x: h, satz: t }); if (l.length >= 8) break; }
      return l.length >= 3 ? l : null;
    }
    const docTop = (x) => { let y = 0; for (let k = x; k; k = k.offsetParent) y += k.offsetTop; return y; };
    const kopfUnten = () => { let u = 0; const fest = (k) => { const p = getComputedStyle(k).position; return p === 'fixed' || p === 'sticky'; };
      for (const k of document.querySelectorAll('header, [role="banner"], .kopf, nav')) { if (figur.contains(k) || tafel.contains(k) || blase.contains(k) || !fest(k)) continue; const r = k.getBoundingClientRect(); if (r.top <= 24 && r.bottom > 24 && r.height < H * 0.3 && sichtbar(k)) u = Math.max(u, r.bottom); }
      for (const px of [W * 0.5, W * 0.2, W * 0.8]) for (const x of document.elementsFromPoint(px, 6)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x)) continue; for (let k = x; k && k !== document.body; k = k.parentElement) if (fest(k)) { u = Math.max(u, k.getBoundingClientRect().bottom); break; } }
      return Math.min(u, H * 0.3); };
    const lichtWeg = () => { clearTimeout(tour.lichtT); if (tour.licht) { tour.licht.remove(); tour.licht = null; } };
    const lichtAn = (k) => { lichtWeg(); const r = document.createRange(); r.selectNodeContents(k); const q = r.getBoundingClientRect(); if (!q.width || !q.height) return;
      const d = el('div', 'nexo-licht'), st = d.style, rand = 10; st.left = `${Math.round(q.left + scrollX - rand)}px`; st.top = `${Math.round(q.top + scrollY - rand)}px`; st.width = `${Math.round(q.width + 2 * rand)}px`; st.height = `${Math.round(q.height + 2 * rand)}px`;
      d.setAttribute('aria-hidden', 'true'); document.body.append(d); tour.licht = d; requestAnimationFrame(() => d.classList.add('an')); tour.lichtT = setTimeout(() => { d.classList.remove('an'); tour.lichtT = setTimeout(lichtWeg, 700); }, 2400); };
    const leisteBauen = (i, n, F, gehen) => {
      const leiste = el('div', 'nexo-leiste'), zur = el('button', 'nexo-lz', F.zurueck), mitte = el('span', 'nexo-zaehler', F.zaehler.replace('{n}', i + 1).replace('{m}', n)), weiter = el('button', 'nexo-lw', F.weiter), ende = el('button', 'nexo-beenden', F.ende);
      zur.type = weiter.type = ende.type = 'button'; zur.disabled = i === 0; mitte.setAttribute('role', 'status');
      zur.addEventListener('click', () => { gehen(i - 1); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }); weiter.addEventListener('click', () => { gehen(i + 1); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }); ende.addEventListener('click', () => fuehrungAus());
      leiste.append(zur, mitte, weiter); const wrap = el('div'); wrap.append(leiste, ende); return wrap;
    };
    const FX = () => (tour.haus ? { ...I.fuehrung, ...I.fuehrung.haus } : I.fuehrung);
    const anhalten = () => { if (!tour.an || tour.pause) return; tour.pause = true; tour.faehrt = false; clearTimeout(tour.faehrtT); lichtWeg(); const F = FX();
      blaseMit({ text: F.pause, name: F.gruppe, fest: true, aussen: false, knoepfe: [{ text: F.weiterFuehren, haupt: true, tun: () => (tour.haus ? hausGehen(tour.i) : haltGehen(tour.i)) }, { text: F.ende, tun: () => fuehrungAus() }], frei: !!tour.haus, zu: tourZu }); tour.fokus = 'button'; tour.fokusBis = performance.now() + 4000;
      };
    const tourZu = (g) => { if (g !== 'ersetzt' && g !== 'knopf') fuehrungAus(); };
    const auf = (e) => !blase.contains(e.target) && !figur.contains(e.target) && !tafel.contains(e.target);
    const lauscher = [['wheel', (e) => { if (auf(e)) anhalten(); }], ['touchmove', (e) => { if (auf(e)) anhalten(); }], ['pointerdown', (e) => { if (auf(e)) anhalten(); }],
      ['keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key) && auf(e) && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test((e.target && e.target.tagName) || '')) anhalten(); }],
      ['click', (e) => { if (tour.haus && auf(e)) anhalten(); }],
      ['scroll', () => { if (!tour.faehrt && Math.abs(scrollY - tour.y) > 80) anhalten(); }]];
    function fuehrungAus() { if (!tour.an) return; tour.an = false; tour.letzter = ''; clearTimeout(tour.faehrtT); lichtWeg(); for (const [n, f] of lauscher) removeEventListener(n, f, true); if (mitBlase) blaseWeg('tour'); tour.haus = false; delete root.dataset.nexoFuehrt; plan = performance.now() + 8000; }
    function fuehrungStart(von) { const h = fuehrungHalte(); if (!h) return false; if (tour.an) fuehrungAus(); if (offen) schliessen(); blaseWeg('tour');
      Object.assign(tour, { halte: h, i: 0, an: true, pause: false, kopf: kopfUnten() }); merke('fuehrung'); for (const [n, f] of lauscher) addEventListener(n, f, { capture: true, passive: true }); haltGehen(0); return true; }
    function haltGehen(i) { const F = I.fuehrung, h = tour.halte[i]; if (!h) return fuehrungSchluss(); if (!document.contains(h.x)) { tour.halte = fuehrungHalte() || []; if (!tour.halte[i]) return fuehrungSchluss(); }
      const x = tour.halte[i].x, k = kopfVon(x); tour.i = i; tour.pause = false; tour.kopf = kopfUnten(); lichtWeg();
      const ziel = Math.max(0, Math.round(docTop(k) - tour.kopf - 84)), weit = Math.abs(ziel - scrollY) > H * 2.5, sanftFahrt = !NEXO.reduced && !weit && Math.abs(ziel - scrollY) > 4;
      tour.y = ziel; tour.faehrt = true; clearTimeout(tour.faehrtT); scrollTo({ top: ziel, behavior: sanftFahrt ? 'smooth' : 'instant' });
      tour.faehrtT = setTimeout(() => { const n = Math.max(0, Math.round(docTop(k) - tour.kopf - 84)); if (tour.an && !tour.pause && Math.abs(n - scrollY) > 24 && Math.abs(n - scrollY) < 400) { tour.y = n; scrollTo({ top: n, behavior: 'instant' }); } tour.faehrt = false; tour.y = scrollY; tour.lichtT = setTimeout(() => { if (tour.an && !tour.pause && tour.i === i) lichtAn(k); }, 550); }, sanftFahrt ? 1350 : 260);
      if (!NEXO.reduced && da) { const r = k.getBoundingClientRect(); schauZu = { x: r.left + r.width / 2, y: Math.max(40, r.top + r.height / 2), bis: performance.now() + 1800 }; m.hopV = 2; }
      const wrap = leisteBauen(i, tour.halte.length, F, haltGehen);
      blaseMit({ text: tour.halte[i].satz, name: F.gruppe, fest: true, aussen: false, leiste: wrap, zu: tourZu }); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000;
    }
    function fuehrungSchluss() { const F = I.fuehrung; tour.an = false; clearTimeout(tour.faehrtT); lichtWeg(); for (const [n, f] of lauscher) removeEventListener(n, f, true);
      const w = (I.wege || []).slice(0, 2); blaseMit({ text: F.schluss, name: F.gruppe, knoepfe: [...w.map((x, j) => ({ text: x.text, haupt: j === 0, tun: () => wegGehen(x) })), { text: F.fertig }].slice(0, 3), zu: () => {} });
      plan = performance.now() + 9000; }
    API.fuehrung = (von) => fuehrungStart(von);
    const HS = () => (hausSeite && window.hausSteuer) || null;
    const hausMoeglich = () => { const h = I && I.fuehrung && I.fuehrung.haus, s = HS(); return !!(h && s && Array.isArray(h.saetze) && h.saetze.length === s.n && h.saetze.every((x) => typeof x === 'string' && x)); };
    function hausStart(von, ab) { if (!hausMoeglich()) return false; if (tour.an) fuehrungAus(); if (offen) schliessen(); blaseWeg('tour');
      const i = ab != null ? ab : HS().ort(); Object.assign(tour, { halte: I.fuehrung.haus.saetze, i, an: true, pause: false, haus: true, faehrt: false, y: scrollY }); root.dataset.nexoFuehrt = '1';
      merke('hausfahrt'); for (const [n, f] of lauscher) addEventListener(n, f, { capture: true, passive: true }); hausGehen(i); return true; }
    function hausGehen(i) { if (!tour.an || !tour.haus) return; if (i >= tour.halte.length) return hausSchluss(); i = Math.max(0, i);
      tour.i = i; tour.pause = false; tour.faehrt = true; blaseWeg('ersetzt');
      const s = HS(); if (!s) return fuehrungAus(); s.zu(i); hausWarten(i); }
    function hausWarten(i) { const s = HS(); if (!s || !tour.an || !tour.haus || tour.i !== i || tour.pause || !tour.faehrt) return; const z = s.stand(i);
      if (z === 0) { requestAnimationFrame(() => hausWarten(i)); return; } if (z === 1) hausAnkunft(i); else anhalten(); }
    function hausAnkunft(i) { const F = FX(); tour.faehrt = false; tour.y = scrollY; merke('haushalt');
      blaseMit({ text: tour.halte[i], name: F.gruppe, fest: true, aussen: false, frei: true, leiste: leisteBauen(i, tour.halte.length, F, hausGehen), zu: tourZu }); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }
    function hausSchluss() { const F = FX(); tour.an = false; tour.haus = false; tour.faehrt = false; delete root.dataset.nexoFuehrt; for (const [n, f] of lauscher) removeEventListener(n, f, true);
      const w = (I.wege || []).slice(0, 2); blaseMit({ text: F.schluss, name: F.gruppe, frei: true, knoepfe: [...w.map((x, j) => ({ text: x.text, haupt: j === 0, tun: () => wegGehen(x) })), { text: F.nochmal, tun: () => hausStart('neu', 0) }].slice(0, 3), zu: () => {} });
      plan = performance.now() + 9000; }
    addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !tour.an || !tour.haus || document.querySelector('dialog[open]')) return; const s = HS(); if (s && s.karteOffen()) { e.nexoKarte = true; return; } e.nexoAus = true; fuehrungAus(); }, true);
    API.hausFahrt = (von) => hausStart(von);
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
      let takt = 0; const taktFn = () => { const now = performance.now(), g = sperreLesen(); grussBereit(now, g); blaseFolgt(now, g); if ((!gruss && !mitBlase) || (now > 60000 && !mitBlase)) { clearInterval(takt); takt = 0; } };
      takteAn = () => { if (!takt) takt = setInterval(taktFn, 300); }; takteAn();
      return;
    }
    let px = W + S, py = H - UNTEN() - S / 2, flug = null, t0 = 0, alt = 0, a = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let zustand = 'idle', seit = 0, frohBis = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [], zeigN = 0, versteckAm = 0, ankerBis = 0, weg = false, wiederAm = 0, gefragt = Z.get('g') === '1', zurueck = false;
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
    document.addEventListener('submit', (e) => { if (!tafel.contains(e.target)) freuen(); }, true); addEventListener('nexo:gesendet', freuen);
    schmal.addEventListener('change', masse); addEventListener('resize', masse, { passive: true });
    addEventListener('scroll', () => { const n = performance.now(); aktivAm = n; rollAm = n; syAlt = true; }, { passive: true });
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now;
      if (now - sperreAm > 300) { sperreAm = now; sperre = sperreLesen(); if (!(imHaus() || heldDa || sperre)) { hebR = heben(W - RAND() - S); hebL = heben(RAND()); } }
      if (now - schwerAm > 300 && now - rollAm > 250 && !(imHaus() || heldDa || sperre)) { schwerAm = now; formLesen(); engL = !schmal.matches && belegt('eckeL'); ankerOben = ort === 'anker' && rechtsBelegt(); }
      const ziel = imHaus() || heldDa || sperre ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      grussBereit(now, sperre); blaseFolgt(now, sperre);
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; fs.opacity = '0'; if (!mitBlase) blaseWeg(); if (offen && !imHaus()) schliessen(); } t0 = tour.an ? now - B.HEREIN_AB + 150 : now; da = false; flug = null; weg = false; ort = 'eckeR'; px = W + S; py = H - UNTEN() - S / 2; return; }
      if (!da && !flug && now - t0 > B.HEREIN_AB) { fliege('eckeR', tour.an ? 1100 : 1700, () => { da = true; frohBis = performance.now() + B.FROH; m.hopV = 3.2; plan = performance.now() + 7000; aktivAm = performance.now(); }); flug.bogen = -0.1; }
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
