# Audit 09.11.2026 — Stand (Branch `audit-1109`, nur lokal)

Auftrag (Kevin): Projekt auf klare Mängel prüfen, Datenarchitektur ansehen, Unnötiges löschen, der Software treu
bleiben, Sicherheit (auch gegen Angriffe von außen), Code so überarbeiten, dass wir ihn sauber nutzen können —
für Kundenakquise jetzt, Fulfillment danach. Nichts wird hochgeladen ohne Kevins Wort.

Diese Datei ist der Arbeitsstand. Sie wird nach jedem Paket fortgeschrieben.

## 1 · Dringend — nur Kevin kann das tun

**Stand 10.11., 15:20 Uhr: beide Repos sind weiterhin öffentlich.**

| # | Befund | Schritt |
|---|--------|---------|
| 1 | Beide GitHub-Repos sind ÖFFENTLICH (`make-os`, `make-vault`), seit 25.09. Im Vault liegt der Ordner „02. MAKE Brain privat“. | GitHub → je Repo → Settings → Danger Zone → Change visibility → Private |
| 2 | Im öffentlichen Verlauf von `make-os` lag bis 08.10. `public/finanz-dashboard.html` (echte Kontobewegungen laut Lösch-Commit) mit einem Google-API-Schlüssel. | Schlüssel in der Google Cloud Console widerrufen. Verlauf umschreiben = eigene Entscheidung (Force-Push), nur auf Kevins Wort. |
| 3 | Nach „Private“: Deploy-Schlüssel prüfen. | Je Repo Settings → Deploy keys → Eintrag „make-os-server“ vorhanden? (Vault mit Schreibrecht.) Dann läuft Ausrollen und Vault-Abgleich weiter. |

Öffentlich einsehbar sind damit auch: CLAUDE.md (Server-Adresse, Pfade, Abläufe), alle Pläne, `unterlagen/`-PDFs,
der bcrypt-Hash des Vorschau-Passworts im Caddyfile. Privatstellen stoppt neuen Zugriff, holt Kopien nicht zurück.

## 2 · Geprüft und in Ordnung

- Dienstschlüssel gilt nur von innen (`lib/zugang/intern.ts`), Caddy setzt `X-Make-Vorbau` und ersetzt `X-Forwarded-For`.
- Sitzung: HMAC-signiert, `__Host-`-Cookie in Produktion, `HttpOnly`, `SameSite=Lax`; Geräte-Cookie `Strict`.
- Middleware: Herkunftsprüfung für schreibende Anfragen, offene Wege nur als enge Muster, Selbstbenennungs-Köpfe gelöscht.
- Offene Routen exportieren nur die Methoden, die sie brauchen.
- Kopfzeilen: CSP mit `frame-ancestors 'none'`, nosniff, HSTS, strengere Köpfe auf öffentlichen Token-Seiten.
- Container: keine Zusatzrechte, Speicher-/Prozessgrenzen, App-Port nicht veröffentlicht, Bilder per Digest.
- CI: Actions per Commit-SHA, nur Leserecht; Ausroll-Schlüssel darf nur den einen Befehl.
- `npm audit` (Produktion): 0 Lücken. `.env*` und `.data` weder im Repo noch im Bild.

## 3 · Härtungs-Kandidaten (noch keine Mängel)

1. CSP `script-src 'unsafe-inline'` ohne Nonces.
2. `sitzungsGeheimnis()` fällt auf `MAKE_OS_KEY` zurück — Start-Riegel prüfen (offen).
3. Nutzer `make` mit sudo ohne Passwort.
4. `server-einrichten.sh` vertraut dem GitHub-Host-Schlüssel beim ersten Kontakt.
5. gitleaks und knip laufen in der CI, blockieren aber nicht.
6. Das Docker-Bild enthält das ganze Repo (73 Markdown-Dateien, `research/`, `unterlagen/`, Websites).
7. Schreibende Anfrage ohne `Origin`-Kopf passiert die Herkunftsprüfung (hängt dann an `SameSite`).
8. Anmeldung: `?zu=` lässt einen Rückstrich durch (`/\host`) — Browser lesen ihn wie `/`. Kleine Korrektur + Test geplant (Paket 2).
9. Wächter `tests/neutral-nacht.test.ts`: der Kommentar-Entferner hält ein `/*` in einem Zeilenkommentar für einen Blockanfang und kann so spätere Zeilen aus der Prüfung nehmen. Am 10.11. dadurch ein falscher roter Test; Ursache behoben, der Entferner selbst ist unverändert.

