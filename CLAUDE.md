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
- **Manni-Mentalität, immer:** Wir arbeiten dauerhaft an unserer eigenen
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
  der Absender-Antwort. Vertragsfristen → Kalender (`vertragsFristenLesen`, Art `vertrag`), Manni `gesellschaften_lesen` (frei, nur lesen).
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
  Bereiche (Kalender, Aufgaben, Finanzen, Manni) andocken — so, dass eine Instanz „nur Markttraktion“ zeigen kann.
- **Instanz-fähig:** Adressen, Domains, Namen, Schlüssel kommen aus der Umgebung/Einrichtung, nie fest im Code.
- **Zeigbar:** Alles muss mit erfundenen Beispieldaten (Demo-Instanz) vorführbar sein, ohne echte Daten.
- **Trennung serverseitig, nie nur versteckt (Kevin 04.10.: „absolut wichtig, immer wieder mit reinnehmen — wir müssen
  uns zur Software entwickeln, die wir verkaufen können“):** Sichten (Privat/Business), Rollen (Inhaber, Partner,
  Teammitglied), Haushalte und Gesellschaften werden auf dem SERVER gefiltert — die Antwort enthält nur, was die Sicht
  sehen darf (eine reine, getestete Filterstelle je Bereich); Schreiben auf fremde Pfade → 403. Die Oberfläche blendet
  nie bloß aus. Jedes neue Feature mit Wächtertest „Sicht X bekommt nichts aus Y“.
  Jede lesende Route läuft automatisch durch die Messlatte (`tests/messlatte-malin.test.ts`, 08.10.: alle GET aus dem Routen-Register
  mit Malins Sitzung und `fuer/person/…=kevin`) — neuer privater Bestand → Marke in die Saat. Ketten (Papierkorb) nehmen fremde „nur
  ich“-Aufgaben nie mit (`fremdeNurIchLoesen`), Bestände mit `aufgabeId` filtern über `verborgeneAufgabenFuer`; Agenten-/Manni-Läufe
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
  Name aus dem Konto der auslösenden Person (`vornameVon`), Gesellschaften über `gesellschaftenSatz`/`firmenKennungen` (lib/manni/grundauftrag.ts),
  EINE Anrede für alle (`anredeSatz`). Gesundheit an das Modell nur über die Art.-9-Wege mit Einwilligung (b). Wächter `tests/vor-upload-datenschutz.test.ts`
  (Grundauftrag, Gespräch, Empfang, Morgenlauf, Tageslauf, Fokus, `agentRoster`).
- **Bestände, die bisher geteilt lagen und jetzt je Person liegen:** `eigenerSpeicher(basis, person, inhaber)` (lib/manni/raum.ts) — Altbestand ohne
  Suffix nur beim Inhaber; heute `tageslauf`, `arbeitsmodus`, `gesundheitszeit`.
- **Stammdaten:** persönliche Kennungen (`GESCHUETZT` in lib/stammdaten/regeln.ts) nur für die Person selbst, serverseitig; Schreiben nur `PATCH` mit Stand.
- **Nichts Privates in `public/`:** dort liegen nur Icons, Manifest, Schriften (Wächter: keine `.html`).

