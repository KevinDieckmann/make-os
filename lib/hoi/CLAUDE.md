# Bereichsregeln `lib/hoi`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Head of IT (HOI)
- Der HOI ist kein KI-Agent, sondern ein Lagebild aus Zahlen: `lib/hoi/lage.ts` (rein: Befunde + Ampeln), `lib/hoi/innen.ts` (einsammeln), `lib/hoi/rechnen.ts` (Zähler), Seite `/os/hoi`, Routen `/api/hoi/{lage,aussen,csp}`.
- Drei Quellen: innen (App), Host (`deploy/lage-sammeln.sh` → `<daten>/system/lage.json`, Klartext, nur Zähler), außen (`.github/workflows/hoi-aussenblick.yml`).
- `MAKE_OS_KEY_HOI` ist ein eingeschränkter Schlüssel: die Middleware öffnet damit NUR `/api/hoi/*` (Kopf `x-make-hoi: 1`). Nie den Dienstschlüssel an GitHub geben.
  Ebenso `MAKE_OS_ZULIEFERER_KEY` (05.10.) nur für `POST /api/zulieferung`. Befunde „Mac-Zulieferer“, „Start-Riegel“, „Zweiter Faktor“: `zugangBefunde` in `lage.ts`.
- `/api/hoi/csp` (POST) ist bewusst offen (Browser-Berichte kommen ohne Sitzung): nur Zähler speichern, Rate begrenzen, nie Inhalte. Neue Befunde: Schwelle + Satz in `lage.ts`, Test in `tests/hoi-lage.test.ts`.
- Grundsatz: keine Personen, keine Adressen, keine Inhalte im Lagebild — Zähler und Zustände.

- **Fokus-Signatur + Strahl v3 (04.10., Kevin: „Diese Akzente überall, wo Fokus ist — dezent, aber immer wichtig; der Strahl läuft von links nach rechts“):**
  `Karte ton="fokus"` (gläsern, Lichtfaden an der Kante, `licht`, `netz`), `FadenLinie` (Mini-Strahl über EINER echten Reihe, `reihe` + `label` Pflicht,
  Reihen rein in `lib/lichtfaeden/reihen.ts`, Zeichner `lib/lichtfaeden/fadenlinie.ts`), `Segmentbalken`. Höchstens eine Fokus-Karte und zwei FadenLinien je
  Ansicht, nie ohne Daten, reduzierte Bewegung = still (DESIGN_STANDARD.md › Fokus-Signatur, Wächter `tests/fokus-signatur.test.ts`). Strahl v3 (band/zeichnen/
  faedenband): fließt nach rechts, Aufbau von links, Ausfransen nach HEUTE, Spitzen aus `Buendel.spitze`, Partikel, Glühen — Website-Zeichner neu erzeugen.
