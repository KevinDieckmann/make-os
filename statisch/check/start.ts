// ─── Check auf der Website — Start der statischen Seite (13.12.) ───────────────────────────────────────────────────────────────
// Holt ZUERST die Daten (Fragen, Punkte, Schwellen, Texte, Einstellungen der Seite — check/daten.json, eine Datei der Website) und
// lädt erst dann den Check: lib/check/katalog.ts liest die Vorlagen beim Laden, sie müssen also vorher da sein. So ändern sich
// Inhalte später ohne neuen Bau des Skripts.

const wurzel = document.getElementById('check');
const meldung = (text: string) => { if (wurzel) { const p = document.createElement('p'); p.className = 'check-laedt'; p.setAttribute('role', 'alert'); p.textContent = text; wurzel.replaceChildren(p); } };

void (async () => {
  if (!wurzel) return;
  try {
    const r = await fetch(wurzel.dataset.daten || '/check/daten.json', { headers: { Accept: 'application/json' } });
    if (!r.ok) throw new Error(String(r.status));
    (globalThis as { __makeCheckDaten?: unknown }).__makeCheckDaten = await r.json();
    // Erst jetzt den Check laden (eigene Datei neben dieser; die Adresse als Wert, damit der Bündler sie nicht hineinzieht).
    const adresse = new URL(wurzel.dataset.skript || './check.js', import.meta.url).href;
    const { starten } = await import(adresse) as { starten: (w: HTMLElement) => void };
    starten(wurzel);
  } catch {
    meldung('Der Check lädt gerade nicht. Bitte lade die Seite neu.');
  }
})();
