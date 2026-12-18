# Bestandsaufnahme „alles über Vision Control“: alle Bereiche außer dem Vertrieb

Ich habe nur gelesen. Alle Pfade liegen unter `/Users/kevindieckmann/Claude/Projects/MakeOS/.claude/worktrees/manni/`.

## Vorab: die Querschnitts-Regeln, die für jeden Bereich gelten

- **Was Manni öffnen kann:** `ansicht_zeigen` und der Schnellbefehl ohne Modell `oeffnenBefehl` (lib/manni/oeffnen.ts) nehmen nur Kennungen aus `SEITEN_SUCHE` (lib/make-one/seiten.ts, geprüft in lib/manni/buehne.ts `buehnenZiel`).
  - Es gibt dort **keine Datensatz-Adressen**. Manni kann also keine einzelne Rechnung, Aufgabe, Fall, Notiz, Ziel oder Meilenstein öffnen.
  - Einzige Ausnahme: `AktionDef.zeigen` in lib/manni/aktionen.ts. Das zeigt nach einem Ja gezielt einen Datensatz:
    - `WEG.deal`
    - `WEG.meilenstein`
    - `WEG.rechnung`
    - `WEG.kampagne`
    - `WEG.prozesse({p})`
- **Vision Control gibt es nur im Business.**
  - `missionMoeglich` (components/os/manni/useMission.ts) lässt Vision Control nur in Business zu.
  - Der Prompt in app/api/kimmi/route.ts:180 sagt „nur Business, nie Privates“.
  - `ManniDock` ruft `buehnenZiel` mit `sicht: 'business'` auf. Damit fallen alle Seiten mit `space: 'privat'` heraus.
  - `buehne: true` an `/api/kimmi` sendet nur `ManniDock`. Der normale `ManniPanel` hat keine Bühne.
- **Wie Manni etwas ändert:**
  - Werkzeuge haben eine Rechteklasse in lib/werkzeuge/einordnung.ts und eine Stufe frei/freigabe in lib/manni/register.ts.
  - Der Aktions-Katalog `AKTIONEN` hat 13 Einträge: `deal_stufe`, `ziel_anlegen`, `meilenstein_anlegen`, `rechnung_entwurf`, `rechnung_mahnen`, `rechnung_stellen`, `angebot_stellen`, `angebot_gmail_entwurf`, `angebot_annehmen`, `rechnung_bezahlt`, `kampagne_status`, `prozess_starten`, `angebot_ablehnen`.
  - Der Typ `AktionDef.bereich` kennt auch `aufgaben`, `unternehmen`, `kalender` und `postfach`. Für diese vier gibt es aber **keine einzige Aktion**.
  - Stapel-Arten in lib/manni/stapel-arten.ts: aufgabe, crm, manni, mail, medien, kalender, skill, mitarbeiter, merksatz, plan, produkte, recht, fulfillment, inbox, prozess, prozess-entwurf, angebot-anfrage, fund.
- **Auswahl der Werkzeuge:** Je Zug höchstens 20 Fachwerkzeuge (lib/manni/werkzeug-wahl.ts).
  - Der feste Kern: `an_head`, `head_fragen`, `suche_arbeit`, `lies_notiz`, `create_task`, `meine_aufgaben`, `freie_zeit`.
  - Dazu kommen die Werkzeuge der Bereiche, die das Regelwerk erkennt (`MANNI_BEREICHE`), und immer `ansicht_zeigen` und `aktion_vorbereiten`.
- **Live-Zustand im Prompt:** `liveContext` → `gatherBrain`/`promptBrain` (lib/brain.ts:555) gibt Manni zusätzlich Aufgaben, Termine und Ziele/Meilensteine. Laut kimmi:166 kommen Meilensteine „ausschließlich aus dem Brain (live)“. Das ist Text im Prompt, kein Werkzeug mit Kennungen.

---

## 1 · Heute / Startseite

**(a) Seiten**
- Im Business auf der Bühne möglich: `heute`, `heute-business` (/os), `score-business`, `fokus`, `fokus-prioritaeten`, `fokus-zeit`, `fokus-wirkung`, `ritual` (/os/ritual).
- In Vision Control gesperrt (Privat): `heute-privat`, `score-privat`, `tageslauf`.
- Adressen mit Kennung, die Manni nicht öffnen kann: `WEG.score(sicht,{k,f})` (Kennzahl-Detail) und die Anker von `WEG.fokus(abschnitt)`.

**(b) Lesen**
- Werkzeuge: `was_haengt` (Runde, lib/manni/lage-werkzeuge.ts), `aufgaben_lage`, `business_index`, das Lagebild-Bündel aus werkzeug-wahl.ts, der Live-Zustand.
- Ohne Werkzeug sieht Manni die Runde „Was hängt“ (lib/manni/runde.ts, `/api/manni/runde`) und die Instrumente (lib/manni/instrumente.ts).
- Es fehlt:
  - **Top 3** (`/api/heute/top3`, lib/heute/top3-server.ts)
  - **Tages-Briefing** (`/api/heute/briefing`)
  - „Steht an“ (lib/heute/anstehend-server.ts)
  - Privat-Score (lib/scores)
  - Zeit je Thema (lib/zeitmessung)

**(c) Ändern**
- Möglich: nur `setze_fokus` (intern, Freigabe).
- Manni kann **nicht**:
  - Top 3 festlegen (`PUT /api/heute/top3` mit `stand`)
  - den Fokus-Timer im Kopf starten oder stoppen
  - Widgets der Fläche umstellen (`/api/state/flaeche`)

**(d) Abläufe**
- Morgen- und Abendlauf sowie der Tagesstart sind Takt-Aufträge (`tagesstart`, `morgen`, `abend` in lib/manni/takt.ts). Ihr Zustand liegt auf dem Server in der Warteschlange `zoe-auftraege--*`. Manni kann sie nicht starten.
- Ritual Tagesstart/-ende (components/os/RitualView.tsx):
  - Die Schritte sind aus Server-Daten **abgeleitet**: vitals, journal, routinen, `/api/tageslauf`.
  - Reiter und Eingaben liegen nur im **React-State**.
  - Manni kann es nicht führen. Er kann nur einzelne Schritte füllen: `setze_vitalwerte`, `journal_eintrag`, `hake_routine` (alle Privat).
