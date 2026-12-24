// ─── Erklärungen · Manni zeigt die eigene Gesundheit (24.12.) ────────────────────────────────────────────────────────────────────────
// Die drei Bilder unter einer Antwort im Modus Privat (components/os/manni/AntwortBildGesundheit.tsx, gerechnet in lib/manni/antwort-bild-gesundheit.ts).
// Beispiele erfunden und neutral — keine Beschwerden, keine Diagnosen, keine Namen. Eingehängt in lib/erklaerungen/index.ts.
import type { EinstellungsText } from './typen';

export const EINSTELLUNGEN_MANNI_GESUNDHEIT = {
  'manni.bildplan': {
    was: 'Dein Gesundheitsplan als Weg: jeder Punkt ist eine Stufe in der Reihenfolge, die du (bzw. deine Therapie) festgelegt hast. Grün ist geschafft, der hervorgehobene Punkt ist gerade dran, Rot nur, wenn das Zieldatum einer Stufe vorbei ist. Darunter steht der nächste Check-in. Manni hält fest und erinnert — was in einer Stufe passiert, stimmst du mit Ärztin/Arzt bzw. Therapie ab.',
    beispiel: 'Ein Wiedereinstieg mit drei Stufen: Stufe 1 geschafft, Stufe 2 dran bis zum 10. des Monats, Stufe 3 kommt noch. Nächster Check-in am Montag. Du sagst „Stufe 2 ist geschafft“ — Manni legt eine Karte bereit, erst dein Ja hakt sie ab.',
  },
  'manni.bildroutinen': {
    was: 'Deine Routinen dieser Woche als Raster: jede Zeile eine Routine, jede Spalte ein Tag von Montag bis Sonntag. Ein volles Feld heißt erledigt, ein gelber Rand offen geblieben, ein leeres Feld war nicht dran, gestrichelt kommt noch. Rechts steht die Serie in Tagen.',
    beispiel: 'Eine Routine „Übungen am Morgen“: Montag und Dienstag erledigt, Mittwoch offen, Donnerstag erledigt, Freitag kommt noch — Serie 1 Tag. Du sagst „Hak die Übungen ab“ und das Feld von heute füllt sich.',
  },
  'manni.bildwoche': {
    was: 'Wie es dir diese Woche geht, aus deinen eigenen Werten: je Tag Schlaf, Recovery und wie viele Routinen du geschafft hast, darunter die Minuten Erholung. Oben steht der Schnitt der Woche. Es ist ein Spiegel, keine Bewertung — Manni stellt keine Diagnose. Ohne deine Einwilligung „An die KI geben“ zeigt Manni hier nichts.',
    beispiel: 'Schlaf im Schnitt 7 h, Recovery im Schnitt 62 %, Routinen 9 von 12, Erholung 80 Min. Am Mittwoch war die Recovery niedrig — Manni schlägt einen ruhigen Abend vor, entscheiden tust du.',
  },
  'manni.bildkoerper': {
    was: 'Deine Körperwerte der letzten 30 Tage — aus WHOOP, sonst aus deinem Morgen-Check. Jede Zeile ist eine Größe (Recovery, HRV, Ruhepuls, Schlaf, Belastung), die Linie ihr Verlauf, die gestrichelte Linie dein eigener Schnitt. Verglichen wird nur mit dir selbst, nie mit Normwerten; „über/unter deinem Schnitt“ ist keine Bewertung. Darunter die Schlafschuld (Schlaf gegen Bedarf) und die Trainings der letzten 14 Tage.',
    beispiel: 'Recovery im Schnitt 60 %, zuletzt 48 % — unter deinem Schnitt. HRV etwa wie in den 30 Tagen davor. Schlafschuld 3 h über sieben Nächte, fünf Trainings in 14 Tagen. Manni schlägt vielleicht einen früheren Abend vor; entscheiden tust du.',
  },
  'manni.bildtagesform': {
    was: 'Wie du heute in den Tag gehst — Recovery von heute, Schlaf der letzten Nacht gegen deinen Bedarf und die Belastung von gestern, jeweils mit deinem eigenen Schnitt als Strich. Daraus ein Vorschlag für die Planung: ruhig, normal oder kräftig. Keine medizinische Bewertung, keine Diagnose — wie du dich fühlst, zählt mehr.',
    beispiel: 'Recovery 41 % (Schnitt 63 %), 6 h von 8 h Bedarf geschlafen, gestern mehr Belastung als sonst — Vorschlag „heute eher ruhig planen“. Manni kann einen Erholungsblock am Abend als Karte vorbereiten; erst dein Ja legt ihn in den Kalender.',
  },
  'manni.bildreha': {
    was: 'Deine Reha-Woche auf einen Blick: je Tag die erledigten Übungen gegen das, was an dem Tag geplant ist, darunter deine letzten Check-ins (Befinden und Belastbarkeit 1–5), die aktuelle Stufe deines Plans, der nächste Termin, wie viele Termine der Serie noch offen sind (Rezept-Rest) und welche Erinnerungen an sind. Rot nur, wenn etwas überfällig ist. Nur deine eigenen Angaben — keine medizinische Bewertung; Stufen und Belastung stimmst du mit Ärztin/Arzt bzw. Therapie ab.',
    beispiel: 'Mittwoch 2/2 Übungen, Freitag 0/1 · Check-ins: Befinden 3 → 4 · Stufe 2 von 4 · nächster Termin Do 9:30 · Serie 1: 2 von 10 offen — Manni schlägt dir dazu die private Aufgabe „Neues Rezept/Verordnung besorgen“ als Karte vor.',
  },
  'manni.bildwirkung': {
    was: 'Aus deinen eigenen Einträgen der letzten 90 Tage: je Verhalten (Routine erledigt, Reha-Übungen, eine Erholungsart, Training) zwei Balken — deine Recovery am Morgen danach an Tagen mit (voll) und an Tagen ohne (hell). Dazu der Unterschied in Punkten: ab 8 „deutlich“, ab 3 „höher“ bzw. „niedriger“, sonst „kaum Unterschied“. Erst ab 5 Tagen mit und 5 ohne. Zusammenhang, keine Ursache — andere Dinge können mitspielen; entscheiden tust du.',
    beispiel: 'Routine 1 an 22 Tagen erledigt: Recovery am Morgen danach im Schnitt 64 %, an 18 Tagen ohne 57 % — „höher (+7 Punkte)“. Training an 30 Tagen: 58 % gegen 60 % — „kaum Unterschied“. Ein Spaziergang mit erst 3 Tagen steht noch nicht da, sondern wird nur gezählt.',
  },
  'manni.bildjahr': {
    was: 'Dein letztes Jahr als Raster: jedes Feld ist ein Tag, jede Spalte eine Woche (Montag oben), rechts die laufende Woche. Kräftiger gefärbt heißt mehr eingetragene Übungs- oder Trainingseinheiten an dem Tag; graue Felder sind Pausen — Pausen gehören dazu, nichts wird rot, es gibt keine Serie. Oben schaltest du auf „Recovery“ um: dann zeigt die Farbe deine Recovery des Tages, grau heißt kein Wert.',
    beispiel: 'Im Frühjahr viele kräftige Felder an drei Tagen je Woche, im Sommer zwei graue Wochen Urlaub, seit Herbst wieder regelmäßig — zusammen 140 Einheiten an 120 Tagen. Auf „Recovery“ umgeschaltet siehst du, wie die Werte über das Jahr liefen.',
  },
} satisfies Record<string, EinstellungsText>;
