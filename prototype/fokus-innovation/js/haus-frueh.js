(() => {
  const sprung = location.hash === '#newsletter';
  if (sprung) { document.documentElement.dataset.sprung = 'newsletter'; try { history.replaceState(history.state, '', location.pathname + location.search); } catch (_) {  } }
  let weiter = false;
  try {
    const q = new URLSearchParams(location.search);
    weiter = localStorage.getItem('make-fahrt') === '1' && !['fahrt', 'etage', 'szene', 'p', 'y'].some((k) => q.has(k));
  } catch (_) {  }
  if (!weiter || sprung) return;
  document.documentElement.classList.add('fahrt-aus');
  const kopf = document.querySelector('.kopf');
  if (kopf) kopf.classList.remove('ueber-film', 'film-geht');
})();