## Bereichsregeln — wo was steht (seit 21.11.2026)
Die Regeln einzelner Bereiche stehen in `CLAUDE.md`-Dateien in ihrem Ordner. Sie laden automatisch, sobald in diesem Ordner gelesen
oder geschrieben wird. **Vor Arbeit an einem Bereich, auch an seinen Routen unter `app/api/…` und Oberflächen unter `components/os/…`,
die passende Datei lesen.** Neue Bereichsregeln gehören in die Datei ihres Bereichs; in diese Datei kommen nur Regeln, die überall gelten.
- `lib/ablauf/CLAUDE.md` — Ablauf-Kern (Manni führt Schritt für Schritt) · Arten je Bereich · Gegenproben & Freigabe-Härtung
- `lib/aufgaben/CLAUDE.md` — Aufgaben wie Monday/ClickUp
- `lib/brain/CLAUDE.md` — Brain · Obsidian ist Wissensbank Nummer eins · Das Gedächtnis liegt im Vault
- `lib/brevo/CLAUDE.md` — Brevo: nur Versand, CRM bleibt in MAKE OS · Team-Konten · Homepage-Leads an Brevo
- `lib/business/CLAUDE.md` — 0-Punkt · Bereich je Einheit · Business-Index · Selbstständigkeit wieder im Business
- `lib/crm/CLAUDE.md` — Firmen als Ziel · ICP-Kampagnen · Kampagne „Homepage“ · Markttraktion · Markttraktion › Formulare · Markttraktion › Planung · Newsletter-Anmeldung über die Website · Produkte & Mandate · Leistungstreppe, Fortschritt, Report; Mandat immer mit Lead · Nachträge aus „Doku“
- `lib/dateien/CLAUDE.md` — Dateiablage · Dateien an Projekten und Aufgaben · Manni-Regel „Aufgaben-Dateien ja, CRM-Ablage nein“
- `lib/datenschutz/CLAUDE.md` — Register aller Bestände · Grabsteine · Fingerabdrücke mit Pepper · Art. 18 zentral
- `lib/demo/CLAUDE.md` — Demo-Instanz
- `lib/familie/CLAUDE.md` — Familie & Partnerschaft
- `lib/finanzen/CLAUDE.md` — Buchhaltung · Daten-Assistenten · E-Rechnung · Finanzplanung jetzt · Haushalt → Finanzplanung · Kreislauf Geld · Nachträge aus „Doku“
- `lib/fulfillment/CLAUDE.md` — Fulfillment
- `lib/gesundheit/CLAUDE.md` — Erholung je Person · Ernährung & Einkauf zu zweit · Körper-Profil je Person · Sport: Hyrox, Running, Gym, Erholung · WHOOP je Person · Nachträge aus „Doku“
- `lib/heads/CLAUDE.md` — Heads auf Spitzenniveau · Die drei Heads
- `lib/heute/CLAUDE.md` — Heute: Top 3, Tages-Briefing, Freigaben, Jahresziele, Eisenhower
- `lib/hoi/CLAUDE.md` — Head of IT
- `lib/inbox/CLAUDE.md` — Gmail in der Inbox · Inbox 2 · WhatsApp Business in der Inbox
- `lib/kalender/CLAUDE.md` — Kalender · Kalender-Oberfläche
- `lib/kapazitaet/CLAUDE.md` — Kapazität
- `lib/kennzahlen/CLAUDE.md` — Gesundheits-Index & Traktions-Index
- `lib/make-one/CLAUDE.md` — Flächen & Widgets · Onboarding „Einrichtung“
- `lib/medien/CLAUDE.md` — Medien unterwegs
- `lib/netzwerken/CLAUDE.md` — Events · Fokus Innovation · Netzwerken · Netzwerken ↔ Events ↔ Make.One
- `lib/planung/CLAUDE.md` — Fokus-Steuerung · Meilensteine im Detail · Nachträge 09./10.10. · Ziel ↔ Meilenstein · Ziele & Planung
- `lib/prozesse/CLAUDE.md` — Prozesse
- `lib/scores/CLAUDE.md` — Die zwei Scores
- `lib/social/CLAUDE.md` — Social
- `lib/store/CLAUDE.md` — Neustart-Umzug · DATENARCHITEKTUR.md
- `lib/website/CLAUDE.md` — Website-Anbau
- `lib/werkzeuge/CLAUDE.md` — Werkzeug-Muster
- `lib/zeitmessung/CLAUDE.md` — Zeit & Fokus
- `lib/manni/CLAUDE.md` — Chat je Bereich · Manni · Agenten v2 · V1 „Messen & sparen“ · Agenten v2 · V3 „Werkzeug-Verträge“ · Agenten-Bereich · Agenten-Bereich Paket 4b · Agenten-Grundausstattung aus dem Brain, Wissen je Business-Head
## Eiserne Regeln
1. **Privates bleibt hier.** Gesundheits-, Journal- und Finanzdaten gehören
   Kevin & Malin. `.env.local` und `.data/` sind gitignored und bleiben es —
   niemals Schlüssel oder echte Daten committen oder in Code schreiben.
2. **Rohbau-Regel:** An Dritte (z. B. Alex/KEMARIS) geht nur Code, Struktur
   und Regeln — niemals Daten. Das Repo ist genau so geschnitten.
