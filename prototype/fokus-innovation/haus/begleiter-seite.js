/* ═══════════════ DIE FIGUR AUF DEN SEITEN (28.11.): Nexo ist frei auf jeder Seite unterwegs ═══════════════
   Quelle: haus/nexo-figur.js (die Figur) + diese Datei (der Lauf). Der Bau (bauen.mjs) setzt beide zu js/begleiter.js zusammen; makestudios.de und makerevenue.de bekommen dieselbe Datei
   (Kopie, siehe LIESMICH › „Der Begleiter auf den Seiten“). Nichts von Hand in der erzeugten Datei ändern.

   Was sie tut: fliegt nach dem Laden herein, schaut dem Zeiger nach, sagt zum Abschnitt, den man gerade liest, einen kurzen passenden Satz (Impulse), wechselt ab und zu den Platz, versteckt sich und kommt woanders wieder, zeigt ab und zu auf einen Knopf der Seite
   (Erstgespräch, Check), schläft nach neunzig Sekunden ohne Regung ein. Fangspiel mit der Maus: Zweimal huscht sie weg, dann lässt sie sich fangen. Ein Klick (am Handy ein Tipp) öffnet eine kleine
   Tafel mit festen Fragen und Antworten und den zwei Wegen der Seite. Kein Chat, keine Daten gehen irgendwohin.
   Regeln: Sie öffnet die Tafel nie von selbst; höchstens ein paar kurze Sätze je Seite; in Formularen, bei offenem Menü oder Dialog hält sie sich zurück; „ausruhen“ stellt das Herumfliegen ab.
   „Weniger Bewegung“: Sie steht still an ihrem Platz, die Fragen bleiben erreichbar. In der Fahrt des Hauses übernimmt der Begleiter der Fahrt (html[data-begleiter="haus"]).

   Inhalt je Website: nexo-inhalt.json im Ordner dieses Skripts (titel, knopf, fragen[{frage, antwort, mehr{text, href}}], wege[{text, selektor, href, haupt}], ruhe[2], impulse[{selektor, satz}], saetze{weg[2], gefangen, frage, zurueck, zeigen[{selektor, satz}]}).
   Einstellen am Skript-Tag: data-ton (1 violett · 3 orange · 4 blau) · data-unten / data-unten-handy (Abstand zum unteren Rand in px) · data-aus="1" (keine Figur) ·
   data-meidet="selektor, …" (was unten im Weg stehen kann: feste Leiste, Laufband; ist so ein Element dort sichtbar, rückt sie darüber). Zum Vergleichen: ?begleiter=0.
   Alle Stile setzt das Skript über CSSOM (kein <style>, kein style-Attribut: verträgt sich mit style-src 'self'). */
