# Bereichsregeln `lib/prozesse`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Prozesse — Landkarte, Werkstatt, Lauf-Motor (21./22.10., Branches `prozesse-*`, nur lokal; Analyse `research/prozesse/ANALYSE_100.md`, Vorlagen `research/prozesse/VORLAGEN_KUNDENGEWINNUNG.md`)
Kevin 21.10.: „Ein schönes Miro nach außen, bei uns dann die volle Automatisierung der Einzelprozesse dahinter … zentrales Steuerungselement für Sales,
Fulfillment und Marketing“ — „gesteuert wird intern über MAKE OS“ — „jede Verbindung ein Lichtfaden aus unserem Flow“. Leistenpunkt **Prozesse** (nur Business).
- **EIN Modell** `lib/prozesse/definition.ts` (Fulfillment-Vorlagen sind ein Fall davon, `lib/fulfillment/typen.ts` reicht weiter): `bereich`, `fallArt`, `eigner`
  (Team, nie Name), Steckbrief, Auslöser, Knoten mit Formen, Zweige, Notiz-Zettel. Ein Import für Oberfläche/Motor: `lib/prozesse/schnittstelle.ts`.
  Code-Prozesse stehen als „System“ nur lesbar im Register `lib/prozesse/register.ts` (Marke über `MARKE_EVENTS`, nie fest).
- **Bild = Automatik, drei Darstellungen eines Prozesses** (`PROZESS_ANSICHTEN`): Bild (Miro/Flow, oben → unten), Liste, Werkstatt (n8n-Stil, links → rechts).
  Landkarte = Fliege (Bowtie) mit Bändern Führung/Unterstützung (`lib/prozesse/landkarte.ts`, `lage.ts`; das Hochhaus bleibt Drill-down im Fulfillment);
  lange Übergaben nur beim Überfahren (`pfeileImBild`); Umbruch nur an Wortgrenzen (`lib/text/umbruch.ts`). Vollbild `components/os/ui/flaeche/vollbild.ts`.
- **Baustein-Katalog als Daten** (`BAUSTEIN_KATALOG`, Masken-Schema je Baustein): jede Anbindung (Inbox, WhatsApp, Kalender, CRM, Angebot, Rechnung,
  Aufgabe, Glocke, Telegram, Manni, Heads, Agenten/Skills) = ein Eintrag; Werkzeugklasse aus `lib/werkzeuge/vertrag.ts` (nie doppelt). Neue Anbindung = neuer
  Eintrag. **Agent-Knoten**: Andockpunkte Modell (Stufe aus `lib/ki/modelle.ts`/`anbieterWaehlen`, nie feste Modell-Kennung) · Gedächtnis · Werkzeuge;
  Vertrag (Ein-/Ausgabe-Schema, nur Kennungen), Rechte-Ampel „tödliches Dreieck“, Pflichtsatz „Warum reicht keine Regel?“. **Web-Recherche „nur öffentliche
  Angaben“** (Kevin 22.10., `AgentSchritt.nurOeffentlich`, nur Web-Recherche-Fach-Agenten — `oeffentlichModus`; Vorgabe an neuen Research-Knoten und in den Vorlagen):
  an das Modell NUR Firmenname, Website/Domain, Branche (`oeffentlicheAngaben`, im Motor erzwungen, nie Fall/Kennungen/Notizen/Personen), Akte und Brain aus,
  KI-Kategorien `web` + `allgemein` → kein Dreieck, kein Pflicht-Schloss; das Ergebnis bleibt ein Vorschlag im Stapel. Ohne Feld wie bisher. **Freigabe-Schloss**
  (`schlossSetzen`) hinter jedem Baustein der Klassen aussen · geld · loeschen — nicht entfernbar.
- **Auslöser**: Ereignis (`SkillEreignis`, Bedingung „nur wenn“) · Zeitplan · Datum · von Hand · Loop (Tagesstart) · **Webhook** (`/api/prozesse/webhook/[kennung]`,
  offen nur über `PROZESS_WEBHOOK`, Schlüssel nur Fingerabdruck, einmal gezeigt, scharf erst nach Klick, ≤ 64 KB, schreibt nur ein Ereignis `webhook`).
  Ereignis-Quellen nur aus vorhandenen Schreibwegen; ein Kennungs-Umzug erzeugt keine neuen Ereignisse (Wächter `tests/ereignisse-umzug-sicher.test.ts`).
  **Datum am Fall startet selbst (22.10., Branch `prozesse-datum`; Punkt 34):** Regeln rein `lib/prozesse/datum-start.ts` (Stichtag, Werktage NUR über den Kalender-Kern — auch „Warten bis Datum“), Takt `datumStarten`: Kandidaten NUR über vorhandene Leser (Fristen über `fristenLesen`, Mandatsende über `mandatFristen`, Events/Wiedervorlage über CRM/Leads).
  Merker `ProzessLaufStand.datum`: erster Takt (nach Scharfschalten/Update) NUR merken, nie nachholen; danach jeder Moment einmal (nach Ausfall ≤ `datumNachholenTage`, scharf nie vor `scharf.am`); je Fall und Stichtag EIN Lauf (Periode als `ausloeser.quelle`, Regel in `starten`).
  „Nur wenn …“ am Datums-Auslöser über Fall-Felder (V04 besuchte, V18 eigene Events, V08 ruhende Leads, V15 aktive Mandate); Werkstatt zeigt Quelle + nächste Starts (`?datum=<Knoten>`). Test `tests/prozesse-datum-ausloeser.test.ts`.
- **Entwurf ≠ Version**: Werkstatt speichert den Entwurf (Stand/409, „Deine Fassung“), „Veröffentlichen“ mit Name + Notiz (volle Mitglieder), Versionen
  vergleichen/übernehmen; laufende Fälle bleiben auf ihrer Version. Route `/api/prozesse/werkstatt`, Tor `prozesseZugang` (alt `werkstattZugang`).
