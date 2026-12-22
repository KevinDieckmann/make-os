# Manni 5× — Plan für 7–10 Stunden (22.12.2026)

Kevin: „Manni massiv nach vorne schieben … nacheinander abarbeiten, aber immer parallel mehr Funktionen, mehr Infos für Manni,
alles öffnen können (auch Mails), gute Visualisierung, 2–4 zusammenhängende Sachen gleichzeitig aufmachen … alles 5× besser.“

Regeln: alles lokal auf Branch `manni`, nichts online ohne Kevins Wort. Nichts geht an Dritte ohne Freigabe (außer den dokumentierten
Ausnahmen Follow-up-Regel und Mail-Reihe mit vorab freigegebenem Text). Business/Privat getrennt, serverseitig.

## Zwei Spuren, die immer parallel laufen
- **Spur A — Bau-Pakete nacheinander** (je Paket: bauen → Tests → Vorschau → Bild ansehen → Commit).
- **Spur B — Dauerspur „mehr Aktionen, mehr Wissen“**: nach jedem Paket 5–10 neue Befehle/Werkzeuge aus Katalog-Lücken und Research,
  plus Gemini Deep Research für die wichtigsten Köpfe (je Thema 3 Runden) ins Obsidian.

## Spur A — Pakete
| # | Paket | Kern | Stand |
|---|---|---|---|
| A0 | Offene Befunde, Typprüfung, Commit | Pipeline-Review mit Gefahr-Gründen, Tor, Katalog 79/79 | fertig 22.12. (Suite grün nachgezogen, 54a9366b2) |
| A1 | Mail ganz | jede Mail aus allen Postfächern öffnen (Bühne), Faden lesen, Zusammenfassung, Antwort-Karte, Anhänge, „Mails von X“ | gebaut 22.12. (95b938abd); offen: Weiterleiten, freier Zeitraum „seit Montag“, ganze Mail ablegen |
| A2 | Zusammenhänge 2–4 | „Zeig mir alles zu X“: Kontakt + Deal + letzte Mail + Angebot/Termin nebeneinander, Lichtfaden zwischen Bezügen | gebaut 22.12. (lokal) — lib/manni/zusammenhang(-server).ts, Raster-Gruppe in MissionRaster, Wächter tests/manni-zusammenhang.test.ts |
| A3 | Visualisierung der Ergebnisse | Antwort-Karten als Bild: Zeitstrahl, Trichter, Ampel-Liste, Vergleich; Manni zeigt statt erzählt | gebaut 22.12. (95b938abd, 5 Bildarten); offen: Bild im Faden speichern |
| A4 | Morgen mit Manni | Briefing: Welt/Börse/News + Tag + Sales-Top-3 + Freigaben in einem Ablauf | gebaut 22.12. (Arten `morgen`/`morgen-privat`, Wächter tests/manni-morgen.test.ts) |
| A5 | Telegram/Sprache gleichwertig | dieselben Befehle per Sprachnachricht, Antwort mit Link auf die geöffnete Ansicht | lokal fertig (22.12., `lib/manni/telegram-zug.ts`, Wächter `tests/telegram-a5.test.ts`) |
| A6 | Eigenes Gedächtnis | Manni lernt aus Daumen/Ablehnungen, Notizen für Claude in `_inbox/`, Wochen-Rückblick | gebaut 22.12. (bbef30939): Wochen-Lernen, Notiz für Claude, Rückblick |
| A7 | Prüf-Schleifen | tsc, Lint, alle Tests, Prüfgespräche mit echtem Modell, Angriffs-Prüfsatz, Bilder Desktop + Handy, Commit | am Ende jeder Welle |

## Spur B — Dauerspur
- Befehls-Katalog wächst je Runde (Ziel > 120 Befehle; Stand 22.12. spät: 121), jeder Befehl mit Werkzeug und Prüfsatz.
- Köpfe: Deep Research (Gemini, Kevins Chrome) für die ~150 wichtigsten, je Thema 3 Runden: (1) Fakten mit Primärquellen,
  (2) Werke und Firmen, (3) Spezialfähigkeit + Leitsätze für MAKE. Nur Belegtes in den Vault, Unsicheres markiert, nichts gelöscht.
- Fehlende Kategorien (21–26, 28, 30, 32, 34, 36–40) mit neuem Such-Budget je Runde, ohne die Grenze zu umgehen.
