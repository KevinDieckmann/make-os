# Bereichsregeln `lib/werkzeuge`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Werkzeug-Muster — jeder große Bereich ein eigenes Werkzeug (22.10., Branch `werkzeuge`, nur lokal)
Kevin 22.10.: „Wenn ich Prozesse aufmache, kommt im Grunde ein neues Tool — wie bei Miro. Genauso bei Markttraktion wie bei HubSpot … dann bekommt jeder Bereich
mehr Power“ — „Innerhalb der Maske auf jeden Fall einen Pfeil oben rechts, der diesen Bereich einfach als Ganzes macht.“ Prozesse ist das erste Werkzeug (Miro-Art),
Markttraktion das zweite (HubSpot-Art, Gruppen-Überschriften im Menü); seit 22.10. abends auch Produkte & Mandate, Unternehmen, Finanzen und Planung (Gruppe A)
sowie Kalender, Inbox, Aufgaben, Gesundheit, Familie und Manni (Gruppe B) — zwölf Werkzeuge in `WERKZEUGE`.
- **EINE Konfiguration je Werkzeug als Daten** in `lib/make-one/werkzeuge.ts` (`WERKZEUGE`, rein, client-sicher): Kennung, Name, Symbol, Spaces, `pfade` (Muster wie
  `passtZu` — eine Adresse gehört höchstens EINEM Werkzeug), `leistenPunkt` (der Punkt der Space-Leiste, der es öffnet — das Werkzeug ersetzt keinen Punkt),
  Unterpunkte (Ziel NUR über `WEG`/vorhandene Adressen — alte Links gelten weiter — oder eine Aktion der Seite über das Ereignis `make-werkzeug`; `aktiv`,
  `sichtbar`; `gruppe` = nur Überschrift), `fuss`. **Höchstens zwei Ebenen** (Unterpunkt + `unter`); tiefer gehört es in die Seite (Reiter). Neues Werkzeug = ein
  Eintrag dort + die Seite hört seine Aktionen (nur wenn es welche hat) + `SEITE_DES_WERKZEUGS` im Wächter — nie die Leiste anfassen.
- **Leiste klappt um** (`components/os/Leiste.tsx` + `components/os/werkzeug/menue.tsx` `WerkzeugMenue`): auf einer Werkzeug-Adresse oben „← MAKE OS“, Name mit
  Symbol, Unterpunkte; unten bleiben Einstellungen, Melden, Konto. „← MAKE OS“ zeigt wieder die Punkte des Space OHNE Seitenwechsel (ein ungespeicherter Entwurf geht
  nie verloren; Heute ist von dort ein Klick) — bis zum nächsten Pfadwechsel; der Punkt des Werkzeugs klappt zurück. Eingeklappt nur Symbole. **Handy:** die Leiste
  unten bleibt, das Blatt „Menü“ zeigt das Werkzeug oben (Variante `blatt`).
- **Werkzeugmodus = das Vollbild der Flächen** (`?voll=1`, EIN Parameter — `vollAdresse` liegt in werkzeuge.ts, `ui/flaeche/vollbild.ts` reicht weiter): der Rahmen
  `components/os/werkzeug/rahmen.tsx` (`WerkzeugRahmen`, Portal, aria-modal): links die schmale Symbol-Leiste (`schiene`, Links bleiben im Modus), oben schwebend
  „← MAKE OS · <Werkzeug> · <Titel>“ + Aktionen + „Vollbild verlassen“, Esc verlässt (`esc={false}`, wenn die Seite Esc selbst führt). Orte für schwebende Leisten
  (`WerkzeugSlot`: `titel` · `aktionen` · `links` · `unten-links` · `unten-rechts`; außerhalb zeichnen sie nichts — die Seite legt ihre Leisten dann selbst hin),
  `WerkzeugFeld` (Seitenfeld rechts, klappt ein, öffnet sich bei neuer Auswahl), `GanzerBildschirmKnopf` (der Pfeil ⤢ oben rechts IN jeder Fläche, außerhalb des
  Modus), `ZoomLeiste` + `useMassstab` (`components/os/werkzeug/zoom.tsx`; Maßstab per `onMassstab` direkt aus der Kamera, kein Zustand je Bild). Keine
  Transformation/kein Weichzeichner an den schwebenden Leisten (Fenster mit `position: fixed` blieben darin gefangen). `flaechig` = die Fläche füllt den Bildschirm,
  sonst Seite mit Rand unter der Kopfzeile. Präsentieren bleibt eigener Modus. Die Schale (Layout, Kopf) bleibt — der Rahmen legt sich nur darüber.
