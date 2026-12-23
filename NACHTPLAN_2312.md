# Nachtplan 23./24.12.2026 — 12–16 KI-Stunden vor dem finalen Update

Auftrag (Kevin 23.12. spät): die ganze Nacht weiter verbessern — Sicherheit, Architektur, Manni. Nichts wird hochgeladen; jedes Paket endet mit
Tests, Typprüfung und einem Commit auf `manni`. Ab ~75 % Last nacheinander statt parallel. Höchstens zwei Hilfs-Agenten gleichzeitig, tsc nur einer.

## Welle 1 — Sicherheit (Prüfen + Beheben)
1. **Routen-Audit seit 9d9e9475f:** jede neue/geänderte Route — Tor-Zeile, Register-Eintrag, Sicht-Filter (`?space=`), Lese-Protokoll, `jsonBegrenzt`, `bauPruefen`; Wächtertest je Lücke.
2. **Fremd-Text-Audit aller Manni-Werkzeuge:** jedes Werkzeug, das Text Dritter liefert, trägt `fremd` in `lib/werkzeuge/einordnung.ts`; Wächtertest, der neue Leser ohne Angabe rot macht.
3. **Fail-closed-Audit:** Not-Aus, Budget, Tagesgrenze, Head aus, Kalt-Schalter — Lesefehler sperrt.
4. **Daten-Scan:** Diff und `public/` auf Schlüssel, echte Namen, Beträge, Personendaten.

## Welle 2 — Manni
5. **Schwache Prüffälle ≥ 90:** Werkzeug-Wahl/Regeln für mahnen, ansprache, lead-übergeben, zahlung-direkt, runde-nach-mail, followup-mail, meilenstein, wochenabschluss; echte Läufe nur der geänderten Fälle.
6. **Ursache „Denk-Block an anderes Gespräch gebunden“ (400):** Rückweg ist eingebaut; Ursache finden und abstellen.
7. **Sales-Befehle vollständig:** Befehlskatalog gegen die 50 Sales-Befehle (Sprachnachricht nach Termin → Segment → Follow-up nach Fit, Power Hour, Angebot im Anruf, Kampagne aus Gesprächen) — Lücken bauen.
8. **Planung, Finanzen, Liquiplan per Stimme:** Prüffälle und Lücken (Meilenstein verschieben, Fokus, „passt es mit den Finanzen?“, To-dos daraus).
9. **Handy-Modus Vision Control:** Bilder 390 px, nur das Wichtigste, Gespräch + Netzwerken; Mängel beheben.

## Welle 3 — Architektur & Aufräumen
10. **Tote Exporte/Dateien in lib/manni, lib/agenten:** entfernen ohne Verhaltensänderung.
11. **Bereichsregeln `lib/manni/CLAUDE.md`:** auf Stand, Doppeltes zusammenführen.
12. **Kosten messen:** Token je Zug, Cache-Trefferquote aus dem KI-Protokoll der Demo; Befund + ggf. Nachschärfen.

## Welle 4 — Zweite Härtung & Abschluss
13. Zweite unabhängige Sicherheitsprüfung des gesamten Diffs (frischer Agent, nur lesen) → Befunde beheben.
14. Gesamtprüfung: tsc, lint, alle Tests, Vorschau-Bau, echte Prüfgespräche (alle Fälle), Update-Probe mit Altbestand.
15. UPDATES.md (Prüfstand, Gates), „Was ist neu“, Kalt-Demo-Schalter aus, Bericht für Kevin.

Regeln: kein Push, kein Server, keine echten Daten, keine Schlüssel in Ausgaben. Hilfs-Agenten committen nicht — sie nennen ihre Dateien.
