# Bereichsregeln `lib/kalender`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Kalender — iCloud direkt (seit 25.09.2026)
- **EIN Kalender (seit 29.09., K5):** Leisten-Punkt „Kalender“ (bis 08.10. Kopf-Knopf) → `/os/kalender` (Woche, `?space=`); der frühere
  Wochenplaner ist dort der Modus „Planen“ (`?modus=planen`), `/os/planung/woche` und `/os/woche` leiten dorthin um
  (`WEG.woche(tag)`), das Alt-Dashboard `/calendar` (Beispieldaten, `CalendarContext`) ist weg. Details: Abschnitt
  „Kalender — Ein Kalender“ unten.
- Server spricht CalDAV mit iCloud: `lib/kalender/` (zeit, dav, ics mit ical.js, icloud,
  eintraege, zugang, einstellungen), API `app/api/kalender` (+ `/termin`). Geschrieben wird NUR über `/api/kalender/termin`
  (Browser) bzw. `lib/kalender/termin-server.ts` (Server); `/api/apple-calendar/{create,termin}` antworten 410. GET
  `/api/apple-calendar` bleibt nur für den Mac-Zulieferer/Abgleich-Anstoß (liefert `calendar-cache` UNMASKIERT — Oberflächen
  lesen `/api/kalender`). Der Abgleich schreibt `calendar-cache` für die übrigen Server-Leser (Manni, Morgenlauf; K6).
- Zugang (bis 06.10.): `ICLOUD_APPLE_ID`/`ICLOUD_APP_PASSWORT` (app-spezifisch) NUR in der Server-.env —
  einrichten/trennen mit `deploy/icloud-verbinden.sh <apple-id>` (Kevin, per `ssh -t`; fragt nur das App-Passwort). Zugangsdaten
  gehen nur an *.icloud.com. Nach abgelehnter Anmeldung erst nach 30 Min. neu (Apple sperrt sonst).
- **iCloud je Person (06.10., Branch `icloud-je-person`, nur lokal; UPDATES.md 06.10.)** — Kevin: „Malins iCloud-Kalender soll in MAKE OS
  erscheinen.“ Jede Person hinterlegt Apple-ID + app-spezifisches Passwort SELBST unter Kalender › Einstellungen › „iCloud Kalender“
  (`components/os/kalender/IcloudVerbindung.tsx`, Route `/api/kalender/icloud` — Klasse `person`, Tor `eigenePerson`, Dienstweg 403).
  - **Zwei Rollen:** Die Verbindung der **Haupt-Person** (`ICLOUD_PERSON`, sonst der Inhaber — nie fest „kevin“) speist weiter den
    Haushalts-Kalender `kalender-icloud` (geteilte Sicht wie bisher). **Übergang:** ohne Eintrag in der Oberfläche gilt die Umgebung als ihre
    Verbindung; ein Eintrag ersetzt sie; „Trennen“ schaltet auch die Umgebung ab (Grabstein mit Fingerabdruck der Umgebungswerte — eine NEUE
    Einrichtung per Skript gilt wieder). Sync lesbar über `lib/kalender/icloud-haupt.ts` (Ablage am `globalThis`, geladen beim Start
    (instrumentation.ts), vor jedem Kalender-Lesen der Routen, im Takt, nach Verbinden/Trennen); ohne Ablage gilt die Umgebung = Verhalten von
    vorher. `zugang()`/`verbunden()` bleiben synchron — neue Leser des Haushalts-Zugangs nur darüber, Verbindungen je Person nur über `personZugang`.
  - **Je Person** (alle anderen): Bestände `icloud-verbindung--<person>` (Apple-ID, Passwort, `ausgeblendet`; verschlüsselt, nie an den
    Browser/ins Log/ins Protokoll; Status nur `adresseMaskiert`) und Spiegel `kalender-icloud--<person>` (`PersonStand`, nur gezeigte Kalender).
    `ladeStand()` legt sie über den Stand (`mitUeberlagerung` = Google + `persoenlicheUeberlagerung`): `KalenderEintrag.quelle: 'icloud'` +
    `person` + `ich` + `neutral`, Name „<Kalender> · <Vorname>“; Objekte, deren UID im Haushalts-Stand steht (geteilte Kalender), zählen
    nur dort. Termine tragen `Termin.persoenlich` (+ `persoenlichName`) — gesetzt NUR in `persoenlichMarkieren` (icloud.ts, auch
    `aktuellerTermin`). **Sicht:** `eigentuemer` = `persoenlich` zuerst; `maskieren` behandelt `persoenlich` wie privat und verbirgt dazu
    Kalendername/-adresse („iCloud · <Vorname>“) — damit gilt „andere sehen nur Belegt“ in Kalender, Jahr, Heute, Manni, Auswertung, Blöcken,
    `calendar-cache` (`privat`, `von`, `persoenlich`, neutraler Name) und im Systemlauf von `/api/apple-calendar`. GET `/api/kalender`: fremde
    Kalender je Person nur als EIN neutraler, nicht schreibbarer Eintrag; `einstellungenFuerPerson` gibt nur eigene Namen + neutrale heraus
    (auch `/api/state/kalender-einstellungen`). Zuordnung `KalenderEinstellungen.persoenlich` (Name → Person, nie gespeichert, wie `google`).
  - **Schreiben:** `ortVon(kal)` (icloud.ts) — Kalender je Person mit DEREN Zugang/Adressen, nachziehen über `personAbgleichen`. In den
    Kalender einer anderen Person: Termin-Route POST 403 (`persoenlichFremd`), PATCH/DELETE 403 (fremd-privat), `terminAnlegenServer` 403.
    Blöcke/Spiegel/Familie/Manni schreiben weiter in den Haushalts-Kalender (Zuordnung `kalender.kevin/malin/beide`), nicht in Konten je Person.
  - **Verbinden:** Eingaben `appleIdSauber`/`passwortSauber` (16 Buchstaben — das normale Apple-Passwort geht gar nicht erst an Apple), dann
    `entdecke(zugang)` — abgelehnt (401) → nichts gespeichert, 400 `anmeldung` (nie 401 an den Browser); Drossel `icloud-verbinden:<person>`
    (3 Fehlversuche). Abgleich je Person `personAbgleichen` (gemeinsamer Kern `standHolen`/`fehlerStand` mit dem Haushalt), Takt
    `icloudPersonenImTakt` (5 Min., Pause nach Fehler). **401 = App-Passwort ungültig** (Apple macht es beim Wechsel des Apple-Passworts
    ungültig): `ANMELDUNG_ABGELEHNT`, EINE Glocke (`MELDUNG_ANMELDUNG`, `anmeldungGemeldet`), Einstellungen „Verbindung erneuern“.
    **Trennen** = `bestandEntfernen` (samt Tageskopien) von Zugang + Spiegel, Zwischenspeicher neu; Haupt-Person: Haushalts-Spiegel leer.
  - Server-Adresse `caldav.icloud.com` ist von Apple NICHT offiziell dokumentiert — bewährt seit 25.09., so im Code vermerkt.
  - Recht: Register `kalender-icloud--*` (ausgenommen, Löschung in Apple, Art. 17 zählt `inAppleZaehlen`) und `icloud-verbindung--*` (mit Angaben);
    `PERSON_BESTAENDE` (Spiegel exportierbar, Zugang `export: false`); VVT „Kalender (Apple iCloud)“ `vv-kalender-icloud` (nachgetragen, sobald
    `icloudInGebrauch`). Tests `tests/kalender-icloud-person.test.ts` (Fake je Konto: `IcloudFake({ nr, zugang })`).
  - **Verbinden dort, wo es hingehört (07.10., Kevin):** Im Kalender-Bereich **Business** steht „<Firma> verbinden“ (Google Workspace,
    Firma = `UG_NAME` ohne Rechtsform, `firmaOhneRechtsform`), im Bereich **Privat** die iCloud-Karte — nur für die eigene Person, „Alles“
    zeigt keine Karte; verbunden → seit 10.10. gar nichts über dem Raster (`ohneHinweis`, „Kalender wie Google“), nur die Karte zum Verbinden bzw. „Kalender bei Google freigeben“, solange es nötig ist. Welche Anzeige: `verbindenAnzeige` (lib/kalender/verbinden-anzeige.ts, rein);
    Oberfläche `components/os/kalender/VerbindenKarten.tsx` (`BereichVerbindungen`). Google-Anmeldung für Karte UND Einstellungen über
    EINEN Weg `components/os/kalender/google-verbinden.ts` (`googleKalenderVerbinden`, `GOOGLE_HINWEISE`). Tests `tests/kalender-verbinden-karten.test.ts`.
  - **Blöcke ins eigene Konto (07.10., Kevin):** Blöcke aus Planen/Manni (`blockAnlegen`) und der Wochenplan-Übernahme tragen `eigenesIcloud: true` → `terminAnlegenServer` schreibt sie für eine Person mit EIGENER Verbindung (nicht Haupt-Person) in ihr eigenes Konto (`eigenesBlockZiel`: gewählter `blockKalender`, sonst erster gezeigter + schreibbarer Kalender), sonst wie bisher in den Haushalts-Kalender. Wahl in der iCloud-Karte („Blöcke aus Planen und Manni landen in“), Route-Aktion `blockkalender`. Andere sehen die Blöcke nur „Belegt“ (Kevin 07.10.: „Belegt“ bleibt).
