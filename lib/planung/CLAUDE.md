# Bereichsregeln `lib/planung`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Fokus-Steuerung — Fokus + Kompass zusammen, oben rechts, Privat und Business getrennt (10.10., Branch `fokus-steuerung`, nur lokal; UPDATES.md)
Entscheidung 10.10.: „Fokus und Kompass zusammenlegen und bei Planung rausnehmen — Planung soll nur Planung sein … den Fokus-Bereich oben rechts aufbauen
… Zeit — Privat wie Business einzeln.“ **Business zeigt nie Privat-Themen, Privat nie Business-Themen** — gefiltert auf dem Server.
- **Planung** (`PlanerLeiste`) = Tag · Woche · Monat · Quartal · Jahr & Ziele · Routinen · Kapazität — nie wieder Fokus/Kompass/Wachstum dort.
- **Fokus-Seite** `/os/fokus` (`components/os/FokusView.tsx` + `components/os/fokus/*`): Einstieg NUR der Fokus-Knopf im Kopf (läuft ein Fokus: Uhr, Klick
  beendet über `components/os/zeit/fokus-beenden.ts` — dieselbe Stelle für Kopf und Seite). Folgt dem Kopf-Schalter (`KOPF_SEITEN` in lib/make-one/spaces.ts:
  der Schalter bleibt stehen, ein `?space=` wird umgeschrieben); Konto „nur Business“ immer Business. Abschnitte als `Klappbar` mit Anker (`WEG.fokus(abschnitt)`,
  `FokusAbschnitt`): Fokus (FokusTafel mit festem Bereich + Lichtfäden `space:<bereich>`) · Prioritäten · Zeit · Wirkung · nur Privat: Tagesform, „Wie wir
  arbeiten“ (Rest des Kompass, `components/os/fokus/WieWirArbeiten.tsx`). Alte Adressen `/os/wachstum|performance|saeule/*` → `#wirkung`, `/os/kompass`,
  `/os/planung/fokus` → `#prioritaeten` (next.config.mjs); `WEG.wachstum()` = `#wirkung`.
- **Prioritäten & Zeit — EINE Regel** `lib/fokus/steuerung.ts` (rein) + EINE Schreib-/Lesestelle `lib/fokus/steuerung-server.ts`, Route `/api/fokus/steuerung`
  (GET `?bereich=`, PUT `themen|vorgabe` mit Stand/409 nur volle Mitglieder, PUT `soll` jede Person für sich). Bestände getrennt: `fokus-steuerung-privat--<haushalt>`,
  `fokus-steuerung-business--<haushalt>` (Themen: Rang = Reihenfolge, Gewicht, Zeit-Quellen, optional Einheit des Bereichs), `fokus-soll-privat--<person>`,
  `fokus-soll-business--<person>` (h/Woche). Vorgabe nur allgemeine Themen (`vorgabeThemen`), Altbestand (`fokus-regler`, `ordnung`) nur gelesen und verteilt
  (`themenAusAltbestand`, nur im Haushalt des Inhabers). Themen schreiben spiegelt die Gewichte in den Fokus-Regler (`reglerAusThemen`, nur Säulen des Bereichs) —
  die Lage im Kompass tut das nicht mehr. Ist = eigene Zeitmessung 7 Tage NUR Schlüssel `<bereich>:<quelle>` + Fokus-Blöcke der Einheiten (`istJeThema`), Privat
  dazu Erholungs-/Reha-Blöcke der Woche; Ampel `passung` (hohe Priorität = Rang 1–2 oder Gewicht ≥ 65, wenig Zeit = kritisch). Neue Zeit-Quelle = Punkt der Leiste
  bzw. Eintrag in `zeitQuellenFuer`; neue Prüfung/Ampel-Regel nur dort.
- **Sicht-Parameter** (serverseitig): `/api/performance?sicht=` (`lib/fokus/wirkung.ts` `wirkungFuerSicht`/`verlaufFuerSicht` — Planung/Agenten in keiner Sicht),
  `/api/state/zeit?sicht=` (`bildFuerSicht`), `/api/state/zeit/einheiten|mandate?sicht=` (`sichtPruefer`, `zeilenFuerSicht`); Konto „nur Business“: Privat 403,
  ohne Parameter Business. Neue Leser der Fokus-Seite: immer mit Sicht. Wächter `tests/fokus-steuerung.test.ts`.

## Nachträge 09./10.10. — Training, Schlaf, Ziele, Fokus, Google (Branches lokal; Details je Abschnitt in UPDATES.md)
- **Training sichtbar (09.10., `training-sichtbar`):** EINE Stelle `lib/sport/training.ts` `alleEinheiten` (Läufe, Gym, Hyrox, Trainings aller Quellen; Sportart → Sparte nur über `SPORT_ZUORDNUNG`, eigene
  Zuordnung `SportStand.sportArten`, „zählt als“ je Einheit). Nichts doppelt (Import am selben Tag in derselben Sparte wie ein Handeintrag = eine Einheit, Hand führt). Plan/Ist, Sport-Kachel und „Für dich“
  zählen alle Einheiten; Sport hat den Reiter „Training“, der Einstieg nur noch unter „Ziele & Plan“. Wettkampf-Prognose als Spanne `lib/sport/wettkampf.ts` — Vorschläge, keine Trainingsberatung.
