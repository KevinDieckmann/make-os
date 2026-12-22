# Bereichsregeln `lib/ablauf`

## Ablauf-Kern (18.12., Vision Control, Paket F1; Auftrag `VISION_CONTROL_BAU.md` › 1.1; Wächter `tests/ablauf-kern.test.ts`, `tests/ablauf-power-hour.test.ts`)
Ein Ablauf ist eine Liste von Schritten mit Zustand AUF DEM SERVER — die Oberfläche zeichnet nur, was der Server sagt.
- **Bestand je Haushalt UND Bereich:** `ablaeufe--<haushalt>--business` (Register `IN_BUSINESS`) bzw. `ablaeufe--<haushalt>--privat` (`IN_PRIVAT`) — nie
  gemischt, nie ein Feld „bereich“ als Filter über einen gemeinsamen Bestand. Name nur über `ablaeufeName`, Aufzählen nur über `ABLAEUFE_MUSTER`/`ablaeufeAlle()`.
- **EINE Schreibstelle** `lib/ablauf/server.ts` (`ablaufStarten · ablaufSchritt · ablaufAbschliessen · ablaufAbbrechen`): Stand/409 (`stand` = Fingerabdruck,
  nie gespeichert), höchstens `ABLAUF_GRENZEN.laufendJePerson` (3) laufende je Person und Bereich, je Art einer. Regeln rein in `regeln.ts`
  (Übergänge, Grenzen, Sicht, Frist), Typen client-sicher in `typen.ts`. Über einer Grenze 413 mit Satz — nie kürzen.
- **Zugang an EINER Stelle** `ablaufZugang(person, bereich)`: Person Pflicht (401, nie Rückfall auf eine feste Person) · Haushalt der Inhaber (403) ·
  Bereich passt zum Konto („nur Business“ nie Privat) · Team-Konto ohne Manni nie. Leser liefern NUR die Abläufe der Person im Bereich; ein fremder
  Ablauf (andere Person, anderer Bereich, anderer Haushalt) ist 404 — nie „verboten“.
- **Der Bereich kommt vom Server** (Route: `?space=`/`space`, ohne → 400; Werkzeuge: `kontext.sicht`, sonst Bereich des Gesprächs bzw. des Vorschlags) —
  nie aus der Eingabe eines Modells; kein Werkzeug-Schema trägt ein Feld dafür. Eine Art startet nur in ihrem Bereich (403 mit Hinweis auf den Schalter).
- **Arten als Daten:** je Art EINE Datei `arten/<art>.ts` (`AblaufArt { art, bereich, titel, beschreibung, aktionen, kategorien, schritteFuer, weiter,
  anzeige?, lage? }`), eingetragen mit EINER Zeile in `arten/index.ts`. `art` ist eine feste Kennung (steht in gespeicherten Abläufen — nie ändern). Der Kern
  kennt keine Art beim Namen; `abbrechen` macht er allein.
- **Wirkungen nur über die bestehenden Wege:** eine Art schreibt Fach-Bestände nie selbst — interne Handgriffe über `innen()` auf die offizielle Route
  (im Namen der Person), alles andere als Karte im Freigabe-Stapel (`lege`, Werkzeug `ablauf_weiter`); der Schritt steht dann auf `wartet_ja` mit
  `vorschlagId`. Die Art arbeitet AUSSERHALB der Schreibsperre (lesen → wirken → mit Stand festschreiben); ihre Wirkungen müssen deshalb wiederholbar
  sein (feste Kennungen, „steht schon?“ prüfen).
- **Woher ein Zug kommt** (`AblaufKontext`): `sitzung` = Klick der Person in ihrer eigenen Sitzung (Route, nicht Dienstweg) — wie der Knopf der Seite;
  `fremdGelesen` = das Gespräch hat Text Dritter gelesen → jede Wirkung nur als Karte; `freigegebenVon`/`vorschlagId` setzt allein `fuehreAus` beim Ja.
  Nach fremdem Text legt schon die Hülle (`wirkungsEntscheid`) den ganzen Zug `ablauf_weiter` als Karte ab — die Anzeige gleicht das ab (`mitFreigaben`:
  offene Karte → „wartet auf Ja“, abgelehnte → läuft wieder; nur Anzeige, nichts wird dafür geschrieben).
