# Bereichsregeln `lib/gesundheit`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Sport: Hyrox, Running, Gym, Erholung (27.09., nur lokal)
- `/os/sport` unter Privat › Gesundheit (Kachel „Sport“ auf der Gesundheitsseite, Schnellsuche, `WEG.sport(reiter)`), Reiter `?s=` plan · hyrox · lauf · gym · erholung.
  **Persönlich je Person:** Speicher `speicherFuer('sport', person)`; Route `/api/sport` liest die Person nur aus der Sitzung (`personStreng`, sonst 401), kein `?fuer=`.
- Modell `lib/sport/modell.ts` (rein): `SportStand` (einstieg, ziele, ausgang, woche, planStart, hyrox, laeufe, gym, erholung), `saeubere` (nichts Erfundenes, keine Null),
  Schritte `Op` über `wendeAn` — die Route wendet `PUT { ops }` in EINER `updateJson`-Sperre an; ein ungültiger Schritt lässt den ganzen Stapel liegen (400).
- Rechnung: `pace.ts` (Pace, Zeiten parsen/formatieren, Wochenkilometer, Bestzeiten 5/10/21,1 mit Hochrechnung ≤ 8 %, Riegel), `hyrox.ts` (Stationen mit Anteilen,
  Splits aus Zielzeit, Schwächen, Prognose), `gym.ts` (Bibliothek, Vorlagen, Epley-e1RM, Verlauf, Rekorde), `plan.ts` (Wochenvorschlag je Disziplin, Plan/Ist, Deload alle 4 Wochen),
  `ampel.ts` (Erholungspunkte = Mittel der gemessenen Merkmale, HRV/Puls gegen den 7-Tage-Bezug, Recovery aus Vitalwerten zählt mit). Tests `tests/sport-*.test.ts`.
- Erholung belegt Schlaf/Puls/HRV aus `vitals--<person>` vor (Whoop-Export, Morgen-Check) — nur anzeigen, gespeichert wird erst auf „Speichern“ (`quelle: whoop`).
- Wording: Vorschläge, keine Trainingsberatung (Hinweis auf jeder Karte, die plant). Läufe tragen `quelle` (`hand` | `apple-health` | `strava` | `whoop`) + `externeId`, damit ein Import später andockt.

## WHOOP je Person (08.10., Branch `whoop`, nur lokal; Fakten `research/whoop/FAKTEN_WHOOP.md`, Schritte für Kevin: UPDATES.md 08.10.)
Kevin 08.10.: „Whoop-Schnittstelle, damit wir immer die aktuellen Daten haben.“ Jede Person verbindet IHR WHOOP-Konto selbst (API **v2** — v1 ist
abgekündigt, v1-Webhooks entfernt). Der alte gemeinsame Weg (`lib/oauth.ts` whoop, `/api/whoop/sync`, nur Inhaber, v1) ist abgelöst (`ENTFERNTE_ROUTEN`).
- **Verbindung** `lib/whoop/verbindung.ts` (Vorbild Google): Code + `state` (genau 8 Zeichen laut Doku, `crypto.randomInt`, einmalig, 15 Min., gehört
  der Person der Sitzung, höchstens 3 offen je Person; kein PKCE — nicht dokumentiert), Bestand `whoop-verbindung--<person>` (immer mit Suffix, auch
  Erstkonto; WHOOP-Kennung `userId`, Adresse, Token verschlüsselt — nie an Browser/Log/Protokoll, Status nur `adresseMaskiert`), `whoop-oauth-zustand`.
  Eine `user_id` gehört höchstens EINER Person (sonst 409 `belegt` + Widerruf). **Refresh-Token rotiert** (belegt): `whoopZugriffstoken` läuft je Person
  streng hintereinander (EIN Versprechen in `laufend`, gesetzt vor dem ersten await) — nie zwei Erneuerungen gleichzeitig. Abgelehnt (400/401) →
  „getrennt“ + EINE Glocke (Art `verbindung`, `getrenntGemeldet`). Trennen = `DELETE /v2/user/access` + `bestandEntfernen` (Verbindung + Spiegel,
  Tageskopien) + Grabstein `{ v: 0 }`. **Übergang:** ein alter `oauth-tokens.whoop` wird beim ersten Lesen NUR in den Bestand des Inhabers übernommen
  (`herkunft: 'alt'`, dann aus `oauth-tokens` gelöscht) — nie für eine andere Person; fehlt ihm `read:workout`, zeigt die Karte „neu verbinden“.
