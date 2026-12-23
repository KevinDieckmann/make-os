// ─── Erklärungen · Vision Control „Woran Manni arbeitet“ (23.12.) ───────────────────────────────────────────────────────────────────────
// Der Arbeitsplan einer Antwort (components/os/manni/ArbeitsPlan.tsx) und der Ablauf als kleiner Fluss, wenn Manni einen Prozess baut. Beispiele
// erfunden und neutral (Beispiel GmbH, Funktionen statt Namen). Eingehängt in lib/erklaerungen/index.ts.
import type { EinstellungsText } from './typen';

export const EINSTELLUNGEN_MANNI_ARBEIT = {
  'manni.arbeit': {
    was: 'Jeder Arbeitsschritt einer Antwort in Reihenfolge — wie eine Aufgabenliste: grau wartet, der hervorgehobene läuft gerade, ✓ ist fertig, → wartet als Karte auf dein Ja, ✕ ging nicht. Ein Klick klappt auf, was gelesen, geöffnet oder vorbereitet wurde; Fenster auf der Bühne tragen die Nummer des Schritts, der sie geöffnet hat. Am Ende steht „Das habe ich gemacht“ mit Wegen zu allem Geöffneten und allen wartenden Karten.',
    beispiel: 'Du fragst „Bereite das Angebot für die Beispiel GmbH vor“. Der Plan zeigt: 1 versteht deine Anfrage ✓ · 2 sucht in der Kartei ✓ · 3 öffnet eine Ansicht: Firma „Beispiel GmbH“ ✓ · 4 bereitet einen Vorschlag vor → wartet auf dein Ja · 5 schreibt die Antwort ✓. Darunter: „1× gelesen · 1 Ansicht geöffnet · 1 Karte wartet auf dein Ja“.',
  },
  'manni.arbeitProzess': {
    was: 'Baut Manni einen Ablauf (Mehrkanal-Reihe, Kampagne, Follow-up-Regel oder eigene Regel), siehst du ihn hier als Fluss von oben nach unten: jeder Knoten ein Schritt mit Kanal und Tag ab dem Start. Er wirkt erst, wenn du die Karte freigibst — das Bild zeigt nur, was entstehen würde.',
    beispiel: 'Eine Reihe für das Segment „Beispiel-Branche“: Start → Tag 0 LinkedIn vernetzen → Tag 3 Anruf → Tag 7 Mail → Tag 14 LinkedIn-Nachricht → Ende. An der Karte steht derselbe Fluss klein, damit du vor dem Ja siehst, was passiert.',
  },
} satisfies Record<string, EinstellungsText>;