- **Termine mit Gästen (seit 30.09., K3 — ersetzt „nie mit Teilnehmern“):** Serien ändert MAKE OS weiter nicht („in Apple
  ändern“). Gäste gibt es nur nach Klick: **Organisator = wir** (ORGANIZER = Adresse des iCloud-Kontos): Einladen, Ändern,
  Gäste ändern und Löschen erst nach der Rückfrage „Einladung/Änderung/Absage an n Personen über iCloud senden?“ (mit den
  Adressen) — iCloud verschickt. **Wir sind Gast**: nur Zusagen · Vielleicht · Absagen (PARTSTAT), ebenfalls nach Klick;
  Titel/Zeit nie. Ohne `einladungBestaetigt: true` schreibt KEIN Weg ein ATTENDEE oder ändert/löscht einen Termin mit Gästen
  (409, `lib/kalender/icloud.ts` — gilt für jeden Schreiber); der Dienstweg (Manni, Takt, Skripte) darf nie einladen (403).
- Sehen darf den Kalender nur der Haushalt des Inhabers (+ Dienstweg), kein anderes Konto. Termine aus der eigenen iCloud-Verbindung
  einer Person (06.10.) sehen die anderen nur als „Belegt“.
- **Google (seit 03.10.):** Business-/MAKE-Termine liegen im Google Kalender der Person (Abschnitt „Kalender — Google Workspace“ unten); iCloud bleibt für Privat, Familie, Gemeinsam und den Plan.
- Apple-Erinnerungen gibt iCloud nicht per CalDAV heraus — die kommen nur, wenn der Mac
  zuliefert (`zulieferer.mjs`); den Kalender vom Mac nimmt der Server nicht mehr an.

## Kalender-Oberfläche (components/os/kalender, seit 27.09.)
- `/os/kalender` = `Kalender.tsx` (Tag/4 Tage/Woche/Monat/Jahr/Termine; Modi Planen/Aufgaben seit K5). Daten nur über `useKalender` (`/api/kalender`), Schreiben nur über `/api/kalender/termin` (iCloud) — nie mehr über `/api/apple-calendar/create`.
- Zeiten sind Berliner Wandzeit `YYYY-MM-DDTHH:mm:ss` (`lib/kalender/zeit.ts wandAus`), Raster 15 Minuten. Überlappung über `lib/kalender/layout.ts spaltenLegen`.
- Schnelleingabe `lib/kalender/schnell.ts` (rein, getestet) — neue Muster dort ergänzen, nie im Dialog parsen.
- **Zu zweit nutzbar (24.12.):** Sicht „Alle“ mit zwei Personen → jeder Termin trägt im Raster und im Monat das Kürzel seiner Person (`werZeigen`,
  Farbe `WER_FARBE`, „Gemeinsam“ ohne Kürzel; maskierte „Belegt“ ebenso — wem die Zeit gehört, sagt der Server ohnehin). Datum im Tageskopf öffnet den Tag
  (`onTag`), vergangene Tage leiser, Wochenende ganz leise abgesetzt; „heute“ nur über Token (`LEUCHT.puls`, Schrift `C.grund`), nie Farb-Literale oder
  Personenfarben fest. Maske: Reihenfolge Titel · Art · Zeit · Wiederholung · Für wen/Kalender (mit Chip Privat/Business aus `spaceVonKalender`, Prop
  `bereichVonKalender`) · Ort · Beschreibung · CRM/Gäste; Schnellwahl Tag (`tagSchnell`) und Dauer (`DAUER_SCHNELL`/`mitDauer`/`dauerText`) NUR aus
  `lib/kalender/formular.ts`. Wächter `tests/kalender-maske.test.ts`.
- Serien/Erinnerungen entstehen beim Anlegen (`rruleText`, VALARM); Ändern von Serien bleibt in Apple (`aendereTermin` lehnt ab).
- **K2 Quellen & Auswertung (29.09., nur lokal):**
  - **Kalender-Kern `lib/zeit/kalender-kern.ts` = EINE Stelle** für Tag (`berlinerTag`, `tagPlus`), Wandzeit, ISO-Kalenderwoche (`kalenderwoche`, `isoWoche` mit Wochenjahr), `montagVon`, `wochentag`, Feiertage NRW (`feiertageIm`, `feiertag`, `feiertagsHinweis` — gerechnet nur in `lib/aufgaben/feiertage.ts`) und Werktag (`istWerktag`, `werktagAbOder`, `werktagePlus`). Die früheren KW-/Montag-Rechnungen (crm/marketing, crm/scoreboard, aufgaben/ansichten, aufgaben/wiederholung, zeitmessung/einheiten, planung/zeitraum, kalender/layout, Kalender.tsx) reichen nur noch weiter; Steuertermine (§ 108 AO) und Angebots-/Power-Hour-Werktage rechnen jetzt mit Feiertagen NRW. Neue Datumsrechnung nur dort.
  - **Quellen „Feiertage NRW“ (grün `#33B679`) und „Geburtstage“** als eigene, schaltbare Kalender in allen Ansichten: im Browser `components/os/kalender/quellen.tsx` (`QuellTermin` = KTermin + `quelle/farbe/href/space/hinweis`, ganztägig, schreibgeschützt; Klick öffnet nie das Termin-Fenster — Geburtstag → Person/Kontaktakte), Server `GET /api/kalender/quellen?von&bis[&space]` (≤ 400 Tage).
  - **Geburtstag — eine Stelle je Person:** Format NUR `lib/kalender/geburtstag.ts` („TT.MM.“ oder „JJJJ-MM-TT“, `geburtstagSaeubern` prüft Kalender/Zukunft). CRM `Kontakt.geburtstag` (optional, Zweck-Hinweis „nur zum Gratulieren“, in PIPELINE_FELDER → Import fasst ihn nie an, Export-Spalte GEBURTSTAG, Art. 15/17 mit der Kartei) und Familie `Mensch.geburtstag` (+ `kontaktId`); in der Familie **führt der Mensch** — `WichtigerTag(art:'geburtstag')` trägt nur `menschId` (Datum leer, `tagDatum`/`wichtigeTage(…, menschen)`). Familie↔CRM (verknüpft oder gleicher `normName`) erscheint EINMAL, **Vorrang Familie** (`quellenVereinen`). Lesen für ALLE Module nur über `geburtstageIm({von,bis}, person, {nur?})` (`lib/kalender/quellen-geburtstage-server.ts`): CRM über `kontakteFuerVerarbeitung()` (Art. 18 fehlt), Familie nach `sichtFuer` („nur ich“).
  - **Angehängt:** Glocke (abgeleitete Meldung `geburtstag` am Vortag/Tag, nie gespeichert, `geburtstagAbleiten` in lib/meldungen/regeln.ts; CRM nur an die Person, die die Beziehung hält; ETag trägt `kontakte` + `familie--<haushalt>`), Heute (`Anlaesse`: Feiertag heute/morgen + Geburtstage 7 Tage), Manni (`Brain.anlaesse` im Termin-Block), Kontaktakte (Feld + Vorschlag „Gratulieren vormerken“ → nächster Schritt, nie automatisch), Familie (🎂 je Mensch, Wichtiger Tag „Wessen Geburtstag“).
  - **Zeit-Auswertung** rein in `lib/kalender/auswertung.ts` (`wocheAuswerten`, `zeitAuswertung` + 4-Wochen-Schnitt, `auswertungMarkdown` für den Brain-Spiegel `_App/Woche`): Berliner Woche in echter Zeit (Zeitumstellung 167/169 h), je Minute genau eine Art (abwesend > Meeting > Fokus — nie doppelt), frei = Arbeitszeit (Einstellungen, Mo–Fr, ohne Feiertage) − belegt, Privat/Business, je Firma/Mandat, Kontakte (K3-Schnittstelle `ATermin.kontakte`). Lesen nur in `auswertung-server.ts` (`termineLesen` ohne Abgleich mit `mitBezug` → Art/frei aus dem K1-Modell, Mandat/Kontakt aus `kalender-bezug`; wessen Termine = `betrifft` wie die Verfügbarkeit; Soll-Arbeitszeit aus der Wochenvorlage über `verfuegbarkeitAus`, sonst Einstellungen; `ladeZeit`, `einheitVonBlock`, `mandateKurz`), Route `GET /api/kalender/auswertung?stichtag=`, Oberfläche `Auswertung.tsx` (Leisten-Karte + Fenster).
  - **Jahr + 4 Tage:** `Jahr.tsx` (12 Mini-Monate, lädt verdichtet über `GET /api/kalender/jahr?jahr=` — Zähler je Tag/Kalender + Ganztägiges, private der anderen Person als „Belegt“ (`maskieren`), `lib/kalender/jahr.ts`; die 120-Tage-Grenze von `/api/kalender` bleibt), `VierTage.tsx` (Zeitraster mit 4 Spalten). Umschaltung Tag · 4 Tage · Woche · Monat · Jahr · Termine, Kürzel d/x/w/m/y/a.
  - **Datenschutz-Register:** der Wächter löst jetzt Konstanten, Namens-Funktionen (`familieName(h)` → `familie--*`) und `speicherFuer()` auf (→ `name` + `name--*`). Apple-Spiegel (`calendar-cache`, `kalender-icloud`, `apple-reminders-cache`, `apple-contacts-cache`) sind „ausgenommen: Löschung nur in Apple“ — Art. 17 zählt sie nur (`nurInApple`) und meldet „n Einträge in Apple nennen die Person — dort löschen“.

