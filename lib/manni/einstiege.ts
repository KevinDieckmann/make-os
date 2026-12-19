// ─── Vision Control › Einstiege (13.12., MANNI_PLAN.md › 12) — rein, client-sicher ──────────────────────────────────────────────
// Die Knöpfe im leeren Gespräch: ein kurzes Etikett und die Frage, die damit an Manni geht. Gerechnet und geschrieben wird nichts hier —
// Manni nutzt seine vorhandenen Werkzeuge (Brain lesen, Lese-Werkzeuge, `ansicht_zeigen`, `aktion_vorbereiten` → Karte zum Ja).
// „Aus dem Brain übernehmen“ (A5) ist bewusst KEIN eigener Leser für Notizen: das Brain ist frei geschrieben und enthält Überholtes — Manni
// liest den aktuellen Stand, schlägt jedes Ziel als Karte vor, und erst das Ja legt es an. Keine Namen, Firmen, Beträge (Plattform-Regel).

import { WEG } from '@/lib/wege';

import { befehlSatz } from './befehle';

export interface Einstieg { etikett: string; frage: string }

/**
 * Ein geführter Ablauf als Einstieg (19.12., Tempo): Etikett und Frage sind der Startbefehl aus `BEFEHL_ARTEN` — er startet ohne Modell
 * (`befehlErkennen` in `/api/kimmi`). Fehlt die Art in der Liste, gibt es den Einstieg nicht (nie ein Satz, der nichts startet).
 */
const ablaufEinstieg = (art: string, modus: 'business' | 'privat'): Einstieg[] => { const satz = befehlSatz(art, modus); return satz ? [{ etikett: satz, frage: satz }] : []; };

