/* ═══════════════ DER AGENT: ein Wesen des Hauses (eigene Quelle; der Bau setzt sie an der Marke AGENT-WESEN in haus.js ein) ═══════════════
   Ein kleines, schwebendes Wesen mit Gesicht (Regeln in haus/STIL.md › 13 „Der Agent“): runder heller Körper mit Akzenten in Violett, zwei kurze Arme mit Händen,
   ein dunkles, gerundetes Bildschirm-Gesicht mit leuchtenden Augen und Mund, eine kleine Antenne mit Leuchtpunkt, darunter ein weicher Schein. Rund 0,6 m groß, keine Beine.
   Flächig gezeichnet wie die Menschen: je Form Eigenfarbe (m), Schattenseite (d), Lichtkante (l), tief (t). Die Datei kennt nichts vom Haus (keine Kamera, keinen Raum): Sie lässt sich überall einsetzen.

   AGENT.malen(g, x, y, k, o)   zeichnet den Agenten auf den Kontext g: x, y = Bildpunkt seiner Mitte (zwischen Kopf und Rumpf), k = Pixel je Meter.
   AGENT.setzen(g, id, x, y, k, o)  dasselbe über eine eigene kleine Fläche je Agent (id): neu gezeichnet wird nur, wenn sich die Kennzahl der Haltung ändert, sonst wird das fertige Bild eingesetzt
                                 (so kostet ein ruhender Agent je Bild EIN eingesetztes Bild). Gibt das Rechteck [x0, y0, x1, y1] zurück, in dem er liegt. AGENT.frei(id) gibt die Fläche zurück.
   AGENT.pose(zustand, t, o)    die Haltung zu einem Zustand und einer Zeit t (ms): schwebt | fliegt | winkt | arbeitet. o.w = wie weit der Zustand erreicht ist (0 … 1, der Aufrufer führt ihn weich),
                                 o.seite = −1 | 1 (wohin er fliegt bzw. mit welcher Hand er arbeitet), o.nr = Nummer des Agenten (versetzt Lidschlag und Schweben). Ohne Zeit (t = 0): steht still.
   Angaben o beim Zeichnen: ton = 0 | 1 | 2 (AGENT.TON) oder eigene Farben · zeichen = 'lupe' | 'haken' | 'beitrag' | null (kleines Zeichen auf der Brust) · licht = −1 | 1 (von links bzw. rechts) ·
     a = Deckkraft · hell = 0 … 1 (wie hell der Körper liegt: 1 Tag, rund 0,45 Nacht; Gesicht und Leuchtpunkt leuchten selbst) · dazu die Haltung:
     hub (m, schwebt höher) · neig (Bogenmaß, nach vorn geneigt) · al, ar (Arme in Grad: 0 hängt, 90 waagerecht, 150 erhoben) · blinz 0 … 1 · laecheln 0 … 1 · schau = [x, y] −1 … 1 (die Augen wandern) · dreh −1 … 1 (Gesicht zur Seite). */