- Der Tageslauf läuft stündlich nach dem Morgenlauf.

**(e) Head:** Kein eigener. Das CEO-Office (`strategie`, katalog.ts) hat Mitarbeiter `board` und `okr`, läuft aber nur auf Auftrag (`an_head`).

---

## 2 · Aufgaben & Projekte

**(a) Seiten**
- Auf der Bühne: `aufgaben`, `aufgaben-zeitstrahl`.
- Nicht öffnenbar: `WEG.aufgabe(id)` (`?offen=`), `WEG.aufgaben({projekt, liste, r, b:'archiv'|'automationen'})`.

**(b) Lesen**
- Werkzeuge: `aufgaben_lage` (lesen, fremd `aufgaben`), `meine_aufgaben`, `was_haengt`, `suche_arbeit` (Aufgaben, Kommentare, Projekte), `projekt_unterlagen`, `datei_lesen`.
- Es fehlt:
  - Struktur Projekt › Liste › Baum der Unteraufgaben
  - Verlauf und Kommentare als Liste
  - erfasste Zeit
  - Serien, Vorlagen, Archiv, Papierkorb
  - Abhängigkeiten (`blockiert`)

**(c) Ändern**
- `create_task` (intern, sofort; für eine andere Person als Freigabe). Nimmt `unter`, `meilenstein`, `einheit`, `space`.
- `aufgabe_aendern` (intern): erledigt, Status, fällig, Priorität, zuständig, Titel; für eine andere Person nur mit `fremd` → Stapel.
- `aufgabe_an_zoe` (intern).
- Stapel-Arten `aufgabe` (Ergebnis des Manni-Laufs) und `inbox` (Aufgabe aus Mail); `crm_vorschlag` Art `aufgabe`.
- Manni kann **nicht**:
  - Projekt oder Liste anlegen (`NeuesProjektDialog`)
  - umhängen oder verschieben zwischen Projekt und Liste
  - Beschreibung, Notiz oder Checkliste ändern
  - löschen oder Papierkorb, Archiv, „Neu anfangen“
  - Vorlage anwenden, Serie anlegen
  - eine Datei an eine bestimmte Aufgabe hängen (der Dock lädt nur an „Sonstige“ hoch, `manniEingang`)

**(d) Abläufe**
- Manni-Aufgabenlauf: `Task.zoe.status` offen → in_arbeit → wartet_freigabe → freigegeben/abgelehnt.
  - Zustand **auf dem Server** am Task.
  - Takt `zoe-aufgaben`, starten mit `aufgabe_an_zoe`.
  - Das Ergebnis ist eine Stapel-Karte.
- Serien werden auf dem Server zurückgesetzt.

**(e) Head:** Head of Operations (Mitarbeiter inbox, task, meeting), nur auf Auftrag. Takt `zoe-aufgaben` einmal täglich.

---

## 3 · Kalender

**(a) Seiten**
- Auf der Bühne: `kalender`, `wochenplan` (`?modus=planen`).
- Nicht öffnenbar: `WEG.termin(id, tag)`, `WEG.kalender(tag)`, `WEG.woche(tag)` (nur ohne Tag).

**(b) Lesen**
- Werkzeuge: `termine_lesen` (fremd `kalender`; Kennung nur bei eigenen Einzelterminen), `freie_zeit`, Live-Zustand.
- Es fehlt:
  - Bezüge am Termin (CRM, Aufgabe, Gäste-Antworten)
  - Aufgaben-Modus des Kalenders
  - Kalender und Verbindungen (iCloud, Google)
  - Stunden-Bilanz von „Planen“ (`wochenStunden`)

**(c) Ändern**
- `termin_vorbereiten` (Vorschlag → Stapel-Art `kalender`; die Karte trägt intern, aussen oder loeschen).
- `plan_block` (intern, Freigabe).
- Manni kann **nicht**:
  - Serientermine oder fremde Termine ändern
  - Einladungen annehmen oder ablehnen
  - einen Termin mit Aufgabe oder CRM verknüpfen
  - Kalender-Einstellungen ändern

**(d) Abläufe**
- „Woche planen“ (components/os/kalender/Planen.tsx, `usePlanen`):
  - Die Auswahl und das Platzieren laufen im **Browser**.
  - Jeder Block wird einzeln als Termin geschrieben.
  - Es gibt **keinen** Server-Zustand „Wochenplanung“. Manni kann nur einzelne Blöcke vorschlagen.
- Übernahme des alten Wochenplans: Absicht `wochenplan-uebernahme` (Server, abgeschlossen).

**(e) Head:** Persönliche Assistenz (Privat, Mitarbeiter `kalender` und `planung`), Operations. Kein Takt.

---

## 4 · Planung / Ziele / Routinen / Kapazität

**(a) Seiten**
- Auf der Bühne: `planung-tag`, `ziele` (/os/planung/jahr), `planung-monat`, `planung-quartal`, `routinen`, `kapazitaet` (Business), `planung-automationen`.
- Nicht öffnenbar:
  - `WEG.ziel(id)`
  - `WEG.meilenstein(id, r)` (nur über `zeigen` nach `meilenstein_anlegen`)
  - `WEG.kapazitaet(person)`
  - `WEG.tag(tag)`

**(b) Lesen**
- Es gibt **kein eigenes Lese-Werkzeug**. Nur der Live-Zustand (Ziele und Meilensteine als Text) und `business_index`.
- Es fehlt:
  - Ziel- und Meilenstein-Kette mit Kennungen
  - Routinen (Stand und Fälligkeit)
  - Kapazität und Machbarkeit je Person (lib/kapazitaet)
  - Monat und Quartal

