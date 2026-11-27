# Private App — Bestandsaufnahme (Etappe 0, 27.11.2026)

Grundlage: `PRIVAT_APP_PLAN.md` (Selbstständigkeit `kdc` zieht GANZ in die private Instanz; Business behält nur `kdv` + `ug`; iCloud-Mail/private
Postfächer fallen weg). Quelle der Namen: `lib/crm/speicher-register.ts` (`SPEICHER_REGISTER`, 179 Muster) + Code-Suche nach
`loadJson/updateJson/saveJson/updateJsonAsync/speicherFuer/eigenerSpeicher` + Datei-/Ordner-Bestände + Dateinamen in `.data` (nur Namen gelesen,
keine Inhalte). Nur gelesen, nichts geändert.

**Arten:** `privat` = zieht ganz um · `business` = bleibt · `gemischt` = wird nach der genannten Regel geteilt · `system` = je Instanz eigen, keine
Migration (Riegel, Caches, die neu entstehen, Protokoll-Ketten, Konten gesondert) · `wegfallen` = wird nicht umgezogen.

**Eine Grundregel für „kdc“:** Wo heute schon `bereichVon`/`gehoertZuPrivat`/`bereichVonFirma`/`wirksamerSpace` (lib/einheiten.ts,
lib/planung/bereich.ts) entscheiden, ist kdc mit der Vorgabe (Einzelunternehmen → privat) bereits Privat. **Achtung:** steht in der Live-`.env`
`NEXT_PUBLIC_MAKE_OS_EINHEITEN={"kdc":{"bereich":"business"}}` (Umstellung 02.11.), liefern dieselben Funktionen „business“ — das Umzug-Werkzeug
darf deshalb NICHT `bereichVon` der laufenden Instanz fragen, sondern muss kdc fest als privat behandeln (Teilregel „kdc ⇒ privat“ explizit).

**Fehlt im Speicher-Register** (vom Wächter nicht gefunden, weil der Name über eine Funktion entsteht): `privat-index--*`, `gesundheit-index`(`--*`),
`traktion-index` (alle über `indexName()` in lib/kennzahlen/speicher.ts), `planung-neustart--*` (lib/planung/neustart.ts), `finanzchef`
(lib/finanzen/chef/stand.ts `standName`), `startflaeche`, `umgezogen`, `import-kd-finanz-*`, Ordner `bilder-gerichte/`, `dateien/`, `archiv/`, `system/`.
Für den Wächter „jeder Bestand hat eine Art“ (Etappe 1) mit aufnehmen.

## Tabelle

