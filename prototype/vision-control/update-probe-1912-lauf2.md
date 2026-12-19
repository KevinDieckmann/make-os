# Update-Probe mit Altbestand

**VERLUSTFREI: nein** (Verluste durch das Update — Gegenprobe mit der alten Version eingerechnet)

- Alt (online): `4f2397684 UPDATES: Upload 03.12. vorbereitet (Reden, Brain v4, Begrüßungs-Link; Probe verl`
- Neu: `623d2f23b Einwand-Antworten selbst pflegen, Termin-Verknüpfung nur für eigene Termine`
- Datenordner: `/private/tmp/claude-501/s/805789342769/scratchpad/probe-ordner`
- Zeit: 2026-12-19T01:51:21.153Z

## Zahlen

| | vorher | nachher |
|---|---:|---:|
| Bestände | 169 | 182 |
| Einträge (mit Kennung) | 2131 | 2198 |
| Dateien | 25 | 26 |

Format nachher: Bestände je Hülle v1: 182 · mit `_v`: 0 · Dateien MKOSDAT1: 12 · klar: 5 · medien: 9 (live: nur v1, kein `_v`, MKOSDAT1).

Selbsttest der Probe (ein Eintrag und ein Feld im Nachher-Bild entfernt): ja, erkannt (ablaeufe--demo--business ablaeufe[id=ab-probe-laufend-0001] · ablaeufe--demo--business ablaeufe[id=ab-probe-beendet-0001].art)

Sichtprobe: 37 Marken aus der Saat (vorher sichtbar) in den Antworten an ihre Person gesucht — nachher nicht mehr sichtbar: 0.

## Echte Abweichungen (5)

| Art | Bestand | Stelle | vorher | nachher |
|---|---|---|---|---|
| wert-geaendert | `ereignisse--demo` | `nr` | 60 | 61 |
| wert-geaendert | `imap-stand--kevin` | `postfaecher.pf-ff6a0821-ff00-4294-ae44-45a9c6466c9c.zuletzt.neu` | 11 | 0 |
| wert-geaendert | `imap-stand--kevin` | `postfaecher.pf-ff6a0821-ff00-4294-ae44-45a9c6466c9c.zuletzt.geaendert` | 0 | 1 |
| wert-geaendert | `imap-stand--kevin` | `koepfe.pf-ff6a0821-ff00-4294-ae44-45a9c6466c9c:e:1000:3.ordner` | a | e |
| wert-geaendert | `imap-stand--lena` | `postfaecher.pf-79f465f4-f6a2-4953-866c-2c9997cb6991.zuletzt.neu` | 11 | 0 |

## Bestehende Verluste — die alte Version genauso (4)

Kein Verlust durch das Update (die Gegenprobe mit der alten Version zeigt dieselbe Abweichung bei denselben Läufen und Klicks) — aber ein Fehler, der heute schon live Daten kostet.

