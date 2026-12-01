(function () {
  var doc = document.documentElement;
  doc.classList.remove('keine-js');
  var leise = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var kopf = document.querySelector('.kopf');
  function rollen() { if (kopf) kopf.classList.toggle('gerollt', window.scrollY > 8); }
  window.addEventListener('scroll', rollen, { passive: true }); rollen();
  var menueKnopf = document.querySelector('.menue-knopf');
  if (menueKnopf) menueKnopf.addEventListener('click', function () {
    var offen = document.body.classList.toggle('menue-offen');
    menueKnopf.setAttribute('aria-expanded', offen ? 'true' : 'false');
  });
  document.querySelectorAll('.nav .auf > button').forEach(function (b) {
    b.addEventListener('click', function () {
      var auf = b.parentElement; var offen = auf.classList.toggle('offen');
      b.setAttribute('aria-expanded', offen ? 'true' : 'false');
    });
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    document.body.classList.remove('menue-offen');
    document.querySelectorAll('.nav .auf.offen').forEach(function (a) { a.classList.remove('offen'); });
  });

  var teile = document.querySelectorAll('.erscheint');
  if ('IntersectionObserver' in window && !leise) {
    var io = new IntersectionObserver(function (eintraege) {
      eintraege.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('sichtbar'); io.unobserve(e.target); } });
    }, { rootMargin: '0px 0px -8% 0px' });
    teile.forEach(function (t) { io.observe(t); });
  } else teile.forEach(function (t) { t.classList.add('sichtbar'); });

  var buehne = document.querySelector('.buehne');
  var kapitel = document.querySelectorAll('.kapitel');
  if (buehne && kapitel.length && 'IntersectionObserver' in window) {
    var zahl = buehne.querySelector('.zahl'), jetzt = 100, lauf = 0;
    function zaehlen(ziel) {
      cancelAnimationFrame(lauf);
      if (leise) { jetzt = ziel; zahl.textContent = ziel; return; }
      var start = jetzt, t0 = performance.now();
      (function schritt(t) {
        var p = Math.min(1, (t - t0) / 1300), e = 1 - Math.pow(1 - p, 3);
        jetzt = Math.round(start + (ziel - start) * e); zahl.textContent = jetzt;
        if (p < 1) lauf = requestAnimationFrame(schritt);
      })(t0);
    }
    var schmal = window.matchMedia('(max-width: 959px)').matches;
    var ko = new IntersectionObserver(function (eintraege) {
      eintraege.forEach(function (e) {
        if (!e.isIntersecting) return;
        kapitel.forEach(function (k) { k.classList.toggle('aktiv', k === e.target); });
        buehne.setAttribute('data-kapitel', e.target.getAttribute('data-kapitel'));
        if (zahl) zaehlen(Number(e.target.getAttribute('data-pegel')) || 100);
      });
    }, { rootMargin: schmal ? '-62% 0px -30% 0px' : '-45% 0px -45% 0px' });
    kapitel.forEach(function (k) { ko.observe(k); });
  }

  document.querySelectorAll('.film').forEach(function (film) {
    var szenen = film.querySelectorAll('.szene');
    var dauer = Array.prototype.map.call(szenen, function (s) { return Number(s.getAttribute('data-dauer')) || 6; });
    var gesamt = dauer.reduce(function (a, b) { return a + b; }, 0);
    var lauf = film.querySelector('.lauf i');
    var zeit = film.querySelector('.zeit');
    var pause = film.querySelector('.pause');
    var liste = document.querySelectorAll('[data-film-kapitel]');
    var t = 0, letzte = 0, laeuft = false, rahmen = 0;
    function zeige(sek) {
      var summe = 0, nr = 0;
      for (var i = 0; i < dauer.length; i++) { if (sek < summe + dauer[i]) { nr = i; break; } summe += dauer[i]; nr = i; }
      szenen.forEach(function (s, i) { s.classList.toggle('an', i === nr); });
      film.setAttribute('data-szene', String(nr));
      liste.forEach(function (l) { l.classList.toggle('an', Number(l.getAttribute('data-film-kapitel')) === nr); });
      if (lauf) lauf.style.width = (Math.min(sek / gesamt, 1) * 100).toFixed(2) + '%';
      if (zeit) { var s = Math.floor(sek); zeit.textContent = '0:' + String(s).padStart(2, '0') + ' / 0:' + String(gesamt).padStart(2, '0'); }
    }
    function schritt(jetzt) {
      if (!laeuft) return;
      t += (jetzt - letzte) / 1000; letzte = jetzt;
      if (t >= gesamt) { t = gesamt - 0.01; zeige(t); halt(); return; }
      zeige(t); rahmen = requestAnimationFrame(schritt);
    }
    function los() { if (t >= gesamt - 0.05) t = 0; laeuft = true; film.classList.add('laeuft'); letzte = performance.now(); setSymbol(); rahmen = requestAnimationFrame(schritt); }
    function halt() { laeuft = false; cancelAnimationFrame(rahmen); setSymbol(); }
    function setSymbol() {
      if (!pause) return;
      pause.setAttribute('aria-label', laeuft ? 'Pause' : 'Abspielen');
      pause.innerHTML = laeuft ? '<svg viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.5" height="12"/><rect x="8.5" y="1" width="3.5" height="12"/></svg>' : '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z"/></svg>';
    }
    var start = film.querySelector('.start');
    if (start) start.addEventListener('click', los);
    if (pause) pause.addEventListener('click', function () { laeuft ? halt() : los(); });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (e) { if (!e[0].isIntersecting && laeuft) halt(); }, { threshold: .2 }).observe(film);
    }
    zeige(0);
  });

  var form = document.querySelector('form.formular:not(.check-kontakt)');
  if (form) form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!form.reportValidity()) return;
    var d = new FormData(form); if (d.get('webseite')) return;
    var r = form.querySelector('.rueckmeldung');
    var ziel = form.getAttribute('data-ziel'); var endpunkt = form.getAttribute('data-endpunkt');
    var text = 'Name: ' + d.get('name') + '\nTelefon: ' + (d.get('telefon') || '–') + '\nE-Mail: ' + d.get('email') + '\nAnliegen: ' + d.get('anliegen') + '\n\n' + d.get('nachricht');
    if (endpunkt) {
      var knopf = form.querySelector('button[type="submit"]'); knopf.disabled = true;
      fetch(endpunkt, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ quelle: 'Kontaktformular', seite: location.pathname, name: d.get('name'), email: d.get('email'), telefon: d.get('telefon') || '', zeitfenster: '', zusammenfassung: 'Anliegen: ' + d.get('anliegen'), nachricht: d.get('nachricht') }) })
        .then(function (x) { if (!x.ok) throw new Error(); form.reset(); if (r) r.textContent = 'Danke, Ihre Anfrage ist angekommen. Wir melden uns in der Regel binnen zwei Werktagen.'; })
        .catch(function () { knopf.disabled = false; if (r) r.textContent = 'Das hat nicht geklappt. Bitte rufen Sie uns an oder schreiben Sie an ' + ziel + '.'; });
      return;
    }
    window.location.href = 'mailto:' + ziel + '?subject=' + encodeURIComponent('Anfrage Erstgespräch – ' + d.get('anliegen')) + '&body=' + encodeURIComponent(text);
    if (r) r.textContent = 'Ihr E-Mail-Programm öffnet sich mit der vorbereiteten Nachricht.';
  });
})();

