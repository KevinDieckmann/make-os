# Bereichsregeln `lib/finanzen`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Buchhaltung (02.11., Branch `buchhaltung`; UPDATES.md 02.11., „Was ist neu“ u-2026-11-02-24)
Kevin 02.11.: „die komplette Buchhaltung in der App sauber machen“ — Malin soll online nur durchklicken. Finanzen › Buchungen (Privat und Business, EINE
`BuchungenView`) = Arbeitsliste: Filter, Seiten, Mehrfachauswahl, je Buchung Kategorie/Notiz/Gesellschaft/Rechnung/Mandat über `PATCH /api/state/buchungen?sicht=`
(`{op:'teil', id, stand, felder}`, 409/413), Reiter „Zu prüfen“ und „Monatssummen“, Werkzeuge (Umbuchung prüfen, Zahlung ↔ Rechnung, Regeln, Paket + CSV).
- **Regeln je Bereich** (Trennungsregel): `buchungs-regeln--<haushalt>` = Regeln der Business-Gesellschaften + eigene Kategorien, `buchungs-regeln-privat--<haushalt>`
  = alle übrigen. EINE Schreibstelle `lib/finanzen/buchhaltung/server.ts` (`regelnLaden` legt zusammen, `regelnAendern` schreibt beide in einer Sperre über
  `regelnTeilen`, Stand/409); der Kontoauszug-Import im Business nimmt nur `regelnTeilen(…).business`. Hand gewinnt (`kategorieHand`), rückwirkend nur Vorschau → Klick.
  Wächter `tests/buchhaltung-regeln-trennung.test.ts`.
- **Entnahme/Einlage statt Umbuchung** über die Rechtsart (`gegenkonto.ts`, nie kdc fest), nur bei neuen Importen automatisch. **Zahlung ↔ Rechnung** nur Vorschlag
  (`zahlung-rechnung.ts`), bezahlt nur per Klick `POST /api/rechnung {aktion:'bezahlt', id, am, buchungId}`. Export `GET /api/finanzen/buchhaltung/export` (kein DATEV).
- **Paket `make-buchhaltung-paket` v1** (`paket.ts`, `paket-vorschau`/`paket-uebernehmen`): ordnet vorhandene Buchungen zu (Gesellschaft + Konto + Tag + Betrag),
  Hand nie überschrieben, idempotent, Vorschau zuerst. Echte Pakete entstehen NUR lokal (Schreibtisch/Scratchpad), nie im Repo. Kategorien nur aus `kategorien.ts`.
- `finanzRecht: 'business'` sieht/bearbeitet nur Business-Buchungen (serverseitig, `?sicht=`); Beleg ohne Gesellschaft → 400. Konto löschen: Buchungen bleiben,
  `pruefung.geprueftVon` → „[gelöscht]“ (`tests/buchhaltung-konto-loeschen.test.ts`). Offen: Hinweis „n zu prüfen“ in Steht an/Glocke.

## Daten-Assistenten — aus Excel/BWA einfügen (09.10., Branch `daten-assistenten`, nur lokal; ONBOARDING_PLAN.md › B9 a–c; UPDATES.md)
- **EIN Leser** `lib/tabelle/einfuegen.ts` (rein; baut auf lib/finanzen/kontoauszug: Zeichensatz, Trenner, Zahlen, Daten) + Baustein `EinfuegeTabelle`
  (`components/os/ui`): Einfügen/CSV → Zuordnung (Vorschlag nur aus Begriffen) → Vorschau vom SERVER (`VorschauAntwort` mit `basis`) → Übernehmen nur mit
  der Basis (409) → Rückgängig nur Unverändertes. Nie kürzen (Grenzen → Fehler), leere Zellen ändern nichts. Neuer Assistent = Felder (`FeldDef`) + reine
  Plan-Funktion + Schreiben über den VORHANDENEN Weg — nie ein zweiter CSV-Leser, nie am Schreibweg vorbei.
- **Monatsabschluss** `lib/business/abschluss-tabelle(-server).ts` (`ABSCHLUSS_FELDER` steht nur dort): Aktionen `tabelle_*` in `/api/business` und
  `/api/privat/abschluss`, je Monat `speichereAbschluss`, Lauf `abschluss-laeufe` (Bereich getrennt). **Offene Posten** `lib/business/eroeffnung-tabelle.ts`:
  Übernahme/„bezahlt am“ = neue Fassung über `speichereEroeffnung`; `OffenerPosten.bezahltAm` → nicht mehr offen (`postenOffen`). **Mandate**
  `lib/crm/mandate-tabelle(-server).ts` + `/api/crm/mandate-tabelle`: Firma über `firmaSichern`, Mandate über `aendereCrm`+`wendeCrmAn`, Kennung `m-tab-…`,
  Gesellschaft Pflicht (nie „offen“), Rückgängig über Papierkorb → endgültig. Wächter: `tests/daten-assistenten-{rein,routen}.test.ts`.