- **Konfiguration** `lib/whoop/konfig.ts`: `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` (signiert auch die Webhooks), Rückruf `WHOOP_RUECKRUF_URL` sonst
  `MAKE_OS_ADRESSE` + `/api/whoop/rueckruf` (ohne beides: aus — nie ein fester localhost); gesetzt nur über `deploy/whoop-verbinden.sh`. Scopes minimal
  (`offline read:recovery read:cycles read:workout read:sleep read:profile`, kein `read:body_measurement`). Zugangsdaten nur an `api.prod.whoop.com`.
- **Abgleich** `lib/whoop/api.ts` (401 → einmal erneuern, 429 → Pause nach `X-RateLimit-Reset`, 5xx/Netz → Backoff 5·3^(n−1) min, ≤ 3 h; Sammlungen
  seitenweise `limit=25` + `next_token`) und `lib/whoop/abgleich.ts`: **ohne Einwilligung (a) keine Anfrage, kein Schreiben** (`gesundheitVerarbeitungErlaubt`).
  Voll (90 Tage, Spiegel neu) beim ersten Mal und wöchentlich, sonst ab letztem Erfolg − 3 Tage; ein Lauf je Person. Spiegel `whoop-stand--<person>`
  (Recovery/Schlaf/Zyklen/Workouts schlank, Zustand, `trace_id`s; Einträge > 400 Tage fallen heraus).
- **Abbildung — EINE Stelle** `lib/whoop/abbilden.ts` (rein): Schlaf/Recovery am Tag des Aufwachens (Ortszeit `timezone_offset`), Hauptschlaf ohne
  Nickerchen, nur `SCORED`. Vitalwerte (`vitals--<person>` über `speicherFuer`): **Handwert gewinnt** — `DayVitals.quellen[feld]` (`whoop` | `hand`);
  WHOOP schreibt nur leere oder eigene (`whoop`) Felder; ohne Markierung gilt ein Wert als Handwert (Altbestand, Export); der Morgen-Check
  (`PUT /api/state/vitals`) markiert `hand`. Gelöschtes entfernt nur WHOOP-Felder ab Spiegel-Anfang. Sport (`speicherFuer('sport', …)`): Lauf mit Distanz
  → `Lauf`, sonst `SportStand.training[]` (`TrainingEinheit`, optional — fehlt, solange leer, Säuberer kennt es), immer `quelle: 'whoop'` +
  `externeId: 'whoop:<uuid>'`, idempotent; Gefühl/Notiz der Person bleiben; ein Hand-Lauf am selben Tag ±10 % gilt als derselbe. Erholung (Sport) belegt
  wie bisher aus den Vitalwerten vor. Neue WHOOP-Größe: Feld im Spiegel + `tageswerte` + Test — nie in einer Route abbilden.
- **Immer aktuell:** Webhook `POST /api/whoop/webhook` (Register-Klasse `offen`, `OFFEN_ERLAUBT`, Middleware `WHOOP_WEBHOOK` nur POST): Signatur
  `X-WHOOP-Signature` = base64(HMAC-SHA256(Zeitstempel + ROHKÖRPER, Client Secret)) zeitkonstant → sonst 401 (gedrosselt); ≤ 64 KB; nur bekannte
  `user_id` → Person (unbekannt: 200, nichts); idempotent über `trace_id`; schnell 200 leer, Arbeit per `after` (`*.deleted` → `whoopEntfernen`, sonst
  Abgleich). Takt `whoopJobsImTakt` (in `/api/manni/takt`): stündlich, mit Webhook in den letzten 48 h alle 6 h (Strain hat keinen Webhook). Morgenlauf
  (Gesundheits-Takt) holt je Person frisch (`whoopFrischFuer`, ≤ 30 s) — der Sonderfall „nur kevin“ ist weg.
- **Routen** `/api/whoop/{status,verbinden,rueckruf,trennen,abgleich}` — Klasse `person`, Tor `eigenePerson(req, …, NUR_SELBST_WHOOP)` (Dienstweg 403,
  keine Personen-Parameter); Status liefert eigene letzte Werte mit `leseZugriff(…, 'gesundheit')`. Cross-Site-Ausnahme NUR `/api/whoop/rueckruf`
  (`WHOOP_RUECKRUF`). Verbinden/Abgleich ohne Einwilligung → 403 `einwilligung: 'gesundheit'`.
