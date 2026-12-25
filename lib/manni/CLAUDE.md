# Bereichsregeln `lib/manni`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Chat je Bereich — der Chat unten nimmt den passenden Head an (10.10., Branch `chat-je-bereich`, nur lokal; UPDATES.md)
Kevin: „im Sales der Head of Sales, im Marketing der Head of Marketing usw. — und dann können wir immer zu Manni umschalten.“
- **EINE Zuordnung Seite → Head** rein in `lib/agenten/kontext-head.ts` (`SEITEN_REGELN`, `kontextHeadFuer`, `markttraktionHead`, `ansprechpartnerFuer`,
  `seitenBezug`, `bezugSatzFuerHead`). Neue Seite mit Head = EINE Zeile dort (Kennung aus dem Katalog; Wächter prüft Head und Bereich). Ohne Head → Manni;
  ein Head nur in der Sicht seines Bereichs; Gesundheit einer anderen Person (`?fuer=`) → Manni. Die Zuordnung im Browser ist nur Vorschlag.
- **Server entscheidet:** `GET /api/agenten/chat?space=` (nur sichtbare Heads der Sicht über `lib/agenten/sicht.ts`, Sperren `chatSperren`, `fehlt` nur
  die eigene Gesundheits-Einwilligung), `POST { wahl: 'seite' | 'zoe' }` → `agenten-faeden--<person>` › `chat` (kein neuer Bestand). Senden an einen Head
  NUR über `/api/agenten/faden` `senden` mit `space` (anderer Bereich → 403) und `bezug` (nur Art + Kennung, `crmBezugAus`) — nie ein zweiter Chat-Weg.
- **Oberfläche:** `ManniPanel` (Ansprechpartner im Kopf, „↔ Manni“/„↔ <Head>“, je Ansprechpartner eigener Verlauf, Wechsel nie während einer Antwort, Wahl
  unter ☰), Kontext `components/os/chat/useChatKontext.ts`; `ManniFragenKnopf headId=…` = „Mit <Head> sprechen“ (Markttraktion, Firmenakte). Tests
  `tests/chat-je-bereich.test.ts`.

## Umbenennung ZOE → Manni, auch intern (14.12., Kevin: „Namen auf der Platte bleiben“)
- Code, Ordner, Adressen und sichtbare Texte heißen Manni (`lib/manni`, `lib/manni-whatsapp`, `app/manni`, `/api/manni/*`, `/api/aufgaben/manni`,
  `/api/state/manni-verlauf`). **Auf der Platte bleibt alles, wie es ist:** Bestände `zoe-*`, gespeicherte Werte (`'zoe'` als Stapel-Art, Wahl, Meldungs-Art,
  Feld `Task.zoe`), Merker im Browser, Verzeichnis-Kennungen `vv-zoe…`, Fassungs-Kennungen. Nie umbenennen — sonst sind Daten weg.
- **Alte Adressen bleiben gültig:** `next.config.mjs` schreibt `/api/zoe/*`, `/api/aufgaben/zoe`, `/api/state/zoe-verlauf` intern um (POST bleibt POST),
  `/zoe` leitet auf `/manni`, die Middleware lässt den bei Meta eingetragenen Webhook `/api/zoe/whatsapp/webhook` offen. WhatsApp-Codes „Manni CODE“ und
  „ZOE CODE“ werden beide erkannt (`codeAus`).
- **Rechtliche Wortlaute früherer Fassungen bleiben wörtlich mit „ZOE“** (Gesundheit `TEXTE_2026_10_05`, WhatsApp-Einwilligung `zoe-whatsapp-2026-10-08`,
  `TELEGRAM_VOLL_HINWEIS`) — sie sind Nachweis dessen, was eingewilligt wurde. Neue Fassung = neuer Text + alte in die FRUEHER-Liste. Verzeichnis-Einträge,
  die wörtlich den alten Standard tragen, hebt `namenswechselHeben` (lib/crm/datenschutz.ts) auf den Manni-Text; von Hand geänderte bleiben.
  Wächter `tests/manni-umbenennung.test.ts`.
- **Manni ist „er“** (Pronomen in Texten). Den Verlauf der Neuigkeiten (`lib/neuigkeiten/eintraege.ts`) nie umschreiben.

## Kanäle Telegram/WhatsApp ohne Dienstschlüssel (18.12., Bank-Audit; UPDATES.md 18.12.)
- Telegram (`app/api/telegram/eingang`) und die Manni-Nummer (`lib/manni-whatsapp/eingang.ts`) rufen Manni NUR mit `kanalKoepfe(person, art)`
  (lib/zugang/kanal.ts): `MAKE_OS_KANAL_KEY` öffnet nur `POST /api/kimmi`, nur von innen, Person + Art Pflicht, Marke `x-make-kanal-ok` (nie
  Dienstweg). Neuer Kanal-Aufruf an eine andere Route → Eintrag in `KANAL_WEGE` + Test in `tests/manni-kanal-schluessel.test.ts`, nie `x-make-key`.
- Ein Ja über einen Kanal geht durch `freigabeWegPruefen(v, { …, kanal })` (zählt wie Dienstweg: Geld/Außen/Löschen nie) und steht über
  `vorabFesthalten(…, { kanal })` VOR der Wirkung im Protokoll. Ohne Schlüssel Übergang mit `MAKE_OS_KEY` (HOI gelb `kanal-schluessel`).

## Mail-Antwort und Termine per Satz — nur als Karte (18.12.; Wächter `tests/manni-mail-entwurf.test.ts`, `tests/manni-termine.test.ts`)
- **Mail:** `mail_antwort_vorbereiten` (lib/manni/mail-entwurf.ts, Vertrag `vorschlag` + `fremd: 'postfach'`, kapselt selbst) sucht das Gespräch in den
  EIGENEN Postfächern (`stromFuer` mit der Sicht), lässt den Entwurf vom Entwurfs-Weg der Inbox schreiben (`inboxEntwurf` — nie ein zweiter Entwurfs-Prompt)
  und legt eine Karte der Stapel-Art `mail` (`rechte: 'aussen'`, `fremdGelesen`). Gesendet wird NUR auf den Klick aus der eigenen Sitzung über `inboxSenden`
  (`einmalig` je Karte); „Ändern & freigeben“ liest nur `text`, alles mit `_` bleibt. Neue Nachricht/anderer Empfänger seit dem Vorbereiten → 409. Titel ohne
  Namen/Betreff. Nur Antworten in bestehenden eigenen Mail-Gesprächen (kein Team-Postfach, kein WhatsApp; die neue Mail ist ein eigenes Werkzeug, nächster Punkt).
- **Neue Mail an einen Kontakt (19.12.; Wächter `tests/manni-mail-neu.test.ts`):** `mail_neu_vorbereiten` (lib/manni/mail-neu.ts, Vertrag `vorschlag`, Gruppe `kontakte` → nur
  Business, in `CRM_WERKZEUGE`) — Follow-up, Nachfassen, Mahn-Mail. Empfänger NUR als Kontakt-Kennung (`istKontaktKennung`; nie eine Adresse vom Modell — die Adresse
  liest der Server aus der Akte), Absender ein EIGENES Mail-Postfach mit Business-Bereich (`absenderWaehlen`; mehrere → Rückfrage). Karte der Art `mail` mit Bezug
  `neu:<Kontakt>` (`MAIL_ARTEN` verteilt nach Werkzeugname), `rechte: 'aussen'`; änderbar nur `betreff` und `text`. Geprüft beim Vorbereiten UND beim Klick
  (`empfaengerPruefen`): Art. 18 nie, Werbesperre/rote Mail-Ampel nie, Adresse der Karte gehört noch zur Akte, Postfach noch eigen und Business — sonst 409. Gesendet NUR
  über `inboxSenden` (neue Mail), `einmalig` je Karte; danach Aktivität `mail` am Kontakt über `/api/crm/aktivitaet` (`vorschlagId`, nur der Betreff). **Mahn-Mail:** mit
  `rechnung` kommen Empfänger (Kontakt der Rechnung), Betreff und Text (`mahnMail` der vermerkten Stufe) NUR vom Server (`mahnDaten`, gelesen wie ein Klick der Person);
  nach dem Ja auf `rechnung_mahnen` legt die Art „manni“ die Karte von selbst dazu (`mahnMailVorbereiten`). Eine Zahlungserinnerung ist keine Werbung: die Werbesperre
  hält sie nicht auf, Art. 18 schon; inzwischen bezahlt/andere Stufe → 409. Werkzeug-Wahl: eigener Bereich `mail-neu` (nur Modus Business). Kein zweiter Sendeweg bauen.
- **Termine:** `termine_lesen` (lesen, `fremd: 'kalender'`) und `termin_vorbereiten` (`vorschlag`; anlegen · verschieben · absagen) in lib/manni/termin-werkzeug.ts —
  Karten der vorhandenen Art `kalender` (Verteilung in `KALENDER_STAPEL_ART` nach Werkzeugname). Die Karte trägt die Rechteklasse der WIRKUNG (`terminRechte`:
  Gäste `aussen`, Absagen `loeschen`, sonst `intern`). Auf das Ja läuft `/api/kalender/termin` — aus der Sitzung wie ein Klick (ohne Dienstschlüssel, mit
  `einladungBestaetigt` nur bei Gästen), sonst `innen()` (nur `intern`). Anlegen ohne Kalendername (`bereich` → die Route wählt den eigenen Kalender); ändern
  nur eigene Einzeltermine (`terminIstEigen`, `terminNichtAenderbar`) mit dem Stand vom Vorbereiten. Teilnehmer nur als Kontakt-Kennung bzw. Person des Haushalts.
- Neue Karte mit Außenwirkung aus einem `vorschlag`-Werkzeug: `rechte` an der Karte setzen (sonst greift `freigabeWegPruefen` nicht) UND in der Art selbst
  `opt.sitzung` prüfen.

## Dateien im Chat und Push aufs Handy (18.12.; Wächter `tests/manni-chat-dateien.test.ts`, `tests/manni-push.test.ts`)
- **Dateien/Fotos im Manni-Chat = Dateien der Aufgaben-Ablage** — kein neuer Bestand, kein zweiter Upload-Weg: das Dock (`components/os/manni/DockAnhang.tsx`)
  lädt über `POST /api/aufgaben/dateien` an den Eingangs-Ort „Sonstige“ des Bereichs (`manniEingang`, lib/manni/chat-eingang.ts). `/api/kimmi` nimmt
  `anhaenge: [{ art: 'datei', id }]` (≤ `MAX_CHAT_ANHAENGE`, nur mit Thread) und prüft jede Kennung VOR dem Zug (`chatAnhaengePruefen`: Sicht der Person UND
  Bereich des Gesprächs, sonst 404). An der Nachricht stehen Art · Kennung · Name aus dem Eintrag des Servers; im Prompt NUR Kennung und Typ-Gruppe
  (`anhangZeile` in `fuerPrompt`, `anhangHinweis` im flüchtigen Teil) — nie Name oder Inhalt. Gelesen wird über `datei_lesen` (mit Anhang immer im Angebot,
  `WahlEingabe.anhang`); zuordnen (Kontakt, Beleg, Aufgabe) nur als Karte. Bilder: keine Texterkennung, das sagt der Hinweis.
- **Push** (`lib/push/*`, Route `/api/push`, Worker `app/push-sw.js/route.ts`): Versand NUR `pushAnPerson` aus `pushHaken` der Meldestelle
  (lib/meldungen/speicher.ts) bzw. der eigene Test-Push; Text und Ziel FEST je Art (`pushFuerMeldung`, nie Titel/Link einer Meldung, nie Privat-Arten);
  Abo je Person und Gerät in `push-abos--<person>`, Adresse nur bekannter Push-Dienste (`endpunktErlaubt`); Schlüssel nur `MAKE_OS_PUSH_PUBLIC`/`_PRIVATE`
  (ohne: Push aus). Neue Push-Art = Zeile in `PUSH_ARTEN` + fester Satz, der `pushInhalteFinden` besteht. Der Worker bekommt nie einen `fetch`-Handler.
  Vision Control am Handy: `/os/manni?chat=1` (`WEG.manniChat`) zieht das Dock ≤ 720 px auf Vollbild (app/globals.css).

## Freigabe-Stapel getrennt nach Haushalt und Bereich (18.12., Bank-Audit „Firma und Privat getrennt — auch in der Datenhaltung“)
- **Ablage** NUR über `lib/manni/stapel-ablage.ts`: neue Vorschläge liegen in `zoe-stapel--<haushalt>--business|privat|unklar` (`stapelName`, Fach =
  `fachVon(v)` = Bereich, ohne Bereich das **Klärfach** `unklar`, Register INSTANZ/„gemischt“). Der Altbestand `zoe-stapel` wird NUR noch gelesen (Übergang,
  steht weiter in `GEMISCHT`) und nur durch ausdrückliche Handlungen geändert (entscheiden, Bereich wählen → wandert ins Fach); keine automatische Migration.
- **Lesen:** an eine Person NUR `liesFuer(person, nur, { space, privat })` bzw. `vorschlaegeFuer` — öffnet nur die Fächer ihres Haushalts und ihrer Sicht
  (`faecherFuerSicht`: Privat nie das Business-Fach, „nur Business“ nie das Privat-Fach) + Altbestand. `lies()`/`hole()` = Systemsicht über alle.
  Vereint wird über `stapelVereinen` (je Kennung einer; der mit jüngerem `verschobenAm` gewinnt).
- **Schreiben:** `lege` (Dublettenprüfung über alle Fächer des Haushalts + Altbestand, Grenze 200 JE Fach), Änderungen über `mitEintrag` (Sperre des Bestands,
  in dem der Eintrag liegt). `bereichSetzen` verschiebt: äußere Sperre Quelle, innen `updateJson` Ziel (erst Ziel schreiben, dann aus der Quelle nehmen).
- Wer den Stapel aufzählt (Art. 15/17, Konto-Export/-Löschen, Löschfrist, HOI, ETags, Update-Probe): `STAPEL_MUSTER`/`stapelFaecherAlle()`. Tests lesen roh nur
  über `tests/stapel-hilfe.ts`. Wächter `tests/manni-ablagen-trennung.test.ts`.
- **Gedächtnis, Protokoll, Warteschlange, Empfang ebenso** (`lib/manni/ablagen.ts`: `GEDAECHTNIS`/`PROTOKOLL`/`AUFTRAEGE`/`EMPFANG`, `ablageName`,
  `fachAus`, `ablageFaecherFuerSicht`, `ablagenAlle`/`ablagenMitAlt`, `ablageMuster`): `zoe-gedaechtnis--<h>--business|privat|neutral` (Fakt.bereich; neutral =
  ohne Bereich), `zoe-protokoll--<h>--business|privat|unklar` (Bereich der Werkzeug-Gruppe), `zoe-auftraege--<h>--business|privat|unklar` (Bereich aus Eingabe
  `bereich`/`space` → Lauf-Spur → Werkzeug-Gruppe → unklar; Idempotenz-Schlüssel und harte Grenze über ALLE Bestände, nimm/melde ändern einen Auftrag dort, wo er
  liegt), `zoe-empfang--<h>--business|privat|beide` (Sicht). Altbestände ohne Suffix nur gelesen (Warteschlange: weiter abgearbeitet; Gedächtnis: vergessene
  Sätze werden beim nächsten Merken weiter gesäubert), keine Migration. Leser an eine Person nur mit Person/Sicht (`lies({ raum, bereich })`,
  `protokoll.lies(n, { person, space })`). Systemsicht: `auftraege.lies()` (Takt, Business-Index). Tests lesen roh nur über `ablageRoh`/`ablageLeeren`/`ablageAendern`
  (tests/stapel-hilfe.ts). Konto löschen: Protokoll bleibt als Nachweis, „wer“ → „[gelöscht]“.
- **Noch gemischt (offen):** `zoe-entscheidungen--<h>--<monat>` ist je Haushalt, aber nicht je Bereich (Hash-Kette — ein Bereichs-Segment wäre eine neue Kette);
  `zoe-verlauf` (seit Paket 4a nur noch Altbestand).

## Manni (27.09.)
- Der Assistent heißt **Manni** (immer groß in Texten). Code: `lib/manni`, `app/manni`, `/api/manni/*`, Bestände `zoe-*`. Alte `jarvis-*`-Dateien werden beim ersten Lesen übernommen (local-db); `/jarvis` und `/api/jarvis/*` leiten um — beides nicht entfernen, solange alte Arbeiter, Boten oder Lesezeichen leben.

### Bereich je Vorschlag und Merksatz (09.10. spät, Branch `zoe-bereich`, nur lokal; UPDATES.md)
Kevin: „Manni muss unterscheiden, wo wir schreiben oder wie wir schreiben, und das dann auch dem richtigen Stapel zuordnen.“
- **EINE Regel** `bereichFuerVorschlag` (lib/manni/bereich.ts, rein): (a) fachlicher Bezug (Aufgabe, Markttraktion = IMMER Business, Kalender, Head,
  Gruppe, ausdrückliche Angabe der Eingabe) → (b) bekannte Namen im Inhalt (Markttraktion über `crmBekannteNamen` in crm-sicht.ts ohne Art.-18-Personen,
  Gesellschafts-Register — nie Namen im Code) → (c) Bereich des Gesprächs → (d) unklar (kein Feld). Bestand lesen NUR in lib/manni/bereich-server.ts.
  Den Bereich setzt nur `lege()` bzw. „Bereich wählen“ (`bereichSetzen`, mit Stand) — nie ein Aufrufer, nie das Modell.
- **Sicht serverseitig:** `/api/manni/stapel?space=` und `vorschlaegeFuer(person, nur, space)` filtern über `passtZurSicht` (Privat nie Business und
  umgekehrt, unklare in beiden); Sammelfreigabe nur `genauImBereich`. Neuer Leser/Zähler von Vorschlägen an eine Person in einer Sicht → dieselbe Funktion.
- **Merksätze:** `Fakt.bereich` (ohne = neutral) — in Prompts NUR über `lies({ bereich })` (lib/manni/gedaechtnis.ts). Der Bereich kommt über
  `WerkzeugKontext.bereich` (von `fuehreAus`, bei der Freigabe der des Vorschlags). Neue Wege, die Merksätze an ein Modell geben, lesen darüber.
- **Ohne Bereich keine Freigabe:** `beanspruche()` lehnt ab (409 `bereich-fehlt`) — erst „Bereich wählen“, Ablehnen jederzeit. Der Bereich wirkt bei der
  Freigabe auf den Ort (`eingabeMitBereich` in `fuehreAus`: Aufgabe ohne eigenen Ort → Bereich). Oberflächen mit „Freigeben“ zeigen bei unklaren Vorschlägen
  stattdessen Privat · Business.
- **Agenten-Bereich je Sicht:** EINE Filterstelle `lib/agenten/sicht.ts` (`imBereichDerSicht`, `fadenImBereich`, `laufImBereich`, `planImBereich`,
  `naechstesImBereich`) für `/api/agenten*` mit `?space=` und den Empfang; ohne erkennbaren Bereich → beide. Neue Agenten-Lesewege an eine Person: dieselben
  Funktionen + Fall in tests/agenten-bereich-sicht.test.ts. Keine neuen gemischten Bestände — `bereich` an bestehenden Beständen ist Übergang.
- Neue Stapel-Art bzw. neuer Bezug: Auflösung in `bezugAufloesen` (bereich-server.ts) ergänzen + Fall in tests/manni-bereich-route.test.ts.

### Manni-Kugel + Brain-Kugel (05.10., Branch `kugeln`, nur lokal — UMBAU_ABEND_0410.md 1/3)
- **Ein Kern** `components/os/kugel/*` (WebGL 1, eigene Shader, kein three.js) für Manni und Brain. Farben NUR aus `KUGEL`/`KUGEL_BEREICH_FARBE`
  (design.ts, Granat/Smaragd + abgeleitete Töne über `mischHex`) — Wächter: kein Farb-Literal im Ordner. Leistung: `fps`-Deckel, Pause außer
  Sicht/Hintergrund, dpr ≤ 2, Standbild bei reduzierter Bewegung, Rückfall ohne WebGL (ManniHirn/Orb/Liste). Keine Verwandlung in einen Weg in der App.
- **Überarbeitung 05.10. (Branch `kugeln-2`):** Motor mit Glühen (¼-Puffer, 2 × Gauß, `bloomAuto`), Kamerafahrt `fliegeZu`, `nachBild`-Takt für
  Beschriftungen/Bögen (nie eigener Lauf, keine React-Zustände je Bild); `Aurora.tsx` nur im Empfang. Neue Effekte immer mit Leistungs-Messpunkt
  (data-fps/-mittel-ms/-gluehen) im Headless-Chrome mit `--use-angle=metal` prüfen — der eingebaute Browser zeigt kein WebGL.
- **Brain-Punkte nur über `GET /api/brain/punkte`** — Filter serverseitig in `kugelPunkteFuer` (lib/brain/kugel.ts): Privat nur mit
  Privatzugang (Inhaber bzw. `planZugangFuer(...).sicht === 'privat'`), „nur ich“/eigene Ziele/private Notizen nur der Person, nie Inhalte,
  nie Gesundheit (Art. 9), Deckel `PUNKTE_DECKEL` mit `gekuerzt`. Neue Punkt-Art: Zeile in `KUGEL_ARTEN`/`ART_BEREICH`, Lader in
  kugel-server.ts mit der VORHANDENEN Sicht-Funktion des Bestands, `wegFuer` über `WEG`, Test in tests/brain-kugel.test.ts.