## Kreislauf Geld (29.10., Branch `kreislauf-geld`, nur lokal; Tests `tests/kreislauf-geld-2910.test.ts`)
Kevin 29.10.: „Angebot angenommen → Mandat + Liquiplan-Posten AUTOMATISCH (mit Rückgängig), der Fall bleibt Vorschlag“ · „fällige Rate/Monatsrechnung → der
Morgenlauf legt den Rechnungs-ENTWURF an + Aufgabe ‚Rechnung prüfen & stellen‘ (Stellen bleibt Klick)“.
- **Angenommen** (`angebotAnnehmen` → `lib/crm/mandat-automatik-server.ts`): Mandat über DENSELBEN Bau wie „Mandat anlegen“ (`mandatAusDeal`), Posten über
  DIESELBE Stelle wie „Eintragen“ (`mandatLiquiplanEintragen`, auch POST /api/crm/liquiplan `anlegen`) — nur Business; idempotent; nichts bei fehlendem
  gewonnenem Deal, Gesellschaft „offen“, Art. 18/Werbesperre. Merker `rechnungswesen.kreislauf.mandatAuto`; Rückgängig `POST /api/crm/angebot
  { aktion: 'mandat-zurueck' }` nur ohne Rechnung (auch Entwurf) und ohne Fall (409 mit `grund`), nie Dienstweg.
- **Angebot mit Mandat → keine Rechnung über alle Positionen** (409 `mandat-vorhanden`, `mandatZumAngebot`); nur `nur: 'einmalig'` geht — und auch das nicht, wenn das Mandat den Einmalbetrag selbst abrechnet (einmaliges Honorar, Raten/Zahlplan → 409 `mandat-rechnet-einmal`).
- **Morgenlauf „Rechnungen vorbereiten“** (`rechnungenVorbereiten`, lib/finanzen/rechnung/kreislauf.ts; Regeln rein in `kreislauf-regeln.ts`): je aktivem Mandat
  (Gesellschaft gewählt, `finanzFirmaFuer`) höchstens EIN Entwurf je Lauf über `entwurfNeu` (quelle mandat) + Aufgabe `rv-<mandat>-<monat>`; Raten/Zahlplan und
  Monatshonorar (monatlich), nie Tagessatz/Quartal/einmalig ohne Zahlplan; erst ab dem Monat NACH dem ersten Lauf (`vorbereitenAbMonat`, Kevin 29.10.), je Mandat und Monat
  einmal (Merker — ein gelöschter Entwurf kommt nicht wieder). Stellschraube `POST /api/rechnung { aktion: 'vorbereiten', an }` (Vorgabe an).
- **Bezahlt/Storno schließen Mahnaufgaben** (`nachRechnungBezahlt`/`nachRechnungStorniert`, alle Storno-Wege); Ereignisse `rechnung-storniert`,
  `rechnung-ueberfaellig` (Morgenlauf, je Stufe einmal, nur frisch ≤ 7 Tage), `angebot-abgelaufen` (in `ablaufNachziehen`); Rechnungs-Ereignisse tragen die
  Arbeits-Marke über `rechnungEreignisBereich`. Kontoauszug: nach dem Übernehmen „Als bezahlt vermerken“ (`bezahltVorschlaege`, Weg der Rechnungsansicht).
- **Raten nach dem Mandatsende** bleiben im Soll (`mandatPosten`, auch beendet); abgerechnete Raten VOR dem laufenden Monat fallen weg. Liquidität zeigt
  „n Mandate nicht im Liquiplan“ (`mandateNichtImLiquiplan`).
