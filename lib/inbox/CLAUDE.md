# Bereichsregeln `lib/inbox`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Gmail in der Inbox (03.10., nur lokal, Branch `gmail`; Einrichtung: `GOOGLE_GMAIL_EINRICHTEN.md`)
Kevin 03.10.: Mails ziehen von IONOS zu Gmail (Workspace, `makeinnovation.de`) — „Google ist nur die Verlängerung. Am Ende soll alles bei uns online laufen.“ Gewählt: **Lesen & zuordnen · Antworten per Klick · Aufgaben aus Mails.**
- **Andocken an die Google-Verbindung (keine zweite):** `GOOGLE_FUNKTIONEN.gmail` = NUR `gmail.modify` (lesen, markieren/archivieren, senden, `history`/`watch`/`sendAs`; kein `mail.google.com/` und kein überflüssiges `gmail.send`; kann nicht endgültig löschen). Inkrementell: `verbindungStarten(person, ['gmail'])` ergänzt (`include_granted_scopes`, `login_hint`), `angefordert` im Zustand → der Rückruf richtet NUR das neu Angeforderte ein (ein Gmail-Zusatz setzt den gewählten Kalender nie zurück) und führt nur-Gmail zurück nach `/os/inbox?google=…`. Host `gmail.googleapis.com` steht in `GOOGLE_HOSTS`. Knopf „Gmail verbinden“ in der Inbox (`components/os/inbox/GmailVerbinden.tsx`), Hinweis + Link in den Kalender-Einstellungen. Trennen räumt auf (`lib/google/trennen.ts`: `users.stop` + Spiegel weg), `gmailAusschalten` nur Gmail.
- **Spiegel je Person** (`lib/gmail/*`): Bestände `gmail-stand--<person>` (Köpfe: Von/An/Cc/Betreff/Datum/Message-ID/Thread/Labels, Ausschnitt, Anhang-Metadaten, Zustand, `historyId`, Aliase) und `gmail-text--<person>` (Textkörper; `adressen` je Eintrag für Art. 15/17). Erstabgleich 30 Tage Posteingang + Gesendet (Zähler VOR dem Lesen), danach `history.list`; **404 → Spiegel verwerfen, sofort voll neu**; nur INBOX/SENT (nie DRAFT/SPAM/TRASH), schon Gespiegeltes bleibt beim Archivieren. Takt (`lib/gmail/takt.ts`, im `/api/manni/takt`): alle 2 Min., mit Push alle 15; Fehler wie beim Kalender (401 erneuern, 429/Retry-After, `invalid_grant` → „getrennt“ + EINE Glocke über den Kalender-Weg). Aufbewahrung: Frist **`mail-spiegel` 180 Tage** (30–730; `loeschfristen.ts`, Lauf-Schritt 11b `gmailAufraeumen`) + höchstens 1500 Nachrichten. **Nie im Spiegel:** Anhang-Inhalte, HTML, Bilder.
- **Echtzeit optional** (`lib/gmail/meldung.ts`, `POST /api/google/gmail/meldung`, ohne Sitzung — Middleware nur für diesen Pfad): `users.watch` auf Pub/Sub, Push mit **OIDC-Token von Google** (RS256 gegen die öffentlichen Schlüssel, `iss`, `aud` = `GMAIL_PUSH_AUDIENCE`/Webhook-Adresse, `email` = `GMAIL_PUSH_DIENSTKONTO`, `exp`); ohne Einrichtung IMMER 403, Fehlversuche je Netz gedrosselt, ein Anstoß je Person alle 5 s, nie Daten. Umgebung `GMAIL_PUBSUB_THEMA`, `GMAIL_PUSH_DIENSTKONTO`, `GMAIL_PUSH_AUDIENCE` (`deploy/google-verbinden.sh` fragt optional).
- **Nie fremd lesbar / nie automatisch senden:** alle Routen (`/api/gmail`, `/nachricht`, `/anhang`, `/senden`, `/entwurf`) nur über `eigenePerson` (Sitzung, Haushalt; **Dienstweg 403**, Manni/Takt/Skripte können weder lesen noch senden; Malin liest nie Kevins Mails, der Spiegel trägt die Person im Namen). Senden: `anfrageId` + `einmalig`, Absender nur eigene Adresse/verifizierter „Senden als“-Alias, Antwort im Thread (`threadId`, `In-Reply-To`, `References`, `Re:`), Empfänger geprüft (kein Zeilenumbruch, ≤ 20), **Art. 18 → 409**, **§ 7 UWG:** werbliche Wörter (`werbeWoerter`) + rote Mail-Ampel/Werbesperre → Rückfrage 409 `uwg`, die Person entscheidet. Gesendete Mail sofort im Spiegel + Verlauf. Kein Mailtext in Protokollen (`protokolliere('gmail', …)` nur Kennung).
- **MIME/HTML (`mime.ts`, `html.ts`, ohne Paket):** Nachrichtenbaum (`format=full`) → Kopf + Text (text/plain bevorzugt), Zeichensätze (UTF-8, Latin-1, **Windows-1252 selbst gelesen** — Node-TextDecoder liefert 0x80–0x9F falsch), RFC 2047, Quoted-Printable; Senden: UTF-8-QP, Header ohne Umbrüche. **HTML wird nie gerendert:** nur Text (Skripte/Styles/Frames weg, Bilder nie geladen und gezählt, Links `Text (echte Adresse)`, nur http(s)/mailto, Tracking-Parameter weg); die Oberfläche macht nur `http(s)`-Adressen anklickbar (`rel="noopener noreferrer nofollow"`). Anhänge nur als Download auf Klick (`application/octet-stream`, `attachment`, `nosniff`, `sandbox`, ≤ 25 MB, frisch aus Gmail).
- **Zuordnung & Verlauf (`zuordnung.ts`):** Absender/Empfänger → Kontakt über ALLE Adressen (`alleAdressen`; Sammeladressen nie) → Firma/offener Deal, mit Mail-Ampel; **Anzeige auch für eingeschränkte/gesperrte Personen (gekennzeichnet), Verlauf nur über `kontakteFuerVerarbeitung` + `ausgenommen`.** Verlauf der Kontaktakte (seit 06.10. NUR nach „Zuordnen“, lib/inbox/verlauf.ts): je Mail EINE Zeile (`antwort` = vorhandenes Wärme-Signal, gesendet `mail`) mit Betreff + `Aktivitaet.mailLink` (`/os/inbox?offen=gmail-<id>`, gesäubert in `saeubereKontakt`; eine Zeile in `aktivitaeten-teile.tsx`), idempotent über `bezugMail`. Unbekannter Absender: „Kontakt anlegen“ = `/api/crm/anfrage` (Kanal Mail → Herkunft „selbst“, Vertrag/Anbahnung, „Antwort auf Anfrage“, zählt als Marketing-Lead über „Anfrage über …“).
- **Inbox-Oberfläche:** seit 06.10. die EINE Inbox 2 (Abschnitt „Inbox 2“) — Gmail ist dort eine Quelle neben IMAP; Gespräch, Antworten, Manni-Entwurf
  (`lib/inbox/entwurf.ts`), Aufgabe/Follow-up/Termin/Kontakt (`lib/inbox/aus-gespraech.ts`) gelten für alle Quellen. `/api/gmail` (Stand, Abgleich,
  Markieren, Ausschalten) und `/api/gmail/anhang` bleiben; `/api/gmail/{nachricht,senden,entwurf}` sind entfernt (→ `/api/inbox/*`). **Verlauf der
  Kontaktakte nicht mehr automatisch**, nur nach „Zuordnen“ (`lib/inbox/verlauf.ts`).