### Manni-Aufgaben & Stapel-Arten (28.09. spät, Paket C4)
- **Ablauf:** `Task.zoe.status` offen → in_arbeit → wartet_freigabe → freigegeben | abgelehnt. Geben/Zurückholen/Freigeben/Ablehnen/Lauf nur über `/api/aufgaben/manni` (`aktion: geben|zurueck|arbeiten|freigeben|ablehnen`, Haushalt des Inhabers, sonst 403) bzw. Manni `aufgabe_an_zoe`/`meine_aufgaben` (lib/manni/aufgaben-werkzeuge.ts, per Spread in werkzeuge.ts/register.ts). **Auftraggeberin** = `zoe.von` (setzt der Server auf die schreibende Person; Altbestand: letzter Verlauf-Eintrag „zoe → offen“, `auftraggeberinVon`), nie `assignee` — nur sie sieht und entscheidet den Vorschlag (Regel 5). Hinweis an Manni = `zoe.hinweis` (≤ 1.000 Zeichen, sonst 413; Altbestand: Kommentar „Hinweis an Manni: …“, `zoeHinweis`). Statuswechsel behalten `von`/`hinweis` (`{ ...zoe, status }`). Regeln rein in `lib/aufgaben/manni.ts`; `manniAufgaben(state)` liefert die Sicht „Manni“ (Aufgaben › Ansicht Manni) und die Überblick-Kachel (`wartet`).
- **Lauf** (`lib/manni/aufgaben-lauf.ts` `manniAufgabenLauf({ person | null, max })`): Knopf = nur eigene Aufträge, Takt-Systemlauf `zoe-aufgaben` (einmal am Tag nach dem Morgenlauf, nur wenn etwas offen liegt) = alle, je Auftrag im Namen der Auftraggeberin. Höchstens `LAUF_MAX` (5) je Lauf, ohne Schlüssel/Guthaben keine Änderung, ein Lauf je Prozess, `modellSchranke` in der Route. EIN Modellaufruf je Aufgabe **ohne Werkzeuge** (nur JSON → `vorschlagSauber`: Entwurf, Unteraufgaben ≤ 8, Status, Deadline). Alles aus Bestand/Kartei/Ablage steht in `fremd()` — CRM nur `crmKurzinfo` (nie Notizen/Kontaktdaten/IBAN, Sperre → keine Angaben), Dateien nur aus der Aufgaben-Ablage (nie CRM-Ablage), Inhalt ≤ `ZOE_ZEICHEN`. Ergebnis NUR als Stapel-Eintrag; die Aufgabe ändert sich inhaltlich nicht (nur `zoe`, Verlauf `durch: 'zoe'`), Meldung Art `zoe` an die Auftraggeberin.
- **Stapel-Arten** (`lib/manni/stapel-arten.ts`): Vorschläge mit `bezug { art, id }` laufen nie über `fuehreAus` — je Art `freigeben` (übernimmt über den eigenen Schreibweg und entscheidet den Eintrag selbst; schlägt es fehl, bleibt er offen) und optional `nachAblehnen`. `bezug` setzt nur der Server-Lauf der Art (`lege`), nie ein Werkzeug; unbekannte Art → 409. Neue Art (z. B. „crm“, C7): `StapelArt` in stapel.ts + Eintrag in `ARTEN` (dynamischer Import).
- **Übernehmen** nur über `vorschlagFreigeben` → `aufgabeZoeAendern` (frisch lesen, Stand der Zeile, ohne Browser-Stand bis 3 Versuche, mit Stand 409): Entwurf an die Notiz (auf der untersten Ebene — 5 — werden Unteraufgaben zur Checkliste, sonst echte Unteraufgaben), Unteraufgaben anlegen, Status/Deadline setzen, `zoe.status = freigegeben`. Kein Löschen, kein Versand — auch „Ändern & freigeben“ im Stapel wird neu gesäubert und bleibt bei derselben Aufgabe. Tests: `tests/manni-aufgaben-kern.test.ts`.