- **Kreislauf-Rest (31.10., Branch `paket-kreislauf`; Tests `tests/kreislauf-rest-3110.test.ts`):** WAS fällig ist, sagt NUR `vorbereitenFaellig` (kreislauf-regeln.ts;
  `vorbereitenMonate` = nur die Monate) — Art `monat` · `rate` · `quartal` (EIN Entwurf je Quartal im Rhythmus des Mandats ab Beginn, `entwurfNeu({ quartal: true })`,
  Leistungszeitraum über die Monate; ein Quartal mit gestelltem Monat fällt ganz weg) · `einmalig` (einmaliges Honorar ohne Zahlplan: EIN Entwurf zum Beginn) · `tag`
  (erst nach dem Leistungsmonat; Tage = erfasste Zeit des Mandats ÷ `stundenJeTag` (Vorgabe 8, `kreislauf.vorbereiten.stundenJeTag`), `tageAusZeit` Vierteltage,
  `entwurfNeu({ tage, tageHinweis })`; ohne Zeit KEIN Entwurf, nur die Aufgabe mit Hinweis). Eine Rechnung über mehrere Monate deckt jeden davon (`rechnungsMonate` in
  regeln.ts → `abgerechneteMonate`, `rechnungFuerMonat`, Knopf `imMonat`). **Einmalposten eines gemischten Angebots** (Mandat rechnet NICHT selbst einmal ab): je Zahlung
  nach `einmalZahlungen` (Raten · Anzahlung/Rest über `restMonat` · sonst ganz zum Mandatsstart) EIN Entwurf `nur: 'einmalig'` + `rate` (feste Kennung
  `einmalRateRechnungId`, ganz = `einmalRechnungId`; die Rechnung über ALLE Einmalposten deckt jede Rate), Positionen anteilig `einmalTeilPositionen` (Summe exakt),
  Merker `<mandat>|e:<angebot>:<nr>`, Aufgabe `rve-…`. Je Mandat und Lauf höchstens ein Honorar- und ein Einmalposten-Entwurf; alles erst ab `vorbereitenAbMonat`.
  **Selbstständigkeit:** die Automatik trägt auch Mandate einer Privat-Arbeits-Einheit in den Liquiplan ein (`privatArbeitsEinheit`, Posten mit ihrer Firma);
  `/api/crm/liquiplan` gibt einem Konto „nur Business“ weder diese Mandate noch Posten einer Privat-Firma, Schreiben darauf → 403. Offen: die Liquidität plant ein
  Quartals-Mandat mit EINEM Monatsbetrag je Quartal (`hauptPosten`), die Quartalsrechnung sind drei Monate — Kevins Entscheidung.

## E-Rechnung (31.10., Branch `paket-erechnung`, nur lokal; Kevin: „E-Rechnung — heute fertig“)
- **Ausgang:** `lib/finanzen/erechnung/cii.ts` `ciiXml(…, 'en16931' | 'xrechnung')` = EINE Stelle für die CII-XML (EN 16931/„COMFORT“) aus DENSELBEN Daten wie das PDF
  (Summen über `rechnungSummen`, Kategorien S · AE (§ 13b, VATEX-EU-AE) · E (steuerfrei, § 19), Storno = 381 mit positiven Beträgen + BT-25/26, Anrechnung = negative Menge,
  Rabatt = Positionsabschlag). Beim Stellen/Storno legt `eRechnungEinbetten` (lib/finanzen/rechnung/server.ts) sie über `belegPdf(…, { vorSpeichern })` als `factur-x.xml`
  (AF /Alternative, XMP mit fx-Schema) in die PDF — Hash/Festschreibung über die neue PDF; Kennzeichen `Rechnung.eRechnung: 'zugferd'` (nur Server). Altrechnungen bleiben unverändert.
  **Keine PDF/A-3-Behauptung** (Standardschriften nicht eingebettet, kein OutputIntent — bräuchte @pdf-lib/fontkit + ICC). `Gesellschaft.eRechnungAus` (Vorgabe an) = nur die PDF.
- **Pflicht:** `pflichtFehlt` kennt Ländercodes (`landCode`, lib/finanzen/erechnung/land.ts) und Reverse Charge ohne Absender-USt-IdNr.; dazu Sicherheitsnetz `en16931Luecken`
  (lib/finanzen/erechnung/pruefen.ts) vor dem Festschreiben (nur Stellen; ein Storno geht immer, notfalls ohne XML). Neue Pflichtangaben dort — nie eine zweite Prüfung bauen.
- **XRechnung:** `GET /api/rechnung?xrechnung=<id>` (`rechnungXRechnung`): aus der eingebetteten XML (Profil + Leitweg umgeschrieben), sonst aus dem Datensatz nur bei unverändertem
  Absender; Pflichtfelder `xrechnungLuecken` → 409 mit Liste. Leitweg-ID: `RechnungEmpfaenger.leitwegId` (Entwurf) bzw. `Zahlungsdaten.leitwegId` der Kundenfirma.
- **Eingang:** `/api/beleg` liest ZUGFeRD-PDF (`eingebetteteXml`, zlib mit Größengrenze) und reine XML (CII/UBL) OHNE Modell (`eRechnungLesen` → `belegAusERechnung`, Richtung über die
  eigenen Gesellschaften). Fremde XML NUR über den sicheren Leser `lib/finanzen/erechnung/xml.ts` (keine DTD/Entitäten, 2 MB, Tiefe 64, linear) — nie einen anderen Parser.