## Kalender — Termin-Modell und Datenhaltung (K1, 29.09.2026, KALENDER_PLAN.md / KALENDER_VERBINDUNGEN.md 4)
- **Wo was liegt (eine Wahrheit):** iCloud (VEVENT) ist die Wahrheit für den Termin — Titel, Zeit, Zone (TZID + VTIMEZONE),
  ganztags, Ort, Notiz, Serie, Erinnerungen (mehrere VALARM), frei/beschäftigt (`TRANSP`, immer ausdrücklich geschrieben),
  Sichtbarkeit (`CLASS`), Farbe (`COLOR`, RFC 7986: CSS-Name aus `TERMIN_FARBEN`), Art (`X-MAKE-ART`: termin|abwesend|fokus|arbeitsort).
  Der Arbeitsort steht im Titel („Home“, „Büro“ … `arbeitsortAusTitel`). **Bezüge zu MAKE OS stehen NIE im Termin**, nur im
  verschlüsselten Neben-Bestand `kalender-bezug` (`lib/kalender/bezug.ts` rein, `bezug-server.ts` Sperre): Schlüssel
  `kalender|uid` bzw. `kalender|uid::RECURRENCE-ID` (seit R-K1: Kalender-Kennung = letztes Stück der Kalender-Adresse; alte
  Schlüssel `uid` bleiben lesbar, eindeutige zieht der Abgleich um — `bezugVon`, `bezugUmzugPlan`), Inhalt nur Kennungen (`kontaktId/firmaId/mandatId/dealId/aufgabeId/eventId`), `von` (wer angelegt
  hat = Eigentümer für „privat“), `tag` (Starttag) und eine **Sicherung** von Art, „privat“ und Farbe — Apple verliert X-Eigenschaften
  und CLASS, wenn man in Apple bearbeitet. Lesen (`mitBezug`): iCloud gewinnt, die Sicherung füllt nur Fehlendes; privat gilt,
  wenn EINE Seite privat sagt. Abgleich nach jedem iCloud-Lauf (`bezuegeAbgleichen` in `abgleichen`): Termine mit X-MAKE-ART
  ohne Eintrag bekommen ihre Sicherung. Register: `kalender-bezug` (dritte, entfernen → `kalenderBezugOhne`), `kalender-icloud`
  (ausgenommen: Spiegel, Löschung nur in Apple).
- **Aufgabe als Termin = dieselbe Aufgabe** (kein iCloud-Termin, keine Kopie): `Task.dueDate` + `Task.dueTime` („HH:MM“, nur mit
  Deadline — Säuberung, Schreibweg und Systemschreiber entfernen sie ohne Deadline; Verlauf „2026-10-02 14:30“). Angelegt über
  `aufgabeAnlegen` (TasksContext — ausstehend bis der Server bestätigt).
- **Fokuszeit ↔ Zeitmessung:** „Fokus starten“ am Termin → `fokusFuerTermin` (lib/zeitmessung/fokus-laufend.ts): Label = Titel,
  Bereich `fokuszeit`, Aufgabe/Mandat/Einheit wie im Fokus-Kopf, `terminUid` am laufenden Fokus und am Block (bleibt beim
  Umzuordnen). Läuft schon ein Fokus, wird nichts ersetzt.
- **Termin-Route** `/api/kalender/termin`: Eingaben rein in `lib/kalender/eingabe.ts`; Build-Kennung (`bauPruefen`); jede
  Schreibaktion ins Änderungsprotokoll (`kalender`/`termine`, UID + Feldnamen, nie Titel); PATCH/DELETE mit `stand` (ETag aus
  GET) → veraltet 409 `{ konflikt, aktuell }` (`KalenderKonflikt`) statt still überschreiben. Bezug-Änderungen gehen auch an
  Serien/Einladungen (nur Neben-Bestand, kein iCloud-Schreiben); Termin-Felder dort weiter nur in Apple.
- **Privat:** GET `/api/kalender` maskiert private Termine der ANDEREN Person (`maskieren`: „Belegt“, ohne Ort/Notiz/Bezug/Farbe,
  nie änderbar). `calendar-cache` trägt `art`, `beschaeftigt`, `privat`, `von` — die Leser (Heute, Manni, Signale) müssen selbst
  maskieren (K6). Fristen tragen `bereich`; Sicht/Bereich filtert die Oberfläche.
- **Verfügbarkeit an EINER Stelle:** `verfuegbarkeitFuer(person, von, bis)` (lib/kalender/verfuegbarkeit.ts, rein in
  `verfuegbarkeit-regeln.ts`): Abwesend (ganz/zeitlich, Titel nur wenn nicht privat), Arbeitsort, beschäftigt (TRANSP), Soll-
  Arbeitszeit aus der Wochenvorlage (`routinen.bloecke`, art business), Feiertage NRW; `istFrei`. Gemeinsamer Kalender:
  Abwesend/Arbeitsort nur für `von`. Genutzt von K4 (freie Zeit, Buchung), künftig Heute/Glocke/Manni.
- **Zeitzonen** (`lib/kalender/zeitzone.ts`): intern bleibt alles Berliner Wandzeit; eine andere Zone nur beim Anlegen
  (Eingabe in jener Zone, TZID + VTIMEZONE aus den Zonendaten der Laufzeit) und in der Anzeige („GMT-04“). Nie `new Date(wandzeit)`.
- **Kern & Abgleich (R-K1, 29.09., KALENDER_FEHLER_ABGLEICH.md „Nachtrag Paket R-K1“):** Zeiten werden aus Wandzeit-Teilen
  geschrieben und über Intl gelesen (RFC 5545: doppelte Stunde = erstes Vorkommen, Lücke vorwärts); jede TZID wird vor dem
  Parsen auf IANA abgebildet (auch ohne VTIMEZONE, Windows-Namen, `/mozilla.org/`-Präfixe; IANA vor eingebetteter Zone);
  floating = Berliner Wandzeit; `Termin.startMs` sortiert. `Termin.id` = `kalender|uid(::RID)` — Ändern/Löschen über
  `objektSchluessel(termin)`; eine alte reine UID in mehreren Kalendern → 409. `status`/`abgesagt` (CANCELLED, eigene Antwort
  DECLINED) belegen nicht. Abgleich: 403/gekürzt nur diesen Kalender überspringen (`hinweise`), 401 = Anmeldung, Backoff mit
  Retry-After (`pauseBis`), `abgleich` (vor X Min., veraltet ab 30) in `GET /api/kalender` und im HOI; ohne ETag nie blind;
  Zeitüberschreitung beim Anlegen → erst nachsehen, dieselbe UID. Tägliche Sicherung je Kalender als ICS (verschlüsselt,
  Archiv, 14 Tage, Fenster −400 … +800 Tage, NICHT im Nachtarchiv — `deploy/sicherung.sh` schließt `archiv/kalender-export-*`
  aus; `lib/kalender/sicherung*.ts`; Takt gestaffelt über `lib/kalender/takt-jobs.ts`: höchstens ein iCloud-Job je Takt,
  Sicherung nur 03:00–05:00, frühestens 30 Min. nach dem Start, nie in einer iCloud-Pause — U1 H2/M4), Zurückspielen nur mit
  Probelauf/Bestätigung, nie Termine mit Gästen (`/api/kalender/sicherung`). Kalender-Tests zusätzlich mit `MAKE_OS_TEST_TZ=UTC` bzw. `=America/Los_Angeles`.
- **Wiederholung voll** (`lib/kalender/wiederholung.ts`, client-sicher): Intervall, Wochentage, Monatstag/letzter Tag/n-ter
  Wochentag, Anzahl, bis (ganztägig: UNTIL als Datum); Vorlagen wie Google (`wiederholungVorlagen`), Text `wiederholungBeschreiben`.
- **Verbindungsprüfung** (`lib/crm/verbindungen-kalender.ts`): `termin-uid-tot` (Bezug zu in Apple gelöschtem Termin, nur im
  Holfenster eines gelungenen Stands), `kalender-bezug-kennung-tot`, `termin-art-verloren` (Hinweis), `zeit-termin-tot`.
- **Oberfläche (K1):** „Erstellen ▾“ (Arten, Kürzel `c`/`n`) → `NeuerTermin.tsx` wie Google (Titel, Reiter, Zeit + „GMT+02“,
  „Wiederholt sich nicht ▾“ + Benutzerdefiniert, Ort, Beschreibung, Kalender + Farbe, Zeile „Beschäftigt · Sichtbarkeit ·
  Erinnerung“, „Weitere Optionen“ = Zone, frei/beschäftigt, Sichtbarkeit, mehrere Erinnerungen). Formular → Anfrage NUR in
  `lib/kalender/formular.ts`. Entwurf im Sitzungsspeicher (`make-kalender-entwurf`) bis der Server bestätigt — beim nächsten
  Öffnen „Wiederherstellen/Verwerfen“. CRM-Bezug und Gäste stehen seit K3 fest im Dialog (Abschnitt „Kalender — CRM,
  Aufgaben und Gäste am Termin“).
  Raster: Klick = Standarddauer, **Aufziehen** = Spanne (`ziehSpanne`/`spanneText` in layout.ts; Touch nach 350 ms Halten, die
  Liste rollt dann nicht), Arbeitsort-Leiste je Person über den Tagen (Klick auf „+“ legt an), Abwesend rot schraffiert (ganztägig
  über die ganze Spalte), Fokus ◎ (▶ solange er läuft), frei gestrichelt, privat der anderen „Belegt“, vorläufige Buchungen (K4)
  gestrichelt (`istVorlaeufig`: NUR das Feld `vorlaeufig`, die Buchung über `buchungId` — seit K3 kein Kennungs-Präfix), Aufgaben mit `dueTime` als Block (Dauer
  `einst.dauer.aufgabe`). Termin-Fenster: Art/Farbe/frei/Sichtbarkeit änderbar, „▶ Fokus starten“; Änderungen mit `stand` —
  409 zeigt die andere Fassung, „Meine Fassung speichern“ schickt NUR meine Änderungen auf den neuen Stand; Entwurf
  `make-kalender-aenderung:<uid>` merkt sich seine Ausgangsfassung. Sicht/Bereich: Aufgaben nach verantwortlich/beteiligt
  (Gemeinsam = mehrere Personen), Fristen nur in „Alle“/„Gemeinsam“, alles nach Bereich (Kalender → `spaceVonKalender`,
  Aufgabe → `spaceVonAufgabe`, Frist → `bereich`).
  **Bedienung (R-K2, 29.09.):** Termine/Blöcke im Raster auf Touch erst nach 350 ms Halten ziehbar (vorher rollt der Finger);
  nach Verschieben/Dauer 8 s „Rückgängig“ (`components/os/kalender/verschieben.tsx` `useVerschieben` — schreibt die alte Zeit
  über denselben PATCH mit frischem `stand`, 409 → Meldung). Mehrtägige Termine mit Uhrzeit ziehen als Differenz auf Start und
  Ende (`verschiebeDifferenz`), Dauer nur am letzten Segment (`endeAmTag`, layout.ts). Ab 4 Spalten „+n“ (`rasterLage`,
  Klick klappt den Tag auf), Band „2–3 Uhr doppelt/entfällt“ an der Zeitumstellung (`zeitumstellung`), Blöcke ≥ 24 px
  (`MIN_HOEHE`; Kontrast der Art-Farben geprüft in `tests/kalender-rk2.test.ts`). Agenda: mehrtägige „läuft weiter“
  (`laeuftWeiter`). Suche überall `suchPasst` (Umlaute). Einstellungen „zählt als belegt“ + freie Tage: `EinstellungenBelegt.tsx`.