- **In `daten` und in gespeicherten Schritten stehen nur Kennungen, Zahlen und kurze eigene Angaben** — nie Namen, nie Text Dritter. Namen/Titel entstehen
  beim Lesen (`anzeige` der Art, über die Sicht-Stelle des Bereichs); Antworten von `ablauf_starten`/`ablauf_weiter` an Manni tragen nur Kennungen.
  Text Dritter geht nur über `lage` der Art, gekapselt (`fremd()`), mit Kopfzeile in eigenen Worten; die Art prüft den KI-Schalter ihrer Kategorie selbst.
- **Datenschutz:** Löschfrist = Löschklasse „zoe-arbeitslisten“ (beendete nach 90 Tagen, laufende nie; Morgenlauf `ablaeufeFrist`), Art. 17 tilgt die
  Kennung eines Kontakts (`person-weitere.ts`), Konto-Export/-Löschen über `ABLAEUFE_MUSTER` in `lib/datenschutz/konto-daten.ts`, Saat der Update-Probe in
  `scripts/update-probe/saat-zusatz.mjs`. Neue Felder nur additiv.
- **Route** `GET/POST /api/manni/ablauf` (Register `haushalt`; filtert selbst nach `?space=`, steht bewusst NICHT in `ROUTEN_BEREICH`). **Manni-Werkzeuge**
  `ablauf_starten` · `ablauf_weiter` (Vertrag `intern`) · `ablauf_lage` (`lesen`, selbst gekapselt) in `lib/manni/ablauf-werkzeuge.ts`; läuft ein Ablauf,
  kommen sie über `WahlEingabe.ablauf` sicher in den Zug; `/api/kimmi` antwortet nach einem Ablauf-Werkzeug zusätzlich mit `ablauf: { id }`.

## Art „Power Hour“ (`arten/power-hour.ts`, Bereich Business)
- Grundlage ist der vorhandene Bestand: Karten aus `werIstDran` (dieselbe Rechnung wie `GET /api/crm/heute`), gelesen NUR über `crmSicht` (Art. 18,
  private Notizen, IBAN). Start friert je Karte Kontakt-Kennung + Kategorie (+ Kennungen von Bezug, Follow-up, Aufgabe) ein; Ziel 4 Gespräche / 1 Termin,
  60 Minuten (`PH`); je Karte ein Schritt mit `ziel { seite: 'kontakt', kennung }`, am Ende „Abschluss“.
- `ergebnis` → `POST /api/crm/aktivitaet` über `innen()` (Art wie auf der Seite: `aktivitaetArt`); nach gespraech/termin/rueckruf ist `naechster` Pflicht;
  eigene Notiz ≤ 600 Zeichen (so viel trägt die Sitzung je Karte — darüber 413). **Werbesperre (`sperre`) aus einem Gespräch nur als Karte**; nach
  fremdem Text jedes Ergebnis nur als Karte. Wird die Person inzwischen eingeschränkt (Art. 18), wird nichts festgehalten — die Karte fällt ohne Namen heraus.
- `abschliessen` schreibt die `PowerHourSitzung` (Kennung `ph-<ablauf>`, mit `ergebnis`/`notiz` je Karte, optional `gelernt`) über `PATCH /api/crm/bestand`
  (Liste `sitzungen`) — steht sie schon, wird nichts doppelt geschrieben. `abbrechen` schreibt keine Sitzung.