- Kein offizieller Validator offline: einmal mit KoSIT-Validator (XRechnung) bzw. Mustang/FNFE-Validator (ZUGFeRD) prüfen lassen. Hinweis, keine Steuerberatung.
  Tests `tests/erechnung.test.ts`, `tests/erechnung-route.test.ts`.

## Finanzplanung jetzt (27.09., nur lokal)
- **Speicher:** EIN Dokument je Haushalt `finanzen-plan--<haushalt>` (Kevin + Malin = ein Haushalt), Zugang nur über `haushaltVon`; Startbestand kommt per Upload (`POST /api/finanzplan/import`, ersetzen nur ausdrücklich) — echte Zahlen nie im Repo, nie in Tests.
- **Routen:** `GET /api/finanzplan` (ETag, `dokument: null` ohne Startbestand) · `?nur=kennzahlen` (verdichtet, für Manni/Startfläche) · `PATCH { basisStand, ops }` — Operationen mit Pfaden (`/plan/<zeile>:<monat>`, Listen `id=…`, `/-` anhängen, fehlendes `neu` entfernt), Prüfung und Schreiben in EINER Sperre, 409 mit aktuellem Dokument bei fremdem Stand (`lib/finanzen/plan/{operationen,speicher}.ts`).
- **Rechenkern:** `lib/finanzen/rechenkern.ts` (Kevins v3, **geändert am 02.10. auf Kevins ausdrückliches Wort — siehe „Kern-Umbau 02.10.“ unten**) ist DIE eine Wahrheit der Rechnung — nie daneben rechnen; Steuern/Netto sind Näherungen (im UI „Hinweis, keine Steuerberatung“). Monat 1 = Okt 26, Historie Jan–Sep 26.
- **Oberfläche:** `/os/finanzplan` (`components/os/finanzplan/`, Eintrag in `EIGEN` unter Agenten): Blatt mit Excel-Bedienung, Wer-Strich aus den CRM-Teamfarben, Rückgängig lokal als Gegenoperation, Verbergen, Meldung nach jedem Speichern. Regel „merken“ (`/regeln/<empfänger>`) wirkt rückwirkend und ist nicht rückgängig-fähig. **Mehrere Blatt-Tabellen auf einer Seite (08.10. abends):** die Tastatur gehört nur der aktiven Tabelle — Regel NUR in `components/os/finanzplan/tastatur.ts` (`blattAnmelden`/`blattAktivieren`/`tasteGilt`/`blattTaste`, Wächter `tests/finanzplan-tastatur.test.ts`); neue Tastatur-Hörer im Finanzplan nie am Fenster ohne diese Prüfung.
- **Regeln:** Änderungen nur als Operationen (nie das Dokument zurückschreiben), Protokoll und Zellen-Meta schreibt der Server, `wer` = Speichername des Kontos. Plan/Stand/Abweichungen: `FINANZPLANUNG_JETZT.md`.
- **Szenario-Baukasten (27.09. abends):** `lib/finanzen/szenarien.ts` löst Bausteine (Umsatz = Produkt × Kunde × Preis × Menge × Rhythmus × Start × Laufzeit × Zahlungsziel; Kosten = Stelle/Software/Miete/Rate) und Szenario-Annahmen in Monatsreihen (`Zusatz`) auf und füttert den Kern — der Kern addiert nur, ohne Zusatz rechnet er wie bisher (nie im Kern interpretieren). Speicher: `planszenarien[]` + `arbeitsplan` im Plan-Dokument (Operationen wie sonst; fehlen sie, gilt der reine Treiber). `rechne()`/`kennzahlenVon()` rechnen immer mit dem Arbeitsplan. Produkte sind die eine Quelle der Umsatzbausteine (`lib/finanzen/produkte.ts`, nur lesen; `Leistung.preis.basis`, `laufzeitMonate`, `aufwand` in `lib/crm/typen.ts`); Route `GET /api/finanzplan/vorschlaege`. Navigation: seit 08.10. abends Blätter mit Abschnitten (Abschnitt „Finanzen in zwei Ebenen“ › Blätter der Planung zusammengelegt), alte `?u=` lösen weiter auf.
- **Kern-Umbau 02.10. (Kevin entschied ausdrücklich, den Rechenkern zu ändern — die Regel „Namen/Formeln unverändert bis Kevins Wort“ ist für genau diese vier Punkte aufgehoben; alles andere im Kern bleibt unter dieser Regel):** (1) **Ertragsteuern einzeln** statt EINER Quote — `lib/finanzen/ertragsteuer.ts` (rein, `neuerSteuerrechner`/`jahresSteuer`): Kapitalgesellschaften (MAKE Innovation GmbH, KD Ventures; Rechtsform aus `lib/finanzen/steuern.ts`) rechnen Körperschaftsteuer 15 % + Soli 5,5 % auf die KSt + Gewerbesteuer (Messzahl 3,5 % × Hebesatz), einfacher Verlustvortrag, Zahlung im Folgejahr oder Vorauszahlung je Quartal; KD Ventures hat eine eigene Rechnung im Monatsraster (laufendes Ergebnis aus Bausteinen; die pauschale Steuer auf den Ausstieg kommt zusätzlich, der Ausstieg selbst ist nicht noch einmal KSt/GewSt-pflichtig); Einzelunternehmen: Gewerbesteuer mit Freibetrag 24.500 € und Anrechnung nach § 35 EStG (Faktor × Messbetrag, gedeckelt). USt bleibt Durchlauf. (2) **Selbstständigkeit mit eigener Monatsachse** (`rechneSelbstAchse` → `MonatSelbst`, `Zusatz.kdc*`): Umsatz/Kosten aus ihren Bausteinen und aus Sachkosten-Zeilen mit `einheit: 'selbststaendigkeit'`, eigenes Konto (Start `selbst.kontoStart`), USt-Durchlauf, Entnahme → Privat; Bausteine ohne Zuordnung bleiben bei MAKE. `rechneMit()` liefert `kdc` neben `ug`/`pr`; `auswertung`, `kennzahlen`, `zielStaende`, `zahlungskalender` nehmen es als letzten Parameter. (3) **Einkommensteuer der Selbstständigkeit** nach Grundtarif (`estTarif`, Eckwerte einstellbar, Vorgabe 2026; `est2026` bleibt als Kurzform) auf das Ergebnis minus Vorsorge/Sonderausgaben — keine privaten Einkünfte aufaddiert (der Kern kennt nur Netto-Beträge) — **seit finanzplan-5 (05.10.) überholt: EINE Einkommensteuer mit dem Gehalt, siehe unten**. (4) **`ruecklage5a` und `notgroschenMonate` gelöscht** (Typ, Säuberer, Oberfläche, Tests); `pruefeDokument` ignoriert sie beim Lesen. **Kevins Zusatz „alles anpassen, damit ich selber spielen kann“:** jeder neue Parameter ist ein Feld mit Vorgabe, nie eine Konstante — KSt-/Soli-Satz, Messzahl, Hebesatz, Freibetrag, Anrechnungsfaktor, Verlustvortrag an/aus, Zahlweise, Zahlmonat, Tarif-Eckwerte (je Gesellschaft, `FinanzDaten.steuern[ort].zeilen/param`), Steuer auf den Ausstieg und Entnahme-Regel (je Szenario, `PlanAnnahmen.exitSteuer/entnahme/steuern`). Leer = Vorgabe (`steuerParameter()` setzt sie ein; der Hebesatz der Vorgabe wird aus dem früheren Gesamtsatz `annahmen.steuerUG` abgeleitet, damit bei unveränderten Eingaben dieselbe Gesamtquote herauskommt), Oberfläche: Karte „Welche Steuern gelten?“ (`SteuerKarte`, Felder aus `steuerFelder()` mit grauem Platzhalter und „zurücksetzen“, Bereich „ganzer Plan“ oder „nur Arbeitsplan“, im Baukasten je Szenario). Neue Steuer-/Kern-Parameter immer so bauen (Feld in `steuerFelder`, Test „geändert wirkt, geleert = Vorgabe“ in `tests/kern-steuern.test.ts`). Näherungen und Vorher-Nachher-Bericht: `FINANZPLANUNG_JETZT.md` › „Kern-Umbau 02.10.“. Regressionswächter: `tests/finanzplan-regression.test.ts` (Gold aus dem alten Kern c83cb1f in `tests/fixtures/kern-vorher-gold.json`).

