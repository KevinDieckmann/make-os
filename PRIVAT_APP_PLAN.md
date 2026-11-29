# Private App — Plan (27.11.2026)

Kevin 27.11.: „den privaten Bereich von dem kompletten Business-Bereich trennen … Malin und ich eine eigene App für den privaten
Bereich, mit separatem Eingang … Routinen und Ziele mit dabei, so ein bisschen Vision Board … alle Funktionen 1:1 mit rüber.“

## Entscheidungen (Klickrunden 27.11.)
| Frage | Entscheidung |
|---|---|
| Eingang | **Komplett eigene Instanz** — eigener Container, eigener Datenordner, eigener Datenschlüssel, eigene Sitzungen |
| Business-App danach | **Nur noch Business** — kein Schalter Alles/Privat/Business, nie Familie, Gesundheit, private Finanzen |
| Inhalt der privaten App | **Alles Private 1:1:** Heute, Kalender, Aufgaben privat · Ziele, Meilensteine, Routinen, Nordstern, Planung, Fokus, Kompass, Privat-Score · Gesundheit (Sport, Ernährung, WHOOP, Journal), Familie & Partnerschaft, Kontakte (Menschen) · Haushaltsfinanzen, Finanzplanung Privat, Steuern privat · ZOE nur mit privatem Wissen |
| Brücke Privat → Business | **Nur „Belegt“-Zeiten** (keine Titel, keine Inhalte) über einen eigenen, eng begrenzten Schlüssel |
| Umzug | **Kopieren → ihr prüft → erst auf euer Wort im Business löschen** (Sicherung bleibt, Rückweg bis dahin offen) |
| Server | **Gleicher Server, zweiter Container** |
| Adresse | **nurfüruns.de** (Kevin 27.11., IONOS) = IDN `xn--nurfruns-95a.de` — DNS-A-Eintrag auf den Server setzt Kevin |
| Vision Board | **Gemeinsam weiter ausbauen** — eigene Runde mit Malin, bevor gebaut wird (Etappe 5) |

## Grundidee
EIN Code, ZWEI Instanzen. Neue Instanz-Einstellung `MAKE_OS_INSTANZ_ART = voll | business | privat` (ohne Variable `voll` = heute,
bit-gleich). Sie wirkt an genau EINER Stelle (`lib/instanz/art.ts`) und wird überall darüber gelesen — passt zur Plattform-Regel
(später auch „nur Markttraktion“ als Art).
- **Serverseitig, nie nur ausgeblendet:** Routen, die zur Art nicht passen, antworten 404 (Eintrag `arten` je Route im Routen-Register,
  Wächtertest „Instanz privat bekommt nichts aus Business“ und umgekehrt).
- **Oberfläche:** Leiste, Heute, Suche, Einstellungen lesen die Art; die private App hat ihre eigene Leiste ohne Schalter.
- **Takt/Agenten:** nur die Läufe der Art (keine Heads/CRM/Gmail in Privat, kein Gesundheits-/Familien-Takt in Business).

## Was wohin gehört (Bestände)
- **Rein privat → ziehen ganz um:** Gesundheit (vitals, sport, ernaehrung, gesundheit-*, whoop-*, Körper-Profil, Einwilligungen Art. 9),
  Familie (`familie--<h>`), Journal, Kompass, Nordstern, Privat-Index, Haushaltsfinanzen (`haushalt-*`, Head of Finance Haushalt),
  Menschen (privates Kontaktbuch), iCloud-Verbindungen je Person, private Flächen.
- **Gemischt → werden beim Umzug geteilt** (Regel je Bestand, rein + getestet, „Vorher = Privat-Teil + Business-Teil“):
  Aufgaben/Projekte/Listen (Space `privat`), Ziele/Meilensteine (wirksamer Bereich), Routinen + Wochenvorlage-Blöcke (Bereich/Art),
  Zeit & Fokus (`privat:*`-Schlüssel), Finanzplan-Dokument (Privat-Teil `privatTeil` ↔ `businessSicht`), Buchungen/Liquiplan (Ort `privat`),
  Brain/Vault (Notizen `scope: privat`), Kalender-Bezüge, Meldungen, ZOE-Gespräche/Protokolle, Lese-/Änderungsprotokolle (bleiben als
  Nachweis in der alten Instanz, die private startet eine eigene Kette).