- Team-Konten haben keine `crmSicht` (kein Ablauf); die Rolle „nur Business“ arbeitet wie auf der Seite.
- **Nächster Schritt mit Uhrzeit (19.12., Paket „Kette“):** `naechster.uhrzeit` (HH:MM, optional; ungültig → 400, nichts festgehalten) → nach dem Festhalten zusätzlich
  ein Follow-up MIT Uhrzeit über `/api/crm/followup` (`anlegen`, feste Kennung je Ablauf und Karte — eine Wiederholung legt nichts doppelt an; Rückruf → Art `anruf`,
  Termin → `termin`). An die Aktivitäts-Route geht weiter nur Text + Tag. Der Datensatz des aktuellen Schritts ist im Gespräch der Bezug (`lib/manni/ablauf-bezug.ts`).

## Vertriebs-Arten (18.12., Paket A1) — `followup-runde` · `pipeline-review` · `qualifizierung-runde`
- **`lage` ohne Text Dritter:** Arten liefern in `lage` nur Kennungen, Zahlen und Kennungen der eigenen Einstellungen; `ablaufLageText` lehnt eine Lage mit
  `<fremde_daten` ab (500). `ablauf_lage` ist deshalb `lesen` ohne Fremd-Quelle — Ergebnisse danach wirken direkt. Inhalte liest Manni über die Fach-Leser
  (`sales_lage` mit `kontakt`), die selbst kapseln.
- **Karte statt Wirkung** nur über `lib/ablauf/zug-karte.ts` (`brauchtKarte(k, immer?)`, `zugAlsKarte`) — `immer` für Wege, die auf der Seite nur von Hand gehen
  (Lead parken/raus). Ein Entwurf als `crm_vorschlag`-Karte hält den Schritt nicht an.
- Eingabe-Felder der Arten stehen im Schema von `ablauf_weiter` (lib/manni/ablauf-werkzeuge.ts); neue Felder nur additiv.

## Lieferung & Prozesse (18.12., Paket A4) — `lieferwoche` · `mandat-start` · `prozess-vorbereiten`
- Gelesen wird über die Fulfillment-/Prozess-Routen wie ein Klick der Person (`wieKlick` in `lib/manni/lieferung-werkzeuge.ts`); in `daten` nur Mandats-, Knoten-,
  Vorlagen- und Prozess-Kennungen. Kunden/Titel nur in `anzeige` (Bühnen-Prüfung `datensatzFund`, Art `fall`), Prozess-Schritt-Titel (eigene Bezeichnungen) in `anzeige`/`lage`.
- **Das Fulfillment schreibt nie über den Dienstweg** (Fall-Route 403): Abhaken/Starten deshalb direkt NUR aus der eigenen Sitzung (`k.sitzung`, Schritt-Leiste),
  sonst Karte über den Aktions-Katalog (`fall_starten` · `fall_schritt` · `prozess_starten`, `lieferKarte`). Onboarding-Punkte werden nie abgehakt — nur nachgeschaut.
- Werkzeuge `lieferung_lage` · `prozess_ansehen` (lesen, nur Business, Antworten ohne Text Dritter); Mitschrift per Satz = Aktion `fall_notiz`. Wächter `tests/manni-a4-lieferung.test.ts`.

## Heute & Inbox (18.12., Paket A5b) — `tag-starten(-privat)` · `inbox-durchgang(-privat)`
- Je Art EINE Fabrik für beide Bereiche (`tagStartenArt(bereich)`, `inboxDurchgangArt(bereich)`), die Privat-Kennungen in eigener Datei. Karten in beiden
  Bereichen über `zugAlsKarteIm(bereich, gruppe, …)` (`zug-karte-bereich.ts`; `zugAlsKarte` bleibt Business).
- **Tag starten:** Top 3 nur über `top3Festlegen` (Schreibstelle der Seite Heute); `lage` nur Kennungen, Quadranten, Zahlen — keine Titel.
- **Inbox-Durchgang:** in `daten` je Gespräch nur die neutrale Kennung `ig-…` (HMAC, `gespraechHandle` — WhatsApp-Kennungen tragen eine Nummer) und
  das Fach; gelesen über `stromFuer` mit der Sicht. erledigt/spaeter/aufgabe über `inboxHandgriff` (Weg der Inbox-Knöpfe), `antworten` NUR als Karte über
  `mail_antwort_vorbereiten` (nur eigene Mail-Gespräche). Wächter `tests/manni-heute-aufgaben-inbox.test.ts`.

