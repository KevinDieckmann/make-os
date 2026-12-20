(() => {
  const haus = document.querySelector('[data-weg]');
  const quelle = haus && haus.closest('[data-weg-texte]');
  if (!haus || !quelle) return;
  let texte;
  try { texte = JSON.parse(quelle.dataset.wegTexte); } catch (_) { return; }
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const alle = (s) => [...haus.querySelectorAll(s)];
  const stoecke = alle('.wg-stock'), fenster = alle('.wg-screen'), stufen = alle('.wg-stufe i');
  const titel = haus.querySelector('.wg-m-titel'), satz = haus.querySelector('.wg-hs-satz');
  const schritte = texte.schritte;
  let schritt = 0, uhr = null, laeuft = false, pause = 3800;

  const sage = ({ fett, satz: text }) => {
    const b = document.createElement('b');
    b.textContent = fett;
    satz.replaceChildren(b, document.createTextNode(` ${text}`));
  };
  function zeige(i) {
    const st = schritte[i].stock;
    haus.classList.remove('wg-alles');
    haus.style.setProperty('--stock', st);
    for (const s of stoecke) { const k = Number(s.dataset.i); s.classList.toggle('wg-hell', k <= st); s.classList.toggle('wg-aktiv', k === st); }
    for (const s of fenster) {
      if (Number(s.dataset.i) === i) { s.classList.remove('wg-an'); void s.offsetWidth; s.classList.add('wg-an'); } else s.classList.remove('wg-an');
    }
    titel.textContent = schritte[i].titel;
    sage(schritte[i]);
    const f = [Math.min(1, (st + 1) / 2), Math.max(0, Math.min(1, (st - 1) / 2)), st >= 4 ? 1 : 0];
    stufen.forEach((el, k) => el.style.setProperty('--f', f[k]));
  }
  function allesAn() {
    haus.classList.add('wg-alles');
    for (const s of stoecke) { s.classList.add('wg-hell'); s.classList.remove('wg-aktiv'); }
    for (const el of stufen) el.style.setProperty('--f', 1);
    sage(texte.schluss);
  }
  function tick() {
    if (haus.classList.contains('wg-alles')) { schritt = 0; zeige(0); return 3800; }
    if (schritt < schritte.length - 1) { schritt++; zeige(schritt); return schritt === 3 ? 4400 : 3800; }
    allesAn(); return 3400;
  }
  function weiter() { uhr = setTimeout(() => { if (!laeuft) return; pause = tick(); weiter(); }, pause); }
  function start() { if (laeuft) return; laeuft = true; weiter(); }
  function stopp() { laeuft = false; clearTimeout(uhr); }

  zeige(0);
  if (ruhig) { zeige(3); allesAn(); return; }
  if ('IntersectionObserver' in window) new IntersectionObserver((e) => { if (e[0].isIntersecting) start(); else stopp(); }, { threshold: 0.25 }).observe(haus);
  else start();
})();
