# Manni — Nachtplan in Schleifen (22./23.12.2026, 10–15 KI-Stunden)

Kevin 22.12. spät: „mindestens 2 mal härten · alle Funktionen überprüfen, die eingebaut wurden · mehr Funktionen und Kundengewinnung prüfen ·
Handy sauber, einfacher, mit Manni besprechen · Manni mehr Aufgaben in der Software · immer wieder auf Klarheit überarbeiten, auch im Design:
nicht Masse, das Wichtigste klar · überall klare Prozesse · Schleifen die ganze Nacht, wenn nichts mehr kommt: härten und aufräumen.“

Grundregeln: alles lokal auf `manni`, nichts online (Upload nur auf Kevins Wort). Nichts an Dritte. Business/Privat serverseitig getrennt.
Je Schleife: bauen → tsc → Tests → Vorschau → Bild ansehen → Commit. Grundlage der Prüfung: alles seit dem Online-Stand `35ad526ef`
(132 Dateien in lib/app/components).

## Schleife 1
| # | Arbeit | Wer | Stand |
|---|---|---|---|
| 1.1 | **Härtung 1:** Sicherheitsprüfung aller Änderungen seit 35ad526ef (Zugang je Person, Business/Privat, Fremdtext, Freigaben, Grenzen, Kürzen, Register) — Befunde beheben, Wächter | Agent | **fertig:** 1 Befund (niedrig, Sprung-Adresse mit `..`) behoben; Brain-Chat filtert Loop-Funde nach Sicht; Wächter `tests/haertung-2212.test.ts` |
| 1.2 | **Alle Funktionen prüfen:** 79 Prüfgespräche + Angriffs-Prüfsatz mit echtem Modell; schwache Fälle nachbessern | ich | läuft |
| 1.3 | **Handy:** Vision Control am Handy (390 px) — Gespräch mit Manni als Hauptsache, Sprechen/Diktat, Ergebnis als Blatt, wenig sichtbar; Bilder vorher/nachher | Agent | läuft |
| 1.4 | **Kundengewinnung prüfen:** Power Hour, Follow-up-Regeln, Mail-Reihe, Kampagne aus Gesprächen, Lead-Fit, Funde — End-to-End in der Vorschau | ich | geplant |
| 1.5 | **Mehr Aufgaben für Manni:** Lücken „Manni kann X nicht bedienen“ finden (Seiten ohne Werkzeug), 5–10 schließen | Agenten | 12 Lücken gefunden; 9 in Arbeit (Funde, Positionierung, Lead, Follow-up, Bühne-Reiter, Buchungsanfragen, Mandat beenden, Aufgaben-Felder, Visitenkarte); Kampagne-Motor (groß) folgt |

## Schleife 2
| # | Arbeit | Stand |
|---|---|---|
| 2.1 | **Härtung 2:** zweite, unabhängige Sicherheitsprüfung (andere Blickwinkel: Angreifer von außen, fremde Person im Haushalt, Prompt-Injection über Mail/Telegram) | geplant |
| 2.2 | **Klarheit:** Vision Control + meistgenutzte Seiten — je Ansicht oben das Wichtigste (höchstens 3–5 Dinge), Prozess als Weg sichtbar, Rest eingeklappt | geplant |
| 2.3 | Prüfgespräche erneut, Bilder Desktop + Handy | geplant |

## Weitere Schleifen (bis nichts mehr kommt)
- Schleifen: schwächste Prüfgespräche, schwächste Ansicht, toter Code, doppelte Wege.
- Aufräumen: Altlasten, Kommentare, Tests stabil, Doku in den Bereichs-CLAUDE.md.
- Härten: Grenzen, Fehlerpfade, fail-closed.
- Nebenbei (Spur Wissen): Köpfe 38/39 fertig (991 Köpfe, 40 Themen); Gemini-Runde 2 übernehmen; prüfen: Kusama/Parton-Meldungen.

## Abbruch / Sicherheit
- Keine Datenmigrationen, nur additive Änderungen (Live-Daten-Regel).
- Rote Tests werden nie „weggeschaltet“ — Ursache beheben oder im Bericht nennen.
- Morgen-Bericht: was gebaut, was gefunden, was offen, Bilder.

## Nachtrag 22.12. spät (Kevin): Planen per Stimme — Planung, Finanzen, Meilensteine, Fokus
Kevin: „neben der Kundengewinnung auch die Planung, Finanzen aber auch Meilensteinplanungen, Fokus, Produktivität … sauber per Stimme planen, sauber visualisieren … Alle Fragen zu: passt es mit den Finanzen, was kommen da für To-dos raus, was geht darüber hinaus.“
- **P1 Prüfen (Agent, nur lesen):** welche Planungs-/Finanz-/Meilenstein-/Fokus-Sätze Manni per Stimme heute schon kann, wo die Bühne nur Text zeigt, welche Fragen fehlen
  („Passt das mit den Finanzen?“, „Welche To-dos ergeben sich daraus?“, „Was geht über unsere Kapazität hinaus?“, „Plan die Woche/das Quartal“, „Wie weit sind die Meilensteine?“, „Fokus für heute“).
- **P2 Bauen (nach den laufenden Werkzeug-Agenten, damit die Register-Dateien nicht kollidieren):**
  - Antworten als Bild: Ziel → Meilensteine → Aufgaben als Weg (Lichtfaden), Finanzen als Liquiditäts-Linie mit „reicht bis“, Kapazität als Balken „passt / zu viel“.
  - Eine Frage „Passt der Plan?“ rechnet Plan gegen Liquidität und Kapazität zusammen und nennt die To-dos daraus (als Karten, nur Klick).
  - Fokus: „Was ist heute dran?“ → Top 3 + Fokus-Block als Karte.
  - Prüfgespräche dazu (echtes Modell), Bilder Desktop + Handy.
- **P1 Ergebnis (gemessen mit 25 Sätzen):** Planung/Kapazität/Finanzen gehen als Text, aber ohne Bild; falsch geroutet: „Wie produktiv war ich?“ (→ Produkte), „Schaffen wir das zeitlich?“ (→ Umsatzprognose), „Was ist diese Woche zu viel?“, „Können wir uns eine Stelle leisten?“, „Was wenn wir 3.000 € mehr ausgeben?“ — fehlt ganz. Keine Stelle rechnet Plan gegen Geld UND Zeit.
- **P2 Reihenfolge:** (1) Werkzeug-Wahl reparieren → (2) Lese-Werkzeug `plan_pruefen` (Zeit · Geld · To-dos, Ampeln, Vorschläge nur als Karten) → (3) Bildarten `liquiditaet`, `last`, `plan`, `weg` → (5) Befehlskatalog Planung/Finanzen/Fokus → (7) Bühne öffnet passend → (8) Produktivität (Plan-Treue, Fokus Soll/Ist) → (6) Was-wäre-wenn → (4) Karte „Plan anlegen“ (Ziel+Meilensteine+Aufgaben, mit Absicht).
- **Härtung 3 (23.12.):** 8 Befunde an den neuen Freigabe-Karten behoben (Commit siehe Log). Offen: in lib/manni/werkzeuge.ts beim Anlegen einer Aufgabe `bezugPruefen` mit Person und „wartet auf“ nach Bereich — nach dem Planungs-Agenten nachziehen.
