/* ═══════════════ DIE FIGUR AUF DEN SEITEN (28.11.): Nexo ist frei auf jeder Seite unterwegs ═══════════════
   Quelle: haus/nexo-figur.js (die Figur) + diese Datei (der Lauf). Der Bau (bauen.mjs) setzt beide zu js/begleiter.js zusammen; makestudios.de und makerevenue.de bekommen dieselbe Datei
   (Kopie, siehe LIESMICH › „Der Begleiter auf den Seiten“). Nichts von Hand in der erzeugten Datei ändern.

   Was sie tut: fliegt nach dem Laden herein und BEGRÜSST einmal je Besuch (Sprechblase mit zwei Knöpfen, nach etwa 2,5 s, nie beim Tippen oder bei offenem Menü/Fenster). Danach lebt sie nach der UHR, nicht nach dem Scrollstand: alle 20 bis 40 s eine kleine Handlung
   (umsehen · Platz wechseln · kurz hervorschauen · auf einen Knopf der Seite zeigen; nie zweimal dieselbe hintereinander), ein Satz zu einem Abschnitt, der etwa 4 s im Bild steht, einmal ein Tipp nach 45 s ohne Eingabe, Schlaf nach 90 s. Sie bemerkt den Zeiger über einem
   Hauptknopf (nickt), ein startendes Video (schaut zu) und eine abgeschickte Anfrage (freut sich einmal). Fangspiel mit der Maus: Zweimal huscht sie weg, dann lässt sie sich fangen. Ein Klick (am Handy ein Tipp) öffnet die Tafel mit festen Fragen und den zwei Wegen der Seite.
   Kein Chat, keine Daten gehen irgendwohin. Der Besuch wird nur in sessionStorage gemerkt (Zustände der Figur); zu den anderen beiden Websites wandert ein kurzer Vermerk ?n=b1.w1.r1 mit, den die Zielseite liest und aus der Adresszeile räumt.
   Regeln: höchstens drei Sätze je Seite von selbst; in Formularen, bei offenem Menü oder Dialog schweigt sie; „ausruhen“ stellt alles ab (auch die Begrüßung auf Folgeseiten); Escape schließt jede Blase. Nach „Später“ kommt sie in diesem Besuch nie wieder von selbst mit Knöpfen.
   „Weniger Bewegung“: Sie steht still an ihrem Platz; die Begrüßung und die Fragen gibt es trotzdem (ruhig, ohne Flug). In der Fahrt des Hauses sitzt die Begrüßung am Begleiter der Fahrt (html[data-begleiter="haus"]).
   Anschlussstellen (Paket 2 und 3): window.nexoBegleiter = { blase({ text, knoepfe: [{ text, haupt, tun }], name, zu(grund), aussen }), blaseWeg(), tafelOeffnen(), fuehrung (Funktion von Paket 2, bekommt „von“), hausFahrt (Paket 3), zustand (Z.get/Z.set), vermerk(href), lauf (Protokoll der Handlungen) }.

   Inhalt je Website: nexo-inhalt.json im Ordner dieses Skripts (titel, knopf, fragen[{frage, antwort, mehr{text, href}}], wege[{text, selektor, href, haupt}], ruhe[2], marken[Hosts der drei Websites], begruessung{name, text, ja, spaeter, wieder, nicht[Pfadteile ohne Begrüßung]}, impulse[{selektor, satz}], saetze{weg[2], gefangen, frage, zurueck, zeigen[{selektor, satz}]}).
   Einstellen am Skript-Tag: data-ton (1 violett · 3 orange · 4 blau) · data-unten / data-unten-handy (Abstand zum unteren Rand in px) · data-aus="1" (keine Figur) · data-begruessung="aus" (keine Begrüßung) ·
   data-meidet="selektor, …" (was unten im Weg stehen kann: feste Leiste, Laufband; ist so ein Element dort sichtbar, rückt sie darüber). Zum Vergleichen: ?begleiter=0.
   Alle Stile setzt das Skript über CSSOM (kein <style>, kein style-Attribut: verträgt sich mit style-src 'self'). */
