(function () {
  var wurzel = document.querySelector('[data-check]');
  var quelle = document.getElementById('check-daten');
  if (!wurzel || !quelle) return;
  var D = JSON.parse(quelle.textContent);
  var buehne = wurzel.querySelector('.check-buehne');
  var liste = wurzel.querySelector('.check-schritte');
  var balken = wurzel.querySelector('.check-fortschritt i');
  var zaehler = wurzel.querySelector('.check-zaehler');
  var a = {}; var pos = 0; var start = Date.now(); var gesperrt = false;
  var SPEICHER = 'lak-check';
  var PER_MAIL = 'Lieber per E-Mail';
  var FENSTER = [['Vormittags (10–12 Uhr)', 'vormittags zwischen 10 und 12 Uhr'], ['Mittags (12–14 Uhr)', 'mittags zwischen 12 und 14 Uhr'], ['Nachmittags (14–16 Uhr)', 'nachmittags zwischen 14 und 16 Uhr'], [PER_MAIL, '']];
  try { var alt = JSON.parse(sessionStorage.getItem(SPEICHER) || 'null'); if (alt && alt.a && typeof alt.a === 'object') { a = alt.a; pos = Number(alt.pos) || 0; } } catch (e) {}
  function merken() { try { sessionStorage.setItem(SPEICHER, JSON.stringify({ a: a, pos: pos })); } catch (e) {} }

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function passt(s) {
    var ok = true;
    if (s.nurWenn) Object.keys(s.nurWenn).forEach(function (k) { if (s.nurWenn[k].indexOf(a[k]) < 0) ok = false; });
    if (s.nichtWenn) Object.keys(s.nichtWenn).forEach(function (k) { if (s.nichtWenn[k].indexOf(a[k]) >= 0) ok = false; });
    return ok;
  }
  function aktive() { return D.schritte.filter(passt); }
  function aufraeumen() {
    var an = {}; aktive().forEach(function (s) { an[s.id] = true; });
    Object.keys(a).forEach(function (k) { if (!an[k]) delete a[k]; });
  }
  function beantwortet(s) { var v = a[s.id]; return s.art === 'mehr' ? !!(v && v.length) : !!v; }

  function seitenleiste(n) {
    var s = aktive();
    if (liste) {
      liste.innerHTML = s.map(function (x, i) {
        var klasse = i < n ? 'fertig' : i === n ? 'an' : '';
        var inhalt = i < n ? '<button type="button" data-zu="' + i + '">' + esc(x.kurz) + '<span class="nur-vorlesen"> (ändern)</span></button>' : esc(x.kurz);
        return '<li class="' + klasse + '"' + (i === n ? ' aria-current="step"' : '') + '>' + inhalt + '</li>';
      }).join('') +
        '<li class="' + (n === s.length ? 'an' : n > s.length ? 'fertig' : '') + '"' + (n === s.length ? ' aria-current="step"' : '') + '>' +
        (n > s.length ? '<button type="button" data-zu="' + s.length + '">Ihr Ergebnis<span class="nur-vorlesen"> (ansehen)</span></button>' : 'Ihr Ergebnis') + '</li>' +
        '<li class="' + (n > s.length ? 'an' : '') + '"' + (n > s.length ? ' aria-current="step"' : '') + '>Kontakt</li>';
      liste.querySelectorAll('button[data-zu]').forEach(function (b) {
        b.addEventListener('click', function () { pos = Number(b.getAttribute('data-zu')); merken(); frage(); fokus(); });
      });
    }
    wurzel.classList.toggle('am-ende', n >= s.length);
    balken.style.transform = 'scaleX(' + Math.min(1, n / s.length).toFixed(3) + ')';
    zaehler.textContent = n < s.length ? 'Frage ' + (n + 1) + ' von ' + s.length : n === s.length ? 'Ihr Ergebnis' : 'Kontakt';
  }

  function fokus() {
    var h = buehne.querySelector('h3'); if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    var r = wurzel.getBoundingClientRect();
    if (r.top < 0 || r.top > window.innerHeight * .5) wurzel.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function weiterZu(n) { pos = n; aufraeumen(); merken(); frage(); fokus(); }

  function frage() {
    gesperrt = false;
    var s = aktive();
    if (pos >= s.length) {
      for (var i = 0; i < s.length; i++) if (!beantwortet(s[i])) { pos = i; break; }
      if (pos >= s.length) return pos > s.length ? kontakt() : ergebnis();
    }
    var f = s[pos]; var gewaehlt = a[f.id];
    seitenleiste(pos);
    buehne.innerHTML = '<div class="check-frage"><h3>' + esc(f.frage) + '</h3>' + (f.hilfe ? '<p class="check-hilfe">' + esc(f.hilfe) + '</p>' : '') +
      '<div class="check-wahl' + (f.art === 'mehr' ? ' mehr' : '') + '" role="group" aria-label="' + esc(f.frage) + '">' +
      f.wahl.map(function (w) {
        var an = f.art === 'mehr' ? (gewaehlt || []).indexOf(w.w) >= 0 : gewaehlt === w.w;
        return '<button type="button" data-wert="' + esc(w.w) + '" aria-pressed="' + an + '"><span class="haken" aria-hidden="true"></span><span class="t">' + esc(w.t) + '</span>' + (w.s ? '<small>' + esc(w.s) + '</small>' : '') + '</button>';
      }).join('') + '</div>' +
      '<div class="check-navi">' + (pos > 0 ? '<button type="button" class="check-zurueck">← Zurück</button>' : '<span></span>') +
      (f.art === 'mehr' || gewaehlt ? '<button type="button" class="knopf haupt check-weiter"' + (beantwortet(f) ? '' : ' disabled') + '>Weiter <span class="pfeil" aria-hidden="true">→</span></button>' : '') + '</div></div>';
    buehne.querySelectorAll('.check-wahl button').forEach(function (b) {
      b.addEventListener('click', function () {
        if (gesperrt) return;
        var w = b.getAttribute('data-wert');
        if (f.art === 'mehr') {
          var l = (a[f.id] || []).slice(); var i = l.indexOf(w); if (i >= 0) l.splice(i, 1); else l.push(w);
          a[f.id] = l; b.setAttribute('aria-pressed', String(i < 0));
          buehne.querySelector('.check-weiter').disabled = !l.length; merken();
        } else {
          gesperrt = true; a[f.id] = w;
          buehne.querySelectorAll('.check-wahl button').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
          setTimeout(function () { weiterZu(pos + 1); }, 240);
        }
      });
    });
    var weiter = buehne.querySelector('.check-weiter');
    if (weiter) weiter.addEventListener('click', function () { if (!gesperrt && beantwortet(f)) { gesperrt = true; weiterZu(pos + 1); } });
    var z = buehne.querySelector('.check-zurueck'); if (z) z.addEventListener('click', function () { weiterZu(Math.max(0, pos - 1)); });
  }

  function antwortenAktiv() { var r = {}; aktive().forEach(function (s) { if (a[s.id] !== undefined) r[s.id] = a[s.id]; }); return r; }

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
    if (!leistungen.length && D.ziele.steuererklaerungen) leistungen = [D.ziele.steuererklaerungen];
    return { leistungen: leistungen, lesen: lesen, prio: punkte >= 9 ? 'A' : punkte >= 5 ? 'B' : 'C', punkte: punkte };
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
    return wer ? wer + (zeit ? ' ' + zeit : '') + '.' : '';
  }

  function ergebnis() {
    var e = auswerten(); seitenleiste(aktive().length);
    pos = aktive().length; merken();
    buehne.innerHTML = '<div class="check-frage check-ergebnis">' +
      (satz() ? '<p class="check-satz">' + esc(satz()) + '</p>' : '') +
      '<h3>Das passt zu Ihrer Situation.</h3>' +
      '<div class="empf">' + e.leistungen.map(function (z) { return '<a href="' + esc(z.href) + '"><b>' + esc(z.titel) + '</b><span>' + esc(z.text) + '</span><i aria-hidden="true">→</i></a>'; }).join('') + '</div>' +
      (e.lesen.length ? '<p class="check-lesen">Zum Einlesen: ' + e.lesen.map(function (z) { return '<a href="' + esc(z.href) + '">' + esc(z.titel) + '</a>'; }).join(' · ') + '</p>' : '') +
      '<div class="check-weiter-box"><div><b>' + (a.zeit === 'dringend' ? 'Es eilt? Wir melden uns kurzfristig.' : 'Lassen Sie uns darüber sprechen.') + '</b>' +
      '<span>Unverbindliches Erstgespräch. Ihre Antworten gehen mit, Sie müssen nichts doppelt erzählen.</span></div>' +
      '<button type="button" class="knopf haupt check-zum-kontakt">Rückruf anfordern <span class="pfeil" aria-hidden="true">→</span></button></div>' +
      '<div class="check-navi"><button type="button" class="check-zurueck">← Antworten ändern</button><button type="button" class="check-neu">Neu beginnen</button></div></div>';
    buehne.querySelector('.check-zum-kontakt').addEventListener('click', function () { weiterZu(aktive().length + 1); });
    buehne.querySelector('.check-zurueck').addEventListener('click', function () { weiterZu(aktive().length - 1); });
    buehne.querySelector('.check-neu').addEventListener('click', function () { a = {}; weiterZu(0); });
  }

  function kontakt() {
    var e = auswerten(); seitenleiste(aktive().length + 1);
    var dringend = a.zeit === 'dringend';
    buehne.innerHTML = '<div class="check-frage check-ergebnis">' +
      '<form class="check-kontakt formular" novalidate>' +
      '<h3>' + (dringend ? 'Wir melden uns kurzfristig.' : 'Wie erreichen wir Sie?') + '</h3>' +
      '<p class="leise">Wir melden uns und vereinbaren ein unverbindliches Erstgespräch zu ' + esc(e.leistungen.map(function (z) { return z.titel; }).slice(0, 2).join(' und ')) + '.</p>' +
      '<div class="feldreihe"><label>Name <span class="pflicht">*</span><input name="name" autocomplete="name" maxlength="120" required></label>' +
      '<label>E-Mail <span class="pflicht">*</span><input name="email" type="email" autocomplete="email" maxlength="160" required></label></div>' +
      '<div class="feldreihe"><label>Wann passt es?<select name="zeitfenster">' + FENSTER.map(function (x) { return '<option>' + esc(x[0]) + '</option>'; }).join('') + '</select></label>' +
      '<label class="feld-telefon">Telefon <span class="pflicht">*</span><input name="telefon" type="tel" autocomplete="tel" inputmode="tel" maxlength="40" required></label></div>' +
      (a.wer && a.wer !== 'privat' ? '<details class="check-mehr"><summary>Unternehmen oder Nachricht ergänzen <span class="leise">(optional)</span></summary>' +
        '<label>Unternehmen<input name="firma" autocomplete="organization" maxlength="160"></label>' : '<details class="check-mehr"><summary>Nachricht ergänzen <span class="leise">(optional)</span></summary>') +
      '<label>Möchten Sie noch etwas ergänzen?<textarea name="nachricht" rows="3" maxlength="2000"></textarea></label></details>' +
      '<label class="falle" aria-hidden="true">Bitte leer lassen<input name="webseite" tabindex="-1" autocomplete="off"></label>' +
      '<label class="einwilligung"><input type="checkbox" name="datenschutz" required><span>Ich bin einverstanden, dass das ' + esc(D.kanzlei) + ' meine Angaben zur Bearbeitung meiner Anfrage verwendet. Mehr in der <a href="/datenschutz/">Datenschutzerklärung</a>.</span></label>' +
      '<button class="knopf haupt" type="submit"><span class="knopf-text">Rückruf anfordern</span> <span class="pfeil" aria-hidden="true">→</span></button>' +
      '<p class="rueckmeldung" role="alert" aria-live="assertive"></p>' +
      '<p class="check-vertrauen"><span>Unverbindlich</span><span>Antwort binnen zwei Werktagen</span><span>Anwaltliche Verschwiegenheit</span></p>' +
      '</form>' +
      '<div class="check-navi"><button type="button" class="check-zurueck">← Zurück zum Ergebnis</button><span></span></div></div>';
    var form = buehne.querySelector('form');
    var auswahl = form.querySelector('select[name="zeitfenster"]');
    function weg() {
      var mail = auswahl.value === PER_MAIL;
      var tel = form.querySelector('input[name="telefon"]');
      tel.required = !mail; form.querySelector('.feld-telefon .pflicht').hidden = mail;
      form.querySelector('.knopf-text').textContent = mail ? 'Antwort per E-Mail anfordern' : 'Rückruf anfordern';
    }
    auswahl.addEventListener('change', weg); weg();
    form.addEventListener('input', function (ev) { if (ev.target.getAttribute('aria-invalid') === 'true') pruefen(form, true); });
    form.addEventListener('change', function (ev) { if (ev.target.getAttribute('aria-invalid') === 'true') pruefen(form, true); });
    buehne.querySelector('.check-zurueck').addEventListener('click', function () { weiterZu(aktive().length); });
    form.addEventListener('submit', function (ev) { ev.preventDefault(); senden(form, e); });
  }

  function pruefen(form, still) {
    var d = new FormData(form); var fehlt = [];
    var mail = d.get('zeitfenster') === PER_MAIL;
    var regeln = [
      ['name', String(d.get('name') || '').trim().length >= 2, 'Ihren Namen'],
      ['email', /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.get('email') || '').trim()), 'eine gültige E-Mail-Adresse'],
      ['telefon', mail || String(d.get('telefon') || '').replace(/\D/g, '').length >= 6, 'eine Telefonnummer'],
      ['datenschutz', !!d.get('datenschutz'), 'Ihr Einverständnis']
    ];
    var erstes = null;
    regeln.forEach(function (r) {
      var feld = form.querySelector('[name="' + r[0] + '"]');
      feld.setAttribute('aria-invalid', String(!r[1]));
      if (!r[1]) { fehlt.push(r[2]); if (!erstes) erstes = feld; }
    });
    var rm = form.querySelector('.rueckmeldung');
    if (fehlt.length) { rm.textContent = 'Bitte ergänzen Sie ' + fehlt.join(', ').replace(/, ([^,]*)$/, ' und $1') + '.'; rm.className = 'rueckmeldung fehler'; if (!still && erstes) erstes.focus(); }
    else { rm.textContent = ''; rm.className = 'rueckmeldung'; }
    return !fehlt.length;
  }

  function senden(form, e) {
    var d = new FormData(form);
    if (d.get('webseite')) return; // Honigtopf
    if (!pruefen(form, false)) return;
    var t = function (k) { return String(d.get(k) || '').trim(); };
    var anfrage = {
      quelle: 'Steuer-Check', seite: location.pathname, prioritaet: e.prio, punkte: e.punkte, dauerSekunden: Math.round((Date.now() - start) / 1000),
      name: t('name'), email: t('email'), telefon: t('telefon'), firma: t('firma'), zeitfenster: t('zeitfenster'), nachricht: t('nachricht'),
      antworten: antwortenAktiv(), zusammenfassung: antwortText('\n'), empfehlungen: e.leistungen.map(function (z) { return z.titel; })
    };
    var knopf = form.querySelector('button[type="submit"]'); var rm = form.querySelector('.rueckmeldung');
    knopf.disabled = true; knopf.setAttribute('aria-busy', 'true');
    var endpunkt = wurzel.getAttribute('data-endpunkt');
    if (endpunkt) {
      fetch(endpunkt, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(anfrage) })
        .then(function (r) { if (!r.ok) throw new Error(r.status); fertig(anfrage, false); })
        .catch(function () {
          knopf.disabled = false; knopf.removeAttribute('aria-busy'); rm.className = 'rueckmeldung fehler';
          rm.innerHTML = 'Das hat leider nicht geklappt. Rufen Sie uns gern direkt an: <a href="tel:' + esc(D.telefon) + '">' + esc(D.telefonAnzeige) + '</a>.';
        });
    } else {
      var text = 'Anfrage aus dem Steuer-Check (Priorität ' + e.prio + ')\n\nName: ' + anfrage.name + '\nE-Mail: ' + anfrage.email + (anfrage.telefon ? '\nTelefon: ' + anfrage.telefon : '') + (anfrage.firma ? '\nUnternehmen: ' + anfrage.firma : '') + '\nErreichbar: ' + anfrage.zeitfenster + '\n\n' + anfrage.zusammenfassung + '\n\nEmpfehlung: ' + anfrage.empfehlungen.join(', ') + (anfrage.nachricht ? '\n\nNachricht:\n' + anfrage.nachricht : '');
      window.location.href = 'mailto:' + wurzel.getAttribute('data-ziel') + '?subject=' + encodeURIComponent('Anfrage aus dem Steuer-Check: ' + anfrage.name) + '&body=' + encodeURIComponent(text);
      fertig(anfrage, true);
    }
  }

  function fertig(anfrage, perMail) {
    try { sessionStorage.removeItem(SPEICHER); } catch (e) {}
    zaehler.textContent = perMail ? 'Fast geschafft' : 'Angefragt';
    var fenster = FENSTER.filter(function (x) { return x[0] === anfrage.zeitfenster; })[0];
    var melden = fenster && fenster[1]
      ? '<li><b>Wir rufen Sie an</b><span>' + esc(fenster[1]) + ', in der Regel binnen zwei Werktagen.</span></li>'
      : '<li><b>Wir schreiben Ihnen</b><span>an ' + esc(anfrage.email) + ', in der Regel binnen zwei Werktagen.</span></li>';
    var ziel = wurzel.getAttribute('data-ziel');
    buehne.innerHTML = '<div class="check-frage check-danke"><span class="check-siegel" aria-hidden="true">✓</span><h3>Danke, ' + esc(anfrage.name.split(' ')[0]) + '.</h3>' +
      (perMail
        ? '<p>Wir haben Ihre Anfrage als E-Mail vorbereitet. Bitte senden Sie sie in Ihrem E-Mail-Programm ab. Hat sich keines geöffnet, schreiben Sie uns an <a href="mailto:' + esc(ziel) + '">' + esc(ziel) + '</a> oder rufen Sie an.</p>'
        : '<p>Ihre Anfrage ist bei uns angekommen.</p>') +
      '<ol class="check-danach"><li><b>Wir lesen Ihre Antworten</b><span>und bereiten das Gespräch vor.</span></li>' + melden + '<li><b>Erstgespräch</b><span>in der Kanzlei, am Telefon oder per Video, unverbindlich.</span></li></ol>' +
      '<p class="leise">Es eilt? Rufen Sie uns direkt an: <a href="tel:' + esc(D.telefon) + '">' + esc(D.telefonAnzeige) + '</a></p></div>';
    balken.style.transform = 'scaleX(1)';
    if (liste) liste.querySelectorAll('li').forEach(function (li) { var b = li.querySelector('button'); if (b) li.textContent = b.firstChild.textContent; li.className = 'fertig'; li.removeAttribute('aria-current'); });
    fokus();
    if (window.dataLayer) window.dataLayer.push({ event: 'steuer_check_anfrage', prioritaet: anfrage.prioritaet });
  }

  wurzel.classList.add('bereit');
  aufraeumen();
  frage();
})();
