# Manni bedient die ganze Software — Baupakete (19.12.2026)

Ziel (Inhaber): „Manni soll die ganze Software selber ausfüllen, öffnen und bedienen können — mein kompletter Assistent.“
Eine Abdeckungs-Prüfung fand 25 Lücken (schreibende Wege der Oberfläche, die Manni nicht erreicht). Sie werden in sechs Paketen
gleichzeitig gebaut. Jedes Paket hat EIGENE Dateien; die wenigen gemeinsamen Stellen stehen unten.

## Regeln für alle Pakete
- Lies zuerst lib/manni/CLAUDE.md (Regeln, Muster) und die Bereichsregeln deines Bereichs (lib/<bereich>/CLAUDE.md).
- **Über VORHANDENE Routen der Oberfläche**: neue Fähigkeit = Zeile im Aktions-Katalog deiner Teil-Liste
  `lib/manni/aktionen/<paket>.ts` (Form `AktionDef` in `aktionen/typen.ts`, Vorbilder in lib/manni/aktionen.ts) ODER neue Art in einem
  vorhandenen Werkzeug. Der Körper der Anfrage ist genau der, den die Oberfläche schickt (Route lesen!). Nie direkt in Bestände schreiben.
- **Human-in-the-Loop:** jede schreibende Wirkung ist eine KARTE im Stapel; `wirkung: 'aussen'` (geht an Dritte) und `'geld'` nur per Klick
  in der eigenen Sitzung; Löschen/Archivieren nur als Karte mit klarer Vorschau (was, wie viele, rückholbar?) — wo es einen Papierkorb gibt,
  Papierkorb statt endgültig. Stand festhalten (`stand`), wo die Route einen Stand prüft (409).
- **Sicht serverseitig:** Business-Aktionen nie im Modus Privat (lib/manni/aktion-werkzeug.ts lehnt im Privat-Modus alles außer `bereich:
  'planung'` ab — Paket Privat ergänzt dort `'privat'`), Privat nie im Business; Konto „nur Business“, fremder Haushalt → abgelehnt.
  Gesundheit (Art. 9): `gesundheitSchreibSperre`/Einwilligung beachten.
- Person nur aus der Sitzung; fremder Text gekapselt; nichts still kürzen (Grenzen → Fehlersatz); keine Namen/Firmen/Beträge im Code;
  Adressen nur über `WEG` (lib/wege.ts); Kennungen über `neueKennung`.
- **Auffindbar machen:** neue Arten/Aktionen in der Beschreibung des Werkzeugs nennen, in lib/manni/werkzeug-wahl.ts beim passenden Bereich
  greifen lassen; neues WERKZEUG (nur wenn nötig) zusätzlich: Register, Werkzeug-Vertrag (`NEU_SEIT_V3` in tests/werkzeug-vertraege.test.ts),
  Klartext in lib/manni/werkzeug-worte.ts, ggf. lib/datenschutz/ki-werkzeuge.ts.
- **Tests:** eigene Wächterdatei `tests/manni-abdeckung-<paket>.test.ts` — je Fähigkeit: geht im richtigen Modus, abgelehnt im anderen,
  Karte statt Direktwirkung, außen/Geld nie ohne Sitzung, Stand-Konflikt → 409/Fehlersatz. Nur erfundene Daten (@example.invalid).
- Keine Commits, kein Push. Keine volle tsc (macht die Hauptsitzung), aber typsauber; Lint der geänderten Dateien (`npx next lint --file …`).