- **Recht:** Register `whoop-verbindung--*`, `whoop-stand--*` (Art. 9, mit Angaben), `whoop-oauth-zustand` (kein); `PERSON_BESTAENDE` (Spiegel exportierbar,
  Zugang `export: false`), Konto löschen widerruft bei WHOOP (`bericht.whoop`); VVT `vv-whoop` (nachgetragen, sobald `whoopKonfiguriert`), in
  `KONTO_VERARBEITUNGEN`; Empfänger `whoop` Garantie **`pruefen`** (neue Garantie-Stufe „zu prüfen (nicht belegt)“ — DPF nicht behauptet). Andere Konten
  sehen WHOOP-Werte nur über die vorhandenen Wege mit `teilt.gesundheit`; KI nur über die vorhandenen Art.-9-Wege. HOI `whoopBefunde` (nur Zähler).
- **Oberfläche** `components/os/gesundheit/WhoopKarte.tsx` (Kachel „whoop“ unter Gesundheit nur in der EIGENEN Ansicht, Einstellungen › Verbindungen mit dem
  Export darunter). Tests `tests/whoop-*.test.ts`, Fake `tests/fixtures/whoop-fake.ts` (Rotation, Seiten, 429, Widerruf, mehrere Konten).

## Körper-Profil je Person — keine persönlichen Gesundheitsinhalte im Code (08.10. abends, Branch `privat-raus-koerper`; UPDATES.md)
Kevin (Fragebogen Teil 3): „Alles als eigene Daten je Person/Instanz … Körper-Reiter sieht nur die Person selbst … Manni nutzt
Gesundheitsinhalte nur mit Einwilligung ‚an die KI‘“.
- **Körper-Profil** (Leitsatz, was Aufmerksamkeit braucht, Hebel mit Kennzahl-Kennung, Stufenplan, Zusammenhänge, Hinweis, Anzeige-Einstellungen
  Symptom-Regler/Zähler „Sauber geblieben“/Sätze unter Routinen) = Bestand `speicherFuer('gesundheit-koerper', person)`; rein `lib/gesundheit/koerper.ts`,
  Server `koerper-server.ts`, Route `/api/gesundheit/koerper` NUR die Person selbst (kein `?fuer`, Dienstweg 403, auch bei „Teilen“ nie andere;
  Schreiben: `gesundheitSchreibSperre` zuerst, Stand/409, Grenzen 413). Oberfläche `components/os/gesundheit/Koerper.tsx`; in einer fremden Ansicht
  gibt es den Reiter nicht. Wächter `tests/koerper-sicht.test.ts`.
- **Nie wieder persönliche Inhalte (Beschwerden, Ziele, Werte, Sätze einer Person) als Konstanten in Code, Prompts oder Ansichten** — Personen-
  bezogenes Verhalten über Einstellungen der Person (wie Symptom-Regler/Zähler), nie `=== '<person>'`. Das gilt auch für Kommentare, Texte
  der Oberfläche, Telegram-Texte und Schilde (Reha-Schild nur, wer selbst Reha plant: `rehaFehltHeute`). Symptom-Regler und Zähler
  „Sauber geblieben“ fragen Oberfläche UND Gesundheits-Takt (Telegram, `lib/gesundheit/lauf.ts`) nur nach der eigenen Einstellung; der
  Verlauf (nur lesen) zeigt vorhandene Einträge in jeder Ansicht. Formulare senden nur über `onSubmit` — nie ein `onClick` am Submit-
  Knopf (Wächter `tests/privat-neutral.test.ts`).
- **Vitalwerte:** `resolveVitals(tag, person)` und `gatherBrain(tag, person)` — Person Pflicht, keine festen Rückfallwerte; Prompts zeigen
  Vitalwerte nur über `vitalsKurz` (fehlend = „—“, nie eine erfundene Zahl).
- **KI:** das Körper-Profil geht nur über `eigenerGesundheitsKontext` (Einwilligung (b) der Person selbst, nie die andere Person).
- **Gesundheits-Module je Person (09.10., Branch `gesundheit-module`; UPDATES.md):** Symptom-Tagebuch (`haut`) und Zähler „Sauber geblieben“
  (`serie`, Bestand `streak`) sind Module, die NUR die Person selbst schaltet (Körper-Profil `module`, Schritt `modul`, Gesundheit › Körper › Module;
  ausschalten auch ohne Einwilligung (a)). EINE Regel `moduleWirksam` (lib/gesundheit/module.ts): ausdrücklich gewinnt, sonst Altbestand an (frühere
  Anzeige-Einstellung oder Einträge), sonst aus; „zählt“ nur über `modulZaehlt` (an + 60 Tage geführt). Server lesen den Stand über
  `moduleFuer`/`moduleUndKoerper`, Schreibwege rufen `modulSchreibSperre` NACH der Einwilligungs-Sperre (409); ein ausgeschaltetes Modul liefert für
  andere Konten serverseitig nichts (stand, haut, streak). Neues Modul = `GESUNDHEIT_MODULE` + `MODUL_INFO` + Prüfung in `kennzahlenFuer`. Termin-/Block-
  Muster nur `lib/gesundheit/muster.ts` (allgemeine Begriffe; Wächter-Wortliste in tests/privat-neutral.test.ts). Offen: Manni-Werkzeuge (lib/manni) prüfen
  das Modul noch nicht.