- **Recht:** Register `gmail-stand--*`/`gmail-text--*` (entfernen, Frist Mail-Spiegel; Art. 15/17 über `mapEintraegeRaus`, die Antwort des Löschlaufs zählt „dort in Gmail löschen“ über `nurInApple`), VVT „E-Mail (Google Workspace)“ (`verarbeitungEmailNachtragen`), HOI-Befund `gmail`. Tests: `tests/gmail-*.test.ts` (mime, abgleich, zuordnung, route, webhook, verbinden), Fake `tests/fixtures/gmail-fake.ts`. **Rückweg:** nur neue Bestände + optionale Felder (`Aktivitaet.mailLink`, Frist `mail-spiegel`) — Details `GO_LIVE_CHECKLISTE.md` › „Gmail in der Inbox“.
- **Offen/Befund:** `/api/oauth/callback` (Whoop/M365) wird von der Cross-Site-Regel (`middleware` → `crossSiteVerboten`) bei einer Navigation vom Anbieter blockiert — siehe Bericht; nicht geändert.

## WhatsApp Business in der Inbox (07.10., Inbox 2 Paket 5, Branch `whatsapp` auf `inbox-2`, nur lokal; Schritte für Kevin: UPDATES.md 07.10.)
Kevin 06.10.: eigene Business-Nummer direkt bei Meta (Cloud API — kein Coexistence, kein Drittanbieter, keine inoffiziellen Bibliotheken),
Bereich MAKE Innovation, Manni nur Vorschlag + Klick. Fakten NUR aus `research/inbox/FAKTEN_WHATSAPP_IMAP.md` bzw. offizieller Meta-Doku (URL im
Code-Kopf), sonst „Annahme“ im Kommentar.
- **Nummer = Instanz, nicht Person** (`lib/whatsapp/konfig.ts`): `WHATSAPP_TELEFONNUMMER_ID`, `_WABA_ID`, `_ZUGRIFFSSCHLUESSEL`, `_APP_GEHEIMNIS`,
  `_VERIFY_TOKEN`, `_BEREICH` (Vorgabe `ug`; nur Business — `bereichZulaessig`, Privat nie), `_PERSONEN` (optional) — gesetzt NUR über
  `deploy/whatsapp-verbinden.sh` (verdeckt, Schlüssel genau einmal, Verify-Token aus Zufall, `--entfernen`). Fehlt etwas: alles aus (Webhook 404).
  Graph-API-Version NUR in `lib/whatsapp/graph.ts` (`GRAPH_VERSION`); alle Anfragen an Meta nur über `graph`/`graphUrl`/`medienLaden`
  (Schlüssel nur im Kopf, Medien nur an Meta-Hosts `MEDIEN_HOSTS`, keine Umleitungen; Tests: `_fetchSetzen`).