- **Jede Zahl bearbeitbar, Formeln fest — Handwert-Schicht an EINER Stelle (04.10., Kevins Wort):** Jede gerechnete Zahl des Finanzplans ist
  von Hand überschreibbar. Ein Handwert ist `plan["<kennung>:<monat>"]` (Monat 0 = ohne Monat), der Kern liest ihn NUR über `hand()` in
  `lib/finanzen/rechenkern.ts` (Steuern über das `hand`-Argument von `neuerSteuerrechner`); Kennungen, Namen und „wirkt auf“ stehen NUR in
  `HAND_FELDER` (`lib/finanzen/handwerte.ts`). Die Formeln bleiben unverändert (Regel „Namen/Formeln unverändert bis Kevins Wort“ gilt weiter);
  ohne Handwert rechnet der Kern bit-genau wie vorher — Summen mit Handwert wirken nur über ihre Abweichung (ohne Handwert genau 0).
  **Neue gerechnete Größe = Eintrag in `HAND_FELDER` + `h('<kennung>', m, …)` im Kern + Zeile mit `edit: '<kennung>'` im Blatt** (je Blatt jede
  Kennung höchstens einmal; Minus-Zeilen mit `minus: true`); Test „Handwert = Formelwert ändert keine Zahl“ läuft automatisch über alle Kennungen.
  Schreiben nur über die Operationen (`/plan/…`, Zahl, Monat 0 … Planlänge, `GRENZE_PLAN_ZELLEN` → 413). Gestellte Rechnungen sind keine Handwerte
  (`rechnungSchutz` bleibt). Nachtrag 04.10. (Kevins Antworten): Handwert nur in einem Szenario = `plan["<kennung>@<szenario>:<monat>"]`, Vorrang
  Szenario › alle › Formel, nur über `planMitSzenario` (rechneMit); Umsatz-Summe von Hand zieht den Eingang mit (Zahlungsziel-Vorgabe des
  Arbeitsplans, `Zusatz.umsatzZiel`); Steuer-Handwerte wandern in die Quartals-Vorauszahlungen. Details: `FINANZPLANUNG_JETZT.md` › „Jede Zahl bearbeitbar“.