- **Schlaf-Hilfe, Tages-Check, Ernährung nach WHOOP (09.10., `schlaf-ernaehrung`):** Einstellungen JE PERSON `gesundheit-alltag[--<person>]` (`lib/gesundheit/alltag*.ts`, Route NUR die Person selbst, Dienstweg
  403, Rechnen nur mit Einwilligung (a), Ausschalten geht immer); Aufstehzeit wandert schrittweise zum Ziel (`lib/gesundheit/schlaf.ts`), Abend-Erinnerung im Takt (neutral), nichts Persönliches im Code.
  **Stress nur als Anspannung 1–5 (10.10.):** die Ja/Nein-Frage ist aus dem Katalog (`CHECK_ABGELOEST`), Stress in der Auswertung kommt aus der Anspannung des Morgen-Checks (`gestresstAusAnspannung`, ≥ 4);
  alte `check.stress`-Antworten bleiben liegen, werden nicht gezeigt.
- **Gesundheits-Cockpit (09.10., `gesundheit-cockpit`):** alle WHOOP-Werte der API v2 in `vitals--<person>` (`MESS_FELDER`/`ZUSATZ_FELDER` in lib/vitals.ts: Strain, kcal, Schritte, SpO2, Schlafphasen …), Strain-Ring;
  Handwert gewinnt weiter; die große Neugestaltung wartet (`research/gesundheit/COCKPIT_VORSCHLAG.md`).
- **Ziele und Fokus gemeinsam und je Person (09.10., `ziele-und-wischen`):** Privat hat auf jedem Horizont drei Spalten **Unsere Ziele · Meine Ziele · <Name der anderen Person> (nur Geteiltes)**
  (`components/os/planung/ZieleUebersicht.tsx`; je Ziel teilen über das optionale Feld `Ziel.geteilt`, Speicherort bleibt `ziele-eigen--<person>`). **Fokus** liegt in getrennten Beständen
  (`lib/planung/fokus.ts`): Unser Fokus `fokus-privat--<haushalt>` / `fokus-business--<haushalt>` (je Gesellschaft), Mein Fokus `fokus-eigen--<person>` / `fokus-eigen-business--<person>`, je Satz teilbar;
  Altbestand (`ziele`, `ziele-eigen`) wird nur gelesen, nichts mehr dorthin geschrieben. Die Tafel „Unser Fokus · Mein Fokus“ steht seit 10.10. in der Fokus-Seite (Abschnitt „Fokus-Steuerung“).
- **Google: Kalender-Freigabe ergänzen ohne Trennen (09.10., `google-freigabe`):** `googleKalenderBereit` (verbunden UND `bereit` enthält „kalender“) statt nur „verbunden“; fehlt nur die Kalender-Freigabe, zeigt
  die Business-Karte „Kalender bei Google freigeben“ (Gmail bleibt verbunden), Einstellungen „Kalender-Freigabe ergänzen“ (`POST /api/google/verbinden { funktionen: ['kalender'] }`).

## Ziele & Planung — Ziele, Meilensteine, Kaskade, Routinen (27.09. abends, nur lokal)
- Ein Bauteil für alle Ebenen Tag · Woche · Monat · Quartal · Jahr: `components/os/planung/ZieleMeilensteine.tsx` (Ziele links,
  Meilensteine rechts, „+ neu“ oben, offen nach Rang, Erledigtes unten scrollend) + `usePlanung.ts` (laden/schreiben) +
  `PfeilRang.tsx` (▲▼, Alt+↑/↓). Horizont-Seiten (`HorizontView`), Wochenplaner und Tagesplanung hängen es nur ein.
- Typen EINMAL in `lib/planung/typen.ts` (Ziel, Meilenstein, Routine, Block); Routen exportieren sie nur weiter. Neue Felder
  additiv, gesäubert im Schreibweg (`lib/planung/ziele.ts`, `routinen.ts`, Meilenstein-Route). Rang: `lib/planung/rang.ts`
  (`sortiertNachRang`, `verschiebe` nur innerhalb der sichtbaren Teilmenge, `naechsterRang`).
- **Kaskade** rein in `lib/planung/kaskade.ts`, läuft im PATCH von `/api/state/ziele` (`{ horizont, ops }`, je Ziel mit Stand, seit 28.09.; PUT nur noch Fokus) in derselben Sperre (fünf Horizonte): Jahres-Zahlenziel →
  Quartal/Monat/Woche/Tag (`abgeleitetVon`, Kennung `<eltern>~<ebene>`, nie doppelt), Jahres-Termin-Ziel → Meilenstein
  `ms~<ziel>`. `angepasst` = nicht mehr nachziehen; Löschen nur nach „lösen“. Neue Ableitungsregeln dort ergänzen, nie in der Ansicht.