- **Zugang** `whatsappFuer(person)` (lib/whatsapp/server.ts): Haushalt des Inhabers (+ `WHATSAPP_PERSONEN`). Routen `/api/whatsapp/{senden,vorlagen,
  status,medien}` nur `eigenePerson` (Dienstweg 403 — Manni/Takt/Skripte lesen und senden nie). Registrieren (`status` POST `registrieren`, PIN nie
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
  Zustellstand, Medien-Zustand — `kopfInfo`) — Gespräch öffnen, Verlauf nach „Zuordnen“ (Bezug `wa-<WAMID>`), Manni-Entwurf laufen ohne Sonderweg.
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
  (`WaEtikett`, `WaKopf` = Profilname + Nummer + Fenster-Uhr, `WaZustell`, `WaAntwortInbox` = WhatsappAntwort + Manni-Entwurf als Vorschlag),
  Gespräch/Liste/Postfächer erkennen `quelle === 'whatsapp'`; `anhangLink` führt WhatsApp auf `/api/whatsapp/medien?id=<WAMID>` (auch Beleg ablegen).
- **HOI** `whatsappBefunde` (lib/hoi/lage.ts) aus `lib/whatsapp/lage.ts` (nur eigener Zustand, kein Aufruf bei Meta): nicht eingerichtet → kein
  Befund; Schlüssel abgelehnt bzw. Qualität RED → rot („Verbindung erneuern“); noch nie Webhook, frische Aufrufe ohne Signatur, Qualität YELLOW,
  Medien gescheitert, „nicht zugestellt“ (7 Tage) → gelb. Nur Zahlen, nie Nummern/Namen.