3. **Human-in-the-Loop:** Nichts verlässt das System Richtung Dritter ohne
   Freigabe von Kevin oder Malin. Interne Buchführung (Erfassungs-Werkzeuge) darf direkt schreiben.
   In den Kalender schreibt Manni NUR über den Stapel (Kevin 29.09., F2 M8): `plan_block` ist freigabepflichtig
   (Gruppe „kalender“), erst der Klick legt den Block über `blockAnlegen` an.
   **Dokumentierte Ausnahme (Kevin 25.10., Klickrunde „Angebot anfordern“: „Wenn er das eingetragen hat, muss automatisiert das Angebot
   abgeschickt werden“ — Entscheidung „Versand automatisch MIT Leitplanken“):** NUR für den Weg Markttraktion › Formulare zählt das Absenden des
   Vertrieblers als Freigabe — und nur, wenn ALLES stimmt (Listenpreise ohne Rabatt/eigenen Preis, gültige Adresse, keine Werbesperre, kein Art. 18,
   Absender-Postfach gewählt, Datenschutzhinweis vollständig, Text nur aus Vorlagen, keine KI). Sonst Freigabe durch einen Inhaber (ein Klick „Senden“).
   Versand NUR über `angebotVerschickenImAuftrag` (lib/crm/angebot-versand.ts, Abschnitt „Markttraktion › Formulare“); jede andere Mail bleibt Einzelklick.
   **Dokumentierte Ausnahme (Inhaber 19.12., Klickrunde „Follow-up-Regel“: „Automatisch, Text vorab freigegeben“):** NUR für die Follow-up-Regel an EINEN
   Kontakt der Kartei zählt der Klick der Person an der Karte beim ANLEGEN als Freigabe für den späteren Versand — und nur, wenn am Stichtag ALLES stimmt
   (wörtlich der freigegebene Text per Fingerabdruck, Freigabe per Klick aus der eigenen Sitzung belegt, Instanz-Schalter „Automatische Follow-ups“ an
   [Vorgabe AUS], kein Art. 18, keine Werbesperre/rote Mail-Ampel, Adresse und Postfach unverändert, nachweislich keine Antwort seit dem Anlegen, Sendefenster,
   Tagesgrenze, kein Not-Aus, höchstens einmal je Stufe, kein Modell). Sonst endet die Regel bzw. liegt eine Karte zum Klick bereit. Versand NUR über
   `regelStufeAbarbeiten` (lib/crm/followup-regel-server.ts, Abschnitt „Follow-up-Regel“ in lib/crm/CLAUDE.md).
   **Dokumentierte Ausnahme (Inhaber 19.12., Klickrunden „Ganze Reihe, Texte vorab“ und „Kalt-Mail auf mein Risiko“):** EIN Klick aus der eigenen Sitzung
   gibt die ganze Mail-Reihe einer Kampagne frei (Motor `reihe-freigeben` bzw. Karte „Kampagne aus Gesprächen“). Spätere Entwürfe setzt NUR `reihenFreigeben`
   (lib/crm/kampagnen-motor.ts) ohne Klick auf „freigegeben“ — nur bei unverändertem Fingerabdruck von Vorlage, Empfänger und Postfach, Instanz-Schalter
   „Automatische Kampagnen-Reihen“ an (Vorgabe AUS, nur Inhaber; schon vor dem Klick an), kein Not-Aus, keine Antwort, kein Rückläufer, keine Abmeldung, keine
   Werbesperre, kein Art. 18. Gesendet wird über den gedrosselten Versand des Motors (werktags 8–18 Berlin, Tagesgrenze, Abmeldelink, `inboxSenden`). Kalt-Mail ohne
   Einwilligung nur mit eingeschaltetem „eigenes Risiko“, nur an geschäftliche Adressen (`FREEMAIL_DOMAINS`), höchstens 4 Mails je Reihe, Tageslimit 30 je Kampagne
   und 100 je Instanz, Hinweis „§ 7 UWG, keine Rechtsberatung“ sichtbar. Sonst bleibt jede Mail Einzelklick.
4. **Testdaten nach Tests zurücksetzen** — vorher prüfen, ob ein Wert wirklich
   vom Test stammt und nicht von Kevin/Malin echt eingetragen wurde.
5. **Zugang je Person, nie Rückfall auf „kevin“:** Jede Route liest die Person aus der Sitzung
   (`personStreng`/`personAus`); Werkzeuge ohne Person lehnen ab (`KEINE_PERSON`). Dienstaufrufe nur über
   `istDienst(req)` (`lib/zugang/dienst.ts`, konstante Zeit); Inhaber-Dinge über `nurInhaber`. Manni-Aufträge,
   Protokoll und Stapel gehören der Person, die sie ausgelöst hat. Die Sitzung ist
   `<speicher>.<ablauf>.<stand>.<signatur>` — `stand` = Fingerabdruck des Passwort-Salzes; die Middleware
   prüft ihn über `/api/konto/stand` (Dienstweg, `lib/zugang/stand-pruefung.ts`, Cache 60 s). Passwort
   ändern → `mitSitzung(frisch)` zurückgeben, damit das eigene Gerät drin bleibt.
6. **Fremder Text ist Daten:** Alles, was Text Dritter tragen kann (Mails, Web, Kontaktnotizen, Bank-
   Verwendungszwecke, Notizen, Gedächtnis, Agentenläufe — Liste in `lib/manni/fremd.ts`), läuft durch
   `fremd()`; danach werden schreibende Werkzeuge nur vorgeschlagen. Brain-Blöcke stehen in `<daten>`.
   Projekt-/Aufgaben-Dateien liest Manni (gekapselt, ≤ 30.000 Zeichen je Aufruf); seit 28.09. (C7, Kevin) auch CRM und CRM-Ablage —
   nur für Personen im Haushalt, gekapselt, mit den Leitplanken Art. 18 · private Notizen je Person · IBAN maskiert (Abschnitt „Manni fürs ganze CRM“).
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
  (Mac-Zulieferer); jede Person bekommt `cacheFuerPerson` (lib/kalender/manni-sicht.ts, Regel wie `fuerZoe`: privat und
  Gesundheit der anderen → „Belegt“). Leser für Modelle nehmen `termineFuerZoe` (auch Tagesstart). `terminFremd` erkennt
  Buchungstermine zusätzlich an der UID `makeos-buchung-…`. GET `/api/kalender`: Apple-Erinnerungen nur für den Inhaber,
  private Fristen nur mit Haushalt (`fuerPersonFiltern`).
