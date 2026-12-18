# Bereichsregeln `lib/business`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Bereich je Einheit — die Selbstständigkeit gehört zu Privat (05.10., Branch `selbst-privat`, nur lokal; UPDATES.md)
Kevin 05.10.: „Selbstständigkeit raus aus Business“ — „Ja, überall unter Privat“ — „Ich habe in der Selbstständigkeit einfach ein Gewerbe
angemeldet“ — „Runway Privat zählt das Konto der Selbstständigkeit mit“. **EINE Zuordnung** in `lib/einheiten.ts`: `RECHTSART` (kdc =
Einzelunternehmen, kdv/ug = Kapitalgesellschaft) → `BEREICH_JE_EINHEIT` (Vorgabe: Einzelunternehmen → privat, Kapitalgesellschaft → business; je
Instanz über `NEXT_PUBLIC_MAKE_OS_EINHEITEN` `{"kdc":{"bereich":"business"}}` umstellbar). Lesen NUR über `bereichVon`, `BUSINESS_GESELLSCHAFTEN`,
`PRIVAT_GESELLSCHAFTEN`, `istBusinessGesellschaft`, `gehoertZuPrivat`, `bereichVonFirma` (Firmen-Posten: ohne Firma/unbekannt = Business wie bisher),
`bereichVonGesellschaft` (CRM: „offen“ = Business), `BUSINESS_EINHEITEN_NAMEN`, `GEHOERT_ZU_PRIVAT` — **nie `kdc` als Sonderfall abfragen.**
- **Business-Index:** Sichten = Gesamt + Business-Gesellschaften; `ladeRoh` filtert serverseitig (Konten, Rechnungen, Zahlungen, Merk-/Planposten,
  Abschlüsse, Einstellungen, Deals/Mandate einer Privat-Einheit kommen nicht an; Grundlage/V1 nur, wenn die Selbstständigkeit Business ist);
  `?scope=kdc` → 400, Abschluss/Einstellungen für kdc → 400 „gehört zu Privat“; gespeicherte kdc-Werte bleiben im Speicher. Operative Kennzahlen in
  Gesamt (`firmenFuerKennzahl`): die Business-Firmen, die die Kennzahl nicht ausnimmt — Auslastung/Tagessatz bei uns „keine Daten“.
- **Spaces/Aufgaben:** `spaceBereich`/`bereichVonSpace` (lib/make-one/space-regeln.ts, lib/aufgaben/struktur.ts): Space `kdc` ist ein Firmen-Space im
  Privat-Bereich — `uebernehmen` setzt `space: 'privat'`, Kennung/Einheit/Projekte bleiben; Leiste: eigener Reiter neben Privat, „Firmen ▾“ nur Business;
  `einheitErlaubt` (Einheit auch in Firmen-Spaces unter Privat); Fluss `aufgaben` mit `space` serverseitig gefiltert; Brain-Kugel: kdc-Aufgaben privat.
- **Liquidität:** `nurBusiness`/`businessFirmen`/`vorschau(…, ohnePrivat)` lassen Privat-Einheiten weg (ausdrücklich `nurFirma` kdc rechnet weiter);
  `ohnePrivatPosten` = nur „ausdrücklich privat“ (Steuern, CRM-Umsatz). Lichtfäden/Kalender/Fristen: `bereichVonFirma`/`gehoertZuPrivat`.
- **Steuern:** gewerblich (STANDARD kdc `einzel` + Gewerbesteuer); mit Finanzplanung kommen Rechtsform/GewSt aus deren Steuerprofil
  (`mitFinanzplanung`), ESt gemeinsam + GewSt aus `estGemeinsamFuer` (lib/finanzen/est-gemeinsam.ts → `estJahre`, EINE Rechenquelle; die Steuerquote
  zählt nicht mehr). Seite unter Privat (alles) und Business (`?space=business` bzw. `finanzRecht: 'business'` → `steuernNurBusiness`, Schreiben auf
  Privates → 403 `businessSchreibenErlaubt`). Aufgaben-Abgleich immer über alle Fristen.
- **Finanzplanung:** Runway Privat = Privatkonten + Luft + `frei` der Selbstständigkeit (lib/finanzen/szenarien.ts); `sicht.ts` liest die Liste aus
  `BUSINESS_GESELLSCHAFTEN` (die Achse `kdc` bleibt dort fest privat).
