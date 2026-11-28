/* MAKE Innovation · „Das Haus“: läuft vor allem anderen, noch bevor die Fahrt gezeichnet wird.
   Wer die Fahrt schon beendet oder übersprungen hat (Marke „make-fahrt“ im localStorage, setzt haus.js), sieht die Fahrt nicht:
   die Klasse fahrt-aus blendet sie aus, die Kurz-Startseite steht ohne sichtbares Springen ganz oben. Mit ?fahrt=1 startet die Fahrt immer,
   ebenso bei einem Sprung an eine Etage (?etage=…, ?szene=…) und in den Standbildern (?p=…). localStorage kann fehlen: dann bleibt es bei der Fahrt. */
(() => {
  // Sprung zum Newsletter (/?fahrt=1#newsletter): Das Formular steht in der Tafel des Dachs. Der Browser würde selbst zur Sprungmarke rollen und landet dabei am Handy auf einer falschen Szene.
  // Darum wird die Marke hier, bevor das Formular im Dokument steht, aus der Adresse genommen und am Dokument gemerkt (data-sprung). haus.js führt dann aufs Dach und klappt das Formular auf.
  const sprung = location.hash === '#newsletter';
  if (sprung) { document.documentElement.dataset.sprung = 'newsletter'; try { history.replaceState(history.state, '', location.pathname + location.search); } catch (_) { /* dann bleibt die Marke stehen */ } }
  let weiter = false;
  try {
    const q = new URLSearchParams(location.search);
    weiter = localStorage.getItem('make-fahrt') === '1' && !['fahrt', 'etage', 'szene', 'p', 'y'].some((k) => q.has(k));
  } catch (_) { /* ohne localStorage: die Fahrt läuft */ }
  if (!weiter || sprung) return; // wer zum Newsletter springt, sieht die Fahrt (das Formular steht im Haus)
  document.documentElement.classList.add('fahrt-aus');
  const kopf = document.querySelector('.kopf');
  if (kopf) kopf.classList.remove('ueber-film', 'film-geht');
})();