**(c) Ändern**
- `setze_meilenstein` (intern, Freigabe), `setze_fokus` (intern, Freigabe).
- `setze_ziele` (geld, Freigabe). Das sind die Finanz-Jahresziele.
- Aktionen `ziel_anlegen` und `meilenstein_anlegen` (intern).
- `hake_routine` (intern).
- Manni kann **nicht**:
  - Ziel oder Meilenstein ändern oder schließen
  - eine Kette (`wartetAuf`) bauen
  - Routinen anlegen
  - Blöcke der Wochenvorlage (`PATCH bloecke`)
  - Kapazität eintragen
  - den Gründungsfahrplan anlegen (lib/gesellschaften/fahrplan.ts)

**(d) Abläufe**
- Wochen-, Monats- und Quartalsplanung sind nur Seiten. Es gibt keinen Ablauf und keinen Server-Zustand dafür.
- Der Fahrplan ist eine Vorlage, die per Klick angelegt wird.

**(e) Head:** CEO-Office (Mitarbeiter `okr`), Assistenz (Privat). Kein Takt.

---

## 5 · Inbox (Mail, WhatsApp)

**(a) Seiten**
- Auf der Bühne: `inbox`.
- Ein Gespräch selbst ist **nicht** öffnenbar. `WEG.inbox()` hat keinen Parameter, und es gibt keine Adresse für ein Gespräch.

**(b) Lesen**
- `lies_postfach` (fremd `postfach`): nur Absender, Betreff, Ausschnitt, nur eigene Gmail/IMAP-Postfächer.
- Es fehlt:
  - **WhatsApp** (eigener Bestand, lib/whatsapp)
  - Team-Postfächer und Übergaben
  - voller Text
  - Zustand „später“ und „erledigt“, Zuordnung, Screener (`inbox-zustand--<p>`)
  - Anhänge

**(c) Ändern**
- `mail_antwort_vorbereiten` (Vorschlag, Stapel-Art `mail`, Karte `aussen`, nur Antwort in einem bestehenden eigenen Gespräch).
- Stapel-Art `inbox` (Aufgaben-Vorschläge aus dem Regelwerk).
- Manni kann **nicht**:
  - erledigt/archivieren, gelesen, später, zuordnen, Absender zulassen oder blockieren (lib/inbox/aktionen.ts)
  - eine neue Mail schreiben
  - per WhatsApp senden oder eine Vorlage nutzen
  - ablegen
  - „Aufgabe aus Gespräch“ ausführen (lib/inbox/flows.ts)

**(d) Abläufe**
- Aufgaben-Vorschläge: Takt alle 15 Minuten mit Schalter je Person (lib/inbox/aufgaben-vorschlag-server.ts) → Stapel. Zustand auf dem Server.
- „Inbox Zero“ als geführter Durchgang existiert nicht.

**(e) Head:** Operations (Mitarbeiter `inbox`), nur auf Auftrag.

---

## 6 · Finanzen Business (Liquidität, Rechnungen, Buchhaltung, Finanzplan)

**(a) Seiten**
- Auf der Bühne: `finanzen-business`, `rechnungen`, `liquiditaet`, `konten-business`, `buchungen`, `controlling`, `finanzplanung-business`, `finanzen-steuern`, `finanzen-chef`.
- Nicht öffnenbar:
  - `WEG.rechnung(id)` (nur über `zeigen` nach einer Rechnungs-Aktion)
  - `WEG.zahlung(id)`, `WEG.planposten(id)`, `WEG.rechnungSchreiben(id)`
  - `WEG.liquiditaet(woche)`
  - `WEG.business({f,k,abschnitt})`, `WEG.abschluss(f)`, `WEG.eroeffnung()`, `WEG.kontostaende()`
  - `WEG.finanzplanungProdukt(id)`
  - `WEG.buchungen({monat,kat,q})`

**(b) Lesen**
- Werkzeuge: `rechnungen_lage` (mit Kennungen und Mahnstufe), `business_index` (je Firma/Kennzahl), `gesellschaften_lesen`, `mandate_lage`, `angebote_lage`; Instrumente MRR und Runway.
- Es fehlt:
  - **Liquiplan und Planposten** mit Wochen-Vorschau
  - **Buchungen Business** und „zu prüfen“
  - Kontostände je Konto
  - Steuern: Fristen, Rücklage, USt
  - Finanzplanungs-Szenarien und Controlling-Ziele
  - Berichte und Vorschläge des Head of Finance
  - E-Rechnung-Eingänge
  - offene Posten der Eröffnung

**(c) Ändern**
- Werkzeuge der Klasse `geld` (Freigabe), Altweg über Routen in lib/manni/finanz-werkzeuge.ts: `setze_kontostand`, `erfasse_rechnung`, `erfasse_zahlung`, `erfasse_planposten`, `setze_ziele`, `monatsabschluss_erfassen`.
- Aktionen: `rechnung_entwurf` (intern), `rechnung_stellen` (geld), `rechnung_mahnen` (aussen), `rechnung_bezahlt` (geld).
- Manni kann **nicht**:
  - Buchungen kategorisieren oder zuordnen (`PATCH /api/state/buchungen`); `haushalt_zuordnen` gilt nur Privat
  - Zahlung und Rechnung abgleichen
  - Kontoauszug importieren
  - stornieren
  - Planposten ändern oder löschen
  - Export, E-Rechnung
  - Daten-Assistenten (BWA/Excel)
  - Mandat-Automatik rückgängig machen

**(d) Abläufe**
- **Rechnungslauf**: „Rechnungen vorbereiten“ im Morgenlauf (lib/finanzen/rechnung/kreislauf.ts). Er legt Entwürfe und eine Aufgabe `rv-…` an. Zustand: Server-Merker.
- **Mahnlauf**: Es gibt nur das Ereignis `rechnung-ueberfaellig` und Mahnaufgaben. Manni mahnt einzeln per Aktion. Einen Lauf „alle überfälligen mahnen“ gibt es nicht.
- **Monatsabschluss**: Tabelle und Lauf `abschluss-laeufe` (lib/business/abschluss-tabelle-server.ts, Server). Manni kann nur einen Monat als Zahlen eintragen.
- Absichten `kontoauszug` und `mandat-automatik` liegen auf dem Server, aber ohne Manni-Zugang.