(() => {
  const SKRIPT = document.currentScript, D = (SKRIPT && SKRIPT.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false; // heldDa: Die große Figur einer Seite (.nexo-held) ist im Bild, dann bleibt die kleine unten rechts weg // der Zeiger (nur Maus) und die letzte Regung des Besuchers: einmal für alle Figuren
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });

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
    const B = { HEREIN_AB: 900, FROH: 1500, SCHLAF_AB: 90000, TAKT: 30, TAKT_SCHLAF: 100, FANG: 2, FANG_NAH: 0.6, PLAN: [16000, 28000], ZEIGEN_MAX: 2, VERSTECK_ALLE: 70000, IMPULS_MAX: 4, IMPULS_ABSTAND: 12000 };
    const sanft = (t) => { t = cl(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
    const el = (tag, klasse, text) => { const x = document.createElement(tag); if (klasse) x.className = klasse; if (text != null) x.textContent = text; return x; };
    const figur = el('div', 'nexo-figur'), knopf = el('button', 'nexo-knopf'), blase = el('div', 'nexo-blase'), tafel = el('div', 'nexo-tafel');
    knopf.type = 'button'; knopf.setAttribute('aria-expanded', 'false'); knopf.hidden = true; c.setAttribute('aria-hidden', 'true'); blase.setAttribute('aria-hidden', 'true');
    tafel.setAttribute('role', 'dialog'); tafel.id = 'nexo-tafel'; knopf.setAttribute('aria-controls', 'nexo-tafel');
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
    masse(); document.body.append(figur, blase, tafel);
    addEventListener('beforeprint', () => { fs.display = bs.display = 'none'; tafel.style.display = 'none'; }); addEventListener('afterprint', () => { fs.display = bs.display = ''; tafel.style.display = ''; });

    /* ── Inhalt je Website: nexo-inhalt.json neben diesem Skript (Fragen und Antworten, Wege, kleine Sätze). Fehlt er, fliegt sie nur mit. ── */
    let I = null, offen = false, ruhe = false;
    try { ruhe = sessionStorage.getItem('nexo-ruhe') === '1'; } catch (e) { /* ohne Speicher */ }
    const adresse = (href) => { try { return new URL(href, basis).href; } catch (e) { return href; } };
    const wegGehen = (w) => { const x = w.selektor ? [...document.querySelectorAll(w.selektor)].find((y) => y.getClientRects().length) || document.querySelector(w.selektor) : null; schliessen(); if (x) x.click(); else if (w.href) location.href = adresse(w.href); };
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
      if (!NEXO.reduced && I.ruhe) { const r = el('button', 'nexo-ruhe', I.ruhe[ruhe ? 1 : 0]); r.type = 'button'; r.addEventListener('click', () => { ruhe = !ruhe; try { sessionStorage.setItem('nexo-ruhe', ruhe ? '1' : '0'); } catch (e) { /* ohne Speicher */ } aktiv(); schliessen(true); }); tafel.append(r); }
    };
    let sprichtBis = 0, fang = 0, fangAm = 0, plan = 0;
    const oeffnen = () => { if (!I || offen) return; offen = true; tafelBauen(null); hebR = heben(W - RAND() - S); tafel.style.bottom = `${Math.round(UNTEN() + hebR + S + 6)}px`; tafel.classList.add('offen'); knopf.setAttribute('aria-expanded', 'true'); blaseWeg(); if (!NEXO.reduced) fliege('eckeR', 500); const erste = tafel.querySelector('.nexo-frage'); if (erste) erste.focus({ preventScroll: true }); };
    function schliessen(fokus) { if (!offen) return; offen = false; tafel.classList.remove('offen'); knopf.setAttribute('aria-expanded', 'false'); fang = 0; plan = performance.now() + 6000; if (fokus) knopf.focus({ preventScroll: true }); }
    knopf.addEventListener('click', () => (offen ? schliessen(true) : oeffnen()));
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && offen) schliessen(true); });
    addEventListener('pointerdown', (e) => { if (offen && !tafel.contains(e.target) && !figur.contains(e.target)) schliessen(); }, { passive: true });
    fetch(adresse('nexo-inhalt.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.titel && Array.isArray(j.fragen)) { I = j; knopf.setAttribute('aria-label', j.knopf || j.titel); knopf.hidden = false; impulseBeobachten(); } }).catch(() => { /* ohne Inhalt: nur die Figur */ });

    /* ── Impulse: Kommt ein Abschnitt der Seite in die Mitte des Bilds, hat sie einen passenden Satz dazu (I.impulse[{selektor, satz}]); jeden nur einmal, höchstens ein paar je Seite. ── */
    let impulsWartet = null, impulsN = 0, impulsAm = -1e9; const gesagt = new Set();
    const impulseBeobachten = () => { if (NEXO.reduced || !I.impulse || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting && !gesagt.has(e.target)) impulsWartet = e.target; }, { rootMargin: '-30% 0px -45% 0px' });
      for (const x of I.impulse) { const ziel = document.querySelector(x.selektor); if (ziel) { ziel.nexoSatz = x.satz; io.observe(ziel); } } };

    /* ── Sprechblase: ein kurzer Satz neben ihr, nie über einem Knopf, höchstens ein paar Mal je Seite ── */
    let blaseBis = 0, blasen = 0;
    const blaseZeigen = (text, ms = 3600) => { if (!text || offen || NEXO.reduced) return; blase.textContent = text; blase.classList.add('da'); blaseBis = performance.now() + ms; blasen++; };
    function blaseWeg() { blase.classList.remove('da'); blaseBis = 0; }
    const blaseSetzen = (x, y) => { const links = x < W / 2, bw = blase.offsetWidth, bh = blase.offsetHeight; blase.classList.toggle('links', links);
      const bx = cl(links ? x + S * 0.2 : x - S * 0.2 - bw, 6, W - bw - 6), by = Math.max(6, y - S * 0.36 - bh); bs.transform = `translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`; };

    /* „Weniger Bewegung“: ein Standbild an ihrem Platz; die Fragen lassen sich trotzdem öffnen. */
    if (NEXO.reduced) {
      const still = () => { masse(); hebR = heben(W - RAND() - S); const p = platz('eckeR'); male(); fs.transform = `translate3d(${(p.x - S / 2).toFixed(0)}px,${(p.y - S / 2).toFixed(0)}px,0)`; fs.opacity = imHaus() ? '0' : '1'; };
      still(); schmal.addEventListener('change', still); let warte = 0; const spaeter = () => { if (!warte) warte = setTimeout(() => { warte = 0; still(); }, 300); };
      addEventListener('scroll', spaeter, { passive: true }); addEventListener('resize', spaeter, { passive: true }); return;
    }

    /* ── Der Lauf: Sie ist frei auf der Seite unterwegs (hängt nicht am Scrollen). Alle paar Sekunden tut sie etwas: umsehen, den Platz wechseln, sich verstecken und woanders wiederkommen,
       auf einen Knopf der Seite zeigen. Kommt der Zeiger nah, huscht sie weg (zweimal), dann lässt sie sich fangen: Ein Klick öffnet die Fragen. Am Handy öffnet ein Tipp sofort.
       Sie drängt sich nie auf: Die Tafel öffnet nur der Besucher; in Formularen, bei offenem Menü oder Dialog und in der Fahrt des Hauses hält sie sich zurück; „ausruhen“ stellt alles ab. ── */
    let px = W + S, py = H - UNTEN() - S / 2, flug = null, t0 = 0, alt = 0, a = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let zustand = 'idle', seit = 0, frohBis = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [], zeigN = 0, versteckAm = 0, ankerBis = 0, weg = false, wiederAm = 0, gefragt = false, zurueck = false, yAlt = scrollY;
    try { gefragt = sessionStorage.getItem('nexo-gefragt') === '1'; } catch (e) { /* ohne Speicher */ }
    function fliege(nach, dauer = 1300, dann = null, ziel = null) { ort = nach; if (nach !== 'anker' && nach !== 'neben') anker = null; flug = { x0: px, y0: py, t0: performance.now(), dauer, dann, ziel, bogen: rand(-0.12, 0.12) }; }
    const imFormular = () => { const x = document.activeElement; return !!x && x !== knopf && !tafel.contains(x) && (x.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)); };
    let sperre = false, sperreAm = 0; // Menü oder Dialog der Seite offen: Sie blendet aus
    const sichtbarInSeite = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 96 && r.bottom < H - 70 && r.left > 0 && r.right < W && sichtbar(x); };
    const tun = (now) => { // die nächste kleine Handlung
      plan = now + rand(B.PLAN[0], B.PLAN[1]);
      if (ort !== 'eckeR' && ort !== 'eckeL' && ort !== 'randR') return;
      if (I && I.saetze && zeigN < B.ZEIGEN_MAX && now - t0 > 12000 && Math.random() < 0.45) {
        for (const z of I.saetze.zeigen || []) { const x = [...document.querySelectorAll(z.selektor)].find(sichtbarInSeite); if (x) { zeigN++; anker = x; ankerBis = now + 6200; fliege('anker', 1200, () => { frohBis = performance.now() + B.FROH; m.hopV = 3; blaseZeigen(z.satz, 4200); }); return; } }
      }
      const w = Math.random();
      if (w < 0.3) { const andere = plaetze().filter((x) => x !== ort); fliege(andere[Math.floor(Math.random() * andere.length)], rand(1300, 1900)); }
      else if (w < 0.45 && now - versteckAm > B.VERSTECK_ALLE) { versteckAm = now; weg = true; wiederAm = now + rand(2600, 5200); fliege(ort, 650, null, { x: px, y: H + S }); }
      else if (w < 0.7 && I && I.saetze && !gefragt && now - t0 > 20000) { gefragt = true; try { sessionStorage.setItem('nexo-gefragt', '1'); } catch (e) { /* ohne Speicher */ } blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    schmal.addEventListener('change', masse); addEventListener('resize', masse, { passive: true });
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now; if (scrollY !== yAlt) { yAlt = scrollY; aktivAm = now; rollAm = now; }
      if (now - sperreAm > 300) { sperreAm = now; sperre = root.classList.contains('menue-offen') || root.classList.contains('dialog-offen') || !!document.querySelector('dialog[open]'); hebR = heben(W - RAND() - S); hebL = heben(RAND()); engL = !schmal.matches && belegt('eckeL'); ankerOben = ort === 'anker' && rechtsBelegt(); }
      const ziel = imHaus() || heldDa || sperre ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; fs.opacity = '0'; blaseWeg(); if (offen) schliessen(); } t0 = now; da = false; flug = null; weg = false; ort = 'eckeR'; px = W + S; py = H - UNTEN() - S / 2; return; } // nicht dran: weg; kommt sie wieder, fliegt sie neu herein
      if (!da && !flug && now - t0 > B.HEREIN_AB) { fliege('eckeR', 1700, () => { da = true; frohBis = performance.now() + B.FROH; m.hopV = 3.2; plan = performance.now() + 7000; aktivAm = performance.now(); }); flug.bogen = -0.1; }
      let schauFlug = null;
      if (flug) { const f = flug, t = (now - f.t0) / f.dauer, e = sanft(t), p = f.ziel || platz(ort), dx = p.x - f.x0, dy = p.y - f.y0, b = Math.sin(Math.PI * cl(t, 0, 1)) * f.bogen;
        px = f.x0 + dx * e - dy * b; py = f.y0 + dy * e + dx * b; schauFlug = [cl(dx / 200), cl(dy / 200)];
        if (t >= 1) { flug = null; if (f.dann) f.dann(); } }
      else if (!weg) { const p = platz(ort), k = 1 - Math.exp(-dt / (ort === 'anker' ? 90 : 220)); px += (p.x - px) * k; py += (p.y - py) * k; }
      const still = !ruhe && !offen && da && !flug && !weg, nahZeit = now - zeigerAm < 250, dist = Math.hypot(mx - px, my - py);
      if (weg && !flug && now > wiederAm) { weg = false; const andere = plaetze().filter((x) => x !== ort && x !== 'randR'), nach = andere[0] || 'eckeR', p = (ort = nach, platz(nach)); px = p.x; py = H + S; fliege(nach, 900, () => { if (zurueck === false && I && I.saetze && blasen < 4) { zurueck = true; blaseZeigen(I.saetze.zurueck, 2600); } }); }
      if (ort === 'anker' && !flug && (now > ankerBis || !anker || !sichtbarInSeite(anker))) fliege('eckeR', 1300);
      if (ort === 'neben' && !flug && (now > ankerBis || !anker)) fliege('eckeR', 1400);
      if (still && impulsWartet && impulsN < B.IMPULS_MAX && now - impulsAm > B.IMPULS_ABSTAND && now - t0 > 6000 && !imFormular() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) {
        const x = impulsWartet, r = x.getBoundingClientRect(); impulsWartet = null;
        if (!gesagt.has(x) && r.bottom > 120 && r.top < H - 120) { gesagt.add(x); impulsN++; impulsAm = now; plan = now + rand(B.PLAN[0], B.PLAN[1]); const satz = x.nexoSatz;
          if (schmal.matches) { m.hopV = 2.2; } // am Handy läge die Blase über dem Text, den man gerade liest: nur ein kleiner Hüpfer
          else { anker = x.querySelector('h1, h2') || x; ankerBis = now + 7000; fliege('neben', 1200, () => { m.hopV = 2.2; blaseZeigen(satz, 4600); }); } }
      }
      if (still && imFormular() && ort !== 'eckeR') fliege('eckeR', 900);
      if (still && ort === 'eckeL' && engL && now - rollAm > 700) fliege('eckeR', 1100); // unter ihr liegt ein Knopf: Platz machen
      // Fangspiel (nur mit Maus): zweimal huscht sie weg, dann bleibt sie
      if (still && !schmal.matches && nahZeit && dist < S * B.FANG_NAH && now - fangAm > 700) {
        if (fang < B.FANG) { fang++; fangAm = now; const weit = plaetze().filter((x) => x !== ort).map((x) => [x, Math.hypot(platz(x).x - mx, platz(x).y - my)]).sort((u, v) => v[1] - u[1])[0][0];
          fliege(weit, 520); if (I && I.saetze) blaseZeigen((I.saetze.weg || [])[fang - 1], 2200); }
        else if (fang === B.FANG) { fang++; fangAm = now; frohBis = now + B.FROH; m.hopV = 2.6; if (I && I.saetze) blaseZeigen(I.saetze.gefangen, 3200); }
      }
      if (fang && now - fangAm > 45000) fang = 0;
      if (still && now > plan && !imFormular() && !(nahZeit && dist < S * 1.6)) tun(now);
      const soll = !da ? 'idle' : offen ? (now < sprichtBis ? 'speak' : 'listen') : now < frohBis ? 'happy' : ruhe || now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; }
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds; const mitZeiger = now - zeigerAm < 5000;
        if (!mitZeiger && now > blickBis) { blick = Math.random() < 0.4 ? [0, 0] : [rand(-0.8, 0.8) * (px > W / 2 ? 1 : -1) - (px > W / 2 ? 0.3 : -0.3), rand(-0.4, 0.3)]; blickBis = now + rand(1400, 3400); }
        const schau = schauFlug || ((ort === 'anker' || ort === 'neben') && anker ? [-0.9, 0.1] : mitZeiger ? [cl((mx - px) / 420), cl((my - py) / 420)] : blick);
        if (now >= lidAm) { lider = [now]; if (Math.random() < 0.3) lider.push(now + 260); lidAm = now + rand(2200, 5200); }
        let lid = 0; for (const s of lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(m, ds, zustand, 0, schau, lid, seit); male();
      }
      const tr = `translate3d(${(px - S / 2).toFixed(1)}px,${(py - S / 2).toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; fs.transform = tr; } if (op !== opAlt) { opAlt = op; fs.opacity = op; }
      if (blaseBis) { if (now > blaseBis || offen) blaseWeg(); else blaseSetzen(px, py); }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } }; // im verdeckten Tab läuft nichts
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
