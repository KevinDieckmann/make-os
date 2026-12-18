# Vision Control — was gebaut werden muss, damit alles darüber läuft

Stand 18.12.2026. Grundlage: Bestandsaufnahme im Code (Power Hour, Markttraktion, Bühne, Licht-Motor) und der Entwurf in
`prototype/vision-control/`. Ziel: Man redet nur noch mit Manni. Alles dahinter geschieht, öffnet sich und wird Schritt für Schritt
gezeigt. In die einzelnen Seiten der Software geht man nur noch selten.

## Wo wir heute stehen

**Schon da**
- Manni hat rund 80 Werkzeuge zum Lesen und Vorbereiten; alles mit Wirkung nach außen, auf Geld oder Löschen läuft als Karte zum Klick.
- Die Software rechnet, wer in der Power Hour dran ist und warum, mit zulässigem Kanal, Leitfaden und letzten Aktivitäten
  (`werIstDran`, `GET /api/crm/heute`). Ergebnis festhalten, Follow-up und Pipeline gibt es als fertige Wege.
- Manni kann feste Seiten auf die Bühne holen (`ansicht_zeigen`), bis zu vier nebeneinander als echte Seiten.
- Ein eigener Licht-Motor mit Glühen, Kamerafahrt, Beschriftungen und Bögen ist im Projekt (Brain-Kugel), ebenso eine 3D-Bibliothek.

**Fehlt**
1. **Abläufe mit Zustand.** Die Power Hour läuft nur im Browser der Seite. Manni kann sie nicht starten, nicht „Karte 3 von 12“
   führen, nicht überspringen, nicht abschließen. Dasselbe gilt für jeden anderen mehrschrittigen Ablauf.
2. **Bühne mit Kennung.** Manni kann keinen bestimmten Kontakt, Deal, keine Firma, Rechnung oder Aufgabe öffnen, nur ganze Seiten.
3. **Schritte als Ereignisse.** Es gibt kein Format „Schritt 3 von 6 läuft, wartet, fertig“, das die Oberfläche zeichnen kann.
4. **Zu wenig im Gespräch.** `sales_lage` liefert weder Leitfaden noch Telefonnummer, Follow-up-Kennung oder die ganze Kanal-Ampel.
5. **Welt und Morgen-Briefing.** Keine Geodaten (Firmen haben nur Anschrift), kein Nachrichten-Eingang, kein Briefing-Lauf mit Orten.
6. **Die Figur.** Vision Control zeichnet die alte 2D-Figur; das „lebendige Licht“ und die echte Erde gibt es nur im Entwurf.

## Der Bauplan in sieben Etappen

### Etappe 1 — Die neue Hülle (Grafik)
- Erde als eigene Komponente: Tagseite, Nachtlichter, Wolken, Lufthülle; Orte, Bögen und Kamerafahrt; drosselt sich selbst, steht still
  bei „weniger Bewegung“, Rückfall ohne 3D.
- Licht-Manni ersetzt die 2D-Figur, mit denselben Zuständen (ruhig, hört, denkt, spricht, freut, Fehler) und Pegel der Stimme.
- Aufteilung wie im Entwurf: links Gespräch, Mitte Bühne, darunter die Schritt-Leiste, rechts „Wartet auf dich“ und „Läuft“.
- Alles in 4K-tauglicher Auflösung; Farben als Token, nicht als Literale.

### Etappe 2 — Abläufe mit Zustand (das Herzstück)
- Ein Ablauf ist eine Liste von Schritten mit Zustand auf dem Server: wartet · läuft · wartet auf dein Ja · fertig · übersprungen.
- Eigener Bestand je Bereich (Business und Privat getrennt), ein Schreibweg, Stand mit 409, Wiederaufnahme nach Neustart.
- Die Oberfläche zeichnet nur, was der Server sagt. Der Verlauf im Gespräch ist nie die Wahrheit über einen Ablauf.
- Erster Ablauf: **Power Hour** (starten · nächste Karte · überspringen · Ergebnis festhalten · abschließen).

### Etappe 3 — Sales komplett im Gespräch
- Werkzeuge für die Power-Hour-Sitzung; die Karte kommt mit Leitfaden, Ampel, letzten Aktivitäten und Deal.
- Bühne mit Kennung: Kontakt-Akte, Firmen-Akte, Deal-Akte, Angebot als geprüfte Ziele.
- Festhalten eines Gesprächs-Ergebnisses im eigenen Gespräch ohne Stapel-Klick (nur intern); Werbesperre behält ihre Rückfrage.
- Danach in dieser Reihenfolge: Follow-up-Runde, Qualifizierungs-Runde, Pipeline-Review, Angebot bis Rechnung.