- **Tests:** tests/selbst-privat.test.ts (Vorher → Nachher, Umzug Altbestand, Plattform-Umstellung). Mechanik-Tests mit der Selbstständigkeit im Business
  setzen die Instanz-Einstellung per `vi.hoisted` (business-index, business-modell, business-verankert, finanz-einheiten-summen, kapazitaet).
- **Teil 2 (05.10. abends, Branch `selbst-privat-2`, Kevins Entscheidungen; UPDATES.md):**
  - **Arbeit ≠ Bereich:** zweite Zuordnung je Einheit `ZAEHLT_ALS_ARBEIT` (Vorgabe aus der Rechtsart: jede Firma und jedes Einzelunternehmen ja, Privat nie; je
    Instanz `{"kdc":{"arbeit":false}}`). Lesen NUR über `zaehltAlsArbeit`, `ARBEIT_GESELLSCHAFTEN`, `ARBEIT_EINHEITEN_NAMEN`, `privatArbeitsEinheit` (Privat-Einheit,
    deren Zeit Arbeit ist), `privatEinheit`, `PRIVAT_EINHEITEN_NAMEN`. Zeit & Fokus, Zeit je Einheit/Mandat und Kapazität rechnen ARBEIT, nicht „Business“.
  - **Planung (Ziele, Meilensteine, Routinen, Blöcke): Bereich abgeleitet, Speicherform bleibt** — `lib/planung/bereich.ts`: `wirksamerSpace` (Privat-Einheit →
    privat, sonst gespeicherter Space), `speicherSpace` (Schreibweg: Privat + Privat-Einheit wird als `business` + Einheit abgelegt — die Form, die der alte Stand
    kennt; nichts geht beim Rückweg verloren), `zaehltAlsArbeit` (Kapazität). `meilensteinSpace` ist jetzt der abgeleitete Bereich; `meilensteinSpeicherSpace`
    nur für Schreibweg, Mandat-Bezug und den Aufgaben-Space der Meilenstein-Liste (die Liste zieht NIE um). `spaceVonZiel`/`spaceVonRoutine` ebenso abgeleitet.
    Ansichten lesen nur darüber (Horizont, Ziele/Meilensteine, Ziel-/Meilenstein-Detail, Fenster, Routinen, Lichtfäden, Kalender-Fristen, Fluss, Brain-Kugel,
    Brain/Manni-Kontext, Loop, Säulen-Ansicht); der Business-Index filtert Meilensteine der Privat-Einheit serverseitig (`ladeRoh`). Einheiten-Chip einer
    Privat-Einheit in Privat-Farbe; im Privat-Filter ist die Privat-Einheit beim Anlegen wählbar. Neu nie `z.space === …` für den Bereich lesen.
  - **Fokus:** Privat-Blöcke behalten eine Zuordnung nur, wenn sie zu einer Privat-Arbeits-Einheit führt (Aufgabe im Space der Selbstständigkeit, Einheit, Mandat;
    `zuordnungSaeubern` → `arbeitImPrivat`); `arbeitsPruefer(aufgaben, mandate)` → `bloeckeImZeitraum(…, istArbeit)` (ohne Prüfer wie bisher nur Business);
    `AufgabeKurz.arbeit`; Zeilen der Zeit je Einheit tragen `bereich` (Selbstständigkeit als „Privat · …“, nie Business-Einheit); Fokus-Blöcke-Karte: Privat-Block
    „Arbeit · Selbstständigkeit“ zuordnen.
  - **Monatsabschluss unter Privat:** `/api/privat/abschluss` (GET/POST, `finanz-privat`, `privatFinanzZugang`) — EIN Bestand `business-abschluesse`, getrennt über
    den Bereich der Firma (`ladeAbschluesse/speichereAbschluss/loescheAbschluss(…, bereich)`, falscher Bereich → 400). Karte = `MonatsabschlussKarte` mit
    `firmen`/`adresse` unter Privat › Finanzplanung › Selbstständigkeit. Business-Index unverändert 400 für kdc.
  - **Vorauszahlungen eine Quelle:** `prognose().vorauszahlung` — mit Finanzplanung zählen NUR `EstJahr.vorausgezahlt` (ESt zuerst, Rest GewSt), die Beträge der
    Steuer-Einstellungen nicht (Hinweis „ungenutzt“); ohne Plan die Steuer-Einstellung. Wächter tests/steuern.test.ts („kein Doppelabzug“).
  - **Runway Privat** mit `frei` der Selbstständigkeit: von Kevin bestätigt (05.10. abends).
  - Tests: tests/selbst-privat-2.test.ts (Umzug Altbestand Ziel-Kette/Meilensteine/Routinen/Blöcke, Arbeit, Instanz-Umstellungen), tests/selbst-privat-2-routen.test.ts
    (Monatsabschluss-Route: Rechte, Bereichsgrenze, EIN Bestand; Kapazität mit Privat-Fokusblock).
  - **Plattform-Schuld (nicht gebaut):** Zuordnung je Einheit (Bereich, Arbeit) kommt heute nur aus der Build-Variable; aus Register/Inhaber-Einstellung braucht
    sie eine Laufzeit-Zuordnung statt Modul-Konstanten (Bauplan in UPDATES.md › selbst-privat-2).