**(e) Head:** Head of Finance. Takt `finanzchefFaellig` (lib/finanzen/chef/takt.ts): Monatsabschluss > Steuercheck > Wochenreview > Tagescheck.

---

## 7 · Marketing (Kampagnen, Newsletter, Social, Website, Events)

**(a) Seiten**
- Auf der Bühne: `marketing`, `social`, `kampagnen`, `events`, `makeone`, `mt-formulare`, `mt-planung`, `mt-automationen`, `mt-stammdaten`.
- **Nicht in `SEITEN_SUCHE`**:
  - Website (`/os/markttraktion?s=website`, `WEG.website`)
  - Newsletter, Redaktion, Segmente, Positionierung, Anfragen, Check (`WEG.marketing(a)`)
- Nicht öffnenbar: `WEG.kampagne(id)`, `WEG.event(id, r)`, `WEG.besuch(id, a)`.

**(b) Lesen**
- Werkzeuge: `marketing_lage` (Beiträge, Newsletter, Segmente), `kampagnen_lage`, `events_lage`, `besuche_lage`, `kennzahlen`, `brevo_lage`, `qualifizierung_lage`.
- Es fehlt:
  - **Social**: Bestand `social--<h>` mit Kanälen, Folgen, Messungen, Analyse in lib/social/analyse.ts
  - **Website-Lage** (lib/website/lage-server.ts)
  - Redaktionsplan
  - Eingänge des Kontaktformulars

**(c) Ändern**
- `crm_vorschlag` (Vorschlag) mit den Arten `beitrag_entwurf`, `newsletter_entwurf`, `segment`, `gaesteliste`, `einladung_entwurf`, `danke_entwurf`, `kampagnen_ergebnis`.
- Aktion `kampagne_status` (aussen).
- Manni kann **nicht**:
  - Kampagne oder Event anlegen
  - Newsletter versenden
  - eine Social-Folge freigeben oder veröffentlichen (`autonomieFuer`)
  - Website oder Formular schalten
  - Brevo abgleichen

**(d) Abläufe**
- Kampagnen-Playbook-Schritte und Event-Ablauf (Checkliste, Gäste, Nachfassen) liegen im CRM-Bestand.
- Social-Automatik läuft im Takt: veröffentlichen, Redaktion, Zahlen (lib/social/takt.ts über app/api/manni/takt).
- Homepage-Funde: Takt `funde` um 20 Uhr → Stapel `fund`.
- Manni kann keinen dieser Abläufe starten.

**(e) Heads:** Marketing und Event (Takt lib/heads/takt.ts, Vorschläge in `head-<id>`; Manni entscheidet über `crm_vorschlag head_entscheiden`). Social-Agent und Community-Agent (lib/social/agent.ts, community-agent.ts).

---

## 8 · Netzwerken

**(a) Seiten**
- Auf der Bühne: `netzwerken`, `netzwerken-karte`, `medien`.
- Nicht öffnenbar: `WEG.netzwerken({bericht, event})`.
- Bei Brevo-Modus fehlt Netzwerken in der Suche (`seiteUnterBrevo`).

**(b) Lesen**
- Werkzeuge: `besuche_lage` (erfasste Personen je besuchtem Event, offene Danke-Mails), `events_lage`.
- Es fehlt: der Abendbericht als Ganzes, die Visitenkarten, die Warteschlange der Erfassungen.

**(c) Ändern**
- Keins direkt, nur danach über `crm_vorschlag` (aktivitaet, followup).
- Manni kann **nicht**: eine Person erfassen (Foto, QR), einen Abendbericht schreiben, eine Visitenkarte anlegen.

**(d) Abläufe**
- Erfassen → Warteschlange **im Browser** (IndexedDB, lib/netzwerken/warteschlange.ts, Sender im Rahmen) → Server (idempotent) → Abendbericht.
- Manni ist an keiner Stelle beteiligt.

**(e) Head:** Head of Event (Mitarbeiter für Besuche).

---

## 9 · Produkte & Mandate & Fulfillment

**(a) Seiten**
- Auf der Bühne: `mandate`, `produkte`, `fulfillment`, `fulfillment-bausteine`, `-onboarding`, `-analysen`, `-kreislauf`, `mandate-automationen`.
- Nicht öffnenbar:
  - `WEG.mandat(id)`, `WEG.produkt(id)`
  - **`WEG.fall(mandatId, reiter)`**, `WEG.dossier(mandatId)`
  - `WEG.mandatBeenden(id)`, `WEG.mandatAusProdukt(id)`

**(b) Lesen**
- Werkzeuge: `mandate_lage`, `fulfillment_lage` (Fall, Onboarding, Wert-Konto, Dossier), `angebote_lage`, `stammdaten_lage` (Produkte mit Texten), `suche_arbeit`.
- Es fehlt:
  - Cockpit und Kennzahlen des Fulfillments
  - „Ablauf“ der Produktkarte (Prozess oder Paket)
  - Status des Kunden-Links
  - Wirkungsbericht
  - Bausteine und Vorlagen

**(c) Ändern**
- `crm_vorschlag` mit `mandat_anlegen` und `leistungstext`.
- `setze_kunde` (geld).
- Stapel-Arten `fulfillment` (Morgenlauf: Onboarding starten, Nachsorge, Puls, Analyse) und `produkte` (Treppe, Report, nächste Stufe) kommen aus Läufen, nicht von Manni.
- Manni kann **nicht**:
  - **Fall starten** (`POST /api/fulfillment/fall starten`)
  - Schritte im Fall erledigen (`PATCH ops`)
  - Mandat beenden oder pausieren
  - Produkt oder Preis anlegen
  - Kunden-Link schalten
  - Wirkungsbericht erstellen
  - Analyse-Lauf starten

**(d) Abläufe**
- **Fulfillment-Fall**: Zustand auf dem Server `fulfillment-faelle--<h>`. Phasen, 8 Onboarding-Schritte (abgeleitet), Willkommens-Uhr 24 Stunden.
- Produkt-Prozess-Läufe liegen in `prozess-laeufe--<h>`.
- Dossier und Analyse mit Freigaben F1/F2.
- Manni liest nur.

