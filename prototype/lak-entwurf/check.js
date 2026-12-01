(function () {
  var wurzel = document.querySelector('[data-check]');
  var quelle = document.getElementById('check-daten');
  if (!wurzel || !quelle) return;
  var D = JSON.parse(quelle.textContent);
  var buehne = wurzel.querySelector('.check-buehne');
  var liste = wurzel.querySelector('.check-schritte');
  var balken = wurzel.querySelector('.check-fortschritt i');
  var zaehler = wurzel.querySelector('.check-zaehler');
  var a = {}; var pos = 0; var start = Date.now();
  var SPEICHER = 'lak-check';
  try { var alt = JSON.parse(sessionStorage.getItem(SPEICHER) || 'null'); if (alt && alt.a) { a = alt.a; pos = alt.pos || 0; } } catch (e) {}
  function merken() { try { sessionStorage.setItem(SPEICHER, JSON.stringify({ a: a, pos: pos })); } catch (e) {} }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function passt(s) {
    var ok = true;
    if (s.nurWenn) Object.keys(s.nurWenn).forEach(function (k) { if (s.nurWenn[k].indexOf(a[k]) < 0) ok = false; });
    if (s.nichtWenn) Object.keys(s.nichtWenn).forEach(function (k) { if (s.nichtWenn[k].indexOf(a[k]) >= 0) ok = false; });
    return ok;
  }
  function aktive() { return D.schritte.filter(passt); }

  function seitenleiste(n, gesamt) {
    var s = aktive();
    liste.innerHTML = s.map(function (x, i) { return '<li class="' + (i < n ? 'fertig' : i === n ? 'an' : '') + '">' + esc(x.kurz) + '</li>'; }).join('') +
      '<li class="' + (n >= s.length ? 'an' : '') + '">Ihr Ergebnis</li>';
    var p = Math.min(1, n / s.length);
    balken.style.transform = 'scaleX(' + p.toFixed(3) + ')';
    zaehler.textContent = n < s.length ? 'Frage ' + (n + 1) + ' von ' + s.length : 'Fertig';
  }

  function fokus() { var h = buehne.querySelector('h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); } var r = wurzel.getBoundingClientRect(); if (r.top < 0 || r.top > window.innerHeight * .5) wurzel.scrollIntoView({ behavior: 'smooth', block: 'start' }); }

  function frage() {
    var s = aktive(); if (pos >= s.length) return ergebnis();
    var f = s[pos]; var gewaehlt = a[f.id];
    seitenleiste(pos);
    buehne.innerHTML = '<div class="check-frage"><h3>' + esc(f.frage) + '</h3>' + (f.hilfe ? '<p class="check-hilfe">' + esc(f.hilfe) + '</p>' : '') +
      '<div class="check-wahl' + (f.art === 'mehr' ? ' mehr' : '') + '" role="group" aria-label="' + esc(f.frage) + '">' +
      f.wahl.map(function (w) {
        var an = f.art === 'mehr' ? (gewaehlt || []).indexOf(w.w) >= 0 : gewaehlt === w.w;
        return '<button type="button" data-wert="' + w.w + '" aria-pressed="' + an + '"><span class="haken" aria-hidden="true"></span><span class="t">' + esc(w.t) + '</span>' + (w.s ? '<small>' + esc(w.s) + '</small>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="check-navi">' + (pos > 0 ? '<button type="button" class="check-zurueck">← Zurück</button>' : '<span></span>') +
      (f.art === 'mehr' ? '<button type="button" class="knopf haupt check-weiter"' + ((gewaehlt || []).length ? '' : ' disabled') + '>Weiter <span class="pfeil" aria-hidden="true">→</span></button>' : '') + '</div></div>';
    buehne.querySelectorAll('.check-wahl button').forEach(function (b) {
      b.addEventListener('click', function () {
        var w = b.getAttribute('data-wert');
        if (f.art === 'mehr') {
          var l = (a[f.id] || []).slice(); var i = l.indexOf(w); if (i >= 0) l.splice(i, 1); else l.push(w);
          a[f.id] = l; b.setAttribute('aria-pressed', String(i < 0));
          buehne.querySelector('.check-weiter').disabled = !l.length; merken();
        } else {
          a[f.id] = w; buehne.querySelectorAll('.check-wahl button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          setTimeout(function () { pos++; merken(); frage(); fokus(); }, 220);
        }
      });
    });
    var weiter = buehne.querySelector('.check-weiter'); if (weiter) weiter.addEventListener('click', function () { pos++; merken(); frage(); fokus(); });
    var z = buehne.querySelector('.check-zurueck'); if (z) z.addEventListener('click', function () { pos = Math.max(0, pos - 1); merken(); frage(); fokus(); });
  }

  function auswerten() {
    var zaehl = {}; var punkte = 0; var reihe = [];
    aktive().forEach(function (s) {
      var werte = s.art === 'mehr' ? (a[s.id] || []) : [a[s.id]];
      werte.forEach(function (w) {
        var o = s.wahl.filter(function (x) { return x.w === w; })[0]; if (!o) return;
        punkte += o.punkte || 0;
        (o.empf || []).forEach(function (e, i) { if (!(e in zaehl)) { zaehl[e] = 0; reihe.push(e); } zaehl[e] += 3 - Math.min(i, 2); });
      });
    });
    reihe.sort(function (x, y) { return zaehl[y] - zaehl[x]; });
    var ziele = reihe.map(function (e) { return D.ziele[e]; }).filter(Boolean);
    var leistungen = ziele.filter(function (z) { return z.art !== 'artikel'; }).slice(0, 4);
    var lesen = ziele.filter(function (z) { return z.art === 'artikel'; }).slice(0, 2);
    var prio = punkte >= 9 ? 'A' : punkte >= 5 ? 'B' : 'C';
    return { leistungen: leistungen, lesen: lesen, prio: prio, punkte: punkte };
  }

  function antwortText(trenner) {
    return aktive().map(function (s) {
      var werte = s.art === 'mehr' ? (a[s.id] || []) : [a[s.id]];
      var t = werte.map(function (w) { var o = s.wahl.filter(function (x) { return x.w === w; })[0]; return o ? o.t : ''; }).filter(Boolean).join(', ');
      return s.kurz + ': ' + t;
    }).join(trenner);
  }

  function satz() {
    var wer = { gmbh: 'Sie führen eine Gesellschaft', selbst: 'Sie sind selbstständig', gruendung: 'Sie stehen vor der Gründung', privat: 'Sie suchen Unterstützung für Ihre private Steuer' }[a.wer] || '';
    var zeit = { dringend: 'und es eilt', bald: 'und möchten in den nächsten Wochen starten', planen: 'und möchten in Ruhe planen' }[a.zeit] || '';
    return wer + (zeit ? ' ' + zeit : '') + '.';
  }

  function ergebnis() {
    var e = auswerten(); seitenleiste(aktive().length);
    var dringend = a.zeit === 'dringend';
    buehne.innerHTML = '<div class="check-frage check-ergebnis">' +
      '<p class="check-satz">' + esc(satz()) + '</p>' +
      '<h3>Das passt zu Ihrer Situation.</h3>' +
      '<div class="empf">' + e.leistungen.map(function (z) { return '<a href="' + z.href + '"><b>' + esc(z.titel) + '</b><span>' + esc(z.text) + '</span><i aria-hidden="true">→</i></a>'; }).join('') + '</div>' +
      (e.lesen.length ? '<p class="check-lesen">Zum Einlesen: ' + e.lesen.map(function (z) { return '<a href="' + z.href + '">' + esc(z.titel) + '</a>'; }).join(' · ') + '</p>' : '') +
      '<form class="check-kontakt formular" novalidate>' +
      '<h3>' + (dringend ? 'Wir melden uns kurzfristig.' : 'Lassen Sie uns darüber sprechen.') + '</h3>' +
      '<p class="leise">Hinterlassen Sie Ihre Kontaktdaten, wir rufen Sie zurück und vereinbaren ein unverbindliches Erstgespräch. Ihre Antworten aus dem Check senden wir mit, Sie müssen nichts doppelt erzählen.</p>' +
      '<div class="feldreihe"><label>Name <span class="pflicht">*</span><input name="name" autocomplete="name" required></label>' +
      '<label>Telefon <span class="pflicht">*</span><input name="telefon" type="tel" autocomplete="tel" required inputmode="tel"></label></div>' +
      '<div class="feldreihe"><label>E-Mail <span class="pflicht">*</span><input name="email" type="email" autocomplete="email" required></label>' +
      '<label>Am besten erreichbar<select name="zeitfenster"><option>Vormittags (10–12 Uhr)</option><option>Mittags (12–14 Uhr)</option><option>Nachmittags (14–16 Uhr)</option><option>Lieber per E-Mail</option></select></label></div>' +
      (a.wer && a.wer !== 'privat' ? '<label>Unternehmen<input name="firma" autocomplete="organization"></label>' : '') +
      '<label>Möchten Sie noch etwas ergänzen?<textarea name="nachricht" rows="3"></textarea></label>' +
      '<label class="falle" aria-hidden="true">Bitte leer lassen<input name="webseite" tabindex="-1" autocomplete="off"></label>' +
      '<label class="einwilligung"><input type="checkbox" name="datenschutz" required><span>Ich bin einverstanden, dass das ' + esc(D.kanzlei) + ' meine Angaben zur Bearbeitung meiner Anfrage verwendet. Mehr in den <a href="/datenschutz/">Datenschutzhinweisen</a>.</span></label>' +
      '<button class="knopf haupt" type="submit">Rückruf anfordern <span class="pfeil" aria-hidden="true">→</span></button>' +
      '<p class="rueckmeldung" aria-live="polite"></p>' +
      '<p class="check-vertrauen"><span>Unverbindlich</span><span>Antwort binnen zwei Werktagen</span><span>Berufliche Verschwiegenheit</span></p>' +
      '</form>' +
      '<div class="check-navi"><button type="button" class="check-zurueck">← Antworten ändern</button><button type="button" class="check-neu">Neu beginnen</button></div></div>';
    buehne.querySelector('.check-zurueck').addEventListener('click', function () { pos = aktive().length - 1; merken(); frage(); fokus(); });
    buehne.querySelector('.check-neu').addEventListener('click', function () { a = {}; pos = 0; merken(); frage(); fokus(); });
    buehne.querySelector('form').addEventListener('submit', function (ev) { ev.preventDefault(); senden(ev.target, e); });
  }

  function senden(form, e) {
    var rm = form.querySelector('.rueckmeldung'); var d = new FormData(form);
    if (d.get('webseite')) return; // Honigtopf
    var fehlt = [];
    if (!String(d.get('name') || '').trim()) fehlt.push('Name');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(d.get('email') || ''))) fehlt.push('E-Mail');
    if (String(d.get('telefon') || '').replace(/\D/g, '').length < 6) fehlt.push('Telefon');
    if (!d.get('datenschutz')) fehlt.push('Einverständnis');
    form.querySelectorAll('[required]').forEach(function (f) { f.setAttribute('aria-invalid', String(!f.checkValidity())); });
    if (fehlt.length) { rm.textContent = 'Bitte ergänzen: ' + fehlt.join(', ') + '.'; rm.className = 'rueckmeldung fehler'; return; }
    var anfrage = {
      quelle: 'Steuer-Check', seite: location.pathname, prioritaet: e.prio, dauerSekunden: Math.round((Date.now() - start) / 1000),
      name: d.get('name'), email: d.get('email'), telefon: d.get('telefon'), firma: d.get('firma') || '', zeitfenster: d.get('zeitfenster'), nachricht: d.get('nachricht') || '',
      antworten: a, zusammenfassung: antwortText('\n'), empfehlungen: e.leistungen.map(function (z) { return z.titel; })
    };
    var knopf = form.querySelector('button[type="submit"]'); knopf.disabled = true; knopf.setAttribute('aria-busy', 'true');
    var endpunkt = wurzel.getAttribute('data-endpunkt');
    if (endpunkt) {
      fetch(endpunkt, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(anfrage) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); fertig(anfrage, false); })
        .catch(function () { knopf.disabled = false; knopf.removeAttribute('aria-busy'); rm.className = 'rueckmeldung fehler'; rm.innerHTML = 'Das hat leider nicht geklappt. Rufen Sie uns gern direkt an: <a href="tel:' + D.telefon + '">' + esc(D.telefonAnzeige) + '</a>.'; });
    } else {
      var text = 'Anfrage aus dem Steuer-Check (Priorität ' + e.prio + ')\n\nName: ' + anfrage.name + '\nTelefon: ' + anfrage.telefon + '\nE-Mail: ' + anfrage.email + (anfrage.firma ? '\nUnternehmen: ' + anfrage.firma : '') + '\nErreichbar: ' + anfrage.zeitfenster + '\n\n' + anfrage.zusammenfassung + '\n\nEmpfehlung: ' + anfrage.empfehlungen.join(', ') + (anfrage.nachricht ? '\n\nNachricht:\n' + anfrage.nachricht : '');
      window.location.href = 'mailto:' + wurzel.getAttribute('data-ziel') + '?subject=' + encodeURIComponent('Rückruf-Wunsch aus dem Steuer-Check – ' + anfrage.name) + '&body=' + encodeURIComponent(text);
      fertig(anfrage, true);
    }
  }

  function fertig(anfrage, perMail) {
    try { sessionStorage.removeItem(SPEICHER); } catch (e) {}
    zaehler.textContent = 'Angefragt';
    buehne.innerHTML = '<div class="check-frage check-danke"><span class="check-siegel" aria-hidden="true">✓</span><h3>Danke, ' + esc(String(anfrage.name).split(' ')[0]) + '.</h3>' +
      '<p>' + (perMail ? 'Ihr E-Mail-Programm hat sich mit Ihrer Anfrage geöffnet. Bitte senden Sie sie dort noch ab.' : 'Ihre Anfrage ist bei uns angekommen.') + '</p>' +
      '<ol class="check-danach"><li><b>Wir lesen Ihre Antworten</b><span>und bereiten das Gespräch vor.</span></li><li><b>Wir rufen Sie an</b><span>' + esc(anfrage.zeitfenster) + ', in der Regel binnen zwei Werktagen.</span></li><li><b>Erstgespräch</b><span>in der Kanzlei, am Telefon oder per Video, unverbindlich.</span></li></ol>' +
      '<p class="leise">Es eilt? Rufen Sie uns direkt an: <a href="tel:' + D.telefon + '">' + esc(D.telefonAnzeige) + '</a></p></div>';
    fokus();
    if (window.dataLayer) window.dataLayer.push({ event: 'steuer_check_anfrage', prioritaet: anfrage.prioritaet });
  }

  wurzel.classList.add('bereit');
  frage();
})();