- **Teil 3 — Fulfillment für die Selbstständigkeit (25.10., Branch `fulfillment-selbst`, nur lokal):** bis zur Übernahme läuft die Lieferung über die Privat-Arbeits-
  Einheit. **EINE Regel** in lib/fulfillment/regeln.ts: `istFulfillmentMandat` = Business wie bisher (`istBusinessMandat`, auch „offen“/`g-…`) ODER
  `istPrivatArbeitsMandat` (Gesellschaft = `privatArbeitsEinheit`); eine Privat-Einheit ohne Arbeit (`{"kdc":{"arbeit":false}}`) → 400 „gehört zu Privat“ wie bisher.
  Der BEREICH bleibt Privat: Finanzen, Liquidität, Steuern, Business-Index unverändert — Säule `ff` nur Business (`ffKennzahlenFuerIndex` filtert `istBusinessMandat`),
  Zielbild/Kreislauf der Planung bleiben `imBusiness`, Manni `fulfillment_lage` und Heads-Pakete nur Business. Gilt für Fall (starten/Reise/Ops), Kandidaten, Cockpit,
  „Heute im Fulfillment“, Deal-/Mandat-Einhänger, Onboarding, Kunden-Link (`fulfillmentMandat`), Wirkungsbericht, Analyse/Dossier, Leistungstreppe (`kundenZeilen(…,
  { mitArbeit })`, `imFulfillment`; Katalog-Stufen `katalogTreppe`/`katalogAnsicht` auch für Produkte der Einheit, das Head-Paket `treppeFuerHead` ohne sie) und
  Report (Morgenlauf + fester Schritt mit DEMSELBEN Kreis).
  - **Trennung serverseitig:** `FulfillmentTor.privat` = Konto-Sicht `privat` (nie `finanzRecht: 'business'`) UND nicht `?space=business`; jede Liste filtert
    `mandatInSicht(g, z.privat)`, jede Route mit EINEM Mandat ruft `mandatAusserSicht(z, id, 'lesen'|'schreiben')` (404 bzw. 403; Link/Unterlage über
    `mandatVonEintrag`). Prozesse: `ProzesseTor.privat` (nur das Konto — die Prozess-Oberfläche schickt `space=business` als Modul-Angabe), Läufe zu solchen Mandaten
    über `verborgeneMandate` (Läufe-Route, Landkarten-Zahlen `landkarteLesen(…, { privat })`, Paket-Kunden `paketFuerWerkstatt(…, { privat })`, Produkt-Werte der Masken).
    Leistungstreppe `treppeLage(person, heute, { nurBusiness })` (Kontosicht; `?space=business`), Treppen-Schritte/Report → 403. Stapel: Vorschläge mit Bezug
    `fulfillment`/`produkte` am Mandat der Einheit bekommen den Bereich Privat (lib/manni/bereich-server.ts — ein Konto „nur Business“ sieht sie nie); Vorschläge/Glocken/
    Aufgaben nie an ein Konto „nur Business“ (`personenFuer`/`vorschlagPerson`, `verantwortung`, Puls-`empfaenger`). Heute › Business: `HeuteImFulfillment sicht="business"`.
  - **Kennzeichen:** `bereichsKennzeichen(g)` → `{ bereich: 'privat', einheit }` an Cockpit-Zeile, Fällen, Mandaten, Kandidaten, Deals, Treppen-Zeile; Oberfläche
    `BereichMarke` (components/os/fulfillment/reise/teile.tsx, Privat-Farbe `SPACE_FARBE.privat` wie der Einheiten-Chip) — Fall-Seite, Heute-Liste, Onboarding.
  - **Aufgaben:** EINE Regel `fallAufgabeSpace` (Fulfillment UND Prozess-Läufe `aufgabeOrt`): Mandat der Einheit → `space: 'privat'`, `spaceId` = die Einheit (nie der
    Mandanten-Space `m-<Firma>` — der steht im Business); sonst wie bisher.
  - **Lauf-Motor:** Ereignisse an Mandat/Fall der Einheit bleiben `bereich: 'privat'` und tragen `arbeit: true` (NUR über `mandatEreignisBereich`, lib/ereignisse/
    quellen.ts — nie Gesundheit, Familie, Finanzen). `ausloeserPasst(…, arbeitErlaubt)`/`ereignisArbeitPasst`: privat ohne Marke nie; mit Marke nur für Prozesse, auf
    die das Produkt des Mandats zeigt oder die als Begleit-Prozess am Fall andocken (`arbeitErlaubtFuer`, lib/prozesse/produkt-bindung.ts) — ein allgemeiner Business-
    Prozess hört nie darauf. Ebenso Wecken (`wartetAuf`), Datum-Auslöser (Start/Ende des Mandats, `fall.termin`), bestehende Fälle beim Scharfschalten; „Gesellschaft
    des Falls“ am Mandat darf die Einheit sein (Deals der Einheit nicht — die Kundengewinnung bleibt Business).
  - **Rückweg:** nur optionale Felder (`Ereignis.arbeit`, Antwort-Felder `bereich`/`einheit`); der alte Stand liest `arbeit` nicht (privat → nie an Prozesse), blendet
    Fälle der Einheit aus (bleiben gespeichert) und liest die Aufgaben im Space der Einheit wie jede Privat-Aufgabe. Tests: tests/fulfillment-selbst.test.ts (Vorgabe:
    Arbeit), tests/fulfillment-selbst-ohne-arbeit.test.ts; die älteren Grenz-Wächter (c1/c2/c3, fundament, prüf-funde, Werkstatt e1/Felder, Überführung-Gold) laufen
    mit `{"kdc":{"arbeit":false}}` (per `vi.hoisted`) und prüfen so „Privat ohne Arbeit bekommt nichts“ unverändert.