- **Produkt → Prozess (22.10., Branch `prozesse-fulfillment`; Kevin: „Fulfillment = das Werkzeug“, KEINE eigenen Fulfillment-Vorlagen):** jedes Produkt hat genau
  EINEN Ablauf — Paket des Fulfillments (`fulfillment--<h>.zuordnung`, Fall wie bisher, bit-gleich) ODER Prozess der Werkstatt (`Leistung.prozessId`, nur `pz-…`,
  kein Karten-Feld). Regeln NUR in `lib/prozesse/produkt-bindung.ts` (rein: `fuerProduktWaehlbar` = Fall-Art Mandat in Fulfillment · Übergabe · Ausbau, `ablaufWechsel`
  erst neu setzen dann alt lösen, `produktStarts`, `produktMandate`, `produkteVon…`, `KUNDEN_FORMEN`). Start im Motor `produktLaeufeStarten` (lauf-server, an
  `aufEreignisStarten`): „Mandat angelegt“ → Haupt + Zusatzmodule, Ereignis **`zusatz-gebucht`** (crmDiff, NUR neue Module an bestehenden Mandaten, Bezug `leistungId`)
  → das Modul; Auslöser des Laufs `produkt`, Fall = Mandat, nur laufende Prozesse (Probelauf = Schatten, Entwurf nie), ein Lauf je Fall und Prozess; bestehende Fälle
  beim Scharfschalten zählen die Mandate des Produkts. Sicht: Produktkarte „Ablauf“ (Pakete + Prozesse, „In der Werkstatt öffnen“/„Im Editor öffnen“, „Prozess für
  dieses Produkt anlegen“ = `NeuerProzessFenster fuerProdukt`), Landkarte/Steckbrief „gehört zu Produkt …“ (`ProzessDef.produkte`, Server hängt an), Werkstatt-GET
  `produkte`, Verbindungsprüfung `produkt-prozess-tot`. Kunde: Schalter „Dem Kunden zeigen“ (`kundeSichtbar`, nur Schritt · Nachricht · Termin) → Etappen aus SCHARFEN
  Läufen (`lib/prozesse/kunden-etappen.ts`) füllen `zeitstrahl`/`erledigt`/`naechstes` NUR ohne Fall (`sichtFuer`), keine neuen Schlüssel der Positivliste.
  Fulfillment-Kandidaten (Entscheidung 22.10. „dort ausblenden“): ein Mandat mit Lauf (scharf/Schatten, nicht abgebrochen) des Prozesses seines HAUPTprodukts ist
  kein Kandidat „noch kein Fall“ — EINE Regel `onboardingKandidaten(…, mitProzessLauf)` (Menge rein `mandateMitProduktLauf`, gelesen `mandateMitProduktLaufLesen`)
  für Liste/Heute/Onboarding (GET /api/fulfillment) UND Morgenlauf (Vorschlag + Glocke); ohne Menge bit-gleich.
  Tests `tests/prozesse-fulfillment-*.test.ts` (Gold: Paket-Mandat bit-gleich).
  **Kern-Fall (24.10., Bau-Test Kern; Branch `kern-fall`):** hat das Produkt des Mandats einen Prozess, IST er der Ablauf des Falls — EINE Regel
  `lib/prozesse/produkt-ablauf.ts` (`startVorbelegung`: Prozess > Paket DIESES Produkts > nichts — nie ein fremdes Paket; `ablaufLage` scharf/Schatten/Entwurf/
  angehalten über `modusFuer`; `produktAblaufAnsicht`/`ablaufSpalten`: Phasen + Schritte mit dem Stand des Laufs, im Schatten nichts erledigt). Server
  `produktProzesseLesen`/`produktAblaufLesen` (produkt-laeufe-server.ts, nur lesen); GET /api/fulfillment(+kurz) `produktProzesse`, Kandidat `prozess`, GET …/fall
  `produktAblauf`. „Fall starten“ mit `pz-…` = `prozessFallStarten` (Akte + `produktLaeufeAnstossen` — derselbe Weg wie der Takt, ein Lauf je Fall und Prozess;
  so gibt es auch ohne Arbeiter/Takt einen Lauf). Browser: Vorbelegung NUR über `startMandat` (daten.ts) → `StartDialog`; Reise der Akte hängt die Phasen des
  Ablaufs an (`ProduktAblauf.tsx`, Hinweis „läuft im Schatten“ mit Weg in die Werkstatt). Werkstatt: offene Eingaben tragen ihr Ziel (`zielPuffer`, `useTippen
  ziel`), Panel ändert per `knotenAendern` nur sein Feld am aktuellen Knoten, Name ↔ Titel (`nameSetzen`/`titelSetzen`), „+ erster Schritt“ in leeren Phasen
  (`data-ws-plus-phase`). Tests `tests/kern-fall-{ablauf,werkstatt,kunde}.test.ts`.
  **Kern-Reste (25.10., Branch `kern-rest`):** ein Mandat aus Deal/Angebot/Produkt entsteht NUR über `lib/crm/mandat-aus-deal.ts` (Route `/api/crm/lead` aktion
  „mandat“; Vorschau liefert `namen` für Produkt/Zusatzmodule) — wo ein Mensch klickt, öffnet `useMandatAnlegen` (auch Fulfillment › Heute, ohne CRM im Browser:
  `useMandatAnlegen(null)`); Manni `mandat_anlegen` nimmt `start` aus dem Vorschlag, sonst `startVorschlag` beim Klick; „+ Mandat“ (`mandatEntwurf`) hat ein Feld
  Start (Vorgabe Folgemonat, ohne Angabe heute). Wächter `tests/mandat-ein-aufbau.test.ts` (neue Anlege-Stelle → dort mit Grund). Ein PAKET-Fall stößt die
  Produkt-Läufe auf Klick ebenso an (`fallStartenOderAnhaengen(…, { laeufeAnstossen: true })`, nur aus der Route — nie im Motor). Ist-Basis der Planung
  (`istBasisVorschlaege`) je Zusatzmodul und Einmal-Anteil ein Eintrag (`teil`, `name`; eigene Preis-Teile ohne `produktId`); CSV-Export Deals `WERT_EINMALIG`,
  Mandate `ZUSATZMODULE` (am Ende). Fall-Kopf intern NUR `fallKopf` (lib/fulfillment/kunde/kopf.ts). Tests `tests/kern-{lauf-anstoss,einmal-anteil}.test.ts`.
  **Kern-Runde 4 (25.10., Branch `kern-runde4`, Befunde des Kern-Bau-Tests 2):** Rest eines Zahlplans (Honorar UND Zusatzmodul) NUR über `restMonat`
  (lib/crm/mandat-zusatz.ts: „bis“ am Modul → gesetztes Ende → Ende der Mindestlaufzeit → erst ohne beides Folgemonat; nie das geplante Ende der Liquidität), Wortlaut
  `zahlplanSatz`. Mandatsende = LETZTER Tag (inklusiv) NUR über `laufzeitEnde` (lib/crm/mandat-laufzeit.ts; `mandatFristen` rechnet damit), Anzeige `endeText`.
  Deal-Wert: `wert.geplantBetrag`/`geplantSatz` (optional, Teil von `betrag` aus geplanten Tages-/Stundensätzen) — Anzeige nur `dealWertText`, „monatlich wiederkehrend“
  nur `festerMonatswert`, Pipeline/Prognose weiter `gesamtwert`. Phasen eines Falls mit Werkstatt-Ablauf: EINE Zählung `phasenZaehlung`/`phasenText`
  (lib/prozesse/produkt-ablauf.ts; Cockpit `ablauf`, Kunden-Seite `danachPhasen` über `kundenAblaufPhasen` mit der Sichtregel der Etappen); „+n“ der Reise
  nur Schritte (`verborgeneSchritte`). „Fall starten“ Start = `fallStartVorgabe`. Ein offener Angebots-Entwurf je Deal (`offenerEntwurfFuerDeal`). Option der
  Produktkarte = ein Klick (`optionUmschalten`). Nächster Rechnungsmonat `naechsterOffenerMonat`/`abgerechneteMonate`. Gesundheit eines Mandats unter
  `HEALTH_TRAGFAEHIG` Gewicht = vorläufig (`healthText`, nie grün). Start am Mandat: `startAmMandat` (Unterzeile, Panel-Kopf, Symbol). Werkstatt-Kopf: EINE
  hervorgehobene Aktion (`hauptAktion`). Tests `tests/kern-runde4.test.ts`.
