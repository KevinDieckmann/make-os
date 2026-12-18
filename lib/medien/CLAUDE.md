# Bereichsregeln `lib/medien`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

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
  `KiPersonSchalter.bilderAnKi`, Vorgabe aus → `KiSchalter.bilder`, Tor-Grund `medien-aus`). Agenten-Werkzeuge der Medien (nicht im Manni-Register):
  lib/agenten/medien-werkzeuge.ts (`MEDIEN_AGENTEN`: Heads Marketing/Event lesen, Mitarbeiter `marketing-bild-video` erzeugt) — Bilder als Vorschlag (Stapel
  `ki_bild`), Video und alles nach Fremdtext nur als Auftrag (`ki_auftrag`, lib/medien/ki-stapel.ts, nie Sammelfreigabe). „An Head geben“ nur an `MEDIEN_HEADS`
  (Thread über POST /api/agenten/faden); Glocke Art `medien` (neutral). Einhängen in die Schleife: `medienAngebotErgaenzen` + `mitMedien` (Kopf der Datei).
  Tests `tests/agenten-p4c*.test.ts`.
- **Nachzug Recht & Betrieb (09.10., Branch `medien-nachzug`; UPDATES.md):** S3-Kern (Signatur, Konfiguration, Aufruf, Listen) NUR in
  `lib/medien/s3-kern.mjs` (App UND Löschskript — nacktes Node); Instanz-Ebene `lib/medien/instanz.mjs` (`medienPlan`, Inventur, Leeren nur unter dem
  Präfix, fremde Namen nie). Exporte nur über `lib/medien/export.ts`: Konto-Export `medien` (Metadaten, Dateien NUR als Download-Weg, nie Schlüssel/
  Objekt-Namen/Salze; `medien-privat--*` nie roh), Instanz-Export Kataloge `ohneMedienSchluessel` + Objektliste. Neuer Bestand mit Schlüsseln je Medium →
  `istMedienBestand`. Selbstprüfung „medien“ nur Zähler (`medienPruefZahlen`). Tests `tests/medien-nachzug.test.ts`.