- **Tore:** `/api/manni/stapel`, `/api/planung/vorschlag`, `/api/loop` = `imHaushaltDesInhabers` (403), `/api/manni/takt` =
  Dienstweg oder Haushalt. Personlose (System-)Vorschläge sieht/entscheidet nur der Haushalt (`vorschlagSichtbar`);
  ausgeführt wird als die benannte Person. `bauPruefen` auch in crm/followup, crm/signale, crm/verbindungen (Reparieren),
  crm/datenschutz, heads/[head], familie, zoe/stapel, brain/app.
  Nur von Hand (Dienstweg → 403): Buchungs-Verwaltung (Seiten, Freigabe, Mail-Link, Gast-Rechte), Übernahme
  (`ausfuehren`/`erneut`/`zuruecknehmen`), Spiegel-Löschen (`/api/kalender/spiegel` `loeschen`).
- **Kein Rückfall auf „kevin“** (Regel 5) mehr in kimmi (400 ohne Person), zoe/stapel, state/zeit, planung/vorschlag, loop,
  `freie_zeit`/`bauplan_notieren`, kalender/termin (ohne Kalender/`wer` → 400), tasks/create (Systemlauf ohne `owner` → 400);
  interne Hops (Tagesstart, Tageslauf, Eingang) tragen nur `personStreng`. Offen (dokumentierte Systemläufe): `personAus`
  in Lese-Routen. `resolveVitals`/`gatherBrain` haben seit 08.10. abends keinen Standard mehr (Person Pflicht); ihre Aufrufer im
  Systemlauf OHNE Person (Takt: Manni-Morgen/-Abend; OKR, Board, Fokus, Tageslauf) rechnen als Inhaber der Instanz (`laufPerson`, Rolle
  aus den Konten — nie ein fester Name), Gesundheitswerte dabei nur mit dessen Einwilligung (b); der Empfang nimmt die Person aus dem
  Tor. Offen: Morgen-/Abendlauf je Person statt als Inhaber.
- **Nie still kürzen:** tasks/create (Titel 300, Einheit 40, Beschreibung 4000), crm/followup (Text 300, Notiz 1000 auch
  zusammen mit der alten Notiz), familie (200 Ops) → 413.
- **Manni-Gespräch:** „fremd gelesen“ gilt fürs ganze Gespräch (`verlaufFremd` über `ran` im Verlauf); `notiz_ergaenzen` wie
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
  Kennzahl `kp_kopf`, `ohneGesundheit` in `kapaKennzahlenFuerIndex`), nie an Manni/Protokolle. Andere sehen nicht einmal `erholungAm`.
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
  Umschlüsseln/Ein-Aus-Skript stellen sie mit um. Bildschirmfotos nie an Manni.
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
  (b) an die KI, (c) Partner inkl. dessen Manni; Nachweis nur anhängend; nur die Person selbst (403 sonst). Gesundheitswerte gehen nur
  über `gatherBrain` (`gesundheitFrei`), `eigenerGesundheitsKontext`, `lib/datenschutz/gesundheit-ki.ts` (`indexFuerKi`, `profileFuerKi`)
  in Prompts — neue Leser NUR darüber. Neue Schreibwege für Gesundheitsdaten: `gesundheitSchreibSperre(person)` zuerst.
  Der Kompass-Regler „Körperdaten an Agenten“ ist weg (ersetzt durch (b)); `/api/state/kompass` nur im Haushalt des Inhabers.
- **KI-Schalter** (`lib/datenschutz/ki-einstellungen.ts`): Instanz (Inhaber) UND Person (nur einschränken): Hintergrund-KI, Web-Suche,
  Bereiche. Vorgabe neue Instanz „sparsam“ (Hintergrund-KI/Web-Suche aus), Altbestand (Kevin: `ki-verbrauch` vorhanden oder Konten vor
  06.10.) „kompatibel“ — einmal festgeschrieben; `MAKE_OS_KI_VORGABE` erzwingt. Manni-Werkzeuge: Gruppe → Kategorie in
  `lib/datenschutz/ki-werkzeuge.ts` (neue Werkzeug-Gruppe dort eintragen); `fuehreAus` sperrt, kimmi bietet gesperrte nicht an.
  Hintergrund = Takt: Arbeiter (`imHintergrund`, AsyncLocalStorage) + Kopf `x-make-lauf` (nur Dienstweg); `KI_LAEUFE` (lib/manni/takt.ts)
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

## Brücke „Belegt“ (27.11., Private App Etappe 4, Branch `privat-bruecke`; Plan PRIVAT_APP_PLAN.md › Brücke „Belegt“, Wächter `tests/bruecke-belegt.test.ts`)
- **Private Instanz:** `GET /api/bruecke/belegt?von&bis&person` (nur `privat`/`voll`, Register `arten`) — Antwort NUR `{ person, von, bis, belegt: [{ von, bis, ganztags? }], stand }`, Berliner Wandzeit, `bis` exklusiv, ≤ 62 Tage, zusammengefasst
  (`fensterAusVerfuegbarkeit` aus `verfuegbarkeitFuer`: beschäftigt, Abwesenheiten; abgesagte/freie nie). **Nie Titel, Ort, Art, Kalender, UID** — neue Felder gehören nicht in diese Antwort. Unbekannte Person 404, gedrosselt, Lese-Protokoll `bruecke` (nur Zähler).