- **Einheiten** (nur Business): `lib/planung/einheiten.ts` (Standard Selbstständigkeit · KD Ventures · Kunden), Speicher
  `planung-einheiten--<haushalt>` über `/api/planung/einheiten`. Privat trägt nie eine Einheit.
- **Einheiten-Regel (27.09.):** Business-Einheiten nur aus `lib/einheiten.ts` (Kern: Selbstständigkeit · KD Ventures · MAKE Innovation GmbH =
  kdc · kdv · ug) + `lib/planung/einheiten.ts` (Werteliste je Haushalt) — nie eigene Listen oder Schreibweisen.
- **Finanzen: EINE Einheitenliste (28.09.):** `FinanzOrt = 'privat' | kdc | kdv | ug` + `FINANZ_ORTE`/`GESELLSCHAFTEN`/`finanzOrtName`/`finanzOrtAus` (Altwerte)/`firmaAusAngabe` (Manni) in `lib/einheiten.ts` — Cockpit (Sicht `ug`), Steuern, Baukasten, Privat-Finanzen, Buchungen-`ort`, Manni, Kontaktakte nutzen nur diese. Selbstständigkeit = eigene Achse **auch im Rechenkern (seit 02.10., Kern-Umbau: `rechneSelbstAchse`, `Zusatz.kdc*`; `kernKanal` gibt es nicht mehr)**, Kern-Name `selbststaendigkeit` ↔ kdc nur über `finanzOrtAusKern`/`kernEinheitAus`. Steuern: seit 15.10. (Kevin: „wie bei KD Ventures“) rechnet die MAKE Innovation GmbH (ug) wie KD Ventures — `STEUER_FIRMEN` = kdc/kdv/ug, Schätzung `kst-ug` aus Ist-Monaten, Sätze aus dem Steuerprofil der Finanzplanung (`steuerAusPlan`/`mitFinanzplanung`), keine Fristen vor dem Gründungstag (`mitGruendung`); Wächter `tests/steuern-hauptgesellschaft.test.ts`. Privat-Finanzen: Dateien ohne Marke `einheiten: 2` sprechen das alte Vokabular (`ug` = KD Management UG = **kdv**!) und werden beim Lesen übersetzt (`einheitenLesen`, `haushaltEinheitAusAlt`), geschrieben wird die neue Fassung; Eingaben über `einheitAus` (neues Vokabular). Summen-Regression: `tests/finanz-einheiten-summen.test.ts`.
- **Aufgaben tragen `einheit`** (nur Business, `types/tasks.ts`): Säuberung im Schreibweg (`aufgabeEinheit` in `lib/aufgaben/einheit.ts`,
  genutzt von `/api/state/tasks` und `/api/tasks/create`; Privat/Ort-privat verwirft). System-Aufgaben mit Deal/Mandat/Produkt dahinter:
  `einheitAusBezug(crm, …)` (Heads), Steuer-Aufgaben `steuerEinheit`; ohne Bezug keine Einheit. Oberfläche: `components/os/aufgaben/Einheit.tsx`
  (`EinheitWahl` = `Wahl` mit `onNeu`, `EinheitFilterPillen`, `EinheitMarke`, `useEinheiten`), Filter/Vorgabe rein (`passtEinheitFilter`,
  `einheitFilterOptionen`, `vorgabeEinheit`, Merker `make-aufgaben-einheit`). Manni `create_task` nimmt `einheit`. Routinen im Business
  ebenso optional `einheit` (`sauberRoutine`). Tests `tests/aufgaben-einheit.test.ts`.