- **Übernahme des Altbestands:** die einmaligen Übernahme-Module (`lib/altbestand/*`, Variable `MAKE_OS_ALTBESTAND_PERSON`, Start-Haken in
  `lib/store/betrieb.ts`, Onboarding-Schritt 0.5) sind am 23.11. entfernt — im Code steht kein persönlicher Inhalt mehr (Git-Verlauf hält den alten
  Stand). Die Marke `altbestand` im Körper-Profil bleibt im Typ und Säuberer lesbar (gespeicherte Daten tragen sie).

## Erholung je Person — Reiter unter Gesundheit, überall einstellbar (10.10., Branch `erholung`, nur lokal; UPDATES.md)
Kevin 10.10.: „Einen Erholungsbereich — manche müssen extrem viel erholen bzw. Reha machen, die zweite Person nach dem Sport … der muss auch überall
mit einstellbar sein.“
- **Bestand** `erholung--<person>` (IMMER mit Suffix, `erholungName`; Art. 9, Register GESUNDHEIT, `JE_PERSON`, `PERSON_BESTAENDE` nurMitSuffix):
  Programme (Übungen, je Woche, feste Tage oder flexibel, Stufe, Status), Einheiten (Protokoll; je Programm und Tag einmal), Behandlungsserien
  (Termine mit Kalender-Verweis NUR als Kennung, nie Titel; eigene Unterlagen NUR als `gu-…`), Erholungs-Ziele (Woche/Monat), Fokus-Satz,
  Einstellungen (Pausen, Vorschlag an/aus). Rein `lib/gesundheit/erholung.ts` (Form, Säuberung, Grenzen 413, Schritte), Rechnungen NUR in
  `lib/gesundheit/erholung-lage.ts` (heute fällig, Woche, Tag aus allen Quellen, Streak, Ziele, Behandlungen, Vorschlag, Zusammenhang, Pausen),
  Server `erholung-server.ts` (Stand/409, Sicht mit Quellen in `sicher()`), Route `/api/gesundheit/erholung` (Klasse `person`): schreiben nur die
  Person selbst (Dienstweg 403, Einwilligung (a) zuerst, nur Entfernen ohne), lesen andere NUR bei geteilter Gesundheit UND beiden vollen Mitgliedern
  des Haushalts — gefiltert VOR dem Rechnen (`erholungFuerBetrachter`: ohne Unterlagen, Kalender-Verweise, Pausen) + Lese-Protokoll.
- **EINE Vorschlags-Regel** `erholungVorschlag` (Recovery rot → Erholungstag · HRV-/Ruhepuls-Trend → Entlastungswoche · Schlafschuld ≥ 2 h → Schlaf ·
  gelb/gestern über Strain-Rahmen → leicht · grün → normal; ohne Werte null) aus den vorhandenen Regeln (belastung, entlastung, schlaf) — nur Vorschlag.
  Zusammenhang „Erholung ↔ Beschwerde am Folgetag“ nur eigene Einträge, ab `ZUSAMMENHANG_MIN` je Gruppe, nie als Ursache formuliert.
- **Überall:** Block-Unterart `erholung` (Altbestand `reha` zählt gleich — NUR über `istErholungsArt`/`istErholungsBlock` in lib/kalender/arten.ts fragen,
  nie `=== 'reha'`); `maskieren` verdeckt Erholungs-Blöcke einer anderen Person IMMER („Belegt“, ohne `blockArt`); neue Erholungs-Blöcke `sichtbarkeit:
  privat`. Routine-Kategorie `erholung` (Gesundheit über `istGesundheitsKategorie`). `Task.erholung` nur Space Privat (Säuberung verwirft sonst).
  Kapazität: Erholungs-Blöcke im Arbeitsfenster über `Belegt.erholung` NUR als Termin-Stunden (kein eigener Wert, keine Art, kein Umschalten). Zeit:
  `ERHOLUNG_ZEIT_SCHLUESSEL` = `privat:erholung` (lib/zeitmessung/erholung.ts, `erholungStarten`, `fokusFuerTermin({ erholung })`). Heute-Widget
  `erholung` (nur eigene, Standard nur Privat), Karte `ErholungZielePlanung` in Kalender › Planen (Woche) und Planung › Monat (nur lesen). Manni nur über
  `gatherBrain` mit Einwilligung (b) (`Brain.erholung`, `<daten quelle="erholung">`).