- **Lauf-Motor** (`lib/prozesse/lauf-server.ts`; rein und browser-sicher `lauf-regeln.ts`/`lauf-typen.ts` — Wächter `tests/prozesse-lauf-client.test.ts`:
  kein Server-Code in Modulen, die `components/os/prozesse/*` lädt; `next build` merkt es, tsc/vitest nicht): Bestand `prozess-laeufe--<haushalt>` (nur
  Kennungen/Status, 12 Monate), Wirkung = Kennung `<lauf>-<schritt>`, Flut-/Schleifenschutz (Herkunft, Tiefe 3), Warten mit Ablauf, Notbremse, HOI-Befund.
  **Laufen intern** (Kevin): Menschen-Schritte → Aufgaben, Außen → Stapel-Art `prozess`; **nach Freigabe direkt senden** (Mail/WhatsApp als die freigebende
  Person aus der Sitzung, Dienstweg 403, alle Prüfungen); Agenten-Schritte nur als Vorschlag; jeder Prozess startet im **Probelauf**, scharf nur über
  `POST /api/prozesse/laeufe { aktion: 'scharf' }` mit **Budget je Prozess** (kein Gesamtbudget) und „Gilt das für n bestehende Fälle?“ (Vorgabe nur neue).
  Agenten-Schritte warten nachts bis 7 Uhr; ohne KI-Schlüssel sofort Halt mit Grund. Probelauf `POST /api/prozesse/probelauf` schreibt nichts.
- **Vorlagen & Heads**: 18 Vorlagen der Kundengewinnung als Daten (`lib/prozesse/kundengewinnung/*`), Galerie „Aus Vorlage“ (Übernahme = Entwurf im
  Probelauf). „Head fragen“ (`/api/prozesse/head`, Stapel-Art `prozess-entwurf`): Vorschlag ganzer Prozess oder Bausteine, nur über `askText` (Struktur, nie
  Maskenwerte), Übernahme nur per Klick der anfragenden Person. Fulfillment = Werkzeug (Produktkarte → Prozess), KEINE eigenen Fulfillment-Vorlagen (Kevin).
- **Läufe · Tests** in der Werkstatt: Lauf auf demselben Bild (Haken je Knoten, Log-Baum, Kosten), Inhalte LIVE mit den Rechten der Person (`?inhalte=1`,
  Lese-Protokoll), „Als Testfall übernehmen“; Heute › Business Widget `prozesse`.
- **Gliederung & Lage (22.10. Feinschliff):** je Phase höchstens ~10 Schritte (Vorlagen eingehalten, Wächter `tests/prozesse-vorlagen-gliederung.test.ts`);
  mehrere Auslöser führen jeder direkt in den ersten Schritt (Regel in `kantenVon`, `lib/prozesse/fluss.ts`); Notiz-Zettel liegen über dem ersten Rahmen,
  nie über Phasen-Köpfen/Knoten; „Alles zeigen“ zeigt unlesbar kleine Prozesse als zugeklappte Phasen-Kacheln (`zoomStufe`).
- **Landkarte anpassen (22.10., Branch `prozesse-anpassbar`):** Stift auf der Landkarte (nur Ebene 1, nie beim Präsentieren) → Feld „Landkarte anpassen“
  (`components/os/prozesse/LandkarteAnpassen.tsx`): Bereiche umbenennen (Band auch der Satz), Ton NUR aus `LANDKARTE_TOENE` (lib/prozesse/farben.ts, geprüft),
  eigene Bereiche `lb-<uuid>` (≤ 4, Band oben/unten), Kacheln zuordnen/beschriften/aus-einblenden, Reihenfolge (▲▼, Alt + ↑/↓, Ziehen), „Auf Vorgabe zurück“.
  Regeln rein `lib/prozesse/landkarte-anpassung.ts`: `landkarteAnsicht` (Anzeige — ohne Anpassung dieselben Objekte, bit-gleich) und `anpassungAendern`
  (Schritte, alles oder nichts, 400/404/413, `ohneVorgabe`: **die Vorgabe wird nie gespeichert**). Bestand `prozesse-landkarte--<h>` (eigener, nicht im
  Werkstatt-Bestand), Schreibweg `POST /api/prozesse/landkarte { stand, ops }` (Tor wie die Werkstatt, Recht „Entwurf“, Stand/409). Die Seite nimmt überall die
  angepasste Fassung (Bild, Liste, Vollbild, Präsentieren); `fliegeLage(…, { bereiche })`, `alsListe(…, { bereiche })`, `tonVon` liest `p.ton`. Wächter
  `tests/prozesse-landkarte-anpassen.test.ts`.
- **Alles an einem Prozess jederzeit bearbeitbar (22.10., Branch `prozesse-anpassbar`):** Versionen zeigen Nummer, Datum, wer, Notiz; eine alte Version ansehen
  (gleiche Fläche, nur lesen) und „Als neuen Entwurf zurückholen“ (`version-uebernehmen` — Versionen, Status und die Version neuer Fälle bleiben, laufende Läufe
  unberührt; dann normal veröffentlichen). „Kopie anlegen“ und „Als Vorlage speichern“ unten im Steckbrief (`components/os/prozesse/WerkstattKopie.tsx`), Regeln
  rein `lib/prozesse/kopie.ts` (`mitNeuenKnoten`: neue Kennungen, Verweise innen folgen, andere Prozesse bleiben; `ohnePersonen`: kein Eigner/„läuft als“, Personen →
  `rolle:zustaendig`, Konto leer, eigenes Postfach → `postfach.lauf`, Zettel ohne Verfasser), Server `lib/prozesse/kopie-server.ts` (Aktionen `kopieren`, `als-vorlage`,
  `vorlage-loeschen` — nur volle Mitglieder —, `aus-vorlage` mit `ev-…`), Bestand `prozess-vorlagen--<h>` (eigener), Galerie-Abschnitt „Eigene Vorlagen“. Kopie und
  Übernahme landen wie „Aus Vorlage“ (Version 1 im Probelauf bzw. Entwurf, nie scharf). **Masken vollständig:** jeder Wert jeder Vorlage steht in seiner Maske und
  überlebt Lesen → Schreiben (Wächter in `tests/prozesse-versionen-kopie.test.ts` — neuer Wert in einer Vorlage ohne Maskenfeld = rot); neu: Warten „Höchstens
  (Stunden)“/„Arbeitszeit zählen“ im Panel, Entscheidung (Mensch) „Entscheiden binnen (Tagen)“ (`fristTage`, Motor liest `fristTage ?? frist`).