**(e) Heads:** Head of Kundenerfolg (auf Auftrag). Fulfillment-Schritt im Morgenlauf. Analyse-Handler mit `web_lesen`, `fall_unterlagen`, `dossier_teile`.

---

## 10 · Prozesse (Landkarte, Werkstatt, Läufe)

**(a) Seiten**
- Auf der Bühne: `prozesse`, `prozesse-liste`.
- Nicht öffnenbar: `WEG.prozesse({p, ansicht, …})` für einen einzelnen Prozess oder Lauf (nur über `zeigen` nach `prozess_starten`).

**(b) Lesen**
- `prozesse_lage`: je Prozess Zähler offen, wartend, fehlerhaft, zurückgehalten, scharf.
- Es fehlt:
  - **ein einzelner Lauf mit seinen `LaufSchritt`en**, Warten und Wirkungen
  - Werkstatt-Definition (Knoten)
  - Testfälle
  - Kosten je Lauf
  - Versionen

**(c) Ändern**
- Aktion `prozess_starten` (intern).
- Stapel-Arten `prozess` (Freigaben im Lauf) und `prozess-entwurf` (nur die „Head fragen“-Funktion der Werkstatt).
- Manni kann **nicht**: scharf schalten, pausieren, abbrechen, Notbremse ziehen, Budget setzen, einen Entwurf bearbeiten oder veröffentlichen, eine Vorlage übernehmen, einen Probelauf starten. Das ist bewusst so (siehe die Beschreibung von `prozesse_lage`).

**(d) Abläufe**
- Der Lauf-Motor ist der einzige echte Server-Ablauf: `ProzessLauf` in lib/prozesse/lauf-server.ts.
- Takt `prozesseImTakt` und `datumStarten`.

**(e) Head:** Keiner. „Head fragen“ geht über `/api/prozesse/head`.

---

## 11 · Unternehmen (Register, Schild, Beschlüsse, Head of Recht)

**(a) Seiten**
- Auf der Bühne (alle nur für volle Mitglieder): `unternehmen`, `unternehmen-ereignis`, `unternehmen-gesellschaften`, `-pflichten`, `-dokumente`, `-risiken`, `-struktur`, `-vertraege`, `-schutz`, `-beschluesse`, `-automationen`.
- Nicht öffnenbar:
  - `WEG.unternehmen(id, reiter)`, `WEG.schild(reiter, gesellschaftId)`
  - `WEG.beschluss(g, b)`, `WEG.unterlagen(g, v)`
  - `WEG.vertrag(…)`, `WEG.ereignisAssistent(g, e)`

**(b) Lesen**
- Werkzeuge: `gesellschaften_lesen` (Register, Gesellschafter, Verträge mit Fristen). Über `head_fragen` an Recht gehen `recht_lage` und `vertrag_checkliste`.
- Direkt fehlt: Pflichten-Kalender, Risiko-Register, Marken und Versicherungen, Pflichtdokumente, Beschluss-Buch, Cap-Table.

**(c) Ändern**
- Keine eigene Aktion. Der Bereich `unternehmen` im Aktions-Katalog ist leer.
- Stapel-Art `recht` (Head of Recht: Aufgabe aus dem Check, Risiko, Checkliste, Vertragsfrist, Anwalts-Mappe).
- Manni kann **nicht**: einen Beschluss anlegen, den Ereignis-Assistenten führen, eine Gesellschaft ändern, einen Vertrag ablegen.

**(d) Abläufe**
- Der Ereignis-Assistent ist ein Oberflächen-Assistent. Wo sein Zustand liegt, habe ich nicht geprüft.
- Der Gründungsfahrplan ist eine Vorlage (siehe Bereich 4).

**(e) Head:** Head of Recht. Ein eigener Takt-Eintrag ist in lib/manni/takt.ts nicht zu sehen; er läuft über Zeitpläne bzw. auf Auftrag.

---

## 12 · Brain / Wissen

**(a) Seiten**
- Auf der Bühne: `wissen`.
- Nicht öffnenbar: `WEG.notiz(id)`.

**(b) Lesen**
- Werkzeuge: `suche_wissen`, `lies_notiz`, `suche_arbeit`, `frag_gedaechtnis`, `fruehere_gespraeche`.
- Es fehlt: die **Brain-Inbox** (`_inbox/`, Vorschläge der Konsolidierung und App-Tagesberichte), der Stand der Brain-Brücke, Regeln und deren Status.

**(c) Ändern**
- `notiz_anlegen` (nur „90. Protokolle“), `notiz_ergaenzen` (nur 3 Notizen), `fakt_merken`.
- Manni kann **nicht**: Vorschläge der Brain-Inbox annehmen, Regeln freigeben, Notizen ändern. Das ist bewusst so.

**(d) Abläufe**
- Konsolidierung um 21 Uhr (Takt `konsolidierung`), App-Tagesbericht, `_App`-Spiegel. Alles auf dem Server, Manni kann nichts davon anstoßen.

**(e) Heads:** Research, Product. Wissen je Business-Head (`agenten-wissen--<h>`).

---

## 13 · Agenten / Heads / Freigaben

**(a) Seiten**
- Auf der Bühne: `agenten`, `loop`, `research`, `content`, `meeting`, `board`, `prospecting`, `stapel`, `stapel-protokoll`, `manni`, `zoe`.
- Nicht öffnenbar: `WEG.agenten({h, f, r})` (Head, Thread).

**(b) Lesen**
- Werkzeuge: `heads_lage` (**nur** Sales, Marketing, Event), `meine_aufgaben`, `fruehere_gespraeche`. Laufende Aufträge kommen flüchtig über `auftraegeBlock`.
- Es fehlt:
  - Stapel und Freigaben als Werkzeug
  - Kosten (`/api/agenten/kosten`)
  - Zustand Not-Aus und Budget
  - Zeitpläne und Hintergrundaufgaben
  - Inhalte eines Head-Threads
  - Vorschläge von Finance und Recht