- **Rein Business → bleiben:** CRM, Mandate, Gesellschaften, Inbox (Firmenpostfächer), Google, WhatsApp, Business-Index, Angebote …
- **iCloud-Mail: komplett raus** (Kevin 27.11.) — die private App hat keine Inbox; private Postfächer werden nicht umgezogen.
- **Schwerpunkt der privaten App** (Kevin 27.11.): **Beziehung** (Familie & Partnerschaft) und **Sport** nach vorne, dazu Privates allgemein.
  Heute, Leiste und spätere Ausbauten richten sich danach.

## Kleiner Firmenbereich „Unternehmen“ in der privaten App (Kevin 27.11.)
„Einen kleinen abgetrennten Bereich, dass wir die Selbstständigkeit da für uns verwalten können … nur das Nötigste.“
Ein Knopf **Unternehmen** in der privaten App, nur für die Selbstständigkeit (Einzelunternehmen, Kennung `kdc`):
- **Rechnungen schreiben** (bestehender Rechnungsweg inkl. Storno/„bezahlt“, Nummernkreis, PDF)
- **Angebote erstellen** (bestehendes Angebots-Tool, Absender = die Selbstständigkeit)
- **Belege** (Beleg-Ablage/-Übernahme wie bisher)
- **Eingenommen** (Einnahmen je Monat/Jahr aus Rechnungen und Buchungen)
- **Steuer-Forecast** (Einkommen-/Gewerbesteuer-Vorschau aus dem bestehenden Rechenkern, „Hinweis, keine Steuerberatung“)
Bewusst NICHT: Markttraktion, Pipeline, Kampagnen, Heads, Business-Index. Kunden nur als schlanke Kundenliste für Rechnung/Angebot.
Die Runway Privat zählt das Konto der Selbstständigkeit dann wieder mit (es liegt in derselben Instanz).
**Entschieden (Kevin 27.11.: „Ja, ganz privat“):** die Selbstständigkeit zieht GANZ aus der Business-App — Rechnungen, Angebote, Belege,
Kunden/Mandate, Konto, Buchungen, Steuern und Finanzplan-Achse `kdc` liegen nur noch in der privaten Instanz. Die Business-App führt nur
KD Ventures (`kdv`) und MAKE Innovation (`ug`); `BEREICH_JE_EINHEIT` kdc → privat (ersetzt die Umstellung vom 02.11.).

## Brücke „Belegt“
Die private Instanz bietet genau eine Route `GET /api/bruecke/belegt?von&bis&person` mit eigenem Schlüssel (`MAKE_OS_BRUECKE_KEY`,
Vorbild HOI/Zulieferer): nur Zeitfenster + Person, nie Titel/Ort/Art. Die Business-Instanz liest sie in `verfuegbarkeitFuer`
(Kapazität, Buchungsseiten, Planen, freie Zeit) und zeigt „Belegt“. Fällt die Brücke aus: Hinweis + HOI gelb, nie still „frei“.

## Etappen
0. **Bestandsaufnahme** — jede Datei unter `.data` einer Art zuordnen (rein privat / gemischt + Teilregel / Business), Ergebnis als Tabelle
   + Wächtertest „jeder Bestand hat eine Art“ (wie das Speicher-Register). Danach die offenen Punkte oben mit euch klären.
1. **Instanz-Art im Code** — `lib/instanz/art.ts`, Routen-Register mit `arten`, Leiste/Heute/Suche/Einstellungen/Takt je Art, Wächtertests.
   `voll` bleibt bit-gleich (alle bisherigen Tests grün).