- **Finanzplanung unter Finanzen › Privat und › Business (05.10., Kevin: „Bei Business kann ich niemals auf Privat gehen … Privat kann
  Business sehen, aufrufen und bearbeiten, aber nicht umgekehrt.“):** EINE Komponente `Finanzplan({ bereich, eingebettet })` als Reiter
  „Finanzplanung“ in `FinanzenView` (`/os/finanzen?s=finanzplanung&space=privat|business&u=…`). Der Business-Bereich fragt `?sicht=business` an —
  der Server liefert dann für JEDEN nur `businessSicht(d)` und lehnt Privat-Pfade mit 403 ab (`wirksameSicht` in `lib/finanzen/plan/sicht.ts`;
  Sicht-Entscheidung). Zusätzlich die Rechte-Entscheidung aus dem Konto (`planZugangFuer`, `finanzRecht: 'business'` → nie Privates, auch nicht
  mit `?sicht=privat`, kein Haushaltszugang). Privat-Bereich = alles inkl. Business (bearbeitbar). Je Bereich eigenes Planszenario
  (`FinanzDaten.bereiche`, `arbeitsplanFuer`/`mitBereich`), eigene Blatt-Ansicht (Browser), eigene Lage-Kennzahlen. Wächter:
  `tests/finanzplan-sicht.test.ts`, `tests/finanzplan-bereiche.test.ts`.
- **Formel-Prüfung 05.10.:** Prüfstand `tests/finanzplan-pruefstand.test.ts` rechnet einen erfundenen Plan unabhängig von Hand nach (Plan:
  `pruefPlan()` in `tests/fixtures/finanz-plan.ts`) — bei Formel-Änderungen dort einen Fall ergänzen; `tests/finanzplan-ansichten.test.ts` prüft
  die Seiten gegen dieselben Zahlen. Funde und offene Fragen: `FINANZPLANUNG_JETZT.md` › „Formel-Prüfung 05.10.“.
- **finanzplan-5 (05.10., Kevins Wort): Selbstständigkeit gehört zu Privat, EINE Einkommensteuer, Darlehen mit Geber/Nehmer.** Business in der
  Finanzplanung = nur `ug` + `kdv` (Sicht-Filter `businessSicht`/`businessPfadErlaubt`: `kdc.*`, `ab.*`, `selbst`, Selbstständigkeits-Zeilen/-Bausteine/
  -Posten/-Buchungen, `steuern.kdc`, Entnahme → privat; Unterseite `selbst` unter Privat). Die Kennungen bleiben (`kdc`, `selbststaendigkeit`,
  Handwert-Schlüssel) — es ist eine Sichtfrage, kein Datenumzug. Einkommensteuer: `lohnJahre` (Gehalt 1 aus `ug.kevin` + `selbst.lohnVorPlan`,
  bei Zusammenveranlagung auch Gehalt 2, minus Pauschbetrag) → `jahresSteuer` Differenzmethode (Tarif(Gewinn + Lohn) − Tarif(Lohn), Verlust mindert
  die Steuer aufs Gehalt, GewSt-Vortrag getrennt); 2026 beginnt mit dem Abschluss-Gewinn Jan–Sep (`vorab` im Steuerrechner, `rechneSelbst(d, f, lohn)`),
  bezahlt im Zahlmonat 2027 minus `selbst.estVorausgezahlt`. Ohne Gehalt/Abschluss/Darlehen rechnet der Kern bit-genau wie vorher
  (`tests/finanzplan-umzug-selbst.test.ts` gegen `tests/fixtures/finanzplan5-vorher.json` aus 4efe90a2). Darlehen: `FinanzDaten.darlehen[]`
  (`lib/finanzen/darlehen.ts`, Kern `darlehenFluesse`), das alte `annahmen.darlehenKevin` hat seit 5b den Geber „außerhalb des Plans“ (siehe unten);
  `selbst.darlehenAnUG` zählt nicht mehr. Ankermandat ohne USt ist Absicht (Kommentar im Kern). Fragen an den Steuerberater: `FINANZPLANUNG_JETZT.md` › „Fragen an Jörg“.
  Business-Index/Cockpit, Steuern-Bereich, Spaces und Liquiplan führen `kdc` weiter als Business — offen, Kevins Entscheidung.