- Erholungs-Ziele und Fokus-Satz liegen bewusst im Art.-9-Bestand, nicht in `ziele-eigen`/`fokus-eigen`. Wächter `tests/erholung-{modell,route,ueberall}.test.ts`,
  Messlatte-Marke `erholung--kevin`.

## Gesundheit an Manni — Pläne, Check-ins, Bilder (24.12., Branch `manni`, nur lokal)
Inhaber: „Routinen etc. müssen sauberst über Manni laufen, auch Meilensteine, Planung, Reha.“
- **Gesundheitspläne** liegen ADDITIV im Erholungs-Bestand `erholung--<person>` (Feld `plaene` optional; fehlt es, rechnet alles bit-gleich — kein neuer Bestand,
  keine neue Route): Art `reha` · `wiedereinstieg` · `ziel`, Stufen (Name, `bis`, Kriterium, optional Programm, `erledigtAm`), Check-ins je Tag einmal (Befinden/
  Belastbarkeit 1–5, Notiz), Abstand `checkinAlleTage`, Haken `abgestimmt`, Status. Schritte `plan` · `plan-stufe` · `plan-stufe-weg` · `plan-checkin`, `weg` mit
  `liste: 'plaene'`; Grenzen 20 Pläne · 20 Stufen · 400 Check-ins (413, nie gekürzt). Lage NUR in `lib/gesundheit/plan-lage.ts` (aktuelle Stufe, überfällig, nächster
  Check-in = letzter bzw. Start + Abstand — gerechnet, nie gespeichert); `ErholungSicht.plaene`. Geteilte Ansicht (`erholungFuerBetrachter`) ohne Check-in-Notizen.
- **Medizinische Grenze:** Manni strukturiert, erinnert, zeigt — keine Diagnose, kein Behandlungs- oder Belastungsrat. Stufen und Fristen nur so, wie die Person bzw.
  ihre Therapie sie vorgibt; jede Plan-Karte und jedes Plan-Bild trägt `PLAN_HINWEIS` („mit Ärztin/Arzt bzw. Therapie abstimmen“). Nie Beschwerden/Diagnosen in
  Code, Prompts, Beispielen oder Tests (Wächter in `tests/manni-gesundheit.test.ts`).
- **Karten** (lib/manni/aktionen/privat.ts, alle in `PRIVAT_GESUNDHEIT` = Einwilligung (b), nur die Person selbst per Sitzung, Stand/409):
  `gesundheitsplan_anlegen` · `_stufe` · `_checkin` · `_status`, `erholung_programm_aendern` (Stufe, Status, je Woche, Tage), `erholung_behandlung`,
  `erholung_behandlung_termin` (selber Tag → derselbe Termin). `privat-aufloesen.ts` prüft die Kennungen im EIGENEN Bestand (`BEZUG_ERHOLUNG`) vor der Karte.
- **Lesen:** `gesundheit_lage` (lib/manni/gesundheit-werkzeuge.ts, Gruppe `gesundheit`, nur Modus Privat, nur die eigene Person — auch bei geteilter Gesundheit nie
  die andere): `woche` (Schlaf, Recovery, Strain aus `vitals--<person>`, Routinen, Erholung) · `plaene` · `routinen` (Raster) · `behandlungen`.
- **Bilder** (lib/manni/antwort-bild-gesundheit.ts, Prüfstelle `gesundheitBildAus`, eingehängt in `antwortBildAus`): `gesundheitsplan` (Reha/Wiedereinstieg als Leiste,
  Ziel als Pfad), `raster`, `gesundheit-woche` — NUR Zahlen, Tage, Kennungen und feste Wörter (Stufe 1 …, Routine 1 …), nie Titel/Namen/Notizen; Rot nur für Überfälliges.
  Zeichner `components/os/manni/AntwortBildGesundheit.tsx`, Erklärungen `lib/erklaerungen/manni-gesundheit.ts`. Ohne Einwilligung (b) wird das Werkzeug gar nicht
  angeboten — es gibt dann kein Bild, nur den ruhigen Hinweis auf Einstellungen › Datenschutz › Gesundheit.
- Oberfläche: Karte „Gesundheitspläne“ in Gesundheit › Erholung (Kachel `plaene`). Prüfgespräche `PRUEF_GESPRAECHE_PRIVAT` (eigene Liste, Sicht Privat).
  Tests: `tests/gesundheitsplan-modell.test.ts`, `tests/manni-gesundheit.test.ts`, `tests/manni-gesundheit-bild-zeichnen.test.ts`, `tests/manni-pruefgespraeche-privat.test.ts`.