## Selbstständigkeit wieder im Business (02.11., Branch `kdc-business`; UPDATES.md 02.11.)
Kevin 02.11.: „Die Selbstständigkeit gehört wieder komplett zu Business“ (eigene USt-IdNr.) — **ab 01.06.2026 über ihren 0-Punkt**; bleibt Einzelunternehmen,
die Einkommensteuer bleibt gemeinsam privat (`estGemeinsamFuer`/`estJahre` unverändert). Kehrt „Bereich je Einheit — Selbstständigkeit gehört zu Privat“ für
UNSERE Instanz um, ohne Code-Sonderfall: die Zuordnung kommt aus `NEXT_PUBLIC_MAKE_OS_EINHEITEN` `{"kdc":{"bereich":"business"}}` (Vorgabe unserer
Instanz `EINHEITEN_VORGABE` im Bauschritt von `pruefen-und-ausrollen.yml`, eine GitHub-Variable `MAKE_OS_EINHEITEN` gewinnt → Build-Arg; `compose.yml` ebenso; Tests laufen ohne). Ohne Variable bit-gleich wie vorher (Wächter
`tests/kdc-business-ohne.test.ts`, finanzplan-regression-Gold, selbst-privat*). Mit Variable (`tests/kdc-business.test.ts`): Finanzplanung › Business mit Blatt
„Selbstständigkeit“ (ESt-Zeilen/Vorsorge/Gehalt bleiben privat, Business schreibt nur Posten/Kontostart/Darlehen/GewSt-USt — Privates 403), Runway Privat ohne
`frei` der Selbstständigkeit, Konten nur in der Business-Kasse, Steuern › Business ohne ESt, Index/`?scope=kdc`/Monatsabschluss/0-Punkt im Business. Alte
Privat-Fokus-Blöcke und Aufgaben mit `space: 'privat'` im Space der Selbstständigkeit zählen weiter (`selbstArbeitsEinheit`, `gespeicherterSpace`) — nichts
umgeschrieben. Bewusst nicht: Rechenkern startet die Achse weiter mit `selbst.kontoStart` (Formeln bis Kevins Wort). Weiter gilt: nie `kdc` abfragen, nur `bereichVon` & Co.

