# Bereichsregeln `lib/fulfillment`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Fulfillment (10.10., Konzept `FULFILLMENT_KONZEPT.md`; Seite Produkte & Mandate › Fulfillment, `WEG.fulfillment`/`WEG.fall`)
### C0 — Fundament (Branch `fulfillment-c0`; UPDATES.md)
- **Fünf NEUE Bestände, alle Business** (`IN_BUSINESS`): `fulfillment--<h>` (Vorlagen: Prozesse, Bausteine, Einstellungen), `fulfillment-faelle--<h>`, `fulfillment-kunde--<h>`,
  `fulfillment-dossiers--<h>`, `fulfillment-personen--<h>`, dazu der Datei-Ordner `fulfillment-unterlagen` (verschlüsselt über `bildAblegen`). Nichts wird beim Lesen angelegt; Grenzen → 413, nie kürzen.
  Typen/Säuberer/reine Regeln/neutrale Muster (Hochhaus, Paket-Gerüste, Onboarding-Checkliste, Rituale, Playbook-Gerüst) unter `lib/fulfillment/`; Orte → `WEG` in `orte.ts`.
- **Adressen** nur über `WEG.fulfillment(u?)` · `WEG.fall(mandatId, r?)` · `WEG.dossier` (`lib/fulfillment/adresse.ts`): die Seite ist `/os/mandate/fulfillment` (Segment „Fulfillment“ in
  Produkte & Mandate, kein eigener Leistenpunkt; in der Schnellsuche einzeln) mit den Bereichen Prozesse · Bausteine · Onboarding · Analysen · Kreislauf · Visualisierung; ein Fall hat die Reiter
  Überblick · Ablauf · Wert-Konto · Menschen & Entscheidungen · Takt · Kunde & Reports · Analyse. Tor `fulfillmentZugang` (Business only, `?space=privat` 403, Dienstweg schreibt nie) bzw.
  `personenteilZugang`; öffentlich nur `/kunde/kl-…` (Abschnitt C2). Register: Routen-Modul `fulfillment`, Speicher mit Angaben, Art. 15/17, Löschfristen, VVT, Stapel-Art `fulfillment`, Morgenlauf-Schritt.
### C1 — Prozesse, Bausteine, Fall, Onboarding, Takt, Wert-Konto, Wirkung, Cockpit (Branch `fulfillment-c1`; UPDATES.md)
- **Rein, EINE Stelle je Regel** in `lib/fulfillment/prozesse/`: `vorlagen-anwenden.ts` (Vorlagen-Ops mit Stand: `aus-muster` idempotent über Marken
  `muster:<id>`, `knoten`/`knoten-weg`/`knoten-rang`, `uebergang`, `baustein`, `recht-geprueft`, `urheber-geprueft`, `ritual`, `zuordnung` nur Paket-Vorlagen,
  `einstellungen` (ohne Kunden-Link und Puls-Schwelle → 400 mit Hinweis; der Schalter nur über `POST /api/fulfillment/kunde`, Abschnitt C2), `onboarding-aus`; Struktur: eine Wurzel, ≤ 5 Ebenen, Ebene 5 nur Baustein-Verweis, Übergänge nur im
  Ablauf und auf derselben Ebene) · `import.ts` (Bausteine `vorlagen: […]` und Abläufe je `stufen`/`uebergaenge`; Kennungen `fb-imp-<quelle>`/`fp-imp-<titel>`,
  unbekannte Felder egal, nie Links/Quellenverzeichnis/Instanzwerte, nur LEERE Felder ergänzen außer „Import nehmen“, Rückgängig 30 Tage, Vorschau-Kennung
  mit Bestands-Stand → 409) · `fall.ts` (Start = Kopie der Vorlage + 8 Onboarding-Schritte `fk-ob-*` im Knoten „Onboarding“ + 4 Befähigungs-Kriterien;
  Fall-Ops alles oder nichts; `fk-ob-*` und Schritte mit Freigabe nie von Hand „erledigt“; Vorlagen-Diff, Übernehmen entfernt nie) · `onboarding.ts`
  (Onboarding ABGELEITET, nie gespeichert: `onboardingStand`, `fallWirksam`; Willkommens-Uhr 24 h; Vorlage = Baustein `mail` mit Schlagwort `willkommen`
  (+ `du`/`sie`)) · `wert.ts` · `rituale.ts` (nur Vorbelegung des VORHANDENEN Kalender-Dialogs, kein neuer Kalender-Schreibweg) · `landkarte.ts`/`ablauf-bild.ts`
  (Lage rechnen; die Zeichner in `components/os/fulfillment/prozesse/Zeichnung.tsx` rechnen nichts; < 720 px Liste) · `cockpit.ts` · `kennzahlen.ts` · `wirkung.ts`.
