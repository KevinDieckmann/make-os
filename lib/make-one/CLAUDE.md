# Bereichsregeln `lib/make-one`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Onboarding „Einrichtung“ (08.10. spät, Paket B0 + Nachbesserung, Branches `onboarding-b0`/`onboarding-fix`; Konzept `ONBOARDING_PLAN.md`, UPDATES.md)
- **Schritte nur als Daten** in `lib/make-one/onboarding-data.ts` (Etappen 0–8, Ebene `instanz`/`gemeinsam`/`ich`, `nurInhaber`, `optional`,
  `nurMitMehreren`, `samstag`/`spaeter` (Kevin R1: Samstag-Kern ≤ 8 h, Rest „einzeln bis 16.10.“ zählt wie optional), `bestaetigen` (Prüfung zeigt
  nur einen Teil → Prüfung UND Häkchen), `stichtag`, `privatFinanzen` (nicht für `finanzRecht: 'business'`), `nurAltbestand`; Erklärung
  warum/wie/danach, Ort NUR über `WEG`/vorhandene Seiten, Server-Befehle mit `cd /srv/make-os/app &&` und Platzhaltern, nie Werte). Entschieden,
  aber nicht gebaut = `ETAPPEN[].hinweise`. Datenkarte (`DATENKARTE`) und Ablauf (`ABLAUF`) ebenda. **B1 (09.10.): Ebenen statt Namen** — `EBENEN`
  (ich · gemeinsam · instanz) mit Seiten `/os/onboarding/{ich,gemeinsam,instanz}` (`EbeneView`, Instanz zeigt Schritte nur Inhabern); die alten
  Spur-Seiten nur als Weiterleitung in next.config.mjs; „neue Person“-Schritte über `nurEingeladen` (`Kontext.eingeladen`); kein `spur`-Feld, keine
  Namen im Code (alte Häkchen-Kennungen nur in `ALT_ZU_NEU`). Die Übersicht zeigt jeder Person ALLE ihre Schritte (`schritteFuer`), Ebenen-Seiten sind Filter.
- **Fertig-Regel** NUR `istFertig`: roter Befund schlägt jedes Häkchen; grün = fertig (bei `bestaetigen` erst mit Häkchen); ohne Prüfung das Häkchen.
  Fortschritt/„Als Nächstes“ NUR `fortschrittVon` (Etappen-Reihenfolge, späte/optionale zählen erst, wenn getan). Wer einen Schritt sieht/abhakt:
  `sichtbarFuer`/`schrittFuer` (dieselbe Regel für Zählung und POST).
- **Häkchen** nur über `lib/onboarding-haken.ts` + `app/api/onboarding`: persönliche in `onboarding--<speicher>` (IMMER mit Suffix —
  `PERSON_BESTAENDE.nurMitSuffix`), gemeinsame in `onboarding` mit Speichername. POST nur die Person selbst (Dienstweg 403, ohne Person 401), Kennung
  aus `SCHRITTE` (sonst 400), `nurInhaber` bzw. nicht `sichtbarFuer` → 403. Alte `<speicher>-…`-Häkchen (frühere Spuren) bleiben liegen und zählen NIE — nur
  `frueher` („bitte bestätigen“, `frueherErlaubt`: ohne Prüfung, ohne Stichtagsbezug; persönliche nur für genau diesen Speichernamen).
- **Prüfungen** nur in `lib/onboarding-status.ts`: ja/nein und Zähler, nie Werte; persönliche nur für die Person der Sitzung, `INHABER_PRUEFUNGEN`
  (Altbestand) nur für die Sitzung des Haupt-Inhabers, `INSTANZ_PRUEFUNGEN` für andere nur „Instanz eingerichtet: ja/nein“; „verbunden UND gesund“; nichts grün
  ohne getane Arbeit (Sicherung nur mit ok + age + Ping, Einwilligung = aktueller Stand, iCloud aus der Umgebung zählt nicht, 0-Punkt-Posten eigens);
  jede Prüfung in `sicher()`, beschädigter Bestand = „nicht prüfbar“; GET schreibt nie (WHOOP roh lesen, nie `whoopStatus`). Neuer Prüf-Schlüssel →
  passende Liste + Schritt-`pruefung` (Wächter `tests/onboarding-stand.test.ts`).