(() => {
  const SKRIPT = document.currentScript, D = (SKRIPT && SKRIPT.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false; // heldDa: Die große Figur einer Seite (.nexo-held) ist im Bild, dann bleibt die kleine unten rechts weg // der Zeiger (nur Maus) und die letzte Regung des Besuchers: einmal für alle Figuren
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });

  /* ── Besuch merken (N1): nur Zustände der Figur, nur in sessionStorage (kein Cookie, nichts Persönliches). Felder: b begrüßt · w „Da bist du wieder“ gesagt · r ruht · g Frage-Satz gesagt · t Thema (Paket 2).
     Zu einer der anderen beiden Websites wandert ein kurzer Vermerk mit (?n=b1.w1.r1.t-reels): Die Zielseite liest ihn, übernimmt ihn und räumt ihn sofort aus der Adresszeile. ── */
  const Z = (() => {
    let z = {}; try { const j = JSON.parse(sessionStorage.getItem('nexo-z') || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) z = j; } catch (e) { /* ohne Speicher */ }
    return { get: (k) => z[k], set: (k, v) => { if (v === undefined || v === null || v === '') delete z[k]; else z[k] = String(v); try { sessionStorage.setItem('nexo-z', JSON.stringify(z)); } catch (e) { /* ohne Speicher */ } } };
  })();
  const VERMERK_FELDER = 'bwrt', WERT = /^[a-z0-9-]{1,24}$/;
  try {
    const u = new URL(location.href), n = u.searchParams.get('n');
    if (n !== null) {
      if (/^[a-z0-9.-]{1,60}$/.test(n)) for (const tok of n.split('.')) { const k = tok[0], v = tok.slice(1).replace(/^-/, ''); if (VERMERK_FELDER.includes(k) && WERT.test(v) && (k === 't' || v === '1')) Z.set(k, v); }
      u.searchParams.delete('n'); history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  } catch (e) { /* ohne Vermerk */ }
  const vermerkText = () => { const t = []; for (const k of 'bwr') if (Z.get(k) === '1') t.push(`${k}1`); const th = Z.get('t'); if (th && WERT.test(th)) t.push(`t-${th}`); return t.join('.'); };
  const MARKEN = []; // Hosts der drei Websites (nexo-inhalt.json › marken), gefüllt sobald der Inhalt da ist
  const lokal = (h) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);
  const andereMarke = (u) => { if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return false; const h = u.hostname.replace(/^www\./, ''); return lokal(location.hostname) ? lokal(u.hostname) || MARKEN.includes(h) : MARKEN.includes(h); };
  const WEGE_DER_ANWENDUNG = /^\/(erstgespraech|check|anfrage|newsletter|buchen|api)(\/|$)/; // dorthin nie ein Vermerk
  const mitVermerk = (href) => { try { const u = new URL(href, location.href), v = vermerkText(); if (!v || !andereMarke(u) || WEGE_DER_ANWENDUNG.test(u.pathname)) return href; u.searchParams.set('n', v); return u.href; } catch (e) { return href; } };
  const vermerkAnLink = (ev) => { const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null; if (!a || !MARKEN.length) return; const neu = mitVermerk(a.href); if (neu !== a.href) a.href = neu; };
  document.addEventListener('click', vermerkAnLink, true); document.addEventListener('auxclick', vermerkAnLink, true); // in jeder Reihenfolge mit seite.js (Vorschau-Umbiegung auf die Ports): die hängt Pfad, Suche und Anker unverändert um

  /* Figuren im Inhalt der Seite: <canvas data-nexo data-ton="0|1|2|3|4" data-zeichen="lupe|haken|beitrag|plus|stern|pfeil|wissen" data-zustand="idle|think|speak|listen|happy|sleep"> (data-zustand darf ein Skript der Seite jederzeit ändern). Größe kommt aus dem Stylesheet. Sie leben nur, solange sie im Bild sind
     (Lidschlag, Blick, Lichtring; der Zeiger darüber: Sie freut sich). „Weniger Bewegung“ und ohne Skript-Unterstützung: ein Standbild. */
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
        const wunsch = f.c.dataset.zustand, soll = drin ? 'happy' : wunsch === 'think' || wunsch === 'speak' || wunsch === 'listen' || wunsch === 'happy' || wunsch === 'sleep' ? wunsch : 'idle'; // data-zustand am Canvas: Die Seite kann die Figur denken, sprechen, zuhören, sich freuen oder schlafen lassen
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
  /* ── Die freie Figur ── */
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
  /* Stile ohne <style> und ohne style-Attribut (verträgt sich mit style-src 'self'): als eigenes Stylesheet über CSSOM, sonst Regel für Regel in ein vorhandenes eigenes Stylesheet. */
  const stileSetzen = () => {
    try { const b = new CSSStyleSheet(); b.replaceSync(STIL); document.adoptedStyleSheets = [...document.adoptedStyleSheets, b]; return true; } catch (e) { /* weiter unten */ }
    try { const b = [...document.styleSheets].find((x) => { try { return !!x.cssRules; } catch (e) { return false; } }); if (!b) return false;
      for (const regel of STIL.split('}\n')) { const r = regel.trim(); if (r) b.insertRule(r.endsWith('}') ? r : `${r}}`, b.cssRules.length); } return true; } catch (e) { return false; }
  };

  const los = () => {
    const c = document.createElement('canvas'), g = c.getContext && c.getContext('2d'); if (!g || !g.createConicGradient || !stileSetzen()) return;
    const schmal = matchMedia('(max-width: 767px)'), cl = NEXO.clamp, rand = NEXO.rand, basis = (SKRIPT && SKRIPT.src) || location.href;
    const TON = D.ton != null ? +D.ton || 0 : 1, cols = NEXO.TOENE[TON] || null, kern = NEXO.KERNE[TON] || null;
    const B = { HEREIN_AB: 900, FROH: 1500, SCHLAF_AB: 90000, TAKT: 30, TAKT_SCHLAF: 100, FANG: 2, FANG_NAH: 0.6, PLAN: [20000, 40000], ZEIGEN_MAX: 2, VERSTECK_ALLE: 70000, SAETZE_MAX: 3, IMPULS_ABSTAND: 12000, IMPULS_STEHT: 4000, GRUSS_AB: 2500, TIPP_AB: 45000 }; // PLAN: alle 20 bis 40 s eine kleine Handlung · SAETZE_MAX: höchstens so viele Sätze je Seite von selbst · IMPULS_STEHT: so lange muss ein Abschnitt im Bild stehen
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
    const hausSeite = !!document.querySelector('meta[name="haus-js"]'); // die Startseite mit der Fahrt: Bis das Haus steht, bleibt diese Figur weg (sonst erscheint sie kurz und verschwindet wieder)
    const imHaus = () => root.dataset.begleiter === 'haus' || (hausSeite && root.dataset.bereit !== '1' && !root.classList.contains('statisch') && !root.classList.contains('fahrt-aus')), MEIDET = D.meidet || '';
    const sichtbar = (x) => (x.checkVisibility ? x.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : getComputedStyle(x).visibility !== 'hidden');
    const RAND = () => (schmal.matches ? 2 : 8), UNTEN = () => (schmal.matches ? +(D.untenHandy ?? 8) : +(D.unten ?? 8));
    const heben = (x0) => { // steht unten etwas im Weg (feste Leiste, Laufband), rückt sie darüber; x0 = linke Kante ihres Platzes
      if (!MEIDET) return 0; const unten = UNTEN(); let h = 0;
      for (const x of document.querySelectorAll(MEIDET)) { const r = x.getBoundingClientRect(); if (!r.width || !r.height || r.right < x0 || r.left > x0 + S || r.top >= H - unten || r.bottom <= H - unten - S || !sichtbar(x)) continue; h = Math.max(h, H - unten - r.top + 4); }
      return Math.min(h, H * 0.4);
    };
    let hebR = 0, hebL = 0, hebAm = 0;
    /* Plätze: zwei Ecken unten, am Rechner dazu der rechte Rand auf halber Höhe; „anker“ = neben einem Element der Seite (sie zeigt darauf und wandert mit ihm) */
    let ort = 'eckeR', anker = null, ankerOben = false; // ankerOben: rechts neben dem Element liegt ein anderer Knopf oder Verweis, dann schwebt sie darüber
    const platz = (name) => {
      if (name === 'anker' && anker) { const r = anker.getBoundingClientRect(); return r.right + S * 0.72 < W && !ankerOben ? { x: r.right + S * 0.4, y: r.top + r.height / 2 - 4 } : { x: Math.min(W - S / 2, r.right - S * 0.1), y: r.top - S * 0.36 }; }
      if (name === 'neben' && anker) { const r = anker.getBoundingClientRect(); return { x: W - RAND() - S / 2, y: cl(r.top + S * 0.3, 96 + S / 2, H - UNTEN() - S * 1.6) }; }
      if (name === 'eckeL') return { x: RAND() + S / 2, y: H - UNTEN() - S / 2 - hebL };
      if (name === 'randR') return { x: W - S / 2 - 2, y: H * 0.48 };
      return { x: W - RAND() - S / 2, y: H - UNTEN() - S / 2 - hebR };
    };
    /* Liegt unter einem Platz ein Knopf oder Verweis der Seite, setzt sie sich dort nicht hin (am Rechner; am Handy reichen Knöpfe über die ganze Breite). */
    const belegt = (name) => { const p = platz(name); for (const [dx, dy] of [[0, 0], [S * 0.3, 0], [-S * 0.3, 0], [0, -S * 0.3]]) for (const x of document.elementsFromPoint(p.x + dx, p.y + dy)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x)) continue; if (x.closest('a[href], button, input, select, textarea, summary, [role="button"]')) return true; } return false; };
    const eigen = 'a[href], button, input, select, textarea, summary, [role="button"]';
    const rechtsBelegt = () => { if (!anker) return false; const r = anker.getBoundingClientRect(), selbst = anker.closest(eigen); for (const dx of [S * 0.2, S * 0.6]) for (const x of document.elementsFromPoint(r.right + dx, r.top + r.height / 2)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x === anker || anker.contains(x)) continue; const k = x.closest(eigen); if (k && k !== selbst) return true; } return false; };
    let engL = false, rollAm = 0;
    const plaetze = () => (schmal.matches ? ['eckeR', 'eckeL'] : ['eckeR', 'eckeL', 'randR']).filter((x) => x !== 'eckeL' || !engL);
    masse(); document.body.append(figur, tafel, sage); document.body.prepend(blase); // die Blase steht am Anfang des Dokuments: Wer mit Tab beginnt, erreicht ihre Knöpfe als Erstes (solange sie offen ist; sonst ist sie unsichtbar und nicht anwählbar)
    addEventListener('beforeprint', () => { fs.display = bs.display = 'none'; tafel.style.display = 'none'; }); addEventListener('afterprint', () => { fs.display = bs.display = ''; tafel.style.display = ''; });

    /* ── Inhalt je Website: nexo-inhalt.json neben diesem Skript (Fragen und Antworten, Wege, kleine Sätze). Fehlt er, fliegt sie nur mit. ── */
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
    fetch(adresse('nexo-inhalt.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.titel && Array.isArray(j.fragen)) { I = j; if (Array.isArray(j.marken)) for (const h of j.marken) if (typeof h === 'string' && /^[a-z0-9.-]+$/.test(h)) MARKEN.push(h.replace(/^www\./, '')); knopf.setAttribute('aria-label', j.knopf || j.titel); knopf.hidden = false; impulseBeobachten(); } }).catch(() => { /* ohne Inhalt: nur die Figur */ });

    /* ── Gemeinsames, auch für „weniger Bewegung“: wann Ruhe ist ── */
    const imFormular = () => { const x = document.activeElement; return !!x && x !== knopf && !tafel.contains(x) && !blase.contains(x) && (x.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)); };
    const sperreLesen = () => root.classList.contains('menue-offen') || root.classList.contains('dialog-offen') || !!document.querySelector('dialog[open]'); // Menü oder Dialog der Seite offen
    const sichtbarInSeite = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 96 && r.bottom < H - 70 && r.left > 0 && r.right < W && sichtbar(x); };
    let formBild = false; // ein Formular steht im Bild
    const formLesen = () => { formBild = [...document.querySelectorAll('form')].some((f) => { const r = f.getBoundingClientRect(); return r.height > 0 && r.bottom > H * 0.15 && r.top < H * 0.85 && sichtbar(f); }); };
    const ruheOrt = () => imFormular() || formBild; // in Formularen und beim Tippen redet sie nicht

    /* ── Impulse: Steht ein Abschnitt der Seite etwa vier Sekunden im Bild (und es wird nicht gescrollt), hat sie einen passenden Satz dazu (I.impulse[{selektor, satz}]); jeden nur einmal, zusammen mit den anderen Sätzen höchstens drei je Seite. ── */
    let impulsWartet = null, impulsAm = -1e9; const gesagt = new Set();
    const impulseBeobachten = () => { if (NEXO.reduced || !I.impulse || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver((es) => { for (const e of es) { const x = e.target; clearTimeout(x.nexoT); x.nexoT = 0; if (impulsWartet === x && !e.isIntersecting) impulsWartet = null;
        if (e.isIntersecting && !gesagt.has(x)) x.nexoT = setTimeout(() => { x.nexoT = 0; if (!gesagt.has(x)) impulsWartet = x; }, B.IMPULS_STEHT); } }, { rootMargin: '-30% 0px -45% 0px' });
      for (const x of I.impulse) { const ziel = document.querySelector(x.selektor); if (ziel) { ziel.nexoSatz = x.satz; io.observe(ziel); } } };

    /* ── EINE Sprechblase (Baustein): Text und bis zu drei Knöpfe, sitzt an der sichtbaren Figur. Ohne Knöpfe ein kurzer Satz (verblasst von selbst, zählt zum Satz-Vorrat der Seite), mit Knöpfen bleibt sie, bis man wählt, Escape drückt,
       woanders tippt oder weit weiterscrollt. Vorlesen: Sätze über die unsichtbare Ansage (aria-live), die Blase mit Knöpfen als benannte Gruppe. Gebraucht von der Begrüßung; Paket 2 und 3 (Führung, Fragen, Haus-Fahrt) nehmen denselben Baustein:
       window.nexoBegleiter.blase({ text, knoepfe: [{ text, haupt, tun }], name, zu(grund), aussen }) · .blaseWeg() ── */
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
        mitBlase = { zu: o.zu, aussen: o.aussen !== false, scroll: scrollY, t0: performance.now() }; hinwegAm = 0; hinweg = hinwegIst = 0; root.dataset.nexoBlase = '1'; blaseBis = 0; // die Sprechblase des Hauses (Fahrt) schweigt solange
      } else { blase.removeAttribute('role'); blase.removeAttribute('aria-label'); blase.setAttribute('aria-hidden', 'true'); }
      ansagen(o.text); return true;
    };
    const blaseZeigen = (text, ms = 3600, reaktion = false) => { // ein kurzer Satz; reaktion: Antwort auf den Besucher (Fangspiel), zählt nicht zum Vorrat
      if (!text || offen || NEXO.reduced || mitBlase || (!reaktion && !satzFrei())) return false;
      if (!reaktion) saetzeN++; blaseMit({ text }); blase.classList.add('da'); blaseBis = performance.now() + ms; return true; };
    function blaseWeg(grund) {
      const m = mitBlase; blase.classList.remove('da'); blaseBis = 0;
      if (m) { mitBlase = null; if (!offen) delete root.dataset.nexoBlase; if (blase.contains(document.activeElement) && !knopf.hidden && !imHaus()) knopf.focus({ preventScroll: true }); if (m.zu) m.zu(grund || 'weg'); }
    }
    /* Die Blase mit Knöpfen sitzt über der Figur, bündig mit ihrer Seite, Pfeil auf sie. Läge sie dabei über einem Knopf, Verweis oder Feld der Seite (am Handy der Hauptknopf), rückt sie so weit nach oben, bis nichts mehr verdeckt ist (dann ohne Pfeil). */
    const BEDIENBAR = 'a[href], button, input, select, textarea, summary, [role="button"]'; let hinweg = 0, hinwegIst = 0, hinwegAm = 0;
    const HAUPT = (w) => ['a.knopf, button.knopf, a.cta, [data-buchen], button[type="submit"], input, textarea, select', ...((I && I.wege) || []).filter((x) => x.haupt).flatMap((x) => [x.selektor, x.href && !/["\\]/.test(x.href) ? `a[href^="${x.href}"]` : '']).filter(Boolean)].join(', '); // was als Hauptknopf der Seite zählt: die Hauptwege aus dem Inhalt und Formularfelder
    const versatz = (bx, by, bw, bh) => { const R = [], haupt = HAUPT();
      for (const x of document.querySelectorAll(BEDIENBAR)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x.closest('[aria-hidden="true"], [inert]')) continue; const q = x.getBoundingClientRect(); if (q.width * q.height < 576 || q.bottom < 0 || q.top > H || q.right < 0 || q.left > W || !sichtbar(x)) continue; let h = false; try { h = x.matches(haupt); } catch (e) { /* ungültiger Selektor */ } R.push([q, h ? 100 : 1]); } // nur echte Bedienelemente: nicht die dekorativen (aria-hidden), nicht die winzigen Punkte
      const kosten = (v) => { let f = v * 0.3; for (const [q, g] of R) { const w = Math.min(bx + bw, q.right) - Math.max(bx, q.left), h = Math.min(by - v + bh, q.bottom) - Math.max(by - v, q.top); if (g > 1 ? w > -4 && h > -4 : w > 0 && h > 0 && (w * h) / (q.width * q.height) >= 0.25) f += g; } return f; }; // ein Hauptknopf zählt hundertfach (schon bei einer Berührung mit 4 px Rand), ein gewöhnlicher Verweis einfach (ab einem Viertel verdeckt), jeder Pixel Versatz 0,3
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
    /* Wo sitzt die sichtbare Figur? Die eigene (unten rechts), im Haus der Begleiter der Fahrt (canvas#begleiter), auf Seiten mit großer Figur diese. null = gerade keine zu sehen. eigen: ihr Platz ist fest. */
    const ortFuerBlase = () => {
      if (NEXO.reduced) { if (imHaus()) return null; const p = platz('eckeR'); return { x: p.x, y: p.y, s: S, eigen: true }; }
      const von = (x) => { const r = x.getBoundingClientRect(); return r.width > 40 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width } : null; };
      if (imHaus()) { const x = document.getElementById('begleiter'); return x && +getComputedStyle(x).opacity > 0.9 ? von(x) : null; }
      if (heldDa) { const x = [...document.querySelectorAll('canvas.nexo-held')].find((y) => { const r = y.getBoundingClientRect(); return r.bottom > 0 && r.top < H && r.width > 40; }); return x ? von(x) : null; }
      return a > 0.9 && da && !flug && !weg ? { x: px, y: py, s: S, eigen: true } : null;
    };
    const blaseFolgt = (now, gesperrt) => { // die Blase mit Knöpfen folgt der sichtbaren Figur; weg bei Menü/Dialog (kommt danach wieder), beim Weiterscrollen, nach 40 s
      if (!mitBlase) return; const o = ortFuerBlase();
      if (o && !gesperrt) { blaseSetzen(o.x, o.y, o.s); blase.classList.add('da'); } else blase.classList.remove('da');
      if (blase.contains(document.activeElement)) mitBlase.t0 = now; else if (Math.abs(scrollY - mitBlase.scroll) > H * 0.6 || now - mitBlase.t0 > 40000) blaseWeg('weg');
    };

    /* ── Anschlussstellen (Paket 2 und 3): „Zeig es mir“ ruft window.nexoBegleiter.fuehrung(von) bzw. auf der Startseite .hausFahrt(von); fehlt beides, öffnet sie die Tafel mit den Fragen. ── */
    const lauf = [], merke = (n) => { lauf.push([Math.round(performance.now()), n]); if (lauf.length > 60) lauf.shift(); }; // was sie getan hat (nur die Namen der Handlungen), zum Nachsehen: window.nexoBegleiter.lauf
    const API = window.nexoBegleiter = { lauf, fuehrung: null, hausFahrt: null, blase: blaseMit, blaseWeg: () => blaseWeg('api'), tafelOeffnen: () => oeffnen(), zustand: Z, vermerk: mitVermerk, hausSeite };
    const zeigeEsMir = (von) => { const f = hausSeite && typeof API.hausFahrt === 'function' ? API.hausFahrt : API.fuehrung; if (typeof f === 'function' && f(von) !== false) return; oeffnen(); };

    /* ── Die Begrüßung: einmal je Besuch, wenn die Figur zu sehen ist (frühestens nach 2,5 s), nie beim Tippen oder bei offenem Menü/Fenster. Text und Knöpfe: nexo-inhalt.json › begruessung. ── */
    const G_NICHT = () => ((I && I.begruessung && I.begruessung.nicht) || []).some((x) => location.pathname.split('/').includes(x)); // Seiten ohne Begrüßung (Rechtstexte)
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
      if (!o.eigen) { if (!gruss.t || Math.hypot(o.x - gruss.x, o.y - gruss.y) > 1.5) { gruss.x = o.x; gruss.y = o.y; gruss.t = now; return; } if (now - gruss.t < 300) return; } // eine fremde Figur (Haus, große Figur) muss einen Augenblick stillstehen
      grussZeigen();
    };

    /* „Weniger Bewegung“: ein Standbild an ihrem Platz; die Fragen lassen sich trotzdem öffnen. */
    if (NEXO.reduced) {
      const still = () => { masse(); hebR = heben(W - RAND() - S); const p = platz('eckeR'); male(); fs.transform = `translate3d(${(p.x - S / 2).toFixed(0)}px,${(p.y - S / 2).toFixed(0)}px,0)`; fs.opacity = imHaus() ? '0' : '1'; };
      still(); schmal.addEventListener('change', still); let warte = 0; const spaeter = () => { if (!warte) warte = setTimeout(() => { warte = 0; still(); }, 300); };
      addEventListener('scroll', spaeter, { passive: true }); addEventListener('resize', spaeter, { passive: true });
      const takt = setInterval(() => { const now = performance.now(), g = sperreLesen(); grussBereit(now, g); blaseFolgt(now, g); if ((!gruss && !mitBlase) || (now > 60000 && !mitBlase)) clearInterval(takt); }, 300); // die Begrüßung gibt es auch ohne Bewegung, ruhig und ohne Flug
      return;
    }

    /* ── Der Lauf: Sie ist frei auf der Seite unterwegs (hängt nicht am Scrollen). Alle paar Sekunden tut sie etwas: umsehen, den Platz wechseln, sich verstecken und woanders wiederkommen,
       auf einen Knopf der Seite zeigen. Kommt der Zeiger nah, huscht sie weg (zweimal), dann lässt sie sich fangen: Ein Klick öffnet die Fragen. Am Handy öffnet ein Tipp sofort.
       Sie drängt sich nie auf: Die Tafel öffnet nur der Besucher; in Formularen, bei offenem Menü oder Dialog und in der Fahrt des Hauses hält sie sich zurück; „ausruhen“ stellt alles ab. ── */
    let px = W + S, py = H - UNTEN() - S / 2, flug = null, t0 = 0, alt = 0, a = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let zustand = 'idle', seit = 0, frohBis = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [], zeigN = 0, versteckAm = 0, ankerBis = 0, weg = false, wiederAm = 0, gefragt = Z.get('g') === '1', zurueck = false, yAlt = scrollY;
    let zuletzt = '', umsehen = null, schauZu = null, nickAm = -1e9, tippGesagt = false, tippEingabe = -1, gefreut = false;
    function fliege(nach, dauer = 1300, dann = null, ziel = null) { ort = nach; if (nach !== 'anker' && nach !== 'neben') anker = null; flug = { x0: px, y0: py, t0: performance.now(), dauer, dann, ziel, bogen: rand(-0.12, 0.12) }; }
    let sperre = false, sperreAm = 0; // Menü oder Dialog der Seite offen: Sie blendet aus
    const gesagtZ = new Set(); // welche Zeige-Sätze schon dran waren: keiner kommt zweimal
    const zeigZiel = () => { if (!I || !I.saetze) return null; for (const z of I.saetze.zeigen || []) { if (gesagtZ.has(z)) continue; const x = [...document.querySelectorAll(z.selektor)].find(sichtbarInSeite); if (x) return [z, x]; } return null; }; // ein Knopf der Seite, auf den sie zeigen kann
    const zeigen = (now, z) => { zeigN++; gesagtZ.add(z[0]); anker = z[1]; ankerBis = now + 6200; fliege('anker', 1200, () => { frohBis = performance.now() + B.FROH; m.hopV = 3; blaseZeigen(z[0].satz, 4200); }); };
    /* Die kleine Handlung alle 20 bis 40 Sekunden, nach der Uhr: umsehen · Platz wechseln · kurz hervorschauen · auf einen Knopf zeigen · (ohne Begrüßung) einmal fragen. Nie zweimal dieselbe hintereinander (zuletzt). */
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
    const tipp = (now) => { // nach 45 s ohne Eingabe: ein Tipp zur Seite (aus den Inhalten), danach Ruhe, bis wieder etwas geschieht
      tippGesagt = true; tippEingabe = aktivAm; zuletzt = 'tipp'; merke('tipp'); const z = zeigZiel();
      if (z) zeigen(now, z); else if (I.saetze && I.saetze.frage && !gefragt) { gefragt = true; Z.set('g', '1'); blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    /* Was sie bemerkt: den Zeiger über einem Hauptknopf (schaut hin, nickt), ein Video, das startet (schaut zu), eine abgeschickte Anfrage oder Buchung (freut sich einmal). */
    const hinschauen = () => da && !offen && !mitBlase && !ruhe && !weg && !flug;
    document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || !hinschauen()) return; const x = e.target instanceof Element ? e.target.closest('a.knopf, button.knopf, a.cta, a[data-buchen], button[data-buchen]') : null; const now = performance.now();
      if (!x || figur.contains(x) || tafel.contains(x) || blase.contains(x) || now - nickAm < 20000) return; nickAm = now; const r = x.getBoundingClientRect(); schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 1600 }; m.hopV = 1.8; }, { passive: true });
    document.addEventListener('play', (e) => { if (!(e.target instanceof HTMLVideoElement) || !hinschauen()) return; const r = e.target.getBoundingClientRect(), now = performance.now(); if (r.bottom < 0 || r.top > H) return; schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 4500 }; m.hopV = 1.4; }, true);
    const freuen = () => { if (gefreut || !da || ruhe) return; gefreut = true; setTimeout(() => { frohBis = performance.now() + B.FROH * 1.6; m.hopV = 3.2; }, 700); };
    document.addEventListener('submit', freuen, true); addEventListener('nexo:gesendet', freuen); // abgeschickt: ein Formular der Seite oder ein Skript der Seite meldet es mit dem Ereignis „nexo:gesendet“
    schmal.addEventListener('change', masse); addEventListener('resize', masse, { passive: true });
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now; if (scrollY !== yAlt) { yAlt = scrollY; aktivAm = now; rollAm = now; }
      if (now - sperreAm > 300) { sperreAm = now; sperre = sperreLesen(); formLesen(); hebR = heben(W - RAND() - S); hebL = heben(RAND()); engL = !schmal.matches && belegt('eckeL'); ankerOben = ort === 'anker' && rechtsBelegt(); }
      const ziel = imHaus() || heldDa || sperre ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      grussBereit(now, sperre); blaseFolgt(now, sperre); // die Begrüßung und die Blase mit Knöpfen laufen auch, wenn die eigene Figur nicht dran ist (Haus, große Figur)
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; fs.opacity = '0'; if (!mitBlase) blaseWeg(); if (offen && !imHaus()) schliessen(); } t0 = now; da = false; flug = null; weg = false; ort = 'eckeR'; px = W + S; py = H - UNTEN() - S / 2; return; } // nicht dran: weg; kommt sie wieder, fliegt sie neu herein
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
          if (schmal.matches) { m.hopV = 2.2; } // am Handy läge die Blase über dem Text, den man gerade liest: nur ein kleiner Hüpfer
          else { anker = x.querySelector('h1, h2') || x; ankerBis = now + 7000; fliege('neben', 1200, () => { m.hopV = 2.2; if (anker && sichtbarInSeite(anker)) blaseZeigen(satz, 4600); }); } }
      }
      if (still && imFormular() && ort !== 'eckeR') fliege('eckeR', 900);
      if (still && ort === 'eckeL' && engL && now - rollAm > 700) fliege('eckeR', 1100); // unter ihr liegt ein Knopf: Platz machen
      // Fangspiel (nur mit Maus): zweimal huscht sie weg, dann bleibt sie
      if (still && !schmal.matches && nahZeit && dist < S * B.FANG_NAH && now - fangAm > 700) {
        if (fang < B.FANG) { fang++; fangAm = now; const weit = plaetze().filter((x) => x !== ort).map((x) => [x, Math.hypot(platz(x).x - mx, platz(x).y - my)]).sort((u, v) => v[1] - u[1])[0][0];
          fliege(weit, 520); if (I && I.saetze) blaseZeigen((I.saetze.weg || [])[fang - 1], 2200, true); }
        else if (fang === B.FANG) { fang++; fangAm = now; frohBis = now + B.FROH; m.hopV = 2.6; if (I && I.saetze) blaseZeigen(I.saetze.gefangen, 3200, true); }
      }
      if (fang && now - fangAm > 45000) fang = 0;
      if (still && wiederOffen && now - t0 > 3500 && I && I.begruessung && !ruheOrt() && satzFrei()) { wiederOffen = false; Z.set('w', '1'); merke('wieder'); if (I.begruessung.wieder) { blaseZeigen(I.begruessung.wieder, 3400); m.hopV = 2; } } // zweite Seite im selben Besuch: einmal ein kurzer Satz ohne Knöpfe
      if (still && !tippGesagt && now - aktivAm > B.TIPP_AB && !ruheOrt() && satzFrei() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) tipp(now);
      if (still && now > plan && aktivAm !== tippEingabe && !imFormular() && !(nahZeit && dist < S * 1.6)) tun(now);
      const soll = !da ? 'idle' : offen || mitBlase ? (now < sprichtBis ? 'speak' : 'listen') : now < frohBis ? 'happy' : ruhe || now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; if (soll === 'sleep') merke('schlaf'); }
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds; const mitZeiger = now - zeigerAm < 5000;
        const umAn = !!umsehen && now < umsehen.bis, zuAn = !!schauZu && now < schauZu.bis; // umsehen: abwechselnd nach beiden Seiten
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
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } }; // im verdeckten Tab läuft nichts
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
