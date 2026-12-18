// ─── Vision Control › Einstiege (13.12., MANNI_PLAN.md › 12) — rein, client-sicher ──────────────────────────────────────────────
// Die Knöpfe im leeren Gespräch: ein kurzes Etikett und die Frage, die damit an Manni geht. Gerechnet und geschrieben wird nichts hier —
// Manni nutzt seine vorhandenen Werkzeuge (Brain lesen, Lese-Werkzeuge, `ansicht_zeigen`, `aktion_vorbereiten` → Karte zum Ja).
// „Aus dem Brain übernehmen“ (A5) ist bewusst KEIN eigener Leser für Notizen: das Brain ist frei geschrieben und enthält Überholtes — Manni
// liest den aktuellen Stand, schlägt jedes Ziel als Karte vor, und erst das Ja legt es an. Keine Namen, Firmen, Beträge (Plattform-Regel).

export interface Einstieg { etikett: string; frage: string }

export const MANNI_EINSTIEGE: readonly Einstieg[] = [
  {
    etikett: 'Was ist los in der Firma?',
    frage: 'Gib mir das Lagebild der Firma: Geld (Liquidität, offene Rechnungen), Vertrieb (Pipeline, Angebote), Aufgaben und Fristen. Öffne dazu die passenden Ansichten nebeneinander und sag mir in drei Sätzen, was zuerst dran ist.',
  },
  {
    etikett: 'Was steht heute an?',
    frage: 'Was steht heute an? Top 3, Termine und was auf mein Ja wartet.',
  },
  {
    etikett: 'Ziele aus dem Brain übernehmen',
    frage: 'Lies im Brain den aktuellen Stand (Lage, Ist-Stand, Nordstern und Monatsziele) und vergleiche ihn mit unseren Business-Zielen in MAKE OS. Bereite jedes fehlende Ziel als Karte zum Ja vor (Jahresziel mit Messgröße, wo es eine Zahl gibt) — nichts erfinden, Überholtes weglassen, und nenne die Quelle jeder Zahl.',
  },
  {
    etikett: 'Offene Freigaben',
    frage: 'Zeig mir die offenen Freigaben und sag zu jeder in einem Satz, was passiert, wenn ich Ja sage.',
  },
];

/**
 * Einstiege im Modus Privat (18.12., ./modus.ts) — neutral formuliert: keine Namen, keine Gesundheitsangaben, keine Beträge. Der Assistent nutzt
 * seine vorhandenen Werkzeuge des Privat-Bereichs; Gesundheitswerte bekommt er nur über die Einwilligungs-Wege.
 */
export const MANNI_EINSTIEGE_PRIVAT: readonly Einstieg[] = [
  {
    etikett: 'Wie war meine Woche?',
    frage: 'Wie war meine Woche? Schau auf meine privaten Aufgaben, Routinen und Termine der letzten sieben Tage: was lief, was blieb liegen, und was ist die eine Sache, die ich mir für die nächste Woche vornehme.',
  },
  {
    etikett: 'Was steht privat an?',
    frage: 'Was steht privat an? Termine heute und morgen, fällige Aufgaben, Fristen und was auf mein Ja wartet — das Wichtigste zuerst.',
  },
  {
    etikett: 'Routinen heute',
    frage: 'Welche Routinen sind heute dran, welche habe ich schon erledigt, und wann passen die offenen in den Rest des Tages?',
  },
  {
    etikett: 'Haushalt diesen Monat',
    frage: 'Wie steht der Haushalt in diesem Monat? Was ist noch frei verfügbar, welche Rechnungen sind offen oder fällig, und was sollte ich diese Woche erledigen.',
  },
];

/** Die Einstiege des Modus — ohne Modus (ältere Aufrufer) die des Business. */
export const einstiegeFuer = (modus: 'business' | 'privat' | null | undefined): readonly Einstieg[] => (modus === 'privat' ? MANNI_EINSTIEGE_PRIVAT : MANNI_EINSTIEGE);
