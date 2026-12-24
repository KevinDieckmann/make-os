# Bereichsregeln `lib/aufgaben`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Aufgaben wie Monday/ClickUp (28.09. abends, nur lokal — Plan: AUFGABEN_PLAN.md)
- **Bauplan-Karte (06.10., Malin; Kevin: „komplett nach Malins Liste“, Branch `aufgaben-struktur`, UPDATES.md 06.10.):** Projekt › Liste ›
  Aufgabe › Unteraufgabe — **keine Gruppen mehr**. Umbau v3 (`lib/aufgaben/umbau-gruppen.ts` `gruppenAufloesen`, Schritt 0 von `uebernehmen`,
  rein + deterministisch): Gruppe → Liste (Kennung, Titel, Farbe `AufgabenListe.farbe`, vorne), Liste darin → Aufgabe (Kennung = Liste), deren
  Aufgaben → Unteraufgaben; zu tief → flach + Notiz/Bericht; laufende Serien-Aufgaben bleiben Hauptaufgaben (`serieLaeuftHier`); Serien-Listen →
  Notiz; Meilenstein-Listen (`lm-`) bleiben. `UMBAU_VERSION = 3`: Kopie `tasks-vor-umbau-v3-…` + Bericht `tasks-umbau-v3-bericht-…` VOR dem
  ersten Schreiben (`vorUmbauSichern`). Typ `AufgabenGruppe`/`gruppen`/`gruppeId` NUR LESEN; neue Gruppen → 400 `GRUPPEN_ABGELEHNT` (speicher.ts,
  auch Server-Schreiber); der Browser kennt die Op-Art nicht mehr (abgleich.ts `LISTEN`). Vorlagen mit Gruppen: `vorlageOhneGruppen` beim
  Anwenden/Zählen. Alte Links: `alteAdresseUmleiten` (`&g=` → Liste, `&l=` einer Aufgabe gewordenen Liste → `a=`), `aufgabenLink` schreibt kein `g`.
  **Ein Feld je Ebene** (`NeuFelder.tsx`: `NeueListeFeld` · `NeueAufgabeFeld` · `NeueUnteraufgabeFeld` — nie zwei gleich aussehende Felder).
  **Umwandeln** rein in `lib/aufgaben/umwandeln.ts` (`listeZuAufgabe`, `aufgabeZuListe` → Hülle ins Einzel-Archiv, `umhaengen`;
  `zeilenAenderungen` → `ZEILEN_SETZEN` + „Rückgängig“ mit den alten Zeilen), Menü „⋯“ = seit 10.10. der Standard `ZeileAktionen` mit
  `mehr` (DESIGN_STANDARD.md › Zeilen-Aktionen; das eigene `ZeilenMenue.tsx` ist aufgegangen). **Ziehen & Ablegen**: Regel `lib/aufgaben/ziehen.ts` `ablegen`
  (vor/nach/in/Listenende, lückenlose `sortOrder`), Oberfläche `Ziehen.tsx` (Maus ab 6 px, Finger lange drücken 0,45 s, Fenster-Hörer in der
  Capture-Phase — React-`stopPropagation` an der Zeile hält das Wischen fern), Tastatur = „Verschieben nach …“. Server: `ortPruefen` (Liste gehört
  zum Projekt, Projekt im Space, umgehängte Unteraufgabe bleibt im Space; nur bei Änderung, nicht für Server-Schreiber) + `elternPruefen` wie bisher;
  `pakete`/`einzeln` schicken Eltern vor Kindern und Struktur vor Aufgaben (`elternZuerst`). **Schnelleingabe** legt nur Aufgaben an („Wohin?“,
  `#Projekt/Liste` über `zielAmAnfang`/`zielVorschlag`, unbekannt → `zielUnbekannt`, nichts angelegt). **„+ Projekt“** nur über `NeuesProjektDialog`
  (Name, Farbe, Vorlage; Raum + Überblick-Karten). Tests `tests/aufgaben-umbau-v3.test.ts`, `tests/aufgaben-umwandeln.test.ts`.
- **Ebenen:** Bereich (Privat | Business) → Space → Projekt → Liste → Aufgabe → Unteraufgabe. Spaces fest `privat` · `kdc` · `kdv` · `ug`
  (= `FINANZ_ORTE` aus `lib/einheiten.ts`, keine eigene Liste) + Mandanten `m-<firmaId>` (CRM-Firma mit aktivem Mandat; beendet/pausiert
  oder Firma weg → „Archiv“, Aufgaben bleiben lesbar). Ohne Projekt → virtuelles Projekt `sonstige-<space>`, ohne Liste → „Sonstige“ (nie gespeichert).