### Etappe 4 — Alle Bereiche auf die Bühne
Je Bereich dieselben drei Dinge: lesen, vorbereiten, als Ablauf führen.
- **Finanzen:** Liquidität, Forderungs-Lauf, Rechnungslauf, Monatsabschluss.
- **Marketing:** Beitrag und Newsletter planen, Kampagnen-Lage, Kennzahlen.
- **Mandate und Lieferung:** Mandat-Lage, nächste Lieferschritte, Review vorbereiten.
- **Prozesse:** Manni bereitet einen Prozess vor und zeigt jeden Schritt in der Schritt-Leiste.
- **Unternehmen:** Fristen, Pflichten, Beschlüsse.
- **Privat (eigene Hülle, nie gemischt):** Familie, Gesundheit, Haushalt — dieselbe Technik, getrennte Bestände und eigene Sicht.

### Etappe 5 — Morgen-Briefing über der Welt
- Themen wählbar (Börse, Deutschland, Weltlage, USA, Innovation und Tech), Uhrzeit, Länge.
- Jede Meldung trägt Ort und Quelle; Manni dreht die Welt dorthin. Nachrichten sind Text Dritter und werden so behandelt.
- Danach der Blick auf die eigene Firma: was hängt, was wartet auf ein Ja, was läuft.
- Braucht einen Nachrichten-Zugang (eigener Vertrag bzw. Web-Suche des Modells) und KI-Guthaben; läuft sonst als Regelwerk ohne Welt.

### Etappe 6 — Die Software angleichen
Vision Control ist das Gesicht; die Seiten dahinter müssen denselben Stil tragen, sonst bricht das Bild, sobald Manni eine Ansicht öffnet.
- **Eine Formensprache:** Glasflächen, Radien, Linien, Schrift und Abstände aus Vision Control werden zu den Token der ganzen Software
  (`lib/make-one/design.ts`, `components/os/ui`). Geändert wird an den gemeinsamen Bausteinen, nicht Seite für Seite.
- **Bühnen-Fassung jeder Seite:** In der Bühne zeigt eine Seite nur ihren Inhalt — ohne eigene Leiste, ohne eigenen Kopf, ohne zweite
  Überschrift. Heute blendet `?fenster=1` das noch nicht überall aus.
- **Antwort zuerst, überall:** oben die eine wichtige Zahl in großer Schrift, darunter das Bild, Einzelheiten eingeklappt — wie in der Bühne.
- **Reihenfolge:** zuerst die Seiten, die Manni im Vertrieb öffnet (Power Hour, Kontakt-Akte, Deals, Angebote), dann Finanzen, dann der Rest.
- **Privat bekommt dieselbe Technik in eigener Stimmung** (eigene Hülle, eigene Farben), nie gemischt mit Business.
- **Navigation wird Nebensache:** Die Leiste bleibt als Rückweg erhalten, aber der normale Weg ist der Satz an Manni.

### Etappe 7 — Sprache und Dauerbetrieb
- Sprechen und Zuhören durchgehend, Unterbrechen, Weckwort; Push aufs Handy; dieselbe Ansicht am Tablet.

## Was vor dem Bauen zu entscheiden ist

1. **Gesprächs-Ergebnis ohne Klick:** Darf Manni im eigenen Gespräch ein Anruf-Ergebnis direkt festhalten (nur intern)? Empfehlung: ja.
2. **Nachrichten-Quelle** für das Briefing und wer die Kosten trägt.
3. **Reihenfolge nach Sales:** Finanzen oder Marketing zuerst? Empfehlung: Finanzen (Forderungen und Liquidität hängen am Vertrieb).
4. **Erde im Produkt:** Die NASA-Bilder sind gemeinfrei; für die ausgelieferte Software kleinere Fassungen je Gerät (2K, 4K, 8K).

## Was der Entwurf zeigt und was nicht

- Er zeigt Aussehen, Ablauf und Bewegung, mit echten Ansichten und echten Beispieldaten der Demo-Instanz.
- Er ist ein Film mit festem Ablauf. Manni antwortet darin nicht wirklich, und nichts wird geschrieben.
- Die Erde ist echt (NASA), die Wolken sind berechnet. Die Meldungen des Briefings sind erfunden.