- **Baustein-Marken als Schlagworte** (der C0-Säuberer kennt keine Felder dafür): `nur-intern` (nie an Kunden: Kunden-Ansicht, Report, Wirkungsbericht,
  Export — `kundeSichtbar` dann immer false), `pruefen-vor-verkauf` bzw. `urheberPruefen` (Prüfvermerk als Marke `urheber-geprueft:<id>`), `rechtPruefen` ohne
  `rechtGeprueft`. Jeder Weg zum Kunden fragt NUR `fuerKundenFrei(b, datei)` bzw. für Knoten `kundenGesperrt(bausteine, datei)` (streng: jede offene Marke sperrt;
  lib/fulfillment/prozesse/bausteine.ts). Messe-Nachfasstakt `MESSE_NACHFASS_TAGE` (1, 3, 7, 14, 30): wird „Während der Messe“ erledigt, bekommen die Schritte
  des nächsten Geschwisters `faelligAm` = Erledigt-Tag + `dauerTage` (`fallAnwenden`, gesetzte bleiben).
- **Prüf-Funde 11.10. (Branch `fix-fulfillment`, UPDATES.md):** Fortschritt = erledigte BLÄTTER ab Ebene 2 (jede Ebene gleich), das Playbook-Formular
  `fk-obf-playbook` folgt seinem Schritt (`fallWirksam`); der Schritt misst nur das Playbook (`KundeKurz.playbookProzent`). Bestandsmandate: erster Morgenlauf mit
  Business-Mandaten setzt nur `MARKE_FULFILLMENT_SEIT`; `istBestand` (vor dem Stichtag und > 14 Tage) → Kandidat `bestand` ohne Vorschlag/Glocke/Uhr, im Fall
  läuft die 24-h-Uhr ab Start. GET-Routen filtern Mandate einer Privat-Einheit (`istBusinessGesellschaft`, auch Fälle, deren Mandat privat wurde; `/fall`,
  `/wirkung` → 404; seit 25.10. nur noch Privat OHNE Arbeit — die Privat-Arbeits-Einheit bekommt Fulfillment, Abschnitt „Bereich je Einheit“ › Teil 3) und schreiben `leseZugriff(req, 'fulfillment')`. Ablauf-Import vergleicht über `vorlageAus` + sortierte Schlüssel; Rückgängig hebt die
  Fassung und lässt Bausteine stehen, die ein Fall nutzt. Aktive Inhalte (Makros, `embeddings/` außer OOXML, ActiveX, externe Verweise außer Hyperlinks, PDF-JS/
  Launch/Anhänge außer E-Rechnung-XML/OpenAction-Aktionen) → 415 über `aktiveInhalte` (lib/dateien/aktive-inhalte.ts, Kunden-Upload UND Aufgaben-Ablage).
- **Server** `fall-server.ts` (EINE Schreibstelle der Fälle; `ziel-neu` legt das Ziel am Mandat an; Nachzug ins CRM: Phase nur vorwärts,
  Lieferobjekte über `treppeSchreiben`, Ist-Wert) und `server.ts` (`fallLesen` liefert den wirksamen Fall, Cockpit, `ffKennzahlenFuerIndex` → null ohne Fall,
  Morgenlauf-Vorschläge Onboarding/Nachsorge über den Stapel, Fristen, Art. 15). Fall nur für Mandate mit Fulfillment (`istFulfillmentMandat` — Business und seit 25.10. die
  Privat-Arbeits-Einheit; sonst 400). Messwerte trägt nur das Team ein.