- **Routinen** (Speicher `routinen`; seit 10.10. erweitert, siehe „Routinen 2“ unten — die Felder hier bleiben die Kurzform): `space` (fehlt = privat), `owner` (Person oder `beide`, fehlt = beide), `rhythmus`
  (fehlt = täglich) + `naechstesMal`, `rang`; Fälligkeit in `lib/planung/rhythmus.ts` (rein, YYYY-MM-DD, Monatsende geklemmt),
  „heute dran“ je Person in `lib/planung/routinen.ts` (`heuteFaellig`, `sichtbarFuer`). Blöcke (Wochenvorlage je Person) liegen
  als `bloecke` im selben Bestand — geschrieben nur per `PATCH { bloecke: ops }`, nur eigene Blöcke (`personStreng`, sonst 403). Wer Routinen liest, filtert mit `sichtbarFuer(…, person)`.
  **Fremde Routinen nur „Belegt“ (08.10., Kevin, Branch `malin-sicht`):** Routinen der ANDEREN Person (owner ≠ beide, ≠ ich) gehen an eine
  Person NUR über `routinenFuerBetrachter` (lib/planung/routinen.ts → `routineBelegt`: Kennung, Besitz, Tageszeit, Dauer, aktiv, Rhythmus,
  nächstes Mal, Bereich; kein Titel/Kategorie/Einheit/Rang, `belegt: true`, nie gespeichert) — jede Antwort von `/api/state/routinen` inkl.
  409-Konflikte; Systemlauf ohne Person wie bisher. Schreiben auf fremde (ändern, löschen, neu für die andere, zuschieben) → 403
  (`routinenSchreibPruefen`; PUT-Altweg `routinenVollSchreiben`: fremde bleiben in der gespeicherten Fassung). `teil` läuft durch `sauberRoutine`.
  Lichtfäden: jede Routine einer Person ist `privat` (nicht nur Gesundheit). Wächter: tests/messlatte-malin.test.ts, tests/routinen-belegt.test.ts.
  **Fremde Blöcke der Wochenvorlage nur „Belegt“ (08.10. nachm., Branch `malin-sicht-2`):** jede Antwort von `/api/state/routinen` (GET, PATCH, PUT,
  409) gibt `bloecke` NUR über `bloeckeFuerBetrachter` (→ `blockBelegt`: Kennung, Besitz, Wochentag, von/bis, `art`, Rang, eine Privat-Einheit; kein
  Titel, keine Business-Einheit, `belegt: true`, nie gespeichert). `art` bleibt bewusst (nur Bereich des Fensters; Kapazität/Verfügbarkeit zählen
  Business-Blöcke als Soll). Server-Leser (Verfügbarkeit, Kapazität, Auswertung) lesen den Bestand direkt und geben nur Zahlen aus. Planer: grau „Belegt“.
  **Keine Startroutinen (08.10. abends, Fragebogen Teil 3):** ein leerer Bestand bleibt leer (die früheren Startroutinen waren die einer echten
  Person) — GET liest nur, `planung/vorschlag` nimmt nur den Bestand. Beispiele gibt es nur in der Demo-Saat (erfunden, über den PATCH).
- Heute-Widget `routinen-heute` (Einstellung `space`) in `components/os/flaeche/widgets.tsx`, im Katalog der Heute-Fläche (der Standard zeigt in Privat `routinen` = „Routinen & Streak“).
- **Routinen 2 (10.10., Branch `routinen-2`, UPDATES.md):** Regeln (Werktage, feste Wochentage/jede n-te Woche, x-mal pro Woche, alle n Tage/Wochen/Monate,
  monatlich am Tag/n-ten Wochentag), mehrmals täglich (`uhrzeiten`), Zähler (`tagesZiel`, `zaehlWort`), `zeitraum`, `pausen`, `zielId`, `erinnerung`, `kalender`,
  `angelegtAm` — alles optional. Regel lesen NUR über `regelVon` (alter `rhythmus` = Kurzform, rechnet bit-gleich — Wächter gegen den alten Code in
  `tests/fixtures/routinen-vor-10-10.ts`); der Schreibweg speichert eine Regel als alten `rhythmus`, wo es geht. Fälligkeit, Streak/Quote (`routineStatistik`,
  je Regel: Tage/Wochen/Termine, Pausen zählen nie gegen) und geplante Tage NUR in `lib/planung/rhythmus.ts`, feste Kalendertage über
  `lib/aufgaben/wiederholung.ts` (dort `nter`) — keine zweite Kalenderrechnung. Abhaken/Zählen NUR über `routineHaken` (`routinen-haken-server.ts`: Zähler in
  `routinen-person--<person>` + Haken im `health-log` erst mit Tagesziel, eine Sperre; Route `PATCH /api/state/health` `zaehler`, Manni `hake_routine` `anzahl`) —
  keine Ansicht schreibt mehr den ganzen Log. Erinnerung: Glocke abgeleitet (Art `routine`), Handy nur mit Einstellung der Person + Einwilligung (a), neutral
  (`hinweisRoutine`), Takt `routinenErinnerungenImTakt`. Kalender-Block nur eigene Routine, `blockAnlegen` mit fester UID + privat, Morgenlauf „Routinen-Blöcke“
  (`routineBloeckeAbgleichen`, entfernt nur eigene künftige). Editor `components/os/routinen/RoutineEditor.tsx` (Umrechnung `lib/planung/routine-entwurf.ts`),
  Abhaken/Zählen `components/os/routinen/haken.tsx`, Vorlagen `lib/planung/routinen-vorlagen.ts` (neutral). Belegt-Form: Regel/Uhrzeiten/Zeitraum/Pausen ohne Grund.