## Ernährung & Einkauf zu zweit (seit 26.09.2026, online)
- Modell `lib/ernaehrung/modell.ts` (rein): Profile je Person (Konto = nur selbst, Gast = Haushalt), Stammliste
  (bevorzugte Lebensmittel + Hinweis), Vorrat, Gerichte (Rezepte), Plan + `planGerichte`, Einkauf mit Menge/Kategorie/
  für/von/Quelle. Helfer: `kategorieRaten`, `postenParsen`, `gleichesLebensmittel`, `fehlendeZutaten`, `warenkorbText`,
  `wendeAn` (PATCH-Schritte). Tests `tests/ernaehrung.test.ts`.
- Route `/api/state/ernaehrung`: GET (+ `ich`, `personen`, `budget`), **PATCH `{ ops }`** für alle Änderungen (kein
  Voll-Stand zurückschreiben — zu zweit am Handy), PUT nur Altweg. `/api/ernaehrung/vorschlag` (Woche für alle Profile,
  mit Rezepten, Vorrat abgezogen), `/api/ernaehrung/rezept` (ein Rezept, hängt am Plan-Feld). Nur Haushalt des Inhabers.
- Ansicht `components/os/ErnaehrungView.tsx` (in Gesundheit → Ernährung eingebettet); Manni `einkauf_setzen` (frei).
- **Profile nur selbst oder geteilt (08.10., Kevin, Branch `malin-sicht`):** Einkauf, Plan, Gerichte bleiben gemeinsam; Konto-Profile (Bedarf, Ziel,
  Unverträgliches) sieht nur die Person selbst, außer sie teilt Gesundheit mit der anfragenden Person (`darfGesundheitSehen`); Gäste-Profile für alle.
  EINE Filterstelle `profileFuerBetrachter` (lib/ernaehrung/modell.ts) für jede Antwort der Route (GET/PATCH/PUT, `ausliefern`). Ein Schritt auf ein
  fremdes Profil → 403, nichts gespeichert; `wendeAn(…, konten)` macht Profile mit Konto-Namen immer zu Konto-Profilen (kein „Gast“ unter fremdem
  Namen). PUT nimmt Profile nie aus dem Körper. Wochenvorschlag/Rezept rechnen mit allen Profilen, der Prompt verbietet Gründe aus Profilen in der
  Antwort (`PROFIL_DISKRET`). Wächter: tests/messlatte-malin.test.ts, tests/ernaehrung-sicht.test.ts.
- **Essensvorschläge personenneutral + Lese-Protokoll (08.10. nachm., Kevin, Branch `malin-sicht-2`):** Vorschlag/Rezept nennen keine Person und keine
  Variante je Person — Prompt (`PROFIL_DISKRET`, ohne Namen im Beispiel) UND Server: `lib/ernaehrung/neutral.ts` (`namenFuer` aus allen Profilen + Gästen,
  `ohneNamen` für Plan/Gerichtname/Zutat/Posten — dieselbe Funktion für Plan und Gericht, `schrittOhneNamen` „für <Name>“ → „für eine Portion“,
  `begruendungNeutral`, `gerichtNeutral` mit `fuer` = alle). Neue Modell-Ausgaben der Ernährung laufen dort durch. Wird das Profil einer ANDEREN Person
  ausgeliefert (geteilt), notiert `ausliefern` `leseZugriff(req, 'gesundheit', { betroffen })`. Wächter: tests/malin-sicht-2.test.ts.
- Gerichte-Bibliothek „Unsere Gerichte“ (26.09.): `Gericht` hat `favorit` + `notiz`; Helfer `gerichteFiltern`, `tagsHaeufig`,
  `imPlan`, `gerichtZuName`, `zutatenAusText`, `schritteAusText`. `/api/ernaehrung/rezept` nimmt auch `beschreibung`
  (Wunsch) oder `text` (eingefügtes Rezept, als `fremd()`); `/vorschlag` listet gespeicherte Gerichte (★ zuerst) und
  legt für sie kein neues Rezept an. Deep-Link `WEG.gericht(id)` → `?s=ernaehrung&g=<id>`.

