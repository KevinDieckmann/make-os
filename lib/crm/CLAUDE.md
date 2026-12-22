# Bereichsregeln `lib/crm`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Markttraktion — Deal- und Follow-up-Ebene (27.09., nur lokal)
- **Marke Make.One (27.09.):** unter den Events läuft unsere Veranstaltungsmarke. `lib/crm/marke.ts` ist die eine Stelle (`MARKE_EVENTS`,
  `markeVon` = gesetzt oder Make.One, `eventName` = „Make.One · Titel“); `Event.marke` optional, Vorgabe beim Anlegen, alte Events gelten
  abgeleitet — nie zurückschreiben. Wo ein Event nach außen genannt wird (ICS, Nachfass-/Follow-up-Text), `markeVon`/`eventName` nehmen, nie den Text streuen.
- **Hub statt Reiter (22.10., Kevin: Markttraktion wird ein eigenes Werkzeug wie HubSpot; vorher 08.10.–21.10. sechs Reiter + Schnellknöpfe + Zahnrad):**
  EINE Stelle `HUB_MENUE` in `lib/crm/adresse.ts` (reine Daten: Gruppen, je Punkt Kennung, Name, lucide-Symbol als Name, Ziel über die Link-Funktionen der Datei,
  `bereiche`; dazu `automation` = Standard-Punkt „Automationen & Head“ und `fuss`): **Überblick · CRM** (Kontakte `kontakte`, Firmen `firmen`) **· Vertrieb** (Leads &
  Qualifizierung `qualifizierung` a=leads|scoring|scoring-sales, Runde ohne a — Leads NUR hier · Deals a=board|liste|akte · Angebote `angebot` · Follow-up & Power Hour
  a=faellig|woche|powerhour|kadenz — Power Hour NUR hier) **· Marketing** (Marketing a=uebersicht|anfragen|segmente|kampagnen|redaktion|newsletter|positionierung —
  Kampagnen NUR hier · Events = `besuche` + `event` in EINER Reiterzeile Kalender · Wirkung · Im Kundenauftrag · Make.One, `EVENTS_REITER` · Netzwerken = eigene Seite
  `/os/netzwerken`, leuchtet dort) **· Steuerung** (Planung a=kreislauf|ziele|kanaele|challenges · Auswertung `auswertung` · Automationen & Head `automationen`), Fuß
  Formulare (25.10., Abschnitt „Markttraktion › Formulare“) · Stammdaten (auch Einstellungen › Daten & Datenschutz › „Kartei-Pflege“). Höchstens zwölf Punkte in den Gruppen, jeder Bereich genau EINEM Punkt, dem Fuß oder
  „Automationen & Head“ (Wächter `tests/aufraeumen-etappe3.test.ts`, `tests/markttraktion-hub.test.ts`). Welcher Punkt leuchtet NUR über `punktVon(aufloesen(s, a))`
  bzw. `hubOrtFuer(pfad, suche)` (auch Netzwerken); `deals&a=auswertung` (WEG.kunden, Kennzahlen, Widgets) zeigt die Auswertung und leuchtet dort. Hub-Punkte sind
  KEINE Einträge der Space-Leiste (Zeitmessung bleibt `business:markttraktion`); Produkte & Mandate bleibt ein eigenes Werkzeug, Kontakte stehen nur im Hub.
  Die dritte Ebene bleibt als Reiter IN der Seite. Das Menü IST die linke Leiste: Markttraktion ist ein Werkzeug (`MARKTTRAKTION_WERKZEUG` in
  lib/make-one/werkzeuge.ts, Abschnitt „Werkzeug-Muster“; Symbole `HUB_SYMBOLE` in lib/crm/hub-symbole.ts) — die Seite rendert nur den Inhalt, am Handy steht
  das Menü oben im Blatt „Menü“. Nie wieder ein Menü in der Seite; neue Punkte nur in `HUB_MENUE`.
  Den Reiter „Sales“, Firmen › Leads, Deals › Kunden und die alte Qualifizierungs-Runde der Kartei (`runde-chancen`) gibt es nicht mehr — `aufloesen()` übersetzt JEDE
  alte Kombination, die Seite schreibt alte Adressen still auf den neuen Ort um. Alte Links NIE umschreiben, sondern dort ergänzen; neue Ansicht = genau EIN Ort in
  `HUB_MENUE`/den `…_ANSICHTEN`. `WEG.deal(id)` öffnet die Deal-Akte.
- **Auswertung (22.10., Kevin: „an die Markttraktion-Kennzahlen anlegen, dann haben wir auch einen geilen Flow“):** `components/os/crm/Auswertung.tsx` (`?s=auswertung`,
  `WEG.auswertung()`): oben „Der Weg zum Kunden“ — Kontakte → Leads → MQL · SQL → Deals → Angebote → Gewonnen als `ReiseBild` mit Lichtfaden; Zahlen NUR aus
  `lib/crm/auswertung-flow.ts` `auswertungFlow` (rein, nennt je Zahl ihre eine Rechenstelle: `bestand.kontakte`, `passtLeadFilter` aktiv/sql, `mqlErreicht`, Trichter
  deals/gewonnen, offene Angebote `istOffen` nur Business; ohne Daten grau „—“, eine Null in Worten); Klick → Liste dahinter (`flowZiel`/`flowLink`, Leads mit der gezählten
  Pille, Gewonnen → Deals `zu=1` = „Gewonnen · Verloren · Geparkt“ aufgeklappt). Darunter Traktions-Index mit Wochen-Scoreboard (`TraktionsIndex`/`useTraktion` aus
  Ueberblick.tsx — steht nur noch hier, nicht mehr im Überblick), Kanal-Leistung, Kunden kurz, Pipeline-Auswertung (`DealAuswertung`). Neue Markttraktion-Kennzahl mit Weg
  → hier einhängen, nie eine zweite Zählung.
- **Angebote (28.09. abends, seit 22.10. Hub-Punkt):** `?s=angebot&k=<angebot>&kontakt=&firma=&deal=` — Links nur über `angebotLink`/`WEG.angebot`, lesen über
  `angebotAusAdresse` (ungültige Kennungen fallen weg); gerendert wird `AngebotStart` (components/os/crm/angebot). „+ Angebot“ steht im Seitenkopf, solange eine Kontakt-,
  Firmen- oder Deal-Akte offen ist (nie in den Runden), und nimmt sie über `angebotVonHier(bereich, ansicht, kParam)` mit. Der Kopf-Knopf heißt „+ Aktivität hinzufügen“
  (vorher „+ Gespräch festhalten“); der Puls der Schnellknöpfe ist weg.
- **Firma per Kennung:** `Chance.firmaId`, `Mandat.firmaId` (`lib/crm/firmen-bezug.ts`: `firmaVonDeal`, `dealZuFirma`, `firmenName`,
  `firmaIdsErgaenzen` beim Laden in `ladeCrm`). Neue Stellen vergleichen nie mehr `c.firma === f.name`.
- **Mandanten überall über `MandantLink` (28.09.):** wo außerhalb des CRM ein Mandant/eine CRM-Firma/ein Mandat als Text steht, rendert `components/os/crm/MandantLink.tsx` (`{ mandatId?, firmaId?, name?, klein?, privat?, mandatDa?, firmaDa?, nachName? }`) den Link — Ziel NUR über `mandantZiel` (lib/crm/adresse.ts: Mandat vor Firma, gelöscht → Text „(gelöscht)“, `privat` → nichts, ohne CRM-Zugang → Text). Existenz/Namen aus der Mandat-Kurzform (`components/os/zeit/useMandate.ts`, ein Abruf je Minute); Text-Kunde ohne Kennung nur per eindeutigem Namen (`mandantAusName`), Liquiplan-Posten über `mandatAusPlanposten` (lib/crm/mandant-link.ts). Genutzt: Zeit je Mandat, Mandat-Chip („›“, beim Anlegen `ohneLink`), Ziele/Meilensteine, Finanzplanung-Rechnungen, Liquidität-Posten, Mandatsakte → Firmenakte; Kalender-Mandatsfristen und Schnellsuche verlinken `WEG.mandat`/`WEG.firma`. Tests `tests/mandant-link.test.ts`.
- **Deals anlegen nur über `lib/crm/deal-anlegen.ts`** (`dealAnlegen`, Route `POST /api/crm/deal`, Dialog `components/os/crm/DealAnlegen.tsx`):
  nächster Schritt Pflicht, 409 bei zweitem offenen Deal (mit `trotzdem`), Lead wird SQL. Kein `api.setze('chancen', …)` für neue Deals mehr.
- **Stufenwechsel** prüft der Server (`lib/crm/speicher.ts` `dealRegeln` in `wendeCrmAn`; `wechsleStufe` aus pipeline.ts): der Browser schickt nur
  `stufe` (+ `grund`/`wiedervorlage`/`naechsterSchritt`), nie `historie`. Abgelehntes kommt als `fehler[]` in der Antwort von `PATCH /api/crm/bestand`.
- **CRM-Bestand mit Stand (28.09., K4):** `GET /api/crm/bestand` liefert jeden Eintrag aller `CRM_LISTEN` mit `stand` (Fingerabdruck, `lib/crm/crm-stand.ts` `crmMitStand` — vor dem IBAN-Maskieren gerechnet). `PATCH` prüft `op.stand` (nur am Op, nie im Eintrag) in der Sperre: veraltet → 409 `konflikte[]` mit aktuellem Eintrag, ganze Änderung abgelehnt. Ohne Stand nur `teil`/`delete`; `upsert` über einen bestehenden Eintrag ohne Stand → 409 (Ausnahme Firmen: Upsert füllt nur Lücken). Browser: `api.setze/teil/weg` (daten.ts) schicken den Stand aus der letzten Server-Antwort (`crmStaende`), nacheinander in einer Kette; bei 409 Hinweis + `laden(true)`. Neue Server-Schreiber: `aendereCrm` direkt (kein Stand nötig) oder `teil` ohne Stand — nie ganze Einträge aus einem alten Stand.
- **Löschsperre (28.09., K4):** Firma mit Personen/Deals/Mandaten/Rechnungen, Mandat mit Rechnungen → 409 `sperren[]` mit Anzahlen (`loeschSperren`; Rechnungen über `mandatId`, alte über `rechnungPasst`). Deal-Historie nie kürzen, Grenze `HISTORIE_MAX` (5.000) → 413.
- **Deal-Verschiebungen (28.09., K4):** `erwartetUrsprung`/`erwartetVerschoben` setzt nur `dealRegeln` (`erwartetVerschiebung` in pipeline.ts: nur nach hinten zählt); ab `VERSCHOBEN_GELB` (2) Ampel gelb. `prognose().gewichtetOhneHaengende` (ohne rote Deals) geht an den Head of Finance. Gemessene Quote je Stufe: `gemesseneQuoten` (deal-auswertung.ts, ab `MINDESTMENGE`), in Stammdaten mit „übernehmen“.
- **Follow-up-Ebene:** Typ `FollowUp` (typen.ts), Bestand `crm.followups`; reine Logik `lib/crm/followup.ts` (`faellige` = echte + virtuelle aus
  Kontakt.naechsterSchritt/wiedervorlage, Chance.naechsterSchritt, Teilnahme.followUpAm, Mandat.naechstesReview, Kadenz je Kreis; Kennungen `v:<quelle>:<id>`),
  Route `/api/crm/followup` (anlegen/erledigen/verschieben/absagen; Erledigen schreibt eine Aktivität mit denselben Regeln wie /api/crm/aktivitaet),
  Ansicht `components/os/crm/FollowUp.tsx`. Neue Nachfass-Logik kommt hierher, nicht in ein neuntes Feld.