- **Heute:** Widget `einrichtung` vorne in `HEUTE_STANDARD` (Freitag + Samstag-Kern der Person; weg, wenn der Kern steht).
- **Update 2 (09.10., Branch `onboarding-u2`; UPDATES.md):** Befund `PruefBefund` (onboarding-data) kann `leer` sein (nichts zu prüfen → das Häkchen
  entscheidet in `istFertig`, nie „grün ohne Arbeit“) oder `veraltet` (nur fürs Bild). Rechte serverseitig (B11): `PRIVAT_PRUEFUNGEN` nur mit
  `privatFinanzZugangFuer`, `HAUSHALT_PRUEFUNGEN` (Familie) nur mit `haushaltFuer` — sonst fehlt der Befund ganz; Prüfung → `null` = „gehört der Person
  nicht“. Head-of-IT-Befunde nur über `hoiLage()` (das Lagebild, 5 Minuten, nie nachbauen). Schritte tragen `modul`, `nach[]`, `wartetAuf`, `datenOrt`
  (Kennungen der `DATENKARTE`) — Hinweise nur über `offeneVoraussetzungen`, „Als Nächstes“ achtet auf `nach` (sperrt nie). B10: der Morgenlauf
  (`einrichtungFesthalten`) merkt grüne Schritte (`gruen` in `onboarding--<speicher>`, nur Kennung + Tag); „braucht dich“ NUR `zurueckgefallen`
  (Heute-Karte + Einrichtung, keine zweite Glocke). `/os/datenbasis` = dieselben Befunde je Modul (`datenStandVon`), keine eigenen Lesewege. Wächter
  `tests/onboarding-u2.test.ts`.

## Flächen & Widgets (seit 26.09.2026, online)
- Kevins Ansage: alle Karten-Seiten je Person gestaltbar; Stift + langer Druck; Breite ⅓/½/⅔/voll; ausblenden;
  Einstellungen; Katalog aus dem Bestand; Standard = heutiger Aufbau (wird NIE gespeichert, `istStandard`).
- Modell `lib/flaeche/modell.ts` (`anwenden(standard, gespeichert)`, `wende(layout, op, standard)`), Store je Person
  `speicherFuer('flaeche', person)`, Route `/api/state/flaeche?seite=` (GET/PUT). Tests `tests/flaeche.test.ts`.
- Bauteil `components/os/flaeche/Flaeche.tsx`: `<Flaeche seite="x" widgets={[…]}>` für Katalog-Widgets und
  `<Kachel id titel breite><Karte>…</Karte></Kachel>` für feste Karten einer Seite — beides in EINEM Raster
  (6 Spalten, 8-px-Zeilen, ResizeObserver-Spans, dense). Neue Seite anschließen = Karten in `Kachel` wickeln, `seite`-Id
  vergeben. Widgets in `components/os/flaeche/widgets.tsx` (selbstladend, `null` wenn es nichts gibt; Einstellungen
  per `EinstellungDef`; Katalog-Einträge dürfen Voreinstellungen tragen).
- Flächen bisher: Heute (`HEUTE_STANDARD`), `gesundheit-heute`, `gesundheit-koerper`, `ernaehrung`, `zahlen`, `konto`,
  `wachstum` (seit 10.10. Abschnitt der Fokus-Seite), `familie-wir`, `familie-orga`, `familie-rahmen`, `fokus` (seit 10.10. Klappbar-Abschnitte statt Fläche), `journal`, `okr`, `system`, `business`,
  `markttraktion-ueberblick`, `finanzchef`, `loops`, `kalender`; seit 27.09. (nur lokal) `markttraktion-sales`, `markttraktion-marketing`,
  `markttraktion-event` — Standardanordnung als Daten in `lib/crm/flaechen.ts` (`KACHELN`, an `<Flaeche standard={…}>` gegeben, getestet);
  Katalog-Widgets `kanal` (Kanal-Leistung) und `event` (Nächstes Event · Make.One). `istStandard` vergleicht Titel gegen den Standard-Titel.
  Weitere Karten-Seiten nach demselben Muster anschließen
  (offen: Wochen-/Tagesplaner, Aufgaben-Board, Inbox, Kompass, Säulen, Stapel, CRM-Unterseiten, Finanz-Details).
