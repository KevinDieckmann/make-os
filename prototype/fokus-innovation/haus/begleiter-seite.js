/* ═══════════════ DER BEGLEITER AUF DEN SEITEN (28.11.): Nexo als kleine feste Figur unten rechts auf jeder Seite ═══════════════
   Quelle: haus/nexo-figur.js (die Figur) + diese Datei (der Lauf). Der Bau (bauen.mjs) setzt beide zu js/begleiter.js zusammen; makestudios.de und makerevenue.de bekommen dieselbe Datei
   (Kopie, siehe LIESMICH › „Der Begleiter auf den Seiten“). Nichts von Hand in der erzeugten Datei ändern. Kein Chat: Die Figur fliegt nur mit.

   Was sie tut: fliegt nach dem Laden von rechts herein, freut sich kurz (kleiner Hüpfer), schwebt, schaut dem Zeiger nach (nur Maus), zieht beim Scrollen nach,
   hüpft etwa alle vierzehn Sekunden einmal und schläft nach neunzig Sekunden ohne Bewegung ein. Sie nimmt keine Klicks an (pointer-events: none) und liegt unter Kopfzeile, Menü und Dialogen.
   „Weniger Bewegung“: Sie steht still an ihrem Platz.
   Im Haus der Startseite übernimmt der Begleiter der Fahrt (html[data-begleiter="haus"]); solange der da ist, bleibt diese Figur weg. So ist immer genau einer zu sehen.

   Einstellen am Skript-Tag: data-unten / data-unten-handy (Abstand zum unteren Rand in px) · data-aus="1" (keine Figur) ·
   data-meidet="selektor, …" (was unten rechts im Weg stehen kann: feste Leiste, Laufband; ist so ein Element dort sichtbar, rückt die Figur darüber).
   Zum Vergleichen: ?begleiter=0. Alle Maße setzt das Skript über CSSOM (kein style-Attribut im HTML: verträgt sich mit style-src 'self'). */
(() => {
  const D = (document.currentScript && document.currentScript.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false; // heldDa: Die große Figur einer Seite (.nexo-held) ist im Bild, dann bleibt die kleine unten rechts weg // der Zeiger (nur Maus) und die letzte Regung des Besuchers: einmal für alle Figuren
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });

  /* Figuren im Inhalt der Seite: <canvas data-nexo data-ton="0|1|2" data-zeichen="lupe|haken|beitrag">. Größe kommt aus dem Stylesheet. Sie leben nur, solange sie im Bild sind
     (Lidschlag, Blick, Lichtring; der Zeiger darüber: Sie freut sich). „Weniger Bewegung“ und ohne Skript-Unterstützung: ein Standbild. */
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
    const heben = () => { // steht unten rechts etwas im Weg, rückt sie darüber (gemessen am Platz ohne Anheben)
      if (!MEIDET) return 0; const unten = parseFloat(st.bottom) || 0, links = innerWidth - (parseFloat(st.right) || 0) - S; let h = 0;
      for (const el of document.querySelectorAll(MEIDET)) { const r = el.getBoundingClientRect(); if (!r.width || !r.height || r.right < links || r.top >= innerHeight - unten || r.bottom <= innerHeight - unten - S || !sichtbar(el)) continue; h = Math.max(h, innerHeight - unten - r.top + 4); }
      return Math.min(h, innerHeight * 0.4);
    };
    const masse = () => { // Größe und Platz: am Handy kleiner
      S = schmal.matches ? 68 : 104; const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = c.height = Math.round(S * dpr); st.width = st.height = S + 'px'; g.setTransform(dpr, 0, 0, dpr, 0, 0);
      st.right = (schmal.matches ? 2 : 8) + 'px'; st.bottom = (schmal.matches ? +(D.untenHandy ?? 8) : +(D.unten ?? 8)) + 'px';
    };
    const m = NEXO.fresh();
    masse(); document.body.appendChild(c);
    addEventListener('beforeprint', () => { st.display = 'none'; }); addEventListener('afterprint', () => { st.display = ''; });

    /* „Weniger Bewegung“: ein Standbild an ihrem Platz, kein Lauf je Bild. */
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
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; st.opacity = '0'; } t0 = now; da = false; return; } // im Haus: weg; kommt sie wieder, fliegt sie neu herein
      const e = sanft((now - t0 - B.HEREIN_AB) / B.HEREIN);
      if (!da && e >= 1) { da = true; frohBis = now + B.FROH; huepfAm = now + B.HUEPF_ALLE; aktivAm = now; }
      const soll = !da ? 'idle' : now < frohBis ? 'happy' : now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; if (soll === 'happy') m.hopV = 3.2; }
      if (da && zustand === 'idle' && now > huepfAm) { huepfAm = now + B.HUEPF_ALLE; m.hopV = 2.6; }
      // die Figur selbst: rund dreißig Bilder je Sekunde reichen (im Schlaf zehn); der Platz unten folgt jedem Bild
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds;
        const r = c.getBoundingClientRect(), mitZeiger = now - zeigerAm < 5000;
        if (!mitZeiger && now > blickBis) { blick = Math.random() < 0.4 ? [0, 0] : [NEXO.rand(-0.8, 0.2), NEXO.rand(-0.4, 0.3)]; blickBis = now + NEXO.rand(1400, 3400); } // ohne Zeiger schaut sie umher, meist zur Seite hin
        const schau = mitZeiger ? [cl((mx - (r.left + r.width / 2)) / 420), cl((my - (r.top + r.height / 2)) / 420)] : blick;
        if (now >= lidAm) { lider = [now]; if (Math.random() < 0.3) lider.push(now + 260); lidAm = now + NEXO.rand(2200, 5200); }
        let lid = 0; for (const s of lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(m, ds, zustand, 0, schau, lid, seit); NEXO.draw(g, S, S, m, {});
      }
      if (now - hebAm > 250) { hebAm = now; heb = heben(); } wz += (heb - wz) * (1 - Math.exp(-dt / 180)); // liegt unten etwas im Weg (feste Leiste, Laufband), rückt sie darüber
      const dx = (1 - e) * (S + 40), dy = -Math.sin(e * Math.PI) * 46 - cl(v * 16, -14, 14) - wz;
      const tr = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; st.transform = tr; } if (op !== opAlt) { opAlt = op; st.opacity = op; }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } }; // im verdeckten Tab läuft nichts
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