export const MANNI_EINSTIEGE: readonly Einstieg[] = [
  // Die zwei Runden des Vertriebstags zuerst — ein Klick, der Ablauf steht sofort in der Schritt-Leiste.
  ...ablaufEinstieg('power-hour', 'business'),
  ...ablaufEinstieg('followup-runde', 'business'),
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

// ── Erster Start (19.12.): ohne Zahl und ohne Karten drei Wege statt einer leeren Mitte ───────────────────────────────────────────────────────
// Reine Daten für den Leerzustand der Ruhe (components/os/manni/MissionStart.tsx). Adressen NUR über `WEG`; je Modus passend — Kontakte importiert man
// im Business über Markttraktion › Stammdaten › Import & Export, privat legt man sie unter Familie › Kontakte an. Nichts Persönliches, nichts Festes.

export interface ErsterWeg { id: 'einrichtung' | 'jahresziel' | 'kontakte'; etikett: string; warum: string; href: string }

export const ERSTE_WEGE: Readonly<Record<'business' | 'privat', readonly ErsterWeg[]>> = {
  business: [
    { id: 'einrichtung', etikett: 'Einrichtung starten', warum: 'Schritt für Schritt: Konto, Verbindungen, Bereiche.', href: WEG.einrichtung() },
    { id: 'jahresziel', etikett: 'Erstes Jahresziel setzen', warum: 'Daran misst sich das Jahr — und die eine Zahl hier.', href: WEG.jahr() },
    { id: 'kontakte', etikett: 'Kontakte importieren', warum: 'Aus einer Tabelle in die Kartei, mit Vorschau.', href: WEG.stammdaten('austausch') },
  ],
  privat: [
    { id: 'einrichtung', etikett: 'Einrichtung starten', warum: 'Schritt für Schritt: Konto, Verbindungen, Bereiche.', href: WEG.einrichtung() },
    { id: 'jahresziel', etikett: 'Erstes Jahresziel setzen', warum: 'Daran misst sich das Jahr — und die eine Zahl hier.', href: WEG.jahr() },
    { id: 'kontakte', etikett: 'Erste Kontakte anlegen', warum: 'Die Menschen, die privat zählen.', href: WEG.menschen() },
  ],
};
export const ersteWegeFuer = (modus: 'business' | 'privat' | null | undefined): readonly ErsterWeg[] => ERSTE_WEGE[modus === 'privat' ? 'privat' : 'business'];

// ── Am Handy (19.12., Vision Control als EIN ruhiger Bildschirm): höchstens vier Vorschläge über dem Eingabefeld ─────────────────────────────
// Reine Daten für components/os/manni/HandyTeile.tsx. Drei Arten: `frage` geht sofort los · `vorlage` legt einen Rahmen ins Feld (der gesprochene
// oder getippte Satz kommt zwischen `anfang` und `ende`; der Rahmen sagt, was als Karten vorzubereiten ist) · `freigaben` öffnet das Blatt mit den
// Karten zum Ja (ohne Modell). Keine Namen, Firmen, Beträge. „Kontakt notieren“ gibt es nur im Business (die Kartei der Markttraktion).

export interface HandyEinstieg {
  id: 'anstehend' | 'aufgabe' | 'kontakt' | 'erinnerung' | 'freigaben';
  etikett: string;
  art: 'frage' | 'vorlage' | 'freigaben';
  /** `frage`: der Satz, der losgeht. */
  frage?: string;
  /** `vorlage`: was vor und hinter dem eigenen Satz steht. */
  anfang?: string;
  ende?: string;
  /** `vorlage`: ein Satz unter dem Feld, was jetzt zu sagen ist. */
  hinweis?: string;
}

export const HANDY_EINSTIEGE_MAX = 4;

const HANDY_AUFGABE: HandyEinstieg = {
  id: 'aufgabe', etikett: 'Neue Aufgabe', art: 'vorlage', anfang: 'Leg eine Aufgabe an: ', ende: '',
  hinweis: 'Sag oder tipp: was, bis wann, für wen. Eigene Aufgaben legt er direkt an, für andere kommt eine Karte.',
};
const HANDY_FREIGABEN: HandyEinstieg = { id: 'freigaben', etikett: 'Freigaben', art: 'freigaben' };

export const HANDY_EINSTIEGE: Readonly<Record<'business' | 'privat', readonly HandyEinstieg[]>> = {
  business: [
    { id: 'anstehend', etikett: 'Was steht an?', art: 'frage', frage: 'Was steht heute an? Top 3, Termine und was auf mein Ja wartet.' },
    HANDY_AUFGABE,
    {
      id: 'kontakt', etikett: 'Kontakt notieren', art: 'vorlage',
      anfang: 'Kontakt notieren — ich habe gerade jemanden getroffen: ',
      ende: '\nSieh zuerst nach, ob es den Kontakt oder die Firma schon gibt. Bereite dann als Karten vor: den Kontakt (neu anlegen oder ergänzen), die Gesprächsnotiz, die Einordnung im Netzwerk und ein Follow-up mit Datum.',
      hinweis: 'Sag oder tipp: wer, von welcher Firma, worum ging es, was ist der nächste Schritt.',
    },
    HANDY_FREIGABEN,
  ],
  privat: [
    { id: 'anstehend', etikett: 'Was steht an?', art: 'frage', frage: 'Was steht privat an? Termine heute und morgen, fällige Aufgaben, Fristen und was auf mein Ja wartet — das Wichtigste zuerst.' },
    HANDY_AUFGABE,
    { id: 'erinnerung', etikett: 'Erinnerung', art: 'vorlage', anfang: 'Erinner mich ', ende: '', hinweis: 'Sag oder tipp: woran und wann.' },
    HANDY_FREIGABEN,
  ],
};

/** Die Vorschläge des Modus am Handy — nie mehr als vier. */
export const handyEinstiegeFuer = (modus: 'business' | 'privat' | null | undefined): readonly HandyEinstieg[] =>
  HANDY_EINSTIEGE[modus === 'privat' ? 'privat' : 'business'].slice(0, HANDY_EINSTIEGE_MAX);
