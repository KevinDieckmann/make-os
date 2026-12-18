## Brevo — nur Versand, CRM bleibt in MAKE OS (13./14.11., Branch `brevo`, nur lokal; UPDATES.md)
Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand.“ Kontakte, Deals, Follow-ups führt die Markttraktion; Brevo verschickt und meldet zurück.
- **„CRM in Brevo“ (`crmQuelle`) nicht wieder einbauen:** die Brevo-Karte zeigt den Schalter nur, solange er an steht (zum Ausschalten). Der Ausgang
  (lib/brevo/ausgang-server.ts) bindet nur `fulfillment` an `crmQuelle === 'brevo'`; `eingang`/`ergebnis` laufen mit ihrem eigenen Schalter, Aufträge `liste` kommen nur aus dem Newsletter-Abgleich.
- **Jeder Schreibaufruf an Brevo** nur über `brevoSchreiben` (Stundenbudget `brevo-schreibbudget`, `BREVO_SCHREIBEN=1`); nur lesende POSTs (Vorschau)
  über `brevoLesenPost` + `LESE_POSTS`. Nie Mailtexte, Betreffe, Links, IP oder Gerät in Bestände oder Protokolle.
- **Mail an EINE Person** nur über `vorlageSenden` (lib/brevo/senden-server.ts; Route `/api/brevo/senden`, `einmalig` + Riegel je Kontakt+Vorlage): Vorlage aus
  `brevo-vorlagen` (Kürzel „GRUPPE-NR“, `kuerzelAus`), Anwalt-Vorlagen mit zweiter Bestätigung (`brauchtAnwaltBestaetigung`), Platzhalter `paramsPruefen`, Art. 18,
  Werbesperre, Ampel rot → nie; danach EINE Aktivität `mail` mit Spur `Aktivitaet.brevo` (`BrevoMailSpur`). Neue Auslöser (Werkstatt `brevo.vorlage`, Manni …)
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
  — nicht verwechseln mit dem gleichnamigen `newsletterEmpfaenger` in lib/crm/marketing.ts (Ampel grün, CSV/Manni/Heads). Liste in Brevo nur über den Abgleich
  (Ausgangs-Art `liste`; der Takt nimmt nur herunter und nur Adressen, die MAKE OS gesetzt hat). Versand nur `newsletterSenden` (Schalter `newsletterVersand`,
  Abgleich ≤ 24 h, Entwurf passt, bestätigte Empfängerzahl, `anfrageId`; Test-Mail nur an die eigene Konto-Adresse) — nie aus Takt, Manni oder Werkstatt, nie `scheduledAt`.
- **Team-Konten (operativ):** Kontakte & Deals NUR über Modul `crm` → `/api/team/crm` → Filter `lib/crm/team-sicht.ts` (`crmFuerTeam`, Whitelist `TEAM_KONTAKT_FELDER`/
  `TEAM_DEAL_FELDER`, keine Beträge, Werbesperre nur setzen, kein Löschen); nicht in `TEAM_EINLADUNG_VORGABE`. Manni/KI nie für Team-Konten: `zoeGesperrtFuer`
  (lib/zugang/operativ.ts, fail-closed) in kimmi, `fuehreAus`, KI-Tor (`ki-gesperrt:team-konto`), WhatsApp-/Telegram-Eingang, Markttraktion-Takt, Power Hour —
  neue Manni-/KI-Eingänge mit Person rufen es ebenso. Inhalte (`INHALTE_ROUTEN`, `nurOhneInhalte`) für Team-Konten 403; neue Inhalte-Route dort eintragen.
  Seit 14.11. (Kevins Klickrunde): Power Hour für Team-Konten nur als Regelwerk über die Team-Sicht (`teamPowerHour`, lib/crm/team-powerhour.ts — nie Modell/Manni;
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