- **Eigener Schlüssel** `MAKE_OS_BRUECKE_KEY` (≥ 24, im strengen Riegel ≥ 32; Kopf `x-make-bruecke`, lib/zugang/bruecke.ts): die Middleware öffnet damit NUR GET dieser Route (alles andere/falscher Schlüssel 401), setzt die Marke `x-make-bruecke-ok` (Client-Marken werden überall gelöscht), `istBruecke` ist das Tor; ohne Schlüssel gibt es die Route nicht (404). Der Dienstschlüssel öffnet sie nie.
- **Business-Instanz:** Leser `lib/bruecke/leser.ts` (nur wenn `MAKE_OS_BRUECKE_ADRESSE` + Schlüssel gesetzt; https oder intern; 3 s, Cache 5 Min.; `belegtSaeubern` nimmt NUR von/bis/ganztags) → `verfuegbarkeitFuer` legt sie als „Belegt“ dazu (Kapazität, Buchung, Planen, freie Zeit lesen darüber). Ohne Konfiguration kein Aufruf, bit-gleich.
- **Ausfall = nie still frei:** `Verfuegbarkeit.brueckeAusgefallen` → `istFrei` falsch, `belegungenAus` belegt alle Tage, Buchungsseite zeigt/reserviert nichts (503), HOI `brueckeBefunde` gelb. 404 MIT Antwort-Marke = Person dort unbekannt (kein Ausfall), 404 ohne Marke = Route fehlt (Ausfall).
- Speichername gleich in beiden Instanzen (Konten beim Umzug übernommen). Offen: Business-freie Zeiten der Familie fließen nicht über die Brücke.

## Design & Produkt
- **Graphit ist die Vorgabe (Kevin 24.12.: „sobald es in die Software geht, möchte ich das Graphit — das moderne Apple-Werkzeug“):** `CI_VORGABE = 'graphit'`
  (lib/make-one/ci.ts); die Welt (Erde, Himmel) NUR in Vision Control (`visionBusiness` aus Aurora). Werkzeug-Stil `SATZ.werkzeug` → `WERKZEUG_STIL`/`WERKZEUG_AKTIV`/
  `WERKZEUG_WAHL` (design.ts): freie Symbole, aktive Zeile/Wahl als ruhige helle Fläche statt Ring mit Schein, Tönung nur als Hauch, Business Blau (`spaceFarbe`).
  Neue Bausteine mit aktivem Zustand prüfen `WERKZEUG_STIL` (andere CIs bleiben bit-gleich). Zurück: `MAKE_OS_CI=aurora|klar` — alles in `RUECKWEG.md`.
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
  `/routines` → `/os/planung/routinen`, `/groceries` + `/dog` → `/os/familie`). `/os/okr` leitet in Ziele & Planung (der OKR-Agent bleibt über Manni, `/api/okr`).
  **Kein Import aus `schlank.tsx` mehr** außer `components/os/ui` selbst (reicht Ring/Balken/Punkt/Haken/Spalten/useHochzaehlen durch). Wächter
  `tests/aufraeumen.test.ts` (Routen, Weiterleitungen, Stapel-Link, OKR) und `tests/design-standard.test.ts` › Aufräumen.

- **Design-Standard · Privat/Manni/System (03.10.):** Gesundheit (mit Sport, Journal, Routinen), Familie & Partnerschaft, Kompass, Brain, Privat-Übersicht, Home, Wachstum,
  Manni (Empfang, Stapel, Agenten, Loops, HOI), Konto, System, Verbindungen, Datenbasis, Stammdaten hängen an `components/os/ui` (Wächter `tests/design-privat.test.ts`).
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

## Bauplan — so arbeiten Kevin, Malin und Claude (seit 25.09.2026)
- `/os/bauplan` ist ein Board: **Ideen → Bereit → In Arbeit → Zum Testen → Fertig**,
  dazu „Planung“ (Etappen mit Zieldatum). Karten kommen aus „Problem oder Idee
  melden“ in der Leiste unten links zwischen Brain und System (Handy: „Melden“;
  löst `make-idee` aus → Fenster `IdeeErfassen`, Art Fehler · Idee · Wunsch, nimmt
  die Seite mit), aus dem Board („+ Karte“, mit Bildschirmfoto)
  und von Manni (`bauplan_notieren`). Logik: `lib/bauplan/board.ts` (getestet),
  API `app/api/bauplan` (+ `/bild`), Oberfläche `components/os/bauplan/`.
- **Bau-Sessions:** Den Stand vom Server holen (`GET /api/bauplan` → `warteschlange`
  = „Bereit“ von oben, ohne Karten, die auf Kevin warten) und von oben abarbeiten.
  Beim Start `verschieben` nach `arbeit`; fertig gebaut → `abgeben { id, ergebnis,
  testen }` („So testet ihr“ konkret, in Klicks). **Nie selbst nach „Fertig“** —
  das macht nur die Abnahme durch Kevin oder Malin; „Passt noch nicht“ kommt mit
  Kommentar zurück nach „Bereit“ (oben).