## Marketing, Netzwerken, Events (18.12., Paket A3) — `netzwerk-runde` · `event-vorbereiten` · `event-nachbereiten`
- Listen aus denselben Regeln wie die Seiten (`pflegeKandidaten`, `gaesteZahlen`, offene Checklisten-Punkte — rein in `lib/manni/marketing-lage.ts` bzw. der Art),
  gelesen nur über `crmSicht`; in `daten` nur Kontakt-, Teilnahme-, Event- und Punkt-Kennungen, Kreis, Tage, Takt.
- Tun über die Routen: Aktivität `/api/crm/aktivitaet` (wie Power Hour), Erinnerung `/api/crm/followup` `anlegen` (Quelle `kadenz` bzw. `event` mit Bezug Event,
  vorher „steht schon?“), Punkt abhaken `/api/crm/events` `punkt`, Nachfassen `/api/crm/events` `nachfassen` (nur wenn `followUpAm` fehlt), Notiz am Ende über
  `PATCH /api/crm/bestand` mit Stand. Einladung/Danke/Nachricht nur als `crm_vorschlag`-Karte; Werbesperre und alles nach fremdem Text als Karte. Neue Kontakte vom
  Abend erfasst die Person auf der Event-Seite — die Art legt keine an. Wächter `tests/manni-marketing-a3.test.ts`.

## Gegenproben & Freigabe-Härtung (18.12., Gegenprüfung; Wächter `tests/ablauf-gegenpruefung.test.ts`)
- **Jede Karte trägt die Gegenprobe `schritt`** (Kennung des aktuellen Schritts; der Kern setzt `kontext.schritt`, `zugAlsKarte(Im)` nimmt sie über
  `kartenEingabe`, direkte `lege`-Aufrufe der Arten fügen `...(k.schritt ? { schritt: k.schritt } : {})` an; die Hülle stempelt nach fremdem Text über
  `ablaufKarteGegenprobe`). Weicht sie vom aktuellen Schritt ab, lehnt der Kern mit 409 ab (`schrittGegenprobe`) — nichts wird ausgeführt. Neue Karte einer Art: immer so.
- **Wiederholung:** ein Zug, der direkt auf einen Fach-Bestand wirkt, meldet `wirkt: true`; der Kern merkt ihn (`letzterZug`, nur Fingerabdruck + Schritt). Dieselbe
  Eingabe ohne Gegenprobe binnen 15 Min. noch einmal → 409 (`wiederholterZug`). Wirkungen bleiben zusätzlich „steht schon?“-geprüft.
- **Abgelehnte/verfallene Karte:** wartet der gespeicherte Schritt auf eine Karte, die nicht mehr lebt, läuft er für den nächsten Zug wieder (`wartendLoesen`,
  festgeschrieben mit dem Zug, Stand/409 bleibt). Die Karte wird dafür nie geändert.
- **Kaum umkehrbare Wirkungen (Werbesperre)** legen die Karte mit `rechte: 'loeschen'` (`KartenZug.rechte`) — Freigabe nur per Klick aus der eigenen Sitzung mit Stand.

## Gegenprüfung, Restpunkte (18.12.; Wächter `tests/ablauf-gegenpruefung-2.test.ts`)
- **`freigaben-durchgang-privat`** (`arten/freigaben-durchgang-privat.ts`): dieselbe Fabrik `freigabenDurchgangArt(bereich)` wie Business, eigene Kennung, Bestand
  `ablaeufe--<h>--privat`; friert NUR Karten GENAU des Bereichs Privat ein (`fgKartePasst` + `genauImBereich`), unklare brauchen erst ihren Bereich. Business bit-gleich.
