# Schriften (selbst mitgeliefert, 25.09.2026)

- `archivo-latin.woff2` — Archivo (variabel, 500–700), Omnibus-Type
- `public-sans-latin.woff2` — Public Sans (variabel, 400–600), USWDS

Beide stehen unter der **SIL Open Font License 1.1** (frei nutzbar, auch
selbst ausgeliefert). Seit dem Umzug auf den Server werden sie nicht mehr beim
Bauen von Google geladen — ein Aussetzer dort ließ am 25.09. das Ausrollen
scheitern, und so verlässt beim Bauen und Laden keine Anfrage den Server.
Zeichensatz: Latein (inkl. Umlaute, ß, €). Seltene Zeichen anderer Sprachen
zeigt die angepasste Ersatzschrift.

## Nachtrag 28.11.2026 — private Instanz „Zuhause“

- `fraunces-latin.woff2` — Fraunces (variabel: Stärke 300–800, opsz 9–144, SOFT 0–100), Undercase Type — Titel der privaten Instanz.
  Quelle: Google Fonts (fonts.gstatic.com), übernommen aus der Schriftablage der Beispielseiten (prototype/make-studios, dort `HERKUNFT.md`).
  Lizenz: **SIL Open Font License 1.1**. Nicht vorgeladen; als Klasse nur in der privaten Instanz (app/layout.tsx).
- Der Entwurf nennt Inter als Textschrift — Inter liegt (noch) nicht im Repo. Bis zur einmaligen, freigegebenen Übernahme trägt Public Sans
  den Text (gleiche Rolle, ebenfalls OFL).