## Gemeinsame Dateien (mehrere Pakete ändern sie gleichzeitig — VOR jedem Edit neu lesen, nur eigene Zeilen anhängen)
`lib/manni/aktion-werkzeug.ts` (z. B. `AKTION_ROUTEN`, Privat-Regel) · `lib/manni/innen.ts` (erlaubte Routen) · `lib/manni/werkzeug-wahl.ts` ·
`lib/manni/werkzeug-worte.ts` · `tests/werkzeug-vertraege.test.ts` · `tests/manni-rechte.test.ts` („Katalog festgeschrieben“ — neue Kennungen
dort nachtragen) · `tests/manni-aktionen.test.ts`. NICHT anfassen: lib/make-one/*, app/globals.css, app/layout.tsx, components/os/manni/*
(außer dein Paket nennt es), lib/neuigkeiten/eintraege.ts (macht die Hauptsitzung — nenne deine Neuerungen im Bericht in einfachen Sätzen).

## Pakete (Routen-Dateien jeweils app/api/<pfad>/route.ts)
**P1 Vertrieb** (`aktionen/vertrieb.ts`, lib/manni/crm-vorschlag.ts, crm-werkzeug-defs.ts): Kontakt neu anlegen (`state/kontakte` PATCH) ·
Firma anlegen (`crm/bestand` PATCH, Liste firmen) · Deal: Wert, Titel, Zuständig ändern · Angebot: neue Version, als gesendet vermerken,
Versand (`crm/angebot` POST `version`/`gesendet`/`brevo-senden` — Versand = außen) · Formular „Angebot anfordern“, externe Links
(`crm/formulare`) · Netzwerken: Person erfassen, Danke raus, Status (`netzwerken`, `crm/netzwerk`) · Kontakt/Firma/Deal archivieren bzw. in den
Papierkorb (Karte).
**P2 Marketing, Events, Übergabe** (`aktionen/marketing.ts`, neu lib/manni/marketing-werkzeuge.ts falls nötig): Kampagne planen, Schritte als
Aufgaben (`crm/kampagnen`) · Event anlegen/ändern, Gast hinzu/weg, Teilnahmen (`crm/events`) · Umsatzziele, Leadkanäle (`crm/planung`) ·
Übergabe Sales → Lieferung, Kundenlink (`crm/uebergabe`, `fulfillment/kunde`) · Vertrag anlegen/fertigstellen/senden (`vertraege`) ·
Newsletter Test/Versand, Social-Beitrag in der Werkstatt, Community-Antwort (`brevo/newsletter`, `social/werkstatt`, `social/community` — außen).
**P3 Finanzen** (`aktionen/finanzen.ts`, lib/manni/finanz-werkzeuge.ts): Rechnung stornieren (Geld), zurückziehen, kopieren, zuordnen
(`rechnung`) · Buchung kategorisieren, Regel lernen (`state/buchungen`, `finanzen/buchhaltung`) · Konten & Kontostände (`finanzen/konten`) ·
Finanzplanung Business, Steuern (`finanzplan`, `steuern`) · Beleg übernehmen (`beleg`, `beleg/uebernehmen`).
**P4 Kalender, Aufgaben, Planung** (`aktionen/planung.ts`, lib/manni/termin-werkzeug.ts, aufgaben-/projekt-/planung-werkzeuge): Termin Titel/
Ort/Gäste ändern (`kalender/termin` PATCH) · Aufgabe: Beschreibung und Felder; Aufgabe/Projekt archivieren/Papierkorb (`state/tasks`) · Ziel
ändern/abschließen/archivieren, Routine anlegen/ändern (`state/ziele`, `state/routinen`) · Kapazität, Fokus-Soll, Zeit umbuchen, Fokus
starten/beenden (`kapazitaet`, `fokus/steuerung`, `state/zeit`, `state/fokus`) · Inbox: zuordnen, übergeben, ablegen (`inbox`, `inbox/uebergaben`,
`inbox/ablegen`).
**P5 Unternehmen** (`aktionen/unternehmen.ts`, lib/manni/unternehmen-werkzeuge.ts, lib/manni/buehne-datensatz.ts für neue Arten): Schild —
Risiko anlegen/bewerten, Dokument-Vermerk, Marke/Domain/Versicherung, Ereignis (`gesellschaften/schild` PATCH) · Register — Steckbrief,
Gesellschafter, Organe, Verträge (`gesellschaften` PATCH) · Beschluss: Abstimmung/fassen, PDF, Folgen vorschlagen (`gesellschaften/beschluesse`)
— nie rechtliche Bewertung, Hinweis „keine Rechtsberatung“.
**P6 Privat** (`aktionen/privat.ts`, lib/manni/privat-werkzeuge.ts, sport-werkzeuge.ts): Erholung, Körper-Profil, Alltag
(`gesundheit/erholung|koerper|alltag`) · Rezept anlegen, Einkaufsposten abhaken (`ernaehrung/*`) · Routine je Person · Familie: weitere
Listen (Dates, Gespräche, Wertschätzungen), Zielkarten, Familienrunde (`familie`, `familie/zukunft`, `familie/runde`) · Haushalt: Budget,
Sparziele, Fixkosten (`haushalt`, `haushalt/sparziele`, `haushalt/aktion`) · private Kontakte (`state/netzwerk`, Seite Menschen): lesen,
notieren. Alles NUR im Modus Privat.

## Bericht je Paket
Je Lücke: gebaut / nicht gebaut (mit Grund), Name der Aktion/Art, Dateien, Testergebnis; dazu 3–6 einfache Sätze „Was ist neu“ für Menschen.

# Runde 2 (19.12. abends) — nach der zweiten Abdeckungs-Prüfung
Es gelten dieselben Regeln und gemeinsamen Dateien wie oben. Fünf Pakete gleichzeitig; je eigene Teil-Liste und eigene Wächterdatei
`tests/manni-abdeckung2-<paket>.test.ts`. Paket S ändert `lib/manni/aktion-werkzeug.ts` am stärksten (Katalog-Text) — die anderen hängen dort
NUR Zeilen an `AKTION_ROUTEN` an und lesen vorher neu.

**S Schärfen** (lib/manni/aktion-werkzeug.ts, aktionen/typen.ts, privat-aufloesen.ts, aktionen/privat.ts, werkzeug-wahl.ts, freigabe-schutz.ts):
(1) FEHLER: `privat-aufloesen.ts` löscht das System-Feld `an` bei jeder Privat-Aktion — `fixkosten_markieren` nutzt `an` als Feld der Person;
„Marke wegnehmen“ tut das Gegenteil. Beheben + Test an=false. (2) Katalog-Beschreibung von `aktion_vorbereiten` (heute ~44.600 Zeichen, immer
ganz, nennt sich „(Business)“): nach MODUS schneiden (Privat sieht nur planung+privat, Business nie privat), volle Zeile nur für die im Zug
getroffenen Bereiche, sonst „Kennung: Titel“; `enum` nach Modus; „(Business)“ raus. (3) Feld `liestAus` je Aktion (welches Lese-Werkzeug die
Kennungen liefert) — das Werkzeug kommt in der Werkzeug-Wahl mit, sobald der Bereich trifft; fehlende Wörter (Urlaub, Vertrag schicken,
archivier …). (4) Wirkung `loeschen` im Katalog (nur Klick aus der Sitzung, wie außen/Geld): `event_gast_weg`, `kundenlink_widerrufen` u. ä.
darauf umstellen; `beschluss_fassen` und `register_gesellschafter` auf „nur Klick“ heben; Schild-Aktionen mit Gewicht (Risiko, Marke …) nicht
über einen Kanal.
**L Lieferung** (`aktionen/lieferung.ts`): Leistungstreppe/Fortschritt je Mandat, Report (`crm/treppe`, `crm/treppe/report`) · Dossier,
Analyse-Lauf (Kosten → `geld` bzw. bestätigter Betrag), Wirkungsbericht (`fulfillment/dossier|analyse|wirkung`) · `fulfillment` PATCH
(was die Oberfläche dort schreibt) · Brevo „Neuer Kunde: Projekt starten“ (`brevo/gewonnen`).
**PR Prozesse** (`aktionen/prozesse.ts`): Probelauf, Stellschrauben, Entwurf veröffentlichen (`prozesse/probelauf`, `prozesse/stellschrauben`,
`prozesse/werkstatt`) · Vertrags-Vorlagen (`vertraege/vorlagen`) · Wertelisten, Scoring, Playbooks/Vorlagen, eigene Einwand-Antworten
(`crm/stammdaten`, `crm/scoring`, `crm/vorlagen`, `crm/einwaende`).
**K Kanäle** (`aktionen/kanaele.ts`): Website-Inhalte und -Eingänge (`website/intern`, `website/eingang`) · Social: Kanäle, Folgen, Prüfung
(`social`) · Einzelmail aus Brevo-Vorlage, unzugeordnete Rückmeldungen (`brevo/senden` außen, `brevo/unzugeordnet`) · WhatsApp senden
(`whatsapp/senden` außen) · Anwalts-Mappe (`gesellschaften/recht`).
**D Dateien & Planungs-Reste** (`aktionen/dateien.ts`): Datei aus dem Chat-Anhang als Eingang für Importe/Belege — immer zwei Schritte
(Vorschau lesen → Übernehmen als Karte mit der Vorschau-Kennung): Kontoauszug (`finanzen/konten/auszug`), Beleg lesen (`beleg`),
Finanzplan-/Mandats-/Produkt-Import (`finanzplan/import`, `crm/mandate-tabelle`, `crm/produkte/import`), Unterlagen an Gesellschaft/CRM
(`gesellschaften/unterlagen`, `crm/dateien`) — nur was mit dem vorhandenen Anhang-Weg (lib/manni, `datei_lesen`, DockAnhang) sauber geht,
Rest begründet weglassen · Planung: Nordstern, Einheiten, Meilenstein-Notiz/Verlauf, eigene Meilensteine, Routinen-Erinnerung je Person,
Business-freie Zeiten (`planung/nordstern`, `planung/einheiten`, `planung/meilenstein`, `state/meilensteine-eigen`,
`planung/routinen-person`, `arbeitsrahmen`) · Privat: Sport-Einheit in den Kalender (`sport/kalender`, nur Karte), Rücklage/Schwellen
(`privat`).