## 0-Punkt (Eröffnung) je Business-Gesellschaft (05.10., Branch `nullpunkt`, nur lokal; UPDATES.md, FINANZPLANUNG_JETZT.md)
Kevin 05.10.: „Bring in Business einen 0-Punkt rein. Ich lade alles hoch an Zahlen.“ Je Gesellschaft mit Bereich Business (`BUSINESS_GESELLSCHAFTEN`):
Stichtag + Anfangsbestand (Kontostand, offene Forderungen/Verbindlichkeiten). Ab dem Stichtag rechnet die Gesellschaft neu; Älteres bleibt gespeichert und
sichtbar („vor dem 0-Punkt (archiviert)“), zählt aber nicht. Nichts wird gelöscht.
- **EINE Quelle:** Bestand `business-eroeffnung` (`{ eintraege: Eroeffnung[] }`, Speicher-Register). Jede Änderung = neuer Eintrag (`er-<uuid>`), „Rückgängig“
  setzt `zurueckgenommenAm` am jüngsten → der vorige gilt. Geltend = jüngster nicht zurückgenommener je Gesellschaft (`geltendeEroeffnungen`). Rein:
  `lib/business/eroeffnung.ts` (Server UND Browser), Server: `lib/business/eroeffnung-server.ts`, Route `/api/business/eroeffnung` (GET/POST `setzen` |
  `zuruecknehmen`, optional `basis` = Kennung der gesehenen Eröffnung → 409). Rechte: Haushalt des Inhabers lesen; schreiben Inhaber oder Konto mit Haushalt
  (volles oder `finanzRecht: 'business'`), nie Dienstweg/Manni; Privat-Einheit/`privat` → 400 (`GEHOERT_ZU_PRIVAT`). Protokoll über `protokolliere`, Lesen `leseZugriff`.
- **EINE Wirkungsstelle:** `abEroeffnung(bundle, geltende)` (Server: `mitEroeffnung(bundle)`) — Konten: Anfangsbestand, außer Kontostand-Datum NACH dem Stichtag
  (`kontoQuelle`), fehlendes Konto entsteht; Rechnungen (Datum → Fälligkeit → bezahlt am), Zahlungen (Fälligkeit), Planposten (einmalig `ab` / `bis` vor dem
  Stichtag) davor → `archiv`; offene Posten der Eröffnung als Rechnung „gestellt“/Zahlung „offen“ mit Kennung `er-…` und `eroeffnung: true` (Links `WEG.rechnung/
  zahlung` führen dann zu `WEG.eroeffnung()`). Abschlüsse (`abschlussVor`, Monat < Stichtag-Monat), Buchungen (`buchungVor`, Firma aus `ort`), Controlling-Monate nur
  wenn JEDE Business-Gesellschaft eröffnet ist (`gesamtAbMonat`). Ohne Eröffnung: dieselben Listen (bit-gleich). **Neue Stelle, die Firmen-Konten oder Business-
  Posten summiert → durch `abEroeffnung`/`mitEroeffnung` ziehen, nie eigene Stichtag-Sonderfälle.** Heute: `ladeRoh` (Business-Index/Cockpit, Manni, HoF-Index,
  Wachstums-Score), Fluss „Für dich“ Business, Head of Finance (`ladeFinanzbild`, Checkliste), Schilde (`risk.ts`), Brain-Kontext, Startfläche, `state/finance`
  (Kasse), Controlling-Analyse; Browser: Zahlen › Business, Liquidität (+ Kennzeichen an Planposten/Kontoständen), Controlling, Rechnungen & Zahlungen (Summen +
  Kennzeichen). Bewusst nicht: Steuern, CRM-Umsatz je Kunde, Lichtfäden/Kalender-Fristen, Privat.