### Gesundheit, Familie, Persönliches

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `vitals`, `vitals--*` | privat | Tageswerte je Person (Art. 9) | `speicherFuer('vitals', p)` lib/whoop/abbilden.ts, app/api/state/vitals |
| `sport`, `sport--*` | privat | Sport je Person | app/api/sport, lib/sport/modell.ts |
| `ernaehrung`, `ernaehrung-vorschlag` | privat | Einkauf/Plan/Profile des Haushalts | app/api/state/ernaehrung, lib/ernaehrung/modell.ts |
| Ordner `bilder-gerichte/` | privat | Fotos zu Gerichten (Hülle, `BILD_ORDNER`) | lib/store/datei-huelle.mjs `BILD_ORDNER`, lib/ernaehrung/bilder.ts |
| `gesundheit-einwilligungen` | privat | Art.-9-Einwilligungen (Nachweis) — Kopie; Nachweis bleibt zusätzlich in der alten Instanz bis Etappe 6 | lib/datenschutz/gesundheit-einwilligung.ts |
| `gesundheit-koerper`, `gesundheit-koerper--*` | privat | Körper-Profil je Person | lib/gesundheit/koerper-server.ts |
| `gesundheit-takt`, `gesundheitszeit`, `gesundheitszeit--*` | privat | Gesundheits-Takt / Zeiten | lib/gesundheit/lauf.ts |
| `gesundheit-index`, `gesundheit-index--*` | privat | Index-Verlauf (nicht im Register) | lib/gesundheit/speicher.ts `speicherFuer('gesundheit-index', p)` |
| `health-log`, `health-log--*`, `haut`, `haut--*`, `streak`, `streak--*` | privat | Tagebücher | `speicherFuer(...)` in lib/gesundheit, app/api/state/* |
| `journal`, `journal--*` | privat | Journal | `speicherFuer('journal', p)` |
| `whoop-verbindung--*`, `whoop-stand--*` | privat | WHOOP je Person (Token + Spiegel); Webhook-Adresse muss auf die private Domain umgestellt werden | lib/whoop/verbindung.ts, abgleich.ts |
| `whoop-oauth-zustand` | system | kurzlebige `state`-Werte | lib/whoop/verbindung.ts |
| `familie--*` | privat | Familie & Partnerschaft inkl. Menschen (privates Kontaktbuch, `/os/menschen` → `MenschenView`) | lib/familie/*, components/os/familie/MenschenView.tsx |
| `kompass` | privat | Kompass | app/api/state/kompass |
| `nordstern--*` | privat | Nordstern des Haushalts | lib/planung/nordstern-server.ts |
| `privat-index--*` | privat | Privat-Index (nicht im Register) | lib/privat/speicher.ts `indexName('privat-index--…')` |
| `tageslauf`, `tageslauf--*` | privat | Tagesläufe mit Tagesform (Art. 9); Business-Instanz startet neu | lib/zoe/raum.ts `eigenerSpeicher` |
| `apple-reminders-cache`, `apple-contacts-cache` | privat | Mac-Zulieferer des Inhabers (privates Adressbuch/Erinnerungen) | lib/mac.ts |
| `icloud-verbindung--*` | privat | iCloud-Zugang je Person | app/api/kalender/icloud |
| `kalender-icloud`, `kalender-icloud--*` | privat | iCloud-Spiegel (Haushalt + je Person); siehe Kopplung Kalender | lib/kalender/icloud.ts, icloud-haupt.ts |
| `haushalt-*--*` (stamm, buchungen, plan, schulden, belege, umzug) | privat | Haushaltsfinanzen | lib/finanzen/haushalt/*, .data zeigt `haushalt-{stamm,buchungen,plan,schulden,belege,umzug}--*` |
| `haushalt-chef--*` | privat | Head of Finance Haushalt | lib/finanzen/chef/stand.ts `standName(h)` |
| `grundlage` | privat | V1-Export = Selbstständigkeit (`GRUNDLAGE_FIRMA = 'kdc'`) + private Kredite (`grundlage.schulden`) — beides privat | lib/business/messen.ts:124, lib/business/speicher.ts:232 |
| `import-kd-finanz-*` (Datei) | privat | Import-Kopie der kdc-Finanzen | `.data` |
| Ordner `pruefdaten/` | privat | Haushalts-Prüfdaten (nur lokal) | CLAUDE.md Haushaltsfinanzen |

### Planung, Aufgaben, Zeit (gemischt)

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `tasks` (Aufgaben, Projekte, Listen, statusEigen, vorlagen) | gemischt | Aufgabe/Projekt/Liste nach `spaceId`: `privat` + `kdc` + `m-<firmaId>`, wenn die Firma ein Mandat mit `gesellschaft: 'kdc'` (und keins von kdv/ug) hat → privat; sonst business. Unteraufgaben folgen der Wurzel (`wurzelVon`), Meilenstein-Listen `lm-…` folgen dem Meilenstein, `sonstige-<space>` virtuell. `statusEigen` nach `spaceId`; `vorlagen` in beide kopieren. Papierkorb/Archiv mit. | types/tasks.ts:63 `spaceId`, lib/aufgaben/struktur.ts, lib/make-one/space-regeln.ts `spaceVonAufgabe`, lib/aufgaben/ebenen.ts |
| `aufgaben-dateien--*` + `.bin` in `dateien/<h>/` | gemischt | nach `projektId`/`aufgabeId` → Space der Aufgabe (wie oben). Das Feld `bereich` reicht NICHT (kdc-Space hat je nach Instanz-Einstellung `privat` oder `business`). | lib/dateien/aufgaben-regeln.ts:176 `AufgabenMeta`, aufgaben-ablage.ts |
| `ziele`, `ziele-eigen`, `ziele-eigen--*` | gemischt | `wirksamerSpace(z)` (Privat-Einheit → privat) mit kdc fest privat; abgeleitete Ziele `<eltern>~<ebene>` folgen dem Elternziel; `oberzielId` über Bereiche gibt es nicht (bezuege.ts). Fokus-Sätze `privat:jahr`/`business:jahr` nach Präfix, gemeinsamer Fokus → beide. | lib/planung/bereich.ts:29, lib/make-one/space-regeln.ts `fokusSchluessel` |
| `meilensteine` | gemischt | `meilensteinSpace` = wirksamer Bereich (Einheit kdc → privat), `mandatId` eines kdc-Mandats → privat; `wartetAuf` über die Grenze → Verweis lösen + Bericht | lib/planung/meilensteine.ts, meilenstein-kette.ts |
| `meilenstein-raum--*` | gemischt | Verlauf/Notiz je Meilenstein → folgt dem Meilenstein | lib/planung/meilenstein-raum.ts |
| `routinen` (+ `bloecke`) | gemischt | Routine: `space` (fehlt = privat) + `einheit` kdc → privat. Block: `art` ≠ business oder Einheit kdc → privat | lib/planung/routinen.ts, lib/planung/bereich.ts |
| `planung-neustart--*` | gemischt | Archiv-Läufe „Neu anfangen“: Ziele/Meilensteine im Lauf nach derselben Regel wie oben, Aufgaben-Kennungen nach `tasks` — nicht im Register | lib/planung/neustart.ts, lib/aufgaben/neustart-server.ts |
| `planung-einheiten--*` | business | Einheiten-Liste; Eintrag „Selbstständigkeit“ entfällt in Business | lib/planung/einheiten.ts |
| `kapazitaet--*`, `kapazitaet-plan--*` | business | Kapazität je Team; Zuweisungen auf kdc-Mandate und Privat-Arbeitszeit (`privatArbeitsEinheit`) fallen heraus | lib/kapazitaet/server.ts, modell.ts |
| `zeit`, `zeit--*` | gemischt | Auto-Zeit je Tag nach Schlüssel `space:bereich` → `privat:*` privat, `business:*` business. Fokus-Blöcke: `space` privat, `einheit` kdc oder `mandatId`/`firmaId` eines kdc-Mandats → privat | lib/zeitmessung/modell.ts:25 `FokusBlock`, lib/zeitmessung/einheiten.ts |
| `fokus-laufend--*` | system | laufender Fokus, flüchtig | app/api/state/fokus |
| `wochenplan`, `wochenplan--*`, `wochenplan-uebernahme` | gemischt | Altbestand (nur noch `archivBloecke`); Blöcke nach `art` wie Routinen-Blöcke; Übernahme-Stand bleibt business (UIDs) | lib/planung/wochenplan-uebernahme(-server).ts |
| `arbeitsmodus`, `arbeitsmodus--*` | system | Arbeits-Schalter, rollend 60 Tage, kein Trennfeld → je Instanz neu | lib/zoe/raum.ts |
| `onboarding`, `onboarding--*` | system | Einrichtung je Instanz neu | lib/onboarding-haken.ts |

### Finanzen (gemischt — der schwerste Teil)

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `finanzen-plan--*` (Finanzplan-Dokument) | gemischt | Business bekommt `businessSicht(d)` (nur ug + kdv, ohne `kdc.*`, `ab.*`, `selbst`, Selbstständigkeits-Zeilen/-Bausteine/-Buchungen, `steuern.kdc`, Privates). Privat bekommt `privatTeil(d)` + kdc-Achse — **plus** die Werte, die die Privat-Rechnung aus Business braucht (Gehalt `ug.kevin` für `lohnJahre`, Darlehen-Gegenseiten, Gruppe/Gesamt) → siehe Frage 1. Handwerte nach Kennung (`kdc*`/Privat-Kennungen → privat), `@<szenario>` mit. `bereiche` je Seite. | lib/finanzen/plan/sicht.ts:93 `businessSicht`, :169 `businessPfadErlaubt`, lib/finanzen/plan/business-schreiben.ts:22 `privatTeil`, lib/finanzen/handwerte.ts |
| `finanzplan` (Firmen-Konten, Rechnungen, Zahlungen, Merkposten, Produkte, uhrwerk) | gemischt | Konto `firmen[].id` = kdc → privat; `rechnungen`/`zahlungen`/`merkposten` mit `firmaId` kdc oder `privat` → privat, kdv/ug/kemaris → business. Eröffnungs-Posten `er-…` gibt es für kdc nicht. | lib/finanzen/finanzplan-bestand.ts:17/31/68 (`firmaId`), lib/make-one/liquiditaet.ts:44 |
| `liquiplan` | gemischt | `posten[].firmaId` kdc/privat → privat; kdv/kemaris/ug/ohne → business | app/api/state/liquiplan/route.ts:37/51, lib/make-one/liquiditaet.ts:126 |
| `buchungen` | gemischt | `ort` = privat oder kdc → privat; kdv/ug → business. Gegenbuchungen `bu-re-<id>`/`bu-st-<id>` folgen ihrer Rechnung | lib/finanzen/haushalt/entflechtung.ts:43, lib/wege.ts:90 |
| `business-abschluesse` | gemischt | Zeile nach Firma → `bereichVon(firma)` (kdc → privat; liegt heute schon getrennt über `/api/privat/abschluss`) | lib/business/speicher.ts:114 |
| `steuern` | gemischt | Schlüssel `kdc` + `privat` (+ `vorauszahlung.kdc/privat`, `ruecklageIst.kdc/privat`) → privat; `kdv` (+ ug) → business | lib/steuern/speicher.ts:34/97 |
| `finanzchef-einstellung` | gemischt | `rechtsform.kdc`/Steuer-Angaben der Selbstständigkeit → privat, Rest business | lib/steuern/speicher.ts:41-46 |
| `finanzchef` | business | Head of Finance Business (nicht im Register) | lib/finanzen/chef/stand.ts:42 |
| `finance` | business | alter Business-Plan (jahr, Ziele, cash) | lib/risk.ts:41, lib/zoe/werkzeuge.ts:537 |
| `business-eroeffnung` | business | 0-Punkt nur für Business-Gesellschaften (kdc nie erlaubt) | lib/business/eroeffnung.ts |
| `business-einstellungen`, `business-verlauf` | business | Index-Schwellen/Verlauf; kdc-Sicht-Einträge werden tot (bleiben liegen) | lib/business/speicher.ts:30-32 |
| `traktion-index`, `traktion-verlauf` | business | Markttraktion (nicht im Register: `traktion-index`) | lib/business/speicher.ts:186 |

### CRM / Markttraktion

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `crm` (chancen, mandate, angebote, leistungen, firmen, followups, events, kampagnen, segmente, wertelisten, lauf …) | gemischt | `mandate`/`chancen`/`leistungen`/`angebote` nach `gesellschaft` (kdc → privat, kdv/ug/`offen`/`g-…` → business). `firmen`: nur von kdc-Einträgen benutzt → privat, von beiden → in beide kopieren. `followups`/Teilnahmen nach Bezug (Mandat/Deal/Kontakt). Nummernkreis `lauf` der Angebote je Gesellschaft (`{KURZ}-A-JAHR-NR`) → kdc-Lauf privat. `wertelisten` in beide. Events/Kampagnen/Segmente → business. | lib/crm/typen.ts:58/88/111/171/232 `gesellschaft`, lib/crm/angebote.ts |
| `kontakte` (Kartei) | gemischt | Personen, die an einem kdc-Mandat/-Deal/-Angebot/-Rechnung hängen (`kontaktIds`, `kontaktId`, `firmaId` + `personenDerFirma`) → **Kopie** in die schlanke Kundenliste der privaten Instanz; sie bleiben im Business, solange sie dort ebenfalls Bezüge haben (siehe Frage 2). Private Notizen/Einwilligungen/Sperren mit. | lib/crm/stationen.ts `personenDerFirma`, lib/crm/verarbeitung.ts |
| `gesellschaften--*` | gemischt | Eintrag `id: 'kdc'` (Absender, IBAN, Logo, Steckbrief, Verträge, Organe, Beschlüsse) → privat; kdv/ug/`g-…` → business | app/api/crm/gesellschaften/route.ts:75, lib/gesellschaften/server.ts |
| `crm-dateien--*` + `.bin` in `dateien/<h>/` | gemischt | Bezug `angebotId`/`rechnungId`/`mandatId` eines kdc-Eintrags oder Logo der Gesellschaft kdc → privat (Belege, § 257 HGB); Kontakt-Dateien folgen dem Kontakt (Kopie); sonst business | lib/dateien/regeln.ts, lib/dateien/ablage.ts |
| `crm-sperrliste--*`, `datenschutz`-Grabsteine (Ordner `<daten>-grabsteine`) | business | Fingerabdrücke; für umgezogene Kunden **zusätzlich** in die private Instanz kopieren, sonst greift Art. 17 dort nicht | lib/crm/sperrliste.ts, lib/datenschutz/grabsteine.ts |
| `crm-loeschprotokoll`, `crm-loeschfristen`, `crm-scoring`, `crm-signale`, `crm-import-konflikte`, `crm-import-laeufe--*`, `events-geloescht`, `kennung-alias--*`, `uebergabe-journal--*`, `netzwerken-erfassungen--*`, `visitenkarten--*`, `head-*`, `heads-replay-*`, `traktion-*`, `meetings`, `content-entwuerfe`, `delegation-runde` | business | Markttraktion/Heads/Netzwerken | lib/crm/*, lib/heads/* |
| `kunden`, `netzwerk`, `prospects`, `stammdaten` | business | Alt-Bestände der Kartei | app/api/state/{kunden,netzwerk,prospects,stammdaten} |
| `buchung--*` (Buchungsseiten) | business | Buchungsseiten; Zielkalender kann ein iCloud-Kalender sein → Kopplung | lib/kalender/buchung-speicher.ts |
| `team--*` | business | Team des Haushalts; die private Instanz nimmt nur Kevin & Malin aus den Konten | lib/make-one/team-speicher.ts |
| `kemaris-calendar` | business | Platzhalter (liefert nichts) | app/api/kemaris-calendar |

### Kalender, Inbox, Verbindungen

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `kalender-bezug` | gemischt | Schlüssel `kalender|uid(::RID)`: `google-<person>|…` → business. iCloud-Schlüssel (letztes Stück der iCloud-Adresse, alt: reine UID) → privat für Sicherung (Art/privat/Farbe), `aufgabeId` privater Aufgaben und CRM-Bezüge von kdc; CRM-Bezüge (kontakt/firma/mandat/deal/event) zu Business-Einheiten auf iCloud-Terminen bleiben in Business (dort zeigen sie dann auf Termine, die die Business-Instanz nicht mehr liest → Frage 3). `spiegel`-Marken (Event-Spiegel) business. | lib/kalender/bezug.ts, bezug-server.ts |
| `kalender-einstellungen` | gemischt | je Kalendername (Zuordnung, Space, `belegt`, `freieTage`, `blockKalender`, `steuerVorlage`): iCloud-Kalender → privat, Google → business (Google-Namen werden zur Laufzeit ergänzt, nie gespeichert); `steuerVorlage` beide | lib/kalender/einstellungen.ts, space.ts, belegt.ts |
| `calendar-cache` | system | entsteht aus dem Abgleich je Instanz neu | lib/mac.ts:24, lib/kalender/icloud.ts |
| `kalender-sicherung` | system | tägliche ICS-Sicherung je Instanz | lib/kalender/sicherung-server.ts |
| `kalender-google--*`, `kalender-umzug-sicherung--*` | business | Google Workspace | lib/kalender/google/stand.ts, umzug.ts |
| `google-verbindung--*` | business | Kalender + Gmail | lib/google/verbindung.ts |
| `google-oauth-zustand`, `oauth-states` | system | kurzlebig | lib/google/verbindung.ts, lib/oauth.ts |
| `oauth-tokens` | gemischt | `whoop` (Alt, wird ohnehin in `whoop-verbindung--<inhaber>` übernommen) → privat; `m365`/Rest → business | lib/oauth.ts, lib/whoop/verbindung.ts |
| `gmail-stand--*`, `gmail-text--*` | business | Gmail | lib/gmail/* |
| `whatsapp-spiegel`, `whatsapp-zustand`, Ordner `whatsapp-medien/` | business | Business-Nummer | lib/whatsapp/* |
| `postfaecher--*`, `postfach-zugang--*`, `imap-stand--*`, `imap-text--*` | gemischt → teils wegfallen | Postfach-`bereich`: `privat` (iCloud-Mail) → **wegfallen**; Gesellschaft/`g-…` → business. Spiegel nach `postfachId` | lib/postfach/register.ts, spiegel.ts |
| `inbox-zustand--*` | business | Gesprächs-Schlüssel privater Postfächer fallen weg (`im~<pf>~…`) | lib/inbox/zustand.ts |
| `apple-mail-cache` | wegfallen | private Mac-Mail | lib/mac.ts |
| `inbox-status`, `inbox-absender`, `inbox-triage`, `m365-postfach`, `microsoft-inbox` | business | Altbestände (werden nicht mehr geschrieben), bleiben liegen | lib/inbox/zustand.ts (Übernahme) |
| `telegram` | system | Kopplung je Instanz — siehe Frage 5 (ein Bot-Token kann nur an einer Instanz hängen) | lib/telegram.ts |

### ZOE, Brain, Meldungen, Flächen

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `zoe-stapel` | gemischt | offene Vorschläge nach `bezug` (Aufgabe → Space; CRM → Gesellschaft) bzw. Werkzeug-Gruppe (`ki-werkzeuge.ts`: gesundheit/familie/haushalt → privat); entschiedene bleiben als Nachweis in Business | lib/zoe/stapel.ts, lib/datenschutz/ki-werkzeuge.ts |
| `zoe-verlauf`, `zoe-empfang`, `zoe-auftraege` (alt `jarvis-auftraege`), `zoe-protokoll`, `zoe-entscheidungen--*`, `zoe-chargen--*` | gemischt (ohne Trennfeld) | Vorschlag: bleiben als Nachweis in Business, private ZOE startet leer (Plan: „ZOE nur mit privatem Wissen“) | lib/zoe/entscheidungen.ts |
| `zoe-gedaechtnis` | gemischt | Merksätze ohne Bereichsfeld → einzeln zuordnen (Frage 4) | lib/zoe/gedaechtnis.ts |
| Brain-Vault (`MAKE_VAULT_DIR` / `/vault`) | gemischt | Notizen mit `scope: privat` (+ `owner`) → privat; `_App/` = generiert → system (neu erzeugt); `_inbox/` ZOE-Vorschläge → business; Regeln (`00. Fundament/Regeln`) → beide | lib/zoe/vault.ts `darfSehen`, lib/brain/vault-ziel.ts, app-spiegel.ts |
| `brain-index.sqlite`, `app_chunks` | system | abgeleitet, je Instanz neu gebaut | lib/brain/index-ort.ts |
| `brain-bruecke--*`, `brain-app-spiegel`, `brain-konsolidierung` | system | Einstellung/Riegel je Instanz (`zeitFreigabe` neu setzen) | lib/brain/app-material.ts |
| `meldungen--*` | gemischt | ungelesene nach `link`/`bezug`: Aufgabe im privaten Space, `/os/gesundheit…`, `/os/familie…`, Art `verbindung` WHOOP/iCloud → privat; Rest business; gelesene können wegfallen | lib/meldungen/melden.ts:30, regeln.ts:51-55 |
| `flaeche`, `flaeche--*` | gemischt | Layout je `seite`: home/`uebersicht-privat`/gesundheit-*/ernaehrung/familie-*/journal/fokus → privat; business/markttraktion-*/finanzchef/loops/zahlen → business; `uebersicht-business` business; `home` (Alles) in beide | lib/flaeche/modell.ts, `HEUTE_FLAECHE` |
| `performance`, `performance--*` | system | Score, wird neu gerechnet | lib/performance.ts |
| `dashboard`, `startflaeche` | system | Alt-Anordnungen (`startflaeche` nicht im Register) | .data |
| `backlog`, Ordner `bauplan-bilder/` | business | Bauplan der Software (Melden aus der privaten App → Brücke oder eigenes Board, Etappe 1) | lib/bauplan/speicher.ts:20 |

