/* ═══════════════ DIE FIGUR AUF DEN SEITEN (28.11.): Nexo ist frei auf jeder Seite unterwegs ═══════════════
   Quelle: haus/nexo-figur.js (die Figur) + diese Datei (der Lauf). Der Bau (bauen.mjs) setzt beide zu js/begleiter.js zusammen; makestudios.de und makerevenue.de bekommen dieselbe Datei
   (Kopie, siehe LIESMICH › „Der Begleiter auf den Seiten“). Nichts von Hand in der erzeugten Datei ändern.

   Was sie tut: fliegt nach dem Laden herein und BEGRÜSST einmal je Besuch (Sprechblase mit zwei Knöpfen, nach etwa 2,5 s, nie beim Tippen oder bei offenem Menü/Fenster). Danach lebt sie nach der UHR, nicht nach dem Scrollstand: alle 20 bis 40 s eine kleine Handlung
   (umsehen · Platz wechseln · kurz hervorschauen · auf einen Knopf der Seite zeigen; nie zweimal dieselbe hintereinander), ein Satz zu einem Abschnitt, der etwa 4 s im Bild steht, einmal ein Tipp nach 45 s ohne Eingabe, Schlaf nach 90 s. Sie bemerkt den Zeiger über einem
   Hauptknopf (nickt), ein startendes Video (schaut zu) und eine abgeschickte Anfrage (freut sich einmal). Fangspiel mit der Maus: Zweimal huscht sie weg, dann lässt sie sich fangen. Ein Klick (am Handy ein Tipp) öffnet die Tafel mit festen Fragen und den zwei Wegen der Seite.
   Kein Chat, keine Daten gehen irgendwohin. Der Besuch wird nur in sessionStorage gemerkt (Zustände der Figur); zu den anderen beiden Websites wandert ein kurzer Vermerk ?n=b1.w1.r1 mit, den die Zielseite liest und aus der Adresszeile räumt.
   Regeln: höchstens drei Sätze je Seite von selbst; in Formularen, bei offenem Menü oder Dialog schweigt sie; „ausruhen“ stellt alles ab (auch die Begrüßung auf Folgeseiten); Escape schließt jede Blase. Nach „Später“ kommt sie in diesem Besuch nie wieder von selbst mit Knöpfen.
   „Weniger Bewegung“: Sie steht still an ihrem Platz; die Begrüßung und die Fragen gibt es trotzdem (ruhig, ohne Flug). In der Fahrt des Hauses sitzt die Begrüßung am Begleiter der Fahrt (html[data-begleiter="haus"]).
   Paket 2 (N2, 29.11.): Die Tafel ist die Mitte (Führung starten · Was passt zu mir? · Frage tippen · feste Fragen · Wege). Führung = „Komm, ich zeig dir“ (Halte je Seite in nexo-inhalt.json › fuehrung, sonst über die Überschriften), Wegweiser in drei Fragen
   (nexo-inhalt.json › wegweiser), Fragen tippen (Suche in nexo-fragen.json, erzeugt vom Bau, erst beim ersten Öffnen des Eingabefelds geladen; Block „Suche“ weiter unten ist rein und testbar; ein späterer Chat ersetzt nur beantworten()).
   Anschlussstellen: window.nexoBegleiter = { blase({ text, knoepfe: [{ text, haupt, tun }], leiste, fest, name, zu(grund), aussen }), blaseWeg(), tafelOeffnen(), fuehrung(von) (Paket 2, false = keine Führung auf dieser Seite), hausFahrt (Paket 3), zustand (Z.get/Z.set), vermerk(href), lauf (Protokoll der Handlungen) }.

   Inhalt je Website: nexo-inhalt.json im Ordner dieses Skripts (titel, knopf, fragen[{frage, antwort, mehr{text, href}}], wege[{text, selektor, href, haupt}], ruhe[2], marken[Hosts der drei Websites], begruessung{name, text, ja, spaeter, wieder, nicht[Pfadteile ohne Begrüßung]}, impulse[{selektor, satz}], saetze{weg[2], gefangen, frage, zurueck, zeigen[{selektor, satz}]}).
   Einstellen am Skript-Tag: data-ton (1 violett · 3 orange · 4 blau) · data-unten / data-unten-handy (Abstand zum unteren Rand in px) · data-aus="1" (keine Figur) · data-begruessung="aus" (keine Begrüßung) ·
   data-meidet="selektor, …" (was unten im Weg stehen kann: feste Leiste, Laufband; ist so ein Element dort sichtbar, rückt sie darüber). Zum Vergleichen: ?begleiter=0.
   Alle Stile setzt das Skript über CSSOM (kein <style>, kein style-Attribut: verträgt sich mit style-src 'self'). */