| Art | Bestand | Stelle | vorher | nachher |
|---|---|---|---|---|
| kennung-fehlt | `meldungen--jonas` | `eintraege[id=m-mxtrdfow-dc162452]` | {"am":"2026-12-19T01:48:42.800Z","art":"prozess","bezug":{"art":"prozess","id":"morgenlauf-2026-12-19"},"id":"m-mxtrdfow… |  |
| kennung-fehlt | `meldungen--kevin` | `eintraege[id=m-mxtrdfoa-a1840f4a]` | {"am":"2026-12-19T01:48:42.778Z","art":"prozess","bezug":{"art":"prozess","id":"morgenlauf-2026-12-19"},"id":"m-mxtrdfoa… |  |
| kennung-fehlt | `meldungen--lena` | `eintraege[id=m-mxtrdfoo-0d7b4cd6]` | {"am":"2026-12-19T01:48:42.792Z","art":"prozess","bezug":{"art":"prozess","id":"morgenlauf-2026-12-19"},"id":"m-mxtrdfoo… |  |
| kennung-fehlt | `meldungen--malin` | `eintraege[id=m-mxtrdfoi-ac2d3778]` | {"am":"2026-12-19T01:48:42.786Z","art":"prozess","bezug":{"art":"prozess","id":"morgenlauf-2026-12-19"},"id":"m-mxtrdfoi… |  |


## Formänderungen (Wert erhalten, 1)

- `crm` `mandate[id=m-demo-lumen].ziele[#2]`: PROBE Gemischt: Text in Objektliste

## Erlaubte Abweichungen (30)

- 2× crm · Klick der Probe: Gesundheit des Mandats geändert (alle fünf Werte, PATCH crm mandate).
- 1× crm · Klick der Probe: Notiz der Firma geändert.
- 2× crm · Klick der Probe: der Server stempelt „zuletzt geändert von“ (lib/crm/speicher.ts).
- 4× crm · Namenswechsel ZOE → Manni im Verzeichnis: unveränderte Standard-Texte hebt `namenswechselHeben` (lib/crm/datenschutz.ts) auf den Manni-Text — von Hand geänderte bleiben; sonst ändert sich kein Zeichen.
- 2× crm · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× crm-loeschfristen · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× finanzen-plan--demo · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× gesellschaften--demo · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 2× imap-stand--kevin · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× imap-stand--lena · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 6× protokoll-siegel · Siegel der Protokoll-Kette: Zahl der Einträge und Kopf-Hash der wachsenden Protokolle — nur steigend (lib/store/protokoll-kette.ts `siegeln`).
- 3× protokoll-siegel · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× routinen · Klick der Probe: Dauer der eigenen Routine geändert.
- 1× tasks · Klick der Probe: Priorität der Aufgabe geändert.
- 1× tasks · Zeitstempel aufgefrischt (vorher und nachher ein Zeitpunkt, nachher nicht früher) — der Server pflegt ihn (letzter Lauf, geändert am …).
- 1× ziele-eigen--malin · Klick der Probe: Fortschritt des eigenen Ziels geändert.

## Neu (in Ordnung)

- Bestände: `crm-signale`, `gesundheit-koerper`, `inbox-vorschlaege--ben`, `inbox-vorschlaege--jonas`, `inbox-vorschlaege--kevin`, `inbox-vorschlaege--malin`, `kampagnen-motor-lauf`, `kampagnen-post--demo`, `lead-mql-stand`, `prozesse-motor-lauf`, `social-medien-links`, `sport`, `zoe-stapel--demo--business`
- Dateien: 1

## Saat mit der alten Version

- ✓ Demo-Saat der alten Version — Konten 3, Team 4, CRM: Firmen 6, CRM: Kontakte 8, CRM: Produkte 4, CRM: Mandate 2, CRM: Deals 4, Produkte als Karten (Import) 8, Markttraktion-Planung 5, Social (Kanäle aus Vorlagen, Format, Folgen, Zahlen, Ziele, Automatik mit Probe) 9, Website (Angebote, Fragen, Fakten, Texte) 8, Leistun
- ✓ Zusatz: Konten kevin (Inhaber) + malin (Mitglied)
- ✓ Zusatz: Einwilligung Gesundheit (beide)
- ✓ Zusatz: Gesundheits-Routinen (beide)
- ✓ Zusatz: Haken im Gesundheits-Log (14 Tage, beide)
- ✓ Zusatz: Vitalwerte (beide)
- ✓ Zusatz: Journal (beide)
- ✓ Zusatz: Eigene Ziele + Fokus (beide)
- ✓ Zusatz: Meilenstein im Privat-Bereich
- ✓ Zusatz: Aufgaben mit Unteraufgaben, Serie, nur ich, Felder
- ✓ Zusatz: Kalender-Bezüge — 2 Bezüge
- ✓ Zusatz: Familie
- ✓ Zusatz: Ernährung
- ✓ Zusatz: Rechnungen und Zahlungen
- ✓ Zusatz: Gesellschaften (Beschlüsse, Organe)
- ✓ Zusatz: Inbox (Demo-Postfach, Zustand) — 9 Gespräche
- ✓ Zusatz: Fokus laufend + Zeitblock privat
- ✓ Zusatz: Dateien (CRM-Ablage, Aufgabe)
- ✓ Zusatz: Fläche „Heute“ gestaltet (Kevin)
- ✓ Zusatz: Onboarding-Häkchen (Kevin) — ich-sicht
- ✓ Zusatz: Bauplan-Karte
- ✓ Zusatz: CRM-Aktivität + Follow-up
- ✓ Start-Riegel — geprüft
- ✓ Betrieb starten (Lockfile, Herzschlag) — ok
- ✓ iCloud-Hauptzugang laden — ok
- ✓ Manni-WhatsApp-Prüfung — gibt es nicht
- ✓ Absichten fortsetzen (+5 s) — {"gefunden":0,"fertig":0,"weiterOffen":0,"gescheitert":0,"fehler":[]}
- ✓ Brain-Index nach dem Start (+20 s) — ok
- ✗ Takt (Systemlauf) — 404 · eingereiht ?
- ✓ Arbeiter (Aufträge der Warteschlange) — 0: 
- ✓ Morgenlauf (Systemlauf) — 200 · Angebote, Aufgaben-Serien, Aufgaben-Papierkorb, Produkte-Papierkorb, Produkte: Fortschritt, Fulfillment, Website-Eingänge, CRM-Papierkorb, Gesellschaften-Papierkorb, Vertrags-Erinnerungen, Unternehmen › Schild, Head of Recht, Mahnvorschläge, Rechnungen vorbere
- ✓ Morgenlauf: gescheiterte Schritte — Tageslauf (volle Kette): Postfächer → Termine → Aufgaben validieren → Transkripte → Lage draußen → Prioritäten-Wächter → Ausrichtung
- ✓ Morgenlauf (Kevin) — 200
- ✓ Löschfristen-Lauf (erzwungen) — {"ok":true,"ueberFrist":0,"bereinigt":{},"aufgabe":"keine","grabsteine":{"entfernt":0,"uebersprungen":true},"text":"0 Kontakte über der Frist (Aufgabe keine) · 0 technische Einträge bereinigt"}
- ✓ Altform: Mandats-Ziele als Texte, ohne Kennung, mit Soll/Ist — Nordwerk: 2 Texte · Lumen: ohne Kennung, voll, gemischt
- ✓ Altform: Freigabe-Stapel als eine Datei (zoe-stapel) — 2 offene Vorschläge im Altbestand
- ✓ Altform: Manni-Gedächtnis und -Protokoll als eine Datei — 2 Merksätze, 1 Protokolleintrag im Altbestand
- ✓ Neuer Bestand: geführte Abläufe (ablaeufe--<haushalt>--business|privat) — 2 Abläufe Business (laufend, beendet), 1 Privat
- ✓ Neue Bestände: Morgen-Briefing (welt-briefing, welt-briefing-gesehen--<person>) — 1 eigene Quelle, 1 Meldung, gesehen-Tag
- ✓ Neue Fächer: Gedächtnis, Protokoll, Aufträge je Haushalt und Bereich; Push-Abos je Person — 2 Merksätze, 1 Protokoll, 1 Auftrag in den Fächern, 1 Push-Abo

Lesende Routen: 1207 Aufrufe · 200: 916 · 303: 1 · 307: 17 · 400: 115 · 401: 6 · 403: 94 · 404: 58

## Lauf der neuen Version

- ✓ Start-Riegel — geprüft
- ✓ Betrieb starten (Lockfile, Herzschlag) — ok
- ✓ iCloud-Hauptzugang laden — ok
- ✓ Manni-WhatsApp-Prüfung — ok
- ✓ Absichten fortsetzen (+5 s) — {"gefunden":0,"fertig":0,"weiterOffen":0,"gescheitert":0,"fehler":[]}
- ✓ Brain-Index nach dem Start (+20 s) — ok
- ✓ Takt (Systemlauf) — 200 · eingereiht 0
- ✓ Arbeiter (Aufträge der Warteschlange) — 0: 
- ✓ Morgenlauf (Systemlauf) — 200 · Angebote, Aufgaben-Serien, Aufgaben-Papierkorb, Produkte-Papierkorb, Produkte: Fortschritt, Fulfillment, Website-Eingänge, CRM-Papierkorb, Gesellschaften-Papierkorb, Vertrags-Erinnerungen, Unternehmen › Schild, Welt-Briefing, Manni: Was hängt, Head of Recht, M
- ✓ Morgenlauf: gescheiterte Schritte — Tageslauf (volle Kette): Postfächer → Termine → Aufgaben validieren → Transkripte → Lage draußen → Prioritäten-Wächter → Ausrichtung
- ✓ Morgenlauf (Kevin) — 200
- ✓ Löschfristen-Lauf (erzwungen) — {"ok":true,"ueberFrist":0,"bereinigt":{},"aufgabe":"keine","grabsteine":{"entfernt":0,"uebersprungen":true},"text":"0 Kontakte über der Frist (Aufgabe keine) · 0 technische Einträge bereinigt"}
- ✓ Klick: Routine abhaken (Kevin, PATCH health) — Tage im Log: 14
- ✓ Klick: Aufgabe ändern (Kevin, ganze Zeile mit Stand) — t-probe-haupt
- ✓ Klick: Kalender lesen (Kevin) — 0 Termine
- ✓ Klick: eigene Routine anpassen (Malin, teil mit Stand)
- ✓ Klick: eigenes Ziel fortschreiben (Malin)
- ✓ Klick: Firma bearbeiten (Kevin, CRM teil)
- ✓ Klick: Mandat bearbeiten (Kevin, CRM teil)
- ✓ Klick: Vitalwerte heute (Malin)
- ✓ Klick: Fokus-Block festhalten (Kevin)
- ✓ Klick: Familie — Wertschätzung (Malin)
- ✓ Schreibweg: gemeinsames Ziel + Meilenstein (Kevin)
- ✓ Schreibweg: Unteraufgabe an der Hauptaufgabe (Kevin)
- ✓ Schreibweg: Ernährung — Einkauf (Malin)
- ✓ Schreibweg: Journal — neuer Tag (Kevin, ganzer Bestand wie im Browser)
- ✓ Schreibweg: Gesellschaft — Beschluss (Kevin, Register)
- ✓ Schreibweg: Rechnungen & Zahlungen — Zahlung (Kevin)
- ✓ Schreibweg: Finanzplanung — Posten (Kevin)
- ✓ Schreibweg: Kapazität — Urlaub (Malin)
- ✓ Schreibweg: Kontakt — Notiz (Malin)
- ✓ Schreibweg: Sport — Lauf (Kevin)
- ✓ Schreibweg: Körper-Profil — Hebel (Kevin)
- ✓ Schreibweg: Team — freie Mitarbeit (Kevin)
- ✓ Schreibweg: Inbox — gelesen (Kevin)

Lesende Routen: 1255 Aufrufe · 200: 936 · 303: 1 · 307: 17 · 400: 143 · 401: 6 · 403: 94 · 404: 58

## Gegenprobe (alte Version, dieselben Läufe und Klicks auf einer Kopie)

- ✓ Start-Riegel — geprüft
- ✓ Betrieb starten (Lockfile, Herzschlag) — ok
- ✓ iCloud-Hauptzugang laden — ok
- ✓ Manni-WhatsApp-Prüfung — gibt es nicht
- ✓ Absichten fortsetzen (+5 s) — {"gefunden":0,"fertig":0,"weiterOffen":0,"gescheitert":0,"fehler":[]}
- ✓ Brain-Index nach dem Start (+20 s) — ok
- ✗ Takt (Systemlauf) — 404 · eingereiht ?
- ✓ Arbeiter (Aufträge der Warteschlange) — 0: 
- ✓ Morgenlauf (Systemlauf) — 200 · Angebote, Aufgaben-Serien, Aufgaben-Papierkorb, Produkte-Papierkorb, Produkte: Fortschritt, Fulfillment, Website-Eingänge, CRM-Papierkorb, Gesellschaften-Papierkorb, Vertrags-Erinnerungen, Unternehmen › Schild, Head of Recht, Mahnvorschläge, Rechnungen vorbere
- ✓ Morgenlauf: gescheiterte Schritte — Tageslauf (volle Kette): Postfächer → Termine → Aufgaben validieren → Transkripte → Lage draußen → Prioritäten-Wächter → Ausrichtung
- ✓ Morgenlauf (Kevin) — 200
- ✓ Löschfristen-Lauf (erzwungen) — {"ok":true,"ueberFrist":0,"bereinigt":{},"aufgabe":"keine","grabsteine":{"entfernt":0,"uebersprungen":true},"text":"0 Kontakte über der Frist (Aufgabe keine) · 0 technische Einträge bereinigt"}
- ✓ Klick: Routine abhaken (Kevin, PATCH health) — Tage im Log: 14
- ✓ Klick: Aufgabe ändern (Kevin, ganze Zeile mit Stand) — t-probe-haupt
- ✓ Klick: Kalender lesen (Kevin) — 0 Termine
- ✓ Klick: eigene Routine anpassen (Malin, teil mit Stand)
- ✓ Klick: eigenes Ziel fortschreiben (Malin)
- ✓ Klick: Firma bearbeiten (Kevin, CRM teil)
- ✓ Klick: Mandat bearbeiten (Kevin, CRM teil)
- ✓ Klick: Vitalwerte heute (Malin)
- ✓ Klick: Fokus-Block festhalten (Kevin)
- ✓ Klick: Familie — Wertschätzung (Malin)
- ✓ Schreibweg: gemeinsames Ziel + Meilenstein (Kevin)
- ✓ Schreibweg: Unteraufgabe an der Hauptaufgabe (Kevin)
- ✓ Schreibweg: Ernährung — Einkauf (Malin)
- ✓ Schreibweg: Journal — neuer Tag (Kevin, ganzer Bestand wie im Browser)
- ✓ Schreibweg: Gesellschaft — Beschluss (Kevin, Register)
- ✓ Schreibweg: Rechnungen & Zahlungen — Zahlung (Kevin)
- ✓ Schreibweg: Finanzplanung — Posten (Kevin)
- ✓ Schreibweg: Kapazität — Urlaub (Malin)
- ✓ Schreibweg: Kontakt — Notiz (Malin)
- ✓ Schreibweg: Sport — Lauf (Kevin)
- ✓ Schreibweg: Körper-Profil — Hebel (Kevin)
- ✓ Schreibweg: Team — freie Mitarbeit (Kevin)
- ✓ Schreibweg: Inbox — gelesen (Kevin)

Lesende Routen: 1207 Aufrufe · 200: 916 · 303: 1 · 307: 17 · 400: 115 · 401: 6 · 403: 94 · 404: 58

## Rückweg (alte Version auf dem neuen Stand)

- ✓ Start-Riegel — geprüft
- ✓ Betrieb starten (Lockfile, Herzschlag) — ok
- ✓ iCloud-Hauptzugang laden — ok
- ✓ Manni-WhatsApp-Prüfung — gibt es nicht
- ✓ Absichten fortsetzen (+5 s) — {"gefunden":0,"fertig":0,"weiterOffen":0,"gescheitert":0,"fehler":[]}
- ✓ Brain-Index nach dem Start (+20 s) — ok
- ✓ Alle Bestände mit der alten Datenschicht lesen — 0 nicht lesbar

Lesende Routen: 613 Aufrufe · 200: 485 · 303: 1 · 307: 9 · 400: 60 · 403: 21 · 404: 37

Bestände, die die alte Version nicht lesen kann: keine