- **finanzplan-5b (Gegenprüfung 05.10., Kevin: „wirklich sauber“) — Regeln:** Funde und Status: `FINANZPLANUNG_JETZT.md` › „Gegenprüfung
  finanzplan-5“; Wächter `tests/finanzplan-gegenpruefung.test.ts` (Abschnitt f). (1) **Business schreibt nur über `schreibeAlsBusiness`**
  (`lib/finanzen/plan/business-schreiben.ts`): Pfad-Regeln (`businessPfadErlaubt`, nie ganze gemischte Objekte/Listen) UND Vergleich des privaten Teils
  (`privatTeil`) vor/nach dem Anwenden → 403. Neuer Wurzelschlüssel in `FinanzDaten` = Zeile in der Wächter-Tabelle und, wenn privat, in `privatTeil`
  (der Test „deckt jeden Wurzelschlüssel ab“ wird sonst rot). Operationen sind nur `{ pfad, neu }` — `op`/`from` → 400. (2) **Protokoll:** bei `…/-`
  schreibt der Server `eintrag` (Kennung); die Business-Sicht prüft den Eintrag, ohne Kennung nie. (3) **Handwert-Bedeutungen:** ändert sich die
  Bedeutung einer gerechneten Größe, `KERN_STAND` erhöhen und die Kennung in `BEDEUTUNG_NEU_FP5` (lib/finanzen/handwerte.ts) aufnehmen — alte Werte
  wandern beim Lesen nach `handAlt` (nicht gerechnet), Privat › Selbstständigkeit zeigt „übernehmen“/„verwerfen“. (4) **Darlehen:** Altdarlehen
  (`darlehenKevin`) mit Geber außerhalb des Plans; Handwert auf einer Seite → die Gegenseite folgt dem Handwert (anteilig); Monate außerhalb des
  Plans → 400 (nie klemmen); Business-Name bei privater Seite „Darlehen (privat)“. (5) **Steuer:** eigener GewSt-Vortrag in beiden Pfaden; § 35 mit
  Ermäßigungshöchstbetrag; `estJahre` nutzt DENSELBEN Steuerrechner wie die Achse (`selbstSteuerrechner`, `Steuerrechner.jahre()`) — nie eine zweite
  Steuerrechnung daneben. (6) **Kennzahlen** je Bereich mit dessen Arbeitsplan (`arbeitsplanFuer`). (7) Neue optionale Felder: `kernStand`, `handAlt`,
  `selbst.lohn2VorPlan` (Gehalt 2 Jan–Sep, nur bei Zusammenveranlagung), `Aenderung.eintrag`. **Rückweg nur mit Sicherung** (UPDATES.md).

## Haushalt → Finanzplanung (31.10., Branch `paket-haushalt`; FINANZPLANUNG_JETZT.md)
Kevin 31.10.: „Haushalt → Finanzplan — heute fertig“ (ROADMAP_Q4 Lücke 2, R4: „Der Haushalt führt das Ist; die Finanzplanung liest daraus.“)
- **EINE Stelle** `lib/finanzen/plan/haushalt-bruecke.ts` (rein) legt beim LESEN der Privat-Sicht (`ladeFinanzplan` → `mitHaushaltLesen`) Ist-Buchungen (`hhb-…`,
  Einordnung über `einordnen`), Fixkosten (`sockel` → Zeile „fix“ `p.b.hhf-…`) und Kredite (Schuld `hhs-…` + Rate `p.d.hhk-…` bis schuldenfrei) aus den Haushaltsbeständen
  dazu — nie gespeichert, Rechenkern unverändert (nur zwei optionale Typfelder). Kontostände kommen weiter aus dem Konten-Register (`kontenIst`, nur gekennzeichnet).