**(c) Ändern**
- `an_head`, `starte_auftraege`, `run_agent` (intern), `regel_anlegen` (Vorschlag), `head_entscheiden` über `crm_vorschlag`.
- Manni kann **nicht**: Freigaben entscheiden (bewusst nur per Klick), Not-Aus, Head ein- oder ausschalten, Budget, Zeitpläne ändern, Plan-Freigabe geben. „Weitermachen“ (`neu-starten fd:<thread>`) gibt es nur in der Oberfläche.

**(d) Abläufe**
- Head-Thread mit `LaufZustand.schritte`, Plan-Freigabe und Brettern. Auf dem Server (`agenten-faeden--*`).

**(e) Hintergrund:** `zeitplaeneFaellig`, `ereignisseFaellig`, Takt `verbesserung` (Loop).

---

## 14 · Einstellungen / Datenschutz / System

**(a) Seiten**
- Auf der Bühne: `einstellungen`, `konto`, `bedienung`, `warteliste`, `verbindungen`, `datenschutz`, `stammdaten`, `datenbasis`, `hoi` (volle Mitglieder), `neuigkeiten`, `bauplan`, `roadmap`, `ankommen` (Privat), `onboarding`, `onboarding-ich`, `onboarding-gemeinsam`, `onboarding-instanz`, `zusammenarbeit`.
- Nicht öffnenbar: `WEG.datenschutz(abschnitt)`, `WEG.bauplan(k)`.

**(b) Lesen**
- Nur `brevo_lage`.
- Es fehlt:
  - **HOI-Lagebild** (`hoiLage`)
  - Onboarding-Fortschritt (`fortschrittVon`)
  - Datenbasis
  - Datenschutz-Verzeichnis und Pannen
  - Verbindungsstatus
  - Bauplan lesen

**(c) Ändern**
- Nur `bauplan_notieren` (intern).
- Alles andere geht nur per Klick: Häkchen im Onboarding, Konto, Verbindungen, KI-Schalter.

**(d) Abläufe**
- Onboarding: Schritte als Daten, Häkchen in `onboarding--<speicher>`, Prüfungen in lib/onboarding-status.ts. Auf dem Server, Manni kann es nicht führen.
- Art. 17 über die Absicht `art17`.
- Takt-Aufträge `loeschfristen` und `grabsteine`.

**(e) Head:** Head of IT. Takt `hoi-bericht` ab 7:45, danach stündlich neues Rot.

---

## 15 · Privat

Für den ganzen Bereich gilt: **In Vision Control gar nicht erreichbar.** Alle Seiten mit `space: 'privat'` fallen bei `buehnenZiel` (Sicht business) heraus, und Vision Control ist im Privat-Bereich aus. Im Privat-Bereich spricht Manni nur über den `ManniPanel`, ohne Bühne. Die Werkzeuge unten wirken dort, aber nichts davon erscheint als Ansicht.

- **Familie & Partnerschaft** (`familie`, `chat`, `zukunft`)
  - Kein Lese- und kein Schreibwerkzeug.
  - Head Familie hat nur `freie_zeit` und `create_task`.
  - Nicht öffnenbar: `WEG.zukunft(reiter, k)`, `WEG.reden(runde)`.
  - Familienrunde und Pflege-Rhythmus liegen auf dem Server (`familie--<h>`), ohne Manni.
- **Gesundheit, Sport, Ernährung** (`gesundheit`, `sport`, `ernaehrung`, `erholung`, `journal`)
  - Lesen: `gesundheits_index`, `trainingsplan_lesen`.
  - Ändern (intern): `trainingsplan_vorschlagen` (Freigabe), `setze_vitalwerte`, `hake_routine`, `journal_eintrag`, `haut_eintrag`, `streak_eintrag`, `einkauf_setzen`.
  - Es fehlt: Gerichte und Rezepte, Einkaufsliste lesen, WHOOP-Rohdaten, Erholungsprogramme.
  - Nicht öffnenbar: `WEG.gericht(id)`, `WEG.gesundheit(abschnitt, fuer)`.
  - Heads: Gesundheit & Sport und Ernährung. Takt `gesundheit` (Nachrichten je Slot über WhatsApp/Telegram).
- **Haushalt / Privat-Finanzen** (`finanzen`, `finanzen-konten`, `finanzen-gesamt`, `finanzplanung-privat`, `konten-privat`, `grundlage`, `unternehmen-privat`)
  - Werkzeuge: `haushalt_stand`, `haushalt_buchungen` (lesen), `haushalt_zuordnen`, `haushalt_rechnung_bezahlt`, `haushalt_rechnung_erfassen` (geld, Freigabe).
  - Die Selbstständigkeit (`unternehmen-privat`) hat **keine** Werkzeuge: `GELD_NUR_BUSINESS` sperrt die Rechnungs-Aktionen in der Privat-Sicht.
  - Head: Finanzen privat.
- **Kontakte privat** (`menschen`): kein Werkzeug. `termin_vorbereiten` nimmt nur Personen des Haushalts als Teilnehmer.
- **Journal und Rituale:** siehe Bereich 1. Der Zustand ist aus Server-Daten abgeleitet, Reiter und Eingaben im React-State. Kein geführter Ablauf.

---

## Q1 · Wie `?fenster=1` funktioniert

- **Wo `data-fenster` gesetzt wird:** `components/os/manni/useMission.ts:26`, in `anwenden()`:
  `if (imFenster()) { document.documentElement.dataset.fenster = 'an'; delete …mission; return; }`
- **Die Bedingung** steht in `imFenster()` (`components/os/manni/fenster.ts:58-61`):
  `window.self !== window.top && URLSearchParams(location.search).get('fenster') === '1'`.
  - Es muss also **beides** zutreffen: die Seite läuft im iframe **und** die Adresse trägt `fenster=1`.
  - Bei einem Ausnahmefehler (fremder Ursprung) gibt die Funktion `true` zurück.
