/* Blatt „Der Agent“: zeichnet das Wesen aus haus/agent.js in allen Zuständen, ohne Haus (Prüfmittel wie das Figurenblatt; wird nicht ausgeliefert).
   Ansehen: node werkzeug/csp-server.mjs 3391, dann /werkzeug/haus-agentenblatt.html; aufnehmen: node werkzeug/haus-standbilder.mjs <ziel> <profil> "agentenblatt|werkzeug/haus-agentenblatt.html@|1600|1000"
   Unten rechts steht, was ein Bild kostet (Skriptzeit je Zeichnung, gemessen in diesem Browser). */
(() => {
  const c = document.getElementById('blatt'), g = c.getContext('2d'), B = c.width, H = c.height, TEIL = H * 0.62;
  g.fillStyle = '#d6d1e2'; g.fillRect(0, 0, B, TEIL); g.fillStyle = '#c8c2d8'; g.fillRect(0, TEIL - 26, B, 26); g.fillStyle = '#12101c'; g.fillRect(0, TEIL, B, H - TEIL);
  const text = (t, x, y, hell, gr = 15) => { g.fillStyle = hell ? 'rgba(236,230,255,.82)' : 'rgba(38,36,51,.78)'; g.font = `600 ${gr}px system-ui, sans-serif`; g.textAlign = 'center'; g.fillText(t, x, y); };
  const Z = ['lupe', 'haken', 'beitrag'], N = ['Research-Agent', 'Follow-up-Agent', 'Social-Media-Agent'];
  const einer = (x, y, k, name, o, hell) => { AGENT.malen(g, x, y, k, o); text(name, x, y + 0.42 * k + 16, hell, 13); };
  // Reihe 1 (Tag): die drei Agenten in Ruhe, dann Gesicht: Lidschlag, Lächeln, Blick
  const K = 300, y1 = 190;
  for (let i = 0; i < 3; i++) einer(130 + i * 250, y1, K, N[i], { ton: i, zeichen: Z[i], ...AGENT.pose('schwebt', 0) });
  einer(880, y1, K, 'blinzelt', { ton: 1, zeichen: 'haken', blinz: 1 }); einer(1130, y1, K, 'lächelt', { ton: 1, zeichen: 'haken', laecheln: 1 });
  einer(1380, y1, K, 'schaut zum Zeiger', { ton: 1, zeichen: 'haken', schau: [1, -0.8], dreh: 0.5 });
  // Reihe 2 (Tag): fliegt, winkt (drei Augenblicke), arbeitet
  const k2 = 250, y2 = 470;
  einer(120, y2, k2, 'fliegt nach rechts', { ton: 0, zeichen: 'lupe', ...AGENT.pose('fliegt', 1, { seite: 1, w: 1 }), hub: 0 });
  einer(350, y2, k2, 'fliegt nach links', { ton: 0, zeichen: 'lupe', ...AGENT.pose('fliegt', 1, { seite: -1, w: 1 }), hub: 0 });
  [0, 155, 465].forEach((t, i) => einer(590 + i * 215, y2, k2, i === 1 ? 'winkt' : '', { ton: 1, zeichen: 'haken', ...AGENT.pose('winkt', 1000 + t, { seite: 1, w: 1 }), hub: 0, blinz: 0 }));
  einer(1250, y2, k2, 'arbeitet (rechte Hand)', { ton: 2, zeichen: 'beitrag', ...AGENT.pose('arbeitet', 0, { seite: 1 }) });
  einer(1470, y2, k2, 'arbeitet (linke Hand)', { ton: 2, zeichen: 'beitrag', licht: -1, ...AGENT.pose('arbeitet', 0, { seite: -1 }) });
  // Reihe 3 (Abend und Nacht): dunkler Körper, das Gesicht leuchtet selbst; rechts die Größen im Bild (Pixel je Meter) neben einem Maß von 1,75 m
  const y3 = 800;
  einer(130, y3, 250, 'Abend (hell 0,6)', { ton: 1, zeichen: 'haken', hell: 0.6 }, true); einer(370, y3, 250, 'Nacht (hell 0,42)', { ton: 2, zeichen: 'beitrag', hell: 0.42, laecheln: 1 }, true);
  einer(610, y3, 250, 'Nacht, fliegt', { ton: 0, zeichen: 'lupe', hell: 0.42, ...AGENT.pose('fliegt', 1, { seite: 1, w: 1 }), hub: 0 }, true);
  let x = 900; const fuss = H - 64; for (const k of [150, 110, 64, 36]) { g.fillStyle = 'rgba(236,230,255,.3)'; g.fillRect(x - 0.42 * k - 8, fuss - 1.75 * k, 3, 1.75 * k); AGENT.malen(g, x, fuss - 1.3 * k, k, { ton: 1, zeichen: 'haken', hell: 0.6 }); text(`${k} px je m`, x, fuss + 20, true, 12); x += 0.92 * k + 80; } text('daneben: 1,75 m', 1330, fuss - 120, true, 12);
  // Kosten je Bild: voll gezeichnet (AGENT.malen) und über die eigene Fläche (AGENT.setzen: nur einsetzen, solange die Haltung gleich bleibt)
  const probe = document.createElement('canvas'); probe.width = 400; probe.height = 400; const pg = probe.getContext('2d'), n = 400;
  let t0 = performance.now(); for (let i = 0; i < n; i++) AGENT.malen(pg, 200, 200, 110, { ton: i % 3, zeichen: Z[i % 3], ...AGENT.pose('winkt', i * 16, { w: 1 }) }); pg.getImageData(0, 0, 1, 1); const voll = (performance.now() - t0) / n;
  t0 = performance.now(); for (let i = 0; i < n; i++) AGENT.setzen(pg, 'probe', 200, 200, 110, { ton: 1, zeichen: 'haken' }); pg.getImageData(0, 0, 1, 1); const ein = (performance.now() - t0) / n;
  const satz = `Kosten je Bild (Skriptzeit hier): neu zeichnen ${voll.toFixed(3)} ms · einsetzen ${ein.toFixed(3)} ms · eigene Fläche bei 110 px je m: ${AGENT.megapixel().toFixed(3)} Megapixel`;
  g.textAlign = 'right'; g.fillStyle = 'rgba(236,230,255,.7)'; g.font = '500 13px system-ui, sans-serif'; g.fillText(satz, B - 20, H - 16); document.title = satz; console.log(satz);
})();
