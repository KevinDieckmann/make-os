// MAKE Innovation · Arbeitsbühne der KI-Agenten-Seite (28.11.): eine Aufgabe wandert von Station zu Station, bis ein Mensch freigibt.
// Die Texte stehen im Markup (drei Beispiele als Listen). Dieses Skript schaltet nur Zustände um, bewegt die kleine Aufgaben-Karte
// und sagt den Figuren (canvas data-zustand, gezeichnet von js/begleiter.js), ob sie denken oder sich freuen. Liest nichts, speichert nichts, sendet nichts.
// Läuft nur, solange die Bühne im Bild und der Tab sichtbar ist. Bei „weniger Bewegung“: keine Wanderung, das gewählte Beispiel steht als fertige Reihe da.
(() => {
  const wurzel = document.querySelector('[data-buehne]');
  if (!wurzel) return;
  const ruhig = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reihen = [...wurzel.querySelectorAll('[data-reihe]')];
  const knoepfe = [...wurzel.querySelectorAll('[data-bsp]')];
  const flaeche = wurzel.querySelector('[data-flaeche]');
  const karte = wurzel.querySelector('[data-karte]');
  if (!reihen.length || !flaeche || !karte) return;

  const ARBEIT = 2000;   // eine Station arbeitet rund zwei Sekunden
  const ANKUNFT = 800;   // so lange fährt die Karte
  const FROH = 650;      // Freude beim Abgeben
  const WARTEN = 4000;   // an „Du“ wartet die Bühne, dann geht es von selbst weiter
  const PAUSE = 4200;    // nach dem Ergebnis kurze Pause

  let bsp = 0;
  let schritt = 0;
  let timer = 0;
  let imBild = false;
  let aktiv = false;     // läuft die Bühne gerade?

  const stationen = () => [...reihen[bsp].querySelectorAll('[data-station]')];
  const figur = (st) => st.querySelector('canvas[data-nexo]');
  const geben = () => reihen[bsp].querySelector('[data-geben]');
  const planen = (ms, fn) => { clearTimeout(timer); timer = setTimeout(fn, ms); };

  const platz = (st) => {
    const a = flaeche.getBoundingClientRect();
    const b = st.querySelector('.bu-platz').getBoundingClientRect();
    return [b.left - a.left + b.width / 2, b.top - a.top + b.height / 2];
  };
  const kartenZiel = (st, sofort) => {
    const [x, y] = platz(st);
    if (sofort) karte.classList.add('ohne');
    karte.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    if (sofort) { void karte.offsetWidth; karte.classList.remove('ohne'); }
  };
  const zustand = (st, wert) => { const f = figur(st); if (!f) return; if (wert) f.dataset.zustand = wert; else delete f.dataset.zustand; };

  const aufraeumen = () => {
    for (const r of reihen) {
      r.style.removeProperty('--p');
      for (const st of r.querySelectorAll('[data-station]')) { st.classList.remove('aktiv', 'fertig'); zustand(st, ''); }
      const g = r.querySelector('[data-geben]'); if (g) { g.disabled = true; g.classList.remove('wartet'); }
    }
    karte.classList.remove('da');
  };

  const weiter = (s) => {
    const alle = stationen();
    schritt = s;
    const st = alle[s];
    const ende = st.hasAttribute('data-ende');
    const du = st.hasAttribute('data-du');
    // Fortschritt der Spur: bis zur aktuellen Station (das Ergebnis hängt nicht mehr an der Spur)
    reihen[bsp].style.setProperty('--p', String(Math.min(1, s / Math.max(1, alle.length - 2))));
    alle.forEach((x, i) => { x.classList.toggle('aktiv', i === s); x.classList.toggle('fertig', i < s); if (i !== s) zustand(x, ''); });
    karte.classList.add('da');
    kartenZiel(st);
    if (ende) {
      zustand(st, '');
      setTimeout(() => { if (schritt === s) { st.classList.add('fertig'); karte.classList.remove('da'); } }, ANKUNFT);
      planen(PAUSE, naechstes);
      return;
    }
    if (du) {
      const g = geben();
      planen(ANKUNFT, () => {
        if (g) { g.disabled = false; g.classList.add('wartet'); }
        planen(WARTEN, freigeben);
      });
      return;
    }
    planen(ANKUNFT - 150, () => {
      zustand(st, 'think');
      planen(ARBEIT, () => {
        zustand(st, 'happy'); st.classList.add('fertig');
        planen(FROH, () => weiter(s + 1));
      });
    });
  };

  function freigeben() {
    const g = geben();
    if (g) { g.disabled = true; g.classList.remove('wartet'); }
    const du = stationen()[schritt];
    if (du) du.classList.add('fertig');
    weiter(schritt + 1);
  }

  function naechstes() {
    // Stehen die Stationen untereinander (Handy), sind die Beispiele verschieden hoch: Dort läuft dasselbe Beispiel erneut, damit der Inhalt darunter nicht springt. Gewechselt wird über die drei Knöpfe.
    wahl(wurzel.clientWidth <= 600 ? bsp : (bsp + 1) % reihen.length, true);
  }

  const start = () => {
    if (ruhig || !imBild || document.hidden) return;
    aktiv = true;
    wurzel.classList.add('lebt');
    const alle = stationen();
    kartenZiel(alle[Math.min(schritt, alle.length - 1)], true);
    weiter(schritt);
  };
  const halt = () => {
    aktiv = false;
    clearTimeout(timer);
    for (const st of stationen()) zustand(st, '');
    const g = geben(); if (g) g.classList.remove('wartet');
  };

  function wahl(i, auto) {
    clearTimeout(timer);
    bsp = i; schritt = 0;
    reihen.forEach((r, n) => { r.hidden = n !== i; });
    knoepfe.forEach((k, n) => k.setAttribute('aria-pressed', String(n === i)));
    aufraeumen();
    if (ruhig) {
      // fertige Reihe, keine Bewegung
      for (const st of stationen()) st.classList.add('fertig');
      return;
    }
    // die Figuren der neuen Reihe frisch zeichnen lassen (sie wurden im verborgenen Zustand angelegt)
    dispatchEvent(new Event('resize'));
    if (aktiv || auto) { aktiv = true; wurzel.classList.add('lebt'); setTimeout(() => { if (imBild && !document.hidden) { kartenZiel(stationen()[0], true); weiter(0); } else aktiv = false; }, auto ? 700 : 150); }
  }

  knoepfe.forEach((k, i) => k.addEventListener('click', () => { if (i !== bsp) wahl(i, false); else if (!ruhig && !aktiv) start(); }));
  reihen.forEach((r) => r.querySelector('[data-geben]')?.addEventListener('click', () => { if (aktiv && !r.hidden) { clearTimeout(timer); freigeben(); } }));

  if (ruhig) { wahl(0, false); return; }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((es) => {
      for (const x of es) imBild = x.isIntersecting;
      if (imBild) { if (!aktiv) start(); } else if (aktiv) halt();
    }, { threshold: 0.25 }).observe(wurzel);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (aktiv) halt(); } else if (imBild && !aktiv) start(); });
  let neu = 0;
  addEventListener('resize', () => { clearTimeout(neu); neu = setTimeout(() => { if (aktiv) kartenZiel(stationen()[schritt], true); }, 150); }, { passive: true });
})();