- **Fulfillment in die Werkstatt (22.10., Weg A; Plan `research/prozesse/FULFILLMENT_WERKSTATT_PLAN.md`):** die Werkstatt wird DER Editor der Pakete, ausgeführt
  wird weiter im Fall; EINE Wahrheit bleibt `fulfillment--<h>` (nie eine Kopie in `prozesse--<h>`). Regeln NUR in `lib/prozesse/fulfillment-modus.ts`: Palette = die
  sechs Formen (`FULFILLMENT_FORMEN`), jede Werkstatt-Art ist im Paket ein FEHLER (`fulfillmentModusBefunde`), Rundweg `paketAlsDefinition`/`paketAusDefinition`
  über `vorlageAus` mit Verlust-Wächter `feldVerluste` (nie still verlieren), Ansicht `paketAnsicht` (Bahnen Kunde/Team aus `zustaendig`, Bestätigung als Raute am
  Phasenende, Lage automatisch — `pos` des alten Editors bleibt unberührt). Der Werkstatt-Säuberer (`bestand.ts`) behält jedes Fulfillment-Feld über die Teile des
  Fulfillment-Säuberers (`vorlagenKnotenAus` …) — neues Feld im Modell → Voll-Paket im Gold-Test (`Record<…>`, sonst tsc rot). Etappe 1: GET
  `/api/prozesse/werkstatt?paket=` (nur lesen, `fulfillment-modus-server.ts`) + `PaketWerkstatt.tsx` (Ansehen). Gold `tests/prozesse-ff-werkstatt-e1.test.ts`
  (Säuberer vorher = nachher gegen 451bd6fd, Paket vorher = nachher, Lesen schreibt nie).
  **B1 Fall-Ereignisse** (Begleit-Prozesse daneben, Lauf-Motor): `fall-phase` (begonnen/abgeschlossen), `fall-wartet-kunde`, `abstimmung-bestaetigt` aus dem
  Schreibweg des Falls (`fallEreignisse` mit den WIRKSAMEN Fällen, rein `fallBegleitDiff`), `fall-haengt` im Morgenlauf aus `wasHaengt` (rein `haengerEreignisse`,
  je Hänger einmal), `kunde-geliefert` aus dem Kunden-Link (`geliefert` in lib/fulfillment/kunde/server.ts). Bezug `vorlageId`/`freigabeId`; Datumsfeld `fall.termin`
  und Fall-Felder `fall.paket`/`fall.status` NUR über `faelleFuerProzesse` (Cockpit-Rechnung) — keine zweite Fristen-/Terminrechnung.
  **E2 Bearbeiten:** Entwurf im optionalen Feld `VorlagenDatei.entwuerfe[<paket>]` (`PaketEntwurf`, Säuberer `lesen.ts`, Grenzen) — geschrieben NUR über
  lib/prozesse/fulfillment-entwurf.ts (`paketEntwurfAnwenden`: Stand/409, Fulfillment-Modus + Verlust-Wächter, `vorlageStrukturPruefen`; gleich dem Paket → kein
  Entwurf) via POST `/api/prozesse/werkstatt` `paket-entwurf`/`paket-verwerfen` (nur volle Mitglieder, `darfVorlagenBearbeiten`). Jede Änderung im Browser = Op des
  Fulfillment-Editors (`paketBearbeiten` → `editorAnwenden`, nie nachgebaut). Laufende Fälle und neue Fälle sehen einen Entwurf nie.
  **E3 Veröffentlichen:** `paketVeroeffentlichen` (Fassung + 1, Marke `fassung-notiz:<paket>:<n>`; Paket seit Entwurfsbeginn anders → 409 `paketGeaendert`, nur
  `trotzdem` ersetzt). Laufende Fälle ändern sich NIE beim Veröffentlichen — je Kunde per Klick über den vorhandenen Weg `vorlage-uebernehmen` (Liste `kunden` mit
  `diffVorschau`, `PaketKunden.tsx`).
  **B2 Kunden-Begleitung:** neun Begleit-Vorlagen FB1–FB9 in `lib/prozesse/begleitung/vorlagen.ts` (gebaut wie die 18 der Kundengewinnung, `gruppe: 'begleitung'`,
  `ALLE_VORLAGEN`/`vorlagenDerGruppe`, Galerie mit Sammlung; `?vorlagen=1` bleibt die Kundengewinnung, `&gruppe=begleitung|alle`). Regeln: nur Bausteine, die nie
  in den Fall schreiben; Willkommensmail und Report bleiben im Fall (Vorlage erinnert nur); Erinnerungen nennen nur den Kunden-Link der Willkommensmail, ein neuer
  Link nur nach Raute „Mensch“ und aus dem Fall; jedes Warten (auf `kunde-geliefert`/`abstimmung-bestaetigt`) mit Obergrenze + Raute auf die Lage des Falls.
  Lage-Felder `fall.phase`, `fall.wartet-kunde`, `fall.bestaetigung-offen`, `fall.willkommen-offen`, `fall.report-faellig`, `fall.puls-kritisch`,
  `fall.puls-gespraech-offen` NUR aus `faelleFuerProzesse` (Cockpit-Zeile + offener `k:puls:`-Vorschlag); Platzhalter `{{kunde.gruss}}` (Du/Sie aus der Akte,
  EINE Stelle `kundenGruss` in lib/fulfillment/kunde/bild.ts), `{{fall.phase}}`, `{{fall.termin}}`. Texte ohne Sie/ihr. Wächter `tests/prozesse-ff-begleitung-b2.test.ts`.
  **B3 Eine Fläche:** Andocken OHNE zweites Feld — NUR über die Bedingungen des Auslösers (`fall.paket` bzw. `bezug.vorlageid`, `bezug.knotenid`), Regeln in
  lib/prozesse/begleitung/andocken.ts (`begleitFuer`, `andockenAnwenden`, `istBegleitProzess`). „+ Begleit-Prozess“ am Paket (`PaketBegleitung.tsx`) = Galerie mit
  `andocken` → POST `aus-vorlage` (Route prüft Paket/Schritt im Fulfillment-Bestand, nur Begleit-Vorlagen, sonst 400). `paketFuerWerkstatt` liefert `begleitung`.
  Akte: Karte „Begleitung läuft“ (`BegleitungLaeuft.tsx` in FallReise) über GET `/api/prozesse/laeufe?fall=mandat:<id>` (`laeufeDesFalls`, offen + 30 Tage, nur
  Business). Wiedereintritt je Fall: der Motor startet je Prozess und Fall EINEN Lauf — Begleit-Vorlagen bringen `KgVorlage.erneutNachTagen` mit, „Aus Vorlage“ setzt
  es für volle Mitglieder über `einstellungSetzen`. Wächter `tests/prozesse-ff-begleitung-b3.test.ts` (von Ende zu Ende über den Takt, Fall/Paket Byte für Byte).
  **E4 Alter Editor nur lesen (F4):** Marke `werkstatt:<paket>` im Feld `marken` (gesetzt mit dem ersten Entwurf, beim Veröffentlichen, bei „Neuer Ablauf“ aus der
  Werkstatt — POST `paket-neu`, `paketNeuSchreiben`). EINE Stelle lib/fulfillment/prozesse/werkstatt-marke.ts (`inWerkstatt`, `paketeInWerkstatt`,
  `paketBearbeitenLink`, `IN_WERKSTATT_TEXT`). Markiert → PATCH /api/fulfillment/editor 409, Baum-Ops (`vorlage`, `knoten*`, `uebergang*`) 409, Editor-GET
  `darfBearbeiten: false` + Weg in die Werkstatt; Links (Landkarte `prozessAusVorlageMit`, Werkstatt-Liste `kurzAusFulfillment(v, true)`, Fulfillment › Prozesse,
  Produktkarte) führen in die Werkstatt; ein Import legt nur einen ENTWURF an (mit offenem Entwurf 409). Unmarkierte Pakete unverändert (Gold).
  Wächter `tests/prozesse-ff-werkstatt-e4.test.ts`.
  **E5 Akte für Mandate mit Werkstatt-Prozess (F3):** ein SCHARFER Lauf eines Hauptprodukts (`produktLaeufeStarten`, auch wenn derselbe Prozess über seinen
  eigenen Auslöser schon läuft) legt die Akte an — `prozessAkteAnlegen` (fall-server.ts, idempotent, ein Fall je Mandat) mit `prozessAkteStarten` (fall.ts):
  Onboarding wie jeder Fall, KEINE Paket-Knoten, optionales Feld `Fall.ablauf = { art: 'prozess', prozessId }`, `vorlageId` = Prozess. Lesen nur über
  `fallAblauf` (lib/fulfillment/prozesse/ablauf-art.ts — Feld, sonst Kennung `pz-…`: Rückweg). Schatten legt nie eine Akte an. Kandidat XOR Fall bleibt die EINE
  Regel (`onboardingKandidaten`). Kunden-Sicht: für die Akte Zeitstrahl/Erledigt/Nächstes aus `kundenEtappen`, der Rest aus der Akte; Fälle mit Paket bit-gleich.
  Wächter `tests/prozesse-ff-akte-e5.test.ts`, angepasst `tests/prozesse-fulfillment-lauf.test.ts` (Akte statt „kein Fall“).
  **E6 Am Handy Texte & Fristen ändern:** in der schmalen Ansicht steht unter der Fläche die Liste der Schritte (`MobilSchrittListe`), je Schritt „Bearbeiten“ →
  `MobilMaske` (Eingaben 16 px, Ziele ≥ 44 px). Welche Felder und wie sie wirken NUR in lib/prozesse/mobil-felder.ts: Paket `paketMobilFelder`/`paketMobilOps`
  (Ops `schritt`/`phase`, `MOBIL_OPS`), Prozess `werkstattMobilFelder`/`werkstattMobilAnwenden` (Titel, Frist, Masken-Texte/-Zahlen/-Personen, Dauer eines
  Wartens — nie Kennung, Form, Zweige, Phase). Gespeichert über denselben Entwurf (Stand/409, gleiche Rechte, Veröffentlichen auch am Handy); Bauen bleibt am
  Rechner. Wächter `tests/prozesse-ff-mobil-e6.test.ts`.
