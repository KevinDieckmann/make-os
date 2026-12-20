(() => {
  const MAIL_OK = /^[^\s@<>"',;:]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,24}$/i;
  const formulare = [...document.querySelectorAll('form[data-formular]')];
  if (!formulare.length) return;
  const geladen = Date.now(), FRUEHESTENS_MS = 3000;
  const suche = new URLSearchParams(location.search);
  const kampagne = suche.get('utm_campaign') || '';
  const melde = (f, text) => { const m = f.querySelector('[data-meldung]'); if (m) m.textContent = text; };
  const falsch = (f, feld, text) => { feld.setAttribute('aria-invalid', 'true'); feld.focus(); melde(f, text); };

  for (const f of formulare) {
    const utm = f.elements.namedItem('UTM_KAMPAGNE');
    if (utm && /^[\w .:+-]{1,80}$/.test(kampagne)) utm.value = kampagne;
  }

  const anlass = suche.get('anlass') || '';
  const nachricht = document.querySelector('form[data-formular="anfrage"] textarea[name="NACHRICHT"]');
  if (nachricht && /^[a-z0-9-]{1,60}$/.test(anlass)) {
    fetch('/js/anfrage-anlaesse.json', { headers: { Accept: 'application/json' } })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { const text = j && j[anlass]; if (text && !nachricht.value) nachricht.value = `${text}\n\n`; })
      .catch(() => {});
  }

  document.addEventListener('submit', async (ereignis) => {
    const f = ereignis.target instanceof HTMLFormElement && ereignis.target.matches('form[data-formular]') ? ereignis.target : null;
    if (!f) return;
    ereignis.preventDefault();
    const knopf = f.querySelector('button[type="submit"]');
    if (knopf.disabled) return;
    for (const x of f.querySelectorAll('[aria-invalid]')) x.removeAttribute('aria-invalid');
    const mail = f.elements.namedItem('EMAIL');
    mail.value = mail.value.trim();
    if (!MAIL_OK.test(mail.value)) return falsch(f, mail, 'Bitte gib eine gültige E-Mail-Adresse an.');
    const text = f.elements.namedItem('NACHRICHT');
    if (text && !text.value.trim()) return falsch(f, text, 'Bitte schreib uns kurz, worum es geht.');
    const listen = [...f.querySelectorAll('input[type="checkbox"][name^="lists_"]')];
    if (listen.length && !listen.some((x) => x.checked)) return falsch(f, listen[0], 'Bitte wähle mindestens eines aus.');
    const haken = f.elements.namedItem('OPT_IN');
    if (haken && !haken.checked) return falsch(f, haken, 'Bitte setze das Häkchen: Ohne deine Einwilligung können wir dir den Newsletter nicht schicken.');
    knopf.disabled = true; knopf.setAttribute('aria-busy', 'true'); melde(f, 'Einen Moment …');
    try {
      const falle = f.elements.namedItem('email_address_check');
      if (falle && falle.value) { location.assign(f.dataset.danach); return; }
      const rest = FRUEHESTENS_MS - (Date.now() - geladen);
      if (rest > 0) await new Promise((weiter) => setTimeout(weiter, rest));
      const daten = new FormData(f);
      for (const [name, wert] of [...daten.entries()]) if (wert === '' && name !== 'email_address_check') daten.delete(name);
      const r = await fetch(`${f.action}?isAjax=1`, { method: 'POST', body: daten, mode: 'cors', credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer' });
      const j = await r.json().catch(() => null);
      if (r.ok && j && j.success === true) { location.assign(f.dataset.danach); return; }
      if (j && j.errors && j.errors.EMAIL) return falsch(f, mail, 'Bitte prüfe deine E-Mail-Adresse.');
      if (j && j.errors && j.errors.NACHRICHT && text) return falsch(f, text, 'Deine Nachricht ist für das Formular zu lang. Bitte kürze sie auf zwei, drei Sätze, den Rest klären wir im Gespräch.');
      melde(f, 'Das hat leider nicht geklappt. Bitte versuche es gleich noch einmal.');
    } catch (_) { melde(f, 'Keine Verbindung. Bitte prüfe dein Netz und versuche es noch einmal.'); }
    finally { knopf.disabled = false; knopf.removeAttribute('aria-busy'); }
  });
})();
