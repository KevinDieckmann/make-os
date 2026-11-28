/* ═══════════════ DER AGENT IM HAUS: die Figur Nexo (eigene Quelle; der Bau setzt haus/nexo-figur.js und diese Datei an der Marke AGENT-WESEN in haus.js ein) ═══════════════
   Seit 28.11. ist der Agent des Hauses dieselbe Figur wie auf den Seiten: Nexo, eine leuchtende Glaskugel mit zwei Augen und Lichtring (Zeichnung: haus/nexo-figur.js, Regeln in haus/STIL.md › 13 „Der Agent“).
   Diese Datei übersetzt die Haltungen des Hauses (schwebt, fliegt, winkt, arbeitet) in die Zustände der Figur und hält je Agent eine kleine eigene Fläche. Sie kennt nichts vom Haus (keine Kamera, keinen Raum).

   AGENT.malen(g, x, y, k, o)   zeichnet den Agenten auf den Kontext g: x, y = Bildpunkt seiner Mitte, k = Pixel je Meter (die Kugel ist rund 0,45 m groß).
   AGENT.setzen(g, id, x, y, k, o)  dasselbe über eine eigene kleine Fläche je Agent (id): neu gezeichnet wird nur, wenn sich die Kennzahl der Haltung ändert, sonst wird das fertige Bild eingesetzt.
                                 Gibt das Rechteck [x0, y0, x1, y1] zurück, in dem er liegt. AGENT.frei(id) gibt die Fläche zurück.
   AGENT.pose(zustand, t, o)    die Haltung zu einem Zustand und einer Zeit t (ms): schwebt | fliegt | winkt | arbeitet. o.w = wie weit der Zustand erreicht ist (0 … 1), o.seite = −1 | 1, o.nr = Nummer des Agenten.
   Angaben o beim Zeichnen: ton = 0 | 1 | 2 (Farbstich) · zeichen = 'lupe' | 'haken' | 'beitrag' | null (kleine Marke an der Kugel) · a = Deckkraft · hell = 0 … 1 · dazu die Haltung (hub, neig, al, ar, blinz, laecheln, schau, dreh). */
const AGENT = (() => {
  const TAU = Math.PI * 2, cl = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t;
  const sanft = (t) => { t = cl(t); return t * t * t * (t * (t * 6 - 15) + 10); };                 // weiche Kurve fünften Grads: Tempo null am Anfang und am Ende
  const bogen = (t, hin = 0.3, zurueck = 0.3) => (t <= 0 || t >= 1 ? 0 : t < hin ? sanft(t / hin) : t > 1 - zurueck ? sanft((1 - t) / zurueck) : 1); // hin, halten, zurück
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const rgb = (c, f = 1) => `rgb(${Math.round(c[0] * f)},${Math.round(c[1] * f)},${Math.round(c[2] * f)})`;
  const zu = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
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

  /* Die Figur ist Nexo (haus/nexo-figur.js, steht im Haus-Skript direkt davor): eine leuchtende Glaskugel mit zwei Augen und Lichtring. Aus der Haltung wird ihr Zustand:
     Blick und Lidschlag wie gehabt · lächelt oder winkt (Arm über 120 Grad) = frohe Augen · arbeitet (Arm gehoben) = offener, heller Lichtring · fliegt (geneigt) = der Blick geht voraus.
     Das Zeichen der Arbeit sitzt als kleine dunkle Marke unten rechts an der Kugel. Am Abend wird sie nur wenig dunkler: Sie leuchtet selbst. */
  function malen(g, x, y, k, o = {}) {
    const S = 0.72 * k, m = NEXO.fresh(), sch = o.schau || [0, 0], al = o.al ?? 16, ar = o.ar ?? 16, arm = Math.max(al, ar), neig = o.neig || 0, hell = o.hell ?? 1;
    m.lx = cl((sch[0] || 0) + (o.dreh || 0) * 0.6 + neig * 1.6, -1, 1); m.ly = cl(sch[1] || 0, -1, 1); m.blink = cl(o.blinz ?? 0);
    m.hap = (o.laecheln ?? 0) > 0.5 || arm > 120 ? 1 : 0; m.dim = (1 - hell) * 0.3;
    if (arm >= 55 && arm <= 120) { m.halo = 0.9; m.arc = 0.62; } else m.halo = m.hap ? 1 : 0.4;
    m.spin = 0.9 + (typeof o.ton === 'number' ? o.ton : 1) * 1.7;
    g.save(); g.globalAlpha *= o.a ?? 1; g.translate(x - S / 2, y - S / 2 - (o.hub || 0) * k);
    NEXO.draw(g, S, S, m, { behalten: true, ohneSchatten: true, cols: Array.isArray(o.ton) ? null : NEXO.TOENE[o.ton ?? 1], kern: Array.isArray(o.ton) ? null : NEXO.KERNE[o.ton ?? 1] });
    if (o.zeichen) NEXO.marke(g, S, o.zeichen);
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