- **Deshalb zeigt eine direkt geöffnete Seite mit `?fenster=1` weiter Leiste und Kopf.** Sie ist `top`, also ist `imFenster()` falsch.
- **Wann es greift:** `anwenden` läuft nur im `useEffect` von Bauteilen mit `useMission()`. Das sind `MissionRechts`, `MissionInstrumente`, `MissionRaster`, `MissionKnopf` (im Kopf), eingebunden in app/os/layout.tsx.
  - Es greift also erst **nach der Hydration**. Vorher blitzen Leiste und Kopf kurz auf.
  - In der privaten Instanz (`PrivatHuelle`) gibt es diese Bauteile nicht, also nie `data-fenster`.
  - Das Merkmal wird nie entfernt. Nach einem Seitenwechsel im iframe ohne `fenster=1` bleibt es bis zum vollen Neuladen stehen.
- **Ausgeblendet** (app/globals.css:1761-1765): `.leiste-desktop`, `.leiste-mobil`, `.wachstum-kopf`, `.zoe-fab`, `.zoe-fenster`, `.os-mitarbeit`, `.mission-dock`, `.mission-rechts`, `.mission-instrumente`, `.mission-raster`.
- **Nicht ausgeblendet:**
  - `UpdateHinweis` und `Willkommen`: Dialoge, die in jedem der bis zu 4 iframes erscheinen können
  - `NetzwerkenPopup` (fixed)
  - `IdeeErfassen` (fixed, Statuszeile)
  - `Schnellsuche` (⌘K funktioniert im iframe)
  - `NetzwerkenSender`, `MedienSender`, `Taktgeber` (Hintergrund, doppelt je iframe)
  - `.mission-handy` / `.mission-handy-leiste`
  - die eigenen Unter-Navigationen und Köpfe der Seiten: `Seite`-Kopf, `PlanerLeiste`, Hub-Reiter der Markttraktion und der Finanzen
- **Ergänzend:** Bei **einer** Ansicht ist die Bühne die normale Seite (`router.push`). In Vision Control bleibt dann `.wachstum-kopf` sichtbar; die Regeln bei globals.css:1683-1686 blenden nur Leiste, FAB und Mitarbeit aus.

## Q2 · Vorhandene Formate für „Ablauf mit Schritten und Zustand auf dem Server“

Die drei besten Kandidaten:

1. **`ProzessLauf` mit `LaufSchritt`, `LaufWarten`, `Wirkung`** (lib/prozesse/lauf-typen.ts:56-215; Bestand `prozess-laeufe--<h>`; Motor lib/prozesse/lauf-server.ts)
   - Hat: Status je Schritt (laeuft, wartet, erledigt, freigabe, fehler …), Warten mit Wecker, Wirkungen (Aufgabe, Vorschlag, gesendet), Kosten, Kette, Idempotenz-Schlüssel, Takt.
   - Fehlt:
     - Er braucht eine veröffentlichte Werkstatt-Definition (Knoten einer Version). Spontane Abläufe, die Manni zusammenstellt, gehen nicht.
     - Nur Business.
     - Kein Bezug zum Manni-Thread.
     - Kein Bühnen-Ziel (`href`) je Schritt.
     - Die Anzeige gibt es nur in der Werkstatt.
2. **Agenten-Thread mit `LaufZustand` und `LaufSchritt {id, titel, status}`** (lib/agenten/typen.ts:200-245; am Thread `agenten-faeden--*`; Anzeige über lib/manni/auftraege-anzeige.ts und `Auftraege.tsx`)
   - Hat: Schritte schon mit Titel, Anbindung an Manni (`an_head`), Plan-Freigabe, Kostengrenze, „Weitermachen“.
   - Fehlt:
     - Schritte ohne Verweis auf Karte oder Datensatz und ohne Ansicht.
     - Keine Schritte, die auf die Person warten („Ja nötig“, Eingabe).
     - Nur Head-Läufe.
     - Die Schritte setzt der Kern, nicht ein Plan.
3. **`Absicht` mit `AbsichtSchritt` und `Vorgang.schritt()`** (lib/store/absichten.ts:47-77, 212; Wiederaufnahme im Takt `absichten`)
   - Hat: idempotente Schritte auf dem Server, Wiederaufnahme nach Abbruch, Status offen, fertig, unvollständig, gescheitert.
   - Fehlt:
     - Rein technisch: feste `AbsichtArt`-Liste, keine Oberfläche, kein Warten auf Menschen, keine Person-Sicht.
     - Daten werden beim Abschluss geleert.
   - Nebenkandidat: der Fulfillment-Fall (`fulfillment-faelle--<h>`). Er ist fest an ein Mandat gebunden.

Mein Vorschlag: `ProzessLauf`/`LaufSchritt` als Vorbild nehmen. Daraus ein Manni-„Vorgang“ mit Schritt-Arten lesen · zeigen (`href`) · Karte (Stapel-Kennung) · warten-auf-Person, abgelegt in `zoe-auftraege`- bzw. Thread-Nähe.

## Q3 · Design-Token, gemeinsame Bausteine und Wächter

- **Token** in `lib/make-one/design.ts`: `TYP`, `SCHRIFT`, `FARBE`, `ABSTAND`, `RADIUS`, `ECKE`, `RAND`, `FLAECHE_STIL`, `LEUCHT`, `TIEF`, `LICHT_GLAS`, `FOKUS_STIL`, `KUGEL`.
  - Importiert in **671 Dateien**, `FARBE` allein in 654.
  - Für die private Instanz gibt es Varianten in `lib/make-one/zuhause.ts`.
- **Bausteine** in `components/os/ui/*`: 23 Dateien, Sammel-Export `index.ts`.
  - Importiert in rund **602 Dateien**.
  - `<Karte>` in 363 Dateien, `<Seite>` in 53.
- **CSS** in `app/globals.css` (1.765 Zeilen):
  - `:root`-Variablen ab Zeile 10
  - Privat-Variante ab Zeile 54
  - zwei `.karte`-Regeln (Zeilen 601 und 664)
- **Fest im Code statt über Token** (bremst jeden Stil-Umbau):
  - 926 Stellen mit `borderRadius: <Zahl>`
  - 477 Stellen mit `rgba(255,255,255,.x)`
  - Beispiele: Kopf.tsx, MissionRaster.tsx