- **Karten-Gruppe:** `zugAlsKarte` nimmt optional `KartenZug.gruppe` (`kartenGruppe`: ohne Angabe `markttraktion`, Privat-Gruppen → Fach Privat); Vertriebs-Arten
  geben keine an. Fristen-Durchgang legt unter `business` ab.
- **`lage` ohne Titel** gilt auch für Prozess-/Schritt-Titel (prozess-vorbereiten): Titel und Phase liest Manni über `prozess_ansehen` (gekapselt).
- **Wochen-Rückblick Privat:** Familien-Zahlen nur mit KI-Bereich „Familie“ und über `familieFuerPerson` (`wrFamilieZahlen`, ohne Archiviertes) — nie roh.

## Vertriebstag durchgespielt (18.12., Sales zuerst; Wächter `tests/ablauf-vertrieb-tag.test.ts`)
- **Bilanz am Ende jeder Vertriebs-Art** (`phBilanz` · `frBilanz` · `prBilanz` · `qrBilanz`, rein, nur Zahlen und Kennungen): steht additiv in `daten.bilanz` und als
  Satz in der Abschluss-Meldung — gegen das Ziel („Ziel erreicht“ / „es fehlen …“) und „Für morgen“ (ohne Ergebnis, nicht erreicht, Rückrufe, Deals ohne bzw. mit
  überfälligem Schritt, SQL-bereite Leads). Ehrlich: nie schönrechnen.
- **Zählung wie die Seite:** ein Termin ist auch ein Gespräch (`phZaehler`). Nach gespraech · termin · rueckruf ist `naechster` Pflicht — auch in der Follow-up-Runde.
- **Ziel je Schritt in `lage`:** Power Hour `Gesprächsziel` je Kategorie + Ausstiegskriterium der Deal-Stufe (`STUFEN.weiterWenn`), Pipeline-Review `dealZiel`.
- **Je Person nur ein Eintrag** in der Follow-up-Runde (der dringendste; Follow-up und überfälliger nächster Schritt derselben Person zählen einmal).
- **Inzwischen weg** (Kontakt/Lead/Follow-up gelöscht, abgesagt, Art. 18): der Schritt fällt ohne Namen heraus und trägt `entfallen` — er steht nie „für morgen“.
- **Jede direkte Wirkung meldet `wirkt: true`** (auch Pipeline-Review und Qualifizierung parken/raus/setze), damit „zweimal derselbe Zug“ nie den nächsten Datensatz trifft.
- Qualifizierung: nur `geprueft` ist „qualifiziert“, Teil-Antworten heißen `beantwortet`; SQL-bereit → Hinweis auf `crm_vorschlag` `deal_anlegen` (Karte).

## Termin vorbereiten für EINEN Termin (19.12.; Wächter `tests/manni-gegenstand-research.test.ts`)
- `termin-vorbereiten` nimmt beim Start optional `termin` (Kennung aus `termine_lesen`, ≤ 300 Zeichen): dann nur dieser eine — er muss unter `tvKandidaten`
  stehen (eigene, Business-Kalender, nächste `TV.tage` Tage, nicht „Belegt“, mit Bezug), sonst 409 mit EINEM Satz für „gibt es nicht / anderer Bereich / ohne Bezug“.
  Ohne `termin` unverändert (die nächsten `TV.max`). Per Satz („Bereite den Termin mit … vor“) löst der Server den Namen zur Kennung auf (lib/manni/befehle-gegenstand-server.ts).

## Züge an der Schritt-Leiste (19.12., „Tempo“; Wächter `tests/vision-tempo-ablauf.test.ts`)
- **Katalog rein in `lib/ablauf/zuege.ts`** (`ABLAUF_ZUEGE`, client-sicher): je Art EIN Eintrag — welche Züge des aktuellen Schritts als Knopf an der Leiste hängen
  (`zuegeFuer`: eintrag · abschluss · wartet). **Neue Art = Datei in `arten/` + Zeile in `arten/index.ts` + Eintrag hier** (sonst rot). Nichts erfinden: nur Aktionen aus
  `AblaufArt.aktionen`, Ergebnisse aus `ERGEBNISSE`.
