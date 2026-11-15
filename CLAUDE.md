# MAKE OS — Projekt-Regeln

Das private Life & Business OS von Kevin & Malin. Eigenständiges Projekt —
bewusst getrennt von KEMARIS (Firma) und CapOS (Produkt). Next.js 14, läuft
lokal, Route `/os`, Port 3001.

## Team & Sprache
- Antworte auf Deutsch. Kevin bevorzugt klickbare Entscheidungsrunden
  (AskUserQuestion) bei offenen Richtungsfragen.
- Malin und Kevin haben beide vollen Zugriff auf alles in diesem System.
- Diktat-Falle: „Berlin" oder „Marlene" im Diktat meint meist **Malin**.

## Leitbild & Terminologie (Kevin & Malin, 01.08.2026)
- **ZOE-Mentalität, immer:** Wir arbeiten dauerhaft an unserer eigenen
  Software weiter. Ziel ist EINE zentrale Intelligenz mit allen Daten über
  alle Beteiligungen, die auch Familie & Alltag mitsteuert — Fernziel ein
  Sprach-Assistent zu Hause. Immer nach ethisch/moralisch sauberen Maßstäben.
- **KD Ventures UG ist DIE Firma.** Gegründet als „KD Management UG" — dieser
  Name wird überall ersetzt und nie mehr verwendet. KEMARIS ist nur eine
  Beteiligung der KD Ventures (Kevins Hauptfokus, aber Risiko wird gestreut).
  KD-Ventures-Aktivitäten gehen **nie in Konkurrenz zu KEMARIS** — sie ist die
  größte Beteiligung und das größte Gut.
- **Synonyme im Sprachgebrauch:** „die Selbständigkeit" = Kevin Dieckmann
  Consulting (Einzelunternehmen) · „die Beteiligungsgesellschaft" = KD Ventures UG.
- **MAKE Innovation GmbH (seit 30.09., vorher „MAKE OS UG“/„Neue UG“)** = die Gesellschaft mit der Kennung `ug`
  (kurz „MAKE“). Kevin: „Ändere bitte überall in der Software MAKE UG in MAKE Innovation GmbH.“ Die Kennung `ug`
  bleibt überall (Daten, Spaces, FinanzOrt, Adressen, Code-Namen wie `rechneUG`/`steuerUG`); der Name steht NUR in
  `lib/einheiten.ts` (`UG_NAME`, `UG_KURZ`), Altnamen in `UG_ALTNAMEN` werden beim Lesen erkannt. Nicht verwechseln
  mit der KD Ventures UG (kdv) — die bleibt eine UG. Wächter: `tests/umbenennung-make.test.ts`.
- **Gesellschafts-Register (04.10., `lib/gesellschaften/`, Seite `/os/unternehmen` = Business › Unternehmen) — Regel „offene Liste“:**
  `Gesellschaftskennung` (kdc · kdv · ug) bleibt für alles, was RECHNET (Finanzen, Steuern, Rechenkern, Business-Index, Spaces);
  weitere eigene Gesellschaften tragen `g-<uuid>` (`GesellschaftId`/`istGesellschaftId`/`istRegisterKennung` in lib/einheiten.ts) und
  stehen nur im Speicher `gesellschaften--<haushalt>` (derselbe wie die Absender der Angebote — EIN Eintrag je Gesellschaft, alle neuen
  Felder optional IM Eintrag: Steckbrief, `gesellschafter[]`, `beteiligungen[]` (nur fremde Firmen), `vertraege[]`). „Hält“ wird aus den
  Gesellschafter-Einträgen abgeleitet, nie gespeichert. Auswahlen (Deals, Mandate, Produkte, Planung) nehmen die offene Liste
  (`GesellschaftWahl`, `gesellschaftWahl`, `registerEinheitenNamen`); Rechnungen nur über `finanzFirmaFuer` (g-… → null + `NUR_GRUNDDATEN`,
  nie still kdc). EINE Schreibstelle `lib/gesellschaften/server.ts` (Register- und Absender-Route), Stand/409, `bauPruefen`; Zugang nur
  Haushalt des Inhabers (Wächter „Sicht X bekommt nichts aus Y“ in `tests/gesellschaften-register.test.ts`); Cap-Table/Verträge nie in
  der Absender-Antwort. Vertragsfristen → Kalender (`vertragsFristenLesen`, Art `vertrag`), ZOE `gesellschaften_lesen` (frei, nur lesen).
  Keine Namen/Beträge/HRB im Code — der Haushalt trägt sie ein. Archiv = ruhend/aufgelöst bzw. ausgeschieden/beendet, Löschen = Papierkorb
  (ZeileAktionen), endgültig nur ohne Verweise; Morgenlauf-Schritt „Gesellschaften-Papierkorb“.
  Nachtrag 04.10. (Kevins Antworten): Rolle `operativ | holding` im Steckbrief — Holding-Sichten liest der Business-Index aus dem
  Register (`holdingSichten` → `Bestand.holdings` → `kennzahlenFuer(scope, holdings)`; `HOLDING_VORGABE` nur, solange keine feste Gesellschaft
  eine Rolle trägt). Organe (`organe[]`: Funktion, Person/Kontakt, seit/bis) und Beschlüsse (`beschluesse[]`: Datum, Art, Titel, Inhalt,
  Status, Unterlagen — seit 10.10. erweitert um Nummer, Gremium, Beteiligte, Abstimmung, Wirkung und Fassungen, siehe „Beschlüsse & Satzung“ unten) als Listen je Gesellschaft (Reiter „Organe & Beschlüsse“). Erinnerung vor „kündigen bis“: `Vertrag.erinnerungTage`
  (Vorgabe 30, 0 = keine) → `vertragsErinnerungen` (Aufgabe `vte-…` + Meldung Art `vertrag` an den Haushalt, idempotent) im Morgenlauf und
  nach jeder Vertragsänderung. Neue Gesellschaften im Finanzplan: bewusst nicht (Kevin).
  Gründungsfahrplan: Vorlage `lib/gesellschaften/fahrplan.ts` (Ziel + 9 Meilensteine mit `wartetAuf` + Aufgaben), Karte im Steckbrief
  (`components/os/unternehmen/Fahrplan.tsx`), nur über die bestehenden Planungs-/Aufgaben-Schreibwege, feste Kennungen `z-fahrplan-…`/`ms-fahrplan-…`.
- **Unternehmen — die Schichten und Reiter (Karte, Stand 12.10.; Details in den folgenden Absätzen):** Seite `/os/unternehmen` (Business › Unternehmen), Reiter in zwei Gruppen —
  **Lage** (Überblick · Pflichten & Fristen · Dokumente · Risiken · Schutz) und **Akte** (Struktur · Beschlüsse & Satzung · Verträge & Organe · Gesellschaften; darin je Gesellschaft Steckbrief ·
  Gesellschafter · Organe & Beschlüsse · Beteiligungen · Verträge · Unterlagen · Absender), darunter der Gesellschafts-Filter (Alle · je Gesellschaft); Adressen NUR über `WEG.unternehmen`/`WEG.schild`/
  `WEG.beschluss`/`WEG.ereignisAssistent` (`?s=`, `?w=`). **Vier Schichten, jede mit EINER Schreibstelle:** (1) das **Register** `gesellschaften--<haushalt>` (Steckbrief, Gesellschafter, Organe,
  Beteiligungen, Verträge, Beschlüsse, Fassungen — auch Privat-Einheiten und weitere `g-…`), (2) das **Schild** `unternehmen-schild--<haushalt>` (Pflichten, Dokumente, Risiken, Schutz — nur Business),
  (3) der **Blick** (rechnet rein, Zeichner rechnen nichts), (4) der **Head of Recht** (liest nur `unternehmenLage`, schlägt nur vor).
- **Unternehmen „in einem Blick“ (11.10., Branch `design-unternehmen`; UPDATES.md):** Antwort zuerst, Bild statt Liste, ruhige Tonalität. Die Sprache der
  Oberfläche ist der **Ton** (`lib/gesellschaften/schild/blick.ts`: rot NUR bei drohender Folge — gesetzliche Frist verstrichen, Eskalation, Schutzrecht
  abgelaufen, rotes Risiko ohne Maßnahme, Tragfähigkeit; gelb = bald/Vorschlagstermin/abgelaufen; grau = Lücken ohne Eile); die Compliance-Ampel (`ampel.ts`,
  Head of Recht, Erinnerungen) bleibt, wie sie ist. „Das Wichtigste jetzt“ = höchstens drei Handgriffe (`wichtigste`), alles andere gezählt. Bilder rechnen
  rein in `lib/gesellschaften/schild/{jahresstrahl,matrix,kanzlei,verlauf,assistent}.ts` und `lib/gesellschaften/lebenslauf.ts`; Zeichner in
  `components/os/unternehmen/blick/*` rechnen nichts. Jede neue Visualisierung: „Was sehe ich?“ (`WasSeheIch`) + Erklärung mit Beispiel. Reiter in zwei Gruppen
  (Lage · Akte), Gesellschafts-Filter mit „Alle“ (Überblick, Pflichten, Dokumente, Risiken). **Ereignis-Assistent** legt nur über vorhandene Wege an
  (Beschluss-Entwurf ins Register, Ereignis + `zusatz` ins Schild, `ausBeschluss` nur für einen Beschluss DIESER Gesellschaft) — neue Lage = Zeile in
  `SITUATIONEN`, neuer Zusatz-Schritt = `ZUSATZ_SCHRITTE` (Kennung `z-…`, nie ändern); ein Ereignis ohne `zusatz` muss bit-gleich rechnen. Verlauf
  `unternehmen-verlauf--<haushalt>` nur Zahlen (Morgenlauf, `GET …/schild?verlauf=1`).
  **Schild (10.10., Branch `unternehmen-schild`; UPDATES.md):** Pflichtdokumente, Pflichten-Kalender, Risiko-Register, Marken/Domains/Versicherungen, Entwürfe aus Vorlagen
  liegen im EIGENEN Business-Bestand `unternehmen-schild--<haushalt>` (nie im gemischten Register; nur Business-Gesellschaften, Privat-Einheit → 400), EINE Schreibstelle
  `lib/gesellschaften/schild-server.ts`, Route `/api/gesellschaften/schild` (Stand/409). Regeln rein in `lib/gesellschaften/schild/*` (Kataloge als Daten, Fristen/Ampel/
  Schwellen/Prüftermine GERECHNET, gespeichert nur Vermerke „erledigt am“ und Bewertungs-Verlauf). Kalender über `Quellen.unternehmen` (Art `pflicht`), Erinnerungen
  `usp-/usd-/usm-/usr-` (Glocke mit der vorhandenen Art „vertrag“), Morgenlauf-Schritt „Unternehmen › Schild“. Head of Recht liest NUR `unternehmenLage(haushalt)`.
  Neue Pflicht = Zeile in `PFLICHT_REGELN`/`EREIGNIS_ARTEN`, neues Dokument = Zeile in `DOKUMENT_KATALOG` (Kennung nie ändern) + Test `tests/unternehmen-schild.test.ts`.
  **Beschlüsse & Satzung (10.10., Branch `unternehmen-beschluesse`; UPDATES.md):** Beschluss-Buch und Fassungen stehen OPTIONAL im Register-Eintrag (`beschluesse[]` mit
  Nummer/Gremium/Beteiligte/Abstimmung/Wirkung/Verweise/Änderungen, neue Liste `fassungen[]`) — kein eigener Bestand, geschrieben NUR über `eintragSchreiben` (PATCH
  `/api/gesellschaften`). Die Nummer vergibt NUR der Server (`braucheNummer`/`naechsteNummer`, je Gesellschaft und Jahr, nie umgeschrieben; Altbestand nur angezeigt-
  abgeleitet `beschlussNummern`); Beteiligte/Stimmen nur als Kennung eines Gesellschafter-/Organ-Eintrags, Gewicht der Stimme hält der Server zum Zeitpunkt der
  Abstimmung fest. Fassungen nie ändern (409) — neue Fassung; eine heute gültige zieht das Steckbrief-Feld im selben Schreiben nach (`steckbriefNachziehen`). Regeln
  rein in `lib/gesellschaften/beschluesse.ts` (Ergebnis, `standAm`, Folgen, offene Eintragungen, Buch), Import ohne Modell `beschluss-import.ts`, Vorlagen
  `beschluss-vorlagen.ts`, PDF `beschluss-pdf.ts`, Server `beschluss-server.ts`, Route `/api/gesellschaften/beschluesse` (PDF, Vorschlag aus Unterlage, Folgen).
  **Folgen eines gefassten Beschlusses nur als Vorschlag** (Stapel-Art `recht`, Werkzeuge `recht_beschluss_*`, Marke `bf:` im Bestand des Head of Recht) — von
  selbst NUR, wenn `folgenFaellig(b, heute)` (≤ 90 Tage; nachgetragene ältere nur per Knopf „Folgen vorschlagen“, POST `aktion: 'folgen'`). Pflichten
  laufen über ein EREIGNIS des Schilds (`EREIGNIS_ARTEN`, `Ereignis.beschlussId`) — nie eigene Pflichten/Fristen daneben bauen. Oberfläche
  `components/os/unternehmen/Beschluesse.tsx` + `Satzung.tsx` (Reiter `?s=beschluesse`, `WEG.beschluss`). Test `tests/beschluss-buch.test.ts`.
- **Head of Recht (10.10., Branch `head-recht`, nur lokal; UPDATES.md):** Business-Head `recht` (Name „Head of Recht“, `alteNamen` für alte Stapel-Anlässe),
  Chat auf `/os/unternehmen` und `/os/datenschutz` (nur Business). Grenze RDG: Checklisten, Fundstellen, Vorlagen, Fristen — NIE eine rechtliche Bewertung;
  Hinweis „keine Rechtsberatung — anwaltlich prüfen“ überall (`lib/recht/typen.ts`). Regeln rein in `lib/recht/` (check · risikorunde · vertrag-checkliste ·
  mappe), Server `lib/recht/server.ts` (Zugang `rechtZugangFuer` = wie das Schild, Morgenlauf `rechtMorgenlauf` einmal je ISO-Woche, `vertragEingang` nach dem
  Upload eines Vertrags, `mappeErstellen`, Stapel-Art `recht`), Bestand `recht-check--<haushalt>`, Route `/api/gesellschaften/recht`. Agenten-Werkzeuge
  `recht_lage` · `vertrag_checkliste` (Text Dritter gekapselt) · `recht_vorschlag` (nur Stapel) in `lib/agenten/recht-werkzeuge.ts`. Jede Wirkung erst nach
  Klick; geschrieben nur über die Schreibstellen von Schild, Register, Aufgaben, Ablage. Neues Agenten-Werkzeug nach V3 → `NEU_SEIT_V3` in
  `tests/werkzeug-vertraege.test.ts`. Wächter `tests/head-recht.test.ts`.
- **Rolle „nur Business“ in der Markttraktion (13.10., Kevin: „Nur lesen + Entwürfe“):** Konto mit `finanzRecht: 'business'` liest Angebote/Unterlagen an Business-Bezügen und speichert Angebots-Entwürfe; stellen, annehmen, ablehnen, version, Gesellschaften verwalten, Firmen-Akte, Rechnungen → 403 — EINE Regel `lib/crm/nur-business.ts`, Haushalt über `businessHaushaltVon`, Wächter `tests/partner-rolle.test.ts`.
- **Malin ist Gesundheits-Beauftragte** (Sport, Ernährung, Hyrox-Pro-Ziel) —
  Gesundheitsthemen laufen über sie.
- **Kritisch pulsiert:** Priorisierung nach Eisenhower; kritische Aufgaben
  werden im System visuell pulsierend hervorgehoben.

## Plattform-Regel (Kevin, 01.10.2026) — immer mitdenken und so bauen
MAKE OS wird ein Produkt für **AI CEOs** (eigene Instanz je Kunde, Plan: `PLATTFORM_PLAN.md`); **Markttraktion muss
immer auch einzeln verkaufbar sein**. Kevin: „Sofort so bauen, dass wir ein richtiges Tool daraus machen können. Immer
mitdenken und bauen.“ Für jede neue oder geänderte Stelle gilt daher:
- **Nichts Persönliches fest einbauen:** keine neuen `'kevin'`/`'malin'`-Sonderfälle, keine festen Firmen, keine privaten
  Inhalte (Gesundheit, Nordstern, Namen) in Code, Prompts oder Standards — Werte aus Einstellungen/Beständen der Instanz
  (Personen über die vorhandenen Listen, Firmen über `lib/einheiten.ts`/Gesellschaften). Bestehende Sonderfälle beim
  Anfassen neutralisieren, wenn es klein geht; sonst im Bericht nennen.
- **Modular:** Markttraktion (CRM, Kampagnen, Events, Angebote, Kennzahlen) darf nur über klare Schnittstellen an andere
  Bereiche (Kalender, Aufgaben, Finanzen, ZOE) andocken — so, dass eine Instanz „nur Markttraktion“ zeigen kann.
- **Instanz-fähig:** Adressen, Domains, Namen, Schlüssel kommen aus der Umgebung/Einrichtung, nie fest im Code.
- **Zeigbar:** Alles muss mit erfundenen Beispieldaten (Demo-Instanz) vorführbar sein, ohne echte Daten.
- **Trennung serverseitig, nie nur versteckt (Kevin 04.10.: „absolut wichtig, immer wieder mit reinnehmen — wir müssen
  uns zur Software entwickeln, die wir verkaufen können“):** Sichten (Privat/Business), Rollen (Inhaber, Partner,
  Teammitglied), Haushalte und Gesellschaften werden auf dem SERVER gefiltert — die Antwort enthält nur, was die Sicht
  sehen darf (eine reine, getestete Filterstelle je Bereich); Schreiben auf fremde Pfade → 403. Die Oberfläche blendet
  nie bloß aus. Jedes neue Feature mit Wächtertest „Sicht X bekommt nichts aus Y“.
  Jede lesende Route läuft automatisch durch die Messlatte (`tests/messlatte-malin.test.ts`, 08.10.: alle GET aus dem Routen-Register
  mit Malins Sitzung und `fuer/person/…=kevin`) — neuer privater Bestand → Marke in die Saat. Ketten (Papierkorb) nehmen fremde „nur
  ich“-Aufgaben nie mit (`fremdeNurIchLoesen`), Bestände mit `aufgabeId` filtern über `verborgeneAufgabenFuer`; Agenten-/ZOE-Läufe
  rechnen mit der AUSLÖSENDEN Person (`gatherBrain(…, person)`, nie Rückfall auf den Inhaber).
- **Firma und Privat liegen getrennt — auch in der Datenhaltung (Kevin 09.10. spät: „Höchster Datenschutz, Firma und Privat müssen
  immer getrennt liegen, auch von den Daten, sonst kriegen wir es nachher nicht in Firmen implementiert“):** Serverseitiges Filtern
  reicht für NEUES nicht mehr — Daten eines Bereichs gehören in eigene Bestände des Bereichs (z. B. `<bestand>--business` /
  `<bestand>--privat` bzw. je Gesellschaft), damit eine Firmen-Instanz nur die Business-Bestände bekommt und eine Privat-Instanz nie
  Firmendaten trägt. Kein neuer Bestand mischt Privat und Business; ein Feld `space`/`bereich` in einem gemeinsamen Bestand ist nur noch
  Übergang für Altbestände. Plan und Inventur der heute gemischten Bestände: `TRENNUNG_PRIVAT_BUSINESS.md` (Stufenplan, Umzug ohne Verlust,
  Rückweg). Wächter: neuer Bestand → in `lib/crm/speicher-register.ts` in genau eine der Listen `IN_PRIVAT` · `IN_BUSINESS` · `JE_PERSON` ·
  `INSTANZ` (nie `GEMISCHT`); `tests/trennung-bereiche.test.ts` wird sonst rot, die Liste `ALTBESTAND_GEMISCHT` (78) darf nur sinken.
- **Testkunden nie auf unserer Instanz** (Kevin: „dürfen nie unsere Daten sehen, sollen aber ihren eigenen Space aufbauen
  können“): keine fremden Konten auf app.makeinnovation.de anlegen; Testkunden bekommen eine eigene Instanz (eigener
  Container/Datenordner/Schlüssel/Adresse). Neues immer so bauen, dass eine leere Instanz sauber startet.

## Mehrere Inhaber — Rolle statt Person (09.10., R9, Branch `zweite-inhaberin`, nur lokal; UPDATES.md)
Kevin 08.10. (R9): „Malin wird gleichwertige zweite Inhaberin · Server-Zugang (SSH) auch für Malin.“
- **Inhaber = Rolle**, mehrere Konten dürfen sie tragen. Regeln NUR in `lib/zugang/inhaber.ts` (rein): Rechte hat JEDER wirksame Inhaber
  (`istWirksamerInhaber` — Rolle im Haushalt der Inhaber; über `istInhaber`/`nurInhaber`), nie `find(k => k.rolle === 'inhaber')` für eine Rechte- oder
  Haushaltsfrage. Haushalt der Inhaber/Personen im Haushalt nur über `haushaltDerInhaber`/`kontenImHaushaltDerInhaber` (bzw. `haushaltDesInhabers`).
- **Haupt-Inhaber nur über `hauptInhaber`** (Einstellung `einstellungen.hauptInhaber`, bei der ersten Ernennung festgeschrieben — sonst das älteste
  Inhaber-Konto) bzw. `inhaberSpeicher()`/`istDerHauptInhaber`: nur für Dinge, die GENAU EINEN brauchen (Altbestand ohne Suffix, Systemlauf-Person,
  Kalender-Haupt-Person, Persönliches an seinem Gerät: Mac-Adressbuch, Mac-Zulieferer, Apple-Erinnerungen; seit 09.10. der Instanz-Export, weil er JEDEN
  Bestand entschlüsselt enthält). Meldungen „an den Inhaber“ an alle (`alleInhaberSpeicher`, auch die KI-Budget-Glocke). Der Haupt-Inhaber und der letzte Inhaber geben nie ab.
- **Inhaber heißt Verwaltung, nicht Einsicht:** neue Inhaber-Werkzeuge öffnen nie persönliche Bestände einer anderen Person (Muster: Einzel-
  Wiederherstellung → 403 über `personBestandNamen`). Wächter: `tests/zweite-inhaberin.test.ts` („zweiter Inhaber darf alles, was der erste darf“
  über das Routen-Register), Messlatte mit der zweiten Person als Inhaberin.
- Ernennen/Abgeben nur `POST /api/konto/haushalt` (Sitzung, `erneutPruefen`, `aendereKonten`, Glocke an alle Inhaber); SSH-Schlüssel je Person über
  `deploy/ssh-schluessel-hinzufuegen.sh`.

## Datenschutz vor dem Upload (08.10. spät, Branch `vor-upload-datenschutz`; UPDATES.md)
- **Feste Prompt-Texte ohne Persönliches:** keine Namen, keine Gesundheitsangaben einer Person, keine Lebenspläne, keine festen Firmen/Produkte —
  Name aus dem Konto der auslösenden Person (`vornameVon`), Gesellschaften über `gesellschaftenSatz`/`firmenKennungen` (lib/zoe/grundauftrag.ts),
  EINE Anrede für alle (`anredeSatz`). Gesundheit an das Modell nur über die Art.-9-Wege mit Einwilligung (b). Wächter `tests/vor-upload-datenschutz.test.ts`
  (Grundauftrag, Gespräch, Empfang, Morgenlauf, Tageslauf, Fokus, `agentRoster`).
- **Bestände, die bisher geteilt lagen und jetzt je Person liegen:** `eigenerSpeicher(basis, person, inhaber)` (lib/zoe/raum.ts) — Altbestand ohne
  Suffix nur beim Inhaber; heute `tageslauf`, `arbeitsmodus`, `gesundheitszeit`.
- **Stammdaten:** persönliche Kennungen (`GESCHUETZT` in lib/stammdaten/regeln.ts) nur für die Person selbst, serverseitig; Schreiben nur `PATCH` mit Stand.
- **Nichts Privates in `public/`:** dort liegen nur Icons, Manifest, Schriften (Wächter: keine `.html`).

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
    Brain/ZOE-Kontext, Loop, Säulen-Ansicht); der Business-Index filtert Meilensteine der Privat-Einheit serverseitig (`ladeRoh`). Einheiten-Chip einer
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
  Zielbild/Kreislauf der Planung bleiben `imBusiness`, ZOE `fulfillment_lage` und Heads-Pakete nur Business. Gilt für Fall (starten/Reise/Ops), Kandidaten, Cockpit,
  „Heute im Fulfillment“, Deal-/Mandat-Einhänger, Onboarding, Kunden-Link (`fulfillmentMandat`), Wirkungsbericht, Analyse/Dossier, Leistungstreppe (`kundenZeilen(…,
  { mitArbeit })`, `imFulfillment`; Katalog-Stufen `katalogTreppe`/`katalogAnsicht` auch für Produkte der Einheit, das Head-Paket `treppeFuerHead` ohne sie) und
  Report (Morgenlauf + fester Schritt mit DEMSELBEN Kreis).
  - **Trennung serverseitig:** `FulfillmentTor.privat` = Konto-Sicht `privat` (nie `finanzRecht: 'business'`) UND nicht `?space=business`; jede Liste filtert
    `mandatInSicht(g, z.privat)`, jede Route mit EINEM Mandat ruft `mandatAusserSicht(z, id, 'lesen'|'schreiben')` (404 bzw. 403; Link/Unterlage über
    `mandatVonEintrag`). Prozesse: `ProzesseTor.privat` (nur das Konto — die Prozess-Oberfläche schickt `space=business` als Modul-Angabe), Läufe zu solchen Mandaten
    über `verborgeneMandate` (Läufe-Route, Landkarten-Zahlen `landkarteLesen(…, { privat })`, Paket-Kunden `paketFuerWerkstatt(…, { privat })`, Produkt-Werte der Masken).
    Leistungstreppe `treppeLage(person, heute, { nurBusiness })` (Kontosicht; `?space=business`), Treppen-Schritte/Report → 403. Stapel: Vorschläge mit Bezug
    `fulfillment`/`produkte` am Mandat der Einheit bekommen den Bereich Privat (lib/zoe/bereich-server.ts — ein Konto „nur Business“ sieht sie nie); Vorschläge/Glocken/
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

## 0-Punkt (Eröffnung) je Business-Gesellschaft (05.10., Branch `nullpunkt`, nur lokal; UPDATES.md, FINANZPLANUNG_JETZT.md)
Kevin 05.10.: „Bring in Business einen 0-Punkt rein. Ich lade alles hoch an Zahlen.“ Je Gesellschaft mit Bereich Business (`BUSINESS_GESELLSCHAFTEN`):
Stichtag + Anfangsbestand (Kontostand, offene Forderungen/Verbindlichkeiten). Ab dem Stichtag rechnet die Gesellschaft neu; Älteres bleibt gespeichert und
sichtbar („vor dem 0-Punkt (archiviert)“), zählt aber nicht. Nichts wird gelöscht.
- **EINE Quelle:** Bestand `business-eroeffnung` (`{ eintraege: Eroeffnung[] }`, Speicher-Register). Jede Änderung = neuer Eintrag (`er-<uuid>`), „Rückgängig“
  setzt `zurueckgenommenAm` am jüngsten → der vorige gilt. Geltend = jüngster nicht zurückgenommener je Gesellschaft (`geltendeEroeffnungen`). Rein:
  `lib/business/eroeffnung.ts` (Server UND Browser), Server: `lib/business/eroeffnung-server.ts`, Route `/api/business/eroeffnung` (GET/POST `setzen` |
  `zuruecknehmen`, optional `basis` = Kennung der gesehenen Eröffnung → 409). Rechte: Haushalt des Inhabers lesen; schreiben Inhaber oder Konto mit Haushalt
  (volles oder `finanzRecht: 'business'`), nie Dienstweg/ZOE; Privat-Einheit/`privat` → 400 (`GEHOERT_ZU_PRIVAT`). Protokoll über `protokolliere`, Lesen `leseZugriff`.
- **EINE Wirkungsstelle:** `abEroeffnung(bundle, geltende)` (Server: `mitEroeffnung(bundle)`) — Konten: Anfangsbestand, außer Kontostand-Datum NACH dem Stichtag
  (`kontoQuelle`), fehlendes Konto entsteht; Rechnungen (Datum → Fälligkeit → bezahlt am), Zahlungen (Fälligkeit), Planposten (einmalig `ab` / `bis` vor dem
  Stichtag) davor → `archiv`; offene Posten der Eröffnung als Rechnung „gestellt“/Zahlung „offen“ mit Kennung `er-…` und `eroeffnung: true` (Links `WEG.rechnung/
  zahlung` führen dann zu `WEG.eroeffnung()`). Abschlüsse (`abschlussVor`, Monat < Stichtag-Monat), Buchungen (`buchungVor`, Firma aus `ort`), Controlling-Monate nur
  wenn JEDE Business-Gesellschaft eröffnet ist (`gesamtAbMonat`). Ohne Eröffnung: dieselben Listen (bit-gleich). **Neue Stelle, die Firmen-Konten oder Business-
  Posten summiert → durch `abEroeffnung`/`mitEroeffnung` ziehen, nie eigene Stichtag-Sonderfälle.** Heute: `ladeRoh` (Business-Index/Cockpit, ZOE, HoF-Index,
  Wachstums-Score), Fluss „Für dich“ Business, Head of Finance (`ladeFinanzbild`, Checkliste), Schilde (`risk.ts`), Brain-Kontext, Startfläche, `state/finance`
  (Kasse), Controlling-Analyse; Browser: Zahlen › Business, Liquidität (+ Kennzeichen an Planposten/Kontoständen), Controlling, Rechnungen & Zahlungen (Summen +
  Kennzeichen). Bewusst nicht: Steuern, CRM-Umsatz je Kunde, Lichtfäden/Kalender-Fristen, Privat.
- **Finanzplanung:** `FinanzDaten.eroeffnung` (Lese-Feld, `ladeFinanzplan` → `mitKontoStart`, nie gespeichert, nicht in `ERLAUBT`) → `rechneUG`: im Stichtag-Monat
  startet `konto`/`kdv` beim Anfangsbestand, Handwert gewinnt; ETag von GET `/api/finanzplan` umfasst den Bestand. Blatt: `abMonat` (Monate davor „vor Eröffnung“,
  „Plan gesamt“ ab Stichtag). Die zwei Kern-Zeilen sind Kevins Auftrag vom 05.10. (sonst gilt „Formeln unverändert bis Kevins Wort“).
- **Oberfläche:** `components/os/business/Eroeffnung.tsx` (`EroeffnungKarte` im Business-Cockpit vor dem Monatsabschluss, `useGeltendeEroeffnung` für Ansichten,
  Ereignis `make-eroeffnung-geaendert`); Monatsabschluss-Karte kennzeichnet archivierte Monate (`stichtage`); Unternehmen › Steckbrief verlinkt.
- Tests: tests/nullpunkt.test.ts (rein, Kern, Route, Index vorher → nachher, Rechte, Historie/Rückgängig, bit-gleich ohne Eröffnung).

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

## Demo-Instanz (05.10., nur lokal, Branch `demo-schnappschuss`; Anleitung `DEMO.md`)
- **Saat** `scripts/demo-saat.mjs` → `lib/demo/server.ts` `demoSaenInLeerenOrdner` → `lib/demo/saat.ts` `demoSaen`: erfundener Haushalt
  `demo` (Lena/Jonas `@example.invalid`, Team-Person Mira), CRM, Unternehmen mit Holding + Gründungsfahrplan, Ziele/Meilensteine,
  Aufgaben, Termine (`calendar-cache`), Kapazität mit festgehaltenen Wochenplänen, Finanzplanung, Familie/Gesundheit minimal, Wissen.
  Geschrieben über die ROUTEN in-process (`rufe(…)`, Kopf `x-make-user`) — neue Bereiche ebenso anschließen, nie an der Datenschicht vorbei
  (Ausnahmen stehen im Kopf von saat.ts). Keine echten Namen/Firmen/Beträge (Wächter `tests/demo.test.ts` liest jede Datei der Demo).
- **Riegel** `lib/demo/schutz.ts` (rein, getestet): eigener `MAKE_OS_DATEN_DIR`, nie `.data` im Pfad, säen nur leer; Zurücksetzen nur
  `MAKE_OS_DEMO=1` (sonst `/api/demo` 404), Inhaber mit Sitzung, Demo-Marke `demo-instanz`, nur `@example.invalid`-Konten, Umgebung ohne
  echte Quellen (`umgebungGruende`). Knopf: `components/os/DemoKarte.tsx` unter System (Rückfrage). Zurücksetzen behält Hash/Salz der Konten.
- **Namen je Instanz:** `NEXT_PUBLIC_MAKE_OS_EINHEITEN` (lib/einheiten.ts, Anzeigenamen kdc/kdv/ug) und `NEXT_PUBLIC_MAKE_OS_CRM_TEAM`
  (lib/crm/team.ts `TEAM`) — ohne Variable alles wie bisher. Im Docker-Bild als Build-Args.

## Neustart-Umzug (09.10., Branch `neustart-umzug`, nur lokal; Anleitung UPDATES.md › 09.10.2026 — Neustart-Umzug)
Kevin 09.10.: neu anfangen „wie ein komplett neuer Kunde“ — Kundendaten, Datensätze und Infos kommen mit. `scripts/neustart-umzug.mjs` liest NUR den
alten Datenordner, schreibt NUR in einen leeren neuen (Standard Probelauf, `--ausfuehren` schreibt, liest zurück, vergleicht); der alte bleibt als Archiv.
- **EINE Entscheidungstabelle** `lib/neustart/umzug.mjs` (`MITNEHMEN` mit Grund, `NICHT_MITNEHMEN`, `NIE_MITNEHMEN` = Konten/Zugänge): Kartei, CRM, Pflicht-
  Nachweise (Sperrliste, Löschprotokoll, Aliase, Übergabe-Journal, gelöschte Events, Pannen), CRM-Dateiablage, eigene Aufgaben (gefiltert: ohne Papierkorb,
  Archiv, Modul-Aufgaben `SYSTEM_AUFGABEN`; Meilenstein-Listen → Projekt „Übernommen“). **Neuer Bestand mit Kartei-/CRM-Bezug → dort entscheiden** (Wächter in
  tests/neustart-umzug.test.ts: jeder CRM-nahe Register-Eintrag ist ausdrücklich entschieden). Neue Modul-Aufgabe mit fester Kennung → `SYSTEM_AUFGABEN`.
- Bewusst `.mjs` + `.d.mts` (läuft im Container ohne TS-Lader); Ablauf `lib/neustart/umzug-lauf.mjs`. Marke `<daten>/system/neustart.json` = Klartext-JSON
  (`am`, `zaehler`, Fingerabdrücke — keine Namen/Inhalte, `markeBauen`) — die Einrichtung schaltet daran in den Neustart-Modus.
- Personen/Haushalt: dieselben Speichernamen (erstes Konto: Vorname; zweite Person: Einladung mit Vorname) und derselbe Haushalt → keine Umschreibung;
  sonst `--person`/`--haushalt alt=neu` (ganze Werte + Schlüssel, Bestandsnamen, Datei-AAD neu).

## Eiserne Regeln
1. **Privates bleibt hier.** Gesundheits-, Journal- und Finanzdaten gehören
   Kevin & Malin. `.env.local` und `.data/` sind gitignored und bleiben es —
   niemals Schlüssel oder echte Daten committen oder in Code schreiben.
2. **Rohbau-Regel:** An Dritte (z. B. Alex/KEMARIS) geht nur Code, Struktur
   und Regeln — niemals Daten. Das Repo ist genau so geschnitten.
3. **Human-in-the-Loop:** Nichts verlässt das System Richtung Dritter ohne
   Freigabe von Kevin oder Malin. Interne Buchführung (Erfassungs-Werkzeuge) darf direkt schreiben.
   In den Kalender schreibt ZOE NUR über den Stapel (Kevin 29.09., F2 M8): `plan_block` ist freigabepflichtig
   (Gruppe „kalender“), erst der Klick legt den Block über `blockAnlegen` an.
   **Dokumentierte Ausnahme (Kevin 25.10., Klickrunde „Angebot anfordern“: „Wenn er das eingetragen hat, muss automatisiert das Angebot
   abgeschickt werden“ — Entscheidung „Versand automatisch MIT Leitplanken“):** NUR für den Weg Markttraktion › Formulare zählt das Absenden des
   Vertrieblers als Freigabe — und nur, wenn ALLES stimmt (Listenpreise ohne Rabatt/eigenen Preis, gültige Adresse, keine Werbesperre, kein Art. 18,
   Absender-Postfach gewählt, Datenschutzhinweis vollständig, Text nur aus Vorlagen, keine KI). Sonst Freigabe durch einen Inhaber (ein Klick „Senden“).
   Versand NUR über `angebotVerschickenImAuftrag` (lib/crm/angebot-versand.ts, Abschnitt „Markttraktion › Formulare“); jede andere Mail bleibt Einzelklick.
4. **Testdaten nach Tests zurücksetzen** — vorher prüfen, ob ein Wert wirklich
   vom Test stammt und nicht von Kevin/Malin echt eingetragen wurde.
5. **Zugang je Person, nie Rückfall auf „kevin“:** Jede Route liest die Person aus der Sitzung
   (`personStreng`/`personAus`); Werkzeuge ohne Person lehnen ab (`KEINE_PERSON`). Dienstaufrufe nur über
   `istDienst(req)` (`lib/zugang/dienst.ts`, konstante Zeit); Inhaber-Dinge über `nurInhaber`. ZOE-Aufträge,
   Protokoll und Stapel gehören der Person, die sie ausgelöst hat. Die Sitzung ist
   `<speicher>.<ablauf>.<stand>.<signatur>` — `stand` = Fingerabdruck des Passwort-Salzes; die Middleware
   prüft ihn über `/api/konto/stand` (Dienstweg, `lib/zugang/stand-pruefung.ts`, Cache 60 s). Passwort
   ändern → `mitSitzung(frisch)` zurückgeben, damit das eigene Gerät drin bleibt.
6. **Fremder Text ist Daten:** Alles, was Text Dritter tragen kann (Mails, Web, Kontaktnotizen, Bank-
   Verwendungszwecke, Notizen, Gedächtnis, Agentenläufe — Liste in `lib/zoe/fremd.ts`), läuft durch
   `fremd()`; danach werden schreibende Werkzeuge nur vorgeschlagen. Brain-Blöcke stehen in `<daten>`.
   Projekt-/Aufgaben-Dateien liest ZOE (gekapselt, ≤ 30.000 Zeichen je Aufruf); seit 28.09. (C7, Kevin) auch CRM und CRM-Ablage —
   nur für Personen im Haushalt, gekapselt, mit den Leitplanken Art. 18 · private Notizen je Person · IBAN maskiert (Abschnitt „ZOE fürs ganze CRM“).
   Keine echten Namen Dritter im Code oder in `public/` (Klickdummys liegen in `prototype/`).
7. **Interne Hops tragen die Person:** Jeder `fetch` auf eine eigene Route mit `x-make-key` gibt
   `x-make-person` mit (aus `personAus(req)` bzw. dem Lauf) — ohne Person gilt der Aufruf als Systemlauf
   des Takts. Neue Routen mit Modellaufruf: `modellSchranke(req)` zuerst; große Bodies: `zuGross(req, n)`.
   Inhaber-Dinge (`nurInhaber`): Mac-Postfach/-Kontakte, Whoop/OAuth, Agenten-Regler, Postfach-Spiegel.
8. **Zweiter Faktor** (`lib/zugang/totp.ts`, RFC 6238, Route `/api/konto/zwei-faktor`): Konto-Feld
   `zweiterFaktor` (Geheimnis, letzte Stufe, Wiederherstellungs-Hashes) — nie in Antworten (`oeffentlich()`
   liefert nur `zweiterFaktorAn`). Anmelden: Passwort → `{ zweiterFaktor: true }` → Passwort + `code`.
   Cookie heißt in Produktion `__Host-make-os-sitzung` (SITZUNG_COOKIE), Server-Admin: `ssh make@… sudo`.
8a. **Mehrere Anmelde-Adressen (03.10.):** `Konto.email` = Hauptadresse (Anzeige überall, alte Bilder lesen nur sie), optional `weitereEmails` (≤ 3, `MAX_WEITERE_EMAILS`, nie ein Pflichtfeld — ohne Adressen fehlt das Feld ganz). „Adresse → Konto“ NUR über `kontoMitAdresse`/`kontoZuEmail` (`lib/zugang/konten.ts`), nie `k.email === …`; Eindeutigkeit über `adresseVergeben` (Konten + offene Einladungen mit `email`) innerhalb der `aendereKonten`-Sperre. Anmelde-Bremse: Paar `paar:<ip>|konto:<speicher>` (je Konto, nicht je Text), IP-Bremse und 2FA-Bremse bleiben. Ändern nur über `POST /api/konto/adressen` (`hinzu`/`haupt`/`weg`): aktuelles Passwort (Bremse `pw:<person>`), nur die Person der Sitzung (Dienstweg 403), Hauptadresse nie entfernbar, Protokoll (`anmeldungen` mit `detail` = `adresseMaskiert`) + Glocke (`art: 'sicherheit'`, Titel nur maskiert). Oberfläche `components/os/AnmeldeAdressen.tsx` (Konto-Kachel „adressen“). Tests `tests/konto-adressen.test.ts`. Rückweg: vorher die gewünschte Adresse zur Hauptadresse machen (GO_LIVE_CHECKLISTE).
9. **Bestände verschlüsselt** (`lib/store/local-db.ts`, Hülle in `lib/store/huelle.mjs`): mit `MAKE_OS_DATEN_SCHLUESSEL`
   (bzw. `…_DATEI`) liegt auf der Platte nur eine Hülle. **Welche, entscheidet `MAKE_OS_FORMAT` (29.09. abends):** Standard
   (ohne Variable) „kompatibel“ = v1 `{ __verschluesselt: 1, iv, tag, daten }` wie der alte Online-Stand aeb4964, Dateiablage
   „MKOSDAT1“, kein `_v`, Sperrliste neue Einträge v1+v2 ohne Umrechnung — der Rückweg zum alten Stand bleibt offen (HOI gelb).
   `v2` = Hülle `{ __verschluesselt: 2, kid, iv, tag, daten }` mit AAD =
   Bestandsname (gelesen werden immer beide; einzige Ausnahme: `jarvis-…` ↔ `zoe-…` gelten als gleichwertig — `aadAlternativen`,
   eine so gelesene Hülle wird mit dem richtigen Namen neu geschrieben; jede weitere Umbenennung von Beständen muss
   ebenso neu verschlüsseln, nie nur `rename`); Lesen ohne/mit falschem Schlüssel wirft (nie null), Klartext bei gesetztem Schlüssel
   auch (`KlartextBestand`, nur `MAKE_OS_KLARTEXT_MIGRATION=1` lässt ihn einmal durch). Wer `.data`-Dateien direkt liest,
   nimmt `rohOeffnen(roh, bestandsname)`. Umstellen/zurück: `scripts/daten-verschluesselung.mjs` (bricht bei laufender
   App ab); Rotation im Betrieb: `deploy/datenschluessel-rotieren-live.sh`. Tests biegen den Ordner mit `MAKE_OS_DATEN_DIR` um.
   Hüllen NIE direkt mit `huelleSchreiben`/`binSchreiben` schreiben, sondern mit `huelleImModus`/`binImModus` (Format des
   Modus); „schon aktuell?“ über `huelleAktuell`/`binAktuell`. Umstellen auf v2 = `.env` `MAKE_OS_FORMAT=v2` +
   `docker compose up -d` + optional Skript `--verschluesseln` bei angehaltener App (DEPLOY.md › Schreibformat, NOTFALL.md);
   danach ist der Rückweg zum alten Stand nur noch per Sicherung. Tests laufen im Format v2 (`vitest.config.ts`), den
   Standard prüft `tests/format-kompatibel.test.ts` (mit dem wörtlich übernommenen Lesecode von aeb4964).
10. **Kartei-Zugang & Änderungsprotokoll (28.09., K1):** `/api/state/{kontakte,kunden,prospects,netzwerk,stammdaten,aenderungen}`
   nur über `karteiZugang` (Haushalt des Inhabers; Dienstweg mit Person nur für eine Person dieses Haushalts). Das
   Änderungsprotokoll schreibt nur der Server (`lib/store/aenderungsprotokoll.ts`, Monatsdateien, nur anhängend, nie
   Werte, Kontakt-Kennungen als Fingerabdruck `c2#…` (HMAC mit Pepper; alt `c#…`)) — neue Schreibwege über `listePatchen`/`aendereCrm` oder `protokolliereBestand`.
   Änderungslisten nie still kürzen (`opsFehler` → 413). Kein SEED mit echten Namen/Beträgen (`tests/repo-sauber.test.ts`).
11. **Team nur aus `team--<haushalt>`, nie im Code (28.09., U4):** Leser holen es über `teamVon`/`teamFuerPerson`/`teamFuerAnfrage`
   (`lib/make-one/team-speicher.ts`) bzw. `useTeam` (`GET/PATCH /api/team`); Prompts bekommen die Namen zur Laufzeit. Kevin und Malin
   kommen aus den Konten. `lib/make-one/team-data.ts` = nur Rollen-Platzhalter als Rückfall (leerer Speicher, Tests).

## Sicherheit & DSGVO — Prüfung S1 (29.09., nur lokal)
- **Kalender je Person, auch im Altweg:** GET `/api/apple-calendar` liefert Rohdaten NUR dem Systemlauf ohne Person
  (Mac-Zulieferer); jede Person bekommt `cacheFuerPerson` (lib/kalender/zoe-sicht.ts, Regel wie `fuerZoe`: privat und
  Gesundheit der anderen → „Belegt“). Leser für Modelle nehmen `termineFuerZoe` (auch Tagesstart). `terminFremd` erkennt
  Buchungstermine zusätzlich an der UID `makeos-buchung-…`. GET `/api/kalender`: Apple-Erinnerungen nur für den Inhaber,
  private Fristen nur mit Haushalt (`fuerPersonFiltern`).
- **Tore:** `/api/zoe/stapel`, `/api/planung/vorschlag`, `/api/loop` = `imHaushaltDesInhabers` (403), `/api/zoe/takt` =
  Dienstweg oder Haushalt. Personlose (System-)Vorschläge sieht/entscheidet nur der Haushalt (`vorschlagSichtbar`);
  ausgeführt wird als die benannte Person. `bauPruefen` auch in crm/followup, crm/signale, crm/verbindungen (Reparieren),
  crm/datenschutz, heads/[head], familie, zoe/stapel, brain/app.
  Nur von Hand (Dienstweg → 403): Buchungs-Verwaltung (Seiten, Freigabe, Mail-Link, Gast-Rechte), Übernahme
  (`ausfuehren`/`erneut`/`zuruecknehmen`), Spiegel-Löschen (`/api/kalender/spiegel` `loeschen`).
- **Kein Rückfall auf „kevin“** (Regel 5) mehr in kimmi (400 ohne Person), zoe/stapel, state/zeit, planung/vorschlag, loop,
  `freie_zeit`/`bauplan_notieren`, kalender/termin (ohne Kalender/`wer` → 400), tasks/create (Systemlauf ohne `owner` → 400);
  interne Hops (Tagesstart, Tageslauf, Eingang) tragen nur `personStreng`. Offen (dokumentierte Systemläufe): `personAus`
  in Lese-Routen. `resolveVitals`/`gatherBrain` haben seit 08.10. abends keinen Standard mehr (Person Pflicht); ihre Aufrufer im
  Systemlauf OHNE Person (Takt: ZOE-Morgen/-Abend; OKR, Board, Fokus, Tageslauf) rechnen als Inhaber der Instanz (`laufPerson`, Rolle
  aus den Konten — nie ein fester Name), Gesundheitswerte dabei nur mit dessen Einwilligung (b); der Empfang nimmt die Person aus dem
  Tor. Offen: Morgen-/Abendlauf je Person statt als Inhaber.
- **Nie still kürzen:** tasks/create (Titel 300, Einheit 40, Beschreibung 4000), crm/followup (Text 300, Notiz 1000 auch
  zusammen mit der alten Notiz), familie (200 Ops) → 413.
- **ZOE-Gespräch:** „fremd gelesen“ gilt fürs ganze Gespräch (`verlaufFremd` über `ran` im Verlauf); `notiz_ergaenzen` wie
  `notiz_anlegen` immer über den Stapel.
- **Kein Gesundheitskontext im Code:** Prompts nennen keine Diagnosen/Beschwerden einer Person. Optional
  `eigenerGesundheitsKontext(person)` (lib/gesundheit/kontext.ts) aus dem EIGENEN Ernährungs-Profil der fragenden Person
  (`bedarf`, `ziel`), als `<eigene_angaben>` mit `KONTEXT_REGEL` — nie für die andere Person. Wächter in tests/sicher-s1.test.ts.
- **Buchung (Datenschutz):** EINE Rechtsgrundlage Art. 6 Abs. 1 lit. b; das Häkchen ist „Kenntnisnahme Datenschutzhinweis“
  (Feld heißt weiter `einwilligung`, CRM-Nachweis `KENNTNISNAHME_NAME`). Hinweistext `datenschutzHinweis(fristen)` mit den
  wirksamen Löschfristen (`hinweisFristenLaden`: buchungen, kontakte, kalender-caches), Fassung `hinweisFassung` trägt sie.
  Hinweis, keine Rechtsberatung — Text einmal anwaltlich gegenlesen. Honigtopf und Zeit-Fehler: ein Text
  (`NICHT_ANGENOMMEN`); höchstens `GRENZEN.vorlaeufigJeSeite` (5) vorläufige je Seite; `/buchen/<slug>` gedrosselt
  (`buchung-seite:`) und Titel 30 s gemerkt. Verwaltung (`/api/kalender/buchung`): Dienstweg → 403 für Seiten, Freigaben,
  Mail-Link, Gast-Rechte; Protokoll `werAus(req)`; Seiten nur mit `stand` (= `geaendert`, sonst 409), `seite.person` im
  Haushalt, Körper ≤ 64 KB (413). Gäste OHNE Kontakt: `buchung-auskunft` / `buchung-loeschen` (Rückfrage, optional
  Name/Gastzeilen im Apple-Termin entfernen, sonst `inApple`); mit Kontakt → 409, über die Akte.
- **Art. 15** (`personAufzaehlen`): zusätzlich Buchungen (ohne Token-/Link-Hash), Termin-Bezüge, Meetings (ohne Wortlaut
  Dritter), Termin-Follow-ups — lib/crm/person-auskunft-kalender.ts.
- **Kalender-Wiederherstellung** prüft jede fehlende .ics gegen die Grabsteine (Adressen → `grabsteinTrifft`): gesperrt,
  im Probelauf `grabstein`. **CRM-Signale:** private Termine ohne Bezug gehen nie über den Titel ins CRM.

## Sicherheit & DSGVO — Prüfung S2 (04.10., vor dem Upload; Doku `DATENSCHUTZ_APP.md`)
- **Speicher-Register** (`lib/crm/speicher-register.ts`) trägt jetzt je Eintrag optional `rechtsgrundlage`, `art15`, `loeschfrist`,
  `kategorie` (`art9` · `beschaeftigte` · `vertraulich`) über `mit(…)` — **Pflicht für jeden neuen Speicher mit Personenbezug**
  (Wächter: Altbestand ohne Angaben darf nur sinken, `ALTBESTAND_OHNE_ANGABEN`); Gesundheits-Bestände = `GESUNDHEIT` (Art. 9).
- **Gesundheit in der Kapazität:** Erholung zählt nur mit eigener Einwilligung (`PersonEinstellung.erholungAm`, Op `erholung` nur die
  Person selbst, auch nicht der Inhaber; Vorgabe AUS) UND Teilen mit allen Konten des Haushalts; nie im Business-Index (keine
  Kennzahl `kp_kopf`, `ohneGesundheit` in `kapaKennzahlenFuerIndex`), nie an ZOE/Protokolle. Andere sehen nicht einmal `erholungAm`.
  Seit 05.10. zusätzlich die Art.-9-Einwilligung je Person (Abschnitt „KI, Gesundheit, Telegram“) — `erholungAm` bleibt eigene Einwilligung.
- **Papierkorb und Art. 15/17:** `ladeCrm` blendet Papierkorb aus — `lib/crm/person-bestaende.ts` liest deshalb IMMER
  `ladeCrmMitPapierkorb` (Auskunft, Löschlauf, Zusammenführen, Verknüpfungs-Prüfung). Neue Art.-15/17-Leser ebenso.
- **Gesellschafts-Register:** Art. 15 `registerAuskunft` (lib/gesellschaften/auskunft.ts) in `personAufzaehlen.gesellschaften`;
  Art. 17 tilgt (`WEITERE_SPEICHER`), „[gelöscht]“ bleibt speicherbar (`bezugAus`, `GETILGT`). Telegram-Text der Vertrags-Erinnerung
  neutral, auch bei Fälligkeit der Aufgabe `vte-…`.
- **Inbox-Status:** seit 06.10. (Inbox 2) je Person im Bestand `inbox-zustand--<person>` (Abschnitt „Inbox 2“); `/api/state/inbox` und
  `lib/inbox/status-sicht.ts` sind entfernt, der alte Bestand `inbox-status` bleibt nur liegen (Übernahme beim ersten Schreiben).
- **Finanzplanung:** `?nur=kennzahlen&sicht=business` ohne Privat-/Gruppenwerte (`kennzahlenFuerSicht`).
- **Verzeichnis (Art. 30):** `vv-gesellschaften`, `vv-kapazitaet` (`verarbeitungenOrganisationNachtragen`); Löschkonzept nennt den Papierkorb.
- **Nachtrag (04.10. spät, Branch `dsgvo-2`):** Team-Person deaktiviert → `deaktiviertAm` NUR vom Server (Team-Route `deaktivierungStempeln`),
  Morgenlauf `kapaDeaktivierteAufraeumen` löscht nach 30 Tagen ihre Kapazitätsdaten (idempotent, Sperre des Team-Bestands; Reaktivieren davor
  erhält alles); Art. 15 `GET /api/kapazitaet?auskunft=<person>` (Konto nur selbst, Team-Person nur Inhaber) + `personAufzaehlen.kapazitaet`.
  Gesellschaft/Vertrag endgültig → Unterlagen bleiben (§ 257 HGB): Rückfrage `UnterlagenBleiben` mit `WEG.unterlagen(g, v?)`, Register vermerkt
  Gelöschtes (`RegisterDatei.geloescht`, `geloeschtVermerken` — neue Schreibwege auf das Register IMMER darüber), Bezüge „„Name“ (gelöscht)“.

## Sicherheit & DSGVO — S3: Grundlagen im Code (05.10., Branch `dsgvo-grund`, nur lokal; Dokumente `datenschutz/`)
- **Einstellungen › Datenschutz** (`/os/datenschutz`, `components/os/DatenschutzView.tsx` + `components/os/datenschutz/*`): Selbstprüfung,
  Verantwortlicher, Empfänger/AVV, Verzeichnis-Export, Pannen-Register (nur Inhaber), Dokumente. CRM-Datenschutz bleibt unter Stammdaten.
- **Einrichtung** `lib/datenschutz/einrichtung.ts` (rein, client-sicher) + `einrichtung-server.ts`; Bestand `datenschutz-einrichtung`;
  Route `/api/datenschutz/einrichtung` (GET Haushalt, `?nur=angaben` für die Danke-Mail; POST nur Inhaber, nie Dienstweg, `bauPruefen`).
  **Verantwortlicher NIE fest im Code**: überall `verantwortlicherLaden()`/`verantwortlicherWirksam()`; im Verzeichnis-Feld `verantwortlich`
  steht `VERANTWORTLICH_EINRICHTUNG` (Anzeige/Export über `verantwortlichAufloesen`), ohne Eintrag `VERANTWORTLICHER_FEHLT`. Wächter in
  `tests/datenschutz-einrichtung.test.ts` (kein Personenname in den Datenschutz-Dateien).
- **Empfänger/AVV-Register** (`EMPFAENGER_START`, je Instanz bearbeitbar): Rolle, Zweck, Daten, Drittland + Garantie, AVV-Status (offen /
  bestätigt am + Unterlage), `dritte` (→ Auskunft Art. 15 Abs. 1 lit. c `empfaengerAuskunft`). Neuer Dienst = Eintrag dort (Startwert) UND
  `empfaengerIds` an der Verarbeitung.
- **Verzeichnis**: EINE Stelle `verzeichnisVervollstaendigen` (lib/crm/datenschutz.ts) — Start, Netzwerken, Organisation, Google,
  Plattform (`verarbeitungenPlattform`, 13 Einträge), `alteFassungenHeben`, `verantwortlichHeben`. Neue Verarbeitung: dort ergänzen; alte
  Fassung eines Textes in `ALTE_FASSUNGEN` eintragen, damit unveränderte Bestände gehoben werden. Export `/api/datenschutz/verzeichnis`
  (`lib/datenschutz/verzeichnis-export.ts`, HTML escaped, CSP ohne Skripte).
- **Selbstprüfung** `selbstpruefung(…, umfeld)`; Umfeld `lib/datenschutz/umfeld.ts` (Einrichtung, 2FA im Haushalt, `system/sicherung.json`,
  Agenten-Schalter, Pannen). Ohne Umfeld nie „erfüllt“ für ki/zugang. Jeder Punkt mit `weg` zum Beheben. Route `/api/datenschutz/pruefung`.
- **Sicherungen**: `SICHERUNG_GENERATIONEN` (14/8/12) + `SICHERUNG_SATZ` (lib/crm/loeschfristen.ts) müssen zu `deploy/sicherung.sh` /
  `sicherung-abholen.sh` passen — Wächter `tests/datenschutz-sicherungsfrist.test.ts` (auch: Grabstein-Frist > älteste Sicherung).
  Generationen ändern → Satz, Buchungs-Hinweis-Fassung und Grabstein-Minimum prüfen.
- **Bauplan-Bilder** `<daten>/bauplan-bilder`, verschlüsselt (AAD `bauplan-bilder/<name>`), Frist `bauplan-bilder` (lib/bauplan/bilder-frist.ts),
  Umschlüsseln/Ein-Aus-Skript stellen sie mit um. Bildschirmfotos nie an ZOE.
- **Pannen-Register** `lib/datenschutz/pannen.ts`, Bestand `datenschutz-pannen`, `/api/datenschutz/pannen` — nur Inhaber (GET und POST).
  Keine Namen Betroffener, nur Kategorien/Anzahl. Prozess `datenschutz/DATENPANNEN.md`.
- **Löschfristen neu**: `bauplan-bilder` (90 T.), `loeschprotokoll` (36 M.), `pannen` (36 M. ab Abschluss); Kapazität entfernter Konten:
  `kapaEntfernteKontenAufraeumen` im Morgenlauf (nur `konto-*` ohne Konto, nie bei leerem Konten-Bestand).
- **Offen (nicht in diesem Paket):** globaler Schalter „KI im Hintergrund aus“ (heute je Agent unter /os/agenten); Buchungsseiten: seit 05.10.
  (Betroffenenrechte v2) Verantwortlicher aus der Einrichtung, das Feld der Seite nur noch Abweichung; Website-Erklärung nennt einen anderen Verantwortlichen; Verzeichnis-Einträge,
  die man löscht, kommen beim nächsten Öffnen wieder (Nachtrag nach `id`).

## Sicherheit — Zugang & Schlüssel, Prüfung S3 (05.10., Branch `sicher-zugang`, nur lokal; Anleitung UPDATES.md)
- **Dienstschlüssel nur von innen:** `MAKE_OS_KEY` (`x-make-key`) gilt nur, wenn `anfrageIntern` (lib/zugang/intern.ts) —
  `x-forwarded-for` ganz Loopback/privat (Docker-Netz, `MAKE_OS_INTERN`, `docker compose exec`), keine Caddy-Marke
  `X-Make-Vorbau`. `istDienst` prüft dasselbe. Von außen → 401; einzige Übergangs-Ausnahme: `POST /api/zulieferung`, solange
  `MAKE_OS_ZULIEFERER_KEY` fehlt (Kopf `x-make-zulieferer: alt`, HOI gelb). Der Zulieferer-Schlüssel öffnet NUR diese Route
  (`istZulieferer`), nie den Dienstweg; `x-make-key` wird dabei nicht an die Route gereicht. Neue Außen-Zugänge nur so:
  eigener eingeschränkter Schlüssel (Vorbild HOI/Zulieferer) + Wächtertest — nie den Dienstschlüssel nach draußen geben.
- **Start-Riegel** (lib/zugang/start-riegel.ts, instrumentation.ts): `scharf` (production + https) startet nicht ohne
  MAKE_OS_KEY, SESSION_SECRET, Datenschlüssel; `streng` (MAKE_OS_START_RIEGEL=streng, Vorgabe neuer Instanzen) zusätzlich
  Länge ≥ 32 und Pepper; Prüfbau (ohne https), Entwicklung, `aus` nur Warnung. Nie Werte ins Log — nur Namen/Längen.
- **Erstes Konto** nur mit Einmal-Code (`node scripts/einrichtung-token.mjs`, lib/zugang/einrichtung.mjs: Fingerabdruck +
  Ablauf in `<daten>/system/einrichtung.json`, danach gelöscht) — MAKE_OS_KEY gilt dort nicht mehr.
- **Konto-Einstellungen der Instanz** (`konten.json › einstellungen`, nur Inhaber per Sitzung, `PUT /api/konto/einstellungen`):
  2FA-Pflicht (neue Instanz an, laufende ohne Feld aus; Sitzungen ab `zweiFaktorPflichtSeit` ohne Faktor dürfen nur
  `/api/konto/{zwei-faktor,ich,abmelden}`), Leerlauf-Ende (Standard 12 h). `aendereKonten` bewahrt `einstellungen` und
  protokolliert Konto neu/gelöscht, rolle, haushalt, finanzRecht, zweiterFaktor, Instanz-Felder (nur Kennungen) — neue
  Konto-Schreibwege IMMER über `aendereKonten`.
- **Passwörter:** `Konto.kdf` am Hash; ohne = N=2^14. `MAKE_OS_KDF=stark` → N=2^17 für neue Hashes, alte werden beim
  Anmelden mit DEMSELBEN Salz nachgezogen (Stand bleibt). Ohne die Variable kein Nachziehen (Rückweg zum alten Stand).
  Einladungscodes nur mit `crypto.randomInt` — nie `Math.random` für Geheimnisse.
- **Sitzung:** `standPruefen` → gueltig/ungueltig/unklar; ohne Server-Antwort trägt nur ein ≤ 5 min alter Stand, sonst 503
  (fail-closed, Sitzung bleibt). Leerlauf je Zettel im Prozess, abgelaufen → Widerruf über `POST /api/konto/stand`.
- **Anmeldeprotokoll** 12 Monate (`FRIST_MONATE`), Notbremse 50 000 — nie wieder nach Anzahl kürzen.
- **JSON-Körper:** Routen lesen NIE `req.json()`, sondern `jsonBegrenzt(req, n)` (lib/zugang/json-grenze.ts; Standard 1 MB,
  Bestände/Importe/Bilder `JSON_GROSS` 20 MB oder die eigene `zuGross`-Grenze), im catch `jsonZuGross(e) ?? <400>` → 413.
  Wächter in tests/sicher-zugang-json.test.ts.
- **Caddy/Compose:** Software-Block entfernt `x-middleware-subrequest` und setzt `X-Make-Vorbau "1"`; `pids_limit` für app
  (512) und arbeiter (128), Arbeiter `read_only` + tmpfs. App `read_only` offen (Next schreibt `.next/cache`).
- Tests: `tests/sicher-zugang-*.test.ts` (dienst, riegel, einrichten, zwei-faktor, passwort, protokoll, sitzung, json, caddy).

## Sicherheit — Routen-Register + Zugangs-Wächter (05.10., Branch `routen`, nur lokal; UPDATES.md)
- **Regel: neue Route → Eintrag im Register.** JEDE `app/api/**/route.ts` steht in `lib/zugang/routen-register.ts` mit ihren
  Methoden, der Klasse je Methode und einem Satz warum: `offen` · `dienst` · `person` · `haushalt` · `inhaber` · `finanz-privat` ·
  `finanz-business` · `modul:<name>` (z. B. `modul:markttraktion`; bis zur Lizenz-Prüfung gilt das Haushalts-Tor). Der Wächter
  `tests/routen-register.test.ts` findet alle route.ts und wird rot bei: Route/Methode ohne Eintrag, verwaistem Eintrag, Methode ohne
  das Tor ihrer Klasse (statisch über `lib/zugang/routen-analyse.ts`, auch über Hilfsfunktionen der Datei), neuem `offen` ohne
  Eintrag in `OFFEN_ERLAUBT`, lesendem GET, der schreibt, ohne Begründung (`getSchreibt`). Laufzeit-Stichproben je Klasse: fremder
  Haushalt, Partner mit `finanzRecht: 'business'`, Testkunde ohne Haushalt, Dienstweg ohne Person → 401/403.
- **Tor-Zeile am Anfang** (Vorlagen und fertige Antworten in `lib/zugang/tor.ts`, ein Import): `imHaushaltDesInhabers` (Person nötig) bzw.
  `imHaushaltOderSystemlauf` (Takt/Agenten ohne Person) → `nurHaushalt()`; `personStreng` → `ohnePerson()` (401, nie Rückfall auf
  „kevin“); `personDerSitzung` für Konto-Wege nur per Sitzung; `nurInhaber` → `nurDerInhaber()`; `istDienst` → `nurDienstweg()`;
  `privatFinanzZugang` → `keinFinanzZugang()`. Eine eigene Prüfung nur mit `tor` + Begründung im Register.
- **Private Finanzen in gemeinsamen Beständen** (`buchungen`, `liquiplan`, `finanzplan`, Belege, Prüfliste der Entflechtung):
  `privatFinanzZugang` = Haushaltsmitglied ohne `finanzRecht: 'business'` UND Haushalt des Inhabers — `haushaltVon` allein ließe einen
  anderen Haushalt an Bestände, die nicht je Haushalt getrennt liegen. Business-Konten sehen Finanzen nur über `/api/finanzplan`.
- **Lesen schreibt nicht** (außer begründet: Caches, idempotente Tagespunkte, Erststart). `state/backlog` zeigt den Startbestand nur an.
- Alte 410-Wege (`apple-calendar/create`, `apple-calendar/termin`, `state/wochenplan`) sind entfernt (`ENTFERNTE_ROUTEN`).

## Verschlüsselung lückenlos + Protokolle nachweisfest (05.10., Branch `verschluesselung`, nur lokal — UPDATES.md 05.10.)
- **Brain-Index nie im Klartext auf der Platte:** Ort nur über `indexOrt()` (`lib/brain/index-ort.ts`, rein): mit Datenschlüssel tmpfs
  (Server: compose `/brain-index`, `MAKE_OS_BRAIN_INDEX=/brain-index/index/brain-index.sqlite`, 256 MB) oder `:memory:`; ein Plattenpfad wird
  verworfen (Notweg `MAKE_OS_BRAIN_INDEX_PLATTE=1` = HOI rot); ohne Schlüssel (lokal) Datei wie bisher. Nach dem Start leer → `indexNachStart`
  (betrieb.ts, +20 s) löscht den alten Klartext-Index (Nullen + unlink) und baut neu. Nie wieder eine Index-Datei in den Datenordner legen.
- **Bilder** nur über `lib/store/bild-ablage.ts` (`bildAblegen`/`bildOeffnen`/`bildEntfernen`, Ordner in `BILD_ORDNER` aus datei-huelle.mjs):
  Hülle `binImModus` mit AAD `<ordner>/<name>`, atomar, Migration alter Klartext-Bilder beim Lesen. Neuer Bilder-Ordner → in `BILD_ORDNER`
  (Rotation, Skript, Sicherungsprüfung nehmen ihn dann mit). Nie `fs.writeFile` für Nutzerdateien.
- **Lese-Protokoll** (`lib/store/leseprotokoll.ts`): GET-Routen mit Gesundheit/Erholung, Finanzplan/Haushalt/Rechnungen, Kontakten, Firmen/CRM
  oder dem Gesellschafts-Register rufen nach der Zugangsprüfung `leseZugriff(req, bereich, { betroffen?, ids?, anzahl? })` — nie Inhalte,
  Suchbegriffe oder Abfragen, Kennungen nur über `leseKennung`. Neue Route auf solchen Daten: Zeile dazunehmen. 12 Monate, Ansicht nur
  Inhaber: Einstellungen › Datenschutz › Nachweise (`/os/datenschutz/nachweise`, `/api/datenschutz/nachweise`, Karten `NachweiseKarten` auch einbettbar).
- **Hash-Kette** (`lib/store/protokoll-kette.ts`): Änderungs-, Lese- und Anmeldeprotokoll hängen NUR über `anhaengenVerkettet` an (nie
  `updateJson` mit eigenem `{ eintraege }` — das ließe `kette`/`h` fallen). Neue Protokoll-Familie = `MONATS_FAMILIEN`/`ROLLENDE_FAMILIEN`.
  Rechtmäßige Umschreibungen (Art. 17, Fingerabdruck-Umrechnung, Umzug, Löschfrist mit `bereinigt`) bleiben gültig; jede andere Änderung
  an Protokolldateien ist ein Bruch (HOI rot). Prüfung nächtlich in der Durchsicht, Siegel `protokoll-siegel`, Ergebnis `protokoll-pruefung`.
- **Format v2** stellt nur Kevin um (Anleitung UPDATES.md 05.10.); Einstellungen › Datenschutz › Nachweise zeigt Modus und Bereitschaft (`v2Bereitschaft`).

## KI, Gesundheit, Telegram — DSGVO-Paket 05.10. (Branch `dsgvo-ki`; Doku `DATENSCHUTZ_APP.md`)
- **EINE Stelle für Daten an das Modell:** `askText` (lib/anthropic.ts) ruft vor jedem Aufruf das KI-Tor (`lib/datenschutz/ki-tor.ts`).
  **Jeder neue Aufrufer gibt `ki: { lauf, person, kategorien[, anzahl, pseudonym] }` an** — in Routen `kiAus(req, [...])`
  (lib/datenschutz/ki-lauf.ts). Kategorien: crm · kalender · aufgaben · finanzen · brain · gesundheit · postfach · web · konto · allgemein —
  nur, was WIRKLICH im Prompt steht (`brainKategorien` für promptBrain). Wächter-Scan in tests/ki-datenschutz.test.ts. Gesperrt →
  `error: 'ki-gesperrt:<grund>'` (`kiGesperrt`, `kiSperrText`) — Läufe fallen dann aufs Regelwerk zurück bzw. melden „übersprungen“.
- **Gesundheit (Art. 9):** Einwilligung je Person in drei Zwecken (`lib/datenschutz/gesundheit-einwilligung.ts`): (a) verarbeiten,
  (b) an die KI, (c) Partner inkl. dessen ZOE; Nachweis nur anhängend; nur die Person selbst (403 sonst). Gesundheitswerte gehen nur
  über `gatherBrain` (`gesundheitFrei`), `eigenerGesundheitsKontext`, `lib/datenschutz/gesundheit-ki.ts` (`indexFuerKi`, `profileFuerKi`)
  in Prompts — neue Leser NUR darüber. Neue Schreibwege für Gesundheitsdaten: `gesundheitSchreibSperre(person)` zuerst.
  Der Kompass-Regler „Körperdaten an Agenten“ ist weg (ersetzt durch (b)); `/api/state/kompass` nur im Haushalt des Inhabers.
- **KI-Schalter** (`lib/datenschutz/ki-einstellungen.ts`): Instanz (Inhaber) UND Person (nur einschränken): Hintergrund-KI, Web-Suche,
  Bereiche. Vorgabe neue Instanz „sparsam“ (Hintergrund-KI/Web-Suche aus), Altbestand (Kevin: `ki-verbrauch` vorhanden oder Konten vor
  06.10.) „kompatibel“ — einmal festgeschrieben; `MAKE_OS_KI_VORGABE` erzwingt. ZOE-Werkzeuge: Gruppe → Kategorie in
  `lib/datenschutz/ki-werkzeuge.ts` (neue Werkzeug-Gruppe dort eintragen); `fuehreAus` sperrt, kimmi bietet gesperrte nicht an.
  Hintergrund = Takt: Arbeiter (`imHintergrund`, AsyncLocalStorage) + Kopf `x-make-lauf` (nur Dienstweg); `KI_LAEUFE` (lib/zoe/takt.ts)
  reiht der Takt bei ausgeschalteter Hintergrund-KI gar nicht ein.
- **KI-Protokoll** (`ki-protokoll--JJJJ-MM`, 12 Monate): nur Metadaten, schreibt allein `askText`. Art. 15: `/api/datenschutz/ki-protokoll
  ?auskunft=1`, Kontakte `personAufzaehlen.kiEmpfaenger`. **Pseudonymisierung** in Hintergrund-Läufen automatisch (Kontaktnamen →
  `[K17]`); `ki.pseudonym: false` nur mit Begründung im Code (Research).
- **Telegram:** nur neutrale Hinweise mit Link (`lib/datenschutz/telegram-text.ts`); Inhalte nur mit der Ausnahme je Person
  (`telegramVollFuer`); `sendeAnPerson` hat ein Sicherheitsnetz (`telegramSicher`). Neue Telegram-Texte: ohne Werte, Beträge, Namen.
- **KI-VO Art. 50:** Routen mit KI-Text, der an Dritte gehen kann, liefern `ki: kiKennzeichen()`; die Oberfläche zeigt `<KiMarke />`.
- **Oberfläche:** Einstellungen › Datenschutz (`/os/datenschutz`, components/os/DatenschutzView.tsx); Hinweis im Bereich Gesundheit.

## Betroffenenrechte v2 (05.10., Branch `betroffenenrechte`, nur lokal; Doku `DATENSCHUTZ_APP.md` › 2b, Wächter `tests/betroffenenrechte.test.ts`)
- **Art. 15 an EINER Stelle:** `lib/datenschutz/art15.ts` (rein: `art15Angaben`, `auskunftHtml`, `HTML_KOPF`) + `auskunft-server.ts`
  (`auskunftAngaben('kontakt'|'konto', …)` — Verzeichnis, Einrichtung, Löschfristen). Neue Auskunft = darüber, nie eigene Texte. Empfänger
  NUR aus dem Register (`empfaengerFuer`: Kontakt = in Gebrauch + `dritte`, Konto = in Gebrauch). Neue Verarbeitung, die Kontakte betrifft →
  Bereich in `kontaktBereiche`/`KONTAKT_JE_BEREICH`, die Konten betrifft → `KONTO_VERARBEITUNGEN`.
- **Konto-Bestände** (`lib/datenschutz/konto-daten.ts`): neuer Bestand je Person (`<basis>--<speicher>`) → `PERSON_BESTAENDE` (Export + Löschen),
  sonst jedes neue `…--*`-Muster mit Grund in `NICHT_PERSOENLICH` (Wächter). Geteilte Bestände mit Personen-Feld → in `kontoExport` und
  `kontoLoeschen` aufnehmen. Ganze Bestände nur über `bestandEntfernen` (lib/store/local-db.ts, Sperre + Cache + Tagessicherungen) löschen.
- **Erneut bestätigen:** folgenschwere Schritte für die eigene Person (Konto löschen, Instanz-Export) nur über `erneutPruefen`
  (lib/zugang/erneut.ts: Passwort-Bremse `pw:<person>`, zweiter Faktor mit `letzteStufe`/Wiederherstellungscode, Fehlversuch ins Anmeldeprotokoll).
  Person nur aus `x-make-user`, Dienstweg → 403.
- **Grabstein für Konten:** `kontoGrabsteinKennung(konto.id)` (zufällige Konto-Kennung, nie Speichername/Adresse, `m: []` — trifft nie einen
  Kontakt); `grabsteineAnwenden` löscht zurückgespielte Konten erneut (`kontenNachGrabstein`).
- **Familie beim Konto-Löschen (08.10. abends, Kevin: „Dates/Vereinbarungen einer gelöschten Person bleiben ohne Namen“):** EINE Stelle
  `familieOhnePerson` (lib/familie/ohne-person.ts, rein) — Einträge bleiben ohne Namen (`von`, `wer`, `an`, `planer`, Love-Map-`person`,
  Unterlisten), Karte → `inhaber: null`, Vision über `visionOhnePerson`; „nur ich“-Einträge, ungeteilte Reflexionen und das Profil der Person
  fallen weg (sah nur sie, sonst verwaist). Neues Personen-Feld in der Familie → dort ergänzen (Test `tests/familie-ohne-person.test.ts`).
- **Protokolle beim Konto-Löschen:** Felder `person`/`speicher`/`betroffen`/`von` = Speichername → „[gelöscht]“ (`eintragTilgen`); die Kette
  zählt das als „getilgt“. Nie Einträge entfernen.
- **Instanz-Export** nur `app/api/datenschutz/instanz-export` (Inhaber-Sitzung + `erneutPruefen`, Strom aus `instanzExportTeile`, Lese-Bereich
  `export`). **Instanz löschen** nur `scripts/instanz-loeschen.mjs` (Trockenlauf, Code je Tag und Stand, nie `.data`, nie Sicherungen) — nie aus der App.
- **Art. 14:** Uhr `art14Frist` (1 Monat, „bald“ ab Tag 25), Vorlage `Einrichtung.art14` bzw. `ART14_STANDARD` (Platzhalter, Pflicht
  `{{verantwortlicher}}`/`{{herkunft}}`), Entwurf `POST /api/crm/datenschutz { aktion: 'art14-entwurf' }` versendet NICHTS; `art14-raus` stempelt.
- **Abmeldelink:** `lib/datenschutz/abmelden.ts` (Token = HMAC über die Adresse, NIE Kennung/Adresse im Link; `ABMELDE_ANTWORT` immer gleich).
  Jeder neue Massen-Mail-Export bekommt `AbmeldeLinkFn` (lib/crm/marketing.ts). Offene Pfade `ABMELDE_OFFEN` in middleware.ts — nur Token-Form.
- **Buchungsseiten:** Verantwortlicher über `verantwortlichFuerSeite(seite, datenschutzOeffentlichLaden())` — eigener Eintrag nur Abweichung.

## Design & Produkt
- Design-Sprache: Klar·DARK — Token in `lib/make-one/os-data.ts` (THEME),
  Petrol `#21B5AA` als Akzent. Motion-Sprache in `app/globals.css`.
- **Keine Untertitel/Hinweise hinter Namen** — Namen stehen allein.
- **Zeilen-Aktionen (10.10., Kevin: „Löschen und Archivieren muss anders laufen“):** nie Knöpfe ÜBER dem Inhalt — jede Listenzeile mit Aktionen hängt an
  `ZeileAktionen` („⋯“ in eigener Spalte → Menü: Öffnen · Link · neuer Tab · `mehr` · ─ · Archivieren · Löschen; Handy wischen nach Einstellung des Geräts,
  Einstellungen › Bedienung `/os/system/bedienung`). Neue Liste: `href` über `WEG`, Extras als `mehr`, `loeschenFragt` wenn sie selbst fragt (DESIGN_STANDARD.md).
- **Erklärung überall (10.10.; DESIGN_STANDARD.md › Erklärung):** jede Einstellung, Kennzahl, Überschrift und jeder Head trägt ein „i“ mit Erklärung und Fallbeispiel — EIN Baustein
  (`components/os/ui/erklaerung.tsx`: `erklaerung`-Prop, `ErklaerKnopf`, `ErklaerPanel`, `Erklaert`), die Texte als Daten in `lib/erklaerungen/` (Einstellungen · Konto · Datenschutz · Business · Agenten ·
  Kennzahlen aus dem Register · Fulfillment · Schritte). Jeder `Schalter` verlangt `erklaerung` (oder `erklaerungOhne="Grund"`); neue Einstellung/neuer Head/neuer Onboarding-Schritt = ein Eintrag dort,
  sonst wird `tests/erklaerungen.test.ts` rot. Beispiele erfunden und neutral (keine Namen, Firmen, Beträge, Gesundheitsangaben).
- **Übersichtlichkeit — Antwort zuerst (11.10.; DESIGN_STANDARD.md › Übersichtlichkeit, Wächter `tests/design-oberflaeche.test.ts`):** oben „Wo stehen wir · was kommt als Nächstes · was hängt“ als Bild
  (`Lage` höchstens fünf Kacheln, Ring, Balken, Ampel, Zeitstrahl), Einzelheiten eingeklappt; eine Hauptaktion je Ansicht; Rot nur für echte Dringlichkeit; jede Zahl trägt ihr Wort; Zusatzfelder erst bei Bedarf.
- **Kalender wie Google (10.10.; DESIGN_STANDARD.md › Kalender):** volle Höhe (Raster und linke Spalte rollen je in sich), EINE Kopfzeile, Ganztags-Bahnen (`ganztagsLegen`), lesbare Blöcke (`BLOCK_ALPHA`),
  Darstellung je Gerät (`kalenderDarstellungAendern`); Wischen blättert Tag · 4 Tage · Woche · Monat (Trackpad zwei Finger, Handy ein Finger über die Tageskopfzeile). Lage nur über `lib/kalender/layout.ts`.
- Startseite heißt „Heute“ (`/os`, seit 08.10.; vorher „Dashboard“/„Home“). Interne Navigation immer `next/link`, nie `<a>`.
- Charts: die drei Teals (health/planning/finance) nie gemeinsam als Serien —
  Finanzen im Chart = Kupfer `#DE9E63`.
- **Design-Standard (03.10., Kevin: „Den Standard von Netzwerken überall reinbringen“) — `DESIGN_STANDARD.md` ist verbindlich:** gemeinsame
  Bausteine in `components/os/ui` (ein Import `from '../ui'`: `Seite`, `Karte` gehoben/flach/`ton`, `Knopf` mit `haupt`, `Pillen`/`Segmente`/`Reiter`,
  `Hinweis art=gut|achtung|kritisch|info`, `Leerzustand`/`Leer`, `Kennzahl`/`Zahl`+`Raster`, `Zeile`, `eingabe`/`feld`), Token `ZIEL`/`ECKE`/`RAND`/`FLAECHE_STIL`/
  `BEDEUTUNG_FARBE` in `lib/make-one/design.ts` — keine Literale in Seiten. Eine Hauptaktion je Ansicht (48 px), Ziele ≥ 44 px, Eingaben 16 px am Handy,
  Hinweise als Karten nach Bedeutung, Leerzustand mit Symbol + Satz + Weg, Fließtext ≥ 13 px (11 px nur als Beschriftung in Großbuchstaben). `.ui-seite` fängt Altbausteine
  am Handy ab (globals.css, nur unter dem Anker — nie ein Seitenhammer). Umgestellt: **Netzwerken, Markttraktion (alle Reiter), Zahlen & Finanzen (51 Dateien, Wächter `tests/design-finanzen.test.ts`), Kern = globale Shell + Aufgaben + Kalender + Inbox (Wächter `tests/design-kern.test.ts`, Bausteine `HakenZiel`/`SymbolKnopf`/`ZielChip`)**; als Nächstes der Rest —
  Rezept „Umstellen einer Seite“ steht im Dokument (Import `../schlank` → `../ui`, gleiche Namen). `schlank.tsx` ist nur noch Quelle für `components/os/ui` (seit 04.10. hängt jede Seite am Standard). Wächter `tests/design-standard.test.ts`.

- **Aufräumen (04.10., Branch `aufraeumen`, nur lokal) — ein Weg statt zwei:** Keine Seite liegt mehr außerhalb von `/os`, `/zoe`, `/anmelden`, `/buchen`, `/api`
  (plus reine Weiterleitungen `app/page.tsx`, `app/jarvis`). Die Alt-Gruppe `app/(dashboard)` (eigene Leiste, Stubs, Beispieldaten, CommandPalette) ist samt
  allem, was nur sie nutzte, entfernt (components/layout, tasks, shared, dashboard, fundament, components/ui, context/MakeOS-/App-/PrivacyContext, lib/mock-data,
  lib/constants, lib/utils); alte Adressen leiten in `next.config.mjs` weiter (`/dashboard` → `/os`, `/tasks` → `/os/aufgaben`, `/wellness` → `/os/gesundheit`,
  `/routines` → `/os/planung/routinen`, `/groceries` + `/dog` → `/os/familie`). `/os/okr` leitet in Ziele & Planung (der OKR-Agent bleibt über ZOE, `/api/okr`).
  **Kein Import aus `schlank.tsx` mehr** außer `components/os/ui` selbst (reicht Ring/Balken/Punkt/Haken/Spalten/useHochzaehlen durch). Wächter
  `tests/aufraeumen.test.ts` (Routen, Weiterleitungen, Stapel-Link, OKR) und `tests/design-standard.test.ts` › Aufräumen.

- **Design-Standard · Privat/ZOE/System (03.10.):** Gesundheit (mit Sport, Journal, Routinen), Familie & Partnerschaft, Kompass, Brain, Privat-Übersicht, Home, Wachstum,
  ZOE (Empfang, Stapel, Agenten, Loops, HOI), Konto, System, Verbindungen, Datenbasis, Stammdaten hängen an `components/os/ui` (Wächter `tests/design-privat.test.ts`).
  Neu: `ZielBezug bereich=…` (ruhiger Chip „zahlt ein auf <Jahresziel>“, Auswahl rein in `lib/make-one/ziel-bezug.ts`, Farbe über `zielFarben`; je Aufgabe bleibt `ZielChip`)
  und `Schalter` (Tippfläche 56 × 44). Umschalter im Inhalt statt im Kopf, Konto-Felder mit Beschriftung (`.konto-feldreihe`), Einzelfelder mit Speichern = `<form>` (Enter).

## Live-Betrieb (seit 25.09.2026)
- **Server:** Hetzner, `https://2-28-108-162.sslip.io` (IP 2.28.108.162, Admin `ssh make@…` + `sudo` — root-Login ist seit 26.09. aus,
  App-Nutzer `make`, Ordner `/srv/make-os/{app,daten,vault,sicherungen}`, Docker Compose:
  app · arbeiter · caddy). Repos: `KevinDieckmann/make-os`, `KevinDieckmann/make-vault` (privat).
- **Daten liegen NUR auf dem Server.** `deploy/daten-hochladen.sh` nie wieder ausführen
  (überschriebe den Server mit der alten Mac-Kopie). Lokal nur `start.sh --entwicklung`;
  der Marker `.data/umgezogen.json` lässt `start.sh` sonst den Server öffnen.
- **Zwei Stände (seit 25.09., Kevin):** gebaut wird auf `entwicklung`, online ist `main`.
  Nichts einzeln hochladen — Updates werden gesammelt und geplant (`UPDATES.md`: Liste,
  Checkliste, offene Einmal-Schritte). Nur ein Push auf `main` rollt aus.
- **Updates:** commit → `git push` (macht Kevin) → GitHub Action (tsc, vitest, lint) →
  Ausrollen über einen Schlüssel, der auf dem Server nur `git pull && docker compose up
  -d --build` darf (authorized_keys `command=…,restrict`, fester Host-Fingerabdruck im
  Workflow). Ausrollen dauert ~5 Min., die alte Version läuft solange weiter.
- **Öffentliche Pfade (29.09., K4):** ohne Sitzung offen sind nur `/anmelden`, `/api/konto/{status,anmelden,einrichten,beitreten}`, `/api/hoi/csp` (POST) und die Buchung: `/buchen/<slug>(/status)` + `/api/buchung/<slug>(/status)` mit `<slug>` = `[a-z0-9-]{1,40}-[a-f0-9]{24}` (`BUCHUNG_OFFEN` in `middleware.ts`, Test `tests/buchung-middleware.test.ts`). Diese Wege handeln nie als Person (Köpfe gelöscht), drosseln je Adresse selbst (`buchung:`/`buchung-status:` in `lib/zugang/drossel.ts`), prüfen Honigtopf, signierten Formular-Stempel (≥ 3 s, ≤ 2 h), Größe (8 KB/1 KB → 413) und zeigen nur freie Zeiten. Eigene Köpfe in `next.config.mjs` (`buchung`: strengere CSP ohne Rahmen/Worker/Medien, `Referrer-Policy: no-referrer`, `Permissions-Policy` ohne Kamera/Mikrofon, `noindex`, `no-store`). Caddy (`deploy/caddy/Caddyfile`, U1 N1) setzt Referrer-/Permissions-Policy nur als Vorgabe (`?`, die App gewinnt) und für `/buchen*` + `/api/buchung*` ausdrücklich dieselben strengen Werte — nie wieder allgemein überschreiben. Neue öffentliche Wege nur so: eng gefasste Regex + eigener Test.
- **Härtung:** `deploy/server-haerten.sh` (SSH nur Schlüssel, fail2ban, ufw, Auto-Updates
  mit Reboot 04:30, Docker-Log-Grenzen, sysctl), Login-/Code-Drossel (`lib/zugang/drossel.ts`),
  Sicherheits-Header (`deploy/caddy/Caddyfile`), Schriften selbst mitgeliefert (`app/schriften`).
- **Sicherung:** nachts 03:15 verschlüsselt auf dem Server (`deploy/sicherung.sh`: age, ohne age openssl-Übergang mit HOI rot, nie unverschlüsselt; einzelne unlesbare Dateien → Archiv trotzdem, „teilweise“; Generationen 14/8/12)
  und Hetzner-Backups (aktiv seit 25.09., 7 tägliche Abbilder außerhalb des Servers).

## Onboarding „Einrichtung“ (08.10. spät, Paket B0 + Nachbesserung, Branches `onboarding-b0`/`onboarding-fix`; Konzept `ONBOARDING_PLAN.md`, UPDATES.md)
- **Schritte nur als Daten** in `lib/make-one/onboarding-data.ts` (Etappen 0–8, Ebene `instanz`/`gemeinsam`/`ich`, `nurInhaber`, `optional`,
  `nurMitMehreren`, `samstag`/`spaeter` (Kevin R1: Samstag-Kern ≤ 8 h, Rest „einzeln bis 16.10.“ zählt wie optional), `bestaetigen` (Prüfung zeigt
  nur einen Teil → Prüfung UND Häkchen), `stichtag`, `privatFinanzen` (nicht für `finanzRecht: 'business'`), `nurAltbestand`; Erklärung
  warum/wie/danach, Ort NUR über `WEG`/vorhandene Seiten, Server-Befehle mit `cd /srv/make-os/app &&` und Platzhaltern, nie Werte). Entschieden,
  aber nicht gebaut = `ETAPPEN[].hinweise`. Datenkarte (`DATENKARTE`) und Ablauf (`ABLAUF`) ebenda. **B1 (09.10.): Ebenen statt Namen** — `EBENEN`
  (ich · gemeinsam · instanz) mit Seiten `/os/onboarding/{ich,gemeinsam,instanz}` (`EbeneView`, Instanz zeigt Schritte nur Inhabern); die alten
  Spur-Seiten nur als Weiterleitung in next.config.mjs; „neue Person“-Schritte über `nurEingeladen` (`Kontext.eingeladen`); kein `spur`-Feld, keine
  Namen im Code (alte Häkchen-Kennungen nur in `ALT_ZU_NEU`). Die Übersicht zeigt jeder Person ALLE ihre Schritte (`schritteFuer`), Ebenen-Seiten sind Filter.
- **Fertig-Regel** NUR `istFertig`: roter Befund schlägt jedes Häkchen; grün = fertig (bei `bestaetigen` erst mit Häkchen); ohne Prüfung das Häkchen.
  Fortschritt/„Als Nächstes“ NUR `fortschrittVon` (Etappen-Reihenfolge, späte/optionale zählen erst, wenn getan). Wer einen Schritt sieht/abhakt:
  `sichtbarFuer`/`schrittFuer` (dieselbe Regel für Zählung und POST).
- **Häkchen** nur über `lib/onboarding-haken.ts` + `app/api/onboarding`: persönliche in `onboarding--<speicher>` (IMMER mit Suffix —
  `PERSON_BESTAENDE.nurMitSuffix`), gemeinsame in `onboarding` mit Speichername. POST nur die Person selbst (Dienstweg 403, ohne Person 401), Kennung
  aus `SCHRITTE` (sonst 400), `nurInhaber` bzw. nicht `sichtbarFuer` → 403. Alte `<speicher>-…`-Häkchen (frühere Spuren) bleiben liegen und zählen NIE — nur
  `frueher` („bitte bestätigen“, `frueherErlaubt`: ohne Prüfung, ohne Stichtagsbezug; persönliche nur für genau diesen Speichernamen).
- **Prüfungen** nur in `lib/onboarding-status.ts`: ja/nein und Zähler, nie Werte; persönliche nur für die Person der Sitzung, `INHABER_PRUEFUNGEN`
  (Altbestand) nur für die Sitzung des Haupt-Inhabers, `INSTANZ_PRUEFUNGEN` für andere nur „Instanz eingerichtet: ja/nein“; „verbunden UND gesund“; nichts grün
  ohne getane Arbeit (Sicherung nur mit ok + age + Ping, Einwilligung = aktueller Stand, iCloud aus der Umgebung zählt nicht, 0-Punkt-Posten eigens);
  jede Prüfung in `sicher()`, beschädigter Bestand = „nicht prüfbar“; GET schreibt nie (WHOOP roh lesen, nie `whoopStatus`). Neuer Prüf-Schlüssel →
  passende Liste + Schritt-`pruefung` (Wächter `tests/onboarding-stand.test.ts`).
- **Heute:** Widget `einrichtung` vorne in `HEUTE_STANDARD` (Freitag + Samstag-Kern der Person; weg, wenn der Kern steht).
- **Update 2 (09.10., Branch `onboarding-u2`; UPDATES.md):** Befund `PruefBefund` (onboarding-data) kann `leer` sein (nichts zu prüfen → das Häkchen
  entscheidet in `istFertig`, nie „grün ohne Arbeit“) oder `veraltet` (nur fürs Bild). Rechte serverseitig (B11): `PRIVAT_PRUEFUNGEN` nur mit
  `privatFinanzZugangFuer`, `HAUSHALT_PRUEFUNGEN` (Familie) nur mit `haushaltFuer` — sonst fehlt der Befund ganz; Prüfung → `null` = „gehört der Person
  nicht“. Head-of-IT-Befunde nur über `hoiLage()` (das Lagebild, 5 Minuten, nie nachbauen). Schritte tragen `modul`, `nach[]`, `wartetAuf`, `datenOrt`
  (Kennungen der `DATENKARTE`) — Hinweise nur über `offeneVoraussetzungen`, „Als Nächstes“ achtet auf `nach` (sperrt nie). B10: der Morgenlauf
  (`einrichtungFesthalten`) merkt grüne Schritte (`gruen` in `onboarding--<speicher>`, nur Kennung + Tag); „braucht dich“ NUR `zurueckgefallen`
  (Heute-Karte + Einrichtung, keine zweite Glocke). `/os/datenbasis` = dieselben Befunde je Modul (`datenStandVon`), keine eigenen Lesewege. Wächter
  `tests/onboarding-u2.test.ts`.

## Bauplan — so arbeiten Kevin, Malin und Claude (seit 25.09.2026)
- `/os/bauplan` ist ein Board: **Ideen → Bereit → In Arbeit → Zum Testen → Fertig**,
  dazu „Planung“ (Etappen mit Zieldatum). Karten kommen aus „Problem oder Idee
  melden“ in der Leiste unten links zwischen Brain und System (Handy: „Melden“;
  löst `make-idee` aus → Fenster `IdeeErfassen`, Art Fehler · Idee · Wunsch, nimmt
  die Seite mit), aus dem Board („+ Karte“, mit Bildschirmfoto)
  und von ZOE (`bauplan_notieren`). Logik: `lib/bauplan/board.ts` (getestet),
  API `app/api/bauplan` (+ `/bild`), Oberfläche `components/os/bauplan/`.
- **Bau-Sessions:** Den Stand vom Server holen (`GET /api/bauplan` → `warteschlange`
  = „Bereit“ von oben, ohne Karten, die auf Kevin warten) und von oben abarbeiten.
  Beim Start `verschieben` nach `arbeit`; fertig gebaut → `abgeben { id, ergebnis,
  testen }` („So testet ihr“ konkret, in Klicks). **Nie selbst nach „Fertig“** —
  das macht nur die Abnahme durch Kevin oder Malin; „Passt noch nicht“ kommt mit
  Kommentar zurück nach „Bereit“ (oben).
- Bilder liegen unter `.data/bauplan-bilder` (auf dem Server in `daten`, mit gesichert).

## Kalender — iCloud direkt (seit 25.09.2026)
- **EIN Kalender (seit 29.09., K5):** Leisten-Punkt „Kalender“ (bis 08.10. Kopf-Knopf) → `/os/kalender` (Woche, `?space=`); der frühere
  Wochenplaner ist dort der Modus „Planen“ (`?modus=planen`), `/os/planung/woche` und `/os/woche` leiten dorthin um
  (`WEG.woche(tag)`), das Alt-Dashboard `/calendar` (Beispieldaten, `CalendarContext`) ist weg. Details: Abschnitt
  „Kalender — Ein Kalender“ unten.
- Server spricht CalDAV mit iCloud: `lib/kalender/` (zeit, dav, ics mit ical.js, icloud,
  eintraege, zugang, einstellungen), API `app/api/kalender` (+ `/termin`). Geschrieben wird NUR über `/api/kalender/termin`
  (Browser) bzw. `lib/kalender/termin-server.ts` (Server); `/api/apple-calendar/{create,termin}` antworten 410. GET
  `/api/apple-calendar` bleibt nur für den Mac-Zulieferer/Abgleich-Anstoß (liefert `calendar-cache` UNMASKIERT — Oberflächen
  lesen `/api/kalender`). Der Abgleich schreibt `calendar-cache` für die übrigen Server-Leser (ZOE, Morgenlauf; K6).
- Zugang (bis 06.10.): `ICLOUD_APPLE_ID`/`ICLOUD_APP_PASSWORT` (app-spezifisch) NUR in der Server-.env —
  einrichten/trennen mit `deploy/icloud-verbinden.sh <apple-id>` (Kevin, per `ssh -t`; fragt nur das App-Passwort). Zugangsdaten
  gehen nur an *.icloud.com. Nach abgelehnter Anmeldung erst nach 30 Min. neu (Apple sperrt sonst).
- **iCloud je Person (06.10., Branch `icloud-je-person`, nur lokal; UPDATES.md 06.10.)** — Kevin: „Malins iCloud-Kalender soll in MAKE OS
  erscheinen.“ Jede Person hinterlegt Apple-ID + app-spezifisches Passwort SELBST unter Kalender › Einstellungen › „iCloud Kalender“
  (`components/os/kalender/IcloudVerbindung.tsx`, Route `/api/kalender/icloud` — Klasse `person`, Tor `eigenePerson`, Dienstweg 403).
  - **Zwei Rollen:** Die Verbindung der **Haupt-Person** (`ICLOUD_PERSON`, sonst der Inhaber — nie fest „kevin“) speist weiter den
    Haushalts-Kalender `kalender-icloud` (geteilte Sicht wie bisher). **Übergang:** ohne Eintrag in der Oberfläche gilt die Umgebung als ihre
    Verbindung; ein Eintrag ersetzt sie; „Trennen“ schaltet auch die Umgebung ab (Grabstein mit Fingerabdruck der Umgebungswerte — eine NEUE
    Einrichtung per Skript gilt wieder). Sync lesbar über `lib/kalender/icloud-haupt.ts` (Ablage am `globalThis`, geladen beim Start
    (instrumentation.ts), vor jedem Kalender-Lesen der Routen, im Takt, nach Verbinden/Trennen); ohne Ablage gilt die Umgebung = Verhalten von
    vorher. `zugang()`/`verbunden()` bleiben synchron — neue Leser des Haushalts-Zugangs nur darüber, Verbindungen je Person nur über `personZugang`.
  - **Je Person** (alle anderen): Bestände `icloud-verbindung--<person>` (Apple-ID, Passwort, `ausgeblendet`; verschlüsselt, nie an den
    Browser/ins Log/ins Protokoll; Status nur `adresseMaskiert`) und Spiegel `kalender-icloud--<person>` (`PersonStand`, nur gezeigte Kalender).
    `ladeStand()` legt sie über den Stand (`mitUeberlagerung` = Google + `persoenlicheUeberlagerung`): `KalenderEintrag.quelle: 'icloud'` +
    `person` + `ich` + `neutral`, Name „<Kalender> · <Vorname>“; Objekte, deren UID im Haushalts-Stand steht (geteilte Kalender), zählen
    nur dort. Termine tragen `Termin.persoenlich` (+ `persoenlichName`) — gesetzt NUR in `persoenlichMarkieren` (icloud.ts, auch
    `aktuellerTermin`). **Sicht:** `eigentuemer` = `persoenlich` zuerst; `maskieren` behandelt `persoenlich` wie privat und verbirgt dazu
    Kalendername/-adresse („iCloud · <Vorname>“) — damit gilt „andere sehen nur Belegt“ in Kalender, Jahr, Heute, ZOE, Auswertung, Blöcken,
    `calendar-cache` (`privat`, `von`, `persoenlich`, neutraler Name) und im Systemlauf von `/api/apple-calendar`. GET `/api/kalender`: fremde
    Kalender je Person nur als EIN neutraler, nicht schreibbarer Eintrag; `einstellungenFuerPerson` gibt nur eigene Namen + neutrale heraus
    (auch `/api/state/kalender-einstellungen`). Zuordnung `KalenderEinstellungen.persoenlich` (Name → Person, nie gespeichert, wie `google`).
  - **Schreiben:** `ortVon(kal)` (icloud.ts) — Kalender je Person mit DEREN Zugang/Adressen, nachziehen über `personAbgleichen`. In den
    Kalender einer anderen Person: Termin-Route POST 403 (`persoenlichFremd`), PATCH/DELETE 403 (fremd-privat), `terminAnlegenServer` 403.
    Blöcke/Spiegel/Familie/ZOE schreiben weiter in den Haushalts-Kalender (Zuordnung `kalender.kevin/malin/beide`), nicht in Konten je Person.
  - **Verbinden:** Eingaben `appleIdSauber`/`passwortSauber` (16 Buchstaben — das normale Apple-Passwort geht gar nicht erst an Apple), dann
    `entdecke(zugang)` — abgelehnt (401) → nichts gespeichert, 400 `anmeldung` (nie 401 an den Browser); Drossel `icloud-verbinden:<person>`
    (3 Fehlversuche). Abgleich je Person `personAbgleichen` (gemeinsamer Kern `standHolen`/`fehlerStand` mit dem Haushalt), Takt
    `icloudPersonenImTakt` (5 Min., Pause nach Fehler). **401 = App-Passwort ungültig** (Apple macht es beim Wechsel des Apple-Passworts
    ungültig): `ANMELDUNG_ABGELEHNT`, EINE Glocke (`MELDUNG_ANMELDUNG`, `anmeldungGemeldet`), Einstellungen „Verbindung erneuern“.
    **Trennen** = `bestandEntfernen` (samt Tageskopien) von Zugang + Spiegel, Zwischenspeicher neu; Haupt-Person: Haushalts-Spiegel leer.
  - Server-Adresse `caldav.icloud.com` ist von Apple NICHT offiziell dokumentiert — bewährt seit 25.09., so im Code vermerkt.
  - Recht: Register `kalender-icloud--*` (ausgenommen, Löschung in Apple, Art. 17 zählt `inAppleZaehlen`) und `icloud-verbindung--*` (mit Angaben);
    `PERSON_BESTAENDE` (Spiegel exportierbar, Zugang `export: false`); VVT „Kalender (Apple iCloud)“ `vv-kalender-icloud` (nachgetragen, sobald
    `icloudInGebrauch`). Tests `tests/kalender-icloud-person.test.ts` (Fake je Konto: `IcloudFake({ nr, zugang })`).
  - **Verbinden dort, wo es hingehört (07.10., Kevin):** Im Kalender-Bereich **Business** steht „<Firma> verbinden“ (Google Workspace,
    Firma = `UG_NAME` ohne Rechtsform, `firmaOhneRechtsform`), im Bereich **Privat** die iCloud-Karte — nur für die eigene Person, „Alles“
    zeigt keine Karte; verbunden → seit 10.10. gar nichts über dem Raster (`ohneHinweis`, „Kalender wie Google“), nur die Karte zum Verbinden bzw. „Kalender bei Google freigeben“, solange es nötig ist. Welche Anzeige: `verbindenAnzeige` (lib/kalender/verbinden-anzeige.ts, rein);
    Oberfläche `components/os/kalender/VerbindenKarten.tsx` (`BereichVerbindungen`). Google-Anmeldung für Karte UND Einstellungen über
    EINEN Weg `components/os/kalender/google-verbinden.ts` (`googleKalenderVerbinden`, `GOOGLE_HINWEISE`). Tests `tests/kalender-verbinden-karten.test.ts`.
  - **Blöcke ins eigene Konto (07.10., Kevin):** Blöcke aus Planen/ZOE (`blockAnlegen`) und der Wochenplan-Übernahme tragen `eigenesIcloud: true` → `terminAnlegenServer` schreibt sie für eine Person mit EIGENER Verbindung (nicht Haupt-Person) in ihr eigenes Konto (`eigenesBlockZiel`: gewählter `blockKalender`, sonst erster gezeigter + schreibbarer Kalender), sonst wie bisher in den Haushalts-Kalender. Wahl in der iCloud-Karte („Blöcke aus Planen und ZOE landen in“), Route-Aktion `blockkalender`. Andere sehen die Blöcke nur „Belegt“ (Kevin 07.10.: „Belegt“ bleibt).
- **Termine mit Gästen (seit 30.09., K3 — ersetzt „nie mit Teilnehmern“):** Serien ändert MAKE OS weiter nicht („in Apple
  ändern“). Gäste gibt es nur nach Klick: **Organisator = wir** (ORGANIZER = Adresse des iCloud-Kontos): Einladen, Ändern,
  Gäste ändern und Löschen erst nach der Rückfrage „Einladung/Änderung/Absage an n Personen über iCloud senden?“ (mit den
  Adressen) — iCloud verschickt. **Wir sind Gast**: nur Zusagen · Vielleicht · Absagen (PARTSTAT), ebenfalls nach Klick;
  Titel/Zeit nie. Ohne `einladungBestaetigt: true` schreibt KEIN Weg ein ATTENDEE oder ändert/löscht einen Termin mit Gästen
  (409, `lib/kalender/icloud.ts` — gilt für jeden Schreiber); der Dienstweg (ZOE, Takt, Skripte) darf nie einladen (403).
- Sehen darf den Kalender nur der Haushalt des Inhabers (+ Dienstweg), kein anderes Konto. Termine aus der eigenen iCloud-Verbindung
  einer Person (06.10.) sehen die anderen nur als „Belegt“.
- **Google (seit 03.10.):** Business-/MAKE-Termine liegen im Google Kalender der Person (Abschnitt „Kalender — Google Workspace“ unten); iCloud bleibt für Privat, Familie, Gemeinsam und den Plan.
- Apple-Erinnerungen gibt iCloud nicht per CalDAV heraus — die kommen nur, wenn der Mac
  zuliefert (`zulieferer.mjs`); den Kalender vom Mac nimmt der Server nicht mehr an.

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
  Mandate); ZOE `business_index` (frei) und `monatsabschluss_erfassen` (Freigabe); der
  Head of Finance bekommt `business_index` im Datenpaket und Hinweise bei Rot/fehlendem
  Monatsabschluss (`lib/business/fuer-chef.ts`); Feinjustierung: eigene Schwellen je
  Kennzahl (alle Sichten oder eine Firma), Jahresziele je Firma, Verlauf 90 Tage.

## Die zwei Scores — Privat-Score und Business-Score (21.10., Branch `zwei-scores`, nur lokal)
Kevin 21.10.: „Am Ende müssen wir Privat wie auch im Business einen Score haben, der alles zusammenbringt, dann haben wir es sauber.“ **Den Wachstums-Score
(Privat + Business gemischt) gibt es nicht mehr** — nie wieder eine gemischte Zahl zeigen (auch nicht an ZOE).
- **Business-Score = der Business-Index (Gesamtsicht)**, keine neue Rechnung (lib/business). Säule `ff` heißt sichtbar „Prozesse“ (Kennung bleibt, nur mit
  Messung; Prozess-Kennzahlen kommen als weitere `FF_KENNZAHLEN` dazu — Kommentar in lib/fulfillment/prozesse/kennzahlen.ts).
- **Privat-Score je Person** rein in `lib/scores/privat-score.ts` (nur über `berechneModell`): Gesundheit (EIGENER Gesundheits-Index, nur mit Einwilligung (a)) ·
  Finanzen privat (Privat-Index) · Planung (eigene private Aufgaben, `lib/scores/planung.ts`) · Familie & Partnerschaft (Pflege-Rhythmus); Gewichte als Daten
  `PRIVAT_SCORE_GEWICHTE` (35 · 15 · 10 · 10 → 50 · 21 · 14 · 14 %). Säulen mit Index tragen GENAU dessen Zahl (eine Kennzahl `direkt`); Säulen, die es für die
  Person nicht geben kann (keine Einwilligung, kein Haushalt, Ausnahmezeit), tragen `nurMitMessung`. Bestand `privat-score--<person>` (immer mit Suffix, Art. 9).
- **EINE Filterstelle** `lib/scores/sicht.ts` (`scoreRechte`, `scoresFuer`, `scoresAusliefern`): Privat-Score NUR die Person selbst (kein Parameter für andere,
  auch „Teilen“ öffnet ihn nicht), nie für `finanzRecht: 'business'`; Business-Score wer den Business-Index sehen darf. Route `GET/POST /api/scores` (Klasse
  `person`, `eigenePerson`, Dienstweg 403, `?space=` schränkt ein, `leseZugriff` Gesundheit). Server-Lesen nur `lib/scores/server.ts`.
- **ZOE/Agenten** lesen die Scores nur über `Brain.scores` (gatherBrain → `scoreFuerKi`: ohne Einwilligung (b) ohne Gesundheits-Säule und ohne Gesamtzahl) und
  `scoresSatz` (lib/scores/text.ts); `brainNurBereich` lässt den Score des anderen Bereichs weg. `/api/performance` = nur noch Score-Agent + Tagespunkt (POST),
  kein GET. `lib/performance.ts` trägt nur noch `personDatei`; die Verläufe `performance`/`performance--*` bleiben liegen.
- **Oberfläche:** oben auf Heute `BereichScores` (components/os/scores, vor der Fläche, folgt dem Kopf-Schalter; `beide` = nebeneinander), antippen → `/os/score`
  (`WEG.score(sicht)`: Privat = IndexAnsicht, Business = `BusinessCockpit teil="index"`, Fläche `score-business`). Finanzen › Business › Cockpit =
  `BusinessCockpit teil="finanzen"` (Fläche `business` wie bisher): nur die Finanzielle Gesundheit; Privat zeigt den Privat-Index. Fokus › Wirkung = der Score des
  Bereichs. Das Widget `score` gibt es nicht mehr (gespeicherte Plätze zeigen nichts). Wächter: `tests/zwei-scores.test.ts`, `tests/zwei-scores-route.test.ts`.

- **Finanzen in zwei Ebenen (08.10., Aufräumen Etappe 2; bis dahin „Alles unter Zahlen“)** (`components/os/FinanzenView.tsx`, Aufbau NUR in
  `lib/finanzen/navigation.ts`): Bereich aus `?space=` → Reiter → Kopf-Schalter (Privat · Business; ohne Haushalt Business). Privat: Überblick
  (inkl. Gesamt `#gesamt`) · Konten & Buchungen (Ebene 2) · Planung (Blätter als EINE Pillenreihe, `blaetterFuer`; Altbestand unter
  Selbstständigkeit) · Steuern. Business: Überblick (Cockpit · Controlling & Ziele) · Rechnungen & Zahlungen · Liquidität · Buchungen · Planung ·
  Steuern. Head of Finance = Knopf. Keine Nebenseiten unter app/os/finanzen — neue Finanz-Ansicht = Reiter/Ebene 2 dort, nie eine dritte Ebene,
  nie eine eigene Seite; alte Adressen nur in `next.config.mjs` (Wächter `tests/aufraeumen-etappe2.test.ts`). Links nur über `WEG`.
  Seit 22.10. abends ist Ebene 1 das Menü des Werkzeugs Finanzen in der linken Leiste (`FINANZ_MENUE`; Cockpit und Controlling & Ziele zwei Punkte der
  Gruppe Überblick) — die Seite trägt keine Reiterleiste mehr (Abschnitt „Werkzeug-Muster“); neue Ansicht = Eintrag in `FINANZ_MENUE` bzw. Ebene 2.
- **Blätter der Planung zusammengelegt (08.10. abends, Fragebogen Teil 3 Frage 10, Branch `finanzplan-blaetter`):** Privat 9 Blätter (Lage · Wochen-Check ·
  Planen · Monat · Privat · Selbstständigkeit · Gesellschaften · Gesamt · Fällig & Schulden), Business 6 (ohne Wochen-Check, Privat, Selbstständigkeit);
  „Treiber, Annahmen & Steuern“ samt Protokoll hinter dem Zahnrad (`ZAHNRAD`). Aufbau NUR in `lib/finanzen/plan/hilfen.ts` (`BLAETTER`, `ABSCHNITTE`,
  `blaetterFuer`, `abschnitteFuer`, `blattAus`); zusammengestellt in `components/os/finanzplan/Blaetter.tsx` (`BlattSeite`: Kopf + Abschnitte mit
  `Klappbar` aus `components/os/ui` — zugeklappt NICHT gerendert, Anker `#<abschnitt>`, Offen-Zustand im Browser gemerkt). Die Kennungen der früheren Blätter
  SIND die Kennungen der Blätter/Abschnitte — `geh('buchungen')`, Entscheidungen, Lücken und alte Adressen `?u=…` laufen über `blattAus` (Finanzplan.tsx
  schreibt alte Adressen per `router.replace` um, Parameter bleiben). Nur-Privat-Abschnitte (Budget, Entwicklung, Geldfluss) rendert die Business-Sicht gar
  nicht. Neue Ansicht der Planung = Abschnitt in `ABSCHNITTE` + Inhalt in `ABSCHNITT_INHALT`, nie eine neue Pille oder dritte Ebene; `steuern=<ort>` öffnet
  die Steuerkarte genau einer Gesellschaft. Wächter `tests/finanzplan-blaetter.test.ts` (≤ 9/6, alles erreichbar, jede Handwert-Kennung mit Eingabestelle,
  je Blatt-Tabelle jede Kennung einmal) und `tests/aufraeumen-etappe2.test.ts` (jede alte `?u=` in beiden Sichten).
- **Gemeinsamer Kern** `lib/kennzahlen/kern.ts` (Punkte, Ampel, Gewichte, Details) — Business-Index
  und Privat-Index rechnen damit. Neue Indizes: Register + Messungen, nie eigene Punkte-Logik.
- **Jede Kennzahl liefert `details`** (2–3 Punkte mit `href`) — alle Links über `lib/wege.ts` (WEG),
  nie Pfade von Hand. Zielseiten lesen den Link: Rechnung `?r=`, Zahlung `?z=`, Planposten `?p=`,
  Woche `?tag=`, Buchungen `?monat=&kat=&q=`, Anker `#abschluss` usw. (`components/os/ziel.ts`).
  Beendete Mandate und geschlossene Deals öffnen sich über den Link auch hinter Filtern.
  `tests/business-modell.test.ts` prüft, dass kein Link ins Leere zeigt.
- **Privat-Index** `lib/privat/` + `/api/privat`: nur der eigene Haushalt (`haushaltVon`), nur
  `einheit: privat`; Rücklage/Schwellen/Verlauf in `privat-index--<haushalt>`. Private Hälfte der
  Finanzen im Wachstums-Score = Privat-Index (veraltet > 45 Tage = Lücke).
- **Steuern** `lib/steuern/` + `/api/steuern`: nur Haushalt des Inhabers. Hinweis, keine
  Steuerberatung — Termine gerechnet (§ 108 AO), Beträge mit offengelegten Annahmen. Aufgaben vor
  Fristen heißen `steuer-<frist>` (private tragen „haushalt“), ohne Betrag im Titel.
- Lokaler Dev-Server: kommen Änderungen an bestehenden Dateien nicht an (alter Stand im Bundle),
  die Vorschau „make-os-entwicklung“ einmal neu starten. Produktionsbau prüfen: `MAKE_OS_DIST=.next-pruefbau
  npx next build`, dann Vorschau „make-os-pruefbau“ (Port 3011, mit CSP) — danach `.next-pruefbau` löschen.
- Next 15.5 (seit 26.09.): `params`/`searchParams`/`cookies()` sind Promises (`await`).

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

## Gesundheits-Index & Traktions-Index (seit 26.09.2026, online)
- **Ein Kern für alle Indizes:** `lib/kennzahlen/kern.ts` (`berechneModell`, `geometrisch` für den
  Traktions-Score) + `lib/kennzahlen/speicher.ts` (Verlauf 400 Tage, Schwellen, `fortschreiben`,
  `speichereSchwelle`, Speichername `^[a-z0-9][a-z0-9-]*$`) + `components/os/kennzahlen/IndexAnsicht.tsx`
  (Ring, Säulen, Kacheln, Fenster, Verlauf). Neue Indizes: Register + Messungen + `IndexAnsicht` — nie eigene
  Punkte-Logik, nie eigene Kachel.
- **Gesundheits-Index** `lib/gesundheit/index.ts` + `speicher.ts`, API `/api/gesundheit/index` (nur wer sehen
  darf: `darfGesundheitSehen`), Speicher `gesundheit-index--<person>`; Gesundheits-Säule des Wachstums-Scores =
  dieser Index (`lib/performance.ts`); ZOE `gesundheits_index` (frei, nur eigene Person oder geteilt).
  Tagebücher (Haut, Streak) zählen nur, wenn geführt (`kennzahlenFuer`).
- **Traktions-Index** `lib/crm/traktion-index.ts` (Kennzahlen der Welten → Kern, Sales 50 · Marketing 40 ·
  Event 10 geometrisch, Grundlage Gewicht 0), Speicher `traktion-index`, API `/api/crm/traktion`
  (GET `index`/`indexVerlauf`, POST `{schwelle}`); `alsTraktion()` liefert die alte Form für Scoreboard und
  Business-Index — eine Zahl überall.
- **Keine toten Stellen:** Wo eine Aufgabe entsteht, steht ihr Link (`WEG.aufgabe`); Kontostände werden nur
  unter Liquidität gepflegt; Controlling-Ist kommt aus `business-abschluesse`; bezahlte Rechnung → Buchung
  `bu-re-<id>` (`rechnungId`), Rechnung trägt `mandatId`. Umleitungen in `next.config.mjs` nur für Adressen,
  die es nicht mehr gibt — nie für Seiten, auf die noch verlinkt wird (Journal, Ritual).

## Sport: Hyrox, Running, Gym, Erholung (27.09., nur lokal)
- `/os/sport` unter Privat › Gesundheit (Kachel „Sport“ auf der Gesundheitsseite, Schnellsuche, `WEG.sport(reiter)`), Reiter `?s=` plan · hyrox · lauf · gym · erholung.
  **Persönlich je Person:** Speicher `speicherFuer('sport', person)`; Route `/api/sport` liest die Person nur aus der Sitzung (`personStreng`, sonst 401), kein `?fuer=`.
- Modell `lib/sport/modell.ts` (rein): `SportStand` (einstieg, ziele, ausgang, woche, planStart, hyrox, laeufe, gym, erholung), `saeubere` (nichts Erfundenes, keine Null),
  Schritte `Op` über `wendeAn` — die Route wendet `PUT { ops }` in EINER `updateJson`-Sperre an; ein ungültiger Schritt lässt den ganzen Stapel liegen (400).
- Rechnung: `pace.ts` (Pace, Zeiten parsen/formatieren, Wochenkilometer, Bestzeiten 5/10/21,1 mit Hochrechnung ≤ 8 %, Riegel), `hyrox.ts` (Stationen mit Anteilen,
  Splits aus Zielzeit, Schwächen, Prognose), `gym.ts` (Bibliothek, Vorlagen, Epley-e1RM, Verlauf, Rekorde), `plan.ts` (Wochenvorschlag je Disziplin, Plan/Ist, Deload alle 4 Wochen),
  `ampel.ts` (Erholungspunkte = Mittel der gemessenen Merkmale, HRV/Puls gegen den 7-Tage-Bezug, Recovery aus Vitalwerten zählt mit). Tests `tests/sport-*.test.ts`.
- Erholung belegt Schlaf/Puls/HRV aus `vitals--<person>` vor (Whoop-Export, Morgen-Check) — nur anzeigen, gespeichert wird erst auf „Speichern“ (`quelle: whoop`).
- Wording: Vorschläge, keine Trainingsberatung (Hinweis auf jeder Karte, die plant). Läufe tragen `quelle` (`hand` | `apple-health` | `strava` | `whoop`) + `externeId`, damit ein Import später andockt.

## WHOOP je Person (08.10., Branch `whoop`, nur lokal; Fakten `research/whoop/FAKTEN_WHOOP.md`, Schritte für Kevin: UPDATES.md 08.10.)
Kevin 08.10.: „Whoop-Schnittstelle, damit wir immer die aktuellen Daten haben.“ Jede Person verbindet IHR WHOOP-Konto selbst (API **v2** — v1 ist
abgekündigt, v1-Webhooks entfernt). Der alte gemeinsame Weg (`lib/oauth.ts` whoop, `/api/whoop/sync`, nur Inhaber, v1) ist abgelöst (`ENTFERNTE_ROUTEN`).
- **Verbindung** `lib/whoop/verbindung.ts` (Vorbild Google): Code + `state` (genau 8 Zeichen laut Doku, `crypto.randomInt`, einmalig, 15 Min., gehört
  der Person der Sitzung, höchstens 3 offen je Person; kein PKCE — nicht dokumentiert), Bestand `whoop-verbindung--<person>` (immer mit Suffix, auch
  Erstkonto; WHOOP-Kennung `userId`, Adresse, Token verschlüsselt — nie an Browser/Log/Protokoll, Status nur `adresseMaskiert`), `whoop-oauth-zustand`.
  Eine `user_id` gehört höchstens EINER Person (sonst 409 `belegt` + Widerruf). **Refresh-Token rotiert** (belegt): `whoopZugriffstoken` läuft je Person
  streng hintereinander (EIN Versprechen in `laufend`, gesetzt vor dem ersten await) — nie zwei Erneuerungen gleichzeitig. Abgelehnt (400/401) →
  „getrennt“ + EINE Glocke (Art `verbindung`, `getrenntGemeldet`). Trennen = `DELETE /v2/user/access` + `bestandEntfernen` (Verbindung + Spiegel,
  Tageskopien) + Grabstein `{ v: 0 }`. **Übergang:** ein alter `oauth-tokens.whoop` wird beim ersten Lesen NUR in den Bestand des Inhabers übernommen
  (`herkunft: 'alt'`, dann aus `oauth-tokens` gelöscht) — nie für eine andere Person; fehlt ihm `read:workout`, zeigt die Karte „neu verbinden“.
- **Konfiguration** `lib/whoop/konfig.ts`: `WHOOP_CLIENT_ID`, `WHOOP_CLIENT_SECRET` (signiert auch die Webhooks), Rückruf `WHOOP_RUECKRUF_URL` sonst
  `MAKE_OS_ADRESSE` + `/api/whoop/rueckruf` (ohne beides: aus — nie ein fester localhost); gesetzt nur über `deploy/whoop-verbinden.sh`. Scopes minimal
  (`offline read:recovery read:cycles read:workout read:sleep read:profile`, kein `read:body_measurement`). Zugangsdaten nur an `api.prod.whoop.com`.
- **Abgleich** `lib/whoop/api.ts` (401 → einmal erneuern, 429 → Pause nach `X-RateLimit-Reset`, 5xx/Netz → Backoff 5·3^(n−1) min, ≤ 3 h; Sammlungen
  seitenweise `limit=25` + `next_token`) und `lib/whoop/abgleich.ts`: **ohne Einwilligung (a) keine Anfrage, kein Schreiben** (`gesundheitVerarbeitungErlaubt`).
  Voll (90 Tage, Spiegel neu) beim ersten Mal und wöchentlich, sonst ab letztem Erfolg − 3 Tage; ein Lauf je Person. Spiegel `whoop-stand--<person>`
  (Recovery/Schlaf/Zyklen/Workouts schlank, Zustand, `trace_id`s; Einträge > 400 Tage fallen heraus).
- **Abbildung — EINE Stelle** `lib/whoop/abbilden.ts` (rein): Schlaf/Recovery am Tag des Aufwachens (Ortszeit `timezone_offset`), Hauptschlaf ohne
  Nickerchen, nur `SCORED`. Vitalwerte (`vitals--<person>` über `speicherFuer`): **Handwert gewinnt** — `DayVitals.quellen[feld]` (`whoop` | `hand`);
  WHOOP schreibt nur leere oder eigene (`whoop`) Felder; ohne Markierung gilt ein Wert als Handwert (Altbestand, Export); der Morgen-Check
  (`PUT /api/state/vitals`) markiert `hand`. Gelöschtes entfernt nur WHOOP-Felder ab Spiegel-Anfang. Sport (`speicherFuer('sport', …)`): Lauf mit Distanz
  → `Lauf`, sonst `SportStand.training[]` (`TrainingEinheit`, optional — fehlt, solange leer, Säuberer kennt es), immer `quelle: 'whoop'` +
  `externeId: 'whoop:<uuid>'`, idempotent; Gefühl/Notiz der Person bleiben; ein Hand-Lauf am selben Tag ±10 % gilt als derselbe. Erholung (Sport) belegt
  wie bisher aus den Vitalwerten vor. Neue WHOOP-Größe: Feld im Spiegel + `tageswerte` + Test — nie in einer Route abbilden.
- **Immer aktuell:** Webhook `POST /api/whoop/webhook` (Register-Klasse `offen`, `OFFEN_ERLAUBT`, Middleware `WHOOP_WEBHOOK` nur POST): Signatur
  `X-WHOOP-Signature` = base64(HMAC-SHA256(Zeitstempel + ROHKÖRPER, Client Secret)) zeitkonstant → sonst 401 (gedrosselt); ≤ 64 KB; nur bekannte
  `user_id` → Person (unbekannt: 200, nichts); idempotent über `trace_id`; schnell 200 leer, Arbeit per `after` (`*.deleted` → `whoopEntfernen`, sonst
  Abgleich). Takt `whoopJobsImTakt` (in `/api/zoe/takt`): stündlich, mit Webhook in den letzten 48 h alle 6 h (Strain hat keinen Webhook). Morgenlauf
  (Gesundheits-Takt) holt je Person frisch (`whoopFrischFuer`, ≤ 30 s) — der Sonderfall „nur kevin“ ist weg.
- **Routen** `/api/whoop/{status,verbinden,rueckruf,trennen,abgleich}` — Klasse `person`, Tor `eigenePerson(req, …, NUR_SELBST_WHOOP)` (Dienstweg 403,
  keine Personen-Parameter); Status liefert eigene letzte Werte mit `leseZugriff(…, 'gesundheit')`. Cross-Site-Ausnahme NUR `/api/whoop/rueckruf`
  (`WHOOP_RUECKRUF`). Verbinden/Abgleich ohne Einwilligung → 403 `einwilligung: 'gesundheit'`.
- **Recht:** Register `whoop-verbindung--*`, `whoop-stand--*` (Art. 9, mit Angaben), `whoop-oauth-zustand` (kein); `PERSON_BESTAENDE` (Spiegel exportierbar,
  Zugang `export: false`), Konto löschen widerruft bei WHOOP (`bericht.whoop`); VVT `vv-whoop` (nachgetragen, sobald `whoopKonfiguriert`), in
  `KONTO_VERARBEITUNGEN`; Empfänger `whoop` Garantie **`pruefen`** (neue Garantie-Stufe „zu prüfen (nicht belegt)“ — DPF nicht behauptet). Andere Konten
  sehen WHOOP-Werte nur über die vorhandenen Wege mit `teilt.gesundheit`; KI nur über die vorhandenen Art.-9-Wege. HOI `whoopBefunde` (nur Zähler).
- **Oberfläche** `components/os/gesundheit/WhoopKarte.tsx` (Kachel „whoop“ unter Gesundheit nur in der EIGENEN Ansicht, Einstellungen › Verbindungen mit dem
  Export darunter). Tests `tests/whoop-*.test.ts`, Fake `tests/fixtures/whoop-fake.ts` (Rotation, Seiten, 429, Widerruf, mehrere Konten).

## Körper-Profil je Person — keine persönlichen Gesundheitsinhalte im Code (08.10. abends, Branch `privat-raus-koerper`; UPDATES.md)
Kevin (Fragebogen Teil 3): „Alles als eigene Daten je Person/Instanz … Körper-Reiter sieht nur die Person selbst … ZOE nutzt
Gesundheitsinhalte nur mit Einwilligung ‚an die KI‘“.
- **Körper-Profil** (Leitsatz, was Aufmerksamkeit braucht, Hebel mit Kennzahl-Kennung, Stufenplan, Zusammenhänge, Hinweis, Anzeige-Einstellungen
  Symptom-Regler/Zähler „Sauber geblieben“/Sätze unter Routinen) = Bestand `speicherFuer('gesundheit-koerper', person)`; rein `lib/gesundheit/koerper.ts`,
  Server `koerper-server.ts`, Route `/api/gesundheit/koerper` NUR die Person selbst (kein `?fuer`, Dienstweg 403, auch bei „Teilen“ nie andere;
  Schreiben: `gesundheitSchreibSperre` zuerst, Stand/409, Grenzen 413). Oberfläche `components/os/gesundheit/Koerper.tsx`; in einer fremden Ansicht
  gibt es den Reiter nicht. Wächter `tests/koerper-sicht.test.ts`.
- **Nie wieder persönliche Inhalte (Beschwerden, Ziele, Werte, Sätze einer Person) als Konstanten in Code, Prompts oder Ansichten** — Personen-
  bezogenes Verhalten über Einstellungen der Person (wie Symptom-Regler/Zähler), nie `=== '<person>'`. Das gilt auch für Kommentare, Texte
  der Oberfläche, Telegram-Texte und Schilde (Reha-Schild nur, wer selbst Reha plant: `rehaFehltHeute`). Symptom-Regler und Zähler
  „Sauber geblieben“ fragen Oberfläche UND Gesundheits-Takt (Telegram, `lib/gesundheit/lauf.ts`) nur nach der eigenen Einstellung; der
  Verlauf (nur lesen) zeigt vorhandene Einträge in jeder Ansicht. Formulare senden nur über `onSubmit` — nie ein `onClick` am Submit-
  Knopf (Wächter `tests/privat-neutral.test.ts`).
- **Vitalwerte:** `resolveVitals(tag, person)` und `gatherBrain(tag, person)` — Person Pflicht, keine festen Rückfallwerte; Prompts zeigen
  Vitalwerte nur über `vitalsKurz` (fehlend = „—“, nie eine erfundene Zahl).
- **KI:** das Körper-Profil geht nur über `eigenerGesundheitsKontext` (Einwilligung (b) der Person selbst, nie die andere Person).
- **Gesundheits-Module je Person (09.10., Branch `gesundheit-module`; UPDATES.md):** Symptom-Tagebuch (`haut`) und Zähler „Sauber geblieben“
  (`serie`, Bestand `streak`) sind Module, die NUR die Person selbst schaltet (Körper-Profil `module`, Schritt `modul`, Gesundheit › Körper › Module;
  ausschalten auch ohne Einwilligung (a)). EINE Regel `moduleWirksam` (lib/gesundheit/module.ts): ausdrücklich gewinnt, sonst Altbestand an (frühere
  Anzeige-Einstellung oder Einträge), sonst aus; „zählt“ nur über `modulZaehlt` (an + 60 Tage geführt). Server lesen den Stand über
  `moduleFuer`/`moduleUndKoerper`, Schreibwege rufen `modulSchreibSperre` NACH der Einwilligungs-Sperre (409); ein ausgeschaltetes Modul liefert für
  andere Konten serverseitig nichts (stand, haut, streak). Neues Modul = `GESUNDHEIT_MODULE` + `MODUL_INFO` + Prüfung in `kennzahlenFuer`. Termin-/Block-
  Muster nur `lib/gesundheit/muster.ts` (allgemeine Begriffe; Wächter-Wortliste in tests/privat-neutral.test.ts). Offen: ZOE-Werkzeuge (lib/zoe) prüfen
  das Modul noch nicht.
- **Übernahme des Altbestands** `lib/altbestand/uebernahme.ts`: hält den bisherigen Inhalt nur bis zur einmaligen Übernahme (nur mit
  `MAKE_OS_ALTBESTAND_PERSON` = Konto mit Rolle Inhaber, nur ohne eigenen INHALT im Ziel — vorher gesetzte Anzeige-Einstellungen werden
  zusammengeführt, ihre gewinnen —, Marke, Gesundheit nur mit (a); Demo-Riegel lehnt die Variable ab) — wird mit dem übernächsten
  Upload gelöscht. Weitere Altbestände (z. B. Nordstern) hängen sich als `AltbestandTeil` an `altbestandTeile()` an; außer dem Start-Haken
  (`lib/store/betrieb.ts`) importiert niemand das Modul (Wächter `tests/altbestand-uebernahme.test.ts`).

## Erholung je Person — Reiter unter Gesundheit, überall einstellbar (10.10., Branch `erholung`, nur lokal; UPDATES.md)
Kevin 10.10.: „Einen Erholungsbereich — manche müssen extrem viel erholen bzw. Reha machen, die zweite Person nach dem Sport … der muss auch überall
mit einstellbar sein.“
- **Bestand** `erholung--<person>` (IMMER mit Suffix, `erholungName`; Art. 9, Register GESUNDHEIT, `JE_PERSON`, `PERSON_BESTAENDE` nurMitSuffix):
  Programme (Übungen, je Woche, feste Tage oder flexibel, Stufe, Status), Einheiten (Protokoll; je Programm und Tag einmal), Behandlungsserien
  (Termine mit Kalender-Verweis NUR als Kennung, nie Titel; eigene Unterlagen NUR als `gu-…`), Erholungs-Ziele (Woche/Monat), Fokus-Satz,
  Einstellungen (Pausen, Vorschlag an/aus). Rein `lib/gesundheit/erholung.ts` (Form, Säuberung, Grenzen 413, Schritte), Rechnungen NUR in
  `lib/gesundheit/erholung-lage.ts` (heute fällig, Woche, Tag aus allen Quellen, Streak, Ziele, Behandlungen, Vorschlag, Zusammenhang, Pausen),
  Server `erholung-server.ts` (Stand/409, Sicht mit Quellen in `sicher()`), Route `/api/gesundheit/erholung` (Klasse `person`): schreiben nur die
  Person selbst (Dienstweg 403, Einwilligung (a) zuerst, nur Entfernen ohne), lesen andere NUR bei geteilter Gesundheit UND beiden vollen Mitgliedern
  des Haushalts — gefiltert VOR dem Rechnen (`erholungFuerBetrachter`: ohne Unterlagen, Kalender-Verweise, Pausen) + Lese-Protokoll.
- **EINE Vorschlags-Regel** `erholungVorschlag` (Recovery rot → Erholungstag · HRV-/Ruhepuls-Trend → Entlastungswoche · Schlafschuld ≥ 2 h → Schlaf ·
  gelb/gestern über Strain-Rahmen → leicht · grün → normal; ohne Werte null) aus den vorhandenen Regeln (belastung, entlastung, schlaf) — nur Vorschlag.
  Zusammenhang „Erholung ↔ Beschwerde am Folgetag“ nur eigene Einträge, ab `ZUSAMMENHANG_MIN` je Gruppe, nie als Ursache formuliert.
- **Überall:** Block-Unterart `erholung` (Altbestand `reha` zählt gleich — NUR über `istErholungsArt`/`istErholungsBlock` in lib/kalender/arten.ts fragen,
  nie `=== 'reha'`); `maskieren` verdeckt Erholungs-Blöcke einer anderen Person IMMER („Belegt“, ohne `blockArt`); neue Erholungs-Blöcke `sichtbarkeit:
  privat`. Routine-Kategorie `erholung` (Gesundheit über `istGesundheitsKategorie`). `Task.erholung` nur Space Privat (Säuberung verwirft sonst).
  Kapazität: Erholungs-Blöcke im Arbeitsfenster über `Belegt.erholung` NUR als Termin-Stunden (kein eigener Wert, keine Art, kein Umschalten). Zeit:
  `ERHOLUNG_ZEIT_SCHLUESSEL` = `privat:erholung` (lib/zeitmessung/erholung.ts, `erholungStarten`, `fokusFuerTermin({ erholung })`). Heute-Widget
  `erholung` (nur eigene, Standard nur Privat), Karte `ErholungZielePlanung` in Kalender › Planen (Woche) und Planung › Monat (nur lesen). ZOE nur über
  `gatherBrain` mit Einwilligung (b) (`Brain.erholung`, `<daten quelle="erholung">`).
- Erholungs-Ziele und Fokus-Satz liegen bewusst im Art.-9-Bestand, nicht in `ziele-eigen`/`fokus-eigen`. Wächter `tests/erholung-{modell,route,ueberall}.test.ts`,
  Messlatte-Marke `erholung--kevin`.

## Fokus-Steuerung — Fokus + Kompass zusammen, oben rechts, Privat und Business getrennt (10.10., Branch `fokus-steuerung`, nur lokal; UPDATES.md)
Entscheidung 10.10.: „Fokus und Kompass zusammenlegen und bei Planung rausnehmen — Planung soll nur Planung sein … den Fokus-Bereich oben rechts aufbauen
… Zeit — Privat wie Business einzeln.“ **Business zeigt nie Privat-Themen, Privat nie Business-Themen** — gefiltert auf dem Server.
- **Planung** (`PlanerLeiste`) = Tag · Woche · Monat · Quartal · Jahr & Ziele · Routinen · Kapazität — nie wieder Fokus/Kompass/Wachstum dort.
- **Fokus-Seite** `/os/fokus` (`components/os/FokusView.tsx` + `components/os/fokus/*`): Einstieg NUR der Fokus-Knopf im Kopf (läuft ein Fokus: Uhr, Klick
  beendet über `components/os/zeit/fokus-beenden.ts` — dieselbe Stelle für Kopf und Seite). Folgt dem Kopf-Schalter (`KOPF_SEITEN` in lib/make-one/spaces.ts:
  der Schalter bleibt stehen, ein `?space=` wird umgeschrieben); Konto „nur Business“ immer Business. Abschnitte als `Klappbar` mit Anker (`WEG.fokus(abschnitt)`,
  `FokusAbschnitt`): Fokus (FokusTafel mit festem Bereich + Lichtfäden `space:<bereich>`) · Prioritäten · Zeit · Wirkung · nur Privat: Tagesform, „Wie wir
  arbeiten“ (Rest des Kompass, `components/os/fokus/WieWirArbeiten.tsx`). Alte Adressen `/os/wachstum|performance|saeule/*` → `#wirkung`, `/os/kompass`,
  `/os/planung/fokus` → `#prioritaeten` (next.config.mjs); `WEG.wachstum()` = `#wirkung`.
- **Prioritäten & Zeit — EINE Regel** `lib/fokus/steuerung.ts` (rein) + EINE Schreib-/Lesestelle `lib/fokus/steuerung-server.ts`, Route `/api/fokus/steuerung`
  (GET `?bereich=`, PUT `themen|vorgabe` mit Stand/409 nur volle Mitglieder, PUT `soll` jede Person für sich). Bestände getrennt: `fokus-steuerung-privat--<haushalt>`,
  `fokus-steuerung-business--<haushalt>` (Themen: Rang = Reihenfolge, Gewicht, Zeit-Quellen, optional Einheit des Bereichs), `fokus-soll-privat--<person>`,
  `fokus-soll-business--<person>` (h/Woche). Vorgabe nur allgemeine Themen (`vorgabeThemen`), Altbestand (`fokus-regler`, `ordnung`) nur gelesen und verteilt
  (`themenAusAltbestand`, nur im Haushalt des Inhabers). Themen schreiben spiegelt die Gewichte in den Fokus-Regler (`reglerAusThemen`, nur Säulen des Bereichs) —
  die Lage im Kompass tut das nicht mehr. Ist = eigene Zeitmessung 7 Tage NUR Schlüssel `<bereich>:<quelle>` + Fokus-Blöcke der Einheiten (`istJeThema`), Privat
  dazu Erholungs-/Reha-Blöcke der Woche; Ampel `passung` (hohe Priorität = Rang 1–2 oder Gewicht ≥ 65, wenig Zeit = kritisch). Neue Zeit-Quelle = Punkt der Leiste
  bzw. Eintrag in `zeitQuellenFuer`; neue Prüfung/Ampel-Regel nur dort.
- **Sicht-Parameter** (serverseitig): `/api/performance?sicht=` (`lib/fokus/wirkung.ts` `wirkungFuerSicht`/`verlaufFuerSicht` — Planung/Agenten in keiner Sicht),
  `/api/state/zeit?sicht=` (`bildFuerSicht`), `/api/state/zeit/einheiten|mandate?sicht=` (`sichtPruefer`, `zeilenFuerSicht`); Konto „nur Business“: Privat 403,
  ohne Parameter Business. Neue Leser der Fokus-Seite: immer mit Sicht. Wächter `tests/fokus-steuerung.test.ts`.

## Nachträge 09./10.10. — Training, Schlaf, Ziele, Fokus, Google (Branches lokal; Details je Abschnitt in UPDATES.md)
- **Training sichtbar (09.10., `training-sichtbar`):** EINE Stelle `lib/sport/training.ts` `alleEinheiten` (Läufe, Gym, Hyrox, Trainings aller Quellen; Sportart → Sparte nur über `SPORT_ZUORDNUNG`, eigene
  Zuordnung `SportStand.sportArten`, „zählt als“ je Einheit). Nichts doppelt (Import am selben Tag in derselben Sparte wie ein Handeintrag = eine Einheit, Hand führt). Plan/Ist, Sport-Kachel und „Für dich“
  zählen alle Einheiten; Sport hat den Reiter „Training“, der Einstieg nur noch unter „Ziele & Plan“. Wettkampf-Prognose als Spanne `lib/sport/wettkampf.ts` — Vorschläge, keine Trainingsberatung.
- **Schlaf-Hilfe, Tages-Check, Ernährung nach WHOOP (09.10., `schlaf-ernaehrung`):** Einstellungen JE PERSON `gesundheit-alltag[--<person>]` (`lib/gesundheit/alltag*.ts`, Route NUR die Person selbst, Dienstweg
  403, Rechnen nur mit Einwilligung (a), Ausschalten geht immer); Aufstehzeit wandert schrittweise zum Ziel (`lib/gesundheit/schlaf.ts`), Abend-Erinnerung im Takt (neutral), nichts Persönliches im Code.
  **Stress nur als Anspannung 1–5 (10.10.):** die Ja/Nein-Frage ist aus dem Katalog (`CHECK_ABGELOEST`), Stress in der Auswertung kommt aus der Anspannung des Morgen-Checks (`gestresstAusAnspannung`, ≥ 4);
  alte `check.stress`-Antworten bleiben liegen, werden nicht gezeigt.
- **Gesundheits-Cockpit (09.10., `gesundheit-cockpit`):** alle WHOOP-Werte der API v2 in `vitals--<person>` (`MESS_FELDER`/`ZUSATZ_FELDER` in lib/vitals.ts: Strain, kcal, Schritte, SpO2, Schlafphasen …), Strain-Ring;
  Handwert gewinnt weiter; die große Neugestaltung wartet (`research/gesundheit/COCKPIT_VORSCHLAG.md`).
- **Ziele und Fokus gemeinsam und je Person (09.10., `ziele-und-wischen`):** Privat hat auf jedem Horizont drei Spalten **Unsere Ziele · Meine Ziele · <Name der anderen Person> (nur Geteiltes)**
  (`components/os/planung/ZieleUebersicht.tsx`; je Ziel teilen über das optionale Feld `Ziel.geteilt`, Speicherort bleibt `ziele-eigen--<person>`). **Fokus** liegt in getrennten Beständen
  (`lib/planung/fokus.ts`): Unser Fokus `fokus-privat--<haushalt>` / `fokus-business--<haushalt>` (je Gesellschaft), Mein Fokus `fokus-eigen--<person>` / `fokus-eigen-business--<person>`, je Satz teilbar;
  Altbestand (`ziele`, `ziele-eigen`) wird nur gelesen, nichts mehr dorthin geschrieben. Die Tafel „Unser Fokus · Mein Fokus“ steht seit 10.10. in der Fokus-Seite (Abschnitt „Fokus-Steuerung“).
- **Google: Kalender-Freigabe ergänzen ohne Trennen (09.10., `google-freigabe`):** `googleKalenderBereit` (verbunden UND `bereit` enthält „kalender“) statt nur „verbunden“; fehlt nur die Kalender-Freigabe, zeigt
  die Business-Karte „Kalender bei Google freigeben“ (Gmail bleibt verbunden), Einstellungen „Kalender-Freigabe ergänzen“ (`POST /api/google/verbinden { funktionen: ['kalender'] }`).

## Ziele & Planung — Ziele, Meilensteine, Kaskade, Routinen (27.09. abends, nur lokal)
- Ein Bauteil für alle Ebenen Tag · Woche · Monat · Quartal · Jahr: `components/os/planung/ZieleMeilensteine.tsx` (Ziele links,
  Meilensteine rechts, „+ neu“ oben, offen nach Rang, Erledigtes unten scrollend) + `usePlanung.ts` (laden/schreiben) +
  `PfeilRang.tsx` (▲▼, Alt+↑/↓). Horizont-Seiten (`HorizontView`), Wochenplaner und Tagesplanung hängen es nur ein.
- Typen EINMAL in `lib/planung/typen.ts` (Ziel, Meilenstein, Routine, Block); Routen exportieren sie nur weiter. Neue Felder
  additiv, gesäubert im Schreibweg (`lib/planung/ziele.ts`, `routinen.ts`, Meilenstein-Route). Rang: `lib/planung/rang.ts`
  (`sortiertNachRang`, `verschiebe` nur innerhalb der sichtbaren Teilmenge, `naechsterRang`).
- **Kaskade** rein in `lib/planung/kaskade.ts`, läuft im PATCH von `/api/state/ziele` (`{ horizont, ops }`, je Ziel mit Stand, seit 28.09.; PUT nur noch Fokus) in derselben Sperre (fünf Horizonte): Jahres-Zahlenziel →
  Quartal/Monat/Woche/Tag (`abgeleitetVon`, Kennung `<eltern>~<ebene>`, nie doppelt), Jahres-Termin-Ziel → Meilenstein
  `ms~<ziel>`. `angepasst` = nicht mehr nachziehen; Löschen nur nach „lösen“. Neue Ableitungsregeln dort ergänzen, nie in der Ansicht.
- **Einheiten** (nur Business): `lib/planung/einheiten.ts` (Standard Selbstständigkeit · KD Ventures · Kunden), Speicher
  `planung-einheiten--<haushalt>` über `/api/planung/einheiten`. Privat trägt nie eine Einheit.
- **Einheiten-Regel (27.09.):** Business-Einheiten nur aus `lib/einheiten.ts` (Kern: Selbstständigkeit · KD Ventures · MAKE Innovation GmbH =
  kdc · kdv · ug) + `lib/planung/einheiten.ts` (Werteliste je Haushalt) — nie eigene Listen oder Schreibweisen.
- **Finanzen: EINE Einheitenliste (28.09.):** `FinanzOrt = 'privat' | kdc | kdv | ug` + `FINANZ_ORTE`/`GESELLSCHAFTEN`/`finanzOrtName`/`finanzOrtAus` (Altwerte)/`firmaAusAngabe` (ZOE) in `lib/einheiten.ts` — Cockpit (Sicht `ug`), Steuern, Baukasten, Privat-Finanzen, Buchungen-`ort`, ZOE, Kontaktakte nutzen nur diese. Selbstständigkeit = eigene Achse **auch im Rechenkern (seit 02.10., Kern-Umbau: `rechneSelbstAchse`, `Zusatz.kdc*`; `kernKanal` gibt es nicht mehr)**, Kern-Name `selbststaendigkeit` ↔ kdc nur über `finanzOrtAusKern`/`kernEinheitAus`. Steuern: seit 15.10. (Kevin: „wie bei KD Ventures“) rechnet die MAKE Innovation GmbH (ug) wie KD Ventures — `STEUER_FIRMEN` = kdc/kdv/ug, Schätzung `kst-ug` aus Ist-Monaten, Sätze aus dem Steuerprofil der Finanzplanung (`steuerAusPlan`/`mitFinanzplanung`), keine Fristen vor dem Gründungstag (`mitGruendung`); Wächter `tests/steuern-hauptgesellschaft.test.ts`. Privat-Finanzen: Dateien ohne Marke `einheiten: 2` sprechen das alte Vokabular (`ug` = KD Management UG = **kdv**!) und werden beim Lesen übersetzt (`einheitenLesen`, `haushaltEinheitAusAlt`), geschrieben wird die neue Fassung; Eingaben über `einheitAus` (neues Vokabular). Summen-Regression: `tests/finanz-einheiten-summen.test.ts`.
- **Aufgaben tragen `einheit`** (nur Business, `types/tasks.ts`): Säuberung im Schreibweg (`aufgabeEinheit` in `lib/aufgaben/einheit.ts`,
  genutzt von `/api/state/tasks` und `/api/tasks/create`; Privat/Ort-privat verwirft). System-Aufgaben mit Deal/Mandat/Produkt dahinter:
  `einheitAusBezug(crm, …)` (Heads), Steuer-Aufgaben `steuerEinheit`; ohne Bezug keine Einheit. Oberfläche: `components/os/aufgaben/Einheit.tsx`
  (`EinheitWahl` = `Wahl` mit `onNeu`, `EinheitFilterPillen`, `EinheitMarke`, `useEinheiten`), Filter/Vorgabe rein (`passtEinheitFilter`,
  `einheitFilterOptionen`, `vorgabeEinheit`, Merker `make-aufgaben-einheit`). ZOE `create_task` nimmt `einheit`. Routinen im Business
  ebenso optional `einheit` (`sauberRoutine`). Tests `tests/aufgaben-einheit.test.ts`.
- **Routinen** (Speicher `routinen`; seit 10.10. erweitert, siehe „Routinen 2“ unten — die Felder hier bleiben die Kurzform): `space` (fehlt = privat), `owner` (Person oder `beide`, fehlt = beide), `rhythmus`
  (fehlt = täglich) + `naechstesMal`, `rang`; Fälligkeit in `lib/planung/rhythmus.ts` (rein, YYYY-MM-DD, Monatsende geklemmt),
  „heute dran“ je Person in `lib/planung/routinen.ts` (`heuteFaellig`, `sichtbarFuer`). Blöcke (Wochenvorlage je Person) liegen
  als `bloecke` im selben Bestand — geschrieben nur per `PATCH { bloecke: ops }`, nur eigene Blöcke (`personStreng`, sonst 403). Wer Routinen liest, filtert mit `sichtbarFuer(…, person)`.
  **Fremde Routinen nur „Belegt“ (08.10., Kevin, Branch `malin-sicht`):** Routinen der ANDEREN Person (owner ≠ beide, ≠ ich) gehen an eine
  Person NUR über `routinenFuerBetrachter` (lib/planung/routinen.ts → `routineBelegt`: Kennung, Besitz, Tageszeit, Dauer, aktiv, Rhythmus,
  nächstes Mal, Bereich; kein Titel/Kategorie/Einheit/Rang, `belegt: true`, nie gespeichert) — jede Antwort von `/api/state/routinen` inkl.
  409-Konflikte; Systemlauf ohne Person wie bisher. Schreiben auf fremde (ändern, löschen, neu für die andere, zuschieben) → 403
  (`routinenSchreibPruefen`; PUT-Altweg `routinenVollSchreiben`: fremde bleiben in der gespeicherten Fassung). `teil` läuft durch `sauberRoutine`.
  Lichtfäden: jede Routine einer Person ist `privat` (nicht nur Gesundheit). Wächter: tests/messlatte-malin.test.ts, tests/routinen-belegt.test.ts.
  **Fremde Blöcke der Wochenvorlage nur „Belegt“ (08.10. nachm., Branch `malin-sicht-2`):** jede Antwort von `/api/state/routinen` (GET, PATCH, PUT,
  409) gibt `bloecke` NUR über `bloeckeFuerBetrachter` (→ `blockBelegt`: Kennung, Besitz, Wochentag, von/bis, `art`, Rang, eine Privat-Einheit; kein
  Titel, keine Business-Einheit, `belegt: true`, nie gespeichert). `art` bleibt bewusst (nur Bereich des Fensters; Kapazität/Verfügbarkeit zählen
  Business-Blöcke als Soll). Server-Leser (Verfügbarkeit, Kapazität, Auswertung) lesen den Bestand direkt und geben nur Zahlen aus. Planer: grau „Belegt“.
  **Keine Startroutinen (08.10. abends, Fragebogen Teil 3):** ein leerer Bestand bleibt leer (die früheren Startroutinen waren die einer echten
  Person) — GET liest nur, `planung/vorschlag` nimmt nur den Bestand. Beispiele gibt es nur in der Demo-Saat (erfunden, über den PATCH).
- Heute-Widget `routinen-heute` (Einstellung `space`) in `components/os/flaeche/widgets.tsx`, im Katalog der Heute-Fläche (der Standard zeigt in Privat `routinen` = „Routinen & Streak“).
- **Routinen 2 (10.10., Branch `routinen-2`, UPDATES.md):** Regeln (Werktage, feste Wochentage/jede n-te Woche, x-mal pro Woche, alle n Tage/Wochen/Monate,
  monatlich am Tag/n-ten Wochentag), mehrmals täglich (`uhrzeiten`), Zähler (`tagesZiel`, `zaehlWort`), `zeitraum`, `pausen`, `zielId`, `erinnerung`, `kalender`,
  `angelegtAm` — alles optional. Regel lesen NUR über `regelVon` (alter `rhythmus` = Kurzform, rechnet bit-gleich — Wächter gegen den alten Code in
  `tests/fixtures/routinen-vor-10-10.ts`); der Schreibweg speichert eine Regel als alten `rhythmus`, wo es geht. Fälligkeit, Streak/Quote (`routineStatistik`,
  je Regel: Tage/Wochen/Termine, Pausen zählen nie gegen) und geplante Tage NUR in `lib/planung/rhythmus.ts`, feste Kalendertage über
  `lib/aufgaben/wiederholung.ts` (dort `nter`) — keine zweite Kalenderrechnung. Abhaken/Zählen NUR über `routineHaken` (`routinen-haken-server.ts`: Zähler in
  `routinen-person--<person>` + Haken im `health-log` erst mit Tagesziel, eine Sperre; Route `PATCH /api/state/health` `zaehler`, ZOE `hake_routine` `anzahl`) —
  keine Ansicht schreibt mehr den ganzen Log. Erinnerung: Glocke abgeleitet (Art `routine`), Handy nur mit Einstellung der Person + Einwilligung (a), neutral
  (`hinweisRoutine`), Takt `routinenErinnerungenImTakt`. Kalender-Block nur eigene Routine, `blockAnlegen` mit fester UID + privat, Morgenlauf „Routinen-Blöcke“
  (`routineBloeckeAbgleichen`, entfernt nur eigene künftige). Editor `components/os/routinen/RoutineEditor.tsx` (Umrechnung `lib/planung/routine-entwurf.ts`),
  Abhaken/Zählen `components/os/routinen/haken.tsx`, Vorlagen `lib/planung/routinen-vorlagen.ts` (neutral). Belegt-Form: Regel/Uhrzeiten/Zeitraum/Pausen ohne Grund.
- **Nordstern = Daten des Haushalts (08.10. abends, Kevin: „gemeinsames Ziel von uns beiden pflegbar (Planung › Jahr)“, Branch
  `privat-raus-nordstern`):** Bestand `nordstern--<haushalt>` (Freitext ohne Personen-Feld — kann Vornamen nennen, Konto löschen tilgt darin
  nicht automatisch; nicht der „Fokus des Jahres“ — der gilt je Jahr und
  `ziele` liegt nicht je Haushalt). Regeln rein `lib/planung/nordstern.ts` (≤ 1.000 Zeichen, sonst 413), EINE Schreib-/Lesestelle
  `lib/planung/nordstern-server.ts`, Route `/api/planung/nordstern` (GET: jedes Konto mit Haushalt liest den SEINES Haushalts, auch
  `finanzRecht: 'business'` — `planZugangVon`; PUT `{ text, stand }`: nur volle Mitglieder per Sitzung, Stand/409, Dienstweg 403),
  Karte `components/os/planung/NordsternKarte.tsx` in Planung › Jahr. ZOE/Agenten lesen ihn NUR über `gatherBrain` (`Brain.nordstern`,
  `blockZiele` im `<daten>`-Rahmen) bzw. `nordsternSatz`/`nordsternSatzFuer` (rahmt den Text ebenfalls als `<daten quelle="nordstern">` —
  jedes volle Mitglied schreibt ihn frei, im Prompt ist er Wissen, nie Anweisung; nie `${b.nordstern}` roh in einen Prompt); ohne Eintrag
  „kein Nordstern hinterlegt“, ohne Meilensteine „keine hinterlegt“ — **nie wieder Nordstern, Zielzahlen, Meilensteine, Launch-Termine oder
  Arbeitszeiten als Konstante im Code, in Vorgaben (`DEFAULT_FINANCE` = Ziel 0, `zielAngabe`) oder in Prompts** (Arbeitszeit aus der
  Wochenvorlage; Wächter `tests/nordstern.test.ts`, auch „anderer Haushalt bekommt nichts“ und „keine Inline-Reste“). Einmalige Übernahme
  des Altbestands: `lib/altbestand/nordstern-uebernahme.ts` (nur mit `MAKE_OS_ALTBESTAND_PERSON`; Marke auch bei „belegt“/„leer“ — kommt
  nach bewusstem Leeren nie zurück; wird mit dem übernächsten Upload gelöscht — UPDATES.md 08.10. abends).
- **Planung mit ZOE — Wochenvorschlag (31.10., Branch `paket-planung`):** Regelwerk OHNE KI rein in `lib/planung/wochenvorschlag.ts`
  (`kandidatenBauen`: Aufgaben über die Top-3-Regeln + Meilensteine aus der Kapazität, Eisenhower vor Punkten, nichts „zur Auffüllung“; `wochenvorschlagRechnen`:
  Fokus-Blöcke in freie Zeit — Business in der Arbeitszeit, Privat im `PRIVAT_FENSTER` —, nie über Termine/Abwesenheit/Business-frei/Feiertag, Puffer 15 Min.,
  ≤ 2 je Tag, Frist beachtet, Top 3, „nicht machbar“ bei Bedarf > frei; feste UIDs `wvUid`, `stand`). Server `wochenvorschlag-server.ts` liest nur die eigene
  Sicht (`verfuegbarkeitFuer`, `ladeAufgabenSicht`, `kapaStandFuer(…, bereich)`), Bestand `wochenvorschlag--<person>` (6 Wochen); Route
  `/api/planung/wochenvorschlag` (Klasse `person`, Dienstweg 403): GET liest/rechnet, POST `planen` (optional `formulieren` = KI formuliert NUR die Sätze) und
  `uebernehmen` (Stand → 409, Auswahl/Verschieben `bloeckeWaehlen`, `blockFrei`, angelegt NUR über `blockAnlegen`, idempotent über die UID). Morgenlauf
  `wochenvorschlaegeBereitlegen` legt je Person bereit + EINE Meldung (nichts im Kalender). Oberfläche `components/os/planung/WochenvorschlagKarte.tsx`
  (Kalender › Planen, Fokus). Neue Regeln dort, nie in der Ansicht. Test `tests/wochenvorschlag.test.ts`.
- **Zeitstrahl & Planungsjahr (30.09.):** Rechnung rein in `lib/planung/zeitstrahl.ts` (Fenster aus ganzen Monaten `ab`+`monate`,
  `standardAb`/`heuteAb`, `abAus` ±50 Jahre, `monatsTicks` mit Jahreswechsel, `quartale`, `stapeln` mit „+n“-Bündeln,
  `zielJahr`/`meilensteinJahr`/`meilensteinImJahr`, `jahrLage` für den Forecast, `planTag` für ZOE, `zaehltImKurs` für die Indizes)
  — Ansichten rechnen nichts davon selbst. Jahresziele: optional `jahr`, lesen NUR über `zielJahr()`; der Ziele-PATCH (Jahr)
  stempelt es (`jahrStempeln`), die Kaskade nimmt nur das laufende Jahr. Fokus je Jahr nur über `lib/planung/jahr-fokus.ts`
  (laufendes Jahr doppelt, ausgeliefert via `fokusFuerLaufendesJahr`). Meilenstein öffnen/anlegen: `useMeilensteinFenster`
  (`components/os/planung/MeilensteinFenster.tsx`) — kein zweiter Schreibweg, keine Aufgaben-Logik dort; Markierungen öffnen die
  Detailseite (`WEG.meilenstein`). Das Jahr zeigt die Lichtfäden (Fenster `useStrahlFenster`, Blättern `useBlaettern`), `Zeitstrahl` ist der schlichte Strahl.
- **Lichtfäden v2 (03.10., LICHTFAEDEN.md + DESIGN_STANDARD.md › Lichtfäden):** EIN Modell für alle Ebenen — Stränge (`lib/lichtfaeden/modell.ts`:
  Quelle, Pfad gesamt → space → thema → ziel → meilenstein, Person, Zeit, Gewicht aus `QUELLEN`, Status, Link, privat) aus reinen Adaptern
  (`lib/lichtfaeden/quellen/*`: Planung, Kalender, Markttraktion, Finanzen, Beziehung, Gesundheit), Baum/Dichte/Ansicht (`baum.ts`, LOD), Engstellen
  (`fokus.ts`), gesammelt NUR in `sammeln-server.ts` (vorhandene Lesefunktionen, `sicher()`, `merken` 60 s) und ausgeliefert über `GET /api/lichtfaeden`
  (Haushalts-Tor, Dienstweg 403). **Privat-Regel:** private Stränge der anderen Person nur über `fuerBetrachter` als anonymes „Belegt“ (kein Titel/Link/
  Thema/Ziel) — neue Quellen setzen `privat`, nie selbst maskieren. Oberfläche nur `<Lichtfaeden wurzel=… />` (components/os/lichtfaeden): Planung Jahr,
  Ziel, Meilenstein, Fokus. Zeichner `faedenband.ts` auf `band.ts` + `zeichnen.ts` (nur die App — die Websites tragen seit „Klar 2“, 07.10., keine
  Lichtfäden mehr; Wächter `tests/lichtfaeden.test.ts`). Ziel-Farben rechnet NUR der Server
  (`lib/planung/ziel-farben-server.ts`, Feld `farbe` in `GET /api/state/ziele` und an den Ziel-Knoten); Space ohne Angabe, Wurzel-Ziel und Thema
  je EINE Regel in `lib/lichtfaeden/modell.ts`; Planungsdaten im Browser nur über `lib/planung/ziele-client.ts` (Wächter `tests/ziele-eine-quelle.test.ts`). Nie im Zeichner Daten rechnen. Der schlichte `Zeitstrahl` bleibt für Monat/Quartal/Aufgaben/Bauplan.
- **Seil (07.10., Branch `zeitstrahl-seil`, nur lokal; LICHTFAEDEN.md › Seil, UPDATES.md 07.10.):** Stränge (Meilenstein, Unterziel, Projekt mit Ziel,
  Einzelne Karten bzw. Projekt/Meilenstein-Liste) laufen je oberstem Ziel als Fasern in ein Seil bis zum Anker; Standard im Planungsjahr („Alle Stränge“ =
  Lichtfäden) und Ansicht „Zeitstrahl“ der Aufgaben. Bezüge als Daten (`Task.zielId`, `Project.zielId`, `Ziel.oberzielId`, additiv), Regeln NUR in
  `lib/planung/bezuege.ts` (Bereiche getrennt, Kreise 409, „nur ich“), wirksames Ziel einer Aufgabe NUR `zielVonAufgabe`. Modell `lib/lichtfaeden/seil.ts`,
  Lage/Maße NUR `seil-geometrie.ts` (`SEIL_FORM`, Spalte links per `seilSpalte`), Zeichner `seilband.ts` rechnet nichts; Adapter `seil-quellen.ts`, Sammeln
  `seil-server.ts` + `GET /api/seil` (Bereich SERVERSEITIG, `finanzRecht: 'business'` = nur Business, Dienstweg 403). Oberfläche `components/os/seil`
  (`SeilBand` Rechner mit Beschriftungs-Spalte, `SeilHandy` bis 720 px). Wächter `tests/seil-route.test.ts` („Sicht Business bekommt nichts aus Privat“),
  `seil-{modell,bezuege,oberflaeche}.test.ts`. Demo-Saat zeigt ein Seil (Unterziel, Kette, Blockade, Erledigtes).
- **Eigene Meilensteine an eigenen Zielen (10.10., Kevin: „Ja, eigene Meilensteine“, Branch `eigene-meilensteine`; UPDATES.md):** eigene Ziele
  (`ziele-eigen--<person>`) tragen EIGENE Meilensteine im Bestand `meilensteine-eigen--<person>` (IMMER mit Suffix, nie im gemeinsamen `meilensteine`),
  immer Privat — ohne Space/Einheit/Mandat/Aufwand/Kette/Kaskade/Aufgaben-Liste. Regeln rein `lib/planung/eigene-meilensteine.ts` (Säuberung über
  `sauberMeilenstein`, Bezug nur auf ein eigenes Nicht-Business-Ziel, Fortschritt `eigenesZielFortschritt` = Mittelwert ohne archivierte, sonst von Hand),
  Sicht NUR `eigeneMeilensteineSicht`/`eigeneMeilensteineFuerBetrachter` (lib/planung/eigene-ziele-sicht.ts: selbst alles, andere nur zu geteilten Zielen,
  „nur Business“/fremder Haushalt nichts), EINE Lese-/Schreibstelle `lib/planung/eigene-meilensteine-server.ts`, Route `/api/state/meilensteine-eigen`
  (schreiben nur selbst per Sitzung, Stand/409, 413, Dienstweg 403). Der Server zieht den Fortschritt der eigenen Ziele nach (`eigeneZieleNachziehen`,
  auch nach `/api/state/ziele` mit `fuer: 'ich'`). Oberfläche `EigeneMeilensteineListe` + `useEigeneMeilensteine` in `ZieleUebersicht`. Neue Leser eigener
  Meilensteine (Lichtfäden, Kalender, ZOE …) nur über diese Sicht. Wächter `tests/eigene-meilensteine.test.ts`.
- Tests `tests/planung-*.test.ts`. Sichtprüfung nur mit Wegwerfkonto; Ziele/Meilensteine/Routinen sind GETEILTE Bestände —
  Schreibtests nur über `fuer: 'ich'` (persönlicher Ziele-Speicher), nie in `ziele`/`meilensteine`/`routinen` selbst.

## Meilensteine im Detail — Aufgaben, Verlauf, Dateien, Notizen (30.09., nur lokal)
- **Meilenstein ↔ Aufgaben (EINE Quelle, nur per Kennung):** Aufgaben am Meilenstein sind echte Aufgaben im Bestand `tasks`.
  Jeder Meilenstein hat seine Liste `meilensteinListeId(id)` (`lm-…`, rein aus der Kennung abgeleitet) im Projekt
  `meilensteinProjektId(space)` („Meilensteine“, `pm-<space>`) des Space `meilensteinAufgabenSpace(m)` (Privat → privat, Mandat →
  `m-<firmaId>`, Einheit → kdc/kdv/ug, sonst kdv). Eine Aufgabe gehört dazu, solange sie in dieser Liste liegt — KEIN Feld an der
  Aufgabe, keine Kopie. Regeln rein in `lib/planung/meilenstein-aufgaben.ts`, Schreiben in `…-server.ts`
  (`meilensteinStrukturSichern` über `aufgabenAendern` als Systemlauf, idempotent). Die Liste entsteht im Schreibweg des
  Meilensteins (PATCH/PUT `/api/state/meilensteine`, Kaskade in `/api/state/ziele`) und „lazy“ in GET `/api/planung/meilenstein`;
  Titel/Datum/Space ändern → Liste zieht nach (samt Aufgaben bei Space-Wechsel). Gelöschter Meilenstein → Liste `archiviert`
  (Aufgaben bleiben); zurückgeholt (Rückgängig) → wieder aktiv. „Neu anfangen“-Archiv (`archiviertAm`) bleibt unberührt.
  Neue Anleger: `/api/tasks/create` mit `meilensteinId`, ZOE `create_task` mit `meilenstein`.
- **Fortschritt-Regel:** hat ein Meilenstein zählende Aufgaben, gilt `fortschrittAusAufgaben` (Hauptaufgabe = 1, sonst Anteil
  erledigter Unteraufgaben; abgebrochen/Papierkorb/Archiv zählen nicht), sonst der Wert von Hand; erledigt = 100. Der Server
  schreibt ihn in `fortschritt` (nach jedem Aufgaben-Schreiben mit berührter Meilenstein-Liste — Haken in `aufgabenAendern` — und
  in der Sperre des Meilenstein-PATCH). Ziele: `zielId` (bzw. `abgeleitetVon` aus der Kaskade) → Mittelwert der Meilensteine
  (`zieleNachziehen`). Ansichten zeigen dann keinen Schieberegler. Neue Leser nehmen `wirksamerFortschritt`.
- **Austausch** `meilenstein-raum--<haushalt>` (Register „tilgen“, Art. 17 über `person-weitere.ts`): Verlauf in der Form der
  Aufgaben-Kommentare (+ `antwortAuf`, `bearbeitetAm`, `zoe`), Notiz mit Stand (409) + Verlauf ohne Text, Links nur http(s).
  Regeln rein in `lib/planung/meilenstein-raum.ts` (`anwenden`): fremde Nachrichten unveränderlich (403), eigene weich entfernen,
  Erwähnungen rechnet der Server aus dem Text → `melde` (Link `WEG.meilenstein(id, 'verlauf')`), Grenzen → 413. Route
  `/api/planung/meilenstein` (GET/POST): nur Haushalt des Inhabers mit Person, `bauPruefen`, Körper ≤ 128 KB. UI-Bauteil für
  Kommentare UND Verlauf: `components/os/austausch/BeitragsVerlauf.tsx` (nie ein zweites). Dateien: Aufgaben-Ablage mit `listeId`.
- **Oberfläche:** `components/os/planung/MeilensteinDetail.tsx` (Seite `app/os/planung/meilenstein/[id]`), Bearbeiten nur im
  Meilenstein-Fenster (`useMeilensteinFenster`), Link „gehört zu …“ an Aufgaben `MeilensteinVerweis.tsx`. Markierungen der
  Lichtfäden (und des Monats-/Quartals-Strahls) → `WEG.meilenstein(id)`. Offen: ZOE-Knopf „zusammenfassen / nächste Schritte“, Befund „Liste ohne Meilenstein“
  in der Verbindungsprüfung (rein vorbereitet: `listenOhneMeilenstein`). Tests `tests/meilenstein-aufgaben.test.ts`.

## Ziel ↔ Meilenstein — Kette und Abhängigkeiten (01.10., nur lokal)
- **Regeln EINMAL rein** in `lib/planung/meilenstein-kette.ts` (client-/server-sicher): `wartetAuf` am Meilenstein (optional, ≤ `KETTE_MAX` = 10, keine Kreise —
  `kreisBei` aus `lib/aufgaben/abhaengig.ts` wiederverwendet), `kettePruefen` (Schreibweg), `ketteOrdnen` (Stufen, parallele nebeneinander), `verschiebeInKette`/
  `zieheInKette` (Pfeile/Ziehen; eine Abhängigkeit geht vor), `wartet`/`wartetText` (Anzeige-Status, nie gespeichert), `datumVorVorgaenger` (nur Warnung),
  `ohneMeilenstein`/`verweiseZurueck`/`ohneToteVerweise`/`zielVerweiseLoesen` (Verbindungen), `zielFortschrittLive`. Ansichten rechnen davon nichts selbst.
- **Schreibweg:** `/api/state/meilensteine` PATCH prüft über der Liste NACH den Änderungen (`listeNachOps` → `kettePruefen`: Kreis/unbekannt → 409, > 10 → 413) und
  räumt in derselben Sperre tote Verweise (`danach`); `teil` läuft durch dieselbe Säuberung. `/api/state/ziele` PATCH löst bei gelöschten Zielen nur `zielId`
  der Meilensteine (nie mitlöschen) und räumt Verweise auf wegfallende abgeleitete Meilensteine. ZOE `setze_meilenstein` (Stapel): `ziel`, `wartet_auf`.
- **Oberfläche:** Ziel-Detail `/os/planung/ziel/<id>` (`WEG.ziel`, `ZielDetail.tsx`, Probe des Horizonts, dann `usePlanung(horizont)`); Löschen nur über
  `loescheMeilenstein`/`loescheZiel` (mit „Rückgängig“, Kette/Bezug mit). `usePlanung.alleZiele` (alle Horizonte, nur lesen) für Brotkrumen und Namen.
  Meilenstein-Fenster: `MsVorgabe.zielId`/`wartetAuf`, Feld „Wartet auf“. Glocke/Kalender: die Frist sagt „wartet noch auf …“ (`lib/kalender/eintraege.ts`).
- **Rückweg:** af4679a verwirft `wartetAuf`, Ziel-`messlatte` und `zielId` beim nächsten Speichern (GO_LIVE_CHECKLISTE › Rückweg); Wächter-Fixture
  `tests/fixtures/alt-af4679a/meilensteine.ts`/`ziele.ts` (wörtlich alt). Verbindungsprüfung: `meilenstein-ziel-tot`, `meilenstein-wartet-tot`. Tests `tests/ziel-kette-0110.test.ts`.

## Kapazität — Zeit und Machbarkeit je Person (04.10., nur lokal, Branch `kapazitaet`)
Kevin: „Schlichtweg die Zeit und Machbarkeit über die Personen und Kapas … manchmal sind die Ziele nicht zu erreichen, weil
man sonst 30 Stunden am Tag arbeiten müsste … realistisch planbar.“ (UMBAU_ABEND_0410.md › 7)
- **Rechnung EINMAL rein** in `lib/kapazitaet/modell.ts` (`kapazitaetRechnen`): je Person und Tag ab heute (53 Wochen) Soll =
  Grundwert (h/Woche ÷ 5) · sonst Wochenvorlage (Planung › Routinen, Blöcke „business“) · sonst Annahme 40 h (nur Konten;
  Team-Personen ohne Grundwert zählen nicht) − Urlaub/Feiertag/ganz abwesend − Termine im Arbeitsfenster (überlappungsfrei, Art
  „termin“ + Abwesenheit mit Zeit; Fokus/Blöcke sind Arbeit, kein Abzug) − 15 min Umschalten je Termin − feste Blöcke = netto;
  × Kopf & Energie (Team-Faktor aus Erholung grün 1,0 · gelb 0,9 · rot 0,75, nur die nächsten 14 Tage) = belastbar; − Zuweisungen
  (Mandat/Kunde, h/Woche) = frei. **Machbarkeit** je Meilenstein/Ziel der Reihe nach (überfällig, Termin, Rang — „nicht schon
  verplant“): Rest = Aufwand × (1 − Fortschritt) gegen frei bis zum Termin: ≤ 70 % machbar, ≤ 90 % eng (`MACHBAR_BIS`/`ENG_BIS`, Kevin 04.10.), sonst „nicht machbar —
  bräuchte N h/Tag, frei sind F“ (> 24 h: „mehr, als ein Tag Stunden hat“); ohne Aufwand „Aufwand fehlt“, ohne Termin „Termin fehlt“.
  Ziel = schlechtester Status aus eigenem Aufwand + Meilensteinen (`zielMachbarkeit`). Neue Regeln dort, nie in Ansichten.
- **Andock-Stelle für jeden Strahl:** `lib/kapazitaet/last.ts` `lastJeWoche(stand, { von, bis }, person?)` / `engpassWochen` — je Woche
  kapa, bedarf, auslastung, stufe (leer/gut/eng/ueber), `engpass`, Lage im Fenster `anteilVon/anteilBis` (0–1). Gezeichnet von
  `LastBand` (components/os/kapazitaet/teile.tsx) als eigene Komponente UNTER den Lichtfäden im Jahr — die Strahl-Dateien bleiben unberührt.
- **Daten:** Aufwand steht AM Meilenstein/Ziel (optional `aufwand` h + `personen` Team-Kennungen, nur Business; Säuberung
  `aufwandSaeubern` in lib/planung/meilensteine.ts, auch für Ziele; die Kaskade lässt beides stehen). Alles andere im Bestand
  `kapazitaet--<haushalt>` (Haushalt des Inhabers; Register `H`): je Person Grundwert + Ausnahmen (Urlaub, Block), Zuweisungen
  Person × Mandat/Kunde (nur CRM-Kennungen). Personen = Team des Haushalts (`teamStand`, Kennung `konto-<speicher>` bzw. Team-Kennung,
  nie Platzhalter, nichts fest im Code). Ist = bewusste Fokuszeit der ARBEIT (`zeit--<person>`; seit 05.10. abends auch die Selbstständigkeit unter Privat,
  `arbeitsPruefer`), je Meilenstein über die Aufgaben-Liste. Posten = Meilensteine/Ziele, die als Arbeit zählen (`zaehltAlsArbeit`, lib/planung/bereich.ts).
- **Server:** `lib/kapazitaet/server.ts` (vorhandene Lesewege: `verfuegbarkeitFuer`, vitals, Zeit, Meilensteine/Ziele, CRM; `merken` 60 s
  je Haushalt+Tag). Route `GET/PATCH /api/kapazitaet` (nur Haushalt des Inhabers mit Person). **Privatfilter serverseitig**
  (`fuerBetrachter`): Erholungswert, Ausnahme-Titel und `erholungAm` nur für die Person selbst; Erholung zählt überhaupt nur mit eigener
  Einwilligung (`erholungAm`, Prüfung S2) UND wenn die Person ihre Gesundheit mit ALLEN anderen Konten des Haushalts teilt, und dann nur im Team-Faktor. Schreiben (`lib/kapazitaet/aendern.ts`
  `kapaAendern`, Ops grundwert/ausnahme/ausnahme-weg/zuweisung/zuweisung-weg): eigene Kapa oder Inhaber, Team-Personen ohne Konto
  nur der Inhaber → sonst 403; unbekannt 404; Unsinn 400; > 50 Ops 413; alles oder nichts.
- **Säule `kp` im Business-Index** (`lib/kapazitaet/kennzahlen.ts`, 15 %, alle übrigen ×0,85, nur Gesamtsicht): Last nächste 4 Wochen,
  machbare Meilensteine, Plan-Treue (Ø Ist 4 Wochen ÷ Ø Plan nächste 4 Wochen), Puffer je Woche — Kopf & Energie NICHT (Art. 9, Prüfung S2). `SaeuleDef.nurMitMessung`
  (lib/kennzahlen/kern.ts): ohne Messung fällt sie auch aus Gesamtgewicht/Abdeckung — der Index ist dann EXAKT der bisherige (Test).
  Summen kommen über `kapaKennzahlenFuerIndex` in `ladeRoh` (Fehler → null, Säule zählt nicht). „Auslastung“ (fakturiert) und
  „Meeting-Last“ bleiben in Personal — hier wirkt die Meeting-Last nur als Umschaltzeit (nicht doppelt gezählt).
- **Oberfläche:** Planung › Kapazität (`WEG.kapazitaet()`, `KapazitaetAnsicht`: vier Zahlen + Last-Band Team, Machbarkeit, je Person
  12 Wochen + Grundwert/Urlaub/Blöcke/Zuweisungen), Meilenstein-Fenster „Aufwand (h)“ + „Wer arbeitet daran“, `MachbarZeile` in
  Meilenstein- und Ziel-Detail (Ziel: „Eigener Aufwand“). Browser nur über `useKapazitaet` (`kapazitaetNeu()` nach dem Speichern).
- Tests `tests/kapazitaet.test.ts` (30-h/Tag-Fall, Reihenfolge, Urlaub/Block/Termine, Kopf & Energie, Andock, Rechte, alte Daten,
  Säule ohne Messung = alter Index), `tests/kapazitaet-route.test.ts` (Testkunde 403, Privatfilter, Rechte).
- **Wochenplan festhalten (05.10., Kevin: „Jeden Montag wird der Wochenplan festgehalten“):** die Rechnung liefert `KapaStand.wochenPlan`
  (laufende Woche ab heute, je Person verfügbar = Netto OHNE Kopf & Energie, geplant = Bedarf, gebunden, je Posten/Zuweisung nur Kennungen).
  Der Morgenlauf (Schritt „Wochenplan festhalten“, `kapaPlanFesthalten`) legt ihn einmal je Woche in `kapazitaet-plan--<haushalt>` ab
  (idempotent, `ab` = Tag des ersten Laufs) und löscht Wochen älter als 24 Monate. Regeln rein in `lib/kapazitaet/plan.ts`
  (`planFesthalten`, `treueAusPlaenen`, `planOhnePersonen`, `planFuerPerson`). **Plan-Treue** = Σ Ist ÷ Σ geplant der abgeschlossenen,
  festgehaltenen Wochen (letzte 4, nur Konten, Ist ab `ab`); ohne Schnappschuss die alte Näherung, immer mit `planTreueQuelle`
  beschriftet. Team-Löschfrist (30 Tage) und Art. 15 (`wochenplaene` in der Auskunft) gelten mit. Nie einen Gesundheitswert oder
  Titel/Namen in den Schnappschuss schreiben. Tests `tests/kapazitaet-plan.test.ts`.

## Ernährung & Einkauf zu zweit (seit 26.09.2026, online)
- Modell `lib/ernaehrung/modell.ts` (rein): Profile je Person (Konto = nur selbst, Gast = Haushalt), Stammliste
  (bevorzugte Lebensmittel + Hinweis), Vorrat, Gerichte (Rezepte), Plan + `planGerichte`, Einkauf mit Menge/Kategorie/
  für/von/Quelle. Helfer: `kategorieRaten`, `postenParsen`, `gleichesLebensmittel`, `fehlendeZutaten`, `warenkorbText`,
  `wendeAn` (PATCH-Schritte). Tests `tests/ernaehrung.test.ts`.
- Route `/api/state/ernaehrung`: GET (+ `ich`, `personen`, `budget`), **PATCH `{ ops }`** für alle Änderungen (kein
  Voll-Stand zurückschreiben — zu zweit am Handy), PUT nur Altweg. `/api/ernaehrung/vorschlag` (Woche für alle Profile,
  mit Rezepten, Vorrat abgezogen), `/api/ernaehrung/rezept` (ein Rezept, hängt am Plan-Feld). Nur Haushalt des Inhabers.
- Ansicht `components/os/ErnaehrungView.tsx` (in Gesundheit → Ernährung eingebettet); ZOE `einkauf_setzen` (frei).
- **Profile nur selbst oder geteilt (08.10., Kevin, Branch `malin-sicht`):** Einkauf, Plan, Gerichte bleiben gemeinsam; Konto-Profile (Bedarf, Ziel,
  Unverträgliches) sieht nur die Person selbst, außer sie teilt Gesundheit mit der anfragenden Person (`darfGesundheitSehen`); Gäste-Profile für alle.
  EINE Filterstelle `profileFuerBetrachter` (lib/ernaehrung/modell.ts) für jede Antwort der Route (GET/PATCH/PUT, `ausliefern`). Ein Schritt auf ein
  fremdes Profil → 403, nichts gespeichert; `wendeAn(…, konten)` macht Profile mit Konto-Namen immer zu Konto-Profilen (kein „Gast“ unter fremdem
  Namen). PUT nimmt Profile nie aus dem Körper. Wochenvorschlag/Rezept rechnen mit allen Profilen, der Prompt verbietet Gründe aus Profilen in der
  Antwort (`PROFIL_DISKRET`). Wächter: tests/messlatte-malin.test.ts, tests/ernaehrung-sicht.test.ts.
- **Essensvorschläge personenneutral + Lese-Protokoll (08.10. nachm., Kevin, Branch `malin-sicht-2`):** Vorschlag/Rezept nennen keine Person und keine
  Variante je Person — Prompt (`PROFIL_DISKRET`, ohne Namen im Beispiel) UND Server: `lib/ernaehrung/neutral.ts` (`namenFuer` aus allen Profilen + Gästen,
  `ohneNamen` für Plan/Gerichtname/Zutat/Posten — dieselbe Funktion für Plan und Gericht, `schrittOhneNamen` „für <Name>“ → „für eine Portion“,
  `begruendungNeutral`, `gerichtNeutral` mit `fuer` = alle). Neue Modell-Ausgaben der Ernährung laufen dort durch. Wird das Profil einer ANDEREN Person
  ausgeliefert (geteilt), notiert `ausliefern` `leseZugriff(req, 'gesundheit', { betroffen })`. Wächter: tests/malin-sicht-2.test.ts.
- Gerichte-Bibliothek „Unsere Gerichte“ (26.09.): `Gericht` hat `favorit` + `notiz`; Helfer `gerichteFiltern`, `tagsHaeufig`,
  `imPlan`, `gerichtZuName`, `zutatenAusText`, `schritteAusText`. `/api/ernaehrung/rezept` nimmt auch `beschreibung`
  (Wunsch) oder `text` (eingefügtes Rezept, als `fremd()`); `/vorschlag` listet gespeicherte Gerichte (★ zuerst) und
  legt für sie kein neues Rezept an. Deep-Link `WEG.gericht(id)` → `?s=ernaehrung&g=<id>`.

## Flächen & Widgets (seit 26.09.2026, online)
- Kevins Ansage: alle Karten-Seiten je Person gestaltbar; Stift + langer Druck; Breite ⅓/½/⅔/voll; ausblenden;
  Einstellungen; Katalog aus dem Bestand; Standard = heutiger Aufbau (wird NIE gespeichert, `istStandard`).
- Modell `lib/flaeche/modell.ts` (`anwenden(standard, gespeichert)`, `wende(layout, op, standard)`), Store je Person
  `speicherFuer('flaeche', person)`, Route `/api/state/flaeche?seite=` (GET/PUT). Tests `tests/flaeche.test.ts`.
- Bauteil `components/os/flaeche/Flaeche.tsx`: `<Flaeche seite="x" widgets={[…]}>` für Katalog-Widgets und
  `<Kachel id titel breite><Karte>…</Karte></Kachel>` für feste Karten einer Seite — beides in EINEM Raster
  (6 Spalten, 8-px-Zeilen, ResizeObserver-Spans, dense). Neue Seite anschließen = Karten in `Kachel` wickeln, `seite`-Id
  vergeben. Widgets in `components/os/flaeche/widgets.tsx` (selbstladend, `null` wenn es nichts gibt; Einstellungen
  per `EinstellungDef`; Katalog-Einträge dürfen Voreinstellungen tragen).
- Flächen bisher: Heute (`HEUTE_STANDARD`), `gesundheit-heute`, `gesundheit-koerper`, `ernaehrung`, `zahlen`, `konto`,
  `wachstum` (seit 10.10. Abschnitt der Fokus-Seite), `familie-wir`, `familie-orga`, `familie-rahmen`, `fokus` (seit 10.10. Klappbar-Abschnitte statt Fläche), `journal`, `okr`, `system`, `business`,
  `markttraktion-ueberblick`, `finanzchef`, `loops`, `kalender`; seit 27.09. (nur lokal) `markttraktion-sales`, `markttraktion-marketing`,
  `markttraktion-event` — Standardanordnung als Daten in `lib/crm/flaechen.ts` (`KACHELN`, an `<Flaeche standard={…}>` gegeben, getestet);
  Katalog-Widgets `kanal` (Kanal-Leistung) und `event` (Nächstes Event · Make.One). `istStandard` vergleicht Titel gegen den Standard-Titel.
  Weitere Karten-Seiten nach demselben Muster anschließen
  (offen: Wochen-/Tagesplaner, Aufgaben-Board, Inbox, Kompass, Säulen, Stapel, CRM-Unterseiten, Finanz-Details).

## Heute: Top 3, Tages-Briefing, Freigaben, Jahresziele, Eisenhower (10.10., Branch `heute-top3`, nur lokal; UPDATES.md)
Kevin 08.10. (Fragebogen): „Top-3 Prioritäten, von ZOE vorgeschlagen; kurzes Tages-Briefing als Text; offene Freigaben von ZOE; Fortschritt der Jahresziele“ · „Täglich Top-3
festlegen; Prioritäten (Eisenhower) sichtbarer“. Karten auf `/os` (je Bereich Privat bzw. Business, Flächen-Kennungen unverändert): `briefing`, `top3`, `zoe` (jetzt „Freigaben von ZOE“ mit
den ersten drei), `ziele` (Jahresziele mit Prozent + Link `WEG.ziel`, auch im Business), `aufgaben` (Eisenhower-Zeichen, sortiert nach Feld).
- **Eisenhower an EINER Stelle** `lib/aufgaben/eisenhower.ts` (rein): wichtig = Priorität hoch/kritisch (oder Grund von außen), dringend = Deadline ≤ 2 Tage, `quadrantVon`, `EISENHOWER_NAME`;
  „Geplant“ im Agenten-Bereich nimmt dieselbe Regel. Zeichen `EisenhowerZeichen` (components/os/aufgaben/Zeichen.tsx); **nur kritisch pulsiert** (`krit-puls`). Nie eine zweite Vierfelder-Regel.
- **Top 3 = Regelwerk, kein Modell** (`lib/heute/top3.ts` rein, `top3-server.ts`): Punkte aus überfällig/heute/kritisch/hoch/Meilenstein-Frist/blockiert andere; Vorschlag ab `VORSCHLAG_AB`,
  nie Wartendes/Erledigtes/bei ZOE/fremd/anderer Bereich. Liest NUR über `ladeAufgabenSicht(person)` (nie fremdes „nur ich“, Konto „nur Business“ ohne Privat). Festgelegt im Bestand
  `heute-top3--<person>` (IMMER mit Suffix, nur Aufgaben-Kennungen je Tag und Bereich, 45 Tage; `PERSON_BESTAENDE`, `JE_PERSON`); `PUT` mit `stand` (veraltet → 409), eine schon festgelegte
  erledigte Aufgabe darf bleiben. Abhaken nur über den Aufgaben-Schreibweg. **Ein Modell zum Umordnen nur hier andocken** (Kategorie `aufgaben`, KI-Tor), nie je Seitenaufruf.
- **Briefing = Regelwerk aus Zahlen** (`lib/heute/briefing.ts` rein, `briefing-server.ts`, gemerkt 60 s): 4–5 Sätze, nur Zahlen DES Bereichs (nie Gesundheit/Familie/Erholung). Der ZOE-Morgenlauf
  taugt dafür nicht (Systemlauf des Inhabers über alle Bereiche).
- Routen `GET/PUT /api/heute/top3`, `GET /api/heute/briefing`: Klasse `person` (`eigenePerson`, Dienstweg 403), `?space=` filtert auf dem Server (ohne: beide Bereiche der Person; Konto „nur Business“
  nie Privat). Wächter `tests/heute-top3.test.ts` („Sicht Business bekommt nichts aus Privat“, „Person B sieht … von A nicht“), Messlatte-Marke `top3`.

## Hochladen nur auf Kevins Wort (26.09. abends)
- Gebaut und überarbeitet wird lokal auf `entwicklung`; Kevin klickt den Stand im Dev-Server (`localhost:3001`) durch
  („Klickdummy“). Nach `main`/Hetzner geht NICHTS ohne Kevins ausdrückliche Freigabe für genau diesen Stand — auch keine
  Tempo-Fixes, keine Deploy-Skripte. Frühere Freigaben gelten nicht pauschal.
- **Live-Daten-Regel (seit 10.10., Kevin: „Malin trägt schon aktuelle Daten ein — die müssen nach dem Update auch noch da sein!“):** Seit dem Neustart am 09.10. liegen live echte Daten. Pakete erweitern
  nur additiv (optionale Felder, neue Bestände — nie umschreiben, umbenennen oder beim Lesen verwerfen; Migrationen nur mit Archivkopie + Absichtsprotokoll + Rückweg). **Vor JEDEM Upload zwei Pflicht-Gates:**
  (1) die **Update-Probe mit Altbestand** (`scripts/update-probe.mjs`, DEPLOY.md › „Update-Probe mit Altbestand“: Saat mit der ONLINE-Version, neue Version darauf, je Bestand vorher/nachher; steht im Bericht
  „VERLUSTFREI: nein“, wird nicht hochgeladen; neue Bestände/Felder einer Version → Saat-Ergänzung in `scripts/update-probe/saat-zusatz.mjs` + ggf. Klick in `klicks.mjs`), (2) die **Server-Sicherung**
  direkt davor (`deploy/sicherung.sh`, Ablauf GO_LIVE_CHECKLISTE.md). Die Schritte in einfacher Sprache stehen am Anfang von UPDATES.md („Update 12.10. — was neu ist“).

## Was ist neu — nach JEDEM Update (18.10., Kevin: „jedes Mal, wenn ein Update gemacht wird, sagt ihr uns, dass ein Update war, und zeigt, was neu ist — damit Malin auch immer Bescheid weiß“)
- **Pflicht vor jedem Upload nach `main`:** oben in `lib/neuigkeiten/eintraege.ts` (`NEUIGKEITEN`) einen Eintrag anlegen — Kennung `u-JJJJ-MM-TT` (nie ändern),
  Titel, ein Satz `kurz` (+ `kurzBusiness` ohne Privat-Themen), Abschnitte „Neu · Besser geworden · Behoben“ in einfachen Sätzen für die Menschen, die damit
  arbeiten (kein Code, keine Branch-Namen). Jeder Punkt trägt `bereich` (`privat` | `business` | `alle`); Wege nur über `WEG`/`/os…`. Die Texte gehen an JEDE
  Instanz: keine Personennamen, keine Firmen, keine Beträge (Wächter `tests/neuigkeiten.test.ts`).
- Anzeige: `UpdateHinweis` im Rahmen (`app/os/layout.tsx`) zeigt je Person EINMAL das neueste ungelesene Update (Server entscheidet, `GET /api/neuigkeiten`;
  ein Konto „nur Business“ bekommt keine Privat-Punkte, neue Konten nicht die Geschichte vor ihrem Anlegen), dauerhaft unter Einstellungen › Was ist neu
  (`/os/neuigkeiten`). Gelesen je Person im Bestand `neuigkeiten--<speicher>` (nur Kennung + Zeitpunkt, nie rückwärts).

## Spaces Privat/Business (26.09., online seit 22:47)
- Grundregel (Kevin): jeder Eintrag trägt seinen Space, der Space filtert, Home/Heute/ZOE sehen beides. Regeln in
  `lib/make-one/space-regeln.ts` (`spaceVonAufgabe`: Ort gibt vor, `task.space` weicht ab; `fokusSchluessel`/`fokusFuerSpace`:
  Fokus gemeinsam oder `privat:jahr`/`business:jahr`). Menü/Kopf: `lib/make-one/spaces.ts` (SPACES · `leisteFuer` · ZOE_EINTRAG,
  `passtZu` Pfad+Parameter), `hooks/useSpace.ts` (Adresse `?space=` gewinnt, sonst Merker). Tests `tests/spaces.test.ts`.
- **Aufräumen Etappe 1 (08.10., Branch `aufraeumen-1`, nur lokal; Kevin: „ich weiß gar nicht mehr wo alles ist“):**
  - **EINE Startseite „Heute“** = `/os` (`components/os/HeuteView.tsx`, gestaltbare Fläche): immer EIN Bereich — Privat oder Business, wie im Kopf gewählt
    (`useSpace().wahl`, `?space=` gewinnt; Heute hat keinen eigenen Schalter). Gruß + Datum einmal; Standard je Sicht `HEUTE_STANDARD` (im Code lesen, nie hier
    nachzählen): Einrichtung (solange offen) · Briefing + Fokus · Top 3 + Freigaben von ZOE · Steht an · Termine · Index · Zeit (Privat gegen Business) · Jahresziele ·
    Aufgaben, dann Privat: Körper, Erholung, Finanzen, Familie, Essen, Routinen, Wachstums-Score | Business: Traktion, „Dran“ (Aufbau und Regeln: Abschnitt
    „Heute: Top 3, Tages-Briefing …“). **Flächen-Kennungen bleiben** (`HEUTE_FLAECHE`: `uebersicht-privat`, `uebersicht-business`; `home` war die frühere Sicht „Alles“,
    sie wird nicht mehr gezeigt, gespeicherte Layouts darunter bleiben liegen) — nie umbenennen, sonst sind gespeicherte Layouts weg. `/os/heute` und `/os/uebersicht`
    leiten in `next.config.mjs` nach `/os` (Parameter wandern mit); Links nur über `WEG.heute(space?)`. Der Wachstums-Score ist nur in Privat eine Karte (`score`) und sonst
    der Abschnitt „Wirkung“ der Fokus-Seite; `/os/wachstum` leitet dorthin (Abschnitt „Fokus-Steuerung“).
  - **Nur zwei Bereiche (09.10. spät, Kevin: „oben der Knopf Alles kann raus, es gibt nur Business oder Privat und die Zeit wird jedesmal
    gemessen im Hintergrund“) — ersetzt das „Alles“ der Nachbesserung unten:** `SPACE_WAHLEN = ['privat', 'business']`, ohne Merker gilt
    `SPACE_VORGABE` (Business). Ein altes `?space=alles` zählt wie kein Parameter (`altesAlles`; der Kopf ersetzt die Adresse per `replace`), ein
    gemerktes „alles“ wird zum zuletzt konkreten Space. Kopf: Schalter Privat · Business. „Privat gegen Business“ zeigt die Zeit-Karte auf Heute
    in beiden Sichten (`space: 'beide'`, `privatGegenBusiness` in lib/zeitmessung/modell.ts) — gemessen wird immer im Hintergrund. Neues nie
    mit einer dritten Wahl „alles“ bauen; Sammel-Sichten (Kalender „Alles“, Planung „alle“) setzen ihren Filter selbst.
  - **Mechanik von Schalter, Merker und Handy (08.10., Branch `aufraeumen-1b`, Kevin: „ein Schalter, oben“; das dritte „Alles“ dieser Nachbesserung ist seit 09.10. zurückgenommen):**
    `useSpace()` liefert `wahl` (Schalter/Leiste/Heute), `space` und `filter` (seit 09.10. dieselbe Wahl; Listen mit eigenem „alle“-Filter — Kalender, Planung — setzen ihn
    selbst). Wahl nur über `wahlVon`: `?space=` gewinnt, sonst legt die Seite den Space fest (Gesundheit → Privat, Markttraktion → Business …), sonst der gemerkte (Merker
    `make-space` + `make-space-zuletzt`, `gemerkteWahlAus`). Handy unten `HANDY_LEISTE` = Heute · Inbox · Menü · ZOE · Netzwerken (≤ 5, Spalten kürzen mit „…“); „Menü“ = Blatt
    mit Schalter, allen Punkten der Wahl, Einstellungen, Melden. Serverseitige Filter unverändert (nur Darstellung/Adresse). Die frühere Leiste „Alles“
    (`ALLES_EINTRAEGE`/`ALLES_GRUPPEN`) gibt es nicht mehr.
  - **Kopf** (`components/os/Kopf.tsx`): Schalter Privat · Business (`wechselZiel`: Gegenstück in der neuen Wahl, schon da → stehen bleiben, sonst deren Heute; die Fokus-Seite
    bleibt stehen und folgt dem Schalter, `KOPF_SEITEN`; am Handy kompakt) · Suche (⌘K) · Glocke · Fokus-Knopf (öffnet `/os/fokus`; läuft ein Fokus: Uhr, Klick beendet).
    Kein Score, kein Index-Schalter, keine Heute/Inbox/Kalender-Knöpfe.
  - **Leiste** (`components/os/Leiste.tsx`): nur die Punkte des aktiven Space, `leisteFuer(space)` in `lib/make-one/spaces.ts` (≤ 12): Heute · Inbox · Kalender · Aufgaben ·
    Planung (nur Planung: Tag · Woche · Monat · Quartal · Jahr & Ziele · Routinen · Kapazität) · Finanzen · Privat: Gesundheit · Familie (Kontakte `/os/menschen` seit 22.10. als Punkt im Werkzeug Familie,
    kein eigener Leistenpunkt) | Business: Markttraktion · Produkte & Mandate · Unternehmen · ZOE. **Business hat keinen Kontakte-Punkt mehr** (Entscheidung 10.10.): die Kartei liegt in
    Markttraktion › Kontakte & Firmen. Unten Einstellungen (`/os/system`), „Problem oder Idee melden“, Konto. Handy unten: siehe Mechanik (fünf Einträge). `SpaceEintrag.passt`
    legt den Space fest, `auch` hebt nur hervor (gemeinsame Seiten), Muster `=/os` = genau die Startseite; `zeitId` hält den Zeitmessungs-Schlüssel bei Umbenennung
    (Planung = `ziele-planung`, Produkte & Mandate = `mandate`).
  - **Unterbereiche:** ZOE-Reiter (`components/os/ZoeReiter.tsx`, `ZOE_BEREICH`: Freigaben · Agenten · Loops · Brain · Empfang) auf allen ZOE-Seiten inkl.
    Research/Content/Meeting/Board/Prospecting (erreichbar über ZOE › Agenten). Fokus · Kompass · Wachstum sind seit 10.10. die Fokus-Seite oben rechts (Abschnitt „Fokus-Steuerung“),
    nicht mehr Reiter der `PlanerLeiste`. „Produkte & Mandate“ (`/os/mandate`: Mandate · Produkte · Fulfillment) und „Unternehmen“ (`/os/unternehmen`) sind seit 10.10. zwei
    getrennte Punkte (Abschnitte „Produkte & Mandate · Leistungstreppe …“, „Fulfillment“, „Gesellschafts-Register“); die frühere Seite „Mandate & Unternehmen“ gibt es nicht mehr.
  - **Einstellungen** (`/os/system`, Titel „Einstellungen“; bis 08.10. „System“ — Texte verweisen nur noch auf „Einstellungen › …“): Gruppen nur in `lib/make-one/einstellungen.ts`
    (`EINSTELLUNGEN_GRUPPEN`: Konto & Sicherheit · Bedienung (seit 10.10., je Gerät) · Verbindungen · Daten & Datenschutz · Betrieb) — jede Seite genau einmal, keine ZOE-Dinge.
  - **Schnellsuche:** alle Seiten in `lib/make-one/seiten.ts` (`SEITEN_SUCHE`) — jede neue Seite dort eintragen. Namen: „Finanzen“ (nicht
    „Zahlen“), „Brain“ (Adresse `/os/wissen`).
  - Wächter `tests/aufraeumen-etappe1.test.ts` (≤ 12 je Space, jede Seite unter app/os erreichbar und in der Suche, Einstellungen ohne Doppel,
    alte Adressen leiten weiter, keine verdeckte Seite, Kopf schlank), `tests/spaces.test.ts`.
- Kontakte privat: `/os/menschen` (Familie › Kontakte). Schnellsuche: ZOE-Agenten-Seiten (Research … Prospecting) ohne Space — in beiden vorgeschlagen. Postfächer → Bereich je Postfach im Register `postfaecher--<person>` (Inbox 2, serverseitig gefiltert),
  Kalender → Space in den Kalender-Einstellungen (`lib/kalender/space.ts`, client-sicher).
- Neue Bereiche: Space aus der Adresse lesen (`useSpace().ausAdresse`), nie stumm mischen; Adressen in `lib/wege.ts` eintragen;
  neue Seite in `lib/make-one/spaces.ts` (Leisten-Punkt `passt`/`auch`, nur wenn wirklich nötig — höchstens zwölf) bzw. als Unterreiter
  anschließen und IMMER in `lib/make-one/seiten.ts`. Keine Weiterleitung in `next.config.mjs` darf eine echte Seite verdecken.
- **Sicht Business zeigt nie Privat-Themen, Sicht Privat keine reinen Business-Themen (10.10., Branch `sweep-bereiche`; UPDATES.md; Wächter
  `tests/sicht-business-privat.test.ts` — ALLE lesenden Routen mit `?space=business|privat`, neue fallen automatisch darunter).** Entscheidung 10.10.:
  „Business-Themen sind Business-Themen und Privat Privat — wir haben im Business-Bereich keinen Bereich, der Familie und Partnerschaft heißt.“
  - Die Oberfläche schickt den Bereich des Kopf-Schalters bzw. der Seite als `?space=`; gelesen NUR über `sichtDerAnfrage`/`sichtAus`
    (`lib/zugang/sicht-bereich.ts`). Eine Route mit Inhalten beider Bereiche filtert damit SELBST an ihrer vorhandenen Filterstelle (`nurBereichDerSicht`/
    `aufgabenNurBereich`, `nurBereich`/`zieleDateiNurBereich`, `bildFuerSicht`, `anstehendFuerSpace`, `meldungenSicht`, `imBereich`, `nurSpaceDerSicht`,
    `spaceVonKalender` …); ohne `?space=` wie bisher (globale Zustände wie TasksContext brauchen den ganzen Bestand für den Schreibweg).
  - Routen NUR eines Bereichs (Familie, Gesundheit, Haushalt, Privat-Index, Ernährung, Sport, WHOOP · Markttraktion, Heads, Netzwerken, Business-Index,
    Gesellschaften …) stehen in `ROUTEN_BEREICH` — die Middleware antwortet mit `?space=` des anderen Bereichs 403 (`andererBereich`). Neue Route: dort
    eintragen ODER mit `?space=` filtern; Ausnahmen (nur Exporte/Auskünfte) in `BEIDE_GEWOLLT` des Wächters, nie eine Ansicht.
  - Flächen (Heute …): welches Widget in welche Sicht gehört, steht NUR in `lib/flaeche/sicht.ts` (`widgetSicht`, `widgetPasst`, `widgetSpace`) — Katalog,
    Standard und gespeicherte Layouts (Server: GET filtert, PUT lehnt ab). Ein neutrales Widget liest auf einer Fläche mit Bereich IMMER deren Bereich.
  - Ein Termin des anderen Bereichs erscheint höchstens als „Belegt“ (`alsBelegt`, `/api/kalender?…&belegt=1`); ein ZOE-Thread des anderen Bereichs wird nie
    fortgesetzt (`zoeFadenFuer(…, { sicht })`); ZOE in einer Sicht bekommt Familie/Körper/Haushalt bzw. Markttraktion gar nicht (`lageFuerSicht`) und nur die
    Aufgaben/Jahresziele/Fokus des Bereichs (`promptBrain(…, { sicht })`).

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
  mit Pfad), Tabelle (`tabelleZeilen` rekursiv), Suche (Treffer in der Tiefe holt die Hauptaufgabe; Überblick-Suche zeigt „in Pfad“). **ZOE:** `create_task`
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
  Massen-Wache wie bisher, Änderungsprotokoll ohne Werte. `/api/tasks/create` (ZOE, Meeting, Tageslauf): Haushalt oder Systemlauf, `spaceId`/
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
  übernommen, nie Kommentare/Verlauf/ZOE/Abhängigkeiten/eigener Status), Serie = `serieId` (erste Kennung; alt `vorlageId` „serie:…“ übersetzt die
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
    nehmen die Systemsicht. `ladeAufgabenUngefiltert` nur für Läufe, die je Aufgabe selbst filtern (ZOE-Lauf im Namen der Auftraggeberin). Schreiben
    (auch löschen, Unteraufgabe darunter) auf eine fremde „nur ich“-Aufgabe → 404; auf „nur ich“ stellen nur die Anlegerin; „nur ich“ nennt keine andere
    Person (Zuständig/Beteiligte/Wechsel → 400). Meldungen nie über Aufgaben, die die Empfängerin nicht sehen darf.
  - **Eine Verantwortliche + Beteiligte** (`assignee` = eine Person des Haushalts, sonst 400; `beteiligte[]`): „both“ löst `lib/aufgaben/zustaendig.ts`
    `beideAufloesen` auf (Anlegerin → Verlauf „angelegt“ → Schreiberin → letzte Schreiberin → sonst erste Person + Hinweis im Log) — in der Übernahme
    (`uebernehmen(roh, orgs, personen)`, Personen = `haushaltsSpeicher()`, Inhaber zuerst) UND beim Schreiben. „Meine“ = verantwortlich, Filter/Kachel
    „beteiligt“ zusätzlich; Meldung an neu Beteiligte. Übernahme-Version 2 (`UMBAU_VERSION`, Archiv `tasks-vor-umbau-v2-<zeit>` einmal).
  - **„Abgebrochen“** (`cancelled`, Grundstatus + `basis` eigener Status): `istAbgeschlossen`/`istOffen` (struktur.ts) — nicht offen, nicht erledigt
    (Fortschritt/Quote ohne), gibt Wartende NICHT frei (`wartetAuf` wartet weiter), keine Folgeinstanz, keine Glocke.
  - **Server-Felder** (`serverFelder` in speicher.ts): `createdAt` nur beim Anlegen, `updatedAt` nur bei echter Änderung, `completedAt` beim Übergang nach
    „erledigt“ (Server-Zeit), `angelegtVon`, `zoe.status` per PATCH nur unverändert (Änderung nur `aufgabenAendern(…, { zoeStatus: true })` = ZOE-Wege).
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
    auf „Y““ statt „überfällig“; Flächen-Widget und ZOE-Auftrag nennen, worauf gewartet wird. Zuweisungen je Absender und Schreibvorgang gebündelt (#42).
  - **Kommentare weich** (`entfernt: { am, von }`, nur eigene; Anzeige „Kommentar entfernt“). Sortierung `nachReihe` = (sortOrder, createdAt, id).
    GET `/api/state/tasks` mit ETag/304 (Stand tasks/crm/ordnung/konten + Person + Papierkorb). Tests `tests/aufgaben-t1-{modell,server}.test.ts`.
- **Paket T2 (29.09., Oberfläche + ZOE-Freigabe + CRM-Einheit + „Neu anfangen“):**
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
  - **ZOE-Freigabe:** Vorschlag trägt `eingabe._stand` (Status/Deadline beim Vorschlag) und `_charge` (je Lauf); Freigabe → 409 mit `diff` statt
    Überschreiben (`standAbweichung`), „trotzdem“ nur ausdrücklich; Häkchen je Feld (`FreigabeFelder`, `nurGewaehlt`); Deadline nur echter Tag ≥ heute;
    Sammelfreigabe nur `risikoarm` (nur Notiz/Unteraufgaben), mit Charge `_sammel`; „Charge rückgängig“ `lib/zoe/aufgaben-charge.ts` (nur was noch den
    freigegebenen Wert trägt). „_“-Schlüssel nie vom Browser.
  - **Follow-up = Aufgabe:** CRM „Aufgabe anlegen“ legt eine Aufgabe mit `bezug` an; Abgleich beidseitig idempotent (`lib/crm/followup-aufgabe.ts`,
    eingehängt nach jedem Schreiben in speicher.ts bzw. in `/api/crm/followup` erledigen); Follow-up › Fällig zeigt Aufgaben mit CRM-Bezug mit an.
    Nach jedem Schreiben ziehen Dateien umgezogener Aufgaben ihren Bereich mit (`lib/aufgaben/umzug-dateien.ts`).
  - **Export:** `GET /api/aufgaben/export` (Sichtfilter der Person, Papierkorb/Archiv mit Marke, Dateiliste ohne Inhalte), rein `lib/aufgaben/export.ts`
    (`exportBauen`/`exportEinlesen`). Vorlagen: `gruppeIndex`, `versatzArt: 'werktage'` (NRW), `version` → `vorlageVersion`.
    Tests `tests/{neustart,zoe-freigabe-t2,followup-aufgabe,aufgaben-export,aufgaben-vorlagen-t2,aufgaben-umzug-t2}.test.ts`.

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
- **Werkzeuge** `web_lesen`/`fall_unterlagen`/`dossier_teile` nur im Analyse-Handler (nie ZOE, nie Heads), mit Vertrag; ZOE liest über `fulfillment_lage` (Personenteil nur
  mit `mitPersonen` + Zugang, Leseteil nie). KI ehrlich: Unternehmen ['crm','web'], A2/AP/A11–A13 ['crm'], A4 ['crm','web'] ohne Pseudonym, Zweck `fulfillment-a4-personen`.
- **Personenteil getrennt** (`fulfillment-personen--<h>`): Karten nur aus einem bestätigten A4-Lauf (Status Entwurf, Funktion aus F1), Route `/api/fulfillment/personen` mit
  `personenteilZugang` + Lese-Protokoll „personenrecherche“ (auch `dossier_teile` für A11–A13 über `leseZugriffLauf`); die Dossier-Antwort trägt nie Namen (`sicht.ts`).
  A4 und A11–A13 (`PERSONEN_AGENTEN`) sowie eine EIGENE Tiefenbericht-Frage (`tiefenberichtFrageGrund`: Negativliste, Kartennamen → 400) nur mit `personenteilErlaubt`
  (sonst 403); Entwürfe von A11–A13 an Konten ohne Recht nur als Zähler; `namenErsetzen` auch Anrede/Titel, ohne Umlaute und Nachname allein. Art.-14-Uhr (`dsgvo.ts`, verknüpfter CRM-Kontakt informiert →
  gilt als gegeben, `mitKontaktArt14`), Löschfrist Mandatsende + Frist `fulfillment-personen` (Vermerk nur Anzahl). F2 nur mit bestandener Prüfung (`pruefen.ts`);
  Datenschutz-Befunde nie überstimmbar.
- **Tiefenbericht** nur als Leseteil der auslösenden Person: gelesen AUSSCHLIESSLICH über `lib/ki/leseteil.ts` in `app/api/fulfillment/dossier/leseteil` (Wächter: kein Modul
  unter lib/fulfillment/** importiert ihn); nie an Agenten, Synthese, Brain, Suche, ZOE.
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
  (Muster „Vertriebs-Huddle mit Zahlenrunde“). ZOE `fulfillment_lage` mit `mitPersonen` steht im Lese-Protokoll („personenrecherche“, `leseZugriffLauf`).
- **Mandats-Ziele als Text bleiben erhalten:** `lib/crm/mandat-ziele.ts` ist die EINE Stelle — Texte werden als `{ id: 'z<i>', text }` gelesen (dieselbe Kennung, die der Säuberer immer vergab), Objekte bit-gleich wie bisher;
  der CRM-Säuberer des Standes `a063e73a` hätte Text-Ziele beim ersten Fulfillment-Schreiben am Mandat verworfen. Alle Fulfillment-Leser lesen darüber; Rückweg: der alte Stand liest Objekte.
- Offen: die Willkommensmail-Vorlage prüft `fuerKundenFrei` nicht (sie wird vor dem Senden gelesen); `components/os/fulfillment/KommtMit.tsx` ist ungenutzt (C0-Platzhalter). Mail-Spiegel-Leser für Modelle schwärzen Kunden-Link-Tokens mit `tokenSchwaerzen` (zoe-sicht, Entwurf).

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
  Aufgabe, Glocke, Telegram, ZOE, Heads, Agenten/Skills) = ein Eintrag; Werkzeugklasse aus `lib/werkzeuge/vertrag.ts` (nie doppelt). Neue Anbindung = neuer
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
  `useMandatAnlegen(null)`); ZOE `mandat_anlegen` nimmt `start` aus dem Vorschlag, sonst `startVorschlag` beim Klick; „+ Mandat“ (`mandatEntwurf`) hat ein Feld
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
  „Mo–Fr“ zählt Feiertage mit wie der Takt der Heads; `nachMorgenlauf` = `nachMorgenlaufOffen` (lib/zoe/takt.ts, EINE Regel mit dem Takt); `stundeAus` = die Stunde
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

## Werkzeug-Muster — jeder große Bereich ein eigenes Werkzeug (22.10., Branch `werkzeuge`, nur lokal)
Kevin 22.10.: „Wenn ich Prozesse aufmache, kommt im Grunde ein neues Tool — wie bei Miro. Genauso bei Markttraktion wie bei HubSpot … dann bekommt jeder Bereich
mehr Power“ — „Innerhalb der Maske auf jeden Fall einen Pfeil oben rechts, der diesen Bereich einfach als Ganzes macht.“ Prozesse ist das erste Werkzeug (Miro-Art),
Markttraktion das zweite (HubSpot-Art, Gruppen-Überschriften im Menü); seit 22.10. abends auch Produkte & Mandate, Unternehmen, Finanzen und Planung (Gruppe A)
sowie Kalender, Inbox, Aufgaben, Gesundheit, Familie und ZOE (Gruppe B) — zwölf Werkzeuge in `WERKZEUGE`.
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
- **ZOE** (`ZOE_WERKZEUG`, Privat + Business): Freigaben · Agenten · Agenten-Werkzeuge (Research · Content · Meeting · Board · Prospecting) · Loops · Brain · Fuß Empfang
  (`/zoe`); ersetzt die Reiterzeile `ZoeReiter` (gelöscht), `ZOE_BEREICH` bleibt als Liste für die Wächter. Kein „Automationen & Head“.

## Social — Kanäle, Folgen, Lernschleife (26.10., Branch `social-modul`, nur lokal; Plan `SOCIAL_PLAN.md`, Material `social/phase0/`)
Kevin 26.10.: „Ein Agent, der unser Social Media aufbaut und verwaltet … dass wir Reichweite aufbauen.“ Entscheidungen: drei Kanäle (Persönlichkeit DE,
Start-up DE, KI EN offen KI-geführt), Absender Fokus Innovation, Autonomie **Stufe 2 „selbstständig mit Leitplanken“**. Ort: Markttraktion › Marketing ›
Social (`?s=marketing&a=social`, `WEG.marketing('social')`) — kein eigener Hub-Punkt (Menü hat Kevins Höchstzahl zwölf).
- **EIN Bestand** `social--<haushalt>` (Haushalt des Inhabers, Business, Speicher-Register): Kanäle (Markenprofil, Persona, Leitplanken), Serienformate,
  Folgen (Skript, Hooks, Quellen, KI-Inhalt, Status), Veröffentlichungen, Messungen. Schreiben NUR über Einzel-Schritte `SocialOp` (lib/social/daten.ts) mit
  Stand (409), Grenzen 413, Server-Felder (geändert/freigegeben von, Kennungen, Messungen im Eintrag) nie aus dem Browser; Format-Inhalt geändert → Freigabe weg;
  Not-Aus nur über den eigenen Schritt; veröffentlichte Folgen mit Zahlen nur verwerfen, nie löschen. Route `/api/social` (GET/PATCH/POST Import), Klasse
  `modul:markttraktion`, `?space=privat` → 400, Schreiben nur per Sitzung (Dienstweg 403).
- **Prüfer** (lib/social/pruefer.ts, Regelwerk ohne Modell): `stopp` (Platzhalter `{{…}}`, kein Hook, „sagen wir nie“, KI-Persona behauptet Gefühl/Bewusstsein,
  Wiederholung ≥ 50 % Ähnlichkeit zu den letzten 20) · `mensch` (Beratung Gesundheit/Geld/Recht, Angebot/Preis, Zahlen ohne Quelle, Länge) · `hinweis` (KI-Label, CTA).
- **Leitplanken-Entscheidung NUR `autonomieFuer`** (lib/social/autonomie.ts): selbst nur bei Stufe 2 + Kanal aktiv + kein Not-Aus + freigegebenes Format + Prüfung
  ohne Stopp/Person + unter dem Tageslimit; sonst Stapel mit Grund oder gesperrt. **Jeder künftige Veröffentlichungs-Weg (Plattform-API, Scheduler, ZOE) fragt nur dort.**
  Veröffentlicht wird nur über die Automatik (unten, seit 27.10.) und nur mit einer Plattform-Verbindung — die Ausnahme von Regel 3 greift erst damit.
- **Analyse** (lib/social/analyse.ts): nur echte Messungen (jüngste je Plattform), Wirkung = geometrisches Mittel der Verhältnisse zum Kanal-Median (Aufrufe doppelt),
  Urteile mehr-davon/hook/kuerzen/streichen erst ab 5 Folgen mit Zahlen (absolute Signale sofort), Schwellen `START_SCHWELLEN` sind Startannahmen; Hook-Vergleich nur
  als Tendenz. Nie Viralität versprechen. **Import** (lib/social/csv.ts): Plattform-Export → Vorschau → übernehmen, Zuordnung über Link, sonst eindeutigen Titel, nie raten;
  „Engaged views“ vor „Views“.
- **Nicht hier:** Kommentare/DMs Dritter (kommen mit der Plattform-Anbindung in einen eigenen Bestand mit Register, Art. 15/17, Löschfrist, Art. 50 KI-VO-Hinweis);
  KI-Aufrufe (dann über `askText` mit `ki: {…}`, Kategorie neu). Konto löschen: Speichername → „[gelöscht]“ (`socialOhnePerson`, Export `socialEintraegeVon`).
- Tests `tests/social-kern.test.ts`, `tests/social-route.test.ts`; Demo-Saat Abschnitt 3b2 (erfundener KI-Kanal „NOVA (Beispiel)“).
- **Kontotypen, Ziele, Vorlagen (27.10., Kevin: „überall anders nutzen … Faceless, unsere Personenmarken, die Firmenaccounts“; Belege `social/07_beispiele-kontotypen.md`):**
  `SocialKanal.art` = faceless (fehlt = faceless) · person (`person` = Speichername eines Kontos im Haushalt) · firma; `gesellschaft` = Absender/Impressum (nur Business —
  Privat-Einheit 400, unbekannte 400, Liste `schreibUmfeld` in server.ts). **Personenmarke: nur die Person selbst** gibt Formate frei, schaltet Stufe 2 ein, stellt auf
  „nur ich“ (`sichtbarkeit: 'person'`) → sonst 403; ein eigenes Erlebnis („ich habe …“) hält der Prüfer an, bis SIE die Folge freigibt (`erlebnis`). **Sicht serverseitig:**
  `kanalSichtbar`/`socialFuerPerson` (daten.ts) — EINE Regel für GET, Lage, PATCH (fremd → 404) und Import (404); Wächter in `tests/social-kontotypen.test.ts` und
  `tests/social-route.test.ts`. **Folgen-Freigabe** stempelt der Server (Status „Freigegeben“ → `freigegebenAm/Von`), jede Inhaltsänderung nimmt sie zurück; Weg
  `bereit` = von einer Person freigegeben (außer `BLEIBT_NACH_FREIGABE`: erlebnis, personen). Folge: `personenImBild` (offen → Person nötig, KUG § 22), `werbung`.
  Formate: `art` video/karussell/text/bild (Länge nur bei Video). **Einrichtung** `kanalPruefen` (Firma ohne Absender, Marke ohne Person, KI-Bio ohne KI-Hinweis bremsen Stufe 2).
  **Ziele** (lib/social/ziele.ts, rein): follower/aufrufe mit Linie (Startwert NUR vom Server), posts-woche/halte3s/shares-je-tsd laufend; nur aus eingetragenen Zahlen
  (`KontoStand` je Plattform und Tag, op `kontostand`), sonst „ohne Daten“. **Vorlagen** (lib/social/vorlagen.ts, op `vorlage`: Kanal + Formate + Ziel-Vorschläge mit
  Wert in EINEM Schritt) — nur neutrale Muster, nie Namen/Firmen (Wächter im Test). LinkedIn ist Plattform (CSV „Impressions“ = Aufrufe).
- **Automatik (27.10., Kevin: „bau tiefer und besser — es soll voll automatisiert laufen“; Fakten `research/social/FAKTEN_VEROEFFENTLICHEN.md`, UPDATES.md 27.10.):**
  Die Ausnahme von Regel 3 (Stufe 2) greift jetzt — **hinaus geht nur so:** Takt (`lib/social/takt.ts`) → `socialVeroeffentlichenLauf` → je Folge und Plattform `postPlan`
  (lib/social/veroeffentlichen.ts, DIESELBE Regel für Anzeige „Automatik“ und Lauf) mit `autonomieFuer` + Prüfer, Not-Aus/„Head aus“ des Head of Marketing (`headAngehalten`),
  aktive Verbindung, Anbieter `kann`, Termin erreicht und ≤ 12 h zu spät (nie still nachholen). Vor dem Senden belegt `post-start` die Plattform (409 = nicht doppelt);
  keine Antwort → `unklar`, nie automatisch wiederholen (nur `versuch-loesen` per Klick). **Server-Schritte** `entwurf`/`post-start|ok|fehler` nur mit `system` (Browser 403,
  `NUR_SYSTEM_OPS`), Stempel `AGENT_STEMPEL` (`socialSystemSchreiben`). **Redaktions-Agent** (`lib/social/agent-server.ts`): freie Plätze NUR aus `planLuecken` (lib/social/plan.ts:
  Tage × Uhrzeit, ≤ `proWoche` je Woche inkl. Geplantem, nie < 90 Min. vor dem Termin, Format freigegeben zuerst, Säulen rotieren), ein Modellaufruf je Platz ohne Werkzeuge
  (`REDAKTION_SYSTEM`, nur eigene Daten im `<daten>`-Rahmen, keine Zahlen/Beratung/erfundenen Erlebnisse — Personenmarke: `{{Erlebnis: …}}` → Stopp), `ki: { lauf, person, ['crm'] }`,
  `laufSperre(person, 'marketing')`; eingeplant nur, wenn `autonomieFuer` „selbst“ sagt — geprüft gegen den Stand NACH jedem geschriebenen Entwurf (Wiederholung!), sonst Entwurf +
  EINE neutrale Glocke. Ohne KI: nichts geschrieben, Grund im Lauf-Stand (`social-lauf--<haushalt>`). **Anbieter** (`lib/social/anbieter/`): EINE Schnittstelle `SocialAnbieter`
  (kann · posten · messen); `linkedin` = Person über Share on LinkedIn (`/rest/posts`, `LinkedIn-Version` aus `LINKEDIN_VERSION`/Vorgabe, Karussell → PDF `karussell-pdf.ts` über die
  Documents-API, Token 60 Tage ohne Refresh → Glocke 7 Tage vorher, keine Zahlen ohne Antrag); `probe` NUR mit `MAKE_OS_DEMO=1`/Tests (`probeErlaubt`). Neue Plattform = neuer Anbieter
  + Eintrag in `anbieterFuer`, Fakten nur aus offizieller Doku. **Verbindungen** `social-verbindungen--<haushalt>` (lib/social/verbindungen.ts): eine je Kanal + Plattform, Token nur
  serverseitig (`verbindungSicht` ohne `geheim` — Wächter „kein Token in der Antwort“), Personenmarke verbindet nur die Person (403), fremde „nur ich“-Kanäle samt Verbindung 404/unsichtbar,
  Konto löschen entfernt die Verbindungen, die die Person angelegt hat. LinkedIn-Anmeldung: `linkedinStart`/`linkedinAbschliessen` (state einmalig, 15 Min., je Person, nennt den Kanal),
  Rückruf `/api/social/linkedin/rueckruf` (Cross-Site-Ausnahme `LINKEDIN_RUECKRUF`), Umgebung nur über `deploy/linkedin-verbinden.sh`. Tests `tests/social-automatik.test.ts`.
- **Malin-Paket (28.10., Kevin: „Malin muss alles machen können — Reels schneiden, erstellen lassen, planen“; UPDATES.md 28.10.):**
  **Medien am Beitrag:** `SocialFolge.medien` = NUR Kennungen `md-…` der EINEN Medien-Ablage (Business, ≤ 20, 413), Lese-Form `SocialMedium` nur über `socialMedienLesen`
  (lib/social/medien.ts — nie Kataloge roh); ob es raus darf, entscheidet die Ablage (`wirksamerStatus` + Kanal „social“) → Prüfer-Befunde `medienBefunde` (stopp), Prüfer-Kontext
  `medien`. Medienwechsel nimmt die Freigabe des Beitrags zurück (`folgeInhalt`). **Instagram** (`lib/social/anbieter/instagram.ts`, Instagram Login, Graph `igGraph`): was geht NUR
  über `instagramMedien` (Bild = 1 JPEG, Reel = 1 Werkstatt-Video, Karussell 2–20, kein Text); Container → `status_code` → `media_publish`; Video wartet über Läufe: `PostErgebnis`
  `{ ok: 'warten' }` → Server-Schritt `post-warten` (`PostVersuch.warten`, nie ein Token) → `weiter`; ein „läuft“ ohne Zwischenstand > 15 Min. → „unklar“ (`LAEUFT_MAX_MIN`);
  KI-Inhalt → `is_ai_generated`; Token verlängert `erneuern` (≥ 24 h alt, ≤ 7 Tage Rest); Rückruf `/api/social/instagram/rueckruf` (Cross-Site-Ausnahme `INSTAGRAM_RUECKRUF`),
  Umgebung nur über `deploy/instagram-verbinden.sh`. **Öffentlicher Medien-Link** (lib/social/medien-link.ts): `/api/social/medien/sm-<32 hex>(.jpg|.mp4)` (Middleware
  `SOCIAL_MEDIEN_LINK`, nur GET/HEAD, Register `offen`), Token je Versuch, nur Fingerabdruck in `social-medien-links`, 60 Min., liefert nur, solange das Medium für Social frei
  ist — gleiche 404 für alles andere. Neue Plattform, die selbst abholt: denselben Link nehmen, nie einen zweiten öffentlichen Weg. **Reel-Werkstatt** (`lib/social/werkstatt/`):
  Regeln rein in `regeln.ts` (Zeitachse `untertitelZeilen`, ASS `assDatei` — `assText` lässt keine Override-Blöcke durch, ffmpeg-Argumente `reelArgumente`/`bildArgumente` nur mit
  sicheren Pfaden, `werkstattPruefen`, `whisperSegmente`); Transkripte je QUELLE sind die EINE Wahrheit der Untertitel (korrigiert wird dort); Werkzeuge nur über `werkzeuge.ts`
  (`ausfuehren`: keine Shell, Priorität 15, Zeitlimit; `imArbeitsordner`: 0700, IMMER gelöscht); Arbeit (Transkript/Render) EIN Lauf zur Zeit im App-Prozess (`werkstattAnstossen`
  von Route und Takt); Ergebnis NUR über `schnittMediumAblegen` (lib/medien/schnitt-ablage.ts: neues Medium, `abgeleitetVon.art = 'schnitt'` + `quellen`, Personen/Einwilligungen
  aller Quellen mit, strengste „erkennbare Personen“, Freigabe „intern“) und am Beitrag über den Server-Schritt `medien-setzen` (Freigabe fällt zurück). KI-Schnittvorschlag
  (`vorschlag.ts`): Quellen als Q1…Qn, Transkript in `fremd()`, Ergebnis nur aus vorhandenen Quellen, übernommen nur per Klick. ffmpeg/whisper.cpp im Bild (Dockerfile, festgenagelter
  Commit, GGML_NATIVE/OPENMP aus), Modell in `/modelle/whisper` (`deploy/whisper-modell.sh`), `MAKE_OS_APP_MEM` (compose). **Kommentare & DMs** (`lib/social/community.ts`,
  `/api/social/community`): Abholen alle 15 Min. (nur mit Instagram-Verbindung), Spiegel `social-community--<haushalt>` (180 Tage, Art. 17 über person-weitere), Antworten NUR per
  Klick (`antwortenErlaubt`: Not-Aus „Antworten“, Tageslimits, Personenmarke nur die Person; `antwortTextPruefen`; DM nur im 24-h-Fenster), ZOE-Vorschlag mit `fremd()`.
  Noch NICHT im Inbox-Strom (bewusst, eigener Schritt). Tests `tests/social-instagram.test.ts` (Meta/ffmpeg/whisper/Ablage nachgebaut).
  **Teil 2:** Kalender rein in `lib/social/kalender.ts` (`kalenderTage`, `kalenderEintraege`, Farbe `tonVon` aus den Post-Schritten) — Umplanen = normale Folgen-Änderung
  (`geplantAm`/`geplantUm`, Freigabe bleibt). `SocialFolge.beschriftung` ist der Post-Text (`postText`: Beschriftung vor Skript + Aufruf), Prüfer stoppt > 30 Hashtags.
  **Auto-Reel** (`lib/social/werkstatt/auto.ts`): Scan alle 30 Min. (`plan.autoReel` + `plan.rohAlbum`, ≤ 2 je Lauf, Videos ≤ 14 Tage, noch in keinem Auftrag) →
  `WerkstattAuftrag.auto.schritt` transkript → schnitt (KI-Vorschlag im HINTERGRUND, `laufSperre` Marketing; ohne KI der Anfang ≤ 60 s) → render → beitrag (Server-Schritt
  `entwurf` im nächsten freien Platz, Reel + Hook + Beschriftung, Entwurf) → fertig; Schritte nur in `autoWeiter` am Ende jedes Werkstatt-Laufs. Nie selbst freigeben.
  Beste Zeiten rein in `lib/social/zeiten.ts` (Median der eigenen Aufrufe je Wochentag/Stunde, ab 8 Beiträgen, je Feld ≥ 2). Community-Antworten über die Probe (Demo)
  speichern nur lokal.
  **Teil 3 — Antwort-Agent** (`lib/social/community-agent.ts`, Fakten `research/social/FAKTEN_AUTO_KOMMENTARE.md`): `SocialKanal.community` (`CommunityEinstellung`,
  `communityAus`/`communityVon`, Vorgabe `COMMUNITY_VORGABE` = vorschlag); Auto NUR über `autoGrund` (Modus, Not-Aus, DMs nur `dmsAuto` + 24 h, Klasse `frage`/`freundlich` aus
  `antwortKlasse`, Tageslimit, `ABSTAND_SEK`) + `zuAehnlich` (letzte 30 eigene Antworten, ≥ 0,6) + `antwortTextPruefen`; Offenlegung `mitHinweis` (erste Auto-DM: Satz, Kommentar:
  Zeichen); gesendet über `communityAntworten(…, durch = AGENT)`; alles andere → `CommunityDatei.entwuerfe[faden]` mit Grund. Lauf nach dem Abholen im Takt (Hintergrund-KI,
  `laufSperre` Marketing, ≤ `LAUF_MAX`). Personenmarke: Auto nur die Person (Kanal-Regel 403). Bei ANDEREN nie automatisch: `fremdEntwurf` (Link nur `FREMD_LINK`, fremder Text
  nur gekapselt an die KI, nie gespeichert) + `fremdMarkieren`. Schreiber auf `social-community--*` IMMER mit `...cur` (sonst fallen Entwürfe/fremd weg).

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

## Netzwerken — Erfassen auf Veranstaltungen (02.10., nur lokal, Paket A)
- **Seite** `/os/netzwerken` (`WEG.netzwerken({ bericht? })`, `components/os/netzwerken/`): handyzuerst (Ziele ≥ 48 px, Eingaben 16 px gegen iOS-Zoom), „Heute bei“ (Event-Modus, `EventModus`), Reiter Erfassen (`Erfassen`: Karte → Schritt → Bestätigen) und Heute (`Heute`: Abendbericht + Danke-Mails), Knopf „Meine Karte (QR)“ → `/os/netzwerken/karte` (baut Paket B). Warteschlangen-Streifen über allem.
- **Eine Stelle je Aufgabe:** rein `lib/crm/netzwerken.ts` (Schritte, `erfassungPruefen`, `kenntWirSchon`, `firmaVorschlaege`, Danke-Entwurf, `berichtAus`), Server `lib/crm/netzwerken-server.ts` (`erfassungAusfuehren`, `dankeRausVermerken`, `freieVorschlaege`), Route `app/api/netzwerken` (GET Personen/`?frei=`, POST `erfassen`/`danke-raus`), Warteschlange `lib/netzwerken/warteschlange.ts`, Karte-Auslesen (aus) `lib/crm/netzwerken-karte.ts`. Nie neben diesen Stellen eine zweite Dublettenprüfung, Erfassungslogik oder Offline-Warteschlange bauen.
- **Idempotenz ist Pflicht:** die Kennung der Erfassung (UUID, im Browser) ist Schlüssel für alles (`c-<UUID>` Kontakt, `t-…` Teilnahme, `fu-…` Follow-up, `nw-…` Aufgabe, `ch-nw-…` Deal „Vermittlung“ (`dealAnlegen` mit fester `id`), `t-nwm-…` Make.One-Vormerkung, `ang-nw-…` Angebots-Entwurf, `makeos-t-nw-…` Termin-UID); jeder Schritt prüft „schon da?“ und wird im Journal `netzwerken-erfassungen--<haushalt>` abgehakt. Neue Schritte nur so einhängen (Test: Abbruch vor/nach jedem Schritt).
- **Recht:** Visitenkarte = KEINE Einwilligung → nie ein Eintrag in `einwilligungen` (würde die Ampel grün schalten), Vermerk im Verlauf; Danke-Mail nur als Entwurf, nur `mailto:` per Einzelklick, nie Werbung; Art. 18 → 409 bzw. nie in Berichten/Danke-Listen; Dienstweg darf nie erfassen (403, auch mit Person); `zuständig` nur aus dem Haushalt.
- **Teilnahme.netzwerken** (`NetzwerkenAngabe`, gesäubert in `speicher.ts` `zusatz` — ohne diese Zeile fiele sie bei jedem Speichern weg) trägt Schritt, Zuständigkeit, Info, Termin und den Danke-Stand; Abendbericht und Danke-Mails lesen NUR sie. `Anstehend.danke` → Glocke („n Danke-Mails bereit“, Art `danke`, abgeleitet) und Heute; die gespeicherte Meldungsart `netzwerken` (Bezug `netzwerken` = Erfassungs-Kennung) zeigt `NetzwerkenPopup` einmal (`useGlockenSicht`, kein zweiter Abruf).
- **Dateien:** Fotos und Sprachnotizen über `ablegen` (verschlüsselt, `kontaktId`); Sprachnotiz-Typen nur serverseitig aus dem Inhalt (`SPRACHNOTIZ_TYPEN`, nicht im Upload der Oberfläche).
- Sichtprüfung am Handy (375 px): Produktionsbau (`MAKE_OS_DIST=.next-… next build` + `next start`) mit Test-Datenordner und gemocktem iCloud, bedient über headless Chrome (CDP); der Dev-Modus kompiliert unter Last jede Route minutenlang.
- **Korrekturen 03.10. (Branch `netz-fix`):**
  - *Warteschlange:* EINE je Browser (`geteilteWarteschlange`), gesendet vom `NetzwerkenSender` im /os-Rahmen (nicht mehr von der Seite); Seite und Leiste lesen nur (`beiAenderung`, `zaehler.ts`). 5xx → drei Versuche → „Fehler“, nie den Durchlauf abbrechen (nur Status 0/401/429); `teilweise` → „Ohne Termin abschließen“ (`ohneTermin`); `erfasstVon` ↔ Sitzung (409 `andere`). Neue Auslöser dürfen nicht doppelt zählen (`versucht` je `senden()`).
  - *Termin:* `terminAm`/`terminId` an der Teilnahme erst nach dem Kalender-Schritt; `ohneTermin` macht aus dem Schritt ein Follow-up (+1 Werktag). Nie einen Termin nennen, den es nicht gibt.
  - *Dubletten:* EINE Regel `zusammenfuehrung` (`lib/crm/netzwerken.ts`) für Firma-Schritt UND Kontakt-Schritt (sonst verwaiste Firmen); Telefon nur mit Nachname; `luekenFuellen` überschreibt nie. Labels: `Netzwerken`, `Dublette prüfen`, `Lead prüfen`.
  - *Leads:* `leadStellen` im Schritt `schritt` (vor dem Deal): neu → Kontaktiert, Qualifizieren → Qualifizierung, nie über Kein Fit/Ruht/SQL/Kunde, nie Firmen ohne Vertrieb.
  - *Kennzahlen:* Events mit `marke: Netzwerken` (`istNetzwerkenEvent`, `lib/crm/marke.ts`) bleiben aus allen Event-Kennzahlen/Scoreboard/Index; `netzwerkenZahlen` weist sie getrennt aus. Neue Event-Kennzahlen filtern dort ebenso.
  - *Links:* Server liefert feste Kennungen, `ergebnisLinks` baut daraus die Sprünge (Fertig-Seite, Abendbericht) — kein zweiter Linkbauer.
  - *Abmelden:* `vorAbmelden` (KontoView) — Karten-Cache und Warteschlange werden nur bei leerer Warteschlange gelöscht.
  - Karten-Route (`/api/netzwerken/karten`): Dienstweg 403.
- **Nachbesserung Prüfung 03.10. (Branch `netz-fix2`):** (1) **IndexedDB-Ausfall:** `ausfallsicher()` (`lib/netzwerken/warteschlange.ts`) legt bei gescheitertem Öffnen/Schreiben in den Arbeitsspeicher und sendet trotzdem; `Warteschlange.nurImArbeitsspeicher()` → Hinweis `NUR_RAM_HINWEIS` („Bitte Seite offen lassen, bis gesendet“) in Erfassen/Streifen; `indexedDB.open` hat 5 s Zeitgrenze (Safari). (2) **Netzwerken-Events** (`istNetzwerkenEvent`) sind aus Heads (`takt.ts`, `daten.ts`), ZOE `events_lage`, Make.One-Einladung (Server + `SchnellLeiste`/Erfassen-Auswahl) gefiltert. (3) **Art. 18 bei Dublette:** `trifftEingeschraenkte` (vor Firma/Kontakt und noch einmal im Schreibschritt) → 409 `eingeschraenkt`, nichts wird angelegt oder angehängt. (4) **Magic Bytes** in `erfassungPruefen` (`bildInhaltsTyp`/`sprachnotizTypErkennen`) vor dem ersten Schreiben → 415; Typ zählt aus dem Inhalt. (5) **SVG-Säuberer:** Entities zuerst auflösen (`entitiesAufloesen`), dann prüfen, dann neu maskieren; Ausgabe idempotent, Tags passend geschlossen, nach der Wurzel nichts mehr (`tests/netzwerken-svg-fuzz.test.ts`). (6) **Karten-Route** PATCH: 413 über `OPS_MAX × LOGO_MAX + 400 KB` (Header und gemessener Text). (7) **Kontakt-Kennung:** `istKontaktKennung` (`lib/kennung.ts`: neu `c-<uuid>` ODER alt) statt eigener Regex. (8) Kontakt ohne `aktivitaeten` → `?? []`. (9) MAKE-Blatt der Finanzplanung: Sachkosten der Selbstständigkeit ausgefiltert (`sachkostenDerMake`, `einmaligeKostenMake`). (10) Register-Kommentar zur Browser-Warteschlange (IndexedDB unverschlüsselt bis zum Senden).

## Events (besuchte Veranstaltungen) neben Make.One (03.10., nur lokal, Branch `events`)
- **Aufteilung:** Reiter **Events** (`Bereich` `besuche`, `components/os/crm/besuche/`) = Veranstaltungen, die wir BESUCHEN; Reiter **Make.One** (`event`, `components/os/crm/Events.tsx`) = unsere EIGENEN Abende. `events` bleibt der alte Name von
  Make.One (`aufloesen('events')` → `event`, Test) — den neuen Reiter nie `events` nennen. Ein Bestand: besuchte Events = Events mit `marke: Netzwerken` (`istBesuch`/`istNetzwerkenEvent`); Make.One filtert sie überall heraus (Liste, Nachfassen, Wirkung,
  Widget „Nächstes Event“, Heads, ZOE `events_lage`, Kennzahlen inkl. „Nachgefasst binnen 48 h“). Ein Link `?s=event&k=<besuchtes Event>` leitet in die Event-Akte um (`Markttraktion.tsx`) — Verweise von überall nur über `WEG.besuch(id)` (besuchte) bzw. `WEG.event(id)` (Make.One).
- **Eine Stelle je Aufgabe:** Form/Säuberung/Anmeldestand `lib/crm/besuche-form.ts` (kaum Abhängigkeiten, vom Säuberer geladen), Rechnungen `lib/crm/besuche.ts` (`besuchWirkung`, `besuchUrteil`, `besuchUebersicht`, `besuchJeKunde`, `besuchKennzahlen`,
  `heuteBeiAngebot`, `kundenExport`), Oberfläche `components/os/crm/besuche/*`, Server-Weg „An Kunden übergeben“ in `app/api/crm/events/route.ts`. Nie daneben eine zweite Wirkungs-/Export-Rechnung bauen.
- **Neue optionale Event-Felder** (alle in `zusatz('events')`, ohne diese Zeilen fielen sie bei jedem Speichern weg; Wächtertest `crm-saeuberer-waechter`): `fuer` (`{ art:'make' }` fehlt = MAKE; `{ art:'kunde', firmaId, mandatId? }`), `anmeldung`
  (geplant · angemeldet · abgesagt · besucht — fehlt er, abgeleitet aus `status`; setzen nur über `anmeldungPatch`, der `status` mitzieht), `wer` (Team-Kürzel), `link` (nur https), `zielpersonen` (Person ODER Firma, `getroffen`), `uebergaben`
  (Protokoll: Tag, Person, Anzahl). Kosten bleiben `kostenEuro` (Euro; `budgetSumme`), das Ziel bleibt `ziel` (der Standardtext `EVENT_ZIEL` gilt als „kein Ziel“). Grenzen `ZIELPERSONEN_MAX`/`UEBERGABEN_MAX`/`WER_MAX` → 413, nie kürzen.
- **Recht:** Zielpersonen: Art.-18-Personen kommen nie NEU auf die Liste (`personenSchranke`, Liste `events`), Art. 17/Zusammenführen/Art. 15 in `person-verweise.ts`; Firma mit Event (für wen/Zielfirma) → Löschsperre (`loeschSperren`). **Kontakte für Kunden gehören auch uns — MAKE
  ist eigener Verantwortlicher, die Übergabe ist eine Übermittlung (Art. 13/15/19), KEIN Auftrag** (seit 03.10. „netz-recht“, Abschnitt unten; `UEBERGABE_HINWEIS` statt des früheren AVV-Hinweises). `kundenExport`: nur Felder, nie Fotos/Sprachnotizen/Notizen/Kennungen, nie `ausgenommen` (Art. 18 + Werbesperre),
  Formel-Anfänge neutralisiert, Semikolon + BOM; Route nur mit Sitzung (Dienstweg 403), `kontakteFuerVerarbeitung({ mitEingeschraenkten: true })`, jede Übergabe im Protokoll.
- **Netzwerken:** „Heute bei“ = `heuteBeiAngebot` (Heute · nahe Tage · Rest über Suche); `eventNeu.fuer` geht mit, wenn das Event ohne Netz entstand; `EventWahl.fuer`; `?event=<id>` wählt vor (`WEG.netzwerken({ event })`); Erfassen bei einem „angemeldeten“ Event setzt es auf besucht.
- **Kalender:** kein neuer Weg — der vorhandene Spiegel (`events/Kalender.tsx` → `/api/kalender/spiegel`, `eventSoll`) gilt für jedes Event; die Akte zeigt denselben Knopf. Folgeschritt (nicht gebaut): Hinweis in der Glocke „Event ohne Termin“.
- Tests: `besuche-adresse`, `besuche-form`, `besuche-wirkung`, `besuche-route`. Doku: `UPDATES.md` › Events, `GO_LIVE_CHECKLISTE.md` › Rückweg.

## Fokus Innovation — Reihe unter Make.One + Event-Seite (03.10., nur lokal, Branch `fokus-innovation`)
- **Reihe** = drittes Merkmal eines eigenen Abends neben `marke` (Make.One) und `format` (Art des Abends): `Event.reihe` (optional, Kennung aus `EVENT_REIHEN`,
  lib/crm/marke.ts; `reiheVon`/`reiheName`/`titelMitReihe`, nie bei besuchten Events). Neue Reihe = neue Zeile in `EVENT_REIHEN` (Kennung nie ändern). Name nach außen nur über
  `eventName`/`titelMitReihe` (Herkunft, Nachfass-Text, ZOE, ICS) — den Kalender-Spiegel (`eventSoll`, Titel) nicht umstellen, sonst ziehen alle Termine nach.
- **Kennzahlen je Reihe nur in `lib/crm/reihen.ts`** (`reihenUebersicht`, `reihenFilter`, `zahlenSumme` über `eventZahlen`); Leads nach `alsMarketingAnmeldung` (marke.ts) — dieselbe
  Regel nutzt `marketingHerkunft` (scoring.ts). Nie eine zweite Event-Summe bauen. Oberfläche: `ReiheWahl`/`ReiheAbzeichen` (events/gemeinsam.tsx), Kachel `reihen` (flaechen.ts).
- **Event-Seite `fokus/`** (fokusinnovation.de, statisch, nicht online): Regeln wie `website/` (keine Inline-Skripte/-Stile, keine Tracker/Formulare, noindex). Gemeinsames NIE von Hand
  kopieren: `node scripts/fokus-seite.mjs` (Gestaltungsgrundlage `css/seite.css`, Schriften, MAKE-Logo, Menü, Karte inline zwischen KARTE_ANFANG/ENDE,
  Favicon, Wortmarke), Prüfung `node fokus/pruefen.mjs` (nutzt die Regeln aus `website/pruefen.mjs` inkl. `pruefeRuhe`, vergleicht Impressum-Block und Grundlage).
  Seit „Klar 2“ (07.10., Kevin: „keine Spielereien“) beide Seiten ruhige Dokument-Seiten ohne Szene/Scroll-Film — Plan in `website/LIESMICH.md` › „Klar 2“. Keine erfundenen Termine/Zahlen/Preise
  („Termin in Planung“). Online-Gang (Caddy-Vorschlag, IONOS-DNS, compose-Mount) in `fokus/LIESMICH.md` — nur auf Kevins Wort. Tests `fokus-innovation-reihe`, `fokus-seite`.

## Netzwerken ↔ Events ↔ Make.One — die Verbindungen (03.10., nur lokal, Branch `netz-verbind`)
- **Event beim Erfassen:** der Körper trägt IMMER `eventNeu` (nie nur bei `wahl.lokal`); der Server (`netzwerken-server.ts`, Schritt „event“ + Nachprüfung danach) legt ein fehlendes Event daraus neu an, verwendet ein gleichnamiges besuchtes Event desselben Tages wieder
  (`gleichesBesuchEvent`, `eventTitelSchluessel`; die echte Kennung kommt in der Antwort und im Journal `eventId` zurück — IMMER mit `eventId` (lokale Variable) weiterarbeiten, nie `e.eventId` nach dem Schritt) und lehnt abgesagte Events ab (409). Fehler mit Event-Bezug tragen `eventFehler: true` → Warteschlange „Anderes Event wählen“.
  `lokal` wird live aus dem Event-Bestand abgeleitet (`lokalAbleiten`); „für wen“ wartender Erfassungen: `Warteschlange.fuerUmschreiben`.
- **Make.One-Vormerkung nur über `gastVormerken`/`gastTeilnahme`** (`lib/crm/eventplanung.ts`) — Server, Schnellleiste, Gästeliste; setzt `einladenDurch`, `herkunft` (`netzwerkenHerkunft`), Stempel „nachgefasst“ (`begegnungenNachgefasst`). Werbesperre → nichts anlegen. `Teilnahme.herkunft`, `NetzwerkenAngabe.makeone`/`vorher`, `Event.bisDatum` sind im Säuberer (Wächtertest).
- **Personen-Schranke gilt für jeden Schreibweg:** `crmSchreiben` prüft Funktions-Änderungen über `funktionsOps` (neue Teilnahmen, Kampagnen-Personen, Zielpersonen) → `PersonenSchrankeFehler` (409; die Netzwerken-Route übersetzt ihn). Teilnahme-Einladung = Werbung nur bei Status vorgemerkt/eingeladen/zugesagt.
- **Eine Rechnung je Ding:** Make.One-Kennzahlen kennen besuchte Events nicht (keine Kennzahl `netzwerken` mehr, `besuchKennzahlen` allein); Wirkung/Urteil/Ziele nur in `besuche.ts` (`besuchWirkung`, `zielGetroffen`, `besucht`, `eventsOhneTermin`, `begegnungenFuerFirma`); neue Event-Leser: besuchte Events getrennt behandeln
  (`istNetzwerkenEvent`) und Links über `eventLink(event)` (`lib/wege.ts`) — nie `WEG.event` für ein Event unbekannter Art.
- **Nachfassen:** „Nur Kontakt“ → `nachfassenVerzichtet`, „Andere“/„Qualifizieren“/Angebot/Vermitteln/Make.One → `followUpAm`; offene echte Follow-ups (bezug event) ersetzen das virtuelle Nachfassen überall (`team.ts`, `heute.ts`, `followup.ts`, `traktion.ts`).
- **Zusammenführen/Löschen:** `personenUmbiegen` zieht `kalender-bezug` und das Netzwerken-Journal mit (im Schritt „crm“); Event löschen (`/api/crm/events` `loeschen`) räumt Spiegel-Termin (nie Dienstweg), Planposten und Deal-`quelleBezug`. Zielpersonen nur einzeln (`aktion: 'ziel'`, `zielAendern`), nie die Liste ersetzen; „Für wen“ prüft Firma und Mandat (`regelnAbgelehnt`).
- **Datum/Link:** Kalendertage nur über `istKalendertag` (`lib/zeit.ts`, Roundtrip); Event-Links über `linkNormal` (ohne Schema `https://`, http erlaubt, sonst `LINK_FEHLER` sichtbar, nie still verworfen).
- **SVG-Säuberer** (`lib/netzwerken/svg.ts`) ist linear: keine Regex mit `[\s\S]*?` über Nutzereingaben, `CSS_MAX`, Fuzz-Laufzeit-Tests (`tests/netzwerken-svg-fuzz.test.ts`). Tests: `tests/netzwerken-verbind.test.ts`. Doku: `UPDATES.md` › Netzwerken ↔ Events ↔ Make.One, `GO_LIVE_CHECKLISTE.md` › Rückweg.

## Netzwerken — Recht: Interessenabwägung, Übermittlung an Kunden, Fristen (03.10., nur lokal, Branch `netz-recht`; Doku `DATENSCHUTZ_NETZWERKEN.md`)
Kevin: Kontakte, die wir für einen Kunden erfassen, „gehören immer auch uns“ — eigener Verantwortlicher (Art. 6 Abs. 1 lit. f), keine Sperre für die eigene Akquise; die Weitergabe an den Kunden ist eine Übermittlung an einen Dritten. Hinweis, keine Rechtsberatung.
- **Eine Stelle:** `lib/crm/netzwerken-recht.ts` (rein: LIA-Verweis, Art.-13-Hinweisblock `datenschutzHinweisText`, UWG-Wörter `werbeWoerter`, `kennengelerntZeilen`, `uebergabenVon`, `informationOffen`, Hinweistexte `UEBERGABE_HINWEIS`/`ROLLE_HINWEIS`);
  Kontakt-Kontaktweg der Instanz über `NEXT_PUBLIC_MAKE_DATENSCHUTZ_MAIL`/`…_SEITE` (Standard MAKE). Nie daneben eine zweite Hinweis-/Fristenlogik.
- **Neue optionale Felder** (alle nur optional — Kompatibilitätsmodus): am Kontakt `rechtsgrundlageNotiz` („LIA-Netzwerken v1“), `kennengelerntFuer[]` (Firma, Event, Tag), `datenschutzInformiertAm` — **nur der Server setzt sie** (`datenschutzStempeln` nimmt vom Browser nichts an, `teil` leert sie nie,
  Zusammenführen vereint, `PIPELINE_FELDER`); an `Teilnahme.netzwerken`: `neuAngelegt`, `kartenfoto`, `keinGespraech`, `danke.verzichtetAm`; am `Event.uebergaben[]`: `empfaengerFirmaId`, `dateiname`, `kontaktIds`, `avvBzwHinweisBestaetigt`. Neues Feld → auch in den Säuberer (Wächter `crm-saeuberer-waechter`).
- **Kunden-Export = Übermittlung:** erst `kunden-vorschau` (`kundenVorschau`), dann `kunden-uebergabe` mit `hinweisBestaetigt: true` (der Haken „Rolle und Vertrag geklärt“) und `bestandIds` (ausdrückliche Haken). Ungefragt nur Personen mit `neuAngelegt` an diesem Event und Status „da“;
  Bestandspersonen (angehängt, „Diesen nehmen“, Mail-Zusammenführung, Altbestand ohne das Feld) nur mit Haken; gesperrte nie. Herkunft je Zeile aus den Daten (`exportHerkunft`), Telefon streng (`/^\+[\d ]{6,20}$/`, sonst Apostroph), „Kennengelernt am“ = Berliner Tag.
  Das Protokoll **schreibt nur der Server** (`wendeCrmAn` übernimmt `uebergaben` immer aus dem Altstand); Event mit Übergaben löschen = ausdrückliche Bestätigung (`uebergabenBestaetigt`, sonst 409; der generische Löschweg lehnt ab), das Protokoll geht vorher ins **Übergabe-Journal**
  (`uebergabe-journal--<haushalt>`, `lib/crm/uebergabe-journal.ts`, 36 Monate, Register „tilgen“). Auch bei vollem Protokoll (100) wandern die ältesten ins Journal — nie still gekürzt.
- **Art. 15/17/19:** `personAufzaehlen` liefert `uebergaben` („übergeben am … an <Kunde>“, Event + Journal); der Art.-17-Bericht trägt `uebergaben` („Person wurde am … an <Kunde> übergeben — dort informieren (Art. 19)“, im Absichts-Schritt `crm` festgehalten); die Kennung fällt aus `kontaktIds`
  (`person-verweise.ts`: `uebergabenOhne`/`uebergabenUm`), Datum/Anzahl/Empfänger bleiben als Nachweis.
- **Art. 13:** `dankeEntwurf` hängt den Hinweisblock an (bei Kunden-Events mit Empfänger); `dankeRausVermerken` setzt `datenschutzInformiertAm` — zwei Schreibvorgänge (CRM, dann Kartei), der zweite idempotent und bei jedem Aufruf (auch `schonDa`), ein Retry holt ihn nach. Ohne Mail/Gespräch:
  Bericht „… Datenschutzhinweis beim ersten Kontakt geben“, Follow-up-Text „(Datenschutzhinweis geben)“, in der Akte „Heute persönlich erteilt“ (`POST /api/crm/datenschutz { aktion: 'datenschutz-informiert' }`). Selbstprüfung `info-veranstaltung` (Art. 13) und `verzeichnis` (VVT).
- **UWG:** Haken „Wir haben persönlich gesprochen“ (Standard an; `Erfassung.gesprochen` → `Teilnahme.netzwerken.keinGespraech`): nur dann ein Danke-Entwurf; fester Hinweis `DANKE_UWG_HINWEIS`, Rückfrage vor „In Mail öffnen“ bei Werbewörtern; nach **14 Tagen** (`DANKE_FRIST_TAGE`) nicht mehr in Glocke/Heute
  (`dankeOffen`, `abgelaufen`); „Nicht senden“ = `danke-verzicht` (zählt nicht als nachgefasst, „ist raus“ hebt ihn auf).
- **VVT:** `verarbeitungenNachtragen` (nach `id`: `vv-netzwerken`, `vv-besuche-kunde`, `vv-kunden-export`) — idempotent beim Aufruf von `/api/crm/stammdaten`, nie vorhandene überschreiben. **Löschfristen** (`FristArt` `netzwerken-karten` 6 Monate, `netzwerken-sprachnotizen` 90 Tage, `netzwerken-info` 12 Monate nach dem Event, `netzwerken-kontakte` 12 Monate = nur Prüf-Aufgabe
  in derselben Aufgabe wie die 24-Monats-Kontakte, `uebergabe-protokolle` 36 Monate): `lib/crm/netzwerken-loeschen.ts` + Lauf `loeschfristen-lauf.ts` (Schritte 15). Personen nie automatisch gelöscht.
- **Kampagnen-Ampel hart:** `personenSchranke` lehnt bei werblichem Kanal (`WERBLICHE_KANAELE`: mail, linkedin, newsletter) NEUE Personen mit Ampel rot ab (409, ohne Namen), gelb → `kampagnenHinweise` (`hinweise` in der Antwort von `/api/crm/bestand`); `planen` nimmt rote nicht auf. Nur bei vollem Kontakt (Teil-Objekte zählen nicht).
- **Browser:** Offline-Warteschlange nur **verschlüsselt** in IndexedDB (`verschluesselterSpeicher`, AES-GCM, nicht exportierbarer Schlüssel im Speicher `schluessel`, DB-Version 2; ohne WebCrypto → Arbeitsspeicher), ab 14 Tagen `altHinweis`, nach 30 Tagen `altVerwerfen` (Sender/Seite, mit Anzeige `verworfenAlt`),
  Abmelden löscht nach Bestätigung auch Wartendes der eigenen Person samt Datenbank/Schlüssel. Fotos: `lib/netzwerken/bild-bereinigen.ts` entfernt Exif/GPS (Browser-Rückfall + Server in `erfassungPruefen`); kaputter Aufbau → 415.
- **Aus/Vorbereitet:** `TRANSKRIPTION_AN` (Server, Standard aus, nichts wird gesendet; Transkript ersetzt Audio) · Telegram (`telegramText`: `netzwerken`/`danke` nur „… Details in MAKE OS“, der Haken selbst bleibt aus).
- Tests: `netzwerken-recht` (rein), `netzwerken-recht-server`, angepasst `besuche-route`, `besuche-wirkung`, `netzwerken-abmelden`. Website-Entwurf `website/datenschutz.html#kontakte` (Platzhalter, nicht veröffentlicht).

- **Praxis-Funde (03.10., Branch `praxis-fix`; Doku `UPDATES.md`):** `Fenster`-Grid `minmax(0,1fr)` (Inhalte machen den Dialog nie breiter als das Fenster); `Zeile`/`Chip` mit Prop `umbrechen` für Dialoge — nie global umstellen. **Danke-Entwurf/CSV nach Fall** (`dankeEntwurf`: `neu`, `gesprochen`, `eventDatum`+`heute`; `weitergabeAnkuendigen`; `exportHerkunft`/`exportWerbeEinwilligung`) — nie wieder pauschale Sätze („Visitenkarte notiert“ nur bei neu angelegten Personen). **Firma zur Karte:** nur `firmaZurKarte` (Server und Oberfläche). **Gelöschte Events:** `crmSchreiben` merkt jede Löschung in `events-geloescht` (90 Tage), `eventNeu` darf nie ein gemerktes Event neu anlegen. **Runde:** `zuQualifizieren` führt SQL-bereite Leads ohne Entscheidung zuerst (`sqlEntscheidungOffen`); `ausscheidenGesperrt` für Raus/Parken (Server + Dialoge). **Besuchte Events:** `zaehltAlsBesucht` (Erfassung = besucht, datumsunabhängig), Follow-up-Quote = rechtzeitig (≤ 2 Tage) nachgefasst / erfasst ohne Verzicht, Definition `FOLLOWUP_QUOTE_DEFINITION` überall als Tooltip. Mobile Tippziele: Klassen `.quali-flaeche`/`.quali-seite`/`.os-fenster`/`.deal-anlegen`/`.bes-akte` in `app/globals.css` (`min-height … !important`, Chips tragen ihre Höhe inline). Tests `tests/praxis-fix.test.ts`.

## Kalender-Oberfläche (components/os/kalender, seit 27.09.)
- `/os/kalender` = `Kalender.tsx` (Tag/4 Tage/Woche/Monat/Jahr/Termine; Modi Planen/Aufgaben seit K5). Daten nur über `useKalender` (`/api/kalender`), Schreiben nur über `/api/kalender/termin` (iCloud) — nie mehr über `/api/apple-calendar/create`.
- Zeiten sind Berliner Wandzeit `YYYY-MM-DDTHH:mm:ss` (`lib/kalender/zeit.ts wandAus`), Raster 15 Minuten. Überlappung über `lib/kalender/layout.ts spaltenLegen`.
- Schnelleingabe `lib/kalender/schnell.ts` (rein, getestet) — neue Muster dort ergänzen, nie im Dialog parsen.
- Serien/Erinnerungen entstehen beim Anlegen (`rruleText`, VALARM); Ändern von Serien bleibt in Apple (`aendereTermin` lehnt ab).
- **K2 Quellen & Auswertung (29.09., nur lokal):**
  - **Kalender-Kern `lib/zeit/kalender-kern.ts` = EINE Stelle** für Tag (`berlinerTag`, `tagPlus`), Wandzeit, ISO-Kalenderwoche (`kalenderwoche`, `isoWoche` mit Wochenjahr), `montagVon`, `wochentag`, Feiertage NRW (`feiertageIm`, `feiertag`, `feiertagsHinweis` — gerechnet nur in `lib/aufgaben/feiertage.ts`) und Werktag (`istWerktag`, `werktagAbOder`, `werktagePlus`). Die früheren KW-/Montag-Rechnungen (crm/marketing, crm/scoreboard, aufgaben/ansichten, aufgaben/wiederholung, zeitmessung/einheiten, planung/zeitraum, kalender/layout, Kalender.tsx) reichen nur noch weiter; Steuertermine (§ 108 AO) und Angebots-/Power-Hour-Werktage rechnen jetzt mit Feiertagen NRW. Neue Datumsrechnung nur dort.
  - **Quellen „Feiertage NRW“ (grün `#33B679`) und „Geburtstage“** als eigene, schaltbare Kalender in allen Ansichten: im Browser `components/os/kalender/quellen.tsx` (`QuellTermin` = KTermin + `quelle/farbe/href/space/hinweis`, ganztägig, schreibgeschützt; Klick öffnet nie das Termin-Fenster — Geburtstag → Person/Kontaktakte), Server `GET /api/kalender/quellen?von&bis[&space]` (≤ 400 Tage).
  - **Geburtstag — eine Stelle je Person:** Format NUR `lib/kalender/geburtstag.ts` („TT.MM.“ oder „JJJJ-MM-TT“, `geburtstagSaeubern` prüft Kalender/Zukunft). CRM `Kontakt.geburtstag` (optional, Zweck-Hinweis „nur zum Gratulieren“, in PIPELINE_FELDER → Import fasst ihn nie an, Export-Spalte GEBURTSTAG, Art. 15/17 mit der Kartei) und Familie `Mensch.geburtstag` (+ `kontaktId`); in der Familie **führt der Mensch** — `WichtigerTag(art:'geburtstag')` trägt nur `menschId` (Datum leer, `tagDatum`/`wichtigeTage(…, menschen)`). Familie↔CRM (verknüpft oder gleicher `normName`) erscheint EINMAL, **Vorrang Familie** (`quellenVereinen`). Lesen für ALLE Module nur über `geburtstageIm({von,bis}, person, {nur?})` (`lib/kalender/quellen-geburtstage-server.ts`): CRM über `kontakteFuerVerarbeitung()` (Art. 18 fehlt), Familie nach `sichtFuer` („nur ich“).
  - **Angehängt:** Glocke (abgeleitete Meldung `geburtstag` am Vortag/Tag, nie gespeichert, `geburtstagAbleiten` in lib/meldungen/regeln.ts; CRM nur an die Person, die die Beziehung hält; ETag trägt `kontakte` + `familie--<haushalt>`), Heute (`Anlaesse`: Feiertag heute/morgen + Geburtstage 7 Tage), ZOE (`Brain.anlaesse` im Termin-Block), Kontaktakte (Feld + Vorschlag „Gratulieren vormerken“ → nächster Schritt, nie automatisch), Familie (🎂 je Mensch, Wichtiger Tag „Wessen Geburtstag“).
  - **Zeit-Auswertung** rein in `lib/kalender/auswertung.ts` (`wocheAuswerten`, `zeitAuswertung` + 4-Wochen-Schnitt, `auswertungMarkdown` für den Brain-Spiegel `_App/Woche`): Berliner Woche in echter Zeit (Zeitumstellung 167/169 h), je Minute genau eine Art (abwesend > Meeting > Fokus — nie doppelt), frei = Arbeitszeit (Einstellungen, Mo–Fr, ohne Feiertage) − belegt, Privat/Business, je Firma/Mandat, Kontakte (K3-Schnittstelle `ATermin.kontakte`). Lesen nur in `auswertung-server.ts` (`termineLesen` ohne Abgleich mit `mitBezug` → Art/frei aus dem K1-Modell, Mandat/Kontakt aus `kalender-bezug`; wessen Termine = `betrifft` wie die Verfügbarkeit; Soll-Arbeitszeit aus der Wochenvorlage über `verfuegbarkeitAus`, sonst Einstellungen; `ladeZeit`, `einheitVonBlock`, `mandateKurz`), Route `GET /api/kalender/auswertung?stichtag=`, Oberfläche `Auswertung.tsx` (Leisten-Karte + Fenster).
  - **Jahr + 4 Tage:** `Jahr.tsx` (12 Mini-Monate, lädt verdichtet über `GET /api/kalender/jahr?jahr=` — Zähler je Tag/Kalender + Ganztägiges, private der anderen Person als „Belegt“ (`maskieren`), `lib/kalender/jahr.ts`; die 120-Tage-Grenze von `/api/kalender` bleibt), `VierTage.tsx` (Zeitraster mit 4 Spalten). Umschaltung Tag · 4 Tage · Woche · Monat · Jahr · Termine, Kürzel d/x/w/m/y/a.
  - **Datenschutz-Register:** der Wächter löst jetzt Konstanten, Namens-Funktionen (`familieName(h)` → `familie--*`) und `speicherFuer()` auf (→ `name` + `name--*`). Apple-Spiegel (`calendar-cache`, `kalender-icloud`, `apple-reminders-cache`, `apple-contacts-cache`) sind „ausgenommen: Löschung nur in Apple“ — Art. 17 zählt sie nur (`nurInApple`) und meldet „n Einträge in Apple nennen die Person — dort löschen“.

## Kalender — Termin-Modell und Datenhaltung (K1, 29.09.2026, KALENDER_PLAN.md / KALENDER_VERBINDUNGEN.md 4)
- **Wo was liegt (eine Wahrheit):** iCloud (VEVENT) ist die Wahrheit für den Termin — Titel, Zeit, Zone (TZID + VTIMEZONE),
  ganztags, Ort, Notiz, Serie, Erinnerungen (mehrere VALARM), frei/beschäftigt (`TRANSP`, immer ausdrücklich geschrieben),
  Sichtbarkeit (`CLASS`), Farbe (`COLOR`, RFC 7986: CSS-Name aus `TERMIN_FARBEN`), Art (`X-MAKE-ART`: termin|abwesend|fokus|arbeitsort).
  Der Arbeitsort steht im Titel („Home“, „Büro“ … `arbeitsortAusTitel`). **Bezüge zu MAKE OS stehen NIE im Termin**, nur im
  verschlüsselten Neben-Bestand `kalender-bezug` (`lib/kalender/bezug.ts` rein, `bezug-server.ts` Sperre): Schlüssel
  `kalender|uid` bzw. `kalender|uid::RECURRENCE-ID` (seit R-K1: Kalender-Kennung = letztes Stück der Kalender-Adresse; alte
  Schlüssel `uid` bleiben lesbar, eindeutige zieht der Abgleich um — `bezugVon`, `bezugUmzugPlan`), Inhalt nur Kennungen (`kontaktId/firmaId/mandatId/dealId/aufgabeId/eventId`), `von` (wer angelegt
  hat = Eigentümer für „privat“), `tag` (Starttag) und eine **Sicherung** von Art, „privat“ und Farbe — Apple verliert X-Eigenschaften
  und CLASS, wenn man in Apple bearbeitet. Lesen (`mitBezug`): iCloud gewinnt, die Sicherung füllt nur Fehlendes; privat gilt,
  wenn EINE Seite privat sagt. Abgleich nach jedem iCloud-Lauf (`bezuegeAbgleichen` in `abgleichen`): Termine mit X-MAKE-ART
  ohne Eintrag bekommen ihre Sicherung. Register: `kalender-bezug` (dritte, entfernen → `kalenderBezugOhne`), `kalender-icloud`
  (ausgenommen: Spiegel, Löschung nur in Apple).
- **Aufgabe als Termin = dieselbe Aufgabe** (kein iCloud-Termin, keine Kopie): `Task.dueDate` + `Task.dueTime` („HH:MM“, nur mit
  Deadline — Säuberung, Schreibweg und Systemschreiber entfernen sie ohne Deadline; Verlauf „2026-10-02 14:30“). Angelegt über
  `aufgabeAnlegen` (TasksContext — ausstehend bis der Server bestätigt).
- **Fokuszeit ↔ Zeitmessung:** „Fokus starten“ am Termin → `fokusFuerTermin` (lib/zeitmessung/fokus-laufend.ts): Label = Titel,
  Bereich `fokuszeit`, Aufgabe/Mandat/Einheit wie im Fokus-Kopf, `terminUid` am laufenden Fokus und am Block (bleibt beim
  Umzuordnen). Läuft schon ein Fokus, wird nichts ersetzt.
- **Termin-Route** `/api/kalender/termin`: Eingaben rein in `lib/kalender/eingabe.ts`; Build-Kennung (`bauPruefen`); jede
  Schreibaktion ins Änderungsprotokoll (`kalender`/`termine`, UID + Feldnamen, nie Titel); PATCH/DELETE mit `stand` (ETag aus
  GET) → veraltet 409 `{ konflikt, aktuell }` (`KalenderKonflikt`) statt still überschreiben. Bezug-Änderungen gehen auch an
  Serien/Einladungen (nur Neben-Bestand, kein iCloud-Schreiben); Termin-Felder dort weiter nur in Apple.
- **Privat:** GET `/api/kalender` maskiert private Termine der ANDEREN Person (`maskieren`: „Belegt“, ohne Ort/Notiz/Bezug/Farbe,
  nie änderbar). `calendar-cache` trägt `art`, `beschaeftigt`, `privat`, `von` — die Leser (Heute, ZOE, Signale) müssen selbst
  maskieren (K6). Fristen tragen `bereich`; Sicht/Bereich filtert die Oberfläche.
- **Verfügbarkeit an EINER Stelle:** `verfuegbarkeitFuer(person, von, bis)` (lib/kalender/verfuegbarkeit.ts, rein in
  `verfuegbarkeit-regeln.ts`): Abwesend (ganz/zeitlich, Titel nur wenn nicht privat), Arbeitsort, beschäftigt (TRANSP), Soll-
  Arbeitszeit aus der Wochenvorlage (`routinen.bloecke`, art business), Feiertage NRW; `istFrei`. Gemeinsamer Kalender:
  Abwesend/Arbeitsort nur für `von`. Genutzt von K4 (freie Zeit, Buchung), künftig Heute/Glocke/ZOE.
- **Zeitzonen** (`lib/kalender/zeitzone.ts`): intern bleibt alles Berliner Wandzeit; eine andere Zone nur beim Anlegen
  (Eingabe in jener Zone, TZID + VTIMEZONE aus den Zonendaten der Laufzeit) und in der Anzeige („GMT-04“). Nie `new Date(wandzeit)`.
- **Kern & Abgleich (R-K1, 29.09., KALENDER_FEHLER_ABGLEICH.md „Nachtrag Paket R-K1“):** Zeiten werden aus Wandzeit-Teilen
  geschrieben und über Intl gelesen (RFC 5545: doppelte Stunde = erstes Vorkommen, Lücke vorwärts); jede TZID wird vor dem
  Parsen auf IANA abgebildet (auch ohne VTIMEZONE, Windows-Namen, `/mozilla.org/`-Präfixe; IANA vor eingebetteter Zone);
  floating = Berliner Wandzeit; `Termin.startMs` sortiert. `Termin.id` = `kalender|uid(::RID)` — Ändern/Löschen über
  `objektSchluessel(termin)`; eine alte reine UID in mehreren Kalendern → 409. `status`/`abgesagt` (CANCELLED, eigene Antwort
  DECLINED) belegen nicht. Abgleich: 403/gekürzt nur diesen Kalender überspringen (`hinweise`), 401 = Anmeldung, Backoff mit
  Retry-After (`pauseBis`), `abgleich` (vor X Min., veraltet ab 30) in `GET /api/kalender` und im HOI; ohne ETag nie blind;
  Zeitüberschreitung beim Anlegen → erst nachsehen, dieselbe UID. Tägliche Sicherung je Kalender als ICS (verschlüsselt,
  Archiv, 14 Tage, Fenster −400 … +800 Tage, NICHT im Nachtarchiv — `deploy/sicherung.sh` schließt `archiv/kalender-export-*`
  aus; `lib/kalender/sicherung*.ts`; Takt gestaffelt über `lib/kalender/takt-jobs.ts`: höchstens ein iCloud-Job je Takt,
  Sicherung nur 03:00–05:00, frühestens 30 Min. nach dem Start, nie in einer iCloud-Pause — U1 H2/M4), Zurückspielen nur mit
  Probelauf/Bestätigung, nie Termine mit Gästen (`/api/kalender/sicherung`). Kalender-Tests zusätzlich mit `MAKE_OS_TEST_TZ=UTC` bzw. `=America/Los_Angeles`.
- **Wiederholung voll** (`lib/kalender/wiederholung.ts`, client-sicher): Intervall, Wochentage, Monatstag/letzter Tag/n-ter
  Wochentag, Anzahl, bis (ganztägig: UNTIL als Datum); Vorlagen wie Google (`wiederholungVorlagen`), Text `wiederholungBeschreiben`.
- **Verbindungsprüfung** (`lib/crm/verbindungen-kalender.ts`): `termin-uid-tot` (Bezug zu in Apple gelöschtem Termin, nur im
  Holfenster eines gelungenen Stands), `kalender-bezug-kennung-tot`, `termin-art-verloren` (Hinweis), `zeit-termin-tot`.
- **Oberfläche (K1):** „Erstellen ▾“ (Arten, Kürzel `c`/`n`) → `NeuerTermin.tsx` wie Google (Titel, Reiter, Zeit + „GMT+02“,
  „Wiederholt sich nicht ▾“ + Benutzerdefiniert, Ort, Beschreibung, Kalender + Farbe, Zeile „Beschäftigt · Sichtbarkeit ·
  Erinnerung“, „Weitere Optionen“ = Zone, frei/beschäftigt, Sichtbarkeit, mehrere Erinnerungen). Formular → Anfrage NUR in
  `lib/kalender/formular.ts`. Entwurf im Sitzungsspeicher (`make-kalender-entwurf`) bis der Server bestätigt — beim nächsten
  Öffnen „Wiederherstellen/Verwerfen“. CRM-Bezug und Gäste stehen seit K3 fest im Dialog (Abschnitt „Kalender — CRM,
  Aufgaben und Gäste am Termin“).
  Raster: Klick = Standarddauer, **Aufziehen** = Spanne (`ziehSpanne`/`spanneText` in layout.ts; Touch nach 350 ms Halten, die
  Liste rollt dann nicht), Arbeitsort-Leiste je Person über den Tagen (Klick auf „+“ legt an), Abwesend rot schraffiert (ganztägig
  über die ganze Spalte), Fokus ◎ (▶ solange er läuft), frei gestrichelt, privat der anderen „Belegt“, vorläufige Buchungen (K4)
  gestrichelt (`istVorlaeufig`: NUR das Feld `vorlaeufig`, die Buchung über `buchungId` — seit K3 kein Kennungs-Präfix), Aufgaben mit `dueTime` als Block (Dauer
  `einst.dauer.aufgabe`). Termin-Fenster: Art/Farbe/frei/Sichtbarkeit änderbar, „▶ Fokus starten“; Änderungen mit `stand` —
  409 zeigt die andere Fassung, „Meine Fassung speichern“ schickt NUR meine Änderungen auf den neuen Stand; Entwurf
  `make-kalender-aenderung:<uid>` merkt sich seine Ausgangsfassung. Sicht/Bereich: Aufgaben nach verantwortlich/beteiligt
  (Gemeinsam = mehrere Personen), Fristen nur in „Alle“/„Gemeinsam“, alles nach Bereich (Kalender → `spaceVonKalender`,
  Aufgabe → `spaceVonAufgabe`, Frist → `bereich`).
  **Bedienung (R-K2, 29.09.):** Termine/Blöcke im Raster auf Touch erst nach 350 ms Halten ziehbar (vorher rollt der Finger);
  nach Verschieben/Dauer 8 s „Rückgängig“ (`components/os/kalender/verschieben.tsx` `useVerschieben` — schreibt die alte Zeit
  über denselben PATCH mit frischem `stand`, 409 → Meldung). Mehrtägige Termine mit Uhrzeit ziehen als Differenz auf Start und
  Ende (`verschiebeDifferenz`), Dauer nur am letzten Segment (`endeAmTag`, layout.ts). Ab 4 Spalten „+n“ (`rasterLage`,
  Klick klappt den Tag auf), Band „2–3 Uhr doppelt/entfällt“ an der Zeitumstellung (`zeitumstellung`), Blöcke ≥ 24 px
  (`MIN_HOEHE`; Kontrast der Art-Farben geprüft in `tests/kalender-rk2.test.ts`). Agenda: mehrtägige „läuft weiter“
  (`laeuftWeiter`). Suche überall `suchPasst` (Umlaute). Einstellungen „zählt als belegt“ + freie Tage: `EinstellungenBelegt.tsx`.
## Kalender — Ein Kalender: Planen, Aufgaben, Spiegel (K5, 29.09., nur lokal — KALENDER_PLAN.md Entscheidung 8)
- **Modus in der Adresse** (`lib/kalender/modus.ts`, rein): `?modus=planen` (Kalender-Seite, dasselbe Zeitraster, Taste p) ·
  `?modus=aufgaben` (Umschalter oben rechts wie Google: Kalender | Aufgaben, `components/os/KalenderAufgabenSchalter.tsx`,
  Tasten k/u; auch in `/os/aufgaben` mit Space/Projekt/Filter → `kalenderLink`) · `tag`, `space`, Aufgaben-Filter `as/ap/al/wer`.
  Aufgaben schließt Planen aus (Planen ist ein Unter-Modus des Kalenders). Neue Links: `WEG.woche(tag)` (Planen), `WEG.kalender(tag)`.
- **Ein Block IST ein iCloud-Termin** (`lib/planung/bloecke.ts`): Fokus = `X-MAKE-ART:fokus`, sonst `X-MAKE-ART:block` +
  Unterart `X-MAKE-BLOCK` (reha|routine|pause|aufgabe; `blockArt` in ics/eingabe/Termin-Route), eingeplante Aufgabe nur als
  `kalender-bezug.aufgabeId` (die Deadline der Aufgabe bleibt — „Aufgabe mit Uhrzeit“ ist K1/K3). Blöcke sind beschäftigt;
  wer nur für sich plant, stellt im Termin-Fenster auf „frei“ (TRANSP). **Kein Kalender „Planung“** (MAKE OS legt keine
  iCloud-Kalender an; ein zweiter Kalender wäre eine zweite Wahrheit für „wem gehört das“) — Blöcke liegen im Kalender der
  Person. Verschieben/Dauer/Löschen = Termin ändern (ETag) — der Apple-Spiegel des alten Wochenplans (Befund 5) ist weg.
  `block` steht in `ICS_ARTEN`, NICHT in `TERMIN_ARTEN` (kein Reiter im Anlege-Dialog). Farbe im Raster je Unterart (`blockFarbe`).
- **Planen-Oberfläche** `components/os/kalender/Planen.tsx` (`usePlanen`): Stunden des Zeitraums (`wochenStunden`: Termine vs.
  Blöcke, frei/Arbeitsort zählen nicht) + je Tag, Bausteine/Routinen/„Aufgaben einplanen“/„Eigener Block“ — **antippen, dann in
  den Kalender klicken oder aufziehen** (kein HTML-Ziehen: geht am Handy nicht), ZOE-Vorschlag (legt erst auf Klick an),
  Fokus + Ziele, Übernahme-Karte. `Kalender.tsx` fragt `planen.platzieren` vor dem Anlege-Dialog.
- **Blöcke lesen: NUR `planBloeckeLesen`** (`lib/planung/bloecke-server.ts`, ohne Netz über `termineLesen`, `gehoertZu` je Person,
  `betrachter` maskiert fremde private) bzw. `GET /api/planung/bloecke?von&bis[&fuer]`. Leser: Gesundheit, Business-Index,
  Risiko (Reha heute), Loops, Ritual, Energie, Tagesplan (schreibt über `/api/kalender/termin`). ZOE `plan_block` → Stapel
  (F2 M8), Freigabe → `blockAnlegen` (Kalender der Person, ohne Person `KEINE_PERSON`); Kollision `blockKollision`
  (lib/planung/bloecke.ts: abgesagte/freie zählen nicht, ganztägige Abwesenheit belegt den Tag, über Mitternacht zählt). Server-Schreiben immer über `lib/kalender/termin-server.ts`
  (iCloud → kalender-bezug → Änderungsprotokoll = Audit), feste UIDs erlaubt (`anlegen({ uid })` → `schonDa` statt doppelt).
- **Übernahme des alten Wochenplans** (`lib/planung/wochenplan-uebernahme(-server).ts`, `/api/planung/uebernahme`, einmal nach
  dem Upload): nur zukünftige Blöcke; vorhandene Apple-Kopie (`appleUid`) wird DER Block, sonst neuer Termin mit fester UID
  `makeos-wochenplan-<person>-<id>`; vorher Archivkopie `archiv/wochenplan-vor-uebernahme-*`, Absicht `wochenplan-uebernahme`
  (Schritte archiv · je Block · abschluss, Wiederaufnahme im Takt). Stand `wochenplan-uebernahme` (nur Kennung → UID). Der alte
  Bestand bleibt unverändert; vergangene (und bis zur Übernahme künftige, `wartet`) Blöcke liest nur `archivBloecke` —
  im Raster gestrichelt/schreibgeschützt (`archiv:…`). `/api/state/wochenplan` → 410. Wächter: `tests/kalender-k5.test.ts`.
- **Spiegel Event/Familie** (`lib/kalender/spiegel(-server).ts`, `POST/GET /api/kalender/spiegel`): das Modul führt, der
  Termin folgt — feste echte UID (`makeos-event-<id>`, `makeos-date-<id>`, `makeos-gespraech-<haushalt>-<datum>`), Kalender
  „Gemeinsam“, Event mit Bezug `eventId`, Ort als Feld, drei Stunden. Nachziehen im Hintergrund nach `/api/crm/bestand`
  (Events) bzw. `/api/familie` (Dates, Gespräche, Einstellungen — Wochentag geändert → der künftige Termin zieht um); abgesagt
  durch eine Person → Termin weg. `Date.kalenderUid`/`einstellungen.kalenderTermine` schreibt NUR der Server (`wendeFamilieAn`/`setzeFelder`
  ignorieren Browserwerte). **Upload U1 B3:** nachgezogen werden nur Termine mit Bezug (von MAKE OS angelegt; Event: `eventId`
  = dieses Event), nur künftige, und nur, wenn sich das Modul seit dem letzten Spiegeln geändert hat — Änderungsmarke
  `kalender-bezug.spiegel` (Hash des Solls, `spiegelMarke`/`spiegelSchritt`); ohne Marke wird sie nur gesetzt (nichts
  geschrieben). Alte Schein-Kennung `mac-…` (Befund 4) → NUR per Klick „Mit dem Kalender verknüpfen“ (Event-Seite) mit dem
  eindeutigen Termin (Tag + Titel) verbunden, nie beim Nachziehen/im Takt. Verbindungsprüfung `event-termin-tot`, `event-termin-schein`, `familie-termin-tot`
  (`lib/kalender/spiegel-verbindungen.ts`); `wochenplan-aufgabe-tot` entfällt (Bezug `aufgabeId` prüft K1 `kalender-bezug-kennung-tot`).
- **Aufgaben-Modus** (`components/os/kalender/AufgabenModus.tsx`): Überfällig · Heute · Diese Woche · Später · Ohne Datum über
  K3 `aufgabenFuerKalender`/`ohneTermin` + Vorfilter (`aufgabenVorfiltern`: Space, Projekt, Liste, meine/beteiligt), Abhaken/
  Einplanen/Öffnen NUR über K3 `useAufgabenImKalender` (Aufgaben-Schreibweg + Rückgängig); Ziehen auf einen Wochentag rechts
  (`AUFGABE_ZIEH_TYP`) oder Datum/Uhrzeit wählen.
- **KEMARIS/M365:** `/api/kemaris-calendar` liefert bis zur echten Anbindung nichts (keine Beispieldaten mehr in Heute,
  Tagesplan, Energie, Signalen, `planung/vorschlag`, Netzwerk); `lib/brain.ts` liest den Bestand noch (Paket R-Z).
- **Oberflächen lesen Termine nur über `/api/kalender`** (maskiert fremde private): Heute-Widget, Tagesplan, Energie, Meeting,
  Fundament-Agenda. Alt-Dashboard `/calendar`, `CalendarContext`, `components/calendar`, `MOCK_CALENDAR_EVENTS` entfernt.

## Netzwerken — Meine Visitenkarten und Schnellaktionen am Handy (02.10., Paket B, nur lokal)
- **Bestand `visitenkarten--<person>`** (`lib/netzwerken/karte-speicher.ts`, Route `app/api/netzwerken/karten`): JE PERSON ein Bestand, die Person kommt aus der Sitzung (`haushaltVon`), nie aus dem Body — „nur eigene Profile“
  ist der Bestandsname. Einzige Ausnahme `?fuer=<person>`: nur der Inhaber (Rolle), nur Personen DES Haushalts, sonst 403; das Änderungsprotokoll (`listePatchen`) trägt `wer` und nie Werte. Änderungen als Einzel-Ops mit Stand
  (409 + aktueller Stand), `bauPruefen`, > 40 Ops oder > 20 Profile → 413 (nie gekürzt), jede Karte vor dem Schreiben durch `pruefeKarte` (Satz je ungültigem Feld → 400). Register: `visitenkarten--*`, eigene Daten, Art. 17 = Profil/Konto löschen.
- **vCard und QR** (`lib/netzwerken/karte.ts`, `qr.ts`): vCard 3.0, CRLF, Maskierung, UTF-8, nur gesetzte Felder (nie Design); gefaltet nur in der .vcf, Logo nur dort und nur als kleines PNG/JPG (PHOTO). QR im Browser (`qrcode-generator`;
  Text vorher als UTF-8-Bytes, sonst Latin-1), dunkel auf weißem Feld mit ruhiger Zone. Test liest den Code mit `jsqr` zurück.
- **Firmen-Design:** Logo (SVG nur nachgebaut aus Positivliste — `lib/netzwerken/svg.ts`, Browser UND Server; PNG/JPG/WebP mit Dateikopf-Prüfung, ≤ 280.000 Zeichen), Farben `hintergrund`/`textfarbe`/`farbe`, Schrift
  `system|urbanist|serif` (Urbanist lokal in `public/schriften/`, OFL). **Karte und Vollbild (`components/os/netzwerken/QrKarte.tsx`) zeigen nur das Profil-Design — kein MAKE-Logo, -Name, -Farben, keine App-Token** (Wächter
  `tests/netzwerken-ansicht.test.ts`; die Datei importiert nichts aus `design.ts`). Neu dort: nie MAKE-Marken einbauen.
- **Handy-Leiste:** „Netzwerken“ (Handschlag) statt „Melden“; „Problem oder Idee melden“ = `MeldenZeile` im Blatt + System-Seite. **Kontaktakte < 1180 px:** `SchnellLeiste.tsx` bündelt die vorhandenen CRM-Wege (kein Zweitweg).
- Offline: Abbild der EIGENEN Profile in `localStorage` `make-karten-cache` (nur wenn kein Funkloch-Ersatz nötig ist, nie für `?fuer`); `karteCacheLeeren()` beim Abmelden.

## Medien unterwegs — Fotos & Videos (09.10., Paket 5 V1, Branch `medien`, nur lokal; UPDATES.md 09.10., research/agenten/MEDIEN.md)
Kevin 08.10. spät: „Bilder und Videos über die Kamera … geordnet, z. B. über ein Event, direkt auf den Server, Business oder Privat … fürs Marketing, wenn
freigegeben … an die Head ofs, wenn gewollt.“ Antworten: ENTSCHEIDUNGEN_FRAGEBOGEN.md › Fragerunde Teil 2 + „Rückfragen geklärt“.
- **Nie im Datenordner-Bestand, nie in der Nachtsicherung:** Dateien liegen im Medienspeicher (`lib/medien/speicher*.ts`: Hetzner Object Storage, ohne
  Einrichtung Ordner `<daten>/medien`, in `deploy/sicherung.sh` ausgeschlossen — Wächter). Konfiguration nur aus der Umgebung (`MAKE_OS_MEDIEN_*`, gesetzt über
  `deploy/medien-speicher-verbinden.sh`). S3 selbst signiert (`s3-signatur.ts`, AWS-Beispiel als Test), getestet gegen `tests/fixtures/s3-fake.ts`.
- **Verschlüsselung je Segment** (`krypto.ts`: 64 KiB, AES-256-GCM, Salz je Stück-Versuch in der Nonce, AAD Medium + Variante, Letzt-Merker), **Schlüssel je
  Medium** gewickelt mit dem Datenschlüssel (`kid`); nie im Browser, nie in Antworten (`alsSicht`). Auch Vorschauen; Rotation = nur neu wickeln
  (`medienSchluesselUmwickeln`, in `umschluesseln.ts` + täglich). `BILD_ORDNER` bewusst ohne `medien`.
- **Upload nur in Stücken** (`upload-server.ts`, 8 MiB, SHA-256 je Stück, Typ aus dem Inhalt, idempotent je UUID `up-<uuid>` = `md-<uuid>`, Grenzen → 413, nie
  gekürzt); Inhalt nur als Strom mit Range (206). Browser: `vorbereiten.ts` (Exif/GPS raus, Drehung zurück — `exif.ts`; Video: Orts-Atome und Tonspur genullt
  ohne Neukodierung — `mp4-ort.ts`), verschlüsselte Warteschlange `warteschlange.ts` (Sender im /os-Rahmen, Abmelden fragt).
- **EINE Filterstelle** `medienFuerBetrachter` (regeln.ts): Business = Haushalt des Inhabers (auch „nur Business“); Privat = Person bzw. Alben „Haushalt“ nur für
  volle Mitglieder; Dienstweg 403. Schreiben NUR über `katalogAendern` (server.ts). Neue Leser über `mediumFinden`/`medienListe` — nie Kataloge roh ausgeben.
- **Freigabe nur durch Menschen** (`mediumAktion` › `freigabe`): Pflichten in `freigabeGruende`, Vier-Augen bei erkennbaren Personen, Sperren wirken sofort beim
  Lesen (`wirksamerStatus`: Art. 17/18, Widerruf, Werbesperre, Ablauf) und werden täglich festgeschrieben (`pflege.ts`, Löschfristen-Lauf Schritt „medien“).
  Personen nur von Hand, keine Gesichtserkennung; Minderjährige nie an Heads/ohne Sorgeberechtigte; Einwilligungen nur anhängend.
- **Heads:** nur über `medienFuerHead(person, headId, auftragId)` und Vorschläge nur über `medienVorschlagAblegen` → Stapel-Art `medien` (`heads.ts`); Zuschnitt
  führt der Browser nach Klick aus (neues Medium `abgeleitetVon`).
- Tests `tests/medien-*.test.ts`; Saat-Marke in der Messlatte (`medien-privat--kevin`).
- **KI-Medien (09.10., Paket 4c, Branch `agenten-p4c`; UPDATES.md):** EINE Ablage — KI-Bilder/-Videos sind Medien mit `urheber: { art: 'ki', ki }`,
  geschrieben NUR über `kiMediumAblegen` (lib/medien/ki-ablage.ts; `kiBild`/`kiVideoStarten`/`kiAuftraegeAbholen` rufen es), Bytes unverändert (SynthID/C2PA),
  Herkunft nie änderbar. `ki-medien--<haushalt>` ist nur noch Auftragsbuch laufender Videos + Lese-Übergang (`kiMedienUebernehmen` im Medien-Lauf und beim
  Abholen, nie beim Lesen; Altbestand bleibt liegen). Freigabe eines KI-Mediums nur mit bestätigter Kennzeichnung (`kiZeichenBestaetigt` → `marketing.kiKennzeichnung`);
  Inhalt mit `X-KI-Generiert`, `?herkunft=1` = Herkunftsangabe. Ein Foto geht als Vorlage an eine Bild-KI NUR über `kiVorlageLaden` (`anKiGruende`: Business,
  Personen nur mit Einwilligung „KI“, nie Unbekannte/Minderjährige/fremde Fotografen) und mit KI-Kategorie `medien` (Schalter je Person „Bilder an die KI“,
  `KiPersonSchalter.bilderAnKi`, Vorgabe aus → `KiSchalter.bilder`, Tor-Grund `medien-aus`). Agenten-Werkzeuge der Medien (nicht im ZOE-Register):
  lib/agenten/medien-werkzeuge.ts (`MEDIEN_AGENTEN`: Heads Marketing/Event lesen, Mitarbeiter `marketing-bild-video` erzeugt) — Bilder als Vorschlag (Stapel
  `ki_bild`), Video und alles nach Fremdtext nur als Auftrag (`ki_auftrag`, lib/medien/ki-stapel.ts, nie Sammelfreigabe). „An Head geben“ nur an `MEDIEN_HEADS`
  (Thread über POST /api/agenten/faden); Glocke Art `medien` (neutral). Einhängen in die Schleife: `medienAngebotErgaenzen` + `mitMedien` (Kopf der Datei).
  Tests `tests/agenten-p4c*.test.ts`.
- **Nachzug Recht & Betrieb (09.10., Branch `medien-nachzug`; UPDATES.md):** S3-Kern (Signatur, Konfiguration, Aufruf, Listen) NUR in
  `lib/medien/s3-kern.mjs` (App UND Löschskript — nacktes Node); Instanz-Ebene `lib/medien/instanz.mjs` (`medienPlan`, Inventur, Leeren nur unter dem
  Präfix, fremde Namen nie). Exporte nur über `lib/medien/export.ts`: Konto-Export `medien` (Metadaten, Dateien NUR als Download-Weg, nie Schlüssel/
  Objekt-Namen/Salze; `medien-privat--*` nie roh), Instanz-Export Kataloge `ohneMedienSchluessel` + Objektliste. Neuer Bestand mit Schlüsseln je Medium →
  `istMedienBestand`. Selbstprüfung „medien“ nur Zähler (`medienPruefZahlen`). Tests `tests/medien-nachzug.test.ts`.

## Kalender — Termine finden (29.09., Paket K4, nur lokal)
- **Freie Zeit = EINE Lesefunktion, auf K1 aufgesetzt:** WANN jemand da ist, sagt nur K1 `verfuegbarkeitFuer` (beschäftigt/TRANSP, Abwesend, Arbeitsort, Arbeitszeit aus der Wochenvorlage `routinen.bloecke`, Feiertage NRW). `lib/kalender/freie-zeit.ts` übersetzt (`belegungenAus`, `arbeitszeitAus` — ohne Vorlage Mo–Fr 9–18, nicht an Feiertagen/ganz abwesenden Tagen —, `feiertageAus`) und ruft die reine Lückensuche `freieZeiten` (`lib/kalender/verfuegbar.ts`: Arbeitszeit je Tag oder Wochen-Fenster, Belegungen, Puffer, Vorlauf, Raster, max. je Tag; Zeitumstellung über Rundweg `wandzeit(ausWandzeit(x)) === x` + echte Dauer, doppelte Stunde = die spätere). `freieZeitFuer({ personen, dauerMin, … })` nutzen „Mit … planen“ (`GET /api/kalender/frei`), künftig ZOE (`freie_zeit`, nur lesen) und das Angebot. Gehaltene Buchungen zählen als belegt. Nie eine zweite Verfügbarkeits-Rechnung bauen; Feiertage/KW später aus K2 `lib/zeit/kalender-kern.ts` (über K1).
- **Mit … planen** (`components/os/kalender/MitPlanen.tsx`, ein Haken `useTermineFinden` in `Kalender.tsx`): Personen wählen → Termine der anderen halbtransparent im Raster (Farbe gemischt, `gedimmt`), private (`maskiert`/`sichtbarkeit: privat`) nur „belegt“; `FreieZeiten.tsx` → Klick öffnet `NeuerTermin` vorbelegt (`Vorgabe`, gemeinsam → `wer: 'beide'`). Offene Buchungen stehen als `buchung-…`-Einträge im Raster (Klick öffnet die Buchungsseiten-Karte). Arbeitszeiten pflegt man in der Wochenvorlage (`WEG.routinen()`), nicht hier.
- **Buchungsseiten** (`lib/kalender/buchung.ts` rein, `buchung-speicher.ts`, `buchung-ablauf.ts`; Bestand `buchung--<haushalt>` = `karteiHaushalt`): Seite (Titel, Person, Dauer, buchbare Fenster, Vorlauf, max./Tag, Puffer, Zielkalender, Ort, Verantwortlicher, Fragen, aktiv), Adresse `<vorsatz>-<24 hex>` (`neuerSlug`, 96 Bit). Plätze = Fenster der Seite minus K1-Belegung der Person minus gehaltene Buchungen, Feiertage gesperrt. Verwalten nur Haushalt: `GET/POST /api/kalender/buchung` (`seite`, `seite-loeschen` nur ohne Buchungen, `freigeben`, `ablehnen`; nie `tokenHash` in Antworten). Oberfläche `Buchungsseiten.tsx` („Link kopieren“, Anfragen freigeben/ablehnen, Vorschlag, „Termin entfernen“ nach Absage).
- **Ablauf:** vorläufig (30 Min. reserviert) → Gast bestätigt auf `/buchen/<slug>/status#<token>` (Token nur im Fragment, im Bestand nur SHA-256) → angefragt (nur Glocke — seit R-K2 KEIN CRM vor der Freigabe) → Freigabe → bestätigt; Endzustände abgelehnt/abgesagt/abgelaufen. **EIN CRM-Vorgang** über das Absichtsprotokoll (Art `buchung`, `buchungFortsetzen`; Freigabe-Schritte `kontakt · termin · buchung · kartei · crm`): Anfrage (bei der Freigabe, Tag der Anfrage) = `anfrageBauen` (Dublette über `alleAdressen`, `neuanlageSperre`, Einwilligung „anfrage“ mit Wortlaut + Fassung + `belegRef: buchung:<id>`, gestempelt über `datenschutzStempeln`, `hinweisBeiErhebung`; Glocke Art `buchung` schon bei „angefragt“, kein Follow-up „Anfrage beantworten“ mehr); Werbesperre einer vorhandenen Person → nur verknüpfen, Hinweis an der Buchung; Art. 18 → nichts. Freigabe = `anlegen` (Art termin, beschäftigt, echte iCloud-UID, Gast als Notiz — oder seit K3 „Freigeben + einladen …“: nach der Rückfrage mit der Adresse als echte Einladung, `einladen` + `einladungBestaetigt`, Art. 18 → 409, `gastKontakte`; Marke `MAKE-OS-Buchung <id>` für die Wiederaufnahme) + Kontaktbezug NUR in `kalender-bezug` (`bezugSetzen`, nie im Termin) + Audit wie die Termin-Route (`kalender`/`termine`, UID + Feldnamen; Einladung als `einladungen`, Anzahl) + genau EINE Aktivität „Termin gebucht“ als Meeting mit `terminUid` (K3, ohne `wann`; Signal und Bezug-Lauf legen keine zweite an) + Follow-up „Termin vorbereiten“ (Vortag). Deal/Qualifizierung nur als Vorschlag (`folgeVorschlag`). Ohne iCloud keine Freigabe (409). Kartei-Leser nur über `kontakteFuerVerarbeitung` (Art. 18).
- **Datenschutz:** Register `buchung--*` (dritte, entfernen; `person-weitere.ts` `eintraegeRaus('buchungen')`), Frist „buchungen“ (30 Tage, Stammdaten › Datenschutz; Löschfristen-Lauf Schritt 14: Endzustände nach der Frist, bestätigte die Frist nach dem Termin, Protokoll nur Kennungen). Verbindungsprüfung `buchung-seite-tot`, `buchung-kontakt-tot`, `buchung-termin-tot` (`lib/kalender/buchung-verbindungen.ts`, gegen dieselben iCloud-UIDs/Holfenster wie K1). Änderungsprotokoll des Bestands: `buchungProtokoll` (Gast = `system` + Feld „oeffentlich“).
- Tests: `tests/kalender-verfuegbar.test.ts`, `tests/kalender-buchung.test.ts`, `tests/buchung-route.test.ts` (iCloud gemockt, Abbruch nach jedem Schritt), `tests/buchung-middleware.test.ts`.
- **R-K2 (29.09., Kalender-Prüfliste #73/#76/#79/#72/#69/#74):** Plätze nur mit frischem iCloud-Stand (`standBuchbar` über R-K1 `abgleichAlter`: verbunden, nicht veraltet (30 Min.), letzter Abgleich ohne Fehler — dieselbe Grenze wie „letzter Abgleich vor X Min.“ im Kalender-Kopf, `AbgleichStand.tsx` — sonst „Gerade sind keine Termine buchbar“); POST und Freigabe gleichen erzwungen ab (POST höchstens alle 10 s erzwungen), die Freigabe prüft `istFrei` → 409 `{ konflikt }`, im Panel „Trotzdem freigeben · Ablehnen“. **E-Mail des Gasts „unbestätigt“** bis zum Klick auf den Bestätigungslink: Panel „Bestätigungslink senden …“ → `aktion: 'mail-link'` (nie Dienstweg; eigenes Token, `mailTokenHash`, gilt 7 Tage, einmalig, neuer ersetzt alten) → Mail-ENTWURF (`bestaetigungsMail` + `mailtoLink`, Versand per Klick in der Mail-App — MAKE OS verschickt nichts) → `/buchen/<slug>/status#mail=<token>` → Status-Route `mail-bestaetigen`. Nachweis im CRM sagt „unbestätigt“/„bestätigt“ (`nachweisText`; nach der Freigabe bestätigt → zweite Einwilligung, `mailBestaetigtNachtragen`); einladen an eine unbestätigte Adresse nur mit `adresseUnbestaetigt` (Warnhinweis), nie ein Mail-Follow-up. `verantwortlich` Pflicht (Seite ohne → keine Plätze), Datenschutz-Hinweis ausgeklappt über dem Formular — Text `DATENSCHUTZ_HINWEIS` muss zum Verhalten passen (Fassung hochzählen). Gesperrt: Feiertage NRW + „frei, aber nicht gesetzlich“ (Kalender-Einstellungen `freieTage`, Standard 24.12./31.12., `lib/kalender/freie-tage.ts`, `sperrTageAus`; auch freie-Zeit-Suche). „Zählt als belegt“ je Kalender (`belegt`, `lib/kalender/belegt.ts` `werFuerBelegung`): nicht zugeordnete Kalender blockieren niemanden. Gast-Zeitzone nur im Browser (`lib/kalender/gast-zeit.ts`, zweite Uhrzeit). Tests `tests/buchung-rk2.test.ts`, `tests/kalender-rk2.test.ts`.

## Kalender — CRM, Aufgaben und Gäste am Termin (30.09., Paket K3, nur lokal)
- **CRM am Termin — eine Quelle:** Dialog und Termin-Fenster „Mit Kontakt, Firma, Mandat oder Deal verknüpfen“ (`TerminVerknuepfen` in `components/os/kalender/verknuepfen.tsx`, Schnellsuche `crmSuchen` über `GET /api/aufgaben/crm`, eingeschränkte fehlen). Gespeichert NUR in `kalender-bezug` (Kennungen; Gäste aus dem CRM als `gastKontakte`, nie Adressen; `kontakteVon(b)`). Folgen in `lib/crm/termin-aktivitaet.ts` (rein) + `-server.ts`: je Kontakt und Termin/Vorkommen GENAU EINE Aktivität „Meeting“ mit `Aktivitaet.terminUid` (= `uid` bzw. `uid::RID`), idempotent, **ohne `wann`** — Zeit/Ort liest die Akte über den Verweis (`GET /api/kalender/bezug` → `zeiten`, `meetingVon(a, termine)`, Hook `useTerminZeiten`); verschoben → neue Zeit. Vergangen → zählt sofort als Kontakt; geplant erst, wenn vorbei (`terminKontaktNachziehen` im Signal-Lauf). Kontakt gelöst oder Termin gelöscht, solange er in der Zukunft lag → Meeting weg (Löschmarke). Serien: Vorkommen legt der Signal-Lauf an. Art. 18 → nichts; Werbesperre → Meeting ja (1:1). Privat → Text „Meeting (privat)“. Deal am Termin → `bezug` der Aktivität (Deal-Ampel).
- **`Aktivitaet.wann` = EIN Format:** Berliner Wandzeit `YYYY-MM-DD` oder `YYYY-MM-DDTHH:MM`; `wannSaeubern` rechnet ISO mit Zone um (`wannNorm` auch für Altbestand beim Lesen). Nie `new Date(wandzeit)`.
- **Doppelzählung weg (Befund 7):** das Kalender-Signal (`lib/crm/signale.ts`) ordnet über den Bezug zu (`TerminEin.kontaktIds`, Termine mit Bezug aus JEDEM Kalender) und legt für sie NIE eine Aktivität an; der Name im Titel ist nur Rückfall (Holding-Kalender) und überspringt Termine, zu denen es ein Meeting mit der UID gibt. Zeitvergleich `terminMs` über `ausWandzeit` (Befund 11). „+ Meeting“ (Kontaktakte links + Reiter Aktivitäten, `MeetingNeu`) = echter Termin über den Anlege-Dialog. `verlaufZahlen` zählt ein Meeting einmal (`gespraechSchluessel`: `terminUid`, Altbestand Signal + von Hand am selben Tag).
- **Akten:** `TermineAkte` (components/os/kalender/TermineAkte.tsx) in Kontakt (rechts), Firma (Firma + Personen + Deals + Mandate), Deal-Akte, Mandat — kommend/vergangen, Klick → `WEG.termin(id, tag)` (Kalender öffnet über `useTerminAusAdresse`); vergangen ≤ 14 Tage → Knopf „Nachbereiten“ (Vorschlag, erst der Klick legt das Follow-up an). Meetings im Reiter Aktivitäten: „im Kalender ›“.
- **Aufgaben im Kalender (Befund 9):** Regeln rein `lib/kalender/aufgaben.ts` (ohne Abgebrochene/Papierkorb/Archiv/fremde „nur ich“, Balken Start → Deadline `abschnittAm`, Unteraufgaben `eltern` „↳“, `einplanenTeil`: Deadline + Uhrzeit, Start wandert mit, `ohneTermin`), Bausteine `components/os/kalender/aufgaben.tsx` (`aufgabeImKalenderAbhaken`, `aufgabeEinplanen`, `useAufgabenImKalender`, `OhneTerminListe`, Ziehen mit eigenem Typ `AUFGABE_ZIEH_TYP`) — auch für den Modus „Aufgaben“ (K5). Schreiben NUR über den Aufgaben-Schreibweg mit „Rückgängig“/Rückfrage (`HandlungProvider` in `app/os/kalender/page.tsx`). Tag/Woche/4 Tage: Haken, Klick öffnet `WEG.aufgabe`, Ziehen ins Raster = Deadline + Uhrzeit, in die Ganztags-Zeile = ohne Uhrzeit; Monat (auf einen Tag ziehen, Uhrzeit bleibt) und Termine-Liste zeigen Aufgaben; Seitenkarte „Ohne Termin“ (ziehen plant ein). Ziehen ist HTML5 (am Handy: Aufgabe öffnen).
- **Gäste (Kevin: „Echte Einladung nach Klick“, KALENDER_FEHLER_PRUEFLISTE #57/#59/#60/#61/#63/#K2):** Dialog und Termin-Fenster `GaesteWahl` — aus dem CRM (`GET /api/kalender/gaeste?q=`, Adressen nur auf Anfrage, max. 8, Art. 18 fehlt, Werbesperre mit Hinweis) oder frei. Speichern mit Gästen zeigt ERST `EinladungFrage` („Einladung an n Personen über iCloud senden?“ + Adressen); erst dann `einladungBestaetigt: true`. Server: `lib/kalender/icloud.ts` wirft `EinladungNoetig` (409 `{ einladung, anzahl, adressen }`) VOR jedem PUT/DELETE mit Post an Gäste; ORGANIZER = `calendar-user-address-set` des Kontos (`kontoAdressen`, Rückfall Apple-ID), ATTENDEE mit `SCHEDULE-AGENT=SERVER`, PARTSTAT bleibt bei geänderter Liste; SEQUENCE bei Gästen nur für Zeit/Ort; als Gast nur `antwortSenden` (PARTSTAT). `gaestePruefenCrm` (lib/kalender/gaeste-server.ts): eingeschränkte Person nie — auch nicht per frei eingegebener Adresse (liest dafür die ganze Kartei), freie Adresse einer einzigen Person → deren Kennung. Protokoll: Listen `einladungen`/`antworten` mit UID + `gaeste:n` — nie Adressen. Termine mit Gästen verschieben sich nicht per Ziehen (Fenster mit Rückfrage). Zusagen/Absagen am Termin (`Termin.teilnehmer`, `meineAntwort`, `antwortenZaehlen`). Auswertung: `ATermin.kontakte` = Kontakt + Gäste. Art. 17: `kalenderBezugOhne` nimmt die Person auch als Gast heraus; die Adresse steht nur im Apple-Spiegel („in Apple löschen“).
- **Verbindungsprüfung:** `aktivitaet-termin-tot` (Meeting zeigt auf einen in Apple gelöschten Termin — nur bei gelungenem Stand, Bezug-Tag im Holfenster oder ohne Bezug-Eintrag; Reparieren löst nur den Verweis).
- Tests: `tests/kalender-k3-route.test.ts` (DAV gemockt: ohne Bestätigung kein PUT, Dienstweg 403, Art. 18, Ändern/Löschen/Antwort, Meeting-Aktivität), `tests/kalender-k3-crm.test.ts`, `tests/kalender-k3-aufgaben.test.ts`.

## Kalender — Verbindungsrunde außerhalb des Kerns (29.09., Paket K6a, nur lokal — KALENDER_VERBINDUNGEN.md, Status)
- **Meeting-Zeit NUR aus dem Termin:** EINE Abbildung in `lib/crm/aktivitaeten.ts` — `zeitenAus` (Schlüssel neu + alt, maskierte
  fallen heraus), `mitTerminZeit`/`kontakteMitTerminZeit` (setzen `wann`/`ort` NUR für Anzeige/Datenpakete — nie speichern).
  Server: `lib/crm/termin-zeiten-server.ts` (`terminZeitenLesen(person)`, `kontakteMitTerminZeitenLesen`, ohne Abgleich,
  maskiert je Person). Genutzt: GET /api/kalender/bezug, ZOE-CRM-Werkzeuge (`sicher` → `mitTerminZeiten`), Heads (lauf + Route;
  Signal „Meeting geplant am …“), `Verlauf` (Prop `termine`, Kontakt „Letzte Aktivitäten“ + Verlauf-Reiter), „Wie lief's?“.
- **„Wie lief's?“ (`nachbereitung`, lib/crm/erfassen.ts)** kennt beide Wege: Signal-Aktivität (Altweg) und Meeting mit `terminUid`
  (Zeit/Titel/abgesagt aus dem Termin, erst wenn vorbei — `termine`, `jetztWand`). Power Hour holt die Zeiten aus
  `/api/heute/anstehend` (`nachbereitZeiten`).
- **Glocke & Heute = eine Quelle:** `lib/heute/anstehend.ts` (rein) + `anstehend-server.ts` (`anstehendLesen`, `anstehendStand` mit
  10-Min.-Uhr) → Route `GET /api/heute/anstehend` (eigene Person, ETag) und Glocke (`anstehendAbleiten` in lib/meldungen/regeln.ts,
  Arten termin ≤ 2 h · nachbereiten · frist · followup · vorschlag — abgeleitet, nie gespeichert, Gelesen je Tag). Heute-Karte
  `components/os/heute/Anstehend.tsx` („Steht an“: Nachbereiten, Fristen, Follow-ups, Buchungsanfragen, ZOE-Kalender-Vorschläge,
  Geburtstage). Follow-ups ohne Kadenz und ohne verknüpfte Aufgabe (die Aufgabe führt). Buchungsanfragen meldet die Glocke
  schon beim Eingang (gespeicherte Art „buchung“).
- **F2 (29.09., Prüfung 2):** Geburtstage stehen auf Heute NUR in „Steht an“ (`Anlaesse geburtstage={false}`), ab heute, Sichtregel
  `geburtstagFuer` (lib/kalender/geburtstag.ts) auch in der Glocke. Geschenk-Vorlauf: Familie → der „Wichtige Tag“ (`anlass`:
  Vorlauf, Aktion, erledigt je Jahr; ohne ihn „Geschenk vormerken“ = legt ihn mit `menschId` an); CRM → Aufgabe mit
  `bezug.kontaktId` + `Task.anlass { art: 'geschenk', jahr }`, erkannt über `geschenkStand` (nie per Titel; Papierkorb/Archiv/
  abgebrochen zählen nicht), Titel nur „Geschenk für …“. Mandats-Review nur als Follow-up `v:review` (Frist `review: true` nur in
  der Kalenderansicht, Regel `reviewZaehlt` lib/crm/review.ts: pausiert = kein Review). ZOE-Vorschläge in Heute nur der Person
  (`vorschlagSichtbar`). Maskierte Termine fehlen in Heute/Glocke. `nachbereitZeiten` nur für eigene Kontakte. Offenes
  Follow-up mit derselben `terminUid` = Nachbereitung in Arbeit (keine Doppelmeldung); Follow-up-Text ohne Titel/Datum, die
  Anzeige leitet ab (`followupAnzeige`). Glocken-Quellen gemerkt (`merken`, 60 s); ETag mit `steuern` und Familie.
  Offen (bewusst): private Termine ohne Eigentümer im Kalender „beide“ bleiben sichtbar (kein `von`, kein Eigentümer).
- **Fristen an EINER Stelle:** Quellen lädt NUR `lib/kalender/fristen-server.ts` (`fristenLesen`, auch GET /api/kalender);
  gerechnet in `eintraege.ts fristen(q, von, bis, heute)`. Kündigungsfrist/Periodenende NUR `mandatFristen` (lib/crm/kunden.ts,
  auch `mandatLage`) — `kuendigung`, `fuer` (zuständig). Dazu DSGVO-Anträge (ohne Namen), Angebote „gültig bis“, Deals
  „Entscheidung bis“, Werktag-Hinweis an Zahlungen (§ 193 BGB), Steuertermine als VORLAGE: Schalter
  `kalender-einstellungen.steuerVorlage.an` (Standard aus, Schalter im Steuer-Modul „Fristen“), Termine aus `lib/steuern` (eine
  Quelle, § 108 AO), nie Beträge, Hinweis `STEUER_HINWEIS`. Vorlauf der Kündigungsfrist: `kuendigungVorlaufTage` (14).
- **Nachfassen — eine Leseregel:** `faellige` (lib/crm/followup.ts) kennt jetzt die Wiedervorlage geparkter Deals
  (`v:dealwiedervorlage:<id>`, Regel `dealWiedervorlagen`, auch in `werIstDran`); verschieben/erledigen setzt die nächste
  Wiedervorlage am Deal (+90 Tage ohne Angabe), absagen → 400. Der Datenumzug der Altfelder zu echten Follow-ups ist offen.
- **Follow-up am Termin:** `FollowUp.terminUid` (Schlüssel wie `Aktivitaet.terminUid`); die Verbindungsprüfung zieht den Vortag
  nach (`followup-termin-verschoben`, von Hand verschobene bleiben) und verknüpft „Termin vorbereiten“ bestätigter Buchungen
  (`buchung-followup-ohne-termin`) — Buchungen selbst fasst sie nicht an (R-K2). Seit F2 setzt die Freigabe `terminUid` gleich
  (Text ohne Datum), „Neu zuordnen“ hängt Follow-ups mit um, `followup-termin-tot` („Vom Termin lösen“) räumt Verweise auf
  gelöschte Termine; „Nachbereiten“ in der Akte legt das Follow-up mit `terminUid` an (Text „Termin nachbereiten“).
- **Familie (F2 N4):** `Mensch.kontaktId` entfernt (kein Schreibweg, keine Pflege) — Familie ↔ CRM nur über gleichen Namen.
  Verbindungsprüfung `familie-tag-mensch-tot` (lib/crm/verbindungen-familie.ts): Wichtiger Tag mit totem `menschId` → entfernen
  (mit eigenem Datum nur der Verweis). `app/api/netzwerk/verlauf` ist entfernt (F2 M7: kein Aufrufer).
- **Verbindungsprüfung K6a** (`lib/crm/verbindungen-termine.ts`): `event-termin-verwaist` („Termin entfernen“ — iCloud über
  `terminLoeschenServer`, nach Vorschau/Rückfrage, nie mit Gästen, nie ein Serien-Vorkommen), `termin-waise-neu` (#100: gelöschter
  Termin mit CRM-/Aufgaben-Bezug + genau EIN neuer Termin gleichen Titels ±1 Tag → „Neu zuordnen“ hängt Bezug
  (`bezuegeUmhaengen`) und Meetings um; Titel nur aus „Meeting: …“ bzw. Aufgabentitel). Reparatur vor K1 (Meetings sonst „tot“).
  Loader `ladeTermineStand` (Holfenster, Titel nur zum Vergleichen).
- **Event-Spiegel im Takt:** `eventSpiegelImTakt` (lib/kalender/spiegel-server.ts, alle 30 Min. aus /api/zoe/takt, gestaffelt über
  `lib/kalender/takt-jobs.ts`) — Änderungen am Event ohne Bestand-PATCH (ZOE, Heads) ziehen den Termin nach (U1 B3: nur eigene,
  künftige, geänderte). Eine Absage LÖSCHT im Takt nie: einmal Glocke (Art `kalender`, an die Zuständige bzw. den Haushalt, Marke
  `weg`), gelöscht wird per Klick „Termin im Kalender löschen“ auf der Event-Seite (`POST /api/kalender/spiegel { art: 'event',
  id, aktion: 'loeschen' }` → `eventSpiegelLoeschen`).
- **ZOE `freie_zeit`** (nur lesen, Register frei, `LESEND`): `freieZeitFuer` — nur Zeiten, nie Titel; legt nichts an. Angebot:
  `components/os/crm/angebot/TerminVorschlag.tsx` („Termin zum Besprechen vorschlagen“ → freie Zeit → Termin-Entwurf mit
  Kontakt/Firma/Deal; erst „Speichern“ legt an).
- **Zeit-Auswertung:** Planen-Blöcke (`X-MAKE-ART:block` + `X-MAKE-BLOCK`) = Kategorie `block` (Vorrang unter Fokus),
  `minuten.bloecke`, `jeBlock` je Unterart (`BLOCK_NAME`). `_App/Woche` enthält die Zeit einer Person NUR mit ihrer Einwilligung
  (F2 H1: `brain-bruecke--<haushalt>.zeitFreigabe`, Standard leer; POST /api/brain/app `{ zeitAuswertung: true|false }` nur für
  sich selbst) — ohne Kontakte; `appDatenLaden(…, { mitZeit: true })` nur im Spiegel, der Riegel kennt `zeitBestaende` (Kalender-
  Stand, `zeit`/`zeit--<p>` der Eingewilligten). Termin-Zeiten für Modellpfade (`terminZeitenLesen`) nach `fuerZoe`; `termineFuerZoe`
  lässt abgesagte weg.
- Tests: `tests/kalender-k6a.test.ts`, `tests/crm-verbindungen.test.ts` (4 neue Prüfungen), `tests/brain-app-bruecke.test.ts`.

## Kalender — Google Workspace für Business/MAKE (03.10., nur lokal, Branch `google-kal`; Einrichtung: `GOOGLE_KALENDER_EINRICHTEN.md`)
Kevin 03.10.: „Wir haben nur den Kalender bei Google für MAKE und alles andere läuft über MAKE OS.“ **Business-/MAKE-Termine jeder
Person ↔ Google Kalender dieser Person, in beide Richtungen; Privat/Familie/Gemeinsam bleiben MAKE OS + iCloud.** Jeder MAKE-OS-Kalender
hat genau EIN externes Zuhause (kein Termin in zwei Quellen).
- **Allgemeine Google-Verbindung je Person** (`lib/google/verbindung.ts`, kennt keinen Kalender): OAuth 2.0 Code + PKCE (S256) + `state`
  (einmalig, 15 Min., gehört der Person der Sitzung), `access_type=offline`, `prompt=consent`, **`include_granted_scopes=true`**,
  `hd`/Domain-Prüfung (`GOOGLE_ERLAUBTE_DOMAIN`: Adresse UND `hd`-Anspruch, sonst Token sofort widerrufen). Scopes je **Funktion**
  (`GOOGLE_FUNKTIONEN`: `basis` = `openid email`, `kalender` = `calendar.events` + `calendar.readonly`) — ein weiteres Modul (z. B. Gmail) trägt
  nur seine Scopes ein und holt sein Token über `googleZugriffstoken(person, funktion)`; eine Verbindung, ein Refresh-Token. Bestände
  `google-verbindung--<person>` (Token verschlüsselt, nie im Browser/Log; `googleStatus` liefert nur maskierte Adresse + Zustände) und
  `google-oauth-zustand`. Erneuern (ein Lauf je Person), `invalid_grant` → „getrennt“ + EINE Glocke, Trennen = Widerruf bei Google + Grabstein
  (`v: 0`). Anfragen nur an `*.googleapis.com`/`accounts.google.com` (`lib/google/http.ts`: 401 → einmal erneuern, 429/403-Kontingent → `GoogleUeberlastet`
  mit Retry-After). Umgebung: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_RUECKRUF_URL` (sonst `MAKE_OS_ADRESSE` + `/api/google/rueckruf`),
  `GOOGLE_ERLAUBTE_DOMAIN` — ohne ID/Secret sichtbar aus. Setzen per `deploy/google-verbinden.sh` (fragt verdeckt, wie `icloud-verbinden.sh`).
- **Routen:** `/api/google/{status,verbinden,trennen,rueckruf}` (allgemein; **nur die eigene Person**, Dienstweg 403 — `lib/google/zugang.ts eigenePerson`),
  `/api/kalender/google` (Status, `abgleichen|voll|kalender`), `/api/kalender/google/umzug`, `POST /api/kalender/google/meldung` (Push-Webhook, ohne Sitzung).
  Middleware: genau der Webhook (POST) ist offen, und der Rückruf darf cross-site navigiert werden (`lib/zugang/cross-site.ts`, einzige Ausnahme; die Sitzung gilt weiter).
- **Spiegel = ICS-Brücke** (`lib/kalender/google/abbilden.ts`): ein Google-Ereignis (`singleEvents=false`: Serie = Master + Ausnahmen) wird zu einem
  ICS-Objekt und läuft durch denselben Kern wie iCloud (`termineAus`, ical.js: Serien, EXDATE, Zeitzonen, 25.10.-Umstellung; Einzeltermine in der doppelten
  Stunde als UTC). Dieselbe `Termin`-Form → Kalender, Heute, Wochenplan, ZOE, Bezüge, Verfügbarkeit, Spiegel, Verbindungsprüfung unverändert. Neu optional
  `Termin.link` (Meet-Link, nur https) und `KalenderEintrag.quelle/person/ich`. Bestand `kalender-google--<person>` (`stand.ts`: Ereignisse schlank, `syncToken`,
  Zustand, Kanal, `eigene` ETags); **`ladeStand()` legt die Google-Kalender über den iCloud-Stand** (`ladeStandIcloud` = nur Platte; `abgleichen`/`frischerStand`
  geben den Stand MIT Google zurück). Kalender in MAKE OS: „MAKE <Vorname> (Google)“, Kennung `google-<person>`, Schlüssel `google-<person>|uid(::RID)`,
  `calendar-cache` Kategorie `holding`; `kalender-einstellungen` trägt NIE etwas von Google — `ladeEinstellungen()`/GET legen `google` (Name → Person) zur Laufzeit dazu
  (Zuordnung `zuordnung`, Space Business, „zählt als belegt“).
- **Lesen** (`abgleich.ts`): erste Lesung ab heute − 90 Tage (`timeMin`, `showDeleted=true`), danach `syncToken`; **410 → Bestand verwerfen und sofort voll neu**;
  abgesagte Vorkommen als EXDATE (Fallback über die Instanz-Kennung); Echo: ETags eigener Schreibungen zählen nicht als „von außen“, ein Abgleich schreibt NIE nach
  Google (kein Ping-Pong); Fehler: 401 → erneuern, `invalid_grant` → getrennt, 403-Kontingent/429 → Pause (Retry-After, sonst 2 → 30 Min.), 5xx Backoff;
  `abgleichAlter` („vor X Min.“, ab 30 hervorgehoben — Kalender-Kopf, HOI-Befund `kalender-google`); Push **während** eines Laufs → ein Nachlauf.
- **Push** (`kanal.ts`): `events.watch` je Person nur mit öffentlicher HTTPS-Adresse, Kanal `mk-<person>-<24 hex>`, Token nur als SHA-256 im Bestand, Erneuerung ab 36 h
  Restlaufzeit (neuer Kanal, dann alten stoppen), Webhook prüft Kennung + Token (konstante Zeit) + Ressourcen-ID, sonst 403 leer; Fehlversuche je Netz gedrosselt, Anstoß je Person
  höchstens alle 5 s; liefert nie Daten. Ohne Push: Takt alle 5 Min. (`takt.ts`; mit Kanal 30 Min.).
- **Schreiben** (`schreiben.ts`, aus `icloud.ts anlegen/aendern/loeschen/antwortSenden` verteilt nach dem Kalender des Termins): `If-Match` mit dem ETag, 412 → `KalenderKonflikt`
  (**Google gewinnt**, „deine Fassung“ bleibt im Browser, „Meine Fassung speichern“ auf dem neuen Stand); Einladungen nur nach Klick (`EinladungNoetig` VOR dem Aufruf, `sendUpdates=all`
  nur dann, sonst `none`); eigene Kennung `extendedProperties.private.makeOsId` = UID in MAKE OS, Google-ID aus der UID abgeleitet (`eventIdFuer`, idempotent; 409 → `schonDa`; früher
  Gelöschtes wird per `PUT` wiederhergestellt); Serien anlegen ja, ändern/löschen nein; Ergebnis sofort im Bestand + `calendar-cache`.
- **Zuordnung — EINE Stelle:** `kalenderZiel(person, art)` (`lib/kalender/google/ziel.ts`; `art` = `business|privat|gemeinsam`): business → Google der Person (nur schreibbar + verbunden), sonst iCloud
  wie heute (Rückfall = heutiger Stand). Wer neue Termine schreibt, fragt nur dort: `terminAnlegenServer({ bereich })` (**Event-Spiegel** besuchter Events einer Person, **Netzwerken-Termin** im Kalender der
  zuständigen Person → business), Browser-Dialog `POST /api/kalender/termin { bereich }` (Business-Bereich der Kalenderseite → Standard Google der Person), Buchungsseite (`zielKalender` = Name, auch
  der Google-Kalender). Blöcke/Fokus/Plan, Familie und ZOE-`plan_block` bleiben iCloud. Bestehende Spiegel werden über ihre UID dort nachgezogen, wo sie liegen.
- **Umzug iCloud → Google** (`umzug.ts`): eigene Aktion, Vorschau (nichts geschrieben), dann ausdrücklicher Klick: Sicherung ZUERST (`kalender-umzug-sicherung--<person>`, 30 Tage, Takt räumt auf), je Termin
  Google anlegen (feste neue UID `makeos-um-…`), Bezug + Meetings + Follow-ups + Events/Teilnahmen/Buchungen umhängen, ERST DANN iCloud löschen; nie Gäste/Serien/Blöcke/Fokus; idempotent.
- **Recht:** Register `kalender-google--*` (ausgenommen: Löschung nur in Google, Art.-17-Lauf zählt `inGoogleZaehlen`), `google-verbindung--*` (Haushalt), `google-oauth-zustand`, `kalender-umzug-sicherung--*`;
  VVT „Kalender (Google Workspace)“ (`verarbeitungKalenderGoogle`, wird beim Öffnen von Stammdaten nachgetragen, sobald Google eingerichtet ist), AVV in der Workspace-Admin-Konsole.
- Tests: `tests/google-*.test.ts` (abbilden, verbindung, abgleich, route, webhook, ziel, umzug, lesen), Fakes in `tests/fixtures/google-fake.ts` / `icloud-fake.ts`.
  **Rückweg:** nur neue, eigene Bestände und optionale Felder — Details `GO_LIVE_CHECKLISTE.md` › „Google Kalender“.
- **Weitere Konten je Person, nur lesen (30.10., Branch `weitere-kalender`; GOOGLE_KALENDER_EINRICHTEN.md › 10, UPDATES.md 30.10.):** Kevin: „ein zweites Konto bei MAKE OS
  anlegen“ — Arbeitskalender bei anderen Firmen gegen Doppelbuchungen. Die Haupt-Verbindung bleibt bit-gleich; alles Neue in eigenen Beständen: `google-zusatz--<person>`
  (lib/google/zusatz.ts: ≤ 5 Konten `gz-<uuid>`, Token verschlüsselt, Status nur maskiert), `kalender-google-zusatz--<person>` (lib/kalender/google/zusatz.ts: Spiegel je
  gewähltem Kalender, Kennung `gz-<16 hex>`), `google-zusatz-zustand`. Scopes NUR `openid email calendar.readonly`, `prompt=consent select_account`; Domains nur aus
  `GOOGLE_ZUSATZ_DOMAINS` (leer = aus, `zusatzDomainPasst`), Haupt-Adresse/doppelt/fremde Domain → Token sofort widerrufen. Rückruf über DENSELBEN Pfad
  `/api/google/rueckruf` (`istZusatzState` → `zusatzAbschliessen`, Rückkehr `?google-zusatz=…`) — keine zweite Cross-Site-Ausnahme. `invalid_grant` → „abgelaufen“ + EINE
  Glocke (`ZUSATZ_MELDUNG`), „Neu verbinden“ = `zusatzStarten(person, { konto })`. Abgleich nur GET (`anfrageMitToken` in lib/google/http.ts), Takt alle 5 Min. ohne Push
  (`zusatzJobsImTakt` in takt-jobs.ts). Überlagerung `mitZusatz` (lib/kalender/icloud.ts) → `KalenderEintrag.quelle: 'google-zusatz'`, nie schreibbar (`ortVon`/`antwortSenden`
  → 403), Termine tragen `persoenlich` (`istPersoenlicherKalender`) — damit „Belegt“ für alle anderen, `werFuerTermin` = Person, neutral „Weitere Termine · <Vorname>“
  (`NEUTRAL_ZUSATZ_VORSATZ`, Einstellungen-Feld `zusatz` → Space Business). Dieselbe UID im Stand zählt nur dort. Überschneidungs-Hinweis rein `ueberschneidungen`, Route
  `GET /api/kalender/google/zusatz?start&ende` (NeuerTermin fragt vor dem Speichern, „Trotzdem speichern“), Termin-Route liefert `ueberschneidungen` mit — nie blockieren.
  Recht: Register (mit Angaben), `PERSON_BESTAENDE`, Art. 17 zählt (`inZusatzZaehlen`), Konto löschen widerruft (`zusatzAlleTrennen`), VVT `vv-kalender-google` ergänzt
  (alte Fassung über `ALTE_FASSUNGEN`). Oberfläche `components/os/kalender/GoogleZusatzKonten.tsx`. Tests `tests/google-zusatz-{verbindung,kalender}.test.ts`.

## Gmail in der Inbox (03.10., nur lokal, Branch `gmail`; Einrichtung: `GOOGLE_GMAIL_EINRICHTEN.md`)
Kevin 03.10.: Mails ziehen von IONOS zu Gmail (Workspace, `makeinnovation.de`) — „Google ist nur die Verlängerung. Am Ende soll alles bei uns online laufen.“ Gewählt: **Lesen & zuordnen · Antworten per Klick · Aufgaben aus Mails.**
- **Andocken an die Google-Verbindung (keine zweite):** `GOOGLE_FUNKTIONEN.gmail` = NUR `gmail.modify` (lesen, markieren/archivieren, senden, `history`/`watch`/`sendAs`; kein `mail.google.com/` und kein überflüssiges `gmail.send`; kann nicht endgültig löschen). Inkrementell: `verbindungStarten(person, ['gmail'])` ergänzt (`include_granted_scopes`, `login_hint`), `angefordert` im Zustand → der Rückruf richtet NUR das neu Angeforderte ein (ein Gmail-Zusatz setzt den gewählten Kalender nie zurück) und führt nur-Gmail zurück nach `/os/inbox?google=…`. Host `gmail.googleapis.com` steht in `GOOGLE_HOSTS`. Knopf „Gmail verbinden“ in der Inbox (`components/os/inbox/GmailVerbinden.tsx`), Hinweis + Link in den Kalender-Einstellungen. Trennen räumt auf (`lib/google/trennen.ts`: `users.stop` + Spiegel weg), `gmailAusschalten` nur Gmail.
- **Spiegel je Person** (`lib/gmail/*`): Bestände `gmail-stand--<person>` (Köpfe: Von/An/Cc/Betreff/Datum/Message-ID/Thread/Labels, Ausschnitt, Anhang-Metadaten, Zustand, `historyId`, Aliase) und `gmail-text--<person>` (Textkörper; `adressen` je Eintrag für Art. 15/17). Erstabgleich 30 Tage Posteingang + Gesendet (Zähler VOR dem Lesen), danach `history.list`; **404 → Spiegel verwerfen, sofort voll neu**; nur INBOX/SENT (nie DRAFT/SPAM/TRASH), schon Gespiegeltes bleibt beim Archivieren. Takt (`lib/gmail/takt.ts`, im `/api/zoe/takt`): alle 2 Min., mit Push alle 15; Fehler wie beim Kalender (401 erneuern, 429/Retry-After, `invalid_grant` → „getrennt“ + EINE Glocke über den Kalender-Weg). Aufbewahrung: Frist **`mail-spiegel` 180 Tage** (30–730; `loeschfristen.ts`, Lauf-Schritt 11b `gmailAufraeumen`) + höchstens 1500 Nachrichten. **Nie im Spiegel:** Anhang-Inhalte, HTML, Bilder.
- **Echtzeit optional** (`lib/gmail/meldung.ts`, `POST /api/google/gmail/meldung`, ohne Sitzung — Middleware nur für diesen Pfad): `users.watch` auf Pub/Sub, Push mit **OIDC-Token von Google** (RS256 gegen die öffentlichen Schlüssel, `iss`, `aud` = `GMAIL_PUSH_AUDIENCE`/Webhook-Adresse, `email` = `GMAIL_PUSH_DIENSTKONTO`, `exp`); ohne Einrichtung IMMER 403, Fehlversuche je Netz gedrosselt, ein Anstoß je Person alle 5 s, nie Daten. Umgebung `GMAIL_PUBSUB_THEMA`, `GMAIL_PUSH_DIENSTKONTO`, `GMAIL_PUSH_AUDIENCE` (`deploy/google-verbinden.sh` fragt optional).
- **Nie fremd lesbar / nie automatisch senden:** alle Routen (`/api/gmail`, `/nachricht`, `/anhang`, `/senden`, `/entwurf`) nur über `eigenePerson` (Sitzung, Haushalt; **Dienstweg 403**, ZOE/Takt/Skripte können weder lesen noch senden; Malin liest nie Kevins Mails, der Spiegel trägt die Person im Namen). Senden: `anfrageId` + `einmalig`, Absender nur eigene Adresse/verifizierter „Senden als“-Alias, Antwort im Thread (`threadId`, `In-Reply-To`, `References`, `Re:`), Empfänger geprüft (kein Zeilenumbruch, ≤ 20), **Art. 18 → 409**, **§ 7 UWG:** werbliche Wörter (`werbeWoerter`) + rote Mail-Ampel/Werbesperre → Rückfrage 409 `uwg`, die Person entscheidet. Gesendete Mail sofort im Spiegel + Verlauf. Kein Mailtext in Protokollen (`protokolliere('gmail', …)` nur Kennung).
- **MIME/HTML (`mime.ts`, `html.ts`, ohne Paket):** Nachrichtenbaum (`format=full`) → Kopf + Text (text/plain bevorzugt), Zeichensätze (UTF-8, Latin-1, **Windows-1252 selbst gelesen** — Node-TextDecoder liefert 0x80–0x9F falsch), RFC 2047, Quoted-Printable; Senden: UTF-8-QP, Header ohne Umbrüche. **HTML wird nie gerendert:** nur Text (Skripte/Styles/Frames weg, Bilder nie geladen und gezählt, Links `Text (echte Adresse)`, nur http(s)/mailto, Tracking-Parameter weg); die Oberfläche macht nur `http(s)`-Adressen anklickbar (`rel="noopener noreferrer nofollow"`). Anhänge nur als Download auf Klick (`application/octet-stream`, `attachment`, `nosniff`, `sandbox`, ≤ 25 MB, frisch aus Gmail).
- **Zuordnung & Verlauf (`zuordnung.ts`):** Absender/Empfänger → Kontakt über ALLE Adressen (`alleAdressen`; Sammeladressen nie) → Firma/offener Deal, mit Mail-Ampel; **Anzeige auch für eingeschränkte/gesperrte Personen (gekennzeichnet), Verlauf nur über `kontakteFuerVerarbeitung` + `ausgenommen`.** Verlauf der Kontaktakte (seit 06.10. NUR nach „Zuordnen“, lib/inbox/verlauf.ts): je Mail EINE Zeile (`antwort` = vorhandenes Wärme-Signal, gesendet `mail`) mit Betreff + `Aktivitaet.mailLink` (`/os/inbox?offen=gmail-<id>`, gesäubert in `saeubereKontakt`; eine Zeile in `aktivitaeten-teile.tsx`), idempotent über `bezugMail`. Unbekannter Absender: „Kontakt anlegen“ = `/api/crm/anfrage` (Kanal Mail → Herkunft „selbst“, Vertrag/Anbahnung, „Antwort auf Anfrage“, zählt als Marketing-Lead über „Anfrage über …“).
- **Inbox-Oberfläche:** seit 06.10. die EINE Inbox 2 (Abschnitt „Inbox 2“) — Gmail ist dort eine Quelle neben IMAP; Gespräch, Antworten, ZOE-Entwurf
  (`lib/inbox/entwurf.ts`), Aufgabe/Follow-up/Termin/Kontakt (`lib/inbox/aus-gespraech.ts`) gelten für alle Quellen. `/api/gmail` (Stand, Abgleich,
  Markieren, Ausschalten) und `/api/gmail/anhang` bleiben; `/api/gmail/{nachricht,senden,entwurf}` sind entfernt (→ `/api/inbox/*`). **Verlauf der
  Kontaktakte nicht mehr automatisch**, nur nach „Zuordnen“ (`lib/inbox/verlauf.ts`).
- **Recht:** Register `gmail-stand--*`/`gmail-text--*` (entfernen, Frist Mail-Spiegel; Art. 15/17 über `mapEintraegeRaus`, die Antwort des Löschlaufs zählt „dort in Gmail löschen“ über `nurInApple`), VVT „E-Mail (Google Workspace)“ (`verarbeitungEmailNachtragen`), HOI-Befund `gmail`. Tests: `tests/gmail-*.test.ts` (mime, abgleich, zuordnung, route, webhook, verbinden), Fake `tests/fixtures/gmail-fake.ts`. **Rückweg:** nur neue Bestände + optionale Felder (`Aktivitaet.mailLink`, Frist `mail-spiegel`) — Details `GO_LIVE_CHECKLISTE.md` › „Gmail in der Inbox“.
- **Offen/Befund:** `/api/oauth/callback` (Whoop/M365) wird von der Cross-Site-Regel (`middleware` → `crossSiteVerboten`) bei einer Navigation vom Anbieter blockiert — siehe Bericht; nicht geändert.

## WhatsApp Business in der Inbox (07.10., Inbox 2 Paket 5, Branch `whatsapp` auf `inbox-2`, nur lokal; Schritte für Kevin: UPDATES.md 07.10.)
Kevin 06.10.: eigene Business-Nummer direkt bei Meta (Cloud API — kein Coexistence, kein Drittanbieter, keine inoffiziellen Bibliotheken),
Bereich MAKE Innovation, ZOE nur Vorschlag + Klick. Fakten NUR aus `research/inbox/FAKTEN_WHATSAPP_IMAP.md` bzw. offizieller Meta-Doku (URL im
Code-Kopf), sonst „Annahme“ im Kommentar.
- **Nummer = Instanz, nicht Person** (`lib/whatsapp/konfig.ts`): `WHATSAPP_TELEFONNUMMER_ID`, `_WABA_ID`, `_ZUGRIFFSSCHLUESSEL`, `_APP_GEHEIMNIS`,
  `_VERIFY_TOKEN`, `_BEREICH` (Vorgabe `ug`; nur Business — `bereichZulaessig`, Privat nie), `_PERSONEN` (optional) — gesetzt NUR über
  `deploy/whatsapp-verbinden.sh` (verdeckt, Schlüssel genau einmal, Verify-Token aus Zufall, `--entfernen`). Fehlt etwas: alles aus (Webhook 404).
  Graph-API-Version NUR in `lib/whatsapp/graph.ts` (`GRAPH_VERSION`); alle Anfragen an Meta nur über `graph`/`graphUrl`/`medienLaden`
  (Schlüssel nur im Kopf, Medien nur an Meta-Hosts `MEDIEN_HOSTS`, keine Umleitungen; Tests: `_fetchSetzen`).
- **Zugang** `whatsappFuer(person)` (lib/whatsapp/server.ts): Haushalt des Inhabers (+ `WHATSAPP_PERSONEN`). Routen `/api/whatsapp/{senden,vorlagen,
  status,medien}` nur `eigenePerson` (Dienstweg 403 — ZOE/Takt/Skripte lesen und senden nie). Registrieren (`status` POST `registrieren`, PIN nie
  gespeichert, `data_localization_region: DE`) nur der Inhaber.
- **Webhook** `/api/whatsapp/webhook` = Register-Klasse `offen` (in `OFFEN_ERLAUBT`), Middleware `WHATSAPP_WEBHOOK` (GET+POST, ohne Origin-Prüfung):
  GET nur mit Verify-Token (zeitkonstant, gedrosselt), POST nur mit `X-Hub-Signature-256` über den ROHKÖRPER (`signaturGueltig`), ≤ 512 KB,
  idempotent über die WAMID (`webhookAnwenden`, rein), nur Meldungen der eigenen Telefonnummer-ID, schnell 200 leer; Medien danach (`after`,
  Rückfall Takt `whatsappJobsImTakt`). Schreiben scheitert → 500 (Meta wiederholt bis 36 h).
- **Bestände** (beide je Instanz): `whatsapp-spiegel` (Nachrichten WAMID → `WaNachricht`, Gesprächspartner wa_id → Profilname, `zuletztEingehend`,
  `gelesenBis` — geteiltes Postfach), `whatsapp-zustand` (Webhook-Zähler, Telefon-Angaben/Vorlagen als Cache, Schlüssel-Zustand; keine
  Personendaten, in `RAUSCHEN`). Medien: `bildAblegen('whatsapp-medien', …)` (Name = Fingerabdruck der WAMID, `.bin`), nie Klartext.
  **Der Spiegel ist die einzige dauerhafte Kopie** (Meta ≤ 30 Tage) — nie nach Anzahl kürzen, nur Frist `whatsapp-spiegel` (180 T., bis 3650;
  § 257 HGB offen) und `whatsapp-medien` (90 T.), Morgenlauf Schritt 11c (`lib/whatsapp/aufraeumen.ts`). Dateien ohne Nachricht löscht der Takt.
- **Strom** (`lib/whatsapp/strom.ts`): EIN Postfach `pf-<uuid aus der Telefonnummer-ID>` (`postfachIdFuer`) mit dem Bereich der Nummer; je wa_id ein
  Gespräch `wa~<postfach>~<wa_id>`; Fach über `fachVon` (Text statt Betreff); `Gespraech.whatsapp = { nummer, fenster,
  profilname? }` (24-h-Fenster: `fensterBerechnen`, lib/whatsapp/typen.ts). Köpfe als `StromKopf` (ganzer Text in `ausschnitt`, dazu `wa` = Art,
  Zustellstand, Medien-Zustand — `kopfInfo`) — Gespräch öffnen, Verlauf nach „Zuordnen“ (Bezug `wa-<WAMID>`), ZOE-Entwurf laufen ohne Sonderweg.
  Zuordnung: Telefon/SMS der Akte (`telefonIndex`, mehrdeutige Nummern nie), nur Anzeige bis zum Klick; eine per „Zuordnen“ GEWÄHLTE Akte
  (`kontaktId`, auch bei mehrdeutiger Nummer — Auswahl `kontext.kandidaten`, `telefonKandidaten`) gewinnt (`bestaetigteNummern`).
- **Screener für Nummern (07.10. abends, Branch `inbox-whatsapp-ui`):** unbekannte Nummer (keine Akte, nie zugelassen, nie von uns angeschrieben)
  → „Neue Absender“ wie bei Mail; Schlüssel im Inbox-Zustand `+<Ziffern>` (`absenderSchluessel`, lib/inbox/zustand.ts) — je Person, Blocken blendet
  nur aus. Art. 17: `inboxZustandOhne` (lib/crm/person-weitere.ts) nimmt Nummer-Entscheidungen und den Zustand der WhatsApp-Gespräche der Person
  (Schlüssel `wa~…~<Nummer>`) heraus, Art. 15 zählt sie. „Gelesen bis“ = jüngste vorhandene eingehende Nachricht (nicht „jetzt“).
- **Verlauf/CRM (07.10. abends):** gesendet = eigene Aktivitäts-Art **`whatsapp`** („WhatsApp-Nachricht“, Ansprache wie `linkedin`: Stufe
  angesprochen, Wiedervorlage +5, Kategorie „E-Mails & Nachrichten“, Scoring `angesprochenAm`, Zusammenfassung), eingehend `antwort` (kanal-neutral,
  Text „WhatsApp erhalten“). Der Webhook zieht den Verlauf bestätigter Gespräche sofort nach (`after` → `verlaufNachziehen` je Person mit Zugang).
  „Kontakt anlegen“ = `/api/crm/anfrage` mit Kanal **`whatsapp`** (`ANFRAGE_KANAELE`, Person mit `telefon`, keine Mail, keine Einwilligung
  „Anfrage“ — es gibt keinen Einwilligungs-Kanal WhatsApp): Dublette über die Nummer (eine Akte → dort anhängen, mehrere → 400). Rückweg: der
  alte Stand kennt die Art `whatsapp` nicht und verwirft solche Zeilen beim nächsten Speichern der Akte — nach dem erneuten Upload stellt
  `verlaufNachziehen` sie aus dem Spiegel wieder her (idempotent über den Bezug).
- **Senden** (`lib/whatsapp/senden.ts`): frei nur bei offenem Fenster (sonst 409 `fenster`, nichts an Meta), Vorlage jederzeit aber nur APPROVED
  (Name+Sprache, Platzhalter vollständig), Art. 18 → 409, Werbesperre → keine MARKETING-Vorlage, `einmalig` + Bremse 2 s je Person, immer EIN
  Gespräch. Fehlercodes → `metaFehler` (lib/whatsapp/fehler.ts); `erneuern` (190, 0, 3, 10, 200–299, 131005) → EINE Glocke `postfach`
  „Verbindung erneuern“ je Person mit Zugang (`tokenZustand`). Keine Lesebestätigungen an Meta.
- **Recht:** Speicher-Register `whatsapp-spiegel` (Art. 17 `waOhnePerson` über `PersonMerkmale.telefone` + Nennung; Art. 15 `zaehlen`),
  `whatsapp-zustand`, `whatsapp-medien` (ausgenommen, über die Nachricht); VVT `vv-whatsapp` (`verzeichnisVervollstaendigen({ whatsapp })`),
  Empfänger `meta-whatsapp` (Start archiviert), Art. 15 Bereich `whatsapp`, Konto löschen → `von` „[gelöscht]“, Konto-Export eigene gesendete.
- **Oberfläche** `components/os/whatsapp/`: `WhatsappKarte` (Einstellungen › Verbindungen), `FensterUhr`, `WhatsappAntwort`, `VorlagenWaehler`,
  `WaMedium` (Medien NUR auf Klick aus dem eigenen Server: Bild-Vorschau über blob: nur jpeg/png/webp/gif — nie SVG —, Audio-Element ohne
  Autoplay, sonst Download; `mediumAnzeige`), `WaSymbol`. **In der Inbox eingehängt (07.10. abends):** `components/os/inbox/WhatsappTeile.tsx`
  (`WaEtikett`, `WaKopf` = Profilname + Nummer + Fenster-Uhr, `WaZustell`, `WaAntwortInbox` = WhatsappAntwort + ZOE-Entwurf als Vorschlag),
  Gespräch/Liste/Postfächer erkennen `quelle === 'whatsapp'`; `anhangLink` führt WhatsApp auf `/api/whatsapp/medien?id=<WAMID>` (auch Beleg ablegen).
- **HOI** `whatsappBefunde` (lib/hoi/lage.ts) aus `lib/whatsapp/lage.ts` (nur eigener Zustand, kein Aufruf bei Meta): nicht eingerichtet → kein
  Befund; Schlüssel abgelehnt bzw. Qualität RED → rot („Verbindung erneuern“); noch nie Webhook, frische Aufrufe ohne Signatur, Qualität YELLOW,
  Medien gescheitert, „nicht zugestellt“ (7 Tage) → gelb. Nur Zahlen, nie Nummern/Namen.
- **Gemeinsame Dateien, die dieses Paket geändert hat (beim Zusammenführen mit `inbox-2` beachten):** `lib/inbox/strom.ts` (Feld `whatsapp?`),
  `lib/inbox/strom-server.ts` (`whatsappImStrom` in `stromRoh`), `lib/inbox/verlauf.ts` (WhatsApp in `nachrichtenVon`/`gespraechSignale`),
  `lib/inbox/aktionen.ts` (gelesen/ungelesen), `app/api/inbox/route.ts` (ETag), `lib/zugang/routen-register.ts`, `middleware.ts`,
  `tests/routen-register.test.ts`, `app/api/zoe/takt/route.ts`, `lib/store/{datei-huelle.mjs,datei-huelle.d.mts,memo.ts}`,
  `lib/crm/{speicher-register,person-weitere,loeschfristen,loeschfristen-lauf,datenschutz}.ts`, `lib/datenschutz/{art15,einrichtung,
  konto-daten,auskunft-server}.ts`, `app/api/{datenschutz/verzeichnis,crm/stammdaten}/route.ts`, `components/os/{VerbindungenView,SystemView}.tsx`,
  `deploy/env.server.beispiel`, UPDATES.md.
- Tests: `tests/whatsapp-{kern,route,oberflaeche,skript}.test.ts`, `tests/inbox-whatsapp-ui.test.ts` (Inbox × WhatsApp; nachgebautes Meta, kein Netz).

## Kampagne „Homepage“ — Homepage-Funde (30.10., Branch `homepage-funnel`, nur lokal; Plan `KAMPAGNE_HOMEPAGE_PLAN.md`, UPDATES.md)
Kevin 30.10.: Massen-Funnel auf Betriebe ohne/mit schlechter Website; Klickrunde: Mail Tag 0 + Anruf nach 72 h **auf eigenes Risiko**, OSM je Bezirk +
Google Maps nur von Hand, 20 je Abend, Absender aus dem Register, Gastro/Handwerk/Einzelhandel.
- **Funde sind keine Kontakte:** Bestand `kampagne-funde--<haushalt>` (EINE Schreibstelle `aendereFunde`, lib/funde/speicher.ts); in die Kartei erst mit
  der Freigabe im ZOE-Stapel (Art `fund`, `FUND_STAPEL_ART` in lib/funde/uebernehmen.ts) über den EINEN Anlege-Weg (`personAnlegen`, Weg „prospecting“:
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

## Brevo — nur Versand, CRM bleibt in MAKE OS (13./14.11., Branch `brevo`, nur lokal; UPDATES.md)
Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand.“ Kontakte, Deals, Follow-ups führt die Markttraktion; Brevo verschickt und meldet zurück.
- **„CRM in Brevo“ (`crmQuelle`) nicht wieder einbauen:** die Brevo-Karte zeigt den Schalter nur, solange er an steht (zum Ausschalten). Der Ausgang
  (lib/brevo/ausgang-server.ts) bindet nur `fulfillment` an `crmQuelle === 'brevo'`; `eingang`/`ergebnis` laufen mit ihrem eigenen Schalter, Aufträge `liste` kommen nur aus dem Newsletter-Abgleich.
- **Jeder Schreibaufruf an Brevo** nur über `brevoSchreiben` (Stundenbudget `brevo-schreibbudget`, `BREVO_SCHREIBEN=1`); nur lesende POSTs (Vorschau)
  über `brevoLesenPost` + `LESE_POSTS`. Nie Mailtexte, Betreffe, Links, IP oder Gerät in Bestände oder Protokolle.
- **Mail an EINE Person** nur über `vorlageSenden` (lib/brevo/senden-server.ts; Route `/api/brevo/senden`, `einmalig` + Riegel je Kontakt+Vorlage): Vorlage aus
  `brevo-vorlagen` (Kürzel „GRUPPE-NR“, `kuerzelAus`), Anwalt-Vorlagen mit zweiter Bestätigung (`brauchtAnwaltBestaetigung`), Platzhalter `paramsPruefen`, Art. 18,
  Werbesperre, Ampel rot → nie; danach EINE Aktivität `mail` mit Spur `Aktivitaet.brevo` (`BrevoMailSpur`). Neue Auslöser (Werkstatt `brevo.vorlage`, ZOE …)
  legen nur einen Vorschlag ab — gesendet wird erst mit dem Klick über diesen Weg.
- **Automatisch nur Selbst-Ausgelöstes** (lib/brevo/automatik.ts: `doi` = `EINW-01`, `termin` = `TERMIN-01`), nur mit `BREVO_AUTOMATIK=1` + `BREVO_SCHREIBEN=1`
  (`automatikAn`), Vorlagen umstellbar über `BREVO_VORLAGE_DOI`/`BREVO_VORLAGE_TERMIN`. Ohne Schalter bit-gleich der alte Weg (Postfach). Keine weitere Art ohne
  Kevins Wort.
- **Rückmeldungen** nur über `POST /api/brevo/rueckmeldung` (Register `offen`, Middleware nur dieser Pfad; Token `BREVO_WEBHOOK_TOKEN` zeitkonstant, ohne 404,
  falsch 401) → Schlange `brevo-rueckmeldung-eingang` → `rueckmeldungAnwenden` (rein, lib/brevo/rueckmeldung.ts). Spam/Abmeldung = Werbesperre an JEDEM Kontakt
  der Adresse (Art. 18: nur das Sperrfeld); Hard-Bounce = `Kontakt.mailUnzustellbar` — Leser NUR über `hauptUnzustellbar` (lib/crm/ruecklaeufer.ts: Kanal-Ampel
  höchstens gelb) bzw. `ungueltigMitRuecklaeufern` (Kampagnen-Motor); `proxy_open` zählt nie. Neue Ereignis-Art → `ereignisArt` + Test in `tests/brevo-webhook.test.ts`.
  Nachtrag 14.11. (Kevin): Freigeben nur per Klick „Adresse geprüft, wieder freigeben“ (`POST /api/crm/datenschutz` `adresse-freigeben` → `unzustellbarFreigeben`
  + `ungueltigAendern({ weg })`, Dienstweg 403, Team nur eigene Kontakte, Art. 18 409); Hard-Bounce an eine FIRMEN-Adresse ohne Kontakt → `ungueltigAendern({ hinzu })`
  (kein Firmen-Feld); „verzögert“ (Soft) nie in der Akte; Werkstatt-Schritt TERMIN-01 nicht doppelt (`terminSchonRaus`); wegfallende Zustell-Vermerke einer
  Newsletter-Anmeldung stehen als Feldnamen im Protokoll (`zustellVermerkeWeg`).
- **Newsletter-Empfänger an EINER Stelle:** `newsletterEmpfaenger` in lib/brevo/newsletter-liste.ts (volle Einwilligung, nie `ausgenommen`, nie Sperrliste/Sammeladresse)
  — nicht verwechseln mit dem gleichnamigen `newsletterEmpfaenger` in lib/crm/marketing.ts (Ampel grün, CSV/ZOE/Heads). Liste in Brevo nur über den Abgleich
  (Ausgangs-Art `liste`; der Takt nimmt nur herunter und nur Adressen, die MAKE OS gesetzt hat). Versand nur `newsletterSenden` (Schalter `newsletterVersand`,
  Abgleich ≤ 24 h, Entwurf passt, bestätigte Empfängerzahl, `anfrageId`; Test-Mail nur an die eigene Konto-Adresse) — nie aus Takt, ZOE oder Werkstatt, nie `scheduledAt`.
- **Team-Konten (operativ):** Kontakte & Deals NUR über Modul `crm` → `/api/team/crm` → Filter `lib/crm/team-sicht.ts` (`crmFuerTeam`, Whitelist `TEAM_KONTAKT_FELDER`/
  `TEAM_DEAL_FELDER`, keine Beträge, Werbesperre nur setzen, kein Löschen); nicht in `TEAM_EINLADUNG_VORGABE`. ZOE/KI nie für Team-Konten: `zoeGesperrtFuer`
  (lib/zugang/operativ.ts, fail-closed) in kimmi, `fuehreAus`, KI-Tor (`ki-gesperrt:team-konto`), WhatsApp-/Telegram-Eingang, Markttraktion-Takt, Power Hour —
  neue ZOE-/KI-Eingänge mit Person rufen es ebenso. Inhalte (`INHALTE_ROUTEN`, `nurOhneInhalte`) für Team-Konten 403; neue Inhalte-Route dort eintragen.
  Seit 14.11. (Kevins Klickrunde): Power Hour für Team-Konten nur als Regelwerk über die Team-Sicht (`teamPowerHour`, lib/crm/team-powerhour.ts — nie Modell/ZOE;
  `werIstDran` mit `gehoert`); Brevo-Vorlagen-Mail an Kontakte der Team-Sicht (`teamSendenFreigabe`/`teamDarfSendenAn`, lib/brevo/team-senden.ts, Modul `crm`,
  fremd 403 vor jedem Brevo-Aufruf; Abholen/Vorschau/Newsletter nie); geteilte Kontakte (`TeamUmfang.geteilt`) nur Notiz/Aktivität, Stammdaten 403 `GETEILT_NUR_NOTIZ`.
- **Recht:** neue Brevo-Bestände ins Speicher-Register, Art. 17 in `person-weitere.ts` (Rückmeldungen, Eingang, Newsletter-Liste), Art. 15 Bereich `brevo`, VVT `vv-brevo` +
  `vv-brevo-rueckmeldungen` (neue Fassung → alte in `ALTE_FASSUNGEN`). Annahmen zu Brevo im Code-Kopf als „Annahme“ markieren, Quellen = offizielle Doku.
- **Homepage-Leads an Brevo (15.11., Branch `brevo-homepage-leads`, nur lokal; UPDATES.md 15.11.)** — Kevin: „Die Mail-Strecken laufen in Brevo, MAKE OS liefert
  dafür alles, was an Daten möglich ist.“ EINE Abbildung `lib/brevo/lead-daten.ts` (rein: `LeadFakten` → Kontaktfelder, Liste, EIN Ereignis), Feldplan als Daten
  `lib/brevo/lead-plan.ts` (`LEAD_FELDER` mit Modus immer · leer · rang · vereinen · plus; `neu` = fehlte am 15.11. in Brevo; Auswahl-Werte `LEAD_WERTE_VORGABE`).
  Neuer Kanal/neues Feld/neues Ereignis = Eintrag dort + Positivliste `EREIGNIS_MERKMALE` + Wächter in `tests/brevo-lead-daten.test.ts` — nie in einer Quelle
  selbst einen Brevo-Körper bauen. Quellen rufen NUR die Einhänger in `lib/brevo/lead-quellen.ts` (nach dem Speichern, ohne Netz, wirft nie, nie für eine
  unbestätigte Adresse); Weg `brevoLeadVormerken` (lib/brevo/lead-daten-server.ts): Schalter je Kanal (`aenderungen.lead…`, Vorgabe AUS) + `BREVO_SCHREIBEN=1` →
  Ausgang-Auftrag `lead`, sonst Probelauf. **Nie nach Brevo:** freie Texte, einzelne Antworten, Anschrift, Beträge, Bankdaten, Notizen, Verlauf — `LeadFakten`
  kennt dafür keine Felder (nur Kennungen, Zahlen, Tage, Ja/Nein, Bezeichnungen aus den eigenen Katalogen), vom Kontakt liest die Abbildung nur `LeadKontakt`.
  Art. 18 gar nicht (auch kein Probelauf), Werbesperre nur Kanal `sperre`. Gesendet wird nur, was Brevo kennt (`brevoAttributeLaden`, Bestand `brevo-attribute`);
  in Brevo legt MAKE OS nichts an. Der Stand in Brevo wird vor dem Setzen gelesen (`brevoKontaktLesen`) — Erstkontakt-Felder und Lifecycle nie überschreiben.
  Namen/Werte/Listen der Instanz: `leadFelder`/`leadWerte`/`leadListen` in den Brevo-Einstellungen, nie fest im Code. Vorschau `GET /api/brevo?nur=lead-daten`.
- Tests: `tests/brevo-*.test.ts`, `vor-upload-brevo`, `team-crm`, `team-inhalte`, `vor-upload-team-zoe`, `team-powerhour-geteilt`.

## Inbox 2 — EINE Inbox für alle Postfächer (06./07.10., nur lokal, Branch `inbox-2`; Konzept `INBOX_KONZEPT.md` mit Abschnitt 12, UPDATES.md)
Kevin 06.10.: „Die Inbox braucht ein Upgrade … dann müssen wir nur daraus alles ableiten können, schnell was passiert“ — „ZOE macht alles nur als Vorschlag“.
- **Postfach-Register je Person** (`lib/postfach/register.ts`, Bestand `postfaecher--<person>`; Typen `lib/postfach/typen.ts`): Quelle `gmail` (Eintrag `gmail`,
  nur Bereich/Name/Signatur — die Verbindung bleibt `google-verbindung--<p>`; ohne Eintrag erscheint Gmail mit `bereich: null` nur unter „Alle“) · `imap` (`pf-<uuid>`) ·
  `whatsapp` (nur vorbereitet: Typ, Kennung `wa~…`, Zustand „vorbereitet“, Platzhalter-Karte; Adapter folgt). **Bereich** = `privat` | feste Gesellschaft | `g-…` aus
  dem Gesellschafts-Register (sonst 400). **Passwörter NUR in `postfach-zugang--<p>`** (Hülle, nie in Antwort/Export/Protokoll; `zugangLesen` nur serverseitig).
  Anbieter-Voreinstellungen + Anleitungen `lib/postfach/anbieter.ts` (iCloud 993/587 + App-Passwort, IMAP-Benutzer ohne Domain; IONOS 993/465; „eigen“ mit `hostOk`).
- **Leitung** `lib/postfach/transport.ts`: imapflow/nodemailer (fest gepinnt, `logger: false`, TLS ≥ 1.2), `zielPruefen` (DNS → nie Loopback/privat/link-lokal/CGNAT),
  `fehlerUebersetzen` (nie Zugangsdaten im Text). Tests/Demo setzen Leitungen (`transportSetzen`, `lib/postfach/post-speicher.ts` = IMAP/SMTP im Speicher; Demo-Post
  `lib/postfach/demo-post.ts` nur mit `MAKE_OS_DEMO=1` + Anbieter `demo`, Passwort „falsch“ = Fehlerfall). Verbinden prüft ZUERST (`lib/postfach/pruefen.ts`: LOGIN,
  Ordner per SPECIAL-USE/Namen, IDLE gemessen), erst dann speichern (`lib/postfach/verwalten.ts`: hinzufügen · erneuern · einstellen · trennen).
- **Spiegel** `lib/postfach/spiegel.ts` (`imap-stand--<p>` Köpfe + Zustand je Postfach, `imap-text--<p>` Texte): Kopf = Gmail-Form + `postfachId/ordner/uidValidity/uid/
  wurzel/automatisch`; Kennung `<pf>:<e|g|a>:<UIDVALIDITY>:<UID>`. Rohnachricht → Gmail-Nachrichtenbaum (`lib/postfach/rfc822.ts`) → `nachrichtAus` — EIN MIME-Leser.
  Abgleich `lib/postfach/abgleich.ts` (Posteingang + Gesendet, Fenster 30 Tage, ≤ 300 neue je Lauf, Quelle ≤ 256 KB, BODYSTRUCTURE für Anhänge, Flags nachziehen,
  verschwundene UIDs raus, UIDVALIDITY neu → Ordner neu). Anmeldung abgelehnt → Zustand „anmeldung“, EINE Glocke (Art `postfach`), **keine weiteren Versuche** bis
  „Verbindung erneuern“ (`imapFaellig` false). Takt `lib/postfach/takt.ts` (im `/api/zoe/takt`: alle 2 Min., mit IDLE 15; IDLE-Wächter je Postfach im App-Prozess,
  `globalThis`-Register, höchstens 8; `MAKE_OS_IMAP_IDLE=aus`). Aufbewahrung Frist „Mail-Spiegel“ + 1.500/Postfach, Morgenlauf `imapAufraeumen`.
- **EIN Strom** `lib/inbox/strom.ts` (rein): Gespräche `gm~<thread>` / `im~<pf>~<20 hex>` (Union-Find über Message-ID/In-Reply-To/References, Schlüssel = Wurzel der
  ältesten Nachricht) / `wa~…`; Fächer `lib/inbox/faecher.ts` (ohne Modell: jüngste ECHTE Nachricht von uns → warten, Nachfassen ab 3 Tagen, > 30 verjährt;
  Rundschreiben am Kopf; Screener; Termine; Geld & Papier; `fristAus`), `lageBauen`, `zoeSatz`, `sortieren`. Server `lib/inbox/strom-server.ts` `stromFuer(person, filter)`
  mit EINER Filterstelle `imBereich` (bereich=X · space=business nur Business-Bereiche · space=privat nur Privat · ohne Filter alles Eigene; `null`-Bereich nur in „Alle“).
- **Zustand je Person** `lib/inbox/zustand.ts` (`inbox-zustand--<p>`: `spaeter`, `erledigt` bis Nachricht X, `zuordnung`, Screener `absender` je Adresse) — Übernahme aus
  `inbox-status`/`inbox-absender` (rein `uebernahme`, beim ersten Schreiben; Lesen schreibt nie). Aktionen `lib/inbox/aktionen.ts` (erledigt = Gmail archivieren / IMAP
  verschieben, gelesen = UNREAD/`\Seen`, später, zurück, zuordnen/lösen, zulassen/blocken/offen) — das Gespräch wird IMMER aus den eigenen Spiegeln neu gebaut.
- **Zuordnen nur per Klick** (`lib/inbox/verlauf.ts`): erst „Zuordnen“ schreibt den Verlauf der Akte (Betreff + Link, nie Text; nie Art. 18/Werbesperre/Sammeladresse),
  danach auch neue Nachrichten des Gesprächs (nach jedem Abgleich/Senden). Gilt auch für Gmail (bis 06.10. automatisch). Link `/os/inbox?offen=<Gespräch>` (Säuberer
  in `lib/make-one/crm.ts` kennt beide Formen); alter Link `?offen=gmail-<Nachricht>` wird auf das Gespräch umgelenkt.
- **Routen** (alle `person`/`eigenePerson` mit `NUR_EIGENE_POST`, Dienstweg 403, keine Personen-Parameter): `/api/inbox` (GET Strom mit ETag; POST Aktionen,
  `alle-erledigen` ≤ 200, `abgleichen`), `/api/inbox/gespraech` (Nachrichten, Antwort-Daten, Kontext, Vorschläge `vorschlaegeFuer`), `/api/inbox/senden` (Gmail-API bzw.
  SMTP des Postfachs; Absender = Postfach, fremde Absenderadresse → 400; `einmalig`; § 7 UWG/Art. 18 über `pruefeEmpfaenger`; Kopie in „Gesendet“ nur, wenn der
  Anbieter sie nicht selbst ablegt), `/api/inbox/entwurf` (ZOE-Entwurf auf Klick, `lib/inbox/entwurf.ts`, Bereich im Systemtext statt fester Firma),
  `/api/inbox/postfaecher`, `/api/inbox/anhang` (Download, `nosniff`/`sandbox`).
- **Ableiten:** Tageslauf (Schritt „postfach“ nur für die eigene Person), ZOE-Werkzeug `lies_postfach` und Inbox-Agent lesen `lib/inbox/zoe-sicht.ts` (nur Kopf +
  Ausschnitt); CRM-Signale nur noch Kalender; Fluss „Inbox“ aus den eigenen Spiegeln; Widget „ZOE & Inbox“ aus `/api/inbox`; Onboarding zählt Postfächer; „In der Inbox
  schreiben“ aus Akte/Prospecting über `lib/inbox/neue-mail.ts` (Sitzungsspeicher, nie Adresse/Text in der URL).
- **Oberfläche** `components/os/inbox/`: `InboxZwei` (Lagebild-Karte mit anklickbaren Zahlen + ZOE-Satz, Postfach-Leiste mit Punkt Smaragd/gelb/Granat, Hinweis
  „Verbindung erneuern“, Fächer, Wischen am Handy, Tasten j/k/e/s/a/r/Esc, `?neu=1`), `Gespraech` (Kontext rechts bzw. eingeklappt, „ZOE schlägt vor“), `Antwort`,
  `Postfaecher`, `BelegAusMail` (Anhang → `/api/beleg` → `/api/beleg/uebernehmen` in die Gesellschaft des Bereichs), `GmailText`, `GmailVerbinden`, `daten.ts`,
  `WhatsappTeile` (WhatsApp im Gespräch, Abschnitt „WhatsApp Business“).
- **Postfächer-Verwaltung unter Business (07.10. abends):** `GET /api/inbox/postfaecher?space=business` filtert auf dem SERVER (`postfaecherSicht`,
  lib/inbox/strom-server.ts, dieselbe Stelle `imBereich`): nur Postfächer mit Business-Bereich (ohne Bereich zählt nicht), nur Business-Bereiche zur
  Wahl, nur Absender-Entscheidungen aus Gesprächen dieser Postfächer. Ohne Parameter bzw. `space=privat`: alles Eigene. Wächter in
  `tests/inbox-whatsapp-ui.test.ts`.
- **Postfach ohne Bereich ist STRENG Privat (11.10., Prüf-Fund):** EINE Regel `postfachRaum` (lib/postfach/bereich.ts) für Teilen, Flows (Aufgaben, Ablegen, „aus Gespräch“) und die Anzeige;
  der Strom-Filter `imBereich` zeigt es nur ohne `space` (unter „Alle“) und bietet in jeder Sicht die Karte „… ist noch keinem Bereich zugeordnet“ (Server liefert nur `unzugeordnet`/`waehlbar`, nie
  eine Nachricht). Ohne Bereich kein „Kontakt anlegen“ (Lead), Aufgaben im Privat-Space, Ablegen in Business-Ablagen nur mit Bereichswechsel (Rückfrage). Ein verbundenes Gmail ohne Register-Eintrag
  deshalb unter Inbox › Postfächer einem Bereich zuordnen.
- **Ansicht, Flows, Kundenpostfächer (09.10., Branches `inbox-ansicht`/`inbox-flows`/`inbox-postfaecher`; UPDATES.md):** Bereichs-Leiste oben („Alle“ + je Bereich mit Ungelesen-Zähler, Server filtert);
  im Gespräch EIN Aktions-Block mit drei Hauptwegen Antworten · Ablegen · Aufgabe (Zuordnung Bereich › Projekt › Liste an EINER Stelle `lib/inbox/flows.ts` `aufgabenZiel`; Business-Postfach → Mandanten-Space
  `m-<firmaId>`, wenn die Firma ein aktives Mandat hat), Häkchen „danach erledigen“ je Browser. **Kundenpostfächer:** Bereich `m-<firmaId>` (CRM-Firma mit aktivem Mandat, Raum immer Business),
  Anbieter „Google Workspace / Gmail (App-Passwort)“ über IMAP (`research/inbox/KUNDENPOSTFAECHER.md`: unsere Google-App ist „Intern“, Fremd-Domains gehen deshalb nicht per OAuth).
- **Recht:** Speicher-Register (5 neue Bestände mit Angaben), Art. 15/17 (`imap-stand/-text` wie Gmail, `inbox-zustand` getilgt), Konto-Export/-Löschen
  (`postfach-zugang` nie im Export), VVT `vv-email-imap` (immer nachgetragen), Empfänger-Vorgaben `ionos`/`apple-icloud-mail`, HOI `postfachBefunde`.
- **Tests:** `tests/inbox2-rein.test.ts` (Lesen, Fächer, Fristen, Gespräche, Filter, Übernahme, Anbieter, Fehler, Vorschläge), `tests/inbox2-postfach.test.ts` (von Ende
  zu Ende mit `PostSpeicher`: Prüfen vor Speichern, Trennung, Passwörter nie in Antworten, stabile Kennungen, Zurückschreiben, Senden, abgelehnte Anmeldung, Zuordnen,
  Screener, Trennen); Gmail-Tests laufen über die neuen Wege.
- **Teilen, Suche, Aufgaben-Vorschläge (08./10.10., ROADMAP_Q4 Lücke 6 + Phase 1; UPDATES.md 10.10.):** Regeln rein in `lib/inbox/teilen.ts` (Sicht
  `postfachSichtbar`/`uebergabeSichtbar`/`bereichZugang`, EINE Such-Regel `nachrichtTreffer` inkl. Anhang-NAMEN), Server `suche-server.ts`, `uebergaben-*.ts`,
  `teilen-server.ts`. **Übergabe = Kopie** im Bestand `inbox-uebergaben--<haushalt>`; Anhänge als Datei NUR ausdrücklich angehakt (Bild-Ablage `inbox-uebergaben`,
  `ua-<uuid>.bin`, Download nur für die Beteiligten); Dateien fallen in `aendereUebergaben` mit weg (`ablageWeg`), verwaiste räumt der Löschfristen-Lauf — neue
  Schreibwege auf den Bestand IMMER über `aendereUebergaben`. „Zurückziehen“ nur `von`; `sperre` (Art. 18/Werbesperre) wandert mit; Frist wie der Mail-Spiegel
  (`uebergabenNachMailFrist`). **Aufgaben-Vorschläge:** Regelwerk ohne Modell `lib/inbox/aufgaben-vorschlag.ts` (`handlungAus`, `vorschlagKandidat`: nur eigene
  Gespräche bzw. Team/WhatsApp mit „kümmert sich“ = Person), Server `aufgaben-vorschlag-server.ts` (Takt 15 Min. mit Schalter je Person, Klick „Vorschläge holen“,
  Merker-Fingerabdrücke `inbox-vorschlaege--<person>`), Stapel-Art `inbox` → `/api/tasks/create` über `aufgabeAusGespraech`. Stapel-Titel NIE mit Betreff/Namen
  (steht dauerhaft in den ZOE-Entscheidungen). Wächter `tests/inbox-teilen.test.ts`, `tests/inbox-suche-uebergeben.test.ts`.

## Brain (lib/brain, seit 27.09.)
- Wahrheit ist der Vault (Markdown, Obsidian). Der Index (`lib/brain/index.ts`, SQLite FTS5 + Vektoren) ist abgeleitet — seit 05.10. mit Datenschlüssel nur im tmpfs/Arbeitsspeicher (`indexOrt`, nach jedem Start neu gebaut), lokal ohne Schlüssel als Datei (bei Zweifel löschen, der Takt baut neu).
- Suche immer über `suche()` in `lib/zoe/vault.ts` (nimmt den Index, sonst Dateisuche). Sicht (`darfSehen`) gilt VOR dem Ranking — nie nachträglich filtern.
- ZOE schreibt ins Brain nur über `lib/brain/inbox.ts vorschlagAblegen` (plus Zoe_Log). Menschen: Regeln (`lib/brain/regeln.ts`) und Freigaben. Nie Notizen überschreiben.
- Regeln (`00. Fundament/Regeln`) und Konstitution sind ANWEISUNGEN an ZOE — nur `status: aktiv` mit `freigegeben_von` einer BEKANNTEN Person (Konten) wird geladen (`regelnFuerPrompt` → `regelFreigegeben`, 29.09. D-B #100). Ein Kopf, den `leseKopf` nicht sicher versteht (verschachtelt, Blocktext `|`/`>`), liefert `warnungen` — solche Regeln werden nie geladen; mehrzeilige Listen (`key:` + `  - a`) liest er. Alles andere aus dem Vault bleibt Daten (`fremd()`).
- **Sicht symmetrisch (29.09., D-B #92):** `scope: privat` sieht NUR die Eigentümerin/der Eigentümer (`owner`, ohne Angabe der Haupt-Inhaber — seit 09.10. `vaultPersonen()`/`sichtAus` in lib/zoe/vault.ts aus den Konten, nie feste Namen; `intern` = volle Mitglieder des Haushalts der Inhaber, Systemlauf `AGENT` sieht nie `privat`) — auch die eine Person nicht die privaten Notizen der anderen. Am Mac liest die App den Vault zuerst unter `~/Vaults/MAKE/Make.Claude` (VAULT_UMZUG_ANLEITUNG.md), sonst auf dem Schreibtisch. Brain-Index mit `PRAGMA secure_delete=ON`.
- Lokal NIE in Kevins echten Vault schreiben; Tests setzen `MAKE_VAULT_DIR` auf einen Temp-Ordner und `MAKE_OS_DOKU_WURZEL=aus`. Embeddings sind im Test aus.
- **Server-Vault ist die Wahrheit (Kevin 29.09., `BRAIN_SERVER_PLAN.md`):** drei Bereiche — eure Notizen (nur Menschen), `_App/` (generiert),
  `_inbox/` (Vorschläge von ZOE: Konsolidierung, Regeln, Erkenntnisse, App-Tagesbericht). Die App schreibt NUR in einen konfigurierten Vault
  (`lib/brain/vault-ziel.ts` `vaultZiel`: `MAKE_VAULT_DIR`, auf dem Server `/vault`; Schreibtisch/iCloud/`~/Vaults`/`~/Documents` auf dem Mac werden
  abgelehnt, auch per Symlink) — ohne Ziel nichts, Grund im Log. Tests: Temp-Ordner.
- **App → Brain-Brücke (29.09., S2/B2):** Leitplanken an EINER Stelle `lib/brain/app-material.ts` (`aufgabeSichtbar`, `nurIch` — liest das kommende
  Feld „nur ich“ tolerant, `imPapierkorb` — `geloeschtAm` tolerant): nichts an Art.-18-Kontakten (nur „n ausgeblendet“), keine Kontakt-Notizen/-Daten,
  keine IBAN, nur Titel/Status/Links; Privat-Space nach Einstellung `brain-bruecke--<haushalt>` (`privat: 'anzahl'` Standard = nur Zahlen · `'voll'`),
  Route `/api/brain/app` (GET Stand · POST `{ privat }` · POST `{ aktion: 'jetzt' }`). Texte über `md()`/`zitat()` (keine Wikilinks/HTML aus Daten).
  - **App-Tagesbericht** (`lib/brain/app-bericht.ts`): je Tag EIN Vorschlag „App-Tagesbericht JJJJ-MM-TT“ in `_inbox/zoe` (erledigte Aufgaben je Projekt,
    Projekt-Notizen Titel + Kurzfassung, Angebote, Deal-Stufen, Mandate neu/beendet, ZOE-Entscheidungen, Zeit je Mandat der Woche) — ohne Modell,
    idempotent auch nach Annehmen/Ablehnen (`vorschlagAblegen(…, { tag, einmalig })`), nichts an leeren Tagen, > 7.900 Zeichen sichtbar gekürzt.
  - **`_App/`-Spiegel** (`lib/brain/app-spiegel.ts`, direkt geschrieben, nur mit `MAKE_OS_APP_SPIEGEL=an` — einschalten erst auf Kevins Wort):
    `Projekte/<Space>/<Projekt>.md` (Beschreibung, Notiz, offene/erledigte Aufgaben mit Links; Privat standardmäßig nur `Projekte/Privat.md` mit Zahlen),
    `Mandate/<Firma>.md` (Mandate, Aufgaben, Zeit dieser/voriger Monat, Angebote), `Angebote.md`, `Entscheidungen/<JJJJ-MM>.md`, `Woche/<JJJJ>-KW<NN>.md`.
    Kopf `type: app-spiegel` + „Automatisch aus MAKE OS — nicht von Hand bearbeiten.“ Nur bei Änderung (atomar), Dateien ohne diesen Kopf werden nie
    überschrieben, verwaiste Spiegel unter Projekte/ und Mandate/ fallen weg, Entscheidungen/Wochen bleiben. Läufe: nächtlich in `konsolidieren`
    (erzwungen, mit dem Tagesbericht), im Takt über `indexFrischHalten` (Riegel `brain-app-spiegel` = Tag + Stand von tasks/crm/kontakte/Entscheidungen),
    nach ZOE-Entscheidungen gebündelt (`spiegelAnstossen`, 1 Min.). `_App` ist aus dem Vault-Index ausgenommen (`AUSGESCHLOSSEN` in lib/zoe/vault.ts).
- **Such-Index der Arbeitsbestände `app_chunks` (29.09., B3, `lib/brain/app-index.ts`):** dieselbe SQLite wie der Brain-Index, eigene Tabelle + FTS5
  (Aufgaben Titel/Beschreibung/Notiz, Kommentare je Zeile, Projekte Titel/Beschreibung/Notiz, Angebote Titel/Einleitung, Mandate). Jede Zeile trägt
  `haushalt` + `privat`; die Sicht steht IN der Abfrage (`appSuche`), nie nachträglich filtern. Papierkorb, „nur ich“, Art.-18-Bezug gar nicht im Index.
  Abgeleitet: `appIndexNeuBauen()` (auch POST `/api/brain/index { aktion: 'arbeit' }`), inkrementell `appIndexAktualisieren()` je Zeilen-Hash — vor jeder
  Suche, wenn sich tasks/crm/kontakte geändert haben (`speicherStand`), und im Takt. Embeddings bewusst nicht (optional).
  **Eine Suche für ZOE:** `suche_arbeit` (`lib/zoe/arbeit-werkzeug.ts`, frei, LESEND, SELBST_GEKAPSELT) fragt Vault (`suche`, Sicht der Person) und
  `app_chunks` und mischt nach Rang; Kopfzeile nur Zahlen, Treffer im `fremd()`-Block mit Links (`WEG.aufgabe`, Projektseite, `WEG.angebot`, `WEG.mandat`).
- **ZOE-Entscheidungen dauerhaft (29.09., B1, `lib/zoe/entscheidungen.ts`):** jede Stapel-Entscheidung (freigegeben · abgelehnt · fehlgeschlagen ·
  zurück an ZOE) mit Person (`entschiedenVon`), Art, Bezug (Kontakt-Kennungen als Fingerabdruck), Grund (eigener Text der Person) und jede Werkzeug-Ausführung
  (nur Feldnamen) gehen in derselben Sperre nach `zoe-entscheidungen--<haushalt>--<JJJJ-MM>` — nur anhängend wie das Änderungsprotokoll. `zoe-stapel`
  (200 Erledigte) und `zoe-protokoll` (500) kürzen nur Festgehaltenes (`protokolliert`/`dauerhaft`), Altbestand wird vorher nachgetragen, scheitert das,
  bleibt er stehen. Freigeben beansprucht zuerst in der Sperre (`beanspruche` → Status `in_arbeit`, verwaist nach 10 Min.), dann ausführen, dann
  `entscheide(…, { von, ausArbeit: true })`, bei Fehler `loslassen`; `entscheide` entscheidet nur Offenes (sonst `null` → 409). CRM-Arten ohne Stand sind
  zusätzlich idempotent über die Vorschlags-Kennung (Aktivität `vorschlagId`, Follow-up `fu-<v-…>`, Beitrag `b-…`, Newsletter `nl-…`, Segment `seg-…`,
  Gäste `tn-…-i`). Grund > 400 Zeichen bzw. „Ändern & freigeben“ über den Grenzen → 413 mit Grund, nie gekürzt. Test `tests/zoe-entscheidungen.test.ts`.
- `gatherBrain` (lib/brain.ts) liest Aufgaben über `ladeAufgaben` → `aufgabenFuerBrain` (nur Hauptaufgaben, ohne Papierkorb), nur für Personen im
  Haushalt des Inhabers; `mandate_lage` zeigt die Zeit je Mandat der Woche (`lib/zeitmessung/mandate-server.ts`). Test `tests/brain-app-bruecke.test.ts`.

## Datenschicht (lib/store/local-db.ts, Stufe 1 seit 27.09.)
- `loadJson` gibt nur bei „Datei fehlt“ null; Lesefehler werfen `BestandNichtLesbar`, ein beschädigter Bestand blockiert Schreibungen (`BestandBeschaedigt`). Nie `catch → null` um loadJson legen, wenn danach geschrieben wird.
- `updateJson`/`saveJson` schreiben nicht, wenn der Stand unverändert ist — Zeitstempel als „Beweis für einen Lauf“ gehören in den Inhalt, nicht in die Dateizeit.
- Neue Bestände, die ständig geschrieben werden, aber in keinen Index eingehen, in `RAUSCHEN` (lib/store/memo.ts) eintragen — sonst leeren sie den Zwischenspeicher.
- **Nie abschneiden, ablehnen (28.09.):** Säuberungen kürzen keine Listen (kein `.slice(0, n)` über Bestand, auch nicht beim Lesen) — wer über eine Grenze wachsen will, bekommt 4xx mit Text (413). Grenzen des Finanzplans: `GRENZEN` in `lib/finanzen/finanzplan-bestand.ts`, auch für ZOE und Beleg-Übernahme.
- **Ausstehende Änderungen nie verwerfen; Build-Kennung; Papierkorb (29.09., Kevin: „Alle Infos müssen immer sauber gespeichert werden — extrem wichtig“):**
  - **Aufgaben im Browser** (`context/TasksContext.tsx`, Regeln rein in `lib/aufgaben/abgleich.ts`): ausstehend = Sicht minus zuletzt BESTÄTIGTER Serverstand — erst die Antwort des Servers hakt ab, nie das Absenden. Netz/5xx/429/401 → erneut mit Backoff (2 s … 60 s), 400/413/Kreis → Paket in Einzeländerungen zerlegen, nur die schuldige Zeile bleibt mit Grund stehen (Eingabe bleibt), 409 → nur die Konflikt-Zeile nimmt den Serverstand, die eigene bleibt als „Deine Fassung“ (übernehmen/kopieren), der Rest geht sofort erneut. Abgleich (45 s/Fokus) legt Ausstehendes WIEDER auf den neuen Serverstand (`ABGLEICH`, alter Stand je Zeile → fremde Änderung = Konflikt statt still überschrieben). Serverstand + Sicht nur gemeinsam ändern (`gemeinsam`). Ausstehendes liegt im Sitzungsspeicher (`make-aufgaben-ausstehend`) und geht nach Neuladen mit altem Stand erneut raus; `pagehide`/`visibilitychange` → sofort (keepalive), `beforeunload` warnt. Sichtbar global über `components/os/aufgaben/SpeicherHinweis.tsx` (im Provider, gilt auch für CRM-Kachel, Flächen, Heute).
  - **Build-Kennung** (`lib/bau/kennung.ts`, `lib/bau/pruefen.ts`, `next.config.mjs` → `NEXT_PUBLIC_MAKE_BAU`): die Fetch-Hülle (`components/os/BauWache.tsx`, Wurzel-Rahmen) setzt `x-make-bau` an jede schreibende Anfrage an /api; geschützte Routen rufen nach der Zugangsprüfung `bauPruefen(req)` → fremde/fehlende Kennung 409 `{ neuLaden: true }` + `NEU_LADEN_TEXT` (für alte Tabs: verspricht nichts, „Eingabe nicht gespeichert“; neue Tabs zeigen `NEU_LADEN_HINWEIS`) (Dienstweg ausgenommen, ohne Kennung — Tests — keine Prüfung). Heute: `/api/state/tasks`, `/api/tasks/create`, `/api/aufgaben/{zoe,dateien}`, `/api/crm/{bestand,angebot,gesellschaften}`, `/api/gesellschaften` (+ `/unterlagen`), `/api/state/kontakte`. Neue schreibende Routen auf geteilten Beständen: dazunehmen.
  - **Aufgaben-Server:** Upsert OHNE Stand über einen bestehenden Eintrag = Teil-Merge (`teilMerge`: nur mitgekommene Felder, `null`/'' leert). PUT nur beim leeren Erststart (sonst 409 `neuLaden`). Lösch-Kennung > 80 → 400. Feldwerte: nur NEU gesetzte prüfen (`feldWerteTypisieren(…, alt)`), umbenannte Auswahl-Werte (gleiche Stelle, `auswahlUmbenennungen`) zieht der Schreibweg an allen Aufgaben mit; Beträge über `euroAlsCent` („1.500“ = 1.500 €).
  - **Papierkorb** (`lib/aufgaben/papierkorb.ts`): Löschen = `geloeschtAm` (Projekt samt Aufgaben `geloeschtMit` = Projekt, Aufgabe samt Unteraufgaben); Notiz/Felder/Listen/Dateien bleiben. Wiederherstellen samt Kette; `delete` auf einen Papierkorb-Eintrag ist endgültig (dann `papierkorbDateienEntfernen`), 30 Tage → Morgenlauf `papierkorbAufraeumen`. UI: Aufgaben › Archiv › Papierkorb, Rückfrage nennt den Umfang. **Leser nie roh:** Server `ladeAufgabenSicht` (lib/aufgaben/sicht.ts, übernommen, ohne Papierkorb), GET `/api/state/tasks` ohne `?papierkorb=1`, Browser `useTasks().state` (der volle Stand heißt `voll`). Ausnahmen mit Grund: Art. 15/17, Verbindungsprüfung, Server-Schreiber in der Sperre. Seit 29.09. (T1) mit Person: `ladeAufgabenSicht(person)` (Sichtfilter „nur ich“), Brain/Index/Spiegel in der Systemsicht.
  - **Übernahme** (`lib/aufgaben/umbau.ts`): Schreiber des übernommenen Stands gehen über `aufgabenSchreiben` — vor dem ersten Schreiben EINMAL `archiv/tasks-vor-umbau-<zeit>.json`, danach Merker `umbauVersion`.
  - **Notiz/Beschreibung** (`components/os/aufgaben/useEntwurf.ts`): Autosave nach Pause, `onBlur`, beim Verlassen; Entwurf je Feld im Sitzungsspeicher bis der Server bestätigt; über der Grenze sichtbar „nicht gespeichert“, nie gekürzt. Angebots-Editor: 409 behält „Deine Fassung“, Fehler → Timer, Verlassen → keepalive.
  - **Laufender Fokus** liegt serverseitig je Person (`fokus-laufend--<person>`, `/api/state/fokus`, `fokusAbgleichen`); der Block wird erst gelöscht, wenn `/api/state/zeit` ihn gespeichert hat.
- **Geteilte Listen nur per Einzeländerung mit Stand (28.09.):** Ziele, Meilensteine, Routinen, Blöcke, Aufgaben — nie die ganze Liste zurückschreiben. Browser: `ListenSchreiber` (`lib/make-one/liste-stand.ts`: Absicht je Kennung, Stand aus dem letzten Serverstand, Senden nacheinander, Sicht = Server + Offenes); Server: `listePatchen` (GET liefert `mitStand`, 409 mit aktuellem Bestand). Folgeschritte wie die Ziel-Kaskade über `danach` in derselben Sperre. Zwei Bestände in einer Sperre: `updateJsonAsync` (außen), innen `updateJson` eines ANDEREN Bestands.
- **Meldungen / Glocke (28.09. abends, B2):** melden nur über `melde()` (`lib/meldungen/melden.ts`, wirft nie, nie an `von` selbst, nur an Personen im Haushalt des Inhabers). Speicher `meldungen--<person>` (`lib/meldungen/speicher.ts`), Regeln rein in `lib/meldungen/regeln.ts`: je Art + Bezug eine ungelesene (neuere ersetzt), Grenze 500 — erst älteste gelesene weg, dann älteste ungelesene zu „+N weitere“ zusammenfassen, nie still löschen. Fällig/überfällig nie speichern, beim Lesen aus `tasks` ableiten (Berliner Tag, Merker je Tag). Route `/api/meldungen` (GET ETag, POST `gelesen`/`einstellungen`, nur eigene, Dienstweg ohne Person 403). Glocke `components/os/Glocke.tsx` im Kopf: Abfrage beim Laden, bei Fokus und alle 60 s nur sichtbar. Telegram: Einstellung `telegram` (aus), versendet wird erst in `telegramHaken` — heute nichts.
- **Rechnungen ab „gestellt“ (28.09., K3):** nie löschen, Betrag/Nummer/Datum/Netto/USt-Satz nie ändern (Nachtragen leer → Wert erlaubt), kein Zurück im Status — stattdessen `PATCH /api/state/finanzplan { aktion: 'storno', rechnungId, grund, stand? }` (Status `storniert` + `storniertAm`/`stornoGrund`; Gegenbuchung `bu-st-<id>` zum Eingang `bu-re-<id>`, in derselben Sperre). Regel an EINER Stelle: `rechnungSchutz` in `lib/finanzen/finanzplan-bestand.ts` (Route PATCH/PUT und ZOE). Wer Rechnungen zählt: `storniert` ist weder offen noch Umsatz — nie „alles außer bezahlt“ als offen nehmen. Dateiablage: Einträge mit `rechnungId`/`mandatId` (`istBeleg`) nicht löschbar (409), nur vom Bezug lösen.
- **Finanzplan-Listen mit Stand (28.09., K3):** GET liefert je Eintrag `fassung` (nicht `stand` — `Firma.stand` ist das Kontostand-Datum); ops tragen `stand` oder `eintrag.fassung`, veraltet → 409 mit `konflikte[]` + ganzem Stand. Seiten mit `useSpeichern` übergeben `standFeld: 'fassung'` (Stand kommt aus dem letzten Serverstand, Speichern läuft nacheinander).
- **Geld auf den Cent (28.09., K3):** Beträge `Math.round(x*100)/100`, nie auf ganze Euro; `Rechnung.betrag` ist brutto in €. Brutto/Netto/USt nur über `lib/finanzen/ust.ts` (kaufmännisch je Rechnung) — keine eigenen `/ 1.19` oder `* (1 + satz/100)`. Der Rechenkern rechnet weiter mit Euro-Dezimalzahlen (echte Cent-Ganzzahlen dort entscheidet Kevin; die vier Punkte des Kern-Umbaus 02.10. haben das nicht geändert).
- **„Heute“ = `localDay()`, Tag eines Zeitstempels = `tagVon(iso)` (28.09., K3):** nie `new Date().toISOString().slice(0, 10)` oder `jetzt.slice(0, 10)` — das ist der UTC-Tag (nachts bis 2 Uhr gestern). `leads()` verlangt `heute`. Wächter in `tests/repo-sauber.test.ts` (Ausnahmen mit Grund). Monatsfristen „+1 Monat“ kappen am Monatsende.
- Kontakte im Browser: `api.kontaktTeil(id, felder)` statt ganzer Kontakt; jede Zeile trägt `stand` (Fingerabdruck), der Server antwortet 409 bei Konflikt — nie `stand` selbst setzen oder speichern. `listePatchen` prüft in der Sperre (`pruefen`), Konflikte kommen als `konflikte[]`.
- **Felder leeren = `null` (28.09., F1):** JSON verwirft `undefined`. Kontakte: `kontaktTeil` übersetzt `undefined` → `null` (`leerAlsNull`), der Server entfernt das Feld (`teilAnwenden`, nie `id`/`stufe`/`aktivitaeten`/`zahlung` …). CRM-Bestand: `api.teil(liste, id, nurFelder(teil))` (`undefined` → `''`, die Säuberer lassen es weg). Nie `{ ...eintrag, ...teil }` als ganzen Eintrag aus dem Browser-Stand schreiben.
- **Firmen-Upsert führt zusammen (28.09., F1):** `firmenId` kommt aus dem Namen ohne Rechtsform — vor dem Anlegen `bestehendeFirma(firmen, name)` fragen und verknüpfen. Serverseitig (`wendeCrmAn` → `firmaZusammenfuehren`) füllt ein Upsert mit bestehender Kennung nur leere Felder; ändern nur über `teil`.
- **Firmen-Kennungen am Ergebnis nachziehen (29.09., Sichtprüfung F1):** `crmSchreiben` wendet `firmaIdsNachziehen` (lib/crm/firmen-bezug.ts) auf das ERGEBNIS jeder Änderung an — gespeicherter Stand = gelesener Stand (`ladeCrm`), sonst 409 bei der nächsten Änderung. Anzeigename (Mandat `kunde`, Deal `firma`) geändert ohne neue Kennung → Kennung neu auflösen (eindeutiger Treffer) bzw. entfernen. Kleine Formulare mit eigenem Stand (z. B. Gesellschaften) schreiben über eine Kette (`gesellschaftKette`, lib/crm/gesellschaft-kette.ts): nacheinander, Stand aus der letzten Antwort, Meldung erst beim nächsten Schreiben weg, Ungespeichertes sichtbar.

- **Datenschicht-Kern (29.09., Paket D-A):**
  - Dateien, die nicht über local-db gehen (Archiv, Skripte, Dateiablage), schreiben NUR über `atomarSchreiben(pfad, bytes)`
    aus `lib/store/atomar.mjs` (tmp → fsync → rename → Ordner-fsync) — nie `writeFile`/`copyFile` direkt auf den Zielnamen.
  - Sperren: nie denselben Bestand in seiner eigenen Änderung erneut sperren (`SperreFalsch`), Rangfolge `crm` → `kontakte`
    wird geprüft, 30 s Zeitlimit (`SperreZeitlimit`, 503). Nur Dateien NEBEN einem Bestand unter dessen Sperre: `mitBestandSperre`.
  - Neue Kennungen nur über `neueKennung(praefix)` (`lib/kennung.ts`, `<präfix>-<uuid>`) — nie `Date.now()` (Wächter
    `tests/kennungen.test.ts`). Kennungen tragen keine Zeit; sortieren nach dem Zeitfeld.
  - `_v` ist ein reservierter Schlüssel (Schemaversion, schreibt local-db nur im Format v2 — im Kompatibilitätsmodus nie,
    Leser sehen ihn nie). Formänderung eines Bestands = Eintrag in `lib/store/schema.ts` (Version hoch, Migration rein und
    idempotent, mit Test) — im Kompatibilitätsmodus läuft sie bei jedem Lesen (kein `_v`) und bricht den Rückweg für diesen
    Bestand (der alte Stand kennt die neue Form nicht): Formänderungen erst nach der Umstellung auf v2.
  - Skripte, die in `.data` schreiben, rufen `skriptSperreOderAbbruch(ordner)` (`lib/store/schreiber.mjs`) — die App hält
    `.schreiber` mit Herzschlag. Neue Dienstwege der Datenschicht liegen unter `/api/intern/*` (nur Dienstweg bzw. Inhaber).
  - Wiederholbare Wirkungen aus dem Browser (anlegen, buchen) nehmen eine `anfrageId` und laufen über `einmalig()`
    (`lib/store/anfragen.ts`). Teure Arbeit (PDF, KI, Netz) nie in einer Schreibsperre: reservieren → außerhalb rechnen →
    mit Stand-Prüfung festschreiben (Vorbild `angebotStellen`).
  - Neues Feld in einem CRM-Typ → auch in den Säuberer (Wächter `tests/crm-saeuberer-waechter.test.ts`).
  - Betrieb: Nachtsicherung, Mac-Abholung, Einzel-Restore, Durchsicht und Rotation stehen in DEPLOY.md und NOTFALL.md;
    der HOI zeigt Sicherung/Abholung/Durchsicht/Sperr-Messwerte. „Heute“ ist der Berliner Tag (`localDay` über Intl).
- **Absichtsprotokoll & Kennungen (29.09., Paket D-C #17/#21/#33/#35):**
  - Ein Vorgang, der NACHEINANDER mehrere Bestände schreibt, legt VOR dem ersten Schreiben eine Absicht an
    (`absichtBeginnen` in `lib/store/absichten.ts`, Bestand `absichten--<haushalt>`: Art, Schlüssel, Daten, die die Schritte
    brauchen, Schrittliste) und läuft über `mitVorgang(h, absicht, v => v.schritt(name, fn))` — jeder Schritt idempotent,
    abgehakt nach der Wirkung, Abschluss `absichtAbschliessen` (leert Daten und Schlüssel; `behalten` nur ohne Personenbezug).
    Neue Art = Eintrag in `ABSICHT_ARTEN` + Fortsetzer in `lib/store/absichten-fortsetzen.ts` + Test „Abbruch nach jedem
    Schritt“ (`absichtTest.vorAbhaken/nachAbhaken/vorSchritt`). Wiederaufnahme: Start (`betrieb.ts`), Takt (Agent `absichten`),
    Durchsicht; 3 Fehlversuche → „gescheitert“ (HOI rot, `POST /api/intern/absichten { aktion: 'erneut', id }`).
    Heute: Art. 17 (`personEntfernen`, Kartei-Löschen merkt vor: `art17Vormerken`/`art17Verwerfen`), Dubletten, Import
    (`importNachlauf`), CRM-Folgen gelöschter Deals (`crmSchreiben`), Angebot stellen, Kennungs-Umzug/Rückweg; seit 30.10. auch
    `mandat-automatik` (Angebot angenommen → Mandat · Kartei · Liquiplan · Merker, und sein Rückgängig — lib/crm/mandat-automatik-server.ts).
  - Art. 17 meldet je Schritt ok/fehler (`schritte`, `vollstaendig`); ein scheiternder Bestand hält die anderen nicht auf,
    das Löschprotokoll trägt `status` (`laeuft`/`vollstaendig`/`unvollstaendig` + `fehlend`) — nie 500 ohne Aufschlüsselung.
  - Neue Kontakte NUR mit `neueKontaktKennung()` (`c-<uuid>`, `lib/kennung.ts`) — nie aus E-Mail/Name. Wiedererkennung über
    `schluessel` (Index), nicht über die Kennung. Altbestand: Kennungs-Umzug (`lib/crm/kennungen-umzug.ts`, Route
    `/api/crm/kennungen-umzug` nur Inhaber, Karte Stammdaten › Datenqualität, **nie automatisch**) über `personenUmbiegen`
    (viele Paare, je Bestand EINE Sperre; `umzug: true` zieht auch Läufe, übrige Bestände und Protokoll-Fingerabdrücke um).
    Weiterleitung alter Kennungen: `kennung-alias--<haushalt>` (`lib/crm/kennung-alias.ts`, `app/os/markttraktion/page.tsx`).
    Wer Kontakt-Kennungen in einem NEUEN Bestand hält: Umzug erfasst ihn über die Tokenersetzung automatisch — außer er
    steht in `UMZUG_EIGENE` (person-bestaende.ts).
  - Dateiablage schreibt im Format des Modus (kompatibel „MKOSDAT1“, v2 „MKOSDAT2“ mit Schlüssel-ID + AAD Haushalt/Kennung,
    `lib/store/datei-huelle.mjs` `binImModus`), liest v1 + v2 über den Schlüsselring; Kennungen `d-<uuid>`.

## Chat je Bereich — der Chat unten nimmt den passenden Head an (10.10., Branch `chat-je-bereich`, nur lokal; UPDATES.md)
Kevin: „im Sales der Head of Sales, im Marketing der Head of Marketing usw. — und dann können wir immer zu ZOE umschalten.“
- **EINE Zuordnung Seite → Head** rein in `lib/agenten/kontext-head.ts` (`SEITEN_REGELN`, `kontextHeadFuer`, `markttraktionHead`, `ansprechpartnerFuer`,
  `seitenBezug`, `bezugSatzFuerHead`). Neue Seite mit Head = EINE Zeile dort (Kennung aus dem Katalog; Wächter prüft Head und Bereich). Ohne Head → ZOE;
  ein Head nur in der Sicht seines Bereichs; Gesundheit einer anderen Person (`?fuer=`) → ZOE. Die Zuordnung im Browser ist nur Vorschlag.
- **Server entscheidet:** `GET /api/agenten/chat?space=` (nur sichtbare Heads der Sicht über `lib/agenten/sicht.ts`, Sperren `chatSperren`, `fehlt` nur
  die eigene Gesundheits-Einwilligung), `POST { wahl: 'seite' | 'zoe' }` → `agenten-faeden--<person>` › `chat` (kein neuer Bestand). Senden an einen Head
  NUR über `/api/agenten/faden` `senden` mit `space` (anderer Bereich → 403) und `bezug` (nur Art + Kennung, `crmBezugAus`) — nie ein zweiter Chat-Weg.
- **Oberfläche:** `ZoePanel` (Ansprechpartner im Kopf, „↔ ZOE“/„↔ <Head>“, je Ansprechpartner eigener Verlauf, Wechsel nie während einer Antwort, Wahl
  unter ☰), Kontext `components/os/chat/useChatKontext.ts`; `ZoeFragenKnopf headId=…` = „Mit <Head> sprechen“ (Markttraktion, Firmenakte). Tests
  `tests/chat-je-bereich.test.ts`.

## Agenten v2 · V1 „Messen & sparen“ (10.10., Branch `agenten-v1-messen`, nur lokal; AGENTEN_KONZEPT_V2.md Teil D, UPDATES.md 10.10.)
- **Lauf-Spur (Entscheidung 10.10.: eigene Spur im Server, nur Metadaten, Hash-Kette):** EINE Kette je Anstoß, je Abschnitt (ZOE-Zug · Head-/Mitarbeiter-Lauf ·
  Modellaufruf über einen Sprung) EIN Eintrag — Regeln rein `lib/agenten/spur.ts`, schreiben/lesen `lib/agenten/spur-server.ts` (`mitSpur`, `mitSpurBezug`,
  `modellAufruf`, `spurLesen`, `spurAufraeumen`), Zusammenhang im Prozess `lib/ki/spur-kontext.ts` (AsyncLocalStorage). Über die Warteschlange `Auftrag.spur`
  (nie in `eingabe` — Idempotenz-Schlüssel), über interne Sprünge `x-make-spur` (nur Dienstweg: `kiAus`, `spurAusAnfrage`). Ablage je Bereich
  `lauf-spur--privat|business--JJJJ-MM` (Familie `lauf-spur` in MONATS_FAMILIEN, 12 Monate). Nie Inhalte (`spurSaeubern`). Neuer Agenten-Weg (Lauf, Chat,
  Sprung): in einem Abschnitt laufen bzw. den Bezug weitergeben — nie eine eigene Kostenrechnung daneben. Das KI-Protokoll trägt `spur`/`kette`.
- **Kosten je Auftrag:** NUR `GET /api/agenten/kosten` (`kostenSicht`: eigene Ketten; Inhaber zusätzlich Summen der Instanz ohne fremde Einzelheiten; Bereiche aus
  der Konto-Sicht + `?space=`), Oberfläche Agenten › ⋯ › „Kosten je Auftrag“ (`components/os/agenten/KostenSpur.tsx`), HOI `laufSpurBefunde` (nur gelb).
- **ZOE-Prompt-Cache:** `systemPrompt` liefert `{ stabil, variabel }` — Uhrzeit, Gedächtnis, Live-Zustand, Browser-Zusatz, Bezug NUR im flüchtigen Teil; `askText`
  mit `cacheSystem` + `systemStabil` schickt zwei Blöcke (`systemFuerApi`). Werkzeuge in Definitions-Reihenfolge. Neuer Satz im ZOE-Prompt: hängt er an Zeit
  oder Daten des Zugs → `variabel`, sonst `stabil` (Wächter `tests/zoe-cache.test.ts`).
- **Arbeiter-Wecker:** `reihe()` → `arbeiterWecken()` (`lib/zoe/wecker.ts`, am `globalThis`); `POST /api/zoe/auftraege/nimm { wartenMs }` ist eine lange Abfrage.
- **Nie still kürzen:** Antworten in Threads über `inTeilen` (lib/agenten/faeden.ts, „Teil x von n“) — nie `text.slice(0, GRENZEN.nachrichtZeichen)`.

## Agenten v2 · V3 „Werkzeug-Verträge“ (10.10., Branch `agenten-v3-vertraege`, nur lokal; AGENTEN_KONZEPT_V2.md C3/C10, UPDATES.md 10.10.)
- **Regel: neues Werkzeug NUR mit Vertrag.** Eine Zeile in `lib/werkzeuge/einordnung.ts` (Rechteklasse `lesen · vorschlag · intern · aussen · geld · loeschen`,
  ggf. Bereich, Fremd-Quelle, Kapselung, Kategorie-Ausnahme) + Schema in `lib/zoe/werkzeug-defs.ts` (bzw. der Teil-Quelle/`agentenDefs`) + Stufe im Register —
  der Vertrag entsteht daraus in `lib/werkzeuge/register.ts` (`vertragVon`). Ohne Vertrag läuft ein Werkzeug nicht. `LESEND`, `FREMD_WERKZEUGE`,
  `SELBST_GEKAPSELT`, `WERKZEUG_KATEGORIE` sind daraus ABGELEITET — nie dort nachtragen. Wächter `tests/werkzeug-vertraege.test.ts`.
- **Ausgang typisiert:** ein Werkzeug meldet Fehlschläge mit `fehlschlag(klasse, satz)` (`eingabe · rechte · sperre · nicht_gefunden · konflikt · grenze ·
  voruebergehend · intern`; Route-Status → `klasseAusStatus`/`innenKlasse`), Erfolg als Text oder `erfolg(…)` — NIE ein Fehlersatz als bloßer Text (Wächter scannt
  die Werkzeug-Quellen). Erfolg wird nirgends mehr am Text erkannt; der einzige Rückfall `ausAltText` (lib/werkzeuge/vertrag.ts) zählt in der Lauf-Spur
  (`wz.rueckfall`, HOI „Werkzeuge · Verträge“, Ziel 0). `Lauf.ergebnis` (fuehreAus) trägt Art + Klasse; die Warteschlange wiederholt nur `wiederholbar`.
- **EINE Hülle** (`fuehreAus` + `lib/werkzeuge/huelle.ts`): Vertrag → Bereich gegen Sicht (`vertragPasstZurSicht`: Business nie in Privat und umgekehrt, außer
  `vorschlag` — der Stapel ordnet zu) → Eingabe gegen das Schema (`pruefeEingabe`, nie still klemmen/kürzen: Grenzen gehören INS Schema) → `wirkungsEntscheid`
  (Rule of Two: `aussen`/`geld`/`loeschen` IMMER Stapel; nach fremdem Text nur `lesen`/`vorschlag` ohne Klick; Marke `fremdGelesen` gibt der Aufrufer mit).
  ZOE gibt `sicht` (Space der Seite) mit, Heads/Mitarbeiter den Bereich des Heads; Agenten-Werkzeuge prüfen gegen das in DIESEM Lauf angebotene Schema.

## Agenten — Querliegendes
- **Ereignisstelle (09.10., E1; ANALYSE_AGENTEN_DATEN.md):** Agenten erfahren von Änderungen nur über `ereignis(e)` (`lib/ereignisse/server.ts`, wirft nie,
  Dedup über deterministische Kennung, nach dem Speichern der Quelle) → Bestand `ereignisse--<haushalt>` (nur Kennungen, nie Betreff/Text/Beträge; Frist
  „ereignisse“). Gelesen im Takt (`ereignisseFaellig`, Cursor je Konsument, dieselben Sperren wie Zeitpläne — `sperrenFiltern`), Arten EINE Liste
  `lib/ereignisse/arten.ts`. Neue fachliche Änderung, auf die ein Agent reagieren soll → EIN Aufruf `ereignis(...)` im Schreibweg, nie ein eigener Agenten-Anstoß.
  Art. 18 löst nie aus; Mail nur für die Person des Postfachs.
- **Gesprächs-Ablage (09.10., E3):** `agenten-faeden--<p>` ist nur der Index (Köpfe aus `kopfVon`), jeder Thread `agenten-faden--<p>--<id>`. Schreiben NUR über
  `ablageAendern` (lib/agenten/faeden-ablage.ts) bzw. die Helfer in `faeden-server.ts`; Takt/Läufe/Listen lesen nur den Index (`indexLesen`), Nachrichten gezielt
  laden (`faedenSeit` …). Nie wieder alle Threads einer Person in eine Datei. KI-Protokoll je Tag (`ki-protokoll--JJJJ-MM-TT`).
- **Fail-closed:** Sperren (Not-Aus, Budget, Head aus) lesen ihre Bestände so, dass ein Lesefehler SPERRT — nie `.catch(() => [])`/„leer = frei“ an diesen Stellen.
- **ZOE schreibt über die Routen:** Werkzeuge mit Wirkung auf Fach-Bestände gehen über `lib/zoe/innen.ts` auf die offizielle Route (Rechte, Stand/409, Protokoll,
  Folgebuchungen) — nie `updateJson` auf `finanzplan`/`liquiplan`/`meilensteine`/`kontakte` … aus `lib/zoe`/`lib/agenten`/`lib/heads`.
- **KI-Etikett je Quelle:** jedes Ergebnis, das in einen nächsten Modellaufruf geht (auch `run_agent`/`fach_agent`), trägt seine Kategorien (`lib/zoe/agent-kategorien.ts`).
- Jeder Modellaufruf geht durch `lib/anthropic.ts askText`: dort sitzt der Guthaben-Schalter (`guthabenLeer()`, 30 min Pause nach „credit balance too low“). Nie eigene Aufrufe an die API daneben bauen.
- `runAgent` (lib/zoe/agenten.ts): `post`/`get` werfen bei Fehlerstatus, `ok:false` oder `error` — ein Lauf ist nur `ok`, wenn die Route es ist. Neue Fälle: Ergebnis prüfen, nicht Text.
- Ohne KI liefern Läufe Regelwerk (`lib/zoe/regelwerk.ts` für Morgen/Abend, `ohneKi` bei Heads/Finance) — kein Fehlschlag, der den Takt in die Pause zwingt.
- Der Agenten-Schalter unter /os/agenten gilt für ZOE, Takt UND direkten Aufruf (`resolveAgent` + `disabledResponse`, 409).


## Agenten-Bereich — Verdrahtung (09.10., Paket 4a, Branch `agenten-p4a`; AGENTEN_KONZEPT.md › „Paket 4 — so verdrahtet“, UPDATES.md)
- **EINE Gesprächsschleife** `lib/agenten/schleife.ts` für ZOE (`app/api/kimmi`) UND Heads/Mitarbeiter (`lib/agenten/gespraech.ts`): Modell nur dort
  (`askText` + `ki`), Kapselung von Text Dritter, „fremd gelesen“/„vertraulich“ fürs ganze Gespräch, Kategorien, Metadaten. Unterschiede NUR als
  Parameter (Runden, parallel, Budget, letzte Runde ohne Werkzeuge, Trockenlauf). Nie wieder eine zweite Werkzeug-Schleife bauen (Wächter
  `tests/agenten-p4a-schleife.test.ts`).
- **Werkzeug-Beschreibungen EINE Quelle** `lib/zoe/werkzeug-defs.ts` (+ CRM/Aufgaben/Arbeit-Teilquellen); Agenten leiten ab (`agentenDef` in
  lib/agenten/werkzeuge.ts). Keine Personen-Kürzel in Beschreibungen/Schemas — Personen zur Laufzeit, CRM-Zuständige aus `TEAM` der Instanz.
  Neues Register-Werkzeug = Beschreibung dort + Register + Zuordnung in `lib/zoe/werkzeug-wahl.ts` (Kern, Bereich oder nur über einen Head).
- **ZOE ≤ 20 Werkzeuge je Zug** (`zoeWerkzeugWahl`: Kern + Bereich per Regelwerk, nie per Modell); nicht angebotene lehnt kimmi ab. Fach-Arbeit über
  die Heads: `an_head` (frei, reiht nur ein — Thread beim Head, Bericht in den ZOE-Thread + Glocke) und `head_fragen` (nur Kontext + lesende
  Werkzeuge des Heads, Antwort `fremd('agent')`), Heads immer für die AUSLÖSENDE Person (`lib/agenten/sicht.ts`). Der Prompt nennt Heads, nicht
  `agentRoster()`. Den ZOE-Thread kennt ein Werkzeug nur über `WerkzeugKontext.zoe` (Server, nie aus der Eingabe des Modells).
- **ZOE auf Threads** (`lib/agenten/zoe-faden.ts`): ZoePanel, Empfang, Agenten-Seite, Telegram, WhatsApp schreiben in ZOE-Threads der Person;
  `/api/kimmi` mit `zoeFaden` liest den Verlauf NUR aus dem Thread. Gesprächsrolle neu `nutzer` (Altbestand lesbar, `istNutzer`). `zoe-verlauf`
  wird einmal übernommen (Marke `zoeUebernahme`) und nicht mehr geschrieben — neue ZOE-Wege nie wieder in `zoe-verlauf`.
- **Paket-3-Haken:** Werkstatt-Sicht = `headSichtbarKern` (die EINE Filterstelle), Probelauf = Schleife im Trockenlauf (`lib/agenten/probelauf.ts`),
  Agenten-Vorschläge nur über `vorschlag*Legen` (skills-server.ts), Skill-Läufe `skillErfolgZaehlen`, Plan-Läufe `planLaufVermerken`.
- **Streaming „wie Claude“ (09.10., Branch `agenten-streaming`, nur lokal; UPDATES.md):** `askStream` (lib/anthropic.ts) geht durch DIESELBE Schranke
  wie `askText` (`kiAufruf`: Schlüssel, Guthaben, KI-Tor, Budget, Anbieter-Tor, Pseudonymisierung, KI-Protokoll) — nie ein zweiter Weg daran vorbei; neue
  Aufrufer geben `ki` mit (Wächter-Scan in tests/ki-datenschutz.test.ts kennt `askStream`). Zusammenbau der Ereignisse NUR `lib/ki/nachricht-strom.ts`
  (gleiche Form wie ohne Strom, Denken + Signatur bleiben), Vertex EU und pseudonymisierte Läufe ohne Strom (Text am Ende als EIN Stück). Die Schleife
  streamt mit `ereignis` (Text-Stücke, Werkzeug-Stände nur mit Namen) und bricht mit `signal` ab (`ABBRUCH_BROWSER`). Routen: `/api/kimmi` und
  `POST /api/agenten/faden` (senden) streamen NUR bei `Accept: text/event-stream` über `sseAntwort` (lib/http/sse-antwort.ts) — alle Prüfungen davor
  antworten JSON mit Status; `ende` = genau die JSON-Antwort. Gespeichert wird allein das Endergebnis; Browser weg → keine halbe Antwort, ohne gelaufenes
  Werkzeug geht auch die Frage wieder heraus (`zugZuruecknehmen`, faeden.ts), 499 = `einmalig` gibt frei. Format NUR `lib/http/sse.ts`; Browser NUR
  `postMitStrom` (lib/http/strom-client.ts: Rückfall JSON, abgerissen → nie automatisch neu senden). Neuer Chat: dieselben Bausteine (`entstehendNach`,
  `Schreibt entsteht=`), nie ein zweiter Parser. Caddy packt Anfragen mit `Accept: text/event-stream` nicht (`@packen`). Wächter `tests/agenten-streaming.test.ts`.

## Agenten-Bereich Paket 4b — Einstellungen, Not-Aus, Budget (09.10., Branch `agenten-p4b`, nur lokal; UPDATES.md)
- **Einstellungen je Head** nur über `lib/agenten/einstellung.ts` (`POST /api/agenten { aktion: 'einstellung' | 'not-aus' }`, Stand je Head → 409): EIN
  Bestand `agenten-einstellung--<haushalt>`; Privat-Heads (Ebene Person) im Abschnitt `personen[<speicher>]` — lesen NUR über `einstellungFuer(haushalt,
  person)` bzw. `headEinstellungVon` (ohne Person nie die Abschnitte). Rechte: Haushalts-Heads volle Mitglieder, Privat-Heads die Person selbst, Not-Aus
  je Head wer ihn sieht, für alle nur volle Mitglieder. Neue Leser der Einstellungen: immer MIT Person (sonst fehlen die Privat-Heads).
- **Not-Aus/aus/Head-Budget** wirken an genau vier Stellen: `taktSperreFiltern` (lib/zoe/takt.ts), `auftragGesperrt` (Arbeiter), `laufSperre` (Thread-Route
  beim Senden, Thread-Lauf, Probelauf), `laeufeAnhalten` beim Setzen. Ausgenommen sind nur Wartungsläufe (`NOT_AUS_AUSGENOMMEN`). Neuer Agenten-Lauf im
  Takt → er läuft automatisch durch den Filter; ein neuer Weg, der einen Head startet, ruft `laufSperre`.
- **Budget der Instanz:** Monat und/oder gesamt (`instanz.budget.gesamtEuroCent` + `gesamtAb` + `gesamtBasisUsdCent`, Zähler `ki-verbrauch.summe`),
  geschrieben NUR über `budgetAnwenden` (lib/datenschutz/ki-einstellungen.ts), gelesen über `budgetStand`/`budgetAnzeige` (lib/ki/tor.ts). Head-Kosten:
  `headVonZweck` — neue Modellaufrufe eines Heads tragen `zweck: agent-<head>`.
- **Plan-Freigabe** auch im Stapel (Art `plan`, `lib/agenten/plan-stapel.ts`): wer Pläne anlegt, ruft danach `planStapeln`; im Thread entschieden →
  `planStapelErledigen`. **Daumen** = Aktion `bewerten` (nur Besitzerin, nur Metadaten). **Wartende Business-frei-Läufe** holt der Takt nach
  (`LaufZustand.wartetAuf: 'business-frei'` setzen, sobald der Kern ihn kennt). **Heads-Takt** ohne Kürzel: `powerHourPersonen`.
- **KI:** `familie` ist ein Bereich (Schalter je Person/Instanz); `finanzen-privat` nur mit `privatFinanzZugangFuer(person)` (KI-Tor). Wächter `tests/agenten-p4b.test.ts`.

## Agenten-Grundausstattung aus dem Brain, Wissen je Business-Head (09.10. spät, Branch `agenten-grundausstattung`, nur lokal; UPDATES.md)
Kevin: „Pack bitte schon die vorgefertigten Bots bei ZOE ein … Und das Sales Brain kannst du auch direkt dem Head of Sales zur Verfügung stellen.“ Regel
desselben Abends: „Firma und Privat liegen getrennt — auch in der Datenhaltung.“
- **„Aus dem Brain übernehmen“** (`/api/agenten/brain`, Register `inhaber`; Oberfläche „⋯“ › Fenster `BrainUebernahme.tsx`): Agenten-Notizen des Vaults
  in der Agenten-Sicht (nie `privat`) GENERISCH lesen (Kopf + Überschriften, `lib/agenten/brain-agenten.ts` rein: `agentDateiLesen`, `zuordnen` mit `ALIASE` =
  nur Sprach-Synonyme, `planBauen`, `wahlPruefen`), Vorschau → Klick. NUR Business-Heads. Der Browser schickt nur die Auswahl, die Inhalte liest der Server neu.
  Geschrieben NUR über `einstellungAendern(…, { auftragQuelle })` (Stand/409), `mitarbeiterAnlegen(…, { agentId, herkunft, ausFremdemText })`, `wissenAendern`.
- **Auftrag aus dem Brain** = Text aus dem Vault: `HeadEinstellung.auftragQuelle` (nur Server, nur Business-Heads) → im System-Text `auftragBrainBlock` (gekapselt,
  nie „von einem Menschen geschrieben“), der Lauf gilt als „fremd gelesen“. Ein Mitarbeiter aus einer Notiz trägt `ausFremdemText`; `agentId` für eigene Mitarbeiter
  setzt nur der Server (ausführbar, unter Business nur `FACH_AGENTEN_BUSINESS`).
- **Wissen je Business-Head:** EIGENER Business-Bestand `agenten-wissen--<haushalt>` (`WissenBestand`, lib/agenten/wissen-server.ts — EINE Schreibstelle,
  Privat-Heads 400, nie in `agenten-einstellung--*`). Lauf: `wissenFuerHead` → Agenten-Werkzeug `wissen_suchen` (lib/agenten/wissen-werkzeug.ts; gekapselt,
  Kategorie `brain`, nur in den Pfaden), Modus `nur` beschränkt auch `suche_wissen`/`lies_notiz`. Pfad-Filter NUR über `suche(…, pfade)`/`notiz(…, pfade)`
  (lib/zoe/vault.ts, `brainPraefix`) — im FTS5-Index IN der Abfrage, Sicht vor dem Ranking. Neue Wissens-Leser: immer darüber.
- **Nachholen aus dem Archiv** `scripts/neustart-nachholen.mjs` (lib/neustart/nachholen(-lauf).mjs): NUR `head-sales`/`-marketing`/`-event` (gefiltert: Merksätze,
  entschiedene Vorschläge, Autonomie), Ziel gewinnt beim Zusammenführen, Sicherung der bisherigen Datei, dieselbe Krypto wie der Umzug (`textOeffnen` exportiert).
  Nie Bestände, die Business und Privat mischen (`agents-config`, `agenten-skills--*`, `agenten-einstellung--*`), nie Gesundheit/Finanzen/Konten/Verläufe.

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

## Head of IT (HOI)
- Der HOI ist kein KI-Agent, sondern ein Lagebild aus Zahlen: `lib/hoi/lage.ts` (rein: Befunde + Ampeln), `lib/hoi/innen.ts` (einsammeln), `lib/hoi/rechnen.ts` (Zähler), Seite `/os/hoi`, Routen `/api/hoi/{lage,aussen,csp}`.
- Drei Quellen: innen (App), Host (`deploy/lage-sammeln.sh` → `<daten>/system/lage.json`, Klartext, nur Zähler), außen (`.github/workflows/hoi-aussenblick.yml`).
- `MAKE_OS_KEY_HOI` ist ein eingeschränkter Schlüssel: die Middleware öffnet damit NUR `/api/hoi/*` (Kopf `x-make-hoi: 1`). Nie den Dienstschlüssel an GitHub geben.
  Ebenso `MAKE_OS_ZULIEFERER_KEY` (05.10.) nur für `POST /api/zulieferung`. Befunde „Mac-Zulieferer“, „Start-Riegel“, „Zweiter Faktor“: `zugangBefunde` in `lage.ts`.
- `/api/hoi/csp` (POST) ist bewusst offen (Browser-Berichte kommen ohne Sitzung): nur Zähler speichern, Rate begrenzen, nie Inhalte. Neue Befunde: Schwelle + Satz in `lage.ts`, Test in `tests/hoi-lage.test.ts`.
- Grundsatz: keine Personen, keine Adressen, keine Inhalte im Lagebild — Zähler und Zustände.

- **Fokus-Signatur + Strahl v3 (04.10., Kevin: „Diese Akzente überall, wo Fokus ist — dezent, aber immer wichtig; der Strahl läuft von links nach rechts“):**
  `Karte ton="fokus"` (gläsern, Lichtfaden an der Kante, `licht`, `netz`), `FadenLinie` (Mini-Strahl über EINER echten Reihe, `reihe` + `label` Pflicht,
  Reihen rein in `lib/lichtfaeden/reihen.ts`, Zeichner `lib/lichtfaeden/fadenlinie.ts`), `Segmentbalken`. Höchstens eine Fokus-Karte und zwei FadenLinien je
  Ansicht, nie ohne Daten, reduzierte Bewegung = still (DESIGN_STANDARD.md › Fokus-Signatur, Wächter `tests/fokus-signatur.test.ts`). Strahl v3 (band/zeichnen/
  faedenband): fließt nach rechts, Aufbau von links, Ausfransen nach HEUTE, Spitzen aus `Buendel.spitze`, Partikel, Glühen — Website-Zeichner neu erzeugen.

## Zeit & Fokus (26.09. spät, nur lokal)
- **Modell:** `lib/zeitmessung/modell.ts` (rein, getestet): Zeit je Person, Tag und Schlüssel
  `space:bereich`, zwei Arten — `auto` (Anwesenheits-Ping alle 30 s, Differenz ≤ 90 s zählt)
  und `bewusst` (Fokus-Zähler). `bild(datei, heute)` liefert heute/7 Tage je Space und Bereich,
  Fokus-Tage (≥ 25 min bewusst), Blöcke. Bereich aus der Adresse: `lib/zeitmessung/bereich.ts`
  (Menüpunkte der Spaces + feste Namen home/heute/wachstum/system/zoe/inbox/kalender).
- **Speicher:** `lib/zeitmessung/speicher.ts`, Bestand `zeit`/`zeit--<person>`; Pings werden
  120 s gepuffert (keine Schreibung alle 30 s). Route `/api/state/zeit` (GET Bild, POST Fokus-Block).
  Der Ping in `components/os/Mitarbeit.tsx` schickt `pfad`, `suche`, `space`; verbucht wird in
  `app/api/state/anwesenheit/route.ts`.
- **Kopf (`components/os/Kopf.tsx`):** seit 08.10./10.10. Schalter Privat · Business, Suche, Glocke und der Fokus-Knopf (Abschnitt „Spaces Privat/Business“ › Kopf und „Fokus-Steuerung“);
  der Score und `WachstumsZahl` stehen nicht mehr im Kopf. Der laufende Fokus (Merker `make-fokus`, `lib/zeitmessung/fokus-laufend.ts`) wird über `components/os/zeit/fokus-beenden.ts` beendet. Ereignis `make-zeit-geaendert` frischt auf.
- **Säule `fz` „Fokus & Zeit“** in beiden Indizes: `lib/zeitmessung/kennzahlen.ts` (`FZ_SAEULE`,
  `fzKennzahlen(space)`, `fzMessen`). Gewicht 10 %, andere Säulen ×0,9 (Verhältnis bleibt; Tests
  prüfen das). Unter 1 h in 7 Tagen: Lücke, keine Note (`MIN_MESSUNG_SEK`). Die Zeit ist
  persönlich: `privatStand(haushalt, heute, zeit, person)` trägt die Person im Memo-Schlüssel,
  `bestandFuer(roh, scope, zeit)` im Business; Routen `/api/privat`, `/api/business` und
  `lib/performance.ts` laden `zeitBildFuer(person)`.
- Widget `zeit` in `components/os/flaeche/widgets.tsx` (Einstellung `space`; seit 27.09. spät `nach: einheit` + `zeitraum`/`wer`).
- **Zeit je Einheit (27.09. spät):** `FokusBlock` trägt optional `aufgabeId`/`einheit` (nur Business). Säuberung NUR über
  `zuordnungSaeubern` (`lib/zeitmessung/einheiten.ts`: Einheit der Aufgabe gewinnt, `sauberEinheit`, Privat/Gemeinsam verwirft);
  Auswertung dort rein (`zeitJeEinheit`, Tage nach Berliner Wandzeit, Einheit live aus der Aufgabe, Block-Wert = Rückfall).
  Wege: POST `/api/state/zeit` `fokus` (+ Zuordnung) / `zuordnen`; GET `/api/state/zeit/einheiten?zeitraum=woche|monat&stichtag=`
  (Haushalt je Person + gesamt, `merken` mit `zeitBloeckeStand()` im Schlüssel — `zeit` ist Memo-Rauschen). Laufender Fokus im
  Browser nur über `lib/zeitmessung/fokus-laufend.ts` (`fokusMerken`, `fokusFuerAufgabe`, Ereignis `make-fokus-geaendert`).
  Oberfläche `components/os/zeit/` (`ZuordnungWahl`, `ZeitJeEinheitKarte`, `FokusBloeckeKarte`); Tests `tests/zeit-einheiten.test.ts`.
- **Umbuchen Privat ↔ Business (27.09. spät):** POST `/api/state/zeit` `{ aktion: 'umbuchen', von, space }` — nur eigene Blöcke
  (`personStreng`, alle POST ohne Person 401; fremder Block 404, es wird nichts angelegt). `blockUmbuchen` (modell.ts) verschiebt die
  bewussten Sekunden im selben Tag auf den neuen Schlüssel; nach Privat fallen `aufgabeId`/`einheit` weg. Zeit je Einheit zählt nur
  Business-Blöcke — Privat-Zeit der anderen Person erscheint dort nie (Test `tests/zeit-route.test.ts`).
- **Mandat an Zielen und Zeit (28.09.):** Ziel, Meilenstein und `FokusBlock` tragen optional `mandatId`/`firmaId` (nur Business).
  Rein in `lib/planung/mandat.ts`: `bezugSaeubern` (nur Form, CRM-Kennung), `mandatKurzListe` (Einheit über `einheitAusBezug`,
  Monatshonorar netto), `mitMandatBezug` (Firma + Einheit aus dem Mandat; Mandat gewinnt vor Aufgabe/Wahl). Schreibwege Ziele,
  Meilensteine, `/api/state/zeit` leiten ab (`mandateFuerBezug` liest das CRM nur, wenn eine `mandatId` kommt). Chip
  `components/os/zeit/MandatWahl.tsx` (GET `/api/crm/mandat-wahl`, Haushalt des Inhabers); Zeit je Mandat `lib/zeitmessung/mandate.ts`
  + GET `/api/state/zeit/mandate` (Karte auf Fokus, „Zeit“ in der Mandatsakte, „≈ €/h“ nur grober Hinweis). Tote Bezüge: Verbindungsprüfung
  `ziel-/meilenstein-/zeit-mandat-tot` (`lib/crm/verbindungen-planung.ts`, reparierbar = Bezug entfernen) — bewusst keine Löschsperre.
  Tests `tests/mandat-bezug.test.ts`.

## Website-Anbau (31.10., Branch `paket-homepage`; Kevin: „Homepage-Anbau — das muss heute fertig sein“)
- **Kontaktformular** `/anfrage` + `POST /api/anfrage` (Middleware `kontaktformularOffen`, eigener Caddy-Block `@kontaktformular`, Köpfe `buchung` in next.config,
  Register-Klasse `offen` + `OFFEN_ERLAUBT`): kommt AUS (Schalter `kontaktformular-einstellungen`, nur Inhaber über `/api/kontaktformular/intern`, Karte in
  Marketing › Anfragen); Name, Verantwortlicher/Abweichung, Gastgeber, Buchungsseite teilt es mit den Check-Einstellungen. Honigtopf + signierter Stempel
  (`kontaktformularStempel`, ≥ 3 s), Drossel, ≤ 8 KB, Felder nie gekürzt (413), IMMER dieselbe Antwort. Eingang NUR über `anfrageAnlegen` (Kanal Website,
  `oeffentlich: true` → vorhandene Person nur „Adresse unbestätigt“, `webseite: 'formular'`) — keine Mail, keine Werbe-Einwilligung, kein eigener Bestand mit
  Personen (VVT `vv-kontaktformular`, Art. 15 Bereich `kontaktformular`, Frist = Kartei). Regeln `lib/kontaktformular/regeln.ts`, Server `…/server.ts`.
- **Prozess-Auslöser „Formular/Check von der Webseite“:** das Ereignis `neuer-lead` einer Website-Anfrage trägt `stufe` (`webseiteStufe`, lib/ereignisse/quellen.ts):
  `webseite-check` · `webseite-formular` · `webseite` (Kanal Website von Hand) — Bedingung „`ereignis.stufe` beginnt mit `webseite`“. Unbestätigte Adressen lösen nichts aus.
- **Website-Zahlen im Traktions-Index** (`WEBSEITE_KENNZAHLEN`, lib/crm/webseite-zahlen.ts, Marketing › Gruppe Website): Anfragen über die Website, abgeschlossene Checks,
  Termine aus der Website (je 30 Tage), ohne Tracker. Nur im Modell, wenn Check oder Formular läuft (sonst exakt der bisherige Index). Jeder Aufrufer von
  `traktionsIndex` gibt `webseite: await webseiteStandLaden()` mit — eine Zahl überall.
- **Zoe-Begleiterin** `components/oeffentlich/ZoeBegleiterin.tsx` (Ring unten rechts, Check + Kontaktformular): NUR feste Texte aus
  `lib/oeffentlich/zoe-begleiterin-texte.ts` (erster Satz: KI-Assistentin, Art. 50 KI-VO), Wege Erstgespräch/Kontaktformular — kein Modell, kein Abruf, nichts
  gespeichert. `lib/check/zoe-texte.ts` gehört der Homepage-Sitzung (nur lesen).
- Tests: `tests/kontaktformular.test.ts`, `tests/zoe-begleiterin.test.ts`, `tests/website-anfrage-e2e.test.ts` (Formular → Lead → Prozess → Termin → Deal → Index).

## Tempo (26.09.)
- Teure Berechnungen (Indizes, Familie, Bauplan) laufen durch `merken(schluessel, ttl, rechne)` aus `lib/store/memo.ts`;
  jede Schreibung über local-db setzt den Speicher zurück. Schlüssel MÜSSEN Person/Haushalt tragen. Neue teure Routen
  genauso kapseln, nie Rohdaten je Seitenwechsel neu lesen. Client: Widgets holen über `useDaten` (20 s), Kopf-Index 5 min.
- Nie auf dem Server bauen: Auslieferung = Bild von GitHub (siehe DEPLOY.md). Server ist 1 vCPU/2 GB.
- Messen und Laufzeit (27.09.; früher der eigene Abschnitt „Tempo (27.09.)“) — gilt gleichermaßen:
- Tempo misst man im **Prüfbau** (`make-os-pruefbau`, Port 3011, `MAKE_OS_DIST=.next-pruefbau npx next build`) oder auf dem Server — nie auf 3001 (Entwicklungsmodus übersetzt jede Seite beim ersten Aufruf).
- **Prüfbau und Dev-Server teilen `.data` (28.09., K1 #40):** `make-os-pruefbau` (3011) und `make-os-entwicklung` (3001) lesen und schreiben denselben Datenordner — nie gleichzeitig schreibend benutzen (einen anhalten, bevor im anderen geklickt wird). `scripts/daten-verschluesselung.mjs` bricht ab, solange eine lebende App das Lockfile `.data/.schreiber` hält (29.09.), und warnt zusätzlich, wenn auf 3000/3001/3011 eine App läuft; der HOI meldet einen zweiten Schreiber.
- Der Live-Server hat **1 vCPU / 1,9 GB**: alles, was pro Anfrage rechnet, reiht sich hintereinander. Deshalb: keine externen Aufrufe (iCloud, Modell) im Seitenpfad, keine neuen Poller unter 30 s, jede große GET-Antwort mit `etagAus`/`unveraendert`/`jsonAntwort` (`lib/http/json-antwort.ts`).
- Der **Anfrage-Bündler** (`lib/http/anfrage-buendel.ts`) liegt vor dem Browser-fetch: gleiche GETs an /api teilen sich eine Antwort (laufend immer, fertig 8 s; `cache: 'no-store'` = nur laufend). Schreibende Aufrufe leeren ihn und zählen die Generation hoch (Start + Ende) — ein GET aus einer älteren Generation wird weder geteilt noch frisch gehalten. Wer wirklich frisch lesen muss, nimmt `no-store`.
- **Memo** merkt unter dem Stand vom START der Rechnung — wer während der Rechnung schreibt, macht das Ergebnis ungültig; eine ältere Rechnung überschreibt nie eine jüngere.
- **Memo-Rauschen** (`lib/store/memo.ts` RAUSCHEN): Bestände, die oft geschrieben werden, aber in keinen Index eingehen. Neuer Bestand mit hoher Schreibfrequenz? Dort eintragen, sonst ist der Zwischenspeicher der Indizes wieder nie warm.
- Embeddings laufen nur ab 3 CPUs (`embeddingsErlaubt`), Brain-Index-Abgleich alle 30 Min., Arbeiter höchstens 2 Läufe auf kleinen Maschinen.

## Technik
- TypeScript strikt: vor jedem Commit `npx tsc --noEmit` — null Fehler.
- Node liegt bei Kevin unter `~/.local/node22/bin` (nicht im PATH). Server
  startet über `./start.sh` bzw. `.claude/launch.json` — nie zusätzlich per
  Bash, wenn schon einer auf 3001 läuft.
- **Schneller Modus (seit 25.09.2026, Kevin: „Ladegeschwindigkeit“):** `start.sh`
  läuft als Produktion (`next start`, Bau in `.next-prod`, `MAKE_OS_DIST`) und
  baut vorher selbst neu, wenn sich Code seit dem letzten Bau geändert hat
  (~70 s, Log `.data/bau.log`; scheitert der Bau → Entwicklungsmodus). Nach
  Code-Änderungen also die Vorschau **make-os neu starten**. Für schnelles
  Iterieren: Vorschau **make-os-entwicklung** (`start.sh --entwicklung`, `.next`).
  Nie in `.next-prod` bauen, während `next start` daraus läuft.
  Gemessen: Kontaktliste 15–16 s (Entwicklung) → 0,4–0,6 s (Produktion).
- Jede GET-Route trägt `export const dynamic = 'force-dynamic'` — sonst friert
  `next build` sie ein (Test `schnittstellen-frisch`).
- Große Abfragen (Kontakte, CRM-Bestand, Leads) über `lib/http/json-antwort.ts`:
  gzip ab 16 KB und ETag aus `speicherStand()` → der 20-s-Abgleich bekommt 304,
  wenn sich nichts geändert hat (Client: `holeMitStand` in `components/os/crm/daten.ts`).
- Takt: nach Fehlschlägen pausiert ein Auftrag 5 · 3^(n−1) min, höchstens 3 h
  (`wartenNachFehler`, lib/zoe/takt.ts) — nie wieder Minuten-Schleifen.
  Nur ein Arbeiter je MAKE OS (`.data/worker.pid`).
- Stores: JSON-Dateien unter `.data/` via `lib/store/local-db.ts`
  (loadJson/updateJson). API-Gate: `x-make-key`-Header (MAKE_OS_KEY).
- `route.ts` darf keine Extra-Exporte tragen (Next) — geteilte Typen in `lib/`.
- Alt-Adressen nur in `next.config.mjs` `redirects()` — keine Weiterleitungs-Seiten
  unter `app/` (die Config gewinnt, die Seite wird toter Code; am 26.09. zeigte
  `/os/woche` so aufs falsche Ziel). Umgekehrt darf eine echte Seite keine
  Config-Weiterleitung mehr haben (Falle `/os/uebersicht`). Prüfrezept für die
  ganze Software: Prod-Bau `make-os-pruefbau` (3011) + Testkonto + Seiten-Crawl
  (siehe UPDATES.md „Durchsicht 26.09.“).
- Seiteneffekte nie im setState-Updater (StrictMode führt doppelt aus).
- KI-Aufrufe über `lib/anthropic.ts` (askText/askJson) — nie direkt.
- `main` bleibt immer lauffähig: Feature-Branches, kleine Commits, Merge nach
  kurzem Review.

## Doku
- `DATENARCHITEKTUR.md` — Befund und Stufenplan zur Datenschicht (26.09. spät; **dringend für den 27.09.**, Speicherfrage JSON/SQLite entscheidet Kevin).
- **Tiefe Akzente (seit 25.09.2026, Kevin: „nicht diese Neonfarben, aber nicht platt — die
  Akzente sind wichtig“):** Vorbild ist das Kürzel in der Kontakt-Akte. Große Farbträger
  (Ringe, Balken, Kürzel, Hauptknöpfe) nehmen das Rezept `TIEF` aus design.ts: kräftige
  Farbe mit Tiefe (Verlauf in den tieferen Ton `TIEF.tiefer`/`TIEF.verlauf`), getönte
  Fläche (`TIEF.flaeche`), halbtransparente Kontur (`TIEF.rand`), weicher Schein
  (`TIEF.schein`/`svgSchein`) — nie Vollfarbe mit Leuchtkranz. Zahlen in Ringen bleiben
  WEISS. Hauptknopf = `TIEF.knopf(farbe)`. Leuchtkränze höchstens mit Alpha 33/40.
- **`Knopf` sperrt sich selbst (28.09., K4):** liefert `onClick` ein Promise, ist der Knopf bis zu dessen Ende gesperrt (`aria-busy`, `lib/make-one/klick-sperre.ts`). Speichern/Anlegen als `async` übergeben (`onClick={async () => { await … }}`), nicht `() => void …` — sonst greift die Sperre nicht.
- **Schlanke, lebendige Oberfläche (seit 23./24.09.2026; Bausteine seit 04.10. in `components/os/ui`, Leiste/Kopf seit 08.10. neu — maßgeblich sind „Design & Produkt“ und die Abschnitte „Spaces Privat/Business“ und „Fokus-Steuerung“):**
  den Bauteilen aus `components/os/schlank.tsx` (Seite, Karte, Ring, Zahl,
  Balken, Chip, Zeile, Haken, Segmente) und den Leuchtfarben `LEUCHT` aus
  design.ts — Karten mit Tiefe, Glow, hochzählende Zahlen, gestaffeltes
  Erscheinen; eine Ebene, nie eine Null, Farbe bedeutet Zustand. Alle Einträge der
  Leiste (Heute · Wachstum · Gesundheit · Inbox · Aufgaben · Zahlen · Kontakte ·
  ZOE · System) sind umgebaut; Anmeldung führt zu Heute, ZOE ist kein
  Vorspann mehr. Der **Wachstums-Score** steht als Kopf über jeder Seite
  (`WachstumsKopf`) — der Score, auf den wir hinarbeiten; sechs Säulen
  (Gesundheit 35 · Business 20 · Finanzen 15 · Planung 10 · Beziehung 10 ·
  Agenten 10, Regel in `lib/agenten-score.ts`), jeder Ring ein Sprung auf
  seine Seite. Seit 24.09. laufen ALLE Seiten und Mitläufer auf diesen Bausteinen; kein
  Bauteil unter `components/os` nutzt mehr `THEME`. ESLint muss grün bleiben
  (`npx next lint`), sonst bricht der Produktions-Build. Breite Seiten teilen
  sich mit `Spalten`/`Spalte`/`Raster` auf (ab 1180 px nebeneinander); keine
  Seite bleibt eine schmale Spalte in der Mitte.
- **Whoop-Export:** `lib/whoop-export.ts` + `/api/import/whoop` (ZIP, CSV oder
  neuester Export aus ~/Downloads, je Person). Knopf unter Gesundheit und
  Verbindungen. Neue Seiten: nie THEME, nie
  Rahmen-Kästen, nie Schrift unter 11, nie eine Null. Die alten Ansichten `/os/uebersicht`, `/os/aufgaben/board`, `/os/inbox/voll`,
  `/os/roadmap` und `/os/saeule/*` leiten weiter (next.config.mjs, Aufräumen 08.10.).
- **Haushaltsfinanzen (24.09.2026): Malins MAKE.ORGA zieht nach MAKE OS.**
  Zahlen = Privat | Business | Gesamt. Logik in `lib/finanzen/haushalt/`
  (Cent, EINE Einordnung `einordnung.ts`, Monate über `monat.ts` — nie
  `new Date(...).toISOString()` für Monate). Zugriff nur über
  `haushaltVon(req)` (Konto.haushalt, setzt nur der Inhaber; kein Rückfall
  auf „kevin“). Privat zählt in keiner Business-Rechnung
  (`istPrivatPosten`/`nurBusiness` in `liquiditaet.ts`). ZOE: Haushalt NUR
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
- **Navigation:** seit 08.10. gilt Abschnitt „Spaces Privat/Business“ › Aufräumen Etappe 1 (Leiste je Space, schlanker Kopf, Heute
  unter `/os`). Die Fassung vom 24.09. (links ZOE · Brain · Markttraktion · Fokus · Aufgaben, `WachstumsKopf`) ist überholt. `/os/fokus`
  ist seit 10.10. die Steuerungsseite hinter dem Fokus-Knopf im Kopf (Abschnitt „Fokus-Steuerung“).
- **Familie & Partnerschaft (24.09.2026):** `/os/familie`, Logik `lib/familie/`,
  Speicher `familie--<haushalt>` nur über `haushaltVon`. Gemessen wird der
  Pflege-Rhythmus des PAARES (28 Tage, Gewichte in `logik.ts`), nie eine Person,
  nie Gefühle; Ausnahmezeit pausiert. „nur-ich“-Einträge und ungeteilte
  Reparatur-Reflexionen sieht und ändert nur, wer sie schrieb (serverseitig
  erzwungen). Säule „Familie & Partnerschaft“ im Score = Pflege-Rhythmus.
  Konzept: `docs/konzepte/familie-und-partnerschaft.md`.
- **Markttraktion (25.09.2026, vorher „CRM“): alles zur Kundengewinnung unter
  `/os/markttraktion`** (`/os/crm` leitet mit allen Parametern um; Adressen und
  alte Bereiche in `lib/crm/adresse.ts`). Aufbau: seit 22.10. ein Hub-Menü (Überblick · CRM · Vertrieb · Marketing · Steuerung, Fuß Stammdaten) NUR in `HUB_MENUE` (`lib/crm/adresse.ts`, Abschnitt „Markttraktion — Deal- und Follow-up-Ebene“ › Hub statt Reiter); `lib/crm/followup.ts` ist DIE Fälligkeitsliste, auch für Power Hour, „Für dich“ und Befunde. Eine Person im CRM-Bestand entfernen/umbiegen/aufzählen geht nur über `lib/crm/person-verweise.ts`; Win Rate nur über `winRate`/`WIN_RATE`, Gespräche nur über `echtesGespraech` (beide `lib/crm/pipeline.ts`). **Traction-Score** (`lib/crm/traktion.ts`):
  Gewichte aus dem KEMARIS-Konzept (Sichtbarkeit 15, Marketing 25, Vertrieb 30,
  Events 10, Conversions 20) → Sales 50 · Marketing 40 · Event 10; Punkte aus der
  Ampel, grau zählt nicht, gesamt = gewichtetes geometrisches Mittel, fehlende
  Welten → „vorläufig“; Grundlage (Datenreife, Art. 14, Ansprechbar) zählt NICHT.
  Er ist der Faktor „Markttraktion“ im Business-Score. Im Code heißt die
  Datenschicht weiter `crm` (lib/crm, /api/crm, Speicher `crm`) — das ist die
  Kartei darunter, nicht der Name; sichtbar und für ZOE heißt es Markttraktion. Personen im Speicher
  `kontakte` (Modell `lib/make-one/crm.ts`), alles daran im Speicher `crm`
  (`lib/crm/`: pipeline, recht, heute, kunden, events, dubletten, umzug).
  Grundkonzept aus der Markttraktion (KEMARIS Operations) — **Daten nur eigene**
  (Masterdatei `~/Desktop/CRM Leadordner`, Brain); nie Daten aus Operations/HubSpot
  holen, das Adressbuch der Kontakte-App bleibt draußen. **Kanal-Ampel
  (`lib/crm/recht.ts`) gilt für jede Karte, jeden Entwurf, jedes Agentenpaket**:
  LinkedIn-Nachricht = elektronische Post, Kaltanruf nur mit Anlass, Werbesperre
  sperrt alles — keine Rechtsberatung, einmal anwaltlich gegenlesen. Kunden
  = Mandate (`kundenAusMandaten` für Score/ZOE); Mandat → Liquiplan: automatisch bei
  angenommenem Angebot (Kevin 29.10., Abschnitt „Kreislauf Geld“), sonst nur als
  Vorschlag (`/api/crm/liquiplan`). **Firmen** sind eigene
  Stammdaten (`crm.firmen`, Kontakt.firmaId, Abgleich `lib/crm/abgleich.ts` nach
  jedem Import — füllt nur leere Felder). **Stammdaten-Bereich**: Selbstprüfung,
  Pflichtangaben (Herkunft Art. 14 / Rechtsgrundlage Art. 6 nur als Vorschlag,
  Übernahme per Klick), Betroffenenanträge, Verzeichnis Art. 30, Export.
  Konzept: `docs/konzepte/crm-sales-marketing-events.md`.
- **Überall sauber zurück (25.09.2026):** `components/os/Verlauf.tsx` (im Wurzel-Layout):
  jeder Verlaufseintrag trägt seine Tiefe, die Scrollposition in `<main>` wird je
  Eintrag gemerkt und bei Zurück/Vor wiederhergestellt. **Regel:** Ort wechseln
  (Bereich, Reiter, etwas öffnen) = `router.push`; nur Gleichrangiges tauschen =
  `replace`. Zurück-Knöpfe: `useZurueck()`/`ZurueckKnopf` (echter Schritt, sonst die
  übergeordnete Seite). Offene Details im Link: `useLinkAuswahl('k'|'offen')`
  (Deals, Mandate, Kampagnen, Leads, Events, Aufgaben, Inbox, Kartei). Nach oben nur
  über `nachOben()`. Brain-Notizen über `?n=` mit Verlauf. Aufgaben zeigen ihre
  Beschreibung, `/os/…`-Pfade darin werden Links (`TextMitLinks`).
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
- **Kontakt öffnen (28.09., H1, nur lokal — ersetzt „Akte öffnen“ in der Oberfläche):** Wort ist überall „Kontakt öffnen“/„Kontakt“ (Deal-Akte bleibt Deal-Akte); Adresse bleibt `a=akte`. Kopf wie gehabt, darunter drei Spalten ab `SPALTEN_AB` (sonst links · Reiter · rechts untereinander): links `KontaktLinks` (Kontaktdaten, Schnellaktionen Notiz · E-Mail · Anruf · Aufgabe · Meeting — nur über `/api/crm/aktivitaet`, `/api/crm/followup`, `EntwurfTeil` + `mailto:`/`tel:` bei nicht roter Ampel, **nie Versand**; „Meeting“ legt seit K3 einen echten Termin an — `MeetingNeu` = Anlege-Dialog des Kalenders, vorbelegt mit Person/Firma), rechts `KontaktRechts` (Firma via `firmaVerknuepfen`, Deals via `DealAnlegen`, aktive Mandate, offene Follow-ups aus `faellige`), beide in `KontaktSpalten.tsx`; Karten über `Klappe`/`useKlappen` (`kontakt-klappe.tsx`, Merker `mt-akte-zu-<id>`). Reiter `AKTE_REITER` = `ueber | aktivitaeten | umsatz | daten` (`akteReiter` übersetzt ueberblick→ueber, verlauf→aktivitaeten, stammdaten/beziehung/datenschutz→daten; `u=` nur bei Aktivitäten über `akteUnter`; `kontaktAkte(id, t, u)`). Über = `KontaktUeber.tsx`: Zusammenfassung rein aus `lib/crm/zusammenfassung.ts` (Sätze mit Quellen ①②, Anker aus `ankerListe` → `t=aktivitaeten&u=alle#akt-…`), „Frage stellen“/„Mit ZOE formulieren“ über `app/api/crm/kontakt-frage` (GET = KI verfügbar?, POST mit `kontaktPaket`: nie `privatNotiz`, Werbesperre → kein Paket, 402 = freundlicher Hinweis).
- **Lifecycle (28.09., Regel H4):** `Kontakt.phase?: LifecyclePhase` (`lib/crm/lifecycle.ts`: lead · mql · sql · opportunity · angebot · kunde · follow_up, `LIFECYCLE_WAHL`, `lifecycleAusListe`) — Pipeline-Feld, von Hand über `LifecycleWahl` (Wahl-Chip, kein Leeren). Vorschlag `lifecycleVorschlag` in dieser Reihenfolge: aktives Mandat → kunde · offener Deal in angebot/abschluss → angebot · sonst offener Deal → opportunity · **erst dann** beendetes Mandat/gewonnener Deal → follow_up · Lead SQL → sql · Antwort/Anfrage/Event „da“/Score warm → mql · sonst lead (offener Deal schlägt früheres Mandat). **Ohne gesetzte Phase gilt „Lead“** (`lifecycleVon` → `{ phase: 'lead', vorschlag }`, es wird nichts gespeichert); der Chip zeigt einen Vorschlag nur, wenn er höher als Lead ist (`lifecycleVorschlagHoeher`). Kartei-Spalte/Filter, Segment-Kriterium `lifecycle`, Export `LIFECYCLE_PHASE` (gilt) / `LIFECYCLE_GESETZT` (nur von Hand, sonst leer), Heads `lifecycle` + `lifecycle_verteilung` rechnen mit „gesetzt, sonst Lead“. Import: `ausZeile` belegt aus LIFECYCLE vor, `zusammenfuehren` nur bei leerer Phase — nie überschreiben. Nicht verwechseln mit der Beziehungs-Lebensphase (`phaseVon`, Reiter Daten).
- **BEAN-Kundengruppe (28.09., H4):** `Kontakt.bean` / `Firma.bean` (`'B'|'E'|'A'|'N'`, Handfeld wie `phase`, in `PIPELINE_FELDER`, Import nie). Ableitung rein in `lib/crm/bean.ts` (`beanVon`, `beanFirma`, `beanFuerLead`, `beanVerteilung`) mit Grund, Vorrang **B > A > E > N**: B aktives Mandat (Person oder Firma) · A Deal in angebot/abschluss, Mandat angebot/verhandlung, offenes Angebot der Ablage · E beendetes/pausiertes Mandat, gewonnener Deal ohne aktives Mandat, Lebensphase/Firmen-Rolle `ex_kunde` · N sonst. Lesen: von Hand an der Person → von Hand an der Firma → abgeleitet. Die Dateiablage (`opts.angebote`, Hook `useOffeneAngebote` in `components/os/crm/bean-teile.tsx`) zählt nur in der Oberfläche — Segmente, Export und Heads rechnen ohne sie (nie an Agenten). Oberfläche: `BeanWahl` (Kopf + links + Firmen-Karte; gestrichelt = automatisch, „zurück auf automatisch“), `BeanBadge` (Kartei-Spalte, Leads), Filter in Kartei (`?bean=`, `karteiBean`), Leads und Runde (Pille „Neu“, `RundenFilter.bean`), `BeanVerteilungKarte` im Überblick, Segment-Kriterium `bean` (auch der Server-Speicher `segment()` behält jetzt `temperatur`/`lifecycle`/`bean`), Export-Spalte `BEAN`, Heads `bean` je Person/Lead + `bean_verteilung`.
- **Kontakt öffnen · Reiter Aktivitäten (28.09., H3, nur lokal):** `components/os/crm/kontakt/AktivitaetenReiter.tsx` (+ `aktivitaeten-teile.tsx`), Logik rein in `lib/crm/aktivitaeten.ts` (`aufbereiten` → `filtern`/`zaehlen`/`gruppieren`). Unter-Reiter `u=` alle|notizen|emails|anrufe|aufgaben|meetings; Aufgaben = Follow-ups der Person über `faellige` (kein zweiter Aufgaben-Weg); System (stufe/system/uebergabe) nur unter „Alle“ per Schalter; Zeiten in Europe/Berlin (`berlin()`); Meeting-Zeitpunkt seit H4 als Feld `wann`/`ort` (Altbestand: erste Textzeile, `meetingAusText`). **Anker** `akt-<hash>` (`ankerListe`/`aktivitaetAnker`, FNV über am|art|von|bezug, stabil gegen Textänderung), `akt-fu-<id>`, `akt-kal-<kontaktId>` — Sprung per `#anker`. Eigene Notizen ändern/löschen nur über `POST /api/crm/aktivitaet` mit `aktion: 'aendern'|'loeschen'`, `id`, `anker`, `stand` (H4, Logik `notizAnwenden`: nur Art notiz, nur `von` = angemeldete Person per `personStreng`, sonst 403; veralteter Stand → 409 mit aktuellem Kontakt). Die entfernte Fassung bekommt eine **Löschmarke** `Kontakt.geloeschteAktivitaeten` (`<anker>~<texthash>`, max. 500, `lib/crm/aktivitaet-marke.ts`) — `saeubereKontakt` wirft markierte Fassungen hinaus, `kontaktVereinen` nimmt nur die gespeicherten Marken (nie die aus dem Browser), so kommt nichts zurück und nichts doppelt. **Meetings** tragen `Aktivitaet.wann` (Tag bzw. `YYYY-MM-DDTHH:MM` Berliner Zeit oder ISO mit Zone, `wannSaeubern`) + `ort` (`ortSaeubern`); „+ Meeting“/Schnellaktion schreiben sie, der Text ist die Notiz; `meetingVon` liest Feld vor Text (Altbestand über `meetingAusText`) für „Kommend“ und Sortierung. Jede Antwort der Route trägt den Kontakt mit `stand`. Nichts wird verschickt.
- **Kontakt öffnen · Reiter Umsatz (28.09., H2, nur lokal):** `components/os/crm/kontakt/UmsatzReiter.tsx` (Props fest: `k`, `api`, `zuDeal?`), sechs einklappbare Kacheln (Merker `mt-umsatz-zu`): Umsatz · Zahlungsmöglichkeiten · Verträge · Angebote · Rechnungen · Zahlungseingang. Zuordnung und Kennzahlen NUR in `lib/crm/umsatz.ts` (rein): Mandate/Deals der Person + der Firma (`mandatZuFirma`/`dealZuFirma`), Rechnungen über `mandatId`, sonst per Name (`perName`, Hinweis „per Name zugeordnet“; eine Rechnung eines ANDEREN Mandats nie per Name; Privat nie), Einheit aus Mandat, sonst `Rechnung.firmaId`. Rechnungen schreiben nur über `PATCH /api/state/finanzplan` (`liste: 'rechnungen'`); „bezahlt“ nur über `PATCH { aktion: 'bezahlt', rechnungId, am }` — Status + Buchung `bu-re-<id>` in EINER Sperre (idempotent), wie die Finanzplanung. **Angebote** stehen NICHT als Rechnungsstatus im Finanzplan (die Liquiditätsvorschau zählte jeden fremden Status als sicheren Eingang), sondern in der Dateiablage (`art: 'angebot'`, auch ohne PDF) + abgeleitet aus Rechnungen mit `angebot`/`angebotAm` und Deals in/nach Stufe Angebot (`angeboteListe`).
- **Keine Rechnung ohne Zuordnung zur Markttraktion (30.10., Kevin: „Es geht keine Rechnung raus, ohne dass das Ganze zugeordnet ist“; Branch `rechnung-zuordnung`):** zugeordnet = `kundeFirmaId` · `kontaktId` · `mandatId` (`istZugeordnet`, Texte `ZUORDNUNG_FEHLT`/`ZUORDNUNG_NACHTRAGEN` in lib/finanzen/rechnung/regeln.ts); der Server prüft, ob der Verweis LEBT (`zuordnungLebt`, server.ts) — `rechnungStellen` (alle Gesellschaften, auch die Selbstständigkeit; vor dem Nummernkreis → 409 `grund: 'zuordnung'`, keine Nummer verbraucht), `mahnungVermerken` und der Inbox-Versand (`belegPruefen`, `rechnungPdfKennung().zugeordnet`) — Stornorechnungen und das Storno des Altbestands nie blockiert. Gestellter Altbestand ohne Zuordnung: Aktion `zuordnen` (nur Verweis, Beleg/PDF unverändert, nur solange keiner da ist). Editor: `components/os/rechnung/KundeZuordnen.tsx` (`KundeSuche`: Firmen+Personen mit Ort per `suchPasst`, „Neu in der Markttraktion anlegen“ über `POST /api/crm/person` → `kunde` mit `anschriftBehalten`; `ZuordnungChip` mit `WEG.firma/kontakt/mandat`). Liste: `rechnungsStand().namen` (Kennung → Name, nur Verweise der gefilterten Liste), Filter `ohne-zuordnung`, Suche über die Zuordnung. **Umsatz-Reiter** liest seit 30.10. `GET /api/rechnung?umsatz=1` (`rechnungenFuerUmsatz`, nach Sicht: Konten „nur Business“ nie eine Privat-Einheit) und schreibt bezahlt/storno über `/api/rechnung`; `umsatzBezug` ordnet zuerst über `kontaktId`/`kundeFirmaId` zu (fremd zugeordnete nie per Name), Privat-Einheiten mit `privat: true` → „Privat · <Einheit>“. Neue Wege, die eine Rechnung stellen oder versenden: `zuordnungLebt` prüfen. Tests `tests/rechnung-zuordnung.test.ts`.
- **Zahlungsdaten (28.09.):** `Firma.zahlung` bzw. `Kontakt.zahlung` (nur ohne Firma) vom Typ `Zahlungsdaten` (typen.ts), Säuberung/Anzeige `lib/crm/zahlung.ts` (`zahlungSaeubern`: IBAN nur mit gültiger Prüfziffer, SEPA-Daten nur bei SEPA, Link nur https). **IBAN nur maskiert zeigen** (`ibanMaskiert`/`zahlungFuerAnzeige`); jeder Weg nach draußen (Export, Heads, ZOE, Zusammenfassung) nimmt nie `zahlung.iban` — für neue Wege `zahlungOhneIban`.
- **IBAN serverseitig maskiert (28.09., H4):** Nichts an den Browser trägt die volle IBAN: `/api/crm/bestand` (Firmen) und jede Kontakt-Antwort über `fuerPerson` (GET/409 `/api/state/kontakte`, Aktivität, Dubletten, Anfrage, Netzwerk) liefern `zahlungMaskiert` (`iban` maskiert + `ibanGesetzt: true`). Speichern: maskiert/leer/ungültig = unverändert, nur eine neue gültige IBAN ersetzt, Entfernen nur mit `ibanEntfernen: true` — Firmen in `wendeCrmAn` (`ibanSchuetzen`, teil + upsert), Kontakte in der Kartei-Route (`teil` → `zahlungZusammenfuehren`, ganzer Eintrag → `ibanBehalten`). Ausnahme mit Kommentar: Auskunft Art. 15 (`fuerPerson(…, { ibanVoll: true })`) — die IBAN der Person voll, die der Firma maskiert. Neue Routen, die Kontakte/Firmen mit `zahlung` ausgeben: immer maskieren.
- **Dateiablage (28.09.):** `lib/dateien/regeln.ts` (rein: Typen, `dateinameSaeubern`, `typErkennen` am Inhalt, `metaSaeubern`, `eintraegeFuer`) + `lib/dateien/ablage.ts` (Server) + Route `app/api/crm/dateien` (GET Liste/`?id=` Download als attachment mit nosniff/CSP-Sandbox, POST multipart bzw. JSON für Angebote ohne Datei, PATCH Metadaten, DELETE). Inhalt unter `<daten>/dateien/<haushalt>/<id>.bin`, mit `MAKE_OS_DATEN_SCHLUESSEL` als Hülle `MKOSDAT1`+IV+Tag+AES-256-GCM (ohne Schlüssel lokal Klartext wie alles; gelesen wird nach dem Dateikopf); Metadaten im Bestand `crm-dateien--<haushalt>`. Nur PDF/PNG/JPG/DOCX, ≤ 15 MB (Body begrenzt gelesen), Kennungen nur `d-[a-z0-9-]`, jeder Eintrag braucht einen Bezug. Zugang: `imHaushaltDesInhabers` UND benannte Person mit Haushalt (`haushaltVon`) — Dienstweg ohne Person 403, mit Person nur deren Haushalt. `scripts/daten-verschluesselung.mjs` stellt die `.bin` mit um (Schlüssel rotieren). **ZOE liest sie seit 28.09. (C7, Kevin)** nur über `crm_datei_lesen` (Person im Haushalt, gekapselt, Einwilligungs-Belege/Logos nur Angaben, Unterlagen eingeschränkter Kontakte nie) — Heads/Agenten-Pakete lesen die Ablage weiter nicht. Inhalt schreiben/lesen/entfernen nur über `inhaltAblegen`/`inhaltLaden`/`inhaltEntfernen` (geteilt mit den Aufgaben-Dateien); `entfernen` löscht die `.bin` nur, wenn der Eintrag im CRM-Bestand stand (derselbe Ordner trägt die Aufgaben-Dateien). Die CRM-Liste filtert zusätzlich `nurCrm` (Aufgaben-Einträge nie in CRM-Sichten).
- **Dateien an Projekten und Aufgaben (28.09., C2):** gleiche Ablage (Ordner `<daten>/dateien/<haushalt>/`, Hülle, Kennungen `d-…`), aber EIGENER Metadaten-Bestand `aufgaben-dateien--<haushalt>` (`lib/dateien/aufgaben-ablage.ts`; rein: `lib/dateien/aufgaben-regeln.ts`). Einträge tragen `projektId` (Pflicht), `aufgabeId?`, `bereich` (`privat`|`business`, abgeleitet aus dem Space — Browser-Angabe weicht ab → 409); `hatBezug` kennt Projekt/Aufgabe. Typen am INHALT: PDF, PNG, JPG, WEBP, HEIC (ftyp-Marke), DOCX/XLSX/PPTX (ZIP-Verzeichnis mit `[Content_Types].xml` + `word/`/`xl/`/`ppt/`-Hauptteil, Makro-Projekte abgelehnt), CSV/TXT/MD (keine Steuerzeichen/NUL, keine fremde Signatur am Anfang, auch nicht `MKOSDAT1`; UTF-8 oder Windows-1252); ≤ 25 MB. Route `app/api/aufgaben/dateien` (GET `?projektId=`/`?aufgabeId=` mit ETag/304, `?id=` Download attachment/nosniff/CSP-Sandbox, POST multipart `datei`+`meta`, PATCH `{ id, felder: { name?, notiz? } }` — Endung bleibt, DELETE), Zugang wie die CRM-Ablage. Hochladen/Löschen an einer Aufgabe schreibt ihren Verlauf (`was: 'datei'`, `neu`/`entfernt`) direkt in `tasks` — die Oberfläche lädt danach neu (`rehydrate`), sonst gäbe die nächste Änderung 409. Änderungsprotokoll nur Kennung + Feldnamen. Oberfläche `components/os/aufgaben/ProjektDateien.tsx` (`{ projektId, aufgabeId?, space }`). Verbindungsprüfung: `aufgaben-datei-verweis-tot`, `aufgaben-datei-fehlt` (`lib/dateien/aufgaben-pruefung.ts`); ihre `.bin` zählen nicht als „Datei ohne Eintrag“.
- **ZOE-Regel „Aufgaben-Dateien ja, CRM-Ablage nein“ (Kevin 28.09.):** ZOE liest Projekt-/Aufgaben-Dateien und Notizen über `projekt_unterlagen` und `datei_lesen` (`lib/zoe/aufgaben-unterlagen.ts`, Text aus `lib/dateien/text-auslesen.ts`: PDF über pdfjs-dist ohne Worker-Thread, DOCX/XLSX/PPTX aus dem ZIP, Bilder nur Angaben) — nur aus dem Bestand `aufgaben-dateien--…`, nur im Gespräch mit einer Person im Haushalt des Inhabers (angeboten wie die CRM-Werkzeuge; Hintergrundläufe bekommen keine Person → Ablehnung), frei + lesend. Antwort = eigene Kopfzeile (nur Kennungen/Zahlen) + `fremd()`-Block; `SELBST_GEKAPSELT` in `lib/zoe/fremd.ts` → kimmi packt nicht doppelt, das Gespräch gilt als „fremd gelesen“; ins ZOE-Protokoll geht nur die Kopfzeile. Höchstens 30.000 Zeichen je Aufruf (`ZOE_ZEICHEN`), darüber Hinweis + `teil` — nie still gekürzt. Die CRM-Ablage liest seit 28.09. (C7) das eigene Werkzeug `crm_datei_lesen` (Abschnitt „ZOE fürs ganze CRM“) — nicht `datei_lesen`.
- **Angebots-Tool (28.09., A1, nur lokal):** Liste `crm.angebote` (`Angebot` in typen.ts, Beträge in **Cent**), geschrieben NUR über `/api/crm/angebot` (`lib/crm/angebot-server.ts`; der allgemeine Bestand-PATCH lehnt `angebote` mit 409 ab — `regelnAbgelehnt` in speicher.ts). Regeln rein in `lib/crm/angebote.ts` (Summen je Satz über `lib/finanzen/ust.ts`, Nummern `{KURZ}-A-{JAHR}-{NR4}` je Gesellschaft und Jahr über `lauf`, Ablauf, Vorlagen Sie/Du, Deal-Wert, `mandatVorbelegung`, Personenbezug). **Gestellt = festgeschrieben:** Nummer + PDF (pdf-lib, `lib/crm/angebot-pdf.ts`, Aufbau `angebot-dokument.ts` = auch die HTML-Vorschau) + SHA-256 in EINER Sperre (`aendereCrmAsync`); PDF in der Dateiablage mit `angebotId` (fester Bezug, nur Server, `istBeleg` → nicht löschbar). Änderung nur als neue Version (`vorgaengerId`, alte → „ersetzt“). Stellen verbindet: Deal (vorhanden oder `dealAnlegen`) auf „angebot“, Follow-up `fu-<angebot>`, Aktivität am Kontakt, BEAN liest `crm.angebote`; angenommen → Deal gewonnen, `/api/crm/lead` aktion „mandat“ belegt aus dem angenommenen Angebot vor; abgelehnt → Grund Pflicht. Kanal-Ampel: Werbesperre/Einschränkung blockt (`ampelVorStellen`). Art. 17: Entwürfe weg, gestellte Personenbezug lösen (`angebotePersonOhne`). Oberfläche `components/os/crm/angebot/` (AngebotStart · Editor · Positionen · Vorschau · Ansicht · Liste · Blatt).
- **Gesellschaften (Absender, 28.09.):** `lib/crm/gesellschaften.ts`, Speicher `gesellschaften--<haushalt>` (nie im Code), Route `/api/crm/gesellschaften` (Haushalt des Inhabers + Person mit Haushalt, Stand/409, Logo nur PNG/JPG in die Ablage mit Bezug `gesellschaft`), Stammdaten › Gesellschaften. IBAN wie bei Kunden nur maskiert (im PDF voll). **Produkte:** `Leistung.angebot` (Leistungstext Pflicht für „aktiv“, Server 409; `produktAngebotFehlt`).
- **CRM-Schreibregeln (28.09. abends, Prüfung + R1–R4):** Kartei nur über `aendereKontakte`/`aendereKontakteAsync` (lib/crm/kartei-schreiben.ts, protokolliert ohne Werte; Test-Wache meldet direkte `updateJson('kontakte')` außerhalb der erlaubten Stellen). **Sperr-Reihenfolge immer crm → kontakte**: `aendereCrm` sperrt `crm` und darin `kontakte` (Lead-Folgen, Personen-Schranke Art. 18/Werbesperre in `lib/crm/personen-schranke.ts`); nie innerhalb einer Kartei-Sperre `aendereCrm` aufrufen. Browser: Kontakt-Schreibvorgänge nur über die Kette in `lib/crm/kontakt-schreiben.ts` (Stand aus der letzten Serverantwort), Meldungen über `FehlerHinweis` (bleiben stehen, `laden` löscht sie nicht). Zugang: `imHaushaltDesInhabers` ist beim Dienstweg streng (Person muss im Haushalt sein, ohne Person null); Systemläufe ohne Person nur über `imHaushaltOderSystemlauf` (Kartei lesen, Kalender/Erinnerungen vom Mac). ZOE-CRM-Werkzeuge nur mit Person im Haushalt. Dubletten: Vorschau `wasWandert` + Rückgängig (`lib/crm/zusammenfuehren-lauf.ts`). Löschen: `loeschSperren`/`loeschKaskade` (crm-stand.ts), Events nur über `POST /api/crm/events {aktion:'loeschen'}`. Art. 17 tilgt Namen in Deal-Titeln/Mandat-Kunde (`crmNamenTilgen`); neue Deal-Titel ohne vollen Personennamen.
- **Verbindungsprüfung (28.09., V1):** `lib/crm/verbindungen.ts` (rein: `verbindungenPruefen` → Befunde mit Schwere/Anzahl/Kennungen, `verbindungenReparieren` nur sichere Fälle, Katalog `PRUEFUNGEN`), Laden `lib/crm/verbindungen-laden.ts`, Route `app/api/crm/verbindungen` (GET ETag · POST `{ ids, vorschau }`, Haushalt des Inhabers + benannte Person), Karte Stammdaten › Datenqualität, Fehler auch in `lib/crm/befunde.ts`. **Jede neue Verknüpfung (neue Kennung, die auf eine andere zeigt) dort mitprüfen** — Prüfung + Satz in `PRUEFUNGEN`, Fall in `tests/crm-verbindungen.test.ts` (der Test verlangt je Prüfung einen Fall). Reparieren löscht nie Datensätze und fasst keine Zeitstempel an. Zahlen: `scripts/verbindungen-pruefen.mjs` (nur Kennung/Schwere/Anzahl).
- **Normalisierung (28.09., K2):** alle Normalisierer beginnen mit `.normalize('NFC')` (auch `csvLesen`). Schlüssel `schluessel` (lib/make-one/crm.ts): persönliche E-Mail (`mailSchluessel`: nur NFC/trim/klein — `-`, `_`, `+` bleiben) → HubSpot-ID → Name+Firma (`normName`/`normFirma`, „G.m.b.H.“/„GmbH & Co. KG“ erkannt); Sammeladressen (`istSammelAdresse`: info@, kontakt@, team@ …) nie als Personenschlüssel. EINE Telefonform `normTelefon` („+49…“) für Import und Dubletten. Suche überall `suchNorm`/`suchPasst` (lib/text/such-norm.ts) — keine eigene Such-Regel bauen. Übergang: `importieren` prüft nach dem neuen auch den alten Schlüssel (`schluesselAlt`, nur eindeutig, nicht doppelt, Namen verträglich) — bei einer künftigen Schlüsseländerung genauso verfahren. Datum aus Listen nur über `datumAusListe`.
- **Sperrliste (28.09., K2):** `lib/crm/sperrliste.ts`, Speicher `crm-sperrliste--<haushalt>` (Haushalt des Inhabers, `karteiHaushalt()`, Ersatz „haupt“) — nur Fingerabdrücke der Merkmale (`identitaetsMerkmale`; seit 29.09. HMAC v2 mit Pepper, v1 SHA-256 wird weiter geprüft), Grund, Tag; nie Klartext. Einträge bei Werbesperre (Kartei-PATCH, Aktivität/Follow-up „Sperre“, vor jedem Import `sperrlisteNachtragen`) und Art. 17 (`personEntfernen`); `importieren(…, { gesperrt })` legt Gesperrte nicht an. Werbesperre aufheben nur per `teil` mit neuer Einwilligung + Nachweis (`sperreAufhebenPruefen`, sonst 409), System-Aktivität `sperreAufhebenVermerk`, dann `entsperren`; ein ganzer Eintrag hebt nie auf (`sperreBehalten`). Neue Wege, die `werbesperre` setzen: `sperren([k], 'werbesperre', tag)` rufen.
- **Import-Lauf (28.09., K2):** `lib/crm/import-lauf.ts`, Speicher `crm-import-laeufe--<haushalt>` — Vorher-Stand der geänderten + Kennungen der neuen Kontakte, abgelegt in derselben Sperre VOR dem Schreiben (`updateJsonAsync`), Fingerabdrücke nach dem Firmen-Abgleich; `POST /api/crm/import { aktion: 'rueckgaengig', laufId }` nur für seitdem unveränderte (neue: auch nicht verknüpft), sonst Konflikt; 30 Tage. Art. 17 räumt die Läufe (`laufOhne`). Server stempelt `geaendertAm`/`importiertAm`/`vonHand` (`serverStempel`); Aktivitäten/Einwilligungen nie kürzen (`AKTIVITAETEN_MAX` 10.000 / `EINWILLIGUNGEN_MAX` 500 → 413).
- **Personenbezug nur über `lib/crm/person-bestaende.ts` (28.09., F2)** — `personAufzaehlen` (Art. 15), `personEntfernen` (Art. 17, auch `op:'delete'` der Kartei; seit 29.09. als Vorgang mit Absichtsprotokoll), `personUmbiegen` (Dubletten; seit 29.09. über `personenUmbiegen` für viele Paare — Kennungs-Umzug) über alle Speicher; jeder neue Speicher mit Personenbezug gehört dort hinein. Archiv-Kopien nur über `lib/store/archiv.ts` (verschlüsselt wie die Bestände).
- **Register aller Bestände (29.09., D-B #69/#74):** JEDER Bestandsname steht in `lib/crm/speicher-register.ts` (Bezug dritte/haushalt/kein, Behandlung entfernen/tilgen/pseudonym/ausgenommen + Grund) — der Wächter `tests/datenschutz-register.test.ts` scannt alle `loadJson/updateJson/saveJson…('<name>')` und wird rot bei einem neuen Namen. Die weiteren Speicher (netzwerk, kunden, stammdaten, Postfach-/Kalender-Caches, meetings, zoe-*, zoe-entscheidungen--*, aenderungsprotokoll--*, agent-log, meldungen--*, Umzugs-Kopien im Archiv) räumt `lib/crm/person-weitere.ts` (`WEITERE_SPEICHER`: Einträge der Person raus bzw. Kennung/Adresse/Name/Fingerabdruck → „[gelöscht]“/`c#geloescht`); danach wird der Such-Index `app_chunks` sofort nachgezogen und — falls an — der `_App`-Spiegel neu erzeugt. Löschprotokoll nur mit Protokoll-ID `lp-…` (`lib/crm/loeschprotokoll.ts`), nie die Kennung.
- **Grabsteine (29.09., D-B #70, `lib/datenschutz/grabsteine.ts`):** Art. 17 legt einen Grabstein (HMAC der Kennung + Sperrlisten-Hashes, nie Klartext) AUSSERHALB des Datenordners ab (`MAKE_OS_GRABSTEINE_DIR`, Standard `<daten>-grabsteine`, in Tests `<daten>/.grabsteine-test`). Angewendet (Person erneut entfernen + Sperrliste) im Löschfristen-Lauf, sobald die Grabsteine neuer sind als ihre Marke `datenschutz-grabsteine` (nach jedem Restore also beim nächsten Takt), nach jedem Einzel-Restore (`/api/intern/wiederherstellen`) und ZWINGEND im Restore-Skript (`deploy/wiederherstellen.sh` → `POST /api/crm/datenschutz { aktion: 'grabsteine' }`, Dienstweg ohne Person). Frist 13 Monate. Neue Restore-Wege: Grabsteine anwenden.
- **Fingerabdrücke mit Pepper (29.09., D-B #71/#68, `lib/datenschutz/pepper.ts`):** Sperrliste, `protokollKennung` (`c2#…`) und Grabsteine = HMAC-SHA-256 mit `MAKE_OS_PEPPER` (bzw. `MAKE_OS_PEPPER_DATEI`), getrennt vom Datenschlüssel, nie wechseln. Ohne Pepper v1 (ungesalzen, gelbe Warnung im HOI). Geprüft wird gegen v2 UND v1 (`sperrHashesAlle`, `protokollKennungen`); der Löschfristen-Lauf rechnet v1 einmal je Pepper für existierende Kontakte um (Marke `datenschutz-migration`) — v1 gelöschter Personen bleibt gültig. Nie eigene `createHash` über Personenmerkmale bauen.
- **Art. 18 zentral (29.09., D-B #72):** wer VERARBEITET (Ansprache, Power Hour, Pakete ans Modell, Export, ZOE), liest die Kartei über `kontakteFuerVerarbeitung()` (`lib/crm/verarbeitung.ts`, eingeschränkte fehlen). Direktes `loadJson('kontakte')` nur in `KONTAKTE_LESER_ERLAUBT` (mit Grund) — der Wächtertest ist sonst rot; in `lib/zoe` nur `crm-sicht.ts` (`crmSicht`, `karteiFuerPruefung` nur für Prüfungen). CSV-Export ohne eingeschränkte Personen, außer `?mitEingeschraenkten=1` (Schalter in Stammdaten › Austausch, nur für eine Auskunft).
- **Stationen — Person in mehreren Firmen (28.09., U1):** `Kontakt.stationen?: { firmaId, rolle?, art?, von?, bis?, aktiv, haupt? }[]` (`lib/crm/stationen.ts`). `firmaId`/`firma`/`position` sind die ABGELEITETE Hauptstation (aktive mit `haupt`, sonst jüngste aktive) — alle alten Leser lesen weiter `firmaId`. Altbestand ohne `stationen`: `stationenVon` leitet beim Lesen eine aktive Hauptstation ab (ohne Schreiben); geschrieben wird nur, wenn die Liste mehr trägt als die alten Felder. Jeder Schreibweg der Kartei ruft `bezuegeSynchron` (lib/make-one/crm.ts = `mehrfachSynchron` + `emailsSynchron` + `stationenSynchron`) VOR `serverStempel`. **Firma ändern nur mit Absicht (Kevin 28.09.):** der `teil` trägt `firmaWechsel: 'jobwechsel'|'zusaetzlich'|'korrektur'` (nie gespeichert; die Route rechnet `firmaWechselAnwenden` → Stationen); ohne Absicht gilt „Korrektur“ nur ohne gespeicherte Stationen, sonst 409 `FIRMA_WECHSEL_FEHLT` (`firmaWechselFehlt`, auch für ganze Einträge) — nie endet still eine Station. Oberfläche fragt mit `useFirmaWechselFrage` (components/os/crm/kontakt/FirmaWechselFrage.tsx: Matrix-Feld „Firma“, Firmenkarte „+ zuordnen“); neue Schreiber, die nur `firmaId` ändern, schicken die Absicht mit; ein Eintrag ohne `stationen`/`emails` (älteres Fenster) verliert die gespeicherten nie; `null` im `teil` leert sie nie (nur ein ausdrückliches `[]`). Oberfläche: Kontaktseite rechts „Firma“ › Stationen (`components/os/crm/kontakt/StationenTeil.tsx`: Firma wechseln, + weitere Firma, beenden, Haupt, entfernen nur für Fehleinträge), Firmenkarte „Personen · aktuell“ / „Ehemalig“. Aktivitäten tragen beim Anlegen `firmaId` (Firma zum Zeitpunkt, `wendeAktivitaetAn`); die Zeitlinie einer Firma über `aktivitaetZurFirma` (Altbestand: Zeitraum der Station).
- **Regel: „Personen einer Firma“ nur über `personenDerFirma(kontakte, firmaId, { nurAktiv })` / `personenJeFirma` / `firmenDerPerson`** (lib/crm/stationen.ts) — nie `k.firmaId === f.id`. Leads, BEAN, Export, Segmente (Firmen-Kriterien über jede laufende Station), Verbindungsprüfung, Firmen-Abgleich (überspringt Kontakte mit gespeicherten Stationen), Löschsperre (zählt auch ehemalige), Heads, Kampagnen, Kollegen in der Akte.
- **Mehrere E-Mail-Adressen (28.09., U1, #11):** `Kontakt.emails?: { adresse, art?, haupt? }[]` (`lib/crm/emails.ts`), `email` = Haupt-Adresse (abgeleitet). Schlüssel/Import-Abgleich/Dubletten/Sperrliste (`identitaetsMerkmale`)/Suche fragen `alleAdressen`. Import: eine neue Adresse zu einer bekannten Person (Treffer über Adresse, HubSpot-ID oder eindeutig Name+Firma) wird als weitere angehängt (`adresseAnhaengen`, Ergebnis `weitereAdressen`), nie überschrieben; von Hand geleert → Konflikt. Zusammenführen (`lib/crm/dubletten.ts`) vereint Adressen und Stationen ohne Doppelte (früher „Weitere Mail: …“ in der Notiz). Oberfläche: Kontaktseite links alle Adressen mit Art, „Haupt“, ×, „+ Adresse“.
- **Typ, Kategorie, Labels mehrfach (28.09., U1):** `Kontakt.typen?`/`kategorien?`/`labels?` (`lib/crm/mehrfach.ts`), `typ`/`kategorie` = erster Wert (abgeleitet; ein alter Schreiber/Import ersetzt den ersten Wert). Fragen nur über `hatTyp`/`kategorieBeginnt`/`enthaeltEinenVon` — nie `k.typ === …`. Werteliste `labels` (nur eigene) unter Stammdaten › Wertelisten; Werte an Personen außerhalb der Wertelisten meldet die Verbindungsprüfung als EIN Hinweis `werte-ausserhalb-wertelisten` (`werteAusserhalb`), „In Werteliste aufnehmen“ legt sie über `wertelistenPruefen` als eigene Werte an (Befund trägt `knopf`); Chips über `WertelistenMehrfachWahl` (WahlMehrfach mit `onNeu`). Segment-Kriterien `typ`/`kategorie`/`label` („enthält einen von“), Kartei-Filter „Einordnung“, Export-Spalten `TYPEN`/`KATEGORIEN`/`LABELS`/`WEITERE_EMAILS`/`STATIONEN` (am Ende angehängt, „ · “ verbunden). Lifecycle, BEAN, Kreis bleiben Einzelwahl. Sichtbar heißt `besitzer` jetzt „Zuständig“ (nur Beschriftung), der Reiter `t=daten` „Stammdaten“.
- **Mutter- und Tochterfirmen (28.09., U1, #7):** `Firma.mutterId?` (`lib/crm/konzern.ts`: `firmenGruppe`, `toechter`, `muetter`, `kreisFirmen`). Säuberung: Form + nie sie selbst; `wendeCrmAn` → `mutterPruefen` (tote Mutter/Kreis → nur diese Änderung zurück, `fehler`); Löschsperre zählt Töchter; Verbindungsprüfung `firma-mutter-tot` (reparierbar) und `firma-mutter-zyklus`. Firmenkarte: Mutter wählen, Töchter, „ganze Gruppe“ für Deals & Mandate, BEAN der Gruppe als Anzeige (`beanGruppe`); Reiter Umsatz: Schalter „Ganze Gruppe“ (`umsatzBezug(…, { gruppe })`).
- **Datenschutz vollständig (28.09., U2, nur lokal — Hinweis, keine Rechtsberatung):**
  - **Einwilligung mit vollem Nachweis (#55):** `Einwilligung.zeitpunkt`/`erfasstVon`/`wortlaut`/`wortlautVersion`/`belegRef`/`widerrufenVon` (`lib/crm/einwilligung.ts`). Stempel setzt NUR der Server (`lib/crm/datenschutz-stempel.ts` `datenschutzStempeln` in jedem Kartei-Schreibweg): bekannte Einträge unveränderlich, Widerruf nur hinzu (Tag + Person), die Liste wächst nur (`einwilligungen` in `NIE_LEEREN`), neue Grundlage „einwilligung“ nur mit Wortlaut + Beleg (sonst 409, `pruefeDatenschutz`). Altbestand bleibt gültig, ist aber „Nachweis unvollständig“ → werbliche Mail/LinkedIn/Einladung gelb (`nachweisLuecken`). Neue Wege, die Einwilligungen anlegen, geben Wortlaut + Beleg mit (Vorbild `einwilligungUebernehmen`). Art. 15 listet sie eigens (`nachweisAuskunft`).
  - **Einschränkung Art. 18 als Sperre (#51):** `Kontakt.eingeschraenkt { seit, grund, von, antragId? }` (`lib/crm/einschraenkung.ts`). Setzen/Aufheben NUR `POST /api/crm/datenschutz { aktion: 'einschraenken' | 'einschraenkung-aufheben', id, grund }` (Antrag „einschraenkung“ mit Person setzt sie beim Anlegen). Wo bisher `k.werbesperre` jemanden aus Listen nahm, gilt **`ausgenommen(k)`** (Werbesperre ODER Einschränkung) — Ampel rot, Heads/ZOE/KI-Paket, Segmente, Kampagnen, Qualifizierung, Power Hour/Follow-ups, Signale, Netzwerk, Events; Export nur mit Spalte `EINGESCHRAENKT`, Suche mit Kennzeichnung. Bearbeiten 409 (Kartei, Aktivität, Notiz, ZOE, Import überspringt, Dubletten, Kampagnen-Ergebnis); erlaubt bleibt nur ein Werbewiderspruch. Löschen (Art. 17) erst nach dem Aufheben. Verbindungsprüfung `einschraenkung-kampagne` (reparierbar: herausnehmen) + `einschraenkung-einladung`.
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
  in Qualifizierung), ZOE `chance_anlegen` setzt den Lead auf SQL. Head-Block
  in allen Ansichten standardmäßig zugeklappt.
- **Markttraktion in der Praxis (25.09.2026 abends):** Erfassen ohne Reibung —
  Kanal-Chips sind Links (tel:/mailto:/LinkedIn, nur wenn die Ampel nicht rot
  ist), „Anrufen“ je Power-Hour-Karte, „Wie lief's?“ nach Kalenderterminen
  (`lib/crm/erfassen.ts nachbereitung`), Einwilligung im Gespräch mit Wortlaut
  (überschreibt keine vorhandene Rechtsgrundlage), „+ Gespräch festhalten“ von
  überall (`SchnellErfassen.tsx`), ZOE `notiere_kontakt` mit Ergebnis/Bedarf/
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
- **Heads auf Spitzenniveau (25.09.2026, Recherche Best Practice der besten Agenten):**
  fester Ablauf statt freiem Agenten (`lib/heads/lauf.ts`): volles Datenpaket
  (`paket.ts`: Fachdaten + **Grundlauf** + Lernstand + Gedächtnis + Team +
  Übergaben + Stimme) → **Grundlauf** (`grundlauf.ts`, Regelwerk ohne Modell —
  bei leerem Guthaben/Ausfall IST er das Ergebnis) → Modell übernimmt/verwirft
  mit Grund/ergänzt (Evaluator-Optimizer) → Prüfer (IDs, Kanal § 7 UWG, Vollzug,
  Zahlen, **Qualitätsrubrik**: Frist, Beleg, Anrede Sie/Du, Platzhalter,
  ≤ 90 Wörter; „hoch“ nur mit frischem **Signal** ≤ 14 Tage oder Frist/Zusage/
  Pflicht) → eine Korrekturrunde → dringendes Regelwerk kommt zurück
  (`pflichtZurueck`) → **Belege** je Vorschlag (`belege.ts`) → „fuer“ →
  speichern → **Autonomie** (`autonomie.ts`, Kevin: interne Kleinigkeiten
  selbst: nächster Schritt an der Person nur wenn leer, sonst Aufgabe; nie
  Entwurf/Kampagne/Merksatz; nicht in Power Hour/Nachfassen; Rücknahme = Ablehnung).
  **Lernen** (`lernen.ts`): Ablehnen mit Grund, Annahmequote je Art (ohne
  Selbst-Übernommenes), Wirkungsleiter Aktivität→Antwort→Termin→Chance,
  Änderungsgrad der Entwürfe, Beispiele nach Modus, **Gedächtnis** (Merksätze).
  **Modell:** Reviews (deal/kunden/kampagne/wochen/monat/wirkung) Opus 5.5 mit
  effort high, sonst Sonnet 5 medium; System-Text > 1.024 Token (Cache), zweiter
  Cache-Punkt hinter dem Datenpaket, Datenblock `<daten_<zufall>>`. Verbrauch inkl.
  Cache je Lauf. **Evals** (`eval.ts`, `/api/heads/eval`): jeder Lauf legt den Fall
  in `.data/heads-replay-<head>` ab; GET = offline bewerten, POST = live k-mal
  (pass^k) — vor jeder Prompt-/Modelländerung. Takt auch ohne Schlüssel
  (Regelwerk), Power Hour je Team-Person mit Konto. Budget-Limit: Kevin „später“.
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
  - **Anbindung:** ZOE-Werkzeuge `crm_lage` und `chance_anlegen`. Der Head of Finance sieht MRR und die gewichtete Pipeline (nie im Basisplan).
  - **Kampagnen** (`lib/crm/kampagnen.ts`):
    - acht Playbooks mit Begründung und Rechtshinweis
    - Kundenprofil und „Kunden wie unsere besten“ (nur mit gemeinsamer Branche)
    - Head of Sales und Head of Marketing planen Kampagnen im Modus `kampagne`; angenommen wird daraus ein Entwurf
    - offene Personen aktiver Kampagnen stehen in der Power Hour
  - **Marketing:** Segmente (`lib/crm/segmente.ts`), Redaktionsplan, Newsletter (nur Double-Opt-in), Positionierung.
  - **Events:** Vorlagen, Gästemischung, Checkliste → Aufgaben, Budget, Check-in, Nachfassen, Kalenderdatei.
  - **Grenze:** MAKE OS versendet nichts.
- **Die drei Heads (24.09.2026):** Sales, Marketing, Event in `lib/heads/`
  (Muster wie Head of Finance: Code rechnet das Datenpaket, Prüfer streicht
  erfundene IDs, Sperren und unzulässige Kanäle, Vollzug/unbelegte Zahlen →
  Korrekturrunde; Freigabe-Liste `head-<id>`; angenommen = nächster Schritt an
  der Person oder Aufgabe). Nie `privatNotiz`, nie gesperrte Personen ins Paket.
  Takt in `lib/heads/takt.ts`, eingehängt in `lib/zoe/takt.ts`.
- **Eine Kasse (24.09.2026).** Business-Kasse = Summe der Firmenkonten
  (`geschaeftsKasse`/`mitKasse` in `finance-data.ts`); `finance.cash` nur
  Rückfall. Rest-Monate ab heute (Berlin). Keine zweite Runway-Formel bauen.
- **Selbstaufrufe nie über die Anfrage-Adresse (24.09.2026).** Routen, die
  andere Routen mit `x-make-key` aufrufen, nehmen `innenAdresse(req)` aus
  `lib/innen.ts` — nie `new URL(req.url).origin` (Vorbau Tailscale/Caddy,
  Schlüssel an fremden Host). Einladungslinks: `MAKE_OS_ADRESSE`.
- **Obsidian ist Wissensbank Nummer eins (24.09.2026).** `lib/zoe/vault.ts`
  liest `~/Desktop/MAKE/Make.Claude` zuerst, dann die iCloud-Doku. Es gelten
  Kevins Regeln aus dem Vault (`AGENTS.md`, `Vertraulichkeitsregeln.md`):
  `scope: privat` nie an Agenten/Hintergrundläufe und nie in Texte nach außen;
  Schreiben nur als Protokoll oder Anhang an `Offene_Fragen_Brain`,
  `Taskmanagement_Brain`, `Zoe_Log` — Fundament und Quellen nie, im Ordner
  MAKE wird nichts gelöscht. Seite `/os/wissen` mit Chat „Fragen“
  (`lib/zoe/brain-chat.ts`, nur lesend, antwortet nur aus Notizen mit Quelle),
  Tests `vault-sicht`/`markdown`/`brain-chat`.
- **`PLAN.md` ist der führende Plan (seit 18.09.2026).** Bestand bleibt und
  wird auf Hetzner hochgefahren; Reihenfolge Hochfahren → Aufgaben → CRM →
  Anbindungen → Prozesse. Ein Bereich wird fertig und benutzt, dann der
  nächste. Keine Spielerei — Kevins Ansage. `UMSETZUNGSPLAN.md` ist erledigt.
- **Das Gedächtnis liegt im Obsidian-Vault**, nicht nur im Repo:
  `iCloud/Make Privat ❤️/MAKE OS/05 Wissen/MAKE OS/`. Einstieg dort:
  `MAKE OS — Karte.md`. 21 verlinkte Notizen (07.09.2026) mit dem kompletten
  Weg seit 19.06., allen Entscheidungen samt Begründung, den Fehlern und ihren
  Lehren, der Codelandkarte, dem tragenden Code im Original und Kevins
  Wunschliste. **Vor größeren Umbauten dort nachlesen** — die Begründungen
  stehen nirgends sonst. ZOE findet die Notizen über `suche_wissen`.
  Achtung: der Vault liegt in iCloud — dort niemals Schlüssel ablegen.
- `BEWEGUNG.md` — die Bewegungssprache: 30 Punkte aus der Recherche vom 07.09.,
  jeweils mit Begründung.
- `ONBOARDING_MALIN.md` — Einstieg für Malin (mitbenutzen + mitbauen).
- `UMSETZUNGSPLAN.md` — Konzept; der lebende Bauplan liegt in der App
  unter `/os/bauplan`.

## Finanzplanung jetzt (27.09., nur lokal)
- **Speicher:** EIN Dokument je Haushalt `finanzen-plan--<haushalt>` (Kevin + Malin = ein Haushalt), Zugang nur über `haushaltVon`; Startbestand kommt per Upload (`POST /api/finanzplan/import`, ersetzen nur ausdrücklich) — echte Zahlen nie im Repo, nie in Tests.
- **Routen:** `GET /api/finanzplan` (ETag, `dokument: null` ohne Startbestand) · `?nur=kennzahlen` (verdichtet, für ZOE/Startfläche) · `PATCH { basisStand, ops }` — Operationen mit Pfaden (`/plan/<zeile>:<monat>`, Listen `id=…`, `/-` anhängen, fehlendes `neu` entfernt), Prüfung und Schreiben in EINER Sperre, 409 mit aktuellem Dokument bei fremdem Stand (`lib/finanzen/plan/{operationen,speicher}.ts`).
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

## ZOE (27.09.)
- Der Assistent heißt **ZOE** (immer groß in Texten). Code: `lib/zoe`, `app/zoe`, `/api/zoe/*`, Bestände `zoe-*`. Alte `jarvis-*`-Dateien werden beim ersten Lesen übernommen (local-db); `/jarvis` und `/api/jarvis/*` leiten um — beides nicht entfernen, solange alte Arbeiter, Boten oder Lesezeichen leben.

### Bereich je Vorschlag und Merksatz (09.10. spät, Branch `zoe-bereich`, nur lokal; UPDATES.md)
Kevin: „ZOE muss unterscheiden, wo wir schreiben oder wie wir schreiben, und das dann auch dem richtigen Stapel zuordnen.“
- **EINE Regel** `bereichFuerVorschlag` (lib/zoe/bereich.ts, rein): (a) fachlicher Bezug (Aufgabe, Markttraktion = IMMER Business, Kalender, Head,
  Gruppe, ausdrückliche Angabe der Eingabe) → (b) bekannte Namen im Inhalt (Markttraktion über `crmBekannteNamen` in crm-sicht.ts ohne Art.-18-Personen,
  Gesellschafts-Register — nie Namen im Code) → (c) Bereich des Gesprächs → (d) unklar (kein Feld). Bestand lesen NUR in lib/zoe/bereich-server.ts.
  Den Bereich setzt nur `lege()` bzw. „Bereich wählen“ (`bereichSetzen`, mit Stand) — nie ein Aufrufer, nie das Modell.
- **Sicht serverseitig:** `/api/zoe/stapel?space=` und `vorschlaegeFuer(person, nur, space)` filtern über `passtZurSicht` (Privat nie Business und
  umgekehrt, unklare in beiden); Sammelfreigabe nur `genauImBereich`. Neuer Leser/Zähler von Vorschlägen an eine Person in einer Sicht → dieselbe Funktion.
- **Merksätze:** `Fakt.bereich` (ohne = neutral) — in Prompts NUR über `lies({ bereich })` (lib/zoe/gedaechtnis.ts). Der Bereich kommt über
  `WerkzeugKontext.bereich` (von `fuehreAus`, bei der Freigabe der des Vorschlags). Neue Wege, die Merksätze an ein Modell geben, lesen darüber.
- **Ohne Bereich keine Freigabe:** `beanspruche()` lehnt ab (409 `bereich-fehlt`) — erst „Bereich wählen“, Ablehnen jederzeit. Der Bereich wirkt bei der
  Freigabe auf den Ort (`eingabeMitBereich` in `fuehreAus`: Aufgabe ohne eigenen Ort → Bereich). Oberflächen mit „Freigeben“ zeigen bei unklaren Vorschlägen
  stattdessen Privat · Business.
- **Agenten-Bereich je Sicht:** EINE Filterstelle `lib/agenten/sicht.ts` (`imBereichDerSicht`, `fadenImBereich`, `laufImBereich`, `planImBereich`,
  `naechstesImBereich`) für `/api/agenten*` mit `?space=` und den Empfang; ohne erkennbaren Bereich → beide. Neue Agenten-Lesewege an eine Person: dieselben
  Funktionen + Fall in tests/agenten-bereich-sicht.test.ts. Keine neuen gemischten Bestände — `bereich` an bestehenden Beständen ist Übergang.
- Neue Stapel-Art bzw. neuer Bezug: Auflösung in `bezugAufloesen` (bereich-server.ts) ergänzen + Fall in tests/zoe-bereich-route.test.ts.

### ZOE-Kugel + Brain-Kugel (05.10., Branch `kugeln`, nur lokal — UMBAU_ABEND_0410.md 1/3)
- **Ein Kern** `components/os/kugel/*` (WebGL 1, eigene Shader, kein three.js) für ZOE und Brain. Farben NUR aus `KUGEL`/`KUGEL_BEREICH_FARBE`
  (design.ts, Granat/Smaragd + abgeleitete Töne über `mischHex`) — Wächter: kein Farb-Literal im Ordner. Leistung: `fps`-Deckel, Pause außer
  Sicht/Hintergrund, dpr ≤ 2, Standbild bei reduzierter Bewegung, Rückfall ohne WebGL (ZoeHirn/Orb/Liste). Keine Verwandlung in einen Weg in der App.
- **Überarbeitung 05.10. (Branch `kugeln-2`):** Motor mit Glühen (¼-Puffer, 2 × Gauß, `bloomAuto`), Kamerafahrt `fliegeZu`, `nachBild`-Takt für
  Beschriftungen/Bögen (nie eigener Lauf, keine React-Zustände je Bild); `Aurora.tsx` nur im Empfang. Neue Effekte immer mit Leistungs-Messpunkt
  (data-fps/-mittel-ms/-gluehen) im Headless-Chrome mit `--use-angle=metal` prüfen — der eingebaute Browser zeigt kein WebGL.
- **Brain-Punkte nur über `GET /api/brain/punkte`** — Filter serverseitig in `kugelPunkteFuer` (lib/brain/kugel.ts): Privat nur mit
  Privatzugang (Inhaber bzw. `planZugangFuer(...).sicht === 'privat'`), „nur ich“/eigene Ziele/private Notizen nur der Person, nie Inhalte,
  nie Gesundheit (Art. 9), Deckel `PUNKTE_DECKEL` mit `gekuerzt`. Neue Punkt-Art: Zeile in `KUGEL_ARTEN`/`ART_BEREICH`, Lader in
  kugel-server.ts mit der VORHANDENEN Sicht-Funktion des Bestands, `wegFuer` über `WEG`, Test in tests/brain-kugel.test.ts.

### ZOE-Aufgaben & Stapel-Arten (28.09. spät, Paket C4)
- **Ablauf:** `Task.zoe.status` offen → in_arbeit → wartet_freigabe → freigegeben | abgelehnt. Geben/Zurückholen/Freigeben/Ablehnen/Lauf nur über `/api/aufgaben/zoe` (`aktion: geben|zurueck|arbeiten|freigeben|ablehnen`, Haushalt des Inhabers, sonst 403) bzw. ZOE `aufgabe_an_zoe`/`meine_aufgaben` (lib/zoe/aufgaben-werkzeuge.ts, per Spread in werkzeuge.ts/register.ts). **Auftraggeberin** = `zoe.von` (setzt der Server auf die schreibende Person; Altbestand: letzter Verlauf-Eintrag „zoe → offen“, `auftraggeberinVon`), nie `assignee` — nur sie sieht und entscheidet den Vorschlag (Regel 5). Hinweis an ZOE = `zoe.hinweis` (≤ 1.000 Zeichen, sonst 413; Altbestand: Kommentar „Hinweis an ZOE: …“, `zoeHinweis`). Statuswechsel behalten `von`/`hinweis` (`{ ...zoe, status }`). Regeln rein in `lib/aufgaben/zoe.ts`; `zoeAufgaben(state)` liefert die Sicht „ZOE“ (Aufgaben › Ansicht ZOE) und die Überblick-Kachel (`wartet`).
- **Lauf** (`lib/zoe/aufgaben-lauf.ts` `zoeAufgabenLauf({ person | null, max })`): Knopf = nur eigene Aufträge, Takt-Systemlauf `zoe-aufgaben` (einmal am Tag nach dem Morgenlauf, nur wenn etwas offen liegt) = alle, je Auftrag im Namen der Auftraggeberin. Höchstens `LAUF_MAX` (5) je Lauf, ohne Schlüssel/Guthaben keine Änderung, ein Lauf je Prozess, `modellSchranke` in der Route. EIN Modellaufruf je Aufgabe **ohne Werkzeuge** (nur JSON → `vorschlagSauber`: Entwurf, Unteraufgaben ≤ 8, Status, Deadline). Alles aus Bestand/Kartei/Ablage steht in `fremd()` — CRM nur `crmKurzinfo` (nie Notizen/Kontaktdaten/IBAN, Sperre → keine Angaben), Dateien nur aus der Aufgaben-Ablage (nie CRM-Ablage), Inhalt ≤ `ZOE_ZEICHEN`. Ergebnis NUR als Stapel-Eintrag; die Aufgabe ändert sich inhaltlich nicht (nur `zoe`, Verlauf `durch: 'zoe'`), Meldung Art `zoe` an die Auftraggeberin.
- **Stapel-Arten** (`lib/zoe/stapel-arten.ts`): Vorschläge mit `bezug { art, id }` laufen nie über `fuehreAus` — je Art `freigeben` (übernimmt über den eigenen Schreibweg und entscheidet den Eintrag selbst; schlägt es fehl, bleibt er offen) und optional `nachAblehnen`. `bezug` setzt nur der Server-Lauf der Art (`lege`), nie ein Werkzeug; unbekannte Art → 409. Neue Art (z. B. „crm“, C7): `StapelArt` in stapel.ts + Eintrag in `ARTEN` (dynamischer Import).
- **Übernehmen** nur über `vorschlagFreigeben` → `aufgabeZoeAendern` (frisch lesen, Stand der Zeile, ohne Browser-Stand bis 3 Versuche, mit Stand 409): Entwurf an die Notiz (auf der untersten Ebene — 5 — werden Unteraufgaben zur Checkliste, sonst echte Unteraufgaben), Unteraufgaben anlegen, Status/Deadline setzen, `zoe.status = freigegeben`. Kein Löschen, kein Versand — auch „Ändern & freigeben“ im Stapel wird neu gesäubert und bleibt bei derselben Aufgabe. Tests: `tests/zoe-aufgaben.test.ts`.

### ZOE fürs ganze CRM — die komplette Markttraktion (28.09. spät, Paket C7, Kevin: „ZOE soll alles sehen und unterstützen können“)
- **Regel:** ZOE liest CRM und CRM-Ablage für Personen im Haushalt des Inhabers, gekapselt; ZOE schreibt NUR über den Freigabe-Stapel
  (Stapel-Art „crm“), nichts direkt, nichts nach außen. **Seit 29.09. (Kevin, D-B #90) auch die alten Werkzeuge:** `notiere_kontakt`, `chance_anlegen`,
  `uebergeben`, `setze_kunde` sind `freigabe` (auch VOR jedem Fremdtext), `create_task` für eine andere Person ebenso (`risikoFuer` im Register,
  `risikoFuerAufruf` — verschärft nur). `run_agent` geht durch `agentNurVorschlag` (nach Fremdtext nur Lese-Agenten, sonst Auftrag als Vorschlag über
  `starte_auftraege`); Web-Agenten (research, content, prospect) nach einem vertraulichen Leser im selben Gespräch (auch früherer Zug, `ran` im Verlauf)
  nur als Vorschlag (#91). Übernommene Aktivitäten tragen `quelle: 'zoe'` + `freigegebenVon` (#94; `fuehreAus` gibt `freigegebenVon` nur bei der Freigabe
  mit, nie aus der Eingabe). ZOE-Protokoll hält nur Kennungen + Feldnamen (`eingabeKurz`), Frist 90 Tage für Protokoll und entschiedene Vorschläge
  (Löschklasse „zoe-arbeitslisten“), Art. 15/17 über `person-bestaende`. Feste Leitplanken — an EINER Stelle, `lib/zoe/crm-sicht.ts` (`crmSicht`/`sichtAus`):
  **Art. 18** eingeschränkte Kontakte fehlen ganz (nur „n eingeschränkte Kontakte ausgeblendet“, an Deals/Mandaten/Events „eingeschränkter Kontakt“),
  **private Notizen** nur die der handelnden Person (`fuerPerson`), **IBAN** maskiert (Kontakte über `fuerPerson`, Firmen beim Laden, Gesellschaften
  über `gesellschaftFuerAnzeige`). Alles Fremde (Notizen, Aktivitäten, Mails, Dateiinhalte) steht im `fremd()`-Block hinter einer eigenen Kopfzeile
  (nur Kennungen/Zahlen, nur sie geht ins ZOE-Protokoll); über `ZOE_ZEICHEN` (30.000) → „Teil x von y“ + `teil`, nie still gekürzt (`crmAntwort`).
  Neue CRM-Leser: IMMER über `crmSicht` — nie `loadJson('kontakte')` direkt an ZOE.
- **Lesen** (`lib/zoe/crm-werkzeuge.ts`, alle frei + `SELBST_GEKAPSELT`, in `LESEND`): `crm_suche` (Kontakte/Firmen/Deals/Mandate/Angebote/Kampagnen/Events,
  Filter Phase · BEAN · Temperatur/Score · Segment · Zuständig · Stadt · Branche · offen · fällig, `suchPasst`), `kontakt_akte`, `firma_akte`, `pipeline`
  (mit `deal` = Deal-Akte), `mandate_lage`, `angebote_lage`, `kampagnen_lage`, `events_lage`, `marketing_lage`, `kennzahlen` (Traktions-Index + alle
  Kennzahlen + Befunde), `sales_lage` (Power Hour, Team, Auswertung), `qualifizierung_lage` (Qualifizierungs-, Kreis-, Vernetzen-Runde), `stammdaten_lage`,
  `datenqualitaet` (Verbindungsprüfung, Dubletten mit `wasWandert`), `crm_datei_lesen`, `heads_lage` (offene Head-Vorschläge, eingeschränkte ausgeblendet). `suche_kontakt`/`crm_lage` behalten Namen und Aufrufe, laufen aber
  über dieselbe Sicht; `kontaktFinden` (notiere_kontakt, entwurf_ansprache, chance_anlegen, uebergeben) findet eingeschränkte Personen nicht mehr.
- **Unterstützen** (`lib/zoe/crm-vorschlag.ts`): Werkzeug `crm_vorschlag` (frei, weil es NUR ablegt — auch nach Fremdtext) prüft gegen den Bestand
  (Art. 18, Werbesperre, Kanal-Ampel rot → abgelehnt, Anlass-Pflicht beim Anruf), rechnet Vorher/Nachher, hält Stände fest (Kontakt, Deal, Lead, Produkt,
  Angebot, beide Dubletten — Rohdatensatz, `fingerabdruck`) und legt `lege({ …, bezug: { art: 'crm', id: '<art>:<kennung>' } })` ab. Arten: aktivitaet,
  followup, followup_verschieben, deal_anlegen, deal_aendern, kontakt_felder (Whitelist; Einwilligung/Werbesperre/Einschränkung nie), aufgabe, qualifizierung,
  dubletten, reparatur, import_konflikt, angebot_entwurf (nur `speichern`, nie `stellen`), Text zum Kopieren (nachricht_entwurf, anruf_leitfaden,
  powerhour_reihenfolge, einladung_entwurf, danke_entwurf — `_mailto` nur bei nicht roter Ampel), beitrag_entwurf, newsletter_entwurf, segment, gaesteliste
  (nur zulässiger Einladungskanal, „vorgemerkt“), leistungstext (optional aktiv), head_entscheiden (Head-Vorschlag annehmen/ablehnen mit Grund aus
  `ABLEHNGRUENDE` — über `POST /api/heads/[head]` `entscheiden`, nur solange er offen ist; die Head-Läufe und ihr Fenster bleiben, wie sie sind). **Freigabe** nur per Klick (`CRM_STAPEL_ART.freigeben`, nur die Person, für
  die vorbereitet wurde): die Route läuft im Prozess mit Dienstschlüssel + `x-make-person` (`innen()`, Regel 7) — dieselben Prüfungen wie ein Klick
  (409 bei Stand, Art.-18-/Werbesperre-Sperren, Deal-Regeln), Protokoll `{ art: 'zoe', person }`; schlägt es fehl, bleibt der Vorschlag offen. Neue Art:
  `VORSCHLAG_ARTEN` + `planen` + `ausfuehren` — Schreiben immer über die bestehende Route, nie am Speicher vorbei.
- **Oberfläche:** „ZOE fragen“ (`components/os/crm/ZoeFragen.tsx`, Ereignis `make-zoe-fragen`) im Kopf der Markttraktion (Bezug aus offenem
  Kontakt/Firma/Deal/Angebot oder dem Reiter, `zoeBezugFuer` in `lib/zoe/crm-bezug.ts`) und in der Firmenakte; `ZoePanel` zeigt den Bezug und schickt ihn
  mit (`bezug` = nur Art + geprüfte Kennung, kein Text Dritter — `crmBezugAus`; kimmi nimmt ihn nur im Haushalt, `crmBezugHinweis`). Karte
  „ZOE-Vorschläge“ in Kontakt öffnen (rechts) und Firmenakte (`ZoeVorschlaege`, `passtZuBezug`), freigeben/ablehnen mit Grund über `/api/zoe/stapel`;
  im Stapel zeigt `CrmStapelDetail` Text zum Kopieren, Mail-Programm und den Sprung in die Markttraktion.
- **Organisatorisch offen:** Auftragsverarbeitungsvertrag (AVV) mit dem KI-Anbieter ablegen — ZOE schickt jetzt CRM-Inhalte (gekapselt) ans Modell
  (CRM_FEHLER_ABGLEICH #101). Tests: `tests/zoe-crm.test.ts`.

### Qualifizierung & Scoring (03.10., Branch `quali`, nur lokal) — Details in `SCORING.md`
- **Reiter:** der Hub-Punkt `qualifizierung` heißt „Leads & Qualifizierung“ (bis 21.10. Schnellknopf „Qualifizierung & Scoring“; Kennung und alte Links bleiben; `a` leer = Runde · `scoring` = Marketing-Scoring · `scoring-sales`; `k` = Lead-Sprung; Link nur über `qualifizierungLink`). Host `components/os/crm/quali/QualifizierungScoring.tsx`.
- **Eine Rechnung:** `lib/crm/scoring.ts` (rein) rechnet Marketing (gemessene Signale → MQL) und Sales (Fragen mit Stufen → SQL, Muss-Kriterien, Deckel, Gewicht, Schwellen) aus `ScoringEinstellungen`; `leadScore` (score.ts) ist die Brücke (`LeadScore.scoring`), `leads()` übergibt `scoringKontext(crm)` — **jede Stelle, die einen Score rechnet, muss den Kontext mitgeben** (sonst Standard und abweichende Zahlen). SQL-bereit/„fehlt“ nur über `salesBereit`/`fehltBisSqlZeile`/`mqlErreicht` (leads.ts), nie mehr `sqlBereit(kriterien)` direkt (bleibt als Rückfall für Deal-Kopien). Akte/Seitenfenster: `leadZeileFuer`.
- **Standard = geschärfter Vorschlag** (seit 03.10., Kevin: „sofort übernehmen“): `standardScoring()` — Marketing 8, Sales 28, Muss-Regeln, Temperatur 5/12/25; wer nichts gespeichert hat, rechnet damit (`standardZumRechnen`). Die alte Rechnung ist `bisherigeRechnung()` (Etikett `bisherig`, in den Einstellungen als „Bisherige Rechnung (bis 03.10.)“ wählbar; API `aktion: 'bisherig'`); der Paritätstest `tests/scoring-standard-paritaet.test.ts` läuft gegen sie (Fixture `tests/fixtures/lead-score-vor-scoring.ts`). `vorschlagScoring()` gibt es nicht mehr.
- **Begriffe (Kevin 03.10.): Lead → MQL (NUR aus dem Marketing) → SQL.** MQL setzt Marketing-Herkunft voraus — Kampagne, Newsletter mit Double-Opt-in, Website-Anfrage, Content, Anmeldung zu eigenem Event; entschieden von EINER Funktion `istMarketingLead`/`marketingHerkunft` (`lib/crm/scoring.ts`, steckt im Kern: `ScoringErgebnis.marketingLead`, `SeitenErgebnis.gilt`). Begegnung/besuchtes Event, Empfehlung, Direktansprache, Recherche, Bestand bleiben „Lead · noch zu qualifizieren“, bis die Qualifizierung (Sales-Scoring + Muss) SQL entscheidet. Neue Stellen, die MQL zählen oder zeigen, fragen diese Funktion (bzw. `mqlErreicht`/`SeitenChip`), nie die Marketing-Schwelle allein. `ScoringKontext` trägt dafür auch `kampagnen` (`scoringKontext(crm)`).
- **Einstellungen:** Bestand `crm-scoring` (`lib/crm/scoring-server.ts`, Stand = Fingerabdruck, 409; `ladeCrm()` hängt sie als `crm.scoring` an, nie mit dem CRM gespeichert; ETags von bestand/lead/marketing/kampagnen enthalten `crm-scoring`). Route `/api/crm/scoring` (Dienstweg nur lesen). Prüfen/säubern `scoringPruefen`/`scoringSaeubern` (nie kürzen, 400/413 mit Pfad). Editor-Hilfen `scoring-bearbeiten.ts`, Wirkung `scoring-vorschau.ts`.
- **Lead:** optional `stufen` (Frage → Stufe), `wiedervorlage`, `grundArt` (`lead-grund.ts`), `hauptKontaktId` (fällt bei Art. 17/Zusammenführen in `person-verweise.ts` mit); `/api/crm/lead` neue Aktionen `parken`, `raus`, `abgeben`, `firma-folgen(-vorschau)`, `firmen-zusammen(-vorschau)` (nie Dienstweg, Bau-Kennung).
- **Firma wechseln/zusammenführen:** rein `lib/crm/firma-umhaengen.ts` (Vorschau = Schreiben), Server `firma-umhaengen-server.ts` über das Absichtsprotokoll (Art `firma-umhaengen`, Abbruch nach jedem Schritt getestet). Die Station ändert weiter die Kartei-Route (`firmaWechsel`). Zusammenführen lehnt ab, solange außerhalb von Kartei/CRM etwas an der Firma hängt (409 mit Bestandsnamen), Art. 18 → 409. **Seit 03.10. Sicherung zuerst:** Schritt `archiv` schreibt `archiv/crm-vor-firmen-zusammenfuehren-<zeit>.json` (verschlüsselt, 30 Tage über die Löschfrist `archiv-umzug`, Art. 17 über `archivTilgen`); Zurück über `POST /api/crm/firma-archiv` (nur Inhaber, Dienstweg 403, nur was seitdem unverändert ist; `firmenArchive`/`firmenWiederherstellen`). Tests: `firma-archiv.test.ts`, `marketing-lead.test.ts`.
- **Runde:** Seitenfenster (`Seitenblatt`, bewusst NICHT in einer `.karte` rendern — deren Transform macht `position: fixed` relativ), Gesprächsmodus, Herkunft (`lib/crm/herkunft.ts`, Dateien nur über `/api/crm/dateien?id=`), `useLeadFragen` (live Score). Tests: `qualifizierung-*.test.ts`, `scoring-*.test.ts`, `firma-umhaengen.test.ts`.

### Lead-Score & Qualifizierungsrunde (27.09.)
- `lib/crm/score.ts`: `leadScore(personen, lead, heute)` → Punkte 0–100, Temperatur kalt/lau/warm/heiß, vier Teile mit Grund; `kanalVon(k)`, `kanalLeistung(zeilen)`. Nie speichern, immer ableiten — wie die Phase.
- Wärme verfällt (28.09., K4): „hat geantwortet“ (12) und „angesprochen“ (8) nach `WAERME_VERFALL_TAGEN` (180) nur noch 5 bzw. 3 — der warme Typ (10) schlägt Abgekühltes. `temperaturLeistung(zeilen)` = SQL-/Gewinnquote je Temperatur (ab `MINDESTMENGE`), Karte in Sales › Auswertung (`KanalLeistungLaden mitTemperatur`).
- `LeadZeile` (`lib/crm/leads.ts`) trägt `score`, `kanal`, `antworten`, `qualifiziertAm`, `ohneBesitzer`; `zuQualifizieren(zeilen, filter)` ist die Runden-Logik, `nichtKalt` filtert die Leads-Liste.
- Reiter `qualifizierung` (`components/os/crm/Qualifizierung.tsx`), Schreibwege über `/api/crm/lead` (`setze` mit `antworten`/`geprueft`, neu `uebernehmen`). Kalte Leads gehören ins Segment `seg-vernetzen` (Kriterium `temperatur`).