- **Routen** `/api/fulfillment` (GET Übersicht, `?nur=kurz` für Einhänger, `?baustein=`; PATCH Vorlagen-Ops), `/fall` (GET `?m=`, `?willkommen=1`;
  POST `starten` idempotent über `anfrageId`, `vorlage-uebernehmen`, `nachziehen`; PATCH `{ mandatId, ops }`), `/import`, `/cockpit`, `/wirkung` (Bericht
  verschlüsselt als `wirkung-<fnv>-<tag>.bin` in `fulfillment-unterlagen`, Download/Anhang als `Wirkungsbericht-<tag>.pdf`; „Per Mail“ legt je erstellter Fassung
  EINE Kopie in die Dateiablage am Mandat — Marke `wirkung-mail:<erstelltAm>` am Fall; Zitat nur mit Einwilligung). Erste Zeile immer `fulfillmentZugang`.
- **Business-Index:** Säule `ff` (`FF_SAEULE`, 10 %, `nurMitMessung`), Kennzahlen `FF_KENNZAHLEN` mit Punkten je Fall; `Bestand.fulfillment` aus `ladeRoh`.
  Neue Fulfillment-Kennzahl = Eintrag dort + `ffMessung`; ohne Fall bleibt der Index bit-gleich (Wächter tests/fulfillment-c1-index.test.ts).
- Erklärungen `lib/erklaerungen/fulfillment-prozesse.ts`; Oberfläche `components/os/fulfillment/prozesse/*` (Export über `index.tsx`, Namen fest).
  Tests `tests/fulfillment-c1-{rein,index,routen,demo}.test.ts`; Demo `lib/demo/fulfillment-prozesse.ts`.
- **Kundenreif (12.10., Branch `kundenreif-fulfillment`; UPDATES.md):** Fall-Reiter `kreislauf` („Abschluss & Kreislauf“: Kreislauf-Rad, Befähigung, Wirkungsbericht,
  Nach der Leistung = Schritte aus Markttraktion › Planung über deren Schreibweg, Nachsorge-Plan, Follow-ups am Mandat). Jeder Fall-Reiter: Antwort zuerst
  (`ReiterAntwort`), Bild statt Liste, EINE Hauptaktion, Seltenes hinter „⋯“ (`MehrKnopf`, components/os/fulfillment/reise/teile.tsx). Gerechnet NUR in
  `lib/fulfillment/prozesse/ansichten.ts` (Verweise der Schritte `schrittVerweis`, Raster, Strahl, Takt-Leiste ohne erfundene Termine, Report-Achse,
  Puls ↔ Health, Nachsorge-Plan, `abschlussSchritt`). Analyse → Fall NUR über `lib/fulfillment/analyse/nach-fall.ts` (nur Neues; Maßnahmen als Zusatz-Schritte der
  Phase nach der Diagnose, intern). **„Dem Kunden zeigen“** (`reise/Praesentation.tsx`): Daten NUR aus `/api/fulfillment/kunde/vorschau`, gezeichnet NUR mit
  `KundenAnsicht praesentation` — keine zweite Filterlogik (Wächter tests/fulfillment-kundenreif.test.ts). Fall-Ops nehmen optional `am` (nachtragen, nie Zukunft);
  `Fall.startAm` (gewählter Starttag) nur über `fallStartTag`. Interne Marken nur als Zeichen mit Tooltip (`BausteinMarken`). Ein Sammel-Teilprozess
  („Weitere Bausteine“ bzw. gleichnamig mit der Phase) ist im Ablauf keine eigene Gruppe (`istSammelTeil`).