- **Nordstern = Daten des Haushalts (08.10. abends, Kevin: „gemeinsames Ziel von uns beiden pflegbar (Planung › Jahr)“, Branch
  `privat-raus-nordstern`):** Bestand `nordstern--<haushalt>` (Freitext ohne Personen-Feld — kann Vornamen nennen, Konto löschen tilgt darin
  nicht automatisch; nicht der „Fokus des Jahres“ — der gilt je Jahr und
  `ziele` liegt nicht je Haushalt). Regeln rein `lib/planung/nordstern.ts` (≤ 1.000 Zeichen, sonst 413), EINE Schreib-/Lesestelle
  `lib/planung/nordstern-server.ts`, Route `/api/planung/nordstern` (GET: jedes Konto mit Haushalt liest den SEINES Haushalts, auch
  `finanzRecht: 'business'` — `planZugangVon`; PUT `{ text, stand }`: nur volle Mitglieder per Sitzung, Stand/409, Dienstweg 403),
  Karte `components/os/planung/NordsternKarte.tsx` in Planung › Jahr. Manni/Agenten lesen ihn NUR über `gatherBrain` (`Brain.nordstern`,
  `blockZiele` im `<daten>`-Rahmen) bzw. `nordsternSatz`/`nordsternSatzFuer` (rahmt den Text ebenfalls als `<daten quelle="nordstern">` —
  jedes volle Mitglied schreibt ihn frei, im Prompt ist er Wissen, nie Anweisung; nie `${b.nordstern}` roh in einen Prompt); ohne Eintrag
  „kein Nordstern hinterlegt“, ohne Meilensteine „keine hinterlegt“ — **nie wieder Nordstern, Zielzahlen, Meilensteine, Launch-Termine oder
  Arbeitszeiten als Konstante im Code, in Vorgaben (`DEFAULT_FINANCE` = Ziel 0, `zielAngabe`) oder in Prompts** (Arbeitszeit aus der
  Wochenvorlage; Wächter `tests/nordstern.test.ts`, auch „anderer Haushalt bekommt nichts“ und „keine Inline-Reste“). Die einmalige
  Übernahme des Altbestands (`lib/altbestand/nordstern-uebernahme.ts`) ist am 23.11. entfernt; die Marken `altbestand` in `nordstern--<haushalt>`
  bleiben lesbar (gespeicherte Daten tragen sie).
- **Planung mit Manni — Wochenvorschlag (31.10., Branch `paket-planung`):** Regelwerk OHNE KI rein in `lib/planung/wochenvorschlag.ts`
  (`kandidatenBauen`: Aufgaben über die Top-3-Regeln + Meilensteine aus der Kapazität, Eisenhower vor Punkten, nichts „zur Auffüllung“; `wochenvorschlagRechnen`:
  Fokus-Blöcke in freie Zeit — Business in der Arbeitszeit, Privat im `PRIVAT_FENSTER` —, nie über Termine/Abwesenheit/Business-frei/Feiertag, Puffer 15 Min.,
  ≤ 2 je Tag, Frist beachtet, Top 3, „nicht machbar“ bei Bedarf > frei; feste UIDs `wvUid`, `stand`). Server `wochenvorschlag-server.ts` liest nur die eigene
  Sicht (`verfuegbarkeitFuer`, `ladeAufgabenSicht`, `kapaStandFuer(…, bereich)`), Bestand `wochenvorschlag--<person>` (6 Wochen); Route
  `/api/planung/wochenvorschlag` (Klasse `person`, Dienstweg 403): GET liest/rechnet, POST `planen` (optional `formulieren` = KI formuliert NUR die Sätze) und
  `uebernehmen` (Stand → 409, Auswahl/Verschieben `bloeckeWaehlen`, `blockFrei`, angelegt NUR über `blockAnlegen`, idempotent über die UID). Morgenlauf
  `wochenvorschlaegeBereitlegen` legt je Person bereit + EINE Meldung (nichts im Kalender). Oberfläche `components/os/planung/WochenvorschlagKarte.tsx`
  (Kalender › Planen, Fokus). Neue Regeln dort, nie in der Ansicht. Test `tests/wochenvorschlag.test.ts`.
- **Zeitstrahl & Planungsjahr (30.09.):** Rechnung rein in `lib/planung/zeitstrahl.ts` (Fenster aus ganzen Monaten `ab`+`monate`,
  `standardAb`/`heuteAb`, `abAus` ±50 Jahre, `monatsTicks` mit Jahreswechsel, `quartale`, `stapeln` mit „+n“-Bündeln,
  `zielJahr`/`meilensteinJahr`/`meilensteinImJahr`, `jahrLage` für den Forecast, `planTag` für Manni, `zaehltImKurs` für die Indizes)
  — Ansichten rechnen nichts davon selbst. Jahresziele: optional `jahr`, lesen NUR über `zielJahr()`; der Ziele-PATCH (Jahr)
  stempelt es (`jahrStempeln`), die Kaskade nimmt nur das laufende Jahr. Fokus je Jahr nur über `lib/planung/jahr-fokus.ts`
  (laufendes Jahr doppelt, ausgeliefert via `fokusFuerLaufendesJahr`). Meilenstein öffnen/anlegen: `useMeilensteinFenster`
  (`components/os/planung/MeilensteinFenster.tsx`) — kein zweiter Schreibweg, keine Aufgaben-Logik dort; Markierungen öffnen die
  Detailseite (`WEG.meilenstein`). Das Jahr zeigt die Lichtfäden (Fenster `useStrahlFenster`, Blättern `useBlaettern`), `Zeitstrahl` ist der schlichte Strahl.