- **Handwert gewinnt:** eigene Zeile/Schuld gleichen Namens, Regel auf eine eigene Zeile, Monatswert von Hand (`plan["p.b.hhf-…:<m>"]`), Monat mit eigenen Buchungen.
- **Schalter** `haushaltBruecke: { an }` (Op `/haushaltBruecke`, Antwort `nachladen`): fehlt = Altbestand, alles wie vorher + Vorschau vorher/nachher
  (`haushaltQuelle.vorschau`, Karte `components/os/finanzplan/HaushaltBruecke.tsx`, „Übernehmen“/„Nicht verwenden“); neue Dokumente beginnen mit `an: true` (`importieren`).
- Lesefeld `haushaltQuelle` (Zustand, Zeilen/Schulden → Weg in den Haushalt, `vonHand`, Umfang) — Haus-Zeichen an Zeilen (Blatt), Kredite nur lesbar (Fällig & Schulden),
  Buchungen ordnet Monat immer über „merken“ zu. Schreibschritte auf Haushalts-Kennungen → 400 (`istHaushaltKennung`, auch in ganzen Listen).
- **Trennung:** nur Privat-Sicht; `businessSicht` entfernt Schalter + Quelle (Zeilen/Schulden/Buchungen sind privat), Schalter in `NUR_PRIVAT`/`privatTeil` (Business 403).
  ETag umfasst Haushalt-Buchungen/-Stamm/-Schulden + Tag. Leser ohne Privat-Bedarf (Steuern, Lichtfäden, Vorschläge) rufen `ladeFinanzplan(h, { mitHaushalt: false })`.
- Neue Haushaltsgröße für die Planung → in `uebernahme` + Test (`tests/finanzplan-haushalt-bruecke.test.ts`), nie in einer Ansicht.

## Nachträge aus „Doku“
- **Haushaltsfinanzen (24.09.2026): Malins MAKE.ORGA zieht nach MAKE OS.**
  Zahlen = Privat | Business | Gesamt. Logik in `lib/finanzen/haushalt/`
  (Cent, EINE Einordnung `einordnung.ts`, Monate über `monat.ts` — nie
  `new Date(...).toISOString()` für Monate). Zugriff nur über
  `haushaltVon(req)` (Konto.haushalt, setzt nur der Inhaber; kein Rückfall
  auf „kevin“). Privat zählt in keiner Business-Rechnung
  (`istPrivatPosten`/`nurBusiness` in `liquiditaet.ts`). Manni: Haushalt NUR
  über `blockHaushalt` in Gespräch/Morgen/Empfang, nie in `gatherBrain`.
  Test-Haushalt „test“ für Fotos, echte Prüfdaten nur in `.data/pruefdaten/`.
  Umzug: `app/api/haushalt/umzug`, Einfrieren: `docs/make-orga/`.
  Fixkosten (27.09.): ein Posten = die Ausgaben-Buchungen eines Empfängers; Bearbeiten/Umstufen fix↔variabel = EIN Patch mit Stand
  je Zeile, nur dieser Posten (Empfänger-Regel nur per Häkchen); `Turnus` hat fünf Werte (`TURNUS_REIHE`, `turnusName`), „Rhythmus
  unklar“ endet mit `turnus_geklaert` auf den Buchungen (`rhythmusVorschlag` rein); Budget je Kategorie zählt nur variable Ausgaben;
  Schreibfehler des Patch-Wegs kommen immer als JSON mit Text (Route + `patchen`), die Oberfläche zeigt sie an der Zeile.
- **Head of Finance (24.09.2026): der Finanzagent auf allem.** `lib/finanzen/chef/`:
  `finanzbild.ts` rechnet ALLES deterministisch (Business, Haushalt nur mit
  Zugang, Brücke, Steuertermine, Hinweise); das Modell ordnet nur ein
  (`prompt.ts`, 5 Modi, JSON-Schema). `pruefer.ts` prüft jede Zahl, Quelle,
  Frist + Vollzug/Anlageprodukte → eine Korrekturrunde. Er bewegt nie Geld:
  Vorschläge → Freigabe-Liste (`stand.ts`, Dedup) → angenommen = Aufgabe
  (privat ohne Beträge, Tag „haushalt“). Takt über `plan.ts`/`takt.ts`, ein Lauf
  je Haushalt gleichzeitig; Haushalts-Ergebnisse in Warteschlange/Agenten-Log
  nur als Zähler. Speicher: `finanzchef` (Business) · `haushalt-chef--<h>`.
- **Eine Kasse (24.09.2026).** Business-Kasse = Summe der Firmenkonten
  (`geschaeftsKasse`/`mitKasse` in `finance-data.ts`); `finance.cash` nur
  Rückfall. Rest-Monate ab heute (Berlin). Keine zweite Runway-Formel bauen.