- **Aufgaben-Ebenen (01.10., Kevin: „Unteraufgaben bei dem HOS unter Produkten … Beschreibungen“):** mehrstufige Unteraufgaben bis **5 Ebenen**
  (Hauptaufgabe = 1; die EINE Grenze `AUFGABEN_EBENEN_MAX` in `lib/aufgaben/ebenen.ts`, dort auch alle reinen Helfer: `vorfahren`/`kette`/
  `wurzelVon`/`ebeneVon`/`nachfahren`/`teilbaumHoehe`/`waereKreis`/`elternPruefen`/`elternKandidaten`/`anteilFertig`/`elternOrdnen`/
  `mitVerbliebenenVorfahren`/`elternAusText`). **Keine Formänderung** — `parentId` darf auf eine Unteraufgabe zeigen; jede Ebene ist eine volle
  Aufgabe (Beschreibung, Notiz, Status, Zuständig, Dateien, Zeit …). Regeln: **Schreibweg** (`aufgabenAendern`, auch `/api/tasks/create`) prüft gegen den
  Endstand: Elternteil fehlt/Papierkorb → 400 (create: 404), zu tief → 400, Kreis → 409 `kreis` — jeweils „Abgelehnt … Nichts gespeichert“; die
  Säuberung verwirft `parentId = eigene Kennung`. **Ort** (Space/Projekt/Liste) kommt von der Hauptaufgabe (Übernahme `uebernehmen`, Wurzeln zuerst,
  idempotent in EINEM Lauf); Umhängen/Umziehen zieht den ganzen Teilbaum (Reducer `UPDATE_TASK`, `umhaengenTeil`). Die Übernahme heilt Altbestand ohne
  Verlust: Kreis → kleinste Kennung wird Hauptaufgabe, zu tief → am Vorfahren der vorletzten Ebene. **Rekursiv**: Erledigt-Rückfrage und „Termin
  mitverschieben“ (alle Ebenen), Fortschritt/Meilenstein (`anteilFertig`: erledigt = 1, sonst Mittel der zählenden Kinder), Papierkorb (`geloeschtMit`
  = die gelöschte Aufgabe für alle Nachfahren; `mitVerbliebenenVorfahren` blendet auch Enkel aus), Wiederherstellen (Vorfahre im Papierkorb → Hauptaufgabe),
  Archiv/„Neu anfangen“ (Wurzel + ganzer Teilbaum; Art. 17 und Kennungs-Umzug arbeiten je Aufgabe über `bezug`, unberührt), Serien (Kennungen `<eltern>-u<n>`, ganzer Teilbaum zurückgesetzt), Vorlagen
  (speichern/anlegen/säubern bis zur Grenze), „nur ich“ (jeder Vorfahre zählt, `darfSehen`), Kalender (Vorfahre im Papierkorb/„nur ich“ blendet aus),
  Verbindungsprüfung (`aufgabe-eltern-fehlt`, `aufgabe-ebene-ungueltig`), Brain-Spiegel (Checkliste eingerückt). **Oberfläche:** `BaumAnsicht` (je Ebene
  aufklappen, n/m, „+ Unteraufgabe“ bis zur Grenze, darunter Hinweis „Checkliste in der Notiz“), `AufgabeDetail` (Brotkrumen der ganzen Kette, direkte
  Unteraufgaben mit Anlegen und Beschreibungs-Zeichen ¶, „Umhängen“/„zur Hauptaufgabe machen“ nur mit `elternKandidaten`), `SchnellAnlegen` (Elternteil
  mit Pfad), Tabelle (`tabelleZeilen` rekursiv), Suche (Treffer in der Tiefe holt die Hauptaufgabe; Überblick-Suche zeigt „in Pfad“). **Manni:** `create_task`
  hat `unter` (Titel, Pfad „Hauptaufgabe › Unteraufgabe“ oder Kennung; nur Aufgaben, die die Person sehen darf; mehrdeutig → Rückfrage mit Pfaden), im
  Stapel-Vorschlag steht „Unteraufgabe von …“; Freigabe-Unteraufgaben werden erst auf Ebene 5 zur Checkliste (`alsChecklisteBei`). **Rückweg** (alter Stand
  kennt zwei Ebenen): flacht beim nächsten Speichern ab, Inhalte bleiben — `GO_LIVE_CHECKLISTE.md` › Rückweg. Tests: `tests/aufgaben-ebenen.test.ts`.