2. **Umzug-Werkzeug** — Skript `scripts/privat-umzug.mjs`: Trockenlauf mit Zählern (nie Werte), dann Kopie in einen leeren Datenordner der
   privaten Instanz (neu verschlüsselt mit deren Schlüssel, AAD je Bestand), gemischte Bestände geteilt, Konten von Kevin & Malin
   übernommen (Passwort-Hash/2FA bleiben). Business-Instanz unverändert. Probe mit Kopie des Altbestands, verlustfrei geprüft.
3. **Zweiter Container** — compose-Dienst `privat` (+ eigener Arbeiter), eigener Datenordner/Schlüssel/Pepper/Sicherung (age, Generationen),
   Caddy-Block für die neue Domain, Start-Riegel streng, 2FA-Pflicht. Speicherbedarf vorher messen (Server ist klein).
4. **Brücke „Belegt“** — Route + Schlüssel + Leser in der Business-Instanz + Tests.
4b. **Unternehmen (Selbstständigkeit)** — Knopf + schlanke Seite mit fünf Reitern (Rechnungen · Angebote · Belege · Eingenommen · Steuern),
   nur vorhandene Bausteine, Kundenliste schlank; Wächter: in der privaten Instanz kein CRM/Markttraktion erreichbar.
5. **Vision Board — Runde mit euch beiden**, dann bauen (Ideen zum Besprechen: Bilder-Wand je Lebensbereich, Kacheln mit Ziel-/Meilenstein-
   Bezug und Fortschritt, Jahresvision, gemeinsame Rituale/Rückblick).
   **Dazu Paar-Funktionen Stufe 1** (Kevin 27.11.: „Ja, in den Plan“; Grundlage `reports/Erfolgreiche Paarbeziehungen und Paar Apps.md`
   › Stufe 1 — hohe Wirkung, wenig Aufwand, baut auf Vorhandenem auf). Jede Funktion bekommt vor dem Bau eine kurze Runde mit Malin:
   - **Tagesfrage mit Reveal** — eine Frage am Tag, die Antwort der anderen Person erst nach der eigenen sichtbar; ZOE baut sie aus Kalender,
     Zielen und der Woche, Antworten werden zu Love-Map-Vorschlägen. Keine Streaks, Auslassen ohne Folgen.
   - **Wertschätzung, die ankommt** — „Was du getan hast und warum es mir wichtig war“, zugestellt mit „gesehen“ und Sammlung; Erinnerung zu einem
     selbst gewählten Zeitpunkt, ZOE schlägt Anlässe vor. Kein Zähler, wer mehr dankt.
   - **Gute-Nachrichten-Strom** — eigene Erfolge (Meilenstein, Bestzeit) werden der Person selbst als „teilen?“ angeboten, der Partner bekommt den
     Anstoß zum Nachfragen. Nie automatisch posten.
   - **Neues zu zweit** — wöchentlicher Vorschlag (auch 10 Minuten) aus einer gemeinsamen Wunschliste, freie Zeit beider über die vorhandene
     Lückensuche, Date erst nach Klick.
   - **Date-Slot und Rituale** — fester Termin 1–2× im Monat + Ritualliste + handyfreies Fenster, als Routine „beide“/Kalenderblock; der
     Pflege-Rhythmus zählt nur, dass es stattfand.
   - **Stress-Check mit Wunsch nach Unterstützung** — ein Tipp „zuhören, helfen oder Raum?“, Anstoß bei der Person selbst (volle Tage, Fristen);
     Gesundheitswerte nur mit Einwilligung (b), der Partner sieht nur, was geteilt wird.
   - **Wer trägt was (Mental Load)** — Haushaltsaufgaben mit EINER Verantwortlichen fürs Ganze (gibt es schon), monatliche Fairness-Einschätzung
     beider, Verteilung als Bild — kein Punktestand.
   Bewusst nicht: Streaks/Punkte, Beziehungsscore, Gefühlserkennung, Dauer-Mithören. Stufe 2 (Konflikt-Werkzeugkasten, Paar-Check-up,
   „Wir reden“-Runde mit ZOE …) erst danach.