(function () {
  var leise = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];

  function ostern(j) { var a = j % 19, b = Math.floor(j / 100), c = j % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), mo = Math.floor((h + l - 7 * m + 114) / 31), t = ((h + l - 7 * m + 114) % 31) + 1; return new Date(j, mo - 1, t); }
  function feiertag(d) {
    var j = d.getFullYear(), s = (d.getMonth() + 1) + '-' + d.getDate();
    if (['1-1', '3-8', '5-1', '10-3', '12-25', '12-26'].indexOf(s) >= 0) return true;
    var o = ostern(j); var tage = Math.round((d - o) / 864e5);
    return [-2, 1, 39, 50].indexOf(tage) >= 0;
  }
  function werktag(d) { while (d.getDay() === 0 || d.getDay() === 6 || feiertag(d)) d.setDate(d.getDate() + 1); return d; }
  function termine(heute) {
    var liste = [];
    for (var n = 0; n < 14; n++) {
      var j = heute.getFullYear(), m = heute.getMonth() + n; var jj = j + Math.floor(m / 12), mm = m % 12;
      liste.push({ d: werktag(new Date(jj, mm, 10)), was: 'Umsatzsteuer-Voranmeldung und Lohnsteuer-Anmeldung' });
      if ([2, 5, 8, 11].indexOf(mm) >= 0) liste.push({ d: werktag(new Date(jj, mm, 10)), was: 'Vorauszahlung Einkommen- und Körperschaftsteuer' });
      if ([1, 4, 7, 10].indexOf(mm) >= 0) liste.push({ d: werktag(new Date(jj, mm, 15)), was: 'Vorauszahlung Gewerbesteuer' });
    }
    var h0 = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
    liste = liste.filter(function (t) { return t.d >= h0; }).sort(function (a, b) { return a.d - b.d; });
    var zus = [];
    liste.forEach(function (t) { var l = zus[zus.length - 1]; if (l && +l.d === +t.d) l.was += ' · ' + t.was.replace('Vorauszahlung ', 'VZ '); else zus.push({ d: t.d, was: t.was }); });
    return zus;
  }
  document.querySelectorAll('[data-fristen]').forEach(function (el) {
    var heute = new Date(); var t = termine(heute); if (!t.length) return;
    var h0 = new Date(heute.getFullYear(), heute.getMonth(), heute.getDate());
    var tage = Math.round((t[0].d - h0) / 864e5);
    var f = function (d) { return d.getDate() + '. ' + MONATE[d.getMonth()]; };
    el.querySelector('.tage').textContent = tage === 0 ? 'Heute' : tage;
    el.querySelector('.tage-wort').textContent = tage === 0 ? '' : (tage === 1 ? 'Tag bis zum ' + f(t[0].d) : 'Tage bis zum ' + f(t[0].d));
    el.querySelector('.was').textContent = t[0].was;
    el.querySelector('ul').innerHTML = t.slice(1, 4).map(function (x) { return '<li><span>' + x.was + '</span><b>' + f(x.d) + '</b></li>'; }).join('');
  });

  document.querySelectorAll('.bekenntnis').forEach(function (b) {
    var woerter = b.querySelectorAll('.w');
    function lauf() {
      var r = b.getBoundingClientRect(); var vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * 0.85 - r.top) / (r.height + vh * 0.35)));
      var n = Math.round(p * woerter.length);
      woerter.forEach(function (w, i) { w.classList.toggle('an', i < n); });
    }
    if (leise) { woerter.forEach(function (w) { w.classList.add('an'); }); return; }
    window.addEventListener('scroll', lauf, { passive: true }); lauf();
  });

  document.querySelectorAll('.zeilen').forEach(function (z) {
    var v = z.querySelector('.vorschau'); if (!v) return; var img = v.querySelector('img');
    var x = 0, y = 0, zx = 0, zy = 0, rahmen = 0;
    function folgen() { x += (zx - x) * .18; y += (zy - y) * .18; v.style.left = x + 'px'; v.style.top = y + 'px'; rahmen = requestAnimationFrame(folgen); }
    z.querySelectorAll('a[data-bild]').forEach(function (a) {
      a.addEventListener('mouseenter', function (e) { img.src = a.getAttribute('data-bild'); v.classList.add('an'); x = zx = e.clientX + 160; y = zy = e.clientY; cancelAnimationFrame(rahmen); folgen(); });
      a.addEventListener('mousemove', function (e) { zx = e.clientX + 160; zy = e.clientY; });
      a.addEventListener('mouseleave', function () { v.classList.remove('an'); cancelAnimationFrame(rahmen); });
    });
  });

  var para = document.querySelectorAll('.parallax');
  if (para.length && !leise) {
    var tick = function () { para.forEach(function (p) { var r = p.getBoundingClientRect(); var m = (r.top + r.height / 2 - window.innerHeight / 2) / window.innerHeight; p.style.setProperty('--verschub', (m * -40).toFixed(1) + 'px'); }); };
    window.addEventListener('scroll', function () { requestAnimationFrame(tick); }, { passive: true }); tick();
  }

  var balken = document.querySelector('.lese-balken'); var text = document.querySelector('.artikel-text');
  if (balken && text) {
    var links = document.querySelectorAll('.inhaltsverz a'); var koepfe = text.querySelectorAll('h2[id]');
    window.addEventListener('scroll', function () {
      var r = text.getBoundingClientRect(); var p = Math.min(1, Math.max(0, -r.top / (r.height - window.innerHeight)));
      balken.style.setProperty('--fortschritt', p.toFixed(3));
      var aktiv = null; koepfe.forEach(function (h) { if (h.getBoundingClientRect().top < 160) aktiv = h.id; });
      links.forEach(function (l) { l.classList.toggle('an', l.getAttribute('href') === '#' + aktiv); });
    }, { passive: true });
  }

  document.querySelectorAll('.film.mit-clips').forEach(function (film) {
    var clips = film.querySelectorAll('video.clip');
    new MutationObserver(function () {
      var nr = Number(film.getAttribute('data-szene'));
      var laeuft = film.classList.contains('laeuft');
      clips.forEach(function (c) {
        var an = Number(c.getAttribute('data-szene')) === nr;
        c.classList.toggle('an', an);
        if (an && laeuft) { if (c.paused) { try { c.currentTime = 0; } catch (e) {} c.play().catch(function () {}); } } else c.pause();
      });
    }).observe(film, { attributes: true, attributeFilter: ['data-szene', 'class'] });
  });

})();

