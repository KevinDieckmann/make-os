# Abnahme vor dem Upload (alle drei Websites)

Prüft die drei Auslieferungen im Worktree `website-upload` (makeinnovation.de, makestudios.de, makerevenue.de).

1. Dateien: `node werkzeug/abnahme/dateien.mjs <website-upload>` (Verweise, Anker, Bilder, Sicherheitsregeln, Titel, Wörter, Anrede). „Anker fehlt: #erstgespraech-…“ bei makestudios.de öffnet das Skript, das ist kein Fehler.
2. Drei Server mit den Kopfzeilen wie online (aus `deploy/caddy/Caddyfile`): `CSP="…" node werkzeug/abnahme/server.mjs 3391 <website-upload>/fokusinnovation`, 3392 für `prototype/make-studios`, 3393 für `prototype/make-revenue`.
3. Alle Seiten laden: `node werkzeug/abnahme/auftraege-alle.mjs <website-upload>` schreibt `jobs-alle.json`, dann `GRENZE=900000 node werkzeug/haus-echtlauf.mjs jobs-alle.json <bilder> <profil>`. Erwartet: keine Meldungen außer 404 der Anwendung (`/api/…`, `/newsletter`), `sw` gleich `w`.
4. Klick-Strecken: `node werkzeug/abnahme/auftraege-klick.mjs` schreibt `jobs-klick.json` (Fahrt per Tasten, Räume, Tafel der Figur, Arbeitsbühne bis „Freigeben“, Erstgespräch-Fenster), dann wie in Schritt 3. Jedes Bild ansehen.

Immer nur ein Chrome zur Zeit. Die Strecken der Anwendung (Erstgespräch, Check, Anfrage, Newsletter) prüft man online.
