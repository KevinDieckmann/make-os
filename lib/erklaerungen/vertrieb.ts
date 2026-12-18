// ─── Erklärungen: die Kopfzeilen der Vertriebs-Seiten (18.12., Paket D2 „Vertriebs-Seiten im neuen Stil“) ─────────────────────────────────
// Antwort zuerst: oben auf Power Hour, Deals, Kontakt-Akte und Angebote stehen höchstens drei Zahlen (lib/crm/vertrieb-kopf.ts). Jede trägt
// ein „i“ mit „wie gerechnet · Beispiel · was ihr tun könnt“. Beispiele erfunden und neutral (keine Namen, Firmen, echten Beträge).

import { kennzahlTextAbschnitte, type ErklaerAbschnitt, type KennzahlText } from './typen';

export const VERTRIEB_KOPF_TEXTE = {
  'ph.dran': {
    wie: 'Die erste Karte der heutigen Liste — dieselbe Reihenfolge wie darunter (Zusagen, Signale, Chancen, Kunden, Pflege, Neu). Läuft eine Power Hour, ist es die aktuelle Karte; führt der Assistent sie, die Karte seines Schritts.',
    beispiel: 'Zwölf Karten liegen bereit, oben steht eine Zusage von gestern — sie ist „dran“, bevor ein neuer Kontakt kommt.',
    tun: 'Anrufen oder ein Ergebnis tippen — dann rückt die nächste Karte nach.',
  },
  'ph.erledigt': {
    wie: 'Ergebnisse, die heute festgehalten wurden: aus den abgeschlossenen Power Hours des Tages plus die der laufenden.',
    beispiel: 'Vormittags fünf Ergebnisse, jetzt läuft die zweite Power Hour mit drei weiteren — hier steht 8.',
    tun: 'Ziel je Power Hour: vier Gespräche, ein Termin.',
  },
  'ph.rest': {
    wie: 'Restzeit der laufenden Power Hour (eine Stunde ab Start). Läuft keine, steht hier die volle Stunde.',
    beispiel: 'Gestartet um 9:00 — um 9:42 stehen hier noch 18 Minuten.',
    tun: 'Läuft die Zeit ab, die Power Hour abschließen und einen Satz festhalten, was ihr gelernt habt.',
  },
  'pipe.gewichtet': {
    wie: 'Wert aller offenen Deals der Auswahl, je Deal mit der Wahrscheinlichkeit seiner Stufe gewichtet — dieselbe Zahl wie in der Prognose.',
    beispiel: 'Ein Deal über 10.000 € in einer Stufe mit 40 % zählt 4.000 €.',
    tun: 'Deals mit nächstem Schritt voranbringen, hängende parken oder als verloren schließen.',
  },
  'pipe.faellig': {
    wie: 'Offene Deals, deren nächster Schritt heute fällig oder überfällig ist.',
    beispiel: 'Drei Deals hatten ihren Schritt bis gestern — hier steht 3.',
    tun: 'Den Schritt erledigen und einen neuen mit Datum eintragen.',
  },
  'pipe.verloren': {
    wie: 'Deals, die in den letzten 30 Tagen als verloren entschieden wurden (derselbe Entscheidungstag wie die Win Rate).',
    beispiel: 'Zwei Absagen im letzten Monat — beide mit Grund „Budget“.',
    tun: 'Gründe ansehen: Häufen sie sich, an Angebot oder Qualifizierung arbeiten.',
  },
  'akte.naechster': {
    wie: 'Der früheste offene nächste Schritt dieser Person — aus dem Feld an der Person oder einem offenen Follow-up.',
    beispiel: 'Zugesagt: „Unterlagen schicken“ bis Freitag — das steht hier, bis es erledigt ist.',
    tun: 'Ohne Schritt verliert sich die Person — einen mit Datum festhalten.',
  },
  'akte.zuletzt': {
    wie: 'Der Tag der letzten echten Berührung: letzter Kontakt an der Person, sonst der jüngste Eintrag im Verlauf.',
    beispiel: 'Letztes Gespräch vor drei Wochen — bei Kreis B (alle 30 Tage) ist bald wieder ein Anlass fällig.',
    tun: 'Jedes Gespräch als Aktivität festhalten, dann stimmt die Zahl.',
  },
  'akte.deal': {
    wie: 'Offene Deals, an denen die Person direkt hängt, mit ihrem Jahreswert; ohne offenen Deal das aktive Mandat.',
    beispiel: 'Ein offener Deal über 900 € im Monat — hier steht „1 offen“ und 10.800 € im Jahr.',
    tun: 'Im Reiter Umsatz Deal und Angebot öffnen.',
  },
  'ang.offen': {
    wie: 'Gestellte Angebote, die weder angenommen noch abgelehnt noch abgelaufen sind (Archiv zählt nicht).',
    beispiel: 'Vier Angebote sind beim Kunden — hier steht 4.',
    tun: 'Offene Angebote nachfassen, bevor „gültig bis“ erreicht ist.',
  },
  'ang.wert': {
    wie: 'Summe der offenen Angebote netto, Laufzeiten eingerechnet — dieselbe Rechnung wie im Angebot selbst.',
    beispiel: 'Zwei offene Angebote über 3.000 € und 7.500 € netto — hier stehen 10.500 €.',
    tun: 'Die größten zuerst nachfassen.',
  },
  'ang.wartet': {
    wie: 'Offene Angebote, die seit mindestens fünf Werktagen beim Kunden liegen — ab dann ist Nachfassen dran.',
    beispiel: 'Gestellt am Montag, heute ist der Montag darauf — es wartet auf Antwort.',
    tun: 'Kurz anrufen oder schreiben und die Antwort als Aktivität festhalten.',
  },
} as const satisfies Record<string, KennzahlText>;

export type VertriebKopfSchluessel = keyof typeof VERTRIEB_KOPF_TEXTE;

/** Die Abschnitte für das „i“ einer Kopf-Zahl. */
export const vertriebKopfErklaerung = (s: VertriebKopfSchluessel): ErklaerAbschnitt[] => kennzahlTextAbschnitte(VERTRIEB_KOPF_TEXTE[s]);