- **Gemeinsame Dateien, die dieses Paket geändert hat (beim Zusammenführen mit `inbox-2` beachten):** `lib/inbox/strom.ts` (Feld `whatsapp?`),
  `lib/inbox/strom-server.ts` (`whatsappImStrom` in `stromRoh`), `lib/inbox/verlauf.ts` (WhatsApp in `nachrichtenVon`/`gespraechSignale`),
  `lib/inbox/aktionen.ts` (gelesen/ungelesen), `app/api/inbox/route.ts` (ETag), `lib/zugang/routen-register.ts`, `middleware.ts`,
  `tests/routen-register.test.ts`, `app/api/manni/takt/route.ts`, `lib/store/{datei-huelle.mjs,datei-huelle.d.mts,memo.ts}`,
  `lib/crm/{speicher-register,person-weitere,loeschfristen,loeschfristen-lauf,datenschutz}.ts`, `lib/datenschutz/{art15,einrichtung,
  konto-daten,auskunft-server}.ts`, `app/api/{datenschutz/verzeichnis,crm/stammdaten}/route.ts`, `components/os/{VerbindungenView,SystemView}.tsx`,
  `deploy/env.server.beispiel`, UPDATES.md.
- Tests: `tests/whatsapp-{kern,route,oberflaeche,skript}.test.ts`, `tests/inbox-whatsapp-ui.test.ts` (Inbox × WhatsApp; nachgebautes Meta, kein Netz).

## Inbox 2 — EINE Inbox für alle Postfächer (06./07.10., nur lokal, Branch `inbox-2`; Konzept `INBOX_KONZEPT.md` mit Abschnitt 12, UPDATES.md)
Kevin 06.10.: „Die Inbox braucht ein Upgrade … dann müssen wir nur daraus alles ableiten können, schnell was passiert“ — „Manni macht alles nur als Vorschlag“.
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
  „Verbindung erneuern“ (`imapFaellig` false). Takt `lib/postfach/takt.ts` (im `/api/manni/takt`: alle 2 Min., mit IDLE 15; IDLE-Wächter je Postfach im App-Prozess,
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
  Anbieter sie nicht selbst ablegt), `/api/inbox/entwurf` (Manni-Entwurf auf Klick, `lib/inbox/entwurf.ts`, Bereich im Systemtext statt fester Firma),
  `/api/inbox/postfaecher`, `/api/inbox/anhang` (Download, `nosniff`/`sandbox`).
- **Ableiten:** Tageslauf (Schritt „postfach“ nur für die eigene Person), Manni-Werkzeug `lies_postfach` und Inbox-Agent lesen `lib/inbox/manni-sicht.ts` (nur Kopf +
  Ausschnitt); CRM-Signale nur noch Kalender; Fluss „Inbox“ aus den eigenen Spiegeln; Widget „Manni & Inbox“ aus `/api/inbox`; Onboarding zählt Postfächer; „In der Inbox
  schreiben“ aus Akte/Prospecting über `lib/inbox/neue-mail.ts` (Sitzungsspeicher, nie Adresse/Text in der URL).
- **Oberfläche** `components/os/inbox/`: `InboxZwei` (Lagebild-Karte mit anklickbaren Zahlen + Manni-Satz, Postfach-Leiste mit Punkt Smaragd/gelb/Granat, Hinweis
  „Verbindung erneuern“, Fächer, Wischen am Handy, Tasten j/k/e/s/a/r/Esc, `?neu=1`), `Gespraech` (Kontext rechts bzw. eingeklappt, „Manni schlägt vor“), `Antwort`,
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
  (steht dauerhaft in den Manni-Entscheidungen). Wächter `tests/inbox-teilen.test.ts`, `tests/inbox-suche-uebergeben.test.ts`.