- **Drei Wege:** `weg: 'zug'` + `wirkung: 'direkt'` nur interne Handgriffe (festhalten, erledigen, verschieben, abhaken, überspringen, abschließen) · `wirkung: 'karte'`
  nur, wo die Art IMMER eine Karte legt, ohne auf `k.sitzung` zu sehen (Geld `geldKarte`, Kalender-Block, Ziel-Fortschritt, Fokus) · `weg: 'manni'` (füllt nur das
  Eingabefeld vor) für alles nach außen, kaum Umkehrbares oder mit Text vom Modell: Werbesperre, Entwürfe, Mail-Antwort, Lieferung/Prozess starten, Lead raus, Deal-Stufe.
  Grund: der Klick läuft über die Route mit `sitzung: true` — dort wirkt eine Art wie der Knopf der Seite (auch „sperre“).
- Pflichtangaben als `felder` (Pfad eine Ebene tief, z. B. `naechster.datum`); `zugPruefen` prüft nur, was der Server ohnehin prüft, und kürzt nie. `wartend: true` =
  der Zug hängt auch an einem wartenden Schritt (Karte eines ANDEREN Werkzeugs — ihr Ja rückt den Ablauf nicht selbst weiter).
- Oberfläche `components/os/manni/SchrittZuege.tsx` — die EINZIGE Stelle der Leiste, die schreibt: `POST /api/manni/ablauf` `{ aktion: 'weiter', space, id, stand, schritt }`.

## Assists 19.12. spät (Wächter `tests/manni-assists-1912.test.ts`)
- **Feld-Arten `wahl` · `haken` und `felderVomServer`:** hängen die Felder eines Zugs am aktuellen Datensatz oder an Einstellungen der Instanz, liefert sie die Art über
  `AblaufArt.felder(ablauf, zug, kontext)` (optional; gelesen über die Sicht-Stelle des Bereichs, nie Namen/Text Dritter) — der Kern reicht sie nur für den eigenen laufenden Ablauf
  und nur für einen Zug hinaus, den der Katalog mit `felderVomServer` kennzeichnet (`ablaufFelder`). Geschrieben wird weiter über den normalen Zug.
- **Tasten:** `zugTasten`/`zugFuerTaste` — Ziffern nur für `weg: 'zug'` + `wirkung: 'direkt'` in der Lage `eintrag`. Ein neuer Zug bekommt seine Ziffer von selbst (Reihenfolge der Leiste).
- **„Als Nächstes“:** `naechstes.ts` — neue Art, nach der etwas folgen soll = Zeile in `NACH_ABLAUF`; Kandidaten nur aus `OHNE_ARBEIT_KEIN_START` (Start lehnt ohne Arbeit selbst ab,
  `schritteFuer` schreibt nichts — der Server ruft es zur Probe).


## Morgen mit Manni (22.12., MANNI_5X_PLAN A4; Wächter `tests/manni-morgen.test.ts`)
- Arten `morgen` (Business: welt · tag · sales · freigaben) und `morgen-privat` (welt · tag · routinen · familie · freigaben) aus EINER Fabrik `morgenArt(bereich)`;
  Regeln rein in `morgen-regeln.ts`. Business ruft nie Routinen-/Familien-Leser, Privat nie Vertrieb/CRM. Die Art schreibt nichts (nur ansehen/überspringen).
- Welt nur aus dem Bestand des letzten Abrufs (`briefingLesen`), `lage` ohne Überschriften; Börse nur Lage. Steht der Morgen auf „welt“, startet die Schritt-Leiste das Welt-Briefing (`BRIEFING_STARTEN`).
- Angebot einmal je Tag und Bereich (4–12 Uhr, `morgenAnbieten`, „Heute nicht“ je Gerät) in der Ruhe (`MorgenAngebot`), gestartet nur per Klick oder Satz („Guten Morgen“, `morgenGruss`).
