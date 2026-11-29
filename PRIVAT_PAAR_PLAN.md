# Private App — Paar-Funktionen und Go-live-Fixes (Plan, 29.11. abends)

Kevin 29.11.: „Ich will, dass alles perfekt ist, wenn wir drauf gehen, sonst geht es nicht hoch … Datenarchitektur, keine losen
Enden, hoher Standard … es muss für mich und Malin wirklich Mehrwert geben … tiefer in die Psychologie.“
Klickrunde: **Fixes + alle 13 Funktionen** aus `reports/Paar App Gespräche Ziele Visionboard.md`; Visionboard mit **eigenen Fotos**
(verschlüsselt über `lib/store/bild-ablage.ts`, kein fremder Dienst). Upload erst nach Klicktest + Update-Probe + Kevins Wort.

Leitplanken aus der Forschung (gelten für alle Etappen): keine Punkte/Ranglisten/Serien zwischen Partnern, kein „Beziehungs-Score“,
kein „du hast nicht geantwortet“, Konfliktthemen nie als Push, Aufdecken erst nach beiden, jeder Schritt überspringbar, Maki führt
statt zu bewerten, Messung höchstens als Paarwert. Texte warm, einfach, ohne Namen/Firmen/Beträge im Code (Plattform-Regel).

## Etappe A — Fixes vor Go-live (Befunde der Architektur-Prüfung 29.11.)
1. Freigaben (Stapel) in privat sichtbar machen (heute Link auf /os/stapel = 404 in privat).
2. Art. 15: eigene Familie-Einträge (`familieVonPerson`) und Ernährungs-Profil in Export; Ernährungs-Profil in Konto-Löschen; Register `mit(...)` für `ernaehrung`, `familie--*`.
3. Nie still kürzen: `state/ernaehrung` + `haushalt` (ops > 200 → 413), `lib/ernaehrung/modell.ts sauberDatei` und Familien-Texte (Grenze → 413 statt slice).
4. Geteilte Familien-Listen mit Stand/409 (wie `paar-schreiben.ts`), Vision feldweise, Einkauf in den Räumen mit Stand.
5. `bauPruefen` in state/ernaehrung, haushalt, privat, state/rituale, ernaehrung/bild, ernaehrung/vorschlag, sport.
6. Morgenlauf (`app/api/tagesstart`): jeder Business-Schritt hinter `laufInArt` (lib/instanz/laeufe.ts).
7. Anmeldeseite + `.karte` im Zuhause-Stil (erledigt 29.11.).

## Etappe B — Gespräche (Rang 1, 2, 3, 7, 8, 9, 12)
Antwort-Schritt nach dem Aufdecken · Fragen nach vier Tiefe-Ebenen mit Rotation · Wochengespräch am Date-Slot · Stressmodus ·
Gute-Nachrichten-Strom · Dank, der ankommt · Konflikt-Reflexion (Finkel, dreimal im Jahr).

## Etappe C — Ziele & Zukunft (Rang 4, 5, 6, 10, 11, 13)
Zielkarte mit Wenn-dann-Plan und Prüftermin · Visionboard aus Traumkarten (WOOP, eigene Fotos, erst für sich, dann aufdecken,
erster Schritt → Aufgabe) · Monats-/Quartalsrückblick · Grenzkarte Geschäft/Familie · „Woher wir kommen“ + Brief an uns ·
Familienrunde.

## Etappe D — Abschluss
Klicktest (Inhaber + Partnerin, Handy + Desktop) · alle Wächter · tsc · Update-Probe · „Was ist neu“ · Kevins Wort.