## Kalender — Ein Kalender: Planen, Aufgaben, Spiegel (K5, 29.09., nur lokal — KALENDER_PLAN.md Entscheidung 8)
- **Modus in der Adresse** (`lib/kalender/modus.ts`, rein): `?modus=planen` (Kalender-Seite, dasselbe Zeitraster, Taste p) ·
  `?modus=aufgaben` (Umschalter oben rechts wie Google: Kalender | Aufgaben, `components/os/KalenderAufgabenSchalter.tsx`,
  Tasten k/u; auch in `/os/aufgaben` mit Space/Projekt/Filter → `kalenderLink`) · `tag`, `space`, Aufgaben-Filter `as/ap/al/wer`.
  Aufgaben schließt Planen aus (Planen ist ein Unter-Modus des Kalenders). Neue Links: `WEG.woche(tag)` (Planen), `WEG.kalender(tag)`.
- **Ein Block IST ein iCloud-Termin** (`lib/planung/bloecke.ts`): Fokus = `X-MAKE-ART:fokus`, sonst `X-MAKE-ART:block` +
  Unterart `X-MAKE-BLOCK` (reha|routine|pause|aufgabe; `blockArt` in ics/eingabe/Termin-Route), eingeplante Aufgabe nur als
  `kalender-bezug.aufgabeId` (die Deadline der Aufgabe bleibt — „Aufgabe mit Uhrzeit“ ist K1/K3). Blöcke sind beschäftigt;
  wer nur für sich plant, stellt im Termin-Fenster auf „frei“ (TRANSP). **Kein Kalender „Planung“** (MAKE OS legt keine
  iCloud-Kalender an; ein zweiter Kalender wäre eine zweite Wahrheit für „wem gehört das“) — Blöcke liegen im Kalender der
  Person. Verschieben/Dauer/Löschen = Termin ändern (ETag) — der Apple-Spiegel des alten Wochenplans (Befund 5) ist weg.
  `block` steht in `ICS_ARTEN`, NICHT in `TERMIN_ARTEN` (kein Reiter im Anlege-Dialog). Farbe im Raster je Unterart (`blockFarbe`).
- **Planen-Oberfläche** `components/os/kalender/Planen.tsx` (`usePlanen`): Stunden des Zeitraums (`wochenStunden`: Termine vs.
  Blöcke, frei/Arbeitsort zählen nicht) + je Tag, Bausteine/Routinen/„Aufgaben einplanen“/„Eigener Block“ — **antippen, dann in
  den Kalender klicken oder aufziehen** (kein HTML-Ziehen: geht am Handy nicht), Manni-Vorschlag (legt erst auf Klick an),
  Fokus + Ziele, Übernahme-Karte. `Kalender.tsx` fragt `planen.platzieren` vor dem Anlege-Dialog.
- **Blöcke lesen: NUR `planBloeckeLesen`** (`lib/planung/bloecke-server.ts`, ohne Netz über `termineLesen`, `gehoertZu` je Person,
  `betrachter` maskiert fremde private) bzw. `GET /api/planung/bloecke?von&bis[&fuer]`. Leser: Gesundheit, Business-Index,
  Risiko (Reha heute), Loops, Ritual, Energie, Tagesplan (schreibt über `/api/kalender/termin`). Manni `plan_block` → Stapel
  (F2 M8), Freigabe → `blockAnlegen` (Kalender der Person, ohne Person `KEINE_PERSON`); Kollision `blockKollision`
  (lib/planung/bloecke.ts: abgesagte/freie zählen nicht, ganztägige Abwesenheit belegt den Tag, über Mitternacht zählt). Server-Schreiben immer über `lib/kalender/termin-server.ts`
  (iCloud → kalender-bezug → Änderungsprotokoll = Audit), feste UIDs erlaubt (`anlegen({ uid })` → `schonDa` statt doppelt).
- **Übernahme des alten Wochenplans** (`lib/planung/wochenplan-uebernahme(-server).ts`, `/api/planung/uebernahme`, einmal nach
  dem Upload): nur zukünftige Blöcke; vorhandene Apple-Kopie (`appleUid`) wird DER Block, sonst neuer Termin mit fester UID
  `makeos-wochenplan-<person>-<id>`; vorher Archivkopie `archiv/wochenplan-vor-uebernahme-*`, Absicht `wochenplan-uebernahme`
  (Schritte archiv · je Block · abschluss, Wiederaufnahme im Takt). Stand `wochenplan-uebernahme` (nur Kennung → UID). Der alte
  Bestand bleibt unverändert; vergangene (und bis zur Übernahme künftige, `wartet`) Blöcke liest nur `archivBloecke` —
  im Raster gestrichelt/schreibgeschützt (`archiv:…`). `/api/state/wochenplan` → 410. Wächter: `tests/kalender-k5.test.ts`.
- **Spiegel Event/Familie** (`lib/kalender/spiegel(-server).ts`, `POST/GET /api/kalender/spiegel`): das Modul führt, der
  Termin folgt — feste echte UID (`makeos-event-<id>`, `makeos-date-<id>`, `makeos-gespraech-<haushalt>-<datum>`), Kalender
  „Gemeinsam“, Event mit Bezug `eventId`, Ort als Feld, drei Stunden. Nachziehen im Hintergrund nach `/api/crm/bestand`
  (Events) bzw. `/api/familie` (Dates, Gespräche, Einstellungen — Wochentag geändert → der künftige Termin zieht um); abgesagt
  durch eine Person → Termin weg. `Date.kalenderUid`/`einstellungen.kalenderTermine` schreibt NUR der Server (`wendeFamilieAn`/`setzeFelder`
  ignorieren Browserwerte). **Upload U1 B3:** nachgezogen werden nur Termine mit Bezug (von MAKE OS angelegt; Event: `eventId`
  = dieses Event), nur künftige, und nur, wenn sich das Modul seit dem letzten Spiegeln geändert hat — Änderungsmarke
  `kalender-bezug.spiegel` (Hash des Solls, `spiegelMarke`/`spiegelSchritt`); ohne Marke wird sie nur gesetzt (nichts
  geschrieben). Alte Schein-Kennung `mac-…` (Befund 4) → NUR per Klick „Mit dem Kalender verknüpfen“ (Event-Seite) mit dem
  eindeutigen Termin (Tag + Titel) verbunden, nie beim Nachziehen/im Takt. Verbindungsprüfung `event-termin-tot`, `event-termin-schein`, `familie-termin-tot`
  (`lib/kalender/spiegel-verbindungen.ts`); `wochenplan-aufgabe-tot` entfällt (Bezug `aufgabeId` prüft K1 `kalender-bezug-kennung-tot`).
- **Aufgaben-Modus** (`components/os/kalender/AufgabenModus.tsx`): Überfällig · Heute · Diese Woche · Später · Ohne Datum über
  K3 `aufgabenFuerKalender`/`ohneTermin` + Vorfilter (`aufgabenVorfiltern`: Space, Projekt, Liste, meine/beteiligt), Abhaken/
  Einplanen/Öffnen NUR über K3 `useAufgabenImKalender` (Aufgaben-Schreibweg + Rückgängig); Ziehen auf einen Wochentag rechts
  (`AUFGABE_ZIEH_TYP`) oder Datum/Uhrzeit wählen.
- **KEMARIS/M365:** `/api/kemaris-calendar` liefert bis zur echten Anbindung nichts (keine Beispieldaten mehr in Heute,
  Tagesplan, Energie, Signalen, `planung/vorschlag`, Netzwerk); `lib/brain.ts` liest den Bestand noch (Paket R-Z).
- **Oberflächen lesen Termine nur über `/api/kalender`** (maskiert fremde private): Heute-Widget, Tagesplan, Energie, Meeting,
  Fundament-Agenda. Alt-Dashboard `/calendar`, `CalendarContext`, `components/calendar`, `MOCK_CALENDAR_EVENTS` entfernt.

