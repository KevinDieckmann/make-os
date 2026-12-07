(() => {
  const meta = (n) => { const m = document.querySelector('meta[name="haus-' + n + '"]'); return m ? m.getAttribute('content') || '' : ''; };
  const css = meta('css'), lenis = meta('lenis');
  let js = meta('js');
  if (!css || !js) return;
  try { if (new URLSearchParams(location.search).has('kalt')) js += (js.includes('?') ? '&' : '?') + 'kalt=' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); } catch (_) { /* dann eben warm */ }
  let weiter = false;
  try {
    const q = new URLSearchParams(location.search);
    weiter = localStorage.getItem('make-fahrt') === '1' && !['fahrt', 'etage', 'szene', 'p', 'y'].some((k) => q.has(k));
  } catch (_) { /* ohne Speicher läuft die Fahrt */ }
  if (!weiter) {
    let kulisse = true; try { kulisse = new URLSearchParams(location.search).get('stil') !== 'zeichnung' && !matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) { /* dann mit Bild */ }
    if (kulisse) document.write('<link rel="preload" as="image" type="image/webp" fetchpriority="high" imagesrcset="/assets/kulisse/hochhaus-960.webp 960w, /assets/kulisse/hochhaus-1456.webp 1456w, /assets/kulisse/hochhaus-1920.webp 1920w, /assets/kulisse/hochhaus-2560.webp 2560w, /assets/kulisse/hochhaus-3840.webp 3840w" imagesizes="(max-width: 767px) 250vw, 105vw">');
    document.write('<link rel="stylesheet" href="' + css + '">');
    if (lenis) document.write('<script src="' + lenis + '" defer><\/script>');
    document.write('<script type="module" src="' + js + '"><\/script>');
    return;
  }
  const held = meta('held'), sizes = meta('held-sizes');
  if (held) document.write('<link rel="preload" as="image" type="image/webp" fetchpriority="high" imagesrcset="' + held + '" imagesizes="' + sizes + '">');
  document.addEventListener('DOMContentLoaded', () => {
    if (document.documentElement.classList.contains('fahrt-aus')) return;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = css; document.head.append(l);
    if (lenis) { const s = document.createElement('script'); s.src = lenis; s.onload = () => { const m = document.createElement('script'); m.type = 'module'; m.src = js; document.head.append(m); }; document.head.append(s); }
    else { const m = document.createElement('script'); m.type = 'module'; m.src = js; document.head.append(m); }
  }, { once: true });
})();