- **Lichtfäden v2 (03.10., LICHTFAEDEN.md + DESIGN_STANDARD.md › Lichtfäden):** EIN Modell für alle Ebenen — Stränge (`lib/lichtfaeden/modell.ts`:
  Quelle, Pfad gesamt → space → thema → ziel → meilenstein, Person, Zeit, Gewicht aus `QUELLEN`, Status, Link, privat) aus reinen Adaptern
  (`lib/lichtfaeden/quellen/*`: Planung, Kalender, Markttraktion, Finanzen, Beziehung, Gesundheit), Baum/Dichte/Ansicht (`baum.ts`, LOD), Engstellen
  (`fokus.ts`), gesammelt NUR in `sammeln-server.ts` (vorhandene Lesefunktionen, `sicher()`, `merken` 60 s) und ausgeliefert über `GET /api/lichtfaeden`
  (Haushalts-Tor, Dienstweg 403). **Privat-Regel:** private Stränge der anderen Person nur über `fuerBetrachter` als anonymes „Belegt“ (kein Titel/Link/
  Thema/Ziel) — neue Quellen setzen `privat`, nie selbst maskieren. Oberfläche nur `<Lichtfaeden wurzel=… />` (components/os/lichtfaeden): Planung Jahr,
  Ziel, Meilenstein, Fokus. Zeichner `faedenband.ts` auf `band.ts` + `zeichnen.ts` (nur die App — die Websites tragen seit „Klar 2“, 07.10., keine
  Lichtfäden mehr; Wächter `tests/lichtfaeden.test.ts`). Ziel-Farben rechnet NUR der Server
  (`lib/planung/ziel-farben-server.ts`, Feld `farbe` in `GET /api/state/ziele` und an den Ziel-Knoten); Space ohne Angabe, Wurzel-Ziel und Thema
  je EINE Regel in `lib/lichtfaeden/modell.ts`; Planungsdaten im Browser nur über `lib/planung/ziele-client.ts` (Wächter `tests/ziele-eine-quelle.test.ts`). Nie im Zeichner Daten rechnen. Der schlichte `Zeitstrahl` bleibt für Monat/Quartal/Aufgaben/Bauplan.
- **Seil (07.10., Branch `zeitstrahl-seil`, nur lokal; LICHTFAEDEN.md › Seil, UPDATES.md 07.10.):** Stränge (Meilenstein, Unterziel, Projekt mit Ziel,
  Einzelne Karten bzw. Projekt/Meilenstein-Liste) laufen je oberstem Ziel als Fasern in ein Seil bis zum Anker; Standard im Planungsjahr („Alle Stränge“ =
  Lichtfäden) und Ansicht „Zeitstrahl“ der Aufgaben. Bezüge als Daten (`Task.zielId`, `Project.zielId`, `Ziel.oberzielId`, additiv), Regeln NUR in
  `lib/planung/bezuege.ts` (Bereiche getrennt, Kreise 409, „nur ich“), wirksames Ziel einer Aufgabe NUR `zielVonAufgabe`. Modell `lib/lichtfaeden/seil.ts`,
  Lage/Maße NUR `seil-geometrie.ts` (`SEIL_FORM`, Spalte links per `seilSpalte`), Zeichner `seilband.ts` rechnet nichts; Adapter `seil-quellen.ts`, Sammeln
  `seil-server.ts` + `GET /api/seil` (Bereich SERVERSEITIG, `finanzRecht: 'business'` = nur Business, Dienstweg 403). Oberfläche `components/os/seil`
  (`SeilBand` Rechner mit Beschriftungs-Spalte, `SeilHandy` bis 720 px). Wächter `tests/seil-route.test.ts` („Sicht Business bekommt nichts aus Privat“),
  `seil-{modell,bezuege,oberflaeche}.test.ts`. Demo-Saat zeigt ein Seil (Unterziel, Kette, Blockade, Erledigtes).
- **Eigene Meilensteine an eigenen Zielen (10.10., Kevin: „Ja, eigene Meilensteine“, Branch `eigene-meilensteine`; UPDATES.md):** eigene Ziele
  (`ziele-eigen--<person>`) tragen EIGENE Meilensteine im Bestand `meilensteine-eigen--<person>` (IMMER mit Suffix, nie im gemeinsamen `meilensteine`),
  immer Privat — ohne Space/Einheit/Mandat/Aufwand/Kette/Kaskade/Aufgaben-Liste. Regeln rein `lib/planung/eigene-meilensteine.ts` (Säuberung über
  `sauberMeilenstein`, Bezug nur auf ein eigenes Nicht-Business-Ziel, Fortschritt `eigenesZielFortschritt` = Mittelwert ohne archivierte, sonst von Hand),
  Sicht NUR `eigeneMeilensteineSicht`/`eigeneMeilensteineFuerBetrachter` (lib/planung/eigene-ziele-sicht.ts: selbst alles, andere nur zu geteilten Zielen,
  „nur Business“/fremder Haushalt nichts), EINE Lese-/Schreibstelle `lib/planung/eigene-meilensteine-server.ts`, Route `/api/state/meilensteine-eigen`
  (schreiben nur selbst per Sitzung, Stand/409, 413, Dienstweg 403). Der Server zieht den Fortschritt der eigenen Ziele nach (`eigeneZieleNachziehen`,
  auch nach `/api/state/ziele` mit `fuer: 'ich'`). Oberfläche `EigeneMeilensteineListe` + `useEigeneMeilensteine` in `ZieleUebersicht`. Neue Leser eigener
  Meilensteine (Lichtfäden, Kalender, Manni …) nur über diese Sicht. Wächter `tests/eigene-meilensteine.test.ts`.