- **Auswertung:** `lib/crm/deal-auswertung.ts` (Verweildauer, Umwandlung, Win/Loss, Zyklus, Prognose nach Monat, hängt nach Wert; `MINDESTMENGE` 5).
- Wertelisten (`CrmBestand.wertelisten`: Verlustgründe, Kadenz je Kreis, Ergebnisse, Ziele) pflegt Stammdaten; Verbraucher lesen sie mit Rückfall auf die Konstanten.
- **Auswahl in Formularen = `Wahl`-Chip** (`components/os/crm/Wahl.tsx`: `Wahl`/`WahlMehrfach`, Menü am Chip, Vorschlag aus `lib/crm/vorschlaege.ts`, reine Hilfen `lib/crm/wahl.ts`); Pillenreihen nur für Filter, Reiter, Navigation und echte Zweier-Umschalter. Vorschläge nie still speichern. Gesellschaften über `GESELLSCHAFT_WAHL` (Namen aus `lib/einheiten.ts`).
- **`Wahl` kann neu anlegen (27.09. spät):** `onNeu(text) → Promise<Wert | null>` (+ `neuMin`/`neuMax`, `leerenLabel`, `fuss`) — Menü immer mit Suchfeld, unten „+ neu …“ bzw. „„<Suchtext>“ anlegen“, Enter legt an und wählt, Fehler im Menü (reine Hilfen `anlegenZeile`/`neuPruefen` in `lib/crm/wahl.ts`). Typ/Kategorie der Akte = `WertelistenEinzelWahl`, Branchen = `WertelistenWahl` (mehrfach), beide über `useWertelisteAnlegen`. `EinheitWahl` (Aufgaben/Routinen) baut auf `Wahl` — kein zweites Auswahl-Bauteil bauen. Deal-Akte: „Vorschläge übernehmen (n)“ über `offeneRollenVorschlaege`/`vorschlaegeAnwenden`/`vorschlaegeZuruecknehmen` (ein `teil`-Patch mit ganzem `personenRollen`).
- **Masterlisten-Import „Online gewinnt“ (27.09.):** `lib/make-one/crm.ts` — `Kontakt.vonHand` (Stammdaten-Felder, die von Hand gesetzt wurden;
  `vonHandMarkieren` läuft in `PATCH /api/state/kontakte` über die Haken `vereinen`/`neu` von `listePatchen`), `zusammenfuehren` füllt Lücken, liefert
  `konflikte` statt zu überschreiben (`istVonHand`; Bestand ohne Liste: nach dem Import geändert ⇒ Konflikt), `schluessel` tolerant (`normName`/`normFirma`),
  `besitzerAusOwner`, `moeglicheDubletten`. Route `POST /api/crm/import` mit `vorschau:true` (schreibt nichts), ohne → schreibt und legt Konflikte in
  `crm-import-konflikte` ab (`lib/crm/import-konflikte.ts`), `aktion:'konflikt'` entscheidet einzeln, GET liefert den Stand. Segment `seg-vernetzen` entsteht
  beim ersten Import. Neue Schreibwege für Stammdaten-Felder müssen `vonHandMarkieren` rufen — sonst überschreibt der nächste Import die Handarbeit.

## Markttraktion › Formulare — „Angebot anfordern“ (25.10., Branch `angebotsformular`, nur lokal; UPDATES.md 25.10.)
Kevin 25.10.: „Wir brauchen ein Formular, wo die Vertriebler Kunden eintragen können, die ein Angebot brauchen … wenn der Kunde nicht in der Datenbank
ist, muss er angelegt werden … muss automatisiert das Angebot abgeschickt werden … am besten unter Formulare unter Markttraktion.“
- **Ort:** Hub-Punkt „Formulare“ im FUSS (`HUB_MENUE.fuss`, vor Stammdaten — die Gruppen tragen schon zwölf Punkte), Bereich `formulare`, `WEG.formulare(anker?)`.
  Eine Seite mit Karten `components/os/crm/formulare/Formulare.tsx`: „Angebot anfordern“ (Kundensuche über `Wahl` mit `onNeu`), „Eingänge“ (Inhaber alle, sonst
  nur die eigenen; „Senden“/„Ablehnen“ für Inhaber), „Externe Links“ und „Einstellungen“ (nur Inhaber). Später gehören die Website-Formulare hierher.
- **EIN Kern** `angebotAnfordern(eingabe, quelle)` (lib/crm/formulare-server.ts), Quellen `intern` (Sitzung) · `link` (externer Vertriebler) — eine dritte
  (Brevo) = neue Art in `AnfrageQuelleKontext` mit eigener Herkunftsprüfung, sonst nichts. Regeln rein in lib/crm/formulare.ts (Eingabe, Positionen aus der
  Produktwahl über `angebotPositionenAusProdukt`, Mengen in den Grenzen, `leitplanken`, `angebotMail` mit Datenschutzhinweis Art. 13, Katalog-Form).
  EIN Vorgang über das Absichtsprotokoll (Art `angebot-anfrage`, Schritte eingang · kunde · deal · angebot · entscheiden · stellen · senden · abschluss),
  feste Kennungen aus der Anfrage-Kennung (`af-`/`c-`/`ch-af-`/`ang-af-<uuid>`), `einmalig` an beiden Routen. Kunde NUR über `personAnlegen` (Weg `vertrieb`,
  Herkunft `vertrag`, Quelle „Vertrieb (Formular)“ bzw. „Vertrieb (Link: <Name>)“) und `firmaSichern`; Art. 18 → abgelehnt VOR jeder Wirkung; Werbesperre → nur
  verknüpfen, Freigabe; Deal NUR `dealAnlegen`; Angebot NUR `angebotSpeichern`/`angebotStellen`. Kein Versand → Entwurf + Stapel-Art `angebot-anfrage`
  (Freigabe nur Inhaber aus der Sitzung, stellt und verschickt; Ablehnen lässt den Entwurf im Angebots-Tool). Glocke Art `angebot` an alle Inhaber, Telegram neutral.
- **Versand** NUR `angebotVerschickenImAuftrag(eingangId, { ausgeloest })` (lib/crm/angebot-versand.ts): nimmt nur die Kennung des Eingangs — Text aus der
  Vorlage, Empfänger = die Adresse der Anfrage (am Eingang nur Fingerabdruck, abgeglichen mit `alleAdressen` des Kontakts), Anhang = das PDF dieses Angebots,
  Postfach = das vom Inhaber gewählte Business-Postfach (`absenderPruefen`), gesendet über `inboxSenden` (UWG/Art. 18 dort). Höchstens einmal je Eingang
  (`versandBegonnen` → ein Abbruch beim Senden geht zur Freigabe, nie ein zweites Mal von selbst). Wächter: nur formulare-server.ts ruft sie.
- **Bestand** `angebot-formular--<haushalt>` (IN_BUSINESS; Einstellungen, Links mit Token-Fingerabdruck, Eingänge nur mit Kennungen, Frist 24 Monate rollend);
  lesen/schreiben NUR lib/crm/formulare-speicher.ts. Art. 15/17 `formularEingaengeOhne` (person-weitere.ts), Konto `formularEintraegeVon`/`formularOhnePerson`
  (konto-daten.ts), VVT `vv-angebot-formular`.
- **Externer Link** `/angebot/<vorsatz>-<24 hex>` + `POST /api/angebot/<slug>` (Middleware `ANGEBOT_OFFEN`, Register `offen`, Köpfe wie `buchung` in
  next.config.mjs und Caddy `@angebot`): gleiche 404 für unbekannt/widerrufen/abgelaufen, Drossel je Netz und je Link, Honigtopf, Stempel (`angebotStempel`),
  16 KB → 413, nur die freigegebenen Produkte, die Antwort nie mit Bestandsdaten (auch nicht „schon da“). Link nur einmal gezeigt („Neuer Link“ erneuert).
- **„Über <Postfach> senden (mit PDF)“** (Angebot-Ansicht, Rechnungs-Ansicht inkl. Storno; `components/os/inbox/BelegSenden.tsx`): neue Mail in der Inbox
  über `neueMailVorbereiten` mit `anhaenge` + `beleg`; der Server prüft „Anhang = GENAU das PDF dieses Belegs“ (lib/inbox/beleg-versand.ts) und vermerkt danach
  `versendet` (Angebot `Angebot.versendet`, Rechnung `RechnungZusatz.versendet`, beide optional). Rechnungen gehen nie automatisch raus. Ohne Postfach `mailto`.
- Tests: `tests/angebot-formular.test.ts`, `tests/angebot-formular-link.test.ts`, `tests/beleg-senden.test.ts`.

## Newsletter-Anmeldung über die Website (30.10., Branch `newsletter-anmeldung`, nur lokal; Tests `tests/newsletter-anmeldung.test.ts`)
Kevin 30.10.: „einen Bereich, wo wir kostenlose Sachen anbieten … Newsletter: Anmeldung mit Double-Opt-in, der Versand bleibt Handarbeit“.
- **Öffentlich:** Seite `/newsletter` (hell wie Check/Buchung über `components/buchen/hell.ts`, `...OEFFENTLICH_META`, aus → `NichtDa`) und `POST /api/newsletter`
  (`anmelden` | `bestaetigen`); Middleware `NEWSLETTER_OFFEN` (nur diese zwei), Caddy `@app` im Block fokusinnovation.de, Köpfe `buchung` in next.config.mjs. Kommt AUS;
  läuft nur mit Absender-Postfach, Verantwortlichem (Einstellung oder Einrichtung) und Adresse der Website (`bereitPruefen`), sonst 404.
- **Immer dieselbe Antwort:** die Arbeit (Zeile, Token, Mail) läuft NACH der Antwort (`nachDerAntwort`/`after`) — bekannt, gesperrt, eingeschränkt, schon angemeldet sind
  von außen nicht zu unterscheiden. Art. 18 → keine Zeile; Werbesperre/Sperrliste → Zeile `gesperrt` ohne Mail; Honigtopf + Mindestzeit (signierter Stempel) mit
  DEMSELBEN Text; Token 256 Bit nur im Fragment `#t=…`, gespeichert nur als SHA-256, 7 Tage, einmalig; höchstens 3 Mails je Adresse und Tag; bestätigt wird erst per Klick.
- **Bestätigungsmail = zweite dokumentierte Ausnahme von Regel 3** (neben „Angebot anfordern“): NUR `bestaetigungsmailSenden` (lib/newsletter/versand.ts) — fester Text ohne
  Werbung (`bestaetigungsMail`), nur an die eingetragene Adresse, nur mit dem Token dieser Zeile, nur über das vom Inhaber gewählte Business-Postfach (`absenderPruefen`), gesendet
  über `inboxSenden`. Die Wahl des Absenders ist die Freigabe.
- **CRM:** nach dem Klick `insCrm` — Person über `personAnlegen` (Weg `newsletter`, feste Kennung `c-<uuid der nl-…>`) bzw. vorhandene Akte, dann Einwilligung `newsletter` mit
  vollem Nachweis (Wortlaut, Fassung `newsletter-einwilligung-<n>`, Beleg `newsletter:<nl-…>`, Zeitpunkt/erfasst von über `datenschutzStempeln`) → Ampel grün. Art. 18 → nichts
  geschrieben; Werbesperre/Sperrliste → keine Einwilligung. Die Fassung zählt hoch, sobald sich der angezeigte Wortlaut ändert (Text oder Name).
- **Bestände** `newsletter-anmeldungen` (Register mit Angaben, IN_BUSINESS, Art. 15/17 über `person-weitere.ts`, Frist: unbestätigt 30 Tage, bestätigt solange die Einwilligung
  besteht — Morgenlauf `newsletterFristLauf`) und `newsletter-einstellungen`; lesen/schreiben NUR lib/newsletter/speicher.ts. Intern `/api/newsletter/intern` (GET Haushalt, Adressen
  maskiert; POST nur Inhaber per Sitzung), Karte „Anmeldung über die Website“ unter Markttraktion › Marketing › Newsletter (`NewsletterWebsite.tsx`). VVT `vv-newsletter-anmeldung`
  (nachgetragen, sobald eingerichtet: `newsletterEingerichtet`).

## Markttraktion › Planung (10.10., Branch `mt-planung`, nur lokal; UPDATES.md)
Kevin 10.10.: „Planung“ (bis 21.10. Schnellknopf, seit 22.10. Hub-Punkt unter Steuerung, `HUB_MENUE`; `planungLink`/`WEG.vertriebsplanung`) — „Umsatzziele auf Aktivitäten
runterplanen, mit Kapa“, „planen pro Leadkanal“, „der Kunde bleibt im Kreis“. Ansichten `a` = kreislauf (Start) · ziele · kanaele · challenges, `kanal` filtert.
- **Gespeichert nur, was es sonst nicht gibt:** Bestand `markttraktion-planung--<haushalt>` (Business) — Leadkanäle, Umsatzziele (nur Business-Gesellschaften,
  Privat-Einheit → 400), Challenges, Zeiten je Aktivität, Schritte „nach der Leistung“ je Mandat-Kennung. Regeln rein in `lib/crm/planung-daten.ts`
  (`planungAnwenden`: Einzel-Schritte, Stand je Eintrag → 409, Grenzen → 413, nie gekürzt), Server `lib/crm/planung-server.ts`, Route `/api/crm/planung`
  (GET Haushalt inkl. „nur Business“, `?space=privat` → 400; PATCH nur Sitzung).