## Kalender — Termine finden (29.09., Paket K4, nur lokal)
- **Freie Zeit = EINE Lesefunktion, auf K1 aufgesetzt:** WANN jemand da ist, sagt nur K1 `verfuegbarkeitFuer` (beschäftigt/TRANSP, Abwesend, Arbeitsort, Arbeitszeit aus der Wochenvorlage `routinen.bloecke`, Feiertage NRW). `lib/kalender/freie-zeit.ts` übersetzt (`belegungenAus`, `arbeitszeitAus` — ohne Vorlage Mo–Fr 9–18, nicht an Feiertagen/ganz abwesenden Tagen —, `feiertageAus`) und ruft die reine Lückensuche `freieZeiten` (`lib/kalender/verfuegbar.ts`: Arbeitszeit je Tag oder Wochen-Fenster, Belegungen, Puffer, Vorlauf, Raster, max. je Tag; Zeitumstellung über Rundweg `wandzeit(ausWandzeit(x)) === x` + echte Dauer, doppelte Stunde = die spätere). `freieZeitFuer({ personen, dauerMin, … })` nutzen „Mit … planen“ (`GET /api/kalender/frei`), künftig Manni (`freie_zeit`, nur lesen) und das Angebot. Gehaltene Buchungen zählen als belegt. Nie eine zweite Verfügbarkeits-Rechnung bauen; Feiertage/KW später aus K2 `lib/zeit/kalender-kern.ts` (über K1).
- **Mit … planen** (`components/os/kalender/MitPlanen.tsx`, ein Haken `useTermineFinden` in `Kalender.tsx`): Personen wählen → Termine der anderen halbtransparent im Raster (Farbe gemischt, `gedimmt`), private (`maskiert`/`sichtbarkeit: privat`) nur „belegt“; `FreieZeiten.tsx` → Klick öffnet `NeuerTermin` vorbelegt (`Vorgabe`, gemeinsam → `wer: 'beide'`). Offene Buchungen stehen als `buchung-…`-Einträge im Raster (Klick öffnet die Buchungsseiten-Karte). Arbeitszeiten pflegt man in der Wochenvorlage (`WEG.routinen()`), nicht hier.
- **Buchungsseiten** (`lib/kalender/buchung.ts` rein, `buchung-speicher.ts`, `buchung-ablauf.ts`; Bestand `buchung--<haushalt>` = `karteiHaushalt`): Seite (Titel, Person, Dauer, buchbare Fenster, Vorlauf, max./Tag, Puffer, Zielkalender, Ort, Verantwortlicher, Fragen, aktiv), Adresse `<vorsatz>-<24 hex>` (`neuerSlug`, 96 Bit). Plätze = Fenster der Seite minus K1-Belegung der Person minus gehaltene Buchungen, Feiertage gesperrt. Verwalten nur Haushalt: `GET/POST /api/kalender/buchung` (`seite`, `seite-loeschen` nur ohne Buchungen, `freigeben`, `ablehnen`; nie `tokenHash` in Antworten). Oberfläche `Buchungsseiten.tsx` („Link kopieren“, Anfragen freigeben/ablehnen, Vorschlag, „Termin entfernen“ nach Absage).
- **Ablauf:** vorläufig (30 Min. reserviert) → Gast bestätigt auf `/buchen/<slug>/status#<token>` (Token nur im Fragment, im Bestand nur SHA-256) → angefragt (nur Glocke — seit R-K2 KEIN CRM vor der Freigabe) → Freigabe → bestätigt; Endzustände abgelehnt/abgesagt/abgelaufen. **EIN CRM-Vorgang** über das Absichtsprotokoll (Art `buchung`, `buchungFortsetzen`; Freigabe-Schritte `kontakt · termin · buchung · kartei · crm`): Anfrage (bei der Freigabe, Tag der Anfrage) = `anfrageBauen` (Dublette über `alleAdressen`, `neuanlageSperre`, Einwilligung „anfrage“ mit Wortlaut + Fassung + `belegRef: buchung:<id>`, gestempelt über `datenschutzStempeln`, `hinweisBeiErhebung`; Glocke Art `buchung` schon bei „angefragt“, kein Follow-up „Anfrage beantworten“ mehr); Werbesperre einer vorhandenen Person → nur verknüpfen, Hinweis an der Buchung; Art. 18 → nichts. Freigabe = `anlegen` (Art termin, beschäftigt, echte iCloud-UID, Gast als Notiz — oder seit K3 „Freigeben + einladen …“: nach der Rückfrage mit der Adresse als echte Einladung, `einladen` + `einladungBestaetigt`, Art. 18 → 409, `gastKontakte`; Marke `MAKE-OS-Buchung <id>` für die Wiederaufnahme) + Kontaktbezug NUR in `kalender-bezug` (`bezugSetzen`, nie im Termin) + Audit wie die Termin-Route (`kalender`/`termine`, UID + Feldnamen; Einladung als `einladungen`, Anzahl) + genau EINE Aktivität „Termin gebucht“ als Meeting mit `terminUid` (K3, ohne `wann`; Signal und Bezug-Lauf legen keine zweite an) + Follow-up „Termin vorbereiten“ (Vortag). Deal/Qualifizierung nur als Vorschlag (`folgeVorschlag`). Ohne iCloud keine Freigabe (409). Kartei-Leser nur über `kontakteFuerVerarbeitung` (Art. 18).
- **Datenschutz:** Register `buchung--*` (dritte, entfernen; `person-weitere.ts` `eintraegeRaus('buchungen')`), Frist „buchungen“ (30 Tage, Stammdaten › Datenschutz; Löschfristen-Lauf Schritt 14: Endzustände nach der Frist, bestätigte die Frist nach dem Termin, Protokoll nur Kennungen). Verbindungsprüfung `buchung-seite-tot`, `buchung-kontakt-tot`, `buchung-termin-tot` (`lib/kalender/buchung-verbindungen.ts`, gegen dieselben iCloud-UIDs/Holfenster wie K1). Änderungsprotokoll des Bestands: `buchungProtokoll` (Gast = `system` + Feld „oeffentlich“).
- Tests: `tests/kalender-verfuegbar.test.ts`, `tests/kalender-buchung.test.ts`, `tests/buchung-route.test.ts` (iCloud gemockt, Abbruch nach jedem Schritt), `tests/buchung-middleware.test.ts`.
- **R-K2 (29.09., Kalender-Prüfliste #73/#76/#79/#72/#69/#74):** Plätze nur mit frischem iCloud-Stand (`standBuchbar` über R-K1 `abgleichAlter`: verbunden, nicht veraltet (30 Min.), letzter Abgleich ohne Fehler — dieselbe Grenze wie „letzter Abgleich vor X Min.“ im Kalender-Kopf, `AbgleichStand.tsx` — sonst „Gerade sind keine Termine buchbar“); POST und Freigabe gleichen erzwungen ab (POST höchstens alle 10 s erzwungen), die Freigabe prüft `istFrei` → 409 `{ konflikt }`, im Panel „Trotzdem freigeben · Ablehnen“. **E-Mail des Gasts „unbestätigt“** bis zum Klick auf den Bestätigungslink: Panel „Bestätigungslink senden …“ → `aktion: 'mail-link'` (nie Dienstweg; eigenes Token, `mailTokenHash`, gilt 7 Tage, einmalig, neuer ersetzt alten) → Mail-ENTWURF (`bestaetigungsMail` + `mailtoLink`, Versand per Klick in der Mail-App — MAKE OS verschickt nichts) → `/buchen/<slug>/status#mail=<token>` → Status-Route `mail-bestaetigen`. Nachweis im CRM sagt „unbestätigt“/„bestätigt“ (`nachweisText`; nach der Freigabe bestätigt → zweite Einwilligung, `mailBestaetigtNachtragen`); einladen an eine unbestätigte Adresse nur mit `adresseUnbestaetigt` (Warnhinweis), nie ein Mail-Follow-up. `verantwortlich` Pflicht (Seite ohne → keine Plätze), Datenschutz-Hinweis ausgeklappt über dem Formular — Text `DATENSCHUTZ_HINWEIS` muss zum Verhalten passen (Fassung hochzählen). Gesperrt: Feiertage NRW + „frei, aber nicht gesetzlich“ (Kalender-Einstellungen `freieTage`, Standard 24.12./31.12., `lib/kalender/freie-tage.ts`, `sperrTageAus`; auch freie-Zeit-Suche). „Zählt als belegt“ je Kalender (`belegt`, `lib/kalender/belegt.ts` `werFuerBelegung`): nicht zugeordnete Kalender blockieren niemanden. Gast-Zeitzone nur im Browser (`lib/kalender/gast-zeit.ts`, zweite Uhrzeit). Tests `tests/buchung-rk2.test.ts`, `tests/kalender-rk2.test.ts`.

## Kalender — CRM, Aufgaben und Gäste am Termin (30.09., Paket K3, nur lokal)
- **CRM am Termin — eine Quelle:** Dialog und Termin-Fenster „Mit Kontakt, Firma, Mandat oder Deal verknüpfen“ (`TerminVerknuepfen` in `components/os/kalender/verknuepfen.tsx`, Schnellsuche `crmSuchen` über `GET /api/aufgaben/crm`, eingeschränkte fehlen). Gespeichert NUR in `kalender-bezug` (Kennungen; Gäste aus dem CRM als `gastKontakte`, nie Adressen; `kontakteVon(b)`). Folgen in `lib/crm/termin-aktivitaet.ts` (rein) + `-server.ts`: je Kontakt und Termin/Vorkommen GENAU EINE Aktivität „Meeting“ mit `Aktivitaet.terminUid` (= `uid` bzw. `uid::RID`), idempotent, **ohne `wann`** — Zeit/Ort liest die Akte über den Verweis (`GET /api/kalender/bezug` → `zeiten`, `meetingVon(a, termine)`, Hook `useTerminZeiten`); verschoben → neue Zeit. Vergangen → zählt sofort als Kontakt; geplant erst, wenn vorbei (`terminKontaktNachziehen` im Signal-Lauf). Kontakt gelöst oder Termin gelöscht, solange er in der Zukunft lag → Meeting weg (Löschmarke). Serien: Vorkommen legt der Signal-Lauf an. Art. 18 → nichts; Werbesperre → Meeting ja (1:1). Privat → Text „Meeting (privat)“. Deal am Termin → `bezug` der Aktivität (Deal-Ampel).
- **`Aktivitaet.wann` = EIN Format:** Berliner Wandzeit `YYYY-MM-DD` oder `YYYY-MM-DDTHH:MM`; `wannSaeubern` rechnet ISO mit Zone um (`wannNorm` auch für Altbestand beim Lesen). Nie `new Date(wandzeit)`.
- **Doppelzählung weg (Befund 7):** das Kalender-Signal (`lib/crm/signale.ts`) ordnet über den Bezug zu (`TerminEin.kontaktIds`, Termine mit Bezug aus JEDEM Kalender) und legt für sie NIE eine Aktivität an; der Name im Titel ist nur Rückfall (Holding-Kalender) und überspringt Termine, zu denen es ein Meeting mit der UID gibt. Zeitvergleich `terminMs` über `ausWandzeit` (Befund 11). „+ Meeting“ (Kontaktakte links + Reiter Aktivitäten, `MeetingNeu`) = echter Termin über den Anlege-Dialog. `verlaufZahlen` zählt ein Meeting einmal (`gespraechSchluessel`: `terminUid`, Altbestand Signal + von Hand am selben Tag).
- **Akten:** `TermineAkte` (components/os/kalender/TermineAkte.tsx) in Kontakt (rechts), Firma (Firma + Personen + Deals + Mandate), Deal-Akte, Mandat — kommend/vergangen, Klick → `WEG.termin(id, tag)` (Kalender öffnet über `useTerminAusAdresse`); vergangen ≤ 14 Tage → Knopf „Nachbereiten“ (Vorschlag, erst der Klick legt das Follow-up an). Meetings im Reiter Aktivitäten: „im Kalender ›“.
- **Aufgaben im Kalender (Befund 9):** Regeln rein `lib/kalender/aufgaben.ts` (ohne Abgebrochene/Papierkorb/Archiv/fremde „nur ich“, Balken Start → Deadline `abschnittAm`, Unteraufgaben `eltern` „↳“, `einplanenTeil`: Deadline + Uhrzeit, Start wandert mit, `ohneTermin`), Bausteine `components/os/kalender/aufgaben.tsx` (`aufgabeImKalenderAbhaken`, `aufgabeEinplanen`, `useAufgabenImKalender`, `OhneTerminListe`, Ziehen mit eigenem Typ `AUFGABE_ZIEH_TYP`) — auch für den Modus „Aufgaben“ (K5). Schreiben NUR über den Aufgaben-Schreibweg mit „Rückgängig“/Rückfrage (`HandlungProvider` in `app/os/kalender/page.tsx`). Tag/Woche/4 Tage: Haken, Klick öffnet `WEG.aufgabe`, Ziehen ins Raster = Deadline + Uhrzeit, in die Ganztags-Zeile = ohne Uhrzeit; Monat (auf einen Tag ziehen, Uhrzeit bleibt) und Termine-Liste zeigen Aufgaben; Seitenkarte „Ohne Termin“ (ziehen plant ein). Ziehen ist HTML5 (am Handy: Aufgabe öffnen).
- **Gäste (Kevin: „Echte Einladung nach Klick“, KALENDER_FEHLER_PRUEFLISTE #57/#59/#60/#61/#63/#K2):** Dialog und Termin-Fenster `GaesteWahl` — aus dem CRM (`GET /api/kalender/gaeste?q=`, Adressen nur auf Anfrage, max. 8, Art. 18 fehlt, Werbesperre mit Hinweis) oder frei. Speichern mit Gästen zeigt ERST `EinladungFrage` („Einladung an n Personen über iCloud senden?“ + Adressen); erst dann `einladungBestaetigt: true`. Server: `lib/kalender/icloud.ts` wirft `EinladungNoetig` (409 `{ einladung, anzahl, adressen }`) VOR jedem PUT/DELETE mit Post an Gäste; ORGANIZER = `calendar-user-address-set` des Kontos (`kontoAdressen`, Rückfall Apple-ID), ATTENDEE mit `SCHEDULE-AGENT=SERVER`, PARTSTAT bleibt bei geänderter Liste; SEQUENCE bei Gästen nur für Zeit/Ort; als Gast nur `antwortSenden` (PARTSTAT). `gaestePruefenCrm` (lib/kalender/gaeste-server.ts): eingeschränkte Person nie — auch nicht per frei eingegebener Adresse (liest dafür die ganze Kartei), freie Adresse einer einzigen Person → deren Kennung. Protokoll: Listen `einladungen`/`antworten` mit UID + `gaeste:n` — nie Adressen. Termine mit Gästen verschieben sich nicht per Ziehen (Fenster mit Rückfrage). Zusagen/Absagen am Termin (`Termin.teilnehmer`, `meineAntwort`, `antwortenZaehlen`). Auswertung: `ATermin.kontakte` = Kontakt + Gäste. Art. 17: `kalenderBezugOhne` nimmt die Person auch als Gast heraus; die Adresse steht nur im Apple-Spiegel („in Apple löschen“).
- **Verbindungsprüfung:** `aktivitaet-termin-tot` (Meeting zeigt auf einen in Apple gelöschten Termin — nur bei gelungenem Stand, Bezug-Tag im Holfenster oder ohne Bezug-Eintrag; Reparieren löst nur den Verweis).
- Tests: `tests/kalender-k3-route.test.ts` (DAV gemockt: ohne Bestätigung kein PUT, Dienstweg 403, Art. 18, Ändern/Löschen/Antwort, Meeting-Aktivität), `tests/kalender-k3-crm.test.ts`, `tests/kalender-k3-aufgaben.test.ts`.

## Kalender — Verbindungsrunde außerhalb des Kerns (29.09., Paket K6a, nur lokal — KALENDER_VERBINDUNGEN.md, Status)
- **Meeting-Zeit NUR aus dem Termin:** EINE Abbildung in `lib/crm/aktivitaeten.ts` — `zeitenAus` (Schlüssel neu + alt, maskierte
  fallen heraus), `mitTerminZeit`/`kontakteMitTerminZeit` (setzen `wann`/`ort` NUR für Anzeige/Datenpakete — nie speichern).
  Server: `lib/crm/termin-zeiten-server.ts` (`terminZeitenLesen(person)`, `kontakteMitTerminZeitenLesen`, ohne Abgleich,
  maskiert je Person). Genutzt: GET /api/kalender/bezug, Manni-CRM-Werkzeuge (`sicher` → `mitTerminZeiten`), Heads (lauf + Route;
  Signal „Meeting geplant am …“), `Verlauf` (Prop `termine`, Kontakt „Letzte Aktivitäten“ + Verlauf-Reiter), „Wie lief's?“.
- **„Wie lief's?“ (`nachbereitung`, lib/crm/erfassen.ts)** kennt beide Wege: Signal-Aktivität (Altweg) und Meeting mit `terminUid`
  (Zeit/Titel/abgesagt aus dem Termin, erst wenn vorbei — `termine`, `jetztWand`). Power Hour holt die Zeiten aus
  `/api/heute/anstehend` (`nachbereitZeiten`).
- **Glocke & Heute = eine Quelle:** `lib/heute/anstehend.ts` (rein) + `anstehend-server.ts` (`anstehendLesen`, `anstehendStand` mit
  10-Min.-Uhr) → Route `GET /api/heute/anstehend` (eigene Person, ETag) und Glocke (`anstehendAbleiten` in lib/meldungen/regeln.ts,
  Arten termin ≤ 2 h · nachbereiten · frist · followup · vorschlag — abgeleitet, nie gespeichert, Gelesen je Tag). Heute-Karte
  `components/os/heute/Anstehend.tsx` („Steht an“: Nachbereiten, Fristen, Follow-ups, Buchungsanfragen, Manni-Kalender-Vorschläge,
  Geburtstage). Follow-ups ohne Kadenz und ohne verknüpfte Aufgabe (die Aufgabe führt). Buchungsanfragen meldet die Glocke
  schon beim Eingang (gespeicherte Art „buchung“).
- **F2 (29.09., Prüfung 2):** Geburtstage stehen auf Heute NUR in „Steht an“ (`Anlaesse geburtstage={false}`), ab heute, Sichtregel
  `geburtstagFuer` (lib/kalender/geburtstag.ts) auch in der Glocke. Geschenk-Vorlauf: Familie → der „Wichtige Tag“ (`anlass`:
  Vorlauf, Aktion, erledigt je Jahr; ohne ihn „Geschenk vormerken“ = legt ihn mit `menschId` an); CRM → Aufgabe mit
  `bezug.kontaktId` + `Task.anlass { art: 'geschenk', jahr }`, erkannt über `geschenkStand` (nie per Titel; Papierkorb/Archiv/
  abgebrochen zählen nicht), Titel nur „Geschenk für …“. Mandats-Review nur als Follow-up `v:review` (Frist `review: true` nur in
  der Kalenderansicht, Regel `reviewZaehlt` lib/crm/review.ts: pausiert = kein Review). Manni-Vorschläge in Heute nur der Person
  (`vorschlagSichtbar`). Maskierte Termine fehlen in Heute/Glocke. `nachbereitZeiten` nur für eigene Kontakte. Offenes
  Follow-up mit derselben `terminUid` = Nachbereitung in Arbeit (keine Doppelmeldung); Follow-up-Text ohne Titel/Datum, die
  Anzeige leitet ab (`followupAnzeige`). Glocken-Quellen gemerkt (`merken`, 60 s); ETag mit `steuern` und Familie.
  Offen (bewusst): private Termine ohne Eigentümer im Kalender „beide“ bleiben sichtbar (kein `von`, kein Eigentümer).
- **Fristen an EINER Stelle:** Quellen lädt NUR `lib/kalender/fristen-server.ts` (`fristenLesen`, auch GET /api/kalender);
  gerechnet in `eintraege.ts fristen(q, von, bis, heute)`. Kündigungsfrist/Periodenende NUR `mandatFristen` (lib/crm/kunden.ts,
  auch `mandatLage`) — `kuendigung`, `fuer` (zuständig). Dazu DSGVO-Anträge (ohne Namen), Angebote „gültig bis“, Deals
  „Entscheidung bis“, Werktag-Hinweis an Zahlungen (§ 193 BGB), Steuertermine als VORLAGE: Schalter
  `kalender-einstellungen.steuerVorlage.an` (Standard aus, Schalter im Steuer-Modul „Fristen“), Termine aus `lib/steuern` (eine
  Quelle, § 108 AO), nie Beträge, Hinweis `STEUER_HINWEIS`. Vorlauf der Kündigungsfrist: `kuendigungVorlaufTage` (14).
- **Nachfassen — eine Leseregel:** `faellige` (lib/crm/followup.ts) kennt jetzt die Wiedervorlage geparkter Deals
  (`v:dealwiedervorlage:<id>`, Regel `dealWiedervorlagen`, auch in `werIstDran`); verschieben/erledigen setzt die nächste
  Wiedervorlage am Deal (+90 Tage ohne Angabe), absagen → 400. Der Datenumzug der Altfelder zu echten Follow-ups ist offen.
- **Follow-up am Termin:** `FollowUp.terminUid` (Schlüssel wie `Aktivitaet.terminUid`); die Verbindungsprüfung zieht den Vortag
  nach (`followup-termin-verschoben`, von Hand verschobene bleiben) und verknüpft „Termin vorbereiten“ bestätigter Buchungen
  (`buchung-followup-ohne-termin`) — Buchungen selbst fasst sie nicht an (R-K2). Seit F2 setzt die Freigabe `terminUid` gleich
  (Text ohne Datum), „Neu zuordnen“ hängt Follow-ups mit um, `followup-termin-tot` („Vom Termin lösen“) räumt Verweise auf
  gelöschte Termine; „Nachbereiten“ in der Akte legt das Follow-up mit `terminUid` an (Text „Termin nachbereiten“).
- **Familie (F2 N4):** `Mensch.kontaktId` entfernt (kein Schreibweg, keine Pflege) — Familie ↔ CRM nur über gleichen Namen.
  Verbindungsprüfung `familie-tag-mensch-tot` (lib/crm/verbindungen-familie.ts): Wichtiger Tag mit totem `menschId` → entfernen
  (mit eigenem Datum nur der Verweis). `app/api/netzwerk/verlauf` ist entfernt (F2 M7: kein Aufrufer).
- **Verbindungsprüfung K6a** (`lib/crm/verbindungen-termine.ts`): `event-termin-verwaist` („Termin entfernen“ — iCloud über
  `terminLoeschenServer`, nach Vorschau/Rückfrage, nie mit Gästen, nie ein Serien-Vorkommen), `termin-waise-neu` (#100: gelöschter
  Termin mit CRM-/Aufgaben-Bezug + genau EIN neuer Termin gleichen Titels ±1 Tag → „Neu zuordnen“ hängt Bezug
  (`bezuegeUmhaengen`) und Meetings um; Titel nur aus „Meeting: …“ bzw. Aufgabentitel). Reparatur vor K1 (Meetings sonst „tot“).
  Loader `ladeTermineStand` (Holfenster, Titel nur zum Vergleichen).
- **Event-Spiegel im Takt:** `eventSpiegelImTakt` (lib/kalender/spiegel-server.ts, alle 30 Min. aus /api/manni/takt, gestaffelt über
  `lib/kalender/takt-jobs.ts`) — Änderungen am Event ohne Bestand-PATCH (Manni, Heads) ziehen den Termin nach (U1 B3: nur eigene,
  künftige, geänderte). Eine Absage LÖSCHT im Takt nie: einmal Glocke (Art `kalender`, an die Zuständige bzw. den Haushalt, Marke
  `weg`), gelöscht wird per Klick „Termin im Kalender löschen“ auf der Event-Seite (`POST /api/kalender/spiegel { art: 'event',
  id, aktion: 'loeschen' }` → `eventSpiegelLoeschen`).
- **Manni `freie_zeit`** (nur lesen, Register frei, `LESEND`): `freieZeitFuer` — nur Zeiten, nie Titel; legt nichts an. Angebot:
  `components/os/crm/angebot/TerminVorschlag.tsx` („Termin zum Besprechen vorschlagen“ → freie Zeit → Termin-Entwurf mit
  Kontakt/Firma/Deal; erst „Speichern“ legt an).
- **Zeit-Auswertung:** Planen-Blöcke (`X-MAKE-ART:block` + `X-MAKE-BLOCK`) = Kategorie `block` (Vorrang unter Fokus),
  `minuten.bloecke`, `jeBlock` je Unterart (`BLOCK_NAME`). `_App/Woche` enthält die Zeit einer Person NUR mit ihrer Einwilligung
  (F2 H1: `brain-bruecke--<haushalt>.zeitFreigabe`, Standard leer; POST /api/brain/app `{ zeitAuswertung: true|false }` nur für
  sich selbst) — ohne Kontakte; `appDatenLaden(…, { mitZeit: true })` nur im Spiegel, der Riegel kennt `zeitBestaende` (Kalender-
  Stand, `zeit`/`zeit--<p>` der Eingewilligten). Termin-Zeiten für Modellpfade (`terminZeitenLesen`) nach `fuerZoe`; `termineFuerZoe`
  lässt abgesagte weg.
- Tests: `tests/kalender-k6a.test.ts`, `tests/crm-verbindungen.test.ts` (4 neue Prüfungen), `tests/brain-app-bruecke.test.ts`.

## Kalender — Google Workspace für Business/MAKE (03.10., nur lokal, Branch `google-kal`; Einrichtung: `GOOGLE_KALENDER_EINRICHTEN.md`)
Kevin 03.10.: „Wir haben nur den Kalender bei Google für MAKE und alles andere läuft über MAKE OS.“ **Business-/MAKE-Termine jeder
Person ↔ Google Kalender dieser Person, in beide Richtungen; Privat/Familie/Gemeinsam bleiben MAKE OS + iCloud.** Jeder MAKE-OS-Kalender
hat genau EIN externes Zuhause (kein Termin in zwei Quellen).
- **Allgemeine Google-Verbindung je Person** (`lib/google/verbindung.ts`, kennt keinen Kalender): OAuth 2.0 Code + PKCE (S256) + `state`
  (einmalig, 15 Min., gehört der Person der Sitzung), `access_type=offline`, `prompt=consent`, **`include_granted_scopes=true`**,
  `hd`/Domain-Prüfung (`GOOGLE_ERLAUBTE_DOMAIN`: Adresse UND `hd`-Anspruch, sonst Token sofort widerrufen). Scopes je **Funktion**
  (`GOOGLE_FUNKTIONEN`: `basis` = `openid email`, `kalender` = `calendar.events` + `calendar.readonly`) — ein weiteres Modul (z. B. Gmail) trägt
  nur seine Scopes ein und holt sein Token über `googleZugriffstoken(person, funktion)`; eine Verbindung, ein Refresh-Token. Bestände
  `google-verbindung--<person>` (Token verschlüsselt, nie im Browser/Log; `googleStatus` liefert nur maskierte Adresse + Zustände) und
  `google-oauth-zustand`. Erneuern (ein Lauf je Person), `invalid_grant` → „getrennt“ + EINE Glocke, Trennen = Widerruf bei Google + Grabstein
  (`v: 0`). Anfragen nur an `*.googleapis.com`/`accounts.google.com` (`lib/google/http.ts`: 401 → einmal erneuern, 429/403-Kontingent → `GoogleUeberlastet`
  mit Retry-After). Umgebung: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_RUECKRUF_URL` (sonst `MAKE_OS_ADRESSE` + `/api/google/rueckruf`),
  `GOOGLE_ERLAUBTE_DOMAIN` — ohne ID/Secret sichtbar aus. Setzen per `deploy/google-verbinden.sh` (fragt verdeckt, wie `icloud-verbinden.sh`).
- **Routen:** `/api/google/{status,verbinden,trennen,rueckruf}` (allgemein; **nur die eigene Person**, Dienstweg 403 — `lib/google/zugang.ts eigenePerson`),
  `/api/kalender/google` (Status, `abgleichen|voll|kalender`), `/api/kalender/google/umzug`, `POST /api/kalender/google/meldung` (Push-Webhook, ohne Sitzung).
  Middleware: genau der Webhook (POST) ist offen, und der Rückruf darf cross-site navigiert werden (`lib/zugang/cross-site.ts`, einzige Ausnahme; die Sitzung gilt weiter).
- **Spiegel = ICS-Brücke** (`lib/kalender/google/abbilden.ts`): ein Google-Ereignis (`singleEvents=false`: Serie = Master + Ausnahmen) wird zu einem
  ICS-Objekt und läuft durch denselben Kern wie iCloud (`termineAus`, ical.js: Serien, EXDATE, Zeitzonen, 25.10.-Umstellung; Einzeltermine in der doppelten
  Stunde als UTC). Dieselbe `Termin`-Form → Kalender, Heute, Wochenplan, Manni, Bezüge, Verfügbarkeit, Spiegel, Verbindungsprüfung unverändert. Neu optional
  `Termin.link` (Meet-Link, nur https) und `KalenderEintrag.quelle/person/ich`. Bestand `kalender-google--<person>` (`stand.ts`: Ereignisse schlank, `syncToken`,
  Zustand, Kanal, `eigene` ETags); **`ladeStand()` legt die Google-Kalender über den iCloud-Stand** (`ladeStandIcloud` = nur Platte; `abgleichen`/`frischerStand`
  geben den Stand MIT Google zurück). Kalender in MAKE OS: „MAKE <Vorname> (Google)“, Kennung `google-<person>`, Schlüssel `google-<person>|uid(::RID)`,
  `calendar-cache` Kategorie `holding`; `kalender-einstellungen` trägt NIE etwas von Google — `ladeEinstellungen()`/GET legen `google` (Name → Person) zur Laufzeit dazu
  (Zuordnung `zuordnung`, Space Business, „zählt als belegt“).
- **Lesen** (`abgleich.ts`): erste Lesung ab heute − 90 Tage (`timeMin`, `showDeleted=true`), danach `syncToken`; **410 → Bestand verwerfen und sofort voll neu**;
  abgesagte Vorkommen als EXDATE (Fallback über die Instanz-Kennung); Echo: ETags eigener Schreibungen zählen nicht als „von außen“, ein Abgleich schreibt NIE nach
  Google (kein Ping-Pong); Fehler: 401 → erneuern, `invalid_grant` → getrennt, 403-Kontingent/429 → Pause (Retry-After, sonst 2 → 30 Min.), 5xx Backoff;
  `abgleichAlter` („vor X Min.“, ab 30 hervorgehoben — Kalender-Kopf, HOI-Befund `kalender-google`); Push **während** eines Laufs → ein Nachlauf.
- **Push** (`kanal.ts`): `events.watch` je Person nur mit öffentlicher HTTPS-Adresse, Kanal `mk-<person>-<24 hex>`, Token nur als SHA-256 im Bestand, Erneuerung ab 36 h
  Restlaufzeit (neuer Kanal, dann alten stoppen), Webhook prüft Kennung + Token (konstante Zeit) + Ressourcen-ID, sonst 403 leer; Fehlversuche je Netz gedrosselt, Anstoß je Person
  höchstens alle 5 s; liefert nie Daten. Ohne Push: Takt alle 5 Min. (`takt.ts`; mit Kanal 30 Min.).
- **Schreiben** (`schreiben.ts`, aus `icloud.ts anlegen/aendern/loeschen/antwortSenden` verteilt nach dem Kalender des Termins): `If-Match` mit dem ETag, 412 → `KalenderKonflikt`
  (**Google gewinnt**, „deine Fassung“ bleibt im Browser, „Meine Fassung speichern“ auf dem neuen Stand); Einladungen nur nach Klick (`EinladungNoetig` VOR dem Aufruf, `sendUpdates=all`
  nur dann, sonst `none`); eigene Kennung `extendedProperties.private.makeOsId` = UID in MAKE OS, Google-ID aus der UID abgeleitet (`eventIdFuer`, idempotent; 409 → `schonDa`; früher
  Gelöschtes wird per `PUT` wiederhergestellt); Serien anlegen ja, ändern/löschen nein; Ergebnis sofort im Bestand + `calendar-cache`.
- **Zuordnung — EINE Stelle:** `kalenderZiel(person, art)` (`lib/kalender/google/ziel.ts`; `art` = `business|privat|gemeinsam`): business → Google der Person (nur schreibbar + verbunden), sonst iCloud
  wie heute (Rückfall = heutiger Stand). Wer neue Termine schreibt, fragt nur dort: `terminAnlegenServer({ bereich })` (**Event-Spiegel** besuchter Events einer Person, **Netzwerken-Termin** im Kalender der
  zuständigen Person → business), Browser-Dialog `POST /api/kalender/termin { bereich }` (Business-Bereich der Kalenderseite → Standard Google der Person), Buchungsseite (`zielKalender` = Name, auch
  der Google-Kalender). Blöcke/Fokus/Plan, Familie und Manni-`plan_block` bleiben iCloud. Bestehende Spiegel werden über ihre UID dort nachgezogen, wo sie liegen.
- **Umzug iCloud → Google** (`umzug.ts`): eigene Aktion, Vorschau (nichts geschrieben), dann ausdrücklicher Klick: Sicherung ZUERST (`kalender-umzug-sicherung--<person>`, 30 Tage, Takt räumt auf), je Termin
  Google anlegen (feste neue UID `makeos-um-…`), Bezug + Meetings + Follow-ups + Events/Teilnahmen/Buchungen umhängen, ERST DANN iCloud löschen; nie Gäste/Serien/Blöcke/Fokus; idempotent.
- **Recht:** Register `kalender-google--*` (ausgenommen: Löschung nur in Google, Art.-17-Lauf zählt `inGoogleZaehlen`), `google-verbindung--*` (Haushalt), `google-oauth-zustand`, `kalender-umzug-sicherung--*`;
  VVT „Kalender (Google Workspace)“ (`verarbeitungKalenderGoogle`, wird beim Öffnen von Stammdaten nachgetragen, sobald Google eingerichtet ist), AVV in der Workspace-Admin-Konsole.
- Tests: `tests/google-*.test.ts` (abbilden, verbindung, abgleich, route, webhook, ziel, umzug, lesen), Fakes in `tests/fixtures/google-fake.ts` / `icloud-fake.ts`.
  **Rückweg:** nur neue, eigene Bestände und optionale Felder — Details `GO_LIVE_CHECKLISTE.md` › „Google Kalender“.
- **Weitere Konten je Person, nur lesen (30.10., Branch `weitere-kalender`; GOOGLE_KALENDER_EINRICHTEN.md › 10, UPDATES.md 30.10.):** Kevin: „ein zweites Konto bei MAKE OS
  anlegen“ — Arbeitskalender bei anderen Firmen gegen Doppelbuchungen. Die Haupt-Verbindung bleibt bit-gleich; alles Neue in eigenen Beständen: `google-zusatz--<person>`
  (lib/google/zusatz.ts: ≤ 5 Konten `gz-<uuid>`, Token verschlüsselt, Status nur maskiert), `kalender-google-zusatz--<person>` (lib/kalender/google/zusatz.ts: Spiegel je
  gewähltem Kalender, Kennung `gz-<16 hex>`), `google-zusatz-zustand`. Scopes NUR `openid email calendar.readonly`, `prompt=consent select_account`; Domains nur aus
  `GOOGLE_ZUSATZ_DOMAINS` (leer = aus, `zusatzDomainPasst`), Haupt-Adresse/doppelt/fremde Domain → Token sofort widerrufen. Rückruf über DENSELBEN Pfad
  `/api/google/rueckruf` (`istZusatzState` → `zusatzAbschliessen`, Rückkehr `?google-zusatz=…`) — keine zweite Cross-Site-Ausnahme. `invalid_grant` → „abgelaufen“ + EINE
  Glocke (`ZUSATZ_MELDUNG`), „Neu verbinden“ = `zusatzStarten(person, { konto })`. Abgleich nur GET (`anfrageMitToken` in lib/google/http.ts), Takt alle 5 Min. ohne Push
  (`zusatzJobsImTakt` in takt-jobs.ts). Überlagerung `mitZusatz` (lib/kalender/icloud.ts) → `KalenderEintrag.quelle: 'google-zusatz'`, nie schreibbar (`ortVon`/`antwortSenden`
  → 403), Termine tragen `persoenlich` (`istPersoenlicherKalender`) — damit „Belegt“ für alle anderen, `werFuerTermin` = Person, neutral „Weitere Termine · <Vorname>“
  (`NEUTRAL_ZUSATZ_VORSATZ`, Einstellungen-Feld `zusatz` → Space Business). Dieselbe UID im Stand zählt nur dort. Überschneidungs-Hinweis rein `ueberschneidungen`, Route
  `GET /api/kalender/google/zusatz?start&ende` (NeuerTermin fragt vor dem Speichern, „Trotzdem speichern“), Termin-Route liefert `ueberschneidungen` mit — nie blockieren.
  Recht: Register (mit Angaben), `PERSON_BESTAENDE`, Art. 17 zählt (`inZusatzZaehlen`), Konto löschen widerruft (`zusatzAlleTrennen`), VVT `vv-kalender-google` ergänzt
  (alte Fassung über `ALTE_FASSUNGEN`). Oberfläche `components/os/kalender/GoogleZusatzKonten.tsx`. Tests `tests/google-zusatz-{verbindung,kalender}.test.ts`.

## Kalender im Gespräch mit Manni (18.12., Vision Control, Paket A5a; Wächter `tests/manni-kalender-planung.test.ts`, `tests/ablauf-planung.test.ts`)
- **Lesen:** `termine_lesen` trägt zusätzlich den Bezug eines eigenen Termins NUR als Kennungen (`kontakt=` · `firma=` · `deal=` · `mandat=` · `aufgabe=` · `event=`) und die
  Antworten der Gäste NUR als Zahl (`terminZusatz`, lib/manni/termin-werkzeug.ts) — nie Namen oder Adressen der Gäste. Ein Termin des anderen Bereichs bleibt „Belegt“.
- **Schreiben** weiter NUR als Karte (Eiserne Regel 3): `termin_vorbereiten`, `plan_block`, und im Ablauf „Woche planen“ je Block über `legeKalenderVorschlaege`
  (Kalender = der eigene des Bereichs nach `spaceVonKalender`, sonst 409).
- **Bühne:** Arten `kalender-tag` (Kennung JJJJ-MM-TT, Fenster heute −60 … +366 Tage, `tageFenster`) und `woche` (Kennung = Montag) in BEIDEN Modi — die Seite filtert selbst.
- **Ablauf „Termine vorbereiten“** (`lib/ablauf/arten/termin-vorbereiten.ts`, Business): eigene Business-Termine der nächsten 7 Tage MIT Bezug (`termineFuerManni` +
  `spaceVonKalender`, ohne `maskiert`/ganztägig), gespeichert nur Schlüssel · Tag · Uhrzeit · Bezugs-Kennungen; je Termin Aufgabe „Termin vorbereiten: <Tag> <Uhrzeit>“ über
  `POST /api/tasks/create` (nach fremdem Text als Karte). Den Termin selbst ändert der Ablauf nie.