- **Maximal einfach (17.10. spät, Branch `ff-einfach`; UPDATES.md):** „Heute im Fulfillment“ = EINE Liste über alle Fälle mit dem Handgriff in der Zeile — NUR aus
  `heuteImFulfillment` (lib/fulfillment/prozesse/heute.ts: Cockpit-Zeile `naechster` + `haengt`, Kandidaten, `gewonneneOhneMandat`; Handgriff `knotenAktion` = die Regeln
  der AblaufKarte/`statusOps`), gezeichnet NUR von `HeuteImFulfillment` (Fulfillment-Start oben, Heute › Business Widget `fulfillment`). Neue „zu tun“-Punkte dort
  einhängen, nie eine zweite Liste. Fall starten am gewonnenen Deal NUR über `FallAmDeal` (vorhandener Mandats-Weg + `StartDialog`). Sichtbare Texte ohne Fachbegriffe
  (`FACHBEGRIFFE` in lib/fulfillment/fachbegriffe.ts; „Bestätigung“ über `BESTAETIGUNG`/`bestaetigungTitel`, Analysen über `agentText` = Name) — Kennungen bleiben.
  Wächter `tests/fulfillment-heute.test.ts`.

### C2 — Kunden-Link (10.10., Paket C2, Branch `fulfillment-c2`, nur lokal; FULFILLMENT_KONZEPT.md 5.2/5.4/5.5/6.4, UPDATES.md)
- **Kommt AUSGESCHALTET — zwei Schlüssel:** Umgebung `MAKE_OS_KUNDENLINK=an` (Betrieb, erst nach Prüfung 12.4 + Kevins Freigabe) UND Instanz-Schalter
  `einstellungen.kundenLink.an` (nur Inhaber per Sitzung, NUR über `POST /api/fulfillment/kunde { aktion: 'schalter' }` — der Vorlagen-PATCH lehnt Schalter und
  Puls-Schwelle ab). Gelesen NUR über `kundenLinkSchalter`/`umgebungAn` (lib/fulfillment/kunde/server.ts). Aus → jeder öffentliche Weg dieselbe 404 (`NICHT_GUELTIG`).
- **Je Mandat höchstens EIN nicht widerrufener Link** (`linkAnwenden`): ein neuer widerruft alle anderen (auch abgelaufene), „verlängern“ widerruft die anderen.
  Rechte je Link (`formular`, `upload`, `puls`; Upload ab Werk an, je Link abschaltbar).
- **Öffentlicher Weg:** nur die vier Formen von `KUNDE_OFFEN` (middleware.ts); jede Route ruft ZUERST `kundeZugriff` (lib/fulfillment/kunde/oeffentlich.ts: Drossel je Netz,
  Kennung, Schalter, Link aktiv bis Ablauf bzw. Mandatsende + 30 Tage, Business-Mandat, Token, Recht) — vor dem Lesen des Körpers. Token NUR im Fragment (`#t=` Link,
  `#p=` Puls), als Kopf `x-kunde-token`/`x-kunde-puls`, im Bestand NUR als Hash (`tokenHash`, eigener Vorsatz je Art, `timingSafeEqual`); im Klartext genau EINMAL in der
  Antwort von `link-anlegen`/`puls-anfrage` — nie über `einmalig` (speichert Antworten), nie ins Log/Protokoll. Puls-Token öffnet NUR den Puls. Steht ein Link in
  einer gesendeten Mail (Willkommen, Report), trägt der Mail-Spiegel das Fragment — Leser für Modelle/Protokolle schwärzen es mit `tokenSchwaerzen` (token.ts). Formulare: Stempel +
  Honigtopf mit demselben Satz (`formularPruefen`), Bremse je Link (`bremse.ts`). Strenge Köpfe in next.config.mjs UND Caddy (`@kunde`, Wächter
  `tests/fulfillment-kunde-middleware.test.ts`). Lesen schreibt nie (auch kein „zuletzt gesehen“ im GET).