- **EINE Rechnung** `lib/crm/planung.ts` auf den vorhandenen Bausteinen (leads, kanalVon, gemesseneQuoten, zyklus, wahrscheinlichkeit, echtesGespraech,
  alsMarketingAnmeldung, MACHBAR_BIS/ENG_BIS): Zuordnung Lead/Deal/Mandat → Kanal NUR abgeleitet (genauer Bezug Kampagne/Eventreihe zuerst, dann Herkunft) —
  nie an Leads/Deals speichern; Kreislauf (7 Stufen, Plan vs. Ist ab `MINDESTMENGE`, „Annahme“ markiert); Rückwärts-Trichter (letzter Start = Ende − Sales
  Cycle); Bedarf je Person gegen freie Kapazität (`kapaStandFuer`); Wochenziele → `wochenScoreboard(…, plan)` (erweitert: `ScoreZeile.plan`, Zeilen „Neue Leads“,
  „Angebote raus“ nur mit Plan); Challenges (Fortschritt `wochenIst`, Vorschläge `challengeVorschlaege` als Regelwerk). Neue Planungs-Kennzahl → dort, nie in der Ansicht.
- Oberfläche `components/os/crm/planung/` (EIN Abruf `usePlanung`). Tests `tests/markttraktion-planung{,-route}.test.ts`. Offen: Head of Sales an die Challenge-Regel
  hängen (ändert sein Datenpaket → Evals zuerst).

## Produkte & Mandate · Leistungstreppe, Fortschritt, Report; Mandat immer mit Lead (10.10., Branch `produkte-treppe`, nur lokal; UPDATES.md)
Entscheidung 10.10.: die Pakete sauber abbilden und immer visualisieren — wohin wir wollen und warum die Schritte wichtig sind. **Generisch:** Stufen, Preise,
Regeln, Messgrößen sind Daten des Haushalts — nie Inhalte einer Instanz im Code (Demo-Saat: erfundene Beispiel-Treppe).
- **EIN Bestand** `produkt-treppe--<haushalt>` (Business): Stufen (Ebene; gleiche Ebene = Alternativen), Kundenreise (Stationen), Roadmap, Positionierung, je
  Mandat-Kennung Fortschritt (Stufe, erledigte Lieferobjekte, nächster Schritt, Verlauf), Report-Vermerk, Marken der Vorschläge. Regeln rein
  `lib/crm/treppe-daten.ts` (`treppeAnwenden`: Einzel-Schritte, Stand → 409, Grenzen → 413), Rechnung `lib/crm/treppe.ts` (Stufe je Mandat: gewählt vor abgeleitet
  über `leistungIds`; aktueller Schritt = `Mandat.phase`, nie doppelt), Server `lib/crm/treppe-server.ts`, Route `/api/crm/treppe` (+ `/dokument`, `/report`).
  `ProduktPhase` hat optional `ziel/ergebnis/kennzahl/aufwandStunden` (im Säuberer).
- **Nichts ohne Klick:** Dokument → Vorschlag nur in den Freigabe-Stapel (Stapel-Art `produkte`, Feld-Häkchen `auswahl`), Report-PDF nur am Mandat (Dateiablage),
  Versand NUR über `/api/inbox/senden` mit `anhaenge: [{ datei }]` (lib/inbox/anhaenge-server.ts — nur Kennungen eigener Ablage-Dateien mit CRM-Bezug, ≤ 3, ≤ 4 MB;
  `mimeBauen` baut dann multipart/mixed). Morgenlauf `treppeMorgenlauf`: Report-Vorschlag alle 14 Tage, „nächste Stufe“ einmal je Stufe (Marken), Glocke Art `produkte`.
- **Mandat immer mit Lead:** „+ Mandat“ (und „+ Kunde“ an einer Stufe) nur über `MandatAnlegen` → `/api/crm/lead` `mandat-neu` (Firma `{id}|{name}` über
  `firmaSichern`, Person `{id}|{neu}` über `personAnlegen` Weg Firmenkarte; erst prüfen — Art. 18/Dublette 409 — dann schreiben); `mandat-firma` = „Firma zuordnen“
  für Altbestand (nur auf Klick). Folgen an EINER Stelle: `firmaWirdKunde` (Rolle + Lead → Kunde), `personenWerdenKunde` (auch vom Deal-Weg `mandat` genutzt).
- Anschlüsse: Kreislauf der Planung liest `fortschrittFuerKreislauf`; Head of Sales bekommt `treppeFuerHead` im Datenpaket; Chat unter `/os/mandate?s=produkte` = Sales.
  Tests `tests/produkte-treppe{,-route}.test.ts` (inkl. Altbestand bleibt unverändert).

## Firmen als Ziel — Betriebe ohne Ansprechpartner (01.11., Welle A, Branch `welle-a-firmen`; KUNDENGEWINNUNG_PLAN.md S1/S2)
- **EINE Stelle** `lib/crm/betrieb.ts` (rein): Firma-Felder (optional) `adresse`, `bezirk`, `osmId`, `quellen`, `bewertung`, `analyse`, `anreicherung`, `oeffnungszeiten`,
  `mobil`, `instagram`, `inhaber`/`inhaberArt`, `labels` + Recht `herkunft`, `fremddaten`/`erfasstAm` (Art.-14-Uhr `art14Firma`), `art14InformiertAm`, `werbesperre`,
  `geprueftAm/Von` — Recht stempelt NUR der Server (`betriebRechtStempeln` in `wendeCrmAn`; Werbesperre über den Browser nie entfernt). Säuberer `betriebFelder`.
- **Gleicher Name an anderer Adresse verschmilzt nie:** `gleicherBetrieb` (ja/nein/vielleicht), `betriebFinden` (nur ja), `betriebBekannt` (ja + vielleicht —
  Abendlauf, Import, Übernahme legen dann nichts an), Kennung `betriebFirmenId` (OSM-ID → Adresse → Domain; ohne = `firmenId(name)`), `firmenDubletten` paart keine
  verschiedenen Orte. Manuelles Anlegen bleibt `bestehendeFirma`/`firmenId`.
- **Sperrliste für Betriebe** `lib/crm/betrieb-sperre.ts` (Merkmale OSM-ID, Domain, Name + Adresse → dieselbe HMAC-Sperrliste): Werbesperre an einer Firma auf JEDEM
  Weg (`crmSchreiben`), Abmeldelink an die Firmen-Adresse, Art. 17 einer Inhaber-Person (`betriebeDerPerson`). Abendlauf/Import/Übernahme prüfen `betriebGesperrt`.
- **Ampel:** `firmaKanalStatus`/`firmaAmpel` (lib/crm/recht.ts) — Mail/Kaltanruf an Betriebe rot, nur Mandat/Chance lockern; `Kontext.firma` (optional) lässt
  Firmen-Werbesperre und -Kontaktwege auf die Person wirken. „Eigenes Risiko“ übersteuert die Ampel nie, nur den Versand in lib/funde/uebernehmen.ts.
- **Funde → Firma** (`fundUebernehmen`): Firma mit Lead, Label, Kampagne `firmaIds`; Kontakt NUR bei `inhaberAusImpressum`. Mail an Kontakt, sonst Firmen-Adresse.
- **Segmente:** `segmentFirmen`/`segmentZiele` (Ziel `{ art: 'kontakt'|'firma', id }`), Kriterien `bezirk`, `plz`, `websiteScore`, `hatWebsite`, `erreichbarkeit`, `kampagne`,
  `quelle` (wirken auf Personen über ihre Firma); Firmen MIT Personen zählen über die Personen, eine Firma mit Werbesperre sperrt ihre Personen. CSV `segmentCsv(…, firmen)`
  (Spalten `art`, `anschrift`, `bezirk`, `website_bedarf`, `website` hinten), Route nur aus der Sitzung (Dienstweg 403). Tests `tests/welle-a-firmen.test.ts`.

## Kampagne „Homepage“ — Homepage-Funde (30.10., Branch `homepage-funnel`, nur lokal; Plan `KAMPAGNE_HOMEPAGE_PLAN.md`, UPDATES.md)
Kevin 30.10.: Massen-Funnel auf Betriebe ohne/mit schlechter Website; Klickrunde: Mail Tag 0 + Anruf nach 72 h **auf eigenes Risiko**, OSM je Bezirk +
Google Maps nur von Hand, 20 je Abend, Absender aus dem Register, Gastro/Handwerk/Einzelhandel.
- **Funde sind keine Kontakte:** Bestand `kampagne-funde--<haushalt>` (EINE Schreibstelle `aendereFunde`, lib/funde/speicher.ts); in die Kartei erst mit
  der Freigabe im Manni-Stapel (Art `fund`, `FUND_STAPEL_ART` in lib/funde/uebernehmen.ts) über den EINEN Anlege-Weg (`personAnlegen`, Weg „prospecting“:
  Herkunft Recherche, Art.-14-Uhr, Dublette 409, Sperrliste) + Label `homepage-funnel` (Segment `seg-homepage-funnel`) + Kampagne + Lead + Follow-up.
- **Abendlauf** `fundeLauf` (lib/funde/lauf.ts, Takt ab 20 Uhr, `KI_LAEUFE`, Agent „funde“): OSM (`osmHolen`, ODbL, ein Gebiet reihum, Ketten raus) →
  Kartei-Firmen/Sperrliste/Bekannte raus → Website-Check OHNE KI (`seitePruefen`: nur http(s) 80/443, `zielPruefen` je Station, 512 KB, robots.txt;
  `pagespeed` nur mit `PAGESPEED_API_KEY`) → Vorschau-Texte über das KI-Tor (sonst Regelwerk) → Mail-Entwurf aus der VORLAGE (keine KI) → Stapel. Nie
  Google Places/Scraping (Bedingungen) — Google Maps nur „Fund von Hand“.
- **Recht:** die Kanal-Ampel bleibt rot und wird NICHT umgeschrieben; gesendet wird nur mit `einstellungen.eigenesRisiko` (nur Inhaber, Rückfrage, Vorgabe
  AUS, `RISIKO_HINWEIS` immer sichtbar), nur aus der Sitzung, über `inboxSenden` (`uwgBestaetigt: true` NUR dieser Weg), je Betrieb genau eine Mail mit
  Art.-14-Hinweis und Abmeldelink. Kampagne mit Kanal „mix“ (die Personen-Schranke werblicher Mail-Kampagnen bleibt unberührt).
- **Vorschau:** nur Fakten + eigene Texte, nie Bilder/Logos/Texte des Betriebs, alles maskiert (`vorschauHtml`); intern `/api/crm/funde/vorschau`,
  öffentlich `/vorschau/v1-<32 hex>` erst nach Freigabe (Token nur als Fingerabdruck, 60 Tage, Middleware `VORSCHAU_OFFEN` nur GET/HEAD, gedrosselt).
- **Frist** `kampagne-funde` (21 Tage, höchstens 30 — Art. 14 Abs. 3 lit. a), Morgenlauf-Schritt 15a; Art. 15/17 über `person-weitere.ts`. Tests `tests/funde.test.ts`.

## ICP-Kampagnen — Start-ups · Innovative Unternehmer · Scale-ups (31.10., Branch `icp-startups` auf `welle-a-firmen`, nur lokal; `KAMPAGNE_ICP.md`)
Kevin 31.10.: Firmen fürs Sales-Profil finden (Deutschland, nur öffentliche kostenlose Quellen, jede Angabe mit Quelle), drei Listen je ≥ 200, Lead-Scoring,
„schauen, ob schon ein Head of Sales da ist“, Datenbasis zum Abgleich mit Marktdaten/Studien. Echte Listen nur auf dem Schreibtisch, nie im Repo.
- **Profile im Funde-Modul:** Branchen `startup` · `unternehmer` · `scaleup` (`istIcpBranche`) — kein OSM (`osmBranche` false), keine Website-Vorschau, nur
  Recherche-Import (`fundeImportieren`). Je Profil EIGENE Kampagne/Segment/Label (`PROFIL_*`, `profilFuer`, `kampagneVon`; angelegt beim ersten Import),
  nie mit dem Homepage-Funnel gemischt. Texte je Profil in `entwurfStartup` (keine KI, keine eigenen Produkt-/Partnernamen, belegte Zahl nur mit Quelle).
- **Raster als Daten** `ICP_RASTER` (lib/funde/icp.ts): `icpMerkmaleAus` → `icpBewerten` (Passung, Stufe, Zielgruppe `zielgruppeVon`, Einstieg) →
  `prioritaetVon` (Lead-Score der Ansprache). Konzern nur als Selbstaussage im Impressum (`konzernAus`), Größe nur Selbstangabe (`teamGroesse`),
  Vertriebsleitung nur besetzt, nie als Stellenanzeige (`vertriebsleitungAus`). Neue Regel = Daten + Test in `tests/funde-icp.test.ts`.
