/* ═══════════════ DER BEGLEITER AUF DEN SEITEN (28.11.): derselbe Agent wie im Haus, als kleine feste Figur unten rechts auf jeder Seite ═══════════════
   Quelle: haus/agent.js (das Wesen) + diese Datei. Der Bau (bauen.mjs) setzt beide zu js/begleiter.js zusammen; makestudios.de und makerevenue.de bekommen dieselbe Datei
   (Kopie, siehe LIESMICH › „Der Begleiter auf den Seiten“). Nichts von Hand in der erzeugten Datei ändern.

   Was er tut: fliegt nach dem Laden von rechts herein, schwebt, winkt einmal und dann etwa alle zwölf Sekunden, schaut dem Zeiger nach (nur Maus), neigt sich beim Scrollen in die Fahrt.
   Er nimmt keine Klicks an (pointer-events: none) und liegt unter Kopfzeile, Menü und Dialogen. „Weniger Bewegung“: Er steht still an seinem Platz.
   Im Haus der Startseite übernimmt der Begleiter der Fahrt (html[data-begleiter="haus"]); solange der da ist, bleibt dieser hier weg. So ist immer genau einer zu sehen.

   Einstellen am Skript-Tag: data-unten / data-unten-handy (Abstand zum unteren Rand in px) · data-ton (0 blauviolett · 1 violett · 2 rotviolett) · data-aus="1" (kein Begleiter) ·
   data-weicht="klasse" + data-weicht-um="px" (am Handy: Trägt <html> diese Klasse, liegt unten eine feste Leiste; er rückt um so viele px höher).
   Zum Vergleichen: ?begleiter=0. Alle Maße setzt das Skript über CSSOM (kein style-Attribut im HTML: verträgt sich mit style-src 'self'). */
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
    const masse = () => { // Größe und Platz: am Handy kleiner und über einer festen Leiste am unteren Rand
      K = schmal.matches ? 66 : 104; W = Math.round(AGENT.RAHMEN[0] * K); H = Math.round(AGENT.RAHMEN[1] * K); const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); st.width = W + 'px'; st.height = H + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.right = (schmal.matches ? 6 : 14) + 'px'; st.bottom = (schmal.matches ? +(D.untenHandy ?? 12) : +(D.unten ?? 14)) + 'px'; sigAlt = '';
    };
    const male = (p) => { const O = { ...p, hub: 0, ton: B.TON, zeichen: null, licht: 1, hell: 1 }, s = AGENT.sig(O, O); if (s === sigAlt) return; sigAlt = s; g.clearRect(0, 0, W, H); AGENT.malen(g, AGENT.MITTE[0] * K, AGENT.MITTE[1] * K, K, O); };
    masse(); document.body.appendChild(c);
    addEventListener('beforeprint', () => { st.display = 'none'; }); addEventListener('afterprint', () => { st.display = ''; });
    const imHaus = () => root.dataset.begleiter === 'haus';
    const UM = +(D.weichtUm ?? 0) || 0, weicht = () => !!D.weicht && schmal.matches && root.classList.contains(D.weicht);

    /* „Weniger Bewegung“: ein Standbild an seinem Platz, kein Lauf je Bild. */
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
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; st.opacity = '0'; } t0 = now; da = false; return; } // im Haus: weg; kommt er wieder, fliegt er neu herein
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
      wz += ((weicht() ? UM : 0) - wz) * (1 - Math.exp(-dt / 180)); // liegt unten eine feste Leiste (Handy), rückt er darüber
      const dx = (1 - e) * (W + 40), dy = -Math.sin(e * Math.PI) * 46 - (p.hub || 0) * K - cl(v * 16, -14, 14) - wz;
      const tr = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; st.transform = tr; } if (op !== opAlt) { opAlt = op; st.opacity = op; }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } }; // im verdeckten Tab läuft nichts
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', los, { once: true }); else los();
})();