- **Prozesse** (erstes Werkzeug): Unterpunkte Landkarte · Liste · Werkstatt (mit offenem eigenen Prozess: Bauen · Läufe · Tests) · Vorlagen; Fuß Präsentieren.
  Im Modus: Werkzeugleiste links (Werkstatt: Rückgängig, Ordnen, Zettel, Phase, Raster …; Landkarte: Auswahl, Anpassen, Kürzel), Zoom unten rechts, Head fragen
  unten links, Probelauf/Veröffentlichen bzw. Prozess/Vorlage/Präsentieren oben rechts, Zustand + Version hinter dem Titel, Steckbrief/Maske als `WerkzeugFeld`.
- **„Automationen & Head“ je Werkzeug** (Kevin 22.10.: „Jeder Bereich hat einen eigenen Automation & Head of Bereich … also eigentlich die Prozesse“): Feld
  `automation { bereiche, head, weitereHeads?, href, aktiv, gruppe? }` → Standard-Unterpunkt (`automationPunkt`, Name `AUTOMATION_LABEL`). Ort = **Parameter an der vorhandenen
  Seite des Werkzeugs** (z. B. ein Reiter `s=automationen`), keine eigene Seite (keine dritte Ebene, die Schnellsuche findet die Seite schon, der Rahmen bleibt).
  Die Seite rendert dort `components/os/werkzeug/BereichAutomationen.tsx` (`<BereichAutomationen werkzeug={…} />`): DIESELBEN Daten wie Prozesse (Landkarte in
  der angepassten Fassung + Läufe, Filter rein in `lib/prozesse/bereich-automationen.ts`), Zustand wie in der Werkstatt, „+ Prozess“ (Bereich vorbelegt), „Aus
  Vorlage“ (Galerie mit `bereiche`), System-Prozesse mit Stellschrauben, Head-Karte (GET /api/agenten, Freigaben, Gespräch, Einstellungen, „Head fragen“ mit
  `bereichVorgabe`). Bereiche nur feste Kennungen (`BEREICH_IDS`) — eigene `lb-…` gehören der Instanz. Prozesse selbst trägt keinen Punkt (dort ist es die ganze Landkarte).
  Mehrere Heads: `weitereHeads` (alle über `automationHeads(a)`, der Head des Werkzeugs zuerst) → je Head eine Karte nebeneinander (EIN Abruf
  /api/agenten), „Head fragen“ nur an der ersten (der Vorschlag gilt dem Bereich). Ohne `weitereHeads` bleibt es eine Karte wie bisher.
- **Markttraktion** (zweites Werkzeug, 22.10. abends): `MARKTTRAKTION_WERKZEUG`, `pfade` `/os/markttraktion` + `/os/netzwerken` (Netzwerken ist eine eigene Seite,
  gehört aber zum Werkzeug und leuchtet dort), Leistenpunkt „Markttraktion“. Punkte NUR aus `HUB_MENUE` (lib/crm/adresse.ts: Reihenfolge, Namen, Ziele, Gruppen
  CRM · Vertrieb · Marketing · Steuerung, Fuß Stammdaten), Symbole aus `lib/crm/hub-symbole.ts`; welcher Punkt leuchtet NUR über `hubOrtFuer` (alte Adressen über
  `aufloesen`). Keine `unter` (die dritte Ebene bleibt als Reiter in der Seite), keine Aktionen (jeder Punkt eine Adresse), noch kein Werkzeugmodus/Rahmen.
  „Automationen & Head“ = `?s=automationen` → `<BereichAutomationen werkzeug={MARKTTRAKTION_WERKZEUG} />` mit den Prozess-Bereichen Marketing · Sales · Übergabe und
  den Heads Sales (Head des Werkzeugs) + Marketing + Event (aus `HUB_MENUE.automation`). Das frühere Übergangs-Menü in der Seite (`HubMenue`, `.mt-hub*`) und der
  Platzhalter `AutomationenPlatz` sind entfernt.