- Bilder liegen unter `.data/bauplan-bilder` (auf dem Server in `daten`, mit gesichert).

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
- Grundregel (Kevin): jeder Eintrag trägt seinen Space, der Space filtert, Home/Heute/Manni sehen beides. Regeln in
  `lib/make-one/space-regeln.ts` (`spaceVonAufgabe`: Ort gibt vor, `task.space` weicht ab; `fokusSchluessel`/`fokusFuerSpace`:
  Fokus gemeinsam oder `privat:jahr`/`business:jahr`). Menü/Kopf: `lib/make-one/spaces.ts` (SPACES · `leisteFuer` · ZOE_EINTRAG,
  `passtZu` Pfad+Parameter), `hooks/useSpace.ts` (Adresse `?space=` gewinnt, sonst Merker). Tests `tests/spaces.test.ts`.
- **Aufräumen Etappe 1 (08.10., Branch `aufraeumen-1`, nur lokal; Kevin: „ich weiß gar nicht mehr wo alles ist“):**
  - **EINE Startseite „Heute“** = `/os` (`components/os/HeuteView.tsx`, gestaltbare Fläche): immer EIN Bereich — Privat oder Business, wie im Kopf gewählt
    (`useSpace().wahl`, `?space=` gewinnt; Heute hat keinen eigenen Schalter). Gruß + Datum einmal; Standard je Sicht `HEUTE_STANDARD` (im Code lesen, nie hier
    nachzählen): Einrichtung (solange offen) · Briefing + Fokus · Top 3 + Freigaben von Manni · Steht an · Termine · Index · Zeit (Privat gegen Business) · Jahresziele ·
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
    `make-space` + `make-space-zuletzt`, `gemerkteWahlAus`). Handy unten `HANDY_LEISTE` = Heute · Inbox · Menü · Manni · Netzwerken (≤ 5, Spalten kürzen mit „…“); „Menü“ = Blatt
    mit Schalter, allen Punkten der Wahl, Einstellungen, Melden. Serverseitige Filter unverändert (nur Darstellung/Adresse). Die frühere Leiste „Alles“
    (`ALLES_EINTRAEGE`/`ALLES_GRUPPEN`) gibt es nicht mehr.
  - **Kopf** (`components/os/Kopf.tsx`): Schalter Privat · Business (`wechselZiel`: Gegenstück in der neuen Wahl, schon da → stehen bleiben, sonst deren Heute; die Fokus-Seite
    bleibt stehen und folgt dem Schalter, `KOPF_SEITEN`; am Handy kompakt) · Suche (⌘K) · Glocke · Fokus-Knopf (öffnet `/os/fokus`; läuft ein Fokus: Uhr, Klick beendet).
    Kein Score, kein Index-Schalter, keine Heute/Inbox/Kalender-Knöpfe.
  - **Leiste** (`components/os/Leiste.tsx`): nur die Punkte des aktiven Space, `leisteFuer(space)` in `lib/make-one/spaces.ts` (≤ 12): Heute · Inbox · Kalender · Aufgaben ·
    Planung (nur Planung: Tag · Woche · Monat · Quartal · Jahr & Ziele · Routinen · Kapazität) · Finanzen · Privat: Gesundheit · Familie (Kontakte `/os/menschen` seit 22.10. als Punkt im Werkzeug Familie,
    kein eigener Leistenpunkt) | Business: Markttraktion · Produkte & Mandate · Unternehmen · Manni. **Business hat keinen Kontakte-Punkt mehr** (Entscheidung 10.10.): die Kartei liegt in
    Markttraktion › Kontakte & Firmen. Unten Einstellungen (`/os/system`), „Problem oder Idee melden“, Konto. Handy unten: siehe Mechanik (fünf Einträge). `SpaceEintrag.passt`
    legt den Space fest, `auch` hebt nur hervor (gemeinsame Seiten), Muster `=/os` = genau die Startseite; `zeitId` hält den Zeitmessungs-Schlüssel bei Umbenennung
    (Planung = `ziele-planung`, Produkte & Mandate = `mandate`).
  - **Unterbereiche:** Manni-Reiter (`components/os/ZoeReiter.tsx`, `ZOE_BEREICH`: Freigaben · Agenten · Loops · Brain · Empfang) auf allen Manni-Seiten inkl.
    Research/Content/Meeting/Board/Prospecting (erreichbar über Manni › Agenten). Fokus · Kompass · Wachstum sind seit 10.10. die Fokus-Seite oben rechts (Abschnitt „Fokus-Steuerung“),
    nicht mehr Reiter der `PlanerLeiste`. „Produkte & Mandate“ (`/os/mandate`: Mandate · Produkte · Fulfillment) und „Unternehmen“ (`/os/unternehmen`) sind seit 10.10. zwei
    getrennte Punkte (Abschnitte „Produkte & Mandate · Leistungstreppe …“, „Fulfillment“, „Gesellschafts-Register“); die frühere Seite „Mandate & Unternehmen“ gibt es nicht mehr.
  - **Einstellungen** (`/os/system`, Titel „Einstellungen“; bis 08.10. „System“ — Texte verweisen nur noch auf „Einstellungen › …“): Gruppen nur in `lib/make-one/einstellungen.ts`
    (`EINSTELLUNGEN_GRUPPEN`: Konto & Sicherheit · Bedienung (seit 10.10., je Gerät) · Verbindungen · Daten & Datenschutz · Betrieb) — jede Seite genau einmal, keine Manni-Dinge.
  - **Schnellsuche:** alle Seiten in `lib/make-one/seiten.ts` (`SEITEN_SUCHE`) — jede neue Seite dort eintragen. Namen: „Finanzen“ (nicht
    „Zahlen“), „Brain“ (Adresse `/os/wissen`).
  - Wächter `tests/aufraeumen-etappe1.test.ts` (≤ 12 je Space, jede Seite unter app/os erreichbar und in der Suche, Einstellungen ohne Doppel,
    alte Adressen leiten weiter, keine verdeckte Seite, Kopf schlank), `tests/spaces.test.ts`.