- **Modell** (`types/tasks.ts`, verträglich): `Task.spaceId`, `listeId`, `parentId` (mehrstufig bis `AUFGABEN_EBENEN_MAX` = 5, siehe „Aufgaben-Ebenen“; erbt Space/Projekt/Liste von der Hauptaufgabe), `statusId`, `bezug`
  {kontaktId, firmaId, mandatId, dealId}, `kommentare[]` {id, von, text, am, erwaehnt}, `startDate`; `Project.spaceId`; Bestand `listen[]`,
  `statusEigen[]` {id, spaceId, label, farbe, basis, sortOrder}. `space`/`einheit` werden aus `spaceId` abgeleitet (Mandant = „Kunden“; eine eigene
  Einheit bleibt im Business stehen); `spaceVonAufgabe` liest zuerst `spaceId` — alle alten Leser verstehen Privat/Business weiter.
- **Status:** Offen (todo/backlog) · In Arbeit · Wartend (blocked) · Erledigt + eigene je Space. Eigenen Status setzen = `statusTeil` (status = basis);
  schreibt jemand `status` direkt (Heads, Abhaken) und er passt nicht zur basis, fällt `statusId` weg — nie umgekehrt.
- **Rein** in `lib/aufgaben/struktur.ts` (Spaces, `uebernehmen`, `baum`, Status, Filter, `erwaehnungen`), `lib/aufgaben/saeubern.ts` (Säuberung,
  Grenzen → `ZuGross` = 413, `kommentareVereinen`: fremde Kommentare unveränderlich, neue tragen Person + Serverzeit), `lib/aufgaben/crm-verweise.ts`
  (Schnellsuche mit `suchPasst`, Links in die Akte, `aufgabenFuer`). Server: `lib/aufgaben/speicher.ts` (`aufgabenAendern` in EINER Sperre).
- **Übernahme des Altbestands** (`uebernehmen`, idempotent, beim Lesen und in jeder Schreibsperre): Projekte/Aufgaben bekommen ihren Space
  (Kategorie/Ort/Einheit), alte `subTasks[]` werden Unteraufgaben (`<taskId>--<subId>`), nie Verlust. Andere Server-Schreiber (Heads, Übergabe,
  Steuern …) dürfen weiter ohne `spaceId` anhängen.
- **Routen:** `/api/state/tasks` — GET Haushalt des Inhabers oder Systemlauf (jede Zeile mit `stand`, dazu `spaces`), PATCH/PUT nur eine Person
  dieses Haushalts; PATCH `{ ops, struktur: { projekte, listen, status } }` mit Stand je Zeile (409 + `konflikte` + aktueller Bestand), > 200 → 413,
  Massen-Wache wie bisher, Änderungsprotokoll ohne Werte. `/api/tasks/create` (Manni, Meeting, Tageslauf): Haushalt oder Systemlauf, `spaceId`/
  Liste/Eltern/Bezug, ohne Projekt → Sonstige. `/api/aufgaben/crm`: schlanke Verweise (Kennung + Name) für die Verknüpfung.
- **Meldungen** (`melde()`, lib/meldungen): Zuweisung an jemand anderen, Erwähnung (@), Kommentar an Zuständige — nie an die schreibende Person.
- **Browser:** `TasksContext` schickt nur Unterschiede je Liste mit Stand aus der letzten Serverantwort (nie `stand` im Zustand), 409 →
  nur die Konflikt-Zeile nimmt den Server-Stand, die eigene bleibt als „Deine Fassung“ (seit 29.09., Datenschicht „Ausstehende Änderungen nie verwerfen“) + Ereignis `make-aufgaben-konflikt`. Seite `/os/aufgaben` = `components/os/aufgaben/AufgabenRaum.tsx` (Adresse seit 28.09. spät über
  `WEG.aufgaben` — siehe „Navigation wie im CRM“ unten; alte `space`/`r`/`offen` gelten weiter), Schnell-Anlegen ganz oben (`SchnellAnlegen`, Kürzel aus `schnell-anlegen.ts`),
  Detail (`AufgabeDetail`), Board nach Status (`StatusBoard`), eigene Status (`StatusVerwalten`). `/os/aufgaben/board` leitet seit 08.10. auf `/os/aufgaben` (Zeitstrahl = `ansicht=zeitstrahl`).