- **Stellschrauben der festen Prozesse (22.10., Branch `prozesse-stellschrauben`; Entscheidung: erst Stellschrauben, dann überführen):** die System-Prozesse bleiben
  Ausführer im Code, ihr Steckbrief zeigt aber, welche Einstellungen sie lesen (`ProzessDef.stellschrauben`, Modell rein `lib/prozesse/stellschrauben.ts`, gebaut in
  `stellschrauben-bau.ts` aus den VORHANDENEN Beständen, gelesen in `stellschrauben-server.ts`, angehängt in `landkarteLesen` wie `zaehler`). Geändert wird IMMER über die
  vorhandene Route des Bestands (`weg` → `anfrageFuer`: Wertelisten, Löschfristen, Mahnstufen, Puls-Schwelle, Fulfillment-Einstellungen; Scoring, Buchungsseiten,
  Heads seit 24.10. über den Weiterleiter (unten); Kanäle nur als Link); Rechte je Weg rechnet `stellschraubenRechte` mit den Regeln der Route (Landkarte `stellschraubenRechte`,
  im ETag als Fingerabdruck). Feste Code-Werte sind Einstellungen geworden — EINE Lesefunktion je Wert, ohne Eintrag bit-gleich: Markttraktion in den Wertelisten
  (`crm.wertelisten.stellschrauben`, lib/crm/stellschrauben.ts: `nachfassWerktage` für eigene Abende, besuchte Events UND Erfassung, `qualiWiedervorlageTage`,
  `verschobenGelbAb`), der Rest im neuen Bestand `prozesse-stellschrauben--<h>` (lib/prozesse/stellschrauben-werte.ts: `headModusPlan`, `abschlussFenster`,
  `buchungHalteMin`, `buchungMailLinkTage` — der Datenschutz-Hinweis nennt ihn, neue Fassung nur bei Abweichung —, `kapaSchwellen`, `reportTage`; Server
  `stellschrauben-werte-server.ts`, Route `/api/prozesse/stellschrauben` nur volle Mitglieder, Stand/409). Gesetzlich Festes (Art.-12-Monatsfrist, Löschfristen
  `wirkung: 'fest'`) steht als „fest (Gesetz)“. Oberfläche `components/os/prozesse/Stellschrauben.tsx` (Bild unter dem Steckbrief, Liste, Werkstatt), Kachel mit
  Regler statt Zahnrad = „System · einstellbar“. **Neuer fester Wert in einem System-Prozess → Eintrag in `WERTE` + Lesefunktion + Test „ohne Einstellung bit-gleich /
  mit Einstellung wirkt“**; eine vorhandene Einstellung → Zeile in `stellschraubenBauen` mit ihrem Weg.
  **Masken (Restpunkte 24.10.):** Scoring (MQL/SQL-Schwelle, Temperatur), je Buchungsseite (An/aus, Dauer, Vorlauf, je Tag, Puffer) und je Business-Head (An/aus, Modell `auswahl`, Budget in €, Autonomie nur bis zum Boden) sind Felder, sobald die Quelle einen `stand` trägt (ohne: Ansicht wie bisher) — Weg `scoring|buchung|head` → `POST /api/prozesse/stellschrauben/weiter` (lib/prozesse/stellschrauben-weiter-server.ts: aktueller Stand → 409, Grenzen 400 statt klemmen, dann DIESELBE Schreibstelle `scoringSchreiben` · `seiteSpeichern` (lib/kalender/buchung-seite-server.ts, auch die Buchungs-Route) · `einstellungAendern`); Heads nur der Inhaber (403, Rechte `head`), Grenzen der Seite nur `SEITE_ZAHLEN` (lib/kalender/buchung.ts).
  **Vorlagen (Restpunkte 24.10.):** Playbooks/Event-Vorlagen je Haushalt bearbeitbar (Abweichungen + eigene Kopien `pb-…`/`evv-…` ≤ 40 Zeichen, Bestände `kampagnen-vorlagen--<h>`/`event-vorlagen--<h>`, Regeln lib/crm/vorlagen-regeln.ts, rein lib/crm/vorlagen-anpassung.ts, Route `/api/crm/vorlagen`: schreiben nur volle Mitglieder per Sitzung, „nur Business“ liest); lesen NUR `playbooksFuer`/`eventVorlagenFuer` (lib/crm/vorlagen-anpassung-server.ts; Browser `useEventVorlagen`) — nie `PLAYBOOKS`/`VORLAGEN` direkt; Recht/Filter/Zuständigkeit/Vernetzen-Kanal fest im Code (`KANAL_RECHT`, `EVENT_RECHT`), UWG-Hinweis über eigene Texte (`playbookHinweise`); Stellschraube zeigt „n angepasst“ + `WEG.vorlagenBearbeiten`.
  Tests `tests/prozesse-stellschrauben*.test.ts`, `tests/crm-vorlagen-anpassung.test.ts`.