- **An der Firma** (lib/crm/icp-firma.ts, gesäubert in `betriebFelder`): `icp` und `steckbrief` (Vertriebsleitung ja/nein + Rolle, Mitarbeitende, Stellen,
  Register, Gründungsjahr, Signal, Profil-LINKS, letzte Beiträge der eigenen Website, Partner, Referenzen, Branche `branchenTag`, Technik `technikAus`,
  Vertriebsstellen, Ansprechpartner nur wie selbst veröffentlicht mit Quelle, Mail zustellbar, Presse) — Rollen statt Personen; LinkedIn/Instagram
  nie auslesen (nur Links; Daten nur über Exporte aus dem eigenen Konto).

## Nachträge aus „Doku“
- **Markttraktion (25.09.2026, vorher „CRM“): alles zur Kundengewinnung unter
  `/os/markttraktion`** (`/os/crm` leitet mit allen Parametern um; Adressen und
  alte Bereiche in `lib/crm/adresse.ts`). Aufbau: seit 22.10. ein Hub-Menü (Überblick · CRM · Vertrieb · Marketing · Steuerung, Fuß Stammdaten) NUR in `HUB_MENUE` (`lib/crm/adresse.ts`, Abschnitt „Markttraktion — Deal- und Follow-up-Ebene“ › Hub statt Reiter); `lib/crm/followup.ts` ist DIE Fälligkeitsliste, auch für Power Hour, „Für dich“ und Befunde. Eine Person im CRM-Bestand entfernen/umbiegen/aufzählen geht nur über `lib/crm/person-verweise.ts`; Win Rate nur über `winRate`/`WIN_RATE`, Gespräche nur über `echtesGespraech` (beide `lib/crm/pipeline.ts`). **Traction-Score** (`lib/crm/traktion.ts`):
  Gewichte aus dem KEMARIS-Konzept (Sichtbarkeit 15, Marketing 25, Vertrieb 30,
  Events 10, Conversions 20) → Sales 50 · Marketing 40 · Event 10; Punkte aus der
  Ampel, grau zählt nicht, gesamt = gewichtetes geometrisches Mittel, fehlende
  Welten → „vorläufig“; Grundlage (Datenreife, Art. 14, Ansprechbar) zählt NICHT.
  Er ist der Faktor „Markttraktion“ im Business-Score. Im Code heißt die
  Datenschicht weiter `crm` (lib/crm, /api/crm, Speicher `crm`) — das ist die
  Kartei darunter, nicht der Name; sichtbar und für Manni heißt es Markttraktion. Personen im Speicher
  `kontakte` (Modell `lib/make-one/crm.ts`), alles daran im Speicher `crm`
  (`lib/crm/`: pipeline, recht, heute, kunden, events, dubletten, umzug).
  Grundkonzept aus der Markttraktion (KEMARIS Operations) — **Daten nur eigene**
  (Masterdatei `~/Desktop/CRM Leadordner`, Brain); nie Daten aus Operations/HubSpot
  holen, das Adressbuch der Kontakte-App bleibt draußen. **Kanal-Ampel
  (`lib/crm/recht.ts`) gilt für jede Karte, jeden Entwurf, jedes Agentenpaket**:
  LinkedIn-Nachricht = elektronische Post, Kaltanruf nur mit Anlass, Werbesperre
  sperrt alles — keine Rechtsberatung, einmal anwaltlich gegenlesen. Kunden
  = Mandate (`kundenAusMandaten` für Score/Manni); Mandat → Liquiplan: automatisch bei
  angenommenem Angebot (Kevin 29.10., Abschnitt „Kreislauf Geld“), sonst nur als
  Vorschlag (`/api/crm/liquiplan`). **Firmen** sind eigene
  Stammdaten (`crm.firmen`, Kontakt.firmaId, Abgleich `lib/crm/abgleich.ts` nach
  jedem Import — füllt nur leere Felder). **Stammdaten-Bereich**: Selbstprüfung,
  Pflichtangaben (Herkunft Art. 14 / Rechtsgrundlage Art. 6 nur als Vorschlag,
  Übernahme per Klick), Betroffenenanträge, Verzeichnis Art. 30, Export.
  Konzept: `docs/konzepte/crm-sales-marketing-events.md`.
- **LinkedIn-Flow (25.09.2026):** `lib/crm/netzwerk.ts` (+ `netzwerk-form.ts`),
  `/api/crm/netzwerk`, `components/os/crm/Vernetzen.tsx`. Stand je Profil an der
  Person (`Kontakt.netzwerk[kevin|malin]`: angefragt → vernetzt → geschrieben),
  Vernetzen-Runde (Kontakte › Vernetzen-Runde, `a=runde-vernetzen&k=kp-…`):
  anreichern (Suchlink/Profil einfügen) → anfragen (Tagesportion, Notiz) →
  schreiben (Text der Kampagne) → nachfassen (Ja = Einwilligung „social“ mit Wortlaut).
  Texte **modular je Kampagne** (Playbook `vernetzen`, `Kampagne.vernetzen`, Vorlagen mit
  Rechts-Ampel). LinkedIn-Export (Connections.csv) gleicht nur mit vorhandenen
  Kontakten ab und markiert Annahmen. Head of Marketing Modus `netzwerk` (werktags ab
  8, reines Regelwerk, Art `vernetzen_runde`). MAKE OS versendet nichts.
- **Produkte & Mandate (25.09.2026, Kevin: „Mandaten-Abteil links unter Aufgaben“; seit 10.10. ohne „Unternehmen“ — das ist ein eigener Punkt):** `/os/mandate`
  (`components/os/mandate/`, Regeln `lib/crm/produkte.ts`). Segmente Mandate (die frühere Kunden-Ansicht, `MandateUebersicht` in `crm/Kunden.tsx`, mit Produkt + Phase), Produkte
  (Katalog = Liste `leistungen`, nach Linien, Zahlen je Produkt, Ablauf in Phasen, Unterlagen als https-/Brain-Links; seit 10.10. die Leistungstreppe, Abschnitt „Produkte & Mandate ·
  Leistungstreppe …“) und Fulfillment (Abschnitt „Fulfillment“). Sales › 3 · Kunden gibt es nicht mehr; Links: `mandateLink(s, k)` in `lib/crm/adresse.ts`.
- **Kontaktakte (25.09.2026, Kevin: „die ganze Matrix … auf einem Bild“):**
  Karteikarte oben rechts „Akte öffnen ⤢“ → `/os/markttraktion?s=kontakte&a=akte&k=<id>`
  (`components/os/crm/Akte.tsx`, Regeln `lib/crm/akte.ts`). Kopf: Zurück (Knopf, Esc,
  Browser) · Name, Kanäle · sechs Kennzahlen (letzter Kontakt, nächster Schritt,
  Takt, Gespräche, Deals, Vollständigkeit). Spalten: Stammdaten (die **Matrix**: jedes
  Feld der Masterdatei, antippen zum Bearbeiten; Firmenfelder aus dem Firmeneintrag,
  sonst aus dem Import) · Aktivitäten (ganzer Verlauf) · Sales, Beziehung,
  Verbindungen (Kollegen, Deals der Firma, Events, Kampagnen, Beiträge, Power Hour,
  Anträge), Recht. Breit 3, Laptop 2, Handy 1 Spalte. Karteikarte und Akte teilen
  die Bausteine in `components/os/crm/kontakt-teile.tsx`. Gescrollt wird in `<main>`,
  nicht im Fenster.