- **Was der Kunde sieht = EINE Positivliste** `kundenSicht` (lib/fulfillment/kunde/sicht.ts, `SICHT_SCHLUESSEL`; Wächter mit Fall voller interner Daten
  `tests/fulfillment-c2-sicht.test.ts`) — öffentliche Seite und Vorschau „So sieht der Kunde es“ bekommen dasselbe Objekt und dieselbe Komponente `KundenAnsicht`.
  Neuer Inhalt auf der Kunden-Seite = bewusste Änderung dort + im Wächter. Bausteine nur über `kundeTauglich` — das ist die EINE Kunden-Regel `fuerKundenFrei` aus C1
  (nie eigene Marken-Logik; Abschnitt „Zusammen“). Formulare tragen `fo-<fnv>`, nie die Baustein-Kennung.
- **Upload:** nur über `dateiPruefen` (Typ am INHALT, nur PDF/PNG/JPG/WEBP/HEIC/DOCX/XLSX/PPTX ohne aktive Inhalte (`aktiveInhalte`), `ohneMetadaten` für
  JPEG/PNG/WEBP/HEIC — HEIC-`iloc` mit Grenzen, sonst 415) und
  `unterlageAblegen` (erst Datei über `bildAblegen('fulfillment-unterlagen', 'ud-….bin')`, dann Eintrag; scheitert der Eintrag, wird die Datei entfernt). Status
  „ungeprüft“ bis ein Mensch freigibt; C3 liest NUR über `unterlagenFuer`/`unterlageText` (nur „freigegeben“). Intern nur Download als Anhang. Kein Virenscanner.
- **Puls:** ≤ `einstellungen.pulsSchwelle` (über den Link UND von Hand) → `melde` (Art `produkte`, OHNE Wert) + Stapel-Vorschlag `k:puls:<puls>` (Marke
  `puls-gespraech:<puls>` im Vorlagen-Bestand, Morgenlauf holt nach); Freigabe = Follow-up `fu-kp-<fnv>`. „In die Health übernehmen“ nur per Klick über den CRM-Schreibweg
  mit Stand. Upload-Glocke mit Bezug `kunden-link:<link>` (mehrere Uploads = eine ungelesene). „Wartet auf euch“ (Sicht und Report) nur mit GETEILTEN Entscheidungen.
- **Report:** `reportZusatzFuer` (wirft nie, ohne Fall null) → `mitZusatz` in `lib/crm/treppe-server.ts grundlage`; PDF/Mail zeigen die neuen Abschnitte nur mit
  `hatZusatz`. Ohne Fall Byte für Byte wie vorher (Schnappschuss `tests/fulfillment-c2-rein.test.ts`) — neue Report-Felder nur optional und nur hinter `hatZusatz`.
  Puls-Link entsteht erst beim Klick „Senden“ (Platzhalter `PULS_PLATZHALTER` im Text).
- **Fristen** (`kundeFristen`): nie bei leerem CRM löschen; verwaiste Dateien nur, wenn der Name in KEINEM Fulfillment-Bestand vorkommt und älter als ein Tag ist (C1-
  Wirkungsbericht-PDFs müssen ihren Dateinamen im Fall tragen); ein unlesbarer bzw. in den letzten 30 Tagen beschädigt beiseitegelegter Bestand bricht die Prüfung ab. Tests: `tests/fulfillment-c2-{rein,sicht,route}.test.ts`, `tests/fulfillment-kunde-middleware.test.ts`.
### C3 — Analyse (10.10., Paket C3, Branch `fulfillment-c3`, nur lokal; FULFILLMENT_KONZEPT.md 4, UPDATES.md)
- **Dossier je Mandat** (`fulfillment-dossiers--<h>`, nur Business-Mandate): Abschnitte mit Aussagen (Art, Quelle + Abrufdatum je Aussage), Läufe, F1/F2, Interessenabwägung,
  Prüfbericht, Diagnose-Entwurf, Leseteil-Verweis. Schritte NUR rein in `lib/fulfillment/analyse/dossier-anwenden.ts` über `fulfillmentAendern` (Stand → 409, jede inhaltliche
  Änderung nimmt F2 und die Prüfung zurück). Agenten als Daten in `agenten.ts` (Wellen, Abhängigkeiten, KI-Kategorien, Schätzung, neutraler Auftrag) — neuer Agent = Zeile dort.