- **Finanzplanung:** `FinanzDaten.eroeffnung` (Lese-Feld, `ladeFinanzplan` → `mitKontoStart`, nie gespeichert, nicht in `ERLAUBT`) → `rechneUG`: im Stichtag-Monat
  startet `konto`/`kdv` beim Anfangsbestand, Handwert gewinnt; ETag von GET `/api/finanzplan` umfasst den Bestand. Blatt: `abMonat` (Monate davor „vor Eröffnung“,
  „Plan gesamt“ ab Stichtag). Die zwei Kern-Zeilen sind Kevins Auftrag vom 05.10. (sonst gilt „Formeln unverändert bis Kevins Wort“).
- **Oberfläche:** `components/os/business/Eroeffnung.tsx` (`EroeffnungKarte` im Business-Cockpit vor dem Monatsabschluss, `useGeltendeEroeffnung` für Ansichten,
  Ereignis `make-eroeffnung-geaendert`); Monatsabschluss-Karte kennzeichnet archivierte Monate (`stichtage`); Unternehmen › Steckbrief verlinkt.
- Tests: tests/nullpunkt.test.ts (rein, Kern, Route, Index vorher → nachher, Rechte, Historie/Rückgängig, bit-gleich ohne Eröffnung).

## Business-Index (seit 25.09.2026)
- Business-Index mit eigenen Zahlen: Finanzielle Gesundheit 50 · Personal 30 (bis 04.10. „Unternehmer-DNA“,
  Kennung `ud` bleibt) · Markt & Kunden 20 (bis 14.10. „Markttraktion“, Kennung `mt` bleibt; enthält den Traktions-Score als EINE Kennzahl — Kevin 14.10.) (arithmetisch), dazu Fokus & Zeit 10 % (die drei skaliert ×0,9) und seit 04.10.
  Kapazität 15 % (alle übrigen ×0,85, zählt nur mit Messung — Abschnitt „Kapazität“) — Text
  überall aus `SAEULEN_TEXT` (lib/business/register.ts). Nur Struktur + Standard-Kennzahlen übernommen — kein Code,
  keine Daten aus KEMARIS/POINCAP/HubSpot. Plan + Entscheidungen: `BUSINESS_KSI_PLAN.md`.
- `lib/business/` (register · messen · index · speicher), API `app/api/business`, Cockpit
  `/os/business` (Kopf-Ring „Business“; `/os/saeule/business` leitet dorthin).
- **Eine Wahrheit:** Business-Säule des Wachstums-Scores = Business-Index (Gesamt);
  Business-Hälfte der Finanzen = Finanzielle Gesundheit. Neue Business-Kennzahlen gehören ins
  Register, nicht als Einzelfaktor in `performance.ts`.
- Sichten: Gesamt + die Business-Gesellschaften (`BUSINESS_GESELLSCHAFTEN`, Vorgabe kdv · ug); Privates nie. Die Selbstständigkeit (kdc) gehört seit 05.10. zu Privat und ist keine
  Sicht mehr (`?scope=kdc` → 400; Abschnitt „Bereich je Einheit“, je Instanz umstellbar). Die Kredite im V1-Export (`grundlage.schulden`) sind PRIVAT — nie in Business-Kennzahlen.
- Zugang: Haushalt des Inhabers (`lib/zugang/haushalt-inhaber.ts`, auch für den Kalender).
- Verankert: Fachseiten zeigen ihre Kennzahlen (`IndexStreifen`: Zahlen, Markttraktion,
  Mandate); Manni `business_index` (frei) und `monatsabschluss_erfassen` (Freigabe); der
  Head of Finance bekommt `business_index` im Datenpaket und Hinweise bei Rot/fehlendem
  Monatsabschluss (`lib/business/fuer-chef.ts`); Feinjustierung: eigene Schwellen je
  Kennzahl (alle Sichten oder eine Firma), Jahresziele je Firma, Verlauf 90 Tage.