## 4 · Noch offen zu prüfen (in kleinen Schritten)

- [x] Anmeldung: Umgang mit `?zu=` — absolute Adressen und `//host` sind gesperrt; Rest siehe Härtung 8
- [ ] `lib/zugang/start-riegel.ts` (erzwingt `SESSION_SECRET`?)
- [ ] `lib/zugang/drossel.ts` — Nutzung auf allen öffentlichen Wegen
- [ ] Webhooks: Signatur-/Geheimnisprüfung (WhatsApp, ZOE-WhatsApp, WHOOP, Prozesse, Google/Gmail, CSP)
- [ ] Öffentliche Formulare/Links: Drossel, Größe, Honigtopf, Token-Form
- [ ] Gefährliche Senken: `dangerouslySetInnerHTML`, `eval`, `new Function`, `child_process`
- [ ] GET-Routen, die schreiben (`getSchreibt`) unter `SameSite=Lax`
- [ ] `next.config.mjs` Zeilen 71–188
- [ ] Verlauf: andere Branches, Vault-Repo
- [ ] Datenarchitektur (DATENARCHITEKTUR.md gegen den Stand)
- [ ] Toter Code (knip)

## 5 · Erledigt auf diesem Branch

| Paket | Inhalt | Prüfung |
|-------|--------|---------|
| 1 | 20 ungenutzte Pakete entfernt (14 × `@radix-ui/*`, `class-variance-authority`, `clsx`, `cmdk`, `date-fns`, `framer-motion`, `tailwind-merge`), Lockfile neu, zwei tote Keyframes aus `tailwind.config.ts` | tsc 0 · lint 0 · vitest gesamt 13.147 grün, 1 Wächter rot (`tests/neutral-nacht.test.ts`) → behoben, 73 gezielte Tests grün |
| 1b | Wächter-Fix: zwei Kommentarzeilen in `lib/zugang/routen-register.ts` umformuliert (kein `/*` mehr im Zeilenkommentar). Der rote Test kam mit dem Branch `team-operativ` (853ab9f0) — der Fix muss mit oder vor diesem Branch nach `main`, sonst hält die Prüfung das Ausrollen an. | 3 Testdateien, 73 Tests grün |

Hinweise: Das Lockfile wurde neu erzeugt (einige Einträge neu geschrieben, gleiche Versionen). Die ganze Testreihe ist nach dem Wächter-Fix noch nicht erneut gelaufen (dauert ~13 Min., läuft vor „fertig“ im Hintergrund).

## 6 · Aufräum-Kandidaten (erst Liste an Kevin, dann löschen)

- Ordner `fokus/` (16 Dateien) wird nicht mehr ausgeliefert; Mount in `compose.yml` ist verwaist.
- Wurzel-Dokumente aus abgeschlossenen Runden: `*_FEHLER_ABGLEICH.md`, `*_FEHLER_PRUEFLISTE.md`, `*_NACHT_3010.md`,
  `UPLOAD_0810.md`, `UMBAU_ABEND_0410.md`, `UMSETZUNGSPLAN.md`, `AGENTEN_KONZEPT.md` (+ `_V2`), `RUECKMELDUNG_MALIN_2709.md`.
- Solange das Repo öffentlich ist, heikel: `KONTEN_REGISTER.md`, `PRIVATE_INHALTE_SUCHE.md`, `AUDIT_ISO27001_2026-10.md`,
  `SICHERHEIT_NACHT_3010.md`, `NOTFALL.md`, `DEPLOY.md`.

## 7 · Kundenakquise — Lücken im Code (aus KUNDENGEWINNUNG_PLAN.md)

1. Angebot online annehmen (fehlt).
2. Umsatz je Quelle / Kampagnenkosten je Deal (fehlt).
3. Kampagnen-Parameter an Kontaktformular, Newsletter, Buchung (nur der Check liest ihn).
4. Check-Ergebnis im Scoring (fehlt).
5. Newsletter-Versand in Tranchen (teilweise).
6. Ansicht „Vertriebsmaschine“ (fehlt).

Einschalten muss Kevin: Website öffnen (Vorschau-Passwort, noindex), öffentliche Seiten (Check, Kontakt, Newsletter,
Unterlagen, Buchungsseite), Kampagnen-Motor (Absender, Fußzeile, Postfach), Social-Schlüssel, Prozess-Vorlagen.