- **Werkstatt bau-fertig (22.10., n8n-Niveau; Bauplan `research/prozesse/WERKSTATT_BAUFERTIG.md`):** das Modell bleibt „Strang je Phase + Abzweige“ — die OBERFLÄCHE
  wird nachgiebig, jede Hilfe ist eine reine Funktion in lib/prozesse/werkstatt-aktionen.ts und prüft danach den Fluss (`neuerFlussFehler`: entsteht ein NEUER Fehler,
  bleibt alles, wie es war — Grund statt still). `zwischenEinfuegen`/`zwischenGrund` („+“ mitten auf dem Faden; Abzweige tragen genau EINEN Schritt — dort kein „+“,
  `ABZWEIG_EINER`), `verbindenFrei` (Faden über Phasen holt das Ziel mit Schloss und Abzweigen in die Phase der Quelle, mit Ansage), `umhaengen` (Kantenende ziehen),
  `mehrfachEntscheidung` (Switch als Bau-Hilfe → sofort eine Kaskade aus Rauten nach Regel, höchstens `MEHRFACH_MAX`). Neue Bau-Hilfen ebenso: rein, `geprueft`, Test.
  Bedienung: Hinweise schweben über der Fläche (`.pw-hinweise-schwebe`, gute Meldungen gehen nach 6 s), Doppelklick/F2 benennt auf der Fläche, zweiter Doppelklick/Enter
  öffnet das große Fenster (`WerkstattGross.tsx`: Eingabe · Maske · Ausgabe), Knoten-Auswahl als Seitenleiste in voller Höhe (`formauswahlGruppen`: Zuletzt benutzt —
  nur im Browser —, Auslöser, „Daten“ = `DATEN_BAUSTEINE`, je Anbindung), Befund am Knoten mit Satz beim Überfahren und Sprung ins Feld (`data-ws-feld`), Karte (M),
  Zoom + − 0, Mausrad schiebt im Vollbild (`radSchiebt` in ui/flaeche/eingabe.ts), Zettelgröße ziehen, Duplizieren im Panel.
  **Platzhalter** nur über die Textvorlage-Felder der Maske (`VorlageFeld`, `VorlageKontext`): Klick/Ziehen an den Cursor, Prüfung beim Tippen (`textvorlagePruefen`),
  Vorschau mit den Testwerten (`textvorlageFuellen`). **Ausgabe-Vorschau** rein `lib/prozesse/werkstatt-ausgabe.ts` (Browser fragt nie den Server).
  **Testdaten** = optionales Feld `ProzessEintrag.testdaten` (lib/prozesse/testdaten.ts: Platzhalter, Felder, Empfänger, „Weg annehmen“) — NUR erfundene Werte
  (`testdatenPruefen`: Adressen nur `*.invalid`, Telefon nur Platzhalter, keine IBAN, keine `webhook.*`; Säuberer `testdatenAus` verwirft sonst alles), Schreibweg
  `werkstattAnwenden` `testdaten` (Stand/409). Das Beispiel steht EINMAL dort (`BEISPIEL_FELDER`, `BEISPIEL_PLATZHALTER`, `testWerte`) — Motor und Vorschau rechnen
  damit; ein Webhook bekommt sein Beispiel aus dem Schema (`webhookBeispiel`), nie aus einem Eingang. Ein echter Fall bleibt im Schatten (nur die Kennung in der
  Sitzung, „Als Testdaten in Bauen“ speichert nur den Weg als Annahmen — `annahmenAusLauf`).
  **Probelauf** (Route `/api/prozesse/probelauf`): `annahmen` (nur im Schatten, `LaufUmfeld.annahme`, scharf nie gelesen), `nur` (der Lauf beginnt dort; bei einer
  Außenwirkung kommt ihr Schloss mit), `bis`, `ausgabe` (`LaufUmfeld.beobachte` → `probeAusgabe`: Tabelle für Menschen, JSON nur Kennungen) — sendet NIE, schreibt
  nichts (Wächter bit-gleich in tests/prozesse-werkstatt-probe-server.test.ts); echter Fall + Ausgabe → Lese-Protokoll `kontakte`.
  **„Modell wirklich fragen“** (`modell: schaetzen | fragen` mit `nur`, `modellTesten` in lauf-server): vor dem Klick „ca. x ct“ bzw. warum nicht; der Aufruf geht über
  `agentFragen` (EIN Weg zum Modell für Lauf und Test — aus `agentAusfuehren` herausgelöst) als KI-Art „aufruf“ der Person, Budget je Prozess (scharf das Monatsbudget,
  sonst `LAUF_GRENZEN.modellTestBudgetCent`), Art. 18/Werbesperre/„nur öffentliche Angaben“ wie im Lauf; Ergebnis NUR an die Ansicht (nie Akte, Brain, Stapel), gebucht
  nur die Kosten (Verlauf `modell-test` als Zahl). **Ausschalten** = optionales Feld `ProzessKnoten.deaktiviert` (Säuberer nur `true`, `NUR_WERKSTATT_KNOTEN`): der
  Motor überspringt (Grund `deaktiviert`, Raute/Freigabe über „ja“), ein Schloss dahinter wird MIT übersprungen und bleibt im Prozess; nie an Auslöser, Ende, Schloss.
  **Kopieren zwischen Prozessen** nur über den Browser-Speicher (`lib/prozesse/ablage.ts`: immer `ohnePersonen`, beim Lesen gesäubert, 24 h) — nie über den Server.
  Tests `tests/prozesse-werkstatt-{baufertig,testdaten,probe-server,ablage,modell-test}.test.ts`.
- **Werkstatt-Fäden (24.10., Bau-Test; Branch `werkstatt-faeden`) — Regel: eine Bau-Aktion ändert nie, wohin ein ANDERER Ausgang führt.** „weiter“/„ja“ ohne Zweig =
  der nächste im Strang — darum schreibt `festschreiben` (lib/prozesse/werkstatt-aktionen.ts) nach JEDER Bau-Aktion (anlegen, zwischenEinfuegen, einfuegen, mehrfachEntscheidung,
  verbinden, verbindenFrei, umhaengen, inPhase, loeschen, loesen, ausgangSetzen, ausloeserWechseln) jedes geänderte aufgelöste Ziel eines nicht bedienten Ausgangs fest:
  Sprung `zweige.ja` (gleiche Phase) bzw. neues optionales Feld `ProzessKnoten.danach` (`{ ziel }` auch über Phasen, `{ ende: true }` = „Lauf endet“). Aufgelöst NUR über
  `ausgangsZiele`/`kantenVon` (lib/prozesse/fluss.ts) — Motor, Probelauf, Werkstatt, Bild lesen `danach` gleich; ein Abzweig kehrt hinter seinen Ursprung zurück (dessen
  `danach` gilt dafür nicht). „+“ an einem Ausgang hängt GENAU dort an, der Neue führt dorthin, wohin der Ausgang führte (nein/Fehler ohne Zweig: Lauf endet); ⌘V lose an
  der Maus (`einfuegeLagen`), angehängt nur an einen FREIEN Hauptausgang des einen gewählten Knotens; Panel › Ausgänge: jeder Ausgang wählbar (`ausgangsWahl`); am Auslöser
  „Auslöser ändern …“ statt eines zweiten; Warten mit fester Dauer ohne „abgelaufen“ (`ausgaengeVon`). Neue Bau-Hilfe = rein + `abschliessen`/`regel` + Eintrag in der
  Eigenschaft (tests/prozesse-werkstatt-faeden.test.ts: alle Vorlagen × jeder Ausgang/Faden/Kopie/Löschen). Ohne `danach` bit-gleich; im Paket des Fulfillments ein Fehler
  (`NUR_WERKSTATT_KNOTEN`). Rückweg: der alte Stand kennt `danach` nicht (verwirft es, die Ziele fallen auf den Strang zurück — der Fehler von vorher).