## Nachträge aus „Doku“
- **Whoop-Export:** `lib/whoop-export.ts` + `/api/import/whoop` (ZIP, CSV oder
  neuester Export aus ~/Downloads, je Person). Knopf unter Gesundheit und
  Verbindungen. Neue Seiten: nie THEME, nie
  Rahmen-Kästen, nie Schrift unter 11, nie eine Null. Die alten Ansichten `/os/uebersicht`, `/os/aufgaben/board`, `/os/inbox/voll`,
  `/os/roadmap` und `/os/saeule/*` leiten weiter (next.config.mjs, Aufräumen 08.10.).

## Reha mit Manni betreuen (24.12., Plan `PLAN_2412_REHA_VAULT.md` › Block B/C; Wächter `tests/manni-reha-betreuen.test.ts`, `tests/manni-reha-vault.test.ts`)
- Alles additiv im Bestand `erholung--<person>`: `einstellungen.erinnerungen` (je Art `uebungen` · `checkin` · `termin` mit `an`/`um`/`tage`) und der Riegel
  `erinnert` (setzt NUR der Takt, zählt nicht zum Stand, geht nie in die geteilte Ansicht). Regeln rein in `lib/gesundheit/reha.ts` (Anlässe, Rezept-Rest,
  Reha-Woche, Gesprächszettel, Tagebuchzeile), Takt `lib/gesundheit/reha-server.ts`.
- **Erinnerungen nur in die Glocke** (`melde()` an die Person selbst, feste Titel ohne Werte) — kein Push, kein Telegram (Push-Regel: Privates nie als Push).
  Ohne Einwilligung (a) weder Meldung noch Riegel.
- Karten `reha_erinnerung` · `reha_tagebuch` · `reha_rezept_aufgabe` (alle Einwilligung (b), nur eigene Bestände); `gesundheit_lage` Teile `reha` und
  `zettel` (Gesprächszettel aus eigenen Einträgen seit dem letzten wahrgenommenen Termin, sonst 28 Tage → Karte `privat_notiz` im Privat-Vault).
- Nach dem Ja auf `reha_tagebuch` hängt `rehaTagebuchInVault` (lib/gesundheit/reha-vault.ts) EINE Zeile an `Gesundheit/Reha-Tagebuch.md` im eigenen
  Privat-Vault — nur mit eingerichtetem Vault, Einwilligung (a) und ohne Einwand von `privatLaufSperre`; wirft nie.
- Kein Rat: Zettel und Woche nennen nur Eingetragenes (`PLAN_HINWEIS`), Fragen für den Termin ergänzt die Person selbst.
- **Schmerz & Schübe (24.12.; Wächter `tests/manni-reha-schmerz.test.ts`):** additiv im selben Bestand — `ErholungEinheit.schmerz` (0–10) · `schwierigkeit` (1–5) ·
  `umfang` (eigene Worte, ≤ 120), alle optional; der Schritt `einheit` ergänzt eine schon eingetragene Programm-Einheit des Tages statt sie zu verdoppeln. Liste
  `schuebe?` (`Schub`: `sb-…`, beginn, ende?, bereich in den Worten der Person, seite? links·rechts·beidseits, staerke 0–10, ausloeser?/notiz? ≤ 300/1000), Schritt
  `schub` (anlegen/ändern, `ende: null` = wieder offen, Ende vor Beginn → 400), `weg` mit `liste: 'schuebe'`, Grenze 500 (413). **Bereich bewusst Freitext, keine feste
  Liste von Körperstellen** (Wortliste in `tests/privat-neutral.test.ts`). Geteilte Ansicht ohne Auslöser/Notiz. Rechnungen rein in `reha.ts` (`schmerzZuletzt`,
  `schuebeAktuell`, `schubZeile`; Zettel-Abschnitt „Schübe im Zeitraum“, Schmerz je Einheit unter „Übungen“) — nur Eingetragenes, nie eine Schwelle, die bewertet.
  Karten `reha_schub` (neu) und `schmerz`/`schwierigkeit`/`umfang` an `erholung_einheit` · `reha_tagebuch` (dort nur bei GENAU einem Programm).
  Das Bild `reha-woche` trägt dazu `schmerz` (Mittel der eingetragenen Werte der Woche, nur mit ≥ 1 Wert) und `schub` (der offene, nur Beginn + Stärke) aus `rehaKoerper` —
  nie rot, keine Bewertung, ohne Einträge fehlen beide Zeilen.