- **Gruppe A (22.10. abends, Branch `werkzeuge-a`; „Ja, alle Empfehlungen“) — Muster dazu:** `WerkzeugKontext.space`/`nurBusiness` (Leiste gibt die Wahl), Punkte je Space über `sichtbar`; `automation` als Liste je Space (`automationVon`, in Privat nur mit Head, nie Prozesse), `prozesse` = einzelne Prozesse neben ganzen Bereichen (`automationenFuer(…, prozesse)`), Heads NUR `headsDerSeiten` aus `SEITEN_REGELN` (Wächter: alle Werkzeuge, auch Markttraktion = HUB-Heads); `wechselt` (Punkt verlässt das Werkzeug, ↗), `nurVolleMitglieder` (`werkzeugFuerKonto`), Strich vor einem Punkt ohne Gruppe; `BereichAutomationen` mit `space` + `weitereProzesse`, Privat ohne Landkarte. `/os/netzwerken` gehört zu Business (Leistenpunkt Markttraktion, Zeit `business:markttraktion`).
- **Produkte & Mandate:** `PRODUKTE_WERKZEUG` — Kunden: Mandate · Angebot: Produkte · Fulfillment: Übersicht/Onboarding/Bausteine/Analysen/Kreislauf (Namen aus `FULFILLMENT_BEREICHE`, Fall `?m=`/Editor `?e=` = Übersicht) · „Automationen & Head“ `/os/mandate?s=automationen` (`mandateOrt`; Übergabe · Fulfillment · Ausbau + `Leistung.prozessId` der Produkte; Kundenerfolg + Sales); Segment-Zeile und Fulfillment-Unterreiter sind weg, Fall-Reiter bleiben.
- **Unternehmen:** `UNTERNEHMEN_WERKZEUG` (nur volle Mitglieder) — Lage · Akte aus `lib/gesellschaften/schild/adresse.ts` (`unternehmenOrt`/`unternehmenSicht`, „Marken & Versicherungen“ = `schutz`, `w` wandert in `MIT_WAHL` mit), „Automationen & Head“ `?s=automationen` (sp-betroffenenrechte, Head of Recht), Fuß Archiv · Papierkorb (`WEG.schild('gesellschaften', undefined, f)`); „Was ist passiert?“ bleibt Knopf im Kopf; die zwei Reiterzeilen sind weg.
- **Finanzen:** `FINANZEN_WERKZEUG` (Privat + Business) — Punkte NUR aus `FINANZ_MENUE`/`FINANZ_FUSS` (lib/finanzen/navigation.ts; leuchten über `finanzOrt` → `finanzMenueId`, Konto-Regel `finanzMenueErlaubt` für Menü UND Seite); „Automationen & Head“ = `s=chef` (Business sp-monatsabschluss + sp-rechnung, Privat nur „Finanzen privat“), Head of Finance bleibt Knopf; Reiterleiste und Cockpit/Controlling-Pillen sind weg, Ebene 2 = Konten-Pillen + Blätter.
- **Planung:** `PLANUNG_WERKZEUG` (Privat + Business) — Horizonte Jahr & Ziele · Quartal · Monat · Tag, Rhythmus & Zeit Routinen · Kapazität (Ziel/Meilenstein leuchten unter Jahr), `?space=` in jedem Ziel, „Automationen & Head“ `/os/planung/jahr?s=automationen` (Seite `PlanungAutomationen`; Business sp-meilensteine + CEO-Office/Operations, Privat Assistenz), Fuß „Woche planen ↗“ (Kalender); die `PlanerLeiste` trägt nur noch die Tage.
- Wächter `tests/werkzeuge.test.ts` (jede Adresse eines Unterpunkts existiert und bleibt im Werkzeug, Zuordnung eindeutig, Leistenpunkt öffnet, ≤ 2 Ebenen, Gruppen
  beieinander, Aktionen gehört, Menü nur auf Werkzeug-Adressen, Rückweg, Rahmen/Orte, keine Literale, Automationen & Head mit mehreren Heads, Markttraktion: Punkte =
  `HUB_MENUE`, genau ein leuchtender Punkt je Adresse inkl. Netzwerken, Leiste und Blatt) plus die Wächter der Aufräum-Etappe und `tests/markttraktion-hub.test.ts`.