const AGENT = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const sanft = (t) => { t = cl(t); return t * t * t * (t * (t * 6 - 15) + 10); };                 // weiche Kurve fünften Grads: Tempo null am Anfang und am Ende
  const bogen = (t, hin = 0.3, zurueck = 0.3) => (t <= 0 || t >= 1 ? 0 : t < hin ? sanft(t / hin) : t > 1 - zurueck ? sanft((1 - t) / zurueck) : 1); // hin, halten, zurück
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgb = (c, f = 1) => `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})`;
  const zu = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  /* Körper: vier Tonwerte (hell, Eigenfarbe, Schattenseite, tief). Akzent je Agent: drei Violett-Töne. LEUCHT = der Leuchtton der Kugel des Hauses (Augen, Mund, Antenne, Schein): für alle gleich. */
  const KOERPER = { l: hex('#FFFFFF'), m: hex('#ECE8F6'), d: hex('#C6BEDD'), t: hex('#8A82A6') }, GLAS = hex('#17132B'), NACHT = [50, 44, 88], LEUCHT = '205,192,255', LEUCHT_HELL = '236,230,255';
  const TON = [hex('#6F7CF3'), hex('#9A6BF5'), hex('#C46AE6')];                                         // blauviolett · violett · rotviolett
  const RAHMEN = [0.92, 0.98], MITTE = [0.46, 0.5];                                                     // Breite und Höhe der eigenen Fläche in Metern, darin die Mitte des Agenten
  const hash = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

  function pose(zustand, t, o = {}) {
    const w = o.w ?? 1, nr = o.nr ?? 0, s = o.seite ?? 1, P = { hub: 0, neig: 0, al: 16, ar: 16, blinz: 0, laecheln: o.laecheln ?? 0, schau: o.schau || [0, 0], dreh: o.dreh ?? 0 };
    if (!t) { if (zustand === 'arbeitet') { P[s > 0 ? 'ar' : 'al'] = 104; P.dreh = 0.5 * s; } return P; }  // ohne Zeit: steht still (weniger Bewegung, Sparstufe, Standbild)
    P.hub = 0.012 * Math.sin((t / 4200 + nr * 0.31) * TAU);                                             // schweben: leichtes Auf und Ab, sehr langsam
    { const per = 3400 + hash(nr + 3) * 2400, u = ((t + nr * 900) % per) / 150; P.blinz = u < 1 ? bogen(u, 0.4, 0.4) : 0; } // Lidschlag alle 3,4 bis 5,8 s, 150 ms
    if (zustand === 'fliegt') { P.neig = 0.3 * s * w; P.al = mix(16, s > 0 ? 34 : 6, w); P.ar = mix(16, s > 0 ? 6 : 34, w); P.dreh = 0.6 * s * w; }       // nach vorn geneigt, die Arme angelegt
    else if (zustand === 'winkt') { const a = mix(16, 148 + 20 * Math.sin((t / 620) * TAU), w); if (s > 0) P.ar = a; else P.al = a; P.laecheln = Math.max(P.laecheln, w); }
    else if (zustand === 'arbeitet') { const a = mix(16, 104 + 7 * Math.sin(Math.min(1, w) * Math.PI * 2), w); if (s > 0) P.ar = a; else P.al = a; P.dreh = 0.5 * s * w; }
    return P;
  }
  /* Kennzahl der Haltung: Ändert sie sich nicht, muss das Bild nicht neu gezeichnet werden. */
  const sig = (p, o) => [Math.round((p.neig || 0) * 30), Math.round((p.al ?? 16) / 2), Math.round((p.ar ?? 16) / 2), Math.round((p.blinz || 0) * 3), Math.round((p.laecheln || 0) * 4), Math.round(((p.schau || [0, 0])[0]) * 4), Math.round(((p.schau || [0, 0])[1]) * 3), Math.round((p.dreh || 0) * 5), o.zeichen || '', o.licht ?? 1, Math.round((o.hell ?? 1) * 10)].join(',');

  function malen(g, x, y, k, o = {}) {
    const A = Array.isArray(o.ton) ? o.ton : TON[o.ton ?? 1], L = o.licht ?? 1, hell = o.hell ?? 1, dreh = cl(o.dreh ?? 0, -1, 1), sch = o.schau || [0, 0], bl = cl(o.blinz ?? 0), la = cl(o.laecheln ?? 0);
    const nacht = (c, wie = 1) => rgb(zu(c, NACHT, (1 - hell) * wie)); // am Abend und in der Nacht sinkt der Körper in ein dunkles Violett (nie in Grau); Gesicht, Leuchtpunkt und Schein leuchten selbst
    const K = { l: nacht(KOERPER.l), m: nacht(KOERPER.m), d: nacht(KOERPER.d), t: nacht(KOERPER.t), arm: nacht(zu(KOERPER.m, KOERPER.d, 0.55)), armd: nacht(zu(KOERPER.d, KOERPER.t, 0.35)) }, AK = { l: nacht(zu(A, [255, 255, 255], 0.35), 0.45), m: nacht(A, 0.45), d: nacht(zu(A, [20, 12, 60], 0.3), 0.45) };
    const kreis = (cx, cy, r, f) => { g.fillStyle = f; g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fill(); };
    const rund = (cx, cy, w, h, r, f) => { g.fillStyle = f; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, r); g.fill(); };
    g.save(); g.translate(x, y - (o.hub || 0) * k); g.scale(k, k); g.globalAlpha *= o.a ?? 1; g.lineCap = 'round'; g.lineJoin = 'round';
    // der Schein darunter: Er schwebt (bleibt waagerecht, auch wenn der Agent sich neigt)
    { const s = g.createRadialGradient(0, 0.31 / 0.3, 0.01, 0, 0.31 / 0.3, 0.21); s.addColorStop(0, `rgba(${LEUCHT},${mix(0.75, 0.4, hell)})`); s.addColorStop(1, `rgba(${LEUCHT},0)`); g.save(); g.scale(1, 0.3); g.fillStyle = s; g.beginPath(); g.arc(0, 0.31 / 0.3, 0.21, 0, TAU); g.fill(); g.restore(); }
    g.rotate(o.neig || 0);
    // Arm: kurzes, rundes Glied von der Schulter, als Ärmel in der Akzentfarbe, die Hand eine helle Kugel. Winkel: 0 hängt, 90 waagerecht nach außen, 150 erhoben.
    // Ein hängender Arm liegt hinter dem Rumpf, ein gehobener (ab 55 Grad) vor Rumpf und Kopf.
    const arm = (s, grad) => { const w = (grad * Math.PI) / 180, sx = s * 0.112, sy = 0.04, ex = sx + s * Math.sin(w) * 0.135, ey = sy + Math.cos(w) * 0.135;
      g.strokeStyle = s * L < 0 ? AK.d : AK.m; g.lineWidth = 0.06; g.beginPath(); g.moveTo(sx, sy); g.lineTo(ex, ey); g.stroke();
      const hx = sx + s * Math.sin(w) * 0.168, hy = sy + Math.cos(w) * 0.168; kreis(hx, hy, 0.038, K.d); kreis(hx + L * 0.007, hy - 0.007, 0.029, s * L < 0 ? K.m : K.l); };
    const al = o.al ?? 16, ar = o.ar ?? 16; if (al < 55) arm(-1, al); if (ar < 55) arm(1, ar);
    // Rumpf: eine runde Glocke, unten schmaler. Schattenseite als Sichel, Lichtkante zur Lichtquelle
    g.fillStyle = K.m; g.beginPath(); g.moveTo(-0.118, 0.01); g.bezierCurveTo(-0.15, 0.13, -0.1, 0.245, 0, 0.245); g.bezierCurveTo(0.1, 0.245, 0.15, 0.13, 0.118, 0.01); g.closePath(); g.fill();
    g.save(); g.clip(); kreis(-L * 0.19, 0.12, 0.13, K.d); g.restore();
    g.strokeStyle = K.l; g.lineWidth = 0.008; g.beginPath(); g.moveTo(L * 0.119, 0.03); g.bezierCurveTo(L * 0.142, 0.11, L * 0.118, 0.185, L * 0.075, 0.22); g.stroke();
    // das Zeichen seiner Arbeit auf der Brust: ein rundes Feld in der Akzentfarbe, darin das Zeichen in Weiß
    { const zx = dreh * 0.02, zy = 0.125; rund(zx, zy, 0.092, 0.086, 0.03, AK.m); g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 0.011; g.beginPath();
      if (o.zeichen === 'lupe') { g.arc(zx - 0.008, zy - 0.008, 0.017, 0, TAU); g.moveTo(zx + 0.006, zy + 0.006); g.lineTo(zx + 0.024, zy + 0.024); g.stroke(); }
      else if (o.zeichen === 'haken') { g.moveTo(zx - 0.024, zy + 0.002); g.lineTo(zx - 0.007, zy + 0.019); g.lineTo(zx + 0.025, zy - 0.018); g.stroke(); }
      else if (o.zeichen === 'beitrag') { g.moveTo(zx - 0.014, zy - 0.02); g.lineTo(zx + 0.02, zy); g.lineTo(zx - 0.014, zy + 0.02); g.closePath(); g.fill(); }
      else kreis(zx, zy, 0.014, '#fff'); }
    // der Kragen: ein Band in der Akzentfarbe zwischen Kopf und Rumpf
    g.fillStyle = AK.d; g.beginPath(); g.ellipse(0, 0.012, 0.105, 0.03, 0, 0, TAU); g.fill(); g.fillStyle = AK.m; g.beginPath(); g.ellipse(0, 0.004, 0.105, 0.026, 0, 0, TAU); g.fill();
    // die Antenne mit dem Leuchtpunkt
    g.strokeStyle = K.t; g.lineWidth = 0.012; g.beginPath(); g.moveTo(0.05, -0.3); g.lineTo(0.074, -0.372); g.stroke(); kreis(0.078, -0.386, 0.036, `rgba(${LEUCHT},.3)`); kreis(0.078, -0.386, 0.021, `rgb(${LEUCHT_HELL})`);
    // die Ohren: zwei Kappen in der Akzentfarbe an den Seiten des Kopfs
    rund(-0.176, -0.165, 0.042, 0.084, 0.02, L < 0 ? AK.m : AK.d); rund(0.176, -0.165, 0.042, 0.084, 0.02, L > 0 ? AK.m : AK.d);
    // der Kopf: breit und sehr rund. Schattenseite als Sichel, Lichtkante oben zur Lichtquelle
    g.fillStyle = K.m; g.beginPath(); g.roundRect(-0.168, -0.305, 0.336, 0.275, 0.115); g.fill();
    g.save(); g.clip(); kreis(-L * 0.3, -0.13, 0.2, K.d); g.restore();
    g.strokeStyle = K.l; g.lineWidth = 0.009; g.beginPath(); g.arc(L * (0.168 - 0.115), -0.305 + 0.115, 0.111, L > 0 ? -Math.PI * 0.42 : -Math.PI * 0.98, L > 0 ? -Math.PI * 0.02 : -Math.PI * 0.58); g.stroke();
    // das Gesicht: ein dunkles, gerundetes Glas; darin Augen und Mund als Licht
    const gx = dreh * 0.022, gy = -0.168; rund(gx, gy, 0.262, 0.168, 0.07, rgb(GLAS));
    g.strokeStyle = `rgba(255,255,255,.14)`; g.lineWidth = 0.007; g.beginPath(); g.moveTo(gx - 0.088, gy - 0.062); g.lineTo(gx - 0.02, gy - 0.062); g.stroke();
    const ax = gx + dreh * 0.012 + cl(sch[0], -1, 1) * 0.014, ay = gy - 0.012 + cl(sch[1], -1, 1) * 0.009, au = 0.058, offen = 1 - bl;
    g.fillStyle = `rgb(${LEUCHT_HELL})`; g.strokeStyle = `rgb(${LEUCHT_HELL})`;
    for (const s of [-1, 1]) { const ex = ax + s * au;
      if (la > 0.5) { g.lineWidth = 0.013; g.beginPath(); g.arc(ex, ay + 0.012, 0.021, Math.PI * 1.12, Math.PI * 1.88); g.stroke(); }                 // lächelt: Die Punkte werden zu Bögen
      else if (offen < 0.25) { g.lineWidth = 0.011; g.beginPath(); g.moveTo(ex - 0.017, ay); g.lineTo(ex + 0.017, ay); g.stroke(); }                  // Lidschlag: ein Strich
      else { g.beginPath(); g.ellipse(ex, ay, 0.0185, 0.0185 * (0.35 + 0.65 * offen) * (1 + 0.12 * (1 - la)), 0, 0, TAU); g.fill(); } }
    g.lineWidth = 0.0105; g.beginPath(); { const mw = mix(0.02, 0.034, la), my = gy + 0.036; g.moveTo(ax - mw, my); g.quadraticCurveTo(ax, my + mix(0.014, 0.03, la), ax + mw, my); } g.stroke();
    if (al >= 55) arm(-1, al); if (ar >= 55) arm(1, ar);
    g.restore();
  }

  /* Eigene kleine Fläche je Agent (wie bei den Menschen in Bewegung): Das Bild entsteht nur neu, wenn sich die Haltung ändert. Höchstens K_MAX Pixel je Meter. */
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