- **CRM:** Kachel „Aufgaben“ in Kontakt öffnen (`KontaktRechts`) und Firmenakte (`AufgabenAkte`, bei aktivem Mandat im Mandanten-Space).
  Art. 17 löst `bezug.kontaktId` und tilgt Namen auch in Kommentaren, Dubletten biegen `bezug.kontaktId` um, Verbindungsprüfung
  `aufgabe-bezug-tot` (Reparatur entfernt nur tote Einzelverweise), Übergabe setzt `bezug`. Fokus-Block auf eine Aufgabe mit Mandat übernimmt es.
- **Flächen:** Aufgaben-Widget ohne Einstellung nimmt den Space der Fläche (`lib/flaeche/space.ts`); Unteraufgaben nur unter „fällig & kritisch“.
- **Ansichten Tabelle + Kalender (C5, 28.09. spät):** `AnsichtTabelle` (Spalten fest + eigene Felder je Projekt als `feld:<projekt>:<feld>`, Kopfklick
  auf → ab → Listen-Reihenfolge, Leeres immer unten, Unteraufgaben unter ihrer Aufgabe; Status/Zuständig/Deadline/Priorität/Felder direkt über `UPDATE_TASK`;
  Summen Zahl/Betrag über alle Aufgaben inkl. Unteraufgaben; Spalten + Sortierung je Person in `make-aufgaben-tabelle:<person>`; Querlauf nur im eigenen
  Behälter) und `AnsichtKalender` (Monat/Woche, Balken Start → Deadline je Woche in Bahnen, Farbe Status/Gruppe, „!“ überfällig, ↻ wiederkehrend; Ziehen
  oder „verschieben auf …“ = `verschiebenTeil`, Start wandert mit; „Ohne Datum“ als Seitenliste; heute = `berlinHeute`). Rechnen nur in
  `lib/aufgaben/ansichten.ts` (Test `tests/aufgaben-ansichten.test.ts`). Umschalter in `AufgabenRaum` (hängt C1 ein), Adresse `ansicht=tabelle|kalender` (`lib/aufgaben/adresse.ts`).
- **Wiederkehrend + Vorlagen (C3, 28.09. spät):** Kalenderrechnung NUR in `lib/aufgaben/wiederholung.ts` (täglich · Werktage · wöchentlich mit
  Tagen · monatlich mit Monatstag, 31 → Monatsende gekappt · jährlich mit festem Tag für 29.02.; Intervall, `bis`; Kalendertage über UTC-Mittag,
  heute = `berlinerTag`; Platzhalter {Monat} {Jahr} {KW} {Datum}). Serien rein in `lib/aufgaben/serie.ts`: **Aufgabe** erledigt → im Schreibweg
  (`aufgabenAendern`) die nächste Instanz (`naechsteInstanz`: Unteraufgaben zurückgesetzt + Deadlines mitverschoben, Notiz/Felder/Zuständig/Bezug/Ort
  übernommen, nie Kommentare/Verlauf/Manni/Abhängigkeiten/eigener Status), Serie = `serieId` (erste Kennung; alt `vorlageId` „serie:…“ übersetzt die
  Übernahme, `vorlageId` bleibt die Herkunftsvorlage), Kennung `w-<fnv>-<JJJJMMTT>`,
  höchstens eine offene je Serie, nie in der Vergangenheit (springt auf ≥ heute); Verlauf „angelegt“ durch System, Antwort `serien[]` → Browser lädt nach.
  **Liste:** die NEUESTE der Serie trägt `wiederholung.naechste` + `vorlageId` + `titelMuster` (sonst Muster = Vorlagen-Name); Morgenlauf `/api/tagesstart` Schritt
  „Aufgaben-Serien“ (`lib/aufgaben/serie-server.ts`, Haushalt oder Systemlauf, schreibt nur wenn fällig, Protokoll „System“) legt je Serie und Lauf
  höchstens EINE Liste an (`ls-<fnv>-<JJJJMMTT>`, idempotent; monatlich/jährlich älteste verpasste zuerst, täglich/Werktage/wöchentlich nur die
  jüngste) und holt Serien-Aufgaben nach, die ein anderer Schreiber erledigt hat (nächster Termin ≤ morgen, keine offene). **Vorlagen** rein in
  `lib/aufgaben/vorlagen.ts` (`vorlageAusProjekt`/`vorlageAusListe` nur Struktur, ohne `bezug`/Kommentare/Dateien/Feldwerte; `ausVorlageAnlegen`
  Deadline = Start + `versatzTage`, Mandanten-Space → Firma vorbelegt), drei Startvorlagen im Code (`vorlagen-start.ts`, `start-…`, nie im Bestand).
  Oberfläche: `WiederholungWahl` (+ `SerienZeichen` ↻), `SerienListeEinstellen` (+ `ListeSerieKnopf`), `VorlagenDialog` (+ `VorlagenKnopf`);
  eingehängt in `AufgabeDetail` (Feld „Wiederholt“ über `wiederholungSetzen`) und `AufgabenRaum`. Test `tests/aufgaben-serie.test.ts`.