- **Gruppe B (22.10. abends, Branch `werkzeuge-b`)** — nutzt das Muster der Gruppe A (Space im Kontext, `automationVon`, `headsDerSeiten`, `werkzeugFuerKonto`,
  `mitSpace`) und bringt zwei Bausteine dazu: **`liste`** = Punkte aus Daten der Seite (`ListenEintrag`, `WerkzeugKontext.listen`, `components/os/werkzeug/listen.ts`: nur
  Kennung/Name/Bereich/Archiv/Zahl, nie Inhalte, nichts gemerkt; die Zahl steht im Menü hinter dem Namen) und **`spalte`** = eigene linke Spalte breit IN der Leiste
  unter dem Menü (`components/os/werkzeug/spalte.tsx`, Portal; schmal/eingeklappt wie bisher auf der Seite).
- **Kalender** (`KALENDER_WERKZEUG`, Privat + Business): Kalender · Planen · Aufgaben (`?modus=`) · nur Business „Automationen & Head“ (`?s=automationen`: Prozess
  Terminbuchung + Buchungsseiten, kein Head) · Fuß Einstellungen (`?einstellungen=1`); die Spalte (Mini-Monat, Kalender, Bausteine) steht in der Leiste; die Seite folgt der Adresse.
- **Inbox** (`INBOX_WERKZEUG`, Privat + Business): Inbox · Bereiche (Liste `inbox-bereiche` aus der nach Space gefilterten Antwort, mit ungelesen) · nur Business Automationen
  (`?s=automationen`: Anfrage-Eingang) · Fuß Postfächer (`?postfaecher=1`, jetzt aus der Adresse); die Bereichs-Reiter der Seite sind weg, Fächer und Postfach-Pillen bleiben.
- **Aufgaben** (`AUFGABEN_WERKZEUG`, Privat + Business): Überblick · Spaces (Liste `aufgaben-spaces`, Regel `aufgabenSpaceImMenue`: Bereich der Wahl, nie archivierte
  Mandanten) · Zeitstrahl · Automationen (`b=automationen`: Business Operations + Head-Takt/Morgenlauf, Privat Assistenz) · Fuß Archiv & Papierkorb; `AufgabenLeiste` ist weg.
- **Gesundheit** (`GESUNDHEIT_WERKZEUG`, nur Privat, nur volle Mitglieder): Heute · Tagesstart & Tagesende · Journal | Sport · Erholung · Körper · Ernährung | Index ·
  Verlauf · Automationen (`?s=automationen`); `/os/sport?s=erholung` leuchtet unter Erholung; „Körper“ nie mit `?fuer=` (der Personen-Schalter schreibt `?fuer=`).
- **Familie** (`FAMILIE_WERKZEUG`, nur Privat): Wir zwei · Familie · Rahmen (`?b=`, jetzt aus der Adresse) · Kontakte (`/os/menschen` — kein eigener Leistenpunkt mehr,
  `passt` unter Familie, Zeit weiter `privat:kontakte` über `FEST` in lib/zeitmessung/bereich.ts) · Automationen (`?b=automationen`, Head Familie).
- **Manni** (`ZOE_WERKZEUG`, Privat + Business): Freigaben · Agenten · Agenten-Werkzeuge (Research · Content · Meeting · Board · Prospecting) · Loops · Brain · Fuß Empfang
  (`/zoe`); ersetzt die Reiterzeile `ZoeReiter` (gelöscht), `ZOE_BEREICH` bleibt als Liste für die Wächter. Kein „Automationen & Head“.