- **Die wenigen Hebel für einen neuen Stil** (Glas, größere Radien, neue Schrift-Hierarchie):
  1. `RADIUS`, `ECKE`, `FLAECHE_STIL`, `RAND`, `TYP` und `LICHT_GLAS` in design.ts
  2. `Karte`, `Seite` und `Abschnitt` in components/os/ui/flaechen.tsx, dazu `Knopf`, `Pillen` und `Reiter` in knoepfe.tsx
  3. die `.karte`-Regeln, die `:root`-Variablen und `--radius` in globals.css
  4. die Schriften (`--schrift-display`, `--schrift-text`), gesetzt in app/layout.tsx über next/font
  5. danach die rund 900 festen Radien und Weißhauch-Werte schrittweise auf Token umstellen, sonst bleibt der Stil gemischt
- **Wächter-Tests**, die dabei rot werden können:
  - `tests/design-standard.test.ts`: Token-Werte Ziele 48/44/40, Typo 11/13/15, Ecken
  - `tests/design-kern.test.ts`, `tests/design-privat.test.ts`, `tests/design-finanzen.test.ts`:
    - Fließtext nicht unter 13 px
    - `Seite` statt eigenem h1
    - nichts mehr aus `schlank.tsx`
    - SymbolKnopf und HakenZiel
  - `tests/design-oberflaeche.test.ts`
  - `tests/zuhause-hell.test.ts`, `tests/privat-zuhause.test.ts`
  - `tests/kugeln.test.ts` (kein Farb-Literal im Kugel-Ordner)
  - `tests/arbeitsflaeche.test.ts`, `tests/flaeche*.test.ts`
  - `tests/manni-mission.test.ts`
  - `tests/aufraeumen-etappe1.test.ts` (jede Seite steht in `SEITEN_SUCHE`), `tests/wege-seiten.test.ts`
  - `tests/oberflaeche-neutral.test.ts`
  - Regeln dazu in `DESIGN_STANDARD.md` und `MANNI_DESIGN_PROMPT.md`

---

## Die 15 größten Lücken auf dem Weg zu „alles über Vision Control“

| # | Bereich | Was fehlt | Aufwand |
|---|---|---|---|
| 1 | Alle | **Kein allgemeines Ablauf-Format für Manni** mit Schritten, Zustand auf dem Server und einem Verweis je Schritt (Ansicht, Karte, warten auf Person). Heute sind nur einzelne Karten und Head-Threads sichtbar. | groß |
| 2 | Alle | **Manni kann keinen einzelnen Datensatz öffnen.** Gemeint sind Fall, Rechnung, Aufgabe, Termin, Ziel, Meilenstein, Notiz, Kampagne, Event, Prozesslauf, Gesellschaft. `ansicht_zeigen` braucht dafür einen Parameter `id` und Adressen über `WEG`, die gegen die Sicht geprüft werden. | mittel |
| 3 | Privat (15) | **Privat ist in Vision Control ganz ausgeschlossen**: kein Business-Modus, keine Bühne in `ManniPanel`, Familie und Kontakte ohne Werkzeuge. | groß (Entscheidung + Umbau) |
| 4 | Finanzen (6) | Kein Lesen von **Liquiplan/Planposten, Buchungen, Kontoständen, Steuern**. Keine Aktion zum Kategorisieren, Zahlung zuordnen, Kontoauszug, Storno. | mittel |
| 5 | Finanzen (6) | **Monatsabschluss, Rechnungs- und Mahnlauf** sind keine geführten Abläufe. Manni kann nur einzelne Aktionen auslösen, kein „alle überfälligen mahnen“. | mittel |
| 6 | Fulfillment (9) | Manni kann keinen **Fall starten** und keine Schritte abhaken. Kein Mandat beenden, keine Analyse und keinen Wirkungsbericht. | mittel |
| 7 | Prozesse (10) | Manni sieht **keinen einzelnen Lauf mit Schritten** und kann Läufe nicht anhalten, abbrechen oder scharf schalten. | mittel |
| 8 | Planung (4) | Kein Lese-Werkzeug für **Ziele, Meilensteine, Routinen, Kapazität** mit Kennungen. Ziel und Meilenstein lassen sich nicht ändern. Keine geführte Wochenplanung. | mittel |
| 9 | Inbox (5) | **WhatsApp** nicht lesbar und nicht sendbar. Keine Aktionen erledigt, später, zuordnen. Keine neue Mail. | mittel |
| 10 | Aufgaben (2) | Keine Projekt- oder Listen-Struktur, kein Umhängen, keine Beschreibung oder Notiz, kein Papierkorb oder Archiv, keine Vorlagen oder Serien. Der Aktions-Bereich `aufgaben` ist leer. | klein bis mittel |
| 11 | Heute (1) | Top 3 und Briefing weder lesbar noch festlegbar. Ritual und Tagesstart ohne geführten Ablauf (Zustand im React-State). | klein |
| 12 | Marketing (7) | **Social** (Bestand `social--<h>`) und **Website** ohne Werkzeug, Website nicht in `SEITEN_SUCHE`. Newsletter, Redaktion und Segmente nicht öffnenbar. Kampagne und Event nicht anlegbar. | mittel |
| 13 | Agenten (13) | Kein Werkzeug für Stapel und Freigaben, Kosten, Not-Aus, Zeitpläne, Head-Threads. `heads_lage` kennt nur Sales, Marketing und Event (nicht Finance und Recht). | klein bis mittel |
| 14 | Unternehmen (11) | Pflichten, Risiken, Beschlüsse, Marken direkt nicht lesbar. Der Aktions-Bereich `unternehmen` ist leer. Ereignis-Assistent nicht führbar. | mittel |
| 15 | Bühne / `?fenster=1` (Q1) | Merkmal erst nach der Hydration und nur im iframe. Dialoge (`UpdateHinweis`, `Willkommen`, `NetzwerkenPopup`) erscheinen je Fenster. Seiten-Unternavigation und der Kopf bei einer einzelnen Ansicht bleiben stehen. Außerdem fehlt eine einheitliche Bühnen-Darstellung ohne die rund 900 festen Stilwerte (Q3). | klein (Fenster) bis groß (Stil) |