- **Vertiefung (28.09. spät, C1 — AUFGABEN_PLAN.md „Vertiefung“):** ~~Projekt → Gruppe → Liste~~ (Gruppen seit 06.10. aufgelöst, siehe
  „Bauplan-Karte“ oben) → Liste → Aufgabe → Unteraufgabe. `Project`: notiz, beschreibung, status
  (aktiv|pausiert|abgeschlossen), start/ende, mitglieder, felder (`EigenesFeld` text|zahl|betrag|datum|auswahl|link|person). `Task`: notiz,
  felder (Werte typgerecht gegen die Projektfelder im Schreibweg — `feldWerteTypisieren`, Betrag in ganzen Cent; Werte gelöschter Felder bleiben
  stehen), **`abhaengigVon` führt** (`dependencies` wird abgeleitet, `lib/aufgaben/abhaengig.ts`; wer sich geändert hat, gewinnt; Kreise → 409
  `kreis`), wiederholung/vorlageId/zoe (Datenfelder für C3/C4), `verlauf` (**nur der Server**: `lib/aufgaben/verlauf.ts`, Kurzwerte Status/Datum/
  Person/Priorität, nie Texte; > 200 → „+N ältere Änderungen“; PATCH-Antwort `zeilen[].verlauf`, der Kontext trägt ihn nach — `VERLAUF_NACHTRAGEN`).
  Bestand `vorlagen[]` (C3; `VorlageAufgabe.notiz`/`felder` werden beim Anlegen übernommen). Neue Texte über der Grenze → 413 (Notiz 50.000 Zeichen), nie kürzen. PUT nur beim leeren Erststart (seit 29.09.; sonst 409 `neuLaden`).
- **Navigation wie im CRM (28.09. spät):** Adressen NUR über `WEG.aufgaben({ s, p, g, l, a, t, b })` / `aufgabenLink` (lib/aufgaben/adresse.ts):
  ohne Angabe Überblick (`Ueberblick.tsx`: Kacheln meine/heute/überfällig/wartet auf Freigabe + Karten je Privat/Firma/Mandant), `b=archiv`,
  `s` Space, `p` Projektseite (`ProjektSeite.tsx`, Reiter `t` aufgaben|notizen|dateien|felder|verlauf), `l` Fokus (`g` nur noch alte Links), `a` Aufgabe,
  `ansicht=board|tabelle|kalender`; `space=` für die Seitenleiste wird mitgeführt. Alt bleibt gültig: `?offen=` (WEG.aufgabe — springt in den Space der Aufgabe),
  `r=`, `space=privat` (Privat-Space), `space=business` (Überblick Business). Leiste/Brotkrumen/Mandanten-Kopf in `Navigation.tsx` (alles `Wahl`).
- **Bausteine:** Baum `BaumAnsicht.tsx` (seit 06.10. Listen mit Farbe, ein Feld je Ebene, Menü „…“, Ziehen; Unteraufgaben inline, blockiert = „wartet“), Notiz
  `Notiz.tsx` (Regeln `lib/aufgaben/notiz.ts`: Überschriften, fett/kursiv, Listen, `- [ ]` abhakbar, Links nur http(s) und /os/ — React-Elemente,
  nie `dangerouslySetInnerHTML`), `EigeneFelder.tsx`, `VerlaufListe.tsx`, Dateien `ProjektDateien.tsx` (C2). Zeit je Aufgabe:
  `GET /api/aufgaben/zeit?ids=` (Fokus-Blöcke mit `aufgabeId`, Haushalt, `lib/aufgaben/zeit.ts`). Überblick-Zahlen `lib/aufgaben/uebersicht.ts`.
