/* ─── MAKE Visibility · Auftakt: die Collage wechselt ruhig durch Beispiele ───────────────────────────
   Die Collage im ersten Bildschirm (Website-Fenster, Google-Profil, Reel, Beitrag, Video) zeigt nacheinander
   fünf Beispielbetriebe aus den Beispielseiten. Jedes Szenario besteht aus zusammengehörigen Teilen. Die Teile
   wechseln leicht versetzt, weich überblendet. Nur vorhandene Dateien (referenzen/, reels/), nichts Neues.
   · Das erste Beispiel (Fermate) steht im HTML und wird wie bisher geladen; die übrigen kommen erst nach dem Laden.
   · Kein Wechsel bei „Bewegung reduzieren“, Datensparmodus, verdecktem Tab, angehaltener Bewegung
     (MAKE.halt, der Knopf unten rechts) oder wenn die Collage nicht im Bild steht.
   · Die Collage ist Schmuck (aria-hidden): kein Vorlesen. Kein Inline-Stil, nur Klassen und Attribute. */
(() => {
  'use strict';
  const D = document, W = window;
  const $ = (s, w) => (w || D).querySelector(s);

  const SZENEN = [
    { id: 'coach' }, // Fermate: steht im HTML
    { id: 'dach', name: 'Firstlinie', kurz: 'Dachdecker', fenster: 'referenzen/dach-sanierung-poster.webp', reel: 'reels/dach-sanierung-poster.webp',
      kategorie: 'Dach · Sanierung', beitrag: ['Neues Dach? Drei Schritte.', 'Vom First bis zum Fallrohr.'] },
    { id: 'drohne', name: 'Havelblick', kurz: 'Drohnen', fenster: 'referenzen/drohnen-inspektion-poster.webp', reel: 'reels/drohnen-poster.webp',
      kategorie: 'Drohnen-Inspektion', beitrag: ['Was von unten verborgen bleibt,', 'zeigt der Flug.'] },
    { id: 'agentur', name: 'Passer', kurz: 'Agentur', fenster: 'referenzen/agentur-poster.webp', reel: 'reels/agentur-poster.webp',
      kategorie: 'Büro für Marken', beitrag: ['Hundert Bilder ansehen.', 'Eins behalten.'] },
    { id: 'kanzlei', name: 'Wortlaut', kurz: 'Kanzlei', fenster: 'referenzen/kanzlei-poster.webp', reel: 'reels/kanzlei-poster.webp',
      kategorie: 'Wirtschaftsrecht', beitrag: ['Kündigung erhalten?', 'Wir sagen es in Klartext.'] },
  ];
  const ERSTES = { name: 'Fermate', kurz: 'Coaching', fenster: 'referenzen/coach-poster.webp', reel: 'reels/coaching-poster.webp',
    kategorie: 'Coaching für Führungskräfte', beitrag: ['Das Gespräch, das Sie seit Wochen schieben?', 'Heute der erste Satz.'] };
  Object.assign(SZENEN[0], ERSTES);

  const FREI = 5200;            // Abstand zwischen zwei Wechseln
  const ANFANG = 4600;          // erster Wechsel nach dem Laden (die Einblendung ist dann lange vorbei)
  const BLENDE = 900;           // Überblendung der Bilder
  const VERSATZ = { fenster: 0, profil: 380, reel: 760, beitrag: 1140, video: 1520, text: 600 };

  const wurzel = $('.ebenen');
  const fenster = $('.schirm .schirm-fenster');
  if (!wurzel || !fenster || !('Promise' in W)) return;

  const flaeche = {
    beitrag: $('.eb-beitrag-foto', wurzel), video: $('.eb-video', wurzel),
    profil: $('.eb-profil-foto', wurzel), reel: $('.eb-reel .geraet-bild', wurzel), fenster,
  };
  const text = {
    schirmName: $('.schirm .schirm-name b'), beitragKopf: $('.eb-beitrag-kopf b', wurzel), beitragText: $('.eb-beitrag p', wurzel),
    profilName: $('.eb-profil-text b', wurzel), profilKat: $('.eb-profil-text > span', wurzel), label: $('.ebenen-name', wurzel),
  };
  if (Object.keys(flaeche).some((k) => !flaeche[k])) return;
  Object.keys(flaeche).forEach((k) => { if (k !== 'fenster') flaeche[k].classList.add('auftakt-flaeche'); });

  const ruhig = W.matchMedia ? W.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const netz = navigator.connection || null;
  const sparen = () => !!(netz && (netz.saveData || /(^|-)2g$/.test(netz.effectiveType || ''))) || (W.matchMedia && W.matchMedia('(prefers-reduced-data: reduce)').matches);
  const angehalten = () => !!(W.MAKE && W.MAKE.halt && W.MAKE.halt.ist());

  // ─── Bilder holen und dekodieren, bevor ein Szenario eingeblendet wird ───
  const geladen = new Map();
  function holen(url) {
    let p = geladen.get(url);
    if (!p) {
      p = new Promise((ok, nein) => {
        const b = new Image();
        b.decoding = 'async';
        b.onerror = () => nein(new Error(url));
        b.src = url;
        (b.decode ? b.decode() : new Promise((r) => { b.onload = r; })).then(() => ok(url), () => { b.onload = () => ok(url); if (b.complete && b.naturalWidth) ok(url); });
      });
      p.catch(() => {});
      geladen.set(url, p);
    }
    return p;
  }
  const bereit = SZENEN.map((s, i) => i === 0);
  function vorladen() {
    let kette = Promise.resolve();
    SZENEN.forEach((s, i) => {
      if (i === 0) return;
      kette = kette.then(() => Promise.all([holen(s.fenster), holen(s.reel)]).then(() => { bereit[i] = true; }, () => { bereit[i] = false; }))
        .then(() => new Promise((r) => W.setTimeout(r, 250)));
    });
  }

  // ─── Bilder tauschen: neue Ebene darüber legen, einblenden, alte entfernen ───
  function bildTauschen(el, url, sz, bleibt) {
    const neu = D.createElement('img');
    neu.className = 'auftakt-neu';
    neu.alt = ''; neu.decoding = 'async';
    neu.setAttribute('data-szene', sz.id);
    neu.src = url;
    const vorher = el.querySelectorAll('.auftakt-neu');
    const erstes = el.querySelector('img:not(.auftakt-neu)');
    (vorher.length ? vorher[vorher.length - 1] : (erstes || el.lastChild)).after(neu);
    W.requestAnimationFrame(() => W.requestAnimationFrame(() => neu.classList.add('an')));
    W.setTimeout(() => { vorher.forEach((v) => v.remove()); if (!bleibt && erstes && erstes !== neu) erstes.classList.add('auftakt-weg'); }, BLENDE + 150);
  }
  // Fenster beim ersten Beispiel: Überblendung aus, die Grundebene (Poster, Aufnahme) liegt wieder frei
  function fensterZurueck() {
    const alle = fenster.querySelectorAll('.auftakt-neu');
    alle.forEach((n) => n.classList.remove('an'));
    W.setTimeout(() => alle.forEach((n) => n.remove()), BLENDE + 150);
  }

  function textTauschen(el, f) {
    if (!el) return;
    el.classList.add('auftakt-leise');
    W.setTimeout(() => { f(el); el.classList.remove('auftakt-leise'); }, 260);
  }
  function zeilen(el, liste) {
    el.textContent = '';
    liste.forEach((z, i) => { if (i) el.appendChild(D.createElement('br')); el.appendChild(D.createTextNode(z)); });
  }

  // ─── Zeichen unten an der Collage: Name, Art, fünf Punkte ───
  let punkte = null;
  if (text.label) {
    text.label.textContent = '';
    text.label.appendChild(D.createElement('span'));
    punkte = D.createElement('span');
    punkte.className = 'auftakt-punkte';
    SZENEN.forEach((s, i) => { const p = D.createElement('i'); if (i === 0) p.className = 'an'; punkte.appendChild(p); });
    text.label.appendChild(punkte);
    text.label.firstChild.textContent = 'Beispiel · ' + ERSTES.name + ' · ' + ERSTES.kurz;
  }
  function zeichen(i) {
    if (!text.label) return;
    const s = SZENEN[i];
    Array.prototype.forEach.call(punkte.children, (p, k) => p.classList.toggle('an', k === i));
    textTauschen(text.label.firstChild, (e) => { e.textContent = 'Beispiel · ' + s.name + ' · ' + s.kurz; });
  }

  // ─── Ein Szenario einblenden: die Teile nacheinander, leicht versetzt ───
  let jetzt = 0, laeuft = false;
  function zeigen(i) {
    const s = SZENEN[i];
    laeuft = true;
    jetzt = i;
    const nach = (ms, f) => W.setTimeout(f, ms);
    nach(VERSATZ.fenster, () => {
      if (i === 0) fensterZurueck(); else bildTauschen(flaeche.fenster, s.fenster, s, true);
      textTauschen(text.schirmName, (e) => { e.textContent = s.name; });
    });
    nach(VERSATZ.profil, () => {
      bildTauschen(flaeche.profil, s.reel, s, false);
      textTauschen(text.profilName, (e) => { e.textContent = s.name; });
      textTauschen(text.profilKat, (e) => { e.textContent = s.kategorie; });
    });
    nach(VERSATZ.reel, () => bildTauschen(flaeche.reel, s.reel, s, false));
    nach(VERSATZ.beitrag, () => {
      bildTauschen(flaeche.beitrag, s.fenster, s, false);
      textTauschen(text.beitragKopf, (e) => { e.textContent = s.name; });
      textTauschen(text.beitragText, (e) => zeilen(e, s.beitrag));
    });
    nach(VERSATZ.video, () => bildTauschen(flaeche.video, s.fenster, s, false));
    nach(VERSATZ.text, () => zeichen(i));
    nach(VERSATZ.video + BLENDE + 200, () => { laeuft = false; });
  }

  // ─── Takt ───
  const imBild = () => {
    const cs = getComputedStyle(wurzel);
    return cs.visibility === 'visible' && parseFloat(cs.opacity) > 0.6 && wurzel.getClientRects().length > 0;
  };
  const darf = () => !ruhig.matches && !sparen() && !angehalten() && !D.hidden && imBild() && !laeuft;
  let uhr = 0;
  function takt() {
    W.clearTimeout(uhr);
    if (darf()) {
      let n = (jetzt + 1) % SZENEN.length, versuche = 0;
      while (!bereit[n] && versuche++ < SZENEN.length) n = (n + 1) % SZENEN.length;
      if (bereit[n] && n !== jetzt) { zeigen(n); uhr = W.setTimeout(takt, FREI); return; }
    }
    uhr = W.setTimeout(takt, darf() ? FREI : 1200);
  }

  function los() {
    if (ruhig.matches || sparen()) return;
    vorladen();
    uhr = W.setTimeout(takt, ANFANG);
  }
  const start = () => W.setTimeout(los, 600);
  if (D.readyState === 'complete') start(); else W.addEventListener('load', start, { once: true });
})();
