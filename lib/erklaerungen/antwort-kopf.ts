// ─── Erklärungen: der Kopf „Antwort zuerst“ auf Finanzen, Kalender, Aufgaben, Unternehmen und Gesundheit (18.12., Vision-Stil) ────────────────
// Jede Zahl oben auf einer Seite (lib/<bereich>/antwort-kopf.ts) trägt ein „i“ mit „wie gerechnet · Beispiel · was ihr tun könnt“.
// Beispiele erfunden und neutral (keine Namen, Firmen, echten Beträge, keine Gesundheitsangaben einer Person).

import { kennzahlTextAbschnitte, type ErklaerAbschnitt, type KennzahlText } from './typen';

export const ANTWORT_KOPF_TEXTE = {
  // ── Finanzen ──
  'fin.frei': {
    wie: 'Geld der Business-Gesellschaften, das diesen Monat frei ist — nach Steuer-Rücklage und offener Umsatzsteuer. Dieselbe Zahl wie „frei verfügbar“ in der Finanzplanung.',
    beispiel: 'Auf den Konten liegen 20.000 €, 6.000 € sind für Steuern zurückgelegt — frei verfügbar sind 14.000 €.',
    tun: 'Fehlt ein Kontostand, ist die Zahl zu niedrig: Kontostände in der Finanzplanung nachtragen.',
  },
  'fin.reicht': {
    wie: 'Wie viele Monate das Geld der Business-Gesellschaften nach dem Arbeitsplan reicht, bevor ein Konto ins Minus geht. Reicht es über den ganzen Plan, steht dort das Planende mit „+“.',
    beispiel: 'Der Plan läuft 24 Monate und kein Monat geht ins Minus — hier steht „24+ Mon.“.',
    tun: 'Unter drei Monaten: in der Liquidität nachsehen, welcher Monat kippt, und Einnahmen oder Kosten im Plan anpassen.',
  },
  'fin.ruecklage': {
    wie: 'Was nach dem Plan für Steuern der Business-Gesellschaften zurückgelegt sein sollte — eine Näherung, keine Steuerberatung.',
    beispiel: 'Ein Gewinn von 10.000 € im Quartal legt grob 3.000 € für die Steuer beiseite.',
    tun: 'Die Rücklage auf einem eigenen Konto halten, damit sie nicht als „frei“ erscheint.',
  },
  'fin.reicht.privat': {
    wie: 'Wie viele Monate das private Geld nach dem Arbeitsplan reicht, bevor das Konto ins Minus geht. Reicht es über den ganzen Plan, steht dort das Planende mit „+“.',
    beispiel: 'Im neunten Monat des Plans kippt das Konto — hier steht „8 Mon.“.',
    tun: 'Unter drei Monaten: in der Finanzplanung nachsehen, welche Ausgabe den Ausschlag gibt.',
  },
  'fin.faellig': {
    wie: 'Posten der Finanzplanung, die in den nächsten sieben Tagen fällig werden.',
    beispiel: 'Miete am Ersten und eine Versicherung am Dritten — hier steht 2.',
    tun: 'Prüfen, ob das Konto die Posten trägt, oder einen Posten verschieben.',
  },
  'fin.ziele': {
    wie: 'Sparziele, die nach dem Plan rechtzeitig erreicht werden, von allen Sparzielen.',
    beispiel: 'Drei Ziele, zwei schafft der Plan bis zum Stichtag — hier steht „2/3“.',
    tun: 'Für das fehlende Ziel die Rate erhöhen oder den Stichtag verschieben.',
  },
  // ── Kalender ──
  'kal.naechster': {
    wie: 'Der Termin, der gerade läuft, sonst der nächste heute — aus den Kalendern, die ihr gerade seht. Ganztägiges und abgesagte Termine zählen nicht.',
    beispiel: 'Es ist 10:20, um 11:00 steht ein Gespräch — hier steht „11:00“ mit dem Titel.',
    tun: 'Ein Klick auf den Termin im Raster öffnet ihn zum Vorbereiten.',
  },
  'kal.heute': {
    wie: 'Termine mit Uhrzeit heute in den Kalendern, die ihr gerade seht.',
    beispiel: 'Drei Gespräche und ein Fokusblock — hier steht 4.',
  },
  'kal.frei': {
    wie: 'Freie Zeit heute zwischen jetzt (frühestens 8 Uhr) und 18 Uhr — Termine, die als „frei“ markiert sind, zählen nicht als belegt.',
    beispiel: 'Es ist 14 Uhr, von 15 bis 16 Uhr steht ein Termin — frei sind 3 Stunden.',
    tun: 'Freie Zeit mit einer Aufgabe ohne Termin füllen: im Modus „Planen“ einen Block setzen.',
  },
  'woche.frei': {
    wie: 'Freie Zeit an den Werktagen dieser Woche ab heute, je 8–18 Uhr — heute erst ab jetzt. Überlappende Termine zählen einmal.',
    beispiel: 'Es ist Mittwochmittag: frei sind noch 3 h heute, 6 h am Donnerstag und 4 h am Freitag — zusammen 13 h.',
    tun: 'Die größte Lücke mit einer Aufgabe ohne Termin füllen: Aufgabe ins Raster ziehen.',
  },
  'woche.termine': {
    wie: 'Alle Termine mit Uhrzeit in der gezeigten Woche, auch die schon vorbei sind. Ganztägige zählen nicht.',
    beispiel: 'Vier Termine bis heute, drei danach — angezeigt wird 7.',
    tun: 'Viele Termine an einem Tag? Einen davon auf einen Tag mit mehr Luft legen.',
  },
  'woche.ohne': {
    wie: 'Offene Aufgaben ohne Termin in dieser Sicht — dieselbe Liste wie „Ohne Termin“ unten links.',
    beispiel: 'Drei Aufgaben haben weder Deadline noch Uhrzeit — angezeigt wird 3.',
    tun: 'Eine davon ins Raster ziehen: das setzt Deadline und Uhrzeit.',
  },
  // ── Aufgaben ──
  'auf.heute': {
    wie: 'Deine offenen Aufgaben, die heute fällig oder überfällig sind. Überfällig zählt nur, was nicht mehr auf eine andere Aufgabe wartet — dieselbe Regel wie die Kacheln darunter.',
    beispiel: 'Zwei Aufgaben sind heute fällig, eine seit gestern — hier steht 3, darunter „davon 1 überfällig“.',
    tun: 'Die überfällige zuerst: erledigen, neu terminieren oder abgeben.',
  },
  'auf.offen': {
    wie: 'Alle offenen Aufgaben, für die du verantwortlich bist — mit und ohne Datum.',
    beispiel: 'Zwölf offene Aufgaben, fünf davon ohne Datum — hier steht 12.',
    tun: 'Aufgaben ohne Datum einmal je Woche durchsehen und einplanen.',
  },
  'auf.erledigt': {
    wie: 'Aufgaben, die du in den letzten sieben Tagen (heute eingeschlossen) als erledigt abgehakt hast.',
    beispiel: 'Montag drei, Mittwoch zwei, heute eine — hier steht 6.',
  },
  // ── Unternehmen ──
  'unt.offen': {
    wie: 'Alle Handgriffe des Schilds über die Business-Gesellschaften: Pflichten, fehlende Dokumente, offene Risiken, Schutzrechte. Rot nur, wenn eine Folge droht; gelb bei bald Fälligem.',
    beispiel: 'Ein Jahresabschluss ist in drei Wochen fällig und ein Dokument fehlt — hier steht 2, gelb.',
    tun: 'Oben stehen die drei wichtigsten — ein Klick führt an die Stelle, wo sie erledigt werden.',
  },
  'unt.lot': {
    wie: 'Gesellschaften, bei denen das Schild grün ist, von allen Business-Gesellschaften.',
    beispiel: 'Zwei Gesellschaften, eine hat eine offene Frist — hier steht „1/2“.',
  },
  'unt.fristen': {
    wie: 'Pflichten mit Frist, die bald fällig oder schon verstrichen sind — über alle Business-Gesellschaften.',
    beispiel: 'Eine Meldung ist seit gestern verstrichen, eine weitere in zehn Tagen fällig — hier steht 2, davon 1 verstrichen.',
    tun: 'Verstrichene zuerst — im Reiter „Pflichten & Fristen“ erledigen oder als erledigt vermerken.',
  },
  // ── Gesundheit (nur die eigene Ansicht) ──
  'ges.form': {
    wie: 'Die Erholung von heute aus dem verbundenen Messgerät in Prozent. Ab 66 % ist Druck in Ordnung, unter 40 % nur das Nötige. Nur du siehst deinen Wert hier.',
    beispiel: 'Die Uhr meldet morgens 72 % — hier steht „72 %“ und „Heute darf es Druck sein.“',
    tun: 'Fehlt der Wert, den Morgen-Check eintragen oder das Messgerät abgleichen.',
  },
  'ges.schlaf': {
    wie: 'Schlafdauer der letzten Nacht aus dem verbundenen Messgerät.',
    beispiel: 'Von 23:30 bis 7:00 mit kurzer Wachphase — hier steht „7,2 h“.',
    tun: 'Die Schlaf-Hilfe darunter zeigt, was helfen kann.',
  },
  'ges.routinen': {
    wie: 'Routinen, die heute dran sind: abgehakt von allen.',
    beispiel: 'Vier Routinen sind heute dran, zwei abgehakt — hier steht „2/4“.',
    tun: 'Offene Routinen direkt darunter abhaken.',
  },
  // ── Produkte & Mandate ──
  'man.aktiv': {
    wie: 'Mandate im Status „aktiv“ und die Summe ihrer Monatshonorare (Honorar je Monat; einmalige und Tageshonorare zählen hier nicht).',
    beispiel: 'Drei aktive Mandate mit 2.000 €, 1.500 € und einem Tageshonorar — hier steht „3“ und „3.500 € Honorar im Monat“.',
    tun: 'Fehlt ein Honorar, im Mandat unter Honorar nachtragen.',
  },
  'man.endet': {
    wie: 'Aktive Mandate, deren Laufzeit in den nächsten 60 Tagen endet.',
    beispiel: 'Ein Mandat endet am 31.03., heute ist der 15.02. — es zählt hier mit.',
    tun: 'Rechtzeitig über Verlängerung oder Abschluss sprechen und das Ende im Mandat anpassen.',
  },
  'man.review': {
    wie: 'Aktive Mandate, deren nächstes Review heute oder früher fällig ist.',
    beispiel: 'Das Review war für letzten Freitag geplant und ist noch nicht verschoben — es zählt hier mit.',
    tun: 'Review führen und im Mandat das nächste Datum setzen.',
  },
} satisfies Record<string, KennzahlText>;

/** Erklärung zu einer Zahl im Kopf „Antwort zuerst“ (für `AntwortKopf erklaerung`). */
export function antwortKopfErklaerung(id: string): ErklaerAbschnitt[] | undefined {
  const t = (ANTWORT_KOPF_TEXTE as Record<string, KennzahlText>)[id];
  return t ? kennzahlTextAbschnitte(t) : undefined;
}