## Wirkung & Jahr (24.12.; Wächter `tests/manni-wirkung.test.ts`)
Rein `lib/gesundheit/wirkung.ts`, Leser `wirkung-server.ts` (nur vorhandene Leser: `koerperDaten`, Routinen, `erholungLaden`). Teile `wirkung`/`jahr` von `gesundheit_lage`, nur Privat + Einwilligung (b). Wirkung: 90 Tage, Recovery am nächsten Morgen Ja- gegen Nein-Tage, erst ab 5/5, Schwellen ±3/±8 Prozentpunkte (`WIRKUNG_SCHWELLEN`), fester Satz `WIRKUNG_SATZ` („Zusammenhang, keine Ursache“), nie Rot, nie Rat. Jahr: 364 Felder ab Montag, Pausen grau, keine Serie. Schmerz/Schübe sind Skalen — bewusst kein Verhalten.

## Karten zum Einrichten (25.12.; Katalog `lib/manni/aktionen/privat.ts`, Wächter `tests/manni-gesundheit-karten.test.ts`)
Sechs Karten in `PRIVAT_GESUNDHEIT` (Einwilligung (b), nur Modus Privat, nie „nur Business“, `freigabe: 'sitzung'`, nur der EIGENE Bestand, geschrieben NUR über die Route der Oberfläche):
- `tages_check_fragen` — GANZE neue Liste der Tages-Check-Fragen (nur Kennungen aus `CHECK_FRAGEN`, ≤ `CHECK_MAX`, Abgelöstes mit Satz) oder `alleAus`; PATCH `/api/gesundheit/alltag` `check`, Stand/409.
- `koerper_modul` — `haut` · `serie` an/aus; PATCH `/api/gesundheit/koerper` `modul`, Stand/409. Ausschalten löscht nichts.
- `erholung_einstellungen` — `vorschlag` an/aus, Pausen im Arbeitstag (an, alle … Min., von–bis); nicht genannte Pausen-Werte füllt `privatAufloesen` aus dem eigenen Bestand; PATCH `/api/gesundheit/erholung` `einstellungen`, Stand/409. Die Erinnerungen bleiben bei `reha_erinnerung`.
- `ernaehrung_profil` — Bedarf, Ziel, Unverträgliches, „nie“, „gern“ (Listen ≤ 40 × 60 Zeichen, nie gekürzt); nie ein Feld `person` (die Route nimmt die Sitzung), neues Profil mit dem Vornamen aus dem Konto; PATCH `/api/state/ernaehrung` upsert, Stand = Fingerabdruck der Profile. Die Vorschau nennt nur die Felder, nie den Inhalt.
- `sport_ziel` — Art, Titel, optional Datum, Zielzeit (h:mm:ss/mm:ss, Hyrox/Laufen), Distanz (Laufen), Übung + kg (Kraft), Notiz; PUT `/api/sport` `ziel`, Kennung = Kennung der Karte.
- `sport_einstieg` — nur solange der Einstieg offen ist: Plan-Art, Tage je Woche (1–6), optional Bestzeiten → `ausgang` + Vorschlagswoche (`vorschlagWoche`, ab Montag) + `einstieg fertig`; danach keine Karte mehr (ein gepflegter Wochenplan wird nie überschrieben).
Kein Rat, keine Bewertung — nur, was die Person nennt.

## Gesundheit einrichten (25.12.; Wächter `tests/gesundheit-einrichtung.test.ts`)
Inhaber: „Ich will mir jetzt die Tage alles einstellen mit ihm zusammen.“ EINE Liste aller Einstellungen des Bereichs: `EINRICHTUNG_SCHRITTE` in `lib/gesundheit/einrichtung.ts`
(rein; feste Kennungen — stehen in gespeicherten Abläufen, nie ändern), Fakten nur ja/nein + Zähler aus den EIGENEN Beständen (`einrichtung-server.ts`, jeder Teil fail-safe:
Lesefehler = „steht nicht“, WHOOP roh, nie ein Wert/Titel). Ohne Einwilligung (a) ist alles außer der Einwilligung gesperrt; WHOOP ohne Konfiguration entfällt.
- Route `GET /api/gesundheit/einrichtung` NUR die Person selbst (kein ?fuer, Dienstweg 403) + Lese-Protokoll. Karte `components/os/gesundheit/EinrichtungKarte.tsx` oben unter
  Gesundheit › Heute (nur eigene Ansicht; steht alles: eine Zeile).
- Ablauf `gesundheit-einrichten` (lib/ablauf/arten, Privat, Start nur mit (b)): Schritte = offene Einträge, `pruefen` liest neu und hakt NUR ab, was wirklich steht (sonst 409),
  die Art schreibt nichts. `nurSeite`-Schritte (Einwilligungen, WHOOP, Teilen, Kopf & Energie) zeigt Manni nur — nie eine Karte. Neue Einstellung = Zeile in der Liste
  (+ `karten` nur aus `AKTIONEN_PRIVAT`, die Kreuzprobe im Wächter wird sonst rot).
