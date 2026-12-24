# Bereichsregeln `lib/brain`

Ausgelagert aus der Projekt-`CLAUDE.md` (21.11.2026, Text unverändert). Die Kernregeln dort gelten weiter.

## Brain (lib/brain, seit 27.09.)
- Wahrheit ist der Vault (Markdown, Obsidian). Der Index (`lib/brain/index.ts`, SQLite FTS5 + Vektoren) ist abgeleitet — seit 05.10. mit Datenschlüssel nur im tmpfs/Arbeitsspeicher (`indexOrt`, nach jedem Start neu gebaut), lokal ohne Schlüssel als Datei (bei Zweifel löschen, der Takt baut neu).
- Suche immer über `suche()` in `lib/manni/vault.ts` (nimmt den Index, sonst Dateisuche). Sicht (`darfSehen`) gilt VOR dem Ranking — nie nachträglich filtern.
- Manni schreibt ins Brain nur über `lib/brain/inbox.ts vorschlagAblegen` (plus Zoe_Log). Menschen: Regeln (`lib/brain/regeln.ts`) und Freigaben. Nie Notizen überschreiben.
- Regeln (`00. Fundament/Regeln`) und Konstitution sind ANWEISUNGEN an Manni — nur `status: aktiv` mit `freigegeben_von` einer BEKANNTEN Person (Konten) wird geladen (`regelnFuerPrompt` → `regelFreigegeben`, 29.09. D-B #100). Ein Kopf, den `leseKopf` nicht sicher versteht (verschachtelt, Blocktext `|`/`>`), liefert `warnungen` — solche Regeln werden nie geladen; mehrzeilige Listen (`key:` + `  - a`) liest er. Alles andere aus dem Vault bleibt Daten (`fremd()`).
- **Sicht symmetrisch (29.09., D-B #92):** `scope: privat` sieht NUR die Eigentümerin/der Eigentümer (`owner`, ohne Angabe der Haupt-Inhaber — seit 09.10. `vaultPersonen()`/`sichtAus` in lib/manni/vault.ts aus den Konten, nie feste Namen; `intern` = volle Mitglieder des Haushalts der Inhaber, Systemlauf `AGENT` sieht nie `privat`) — auch die eine Person nicht die privaten Notizen der anderen. Am Mac liest die App den Vault zuerst unter `~/Vaults/MAKE/Make.Claude` (VAULT_UMZUG_ANLEITUNG.md), sonst auf dem Schreibtisch. Brain-Index mit `PRAGMA secure_delete=ON`.
- Lokal NIE in Kevins echten Vault schreiben; Tests setzen `MAKE_VAULT_DIR` auf einen Temp-Ordner und `MAKE_OS_DOKU_WURZEL=aus`. Embeddings sind im Test aus.
- **Server-Vault ist die Wahrheit (Kevin 29.09., `BRAIN_SERVER_PLAN.md`):** drei Bereiche — eure Notizen (nur Menschen), `_App/` (generiert),
  `_inbox/` (Vorschläge von Manni: Konsolidierung, Regeln, Erkenntnisse, App-Tagesbericht). Die App schreibt NUR in einen konfigurierten Vault
  (`lib/brain/vault-ziel.ts` `vaultZiel`: `MAKE_VAULT_DIR`, auf dem Server `/vault`; Schreibtisch/iCloud/`~/Vaults`/`~/Documents` auf dem Mac werden
  abgelehnt, auch per Symlink) — ohne Ziel nichts, Grund im Log. Tests: Temp-Ordner.
- **App → Brain-Brücke (29.09., S2/B2):** Leitplanken an EINER Stelle `lib/brain/app-material.ts` (`aufgabeSichtbar`, `nurIch` — liest das kommende
  Feld „nur ich“ tolerant, `imPapierkorb` — `geloeschtAm` tolerant): nichts an Art.-18-Kontakten (nur „n ausgeblendet“), keine Kontakt-Notizen/-Daten,
  keine IBAN, nur Titel/Status/Links; Privat-Space nach Einstellung `brain-bruecke--<haushalt>` (`privat: 'anzahl'` Standard = nur Zahlen · `'voll'`),
  Route `/api/brain/app` (GET Stand · POST `{ privat }` · POST `{ aktion: 'jetzt' }`). Texte über `md()`/`zitat()` (keine Wikilinks/HTML aus Daten).
  - **App-Tagesbericht** (`lib/brain/app-bericht.ts`): je Tag EIN Vorschlag „App-Tagesbericht JJJJ-MM-TT“ in `_inbox/zoe` (erledigte Aufgaben je Projekt,
    Projekt-Notizen Titel + Kurzfassung, Angebote, Deal-Stufen, Mandate neu/beendet, Manni-Entscheidungen, Zeit je Mandat der Woche) — ohne Modell,
    idempotent auch nach Annehmen/Ablehnen (`vorschlagAblegen(…, { tag, einmalig })`), nichts an leeren Tagen, > 7.900 Zeichen sichtbar gekürzt.
  - **`_App/`-Spiegel** (`lib/brain/app-spiegel.ts`, direkt geschrieben, nur mit `MAKE_OS_APP_SPIEGEL=an` — einschalten erst auf Kevins Wort):
    `Projekte/<Space>/<Projekt>.md` (Beschreibung, Notiz, offene/erledigte Aufgaben mit Links; Privat standardmäßig nur `Projekte/Privat.md` mit Zahlen),
    `Mandate/<Firma>.md` (Mandate, Aufgaben, Zeit dieser/voriger Monat, Angebote), `Angebote.md`, `Entscheidungen/<JJJJ-MM>.md`, `Woche/<JJJJ>-KW<NN>.md`.
    Kopf `type: app-spiegel` + „Automatisch aus MAKE OS — nicht von Hand bearbeiten.“ Nur bei Änderung (atomar), Dateien ohne diesen Kopf werden nie
    überschrieben, verwaiste Spiegel unter Projekte/ und Mandate/ fallen weg, Entscheidungen/Wochen bleiben. Läufe: nächtlich in `konsolidieren`
    (erzwungen, mit dem Tagesbericht), im Takt über `indexFrischHalten` (Riegel `brain-app-spiegel` = Tag + Stand von tasks/crm/kontakte/Entscheidungen),
    nach Manni-Entscheidungen gebündelt (`spiegelAnstossen`, 1 Min.). `_App` ist aus dem Vault-Index ausgenommen (`AUSGESCHLOSSEN` in lib/manni/vault.ts).
- **Such-Index der Arbeitsbestände `app_chunks` (29.09., B3, `lib/brain/app-index.ts`):** dieselbe SQLite wie der Brain-Index, eigene Tabelle + FTS5
  (Aufgaben Titel/Beschreibung/Notiz, Kommentare je Zeile, Projekte Titel/Beschreibung/Notiz, Angebote Titel/Einleitung, Mandate). Jede Zeile trägt
  `haushalt` + `privat`; die Sicht steht IN der Abfrage (`appSuche`), nie nachträglich filtern. Papierkorb, „nur ich“, Art.-18-Bezug gar nicht im Index.
  Abgeleitet: `appIndexNeuBauen()` (auch POST `/api/brain/index { aktion: 'arbeit' }`), inkrementell `appIndexAktualisieren()` je Zeilen-Hash — vor jeder
  Suche, wenn sich tasks/crm/kontakte geändert haben (`speicherStand`), und im Takt. Embeddings bewusst nicht (optional).
  **Eine Suche für Manni:** `suche_arbeit` (`lib/manni/arbeit-werkzeug.ts`, frei, LESEND, SELBST_GEKAPSELT) fragt Vault (`suche`, Sicht der Person) und
  `app_chunks` und mischt nach Rang; Kopfzeile nur Zahlen, Treffer im `fremd()`-Block mit Links (`WEG.aufgabe`, Projektseite, `WEG.angebot`, `WEG.mandat`).
- **Manni-Entscheidungen dauerhaft (29.09., B1, `lib/manni/entscheidungen.ts`):** jede Stapel-Entscheidung (freigegeben · abgelehnt · fehlgeschlagen ·
  zurück an Manni) mit Person (`entschiedenVon`), Art, Bezug (Kontakt-Kennungen als Fingerabdruck), Grund (eigener Text der Person) und jede Werkzeug-Ausführung
  (nur Feldnamen) gehen in derselben Sperre nach `zoe-entscheidungen--<haushalt>--<JJJJ-MM>` — nur anhängend wie das Änderungsprotokoll. `zoe-stapel`
  (200 Erledigte) und `zoe-protokoll` (500) kürzen nur Festgehaltenes (`protokolliert`/`dauerhaft`), Altbestand wird vorher nachgetragen, scheitert das,
  bleibt er stehen. Freigeben beansprucht zuerst in der Sperre (`beanspruche` → Status `in_arbeit`, verwaist nach 10 Min.), dann ausführen, dann
  `entscheide(…, { von, ausArbeit: true })`, bei Fehler `loslassen`; `entscheide` entscheidet nur Offenes (sonst `null` → 409). CRM-Arten ohne Stand sind
  zusätzlich idempotent über die Vorschlags-Kennung (Aktivität `vorschlagId`, Follow-up `fu-<v-…>`, Beitrag `b-…`, Newsletter `nl-…`, Segment `seg-…`,
  Gäste `tn-…-i`). Grund > 400 Zeichen bzw. „Ändern & freigeben“ über den Grenzen → 413 mit Grund, nie gekürzt. Test `tests/manni-entscheidungen.test.ts`.
- `gatherBrain` (lib/brain.ts) liest Aufgaben über `ladeAufgaben` → `aufgabenFuerBrain` (nur Hauptaufgaben, ohne Papierkorb), nur für Personen im
  Haushalt des Inhabers; `mandate_lage` zeigt die Zeit je Mandat der Woche (`lib/zeitmessung/mandate-server.ts`). Test `tests/brain-app-bruecke.test.ts`.

## Nachträge aus „Doku“
- **Obsidian ist Wissensbank Nummer eins (24.09.2026).** `lib/manni/vault.ts`
  liest `~/Desktop/MAKE/Make.Claude` zuerst, dann die iCloud-Doku. Es gelten
  Kevins Regeln aus dem Vault (`AGENTS.md`, `Vertraulichkeitsregeln.md`):
  `scope: privat` nie an Agenten/Hintergrundläufe und nie in Texte nach außen;
  Schreiben nur als Protokoll oder Anhang an `Offene_Fragen_Brain`,
  `Taskmanagement_Brain`, `Zoe_Log` — Fundament und Quellen nie, im Ordner
  MAKE wird nichts gelöscht. Seite `/os/wissen` mit Chat „Fragen“
  (`lib/manni/brain-chat.ts`, nur lesend, antwortet nur aus Notizen mit Quelle),
  Tests `vault-sicht`/`markdown`/`brain-chat`.
- **Das Gedächtnis liegt im Obsidian-Vault**, nicht nur im Repo:
  `iCloud/Make Privat ❤️/MAKE OS/05 Wissen/MAKE OS/`. Einstieg dort:
  `MAKE OS — Karte.md`. 21 verlinkte Notizen (07.09.2026) mit dem kompletten
  Weg seit 19.06., allen Entscheidungen samt Begründung, den Fehlern und ihren
  Lehren, der Codelandkarte, dem tragenden Code im Original und Kevins
  Wunschliste. **Vor größeren Umbauten dort nachlesen** — die Begründungen
  stehen nirgends sonst. Manni findet die Notizen über `suche_wissen`.
  Achtung: der Vault liegt in iCloud — dort niemals Schlüssel ablegen.

## Brain in Vision Control (18.12., Paket B2; Wächter `tests/brain-kugel.test.ts`, `tests/vision-brain.test.ts`)
- **Knopf „Brain“** neben Business · Privat (`components/os/manni/VisionModusSchalter.tsx`) ist KEIN dritter Modus: `WEG.manniBrain(space)` = `/os/manni?ansicht=brain`,
  `istBrainAnsicht`/`VISION_ANSICHT_BRAIN` (lib/manni/huelle.ts; die Hülle ist dort „offen“). Ansicht `components/os/manni/VisionBrain.tsx` liest NUR
  `GET /api/brain/punkte?space=<Modus>`; Klick öffnet über `buehneOeffnen`, „Manni fragen“ legt die Frage über `MANNI_FRAGEN_EREIGNIS` ins Gespräch (nie gesendet).
- **Zwei Darstellungen derselben Punkte:** „Netz“ wie Obsidians Graph (`components/os/kugel/BrainNetz.tsx`, Canvas 2D, Rechnung rein in `lib/brain/netz.ts`:
  Raster-Abstoßung, Federn, Zug zur Gruppe; Stichworte optional als Knoten `tag:<name>`) und „Kugel“ (`BrainKugel` mit `oeffnen`/`space`/`hoehe`).
- **Alle Obsidian-Infos:** Notizen haben einen EIGENEN Deckel (`NOTIZ_DECKEL`, zählt nicht gegen `PUNKTE_DECKEL`), Links bis `NOTIZ_LINKS_MAX`; Wikilinks aus Rumpf UND
  YAML-Kopf (`verweise` in lib/manni/vault.ts, ≤ 200), aufgelöst über Titel und Pfad (`notizZiele` in kugel-server.ts, nur unter SICHTBAREN Notizen). Notiz-Punkte tragen
  zusätzlich `gruppe` (Ordner-Bereich `bereichVon`) und `tags` (`tagsSaeubern`) — nie Text. Sicht-Regel unverändert an der einen Filterstelle `kugelPunkteFuer`.
- **Wie Obsidian lesen (19.12., zwei Prüfrunden; Wächter `tests/brain-obsidian-graph.test.ts` mit erfundenem Mini-Vault):** Links und Stichworte NUR über `lib/brain/obsidian-text.ts`
  (`wikiVerweise` · `mdVerweise` · `textTags`, ohne Code/Kommentare, `[[X\|Anzeige]]` in Tabellen, `[t](Pfad.md)`, `#tag` im Text; `Notiz.mdVerweise`/`textTags` optional).
  Auflösung `notizZiele(link, quelle, art)`: `./`/`../` relativ; reiner Name → eigener Ordner, Ordner darüber, Wurzel (Brain vor Doku), kürzester Pfad — nie über die
  Pfad-Tafel; Namen in NFC. Links ins Unsichtbare = keine Kante und kein Knoten; Links ins Leere seit 19.12. Geisterknoten (Abschnitt unten). Gesundheit auch über `#…` im Text. Gekürzte Verknüpfungen zählt
  `linksGekuerzt` (Oberfläche nennt sie). Dubletten nur über zwei Wurzeln oder bei gleichem Dateinamen (leere Notizen bleiben Knoten). Netz: `netzSicht` für Filter,
  `netzFertig(…, budgetMs)` — nie ohne Zeitbudget im Browser rechnen.
- **Geister, Aliasse, große Notizen, Stichwort-Zähler (19.12., Runde 3; Wächter in `tests/brain-obsidian-graph.test.ts` › „Runde 3“):**
  - **Geisterknoten** wie Obsidian: ein Link, der auf KEINE gelesene Notiz zeigt (auch nicht auf eine verborgene — `notizZiele` über ALLE Notizen, `irgendeine` in
    kugel-server.ts), wird `RohPunkt.geister` der Quelle; nie für Anhänge (Bild/PDF/Canvas…), Namen mit Gesundheitsbezug, Pfade in fremde private oder ausgeschlossene
    Ordner, Namen > 200 Zeichen. `kugelPunkteFuer` baut sie NUR aus behaltenen (sichtbaren) Notizen — sie erben deren Sicht — als `KugelAntwort.geister`
    (`{ id: 'geist:<schluessel>', titel, von[] }`, `geistSchluessel`: NFC, klein, ohne `.md`), je Notiz bis `NOTIZ_LINKS_MAX` (Rest in `linksGekuerzt`), insgesamt
    `GEISTER_DECKEL` (die meistverlinkten zuerst, Rest `geisterGekuerzt`). Netz: Knoten-Art/Gruppe `geist` (blass, nicht anklickbar, Karte „Notiz fehlt“, Gruppe
    „Fehlende Notizen“ ausblendbar); ein Geist ohne sichtbare Quelle fällt weg. Bekannt und gewollt: dass ein Geist FEHLT, verrät nur, dass es irgendwo eine Notiz
    des Namens gibt — nie, wem oder was darin steht.
  - **Aliasse:** `aliases:`/`alias:` im Kopf (Liste, mehrzeilig oder EIN Wert — ein Wert wird nie an Kommas geteilt; Inline-Listen trennen nur außerhalb von
    Anführungszeichen) über `aliasseAus` (vault.ts, NFC, ≤ `ALIASSE_MAX`). Auflösung in `notizZiele`: ein Dateiname/Titel gewinnt immer vor einem Alias; gleicher
    Alias an mehreren Notizen → die nächste (eigener Ordner, darüber, Wurzel, kürzester Pfad). `#Überschrift`/`|Anzeige` fallen vorher weg.
  - **Große Notizen** (> `NOTIZ_GROSS_AB` = 400 KB) stehen NICHT in `Bestand.notizen` (Suche, Index, Regeln unverändert), sondern in `Bestand.grosse`: Kopf aus den
    ersten 256 K Zeichen (Sicht!), Stichworte aus der GANZEN Datei stückweise (ein `#gesundheit` ganz unten hält sie fern), Links werden nicht ausgewertet. Im Netz
    `gross: true` mit Hinweis; Kopf, der nicht schließt, oder > 32 MB → gezählt `grossUngelesen`, nie gezeigt. `notiz()` liest bei ihnen nur einen Ausschnitt
    (Anfang bzw. bei Protokollen das Ende) mit Hinweis.
  - **Stichworte nie still gekürzt:** Kopf bis `KOPF_TAGS_MAX` (Rest `Kopf.tagsMehr`), am Punkt bis `TAGS_MAX` (32, `tagsMitRest`, Rest `tagsMehr`), Summe
    `tagsGekuerzt` in der Antwort. Die Zeile über dem Netz nennt fehlende Notizen, große Notizen, ungelesene und alle Gekürzten.

## Manni ändert eine Notiz — nur als Karte (23.12.; Wächter `tests/manni-brain-wege.test.ts`)
Inhaber 23.12.: „… Manni wirklich darauf zugreifen lassen, er dann auch Sachen ändern kann, wenn etwas wichtig ist.“ Die EINE Ausnahme von „nie Notizen überschreiben“:
- **`notiz_aendern`** (ersetzt in EINER Notiz den Text unter EINER Überschrift oder EINE wörtliche Textstelle) und **`notiz_verknuepfen`** (fügt `[[Ziel]]` in den Abschnitt
  „Verknüpft“ ein, legt ihn am Ende an) — lib/manni/notiz-aendern-werkzeug.ts, Vertrag `vorschlag`, Gruppe `wissen`, Bereich `brain-aendern` der Werkzeug-Wahl. Im Gespräch
  legt das Werkzeug NUR die Karte (vorher/nachher gekürzt zur Anzeige, nur Text dieser Notiz; Eingabe `_stand` = sha256 der Datei vom Server); erst das Ja (`kontext.freigegebenVon`)
  schreibt — atomar und nur, wenn die Datei noch GENAU so ist (sonst `konflikt`, „Karte veraltet“). Ans Modell gehen nur Kennung und feste Sätze.
- **Rechnung rein** in `lib/brain/notiz-aendern.ts` (`aenderungPlanen`: nur der Rumpf, der YAML-Kopf bleibt Byte für Byte; Textstelle genau einmal, sonst Rückfrage; Abschnitt bis zur
  nächsten Überschrift gleicher/höherer Ebene, neuer Text ohne solche Überschrift; leerer Text = nie). **Prüfungen** in lib/manni/vault.ts `aenderungVorbereiten`/`aenderungAnwenden`
  (bei der Freigabe ALLES neu, nie gespeicherten `_`-Feldern trauen): Sicht wie die Brain-Leser (Privat = die Person, sonst Agenten-Sicht — nie `scope: privat` im Business),
  nur Wurzel `make`, nur innerhalb von `vaultZiel()` (realpath), keine Symlinks, kein `..`/absoluter Pfad, nie Fundament/Quellen und nie Anweisungs-Notizen
  (`AENDERN_GESPERRT_NAMEN`), große Notizen nur in Obsidian. Nie löschen, umbenennen, verschieben.
- Notiz-Suche (`finde`) seit 23.12.: Pfad-Enden nur an einer Ordnergrenze (`…/X.md` — vorher traf „Log.md“ auch „Zoe_Log.md“), Namen in NFC.

## Privat-Vault (24.12., Plan `PLAN_2412_REHA_VAULT.md` › Block A; Wächter `tests/privat-vault.test.ts`)
- **Eigener Vault-Ordner nur für Privat**, getrennt vom Business-Vault: Ort NUR über `privatVaultZiel()` (`lib/brain/vault-ziel.ts`, Umgebung
  `MAKE_VAULT_PRIVAT_DIR`) — gleich, verschachtelt oder per Symlink mit dem Business-Vault verbunden → abgelehnt. Darin je Person ein Ordner
  (`privatOrdnerName`) und „Gemeinsam“; Ordner `Gesundheit` (eigen) zählt als Art.-9-Notiz (lesen an die KI nur mit (b), schreiben nur mit (a)).
- Regeln rein in `lib/brain/privat-vault.ts` (Pfade, `privatLaufSperre`: Person Pflicht, nie Hintergrund/Agent, nur Sicht Privat, nur volle Mitglieder mit
  Bereich Privat), Schreibstelle `lib/brain/privat-vault-server.ts` (anlegen nie überschreibend, anhängen nur ans Ende, Export/Löschen fürs Konto in
  `lib/datenschutz/konto-daten.ts`). Die Server-Funktionen prüfen KEINE Sicht — jeder Aufrufer ruft vorher `privatLaufSperre`.
- Manni: `privat_notizen` (lesen, gekapselt, Quelle `privat-notizen` vertraulich) und `privat_notiz` (Karte; geschrieben erst nach dem Ja), nur Modus Privat
  (Bereich `privat-notizen` in `werkzeug-wahl.ts`). Der Business-Vault, die Brain-Suche und der Index lesen den Privat-Vault nie.
- Server: Ordner + Umgebung (`MAKE_VAULT_PRIVAT_DIR`) und Aufnahme in die Sicherung sind Einmal-Schritte beim Upload (UPDATES.md) — ohne Variable gibt es den Bereich nicht.