### Manni fürs ganze CRM — die komplette Markttraktion (28.09. spät, Paket C7, Kevin: „Manni soll alles sehen und unterstützen können“)
- **Regel:** Manni liest CRM und CRM-Ablage für Personen im Haushalt des Inhabers, gekapselt; Manni schreibt NUR über den Freigabe-Stapel
  (Stapel-Art „crm“), nichts direkt, nichts nach außen. **Seit 29.09. (Kevin, D-B #90) auch die alten Werkzeuge:** `notiere_kontakt`, `chance_anlegen`,
  `uebergeben`, `setze_kunde` sind `freigabe` (auch VOR jedem Fremdtext), `create_task` für eine andere Person ebenso (`risikoFuer` im Register,
  `risikoFuerAufruf` — verschärft nur). `run_agent` geht durch `agentNurVorschlag` (nach Fremdtext nur Lese-Agenten, sonst Auftrag als Vorschlag über
  `starte_auftraege`); Web-Agenten (research, content, prospect) nach einem vertraulichen Leser im selben Gespräch (auch früherer Zug, `ran` im Verlauf)
  nur als Vorschlag (#91). Übernommene Aktivitäten tragen `quelle: 'zoe'` + `freigegebenVon` (#94; `fuehreAus` gibt `freigegebenVon` nur bei der Freigabe
  mit, nie aus der Eingabe). Manni-Protokoll hält nur Kennungen + Feldnamen (`eingabeKurz`), Frist 90 Tage für Protokoll und entschiedene Vorschläge
  (Löschklasse „zoe-arbeitslisten“), Art. 15/17 über `person-bestaende`. Feste Leitplanken — an EINER Stelle, `lib/manni/crm-sicht.ts` (`crmSicht`/`sichtAus`):
  **Art. 18** eingeschränkte Kontakte fehlen ganz (nur „n eingeschränkte Kontakte ausgeblendet“, an Deals/Mandaten/Events „eingeschränkter Kontakt“),
  **private Notizen** nur die der handelnden Person (`fuerPerson`), **IBAN** maskiert (Kontakte über `fuerPerson`, Firmen beim Laden, Gesellschaften
  über `gesellschaftFuerAnzeige`). Alles Fremde (Notizen, Aktivitäten, Mails, Dateiinhalte) steht im `fremd()`-Block hinter einer eigenen Kopfzeile
  (nur Kennungen/Zahlen, nur sie geht ins Manni-Protokoll); über `ZOE_ZEICHEN` (30.000) → „Teil x von y“ + `teil`, nie still gekürzt (`crmAntwort`).
  Neue CRM-Leser: IMMER über `crmSicht` — nie `loadJson('kontakte')` direkt an Manni.
- **Lesen** (`lib/manni/crm-werkzeuge.ts`, alle frei + `SELBST_GEKAPSELT`, in `LESEND`): `crm_suche` (Kontakte/Firmen/Deals/Mandate/Angebote/Kampagnen/Events,
  Filter Phase · BEAN · Temperatur/Score · Segment · Zuständig · Stadt · Branche · offen · fällig, `suchPasst`), `kontakt_akte`, `firma_akte`, `pipeline`
  (mit `deal` = Deal-Akte), `mandate_lage`, `angebote_lage`, `kampagnen_lage`, `events_lage`, `marketing_lage`, `kennzahlen` (Traktions-Index + alle
  Kennzahlen + Befunde), `sales_lage` (Power Hour, Team, Auswertung), `qualifizierung_lage` (Qualifizierungs-, Kreis-, Vernetzen-Runde), `stammdaten_lage`,
  `datenqualitaet` (Verbindungsprüfung, Dubletten mit `wasWandert`), `crm_datei_lesen`, `heads_lage` (offene Head-Vorschläge, eingeschränkte ausgeblendet). `suche_kontakt`/`crm_lage` behalten Namen und Aufrufe, laufen aber
  über dieselbe Sicht; `kontaktFinden` (notiere_kontakt, entwurf_ansprache, chance_anlegen, uebergeben) findet eingeschränkte Personen nicht mehr.
- **Unterstützen** (`lib/manni/crm-vorschlag.ts`): Werkzeug `crm_vorschlag` (frei, weil es NUR ablegt — auch nach Fremdtext) prüft gegen den Bestand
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
- **Oberfläche:** „Manni fragen“ (`components/os/crm/ManniFragen.tsx`, Ereignis `make-zoe-fragen`) im Kopf der Markttraktion (Bezug aus offenem
  Kontakt/Firma/Deal/Angebot oder dem Reiter, `manniBezugFuer` in `lib/manni/crm-bezug.ts`) und in der Firmenakte; `ManniPanel` zeigt den Bezug und schickt ihn
  mit (`bezug` = nur Art + geprüfte Kennung, kein Text Dritter — `crmBezugAus`; kimmi nimmt ihn nur im Haushalt, `crmBezugHinweis`). Karte
  „Manni-Vorschläge“ in Kontakt öffnen (rechts) und Firmenakte (`ManniVorschlaege`, `passtZuBezug`), freigeben/ablehnen mit Grund über `/api/manni/stapel`;
  im Stapel zeigt `CrmStapelDetail` Text zum Kopieren, Mail-Programm und den Sprung in die Markttraktion.
- **Organisatorisch offen:** Auftragsverarbeitungsvertrag (AVV) mit dem KI-Anbieter ablegen — Manni schickt jetzt CRM-Inhalte (gekapselt) ans Modell
  (CRM_FEHLER_ABGLEICH #101). Tests: `tests/manni-crm.test.ts`.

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
## Agenten v2 · V1 „Messen & sparen“ (10.10., Branch `agenten-v1-messen`, nur lokal; AGENTEN_KONZEPT_V2.md Teil D, UPDATES.md 10.10.)
- **Lauf-Spur (Entscheidung 10.10.: eigene Spur im Server, nur Metadaten, Hash-Kette):** EINE Kette je Anstoß, je Abschnitt (Manni-Zug · Head-/Mitarbeiter-Lauf ·
  Modellaufruf über einen Sprung) EIN Eintrag — Regeln rein `lib/agenten/spur.ts`, schreiben/lesen `lib/agenten/spur-server.ts` (`mitSpur`, `mitSpurBezug`,
  `modellAufruf`, `spurLesen`, `spurAufraeumen`), Zusammenhang im Prozess `lib/ki/spur-kontext.ts` (AsyncLocalStorage). Über die Warteschlange `Auftrag.spur`
  (nie in `eingabe` — Idempotenz-Schlüssel), über interne Sprünge `x-make-spur` (nur Dienstweg: `kiAus`, `spurAusAnfrage`). Ablage je Bereich
  `lauf-spur--privat|business--JJJJ-MM` (Familie `lauf-spur` in MONATS_FAMILIEN, 12 Monate). Nie Inhalte (`spurSaeubern`). Neuer Agenten-Weg (Lauf, Chat,
  Sprung): in einem Abschnitt laufen bzw. den Bezug weitergeben — nie eine eigene Kostenrechnung daneben. Das KI-Protokoll trägt `spur`/`kette`.
- **Kosten je Auftrag:** NUR `GET /api/agenten/kosten` (`kostenSicht`: eigene Ketten; Inhaber zusätzlich Summen der Instanz ohne fremde Einzelheiten; Bereiche aus
  der Konto-Sicht + `?space=`), Oberfläche Agenten › ⋯ › „Kosten je Auftrag“ (`components/os/agenten/KostenSpur.tsx`), HOI `laufSpurBefunde` (nur gelb).
- **Manni-Prompt-Cache:** `systemPrompt` liefert `{ stabil, variabel }` — Uhrzeit, Gedächtnis, Live-Zustand, Browser-Zusatz, Bezug NUR im flüchtigen Teil; `askText`
  mit `cacheSystem` + `systemStabil` schickt zwei Blöcke (`systemFuerApi`). Werkzeuge in Definitions-Reihenfolge. Neuer Satz im Manni-Prompt: hängt er an Zeit
  oder Daten des Zugs → `variabel`, sonst `stabil` (Wächter `tests/manni-cache.test.ts`).
- **Arbeiter-Wecker:** `reihe()` → `arbeiterWecken()` (`lib/manni/wecker.ts`, am `globalThis`); `POST /api/manni/auftraege/nimm { wartenMs }` ist eine lange Abfrage.
- **Nie still kürzen:** Antworten in Threads über `inTeilen` (lib/agenten/faeden.ts, „Teil x von n“) — nie `text.slice(0, GRENZEN.nachrichtZeichen)`.

## Agenten v2 · V3 „Werkzeug-Verträge“ (10.10., Branch `agenten-v3-vertraege`, nur lokal; AGENTEN_KONZEPT_V2.md C3/C10, UPDATES.md 10.10.)
- **Regel: neues Werkzeug NUR mit Vertrag.** Eine Zeile in `lib/werkzeuge/einordnung.ts` (Rechteklasse `lesen · vorschlag · intern · aussen · geld · loeschen`,
  ggf. Bereich, Fremd-Quelle, Kapselung, Kategorie-Ausnahme) + Schema in `lib/manni/werkzeug-defs.ts` (bzw. der Teil-Quelle/`agentenDefs`) + Stufe im Register —
  der Vertrag entsteht daraus in `lib/werkzeuge/register.ts` (`vertragVon`). Ohne Vertrag läuft ein Werkzeug nicht. `LESEND`, `FREMD_WERKZEUGE`,
  `SELBST_GEKAPSELT`, `WERKZEUG_KATEGORIE` sind daraus ABGELEITET — nie dort nachtragen. Wächter `tests/werkzeug-vertraege.test.ts`.
- **Ausgang typisiert:** ein Werkzeug meldet Fehlschläge mit `fehlschlag(klasse, satz)` (`eingabe · rechte · sperre · nicht_gefunden · konflikt · grenze ·
  voruebergehend · intern`; Route-Status → `klasseAusStatus`/`innenKlasse`), Erfolg als Text oder `erfolg(…)` — NIE ein Fehlersatz als bloßer Text (Wächter scannt
  die Werkzeug-Quellen). Erfolg wird nirgends mehr am Text erkannt; der einzige Rückfall `ausAltText` (lib/werkzeuge/vertrag.ts) zählt in der Lauf-Spur
  (`wz.rueckfall`, HOI „Werkzeuge · Verträge“, Ziel 0). `Lauf.ergebnis` (fuehreAus) trägt Art + Klasse; die Warteschlange wiederholt nur `wiederholbar`.
- **EINE Hülle** (`fuehreAus` + `lib/werkzeuge/huelle.ts`): Vertrag → Bereich gegen Sicht (`vertragPasstZurSicht`: Business nie in Privat und umgekehrt, außer
  `vorschlag` — der Stapel ordnet zu) → Eingabe gegen das Schema (`pruefeEingabe`, nie still klemmen/kürzen: Grenzen gehören INS Schema) → `wirkungsEntscheid`
  (Rule of Two: `aussen`/`geld`/`loeschen` IMMER Stapel; nach fremdem Text nur `lesen`/`vorschlag` ohne Klick; Marke `fremdGelesen` gibt der Aufrufer mit).
  Manni gibt `sicht` (Space der Seite) mit, Heads/Mitarbeiter den Bereich des Heads; Agenten-Werkzeuge prüfen gegen das in DIESEM Lauf angebotene Schema.

## Agenten-Bereich — Verdrahtung (09.10., Paket 4a, Branch `agenten-p4a`; AGENTEN_KONZEPT.md › „Paket 4 — so verdrahtet“, UPDATES.md)
- **EINE Gesprächsschleife** `lib/agenten/schleife.ts` für Manni (`app/api/kimmi`) UND Heads/Mitarbeiter (`lib/agenten/gespraech.ts`): Modell nur dort
  (`askText` + `ki`), Kapselung von Text Dritter, „fremd gelesen“/„vertraulich“ fürs ganze Gespräch, Kategorien, Metadaten. Unterschiede NUR als
  Parameter (Runden, parallel, Budget, letzte Runde ohne Werkzeuge, Trockenlauf). Nie wieder eine zweite Werkzeug-Schleife bauen (Wächter
  `tests/agenten-p4a-schleife.test.ts`).
- **Werkzeug-Beschreibungen EINE Quelle** `lib/manni/werkzeug-defs.ts` (+ CRM/Aufgaben/Arbeit-Teilquellen); Agenten leiten ab (`agentenDef` in
  lib/agenten/werkzeuge.ts). Keine Personen-Kürzel in Beschreibungen/Schemas — Personen zur Laufzeit, CRM-Zuständige aus `TEAM` der Instanz.
  Neues Register-Werkzeug = Beschreibung dort + Register + Zuordnung in `lib/manni/werkzeug-wahl.ts` (Kern, Bereich oder nur über einen Head).
- **Manni ≤ 20 Werkzeuge je Zug** (`manniWerkzeugWahl`: Kern + Bereich per Regelwerk, nie per Modell); nicht angebotene lehnt kimmi ab. Fach-Arbeit über
  die Heads: `an_head` (frei, reiht nur ein — Thread beim Head, Bericht in den Manni-Thread + Glocke) und `head_fragen` (nur Kontext + lesende
  Werkzeuge des Heads, Antwort `fremd('agent')`), Heads immer für die AUSLÖSENDE Person (`lib/agenten/sicht.ts`). Der Prompt nennt Heads, nicht
  `agentRoster()`. Den Manni-Thread kennt ein Werkzeug nur über `WerkzeugKontext.zoe` (Server, nie aus der Eingabe des Modells).
- **Manni auf Threads** (`lib/agenten/manni-faden.ts`): ManniPanel, Empfang, Agenten-Seite, Telegram, WhatsApp schreiben in Manni-Threads der Person;
  `/api/kimmi` mit `zoeFaden` liest den Verlauf NUR aus dem Thread. Gesprächsrolle neu `nutzer` (Altbestand lesbar, `istNutzer`). `zoe-verlauf`
  wird einmal übernommen (Marke `zoeUebernahme`) und nicht mehr geschrieben — neue Manni-Wege nie wieder in `zoe-verlauf`.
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
- **Not-Aus/aus/Head-Budget** wirken an genau vier Stellen: `taktSperreFiltern` (lib/manni/takt.ts), `auftragGesperrt` (Arbeiter), `laufSperre` (Thread-Route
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
Kevin: „Pack bitte schon die vorgefertigten Bots bei Manni ein … Und das Sales Brain kannst du auch direkt dem Head of Sales zur Verfügung stellen.“ Regel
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
  (lib/manni/vault.ts, `brainPraefix`) — im FTS5-Index IN der Abfrage, Sicht vor dem Ranking. Neue Wissens-Leser: immer darüber.
- **Nachholen aus dem Archiv** `scripts/neustart-nachholen.mjs` (lib/neustart/nachholen(-lauf).mjs): NUR `head-sales`/`-marketing`/`-event` (gefiltert: Merksätze,
  entschiedene Vorschläge, Autonomie), Ziel gewinnt beim Zusammenführen, Sicherung der bisherigen Datei, dieselbe Krypto wie der Umzug (`textOeffnen` exportiert).
  Nie Bestände, die Business und Privat mischen (`agents-config`, `agenten-skills--*`, `agenten-einstellung--*`), nie Gesundheit/Finanzen/Konten/Verläufe.

## Angebot, Rechnung, Mahnung per Satz (18.12., Punkte 9/10; Wächter `tests/manni-angebot-satz.test.ts`, `tests/manni-rechnung-satz.test.ts`)
- **Kein neues Werkzeug, keine neue Stapel-Art:** „Mach ein Angebot für … über …“ = `crm_vorschlag` Art `angebot_entwurf`; „Stell die Rechnung …“/„Mahne …“ =
  `aktion_vorbereiten` (`rechnung_entwurf` · `rechnung_stellen` · `rechnung_mahnen`). Beim Ja laufen die bestehenden Routen (`/api/crm/angebot` `speichern`, `/api/rechnung`).
- **Preise nur aus der Produktliste** (`lib/manni/angebot-satz.ts`, rein): Position = `produkt` (Name/Kennung) → Titel, Text, Preis-Teile, Listenpreis über
  `angebotPositionenAusProdukt`. Eigener Preis, Rabatt, freie Position nur mit `abweichung` (ausdrückliche Angabe der Person, steht als „ABWEICHEND …“ an der Karte),
  nach fremdem Text nie. Fehlt Produkt/Preis/Empfänger/Gesellschaft → Rückfrage, keine Karte. Beim Ja `listenpreiseGelten` gegen die heutige Liste (409). Nie `stellen` in crm-vorschlag.ts.
- **Bezüge auflösen** (`lib/manni/geld-satz.ts`, rein; gelesen wird über `geldLesen` in aktion-werkzeug.ts wie ein Klick der Person): Name/Nummer → Kennung, nächste
  Mahnstufe (nur gestellt + überfällig, nie überspringen), „stellen“ ohne Entwurf → erst `rechnung_entwurf` mit `stellen: true`; nach dessen Ja legt die Stapel-Art
  die Karte „Rechnung stellen“ (geld, mit Stand) dazu — gestellt wird nur per eigenem Klick. Beträge an der Karte kommen aus Mandat/Angebot/Rechnung, nie aus der Eingabe.
  Neue Geld-Aktion mit Namens-Bezug → in `GELD_SATZ_AKTIONEN` + Zweig in `geldAufloesen`. In Sicht Privat bereitet Manni keine davon vor (`GELD_NUR_BUSINESS`).

## Mehrschritt-Aufträge sichtbar · Vorgangs-Gedächtnis · eigene Regeln (18.12.; Wächter `tests/manni-auftraege-anzeige.test.ts`, `tests/manni-vorgaenge.test.ts`, `tests/manni-regeln.test.ts`)
- **Laufende Aufträge (Vision Control, rechts):** kein neuer Bestand — die Anzeige liest den Head-Thread, den `an_head` anlegt (Kette beginnt mit „zoe“), seine
  Plan-Freigaben und Bretter. Regeln rein `lib/manni/auftraege-anzeige.ts` (`istManniAuftrag`, `auftragKoepfe`, `auftragAnzeige`), gelesen an EINER Stelle
  `auftraegeFuer` (auftraege-anzeige-server.ts, Sicht über `fadenSichtbar`), Route `GET /api/manni/laufend` (nur Business, `ROUTEN_BEREICH` — **überholt seit 18.12. abends: je Modus, siehe „Vision Control in zwei Modi“**), Oberfläche
  `components/os/manni/Auftraege.tsx`. „Weitermachen“ = die vorhandene Aktion `neu-starten` (`fd:<thread>`) — nie ein zweiter Fortsetzungs-Weg. Manni bekommt den
  Stand flüchtig (`auftraegeBlock`, gekapselt) und nennt ihn von dort.
- **Frühere Gespräche:** `lib/manni/vorgaenge.ts` (rein) rechnet NUR aus Köpfen des eigenen Index: Manni-Threads der Person, GENAU der Bereich (ohne Bereich:
  nirgends), ≤ 5, ≤ 14 Tage. „Worum es ging“ = die letzte EIGENE Frage, nur ohne die Marken „fremd gelesen“/„vertraulich“ (sonst nur der Titel; solche Threads
  werden dafür nie geladen). Der Block steht im FLÜCHTIGEN Teil des Prompts (`vorgaengeBlock`, `fremd()`), nie im stabilen. Werkzeug `fruehere_gespraeche`
  (lesen, selbst gekapselt, Fremd-Quelle `gespraech` = vertraulich): nach dem Nachlesen ist das Gespräch IMMER „fremd gelesen“ und „vertraulich“.
- **Eigene Regeln:** eine Regel IST eine wiederkehrende Hintergrundaufgabe bei einem Business-Head (Titel-Präfix `REGELN.praefix`, `istRegel`) — kein eigener Bestand,
  keine zweite Verwaltung (Agenten › Geplant › Zeitpläne). `regel_anlegen` (Vertrag `vorschlag`) legt im Gespräch nur die Karte; angelegt wird über `planen` erst,
  wenn `fuehreAus` mit `erzwingen` `kontext.freigegebenVon` setzt. Grenze `REGELN.jePerson` (beim Vorschlagen UND beim Ja, mit Text). Der Auftragstext der Regel
  (`regelAuftrag`) hält fest: jeder Fall nur als Karte. Sperren (Not-Aus, Budget, Head aus, Hintergrund-KI) sind die der Hintergrundaufgaben.

## Vision Control in zwei Modi (18.12. abends; VISION_CONTROL_BAU.md › 1.3, Wächter `tests/manni-modus.test.ts`)
Entscheidung des Inhabers 18.12.: oben ein Schalter Privat · Business; im Modus Privat spricht die Person mit Manni über Privates (Gesundheit, Routinen,
Familie, Haushalt). „Das muss aber immer bewusst gewechselt werden.“ **Damit sind überholt (stehen gelassen, gelten nicht mehr):** „Vision Control ist nur
Business / der digitale CEO sieht nie Privates“ (13.12.), „mit Bühne gilt auf dem Server IMMER Business“ (Rechte-Prüfung 13.12.) und „`/api/manni/{runde,ticker,
laufend}` nur Business über `ROUTEN_BEREICH`“. Geblieben ist: die festen CEO-Läufe, eigene Regeln, Cockpit-Übernahme und Zuhören sind nur Business.
- **EINE Regel** rein in `lib/manni/modus.ts`: `MissionModus`, `modusAus(space)` (es gibt keinen dritten Modus), `modusErlaubt`/`modiFuer` (Privat nie für ein
  Konto „nur Business“ und nie außerhalb des Haushalts), `gespraechModus` (Server-Entscheid des Gesprächs), `MODUS_INHALT` (je Modus: Instrumente, Arten der
  Runde, feste Läufe/Regeln/Cockpit, Bereiche der Werkzeug-Wahl), `andererModusSatz`, `modusRegelSatz`, `rollePrivatSatz`, `buehnePrivatSatz`. Neuer Baustein von
  Vision Control → dort eintragen, was er je Modus darf; neuer Bereich in `MANNI_BEREICHE` → in `werkzeugBereiche` mindestens eines Modus (Wächter).
- **Der Modus ist der Bereich des Kopf-Schalters** (`useSpace().wahl` → `useMission().modus` → `?space=`). Kein Baustein schickt einen festen Bereich. Ein Konto
  „nur Business“ hat im Browser immer Business (`wahlVon`) UND bekommt auf dem Server nie Privat.
- **Manni wechselt den Modus NIE:** `MODUS_WECHSEL_WERKZEUGE` ist leer und bleibt es; kein Werkzeug-Schema trägt ein Feld für den Modus; `/api/kimmi` legt
  `buehnenModus` einmal aus Konto + `payload.space` fest und liest ihn nie aus einer Werkzeug-Eingabe. Fragt jemand im einen Modus nach etwas aus dem anderen,
  sagt Manni wörtlich `andererModusSatz(modus)` (steht über `modusRegelSatz` im STABILEN Teil des Prompts) — ohne Inhalte.
- **Routen filtern selbst:** `manni/runde`, `manni/ticker`, `manni/laufend`, `manni/instrumente` stehen NICHT in `ROUTEN_BEREICH`; nach dem Tor ruft jede
  `modusDerAnfrage(req, person)` (lib/manni/modus-server.ts): ohne `?space=` 400, Privat für „nur Business“ 403 (`KEIN_PRIVAT_MODUS`). Neue Route von Vision
  Control genauso + Gegenprobe in `tests/sicht-business-privat.test.ts` („Vision Control: die Routen filtern selbst“).
- **Privat-Inhalte — nichts neu gerechnet:** Instrumente `lib/manni/instrumente-privat.ts` (rein, immer fünf; was fehlt, trägt den Satz aus `PRIVAT_LUECKE`) +
  `instrumente-privat-server.ts` (Privat-Score `privatScoreKurz` nach `scoreRechteFuer` · Routinen heute `heuteFaellig`, Haken-Stand nur mit Einwilligung (a) ·
  Erholung = Säule „Erholung & Schlaf“ des EIGENEN Gesundheits-Index, NUR mit eigener Einwilligung (a), sonst wird nichts gelesen · Haushalt = Kennzahl „Luft pro
  Monat“ des Privat-Index, nur mit `privatFinanzZugangFuer` · Familie über `familieFuerPerson`). Runde `rundePunktePrivat` (Routinen nur als Zahl; die FRAGE trägt
  nie einen Routinen-Namen oder den Text einer Vereinbarung — Gesundheit/Familie gehen nur über Mannis Werkzeuge mit deren Schranken ans Modell). Einstiege
  `MANNI_EINSTIEGE_PRIVAT`/`einstiegeFuer`. Ticker `tickerZeilen(…, modus)`: GENAU der Bereich, privat nie `arbeit` und nie mit Bezug in die Markttraktion.
  Aufträge `istManniAuftrag(k, person, bereich)`/`auftraegeFuer(person, jetzt, bereich)`.
- **Gespräch:** mit Bühne sind `werkzeugSicht`, `gespraechBereich`, Thread-Bereich, Gedächtnis, Heads, Fach-Agenten, Live-Zustand (`lageFuerSicht`) und
  `ansicht_zeigen` der Modus; die Werkzeug-Wahl bekommt `modus` (im Privat-Modus nie Lagebild/Vertrieb/Firmenfinanzen). Gesundheitswerte weiter nur über die
  Art.-9-Wege (`gatherBrain`, Einwilligung (b)); die festen Privat-Sätze nennen keine Namen und keine Gesundheitsangaben.
- **Keine automatischen Läufe im Privat-Modus** (`MODUS_INHALT.privat.festeLaeufe === false`): der Morgenlauf-Schritt der Runde bleibt Business; privat arbeitet
  Manni nur auf Zuruf (Gesundheit/Familie sollen nie ungefragt im Hintergrund an ein Modell oder in eine Glocke).
- **Offen (andere Pakete):** Schalter, Stimmungswechsel und neues Layout (F3b); Erklär-Texte („i“) der fünf Privat-Instrumente; Abläufe je Bereich (F1).

## Bühne mit Kennung und Bühnen-Fassung der Seiten (18.12., Paket F2; Wächter `tests/manni-buehne-datensatz.test.ts`, `tests/manni-fenster-fassung.test.ts`)
- **Datensatz auf die Bühne:** `ansicht_zeigen` nimmt statt `seite` auch `art` + `kennung`. Der Katalog `BUEHNEN_DATENSATZ` (lib/manni/buehne-datensatz.ts, rein: Art → Modus →
  Adresse NUR über `WEG`) kennt die Form; OB es den Datensatz gibt und die Person ihn in der Sicht sehen darf, entscheidet allein
  lib/manni/buehne-datensatz-server.ts (`LESER` je Art mit dem vorhandenen Leser des Bereichs: `crmSicht` + `crmFuerNurBusiness`, die Lader der Brain-Kugel
  `rohPunkteAus` + `darfPunktSehen`, `ladeAufgabenSicht`, `rechnungsStand`, `landkarteLesen`). Kein Konto im Haushalt, Team-Konto, andere Sicht, „nur ich“ einer
  anderen Person, Art.-18-Kontakt, unbekannte Kennung → immer dasselbe `null` und derselbe Satz `DATENSATZ_NICHT_DA`.
- **Titel sind fremder Text:** ans Modell und in den gespeicherten Verlauf geht nur die Art (`GeprueftesZiel.neutral`, „Kontakt“); der Titel steht allein an
  `buehne` (Kopfzeile des Fensters) und nie mit dem Namen eines Art.-18-Kontakts (`titelOhneGesperrte`, Datensätze an einem eingeschränkten Kontakt tragen nur die Art).
- **Neue Art** = Zeile in `BUEHNEN_DATENSATZ` (mit `worte`) + Leser in `LESER` + Fall in `eigene()` des Wächters. Nur Arten mit echter Adresse samt Kennung in `lib/wege.ts`
  (Haushalts-Rechnungen haben keine — nicht aufnehmen, bevor es die Adresse gibt; Routinen seit 18.12. über `WEG.routine`, nur Privat). Privat-Arten (`bereich: 'privat'`) gibt es nie im Modus Business und umgekehrt.
- **Seit 24.12. auch** `lead` · `besuch` (crmSicht; Besuch = Event mit Netzwerken-Marke) · `planposten` · `zahlung` (nur Business, `privatFinanzZugangFuer` + `nurBusiness`
  aus lib/make-one/liquiditaet.ts; Titel = eigene Bezeichnung, nie der Empfänger; `er-…` ohne Kennung in der Adresse fehlt) · `thread` (eigener Index + `fadenSichtbar`,
  Bereich GENAU die Sicht, ohne Bereich nirgends, vertraulich ohne Titel). **Nicht** die Bauplan-Karte: das Board kennt keinen Bereich Privat/Business (Karten zu
  Gesundheit/Familie liegen neben Business) — erst ein Bereichsfilter am Bauplan, dann die Art.
- **Ablauf-Schritte** (`ziel: { seite, kennung? }`, lib/ablauf): `buehnenAdresseFuer(ziel, { person, sicht })` — ohne `kennung` eine feste Seite, mit `kennung` ist `seite` die Art.
- **„öffne <Art> <Name>“ ohne Modell:** `oeffnenWunsch` (lib/manni/oeffnen.ts, rein) zerlegt nur; gesucht wird auf dem Server (`oeffnenAufloesen` in `/api/kimmi`, nur mit
  Bühne) über dieselben Leser — nur Eindeutiges, sonst antwortet Manni wie bisher. Reine Seiten-Befehle löst weiter die Oberfläche (`oeffnenBefehl`).
- **Bühnen-Fassung `?fenster=1`:** nur der Inhalt — eingebettet UND direkt geöffnet. Entschieden beim Bauen der Seite (`useBuehnenFassung`, components/os/manni/fenster.ts,
  liest die Adresse schon auf dem Server): `OsHuelle` trägt `data-fenster="an"`, alles in `NurMitRahmen` (components/os/BuehnenFassung.tsx; Leiste, Kopf, Manni, Instrumente,
  Anwesenheit, Hinweise, Taktgeber) wird gar nicht gebaut. Neues Rahmen-Teil in app/os/layout.tsx → in einen `NurMitRahmen`-Block. `&rahmen=1` (setzt `fensterAdresse`) =
  der Rahmen zeigt den Titel schon → der Titel-Block von `Seite` fällt weg. Die Marke ist reine Darstellung: Middleware, lib/zugang und Routen lesen sie nie.

## Modus Privat komplett (18.12., Paket A7; Wächter `tests/manni-privat-a7.test.ts`)
- **Werkzeuge** `lib/manni/privat-werkzeuge.ts` (Gruppen `gesundheit`/`familie` → Bereich Privat; jedes lehnt die Sicht Business auch selbst ab): `routinen_lage`
  (eigene + gemeinsame Privat-Routinen von heute, nur mit Einwilligung (b)), `einkauf_lage` (Liste, Essensplan, Gerichte mit Kennung — nie Profile), `familie_lage`
  (`familieFuerPerson`, Personen nur „du/gemeinsam/die andere Person“), Handgriffe `training_eintragen` (PUT /api/sport), `essen_planen` (PATCH /api/state/ernaehrung),
  `familie_eintrag` (PATCH /api/familie) — nur über `innen()`. Werkzeug-Wahl: Bereich `familie` neu (nur Modus Privat), `routinen_lage`/`training_eintragen`/`einkauf_lage`/
  `essen_planen` in gesundheit/ernaehrung.
- **Abläufe Privat** `lib/ablauf/arten/tages-check-in.ts` (Routinen abhaken über /api/state/health, Stimmung/Energie, Dankbar → eigenes Journal; Start nur mit (b)) und
  `wochen-rueckblick-privat.ts` (Routinen-/Familien-Zahlen, Finanz-Schritt nur mit `privatFinanzZugangFuer`, „gut“ → Journal, Vorsatz → private Aufgabe „nur ich“).
  Gespeichert nur Kennungen, Zahlen, die kurzen eigenen Sätze; nach fremdem Text Karte (Gruppe `gesundheit`, `{ gespraech: 'privat' }`).
- **Offen:** keine neuen Bühnen-Datensätze (Routinen, Training, Vereinbarungen haben keine Adresse mit Kennung — erst die Adresse in `lib/wege.ts`, dann `BUEHNEN_DATENSATZ`).
- **WHOOP an Manni (24.12.; Wächter `tests/manni-gesundheit-whoop.test.ts`):** `gesundheit_lage` Teile `koerper` (30 Tage gegen die eigenen 30 davor, Schlafschuld,
  Trainings 14 Tage, Verbindungsstand ohne Adresse/Kennung) und `heute` (Tagesform ruhig · normal · kräftig NUR gegen die eigene Grundlinie, Vorschlag für den Tag
  über `freie_zeit` → `plan_block`). Rechnung rein in `lib/manni/koerper-lage.ts`; gelesen NUR der WHOOP-Spiegel der fragenden Person (Rückfall `vitals--`), nie live
  bei WHOOP. Keine Normwerte, keine Befunde; zu Stufen/Belastung/Pausen eines Plans nie eine eigene Empfehlung (`RAT`), die Therapie entscheidet.
- **Lebens-Überblick `leben_lage` (24.12.; Wächter `tests/manni-leben.test.ts`):** sieben Bereiche (Gesundheit · Routinen · Familie · Haushalt · Ziele · Termine ·
  Aufgaben), je Ampel + Zahl + was dran ist, höchstens drei Handgriffe; Teil `woche` = Rückblick. Regeln rein in `lib/manni/leben.ts`, Leser in `leben-server.ts`
  NUR über die vorhandenen Leser/Sichtfilter; Gesundheit/Routinen nur mit (b), sonst „nicht freigegeben“; Rot nur bei kritisch Überfälligem oder wichtigem Tag
  ohne Vorbereitung, Gesundheit und Haushalt nie rot. Nur Zahlen, Tage, feste Wörter, Kennungen (`OHNE_FREMDTEXT`); Kategorien je Bereich mit Werten
  (`lebenKategorienAus`). Neuer Lebensbereich = Eintrag in `LEBEN_BEREICHE` + Leser + Test.

## Vision Control — die neue Hülle (18.12., Paket F3b; Wächter `tests/vision-huelle.test.ts`)
- **Reine Darstellung, kein Bestand:** `components/os/manni/VisionHuelle.tsx` (Erde dahinter, Stimmung `data-vision-modus` + Variablen `--vision-*` aus dem
  Token `VISION` in lib/make-one/design.ts, Lichtstrom zur Fläche mit `data-licht-ziel="an"`, am Handy die Bühne als Blatt), `LichtManni.tsx` + `licht-motor.ts`
  (eigenes WebGL, Rückfall `ManniFigur`, Pause bei verborgenem Tab/außer Sicht, Standbild bei „weniger Bewegung“), `SchrittLeiste.tsx` (zeichnet nur `useAblauf`),
  `VisionModusSchalter.tsx` (oben im Dock). Regeln rein in `lib/manni/huelle.ts` (Lage ruhe/offen, Gruß, die eine Zahl, Schritt-Bilder, Licht-Regler, Erd-Blick).
- **Modus nur per Klick** im Schalter (bzw. Kopf) — kein anderer Baustein ruft `setzen`. Neue Farben der Hülle nur in `VISION`, nie als Literal im Baustein.
- **Bühne öffnen** nur über `buehneOeffnen` (Handy → Blatt, sonst Seite); ein Schritt mit `ziel` fragt den Server (`GET /api/manni/ablauf?space=&id=&schritt=` →
  `{ ziel: { href, titel } }` über `buehnenAdresseFuer`, sonst 404 `DATENSATZ_NICHT_DA`); `wartet_ja` zeigt auf die Karte (`freigabeZeigen`, `data-karte`).
- Abfragen: Abläufe alle 30 s nur, solange einer läuft (`ABLAUF_TAKT_MS`), sonst bei `make-mission-neu`/Sichtbarkeit; die eine Zahl alle 5 Min.

## Heute, Aufgaben/Projekte, Inbox im Gespräch (18.12., Paket A5b)
- Werkzeuge in beiden Modi, Bereich nur aus `kontext.sicht`: `heute_lage` · `top3_festlegen` (lib/manni/heute-werkzeuge.ts), `projekt_struktur` ·
  `aufgabe_verschieben` · `projekt_anlegen` (projekt-werkzeuge.ts; nur eigene Aufgaben, Teilbaum folgt, idempotent nach Titel), `inbox_lage` ·
  `inbox_aktion` (inbox-werkzeuge.ts). Unteraufgabe = `create_task` mit `unter`, Status/zuweisen/fällig = `aufgabe_aendern`.
- **Inbox an das Modell nie mit Text Dritter:** je Gespräch nur die neutrale Kennung `ig-…` (`gespraechHandle`), Fach, Zähler — Inhalte nur über
  `lies_postfach`; `mail_antwort_vorbereiten` nimmt auch `ig-…`. Bühne: Art `gespraech` (Adresse `?offen=` nur bei Mail, `g=` neutrale Kennung).

## Gegenprüfung, Restpunkte (18.12.; Wächter `tests/ablauf-gegenpruefung-2.test.ts`, `tests/manni-buehne-datensatz.test.ts`)
- **Selbst gekapselt:** `lieferung_lage`/`prozess_ansehen` (Quellen `fulfillment`/`prozesse`, `gekapselt()` in lieferung-werkzeuge.ts: Kopfzeile nur Kennungen/Zahlen,
  Titel im Block) und `finanzen_lage` (Hinweise zur Datenlage im Block `finanzbild`). Danach wirkt im Gespräch nur noch `lesen`/`vorschlag` ohne Klick.
- **`termin_verknuepfen`** (lib/manni/termin-verknuepfen.ts): Termin (Kennung aus `termine_lesen`) ↔ Kontakt `c-…` (optional Deal) — Register `freigabe` (immer Karte),
  Vertrag `intern`, Gruppe `kontakte` (nur Business, nur Business-Kalender); auf das Ja `PATCH /api/kalender/termin` mit `bezug` über `innen()` (Meeting-Aktivität macht
  die Route). Art. 18 nie, schon verknüpft → nichts doppelt, Antworten nur Kennungen. Seit 19.12. nur EIGENE Termine (`terminIstEigen`, wie verschieben/absagen).
- **Bühne `routine`** (nur Privat): Leser `routinenSichtbarFuer` + `spaceVonRoutine === 'privat'`, Adresse `WEG.routine(id)` (`?space=privat&r=`). Offen: die Routinen-Seite
  wertet `r` noch nicht aus (öffnet die Liste) — Hervorheben/Öffnen gehört in `components/os/RoutinenPlanerView.tsx`.

## Vierte Runde: Sicherheit, Akquise-Ideen, Grafik (19.12.; Wächter `tests/sicherheit-1912.test.ts`, `tests/manni-befehle.test.ts`, `tests/manni-offene-faeden.test.ts`, `tests/manni-tagesbilanz.test.ts`, `tests/crm-einwaende.test.ts`, `tests/termin-brief.test.ts`)
- **Ablauf per Satz ohne Modell:** `befehlErkennen(text, modus)` (lib/manni/befehle.ts, rein; `BEFEHL_ARTEN` je Bereich, höchstens `BEFEHL_MAX_ZEICHEN`) — nur ein Satz,
  der GANZ ein Startbefehl ist; gestartet wird über `ablaufStarten` in `/api/kimmi` (Bereich = Modus des Gesprächs). Neue Art per Satz = Zeile in `BEFEHL_ARTEN`.
- **Ja per Wort nach fremdem Text aus:** hat das Gespräch Text Dritter gelesen, zählt ein gesprochenes/geschriebenes „Ja“ nie als Freigabe (lib/manni/ja.ts) — nur der Klick.
- **Gespräch braucht seinen Bereich:** `/api/kimmi` mit Thread ohne `space` (und ohne Bühne) → 400; `space` gewinnt vor `bereich`. Ein Konto „nur Business“ ist immer Business.
  „Bereich wählen“ auf Privat für ein Konto „nur Business“ → 403 (fail-closed). Alte Pfade `/api/zoe|jarvis/*` zählen für die Bereichs-Tore wie `/api/manni/*`.
- **Körper begrenzt lesen:** Routen lesen Text/Bytes NUR über `textBegrenzt`/`bytesBegrenzt` (lib/zugang/json-grenze.ts, Strom mit Grenze, 413) — nie `req.text()`/
  `req.arrayBuffer()` (Wächter). Sprachaufnahmen: `tonArtErkannt` (Magic Bytes) vor ffmpeg, ffmpeg nur mit `-protocol_whitelist file`. Caddy begrenzt Webhooks auf 1 MB.
  `/api/kimmi`: Nachricht ≤ 8.000, Kontext ≤ 4.000 Zeichen → 413 (`KIMMI_GRENZEN`), nie kürzen.
- **Einwände** (`einwand_antwort`, lesen, nur Business): Regeln rein lib/crm/einwaende.ts, eigene Antworten je Haushalt im Business-Bestand `einwand-antworten--<haushalt>`
  (EINE Schreibstelle einwaende-server.ts; seit 19.12. pflegbar: `einwandAntwortenSchreiben`, Route `PATCH /api/crm/einwaende` mit Stand/409/413, Karte Stammdaten › Wertelisten). **Termin-Brief** (`termin_brief`, lesen, nur eigene Business-Termine mit Bezug) über lib/crm/termin-brief(-server).ts, gekapselt.
- **Offene Fäden** in der Runde (lib/manni/runde.ts: antwort · versprechen · nachbereitung · deal_still · freigabe) und `was_haengt`; nur Kennungen/Zahlen an das Modell.
- **Tagesbilanz am Abend** (ab `ABEND_AB` = 17 Uhr Berlin): `GET /api/manni/tagesbilanz?space=` (filtert selbst, `modusDerAnfrage`), Regeln lib/manni/tagesbericht.ts,
  gelesen nur `tagesbilanzLesen`; Karte `AbendBilanz` ersetzt abends das Morgen-Briefing (nur Zahlen und eigene Einträge, keine KI).
- **Grafik:** Handlungen (Senden, Ja, Links) im Ton des Modus über `AKZENT_MODUS` (design.ts, `var(--vision-akzent)` — nie mit Alpha verketten); die Erde nimmt im Privat-Modus
  `WELT_PRIVAT` (`Erde ton=…`, Motor `setzeFarben` ohne Neustart). Listen der rechten Spalte rollen in sich mit weichem Auslauf (`.vision-auslauf`).

## Stadt-Blick (19.12.; Wächter `tests/welt-stadt.test.ts`)
- **Städte als Daten** in `lib/welt/staedte.json` (Orte mit Lage, Ausschnitt in Metern, kurzen öffentlich bekannten Fakten; Dienste mit Lizenz), rein gelesen über
  `lib/welt/staedte.ts` (`STAEDTE`, `imBild`/`ausBild` in Web-Mercator, `faktDesTages`, `ortImText`, `bildAdresse`). Nie Personen, Firmen, Hausnummern, keine Wohn-Marke —
  welche Stadt eine Instanz zeigt, entscheidet allein, ob ihre Luftbilder liegen.
- **Luftbilder** (offene Orthophotos, `<ort>-8k.jpg` + `<ort>-2k.jpg`) lädt jede Instanz selbst: `node scripts/welt-bilder-laden.mjs [--stadt] [--nur a,b] [--neu]` nach
  `MAKE_OS_WELT_BILDER` bzw. `<Arbeitsordner>/.welt-bilder` (gitignored, nie `public/`, nie Repo). Ausgeliefert NUR über `GET /api/welt/stadt` (Haushalt; Pfad nur aus
  Kennungen des Verzeichnisses über `bildPfad`). Neuer Ort = Zeile in staedte.json + Skript mit `--nur <id>`.
- **Oberfläche:** `components/os/manni/StadtBlick.tsx` (Dialog über der Hülle, Ereignis `stadtBlickOeffnen`), Briefing-Schritt „Ort des Tages“ und Knopf in der Ruhe
  (`MorgenBriefing.tsx`), Kapitel `stadt` im Briefing (Feed der Stadt, Orte auf den Platz genau). Farben nur `STADT_BLICK` (design.ts).
- **Nachtrag 19.12. (Runde 5):** Der Stadt-Blick hängt auch OHNE Hülle (Handy ohne Vollbild-Gespräch, schmale Fenster) im Rahmen — „Hineinsehen“
  führt nie ins Leere. „Heute in <Stadt>“ liest NUR das Stadt-Kapitel des Briefings (`useStadtMeldungen`, eigene Route mit `?space=`), speichert
  nichts, Links nur http(s), Text Dritter nur als Text. Orte außerhalb des Kartenbilds stehen am Rand mit Name und Richtungspfeil.

## Härtung Runde 5 (19.12.; Wächter `tests/sicherheit-1912c.test.ts`)
- `/api/kimmi` prüft die Bau-Kennung (`bauPruefen`) direkt nach dem Haushalts-Tor; Kanäle (Telegram/WhatsApp) sind nur über die
  Middleware-Marke `x-make-kanal-ok` mit gesetztem `MAKE_OS_KANAL_KEY` ausgenommen (`kanalDerAnfrage`), nie über einen Kopf des Browsers.
- `starte_auftraege` prüft bei der Freigabe aus dem Stapel den Bereich des Vorschlags (`kontext.sicht ?? kontext.bereich`, `fachAgentInSicht`).
- Brain-Chat: Grenzen in `lib/manni/wissen-grenzen.ts` (`WISSEN_GRENZEN`), darüber 413 — nie still kürzen.
- Konto-Sicht-Fänger sind fail-closed (`.then(k => !!k && !k.nurBusiness, () => false)`).
- Übernahmen aus Tabelle/Notiz: Titel/Beschreibung NUR über `inGrenzen` (lib/manni/cockpit-import.ts) — langer Titel ganz in der Beschreibung,
  Überlänge als `gekuerzt` in der Vorschau sichtbar.

## Funktions- und Sicherheits-Check (19.12. abends; Wächter `tests/manni-sicht-befehle.test.ts`, `tests/manni-luecken-1912.test.ts`, `tests/manni-mail-neu.test.ts`, `tests/sicherheit-1912d.test.ts`)
- **Ansichten per Satz** (`lib/manni/sicht-befehle.ts`, rein): Stadt-Blick, Morgen-Briefing (Ereignis `BRIEFING_STARTEN`), Brain-Netz — erkannt im Code
  vor `oeffnenBefehl`, nur kurze ganze Sätze; Städte/Orte nur aus `lib/welt/staedte.json`, das Dock prüft, dass die Instanz die Bilder hat.
- **Bereich von Ziel/Meilenstein:** das Feld `space` setzt NUR der Server aus dem Modus (`aktionVorschlagen`), nie das Modell.
- **Produkte** (`crm_vorschlag` Arten `produkt_anlegen`/`produkt_preis`, Regeln `lib/manni/produkt-vorschlag.ts`), **Beschluss-Entwurf** (Aktion
  `beschluss_entwurf`: Status immer Entwurf, Nummer nie aus der Eingabe, nur volle Mitglieder, nie über den Dienstweg), **Social** in `marketing_lage`
  (`lib/manni/social-lage.ts`, nur Zahlen und eigene Titel, gekapselt).
- **Neue Mail an einen Kontakt** (`mail_neu_vorbereiten`, `lib/manni/mail-neu.ts`): siehe Absatz oben; Mahn-Mail als zweite Karte nach `rechnung_mahnen`.
- **Härtung d1–d5:** Vault-Leser folgt keinen Symlinks (`lstat`, `isSymbolicLink`), Cockpit-Brain-Übernahme prüft `darfSehen`, `reinerText` lässt nie
  „<“/„>“ stehen, Vertriebsbericht mit Byte-Grenze, `/api/welt/stadt` liefert Bilder als Strom.

## Abläufe mit Gegenstand per Satz · Research bleibt liegen (19.12. nachmittags; Wächter `tests/manni-gegenstand-research.test.ts`)
- **Ablauf MIT Gegenstand ohne Modell:** `gegenstandBefehl(text, modus)` (lib/manni/befehle-gegenstand.ts, rein; `GEGENSTAND_ARTEN` je Bereich) zerlegt NUR —
  „Bereite den Termin mit <Name> vor“, „Bereite Termin <Titel> vor“, „Starte das Mandat <Name>“, „Event <Name> vor-/nachbereiten“, „Bereite den Prozess <Name> vor“.
  Aufgelöst und gestartet wird auf dem Server (`gegenstandPerSatz`/`gegenstandAufloesen`, lib/manni/befehle-gegenstand-server.ts) über die Prüfer der Bühne
  (`datensaetzeSuchen`) — nur EINDEUTIG, nur was die Person in DIESEM Modus sehen darf; sonst `null` und der Satz geht an Manni (nie raten). Termine nur aus den
  Kandidaten der Art (`tvKandidaten`: eigene, Business-Kalender, nächste Tage, mit Bezug); `termin-vorbereiten` nimmt dafür optional `termin` (Kennung).
  Fragen, Verneinungen, Zeitangaben, Modus Privat starten nie. Neue Art mit Gegenstand = Zeile in `GEGENSTAND_ARTEN` + Zweig in `gegenstandAufloesen`.
  „Prozess … starten“ gehört bewusst nicht dazu (eigene Wirkung, Karte `prozess_starten`).
- **Research-Ergebnis:** `runAgent('research')` gibt das VOLLE Ergebnis als `AgentLauf.research` zurück (ins Gespräch weiter nur `RESEARCH_ANFANG` Zeichen, sichtbar
  als Anfang). Der Aufrufer legt es über `researchNotizVorschlagen` (lib/manni/research-notiz.ts) als Karte „Als Notiz im Brain ablegen“ in den Stapel — über
  `fuehreAus('notiz_anlegen', …, { vorschlagen: true, fremdGelesen: true })`, nie direkt ins Brain, nie an ein Modell. Decke `RESEARCH_NOTIZ.zeichen` je Notiz,
  darüber sauber geteilt („Teil x von n“), über `teileMax` nichts abgelegt (der Satz sagt es). Modus Privat → Notiz privat. Der Satz zur Karte kommt vom Server
  (an die Antwort gehängt), nicht vom Modell. Heute: Manni-Gespräch (`/api/kimmi`) und Warteschlange (`/api/manni/auftraege/lauf`).


## Vision Control — Tempo der Freigaben und Auswege (19.12. abends; Wächter `tests/vision-tempo-freigaben.test.ts`)
- **J/N auf der fokussierten Karte** (FreigabeKarte): EINE Regel `tasteFuerKarte` (components/os/manni/karte.ts) — nie bei Klick-Pflicht (`klickPflicht`: Geld ·
  nach außen · Löschen · `nurKlick` nach fremdem Text), nie ohne Bereich, nie mit gehaltener Taste. Die Taste geht als `per: 'wort'` (`TASTE_PER`) an den Server,
  der `freigabeWegPruefen` selbst anwendet; ⌘↵ und der Knopf bleiben der Klick. Neue Tasten an Karten nur über diese Regel.
- **Weiterspringen** nach einer Entscheidung: `naechsteOffene` + `karteFokussieren(id, 'karte', bereich)` — auf die KARTE, nie auf ihren Ja-Knopf (ein zweites
  Enter darf nichts freigeben). „Durchgehen“ startet die Ablauf-Art des Bereichs über `ablaufPerKnopf` (entscheiden.ts → `POST /api/manni/ablauf`, ohne Modell).
- **Bereich an der Karte:** Business · Privat über `karteBereichWaehlen` (Aktion `bereich`, mit Stand); Privat nur bei `useNurBusiness() === false` — die Regel
  selbst bleibt `bereichSetzen` auf dem Server.
- **Morgen-Briefing:** Reihenfolge nur über `briefingFolge` (lib/welt-briefing/kapitel.ts) — im Business „Dein Tag“ zuerst, von dort nie von selbst weiter.
- **Fehlschlag im Gespräch:** nie ein Satz ohne Ausweg — `scheitern` im Dock setzt Grund (`fehlschlagGrund`, lib/manni/offline.ts) und „Nochmal senden“ mit DERSELBEN
  `anfrageId` (`einmalig` merkt nur gelungene Züge). Offline-Chips `OHNE_KI_CHIPS`: jeder Satz muss über `befehlErkennen` bzw. `oeffnenBefehl` auflösbar sein (Wächter).
- **Erster Start:** `ERSTE_WEGE` (lib/manni/einstiege.ts) — Adressen nur über `WEG`; gezeigt nur, wenn Zahl UND Stapel wirklich gelesen und leer sind.

## Vision Control geschmeidig — mehrere Ansichten zugleich (19.12. abends; Wächter `tests/vision-bewegung.test.ts`)
- **Gesammelt statt springend:** Ansichten, die Manni in einem Zug wählt (parallele `ansicht_zeigen`), sammelt das Dock (`ansichtenSammler`,
  components/os/manni/buehne-staffel.ts: 160 ms je Wahl, höchstens 420 ms ab der ersten) und öffnet sie ZUSAMMEN — eine = Seite, mehrere = Raster in
  Reihenfolge der Wahl, höchstens vier (die fünfte verdrängt die älteste; am Handy Reiter über `blattDazu`). Am Ende der Antwort `sammler.fertig()`.
- **Bewegung nur über transform/opacity** (app/globals.css › „Vision · Bewegung“, Token `--vision-kurve`/`--vision-dauer` = `BUEHNE_KURVE`/`BUEHNE_DAUER_MS`):
  Raster geht weich auf, neue Fenster gleiten gestaffelt herein (75 ms, Verzug je Fenster EINMAL beim Erscheinen), Schließen gleitet hinaus, die eingebettete
  Seite blendet erst nach `load` über einem Platzhalter gleicher Größe ein. Breiten (Seiten einklappen, Licht im Dock) springen — die Inhalte blenden ein.
  Neue Vision-Regel mit transition/animation auf Layout-Eigenschaften → Wächter rot. Jede neue Bewegung mit Zweig für „weniger Bewegung“.
- **Dauer-Schleifen drosseln, solange etwas gleitet:** `bewegungMelden(ms)` (lib/make-one/bewegungs-takt.ts, nur Merker im Tab) — Erde (erde-motor.ts:
  Bildrate ÷ 3, zu späte Bilder zählen nicht für die Verkleinerung) und Licht-Manni (jedes dritte Bild) lesen `bewegtGerade`. Neue Übergänge der Bühne melden sich dort.
- **Arbeitsschritte zugleich:** die Live-Liste im Gespräch zeigt bei ≥ 2 laufenden EINE Zeile mit Zähler (`schritteLage`), laufende Schritte atmen als Lichtpunkt.

## Seiten einklappen (19.12. nachmittags; Wächter `tests/vision-seiten.test.ts`)
- Gespräch (links) und „Wartet auf dich“ (rechts) lassen sich je Gerät einklappen (`components/os/manni/vision-seiten.ts`, Merker im Browser,
  `data-vision-links|rechts="zu"` am <html>, Regeln in app/globals.css › „Vision Control · Seiten einklappen“). Eingeklappt bleibt eine Schiene
  (Licht bzw. Zahl der Freigaben) und der Griff am Rand; der Inhalt wird NUR ausgeblendet — Gespräch und Freigaben bleiben geladen.
  Tasten ⌥1 · ⌥2 · ⌥0 (über `code`), ⌘J klappt das Gespräch auf. Nur EIN `LichtManni` zur selben Zeit (kein doppeltes WebGL).
- Befehle ohne Modell („öffne …“, Startbefehle, Abläufe mit Gegenstand) laufen in `/api/kimmi` VOR dem Kurzweg „kein KI-Zugang“ (`ohneKiZugang`).

## Klarer Bildschirm (19.12. spät; Wächter `tests/vision-klar.test.ts`)
Inhaber 19.12.: „die ganzen Elemente müssen eher frei sein und immer wieder eingeblendet werden, aber der reine Bildschirm sollte mega klar sein.“
- **Vorgabe am Rechner (≥ 1024 px) „Klar“**, je Gerät umschaltbar auf „Alles offen“ (die frühere Spaltenansicht, unverändert): Merker `make-vision-ansicht`
  im Browser (kein Bestand), Schalter in /os/manni › „Mehr zu Vision Control“ (`manni.ansichtKlar`) und Symbol oben rechts. Handy bleibt, wie es ist.
- **Wann was schwebt, steht NUR in `components/os/manni/klar-zustand.ts` (`klarBild`, rein):** Ruhe = Manni, Gruß, EINE schwebende Eingabe, oben kleine Symbole
  (`KlarSymbole.tsx`: Gespräch · Freigaben mit Zahl · Läuft · Heute wichtig · Ansicht). Blase mit dem letzten Wechsel beim Tippen/Hören/Antworten oder wenn
  eine Karte wartet; Tafeln über die Symbole (Gespräch = Blatt von links mit Kosten, ☰, Neu; Freigaben/Läuft/Heute = Blatt von rechts); laufender Ablauf =
  kompakte Leiste über der Eingabe (aufklappbar). Nach `RUHE_MS` (10 s) ohne Regung blendet alles aus — nie, solange Manni antwortet, zuhört, getippt wird
  oder eine Karte offen ist. Kritische Freigabe (Geld/Löschen) = roter Punkt am Symbol, NIE eine Tafel von selbst.
- Steuerung `klar-buehne.ts` (`useKlarSteuerung` einmal in der VisionHuelle): Bausteine MELDEN nur (`klarMelden`), das Bild setzt Merkmale am <html>
  (`data-vision-ansicht`, `data-klar-blase|tafel|ablauf|ruht|kritisch|stimme`); die Bausteine bleiben geladen (nichts wird abgebaut). CSS nur im Block
  „Vision Control · Klarer Bildschirm“ (app/globals.css), bewegt NUR transform/opacity mit `--vision-kurve`/`--vision-dauer`. Tasten: „/“ ins Feld, G =
  Gespräch, Esc schließt die Tafel (⌘K bleibt die Schnellsuche, ⌘J springt wie bisher ins Feld). Die Einklapp-Regeln gelten nur ohne klare Ansicht.

## Gesprächsmodus (19.12. spät; Wächter `tests/vision-klar.test.ts`)
Inhaber 19.12.: „dass er mit mir ganz klar spricht wie in einem Gespräch … ich rede, er antwortet, ich wieder rede.“
- Schleife rein in `components/os/manni/gespraech-schleife.ts` (`schritt`: aus · hoert · denkt · spricht), ausgeführt in `useGespraechModus.ts` (Dock).
  Start: Knopf an der Eingabe (`manni.gespraechsmodus`), ⌘⇧Leertaste, mit Weckwort „Manni, lass uns reden“ (`startSatz`). Antworten werden satzweise
  vorgelesen, sobald der Strom Sätze liefert (`saetzeAus`); danach hört er von selbst wieder zu. Ins Wort fallen (Pegel, `onUnterbrechen`) hält NUR das
  Vorlesen an — die Antwort läuft weiter; ein Satz während einer laufenden Antwort wartet und geht danach raus. Ende: Esc, Knopf, `endeSatz`
  („danke, das war's“, „Ende“, „stopp“ — ein bloßes „danke“ nicht) oder zweimal Stille.
- **Freigaben per Stimme NUR auf die EINE zuletzt angesagte, noch offene Karte** (`angesagt`); nie bei `klickPflicht` oder `ohneBereich` — dann sagt er
  „bitte tipp auf Ja“. Entschieden wird über den vorhandenen Weg (`entscheiden(…, 'wort')`, der Server prüft `freigabeWegPruefen` selbst) — kein neuer Schreibweg.
- `/api/kimmi` bekommt `stimme: true`; der Hinweis `STIMME_HINWEIS` (2–3 kurze Sätze, keine Listen) steht im FLÜCHTIGEN Teil vor `auftraegeStand`.
  Untertitel (`.klar-untertitel`) auf dem klaren Bildschirm. Nichts wird gespeichert.

## Tempo in geführten Abläufen (19.12.; Wächter `tests/vision-tempo-ablauf.test.ts`)
- **Ergebnis-Knöpfe an der Schritt-Leiste** (`SchrittZuege.tsx`, Katalog `lib/ablauf/zuege.ts` — Regeln in `lib/ablauf/CLAUDE.md` › Züge): ein Klick = ein Zug über die
  Route, ohne Modell. Nach außen/Geld/kaum umkehrbar nie direkt (Karte bzw. Satz ins Eingabefeld von Manni).
- **Akte folgt** (`lib/manni/akte-folgt.ts` rein, `useAkteFolgt.ts`, Schalter an der Leiste mit Erklärung `manni.akteFolgt`): wechselt der Schritt, öffnet sich sein
  Bühnen-Ziel — nie beim ersten Blick (Laden, Moduswechsel), nie während in einer Seite der Mitte getippt wird, nur sichtbarer Tab, nur laufender Schritt mit Ziel; ein
  anderer Ablauf nur, wenn er ≤ 2 Min. alt ist. Merker je Gerät (`make-vision-akte-folgt`), kein Bestand.
- **Abläufe sichtbar:** `BEFEHL_ARTEN` trägt je Art `satz` (Startbefehl in normaler Schreibweise, muss von `befehlErkennen` im Modus als diese Art erkannt werden);
  `befehlSaetze(modus)` speist die „/“-Liste des Docks, die Business-Einstiege beginnen mit Power Hour und Follow-ups. Neue Art per Satz = Zeile mit `satz`.
- **Werkzeuge in Worten:** EINE reine Stelle `lib/manni/werkzeug-worte.ts` (`werkzeugWort`; `DockGespraech.werkzeugText` reicht nur durch). **Neues Werkzeug = eine Zeile
  dort** (Verb in dritter Person, klein, ohne Punkt, keine Eingabe) — der Wächter gleicht mit `werkzeugDefs()` ab (keins fehlt, keins verwaist). Fach-Agenten heißen über
  `LIVE_AGENTS`, Unbekanntes „arbeitet“ — nie ein Rohname.

## Assists 19.12. spät (Wächter `tests/manni-assists-1912.test.ts`)
- **Mandat über den Kunden:** `mandateZuKunde`/`datensatzSuchenMitKunde` (lib/manni/buehne-datensatz-server.ts) — findet die Suche über den Titel NICHTS, zählt der Kundenname am
  Mandat → die EINE Firma (`firmaId`) → der EINE Kontakt (`kontaktIds`); mehrere Treffer über den Titel → kein Umweg. Nur Datensätze, die `fundeFuer` ohnehin zeigt (Art.-18-Mandate
  und Namen eingeschränkter Kontakte nie). Genutzt von `gegenstandAufloesen` („Starte das Onboarding für <Kunde>“) und `oeffnenAufloesen` („öffne Mandat <Kunde>“). Neue Art mit
  einem solchen Umweg: dort ergänzen, nie im Aufrufer suchen.
- **Research:** antwortet `/api/research` mit einem Hinweis statt Ergebnis (kein `webUsed`), ist der Lauf ein FEHLSCHLAG (`RESEARCH_NICHT_GELAUFEN`, ohne Schlüssel `endgueltig`) —
  ohne `research`, also ohne Karte. `fach_agent` eines Heads (lib/agenten/delegation.ts) legt nach einem Erfolg dieselbe Notiz-Karte wie der direkte Research
  (`researchNotizVorschlagen`, Bereich des Heads; der Satz zur Karte steht hinter der Kapsel). Die Warteschlange gibt den Bereich der Lauf-Spur mit.
- **Tasten 1–9 an der Schritt-Leiste:** EINE Regel `zugTasten`/`zugFuerTaste` (lib/ablauf/zuege.ts) — nur direkte interne Züge eines laufenden Schritts; nie „→ Karte“, nie über
  Manni, nie am Abschluss/wartend, nie im Eingabefeld, mit Zusatztaste oder über einem Dialog. Die Taste ruft denselben `klick` wie der Knopf — kein zweiter Schreibweg.
- **Felder vom Server** (`felderVomServer` im Katalog, `AblaufArt.felder`, `GET /api/manni/ablauf?…&felder=<Zug>` → `ablaufFelder`): heute die Fragen der Qualifizierung mit den
  bisherigen Antworten (Feld-Arten `wahl` · `haken`; nur Geändertes geht mit). Nur der eigene laufende Ablauf; die Antwort geht nur an die Oberfläche, nie an ein Modell.
- **„Als Nächstes“:** Regel rein `lib/ablauf/naechstes.ts` (`NACH_ABLAUF`, Kandidaten nur aus `OHNE_ARBEIT_KEIN_START`, gleicher Bereich), geprüft von `naechsterAblaufFuer`
  (lib/ablauf/server.ts: fragt `schritteFuer` der Art — liest nur) über `GET …&naechstes=1`. Der Knopf in der Bilanz startet über `ablaufPerKnopf` — nie von selbst. Neue Art, die als
  Vorschlag taugen soll: muss ohne Gegenstand starten und ohne Arbeit selbst ablehnen (409 „nichts gestartet“).
- **Termin an eine frei genannte Adresse** (`termin_vorbereiten` › `adressen`): NUR Adressen, die wörtlich in der Nachricht der Person dieses Zugs stehen — `/api/kimmi` liest sie
  aus `message` (`adressenImSatz`, lib/manni/adresse-im-satz.ts) und gibt sie als `WerkzeugKontext.zoe.adressen` mit; kein anderer Weg setzt das Feld (kein Head, keine Warteschlange).
  Gültige Form, nie ein Art.-18-Kontakt, Karte mit Adresse + „frei genannte Adresse“, Rechteklasse `aussen` (nur Klick aus der eigenen Sitzung). Mail an eine freie Adresse gibt es
  weiter NICHT (`mail_neu_vorbereiten` bleibt bei Kontakt-Kennungen).
- **Schnellwahl und Vorlagen:** `schnellTage`/`schnellSendet` (Morgen · In einer Woche an Tag-Feldern), `GEGENSTAND_VORLAGEN` (lib/manni/befehle-gegenstand.ts) für die „/“-Liste —
  das Dock füllt nur vor (Art `vorlage`), gestartet wird über den normalen Satz. Neue Vorlage muss mit einem Namen von `gegenstandBefehl` erkannt werden (Wächter).


## Abdeckung P1 Vertrieb (19.12.; MANNI_ABDECKUNG.md, Wächter `tests/manni-abdeckung-vertrieb.test.ts`)
- **Katalog `lib/manni/aktionen/vertrieb.ts`** (alles nur Modus Business, Karte zum Ja): `kontakt_anlegen` · `firma_anlegen` (POST `/api/crm/person` — der EINE Weg der Kartei:
  Dublette/Art. 18 → 409, nie eine Einwilligung), `angebot_version` · `angebot_gesendet` · `angebot_senden` (`/api/crm/angebot`; Versand ohne `an` und ohne die Bestätigungen der
  Oberfläche — verlangt die Route eine, bleibt die Karte offen), `angebot_anfordern` (Formular, nur Listenpreise, außen), `formular_link_anlegen|aendern|widerrufen`
  (`/api/crm/formulare`; die Adresse eines Links geht NIE in Karte/Stapel/Protokoll — die Person holt sie über „Link erneuern“), `netzwerk_erfassen` · `netzwerk_danke`
  (`/api/netzwerken`; `erfasstVon` setzt nur der Server in `vorbereiten`), `netzwerk_status` (`/api/crm/netzwerk`; ein „Ja“ = Einwilligung bereitet Manni nie vor).
- **`crm_vorschlag`:** `deal_aendern` kann auch `titel`, `wert_monat`/`wert_einmalig`, `zustaendig`; neue Arten `kontakt_archivieren` (archiv · zurueck — eine Person kommt nie
  in einen Papierkorb) und `firma_ablegen` (archiv · papierkorb nur ohne Verweise · zurueck). Ablage-Arten (`ABLAGE_ARTEN`) tragen `rechte: 'loeschen'` und laufen nur mit
  `opt.sitzung` (403 sonst). Ein Deal hat kein Archiv: geparkt/verloren.

## Manni bedient Unternehmen (19.12., MANNI_ABDECKUNG.md › P5; Wächter `tests/manni-abdeckung-unternehmen.test.ts`)
- **Aktionen** in `lib/manni/aktionen/unternehmen.ts` (alle `bereich: 'unternehmen'`, `intern`, mit dem Stand der Gesellschaft → 409): Schild `schild_risiko` ·
  `schild_risiko_bewerten` (hängt an, überschreibt nie) · `schild_dokument` · `schild_marke` · `schild_domain` · `schild_versicherung` · `schild_ereignis` ·
  `schild_pflicht` (PATCH `/api/gesellschaften/schild`); Register `register_steckbrief` · `register_gesellschafter` · `register_organ` · `register_vertrag`;
  Beschluss-Buch `beschluss_abstimmen` · `beschluss_fassen` (PATCH `/api/gesellschaften`) · `beschluss_folgen` (POST `/api/gesellschaften/beschluesse`).
  Anlegen ohne, Ändern mit `eintrag` (Kennung). Beträge als Euro-TEXT (eine Zahl läse der Server als Cent). Kennungs-Listen sind Kopien der Kataloge — Gleichlauf im Wächter.
- **Fest:** keine Aktion schreibt die Liste `fassungen`, keine trägt ein Feld für die Beschluss-Nummer (vergibt nur der Server), kein Archivieren/Löschen; nur
  Business-Gesellschaften (`pruefen`), nur volle Mitglieder (`rechtZugangFuer` in `vorbereiten` für den ganzen Bereich `unternehmen` + die Routen). Register und
  Beschluss-Buch nur per Sitzung (kein Eintrag in `innen.ts`); Schild-Vermerke auch über den Dienstweg (wie der Fristen-Durchgang). Jede Karte trägt „keine Rechtsberatung“ —
  Manni prüft weder Mehrheit noch Form noch Wirksamkeit.
- **Kennungen lesen:** `unternehmen_akte` (lib/manni/unternehmen-werkzeuge.ts; lesen, Fremd-Quelle `unternehmen`, kapselt selbst: Kopfzeile nur Kennungen/Zahlen, Titel im
  Block, Personen nur als Art:Kennung, nie Wortlaut/Notizen). Das Beschluss-Buch als PDF lädt die Person selbst (Knopf im Buch) — Manni erzeugt und verschickt keins.
- **Bühne:** Arten `risiken` · `pflichtdokumente` · `schutz` (Kennung = Gesellschaft, Leser wie `pflichten`).

## Abdeckung P3 Finanzen (19.12., MANNI_ABDECKUNG.md; Wächter `tests/manni-abdeckung-finanzen.test.ts`)
- **Zwölf Aktionen** in `lib/manni/aktionen/finanzen.ts` (alle `bereich: 'finanzen'` → nie im Modus Privat, alle nur als Karte, keine Route in `innen.ts`):
  `rechnung_stornieren` · `rechnung_zurueckziehen` (beide Geld) · `rechnung_kopieren` · `rechnung_zuordnen` · `buchung_zuordnen` · `buchungsregel_lernen` ·
  `konto_anlegen` · `kontostand_eintragen` (Geld) · `konto_archivieren` · `finanzplan_wert` · `steuer_frist_abhaken` · `beleg_uebernehmen` (Geld).
- **Sicht an der Adresse:** `AktionDef.abfrage` (`sicht=business` bzw. `space=business`) gilt beim Schreiben UND beim Lesen des Stands — die Route filtert für
  jeden auf den Business-Teil. Eine Aktion mit `abfrage` läuft nie über den Dienstweg (der interne Hop trägt keine Abfrage). Neue Aktion auf einer Route mit
  Sicht-Parameter: `abfrage` setzen, nie die Sicht im Körper.
- **Stand des ganzen Bestands:** `AktionDef.standDokument { pfad }` (Finanzplanung `dokument.stand` → `basisStand`, Buchungs-Regeln `stand`) — festgehalten beim
  Vorbereiten, ohne Stand wird nichts ausgeführt, geändert → 409 der Route.
- **Rechnungs-Aktionen** lösen Nummer → Kennung in `geld-satz.ts` auf (nur Business-Rechnungen der Person; eine Rechnung einer Privat-Einheit wird nie gefunden).
  Zurückziehen: die Bestätigungs-Nummer und bei Zuordnen der Weg (Entwurf `kunde` · gestellt `zuordnen`) kommen aus dem Bestand, nie vom Modell. Gestellte
  Rechnungen ändert weiter nur das Storno.
- **`buchhaltung_lage`** (lib/manni/finanz-werkzeuge.ts; lesen, `fremd: 'bank'`, gekapselt, Gruppe `business`): je Aufruf EIN Teil (buchungen · regeln · konten ·
  steuern · planung) über die Routen wie ein Klick mit der Business-Sicht; Kopfzeile nur Zahlen, Empfänger/Zweck nur im Block, nie eine IBAN, Seiten statt Kürzen.
- **Bewusst nicht im Gespräch:** IBAN eines Kontos, Regel löschen und „rückwirkend anwenden“ (Vorschau → Klick in der Oberfläche), Buchhaltungs-Paket, Kontostand
  zurücknehmen, Steuer-Einstellungen, alle anderen Bereiche des Plan-Dokuments (Szenarien, Darlehen, Steuersätze), Beleg LESEN aus einem Foto (`/api/beleg`).

## Aktions-Katalog geschärft (19.12. abends, MANNI_ABDECKUNG.md › Runde 2, Paket S; Wächter `tests/manni-abdeckung2-schaerfen.test.ts`)
- **Katalog je Zug:** `/api/kimmi` ersetzt die Definition von `aktion_vorbereiten` durch `aktionWerkzeugDef({ sicht, bereiche })` (lib/manni/aktion-werkzeug.ts):
  Text UND `enum` nach Sicht (`aktionenFuerSicht`: Privat nur Planung + Privat, sonst nie Privat), volle Zeile nur für Aktionen der getroffenen Bereiche
  (`katalogFuer`/`aktionVoll`, Zuordnung `KATALOG_BEREICHE` in lib/manni/aktionen.ts), alle übrigen als „Kennung: Titel“. Felder einer kurz genannten Aktion:
  `nur_felder: true` (keine Karte, Modus-Regel gilt auch dort); Feld-Fehler tragen die volle Zeile. Register/Vertrag behalten ALLE Kennungen im `enum`
  (`AKTION_WERKZEUG_DEFS`) — den Modus setzt `vorbereiten` durch. Neuer Bereich der Werkzeug-Wahl mit eigenen Aktionen → Zeile in `KATALOG_BEREICHE`.
- **`liestAus` je Aktion** (Lese-Werkzeug für die Kennungen; Bestand in lib/manni/aktionen/liest-aus.ts, neue Aktionen tragen das Feld selbst): steht in der
  Katalog-Zeile, macht die Aktion dort „voll“, wo ihr Lese-Werkzeug wohnt, und kommt in `manniWerkzeugWahl` mit (`leseWerkzeugeFuer`; ohne Platz weicht nur ein
  hinteres Werkzeug eines ab dem dritten getroffenen Bereichs — die Grenze 20 bleibt). Das Werkzeug muss `lesen` sein und in einem Bereich von `MANNI_BEREICHE` stehen.
- **Wirkung `loeschen`** (nimmt unwiederbringlich weg: Teilnahme, Link/Zugang) = wie außen/Geld nur der Klick aus der eigenen Sitzung; die Karte trägt die Wirkung
  als `rechte`. **`freigabe`** verschärft eine interne Aktion: `klick` (wie Geld: nie Dienstweg/Kanal/Wort — `beschluss_fassen`, `register_gesellschafter`) ·
  `sitzung` (nie Dienstweg/Kanal — Schild mit Gewicht). EINE Regel: `nurMitSitzung`/`nurPerKlick` (aktionen.ts) + `brauchtSitzungsKlick`/`nurInSitzung`
  (freigabe-schutz.ts). Nie eine Aktion lockern, ohne den Wächter anzupassen.
- **System-Felder Privat:** lib/manni/privat-aufloesen.ts entfernt ein Feld nur, wenn es für DIESE Aktion die Marke `PRIVAT_SYSTEM_FELD` trägt (oder nicht zu ihr
  gehört) — ein gleichnamiges Feld der Person (`fixkosten_markieren.an`) bleibt.

## Runde 2 · PR Prozesse und Einstellungen der Markttraktion (19.12., MANNI_ABDECKUNG.md; Wächter `tests/manni-abdeckung2-prozesse.test.ts`)
- **28 Aktionen** in `lib/manni/aktionen/prozesse.ts` (Bereiche `prozesse` · `vertrieb` · `marketing` → nie im Modus Privat; keine Route in `innen.ts`, jede trägt
  `freigabe: 'sitzung'` bzw. mit Gewicht `'klick'`): Werkstatt `prozess_veroeffentlichen` · `prozess_status` (nur probelauf/pausiert — aktiv/scharf schaltet nur die
  Person), `stellschraube_setzen`, Scoring `scoring_schwelle` (über `/api/prozesse/stellschrauben/weiter`; der Stand kommt aus dem Lese-Teil, falsch → 409) ·
  `scoring_fassung`, Stammdaten `werteliste_setzen` (GANZE eigene Liste, die Karte zeigt sie) · `kontakt_takt` · `vertriebsziel_setzen` · `markttraktion_stellschraube` ·
  `stufe_wahrscheinlichkeit` · `kundennummer_format` · `firmen_abgleichen` · `pflichtangaben_uebernehmen`, `einwand_antworten`, Playbooks/Event-Vorlagen
  `…_aendern` · `…_kopieren` · `…_standard` · `…_loeschen` (Wirkung `loeschen`), Vertragsvorlagen `vertragsvorlage_anlegen|aendern|geprueft|archivieren` · `vertragsart_anlegen`.
- **Fest:** Manni schreibt nie den Wortlaut eines Vertrags-Paragraphen und prüft keine Vorlage (der Prüfvermerk ist eine Angabe der Person); kein Weg zu Head-Reglern,
  Buchungsseiten, „scharf schalten“, Aufbau des Scorings (Blöcke/Kriterien), Checkliste/Budget einer Event-Vorlage.
- **Lesen:** kein neues Werkzeug — `prozess_ansehen` mit `teil` (lib/manni/prozesse-einstellungen.ts): `probelauf` (fest das erfundene Beispiel, nie echter Fall/Ausgabe/Modell;
  schreibt nichts, deshalb keine Karte), `stellschrauben`, `einstellungen` (aus `/api/crm/stammdaten` NUR `wertelisten`). Gekapselt, Kopfzeile nur Zahlen.
- **Stand je Prozess:** die Liste von `GET /api/prozesse/werkstatt` trägt je Werkstatt-Prozess `stand` (additiv) — daraus hält die Karte ihn fest.

## Abdeckung Runde 2 · K Kanäle (19.12., MANNI_ABDECKUNG.md; Wächter `tests/manni-abdeckung2-kanaele.test.ts`)
- **Katalog `lib/manni/aktionen/kanaele.ts`** (25 Aktionen, alle nur Modus Business, alle `liestAus`, keine Route in `innen.ts` — interne tragen `freigabe: 'sitzung'`):
  Website-Inhalte `website_faq_anlegen|aendern` · `website_fakt_anlegen` · `website_text_aendern` (jede Änderung wird öffentlich → `aussen`; Ändern ersetzt den GANZEN
  Eintrag, die Route kennt kein Teil-Ändern) · `website_eintrag_entfernen` (`loeschen`); Website-Eingänge `website_eingang_erneut` (kann die Mail auslösen → `aussen`) ·
  `_uebernehmen` · `_verwerfen` (`loeschen`); Social `social_kanal_anlegen|aendern|archiv` · `social_notaus` (hält nur an) · `social_notaus_loesen` (`aussen`) ·
  `social_kontostand` · `social_format_anlegen` · `social_format_freigeben` (`aussen`) · `social_folge_anlegen|aendern` (nie „freigegeben“) · `social_folge_freigeben` ·
  `social_folge_umplanen` (beide `aussen` — danach darf die Automatik veröffentlichen) · `social_veroeffentlicht` (nur Vermerk); Brevo `rueckmeldung_zuordnen|anlegen|ignorieren`;
  `anwalts_mappe` (Bereich `unternehmen` → nur volle Mitglieder; verschickt nichts). Bewusst nicht: Plattform verbinden, Import, Redaktions-Agent, Leitplanken/Autonomie-Stufe,
  Antwort-Automatik, Startwerte, Angebote/Bausteine/Bilder/Events der Website.
- **`kanaele_stand`** (lib/manni/kanaele-werkzeuge.ts; lesen, Gruppe `markttraktion`): je Aufruf EIN Teil (website · eingaenge · social · brevo · whatsapp), gelesen wie ein
  Klick über die GET der Oberfläche; zurück nur Kennungen, Zahlen, Zustände, eigene Titel — nie Adresse (auch nicht maskiert), Nummer, Name oder Text Dritter.
- **`kanal_nachricht_vorbereiten`** (Vertrag `vorschlag`, Gruppe `kontakte`): EINE Mail aus einer Brevo-Vorlage bzw. EINE WhatsApp an EINEN Kontakt — bewusst KEINE Katalog-Zeile,
  weil der Empfänger nur eine Kontakt-Kennung ist und der Server Adresse/Nummer aus der Akte liest (`brevoZiel` = `sendenPruefen`; `whatsappZiel` = das EINE bestehende Gespräch
  über `telefonIndex`, mehrdeutig/keins → abgelehnt). Art. 18 und Werbesperre nie (strenger als die WhatsApp-Route), freier Text nur im 24-h-Fenster, Vorlagen nur aus dem zuletzt
  geladenen Stand (kein Netz beim Vorbereiten), Werbe-Vorlage nur mit Einwilligung. Karte der Art `mail` (Bezug `neu:<Kontakt>`, `MAIL_ARTEN` verteilt nach Werkzeugname),
  `rechte: 'aussen'`; beim Klick frisch geprüft (andere Adresse/anderes Gespräch → 409) und über DIESELBE Route wie der Knopf gesendet (`/api/brevo/senden`,
  `/api/whatsapp/senden`, `anfrageId` = Kennung der Karte) — nie `trotzdem`, nie die „Anwalt“-Bestätigung. Änderbar nur `nachricht` (freier WhatsApp-Text).
  Werkzeug-Wahl: eigener Bereich `kanaele` (nur Modus Business). Kein zweiter Sendeweg bauen.

## Vorlage zuerst (19.12., Kevin: „Manni bereitet alles immer als Vorlage vor — macht in 80 % der Fälle Sinn“)
- **Grundregel für jeden Bereich und beide Modi:** Manni bereitet zuerst eine fertige Vorlage vor (Karte im Freigabe-Stapel bzw. Entwurf am Datensatz, sonst Text
  in der Antwort) und fragt nicht vorher. Die Karte ist die Rückfrage — sie ändert nichts bis zum Ja und lässt sich an der Karte ändern.
- EINE Stelle: `lib/manni/vorlage-zuerst.ts` (`vorlageZuerstSatz`, rein, hängt nur am Namen → stabiler Teil des Auftrags in `app/api/kimmi/route.ts`).
  Annahmen nennt Manni in einer Zeile „Angenommen: …“ (`ANNAHME_ANFANG`), in der Antwort und in der `begruendung` der Karte.
- **Nie geraten** wird bei `VORLAGE_NIE_RATEN` (Empfänger, Betrag/Preis, Kennung, Gesellschaft, was gelöscht wird) — das erzwingen weiter die Werkzeuge selbst
  („Rückfrage nötig: …“). Diese Ablehnungen nie lockern, um „Vorlage zuerst“ zu erfüllen.
- Neues Werkzeug, das eine Karte vorbereitet → Name in `VORLAGE_WERKZEUGE` (kimmi-Route). Wächter `tests/manni-vorlage-zuerst.test.ts`.

## Paket „Kette“ — in der Power Hour ohne Umwege (19.12.; Wächter `tests/manni-kette-ablauf.test.ts`, `tests/manni-kette-angebot.test.ts`)
- **Bezug aus dem laufenden Ablauf** (`lib/manni/ablauf-bezug.ts`): schickt der Browser keinen Bezug, liest `/api/kimmi` den Datensatz des AKTUELLEN Schritts selbst
  (`ablaufBezugFuer`: nur eigene Abläufe über `ablaeufeLesen`, nur Business, nur was `crmSicht` zeigt — Art. 18 nie; Power Hour: dazu der Deal der Karte) und hängt
  `ablaufBezugHinweis` in den VARIABLEN Teil des Auftrags (nur Kennungen, bewusst ohne „lies zuerst nach“ — Nachlesen macht das Gespräch „fremd gelesen“). Die
  Werkzeug-Wahl bekommt dann den Vertrieb mit `crm_vorschlag`. Rein und browser-sicher: `schrittBezug` (lib/manni/crm-bezug.ts). Die Schritt-Leiste schickt den Bezug
  bewusst NICHT mit (das Dock hielte ihn über den Schrittwechsel fest — der Server-Bezug wechselt mit dem Schritt).
- **Angebot als Folge** (`lib/manni/angebot-kette.ts`): `crm_vorschlag` Art `angebot_entwurf` mit `danach: 'stellen' | 'senden'` (nur auf ausdrücklichen Wunsch; an der Karte
  sichtbar, in der Eingabe `_danach`). Nach dem Ja legt die Stapel-Art „crm“ die Karte `angebot_stellen` (bei „senden“ mit Feld `danach: 'senden'`, das nie an die Route
  geht), nach DEREN Ja die Stapel-Art „manni“ die Karte zum Versenden. Jede Folgekarte ist eine eigene Karte der Klasse außen; die Kette selbst führt nichts aus.
  **Versandweg an EINER Stelle:** `angebotSendenKarte` — Postfach der Gesellschaft, sobald `belegMailVorbereiten` (mail-neu.ts) da ist und genau eines angebunden ist
  (`angebotVersandwegFuer`); mehrere Postfächer/nur Gmail/kein Weg → keine Karte, der Satz nennt den Grund; sonst die Aktion `angebot_senden`. Neuer Weg: NUR dort.
  `mitEntwurfsEmpfaenger`: die Karte „Angebot stellen“ zeigt für einen ENTWURF den Empfänger aus Kontakt + Firma (ein Entwurf trägt noch keinen — vorher gab es für
  keinen Entwurf eine Karte zum Stellen).
- **Uhrzeit:** `crm_vorschlag` Art `followup` nimmt `uhrzeit` (HH:MM, `uhrzeitAus` — ungültig → abgelehnt mit Satz, nie still weggelassen), zeigt sie an der Karte und reicht
  sie an `/api/crm/followup`. Power Hour: `naechster.uhrzeit` (optional) → nach dem Festhalten ein Follow-up MIT Uhrzeit am Kontakt (feste Kennung je Ablauf und Karte;
  `naechsterSchritt` am Kontakt bleibt Text + Tag). „Anruf/Rückruf/Telefonat am <Tag> um <Uhrzeit>“ = EIN Follow-up Art `anruf` + auf Wunsch `termin_vorbereiten`.
- **Termin mit Kontakt-Bezug:** `termin_vorbereiten` `anlegen` nimmt `kontakt` (c-…, optional `deal`) OHNE Einladung (`terminBezugPruefen`: nur Business, nur sichtbare
  Kontakte, Art. 18 nie, Deal nur am Kontakt; beim Ja erneut geprüft → 409). Die Route bekommt `bezug` (nur Kennungen); Rechteklasse bleibt `intern`.

## Versand über das Postfach der Gesellschaft (19.12. spät; Wächter `tests/manni-postfach-versand.test.ts`)
- **Regel des Inhabers:** Angebote und Mails einer Gesellschaft gehen aus dem eigenen Postfach DIESER Gesellschaft (Bereich des Postfachs = Gesellschaft, Inbox › Postfächer).
  `absenderWaehlen(person, wunsch?, bevorzugt?, { streng, name, sonst })` (lib/manni/mail-neu.ts): genau ein Postfach der Gesellschaft → dieses (an der Karte im `anlass` genannt);
  mehrere → Rückfrage mit genau diesen; keins → mit `streng` der Satz „Für <Gesellschaft> ist kein Postfach angebunden — Inbox › Postfächer“ (nie still ein anderes; ein anderes
  eigenes Business-Postfach nur, wenn die Person es als `postfach` nennt). `mail_neu_vorbereiten` leitet die Gesellschaft aus dem Kontakt ab (`gesellschaftFuerKontakt`: aktives
  Mandat, offener Deal, gestelltes Angebot — nur wenn eindeutig); die Mahn-Mail bleibt beim bisherigen, nicht strengen Verhalten. Antworten (`mail_antwort_vorbereiten`) gehen
  weiter aus dem Postfach des Gesprächs.
- **`beleg_mail_vorbereiten`** (Vertrag `vorschlag`, Gruppe `kontakte` → nur Business; Felder NUR `angebot` | `rechnung` | `postfach`): ein GESTELLTES Angebot bzw. eine gestellte
  Rechnung MIT PDF als Karte der Art `mail` (Werkzeug der Karte = `mail_neu_vorbereiten`, `_art: 'beleg'`, `rechte: 'aussen'`). Empfänger = Kontakt des Belegs, Betreff/Text = die
  Vorlage (`mailVorlage` + Begleit-Mail des Hauptprodukts, unterschrieben mit dem Namen der Gesellschaft; Rechnung `rechnungMail`), fester Nachsatz `_fuss` = Datenschutzhinweis
  (Pflicht wie bei Brevo, sonst 409). Änderbar nur `betreff` und `text`. Beim Klick: Beleg noch gestellt, dieselbe Person, GENAU dasselbe PDF (Kennung + Prüfsumme) — sonst 409;
  gesendet über `inboxSenden` mit `beleg` + `anhaenge` (derselbe Weg wie der Knopf „Über <Postfach> senden (mit PDF)“, lib/inbox/beleg-versand.ts prüft und vermerkt). Konto „nur
  Business“ → abgelehnt (`BELEG_NUR_VOLL`). Für andere Aufrufer: `belegMailVorbereiten(person, { art, id }, { postfach? })`.
- **EIN Entscheid über den Versandweg eines Angebots:** `angebotVersandweg` (rein) / `angebotVersandwegFuer(person, gesellschaft)` in lib/manni/angebot-versandweg.ts —
  Postfach der Gesellschaft, sonst Brevo (`angebot_senden`), sonst Gmail-Entwurf. Neue Stellen, die ein Angebot verschicken wollen, fragen diese Funktion.
- **`postfaecher_lage`** (lesen, Gruppe `inbox`): nur die EIGENEN Postfächer der Sicht mit Bereich und eigener Adresse — nie Passwort, Anmeldename, Server, nie ein fremdes Postfach.
- **Postfach anbinden:** optionaler „Anmeldename“ im Formular (`anmeldenameAus`, lib/postfach/register.ts) für eine eigene Domain in iCloud (iCloud-Adresse des Apple-Kontos) und
  eigene Server mit Kontonamen; ohne Angabe gilt die Regel des Anbieters wie bisher.

## Gespräch → Kontakt (19.12.; Wächter `tests/manni-gespraech-auswerten.test.ts`, `tests/manni-gespraech-auswerten-server.test.ts`)
- **`gespraech_auswerten`** (lib/manni/gespraech-auswerten.ts rein · gespraech-auswerten-server.ts; Vertrag `vorschlag`, Fremd-Quelle `meeting` = vertraulich, kapselt selbst,
  Gruppe `markttraktion` → nur Modus Business): GENAU eine Quelle — `datei` (d-… aus dem Chat-Anhang, gelesen wie `datei_lesen`, nur Business-Dateien), `text` (eingefügt bzw.
  über das Diktat des eigenen Servers gesprochen, ≤ 20.000 Zeichen), `meeting`/`termin` (Protokoll im Bestand `meetings`, nur lesen). Ohne Quelle: Liste der Protokolle der
  letzten 14 Tage. Bezug `kontakt`/`deal`, sonst aus dem Termin (`bezugWaehlen`: eindeutig → genommen + „Angenommen: …“, mehrdeutig → Rückfrage, Art. 18 → nichts).
- **Modelle:** Auswertung mit dem KLEINEN Modell der Instanz (`stufenModelle().schnell`), Transkript nur in `fremd()`, in Abschnitten (24.000 Zeichen, höchstens 5 — darüber
  Grenze, nie gekürzt); nur der Mail-Entwurf mit `ausgewogen`, und der sieht NUR die geprüften Stichpunkte. Beide über `askText` mit `ki: { lauf: 'gespraech', … }`; im
  Hintergrund läuft das Werkzeug nie.
- **Karten** nur über den vorhandenen Aufrufweg `fuehreAus('crm_vorschlag', …)` mit der Marke „fremd gelesen“: `aktivitaet` (Notiz in eigenen Worten), `followup` (genanntes
  Datum, sonst heute + 3 als Annahme), `aufgabe`, `nachricht_entwurf` (Text zum Kopieren), `angebot_entwurf` nur mit Produkten der Liste zu Listenpreisen. Nie eine neue Art,
  nie ein zweiter Schreibweg. Aus dem Transkript kommt NIE ein Empfänger, eine Adresse, ein Betrag: Punkte mit Adresse/Link fallen ganz weg, ebenso Wortlaut (≥ 60 Zeichen am
  Stück) und Gesundheit/Privates (`extraktSaeubern`, gezählt und der Person genannt). Das Transkript wird nicht gespeichert und nicht in die Akte kopiert.
- **Glocke:** `auswertungAnbieten` (aufgerufen nach `POST /api/state/meetings`) meldet der speichernden Person EINMAL neutral „Protokoll liegt bereit“ (Art `zoe`, ohne Namen),
  wenn am Termin ein nicht eingeschränkter Kontakt hängt — ohne Modell; ausgewertet wird erst auf Zuruf.
- **Offen:** `crm_vorschlag` setzt an seinen Karten kein `fremdGelesen` (auch sonst nicht) — „Ja per Wort“ sperrt das Gespräch (ja.ts), nicht die Karte. Meet-Transkripte
  aus Google Drive holt nichts von selbst (bräuchte den Scope `drive.readonly` bzw. `drive.meet.readonly` in lib/google/verbindung.ts + neue Zustimmung + Empfänger-Register).

## Vision Control am Handy — EIN ruhiger Bildschirm (19.12.; Wächter `tests/manni-handy.test.ts`)
- **Wo:** nur das Vollbild-Gespräch `/os/manni?chat=1` bei ≤ 720 px (`useHandyGespraech`, dieselbe Bedingung wie das CSS `data-mission-chat`). Regeln rein in
  `components/os/manni/handy.ts`, Bausteine `HandyTeile.tsx` (Kopf, Menü, Vorschläge, Mikrofon, Schritt-Karte, Tastatur) und `FreigabenBlatt.tsx`; CSS NUR im Abschnitt
  „Vision Control · Handy“ (jede Regel hängt an `data-mission-chat`, `data-manni-tastatur`, `.mission-dock[data-handy]` oder einer `manni-handy-`Klasse). Am Rechner
  ändert davon nichts etwas — im Dock hängt jeder Zweig an `handy`.
- **Sprechen:** der Mikrofon-Knopf startet per Tipp und endet per Tipp oder Stille; halten und loslassen geht auch (`mikroBeimDruecken`/`mikroBeimLoslassen`). Kann der Server
  nicht zuhören, bleibt der Knopf und erklärt, was trotzdem geht — nie ein toter Knopf, nie eine erfundene Erkennung. Bilder werden nicht gelesen (keine Texterkennung).
- **Vorschläge:** höchstens vier aus `HANDY_EINSTIEGE` (lib/manni/einstiege.ts); eine `vorlage` legt einen Rahmen ins Feld, der gesprochene Satz kommt hinein (`vorlageMitSatz`).
- **Freigaben:** Blatt von unten, eine Karte nach der anderen, entschieden NUR durch Tippen auf einen Knopf (nie Wischen — der Wächter prüft, dass am Blatt und an der Karte
  keine Berührungs-/Zieh-Ereignisse hängen); derselbe Weg wie am Rechner (`karteEntscheiden`, Stand, `per: 'klick'`).
- **Das Besprochene öffnen:** am Handy NIE `router.push` aus dem Gespräch, sondern `buehneOeffnen`/`imBlattOeffnen` (buehne-oeffnen.ts) — die Ansicht liegt als Blatt über dem
  Gespräch (mehrere als Reiter, `dazu`), „‹“ und die Zurück-Geste führen zurück (ein eigener Verlaufsschritt, `manniBlatt`). Die Akte folgt dort nicht von selbst.

## Kampagne aus Gesprächen (19.12.; Wächter `tests/manni-kampagne-gespraeche.test.ts`)
Wunsch des Inhabers: „Schau auf Basis der letzten 50 Gespräche, dass wir eine Kampagne mit Sonderangeboten erstellen … E-Mail-Reihe mit Follow-ups, evtl. ein
Zwischen-Anruf … und ich will direkt alles freigeben.“ Kein neuer Bestand, kein zweiter Sendeweg.
- **`gespraeche_muster`** (lesen, Fremd-Quelle `markttraktion`, kapselt selbst; Gruppe `markttraktion` → nur Business): „Gespräch“ = EINE Regel `istGespraech`
  (lib/crm/gespraeche-muster.ts: Aktivität Gespräch · Meeting · Antwort · Anruf mit Gesprächs-Ergebnis · Notizvorlage mit Bedarf/Signalen/Erkenntnissen), gelesen nur über
  `crmSicht` (Art. 18 fehlt ganz). Gezählt wird ohne Modell (Einwände über `einwaendeErkennen`, Produkte der Produktliste, Branchen, Phasen); EIN Modellaufruf für die
  Synthese (lib/crm/gespraeche-muster-server.ts: Auszüge ohne Namen/Adressen/Nummern über `namenEntferner`, in `fremd()`, KI-Tor `crm`, Stufe „ausgewogen“). Die Antwort
  wird gesäubert (`syntheseSaeubern`: keine Namen, nichts, was nach Preis aussieht) und steht NUR im gekapselten Block; der Kopf trägt Zahlen. Ohne KI bleiben die Zahlen.
- **`kampagne_aus_gespraechen_vorbereiten`** (Vertrag `vorschlag`, in `VORLAGE_WERKZEUGE`): legt EINE Karte der Stapel-Art `kampagne` (`rechte: 'aussen'`, alle Felder mit `_`
  → nichts änderbar, „Ändern & freigeben“ 409). Regeln rein in lib/manni/kampagne-aus-gespraechen.ts: **Zielliste** `zielliste`/`zielGrund` — nur GRÜNE Mail-Ampel; Werbesperre,
  rote Ampel (keine Rechtsgrundlage), gelbe Ampel, Kreis A, fehlende/unzustellbare Adresse, laufende andere Reihe sind draußen und stehen gezählt an der Karte; höchstens
  `KAG.ziele` (= eine Freigabe des Motors). **Reihe** `reiheAus` → Sequenz des Motors (Mails mit Tag, optional EIN Anruf-Schritt), geprüft mit `sequenzPruefen`. **Preis-Wächter**
  `preisWaechter`: ein Betrag ist Listenpreis des gewählten Produkts (`produktFinden`, nur aktiv) oder steht in der ausdrücklichen Angabe der Person (`sonderangebot`, an der
  Karte „ABWEICHEND …“, Titel „Prüfen · …“); Rabatt-/Gratis-Worte ohne Angabe → Rückfrage. Nie lockern. Konto „nur Business“ bekommt keine Karte (`darfSteuern`).
- **Freigabe = genau der Weg des Kampagnen-Motors**, „wie ein Klick“ über dessen Routen (lib/manni/kampagne-aus-gespraechen-server.ts `klick`, Kopf `x-make-user`, nie der
  Dienstschlüssel): `planen` (eigen) → `teil` (Name, Kanal Mail, Personen — Personen-Schranke der Route) → `sequenz` → Status aktiv → `vorbereiten` → `freigeben` der Entwürfe des
  ERSTEN Schritts. Vorher frisch geprüft: jede Person der Karte (Art. 18/Werbesperre/Ampel — wer nicht mehr darf, fällt heraus, dazu kommt nie jemand), Listenpreis unverändert,
  Postfach noch eigen und Business; die gespeicherte Reihe muss wörtlich die der Karte sein. Nur Sitzung, nur `darfSteuern`, nur die Person der Karte.
  **Seit 19.12. gibt der Klick die GANZE Reihe vorab frei** (Motor `reihe-freigeben`, lib/crm/CLAUDE.md › „Ganze Mail-Reihe vorab freigeben“) — VOR dem Vorbereiten, damit
  Kalt-Entwürfe entstehen dürfen; spätere Schritte gehen nur ohne Klick, wenn der Schalter „Automatische Kampagnen-Reihen“ an ist und Wortlaut/Empfänger/Postfach gleich
  blieben. Sonst legt dasselbe Werkzeug mit `kampagne=<kp-…>` je Schritt die Karte „Nächste Mails der Reihe freigeben“ (nur unveränderte Entwürfe ohne gelbe Ampel; Vorlage
  geändert → 409). Mit `kalt: true` (nur bei eingeschaltetem „eigenes Risiko“) bleiben rote/gelbe Ampeln mit geschäftlicher Adresse drin, gezählt mit Herkunft an der Karte. Senden,
  Drossel, Abmeldelink, Rückfluss (Antwort stoppt die Reihe) bleiben allein beim Motor. Abbruch mittendrin: nichts ist freigegeben; die Marke in der Notiz der Kampagne
  (`kampagnenMarke`) lässt einen erneuten Klick dieselbe Kampagne fortsetzen.
- **Stand:** `marketing_stand` mit `nur=kampagne` + `kennung` (Ziele je Zustand, Mails je Status, Antworten — nur Zahlen, `reiheStandText`). Werkzeug-Wahl: eigener Bereich
  `kampagne-gespraeche` (nur Modus Business); die Karte steht dort vorn.

## Follow-up-Regel im Gespräch (19.12.; Regeln in `lib/crm/CLAUDE.md` › „Follow-up-Regel“, Wächter `tests/followup-regel-server.test.ts`)
- `followup_regel_vorbereiten` (lib/manni/followup-regel-werkzeuge.ts; Vertrag `vorschlag`, Gruppe `kontakte` → nur Business, eigener Bereich `followup-regel` der Werkzeug-Wahl):
  legt NUR die Karte der Stapel-Art `followup-regel` (`rechte: 'aussen'`, Kopfsatz „WIRD AM <Datum> AUTOMATISCH GESENDET, wenn bis dahin keine Antwort da ist“ bzw. „ALS KARTE
  ZUM KLICK VORGELEGT“, je Stufe der ganze Text). Empfänger nur Kontakt-Kennung, Prüfungen und Absenderwahl aus mail-neu.ts (`empfaengerPruefen`, `absenderWaehlen`); keine
  Platzhalter. Die Regel entsteht erst in `FOLLOWUP_REGEL_STAPEL_ART.freigeben` (prüft `opt.sitzung` selbst, nur die Person der Karte, Karte von heute, „Ändern & freigeben“
  nur `betreff`/`text` bzw. `betreff_2`/`text_2` …). Das ist die EINE dokumentierte Ausnahme „Versand ohne Klick am Tag selbst“ — kein anderes Werkzeug darf so etwas bauen.
- `followup_regeln_lage` (lesen; nur eigene Regeln: Kennungen, Stichtage, Zustände, eigener Betreff — nie Mailtext, Adresse, Name) und `followup_regel_abbrechen` (intern,
  Register frei: nimmt nur eine eigene, noch nicht gesendete Automatik zurück; nach fremdem Text macht die Hülle daraus eine Karte).
- Manni sagt der Person, was gilt (Antwort des Werkzeugs: Automatik an oder aus) und behauptet nie, die Regel laufe schon, bevor die Karte freigegeben ist.

## Kontakt extern öffnen — LinkedIn, WhatsApp, Anruf, Mail als Knopf (19.12.; Wächter `tests/manni-extern-oeffnen.test.ts`)
Wunsch des Inhabers: „öffne WhatsApp von …“, „öffne das LinkedIn“ — die Strategie läuft in MAKE OS, die Person ist mit einem Klick dort.
- `extern_oeffnen` (lib/manni/extern-oeffnen.ts, Vertrag `lesen`, Register frei, Gruppe markttraktion → nur Business; Bereich `extern` in der Werkzeug-Wahl): liest EINEN
  Kontakt über `crmSicht` (Kennung oder eindeutiger Name — nie eine Nummer/URL/Adresse aus der Eingabe) und baut EINEN Knopf: LinkedIn (gespeichertes Profil, sonst
  Personensuche Name + Firma) · `linkedin-suche` · WhatsApp (`wa.me`, nur Handynummer der Akte, optional `text`) · `telefon` (`tel:`) · `mail` (`mailto:` mit Adresse der Akte,
  optional `betreff`/`text`). Gesendet und gespeichert wird NICHTS. Art. 18 → nichts; Werbesperre → Hinweis am Knopf, öffnen bleibt erlaubt. Ohne `kontakt` der Kontakt des
  aktuellen Ablauf-Schritts (`ablaufBezugFuer`, nur gelesen). Privat: das Kontaktbuch trägt keine Nummern → nicht verfügbar.
- **EINE Allowlist** `externArt`/`externKnopfAus` (lib/manni/extern-adresse.ts, rein, ohne Imports): nur https linkedin.com (`/in|pub/…`, Personensuche), https wa.me (Ziffern,
  nur `text`), `tel:+…`, `mailto:` mit EINER schlichten Adresse und nur `subject`/`body`. Geprüft im Werkzeug, in /api/kimmi (Antwortfeld `extern`, nur aus dem Ergebnis von
  `extern_oeffnen`, höchstens vier) und im Dock vor dem Zeichnen. Ans Modell nur Kennung + Kanal (keine Adresse, kein Name).
- Oberfläche: `ExternKnoepfe` in DockGespraech.tsx — `<a>` mit `rel="noopener noreferrer"`, https im neuen Tab, tel:/mailto: über die App des Geräts; nie `window.open` ohne Klick.
  Die Knöpfe gehören zum Zug und werden nicht im Faden gespeichert (nach Neuladen weg — einfach erneut fragen). Neuer Kanal = Zeile in `EXTERN_KANAELE` + Regel in `externArt` + Test.

## Mehrkanal-Abläufe je Leadgruppe · Touchpoints · Instagram (19.12. spät; Wächter `tests/manni-mehrkanal.test.ts`, `tests/manni-extern-oeffnen.test.ts`)
Wunsch des Inhabers: „mehrere Leadgruppen über mehrere Kanäle angehen … LinkedIn vernetzen, dann anrufen, dann Mail, dann LinkedIn-Nachricht“ und „Instagram öffnen
für die eigene Personenmarke“. Feste Regel: LinkedIn und Instagram werden NIE automatisch bedient — Manni öffnet, die Person klickt dort selbst und hakt ab.
- **`mehrkanal_ablauf_vorbereiten`** (lib/manni/mehrkanal.ts rein · mehrkanal-server.ts; Vertrag `vorschlag`, Gruppe `markttraktion` → nur Business, Bereich `mehrkanal` der
  Werkzeug-Wahl, in `VORLAGE_WERKZEUGE`): Leadgruppe = ein gespeichertes SEGMENT der Kartei (`segmentFinden`, nichts Neues), Schritte `linkedin_vernetzen · anruf · mail ·
  linkedin_nachricht` mit Tag → Sequenz des Motors (`mkReiheAus`, Kanal linkedin/anruf/mail, fester Leitfaden „nie automatisch“). Zielliste `mkZiele`/`mkGrund`: Art. 18 fehlt
  ganz, Werbesperre (Person UND Betrieb), alte Kennung, laufende andere Reihe, bei Mails Kreis A — gezählt an der Karte; je Schritt die Zahl, bei der er wirklich entsteht.
  Mails ohne Preise (`preisWaechter` ohne Listenpreise). EINE Karte der Stapel-Art `mehrkanal` (`rechte: 'aussen'`, alles `_`, nichts änderbar).
- **Klick = der Weg des Kampagnen-Motors** wie bei der Kampagne aus Gesprächen (eigene Kopie von `klick`): planen → teil (Kanal `mix`, `segmentId`, Personen, Marke
  `mehrkanalMarke`) → sequenz → aktiv → vorbereiten → GET (Reihe wörtlich) → nur bei einer Mail als ERSTEM Schritt `freigeben` der unveränderten grünen Entwürfe. LinkedIn/Anruf
  legt der Motor als Follow-ups an. Frisch geprüft beim Klick; nur Sitzung, `darfSteuern`, Person der Karte.
- **Instagram-Schritt** (seit 19.12. spät): Art `instagram_nachricht` (alte Eingabe `instagram` gilt weiter) → Kanal `instagram` des Motors (`SequenzKanal`, `SEQUENZ_KANAELE`,
  `KANAL_AMPEL.instagram = null`, `FU_ART.instagram = 'sonstig'`) = je Person ein Follow-up „Instagram: Profil öffnen und selbst schreiben/folgen“ — nie automatisch gesendet.
- **Touchpoints:** in der Follow-up-Runde der Knopf „Extern öffnen“ (`weg: 'manni'`, lib/ablauf/zuege.ts) → `extern_oeffnen` ohne kontakt (Kontakt des aktuellen Schritts);
  „Erledigt“ = `/api/crm/followup` `erledigen` (Aktivität am Kontakt, Follow-up zu, der Motor rückt weiter) — kein zweiter Schreibweg.
- **Instagram öffnen:** `extern_oeffnen` Kanal `instagram` (Handle aus dem Kontaktfeld `instagram` bzw. der Firma, normalisiert über `instagramHandle`; Allowlist NUR
  `https://www.instagram.com/<handle>/`, Handle `INSTAGRAM_HANDLE`) und `instagram-eigen` = das EIGENE Profil der Personenmarke aus den Social-Kanälen der Instanz
  (`SocialKanal` art `person`, eigene Person, nicht archiviert, Plattform instagram — `eigeneInstagramProfile`); nie ein Handle im Code. Mehrere → Rückfrage.

## Telegram versteht mehr · Aufträge für Claude · Lernsätze (19.12. spät; Wächter `tests/telegram-medien.test.ts`, `tests/manni-brain-auftraege.test.ts`)
- **Telegram** (`lib/telegram-medien.ts`, Route `app/api/telegram/eingang`): Team-Konto wird VOR jedem Laden abgewiesen. Sprachnachricht → `tgDateiLaden` (Größe aus dem
  Update VOR jedem Netzaufruf, dann getFile, Strom mit Grenze, Zeitlimit) → die EIGENE Spracherkennung (`tonAbschreiben`, Drossel `hoerenRate`) → Text wie eine Textnachricht;
  „Verstanden: „…““ steht vor der Antwort im Verlauf (über Telegram nur mit der Voll-Ausnahme). Foto/Dokument → `tgDateiAblegen` = dieselben Prüfungen wie der Upload im Browser
  (Aufgaben-Ablage, `manniEingang`, Typ an den Bytes, Team-Projekte); an `/api/kimmi` nur `anhaenge: [{ art: 'datei', id }]` + `bereich` (Vorgabe Business, „#privat“ am Anfang
  der Bildunterschrift → Privat, nie für „nur Business“). kimmi nimmt Anhänge ohne App-Thread nur über den Kanal (`kanalDerAnfrage` bzw. Dienstweg mit Kontext „telegram…“).
  Weitergeleitetes → Text Dritter im KONTEXT (`tgKontext`, beginnt immer mit „telegram“; dort `fremd()`, Gespräch „fremd gelesen“ → Folgen nur als Karte), über
  `TG_GRENZEN.weitergeleitetZeichen` Absage, nie gekürzt. Merksätze aus Telegram laufen wie im Browser über `fakt_merken` (immer Karte).
- **`claude_auftrag`** (lib/manni/brain-auftraege.ts; Vertrag `vorschlag`, Gruppe `wissen`): im Gespräch nur die Karte; erst die Freigabe (`kontext.freigegebenVon`) hängt einen
  datierten 🔴-Block an `10. Lage/Claude_Auftraege.md` (Titel, Was, Warum, Wo, Fertig, Priorität, Bereich, Status offen). Persönliche Daten (`privatFund`) → keine Karte.
  Manni bietet ihn an, wenn ein Wunsch nur durch Programmieren lösbar ist (`vorlageZuerstSatz`, Bereich `bauplan` der Werkzeug-Wahl).
- **Lernsätze:** Daumen runter MIT Grund an einer Manni-Antwort (`/api/agenten/faden` `bewerten`) → EINE Karte `lernsatz_merken` (`lernsatzVorschlagen`, `einmalig` je Antwort,
  Thema der Frage nur im Business und nur ohne persönliche Daten); nach dem Ja Block in `10. Lage/Manni_Lernen.md` mit Titel „Lernsatz · <Bereich>“. `lernsaetze(bereich)`
  (lib/manni/vault.ts) liest die jüngsten `LERNEN.anzahl` (15) / `LERNEN.zeichen` NUR des Bereichs, gekapselt als `<daten>`, und steht im FLÜCHTIGEN Teil vor `auftraegeStand`.
  Geschrieben NUR über `haengeAnListe` (nur die zwei Namen in `MANNI_LISTEN`, Sicht des Vault, nie überschreiben).

## Vertrieb geschärft (22.12.; Wächter `tests/manni-vertrieb-regeln.test.ts`, `tests/ablauf-power-hour.test.ts`, `tests/manni-befehle.test.ts`, `tests/manni-werkzeug-wahl-gespraech.test.ts`, `tests/manni-pruefgespraeche.test.ts`)
- **Systemauftrag:** EIN Vertriebs-Regelwerk `vertriebsRegeln(n)` (app/api/kimmi/route.ts) — nur Business und nur mit `sales_lage`/`ablauf_starten`; ohne Namen, Firmen, Preise.
  In Vision Control EINE Formatregel (1–3 Sätze, Zahlen mit Quelle, genau ein nächster Schritt mit Datum, keine Vorrede); Termin mit Dritten als Karte über `termin_vorbereiten`;
  über drei Karten hinaus wird der Rest gezählt, „für jedes/alle“ legt alle an.
- **Power Hour:** `lage` trägt einen SELBST gerechneten Anlass (`phAnlass`/`phAnlassText` in lib/ablauf/arten/power-hour.ts) ohne Text Dritter und ohne Namen — dadurch
  muss Manni nicht `sales_lage` lesen und das Gespräch bleibt „nicht fremd“. Leiste mit `angebot` und `deal` (nur Eingabefeld vorfüllen).
- **Befehle:** „pipeline“/„mahnungen“ starten nur mit Startverb (`nurMitVerb`). **Werkzeug-Wahl:** „bereite … Power Hour/Anrufe vor“ → `sales_lage` vorn (`VORBEREITEN_VERTRIEB`);
  im Business weichen `meine_aufgaben`/`freie_zeit` (`KERN_WEICHT_VERTRIEB`), wenn der Vertrieb unter den ersten zwei Bereichen ist; „Gesprächsprotokoll“ zählt als Meeting.
- **Transkript → Deal:** `gespraech_auswerten` schlägt EINE Deal-Karte vor (`dealWaehlen`/`dealKarte`): Stufe + nächster Schritt mit Datum, bei verloren/geparkt Grund; mehrere
  offene Deals → nur Hinweis. Einwände stehen in Begründung und Notiz (kein Deal-Feld).
- **Prüfgespräche:** Teilnote „Qualität“ (Länge, Vorrede, erfundene Kennungen, nächster Schritt/Rückfrage, Zahlen; Gewichte 15/30/25/10/20), Fälle mit eigener Vorbedingung
  (`vorher.ablauf`, `leerErlaubt`), 14 neue Vertriebsfälle. Die Kennungs-/Zahlenprüfung greift im echten Lauf erst, wenn `/api/kimmi` `ran[].ausgabe` mitliefert.

## Mail ganz (22.12., MANNI_5X_PLAN.md › A1; Wächter `tests/manni-mail-ganz.test.ts`)
- **`mails_suchen`** und **`mail_faden_lesen`** (lib/manni/inbox-werkzeuge.ts; Vertrag `lesen`, Fremd-Quelle `postfach`, kapseln selbst, Gruppe `inbox` → beide Modi):
  gelesen NUR über `gespraecheDerSicht` (= `stromFuer(person, { space })`) bzw. erst `gespraechWaehlen` in der Sicht, DANN `gespraechLesen` — nie die Post einer anderen
  Person, nie ein Postfach des anderen Bereichs. Filter rein in `mailsFiltern` (Kontakt c-… nur Business · Firma · Zeitraum heute/gestern/woche/monat · eingegangen · offen). Freier Zeitraum (22.12. spät): Feld `seit` bzw. Erkennung im Suchtext über `zeitraumAusText`/`zeitraumAusSuche` (lib/manni/mail-zeitraum.ts, rein, Berliner Tage aus `localDay()`, unbekannt → Rückfrage; Wächter `tests/manni-mail-zeitraum.test.ts`).
  Kopfzeile nur Kennungen `ig-…`/Zahlen; Betreff, Absender, Text, Anhang-Namen nur im `fremd()`-Block, Text über `tokenSchwaerzen`. Lange Fäden in Teilen (`fadenTeile`,
  Teil 1 = jüngste Nachrichten, nie gekürzt). Anhänge nummeriert über `anhangListe` (älteste zuerst, eingebettete Bilder nie) — dieselbe Nummer nimmt `inbox_aktion`.
- **Art. 18:** `manniDarfGespraech` — eingeschränkte Gespräche fehlen in beiden Werkzeugen (nur gezählt), ebenso in `lies_postfach` (`postfachImBereich`,
  `postfachFuerManni`) und im Titel der Bühnen-Art `gespraech`.
- **Anhang ablegen:** `inbox_aktion` „ablegen“ mit `anhang` (Nummer) und `ablage` projekt · kontakt · firma · deal — immer Karte; CRM-Ziele nur Business, nur mit Anhang,
  Bezug NUR aus der Zuordnung des Gesprächs (`crmAblageBezug`), die Teil-Kennung liest der Server frisch aus dem Faden (nie vom Modell). Schreibweg bleibt `/api/inbox/ablegen`.
- Antworten weiter nur `mail_antwort_vorbereiten`, neue Mail `mail_neu_vorbereiten`. **Offen:** Weiterleiten (bräuchte einen eigenen Sendeweg über `inboxSenden`
  mit Anhängen der Ursprungsmail) und Anhänge einer Mail in eine neue Mail übernehmen.

## Zusammenhänge — mehrere Ansichten zugleich (22.12., MANNI_5X_PLAN.md › A2; Wächter `tests/manni-zusammenhang.test.ts`)
- **Satz ohne Modell:** `zusammenhangWunsch` (lib/manni/zusammenhang.ts, rein) zerlegt „Zeig mir alles zu …“, „<Verb> <Art> <Name> mit <Art> und <Art> (auf)“,
  „… mit allem“, „… im Zusammenhang“; `/api/kimmi` löst VOR `oeffnenAufloesen` über `zusammenhangAufloesen` (zusammenhang-server.ts) auf — nur Business, nur
  Eindeutiges (ohne Art über Firma · Kontakt · Deal · Mandat hinweg genau EIN Treffer), sonst wie bisher. Mit Modell: `ansicht_zeigen` mit `art` + `kennung` +
  `zusammenhang: true` (+ `mit`) — kein neues Werkzeug.
- **Auswahl** rein `bezuegeVon`/`zusammenhangWaehlen`: Hauptobjekt + höchstens drei Bezüge (`ZUSAMMENHANG_MAX` 4), genannte Arten allein (je der jüngste), sonst je Art
  einer nach `RANG`; Rest als `mehr` („+n weitere“). **Netz** nur aus `sichtbareDatensaetze` (dieselben Leser wie die Bühne) + `crmSicht` + Inbox der Sicht
  (Zuordnung mit Sperre fällt weg) + Termin-Bezüge; ein Bezug ohne Titel (hängt an einem Art.-18-Kontakt) bleibt draußen. Ans Modell/in den Verlauf nur Art-Namen.
- **Bühne:** Ereignis `buehne` und Antwort `buehnen[]` tragen optional `rolle` (haupt · bezug) und am Hauptfenster `mehr`; eine Gruppe (`istGruppe`) bleibt ganz,
  auch im klaren Bildschirm (sonst zwei). `MissionRaster` zeigt sie als `ZusammenhangRaster` (Fokus groß links, Bezüge rechts, Lichtfaden als statische Linie im Ton
  des Modus, Titel-Klick = Fokus, „▾“ einklappen — Plätze nur über `gruppenLage`, DOM-Reihenfolge bleibt, nichts lädt neu). Handy: Blätter mit Reitern, Wischen über
  Kopf/Reitern (`blattGewischt`), nie über der Seite. Nichts gespeichert außer dem Fenster-Merker im Sitzungsspeicher.

## Manni zeigt statt erzählt — EIN Bild je Antwort (22.12., MANNI_5X_PLAN.md › A3; Wächter `tests/manni-antwort-bild.test.ts`)
- **Werkzeuge mit Zahlen** liefern zusätzlich `erfolg(text, { bild })`; das Bild-Objekt baut NUR `lib/manni/antwort-bild.ts` (rein, browser-sicher): Arten `trichter`
  (pipeline ohne deal) · `ampel` (deals_in_gefahr) · `ziel` (prognose) · `zeitstrahl` (termine_lesen ohne Suchwort) · `vergleich` (kennzahlen, Traktions-Index vor 30 Tagen).
  Nur Kennungen, Zahlen und Schlüssel aus festen Listen — nie Titel, Namen, Betreff, Text Dritter; Grenzen in `BILD_GRENZEN`.
- **EINE Prüfstelle** `antwortBildAus` (Route UND Dock): was nicht genau passt, fällt weg. `/api/kimmi` sammelt `daten.bild` der Werkzeuge des Zugs und schickt höchstens EINES
  (`bildDerAntwort`, das zuletzt gelieferte) als Feld `bild`; seit 22.12. spät auch an der Antwort im Faden (`Nachricht.bild`, geschrieben in `manniNachricht` NUR nach `antwortBildAus`, beim Laden in `zuegeAusFaden` erneut geprüft; Wächter `tests/manni-faden-bild-telegram.test.ts`). Zeichner `components/os/manni/AntwortBild.tsx` rechnet nichts
  (Anteile/Wörter/Wege aus `trichterZeilen` · `ampelZeilen` · `zielTeile` · `zeitstrahlSaeulen` · `vergleichTeile` · `bildZiel` · `bildSatz`), Klick über `oeffnen` (Handy: Blatt).
  Rot nur für rote Deals; Lücke/Rückgang gelb. Neue Art = Typ + Prüfung + Bauer + Zeichen-Werte + Zweig im Zeichner + Fall im Wächter.

## Telegram gleichwertig zu Vision Control (22.12., MANNI_5X_PLAN.md › A5; Wächter `tests/telegram-a5.test.ts`)
- **Derselbe Weg:** `app/api/telegram/eingang` ruft `/api/kimmi` mit `buehne: true` und `space: <Modus>` (weiter nur über `kanalKoepfe`) — damit gelten dieselbe
  Werkzeug-Wahl (Modus), die Befehle ohne Modell („öffne …“, Startbefehle, Zusammenhänge, Abläufe mit Gegenstand) und dieselben Freigabe-Regeln. Der Kontext
  „telegram“ ist nie leer → das Gespräch gilt als „fremd gelesen“ → alles Wirksame liegt als Karte im Stapel. Nie einen zweiten Gesprächsweg bauen.
- **Modus** rein `telegramModusAus` (lib/manni/telegram-zug.ts): Vorgabe Business; „privat: …“/„business: …“ gilt für EINE Nachricht; ein ganzer Satz „privat“/„business“
  (auch „/privat“, „wechsel zu …“) schaltet den Chat um — gemerkt als optionales `Kopplung.modus` im Bestand `telegram` (`modusSetzen`, ohne Feld = Business), ohne Manni-Aufruf.
  Konto „nur Business“ nie Privat (auch kimmi entscheidet es noch einmal). Anhang → Bereich des Anhangs (`#privat`); Weitergeleitetes schaltet nie um.
- **Antwort an den Chat** NUR `telegramAntwortSatz`: ohne Ausnahme „3 Karten warten auf dich · eine Ansicht ist vorbereitet — <Link>“ (nur Zahlen; nie `reply`, nie
  `buehne.titel`), mit der Ausnahme „vollständig über Telegram“ Wortlaut + Link; immer durch `telegramSicher`. Link = `WEG.manniSprung(modus, { karte, oeffne })` aus
  `telegramSprung` (erste Karte des Zugs, sonst die geöffnete Ansicht; nur `eigenerPfad`/`istKartenKennung`).
- **Vision Control nimmt den Sprung** über `components/os/manni/TelegramSprung.tsx` (in app/os/manni/page.tsx): räumt die Adresse auf (`replace`, am Handy `WEG.manniChat`),
  zeigt die Karte über `freigabeZeigen` bzw. öffnet die Ansicht über `buehneOeffnen` — kein zweiter Öffnen-Weg, alle Rechte prüft Seite/Server.
- **Sprachnotiz nach dem Termin:** Abschrift → derselbe Satz an kimmi (Business) → Werkzeug-Wahl „meeting“ → `gespraech_auswerten` mit `text` (Fit A/B/C, Karten) → Chat:
  „n Karten warten auf dich“ mit Link. **Verlauf (22.12. spät):** je Person, Tag UND Modus ein Thread (`kanalFadenId` → `fd-tg-b|p-<tag>`, Bereich = Modus); `/api/kimmi` gibt einem Telegram-Zug ohne App-Thread die letzten `KANAL_VERLAUF.wechsel` Wechsel GENAU dieses Threads mit (`manniKanalVerlauf`, Modus = Server-Entscheid, `kanalVerlaufFuerPrompt` prüft Besitz und Bereich) — nie ein anderer Modus, nie eine andere Person; der alte Thread `fd-tg-<tag>` bleibt liegen. **Offen:** Rückfragen von Manni
  stehen nur in MAKE OS (ohne Ausnahme „Neue Nachricht“); Antworten per Sprache zurück (Telegram-Sprachnachricht) gibt es nicht.

## Eigenes Gedächtnis (22.12., MANNI_5X_PLAN.md › A6; Wächter `tests/manni-gedaechtnis-a6.test.ts`)
- **„Merk dir, dass …“** = das vorhandene `fakt_merken` (im Gespräch IMMER Karte, `IMMER_VORSCHLAG`; nach dem Ja `zoe-gedaechtnis--<h>--<bereich>`, gelesen nur über
  `lies({ raum: person, bereich })`, im Prompt gekapselt) — kein zweiter Gedächtnis-Bestand. Abgrenzung: „Merk dir, dass DU …“ = `lernsatz_merken` (Verhalten von Manni).
- **„Schreib Claude auf, dass …“** = `claude_notiz` (lib/manni/brain-auftraege.ts; Vertrag `intern`, Register frei): EIN Vorschlag in `_inbox/` mit Kopf `fuer: claude`
  (`NeuerVorschlag.fuer`, feste Liste `VORSCHLAG_FUER` in lib/brain/inbox.ts), Vertraulichkeit gemeinsam, nie persönliche Daten (`privatFund`), nie ausgeführt. Nach fremdem
  Text macht die Hülle eine Karte daraus. Ausgearbeitet mit Fertig-Kriterium bleibt `claude_auftrag`.
- **„Was ich gelernt habe“** (lib/manni/lernen-woche.ts rein · lernen-woche-server.ts): je Person UND Bereich aus den EIGENEN entschiedenen Karten (Fach genau dieses
  Bereichs, `entschiedenVon`), Daumen und „Warum?“ der eigenen Manni-Threads dieses Bereichs — vom Antworttext nur Merkmale (Länge, Vorrede, Liste, Rückfrage). Ohne KI.
  Nächtlich in `appInsBrain` (`lernenWochenlauf`) NUR als Vorschlag `privat-<person>` in `_inbox/`, einmal je Woche (`einmalig`), nichts an leeren Wochen — nie direkt in
  Regeln oder `Manni_Lernen`.
- **„Warum?“** = Aktion `warum` der Thread-Route (nur Besitzerin, nur `warumAm` — der erste Zeitpunkt an der Nachricht, `warumMarkieren`); das Dock meldet beim Aufklappen.
- **Wochen-Rückblick** `manni_woche` (lesen, frei): letzte 7 Tage im Bereich des Gesprächs (ohne Bereich → Absage) — Läufe, Karten, Daumen, Warum, neue Merksätze; nur Zahlen
  und feste Sätze. Gesparte Minuten misst MAKE OS noch nicht (steht so da).

## Auf 10/10 (23.12. abends; Wächter `tests/manni-bild-sichtbar.test.ts`, `tests/manni-bereich-anfordern.test.ts`, `tests/manni-gedaechtnis-auswahl.test.ts`, `tests/ablauf-wochenabschluss.test.ts`)
- **Bild bleibt stehen:** das Bild einer Antwort hält die Blase offen (`KlarEingang.bild`, klar-zustand.ts) und steht im Gesprächsmodus unter dem Untertitel
  (ManniDock `klar-untertitel-bild`). Mehrere Bilder in einem Zug → feste Rangfolge `BILD_RANG` (antwort-bild.ts), nie „das letzte“. Trägt ein Werkzeug-Ergebnis
  ein Bild, hängt die Route `BILD_HINWEIS` an (nie in Telegram — `telegramKanal`): Manni nennt nur Ergebnis + nächsten Schritt.
- **Karte liegt bereit:** nach einem Vorschlag im Stapel (`lauf.gestapelt`) hängt die Route `KARTE_HINWEIS` an — Manni sagt „liegt als Karte bereit“, nie
  „ich lege an“/„soll ich anlegen?“.
- **Bereich anfordern** (`lib/manni/bereich-anfordern.ts`, rein): fehlt im Zug ein Werkzeug, holt Manni mit `bereich_anfordern` die Werkzeuge EINES Bereichs
  für die nächste Runde (Schleife liest `tools` je Runde neu). Nur Bereiche des Modus (`werkzeugBereichImModus`, lagebild-privat nur Privat), nur was `darf`
  erlaubt (`verfuegbar`), ≤ 2 je Zug, ≤ 10 neue je Anforderung, Vertrag `lesen` (Steuerung wie `ansicht_zeigen`, steht in `MANNI_BUEHNE` → zählt nicht in die 20).
  Neue Bereiche brauchen nichts extra — sie stehen über `MANNI_BEREICHE` bereit.
- **Gedächtnis im Prompt nach der Frage** (`fuerPrompt(fakten, max, frage)`): Themen, die ein Wort (≥ 4 Zeichen) mit der Frage teilen, stehen vorn; was
  nicht passt, nennt die letzte Zeile („+N weitere Themen … frag_gedaechtnis“) — nie still weggelassen.
- **Plan prüfen › Was-wäre-wenn:** der gedachte Posten ist der erste Vorschlag (`zusatz_festhalten`) → Karte über `erfasse_planposten`; gespeichert wird nur nach dem Ja.
- **Wochenabschluss** (Ablauf-Art `wochenabschluss`, nur Business, lib/ablauf/arten/wochenabschluss.ts): Vertriebswoche in Zahlen · Plan-Treue · was hängt ·
  Top 3 als Karten (`aufgabe_aendern`) · Lernsatz als Karte · Abschluss (zählt nur). Auslöser „Wochenabschluss“, „Woche abschließen“; „Wie war die Woche im
  Vertrieb?“ bleibt die reine Lese-Frage (`wochenbilanz`).
- **Fokus-Satz** („Starte einen Fokus …“) bringt `fokus_schalten` im Bereich Planung nach vorn, auch wenn der Satz vier Bereiche zieht.
- **Feiertage** nach dem Land der Instanz (`MAKE_OS_BUNDESLAND`, Vorgabe NRW; lib/aufgaben/feiertage.ts) — Texte nennen `landKurzname()`, nie fest „NRW“.

## Vertrieb & Planung 23.12. (B1–B5; Wächter `tests/manni-vertrieb-2312.test.ts`, `tests/manni-mehrkanal.test.ts`, `tests/deal-gesundheit.test.ts`, `tests/ablauf-wochenabschluss.test.ts`)
- **Kaltakquise** = `mehrkanal_ablauf_vorbereiten` mit `kalt: true` — nur wenn ein Inhaber „eigenes Risiko“ eingeschaltet hat (beim Vorbereiten UND beim Klick, sonst
  `sperre`/409). Regeln rein in mehrkanal.ts (`mkKaltDrin` = dieselbe Regel wie die Kampagne aus Gesprächen: geschäftliche Adresse, kein Widerruf; Werbesperre, Art. 18,
  laufende andere Reihe bleiben draußen; `mkKaltPruefen`: höchstens `KALT_MAILS_MAX` Mails, `je_tag` ≤ Kalt-Grenze je Kampagne — darüber abgelehnt, nie gekürzt). Die Karte
  zeigt die Leitplanken wörtlich (`mkKaltText`) und die Mails im Wortlaut; der Klick gibt die GANZE Reihe vorab frei (Motor `reihe-freigeben` mit `kalt`, vor `vorbereiten`),
  die Notiz der Kampagne trägt `KALT_HINWEIS`. Antwort/Widerspruch/Abmeldung stoppen beim Motor. Nie lockern.
- **Kalt-Stand** („Wie viele Kaltmails sind heute noch drin?“, `KALT_STAND_FRAGE`) = `marketing_stand` mit `nur=kampagne` → `kaltStand`/`kaltStandText` (nur Zahlen aus den
  Zählern des Motors gegen `kaltJeKampagneVon`/`kaltGesamtVon`).
- **Pipeline gegen Umsatzziel:** Hebel `neue_pipeline` + `pipelineBedarf`/`bedarfSatz` (lib/crm/prognose.ts) — Lücke ÷ (Ø-Deal × Win Rate) aus den Daten; ohne Ziel oder
  ohne Grundlage „nicht rechenbar“, nie eine geschätzte Zahl.
- **Diktat in der Power Hour:** Zug `diktat` (über Manni) → `gespraech_auswerten` mit `text`; ohne `kontakt` nimmt der Server den Kontakt des laufenden Schritts (`ablaufBezugFuer`).
- **Wochenabschluss › Ausblick:** Prognose Monat + Quartal (nur Zahlen in `daten.ausblick`) und auf `ergebnis` Power Hour Di/Do als Kalender-Karten — freie Stücke über
  `tageLesen` + `freieSpannen` (dieselbe Block-Suche wie der Wochenvorschlag, `waPhFenster`), Karte wie „Woche planen“ (`legeKalenderVorschlaege`); kein Fenster → keine Karte.
- **Startsätze mit fester Eingabe:** `BEFEHL_ARTEN[…].eingabe` (z. B. `horizont` für „Monat/Quartal/Jahr planen“ → ziele-review) — nur Daten aus der Liste, nie aus dem Satz;
  `/api/kimmi` reicht sie an `ablaufStarten`.

## Meeting-Protokolle von selbst · Einwand-Training (23.12.; Wächter `tests/manni-meeting-automatik.test.ts`, `tests/manni-einwand-training.test.ts`)
- **Meeting-Automatik** (lib/manni/meeting-automatik.ts rein · meeting-automatik-server.ts, Takt `meeting-auswertung`, nur Business-Instanzen): ein gespeichertes Protokoll im
  Bestand `meetings` (Feld `von` setzt NUR `POST /api/state/meetings` aus der Sitzung) wird für GENAU diese Person ausgewertet — `gespraechImHintergrundAuswerten` (dieselbe
  Auswertung wie `gespraech_auswerten`, im Hintergrund, ohne Mail-Entwurf), Karten nur im Stapel, nichts gesendet. Idempotent je Protokoll (`meeting-auswertung--<h>`, nur
  Kennungen), fail-closed (Instanz privat, Not-Aus, Budget), Hintergrund-KI/Bereich CRM der Person aus → nichts (ohne Marke), Art. 18/fremder Termin → keine Karte. Glocke
  neutral nur mit Karten. Eine automatische Quelle (Meet/Zoom) gibt es nicht — Altprotokolle ohne `von` bleiben unberührt.
- **Einwand-Training** (lib/crm/einwand-wirkung.ts rein): die Auswertung liefert je Einwand `einwandWirkung` (eigene Worte + Ausgang weiter/offen/abgelehnt); gezählt wird in
  `einwand-statistik--<h>` NUR Art · Schlüssel des ähnlichsten Satzes der eigenen Bibliothek (sonst `frei`) · Ausgang, dazu Tageszahlen (`tage`) — beides optional im Monat.
  `einwand_antwort` hängt „WAS BISHER WIRKTE“ an, `einwaende_haeufig` mit `zeitraum: 'woche'` zählt seit Montag. Gemessen erst ab `WIRKUNG_MINDEST` Gesprächen je Antwort;
  ohne Daten steht „noch nicht erprobt“ — nie eine geschätzte Quote.

## Vertrieb steuern · „Woran Manni arbeitet“ (23.12. spät; Wächter `tests/vertrieb-hebel.test.ts`, `tests/manni-vertrieb-assists.test.ts`, `tests/manni-arbeit-ansicht.test.ts`)
- **Bereich `vertrieb-steuern`** in `lib/manni/werkzeug-wahl.ts` (im Business-Modus freigegeben in `lib/manni/modus.ts`): `vertrieb_naechste_schritte`,
  `anruf_vorbereiten`, `angebot_im_anruf`, `deals_haengen`, `leads_eingeschlafen`, `vertrieb_montag`, `deal_gruende`. Die Liste „vertrieb“ ist voll (20) —
  neue Vertriebs-Werkzeuge hier oder als eigener Bereich, genannt zusätzlich in `VERTRIEB_VORNE`.
- **Regeln rein:** `lib/crm/anruf-vorbereitung.ts`, `naechste-aktion.ts`, `deal-gruende.ts`, `vertrieb-nachlauf.ts`, `vertrieb-assist.ts` (Konstanten je Feature an
  EINER Stelle). Server: `lib/manni/vertrieb-hebel-server.ts`, `vertrieb-nachlauf-server.ts` (Takt: Empfehlung nach Gewinn, Gewinngrund, Angebot ohne Antwort),
  `vertrieb-assist-server.ts`. Alles endet als Karte im Stapel — nie stellen, nie senden.
- **„Mach ihm ein Angebot über …“** in der laufenden Power Hour läuft ohne Modell (`angebotSatz` → `angebotAmAnruf` in `app/api/kimmi/route.ts`); ohne laufenden Anruf geht
  der Satz an Manni wie bisher.
- **Arbeitsplan** (`lib/manni/arbeit-plan.ts`, `arbeit-prozess.ts`, `components/os/manni/ArbeitsPlan.tsx`): entsteht nur im Browser aus dem Strom (`werkzeug`, `buehne`,
  `ran`, Karten). Schritttexte nur aus `werkzeugWort` und festen Sätzen — nie Eingaben, Ergebnisse oder Text Dritter. Ablauf-Bild nur aus festen Feldern (Art, Kanal, Tag,
  Uhrzeit), unklare Form → kein Bild. Neues Ablauf-Werkzeug → in `arbeit-prozess.ts` eintragen.

## Kosten-Paket 23.12. nachts (Qualität vor Kosten; Wächter `tests/manni-modell-weiche.test.ts`, `tests/ki-hintergrund-modell.test.ts`, `tests/ki-tagesgrenze.test.ts`)
- **Modelle:** Stufen `neu` als Vorgabe (lib/ki/modelle.ts: schnell = Haiku 5.5); das Manni-Gespräch läuft auf Sonnet 5.5 (lib/anthropic.ts). Eine neue Modellwahl
  nur über `MODEL_BY_TIER` bzw. `stufenModelle` — nie Kennungen im Aufrufer.
- **Weiche je Zug** (`lib/manni/modell-weiche.ts` `gespraechsStufe`, rein): `schnell` NUR für eine kurze Lesefrage (≤ 160 Zeichen, ≤ 2 Sätze, Frage, kein
  Handlungswort, kein Anhang, kein laufender Ablauf, kein Bereich aus `NIE_SCHNELL`). Alles andere bleibt auf dem Gesprächsmodell. Aus: `MAKE_OS_MANNI_WEICHE=aus`.
  Neues Handlungswort oder neuer heikler Bereich → dort eintragen, nie die Grenze lockern ohne Prüfgespräche vorher/nachher.
- **Cache:** fester Werkzeug-Kern vorn mit eigener Marke (`werkzeugKern`), wechselnde Werkzeuge dahinter, zweite Marke am Ende des Verlaufs.
- **Ergebnisse kürzen:** Listen-Ergebnisse gehen mit höchstens `ERGEBNIS_LISTE_MAX` (16.000 Zeichen) ans Modell, Volltext-Leser (`VOLLE_LESER`) mit 40.000 —
  neuer Leser, der Volltext braucht (Notiz, Datei, Mailfaden), gehört in `VOLLE_LESER`. Selbst kapselnde Leser (`SELBST_GEKAPSELT`, `gekapselt: true`) behalten immer die volle Grenze — sonst bräche das Kürzen den Fremd-Rahmen (Wächter `tests/schleife-rahmen-geschlossen.test.ts`). Lese-Werkzeuge in EINER Runde (Satz „LESEN:“ im Auftrag).
- **Hintergrund:** jeder Lauf `ki.lauf: 'hintergrund'` OHNE eigenes Modell bekommt die Stufe `schnell` (`hintergrundModellNoetig`); ein bewusst gesetztes
  Modell bleibt (Wissens-Loops wählen je Loop ihre Stufe). Aus: `MAKE_OS_HINTERGRUND_MODELL=gespraech`.
- **Tagesgrenze je Lauf-Art** (`lib/ki/tagesgrenze.ts`): aus dem KI-Protokoll des Berliner Tages; Vorgabe NUR Hintergrund 3 €/Tag, `MAKE_OS_KI_TAG_<LAUF>_EURO`
  (0/„aus“ = keine). Erreicht → `ki-gesperrt:tagesgrenze-<lauf>`, die Läufe nehmen ihr Regelwerk. Im Hintergrund sperren ein Lesefehler und ein Überlauf des Tagesprotokolls (fail-closed); bei Gespräch/Aufruf sperrt ein Lesefehler nicht. `kostenCent` im Protokoll ist Euro-Cent, Token-Preise US-Cent (`tagesKostenEuroCent`).
- **Prüfgespräche sparen:** `scripts/manni-pruefung.mjs --merker m.json --nur-geaendert` lässt nur Fälle laufen, deren Fingerabdruck (Fall + angebotene Werkzeuge,
  mit `--streng` auch Mannis Auftrag) sich änderte oder deren letzte Note < 95 war.
- **Batch-API bewusst nicht:** die Nachtläufe sind wenige, kleine Aufrufe (ein Loop je Takt-Slot, meist Haiku 5.5) — die Ersparnis läge bei Cent-Beträgen,
  der Preis wäre ein zweiter Versandweg neben `askText` mit Abholen am nächsten Slot. Neu bewerten, sobald Nachtläufe in die Euro gehen.

## Nachtpaket 23./24.12. (NACHTPLAN_2312.md) — was dazukam
- **Modell-Weiche:** ein Satz mit Frage UND Handlungssatz dahinter („Wie steht X? Leg mir …“) geht an die Gesprächsstufe, nie an `schnell` (`gespraechsStufe`, Wächter `tests/manni-modell-weiche.test.ts`).
- **Kalt-Schalter aus = Vorlage statt Ablehnung:** wünscht der Satz kalte Kontakte, der Schalter „Kalt-Mail auf eigenes Risiko“ ist aber aus, bereiten Mehrkanal und
  Kampagne aus Gesprächen trotzdem die Vorlage vor — NUR für grüne Ampel — und hängen den festen Hinweis an (`MK_KALT_AUS` bzw. `KALT_AUS_HINWEIS`). Beim Klick prüft
  der Server den Schalter erneut (409). Nie kalte Kontakte still mitnehmen.
- **Denk-Blöcke:** lehnt das Modell einen Verlauf wegen eines Denk-Blocks ab („bound to a different conversation“), schickt `askText` GENAU einmal ohne diese Blöcke
  (`ohneDenkBloecke`, Warnung im Log). Ursache nicht abschließend belegt: der Fehler trat nur bei Zügen auf, die die Weiche an Haiku gab; seit der Weichen-Korrektur (Sonnet, ohne Denk-Blöcke im Verlauf) nicht mehr nachgestellt — mit `MAKE_OS_KI_DIAG` weiter beobachten.
- **Diagnose:** `MAKE_OS_KI_DIAG=1` schreibt je Aufruf Fingerabdrücke (System, Werkzeuge, jede Nachricht, nie Inhalte) ins Log — nur lokal/Demo, nie in Produktion setzen.
- **Buchungslink per Mail:** eigene Regel `buchungslink-mail` (nur Modus Business, Liste in ./modus.ts); `buchungslink` allein bietet nur das Lese-Werkzeug.
- **Sperre zuerst:** der Vertriebs-Morgenlauf (`vertriebMorgenlauf`) und die Runden-Glocke (`rundeMorgenlauf`) fragen `sperreDerInstanz` (Not-Aus, Budget, unlesbar =
  gesperrt) vor jeder Wirkung; der Vertriebslauf nur über `businessPersonen()` (nie Team-Konten „operativ“). Neuer Morgenlauf mit Glocke/Karte: genauso.
- **Fremd-Markierung:** jedes lesende Register-Werkzeug trägt eine Fremd-Quelle oder steht mit Grund in `OHNE_FREMDTEXT` (`tests/fremd-markierung-vollstaendig.test.ts`).
  Ein Alt-Werkzeug darf nur STRENGER werden (`STRENGER_SEIT_V3` in `tests/werkzeug-vertraege.test.ts`), nie lockerer.
- **Namen auflösen (24.12.):** `eindeutig` (lib/manni/crm-sicht.ts) nimmt bei mehreren Teilwort-Treffern den EINEN, der alle Wörter als ganzes Wort trägt
  (`ganzeWoerterPassen`; „Beispiel GmbH“ ≠ „Beispielhaus … GmbH“); bleiben mehrere, bleibt die Rückfrage. `crm_suche` findet Kontakte auch über Herkunft und Quelle
  („Messe“, „Veranstaltung“). Beschreibt der Satz eine Person nur über eine Art („ein neuer Lead aus dem Netzwerk“), sucht Manni zuerst — Platzhalter nur ohne Treffer.
- **Lese-Bremse (24.12.):** derselbe Lese-Aufruf (Name + Eingabe) läuft je Manni-Zug höchstens `LESE_WIEDERHOLUNG_MAX` (2)-mal, solange kein anderes Werkzeug dazwischen
  erfolgreich lief — danach nur `LESE_WIEDERHOLUNG_SATZ` (lib/agenten/schleife.ts, Parameter `leseWiederholung`, in kimmi = `LESEND`). Personenkarten im Dossier liefert NUR
  `lieferung_lage` mit `teil: 'analyse'` + `mandat` (steht so in der Beschreibung). Prüffälle nennen Demo-Firmen beim vollen Namen (z. B. „Hafenkontor Beispiel GmbH“).
- **Vorschau aus sauberem Stand:** solange ein Agent im Worktree arbeitet, baut die Demo aus einem eigenen Worktree am letzten Commit (Skript `bau-sauber.sh` im
  Scratchpad) — offene Arbeit gelangt so nie in den Bau oder die Prüfgespräche.

## Reha & Privat-Vault (24.12.; Bereichsregeln in `lib/gesundheit/CLAUDE.md` › Reha und `lib/brain/CLAUDE.md` › Privat-Vault)
- Neue Werkzeuge `privat_notizen` (lesen) · `privat_notiz` (Rechteklasse `intern` wie `familie_eintrag`: der Lauf prüft Sicht/Konto selbst und legt NUR eine Karte),
  beide `bereich: 'privat'`, Bereich `privat-notizen` nur in `MODUS_INHALT.privat`. Neue Karten `reha_erinnerung` · `reha_tagebuch` · `reha_rezept_aufgabe`
  (Katalog in `tests/manni-rechte.test.ts`), neue Bild-Art `reha-woche` (Rang 16). Folgeschritt nach dem Ja: `reha_tagebuch` → Zeile im Privat-Vault.
  Seit 24.12. spät auch `reha_schub` (Schub-Protokoll) und Schmerz/Schwierigkeit an `erholung_einheit`/`reha_tagebuch` (Regeln in `lib/gesundheit/CLAUDE.md` › Schmerz & Schübe).


Wirkung & Jahr (24.12.): Bilder `wirkung` (Rang 17) und `jahr` (Rang 18) über `gesundheit_lage` Teil `wirkung`/`jahr`; Regeln in `lib/gesundheit/CLAUDE.md`. Rückschau im Privat-Vault: `privat_notizen { rueckschau: true }` (`privatRueckschau`, Fenster ±3 Tage um 1 Jahr / 3 Monate / 1 Monat, Wächter `tests/privat-rueckschau.test.ts`).

## Autonomie-Stufen (24.12., MANNI_AUTONOMIE_PLAN.md Phase A; Wächter `tests/manni-autonomie.test.ts`)
- Je Person, Bereich (Privat/Business) und Feld (`AUTONOMIE_BEREICHE` in lib/manni/autonomie.ts, rein) Stufe `vorschlag` (Vorgabe) oder `selbst`. Heute nur
  `create_task` für die Person selbst und `notiz_anlegen`/`notiz_ergaenzen`. „Selbst“ führt eine Karte aus, die ohnehin entstanden wäre, über DENSELBEN Weg wie
  ein Klick (`selbstErledigen` in autonomie-server.ts: beanspruche → fuehreAus mit `freigegebenVon` → entscheide). Nie `aussen`/`geld`/`loeschen`
  (`NIE_SELBST_GRUPPEN`/`NIE_SELBST_WERKZEUGE`), nie eine Karte mit `risikoFuerAufruf === 'freigabe'`, höchstens `SELBST_JE_TAG` am Tag.
- Bestände `manni-autonomie--<person>` (Stufen mit Stand/409) und `manni-selbst--<person>` (Vermerke 30 Tage). Route `/api/manni/autonomie` (Dienstweg 403).
  Rückgängig gibt es nicht extra: die Karte „Was Manni selbst erledigt“ (`AutonomieKarte.tsx`) verlinkt den Datensatz, gelöscht wird dort (Papierkorb).
- Neues Feld = Zeile in `AUTONOMIE_BEREICHE` + Erklärung `manni.autonomie.<feld>` + literaler `erklaerung="…"` am Schalter + Fall im Wächter. Nie lockern.

## Ausbau 24.12. · Kalender & Planung (Wächter `tests/manni-ausbau-kal.test.ts`)
- **`termin_vorbereiten` anlegen** nimmt Art (`termin · fokus · abwesend · arbeitsort · block` + `blockArt`), `arbeitsort`, `ganztags` (+ `bis_date`, ≤ 60 Tage), `sichtbarkeit`,
  `beschaeftigt`, `farbe`, `wiederholung` und `erinnerungenMin` — geprüft rein in `lib/manni/termin-anzeige.ts` (`terminZusatzPruefen`, dieselben Werte wie `anlegenPruefen` der Route,
  nie still klemmen) und beim Ja erneut. Gäste nur bei Art `termin`. Zweig **`aendern`**: Ort, Notiz, Sichtbarkeit, Farbe (`keine` = Kalenderfarbe), frei/belegt eines EIGENEN
  Einzeltermins per PATCH mit Stand. Die Karte im Stapel zeigt die Zusätze als Zeilen (`TerminStapelDetail` in StapelView, `terminZusatzZeilen`).
- **Bereich nie still Privat:** `bereichVonKalender` (termin-anzeige.ts) = `spaceVonKalender` ohne dessen Rückfall „sonst Privat“ → `unklar`. `termine_lesen` zeigt Art + Bereich;
  unklar heißt in Privat „Bereich unklar“, in Business „Belegt“ (`alsBelegt`). Die Regel `spaceVonKalender` selbst ist unverändert.
- **Lesen:** `kalender_zuordnung_lage` (Name bewusst ohne „einstellung“ — Verbotsliste in tests/manni-rechte.test.ts; nur eigene/gemeinsame Kalender + Bereich, fremde gezählt, in einer
  Sicht nur deren Kalender + unklare) und `wochenvorschlag_lage` (Blöcke mit `block=…`, Fremd-Quelle `aufgaben`). Beide wie ein Klick der Person (`x-make-user`, kein Dienstschlüssel).
- **Aktionen** (lib/manni/aktionen/planung.ts, alle `intern`, `freigabe: 'sitzung'` außer dem Ritual): `kalender_zuordnen` (PUT `{ teil: { space } }`, Fingerabdruck des Knotens `space` →
  409 bei Änderung, Karte zeigt vorher), `woche_planen` (POST `planen`, Bereich aus dem Modus) · `woche_uebernehmen` (Stand `vorschlag.stand`, `bloecke` nur Kennungen),
  `labels_setzen` (EINE ganze Liste, Fingerabdruck + vorher/nachher an der Karte), `ritual_gehalten` (Bereich `privat`; Kennung/Titel setzt `privatAufloesen` aus `/api/familie`, nur
  sichtbare, nicht archivierte, eindeutig). Neu dafür: `standDokument.fingerabdruck` / `.vorher` (typen.ts, aktion-werkzeug.ts) für Routen ohne eigenen Stand.
- **Meilenstein-Notiz** = `meilenstein_austausch` (keine zweite Aktion); in der Werkzeug-Wahl steht es im Bereich Planung jetzt vorn.

## Ausbau 24.12. · Events, Mandat/Liquiplan, Rechnungs-Entwurf, Prüfliste, Personenteil, Buchungsseite (Kürzel mt; Wächter `tests/manni-ausbau-mt.test.ts`)
- **Neu (alle als Karte, Körper wie die Oberfläche):** Events (POST `/api/crm/events`) `event_punkt` (neu/ändern/abhaken; Kennungen der Punkte zeigt `events_lage`) ·
  `event_checkliste_aufgaben` (sitzung) · `event_zielperson` (nur c-…/f-…, Art. 18 lehnt die Route ab) · `event_nachfassen` · `event_liquiplan` (geld) · `event_loeschen`
  = PAPIERKORB über PATCH `/api/crm/bestand` (`teil` + `geloeschtAm` + Stand, Wirkung `loeschen`; endgültig nur in der Oberfläche). `mandat_liquiplan` (POST `/api/crm/liquiplan`,
  geld). `rechnung_entwurf_aendern` (POST `/api/rechnung` `speichern`, nur Text-/Datumsfelder, NIE Positionen/Beträge/Empfänger, Stand `fassung`) · `rechnung_entwurf_loeschen`
  (loeschen). `haushalt_pruefliste` (nur Privat, `privatFinanzZugangFuer`; privat-aufloesen prüft Posten + erlaubte Aktion gegen die GET-Liste, „behalten“ nie; Wirkung `loeschen`).
  Personenteil `mandat_person_pruefen|art14|verknuepfen` (POST `/api/fulfillment/personen`, sitzung, Stand je Karte aus `?m=<mandat>`; `lieferung_lage` zeigt die Karten nur mit
  Kennung/Status/Mängeln/Art.-14-Stufe, nie Name/Funktion). `buchungsseite_loeschen` (Stand = `geaendert` über den Buchungs-Haken, mit Buchungen keine Karte; `buchungsanfragen_lage`
  nennt die Seiten mit Kennung).
- **Bewusst nicht gebaut:** `kampagne_ergebnis` (gibt es als `crm_vorschlag` Art `kampagnen_ergebnis`), `buchungslink_senden` (= `buchungslinks_lesen` + `mail_neu_vorbereiten`),
  `buchungsseite_speichern` (die Route baut die GANZE Seite neu — eine Karte müsste die ganze Seite tragen), `visitenkarte_aendern` (kein Lese-Werkzeug für eigene Karten).
  Punkt entfernen seit 24.12. als eigene Aktion `event_punkt_entfernen` (`op: 'weg'` wie das „×“ der Checkliste, Wirkung `loeschen` = nur Klick).
  Offen: Aktivität beim Nachfassen (eigener Schritt `crm_vorschlag aktivitaet`), Mandate von Privat-Einheiten schließt `mandat_liquiplan` nicht selbst aus.

## Ausbau 24.12. · Aufgaben je Firma (Wächter `tests/manni-ausbau-auf.test.ts`)
- **Spaces der Sicht NUR über `spacesDerSicht`** (lib/manni/projekt-werkzeuge.ts = `spacesFuer` + Bereich + Register-Sicht `einheitenSichtFuer(person).register`, fail-closed):
  `projekt_struktur` (auch g-… ohne Aufgaben, mit Namen), Rückfrage von `projekt_anlegen`, `create_task` (`space_id`/`liste` → `aufgabeOrtAufloesen`, Sicht des Gesprächs
  gewinnt), `aufgaben_lage` (Space je Zeile, Filter `gesellschaft` über `spaceFinden`), `firmen_aufgaben_lage` (über `firmenLage`, Bild `firmen`, Rang 19).
  Ohne Register-Sicht entfernt `ohneFremdeRegisterSpaces` auch Projekte/Listen/Aufgaben in `g-…` — neue Aufgaben-Leser an Manni nehmen es mit.
- **Karten:** `projekt_aendern` (PATCH /api/state/tasks `struktur` mit Stand), `datei_bearbeiten` (Name/Notiz, PATCH /api/aufgaben/dateien), `datei_entfernen`
  (Klasse `loeschen` = nur Klick; Belege nie), `brain_vorschlag_entscheiden` (POST /api/brain/inbox), `brain_regel_vorbereiten` (nur anlegen/ändern, nie Konstitution, Privat
  nur im Modus Privat, Status Entwurf). `inbox_aktion` „automatisch“ = immer Karte (`risikoFuer`); „holen“ frei (legt nur Karten).
- **Lesen frei:** `brain_vorschlaege` (Business nur `gemeinsam`, Privat nur `privat-<person>`, Titel gekapselt — Fremd-Quelle `notizen`).

## 10/10 · 12/10 (25.12.; Wächter `tests/manni-{rueckfrage,gespraeche-suche,quellen,ausblick,waechter,hinweis-budget}.test.ts`)
- **Rückfrage** `rueckfrage_stellen` (lib/manni/rueckfrage.ts): 2–4 Knöpfe statt Raten; Bühnen-Werkzeug wie `ansicht_zeigen` (`MANNI_BUEHNE`, zählt nicht in die 20 — Tests filtern es mit aus).
- **Frühere Gespräche suchen** (`fruehere_gespraeche` mit `suche`, `gespraecheSuchenFuer`) · **Quellen-Marken** mit Link (`lib/manni/quellen.ts` `QUELLE_VON`/`quelleHref`).
- **Ausblick** `ausblick_lesen`: siehe `lib/heute/CLAUDE.md` › Die nächsten 14 Tage. Ohne Sicht kein Ausblick.
- **Kennzahl-Wächter** (`waechter.ts` rein, `waechter-server.ts`, `waechter-werkzeuge.ts`): nur Kennzahlen aus den vorhandenen Index-Katalogen (nie Gesundheit), Bestände
  `manni-waechter-business|privat--<person>` getrennt, Bereich nur aus dem Gespräch, höchstens 20 je Person/Bereich; meldet NUR beim Umschlagen über `melde()` an die Person selbst, Glocke/Telegram
  ohne Wert und Schwelle, Privat-Wächter nie als Push. Takt `manni-waechter` höchstens stündlich, Not-Aus/Zugang fail-closed. `waechter_entfernen` (nie „loeschen“ — Rechte-Matrix).
- **Hinweis-Budget** (`lib/meldungen/hinweis-budget.ts`): Arten `runde · vertrieb · lead · meeting`, 3 einzelne je Tag (Dringendes zählt nicht), Rest gesammelt (`gesammelt = Tag`, nie verworfen),
  „Weniger davon“ je Art in der Glocke; Gesammeltes nie an Telegram/Push. Neuer nicht-dringender Hinweis → `hinweisArt` beim `melde()` setzen.