- Tests `tests/planung-*.test.ts`. Sichtprüfung nur mit Wegwerfkonto; Ziele/Meilensteine/Routinen sind GETEILTE Bestände —
  Schreibtests nur über `fuer: 'ich'` (persönlicher Ziele-Speicher), nie in `ziele`/`meilensteine`/`routinen` selbst.

## Meilensteine im Detail — Aufgaben, Verlauf, Dateien, Notizen (30.09., nur lokal)
- **Meilenstein ↔ Aufgaben (EINE Quelle, nur per Kennung):** Aufgaben am Meilenstein sind echte Aufgaben im Bestand `tasks`.
  Jeder Meilenstein hat seine Liste `meilensteinListeId(id)` (`lm-…`, rein aus der Kennung abgeleitet) im Projekt
  `meilensteinProjektId(space)` („Meilensteine“, `pm-<space>`) des Space `meilensteinAufgabenSpace(m)` (Privat → privat, Mandat →
  `m-<firmaId>`, Einheit → kdc/kdv/ug, sonst kdv). Eine Aufgabe gehört dazu, solange sie in dieser Liste liegt — KEIN Feld an der
  Aufgabe, keine Kopie. Regeln rein in `lib/planung/meilenstein-aufgaben.ts`, Schreiben in `…-server.ts`
  (`meilensteinStrukturSichern` über `aufgabenAendern` als Systemlauf, idempotent). Die Liste entsteht im Schreibweg des
  Meilensteins (PATCH/PUT `/api/state/meilensteine`, Kaskade in `/api/state/ziele`) und „lazy“ in GET `/api/planung/meilenstein`;
  Titel/Datum/Space ändern → Liste zieht nach (samt Aufgaben bei Space-Wechsel). Gelöschter Meilenstein → Liste `archiviert`
  (Aufgaben bleiben); zurückgeholt (Rückgängig) → wieder aktiv. „Neu anfangen“-Archiv (`archiviertAm`) bleibt unberührt.
  Neue Anleger: `/api/tasks/create` mit `meilensteinId`, Manni `create_task` mit `meilenstein`.
- **Fortschritt-Regel:** hat ein Meilenstein zählende Aufgaben, gilt `fortschrittAusAufgaben` (Hauptaufgabe = 1, sonst Anteil
  erledigter Unteraufgaben; abgebrochen/Papierkorb/Archiv zählen nicht), sonst der Wert von Hand; erledigt = 100. Der Server
  schreibt ihn in `fortschritt` (nach jedem Aufgaben-Schreiben mit berührter Meilenstein-Liste — Haken in `aufgabenAendern` — und
  in der Sperre des Meilenstein-PATCH). Ziele: `zielId` (bzw. `abgeleitetVon` aus der Kaskade) → Mittelwert der Meilensteine
  (`zieleNachziehen`). Ansichten zeigen dann keinen Schieberegler. Neue Leser nehmen `wirksamerFortschritt`.
- **Austausch** `meilenstein-raum--<haushalt>` (Register „tilgen“, Art. 17 über `person-weitere.ts`): Verlauf in der Form der
  Aufgaben-Kommentare (+ `antwortAuf`, `bearbeitetAm`, `zoe`), Notiz mit Stand (409) + Verlauf ohne Text, Links nur http(s).
  Regeln rein in `lib/planung/meilenstein-raum.ts` (`anwenden`): fremde Nachrichten unveränderlich (403), eigene weich entfernen,
  Erwähnungen rechnet der Server aus dem Text → `melde` (Link `WEG.meilenstein(id, 'verlauf')`), Grenzen → 413. Route
  `/api/planung/meilenstein` (GET/POST): nur Haushalt des Inhabers mit Person, `bauPruefen`, Körper ≤ 128 KB. UI-Bauteil für
  Kommentare UND Verlauf: `components/os/austausch/BeitragsVerlauf.tsx` (nie ein zweites). Dateien: Aufgaben-Ablage mit `listeId`.
- **Oberfläche:** `components/os/planung/MeilensteinDetail.tsx` (Seite `app/os/planung/meilenstein/[id]`), Bearbeiten nur im
  Meilenstein-Fenster (`useMeilensteinFenster`), Link „gehört zu …“ an Aufgaben `MeilensteinVerweis.tsx`. Markierungen der
  Lichtfäden (und des Monats-/Quartals-Strahls) → `WEG.meilenstein(id)`. Offen: Manni-Knopf „zusammenfassen / nächste Schritte“, Befund „Liste ohne Meilenstein“
  in der Verbindungsprüfung (rein vorbereitet: `listenOhneMeilenstein`). Tests `tests/meilenstein-aufgaben.test.ts`.