- **Werkstatt Runde 4 (25.10., dritter Bau-Test; Branch `werkstatt-runde4`):** Ausgang-Menü (`ausgangsWahl`, `mehrfachZiele`) nennt **jedes Ziel genau einmal** — das
  Ziel des Strangs als „X (folgt im Ablauf)“ (`AUSGANG_NAECHSTER`), solange es nicht ausdrücklich gewählt ist; jede Option trägt ihr aufgelöstes `ziel`, beginnt mit
  dem Namen (nie „„“/„—“), die Bahn heißt wie auf der Fläche (`bahnTitel`, Team über `teamAusAuswahl`). ⌘V: der Titel einer Kopie folgt ihrem Namen über `nameSetzen`;
  angehängt liegt sie in der Spalte hinter dem Ziel (`einfuegeLagen(…, { hinter })`). Kamera beim Wählen/Anlegen/Mehrfach NUR über `kameraSicht` (freies Feld ohne Leiste
  und Panel: Inhalt passt → ganz darin; nach Bau-Aktion lieber herauszoomen bis `WERKSTATT_UEBERSICHT_MIN`; sonst so wenig wie nötig; Fläche `zeigeSicht`). Befunde der
  Maske nennen den Schritt (`befundName`). Neue Schleife belegt die Liste vor (`schleifeVorbelegen`, Listen nur `schleifenListen`). Probelauf-Auswahl: Merkmal je Fall aus
  `GET /api/aufgaben/crm?fall=1` (Produkt · Stufe · Status, nur Namen). Wächter `tests/prozesse-werkstatt-runde4{,-server}.test.ts`.
- **Überführung — feste Abläufe ziehen echt in die Werkstatt (22.10., Paket Ü, Branch `prozesse-ueberfuehren`; Plan-Seite abgenommen: „zuerst ein paar Tage im
  Schatten neben dem alten Code, umgeschaltet wird erst, wenn beide dasselbe tun. Hältst du einen überführten Prozess an, läuft der alte Weg wieder.“):** feste Liste
  `UEBERFUEHRBAR` (lib/prozesse/ueberfuehrung.ts, rein): Mahnaufgaben (`sp-rechnung`), Fortschritts-Report (`sp-treppe`), Onboarding-Vorschlag „Fall starten“
  (`sp-uebergabe`) — je Teil der alte Einstiegspunkt, der FESTE SCHRITT (Baustein `system.fest`, `nurUeberfuehrung` — nie in der Knoten-Auswahl, Motor-Aktion `system`,
  lib/prozesse/system-schritte-server.ts) und die Kennungs-Brücke: beide Wege rufen DENSELBEN Kern (`mahnAufgabenKern`, `treppeReportsKern`, `onboardingVorschlaegeKern`)
  mit denselben Kennungen/Marken — Umschalten mitten im Monat legt nie doppelt an. Am Prozess `ersetzt` (nur `sp-…` der Liste, höchstens einer je `sp-…`, sonst 409)
  + `ueberfuehrung` (Phase `schatten | scharf`, wer wann umschaltete, Vergleich) — schreibt NUR der Server, Säuberer `bestand.ts`, ohne Feld bit-gleich; `standVon`
  übergeht den Vergleich (kein 409 je Morgen). **EINE Weiche** `wegEntscheiden`/`neuerWegScharf` (Server `wegFuer`, nicht lesbar → alter Weg): der alte Weg läuft,
  AUSSER der Prozess ist aktiv, in Phase scharf UND im Motor scharf geschaltet; `modusFuer` nimmt dieselbe Regel (nie beide, nie keiner). Jeder alte Einstiegspunkt
  (`mahnAufgabenNachziehen`, `treppeMorgenlauf`, `prozesseMorgenlauf`) fragt die Weiche GENAU EINMAL (Wächter) und behält bei scharfem neuen Weg nur seinen Rest
  (Privat-Mahnungen, „nächste Stufe“, Nachsorge). **Schatten:** der neue Prozess läuft im Probelauf auf denselben Auslöser („nach dem Morgen-Loop“), der feste Schritt
  rechnet nur (`schatten`) — beide Wege melden ihr Wirkungsbild je Berliner Tag (`vergleichMelden`: Art, Ziel-Kennung, Tag, Zuständigkeit als Fingerabdruck; nie Texte,
  Werte, Namen); ein Tag zählt, wenn er vorbei ist (gleich · anders mit Feldnamen · nur alt · nur neu · zu viele). Das Soll zählt eine Marke von heute nicht als
  „schon erledigt“. **Umschalten** nur per Klick einer Person (Route `/api/prozesse/werkstatt` `umschalten`, nur volle Mitglieder, Dienstweg 403), erst ab N gleichen
  Läufen und M Tagen (Stellschrauben `ueberfuehrung.laeufe`/`ueberfuehrung.tage`, Vorgabe 5 / 3) und nur mit dem festen Schritt in der jüngsten Version: erst
  `scharfSchalten` (Budget 0, nur neue Fälle), dann die Phase. Zurück = anhalten (Status pausiert) oder `ueberfuehrung-zurueck` (Vergleich zählt neu). Stellschrauben
  der Teile bleiben EINE Wahrheit in ihrem Bestand (Mahnstufen, Report-Abstand lesen auch andere Stellen) — der feste Schritt liest sie dort, keine Kopie. Oberfläche
  `components/os/prozesse/Ueberfuehrung.tsx` (Karte „In die Werkstatt“ im Steckbrief, Band „Ersetzt …“ in der Werkstatt), Kachel-Marke `ueberfuehrungMarke`.
  **Neuer überführbarer Teil** = Eintrag in `UEBERFUEHRBAR` + Kern im Fachmodul (alter Einstieg und fester Schritt rufen ihn) + Fall in `systemSchrittAusfuehren` +
  Vorlage in `ueberfuehrung-anlegen.ts` + Gold-Test (alter Code allein vs. neuer Prozess scharf → dieselben Schreibungen, hin und zurück, Weiche nicht lesbar).
  Tests `tests/prozesse-ueberfuehrung{,-gold,-oberflaeche}.test.ts`. Rückweg zum Live-Stand: der kennt keinen Lauf-Motor und keine Weiche — dort arbeitet
  immer der alte Weg (dieselben Kennungen: nichts doppelt); `ersetzt`/`ueberfuehrung` sind nur optionale Felder im Werkstatt-Bestand.
  **Paket Ü 2 (24.10., Branch `prozesse-ueberfuehren-2`; Kevins Klickrunde: Power-Hour „Ja, ins Update“, Event-Nachfassen und Rest der Übergabe „Als neuen Ablauf
  bauen“):** (1) **Auslöser „je Person ab Uhrzeit“** (`{ art: 'person', uhrzeit, bis?, tage: mo-fr | werktage | taeglich, nachMorgenlauf?, stundeAus? }`, Regel rein
  `personenFaellig` in lib/prozesse/ausloeser.ts, Takt `personenStarten`): je Person des Teams mit Konto (`personenDesTeams` = dieselbe Liste wie die Power Hour) EIN
  Lauf am Tag (Periode Knoten + Fingerabdruck + Tag, der Lauf schreibt als diese Person); Business-frei (Haushalt bzw. Person) ruht er und kommt danach am selben Tag;
  „Mo–Fr“ zählt Feiertage mit wie der Takt der Heads; `nachMorgenlauf` = `nachMorgenlaufOffen` (lib/manni/takt.ts, EINE Regel mit dem Takt); `stundeAus` = die Stunde
  einer Stellschraube (gewinnt); erster Takt merkt nur; im Stand nur Fingerabdrücke (Art. 17 nimmt sie heraus). (2) **Power-Hour-Vorbereitung** (`sp-followup`, fester
  Schritt `power-hour`, Kern `powerHourKern` = `faelligeModi` für genau diese Person + `sperrenFiltern` + `powerHourFaellig` — derselbe Auftrag/Schlüssel der
  Warteschlange und der Riegel `power_hour:<person>` sind die Kennungs-Brücke); Weiche in `headsFaellig` (lässt bei scharfem neuen Weg nur die Power Hour aus); der alte
  Weg meldet dem Vergleich NUR, was die Takt-Route wirklich einreiht (`powerHourEingereihtMelden` — GET meldet nie). Ein Tag, an dem nur EIN Weg „nichts“ meldet, ist
  keine Gelegenheit. (3) **Ausbau** (`UeberfuehrbarDef.zusatz`): Schritte, die der alte Weg nicht tat, stehen im Band/Steckbrief als „Neu gegenüber dem alten Weg“, gehen
  NICHT in den Vergleich und werden im Schatten nur je Art gezählt (`vergleich.zusatz`, `zusatzMeldenServer` — nie Kennungen); scharf laufen sie nach C1.
  Übergabe: zweiter Auslöser „Deal gewonnen“ → Mandat-Vorschlag (nur ohne Mandat), Aufgaben „Übergabe vervollständigen“/„Vertrag unterschreiben lassen“ — ohne „Fall
  starten“ (Kern) und ohne Willkommen/Kick-off (führt der Fall, sonst doppelt). **Event-Nachfassen** (`sp-event-nachfassen`): der Kern ist abgeleitet — Glocke
  „n Danke-Mails bereit“ (`dankeAnstehend`, EINE Rechnung) bleibt beim Lesen, der feste Schritt `nachfass-lage` sieht dieselbe Lage und schreibt nichts; im Schatten
  meldet der Morgenlauf (`nachfassLageMorgenlauf`, lib/crm/nachfassen-server.ts) die Glocke von gestern-Events, der Prozess (Datum am Event + 1, 08:00, nur besuchte)
  dieselbe. Neu: `nachfass-followups` (Follow-up `fu-nf-<teilnahme>`, nie zu `fu-<erfassung>`/offenem Follow-up am Event, nie bei „Nur Kontakt“/Termin/Verzicht/
  `followUpAm`/Art. 18/Werbesperre; Frist wie das Erfassen) und die Quote-Glocke nach zwei Werktagen — kein Danke-Entwurf im Stapel (die Danke-Mails bleiben in
  Netzwerken › Heute). Tests `tests/prozesse-ausloeser-person.test.ts`, `tests/prozesse-ueberfuehrung-{powerhour,ausbau}.test.ts`.