- **Jeder Lauf einzeln bestätigt** (Kevin 22:30): Start NUR `laufStarten` aus `POST /api/fulfillment/analyse` mit bestätigtem Betrag; Schätzung neu > bestätigt → 409
  `kostenRueckfrage`; Grenze 1,5×; ≤ 2 gleichzeitig (429), ≤ 3 je Agent (4. nur mit Grund), Pacht 10 Min. Kein Takt, kein Morgenlauf, keine Kette startet einen Lauf
  (Wächter in `tests/fulfillment-c3-routen.test.ts`). Ergebnis = Entwurf (`ausgabePruefen`: ohne Quelle → offene Frage, nur belegbare URLs aus DIESEM Lauf, gesperrte
  Domains raus, Negativliste raus mit Kategorie, Namen → Funktion); ins Dossier erst per Klick „übernehmen“.
- **Web-Abruf** nur `web-lesen.ts` (`web_lesen`): DNS einmal prüfen (`lib/netz/oeffentlich.ts` — EINE Regel `ipIntern`, auch für Postfächer), mit festgehaltener Adresse
  verbinden, 3 Weiterleitungen je neu geprüft, 5/15 s, 2 MB (HTML nur die ersten 500 KB), nur Text, robots.txt LINEAR (`robotsPasst`, nie eine RegExp aus fremden Regeln;
  Deckel `ROBOTS`), 1/s je Host, 20 je Lauf; `htmlZuText` (lib/gmail/html.ts) ist linear — neue Säuberungs-Schritte nie als `[\s\S]*?`-Regel über fremdes HTML; erlaubt NUR Domains des Mandats, Adressen aus den ECHTEN
  Suchergebnissen des Laufs (nie aus dem Text des Modells) und aus den Eingaben. LinkedIn, XING, Register-Portale, Transparenzregister nie (`GESPERRTE_DOMAINS`).
- **Werkzeuge** `web_lesen`/`fall_unterlagen`/`dossier_teile` nur im Analyse-Handler (nie Manni, nie Heads), mit Vertrag; Manni liest über `fulfillment_lage` (Personenteil nur
  mit `mitPersonen` + Zugang, Leseteil nie). KI ehrlich: Unternehmen ['crm','web'], A2/AP/A11–A13 ['crm'], A4 ['crm','web'] ohne Pseudonym, Zweck `fulfillment-a4-personen`.
- **Personenteil getrennt** (`fulfillment-personen--<h>`): Karten nur aus einem bestätigten A4-Lauf (Status Entwurf, Funktion aus F1), Route `/api/fulfillment/personen` mit
  `personenteilZugang` + Lese-Protokoll „personenrecherche“ (auch `dossier_teile` für A11–A13 über `leseZugriffLauf`); die Dossier-Antwort trägt nie Namen (`sicht.ts`).
  A4 und A11–A13 (`PERSONEN_AGENTEN`) sowie eine EIGENE Tiefenbericht-Frage (`tiefenberichtFrageGrund`: Negativliste, Kartennamen → 400) nur mit `personenteilErlaubt`
  (sonst 403); Entwürfe von A11–A13 an Konten ohne Recht nur als Zähler; `namenErsetzen` auch Anrede/Titel, ohne Umlaute und Nachname allein. Art.-14-Uhr (`dsgvo.ts`, verknüpfter CRM-Kontakt informiert →
  gilt als gegeben, `mitKontaktArt14`), Löschfrist Mandatsende + Frist `fulfillment-personen` (Vermerk nur Anzahl). F2 nur mit bestandener Prüfung (`pruefen.ts`);
  Datenschutz-Befunde nie überstimmbar.