- **Akte mit Reitern (27.09., Malins Rückmeldung, nur lokal):** kompakter Kopf (Typ/Kategorie als Chips) + Reiter Überblick · Stammdaten · Beziehung · Verlauf · Datenschutz (`t=` in der Adresse, `kontaktAkte(id, t)`, ohne `t` = Überblick), zwei Spalten ab `SPALTEN_AB`, Abschnitte einklappbar (localStorage `mt-akte-zu-<id>`, Reiter `mt-akte-reiter-<id>`); Typ/Kategorie/Branchen über `WertelistenWahl` (alle Werte, Suche ab `SUCHE_AB`, „+ neu“ schreibt über `POST /api/crm/stammdaten` aktion `wertelisten`); Matrix-Gruppen einzeln als `MatrixTeilInhalt`.
- **Kontakt öffnen (28.09., H1, nur lokal — ersetzt „Akte öffnen“ in der Oberfläche):** Wort ist überall „Kontakt öffnen“/„Kontakt“ (Deal-Akte bleibt Deal-Akte); Adresse bleibt `a=akte`. Kopf wie gehabt, darunter drei Spalten ab `SPALTEN_AB` (sonst links · Reiter · rechts untereinander): links `KontaktLinks` (Kontaktdaten, Schnellaktionen Notiz · E-Mail · Anruf · Aufgabe · Meeting — nur über `/api/crm/aktivitaet`, `/api/crm/followup`, `EntwurfTeil` + `mailto:`/`tel:` bei nicht roter Ampel, **nie Versand**; „Meeting“ legt seit K3 einen echten Termin an — `MeetingNeu` = Anlege-Dialog des Kalenders, vorbelegt mit Person/Firma), rechts `KontaktRechts` (Firma via `firmaVerknuepfen`, Deals via `DealAnlegen`, aktive Mandate, offene Follow-ups aus `faellige`), beide in `KontaktSpalten.tsx`; Karten über `Klappe`/`useKlappen` (`kontakt-klappe.tsx`, Merker `mt-akte-zu-<id>`). Reiter `AKTE_REITER` = `ueber | aktivitaeten | umsatz | daten` (`akteReiter` übersetzt ueberblick→ueber, verlauf→aktivitaeten, stammdaten/beziehung/datenschutz→daten; `u=` nur bei Aktivitäten über `akteUnter`; `kontaktAkte(id, t, u)`). Über = `KontaktUeber.tsx`: Zusammenfassung rein aus `lib/crm/zusammenfassung.ts` (Sätze mit Quellen ①②, Anker aus `ankerListe` → `t=aktivitaeten&u=alle#akt-…`), „Frage stellen“/„Mit Manni formulieren“ über `app/api/crm/kontakt-frage` (GET = KI verfügbar?, POST mit `kontaktPaket`: nie `privatNotiz`, Werbesperre → kein Paket, 402 = freundlicher Hinweis).
- **Lifecycle (28.09., Regel H4):** `Kontakt.phase?: LifecyclePhase` (`lib/crm/lifecycle.ts`: lead · mql · sql · opportunity · angebot · kunde · follow_up, `LIFECYCLE_WAHL`, `lifecycleAusListe`) — Pipeline-Feld, von Hand über `LifecycleWahl` (Wahl-Chip, kein Leeren). Vorschlag `lifecycleVorschlag` in dieser Reihenfolge: aktives Mandat → kunde · offener Deal in angebot/abschluss → angebot · sonst offener Deal → opportunity · **erst dann** beendetes Mandat/gewonnener Deal → follow_up · Lead SQL → sql · Antwort/Anfrage/Event „da“/Score warm → mql · sonst lead (offener Deal schlägt früheres Mandat). **Ohne gesetzte Phase gilt „Lead“** (`lifecycleVon` → `{ phase: 'lead', vorschlag }`, es wird nichts gespeichert); der Chip zeigt einen Vorschlag nur, wenn er höher als Lead ist (`lifecycleVorschlagHoeher`). Kartei-Spalte/Filter, Segment-Kriterium `lifecycle`, Export `LIFECYCLE_PHASE` (gilt) / `LIFECYCLE_GESETZT` (nur von Hand, sonst leer), Heads `lifecycle` + `lifecycle_verteilung` rechnen mit „gesetzt, sonst Lead“. Import: `ausZeile` belegt aus LIFECYCLE vor, `zusammenfuehren` nur bei leerer Phase — nie überschreiben. Nicht verwechseln mit der Beziehungs-Lebensphase (`phaseVon`, Reiter Daten).
- **BEAN-Kundengruppe (28.09., H4):** `Kontakt.bean` / `Firma.bean` (`'B'|'E'|'A'|'N'`, Handfeld wie `phase`, in `PIPELINE_FELDER`, Import nie). Ableitung rein in `lib/crm/bean.ts` (`beanVon`, `beanFirma`, `beanFuerLead`, `beanVerteilung`) mit Grund, Vorrang **B > A > E > N**: B aktives Mandat (Person oder Firma) · A Deal in angebot/abschluss, Mandat angebot/verhandlung, offenes Angebot der Ablage · E beendetes/pausiertes Mandat, gewonnener Deal ohne aktives Mandat, Lebensphase/Firmen-Rolle `ex_kunde` · N sonst. Lesen: von Hand an der Person → von Hand an der Firma → abgeleitet. Die Dateiablage (`opts.angebote`, Hook `useOffeneAngebote` in `components/os/crm/bean-teile.tsx`) zählt nur in der Oberfläche — Segmente, Export und Heads rechnen ohne sie (nie an Agenten). Oberfläche: `BeanWahl` (Kopf + links + Firmen-Karte; gestrichelt = automatisch, „zurück auf automatisch“), `BeanBadge` (Kartei-Spalte, Leads), Filter in Kartei (`?bean=`, `karteiBean`), Leads und Runde (Pille „Neu“, `RundenFilter.bean`), `BeanVerteilungKarte` im Überblick, Segment-Kriterium `bean` (auch der Server-Speicher `segment()` behält jetzt `temperatur`/`lifecycle`/`bean`), Export-Spalte `BEAN`, Heads `bean` je Person/Lead + `bean_verteilung`.
- **Kontakt öffnen · Reiter Aktivitäten (28.09., H3, nur lokal):** `components/os/crm/kontakt/AktivitaetenReiter.tsx` (+ `aktivitaeten-teile.tsx`), Logik rein in `lib/crm/aktivitaeten.ts` (`aufbereiten` → `filtern`/`zaehlen`/`gruppieren`). Unter-Reiter `u=` alle|notizen|emails|anrufe|aufgaben|meetings; Aufgaben = Follow-ups der Person über `faellige` (kein zweiter Aufgaben-Weg); System (stufe/system/uebergabe) nur unter „Alle“ per Schalter; Zeiten in Europe/Berlin (`berlin()`); Meeting-Zeitpunkt seit H4 als Feld `wann`/`ort` (Altbestand: erste Textzeile, `meetingAusText`). **Anker** `akt-<hash>` (`ankerListe`/`aktivitaetAnker`, FNV über am|art|von|bezug, stabil gegen Textänderung), `akt-fu-<id>`, `akt-kal-<kontaktId>` — Sprung per `#anker`. Eigene Notizen ändern/löschen nur über `POST /api/crm/aktivitaet` mit `aktion: 'aendern'|'loeschen'`, `id`, `anker`, `stand` (H4, Logik `notizAnwenden`: nur Art notiz, nur `von` = angemeldete Person per `personStreng`, sonst 403; veralteter Stand → 409 mit aktuellem Kontakt). Die entfernte Fassung bekommt eine **Löschmarke** `Kontakt.geloeschteAktivitaeten` (`<anker>~<texthash>`, max. 500, `lib/crm/aktivitaet-marke.ts`) — `saeubereKontakt` wirft markierte Fassungen hinaus, `kontaktVereinen` nimmt nur die gespeicherten Marken (nie die aus dem Browser), so kommt nichts zurück und nichts doppelt. **Meetings** tragen `Aktivitaet.wann` (Tag bzw. `YYYY-MM-DDTHH:MM` Berliner Zeit oder ISO mit Zone, `wannSaeubern`) + `ort` (`ortSaeubern`); „+ Meeting“/Schnellaktion schreiben sie, der Text ist die Notiz; `meetingVon` liest Feld vor Text (Altbestand über `meetingAusText`) für „Kommend“ und Sortierung. Jede Antwort der Route trägt den Kontakt mit `stand`. Nichts wird verschickt.
- **Kontakt öffnen · Reiter Umsatz (28.09., H2, nur lokal):** `components/os/crm/kontakt/UmsatzReiter.tsx` (Props fest: `k`, `api`, `zuDeal?`), sechs einklappbare Kacheln (Merker `mt-umsatz-zu`): Umsatz · Zahlungsmöglichkeiten · Verträge · Angebote · Rechnungen · Zahlungseingang. Zuordnung und Kennzahlen NUR in `lib/crm/umsatz.ts` (rein): Mandate/Deals der Person + der Firma (`mandatZuFirma`/`dealZuFirma`), Rechnungen über `mandatId`, sonst per Name (`perName`, Hinweis „per Name zugeordnet“; eine Rechnung eines ANDEREN Mandats nie per Name; Privat nie), Einheit aus Mandat, sonst `Rechnung.firmaId`. Rechnungen schreiben nur über `PATCH /api/state/finanzplan` (`liste: 'rechnungen'`); „bezahlt“ nur über `PATCH { aktion: 'bezahlt', rechnungId, am }` — Status + Buchung `bu-re-<id>` in EINER Sperre (idempotent), wie die Finanzplanung. **Angebote** stehen NICHT als Rechnungsstatus im Finanzplan (die Liquiditätsvorschau zählte jeden fremden Status als sicheren Eingang), sondern in der Dateiablage (`art: 'angebot'`, auch ohne PDF) + abgeleitet aus Rechnungen mit `angebot`/`angebotAm` und Deals in/nach Stufe Angebot (`angeboteListe`).
- **Keine Rechnung ohne Zuordnung zur Markttraktion (30.10., Kevin: „Es geht keine Rechnung raus, ohne dass das Ganze zugeordnet ist“; Branch `rechnung-zuordnung`):** zugeordnet = `kundeFirmaId` · `kontaktId` · `mandatId` (`istZugeordnet`, Texte `ZUORDNUNG_FEHLT`/`ZUORDNUNG_NACHTRAGEN` in lib/finanzen/rechnung/regeln.ts); der Server prüft, ob der Verweis LEBT (`zuordnungLebt`, server.ts) — `rechnungStellen` (alle Gesellschaften, auch die Selbstständigkeit; vor dem Nummernkreis → 409 `grund: 'zuordnung'`, keine Nummer verbraucht), `mahnungVermerken` und der Inbox-Versand (`belegPruefen`, `rechnungPdfKennung().zugeordnet`) — Stornorechnungen und das Storno des Altbestands nie blockiert. Gestellter Altbestand ohne Zuordnung: Aktion `zuordnen` (nur Verweis, Beleg/PDF unverändert, nur solange keiner da ist). Editor: `components/os/rechnung/KundeZuordnen.tsx` (`KundeSuche`: Firmen+Personen mit Ort per `suchPasst`, „Neu in der Markttraktion anlegen“ über `POST /api/crm/person` → `kunde` mit `anschriftBehalten`; `ZuordnungChip` mit `WEG.firma/kontakt/mandat`). Liste: `rechnungsStand().namen` (Kennung → Name, nur Verweise der gefilterten Liste), Filter `ohne-zuordnung`, Suche über die Zuordnung. **Umsatz-Reiter** liest seit 30.10. `GET /api/rechnung?umsatz=1` (`rechnungenFuerUmsatz`, nach Sicht: Konten „nur Business“ nie eine Privat-Einheit) und schreibt bezahlt/storno über `/api/rechnung`; `umsatzBezug` ordnet zuerst über `kontaktId`/`kundeFirmaId` zu (fremd zugeordnete nie per Name), Privat-Einheiten mit `privat: true` → „Privat · <Einheit>“. Neue Wege, die eine Rechnung stellen oder versenden: `zuordnungLebt` prüfen. Tests `tests/rechnung-zuordnung.test.ts`.
- **Zahlungsdaten (28.09.):** `Firma.zahlung` bzw. `Kontakt.zahlung` (nur ohne Firma) vom Typ `Zahlungsdaten` (typen.ts), Säuberung/Anzeige `lib/crm/zahlung.ts` (`zahlungSaeubern`: IBAN nur mit gültiger Prüfziffer, SEPA-Daten nur bei SEPA, Link nur https). **IBAN nur maskiert zeigen** (`ibanMaskiert`/`zahlungFuerAnzeige`); jeder Weg nach draußen (Export, Heads, Manni, Zusammenfassung) nimmt nie `zahlung.iban` — für neue Wege `zahlungOhneIban`.
- **IBAN serverseitig maskiert (28.09., H4):** Nichts an den Browser trägt die volle IBAN: `/api/crm/bestand` (Firmen) und jede Kontakt-Antwort über `fuerPerson` (GET/409 `/api/state/kontakte`, Aktivität, Dubletten, Anfrage, Netzwerk) liefern `zahlungMaskiert` (`iban` maskiert + `ibanGesetzt: true`). Speichern: maskiert/leer/ungültig = unverändert, nur eine neue gültige IBAN ersetzt, Entfernen nur mit `ibanEntfernen: true` — Firmen in `wendeCrmAn` (`ibanSchuetzen`, teil + upsert), Kontakte in der Kartei-Route (`teil` → `zahlungZusammenfuehren`, ganzer Eintrag → `ibanBehalten`). Ausnahme mit Kommentar: Auskunft Art. 15 (`fuerPerson(…, { ibanVoll: true })`) — die IBAN der Person voll, die der Firma maskiert. Neue Routen, die Kontakte/Firmen mit `zahlung` ausgeben: immer maskieren.
- **Angebots-Tool (28.09., A1, nur lokal):** Liste `crm.angebote` (`Angebot` in typen.ts, Beträge in **Cent**), geschrieben NUR über `/api/crm/angebot` (`lib/crm/angebot-server.ts`; der allgemeine Bestand-PATCH lehnt `angebote` mit 409 ab — `regelnAbgelehnt` in speicher.ts). Regeln rein in `lib/crm/angebote.ts` (Summen je Satz über `lib/finanzen/ust.ts`, Nummern `{KURZ}-A-{JAHR}-{NR4}` je Gesellschaft und Jahr über `lauf`, Ablauf, Vorlagen Sie/Du, Deal-Wert, `mandatVorbelegung`, Personenbezug). **Gestellt = festgeschrieben:** Nummer + PDF (pdf-lib, `lib/crm/angebot-pdf.ts`, Aufbau `angebot-dokument.ts` = auch die HTML-Vorschau) + SHA-256 in EINER Sperre (`aendereCrmAsync`); PDF in der Dateiablage mit `angebotId` (fester Bezug, nur Server, `istBeleg` → nicht löschbar). Änderung nur als neue Version (`vorgaengerId`, alte → „ersetzt“). Stellen verbindet: Deal (vorhanden oder `dealAnlegen`) auf „angebot“, Follow-up `fu-<angebot>`, Aktivität am Kontakt, BEAN liest `crm.angebote`; angenommen → Deal gewonnen, `/api/crm/lead` aktion „mandat“ belegt aus dem angenommenen Angebot vor; abgelehnt → Grund Pflicht. Kanal-Ampel: Werbesperre/Einschränkung blockt (`ampelVorStellen`). Art. 17: Entwürfe weg, gestellte Personenbezug lösen (`angebotePersonOhne`). Oberfläche `components/os/crm/angebot/` (AngebotStart · Editor · Positionen · Vorschau · Ansicht · Liste · Blatt).
- **Gesellschaften (Absender, 28.09.):** `lib/crm/gesellschaften.ts`, Speicher `gesellschaften--<haushalt>` (nie im Code), Route `/api/crm/gesellschaften` (Haushalt des Inhabers + Person mit Haushalt, Stand/409, Logo nur PNG/JPG in die Ablage mit Bezug `gesellschaft`), Stammdaten › Gesellschaften. IBAN wie bei Kunden nur maskiert (im PDF voll). **Produkte:** `Leistung.angebot` (Leistungstext Pflicht für „aktiv“, Server 409; `produktAngebotFehlt`).
- **CRM-Schreibregeln (28.09. abends, Prüfung + R1–R4):** Kartei nur über `aendereKontakte`/`aendereKontakteAsync` (lib/crm/kartei-schreiben.ts, protokolliert ohne Werte; Test-Wache meldet direkte `updateJson('kontakte')` außerhalb der erlaubten Stellen). **Sperr-Reihenfolge immer crm → kontakte**: `aendereCrm` sperrt `crm` und darin `kontakte` (Lead-Folgen, Personen-Schranke Art. 18/Werbesperre in `lib/crm/personen-schranke.ts`); nie innerhalb einer Kartei-Sperre `aendereCrm` aufrufen. Browser: Kontakt-Schreibvorgänge nur über die Kette in `lib/crm/kontakt-schreiben.ts` (Stand aus der letzten Serverantwort), Meldungen über `FehlerHinweis` (bleiben stehen, `laden` löscht sie nicht). Zugang: `imHaushaltDesInhabers` ist beim Dienstweg streng (Person muss im Haushalt sein, ohne Person null); Systemläufe ohne Person nur über `imHaushaltOderSystemlauf` (Kartei lesen, Kalender/Erinnerungen vom Mac). Manni-CRM-Werkzeuge nur mit Person im Haushalt. Dubletten: Vorschau `wasWandert` + Rückgängig (`lib/crm/zusammenfuehren-lauf.ts`). Löschen: `loeschSperren`/`loeschKaskade` (crm-stand.ts), Events nur über `POST /api/crm/events {aktion:'loeschen'}`. Art. 17 tilgt Namen in Deal-Titeln/Mandat-Kunde (`crmNamenTilgen`); neue Deal-Titel ohne vollen Personennamen.
- **Verbindungsprüfung (28.09., V1):** `lib/crm/verbindungen.ts` (rein: `verbindungenPruefen` → Befunde mit Schwere/Anzahl/Kennungen, `verbindungenReparieren` nur sichere Fälle, Katalog `PRUEFUNGEN`), Laden `lib/crm/verbindungen-laden.ts`, Route `app/api/crm/verbindungen` (GET ETag · POST `{ ids, vorschau }`, Haushalt des Inhabers + benannte Person), Karte Stammdaten › Datenqualität, Fehler auch in `lib/crm/befunde.ts`. **Jede neue Verknüpfung (neue Kennung, die auf eine andere zeigt) dort mitprüfen** — Prüfung + Satz in `PRUEFUNGEN`, Fall in `tests/crm-verbindungen.test.ts` (der Test verlangt je Prüfung einen Fall). Reparieren löscht nie Datensätze und fasst keine Zeitstempel an. Zahlen: `scripts/verbindungen-pruefen.mjs` (nur Kennung/Schwere/Anzahl).
- **Normalisierung (28.09., K2):** alle Normalisierer beginnen mit `.normalize('NFC')` (auch `csvLesen`). Schlüssel `schluessel` (lib/make-one/crm.ts): persönliche E-Mail (`mailSchluessel`: nur NFC/trim/klein — `-`, `_`, `+` bleiben) → HubSpot-ID → Name+Firma (`normName`/`normFirma`, „G.m.b.H.“/„GmbH & Co. KG“ erkannt); Sammeladressen (`istSammelAdresse`: info@, kontakt@, team@ …) nie als Personenschlüssel. EINE Telefonform `normTelefon` („+49…“) für Import und Dubletten. Suche überall `suchNorm`/`suchPasst` (lib/text/such-norm.ts) — keine eigene Such-Regel bauen. Übergang: `importieren` prüft nach dem neuen auch den alten Schlüssel (`schluesselAlt`, nur eindeutig, nicht doppelt, Namen verträglich) — bei einer künftigen Schlüsseländerung genauso verfahren. Datum aus Listen nur über `datumAusListe`.
- **Sperrliste (28.09., K2):** `lib/crm/sperrliste.ts`, Speicher `crm-sperrliste--<haushalt>` (Haushalt des Inhabers, `karteiHaushalt()`, Ersatz „haupt“) — nur Fingerabdrücke der Merkmale (`identitaetsMerkmale`; seit 29.09. HMAC v2 mit Pepper, v1 SHA-256 wird weiter geprüft), Grund, Tag; nie Klartext. Einträge bei Werbesperre (Kartei-PATCH, Aktivität/Follow-up „Sperre“, vor jedem Import `sperrlisteNachtragen`) und Art. 17 (`personEntfernen`); `importieren(…, { gesperrt })` legt Gesperrte nicht an. Werbesperre aufheben nur per `teil` mit neuer Einwilligung + Nachweis (`sperreAufhebenPruefen`, sonst 409), System-Aktivität `sperreAufhebenVermerk`, dann `entsperren`; ein ganzer Eintrag hebt nie auf (`sperreBehalten`). Neue Wege, die `werbesperre` setzen: `sperren([k], 'werbesperre', tag)` rufen.
- **Import-Lauf (28.09., K2):** `lib/crm/import-lauf.ts`, Speicher `crm-import-laeufe--<haushalt>` — Vorher-Stand der geänderten + Kennungen der neuen Kontakte, abgelegt in derselben Sperre VOR dem Schreiben (`updateJsonAsync`), Fingerabdrücke nach dem Firmen-Abgleich; `POST /api/crm/import { aktion: 'rueckgaengig', laufId }` nur für seitdem unveränderte (neue: auch nicht verknüpft), sonst Konflikt; 30 Tage. Art. 17 räumt die Läufe (`laufOhne`). Server stempelt `geaendertAm`/`importiertAm`/`vonHand` (`serverStempel`); Aktivitäten/Einwilligungen nie kürzen (`AKTIVITAETEN_MAX` 10.000 / `EINWILLIGUNGEN_MAX` 500 → 413).
- **Personenbezug nur über `lib/crm/person-bestaende.ts` (28.09., F2)** — `personAufzaehlen` (Art. 15), `personEntfernen` (Art. 17, auch `op:'delete'` der Kartei; seit 29.09. als Vorgang mit Absichtsprotokoll), `personUmbiegen` (Dubletten; seit 29.09. über `personenUmbiegen` für viele Paare — Kennungs-Umzug) über alle Speicher; jeder neue Speicher mit Personenbezug gehört dort hinein. Archiv-Kopien nur über `lib/store/archiv.ts` (verschlüsselt wie die Bestände).
- **Stationen — Person in mehreren Firmen (28.09., U1):** `Kontakt.stationen?: { firmaId, rolle?, art?, von?, bis?, aktiv, haupt? }[]` (`lib/crm/stationen.ts`). `firmaId`/`firma`/`position` sind die ABGELEITETE Hauptstation (aktive mit `haupt`, sonst jüngste aktive) — alle alten Leser lesen weiter `firmaId`. Altbestand ohne `stationen`: `stationenVon` leitet beim Lesen eine aktive Hauptstation ab (ohne Schreiben); geschrieben wird nur, wenn die Liste mehr trägt als die alten Felder. Jeder Schreibweg der Kartei ruft `bezuegeSynchron` (lib/make-one/crm.ts = `mehrfachSynchron` + `emailsSynchron` + `stationenSynchron`) VOR `serverStempel`. **Firma ändern nur mit Absicht (Kevin 28.09.):** der `teil` trägt `firmaWechsel: 'jobwechsel'|'zusaetzlich'|'korrektur'` (nie gespeichert; die Route rechnet `firmaWechselAnwenden` → Stationen); ohne Absicht gilt „Korrektur“ nur ohne gespeicherte Stationen, sonst 409 `FIRMA_WECHSEL_FEHLT` (`firmaWechselFehlt`, auch für ganze Einträge) — nie endet still eine Station. Oberfläche fragt mit `useFirmaWechselFrage` (components/os/crm/kontakt/FirmaWechselFrage.tsx: Matrix-Feld „Firma“, Firmenkarte „+ zuordnen“); neue Schreiber, die nur `firmaId` ändern, schicken die Absicht mit; ein Eintrag ohne `stationen`/`emails` (älteres Fenster) verliert die gespeicherten nie; `null` im `teil` leert sie nie (nur ein ausdrückliches `[]`). Oberfläche: Kontaktseite rechts „Firma“ › Stationen (`components/os/crm/kontakt/StationenTeil.tsx`: Firma wechseln, + weitere Firma, beenden, Haupt, entfernen nur für Fehleinträge), Firmenkarte „Personen · aktuell“ / „Ehemalig“. Aktivitäten tragen beim Anlegen `firmaId` (Firma zum Zeitpunkt, `wendeAktivitaetAn`); die Zeitlinie einer Firma über `aktivitaetZurFirma` (Altbestand: Zeitraum der Station).
- **Regel: „Personen einer Firma“ nur über `personenDerFirma(kontakte, firmaId, { nurAktiv })` / `personenJeFirma` / `firmenDerPerson`** (lib/crm/stationen.ts) — nie `k.firmaId === f.id`. Leads, BEAN, Export, Segmente (Firmen-Kriterien über jede laufende Station), Verbindungsprüfung, Firmen-Abgleich (überspringt Kontakte mit gespeicherten Stationen), Löschsperre (zählt auch ehemalige), Heads, Kampagnen, Kollegen in der Akte.
- **Mehrere E-Mail-Adressen (28.09., U1, #11):** `Kontakt.emails?: { adresse, art?, haupt? }[]` (`lib/crm/emails.ts`), `email` = Haupt-Adresse (abgeleitet). Schlüssel/Import-Abgleich/Dubletten/Sperrliste (`identitaetsMerkmale`)/Suche fragen `alleAdressen`. Import: eine neue Adresse zu einer bekannten Person (Treffer über Adresse, HubSpot-ID oder eindeutig Name+Firma) wird als weitere angehängt (`adresseAnhaengen`, Ergebnis `weitereAdressen`), nie überschrieben; von Hand geleert → Konflikt. Zusammenführen (`lib/crm/dubletten.ts`) vereint Adressen und Stationen ohne Doppelte (früher „Weitere Mail: …“ in der Notiz). Oberfläche: Kontaktseite links alle Adressen mit Art, „Haupt“, ×, „+ Adresse“.
- **Typ, Kategorie, Labels mehrfach (28.09., U1):** `Kontakt.typen?`/`kategorien?`/`labels?` (`lib/crm/mehrfach.ts`), `typ`/`kategorie` = erster Wert (abgeleitet; ein alter Schreiber/Import ersetzt den ersten Wert). Fragen nur über `hatTyp`/`kategorieBeginnt`/`enthaeltEinenVon` — nie `k.typ === …`. Werteliste `labels` (nur eigene) unter Stammdaten › Wertelisten; Werte an Personen außerhalb der Wertelisten meldet die Verbindungsprüfung als EIN Hinweis `werte-ausserhalb-wertelisten` (`werteAusserhalb`), „In Werteliste aufnehmen“ legt sie über `wertelistenPruefen` als eigene Werte an (Befund trägt `knopf`); Chips über `WertelistenMehrfachWahl` (WahlMehrfach mit `onNeu`). Segment-Kriterien `typ`/`kategorie`/`label` („enthält einen von“), Kartei-Filter „Einordnung“, Export-Spalten `TYPEN`/`KATEGORIEN`/`LABELS`/`WEITERE_EMAILS`/`STATIONEN` (am Ende angehängt, „ · “ verbunden). Lifecycle, BEAN, Kreis bleiben Einzelwahl. Sichtbar heißt `besitzer` jetzt „Zuständig“ (nur Beschriftung), der Reiter `t=daten` „Stammdaten“.
- **Mutter- und Tochterfirmen (28.09., U1, #7):** `Firma.mutterId?` (`lib/crm/konzern.ts`: `firmenGruppe`, `toechter`, `muetter`, `kreisFirmen`). Säuberung: Form + nie sie selbst; `wendeCrmAn` → `mutterPruefen` (tote Mutter/Kreis → nur diese Änderung zurück, `fehler`); Löschsperre zählt Töchter; Verbindungsprüfung `firma-mutter-tot` (reparierbar) und `firma-mutter-zyklus`. Firmenkarte: Mutter wählen, Töchter, „ganze Gruppe“ für Deals & Mandate, BEAN der Gruppe als Anzeige (`beanGruppe`); Reiter Umsatz: Schalter „Ganze Gruppe“ (`umsatzBezug(…, { gruppe })`).
- **Datenschutz vollständig (28.09., U2, nur lokal — Hinweis, keine Rechtsberatung):**
  - **Einwilligung mit vollem Nachweis (#55):** `Einwilligung.zeitpunkt`/`erfasstVon`/`wortlaut`/`wortlautVersion`/`belegRef`/`widerrufenVon` (`lib/crm/einwilligung.ts`). Stempel setzt NUR der Server (`lib/crm/datenschutz-stempel.ts` `datenschutzStempeln` in jedem Kartei-Schreibweg): bekannte Einträge unveränderlich, Widerruf nur hinzu (Tag + Person), die Liste wächst nur (`einwilligungen` in `NIE_LEEREN`), neue Grundlage „einwilligung“ nur mit Wortlaut + Beleg (sonst 409, `pruefeDatenschutz`). Altbestand bleibt gültig, ist aber „Nachweis unvollständig“ → werbliche Mail/LinkedIn/Einladung gelb (`nachweisLuecken`). Neue Wege, die Einwilligungen anlegen, geben Wortlaut + Beleg mit (Vorbild `einwilligungUebernehmen`). Art. 15 listet sie eigens (`nachweisAuskunft`).
  - **Einschränkung Art. 18 als Sperre (#51):** `Kontakt.eingeschraenkt { seit, grund, von, antragId? }` (`lib/crm/einschraenkung.ts`). Setzen/Aufheben NUR `POST /api/crm/datenschutz { aktion: 'einschraenken' | 'einschraenkung-aufheben', id, grund }` (Antrag „einschraenkung“ mit Person setzt sie beim Anlegen). Wo bisher `k.werbesperre` jemanden aus Listen nahm, gilt **`ausgenommen(k)`** (Werbesperre ODER Einschränkung) — Ampel rot, Heads/Manni/KI-Paket, Segmente, Kampagnen, Qualifizierung, Power Hour/Follow-ups, Signale, Netzwerk, Events; Export nur mit Spalte `EINGESCHRAENKT`, Suche mit Kennzeichnung. Bearbeiten 409 (Kartei, Aktivität, Notiz, Manni, Import überspringt, Dubletten, Kampagnen-Ergebnis); erlaubt bleibt nur ein Werbewiderspruch. Löschen (Art. 17) erst nach dem Aufheben. Verbindungsprüfung `einschraenkung-kampagne` (reparierbar: herausnehmen) + `einschraenkung-einladung`.
  - **Löschfristen je Datenart (#52):** EINE Tabelle `lib/crm/loeschfristen.ts` (`LOESCHFRISTEN`, Standard nie gespeichert — nur Abweichungen im Bestand `crm-loeschfristen`, `fristenSpeichern`; Stammdaten › Datenschutz, `POST /api/crm/datenschutz { aktion: 'fristen' }`). Täglicher Systemlauf `loeschfristen` (Takt 0e, Tagesmarke `lauf.tag`, `lib/crm/loeschfristen-lauf.ts`): Personen NIE automatisch löschen — eine Aufgabe `loeschfrist-kontakte` ohne Kennung/Namen, Liste + „Frist verlängern mit Grund“ (`Kontakt.loeschfristVerlaengert`, `aktion: 'frist-verlaengern'`) in Stammdaten › Datenschutz; technische Bestände (Import-Konflikte, Import-Läufe, Heads-Replay, Signal-Texte, Änderungsprotokoll-Monate) bereinigt der Lauf mit Protokoll „System“. Signal-Aktivitäten gehören dem Server (`kontaktVereinen` nimmt die gespeicherte Fassung). `speicherbegrenzung` rechnet über `kontakteUeberFrist`.
  - **„Zuletzt geprüft“ (#34):** `Kontakt.geprueftAm/geprueftVon` (Server stempelt heute + Person aus `teil { geprueftAm }`), Knopf „Stammdaten geprüft“ in Kontakt › Stammdaten › Datenschutz; `lib/crm/geprueft.ts` `nichtGeprueft` (aktive Beziehungen/Leads, 12 Monate) → Datenqualität + Befund.
  - **Nachtrag (Kevin 28.09.):** Altbestand bleibt gelb, Fristwerte und Sofort-Sperre beim Art.-18-Antrag wie gebaut. **Newsletter-Ampel** grün nur mit vollem Nachweis des Double-Opt-in, sonst gelb mit Grund (Segment „Kanal grün“, Newsletter-Empfänger, Export `NEWSLETTER_DOI` folgen). Datenqualität-Karte „Einwilligung ohne vollständigen Nachweis“ (`nachweisOffen` in lib/crm/einwilligung.ts: je Kanal + Liste, Links in `kontaktAkte(id, 'daten')`, ohne Widerrufene/Anfragen/Gesperrte) + Befund — nur zum Ergänzen von Hand, nichts automatisch.
  - **Bestandskundenprivileg (#57):** Mail-Ampel grün über Mandat NUR mit `Kontakt.hinweisBeiErhebung { am, von }` (Person stempelt der Server), sonst gelb mit Grund. **Telefon mit Anlass (#58):** gelbe Telefon-Ampel → `/api/crm/aktivitaet` verlangt `anlass` (oder `notiz.anlass`), gespeichert an der Aktivität (`anlassPflicht` in recht.ts; Power Hour nimmt den Kartengrund, Follow-up-Erledigen den Follow-up-Text). **Ereigniszeit (#46):** `Aktivitaet.wann` für alle Arten (nie in der Zukunft außer Meetings), „letzter Kontakt“ = Tag des Ereignisses (nie zurück), Sortierung `ereignisMs` (`wann ?? am`). Tests `tests/crm-u2-datenschutz.test.ts`.
- **Listen im CRM-Bestand nie kürzen (28.09., U1):** `LISTEN_GRENZEN` + `crmGrenzen` in `lib/crm/speicher.ts` — über der Grenze lehnt `wendeCrmAn` die GANZE Änderung ab (413 mit Text); die Säuberer nutzen dieselbe Grenze nur als Sicherung (vorher still: Kampagnen-Ergebnisse 1.000, -Kontakte 500, Beitrags-Wirkung 200, Personen je Deal/Mandat 20, Checklisten 60 …). Import schreibt ins Änderungsprotokoll als `{ art: 'import', person }` (Kartei, CRM-Segment, Firmen-Abgleich).
- **Sales in drei Ebenen (25.09.2026, Kevin: „klare Ebenen“):** `lib/crm/leads.ts`,
  `/api/crm/lead`, `components/os/crm/Leads.tsx`. **Ebene 1 Leads** = Firma
  (Account; ohne Firma die Person), `Firma.lead` / `Kontakt.lead` (`Lead`,
  gesäubert in `lib/crm/lead-form.ts`): Status neu → kontaktiert → im Gespräch
  → Qualifizierung → **SQL** (+ kein Fit, ruht, Kunde), sechs Kernfragen;
  **SQL = Schmerz ja + Entscheider ja + (Budget ja oder Zeitpunkt ja)**. Ohne
  gesetzten Status wird er aus den Personen abgeleitet. „Zum SQL → Deal
  anlegen“ (Pflicht: nächster Schritt mit Datum) erzeugt den Deal, Kernfragen
  wandern mit. **Ebene 2 Deals** = Chancen, Pipeline ab Stufe „SQL“ (id bleibt
  `qualifiziert`); sichtbar heißt es überall „Deal“. Deal gewonnen/verloren
  spiegelt sich im Lead (Kunde/ruht). **Ebene 3 Kunden**: gewonnener Deal →
  „Mandat anlegen“ (Firma → Kunde, Personen → Lebensphase Kunde). Sales-Reiter:
  Heute · 1 Leads · 2 Deals · 3 Kunden · Kampagnen, oben der **Trichter** mit
  Gespräch→SQL und SQL→gewonnen. Verbunden: LeadBlock in Personen-/Firmenkarte,
  Qualifizierungs-Runde (ersetzt Chancen-Runde), „+ Gespräch“ legt Deals nur über
  SQL an, Kampagnen-„Interesse“ → Lead in Qualifizierung, Head of Sales Modus
  `lead_review` (montags), KPI „Neue SQL · 30 Tage“, „Für dich“ (SQL-bereit,
  in Qualifizierung), Manni `chance_anlegen` setzt den Lead auf SQL. Head-Block
  in allen Ansichten standardmäßig zugeklappt.
- **Markttraktion in der Praxis (25.09.2026 abends):** Erfassen ohne Reibung —
  Kanal-Chips sind Links (tel:/mailto:/LinkedIn, nur wenn die Ampel nicht rot
  ist), „Anrufen“ je Power-Hour-Karte, „Wie lief's?“ nach Kalenderterminen
  (`lib/crm/erfassen.ts nachbereitung`), Einwilligung im Gespräch mit Wortlaut
  (überschreibt keine vorhandene Rechtsgrundlage), „+ Gespräch festhalten“ von
  überall (`SchnellErfassen.tsx`), Manni `notiere_kontakt` mit Ergebnis/Bedarf/
  nächstem Schritt. **Geführte Runden** (`lib/crm/runden.ts`, `Runden.tsx`,
  `?s=kontakte&a=runde-kreis|runde-chancen`): Kreis A–D + Beziehung/Anrede;
  Chancen für alle im Gespräch — **Wert startet leer**, Katalogpreis nur als
  Vorschlag (nie erfundene Pipeline). **Rhythmus** (`lib/crm/scoreboard.ts`):
  Traction-Verlauf (`traktion-verlauf`), Wochen-Scoreboard 8 KW mit Zielen je
  Woche und je Person, Morgen-Nachricht werktags ab 7:30 und Freitags-Scoreboard
  per Telegram (Agent `markttraktion`, Riegel `markttraktion-takt`, nur mit
  Token + Kopplung). **Visitenkarte → Kontakt** (`/api/crm/visitenkarte`, Haiku,
  Bild wird nicht gespeichert; Herkunft „selbst“/„veranstaltung“, KEINE
  Einwilligung), auch am Einlass. Antworten der Aktivitäts-Route filtern
  fremde private Notizen.
- **Markttraktion zu zweit (25.09.2026, Kevins Entscheidungen):** `lib/crm/team.ts`.
  **Verantwortlich je Welt:** Sales Kevin (Malin macht auch Sales), Marketing +
  Event Malin. **Zuständig je Eintrag:** kevin | malin | beide (Kontakt `besitzer`
  = „Hält die Beziehung“, Chance `besitzer`, sonst `zustaendig`); ohne Eintrag
  gilt die/der Verantwortliche. Beide sehen alles — **nur die private Notiz sieht
  allein, wer sie schrieb** (`privatNotizVon`, GET /api/state/kontakte filtert,
  `kontaktVereinen(neu, alt, person)` schützt sie). **Power Hour je Person**
  (`karteGehoert`: Chance → Mandat → Kampagne → Einladung → Beziehung), damit
  nie zwei dieselbe Person anrufen. **Teil-Änderungen** (`op: 'teil'`,
  `api.teil`) statt ganzer Einträge, `geaendertVon` stempelt der Server.
  **Übergabe** (`/api/crm/uebergabe`): Zuständigkeit + Verlauf + nächster
  Schritt + Aufgabe für die andere Person. Head-Vorschläge gehen an die
  zuständige Person. Überblick: „Für dich“ + „Zuletzt im Team“. Anwesenheit
  meldet in der Markttraktion auch die Ansicht (`k=` → „Malin ist gerade hier“).
  Beiträge/Newsletter mit Stimme + Freigabe (`Freigabe`-Typ), Events mit
  Checklisten-„wer“ und Gast-„lädt ein“ (`einladenDurch`).
- **Markttraktion verbunden (Nacht zum 25.09.2026, damals „CRM“):**
  - **Einstiege:** Kontakte und Firmen sind eigene Einstiege. Die Schnellsuche (⌘K) findet Personen, Firmen, Chancen und Mandate.
  - **Signale:** `lib/crm/signale.ts` übernimmt Mail und Kalender, aber nur aus den GESCHÄFTLICHEN Quellen. Das private Postfach und private Kalender bleiben draußen. Übernommen werden nur Betreff und Titel, und Funktionspostfächer zählen nicht.
  - **Zahlung:** Der Health-Faktor Zahlung kommt aus den Rechnungen im Finanzplan.
  - **Anbindung:** Manni-Werkzeuge `crm_lage` und `chance_anlegen`. Der Head of Finance sieht MRR und die gewichtete Pipeline (nie im Basisplan).
  - **Kampagnen** (`lib/crm/kampagnen.ts`):
    - acht Playbooks mit Begründung und Rechtshinweis
    - Kundenprofil und „Kunden wie unsere besten“ (nur mit gemeinsamer Branche)
    - Head of Sales und Head of Marketing planen Kampagnen im Modus `kampagne`; angenommen wird daraus ein Entwurf
    - offene Personen aktiver Kampagnen stehen in der Power Hour
  - **Marketing:** Segmente (`lib/crm/segmente.ts`), Redaktionsplan, Newsletter (nur Double-Opt-in), Positionierung.
  - **Events:** Vorlagen, Gästemischung, Checkliste → Aufgaben, Budget, Check-in, Nachfassen, Kalenderdatei.
  - **Grenze:** MAKE OS versendet nichts.

## Vertrieb im Gespräch mit Manni (18.12., Vision Control Paket A1; Wächter `tests/ablauf-{power-hour,followup-runde,pipeline-review,qualifizierung-runde}.test.ts`)
- **Führen = Ablauf-Arten** (`lib/ablauf/arten/`): Power Hour · Follow-up-Runde (`followup-runde`: erledigen · verschieben · entwurf) · Pipeline-Review
  (`pipeline-review`: naechster · stufe · parken) · Qualifizierungsrunde (`qualifizierung-runde`: setze · uebernehmen · parken · raus). Listen aus denselben
  Rechnungen wie die Seiten (`faellige`, `gesundheit`/`OFFENE_STUFEN`, `leads`+`zuQualifizieren`), gelesen nur über `crmSicht`.
- **Tun nur über die offiziellen Routen** (`innen()`): `/api/crm/followup`, `PATCH /api/crm/bestand` (teil chancen mit `stand`, Deal-Regeln: verloren → Grund,
  offene Stufe → nächster Schritt), `/api/crm/lead` (setze/uebernehmen). Lead parken/raus sind `VON_HAND` → im Ablauf IMMER Karte, beim Ja `leadParkenOderRaus`.
  Werbesperre, Nachfass-Entwurf (Karte `crm_vorschlag` nachricht_entwurf, nie versendet) und alles nach fremdem Text nur als Karte (`lib/ablauf/zug-karte.ts`).
- **Lesen:** `ablauf_lage` liefert nur selbst gerechnete Angaben (Kennungen, Stufen, Farben, Zähler) — kein Text Dritter, der Kern lehnt `<fremde_daten` in einer
  Lage ab. Inhalte einer Karte (Gründe, Leitfaden, Telefon, Mail) liest Manni über `sales_lage` mit `kontakt` (gekapselt → danach nur noch Karten);
  `sales_lage` trägt zusätzlich Verlustgründe 180 Tage und Wert gewonnen/verloren.

## Follow-up-Regel — vorab freigegebener Text, am Stichtag automatisch (19.12.; Wächter `tests/followup-regel.test.ts`, `tests/followup-regel-server.test.ts`)
Entscheidung des Inhabers 19.12. (Klickrunde, Wahl „Automatisch, Text vorab freigegeben“): „schick ihm nach 3 Tagen ein Follow-up, falls er nicht antwortet“.
- **Dritte dokumentierte Ausnahme von Regel 3** (neben „Angebot anfordern“ und der Newsletter-Bestätigung): die Person gibt beim ANLEGEN den fertigen Text je Stufe
  (Betreff, Text, Empfänger = EIN Kontakt, eigenes Business-Postfach, Stichtag) per Karte frei — Klick aus der eigenen Sitzung (Stapel-Art `followup-regel`, Karte
  `rechte: 'aussen'`; nie Dienstweg, Kanal, Ja per Wort). Am Stichtag sendet NUR `regelStufeAbarbeiten(regelId)` (lib/crm/followup-regel-server.ts) — sie nimmt nur die
  Kennung der Regel, sendet über `inboxSenden` (`automatisch`, § 7 UWG/Art. 18 dort), ohne Modell, ohne Einsetzen. Kein zweiter Sendeweg, kein anderer Aufrufer von
  `inboxSenden` in diesen Dateien (Wächter).
- **EIN Entscheid** `stufenEntscheid` (lib/crm/followup-regel.ts, rein) in dieser Strenge: Person darf nicht mehr / Art. 18 · Werbesperre · rote Mail-Ampel · Adresse geändert ·
  Kontakt weg → Regel ENDET (keine Karte) · Antwort bzw. Rückläufer seit dem Anlegen → Regel endet („Antwort kam“, alle folgenden Stufen entfallen) · Freigabe nicht belegt
  (Karte im Stapel „freigegeben“ von der Person der Regel, sonst der Eintrag in den Manni-Entscheidungen) · Fingerabdruck weicht ab (`stufenAbdruck` über Betreff + Text +
  Kontakt + Adresse + Postfach) · Regel ohne Automatik freigegeben · Schalter aus · Postfach nicht nutzbar · Antwort-Prüfung nicht möglich → **Karte zum Klick** (eine
  gewöhnliche Karte der neuen Mail, `mail_neu_vorbereiten`) · Not-Aus · außerhalb des Fensters (werktags 8–18 Uhr Berlin) · Tagesgrenze (20 je Person) → warten · sonst senden.
- **Höchstens einmal je Stufe:** „sendet“ wird in der Sperre des Bestands gesetzt (mit Tageszähler), BEVOR gesendet wird, dazu `einmalig`; scheitert oder bricht der
  Versand ab, geht die Stufe als Karte zum Klick — nie ein zweiter automatischer Versuch.
- **„Keine Antwort“** = keine eingehende Mail einer Adresse des Kontakts seit dem Anlegen in den EIGENEN Spiegeln der Person (`antwortInKoepfen`, dieselbe Erkennung wie
  `rueckflussArt` des Kampagnen-Motors) und keine Aktivität `antwort`/Gespräch am Kontakt (`reaktionInAktivitaeten`). Fail-closed: geprüft gilt nur, wenn der Spiegel des
  Absender-Postfachs lesbar ist und sein letzter Abgleich ≤ 90 Minuten alt. Schreibt lib/inbox/verlauf.ts eine NEUE `antwort`, enden laufende Regeln sofort
  (`antwortEingegangen`) und offene Follow-ups des Kontakts werden mit Anlass `antwort` markiert (`antwortMarkieren` — nur markieren, nichts löschen).
- **Schalter der Instanz „Automatische Follow-ups“** (Vorgabe AUS; setzt nur ein Inhaber aus seiner Sitzung, `POST /api/crm/followup-regel { aktion: 'schalter' }`, Erklärung
  `followup.automatik`): automatisch gesendet wird nur, wenn die Karte „automatisch“ angesagt hat UND der Schalter beim Klick UND am Stichtag an ist (`regel.automatik`).
  Der KI-/Hintergrund-Schalter ist keine Freigabe; Not-Aus hält an.
- **Bestand** `followup-regeln--<haushalt>` (IN_BUSINESS; Regeln mit Fingerabdruck, Schalter, Tageszähler) — EINE Schreibstelle followup-regel-server.ts. Sicht: nur die
  Person der Regel (`regelnVon`; Route GET, `followup_regeln_lage` — nie Mailtext). Inhaber und volle Mitglieder (`darfSteuern`), ein Konto „nur Business“ legt keine an.
  Art. 15/17 über person-weitere.ts (Regeln der Person fallen ganz weg), Konto-Export/-Löschen in konto-daten.ts, VVT `vv-followup-regel`, beendete Regeln 180 Tage
  (`regelnNachFrist`, täglich im Lauf). CRM: je Stufe ein Follow-up Art `mail` (`fu-v-fr…`, über `/api/crm/followup`); Senden erledigt es (die Route schreibt die Aktivität).
- **Reihenfolge (20.12.):** eine Stufe geht nur automatisch, wenn alle früheren GESENDET sind (`vorherigeGesendet`, sonst Karte `GRUND.vorher`); ein abgelehnter oder
  gescheiterter Versand gibt den Tageszähler zurück.
- **Takt:** `followupRegelnImTakt` (app/api/manni/takt, alle 5 Min., `laufInArt('followup-regeln')`) und Morgenlauf-Schritt „Follow-up-Regeln“. Oberfläche:
  `components/os/crm/FollowupRegelnKarte.tsx` (Follow-up › Fällig: eigene Regeln, Abbrechen, Schalter). Neue Leitplanke = Feld in `StichtagLage` + Zweig in `stufenEntscheid` + Test.

## Ganze Mail-Reihe vorab freigeben · Kalt-Mail auf eigenes Risiko (19.12.; Wächter `tests/kampagnen-reihe-vorab.test.ts`)
Entscheidungen des Inhabers 19.12. (Klickrunden): „Ganze Reihe, Texte vorab“ und „Kalt-Mail auf mein Risiko“ („Ganze Zielgruppe“, „Neue Regeln gelten“).
- **Vierte dokumentierte Ausnahme von Regel 3** (neben „Angebot anfordern“, Newsletter-Bestätigung und Follow-up-Regel): EIN Klick aus der eigenen Sitzung gibt die GANZE
  Mail-Reihe einer Kampagne frei — `POST /api/crm/kampagnen/motor { aktion: 'reihe-freigeben', kampagneId, postfach, kalt? }` (Dienstweg 403, nur `darfSteuern`, nur ein
  eigenes Business-Postfach) bzw. der Klick auf die Karte „Kampagne aus Gesprächen“ (`k.reihe`). Gespeichert wird NUR in `kampagnen-post--<h>` › `reihen[<kampagne>]`
  (`ReiheFreigabe`, lib/crm/kampagnen-reihe.ts): wer, wann, Postfach, Automatik beim Klick, Fingerabdruck je Mail-Schritt (`vorlageAbdruck`: Betreff + Text der Vorlage)
  und je Ziel (`zielAbdruck`: Ziel + Adresse + Postfach), Herkunft der Kalt-Empfänger als Zahlen. Kein Klartext, kein neuer Bestand.
- **EINE Stelle, die ohne Klick freigibt:** `reihenFreigeben` (lib/crm/kampagnen-motor.ts, Takt-Teil `reihen` zwischen Rückfluss und Versand; kein Modell). Ein Entwurf wird
  NUR „freigegeben“ (`freigabe.vorab: true`), wenn `reiheEntscheid` null liefert: Vorab-Freigabe da und nicht zurückgenommen · beim Klick mit Automatik · Instanz-Schalter
  „Automatische Kampagnen-Reihen“ an und schon vor dem Klick (`einstellungen.reihenAutomatik`, Vorgabe AUS, nur Inhaber per Sitzung, Aktion `reihen-schalter`, Erklärung
  `kampagnen.reihenAutomatik`) · kein Not-Aus (`auftragGesperrt({ name: 'kampagnen-reihen' })`, fail-closed) · die freigebende Person darf noch steuern · Postfach noch
  eigen und Business · Entwurf ohne Fehler, nicht von Hand geändert, wörtlich `entwurfFuellen` der heutigen Vorlage · Vorlage- und Ziel-Abdruck gleich · Ampel grün bzw.
  Kalt-Mail zulässig. Sonst bleibt er Entwurf mit Hinweis „Vorab-Freigabe greift nicht (…)“ — Einzelklick wie bisher. Gesendet wird danach unverändert über `versenden`
  (Fenster werktags 8–18 Berlin, Tagesgrenze je Postfach, Abmeldelink, `inboxSenden`). Antwort, Rückläufer, Abmeldung, Werbesperre, Art. 18 beenden das Ziel wie bisher
  (Rückfluss/`sendeSperre`) — dann entsteht keine weitere Mail. Jede Stufe höchstens einmal (Kennung `postEintragId`, `sendet`-Marke).
- **Kalt-Mail auf eigenes Risiko** nutzt den vorhandenen Schalter `kampagne-funde--<h>` › `einstellungen.eigenesRisiko` (kein zweiter Weg): Reihe mit `kalt: true` (nur
  mit Schalter, 409 sonst; höchstens vier Mails, `kaltReihePruefen`). Rote/gelbe Mail-Ampel bleibt dann drin, wenn `kaltGrund` null ist — Schalter an, geschäftliche
  Adresse (`istGeschaeftlich`, Freemail-Liste `FREEMAIL_DOMAINS` als Daten), keine Werbesperre/Art. 18, keine widerrufene Einwilligung (`ZielLage.widerspruch`).
  Entwürfe tragen `kalt` + `herkunft` (Etikett der Akte, `herkunftEtikett`); geprüft beim Anlegen (Fortschreiben), bei der Freigabe und noch einmal beim Versand
  (`sendeSperre`). `freigabe.eigenesRisiko` → `uwgBestaetigt`. **Tageslimit** zusätzlich zur Grenze je Postfach: `kaltJeKampagne` (Vorgabe 30) und `kaltGesamt`
  (Vorgabe 100, höchstens 100) in den Motor-Einstellungen, Zähler `tage[<tag>|kalt|<kampagne>]` und `tage[<tag>|kalt|*]`. Der Satz `KALT_HINWEIS` („Kalt-Mail auf
  eigenes Risiko — § 7 UWG, keine Rechtsberatung“) steht an Kampagne, Karte und Entscheidung.
- **Gegenprüfung 20.12.:** vorab freigegeben/gesendet wird nur, wenn der Spiegel des Absender-Postfachs frisch ist (`spiegelFrisch`, lib/crm/spiegel-frische.ts,
  ≤ 90 Min., fail-closed) und der Rückfluss im selben Takt geklappt hat (`rueckflussOk`) — sonst wartet die Mail (`ANTWORT_NICHT_PRUEFBAR`, nächster Versuch +15 Min.,
  Zähler zurück). `versenden` prüft Not-Aus und Schalter (seit vor der Freigabe) NOCH EINMAL beim Senden — sonst zurück in den Entwurf (`AUTOMATIK_AUS`).
- Neue Leitplanke = Feld im Eingang von `reiheEntscheid`/`kaltGrund` + Test. Nie einen zweiten Weg bauen, der Entwürfe ohne Klick auf „freigegeben“ setzt.

## Follow-up-Regel — Nachtrag 22.12. (Anruf-Stufe, Anker am Angebot)
- **Stufen-Art `anruf`** (optional Uhrzeit, Notiz ≤ 200): am Stichtag entsteht ein CRM-Follow-up Art `anruf` über `innen('/api/crm/followup')`, Stufe → `erinnert`;
  eigener Entscheid `anrufEntscheid` (Art. 18, Werbesperre, Antwort, Angebot geschlossen, Recht entzogen → Ende; Not-Aus → warten). Eine Anruf-Stufe erzeugt NIE eine Mail;
  eine Regel braucht mindestens eine Mail-Stufe (nur Anrufe → 400).
- **Anker `ab: 'angebot:<id>'`:** Stichtage ab dem letzten `versendet[].am` bzw. `gestelltAm`; das Angebot muss gestellt sein und zum Kontakt/zur Firma gehören.
  `StichtagLage.angebotOffen` (fail-closed): angenommen/abgelehnt/ersetzt/gelöscht → Regel endet ohne Versand.
- **Karte gilt über den Tag hinaus:** sie trägt ihren Anker (`_anker`), die Regel übernimmt genau die gezeigten Daten; 409 nur, wenn ein gezeigter Stichtag vorbei ist.