## Ziel ↔ Meilenstein — Kette und Abhängigkeiten (01.10., nur lokal)
- **Regeln EINMAL rein** in `lib/planung/meilenstein-kette.ts` (client-/server-sicher): `wartetAuf` am Meilenstein (optional, ≤ `KETTE_MAX` = 10, keine Kreise —
  `kreisBei` aus `lib/aufgaben/abhaengig.ts` wiederverwendet), `kettePruefen` (Schreibweg), `ketteOrdnen` (Stufen, parallele nebeneinander), `verschiebeInKette`/
  `zieheInKette` (Pfeile/Ziehen; eine Abhängigkeit geht vor), `wartet`/`wartetText` (Anzeige-Status, nie gespeichert), `datumVorVorgaenger` (nur Warnung),
  `ohneMeilenstein`/`verweiseZurueck`/`ohneToteVerweise`/`zielVerweiseLoesen` (Verbindungen), `zielFortschrittLive`. Ansichten rechnen davon nichts selbst.
- **Schreibweg:** `/api/state/meilensteine` PATCH prüft über der Liste NACH den Änderungen (`listeNachOps` → `kettePruefen`: Kreis/unbekannt → 409, > 10 → 413) und
  räumt in derselben Sperre tote Verweise (`danach`); `teil` läuft durch dieselbe Säuberung. `/api/state/ziele` PATCH löst bei gelöschten Zielen nur `zielId`
  der Meilensteine (nie mitlöschen) und räumt Verweise auf wegfallende abgeleitete Meilensteine. Manni `setze_meilenstein` (Stapel): `ziel`, `wartet_auf`.
- **Oberfläche:** Ziel-Detail `/os/planung/ziel/<id>` (`WEG.ziel`, `ZielDetail.tsx`, Probe des Horizonts, dann `usePlanung(horizont)`); Löschen nur über
  `loescheMeilenstein`/`loescheZiel` (mit „Rückgängig“, Kette/Bezug mit). `usePlanung.alleZiele` (alle Horizonte, nur lesen) für Brotkrumen und Namen.
  Meilenstein-Fenster: `MsVorgabe.zielId`/`wartetAuf`, Feld „Wartet auf“. Glocke/Kalender: die Frist sagt „wartet noch auf …“ (`lib/kalender/eintraege.ts`).
- **Rückweg:** af4679a verwirft `wartetAuf`, Ziel-`messlatte` und `zielId` beim nächsten Speichern (GO_LIVE_CHECKLISTE › Rückweg); Wächter-Fixture
  `tests/fixtures/alt-af4679a/meilensteine.ts`/`ziele.ts` (wörtlich alt). Verbindungsprüfung: `meilenstein-ziel-tot`, `meilenstein-wartet-tot`. Tests `tests/ziel-kette-0110.test.ts`.

## Planung im Gespräch mit Manni (18.12., Vision Control, Paket A5a; Wächter `tests/manni-kalender-planung.test.ts`, `tests/ablauf-planung.test.ts`)
- **Lesen** (`lib/manni/planung-werkzeuge.ts`, beide `lesen`): `planung_lage` (Ziele aller Horizonte mit Kette `oberzielId`, Meilensteine mit Lage frei/wartet/überfällig, Routinen —
  gelesen über die Routen `/api/state/{ziele,meilensteine,routinen}` im Namen der Person mit `?space=` der Sicht; Text des Haushalts → Fremd-Quelle `aufgaben`) und `kapazitaet_lage`
  (`kapaStandFuer` mit Sicht; **Erholung nie als Wert** — Business gar nicht, Privat nur „Erholung berücksichtigt“ bei der Person selbst). Team-Konto, fremder Haushalt,
  ohne Person → `fehlschlag`. Der Bereich kommt nur aus `kontext.sicht`, kein Schema-Feld.
- **Tun** über die vorhandenen Stapel-Werkzeuge (`setze_ziele`, `setze_meilenstein`, `setze_fokus`) — keine neuen Aktionen.
- **Bühne:** Arten `ziel`, `meilenstein` (gab es) und neu `kapazitaet` (Kennung = Kapazitäts-Kennung einer Person der Sicht, `WEG.kapazitaet`).
- **Abläufe:** `woche-planen` (Business) / `woche-privat` (Privat) — Bilanz, je vorgeschlagenem Block (`wochenvorschlagLesen`) eine Kalender-Karte, am Ende Top 3 als
  `setze_fokus`-Karte; `ziele-review` (Business) / `ziele-review-privat` (Privat) — je offenes Ziel ansehen, neuer Fortschritt NUR als Karte (erst das Ja schreibt mit Stand über
  `PATCH /api/state/ziele`). **Ein Ziel mit Meilensteinen oder Unterzielen rechnet seinen Fortschritt selbst** (`zielFortschrittAusTeilen`) → 409 statt Karte (`zrHatTeile`).
  In `daten` nur Kennungen, Tage, Minuten, Zahlen.