- **Tiefenbericht** nur als Leseteil der auslösenden Person: gelesen AUSSCHLIESSLICH über `lib/ki/leseteil.ts` in `app/api/fulfillment/dossier/leseteil` (Wächter: kein Modul
  unter lib/fulfillment/** importiert ihn); nie an Agenten, Synthese, Brain, Suche, Manni.
### Zusammen — C1 + C2 + C3 gemeinsam lauffähig (11.10., Branch `fulfillment-zusammen`; UPDATES.md) — diese Regeln gelten für alle drei Pakete
- **Kurzfassungen lesen NUR rohe Bestände** (`kundeKurzFuer` nimmt den gespeicherten Fall, nie `fallLesen`) — sonst Endlos-Schleife `fallLesen` → `fallUmfeld` → `kundeKurzFuer` → `fallLesen`.
  Wächter `tests/fulfillment-zusammen.test.ts`: jede exportierte Funktion der drei Schnittstellen ist umhüllt; ruft eine Kette dieselbe Funktion erneut auf, wird er rot (mit dem Weg).
- **EINE Kunden-Regel** `fuerKundenFrei`/`kundenGesperrt` (lib/fulfillment/prozesse/bausteine.ts): „nur intern“ nie, „vor Verkauf prüfen“ und „rechtlich prüfen“ erst mit Vermerk — für Kunden-Seite,
  Vorschau, Report („wartet auf euch“), Wirkungsbericht, Antworten-Export, für Formulare UND für Schritte, die auf so einen Baustein zeigen. Nie ein eigenes Feld daneben lesen.
- **EIN Schalter-Weg** für den Kunden-Link (`POST /api/fulfillment/kunde { aktion: 'schalter' }`, nur Inhaber); die Willkommen-Karte liest die Antwort von `link-anlegen` über `linkAdresseAus` (`url`, sonst `pfad`).
- **Playbook im Fall:** jeder neue Fall hängt das Kunden-Playbook (Bibliothek, aus dem Muster) als Formular unter „Kunden-Playbook“ (Ebene 5); die Onboarding-Schritte stehen immer auf Ebene 4 (fehlt der
  Teilprozess „Onboarding“, legt der Start `fk-obt` an). Antworten → Schritt erfüllt → A2 (Registerauszug) und AP (Playbook-Auswertung) laufen mit echten Daten. Analyse → Fall: Quick Wins und
  Kick-off-Fragen gehen als `{ mandatId, ops }` an die Fall-Route.
- **Wirkungsbericht:** Datei `wirkung-<fnv>-<tag>.bin` im Fall verzeichnet (die Fristen von C2 lassen sie liegen), Download/Anhang als `Wirkungsbericht-<tag>.pdf`; der Fristenlauf überspringt fremde Dateinamen.
- **Ablauf-Form Kreis** (Sales Circle: Stufen im Uhrzeigersinn, „zurück an den Anfang“ als Bogen, Ergänzungen wie „Empfehlung“ auf einem gestrichelten äußeren Ring), Rhythmus täglich/werktags für Rituale
  (Muster „Vertriebs-Huddle mit Zahlenrunde“). Manni `fulfillment_lage` mit `mitPersonen` steht im Lese-Protokoll („personenrecherche“, `leseZugriffLauf`).
- **Mandats-Ziele als Text bleiben erhalten:** `lib/crm/mandat-ziele.ts` ist die EINE Stelle — Texte werden als `{ id: 'z<i>', text }` gelesen (dieselbe Kennung, die der Säuberer immer vergab), Objekte bit-gleich wie bisher;
  der CRM-Säuberer des Standes `a063e73a` hätte Text-Ziele beim ersten Fulfillment-Schreiben am Mandat verworfen. Alle Fulfillment-Leser lesen darüber; Rückweg: der alte Stand liest Objekte.
- Offen: die Willkommensmail-Vorlage prüft `fuerKundenFrei` nicht (sie wird vor dem Senden gelesen); `components/os/fulfillment/KommtMit.tsx` ist ungenutzt (C0-Platzhalter). Mail-Spiegel-Leser für Modelle schwärzen Kunden-Link-Tokens mit `tokenSchwaerzen` (zoe-sicht, Entwurf).