(function () {
  var p = new URLSearchParams(location.search).get('anliegen'); var s = document.querySelector('form.formular select[name="anliegen"]');
  if (p && s) Array.prototype.forEach.call(s.options, function (o) { if (o.text === p) s.value = o.value; });

  (function () {
    var v = document.querySelector('video.held-film');
    var k = document.querySelector('.film-knopf');
    if (!v) return;
    var netz = navigator.connection || {};
    if (netz.saveData || /(^|-)2g$/.test(netz.effectiveType || '')) { if (k) k.hidden = true; return; }
    v.muted = true; v.defaultMuted = true; v.playsInline = true;
    v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
    v.preload = 'auto';
    v.src = v.getAttribute('data-quelle');
    function zeigen() { if (k) { k.setAttribute('aria-pressed', v.paused ? 'false' : 'true'); k.querySelector('span').textContent = v.paused ? 'Film abspielen' : 'Film anhalten'; } }
    function spielen() { var p = v.play(); if (p && p.catch) p.catch(function () { zeigen(); }); }
    v.addEventListener('play', zeigen); v.addEventListener('pause', zeigen);
    v.addEventListener('playing', function () { v.classList.add('laeuft'); });
    if (k) k.addEventListener('click', function () { if (v.paused) spielen(); else v.pause(); });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { v.load(); zeigen(); return; }
    spielen();
    var einmal = function () { if (v.paused && !v.dataset.angehalten) spielen(); ['pointerdown', 'touchstart', 'scroll', 'keydown'].forEach(function (e) { removeEventListener(e, einmal); }); };
    ['pointerdown', 'touchstart', 'scroll', 'keydown'].forEach(function (e) { addEventListener(e, einmal, { passive: true, once: true }); });
    if (k) k.addEventListener('click', function () { v.dataset.angehalten = v.paused ? '1' : ''; });
  })();
})();