- Tests `tests/prozesse-*.test.ts`. Rückweg: nur neue Bestände/optionale Felder; Fulfillment-Ausführung unverändert.

- **Kreislauf Werkstatt (29.10., Branch `kreislauf-werkstatt`; Kevin: „Alle Automatisierungen kommen aus der Werkstatt“, „Mandat beendet → Fall automatisch abschließen“):**
  - **EIN Start für jeden Fall:** `mandatFallStarten` (lib/fulfillment/prozesse/fall-server.ts) für Stapel-Freigabe, Morgenlauf-Vorschlag, Baustein „Fall starten“ und
    Fall-Route — Ablauf ausdrücklich gewählt bzw. nach `ablaufFuerMandat` (= `startVorbelegung`: Prozess des Produkts, sonst Paket des Produkts), ohne Ablauf 409.
    Zusatzmodule am Mandat hängen beim Start gleich an (`zusaetzeAnhaengen`). Nie wieder `vorlageFuerProdukt` allein für einen Start.
  - **Akte bei JEDEM scharfen Lauf** (`prozessLaufStarten` → `akteFuerScharfenLauf`, nur Hauptprodukt). Schatten/Probelauf: legt nie eine Akte an, blendet kein Mandat
    aus (`mandateMitProduktLauf`) und sperrt keinen scharfen Lauf (`starten`). Der scharfe Lauf einer Akte meldet `fall-schritt-erledigt`/`fall-phase` mit denselben
    Kennungen wie ein Paket-Fall (lib/prozesse/akte-ereignisse.ts, Ende von `laufVoran`).
  - **Mandat beendet → Fall abgeschlossen:** `fallNachMandatsende` (nach dem CRM-Speichern in `crmEreignisse`; Netz `mandatsendeNetz` im Fulfillment-Morgenlauf, erst
    ab `MARKE_MANDATSENDE_SEIT`, nie rückwirkend): Status + Marke, Aufgaben der Ausführung zu, offene Läufe am Fall enden (`mandatsendeLaeufeAbbrechen`, Grund
    `mandat-beendet`; Läufe aus `fall-abgeschlossen`/`mandat-beendet`/Datum `mandat.ende` bleiben — `laufEndetMitMandat`), DANN Ereignis `fall-abgeschlossen`
    (Stufe `mandatsende` | `hand`) für Nachsorge/Verlängerung.
  - **Geld aus der Werkstatt:** Bausteine `rechnung.mandat-entwurf`, `rechnung.stellen` (Klasse geld) und `angebot.stellen` gehen hinter dem Schloss als Wirkung `geld`
    (Regeln lib/prozesse/geld-bausteine.ts, Server `geldVorlegen`/`geldUebernehmen` in bausteine-server.ts → `entwurfNeu` quelle mandat / `rechnungStellen` /
    `angebotStellen`) — EIN Klick im Stapel führt aus, Mail bleibt eigener Schritt. Angebots-Entwurf aus dem Prozess: `positionen_aus: 'fall'` → Positionen des
    jüngsten Angebots bzw. des Produkts (lib/prozesse/geld-positionen.ts, nur Server). Neue Geld-Bausteine dort, nie „von Hand“-Aufgabe, wenn ein Schreibweg da ist.
  - **Warten auf eines von mehreren Ereignissen:** `WartenRegel.ereignisse` (optional, `wartenArten`, im Lauf `wartet.ereignisse`, `laufWartetAufArt`), Maske „oder eines
    davon“. Vorlagen: V10 (Antwort/Stufe + Raute „Schon entschieden?“ + `KgVorlage.ziel` über `deal.angebot-entschieden`/`deal.offen`), V09A, V12 (Willkommen vor den Aufgaben).
  - **Ereignisse:** `lead-mql` (NUR im Takt des Motors bei geänderter Kartei/CRM, `mqlEreignisse`, Stand im Arbeitsspeicher — nie im Lese-/Schreibpfad), `neuer-lead` auch
    von Hand in der Kartei/aus dem Formular (`personNeuEreignis`, nie Import), `fall-abgeschlossen`. Datum „Rechnung fällig“ auch ohne Mandat (Fall Firma bzw. Lead,
    `DATUMS_FELDER.auch`). Tests `tests/kreislauf-fall-2910.test.ts`, `tests/kreislauf-werkstatt-2910.test.ts`.