- Kontakte privat: `/os/menschen` (Familie › Kontakte). Schnellsuche: Manni-Agenten-Seiten (Research … Prospecting) ohne Space — in beiden vorgeschlagen. Postfächer → Bereich je Postfach im Register `postfaecher--<person>` (Inbox 2, serverseitig gefiltert),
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
  - Ein Termin des anderen Bereichs erscheint höchstens als „Belegt“ (`alsBelegt`, `/api/kalender?…&belegt=1`); ein Manni-Thread des anderen Bereichs wird nie
    fortgesetzt (`zoeFadenFuer(…, { sicht })`); Manni in einer Sicht bekommt Familie/Körper/Haushalt bzw. Markttraktion gar nicht (`lageFuerSicht`) und nur die
    Aufgaben/Jahresziele/Fokus des Bereichs (`promptBrain(…, { sicht })`).

## Datenschicht (lib/store/local-db.ts, Stufe 1 seit 27.09.)
- `loadJson` gibt nur bei „Datei fehlt“ null; Lesefehler werfen `BestandNichtLesbar`, ein beschädigter Bestand blockiert Schreibungen (`BestandBeschaedigt`). Nie `catch → null` um loadJson legen, wenn danach geschrieben wird.
- `updateJson`/`saveJson` schreiben nicht, wenn der Stand unverändert ist — Zeitstempel als „Beweis für einen Lauf“ gehören in den Inhalt, nicht in die Dateizeit.
- Neue Bestände, die ständig geschrieben werden, aber in keinen Index eingehen, in `RAUSCHEN` (lib/store/memo.ts) eintragen — sonst leeren sie den Zwischenspeicher.
- **Nie abschneiden, ablehnen (28.09.):** Säuberungen kürzen keine Listen (kein `.slice(0, n)` über Bestand, auch nicht beim Lesen) — wer über eine Grenze wachsen will, bekommt 4xx mit Text (413). Grenzen des Finanzplans: `GRENZEN` in `lib/finanzen/finanzplan-bestand.ts`, auch für Manni und Beleg-Übernahme.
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
- **Rechnungen ab „gestellt“ (28.09., K3):** nie löschen, Betrag/Nummer/Datum/Netto/USt-Satz nie ändern (Nachtragen leer → Wert erlaubt), kein Zurück im Status — stattdessen `PATCH /api/state/finanzplan { aktion: 'storno', rechnungId, grund, stand? }` (Status `storniert` + `storniertAm`/`stornoGrund`; Gegenbuchung `bu-st-<id>` zum Eingang `bu-re-<id>`, in derselben Sperre). Regel an EINER Stelle: `rechnungSchutz` in `lib/finanzen/finanzplan-bestand.ts` (Route PATCH/PUT und Manni). Wer Rechnungen zählt: `storniert` ist weder offen noch Umsatz — nie „alles außer bezahlt“ als offen nehmen. Dateiablage: Einträge mit `rechnungId`/`mandatId` (`istBeleg`) nicht löschbar (409), nur vom Bezug lösen.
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
- **Manni schreibt über die Routen:** Werkzeuge mit Wirkung auf Fach-Bestände gehen über `lib/manni/innen.ts` auf die offizielle Route (Rechte, Stand/409, Protokoll,
  Folgebuchungen) — nie `updateJson` auf `finanzplan`/`liquiplan`/`meilensteine`/`kontakte` … aus `lib/manni`/`lib/agenten`/`lib/heads`.