### System / Protokolle / Konten

| Bestand | Art | Teilregel / Begründung | Code-Belege |
|---|---|---|---|
| `konten` | system | gesondert: Konten Kevin & Malin mit Hash/2FA/`kdf` übernommen, `einstellungen` neu (2FA-Pflicht) | lib/zugang/konten.ts |
| `aenderungsprotokoll--*`, `leseprotokoll--*`, `anmeldungen`, `aenderungen`, `protokoll-siegel`, `protokoll-pruefung` | system | Ketten bleiben als Nachweis in der alten Instanz, private startet eigene Kette | lib/store/protokoll-kette.ts |
| `ki-protokoll--*`, `ki-einstellungen`, `ki-verbrauch`, `ki-stand` | system | je Instanz (Vorgabe neue Instanz „sparsam“ → bewusst „kompatibel“ setzen?) | lib/datenschutz/ki-einstellungen.ts |
| `datenschutz-einrichtung`, `datenschutz-pannen`, `datenschutz-grabsteine`, `datenschutz-migration` | system | je Instanz eigene Einrichtung/Verzeichnis | lib/datenschutz/* |
| `absichten--*` | system | müssen vor dem Umzug leer/abgeschlossen sein | lib/store/absichten.ts |
| `agent-log`, `agents-config`, `client-fehler`, `nutzung`, `anwesenheit`, `arbeitsplatz`, `labels`, `ordnung`, `filter`, `spaces`, `willkommen`, `tagesstart`, `bauzeit`, `fokus-regler`, `hoi-*`, `demo-instanz`, `anfragen-ergebnis`, `umgezogen` | system | Riegel, Einstellungen, Zähler | diverse |
| Ordner `archiv/`, `system/`, `backup/`, Sicherungen | system | bleiben in der alten Instanz; private bekommt eigene Sicherung (age, Generationen) | deploy/sicherung.sh |
| Ordner `dateien/<haushalt>/*.bin` | gemischt | nur über die Metadaten (`crm-dateien--*`, `aufgaben-dateien--*`, Belege der Haushaltsfinanzen) zuordnen; neu verschlüsseln (AAD Haushalt/Kennung) | lib/dateien/ablage.ts, lib/store/datei-huelle.mjs `binAad` |

**Zählung (Tabellenzeilen, eine Zeile fasst teils mehrere Bestände):** privat 24 · business 20 · gemischt 31 · system 19 · wegfallen 1 (+ der private Teil von `postfaecher/imap/postfach-zugang`, der ebenfalls wegfällt).

## Kopplungen, die beim Auszug von kdc brechen

1. **Finanzplan-Rechenkern braucht beide Seiten.** Die eine Einkommensteuer der Selbstständigkeit rechnet mit dem Gehalt aus MAKE (`lohnJahre` aus
   `ug.kevin` + `selbst.lohnVorPlan`); Runway Privat zählt `frei` der Selbstständigkeit; Darlehen haben Geber/Nehmer über die Grenze; „Gesamt“/Gruppe
   rechnet alle Achsen. Ohne Business-Daten in der privaten Instanz fehlen ESt, Darlehen und Gesamt — ohne kdc in Business fehlen Gegenseiten.
   `lib/finanzen/rechenkern.ts` (`rechneSelbstAchse`, `lohnJahre`), `lib/finanzen/ertragsteuer.ts`, `lib/finanzen/est-gemeinsam.ts`,
   `lib/finanzen/darlehen.ts`, `lib/finanzen/szenarien.ts`, `lib/finanzen/handwerte.ts`, `lib/finanzen/plan/sicht.ts`, `lib/finanzen/plan/business-schreiben.ts`,
   `lib/finanzen/plan/hilfen.ts` (Blatt „Selbstständigkeit“, „Gesellschaften“, „Gesamt“), `components/os/finanzplan/{Geschaeft,Gesamt,Ueberblick,Planen,Baukasten,Verpflichtungen}.tsx`.
2. **Steuern.** `STEUER_FIRMEN = kdc/kdv`, ESt gemeinsam + GewSt aus `estGemeinsamFuer`, Aufgaben `steuer-<frist>` für kdc: `lib/steuern/rechnen.ts`,
   `lib/steuern/speicher.ts`, `lib/finanzen/steuern.ts`, `components/os/steuern/SteuernView.tsx`, Kalender-Steuervorlage `lib/kalender/fristen-server.ts`.
3. **Business-Index / Cockpit.** Sichten und `ladeRoh` kennen kdc (`selbstImBusiness`, `grundlageMonate`, `GRUNDLAGE_FIRMA = 'kdc'`, `FIRMEN_LABEL`),
   Operative Kennzahlen (Auslastung/Tagessatz kommen faktisch aus der Selbstständigkeit): `lib/business/speicher.ts:205-232`, `lib/business/messen.ts:124/758`,
   `lib/business/register.ts`, `components/os/business/Abschluss.tsx`, `lib/kapazitaet/kennzahlen.ts`.
4. **Liquidität, Rechnungen, Belege.** Firmenliste fest inkl. kdc, Beleg-Übernahme nimmt `firma === 'kdc'`, ZOE legt Rechnungen/Zahlungen mit `firmaId` an:
   `app/api/state/liquiplan/route.ts:51`, `app/api/beleg/uebernehmen/route.ts:60`, `lib/make-one/liquiditaet.ts`, `lib/finanzen/finanzplan-bestand.ts`
   (`rechnungSchutz`, Storno), `lib/zoe/werkzeuge.ts:116-175`, `lib/zoe/register.ts`, `lib/risk.ts`, `lib/brain.ts:148-159`, `lib/finanzen/chef/{ist-stand,prompt,stand}.ts`.
5. **CRM / Angebote / Mandate.** `Gesellschaft`-Typ und Gesellschaften-Route erlauben nur kdc/kdv/ug; Nummernkreis und Absender je Gesellschaft;
   Umsatz-Reiter ordnet Rechnungen per Mandat/Name zu (kdc-Rechnungen fehlen dann in Business-Akten); Mandats-Fristen/Liquiplan-Vorschlag; BEAN und
   Traktion zählen kdc-Mandate/-Deals als Kunden: `lib/crm/typen.ts:58`, `app/api/crm/gesellschaften/route.ts:75`, `lib/crm/angebote.ts`, `lib/crm/angebot-server.ts`,
   `lib/crm/umsatz.ts`, `components/os/crm/kontakt/UmsatzReiter.tsx`, `lib/crm/kunden.ts` (`mandatFristen`, `kundenAusMandaten`), `lib/crm/produkte.ts`,
   `lib/finanzen/produkte.ts`, `lib/crm/bean.ts`, `lib/crm/traktion.ts`, `lib/crm/verbindungen.ts` (Verweise auf umgezogene Firmen/Mandate werden „tot“).
6. **Aufgaben-Spaces.** Feste Spaces `privat · kdc · kdv · ug` + Mandanten `m-<firmaId>`; Mandanten-Space einer Firma mit kdc- UND kdv/ug-Mandat ist nicht
   eindeutig teilbar: `lib/aufgaben/struktur.ts`, `lib/make-one/space-regeln.ts`, `lib/aufgaben/einheit.ts`, `lib/aufgaben/umbau.ts`, `app/api/state/ordnung/route.ts`.
   Abhängigkeiten (`abhaengigVon`) und Erwähnungen über die Grenze werden tot.
7. **Planung/Arbeit/Kapazität.** `ZAEHLT_ALS_ARBEIT` kdc, `privatArbeitsEinheit`, Fokus-Zuordnung `arbeitImPrivat`, Zeit je Einheit/Mandat:
   `lib/einheiten.ts`, `lib/planung/bereich.ts`, `lib/planung/einheiten.ts`, `lib/kapazitaet/{server,modell}.ts`, `lib/zeitmessung/{einheiten,mandate}.ts`.
   `wartetAuf`-Ketten zwischen privaten und Business-Meilensteinen brechen.
8. **Kalender (iCloud gehört der privaten Instanz).** Business schreibt heute Blöcke/Fokus/ZOE-`plan_block`, Event-Spiegel (Make.One → „Gemeinsam“) und
   Buchungs-Termine in iCloud und liest iCloud für Verfügbarkeit: `lib/planung/bloecke-server.ts`, `lib/kalender/spiegel-server.ts`, `lib/kalender/google/ziel.ts`
   (`kalenderZiel` Rückfall iCloud), `lib/kalender/buchung-ablauf.ts`, `lib/kalender/verfuegbarkeit.ts`, `lib/kalender/freie-zeit.ts`, `lib/kalender/auswertung-server.ts`,
   `lib/crm/termin-aktivitaet-server.ts` (Meetings über `terminUid` auf iCloud-Terminen). Die Brücke „Belegt“ ersetzt nur das Lesen, nicht das Schreiben.
9. **ZOE / Brain.** `gatherBrain` mischt Nordstern, Vitalwerte, Haushalt, Mandate; Grundauftrag nennt alle Gesellschaften; kimmi/CRM-Werkzeuge kennen kdc:
   `lib/brain.ts`, `lib/zoe/grundauftrag.ts` (`gesellschaftenSatz`), `app/api/kimmi/route.ts`, `lib/zoe/crm-werkzeug-defs.ts`, `lib/heute/anstehend-server.ts`.
10. **Gesellschafts-Register.** Verträge/Fristen der kdc (`vertragsFristenLesen` → Kalender, `vertragsErinnerungen` → Aufgaben `vte-…`), Holding-Sichten:
    `lib/gesellschaften/*`, `app/api/gesellschaften/unterlagen/route.ts`.
11. **Datenschutz.** Art. 15/17 laufen dann über zwei Instanzen (Kunden der kdc in beiden), Grabsteine/Sperrliste müssen in beide: `lib/crm/person-bestaende.ts`,
    `lib/crm/person-weitere.ts`, `lib/datenschutz/grabsteine.ts`, `lib/crm/sperrliste.ts`, `lib/datenschutz/auskunft-server.ts`.

## Offene Fragen an Kevin

1. **Finanzplan in der privaten App:** Soll die private Instanz eine Kopie der Business-Werte bekommen, die ihre Rechnung braucht (Gehalt aus MAKE für die
   Einkommensteuer, Darlehen MAKE ↔ privat, Gesamt-Blatt) — eingefroren oder regelmäßig über eine zweite schmale Brücke (nur Zahlen) — oder tragt ihr das
   Gehalt in der privaten App von Hand ein und „Gesamt“ entfällt?
2. **Kunden, die beide Seiten haben:** Eine Firma/Person mit Mandat bei der Selbstständigkeit UND bei MAKE/KD Ventures — in beide Instanzen kopieren (zwei
   Akten, getrennt gepflegt) oder nur in Business lassen und in der privaten Kundenliste nur Name/Anschrift für Rechnungen?
3. **Business-Termine in iCloud:** Blöcke, Fokus, Make.One-Event-Spiegel und Buchungstermine landen heute in iCloud. Sollen sie künftig nur noch in Google
   (Business-Kalender) geschrieben werden — und die bestehenden iCloud-Termine mit CRM-Bezug vorher nach Google umziehen (Umzug-Werkzeug gibt es)?
4. **ZOE-Gedächtnis und -Verläufe:** Private ZOE leer starten (Verläufe bleiben als Nachweis in Business) und das Gedächtnis (Merksätze) einmal gemeinsam
   durchsehen und zuordnen — einverstanden?
5. **Telegram:** Ein Bot kann nur an einer Instanz hängen. Zweiter Bot für die private App, oder Telegram nur in einer der beiden?
6. **Bauplan „Problem oder Idee melden“** in der privaten App: Meldungen ins Business-Board (über eine Brücke) oder eigenes Board in der privaten Instanz?