6. **Prüfen & Umschalten** — ihr arbeitet eine Woche in der privaten App; auf euer Wort: Business-Instanz auf `business` umstellen und die
   privaten Bestände dort löschen (vorher Sicherung). Rückweg bis dahin: Art `voll` lassen.

Hochladen wie immer nur auf Kevins ausdrückliches Wort; Business-Live-Daten bleiben bis Etappe 6 unberührt.

**Stand 28.11.:** Zuhause-Design, Maki und Landingpage `/willkommen` mit Preisen (19,90 €/Monat für zwei · 199 € einmalig) und Warteliste
gebaut; Impressum/Datenschutz als eigene Seiten aus dem Verantwortlichen. Schritte zum Hochladen: UPDATES.md › 28.11.

## Entscheidungen nach der Bestandsaufnahme (27.11., Klickrunde; Details `PRIVAT_APP_BESTAENDE.md`)
- **Finanzplan privat:** Gehalt und Darlehen trägt ihr in der privaten App als eigene Zeilen von Hand ein; „Gesamt“ über alle Firmen entfällt.
  Keine Zahlen-Brücke.
- **Kunden mit Mandaten auf beiden Seiten:** privat nur Rechnungsdaten (Name, Anschrift, Ansprechpartner, Mandat der Selbstständigkeit) —
  Verlauf, Deals, Notizen bleiben im Business-CRM.
- **Kalender:** Business-Termine (Blöcke, Fokus, Make.One, Buchungsseiten) nur noch in Google; alte iCloud-Termine mit Firmenbezug ziehen
  vorher per Umzug nach Google. iCloud gehört der privaten App.
- **ZOE:** die private ZOE startet leer; bisherige Gespräche bleiben im Business, Gedächtnis-Sätze ordnet ihr einmal per Klick zu.
- **Vorgabe ohne Klickrunde (änderbar):** Telegram zunächst nur in der Business-Instanz, ein eigener Bot für die private App später;
  „Problem oder Idee melden“ in der privaten App geht in ein eigenes Board dort (nichts wandert ins Business).
- **Aus der Bestandsaufnahme für Etappe 1:** Lücken im Speicher-Register schließen (`privat-index--*`, `gesundheit-index*`, `traktion-index`,
  `planung-neustart--*`, `finanzchef`, `startflaeche`, `import-kd-finanz-*`, Ordner `bilder-gerichte/`, `dateien/`, `archiv/`, `system/`);
  Umzug behandelt kdc fest als privat, unabhängig von `NEXT_PUBLIC_MAKE_OS_EINHEITEN` (auf dem Server prüfen, ob die Variable seit 02.11. gesetzt ist).

## Entscheidungen 27.11. abends (Klickrunde)
- Paar-Funktionen Stufe 1 **jetzt bauen** (ohne vorherige Runde), jede einzeln ausschaltbar; Malin gibt in der App Rückmeldung.
- Beim Hochbringen: private Daten **kopieren**, Business bleibt `voll` bis zu eurem Wort zum Löschen.
- Domain `nurfüruns.de` (`xn--nurfruns-95a.de`).

## Landingpage, Preise, Gesundheit, Kinder (29.11., Klickrunde)
- **Preise (nur angezeigt, Warteliste — verkauft wird nichts):** Paar 19,90 €/Monat oder 199 €/Jahr (2 Zugänge), Familie bis zu 6 Zugänge
  29,90 €/Monat oder 299 €/Jahr; Jahr = zwei Monate geschenkt (≈ 17 %). Der Einmalpreis vom 28.11. entfällt. Je Instanz änderbar über
  `MAKE_OS_LANDING_PREIS_{PAAR,FAMILIE}_{MONAT,JAHR}` und `MAKE_OS_LANDING_KONTEN_{PAAR,FAMILIE}` (lib/instanz/landing.ts).