- **Paket T1 (29.09., Kevins Entscheidungen — Datenschicht; Oberfläche Paket T2):**
  - **„Nur ich“** (`Task.sichtbarkeit: 'nur-ich'`, fehlt = Haushalt; `angelegtVon` setzt NUR der Server): EIN Filter in `lib/aufgaben/sicht.ts`
    (`sichtFuer`/`darfSehen`/`aufgabenFuerPerson`, Unteraufgaben erben über die Eltern). **Leser nur über `ladeAufgabenSicht(person)`** — `person` ist
    Pflicht, `null` = Systemlauf (sieht KEINE „nur ich“-Aufgabe). Geteilte Ausgaben (Brain-Spiegel `_App`, Such-Index, Delegation, Risiko, Onboarding)
    nehmen die Systemsicht. `ladeAufgabenUngefiltert` nur für Läufe, die je Aufgabe selbst filtern (Manni-Lauf im Namen der Auftraggeberin). Schreiben
    (auch löschen, Unteraufgabe darunter) auf eine fremde „nur ich“-Aufgabe → 404; auf „nur ich“ stellen nur die Anlegerin; „nur ich“ nennt keine andere
    Person (Zuständig/Beteiligte/Wechsel → 400). Meldungen nie über Aufgaben, die die Empfängerin nicht sehen darf.
  - **Eine Verantwortliche + Beteiligte** (`assignee` = eine Person des Haushalts, sonst 400; `beteiligte[]`): „both“ löst `lib/aufgaben/zustaendig.ts`
    `beideAufloesen` auf (Anlegerin → Verlauf „angelegt“ → Schreiberin → letzte Schreiberin → sonst erste Person + Hinweis im Log) — in der Übernahme
    (`uebernehmen(roh, orgs, personen)`, Personen = `haushaltsSpeicher()`, Inhaber zuerst) UND beim Schreiben. „Meine“ = verantwortlich, Filter/Kachel
    „beteiligt“ zusätzlich; Meldung an neu Beteiligte. Übernahme-Version 2 (`UMBAU_VERSION`, Archiv `tasks-vor-umbau-v2-<zeit>` einmal).
  - **„Abgebrochen“** (`cancelled`, Grundstatus + `basis` eigener Status): `istAbgeschlossen`/`istOffen` (struktur.ts) — nicht offen, nicht erledigt
    (Fortschritt/Quote ohne), gibt Wartende NICHT frei (`wartetAuf` wartet weiter), keine Folgeinstanz, keine Glocke.
  - **Server-Felder** (`serverFelder` in speicher.ts): `createdAt` nur beim Anlegen, `updatedAt` nur bei echter Änderung, `completedAt` beim Übergang nach
    „erledigt“ (Server-Zeit), `angelegtVon`, `zoe.status` per PATCH nur unverändert (Änderung nur `aufgabenAendern(…, { zoeStatus: true })` = Manni-Wege).
    Prüfregeln rein in `lib/aufgaben/pruefen.ts` (nur geänderte Werte): Tag gültig (`dueDate`/`startDate`), Start ≤ Deadline, monatlich braucht
    `monatstag`, Personen aus dem Haushalt → 400. Alte Deadlines als Zeitstempel → Berliner Tag (Übernahme, `deadlineAlsTag`).
  - **Server-Schreiber** (Heads, Head of Finance, Steuern, Löschfristen, Belege, CRM-Events, Übergabe, Head-Autonomie) nur über
    `systemAufgabenAendern(stand => ({ neu, teile }), { person?, jetzt })` (`lib/aufgaben/system-schreiben.ts`): Änderungen werden IN der Sperre berechnet,
    Verlauf `durch: 'system'`, Serien, Protokoll, Meldungen; nichts zu tun → nichts geschrieben. Nie wieder `updateJson('tasks', …)` für Status/Anlegen.
    `aufgabenAendern` nimmt dafür auch `(stand) => AufgabenOps`; `teilOp` baut eine Teil-Änderung ohne Stand.
  - **Serien:** `wiederholung.ab: 'erledigt'` (Basis = Tag der Erledigung), `rotation[]` (nächste Instanz → nächste Person), Regel „Werktage“ ohne
    Feiertage NRW (immer), `feiertage: 'NRW'` schiebt andere Regeln auf den nächsten Werktag (`lib/aufgaben/feiertage.ts`, Gauß), `ausnahmen[]`,
    `serieBeendet`. Termin nur über `serienTermin`. Die JÜNGSTE Instanz entscheidet (ohne `wiederholung`/mit `serieBeendet` = beendet); „nur diese
    löschen“ (Papierkorb einer offenen Instanz) → Tag in `ausnahmen` + nächste Instanz sofort (`serieUeberspringen`); wieder geöffnet → die unberührte
    Folgeinstanz geht weg (`folgeinstanzenBeimOeffnen`, Antwort `serien` → Browser lädt nach).
  - **Blockiert (#36):** Kachel „Wartet auf andere“ (`kachelAufgaben(…, 'wartet')`), „überfällig“ ohne Wartende, `SpaceStand.wartet`; Glocke „„X“ wartet
    auf „Y““ statt „überfällig“; Flächen-Widget und Manni-Auftrag nennen, worauf gewartet wird. Zuweisungen je Absender und Schreibvorgang gebündelt (#42).
  - **Kommentare weich** (`entfernt: { am, von }`, nur eigene; Anzeige „Kommentar entfernt“). Sortierung `nachReihe` = (sortOrder, createdAt, id).
    GET `/api/state/tasks` mit ETag/304 (Stand tasks/crm/ordnung/konten + Person + Papierkorb). Tests `tests/aufgaben-t1-{modell,server}.test.ts`.
- **Paket T2 (29.09., Oberfläche + Manni-Freigabe + CRM-Einheit + „Neu anfangen“):**
  - **„Neu anfangen …“** (Aufgaben-Überblick + Ziele & Planung Monat/Quartal/Jahr; Kevin: „alle Ziele und Aufgaben rausnehmen und neu planen“):
    `/api/neustart` (GET Vorschau, `?archiv=1` Läufe; POST `neu-anfangen` mit `laufId: na-…` + `bestaetigung: 'NEU ANFANGEN'`, POST `zurueck` ganz/
    Projekt/Aufgabe/Ziel/Meilenstein) — nur Personen im Haushalt mit eigener Sitzung. Server `lib/aufgaben/neustart-server.ts`: Sicherheitskopie über
    `archivSchreiben` → Lauf-Protokoll `planung-neustart--<haushalt>` → je Bestand EINE Sperre (Bestand außen, Protokoll innen). **Aufgaben/Projekte/
    Gruppen/Listen** bekommen `archiviertAm` + `archivId` (bleiben im Bestand — Dateien, Zeiten, Follow-ups zeigen auf Vorhandenes); `aufgabenSicht`
    blendet sie aus (`ohneArchiv`, lib/aufgaben/neustart.ts). Serien ruhen (`wiederholung` im Lauf gemerkt, zurück = läuft weiter). Bleiben: Papierkorb,
    Vorlagen, eigene Status, offene Fristen-Aufgaben der Module (`steuer-`, `beleg-`, `loeschfrist-kontakte`, `ev-`). **Ziele** (geteilt + `ziele-eigen`
    je Person) samt Fokus-Sätzen und **Meilensteine** wandern ins Lauf-Protokoll (lib/planung/neustart.ts) — zurück nie über vorhandene Kennungen,
    Fokus nur in leere Plätze. Routinen/Blöcke/CRM unberührt; Meldungen zu archivierten Aufgaben gelesen. Ansicht: Aufgaben › Archiv › „Neu angefangen“.
    Wer `tasks` roh liest (Brain, Art. 15/17, Verbindungsprüfung), sieht Archiviertes mit Marke — bei neuen Lesern `imArchiv` beachten.
  - **Oberfläche:** 🔒 „nur ich“ (Detail + Schnell-Anlegen; macht die Anlegerin zuständig, ohne Beteiligte), Zuständig = eine Person + „Beteiligte“
    (`WahlMehrfach`), Filter Alle · Meine · Beteiligt, „Abgebrochen“ grau/durchgestrichen (Board-Spalte bei Bedarf), Serien-Extras in `WiederholungWahl`
    (`extras`), „Diese überspringen“ (`serieUeberspringen` im Browser) getrennt von „Serie beenden“; Löschen einer laufenden Instanz fragt. Kennzeichen
    an EINER Stelle `components/os/aufgaben/Zeichen.tsx` (🔒, Titelstil, „!!/!“, „! 02.10.“ überfällig). **Rückfragen + „Rückgängig“ (10 s)** nur über
    `HandlungProvider`/`useHandlung(dispatch, statusEigen)` (Handlung.tsx; ohne Provider direkte Aktionen): erledigen (offene Unteraufgaben → mit erledigen/
    offen lassen), Status, löschen, verschieben (Unteraufgaben mitverschieben), umziehen (Privat + CRM-Bezug → lösen/behalten). Datumsfelder nur
    `DatumFeld` (speichert beim Verlassen). Schnell-Anlegen: `parseSchnell(text, projekte, heute)` + `schnellVorschau` (Wochentag nur am Ende/mit Präfix,
    Datum mit Kalenderprüfung). Suche überall `suchPasst` (Titel + Beschreibung). Zeilen-Knöpfe tragen `id="oeffnen-<id>"` (Fokus zurück).
  - **Manni-Freigabe:** Vorschlag trägt `eingabe._stand` (Status/Deadline beim Vorschlag) und `_charge` (je Lauf); Freigabe → 409 mit `diff` statt
    Überschreiben (`standAbweichung`), „trotzdem“ nur ausdrücklich; Häkchen je Feld (`FreigabeFelder`, `nurGewaehlt`); Deadline nur echter Tag ≥ heute;
    Sammelfreigabe nur `risikoarm` (nur Notiz/Unteraufgaben), mit Charge `_sammel`; „Charge rückgängig“ `lib/manni/aufgaben-charge.ts` (nur was noch den
    freigegebenen Wert trägt). „_“-Schlüssel nie vom Browser.
  - **Follow-up = Aufgabe:** CRM „Aufgabe anlegen“ legt eine Aufgabe mit `bezug` an; Abgleich beidseitig idempotent (`lib/crm/followup-aufgabe.ts`,
    eingehängt nach jedem Schreiben in speicher.ts bzw. in `/api/crm/followup` erledigen); Follow-up › Fällig zeigt Aufgaben mit CRM-Bezug mit an.
    Nach jedem Schreiben ziehen Dateien umgezogener Aufgaben ihren Bereich mit (`lib/aufgaben/umzug-dateien.ts`).
  - **Export:** `GET /api/aufgaben/export` (Sichtfilter der Person, Papierkorb/Archiv mit Marke, Dateiliste ohne Inhalte), rein `lib/aufgaben/export.ts`
    (`exportBauen`/`exportEinlesen`). Vorlagen: `gruppeIndex`, `versatzArt: 'werktage'` (NRW), `version` → `vorlageVersion`.
    Tests `tests/{neustart,zoe-freigabe-t2,followup-aufgabe,aufgaben-export,aufgaben-vorlagen-t2,aufgaben-umzug-t2}.test.ts`.

## Aufgaben je Firma (24.12., Kevin + Malin: „Aufgabenmanagement pro Firma … sauber nutzbar für uns“)
- **Register-Gesellschaften sind Spaces:** jede weitere eigene Gesellschaft aus dem Gesellschafts-Register (`g-…`) ist ein Firmen-Space im Business
  (`registerSpaces` in struktur.ts, `istSpaceId` kennt `g-…`). Aktiv vorn, ruhend/aufgelöst/Papierkorb (mit Aufgaben) bzw. nicht mehr im Register →
  „Archiv“ (Aufgaben bleiben lesbar). `alleSpaces(crm, tasks, register?)` — ohne Register unverändert. Der Server (`spacesFuer` → `registerFuerSpaces`)
  liest NUR Kennung/Name/Status/Papierkorb aus `gesellschaften--<haushalt>` und nur für Personen mit Register-Sicht (`einheitenSichtFuer(...).register`);
  der ETag der Aufgaben-Route trägt den Register-Stand (`spacesStandNamen`). Namen nie im Code. **Rückweg:** ein alter Stand kennt `g-…` nicht und legt
  solche Aufgaben beim nächsten Lesen in einen festen Space (Übernahme `spaceFuerAltAufgabe`) — Inhalte bleiben, nur der Ort wandert.
- **Lage je Firma** rein in `lib/aufgaben/firmen-lage.ts` (`firmenLage`: offen · überfällig (ohne Wartende) · heute · nächste 7 Tage · kritisch · wartet ·
  ohne Datum · je Person im Haushalt · ohne Zuständige). Oberfläche `FirmenLage.tsx` oben im Space (Lage ≤ 5 Kacheln + „Wer hat was“) — jede Kachel/Person
  setzt den Filter. Überblick-Karten je Firma zeigen zusätzlich „in 7 Tagen“ und „Wer hat was“.
- **Filter je Person:** `AufgabenFilter.person` (Speichername; `''` = ohne Zuständige aus `personen`) in `passtFilter` — nur im Browser-Zustand, nicht gemerkt.
- **Masken:** Detail = Status · Zuständig · Fällig (mit Schnellwahl `datumSchnellwahl`: Heute · Morgen · Freitag · Nächste Woche · In 2 Wochen) · Priorität
  (+ Eisenhower-Zeichen, kritisch pulsiert) · Firma & Ort; Start/Wiederholung/Sichtbarkeit/Erholung/Ebene unter „Weitere Angaben“ (gesetzte Werte stehen oben).
  Schnell-Anlegen: erst **Firma**, dann Projekt › Liste (nur die der Firma), Fällig per Tipp (gilt nur ohne Datum im Text). Test `tests/aufgaben-je-firma.test.ts`.