(() => {
  const SKRIPT = document.currentScript, D = (SKRIPT && SKRIPT.dataset) || {}, root = document.documentElement;
  if (D.aus === '1' || new URLSearchParams(location.search).get('begleiter') === '0' || !window.requestAnimationFrame) return;
  let mx = 0, my = 0, zeigerAm = -1e9, aktivAm = 0, heldDa = false; // heldDa: Die große Figur einer Seite (.nexo-held) ist im Bild, dann bleibt die kleine unten rechts weg // der Zeiger (nur Maus) und die letzte Regung des Besuchers: einmal für alle Figuren
  const aktiv = () => { aktivAm = performance.now(); };
  addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse') { mx = e.clientX; my = e.clientY; zeigerAm = performance.now(); } aktiv(); }, { passive: true });
  addEventListener('touchstart', aktiv, { passive: true }); addEventListener('keydown', aktiv, { passive: true });

  /* ── Besuch merken (N1): nur Zustände der Figur, nur in sessionStorage (kein Cookie, nichts Persönliches). Felder: b begrüßt · w „Da bist du wieder“ gesagt · r ruht · g Frage-Satz gesagt · t Thema (Paket 2).
     Zu einer der anderen beiden Websites wandert ein kurzer Vermerk mit (?n=b1.w1.r1.t-reels): Die Zielseite liest ihn, übernimmt ihn und räumt ihn sofort aus der Adresszeile. ── */
  const Z = (() => {
    let z = {}; try { const j = JSON.parse(sessionStorage.getItem('nexo-z') || '{}'); if (j && typeof j === 'object' && !Array.isArray(j)) z = j; } catch (e) { /* ohne Speicher */ }
    return { get: (k) => z[k], set: (k, v) => { if (v === undefined || v === null || v === '') delete z[k]; else z[k] = String(v); try { sessionStorage.setItem('nexo-z', JSON.stringify(z)); } catch (e) { /* ohne Speicher */ } } };
  })();
  const VERMERK_FELDER = 'bwrt', WERT = /^[a-z0-9-]{1,24}$/;
  try {
    const u = new URL(location.href), n = u.searchParams.get('n');
    if (n !== null) {
      if (/^[a-z0-9.-]{1,60}$/.test(n)) for (const tok of n.split('.')) { const k = tok[0], v = tok.slice(1).replace(/^-/, ''); if (VERMERK_FELDER.includes(k) && WERT.test(v) && (k === 't' || v === '1')) Z.set(k, v); }
      u.searchParams.delete('n'); history.replaceState(history.state, '', u.pathname + u.search + u.hash);
    }
  } catch (e) { /* ohne Vermerk */ }
  const vermerkText = () => { const t = []; for (const k of 'bwr') if (Z.get(k) === '1') t.push(`${k}1`); const th = Z.get('t'); if (th && WERT.test(th)) t.push(`t-${th}`); return t.join('.'); };
  const MARKEN = []; // Hosts der drei Websites (nexo-inhalt.json › marken), gefüllt sobald der Inhalt da ist
  const lokal = (h) => /^(localhost|127\.0\.0\.1|\[::1\])$/.test(h);
  const andereMarke = (u) => { if (u.origin === location.origin || !/^https?:$/.test(u.protocol)) return false; const h = u.hostname.replace(/^www\./, ''); return lokal(location.hostname) ? lokal(u.hostname) || MARKEN.includes(h) : MARKEN.includes(h); };
  const WEGE_DER_ANWENDUNG = /^\/(erstgespraech|check|anfrage|newsletter|buchen|api)(\/|$)/; // dorthin nie ein Vermerk
  const mitVermerk = (href) => { try { const u = new URL(href, location.href), v = vermerkText(); if (!v || !andereMarke(u) || WEGE_DER_ANWENDUNG.test(u.pathname)) return href; u.searchParams.set('n', v); return u.href; } catch (e) { return href; } };
  const vermerkAnLink = (ev) => { const a = ev.target instanceof Element ? ev.target.closest('a[href]') : null; if (!a || !MARKEN.length) return; const neu = mitVermerk(a.href); if (neu !== a.href) a.href = neu; };
  document.addEventListener('click', vermerkAnLink, true); document.addEventListener('auxclick', vermerkAnLink, true); // in jeder Reihenfolge mit seite.js (Vorschau-Umbiegung auf die Ports): die hängt Pfad, Suche und Anker unverändert um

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
  /* ── Fragen tippen (N2): die Suche in den festen Antworten der Website. Reine Funktionen ohne Seite (Test: nexo/n2-werk/suche-test.mjs liest den Block zwischen den Marken).
     Abgleich nach Wortstämmen: Umlaute und ß werden gefaltet („fuer“ findet „für“), Füllwörter fallen weg, gleichbedeutende Wörter (Preis, Kosten …) zählen als ein Wort,
     bei längeren Wörtern gilt ein Tippfehler (ein Buchstabe, ab neun Buchstaben zwei) und ein gemeinsamer Wortanfang. Nichts wird gespeichert oder gesendet. ── */
  // <suche>
  const Suche = (() => {
    const falte = (s) => String(s).toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss').replace(/([aou])e/g, '$1');
    const woerter = (s) => falte(s).split(/[^a-z0-9]+/).filter(Boolean);
    const ENDEN = ['ungen', 'ung', 'keiten', 'keit', 'heiten', 'heit', 'lichen', 'licher', 'liche', 'lich', 'ern', 'en', 'er', 'es', 'em', 'et', 'e', 'n', 's', 't'];
    const stamm = (w) => { for (let r = 0; r < 4; r++) { const e = w.length >= 5 ? ENDEN.find((x) => w.endsWith(x) && w.length - x.length >= 4) : null; if (!e) break; w = w.slice(0, -e.length); } return w; };
    const STOPP = new Set(woerter('der die das den dem des ein eine einen einem einer eines und oder aber auch nicht kein keine keinen wie was wer wo wann warum wieso weshalb welche welcher welches welchen wenn dass ob ist sind war bin bist seid wird werden wurde kann kannst koennen koennt muss muessen soll sollen darf duerfen hat haben habe hast hatte mir mich mein meine meinen meinem meiner ich du er sie es wir ihr ihre ihren ihrem ihrer ihnen euch dich dir dein deine deinen uns sich zu zum zur von vom mit bei fuer auf aus nach ueber um an im in am ab bis noch nur schon ja nein bitte mal denn dann da hier dort gibt geben macht machen man einfach so sehr viel viele mehr gern gerne moechte moechten wuerde wuerden will wollen etwas alles alle sein seine seiner dies diese dieser dieses jetzt immer wirklich eigentlich eigene eigenen eigener unter vor durch ohne gegen oder'));
    const GRUPPEN = [
      ['preis', 'preise', 'kosten', 'kostet', 'teuer', 'honorar', 'gebuehr', 'gebuehren', 'euro', 'bezahlen', 'bezahlung', 'budget', 'angebotspreis', 'netto', 'rabatt'],
      ['website', 'homepage', 'webseite', 'webseiten', 'seite', 'seiten', 'webauftritt', 'internetseite', 'internetauftritt', 'onlineauftritt', 'webdesign'],
      ['video', 'videos', 'film', 'filme', 'clip', 'clips', 'dreh', 'videoproduktion', 'erklaervideo'],
      ['social', 'instagram', 'linkedin', 'tiktok', 'facebook', 'sozial', 'soziale', 'beitrag', 'beitraege', 'posts', 'post'],
      ['presse', 'medien', 'pr', 'oeffentlichkeitsarbeit', 'journalisten', 'kommunikation'],
      ['agent', 'agenten', 'ki', 'kuenstliche', 'intelligenz', 'automatisierung', 'automatisieren'],
      ['erstgespraech', 'kennenlernen', 'termin', 'beratung', 'gespraech', 'telefonat', 'beratungsgespraech'],
      ['vertrieb', 'verkauf', 'verkaufen', 'sales', 'akquise', 'kundengewinnung', 'neukunden'],
      ['dauer', 'lange', 'dauert', 'schnell', 'fertig', 'lieferzeit', 'wochen', 'zeitplan'],
      ['ablauf', 'laeuft', 'prozess', 'vorgehen', 'schritte', 'zusammenarbeit', 'vorgehensweise'],
      ['team', 'kevin', 'malin', 'dahinter', 'steckt', 'gruender', 'gruenderin', 'inhaber', 'ansprechpartner', 'arbeitet', 'projektleiter', 'mitarbeiter'],
      ['check', 'test', 'schnelltest', 'analyse', 'pruefen', 'bewertung'],
      ['event', 'events', 'veranstaltung', 'abend', 'netzwerk', 'netzwerken', 'netzwerkabend'],
      ['kontakt', 'erreichen', 'melden', 'anrufen', 'mail', 'email', 'schreiben', 'telefon', 'nachricht'],
      ['vertrag', 'vertraege', 'laufzeit', 'kuendigen', 'kuendigung', 'kuendbar', 'mindestlaufzeit'],
      ['crm', 'kundenverwaltung', 'kontaktverwaltung', 'kundendatenbank'],
    ];
    const KLASSE = new Map(); GRUPPEN.forEach((g, i) => { for (const w of g) KLASSE.set(stamm(falte(w)), `#${i}`); });
    const abstand = (a, b, max) => { if (Math.abs(a.length - b.length) > max) return max + 1; let v = Array.from({ length: b.length + 1 }, (_, j) => j);
      for (let i = 1; i <= a.length; i++) { const n = [i]; let kleinst = i; for (let j = 1; j <= b.length; j++) { const k = Math.min(v[j] + 1, n[j - 1] + 1, v[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); n.push(k); if (k < kleinst) kleinst = k; } if (kleinst > max) return max + 1; v = n; }
      return v[b.length]; };
    const KL_WOERTER = [...KLASSE.keys()].filter((w) => w.length >= 6);
    const schluessel = (text) => [...new Set(woerter(text).filter((w) => !STOPP.has(w) && (w.length > 1 || /\d/.test(w))).map((w) => { const s = stamm(w); let k = KLASSE.get(s); // ein Tippfehler in einem Wort einer Wortgruppe zählt wie das Wort (ab sechs Buchstaben, ein Fehler, ab neun zwei)
      if (!k && s.length >= 6) { const n = s.length >= 9 ? 2 : 1, g = KL_WOERTER.find((x) => abstand(s, x, n) <= n); if (g) k = KLASSE.get(g); } return k || s; }))];
    const bauen = (fragen) => { const dok = fragen.map((f) => ({ f, kf: new Set(schluessel(f.frage)), ka: new Set(schluessel(f.antwort || '')), sf: new Set(woerter(f.frage).filter((w) => !STOPP.has(w)).map(stamm)) })), df = new Map();
      for (const d of dok) for (const k of new Set([...d.kf, ...d.ka])) df.set(k, (df.get(k) || 0) + 1);
      return { dok, df, vokabel: [...df.keys()], n: dok.length }; };
    const gewicht = (x, k) => Math.log(1 + x.n / (x.df.get(k) || 0.5));
    /* Ergebnis: { art: 'leer' | 'keine' } oder { art: 'antwort', i } (klarer Treffer) oder { art: 'auswahl', liste: [i, …] } (bis zu drei Fragen). Treffer in der Frage zählen dreifach, in der Antwort einfach. */
    const suche = (x, text) => {
      const q = schluessel(String(text).slice(0, 160)), qs = woerter(String(text).slice(0, 160)).filter((w) => !STOPP.has(w)).map(stamm); if (!q.length || !x.n) return { art: 'leer' };
      const ahnlich = new Map(); for (const k of q) if (k.length >= 5 && !k.startsWith('#')) ahnlich.set(k, x.vokabel.filter((v) => v !== k && !v.startsWith('#') && ((Math.min(v.length, k.length) >= 5 && (v.startsWith(k) || k.startsWith(v))) || abstand(k, v, k.length >= 9 ? 2 : 1) <= (k.length >= 9 ? 2 : 1))));
      const wertung = x.dok.map((d, i) => { let s = 0, summe = 0, unscharf = false; const in_f = new Set();
        for (const k of q) { const g = gewicht(x, k); summe += g * 3; let w = d.kf.has(k) ? 3 : d.ka.has(k) ? 1 : 0; if (d.kf.has(k)) in_f.add(k);
          if (!w) for (const v of ahnlich.get(k) || []) { const u = d.kf.has(v) ? 2.4 : d.ka.has(v) ? 0.8 : 0; if (u > w) { w = u; unscharf = true; } if (d.kf.has(v)) in_f.add(v); }
          s += g * w; }
        const roh = qs.filter((w) => d.sf.has(w)).length;
        return { i, unscharf, anteil: in_f.size / q.length, p: summe ? (d.kf.size === q.length && in_f.size === q.length && roh ? 1.2 + 0.3 * (roh / Math.max(1, d.sf.size)) : (s / summe) * (0.85 + 0.15 * (in_f.size / Math.max(1, d.kf.size))) + 0.25 * (roh / Math.max(1, qs.length))) : 0 }; }).sort((a, b) => b.p - a.p || a.i - b.i); // kurze, genau passende Fragen vor langen, die das Wort nur streifen
      const [a, b] = wertung; if (!a || a.p < 0.34) return { art: 'keine' };
      if (a.p >= 0.66 && !a.unscharf && a.anteil >= 0.66 && (!b || b.p < a.p * 0.8 || a.p - b.p > 0.25)) return { art: 'antwort', i: a.i };
      return { art: 'auswahl', liste: wertung.filter((w) => w.p >= Math.max(0.34, a.p * 0.55)).slice(0, 3).map((w) => w.i) };
    };
    return { bauen, suche };
  })();
  // </suche>
  /* ── Die freie Figur ── */
  const STIL = `
.nexo-figur{position:fixed;left:0;top:0;z-index:39;pointer-events:none;opacity:0;will-change:transform,opacity}
.nexo-figur canvas{display:block;width:100%;height:100%}
.nexo-knopf{position:absolute;left:19%;top:19%;width:62%;height:62%;padding:0;border:0;border-radius:50%;background:transparent;cursor:pointer;pointer-events:auto;-webkit-tap-highlight-color:transparent}
.nexo-knopf:focus-visible{outline:2px solid var(--nexo-akzent);outline-offset:5px}
.nexo-blase{position:fixed;left:0;top:0;z-index:39;max-width:230px;padding:9px 13px;border-radius:14px 14px 4px 14px;background:#0B0C0F;color:#F6F4F0;font-family:inherit;font-size:14px;line-height:1.35;font-weight:600;letter-spacing:0;opacity:0;pointer-events:none;transition:opacity .25s ease;box-shadow:0 12px 30px -14px rgba(11,12,15,.55)}
.nexo-blase.links{border-radius:14px 14px 14px 4px}
.nexo-blase.da{opacity:1}
.nexo-btext{margin:0}
.nexo-blase.mit{box-sizing:border-box;z-index:60;width:min(320px,calc(100vw - 16px));max-width:none;padding:14px 14px 12px;border-radius:16px;background:#FCFBF9;color:#111316;border:1px solid rgba(17,19,22,.12);box-shadow:0 26px 64px -26px rgba(11,12,15,.5);font-size:15px;line-height:1.45;font-weight:500;text-align:left;pointer-events:auto}
.nexo-blase.mit:not(.da){visibility:hidden;transition:opacity .25s ease,visibility 0s linear .25s}
.nexo-blase.lose::after{display:none}
.nexo-blase.mit::after{content:'';position:absolute;left:calc(var(--nexo-pf,40px) - 6px);bottom:-7px;width:12px;height:12px;background:#FCFBF9;border:solid rgba(17,19,22,.12);border-width:0 1px 1px 0;transform:rotate(45deg)}
.nexo-bk{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.nexo-bk button{flex:1 1 auto;box-sizing:border-box;min-height:44px;margin:0;padding:10px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:#111316;font-family:inherit;font-size:15px;line-height:1.2;font-weight:700;text-align:center;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-bk button:hover{border-color:var(--nexo-akzent)}
.nexo-bk button.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-bk button:focus-visible{outline:2px solid #111316;outline-offset:2px}
@media (max-width:767px){.nexo-blase.mit{width:min(358px,calc(100vw - 16px));padding:11px 12px 10px;font-size:14px;line-height:1.36;border-radius:14px}.nexo-blase.mit .nexo-bk{margin-top:9px;gap:8px}.nexo-blase.mit .nexo-bk button{padding:8px 10px;font-size:14px}.nexo-leiste{margin-top:9px}.nexo-leiste button{padding:8px 11px;font-size:14px}}
.nexo-sr{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}
html[data-nexo-blase] .begleiter-blase{visibility:hidden}
@media (prefers-reduced-motion:reduce){.nexo-blase,.nexo-blase.mit:not(.da){transition:none}}
.nexo-tafel{position:fixed;z-index:61;right:16px;bottom:124px;box-sizing:border-box;width:364px;max-width:calc(100vw - 24px);max-height:min(calc(100vh - 190px),720px);overflow:auto;overscroll-behavior:contain;padding:18px 18px 10px;border-radius:18px;background:#FCFBF9;color:#111316;border:1px solid rgba(17,19,22,.12);box-shadow:0 26px 64px -26px rgba(11,12,15,.5);font-family:inherit;font-size:15px;line-height:1.45;letter-spacing:0;text-align:left;opacity:0;visibility:hidden;translate:0 8px;transition:opacity .2s ease,translate .25s ease,visibility 0s linear .25s}
.nexo-tafel.schmal{left:0;right:0;bottom:0;width:auto;max-width:none;max-height:88vh;max-height:88dvh;padding:26px 16px calc(14px + env(safe-area-inset-bottom));border-radius:22px 22px 0 0;border-width:1px 0 0;box-shadow:0 -18px 50px -20px rgba(11,12,15,.45);translate:0 28px}
.nexo-tafel.schmal::before{content:'';position:absolute;left:50%;top:9px;width:40px;height:4px;margin-left:-20px;border-radius:2px;background:rgba(17,19,22,.2)}
.nexo-tafel.offen{opacity:1;visibility:visible;translate:0 0;transition:opacity .2s ease,translate .25s ease}
.nexo-tafel *{box-sizing:border-box}
.nexo-titel{margin:0 36px 12px 0;font-size:18px;line-height:1.25;font-weight:700;color:inherit}
.nexo-zu{position:absolute;right:8px;top:8px;width:44px;height:44px;padding:0;border:0;border-radius:50%;background:transparent;color:inherit;font-family:inherit;font-size:24px;line-height:1;cursor:pointer}
.nexo-tafel.schmal .nexo-zu{top:14px}
.nexo-zu:hover{background:rgba(17,19,22,.08)}
.nexo-zu:focus-visible,.nexo-karte:focus-visible,.nexo-frage:focus-visible,.nexo-weg:focus-visible,.nexo-zurueck:focus-visible,.nexo-ruhe:focus-visible,.nexo-mehr:focus-visible,.nexo-eingabe button:focus-visible,.nexo-lz:focus-visible,.nexo-beenden:focus-visible{outline:2px solid #111316;outline-offset:2px}
.nexo-eingabe input:focus-visible{outline:2px solid #111316;outline-offset:1px;border-color:#111316}
.nexo-karten{display:grid;gap:8px;margin:0 0 12px}
.nexo-karte{display:block;width:100%;min-height:54px;margin:0;padding:9px 14px;border:1px solid rgba(17,19,22,.18);border-radius:12px;background:#fff;color:inherit;font-family:inherit;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-karte b{display:block;font-size:16px;line-height:1.25;font-weight:700}
.nexo-karte span{display:block;margin-top:2px;font-size:14px;line-height:1.35;font-weight:400;opacity:.78}
.nexo-karte:hover{border-color:var(--nexo-akzent)}
.nexo-karte.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-karte.haupt span{opacity:.95}
.nexo-formular{margin:0 0 12px}
.nexo-formular label{display:block;margin:0 0 6px;font-size:14px;line-height:1.3;font-weight:700}
.nexo-eingabe{display:flex;gap:8px}
.nexo-eingabe input{flex:1 1 auto;min-width:0;height:46px;margin:0;padding:0 12px;border:1px solid rgba(17,19,22,.34);border-radius:10px;background:#fff;color:#111316;font-family:inherit;font-size:16px;line-height:1.2;letter-spacing:0;text-transform:none}
.nexo-eingabe button{flex:0 0 auto;height:46px;min-width:46px;margin:0;padding:0 14px;border:1px solid #111316;border-radius:10px;background:#111316;color:#F6F4F0;font-family:inherit;font-size:15px;font-weight:700;letter-spacing:0;text-transform:none;cursor:pointer}
.nexo-ausgabe{margin-top:10px;font-size:15px;line-height:1.5}
.nexo-ausgabe:empty{display:none}
.nexo-ausgabe p{margin:0 0 8px}
.nexo-ausgabe .nexo-q{font-weight:700}
.nexo-abschnitt{margin:0 0 6px;font-size:13px;line-height:1.3;font-weight:700;letter-spacing:.04em;text-transform:uppercase;opacity:.66}
.nexo-liste{display:grid;gap:5px;margin:0 0 10px;padding:0;list-style:none}
.nexo-frage{display:block;width:100%;min-height:44px;margin:0;padding:10px 12px;border:1px solid rgba(17,19,22,.16);border-radius:10px;background:#fff;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:600;text-align:left;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-frage:hover{border-color:var(--nexo-akzent)}
.nexo-antwort{margin:0 0 10px;font-size:15px;line-height:1.5;color:inherit}
.nexo-mehr{display:inline-block;margin:0 0 12px;color:inherit;font-weight:700;text-decoration:underline;text-underline-offset:3px}
.nexo-zurueck{display:block;margin:0 0 10px;padding:8px 0;min-height:44px;border:0;background:none;color:inherit;font-family:inherit;font-size:14px;opacity:.8;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-schritt{margin:0 0 4px;font-size:13px;line-height:1.3;font-weight:700;opacity:.66}
.nexo-wege{display:grid;gap:8px;padding-top:12px;border-top:1px solid rgba(17,19,22,.12)}
.nexo-weg{display:flex;align-items:center;justify-content:center;width:100%;min-height:46px;margin:0;padding:11px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:inherit;font-family:inherit;font-size:15px;line-height:1.3;font-weight:700;text-align:center;text-decoration:none;text-transform:none;letter-spacing:0;cursor:pointer}
.nexo-weg.haupt{background:var(--nexo-akzent);border-color:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-weg:hover{border-color:var(--nexo-akzent)}
.nexo-ruhe{display:block;margin:4px auto 0;padding:10px 8px;min-height:44px;border:0;background:none;color:inherit;font-family:inherit;font-size:13px;opacity:.7;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-leiste{display:flex;align-items:center;gap:8px;margin-top:12px}
.nexo-leiste button{flex:0 0 auto;min-width:44px;min-height:44px;margin:0;padding:8px 14px;border-radius:10px;border:1px solid rgba(17,19,22,.24);background:transparent;color:#111316;font-family:inherit;font-size:15px;font-weight:700;letter-spacing:0;text-transform:none;cursor:pointer}
.nexo-leiste button:disabled{opacity:.4;cursor:default}
.nexo-leiste .nexo-lw{border-color:var(--nexo-akzent);background:var(--nexo-akzent);color:var(--nexo-akzent-text)}
.nexo-zaehler{flex:1 1 auto;text-align:center;font-size:14px;font-weight:700;opacity:.75}
.nexo-lz:focus-visible,.nexo-lw:focus-visible{outline:2px solid #111316;outline-offset:2px}
.nexo-beenden{display:block;margin:2px auto 0;min-height:44px;padding:8px 12px;border:0;background:none;color:#111316;font-family:inherit;font-size:14px;opacity:.78;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.nexo-licht{position:absolute;box-sizing:border-box;z-index:38;border:3px solid #111316;box-shadow:0 0 0 3px rgba(255,255,255,.92),0 6px 24px rgba(11,12,15,.25);border-radius:14px;opacity:0;pointer-events:none;transition:opacity .5s ease}
.nexo-licht.an{opacity:1}
@media (prefers-reduced-motion:reduce){.nexo-licht{transition:none}.nexo-tafel,.nexo-tafel.offen{transition:none}}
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
    const B = { HEREIN_AB: 900, FROH: 1500, SCHLAF_AB: 90000, TAKT: 30, TAKT_SCHLAF: 100, FANG: 2, FANG_NAH: 0.6, PLAN: [20000, 40000], ZEIGEN_MAX: 2, VERSTECK_ALLE: 70000, SAETZE_MAX: 3, IMPULS_ABSTAND: 12000, IMPULS_STEHT: 4000, GRUSS_AB: 2500, TIPP_AB: 45000 }; // PLAN: alle 20 bis 40 s eine kleine Handlung · SAETZE_MAX: höchstens so viele Sätze je Seite von selbst · IMPULS_STEHT: so lange muss ein Abschnitt im Bild stehen
    const sanft = (t) => { t = cl(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
    const el = (tag, klasse, text) => { const x = document.createElement(tag); if (klasse) x.className = klasse; if (text != null) x.textContent = text; return x; };
    const figur = el('div', 'nexo-figur'), knopf = el('button', 'nexo-knopf'), blase = el('div', 'nexo-blase'), tafel = el('div', 'nexo-tafel'), sage = el('div', 'nexo-sr');
    knopf.type = 'button'; knopf.setAttribute('aria-expanded', 'false'); knopf.hidden = true; c.setAttribute('aria-hidden', 'true'); blase.setAttribute('aria-hidden', 'true');
    sage.setAttribute('aria-live', 'polite'); sage.setAttribute('aria-atomic', 'true'); tafel.setAttribute('role', 'dialog'); tafel.id = 'nexo-tafel'; knopf.setAttribute('aria-controls', 'nexo-tafel');
    figur.append(c, knopf); const fs = figur.style, bs = blase.style;
    root.style.setProperty('--nexo-akzent', cols ? cols[2] : '#7C3AED'); root.style.setProperty('--nexo-akzent-text', TON === 3 ? '#111316' : '#fff');
    let S = 0, W = innerWidth, H = innerHeight;
    let sy = scrollY, syAlt = false; const syJetzt = () => { if (syAlt) { syAlt = false; sy = scrollY; } return sy; }; // Scrollstand: nur gelesen, wenn er gebraucht wird (offene Blase) und seit dem letzten Lesen gescrollt wurde, nie je Bild
    let blMass = null, blGen = 0, blTr = '', blPf = '', blLose = null, blLinks = null; // Maße der Blase (nur bei neuem Inhalt, Fenstergröße oder Schrift neu gemessen, nie je Bild) · letzte geschriebene Werte (Stil nur bei Änderung) · blGen zählt Inhalt und Fenstergröße (für die Zwischenspeicher der Seitenabfragen)
    const blaseNeuMessen = () => { blMass = null; blGen++; };
    const masse = () => { blaseNeuMessen(); S = schmal.matches ? 68 : 104; W = innerWidth; H = innerHeight; const dpr = Math.min(2, window.devicePixelRatio || 1);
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
    let engL = false, rollAm = 0, schwerAm = 0;
    const plaetze = () => (schmal.matches ? ['eckeR', 'eckeL'] : ['eckeR', 'eckeL', 'randR']).filter((x) => x !== 'eckeL' || !engL);
    if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', blaseNeuMessen); // eine nachgeladene Schrift ändert die Maße der Blase
    masse(); document.body.append(figur, tafel, sage); document.body.prepend(blase); // die Blase steht am Anfang des Dokuments: Wer mit Tab beginnt, erreicht ihre Knöpfe als Erstes (solange sie offen ist; sonst ist sie unsichtbar und nicht anwählbar)
    addEventListener('beforeprint', () => { fs.display = bs.display = 'none'; tafel.style.display = 'none'; }); addEventListener('afterprint', () => { fs.display = bs.display = ''; tafel.style.display = ''; });

    /* ── Inhalt je Website: nexo-inhalt.json neben diesem Skript (Tafel, Führung, Wegweiser, Fragen, Wege, kleine Sätze). Fehlt er, fliegt sie nur mit. ── */
    let I = null, offen = false, ruhe = Z.get('r') === '1', fragenLaden = null, takteAn = () => {};
    const tour = { halte: [], i: 0, an: false, pause: false, y: 0, kopf: 0, faehrt: false, faehrtT: 0, licht: null, lichtT: 0, fokus: '', fokusBis: 0, letzter: '' }; // Zustand der Führung
    const adresse = (href) => { try { return new URL(href, basis).href; } catch (e) { return href; } };
    /* Ziele als „marke:/pfad#anker“ (marke = innovation | studios | revenue, nexo-inhalt.json › ich/hosts/lokal): die eigene Website bekommt einen inneren Verweis, die anderen die volle Adresse (lokal der Port aus „lokal“). */
    const zielHref = (z) => { const m = /^([a-z]+):(\/.*)$/.exec(z || ''); if (!m) return adresse(z || '');
      if (m[1] === I.ich) return I.wurzel ? new URL(m[2], location.origin).href : adresse(`./${m[2].slice(1)}`);
      const host = (I.hosts || {})[m[1]], lok = lokal(location.hostname) && (I.lokal || {})[m[1]];
      return host || lok ? `${lok ? String(lok).replace(/\/+$/, '') : `https://${host}`}${m[2]}` : adresse(`./${m[2].slice(1)}`); };
    const TX = () => (I && I.tafel) || {};
    const hauptWeg = () => ((I && I.wege) || []).find((w) => w.haupt) || ((I && I.wege) || [])[0];
    const wegGehen = (w) => { const x = w.selektor ? [...document.querySelectorAll(w.selektor)].find((y) => y.getClientRects().length) || document.querySelector(w.selektor) : null; schliessen(); if (x) x.click(); else if (w.href) location.href = mitVermerk(adresse(w.href)); };
    const knopfLink = (text, href, haupt, tun) => { const a = el('a', `nexo-weg${haupt ? ' haupt' : ''}`, text); a.href = href; a.addEventListener('click', (e) => { if (tun) { e.preventDefault(); tun(); } else schliessen(); }); return a; };
    const karte = (t, tun, haupt) => { const b = el('button', `nexo-karte${haupt ? ' haupt' : ''}`); b.type = 'button'; b.append(el('b', '', t.titel)); if (t.text) b.append(el('span', '', t.text)); b.addEventListener('click', tun); return b; };
    const tafelKopf = () => { tafel.textContent = ''; tafel.setAttribute('aria-label', I.titel); tafel.setAttribute('aria-modal', 'false');
      const zu = el('button', 'nexo-zu', '×'); zu.type = 'button'; zu.setAttribute('aria-label', I.zu || 'Schließen'); zu.addEventListener('click', () => schliessen(true)); tafel.append(zu); };
    const zurueckKnopf = (tun) => { const z = el('button', 'nexo-zurueck', (I.tafel && I.tafel.zurueck) || I.zurueck || 'Zurück'); z.type = 'button'; z.addEventListener('click', tun); return z; };
    const erstesFokus = () => { const x = tafel.querySelector('.nexo-zurueck, .nexo-karte, .nexo-frage, .nexo-weg'); if (x) x.focus({ preventScroll: true }); };
    const wegeUndRuhe = () => {
      const wege = el('div', 'nexo-wege');
      for (const w of I.wege || []) { const k = el('button', `nexo-weg${w.haupt ? ' haupt' : ''}`, w.text); k.type = 'button'; k.addEventListener('click', () => wegGehen(w)); wege.append(k); }
      tafel.append(wege);
      if (!NEXO.reduced && I.ruhe) { const r = el('button', 'nexo-ruhe', I.ruhe[ruhe ? 1 : 0]); r.type = 'button'; r.addEventListener('click', () => { ruhe = !ruhe; Z.set('r', ruhe ? '1' : null); if (ruhe) Z.set('b', '1'); aktiv(); schliessen(true); }); tafel.append(r); }
    };

    /* ── Fragen tippen (N2, Konzept D): ein klar abgegrenzter Bereich. beantworten(eingabe) nimmt die Eingabe und liefert, was angezeigt wird; antwortZeigen() zeigt es. Ein späterer Chat ersetzt nur beantworten().
       Die Datei der festen Antworten (nexo-fragen.json) wird erst beim ersten Öffnen des Eingabefelds geladen. Nichts wird gespeichert oder gesendet. ── */
    const frageDatei = () => fragenLaden || (fragenLaden = fetch(adresse(I.fragenDatei || 'nexo-fragen.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && Array.isArray(j.fragen) && j.fragen.length) return { fragen: j.fragen, x: Suche.bauen(j.fragen) }; fragenLaden = null; return null; }).catch(() => { fragenLaden = null; return null; }));
    const beantworten = async (eingabe) => { const d = await frageDatei(); if (!d) return { art: 'fehler' }; const r = Suche.suche(d.x, eingabe);
      if (r.art === 'antwort') return { art: 'antwort', ...d.fragen[r.i] }; if (r.art === 'auswahl') return { art: 'auswahl', fragen: r.liste.map((i) => d.fragen[i]) }; return { art: r.art === 'leer' ? 'leer' : 'keine' }; };
    const antwortZeigen = (ort, r) => {
      const F = TX().frage || {}; ort.textContent = '';
      const eine = (f) => { ort.textContent = ''; ort.append(el('p', 'nexo-q', f.frage), el('p', '', f.antwort || F.keinKurz || ''));
        if (f.href) { const a = el('a', 'nexo-mehr', F.ganze || 'Zur ganzen Antwort'); a.href = adresse(f.href); a.addEventListener('click', () => schliessen()); ort.append(a); } };
      if (r.art === 'antwort') eine(r);
      else if (r.art === 'auswahl') { const l = el('ul', 'nexo-liste'); for (const f of r.fragen) { const li = el('li'), b = el('button', 'nexo-frage', f.frage); b.type = 'button'; b.addEventListener('click', () => eine(f)); li.append(b); l.append(li); } ort.append(el('p', '', F.treffer || ''), l); }
      else { ort.append(el('p', 'nexo-q', r.art === 'fehler' ? F.fehler : F.keine), el('p', '', F.keineWeiter || '')); const w = hauptWeg(), k = TX().kontakt;
        if (w) { const b = el('button', 'nexo-weg haupt', w.text); b.type = 'button'; b.addEventListener('click', () => wegGehen(w)); ort.append(b); }
        if (k) ort.append(knopfLink(k.text, adresse(k.href), false)); }
    };
    const formular = () => { const F = TX().frage || {}, f = el('form', 'nexo-formular'), l = el('label', '', F.label), zeile = el('div', 'nexo-eingabe'), inp = el('input'), b = el('button', '', F.senden), aus = el('div', 'nexo-ausgabe');
      l.htmlFor = inp.id = 'nexo-eingabe'; inp.type = 'text'; inp.maxLength = 120; inp.autocomplete = 'off'; inp.spellcheck = false; inp.placeholder = F.platzhalter || ''; inp.setAttribute('enterkeyhint', 'search'); inp.setAttribute('autocapitalize', 'off'); b.type = 'submit'; aus.setAttribute('aria-live', 'polite');
      inp.addEventListener('focus', () => { frageDatei(); }, { once: true }); // erst jetzt wird die Datei der Antworten geladen
      f.addEventListener('submit', async (e) => { e.preventDefault(); const t = inp.value.trim(); if (!t) { aus.textContent = ''; inp.focus(); return; } aus.textContent = F.suche || ''; const r = await beantworten(t); antwortZeigen(aus, r); aus.scrollIntoView({ block: 'nearest' }); });
      zeile.append(inp, b); f.append(l, zeile, aus); return f; };

    /* ── Wegweiser in drei Fragen (N2, Konzept C): Worum geht es · Vertiefung · Wie weit. Fragen, Ergebnisse und Ziele stehen in nexo-inhalt.json › wegweiser (Du bzw. Sie). Das Ergebnis merkt sie als Thema (Speicher t, im Vermerk t-…). ── */
    const wegweiserFrage = (n, antw) => { const W = I.wegweiser, Tx = W.texte || {}, q = n === 1 ? W.frage1 : n === 2 ? W.frage2[antw[0]] : W.frage3;
      tafelKopf(); tafel.append(zurueckKnopf(() => { if (n === 1) { tafelBauen(null); erstesFokus(); } else { wegweiserFrage(n - 1, antw.slice(0, n - 2)); erstesFokus(); } }), el('p', 'nexo-schritt', (Tx.schritt || 'Frage {n} von 3').replace('{n}', n)), el('p', 'nexo-titel', q.frage));
      const l = el('ul', 'nexo-liste'); for (const a of q.antworten) { const li = el('li'), b = el('button', 'nexo-frage', a.text); b.type = 'button';
        b.addEventListener('click', () => { const neu = [...antw.slice(0, n - 1), a.wert]; if (n === 1 && a.wert === 'offen') wegweiserErgebnis('offen', null, () => wegweiserFrage(1, [])); else if (n === 3) wegweiserErgebnis(neu[1], a.wert, () => wegweiserFrage(3, neu.slice(0, 2))); else wegweiserFrage(n + 1, neu); erstesFokus(); }); li.append(b); l.append(li); }
      tafel.append(l); };
    const wegweiserErgebnis = (key, stand, zurueck) => { const W = I.wegweiser, Tx = W.texte || {}, E = W.ergebnisse[key]; if (!E) return; if (WERT.test(key)) Z.set('t', key);
      tafelKopf(); tafel.append(zurueckKnopf(() => { zurueck(); erstesFokus(); }), el('p', 'nexo-schritt', Tx.ergebnis || ''));
      const satz = key === 'offen' ? Tx.offen : (stand === 'starten' ? Tx.starten : Tx.umsehen), ziel = E.ziel || '', gespr = E.gespraech || W.gespraech || '';
      tafel.append(el('p', 'nexo-titel', (satz || '').replace('{ansehen}', E.ansehen || E.name).replace('{thema}', E.thema || E.name)));
      const eigenesGespraech = gespr === `${I.ich}:${(hauptWeg() || {}).href}`; // das Erstgespräch der eigenen Website öffnet über deren Hauptknopf
      const wege = el('div', 'nexo-wege'), starten = stand === 'starten' || key === 'offen';
      const zielK = knopfLink((Tx.knopf || '{name}').replace('{name}', E.name), zielHref(ziel), !starten || key === 'offen'), gesprK = knopfLink(Tx.gespraech || 'Erstgespräch buchen', zielHref(gespr), starten && key !== 'offen', eigenesGespraech ? () => wegGehen(hauptWeg()) : null);
      wege.append(...(starten && key !== 'offen' ? [gesprK, zielK] : [zielK, gesprK])); tafel.append(wege);
      const neu = el('button', 'nexo-ruhe', Tx.neu || 'Von vorn'); neu.type = 'button'; neu.addEventListener('click', () => { wegweiserFrage(1, []); erstesFokus(); }); tafel.append(neu); };
    const wegweiserText = () => { const t = Z.get('t'), E = I.wegweiser && I.wegweiser.ergebnisse[t]; return E && I.wegweiser.texte && I.wegweiser.texte.weiter ? { titel: I.wegweiser.texte.weiter.replace('{name}', E.name), text: TX().wegweiser && TX().wegweiser.text } : TX().wegweiser; };

    /* Die Mitte der Tafel: Führung starten · Was passt zu mir? · Frage tippen, darunter die festen Fragen, die Wege der Seite und „ausruhen“. ansicht: null | { frage } (eine feste Frage mit Antwort). */
    const tafelBauen = (ansicht) => { tafelKopf();
      if (ansicht && ansicht.frage) { const frage = ansicht.frage;
        tafel.append(zurueckKnopf(() => { tafelBauen(null); const e = tafel.querySelector('.nexo-frage'); if (e) e.focus({ preventScroll: true }); }), el('p', 'nexo-titel', frage.frage), el('p', 'nexo-antwort', frage.antwort));
        if (frage.mehr) { const a = el('a', 'nexo-mehr', frage.mehr.text); a.href = adresse(frage.mehr.href); a.addEventListener('click', () => schliessen()); tafel.append(a); }
        sprichtBis = performance.now() + 1800; wegeUndRuhe(); return; }
      tafel.append(el('p', 'nexo-titel', I.titel));
      const karten = el('div', 'nexo-karten'), tx = TX(), halte = fuehrungHalte(), haus = hausMoeglich() && tx.haus; // ohne Führung für diese Seite fehlt die Karte; ohne Wegweiser auch; auf der Startseite steht an ihrer Stelle „Durchs Haus fahren“
      if (halte && tx.fuehrung) karten.append(karte(tx.fuehrung, () => { schliessen(); fuehrungStart('tafel'); }, true));
      if (haus) karten.append(karte(tx.haus, () => { schliessen(); hausStart('tafel'); }, true));
      if (I.wegweiser && tx.wegweiser) { const t = Z.get('t'); karten.append(karte(wegweiserText(), () => { if (t && I.wegweiser.ergebnisse[t]) wegweiserErgebnis(t, null, () => wegweiserFrage(1, [])); else wegweiserFrage(1, []); erstesFokus(); }, !halte && !haus)); }
      if (karten.children.length) tafel.append(karten);
      if (tx.frage) tafel.append(formular());
      if (I.fragen.length) { tafel.append(el('p', 'nexo-abschnitt', tx.fragenTitel || ''));
        const liste = el('ul', 'nexo-liste'); for (const f of I.fragen) { const li = el('li'), k = el('button', 'nexo-frage', f.frage); k.type = 'button'; k.addEventListener('click', () => { tafelBauen({ frage: f }); const z = tafel.querySelector('.nexo-zurueck'); if (z) z.focus({ preventScroll: true }); }); li.append(k); liste.append(li); }
        tafel.append(liste); }
      wegeUndRuhe();
    };
    let sprichtBis = 0, fang = 0, fangAm = 0, plan = 0;
    const oeffnen = () => { if (!I || offen) return; offen = true; root.dataset.nexoBlase = '1'; tafelBauen(null); hebR = heben(W - RAND() - S); if (schmal.matches) tafel.style.removeProperty('bottom'); else tafel.style.bottom = `${Math.round(UNTEN() + hebR + S + 6)}px`; tafel.classList.add('offen'); knopf.setAttribute('aria-expanded', 'true'); blaseWeg(); if (!NEXO.reduced) fliege('eckeR', 500); erstesFokus(); };
    function schliessen(fokus) { if (!offen) return; offen = false; if (!mitBlase) delete root.dataset.nexoBlase; tafel.classList.remove('offen'); knopf.setAttribute('aria-expanded', 'false'); fang = 0; plan = performance.now() + 6000; if (fokus && !imHaus()) knopf.focus({ preventScroll: true }); }
    knopf.addEventListener('click', () => (offen ? schliessen(true) : oeffnen()));
    addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (e.nexoKarte) return; if (mitBlase) blaseWeg('esc'); else if (offen) schliessen(true); }); // Haus-Fahrt: eine offene Karte schließt zuerst (haus.js), die Fahrt der Figur erst beim nächsten Escape
    addEventListener('pointerdown', (e) => { if (offen && !tafel.contains(e.target) && !figur.contains(e.target)) schliessen(); if (mitBlase && mitBlase.aussen && !blase.contains(e.target) && !figur.contains(e.target)) blaseWeg('aussen'); }, { passive: true });
    fetch(adresse('nexo-inhalt.json'), { credentials: 'same-origin' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.titel && Array.isArray(j.fragen)) { I = j; if (Array.isArray(j.marken)) for (const h of j.marken) if (typeof h === 'string' && /^[a-z0-9.-]+$/.test(h)) MARKEN.push(h.replace(/^www\./, '')); knopf.setAttribute('aria-label', j.knopf || j.titel); knopf.hidden = false; impulseBeobachten(); } }).catch(() => { /* ohne Inhalt: nur die Figur */ });

    /* ── Gemeinsames, auch für „weniger Bewegung“: wann Ruhe ist ── */
    const imFormular = () => { const x = document.activeElement; return !!x && x !== knopf && !tafel.contains(x) && !blase.contains(x) && (x.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(x.tagName)); };
    const sperreLesen = () => root.classList.contains('menue-offen') || root.classList.contains('dialog-offen') || !!document.querySelector('dialog[open]'); // Menü oder Dialog der Seite offen
    const sichtbarInSeite = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.top > 96 && r.bottom < H - 70 && r.left > 0 && r.right < W && sichtbar(x); };
    let formBild = false; // ein Formular steht im Bild
    const formLesen = () => { formBild = [...document.querySelectorAll('form')].some((f) => { if (tafel.contains(f)) return false; const r = f.getBoundingClientRect(); return r.height > 0 && r.bottom > H * 0.15 && r.top < H * 0.85 && sichtbar(f); }); };
    const ruheOrt = () => imFormular() || formBild; // in Formularen und beim Tippen redet sie nicht

    /* ── Impulse: Steht ein Abschnitt der Seite etwa vier Sekunden im Bild (und es wird nicht gescrollt), hat sie einen passenden Satz dazu (I.impulse[{selektor, satz}]); jeden nur einmal, zusammen mit den anderen Sätzen höchstens drei je Seite. ── */
    let impulsWartet = null, impulsAm = -1e9; const gesagt = new Set();
    const impulseBeobachten = () => { if (NEXO.reduced || !I.impulse || !('IntersectionObserver' in window)) return;
      const io = new IntersectionObserver((es) => { for (const e of es) { const x = e.target; clearTimeout(x.nexoT); x.nexoT = 0; if (impulsWartet === x && !e.isIntersecting) impulsWartet = null;
        if (e.isIntersecting && !gesagt.has(x)) x.nexoT = setTimeout(() => { x.nexoT = 0; if (!gesagt.has(x)) impulsWartet = x; }, B.IMPULS_STEHT); } }, { rootMargin: '-30% 0px -45% 0px' });
      for (const x of I.impulse) { const ziel = document.querySelector(x.selektor); if (ziel) { ziel.nexoSatz = x.satz; io.observe(ziel); } } };

    /* ── EINE Sprechblase (Baustein): Text und bis zu drei Knöpfe, sitzt an der sichtbaren Figur. Ohne Knöpfe ein kurzer Satz (verblasst von selbst, zählt zum Satz-Vorrat der Seite), mit Knöpfen bleibt sie, bis man wählt, Escape drückt,
       woanders tippt oder weit weiterscrollt. Vorlesen: Sätze über die unsichtbare Ansage (aria-live), die Blase mit Knöpfen als benannte Gruppe. Gebraucht von der Begrüßung; Paket 2 und 3 (Führung, Fragen, Haus-Fahrt) nehmen denselben Baustein:
       window.nexoBegleiter.blase({ text, knoepfe: [{ text, haupt, tun }], name, zu(grund), aussen }) · .blaseWeg() ── */
    let blaseBis = 0, mitBlase = null, saetzeN = 0;
    const satzFrei = () => saetzeN < B.SAETZE_MAX;
    const ansagen = (text) => { sage.textContent = ''; setTimeout(() => { sage.textContent = text; }, 60); };
    const blaseMit = (o) => {
      if (!o || !o.text) return false; if (mitBlase) blaseWeg('ersetzt');
      blase.textContent = ''; blase.classList.remove('links'); blLinks = false; blase.append(el('p', 'nexo-btext', o.text)); blaseNeuMessen();
      const kn = (o.knoepfe || []).slice(0, 3), bedienbar = kn.length > 0 || !!o.leiste; blase.classList.toggle('mit', bedienbar);
      if (bedienbar) {
        if (kn.length) { const reihe = el('div', 'nexo-bk');
          for (const k of kn) { const b = el('button', k.haupt ? 'haupt' : '', k.text); b.type = 'button'; b.addEventListener('click', () => { blaseWeg('knopf'); if (k.tun) k.tun(); }); reihe.append(b); }
          blase.append(reihe); }
        if (o.leiste) blase.append(o.leiste); // eigene Bedienleiste (Führung): ihre Knöpfe schließen die Blase nicht von selbst
        blase.setAttribute('role', 'group'); blase.setAttribute('aria-label', o.name || (I && I.titel) || ''); blase.removeAttribute('aria-hidden');
        mitBlase = { zu: o.zu, aussen: o.aussen !== false, fest: !!o.fest, frei: !!o.frei, pos: null, scroll: scrollY, t0: performance.now() }; hinwegAm = 0; hinweg = hinwegIst = 0; root.dataset.nexoBlase = '1'; blaseBis = 0; takteAn(); // die Sprechblase des Hauses (Fahrt) schweigt solange; fest: bleibt, bis man sie schließt (Führung)
      } else { blase.removeAttribute('role'); blase.removeAttribute('aria-label'); blase.setAttribute('aria-hidden', 'true'); }
      blaseNeuMessen(); ansagen(o.text); return true;
    };
    const blaseZeigen = (text, ms = 3600, reaktion = false) => { // ein kurzer Satz; reaktion: Antwort auf den Besucher (Fangspiel), zählt nicht zum Vorrat
      if (!text || offen || NEXO.reduced || mitBlase || (!reaktion && !satzFrei())) return false;
      if (!reaktion) saetzeN++; blaseMit({ text }); blase.classList.add('da'); blaseBis = performance.now() + ms; return true; };
    function blaseWeg(grund) {
      const m = mitBlase; blase.classList.remove('da'); blaseBis = 0;
      if (m) { mitBlase = null; if (!offen) delete root.dataset.nexoBlase; if (blase.contains(document.activeElement) && !knopf.hidden && !imHaus()) knopf.focus({ preventScroll: true }); if (m.zu) m.zu(grund || 'weg'); }
    }
    /* Die Blase mit Knöpfen sitzt über der Figur, bündig mit ihrer Seite, Pfeil auf sie. Läge sie dabei über einem Knopf, Verweis oder Feld der Seite (am Handy der Hauptknopf), rückt sie so weit nach oben, bis nichts mehr verdeckt ist (dann ohne Pfeil). */
    const BEDIENBAR = 'a[href], button, input, select, textarea, summary, [role="button"]'; let hinweg = 0, hinwegIst = 0, hinwegAm = 0, hinwegSchl = '';
    const HAUPT = (w) => ['a.knopf, button.knopf, a.cta, [data-buchen], button[type="submit"], input, textarea, select', ...((I && I.wege) || []).filter((x) => x.haupt).flatMap((x) => [x.selektor, x.href && !/["\\]/.test(x.href) ? `a[href^="${x.href}"]` : '']).filter(Boolean)].join(', '); // was als Hauptknopf der Seite zählt: die Hauptwege aus dem Inhalt und Formularfelder
    const versatz = (bx, by, bw, bh) => { const R = [], haupt = HAUPT();
      for (const x of document.querySelectorAll(BEDIENBAR)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || x.closest('[aria-hidden="true"], [inert]')) continue; const q = x.getBoundingClientRect(); if (q.width * q.height < 576 || q.bottom < 0 || q.top > H || q.right < 0 || q.left > W || !sichtbar(x)) continue; let h = false; try { h = x.matches(haupt); } catch (e) { /* ungültiger Selektor */ } R.push([q, h ? 100 : 1]); } // nur echte Bedienelemente: nicht die dekorativen (aria-hidden), nicht die winzigen Punkte
      const kosten = (v) => { let f = v * 0.3; for (const [q, g] of R) { const w = Math.min(bx + bw, q.right) - Math.max(bx, q.left), h = Math.min(by - v + bh, q.bottom) - Math.max(by - v, q.top); if (g > 1 ? w > -4 && h > -4 : w > 0 && h > 0 && (w * h) / (q.width * q.height) >= 0.25) f += g; } return f; }; // ein Hauptknopf zählt hundertfach (schon bei einer Berührung mit 4 px Rand), ein gewöhnlicher Verweis einfach (ab einem Viertel verdeckt), jeder Pixel Versatz 0,3
      let beste = 0, bestK = kosten(0); for (let v = 12; by - v >= 96; v += 12) { const k = kosten(v); if (k < bestK) { bestK = k; beste = v; } }
      return beste; };
    /* Haus-Fahrt (N3): Im Bild des Hauses suchen sich die Blasen der Fahrt ihren Platz selbst (mitBlase.frei): über, unter oder neben der Figur, dort, wo sie am wenigsten verdeckt: Schilder und Bedienelemente der Szene, den Text der Szene
       (Überschrift, Satz) und die Kopfzeile. Gerechnet wird höchstens alle 250 ms; dazwischen folgt die Blase der Figur starr (Versatz zur Figur). Ein Wechsel des Platzes braucht einen klaren Vorteil, damit sie nicht springt. */
    let hindSchl = '', hindAm = -1e9, hindR = null, hindOben = 0; // die Hindernisse der Szene hängen nicht vom Platz der Figur ab: neu abfragen nur bei neuem Scrollstand, neuer Fenstergröße oder neuem Inhalt der Blase, sonst höchstens einmal je Sekunde
    const hausHindernisse = () => { const jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}`; if (hindR && schl === hindSchl && jetzt - hindAm < 1000) return hindR; hindSchl = schl; hindAm = jetzt; const kopf = document.querySelector('.kopf'); hindOben = (kopf ? Math.max(0, kopf.getBoundingClientRect().bottom) : 0) + 6; return (hindR = hausHindernisseLesen()); };
    const hausHindernisseLesen = () => { const R = [], add = (q, g) => { if (q.width > 2 && q.height > 2 && q.bottom > 0 && q.top < H && q.right > 0 && q.left < W) R.push([q.left, q.top, q.right, q.bottom, g]); }; // g = wie ungern sie verdeckt wird: Überschrift 120 · Knopf oder Verweis 60 (kleine Punkte der Etagenleiste 15) · Satz 30 · Schild im Raum 35
      for (const x of document.querySelectorAll(`${BEDIENBAR}, .schild.da`)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x) || (!x.classList.contains('schild') && x.closest('[aria-hidden="true"], [inert]')) || !sichtbar(x)) continue; const q = x.getBoundingClientRect(); add(q, x.classList.contains('schild') ? 35 : q.width < 50 ? 15 : 60); }
      for (const x of document.querySelectorAll('.sz.an h1, .sz.an h2, .sz.an p')) { if (!x.getClientRects().length || !sichtbar(x)) continue; const r = document.createRange(); r.selectNodeContents(x); for (const q of r.getClientRects()) add(q, /^H[1-6]$/.test(x.tagName) ? 120 : 30); }
      return R; };
    const hausPlatz = (x, y, s, bw, bh) => {
      const R = hausHindernisse(), oben = hindOben, f = [x - s * 0.32, y - s * 0.32, x + s * 0.32, y + s * 0.32];
      const hx = [[x < W / 2 ? x - s / 2 : x + s / 2 - bw, 0], [x - s / 2, 1], [x + s / 2 - bw, 1], [x - bw / 2, 1]], seite = [[x - s / 2 - 10 - bw, 2], [x + s / 2 + 10, 2]], C = [];
      for (const [bx, p] of hx) { C.push([bx, y - s * 0.36 - bh - 6, p, true]); C.push([bx, y + s * 0.5 + 10, p + 4, false]); }
      for (const [bx, p] of seite) for (const [by, q] of [[y - bh / 2, 0], [y - s / 2, 1], [y + s / 2 - bh, 1]]) C.push([bx, by, p + q, false]);
      const bew = C.map(([bx0, by0, p, ob], k) => { const bx = cl(bx0, 8, W - bw - 8), by = cl(by0, oben, H - bh - 8); let n = 0; for (const [l, t, r, u, g] of R) if (bx < r && bx + bw > l && by < u && by + bh > t) n += g;
        if (bx < f[2] && bx + bw > f[0] && by < f[3] && by + bh > f[1]) n += 300; // nie über die Figur selbst: sie ist es, die spricht
        return { k, dx: bx - x, dy: by - y, oben: ob && Math.abs(by - by0) < 2, kost: n + p * 2 + (Math.abs(bx - bx0) + Math.abs(by - by0)) * 0.05 }; }).sort((a, b) => a.kost - b.kost);
      const alt = mitBlase && mitBlase.pos && bew.find((c) => c.k === mitBlase.pos.k);
      return alt && alt.kost <= bew[0].kost + 12 ? alt : bew[0]; };
    const blaseSetzen = (x, y, s = S) => { if (!blMass) blMass = [blase.offsetWidth, blase.offsetHeight]; const bw = blMass[0], bh = blMass[1];
      const stil = (tr, pf) => { if (tr !== blTr) { blTr = tr; bs.transform = tr; } if (pf !== blPf) { blPf = pf; bs.setProperty('--nexo-pf', pf); } }, kl = (k, an) => { if ((k === 'lose' ? blLose : blLinks) !== an) { if (k === 'lose') blLose = an; else blLinks = an; blase.classList.toggle(k, an); } };
      if (mitBlase && mitBlase.frei) { const jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}|${x.toFixed(0)}|${y.toFixed(0)}|${s.toFixed(0)}`; // Abfragen der Seite nur neu, wenn sich Scrollstand, Fenster, Inhalt der Blase oder der Platz der Figur geändert haben (sonst höchstens einmal je Sekunde)
        if (!mitBlase.pos || (jetzt - hinwegAm > 250 && (schl !== hinwegSchl || jetzt - hinwegAm > 1000))) { mitBlase.pos = hausPlatz(x, y, s, bw, bh); hinwegAm = jetzt; hinwegSchl = schl; }
        const p = mitBlase.pos, bx = cl(x + p.dx, 8, W - bw - 8), by = Math.max(8, y + p.dy); kl('lose', !p.oben); stil(`translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`, `${cl(x - bx, 24, bw - 24).toFixed(0)}px`); return; }
      if (mitBlase) {
        const bx = cl(x < W / 2 ? x - s / 2 : x + s / 2 - bw, 8, W - bw - 8), by0 = Math.max(8, y - s * 0.36 - bh - 6), jetzt = performance.now(), schl = `${syJetzt()}|${W}|${H}|${blGen}|${bx.toFixed(0)}|${by0.toFixed(0)}`;
        if (jetzt - hinwegAm > 250 && (!hinwegAm || schl !== hinwegSchl || jetzt - hinwegAm > 1000)) { const neu = versatz(bx, by0, bw, bh); if (!hinwegAm) hinwegIst = neu; hinweg = neu; hinwegAm = jetzt; hinwegSchl = schl; }
        hinwegIst += (hinweg - hinwegIst) * 0.25; if (Math.abs(hinweg - hinwegIst) < 0.5) hinwegIst = hinweg;
        kl('lose', hinwegIst > 20); stil(`translate3d(${bx.toFixed(0)}px,${(by0 - hinwegIst).toFixed(0)}px,0)`, `${cl(x - bx, 24, bw - 24).toFixed(0)}px`); return; }
      const links = x < W / 2; kl('links', links);
      const bx = cl(links ? x + s * 0.2 : x - s * 0.2 - bw, 6, W - bw - 6), by = Math.max(6, y - s * 0.36 - bh); stil(`translate3d(${bx.toFixed(0)}px,${by.toFixed(0)}px,0)`, blPf); };
    /* Wo sitzt die sichtbare Figur? Die eigene (unten rechts), im Haus der Begleiter der Fahrt (canvas#begleiter), auf Seiten mit großer Figur diese. null = gerade keine zu sehen. eigen: ihr Platz ist fest. */
    let ortAm = -1e9, ortWert = null, ortHaus = false;
    const ortFuerBlase = () => {
      if (NEXO.reduced) { if (imHaus()) return null; const p = platz('eckeR'); return { x: p.x, y: p.y, s: S, eigen: true }; }
      const von = (x) => { const r = x.getBoundingClientRect(); return r.width > 40 && r.right > 0 && r.left < W && r.bottom > 0 && r.top < H ? { x: r.left + r.width / 2, y: r.top + r.height / 2, s: r.width } : null; };
      if (imHaus() || heldDa) { // eine fremde Figur: ihr Ort höchstens alle 70 ms lesen (Layout-Abfragen), dazwischen der letzte Wert
        const jetzt = performance.now(), hh = imHaus(); if (jetzt - ortAm < 70 && ortHaus === hh && ortWert !== undefined) return ortWert; ortAm = jetzt; ortHaus = hh;
        if (hh) { const x = document.getElementById('begleiter'); return (ortWert = x && +getComputedStyle(x).opacity > 0.9 ? von(x) : null); }
        const x = [...document.querySelectorAll('canvas.nexo-held')].find((y) => { const r = y.getBoundingClientRect(); return r.bottom > 0 && r.top < H && r.width > 40; }); return (ortWert = x ? von(x) : null); }
      return a > 0.9 && da && !flug && !weg ? { x: px, y: py, s: S, eigen: true } : null;
    };
    const blaseFolgt = (now, gesperrt) => { // die Blase mit Knöpfen folgt der sichtbaren Figur; weg bei Menü/Dialog (kommt danach wieder), beim Weiterscrollen, nach 40 s
      if (!mitBlase) return; const o = ortFuerBlase();
      const warDa = blase.classList.contains('da');
      if (o && !gesperrt) { blaseSetzen(o.x, o.y, o.s); blase.classList.add('da'); } else blase.classList.remove('da');
      if (!warDa && o && !gesperrt && tour.an && !tour.fokus && document.activeElement === document.body && tour.letzter) { tour.fokus = tour.letzter; tour.fokusBis = now + 2000; } // die Blase war kurz weg (die Figur wechselte den Platz): der Fokus kehrt zurück
      if (o && !gesperrt && tour.fokus && blase.classList.contains('da')) { const x = blase.querySelector(tour.fokus); if (x && !x.disabled) { x.focus({ preventScroll: true }); if (document.activeElement === x || now > tour.fokusBis) { if (document.activeElement === x) tour.letzter = tour.fokus; tour.fokus = ''; } } else tour.fokus = ''; } // nach „Weiter“ steht der Fokus wieder auf der Bedienleiste
      if (mitBlase.fest) return; if (blase.contains(document.activeElement)) mitBlase.t0 = now; else if (Math.abs(syJetzt() - mitBlase.scroll) > H * 0.6 || now - mitBlase.t0 > 40000) blaseWeg('weg');
    };

    /* ── Anschlussstellen (Paket 2 und 3): „Zeig es mir“ ruft window.nexoBegleiter.fuehrung(von) bzw. auf der Startseite .hausFahrt(von); fehlt beides, öffnet sie die Tafel mit den Fragen. ── */
    const lauf = [], merke = (n) => { lauf.push([Math.round(performance.now()), n]); if (lauf.length > 60) lauf.shift(); }; // was sie getan hat (nur die Namen der Handlungen), zum Nachsehen: window.nexoBegleiter.lauf
    const API = window.nexoBegleiter = { lauf, fuehrung: null, hausFahrt: null, blase: blaseMit, blaseWeg: () => blaseWeg('api'), tafelOeffnen: () => oeffnen(), zustand: Z, vermerk: mitVermerk, hausSeite };
    const zeigeEsMir = (von) => { const f = hausSeite && typeof API.hausFahrt === 'function' ? API.hausFahrt : API.fuehrung; if (typeof f === 'function' && f(von) !== false) return; oeffnen(); };

    /* ── Die Führung (N2, Konzept B): „Komm, ich zeig dir“. Je Seite eine Liste von Halten (nexo-inhalt.json › fuehrung › seiten: Selektor des Abschnitts oder seiner Überschrift, ein bis zwei Sätze aus dem Text des Abschnitts);
       Seiten ohne eigene Liste bekommen eine allgemeine Führung über die Überschriften (Satz = die Überschrift), mit weniger als drei Überschriften gibt es keine. Ablauf je Halt: Die Seite fährt weich dorthin (Überschrift unter der Kopfzeile),
       die Überschrift wird kurz hervorgehoben, die Figur fliegt neben sie (am Handy bleibt sie unten), die Blase zeigt den Satz mit Zurück · „2 von 5“ · Weiter · Beenden. Scrollt oder tippt der Besucher selbst, hält die Führung an und bietet
       „Weiter führen“ an. Am Ende die zwei Wege. „Weniger Bewegung“: Sprünge statt Fahrten, keine Flüge. Auf der Startseite mit der Haus-Fahrt gibt es sie nicht (Paket 3). ── */
    const kopfVon = (x) => (/^H[1-6]$/.test(x.tagName) ? x : x.querySelector('h1, h2, h3') || x);
    const sauber = (t) => String(t || '').replace(/­/g, '').replace(/\s+/g, ' ').trim();
    function fuehrungHalte() {
      const F = I && I.fuehrung; if (!F || hausSeite || G_NICHT() || (F.ohne || []).some((p) => location.pathname.split('/').includes(p))) return null;
      const pfad = location.pathname.replace(/index\.html$/, ''), eigene = F.seiten && F.seiten[pfad];
      if (eigene) { const l = []; for (const h of eigene) { const x = document.querySelector(h.selektor); if (x && x.getClientRects().length) l.push({ x, satz: h.satz }); } return l.length ? l : null; }
      const l = [], gesehen = new Set();
      for (const h of document.querySelectorAll('main h2, #inhalt h2')) { const t = sauber(h.textContent); if (!t || gesehen.has(t) || h.closest('nav, footer, aside, details, [aria-hidden="true"], dialog') || !h.getClientRects().length) continue; gesehen.add(t); l.push({ x: h, satz: t }); if (l.length >= 8) break; }
      return l.length >= 3 ? l : null;
    }
    const docTop = (x) => { let y = 0; for (let k = x; k; k = k.offsetParent) y += k.offsetTop; return y; }; // Lage im Dokument ohne Verschiebungen durch Einblend-Bewegungen der Seite (sonst landet die Überschrift nach dem Einblenden unter der Kopfzeile)
    const kopfUnten = () => { let u = 0; const fest = (k) => { const p = getComputedStyle(k).position; return p === 'fixed' || p === 'sticky'; }; // unterer Rand der festen Kopfzeile (auch wenn sie nur aus einzelnen Teilen besteht, die nicht die ganze Breite füllen)
      for (const k of document.querySelectorAll('header, [role="banner"], .kopf, nav')) { if (figur.contains(k) || tafel.contains(k) || blase.contains(k) || !fest(k)) continue; const r = k.getBoundingClientRect(); if (r.top <= 24 && r.bottom > 24 && r.height < H * 0.3 && sichtbar(k)) u = Math.max(u, r.bottom); }
      for (const px of [W * 0.5, W * 0.2, W * 0.8]) for (const x of document.elementsFromPoint(px, 6)) { if (figur.contains(x) || blase.contains(x) || tafel.contains(x)) continue; for (let k = x; k && k !== document.body; k = k.parentElement) if (fest(k)) { u = Math.max(u, k.getBoundingClientRect().bottom); break; } }
      return Math.min(u, H * 0.3); };
    /* Hervorhebung: ein Rahmen (eigenes Element, keine Änderung an der Seite) um den Text der Überschrift, der sich nach etwa zweieinhalb Sekunden ausblendet. */
    const lichtWeg = () => { clearTimeout(tour.lichtT); if (tour.licht) { tour.licht.remove(); tour.licht = null; } };
    const lichtAn = (k) => { lichtWeg(); const r = document.createRange(); r.selectNodeContents(k); const q = r.getBoundingClientRect(); if (!q.width || !q.height) return;
      const d = el('div', 'nexo-licht'), st = d.style, rand = 10; st.left = `${Math.round(q.left + scrollX - rand)}px`; st.top = `${Math.round(q.top + scrollY - rand)}px`; st.width = `${Math.round(q.width + 2 * rand)}px`; st.height = `${Math.round(q.height + 2 * rand)}px`;
      d.setAttribute('aria-hidden', 'true'); document.body.append(d); tour.licht = d; requestAnimationFrame(() => d.classList.add('an')); tour.lichtT = setTimeout(() => { d.classList.remove('an'); tour.lichtT = setTimeout(lichtWeg, 700); }, 2400); };
    /* Die Bedienleiste der Führung und der Haus-Fahrt: Zurück · „2 von 5“ · Weiter, darunter Beenden. gehen(k) führt zum Halt k (auch hinter den letzten: dann der Schluss). */
    const leisteBauen = (i, n, F, gehen) => {
      const leiste = el('div', 'nexo-leiste'), zur = el('button', 'nexo-lz', F.zurueck), mitte = el('span', 'nexo-zaehler', F.zaehler.replace('{n}', i + 1).replace('{m}', n)), weiter = el('button', 'nexo-lw', F.weiter), ende = el('button', 'nexo-beenden', F.ende);
      zur.type = weiter.type = ende.type = 'button'; zur.disabled = i === 0; mitte.setAttribute('role', 'status');
      zur.addEventListener('click', () => { gehen(i - 1); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }); weiter.addEventListener('click', () => { gehen(i + 1); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }); ende.addEventListener('click', () => fuehrungAus());
      leiste.append(zur, mitte, weiter); const wrap = el('div'); wrap.append(leiste, ende); return wrap;
    };
    const FX = () => (tour.haus ? { ...I.fuehrung, ...I.fuehrung.haus } : I.fuehrung); // die Texte der laufenden Führung: bei der Haus-Fahrt die eigenen über denen der Seiten
    const anhalten = () => { if (!tour.an || tour.pause) return; tour.pause = true; tour.faehrt = false; clearTimeout(tour.faehrtT); lichtWeg(); const F = FX();
      blaseMit({ text: F.pause, name: F.gruppe, fest: true, aussen: false, knoepfe: [{ text: F.weiterFuehren, haupt: true, tun: () => (tour.haus ? hausGehen(tour.i) : haltGehen(tour.i)) }, { text: F.ende, tun: () => fuehrungAus() }], frei: !!tour.haus, zu: tourZu }); tour.fokus = 'button'; tour.fokusBis = performance.now() + 4000;
      };
    const tourZu = (g) => { if (g !== 'ersetzt' && g !== 'knopf') fuehrungAus(); };
    const auf = (e) => !blase.contains(e.target) && !figur.contains(e.target) && !tafel.contains(e.target);
    const lauscher = [['wheel', (e) => { if (auf(e)) anhalten(); }], ['touchmove', (e) => { if (auf(e)) anhalten(); }], ['pointerdown', (e) => { if (auf(e)) anhalten(); }],
      ['keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(e.key) && auf(e) && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test((e.target && e.target.tagName) || '')) anhalten(); }],
      ['click', (e) => { if (tour.haus && auf(e)) anhalten(); }], // Haus-Fahrt: ein Tipp in den Raum, ein Knopf oder eine Karte der Szene (auch mit der Tastatur geöffnet) übernimmt das Steuer
      ['scroll', () => { if (!tour.faehrt && Math.abs(scrollY - tour.y) > 80) anhalten(); }]];
    function fuehrungAus() { if (!tour.an) return; tour.an = false; tour.letzter = ''; clearTimeout(tour.faehrtT); lichtWeg(); for (const [n, f] of lauscher) removeEventListener(n, f, true); if (mitBlase) blaseWeg('tour'); tour.haus = false; delete root.dataset.nexoFuehrt; plan = performance.now() + 8000; }
    function fuehrungStart(von) { const h = fuehrungHalte(); if (!h) return false; if (tour.an) fuehrungAus(); if (offen) schliessen(); blaseWeg('tour');
      Object.assign(tour, { halte: h, i: 0, an: true, pause: false, kopf: kopfUnten() }); merke('fuehrung'); for (const [n, f] of lauscher) addEventListener(n, f, { capture: true, passive: true }); haltGehen(0); return true; }
    function haltGehen(i) { const F = I.fuehrung, h = tour.halte[i]; if (!h) return fuehrungSchluss(); if (!document.contains(h.x)) { tour.halte = fuehrungHalte() || []; if (!tour.halte[i]) return fuehrungSchluss(); }
      const x = tour.halte[i].x, k = kopfVon(x); tour.i = i; tour.pause = false; tour.kopf = kopfUnten(); lichtWeg();
      const ziel = Math.max(0, Math.round(docTop(k) - tour.kopf - 84)), weit = Math.abs(ziel - scrollY) > H * 2.5, sanftFahrt = !NEXO.reduced && !weit && Math.abs(ziel - scrollY) > 4;
      tour.y = ziel; tour.faehrt = true; clearTimeout(tour.faehrtT); scrollTo({ top: ziel, behavior: sanftFahrt ? 'smooth' : 'instant' });
      tour.faehrtT = setTimeout(() => { const n = Math.max(0, Math.round(docTop(k) - tour.kopf - 84)); if (tour.an && !tour.pause && Math.abs(n - scrollY) > 24 && Math.abs(n - scrollY) < 400) { tour.y = n; scrollTo({ top: n, behavior: 'instant' }); } tour.faehrt = false; tour.y = scrollY; tour.lichtT = setTimeout(() => { if (tour.an && !tour.pause && tour.i === i) lichtAn(k); }, 550); }, sanftFahrt ? 1350 : 260); // nach der Fahrt einmal nachmessen (nachgeladene Bilder schieben die Überschrift), dann der Rahmen
      if (!NEXO.reduced && da) { const r = k.getBoundingClientRect(); schauZu = { x: r.left + r.width / 2, y: Math.max(40, r.top + r.height / 2), bis: performance.now() + 1800 }; m.hopV = 2; } // die Figur schaut zur Überschrift und hüpft
      const wrap = leisteBauen(i, tour.halte.length, F, haltGehen); // die Leiste und darunter „Beenden“
      blaseMit({ text: tour.halte[i].satz, name: F.gruppe, fest: true, aussen: false, leiste: wrap, zu: tourZu }); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000;
    }
    function fuehrungSchluss() { const F = I.fuehrung; tour.an = false; clearTimeout(tour.faehrtT); lichtWeg(); for (const [n, f] of lauscher) removeEventListener(n, f, true);
      const w = (I.wege || []).slice(0, 2); blaseMit({ text: F.schluss, name: F.gruppe, knoepfe: [...w.map((x, j) => ({ text: x.text, haupt: j === 0, tun: () => wegGehen(x) })), { text: F.fertig }].slice(0, 3), zu: () => {} });
      plan = performance.now() + 9000; }
    API.fuehrung = (von) => fuehrungStart(von);

    /* ── Die Fahrt durch das Haus von selbst (N3, Konzept E): Auf der Startseite fährt die Figur Besucher von Halt zu Halt (Empfang, drei Etagen, Dach) und sagt an jedem einen Satz (nexo-inhalt.json › fuehrung › haus › saetze, ein Satz je Szene
       in der Reihenfolge der Fahrt). Gefahren wird mit der vorhandenen Bewegung des Hauses (window.hausSteuer, gesetzt von haus/haus.js: zu(i) = dieselbe Fahrt wie die Pfeiltasten, stand(i), ort(), karteOffen(), n); es gibt keine zweite Kamera.
       Am Halt bleibt sie stehen: Zurück · „2 von 5“ · Weiter · Beenden (derselbe Baustein wie die Führung), sie fährt nie von selbst weiter. Scrollen, Tippen in den Raum, eine Karte oder eine Taste der Haus-Bedienung übernimmt das Steuer
       (die Lauscher der Führung): „Weiter fahren“ setzt fort. Beenden und Escape beenden (die Fahrt bleibt, wo sie ist; Escape markiert das Ereignis, damit haus.js nicht zusätzlich „Fahrt überspringen“ auslöst). Solange sie läuft, schweigt die
       eigene Sprechblase der Fahrt (html[data-nexo-fuehrt]). „Weniger Bewegung“: Sprung von Halt zu Halt. ── */
    const HS = () => (hausSeite && window.hausSteuer) || null;
    const hausMoeglich = () => { const h = I && I.fuehrung && I.fuehrung.haus, s = HS(); return !!(h && s && Array.isArray(h.saetze) && h.saetze.length === s.n && h.saetze.every((x) => typeof x === 'string' && x)); };
    function hausStart(von, ab) { if (!hausMoeglich()) return false; if (tour.an) fuehrungAus(); if (offen) schliessen(); blaseWeg('tour');
      const i = ab != null ? ab : HS().ort(); Object.assign(tour, { halte: I.fuehrung.haus.saetze, i, an: true, pause: false, haus: true, faehrt: false, y: scrollY }); root.dataset.nexoFuehrt = '1';
      merke('hausfahrt'); for (const [n, f] of lauscher) addEventListener(n, f, { capture: true, passive: true }); hausGehen(i); return true; }
    function hausGehen(i) { if (!tour.an || !tour.haus) return; if (i >= tour.halte.length) return hausSchluss(); i = Math.max(0, i);
      tour.i = i; tour.pause = false; tour.faehrt = true; blaseWeg('ersetzt'); // unterwegs schweigt die Blase, am Halt sagt sie den Satz
      const s = HS(); if (!s) return fuehrungAus(); s.zu(i); hausWarten(i); }
    function hausWarten(i) { const s = HS(); if (!s || !tour.an || !tour.haus || tour.i !== i || tour.pause || !tour.faehrt) return; const z = s.stand(i); // 0 = es fährt noch · 1 = angekommen · -1 = die Fahrt ist woanders zu Ende (jemand hat sie übernommen)
      if (z === 0) { requestAnimationFrame(() => hausWarten(i)); return; } if (z === 1) hausAnkunft(i); else anhalten(); }
    function hausAnkunft(i) { const F = FX(); tour.faehrt = false; tour.y = scrollY; merke('haushalt');
      blaseMit({ text: tour.halte[i], name: F.gruppe, fest: true, aussen: false, frei: true, leiste: leisteBauen(i, tour.halte.length, F, hausGehen), zu: tourZu }); tour.fokus = '.nexo-lw'; tour.fokusBis = performance.now() + 4000; }
    function hausSchluss() { const F = FX(); tour.an = false; tour.haus = false; tour.faehrt = false; delete root.dataset.nexoFuehrt; for (const [n, f] of lauscher) removeEventListener(n, f, true);
      const w = (I.wege || []).slice(0, 2); blaseMit({ text: F.schluss, name: F.gruppe, frei: true, knoepfe: [...w.map((x, j) => ({ text: x.text, haupt: j === 0, tun: () => wegGehen(x) })), { text: F.nochmal, tun: () => hausStart('neu', 0) }].slice(0, 3), zu: () => {} });
      plan = performance.now() + 9000; }
    addEventListener('keydown', (e) => { if (e.key !== 'Escape' || !tour.an || !tour.haus || document.querySelector('dialog[open]')) return; const s = HS(); if (s && s.karteOffen()) { e.nexoKarte = true; return; } e.nexoAus = true; fuehrungAus(); }, true); // vor haus.js: Escape beendet die Fahrt der Figur, nicht die Fahrt des Hauses
    API.hausFahrt = (von) => hausStart(von);

    /* ── Die Begrüßung: einmal je Besuch, wenn die Figur zu sehen ist (frühestens nach 2,5 s), nie beim Tippen oder bei offenem Menü/Fenster. Text und Knöpfe: nexo-inhalt.json › begruessung. ── */
    const G_NICHT = () => ((I && I.begruessung && I.begruessung.nicht) || []).some((x) => location.pathname.split('/').includes(x)); // Seiten ohne Begrüßung (Rechtstexte)
    let gruss = !Z.get('b') && !ruhe && D.begruessung !== 'aus' ? { x: 0, y: 0, t: 0 } : null, wiederOffen = Z.get('b') === '1' && !Z.get('w') && !ruhe;
    const grussZeigen = () => {
      const G = I.begruessung; gruss = null; Z.set('b', '1');
      blaseMit({ text: G.text, name: G.name || I.titel, knoepfe: [{ text: G.ja, haupt: true, tun: () => zeigeEsMir('begruessung') }, { text: G.spaeter }], zu: () => { plan = performance.now() + 12000; } });
      m.hopV = 2.4; sprichtBis = performance.now() + 2200; merke('gruss');
    };
    const grussBereit = (now, gesperrt) => {
      if (!gruss || !I || !I.begruessung || mitBlase || offen || document.hidden || now < B.GRUSS_AB || gesperrt || imFormular()) return;
      if (G_NICHT()) { gruss = null; return; }
      const o = ortFuerBlase(); if (!o) { gruss.t = 0; return; }
      if (!o.eigen) { if (!gruss.t || Math.hypot(o.x - gruss.x, o.y - gruss.y) > 1.5) { gruss.x = o.x; gruss.y = o.y; gruss.t = now; return; } if (now - gruss.t < 300) return; } // eine fremde Figur (Haus, große Figur) muss einen Augenblick stillstehen
      grussZeigen();
    };

    /* „Weniger Bewegung“: ein Standbild an ihrem Platz; die Fragen lassen sich trotzdem öffnen. */
    if (NEXO.reduced) {
      const still = () => { masse(); hebR = heben(W - RAND() - S); const p = platz('eckeR'); male(); fs.transform = `translate3d(${(p.x - S / 2).toFixed(0)}px,${(p.y - S / 2).toFixed(0)}px,0)`; fs.opacity = imHaus() ? '0' : '1'; };
      still(); schmal.addEventListener('change', still); let warte = 0; const spaeter = () => { if (!warte) warte = setTimeout(() => { warte = 0; still(); }, 300); };
      addEventListener('scroll', spaeter, { passive: true }); addEventListener('resize', spaeter, { passive: true });
      let takt = 0; const taktFn = () => { const now = performance.now(), g = sperreLesen(); grussBereit(now, g); blaseFolgt(now, g); if ((!gruss && !mitBlase) || (now > 60000 && !mitBlase)) { clearInterval(takt); takt = 0; } };
      takteAn = () => { if (!takt) takt = setInterval(taktFn, 300); }; takteAn(); // die Begrüßung und die Führung gibt es auch ohne Bewegung, ruhig und ohne Flug; jede neue Blase startet den Takt wieder
      return;
    }

    /* ── Der Lauf: Sie ist frei auf der Seite unterwegs (hängt nicht am Scrollen). Alle paar Sekunden tut sie etwas: umsehen, den Platz wechseln, sich verstecken und woanders wiederkommen,
       auf einen Knopf der Seite zeigen. Kommt der Zeiger nah, huscht sie weg (zweimal), dann lässt sie sich fangen: Ein Klick öffnet die Fragen. Am Handy öffnet ein Tipp sofort.
       Sie drängt sich nie auf: Die Tafel öffnet nur der Besucher; in Formularen, bei offenem Menü oder Dialog und in der Fahrt des Hauses hält sie sich zurück; „ausruhen“ stellt alles ab. ── */
    let px = W + S, py = H - UNTEN() - S / 2, flug = null, t0 = 0, alt = 0, a = 0, da = false, raf = 0, trAlt = '', opAlt = '0';
    let zustand = 'idle', seit = 0, frohBis = 0, gemalt = 0, blick = [0, 0], blickBis = 0, lidAm = 0, lider = [], zeigN = 0, versteckAm = 0, ankerBis = 0, weg = false, wiederAm = 0, gefragt = Z.get('g') === '1', zurueck = false;
    let zuletzt = '', umsehen = null, schauZu = null, nickAm = -1e9, tippGesagt = false, tippEingabe = -1, gefreut = false;
    function fliege(nach, dauer = 1300, dann = null, ziel = null) { ort = nach; if (nach !== 'anker' && nach !== 'neben') anker = null; flug = { x0: px, y0: py, t0: performance.now(), dauer, dann, ziel, bogen: rand(-0.12, 0.12) }; }
    let sperre = false, sperreAm = 0; // Menü oder Dialog der Seite offen: Sie blendet aus
    const gesagtZ = new Set(); // welche Zeige-Sätze schon dran waren: keiner kommt zweimal
    const zeigZiel = () => { if (!I || !I.saetze) return null; for (const z of I.saetze.zeigen || []) { if (gesagtZ.has(z)) continue; const x = [...document.querySelectorAll(z.selektor)].find(sichtbarInSeite); if (x) return [z, x]; } return null; }; // ein Knopf der Seite, auf den sie zeigen kann
    const zeigen = (now, z) => { zeigN++; gesagtZ.add(z[0]); anker = z[1]; ankerBis = now + 6200; fliege('anker', 1200, () => { frohBis = performance.now() + B.FROH; m.hopV = 3; blaseZeigen(z[0].satz, 4200); }); };
    /* Die kleine Handlung alle 20 bis 40 Sekunden, nach der Uhr: umsehen · Platz wechseln · kurz hervorschauen · auf einen Knopf zeigen · (ohne Begrüßung) einmal fragen. Nie zweimal dieselbe hintereinander (zuletzt). */
    const tun = (now) => {
      plan = now + rand(B.PLAN[0], B.PLAN[1]);
      if (ort !== 'eckeR' && ort !== 'eckeL' && ort !== 'randR') return;
      const ruhig = ruheOrt(), z = !ruhig && satzFrei() && zeigN < B.ZEIGEN_MAX && now - t0 > 12000 ? zeigZiel() : null;
      const frei = { umsehen: true, platz: plaetze().length > 1, hervor: now - versteckAm > B.VERSTECK_ALLE && now - t0 > 15000, zeigen: !!z, frage: !!I && !!I.saetze && !gefragt && !Z.get('b') && !ruhig && satzFrei() && now - t0 > 20000 };
      const liste = Object.keys(frei).filter((k) => frei[k] && k !== zuletzt); if (!liste.length) return;
      const wahl = liste[Math.floor(Math.random() * liste.length)]; zuletzt = wahl; merke(wahl);
      if (wahl === 'umsehen') umsehen = { bis: now + 2600, n: Math.random() < 0.5 ? 0 : 1 };
      else if (wahl === 'platz') { const andere = plaetze().filter((x) => x !== ort); fliege(andere[Math.floor(Math.random() * andere.length)], rand(1300, 1900)); }
      else if (wahl === 'hervor') { versteckAm = now; weg = true; wiederAm = now + rand(2600, 5200); fliege(ort, 650, null, { x: px, y: H + S }); }
      else if (wahl === 'zeigen') zeigen(now, z);
      else { gefragt = true; Z.set('g', '1'); blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    const tipp = (now) => { // nach 45 s ohne Eingabe: ein Tipp zur Seite (aus den Inhalten), danach Ruhe, bis wieder etwas geschieht
      tippGesagt = true; tippEingabe = aktivAm; zuletzt = 'tipp'; merke('tipp'); const z = zeigZiel();
      if (z) zeigen(now, z); else if (I.saetze && I.saetze.frage && !gefragt) { gefragt = true; Z.set('g', '1'); blaseZeigen(I.saetze.frage, 5200); m.hopV = 2.4; }
    };
    /* Was sie bemerkt: den Zeiger über einem Hauptknopf (schaut hin, nickt), ein Video, das startet (schaut zu), eine abgeschickte Anfrage oder Buchung (freut sich einmal). */
    const hinschauen = () => da && !offen && !mitBlase && !ruhe && !weg && !flug;
    document.addEventListener('pointerover', (e) => { if (e.pointerType !== 'mouse' || !hinschauen()) return; const x = e.target instanceof Element ? e.target.closest('a.knopf, button.knopf, a.cta, a[data-buchen], button[data-buchen]') : null; const now = performance.now();
      if (!x || figur.contains(x) || tafel.contains(x) || blase.contains(x) || now - nickAm < 20000) return; nickAm = now; const r = x.getBoundingClientRect(); schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 1600 }; m.hopV = 1.8; }, { passive: true });
    document.addEventListener('play', (e) => { if (!(e.target instanceof HTMLVideoElement) || !hinschauen()) return; const r = e.target.getBoundingClientRect(), now = performance.now(); if (r.bottom < 0 || r.top > H) return; schauZu = { x: r.left + r.width / 2, y: r.top + r.height / 2, bis: now + 4500 }; m.hopV = 1.4; }, true);
    const freuen = () => { if (gefreut || !da || ruhe) return; gefreut = true; setTimeout(() => { frohBis = performance.now() + B.FROH * 1.6; m.hopV = 3.2; }, 700); };
    document.addEventListener('submit', (e) => { if (!tafel.contains(e.target)) freuen(); }, true); addEventListener('nexo:gesendet', freuen); // abgeschickt: ein Formular der Seite oder ein Skript der Seite meldet es mit dem Ereignis „nexo:gesendet“
    schmal.addEventListener('change', masse); addEventListener('resize', masse, { passive: true });
    addEventListener('scroll', () => { const n = performance.now(); aktivAm = n; rollAm = n; syAlt = true; }, { passive: true }); // gescrollt wird per Ereignis erkannt (scrollY je Bild zu lesen zwingt die Seite, den Scrollstand jedes Bild abzugleichen)
    const bild = (now) => {
      raf = requestAnimationFrame(bild);
      if (!t0) { t0 = now; aktivAm = now; lidAm = now + 1500; } if (!alt) { alt = now; gemalt = now; }
      const dt = Math.min(64, now - alt); alt = now;
      if (now - sperreAm > 300) { sperreAm = now; sperre = sperreLesen(); if (!(imHaus() || heldDa || sperre)) { hebR = heben(W - RAND() - S); hebL = heben(RAND()); } } // Abfragen nur für die eigene, sichtbare Figur: im Haus, bei großer Figur oder offenem Menü gibt es nichts zu heben
      if (now - schwerAm > 300 && now - rollAm > 250 && !(imHaus() || heldDa || sperre)) { schwerAm = now; formLesen(); engL = !schmal.matches && belegt('eckeL'); ankerOben = ort === 'anker' && rechtsBelegt(); } // die teuren Abfragen (Formulare, Plätze unter der Figur) nicht während des Scrollens, sondern kurz danach
      const ziel = imHaus() || heldDa || sperre ? 0 : 1; a += (ziel - a) * (1 - Math.exp(-dt / 220));
      grussBereit(now, sperre); blaseFolgt(now, sperre); // die Begrüßung und die Blase mit Knöpfen laufen auch, wenn die eigene Figur nicht dran ist (Haus, große Figur)
      if (ziel === 0 && a < 0.01) { if (opAlt !== '0') { opAlt = '0'; fs.opacity = '0'; if (!mitBlase) blaseWeg(); if (offen && !imHaus()) schliessen(); } t0 = tour.an ? now - B.HEREIN_AB + 150 : now; da = false; flug = null; weg = false; ort = 'eckeR'; px = W + S; py = H - UNTEN() - S / 2; return; } // nicht dran: weg; kommt sie wieder, fliegt sie neu herein
      if (!da && !flug && now - t0 > B.HEREIN_AB) { fliege('eckeR', tour.an ? 1100 : 1700, () => { da = true; frohBis = performance.now() + B.FROH; m.hopV = 3.2; plan = performance.now() + 7000; aktivAm = performance.now(); }); flug.bogen = -0.1; }
      let schauFlug = null;
      if (flug) { const f = flug, t = (now - f.t0) / f.dauer, e = sanft(t), p = f.ziel || platz(ort), dx = p.x - f.x0, dy = p.y - f.y0, b = Math.sin(Math.PI * cl(t, 0, 1)) * f.bogen;
        px = f.x0 + dx * e - dy * b; py = f.y0 + dy * e + dx * b; schauFlug = [cl(dx / 200), cl(dy / 200)];
        if (t >= 1) { flug = null; if (f.dann) f.dann(); } }
      else if (!weg) { const p = platz(ort), k = 1 - Math.exp(-dt / (ort === 'anker' ? 90 : 220)); px += (p.x - px) * k; py += (p.y - py) * k; }
      const still = !ruhe && !offen && !mitBlase && da && !flug && !weg, nahZeit = now - zeigerAm < 250, dist = Math.hypot(mx - px, my - py);
      if (weg && !flug && now > wiederAm) { weg = false; const andere = plaetze().filter((x) => x !== ort && x !== 'randR'), nach = andere[0] || 'eckeR', p = (ort = nach, platz(nach)); px = p.x; py = H + S; fliege(nach, 900, () => { if (zurueck === false && I && I.saetze && !ruheOrt()) { zurueck = true; blaseZeigen(I.saetze.zurueck, 2600); } }); }
      if (ort === 'anker' && !flug && (now > ankerBis || !anker || !sichtbarInSeite(anker))) fliege('eckeR', 1300);
      if (ort === 'neben' && !flug && (now > ankerBis || !anker || !sichtbarInSeite(anker))) fliege('eckeR', 1400);
      if (still && impulsWartet && satzFrei() && now - impulsAm > B.IMPULS_ABSTAND && now - t0 > 6000 && now - rollAm > 1800 && !ruheOrt() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) {
        const x = impulsWartet, r = x.getBoundingClientRect(); impulsWartet = null;
        if (!gesagt.has(x) && r.bottom > 120 && r.top < H - 120) { gesagt.add(x); impulsAm = now; plan = now + rand(B.PLAN[0], B.PLAN[1]); const satz = x.nexoSatz;
          if (schmal.matches) { m.hopV = 2.2; } // am Handy läge die Blase über dem Text, den man gerade liest: nur ein kleiner Hüpfer
          else { anker = x.querySelector('h1, h2') || x; ankerBis = now + 7000; fliege('neben', 1200, () => { m.hopV = 2.2; if (anker && sichtbarInSeite(anker)) blaseZeigen(satz, 4600); }); } }
      }
      if (still && imFormular() && ort !== 'eckeR') fliege('eckeR', 900);
      if (still && ort === 'eckeL' && engL && now - rollAm > 700) fliege('eckeR', 1100); // unter ihr liegt ein Knopf: Platz machen
      // Fangspiel (nur mit Maus): zweimal huscht sie weg, dann bleibt sie
      if (still && !schmal.matches && nahZeit && dist < S * B.FANG_NAH && now - fangAm > 700) {
        if (fang < B.FANG) { fang++; fangAm = now; const weit = plaetze().filter((x) => x !== ort).map((x) => [x, Math.hypot(platz(x).x - mx, platz(x).y - my)]).sort((u, v) => v[1] - u[1])[0][0];
          fliege(weit, 520); if (I && I.saetze) blaseZeigen((I.saetze.weg || [])[fang - 1], 2200, true); }
        else if (fang === B.FANG) { fang++; fangAm = now; frohBis = now + B.FROH; m.hopV = 2.6; if (I && I.saetze) blaseZeigen(I.saetze.gefangen, 3200, true); }
      }
      if (fang && now - fangAm > 45000) fang = 0;
      if (still && wiederOffen && now - t0 > 3500 && I && I.begruessung && !ruheOrt() && satzFrei()) { wiederOffen = false; Z.set('w', '1'); merke('wieder'); if (I.begruessung.wieder) { blaseZeigen(I.begruessung.wieder, 3400); m.hopV = 2; } } // zweite Seite im selben Besuch: einmal ein kurzer Satz ohne Knöpfe
      if (still && !tippGesagt && now - aktivAm > B.TIPP_AB && !ruheOrt() && satzFrei() && (ort === 'eckeR' || ort === 'eckeL' || ort === 'randR')) tipp(now);
      if (still && now > plan && aktivAm !== tippEingabe && !imFormular() && !(nahZeit && dist < S * 1.6)) tun(now);
      const soll = !da ? 'idle' : offen || mitBlase ? (now < sprichtBis ? 'speak' : 'listen') : now < frohBis ? 'happy' : ruhe || now - aktivAm > B.SCHLAF_AB ? 'sleep' : 'idle';
      if (soll !== zustand) { zustand = soll; seit = 0; if (soll === 'sleep') merke('schlaf'); }
      if (now - gemalt >= (zustand === 'sleep' ? B.TAKT_SCHLAF : B.TAKT)) {
        const ds = Math.min(0.1, (now - gemalt) / 1000); gemalt = now; seit += ds; const mitZeiger = now - zeigerAm < 5000;
        const umAn = !!umsehen && now < umsehen.bis, zuAn = !!schauZu && now < schauZu.bis; // umsehen: abwechselnd nach beiden Seiten
        if (umAn) { if (now > blickBis) { blick = [(umsehen.n++ % 2 ? 0.85 : -0.85) + rand(-0.1, 0.1), rand(-0.3, 0.2)]; blickBis = now + 800; } }
        else if (!mitZeiger && now > blickBis) { blick = Math.random() < 0.4 ? [0, 0] : [rand(-0.8, 0.8) * (px > W / 2 ? 1 : -1) - (px > W / 2 ? 0.3 : -0.3), rand(-0.4, 0.3)]; blickBis = now + rand(1400, 3400); }
        const schau = schauFlug || (zuAn ? [cl((schauZu.x - px) / 420), cl((schauZu.y - py) / 420)] : umAn ? blick : (ort === 'anker' || ort === 'neben') && anker ? [-0.9, 0.1] : mitZeiger ? [cl((mx - px) / 420), cl((my - py) / 420)] : blick);
        if (now >= lidAm) { lider = [now]; if (Math.random() < 0.3) lider.push(now + 260); lidAm = now + rand(2200, 5200); }
        let lid = 0; for (const s of lider) lid = Math.max(lid, NEXO.pulse(now / 1000, s / 1000 + 0.09, 0.18));
        NEXO.step(m, ds, zustand, 0, schau, lid, seit); male();
      }
      const tr = `translate3d(${(px - S / 2).toFixed(1)}px,${(py - S / 2).toFixed(1)}px,0)`, op = a > 0.99 ? '1' : a.toFixed(2);
      if (tr !== trAlt) { trAlt = tr; fs.transform = tr; } if (op !== opAlt) { opAlt = op; fs.opacity = op; }
      if (!mitBlase && blaseBis) { if (now > blaseBis || offen) blaseWeg(); else blaseSetzen(px, py); }
    };
    const an = () => { if (!raf && !document.hidden) { alt = 0; raf = requestAnimationFrame(bild); } }; // im verdeckten Tab läuft nichts
    const aus = () => { if (raf) { cancelAnimationFrame(raf); raf = 0; } };
    document.addEventListener('visibilitychange', () => (document.hidden ? aus() : an()));
    an();
  };
  const start = () => { bilder(); los(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true }); else start();
})();