- **Gesundheit** als eigener Abschnitt der Seite (Schlaf & Erholung, Bewegung, Ernährung, Kopf & Stress) — nur, was die App heute schon kann;
  Hinweis „Gesundheitsangaben gehören der Person selbst … kein Ersatz für ärztlichen Rat“.
- **Kinderbereich: auf der Seite nur „bald verfügbar“, in der App NICHT gebaut.** Kevin: „erst später mit reinnehmen in den Bauplan. Malin und
  ich stehen gerade im Vordergrund — es muss für uns laufen.“ Spätere Etappe (eigene Klickrunde vorher):
  - Kinder-Konten nur durch die Eltern angelegt; Eltern entscheiden, was Kinder sehen (serverseitig, Wächter „Kind sieht nichts aus der Paar-Ebene“).
  - DSGVO: Einwilligung der Eltern (Art. 8 bei Diensten an Kinder), Gesundheitsangaben der Kinder Art. 9 — nur bei den Eltern, nie an die KI ohne
    eigene Einwilligung je Zweck; keine Werbung, kein Profiling.
  - Inhalte: Wachstum & Mindset (Impulse je Alter; Haltung der Eltern zu Fehlern prägt das Mindset — Haimovitz & Dweck 2016), Stärken,
    Routinen zum Abhaken, Bewegung/Schlaf/Vorsorgetermine im Blick der Eltern.
- **Abhebung (Marktrecherche `reports/Markt Familien und Unternehmerfamilien.md`):** keine App verbindet Paar + Familie + Gesundheit + Geld,
  bewusst getrennt vom Business, mit eigener Instanz in Deutschland. Auf der Seite: Paar im Mittelpunkt, „Wer trägt was“, getrennt vom Business
  und doch abgestimmt („belegt“), Daten bleiben eure. Offen aus der Recherche: Familienpreis evtl. erst voll, wenn Kinderbereich steht; 30 Tage Probezeit.
- **Zugang:** heute nur die zwei Konten des Umzugs; Erst-Einrichtung 409, Beitreten nur mit Einladung (geprüft 29.11. live).

## Ankommen, neue Instanz, Selbst registrieren (29.11., Klickrunde)
Kevin: „Malin und mich sauber auf die App bekommen … 3-4-5 mal durchboarden … duplizierbar, wenn es andere haben wollen.“
- **Ankommen mit Maki** (`/os/ankommen`, nur Art `privat`): Regeln rein in `lib/ankommen/schritte.ts`, Spur je Person im Bestand
  `ankommen--<speicher>` (nur Schritt-Kennungen + Zeitpunkte, nie Inhalte), Route `/api/ankommen` (nur die eigene Person; „Euer Ort“ nur Inhaber).
  Die Schritte nutzen vorhandene Wege (Konto, zweiter Faktor, Gesundheits-Einwilligung, Paar-Start, iCloud, WHOOP, Verantwortlicher, Zugang).
  Wächter `tests/ankommen.test.ts`.
- **Haushalt von Anfang an** (`lib/instanz/privat-haushalt.ts`): nur in `privat` bekommt das erste Konto den Haushalt `zuhause`, Beitretende ohne
  Team-Einladung den Haushalt der Inhaber. Gefunden beim Durchspielen (Familie antwortete 403). Business/voll bit-gleich.
- **Fünfmal durchgespielt:** `tests/privat-neue-instanz.test.ts` — je Runde eine leere Instanz: Einmal-Code → Inhaber → Einladung → Beitritt →
  beide Ankommen → Familie; kein drittes Konto ohne Code.
- **Duplizierbar:** `deploy/privat-einrichten.sh` nimmt `MAKE_OS_PRIVAT_ADRESSE`; Anleitung `PRIVAT_NEUE_INSTANZ.md`.
- **Selbst registrieren:** gewählt, aber AUS. Heißt nach unseren Regeln „Anmeldung legt eine neue Instanz an“. Offen: Zahlungsanbieter, AGB,
  Widerruf, Server-Platz. Bis dahin nur Warteliste.