- **KI-Etikett je Quelle:** jedes Ergebnis, das in einen nächsten Modellaufruf geht (auch `run_agent`/`fach_agent`), trägt seine Kategorien (`lib/manni/agent-kategorien.ts`).
- Jeder Modellaufruf geht durch `lib/anthropic.ts askText`: dort sitzt der Guthaben-Schalter (`guthabenLeer()`, 30 min Pause nach „credit balance too low“). Nie eigene Aufrufe an die API daneben bauen.
- `runAgent` (lib/manni/agenten.ts): `post`/`get` werfen bei Fehlerstatus, `ok:false` oder `error` — ein Lauf ist nur `ok`, wenn die Route es ist. Neue Fälle: Ergebnis prüfen, nicht Text.
- Ohne KI liefern Läufe Regelwerk (`lib/manni/regelwerk.ts` für Morgen/Abend, `ohneKi` bei Heads/Finance) — kein Fehlschlag, der den Takt in die Pause zwingt.
- Der Agenten-Schalter unter /os/agenten gilt für Manni, Takt UND direkten Aufruf (`resolveAgent` + `disabledResponse`, 409).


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
  (`wartenNachFehler`, lib/manni/takt.ts) — nie wieder Minuten-Schleifen.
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
- **Tiefe Akzente (seit 25.09.2026, Kevin: „nicht diese Neonfarben, aber nicht platt — die
  Akzente sind wichtig“):** Vorbild ist das Kürzel in der Kontakt-Akte. Große Farbträger
  (Ringe, Balken, Kürzel, Hauptknöpfe) nehmen das Rezept `TIEF` aus design.ts: kräftige
  Farbe mit Tiefe (Verlauf in den tieferen Ton `TIEF.tiefer`/`TIEF.verlauf`), getönte
  Fläche (`TIEF.flaeche`), halbtransparente Kontur (`TIEF.rand`), weicher Schein
  (`TIEF.schein`/`svgSchein`) — nie Vollfarbe mit Leuchtkranz. Zahlen in Ringen bleiben
  WEISS. Hauptknopf = `TIEF.knopf(farbe)`. Leuchtkränze höchstens mit Alpha 33/40.
- **`Knopf` sperrt sich selbst (28.09., K4):** liefert `onClick` ein Promise, ist der Knopf bis zu dessen Ende gesperrt (`aria-busy`, `lib/make-one/klick-sperre.ts`). Speichern/Anlegen als `async` übergeben (`onClick={async () => { await … }}`), nicht `() => void …` — sonst greift die Sperre nicht.
- **Oberfläche (seit 23./24.09.2026; maßgeblich sind „Design & Produkt“, „Spaces Privat/Business“ und „Fokus-Steuerung“):**
  eine Ebene, nie eine Null, Farbe bedeutet Zustand; kein Bauteil unter `components/os` nutzt `THEME`. ESLint muss grün bleiben
  (`npx next lint`), sonst bricht der Produktions-Build. Breite Seiten teilen sich mit `Spalten`/`Spalte`/`Raster` auf (ab 1180 px
  nebeneinander); keine Seite bleibt eine schmale Spalte in der Mitte.
- **Navigation:** seit 08.10. gilt Abschnitt „Spaces Privat/Business“ › Aufräumen Etappe 1 (Leiste je Space, schlanker Kopf, Heute
  unter `/os`). `/os/fokus`
  ist seit 10.10. die Steuerungsseite hinter dem Fokus-Knopf im Kopf (Abschnitt „Fokus-Steuerung“).
- **Überall sauber zurück (25.09.2026):** `components/os/Verlauf.tsx` (im Wurzel-Layout):
  jeder Verlaufseintrag trägt seine Tiefe, die Scrollposition in `<main>` wird je
  Eintrag gemerkt und bei Zurück/Vor wiederhergestellt. **Regel:** Ort wechseln
  (Bereich, Reiter, etwas öffnen) = `router.push`; nur Gleichrangiges tauschen =
  `replace`. Zurück-Knöpfe: `useZurueck()`/`ZurueckKnopf` (echter Schritt, sonst die
  übergeordnete Seite). Offene Details im Link: `useLinkAuswahl('k'|'offen')`
  (Deals, Mandate, Kampagnen, Leads, Events, Aufgaben, Inbox, Kartei). Nach oben nur
  über `nachOben()`. Brain-Notizen über `?n=` mit Verlauf. Aufgaben zeigen ihre
  Beschreibung, `/os/…`-Pfade darin werden Links (`TextMitLinks`).
- **Selbstaufrufe nie über die Anfrage-Adresse (24.09.2026).** Routen, die
  andere Routen mit `x-make-key` aufrufen, nehmen `innenAdresse(req)` aus
  `lib/innen.ts` — nie `new URL(req.url).origin` (Vorbau Tailscale/Caddy,
  Schlüssel an fremden Host). Einladungslinks: `MAKE_OS_ADRESSE`.
- **`PLAN.md` ist der führende Plan (seit 18.09.2026).** Bestand bleibt und
  wird auf Hetzner hochgefahren; Reihenfolge Hochfahren → Aufgaben → CRM →
  Anbindungen → Prozesse. Ein Bereich wird fertig und benutzt, dann der
  nächste. Keine Spielerei — Kevins Ansage. `UMSETZUNGSPLAN.md` ist erledigt.
- `BEWEGUNG.md` — die Bewegungssprache: 30 Punkte aus der Recherche vom 07.09.,
  jeweils mit Begründung.
- `ONBOARDING_MALIN.md` — Einstieg für Malin (mitbenutzen + mitbauen).
- `UMSETZUNGSPLAN.md` — Konzept; der lebende Bauplan liegt in der App
  unter `/os/bauplan`.
