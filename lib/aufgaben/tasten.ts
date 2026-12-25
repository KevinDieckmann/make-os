// ─── MAKE OS — Tastatur in Liste und Tabelle der Aufgaben (rein, 25.12., Kevin: „Tastatur wie Linear“) ─────────────
// Welche Taste welche Wirkung hat und wann GAR NICHTS passiert — als reine Regel, damit die Oberfläche
// (components/os/aufgaben/Auswahl.tsx › AufgabenTasten) nur noch ausführt. Test: tests/aufgaben-tasten.test.ts.
//
//   j / ↓        nächste Zeile          k / ↑        vorige Zeile
//   ⇧J / ⇧↓      nächste Zeile + mit auswählen      ⇧K / ⇧↑   vorige Zeile + mit auswählen
//   Enter        öffnen                 x            auswählen / abwählen
//   e            erledigt umschalten (mit Auswahl: für alle Ausgewählten)
//   c            neue Aufgabe (Schnell-Anlegen bekommt den Fokus)
//   Esc          Auswahl leeren (nur wenn etwas ausgewählt ist — sonst bleibt Esc für Detail/Menüs)
//
// Nie: im Eingabefeld/Textfeld/contenteditable/Auswahlfeld, mit ⌘/Strg/Alt (Kurzbefehle des Browsers und der Schnellsuche ⌘K),
// während eine Rückfrage/ein Menü offen ist, beim Zusammensetzen von Zeichen (IME), wenn ein anderer schon reagiert hat.
// Enter auf einem Knopf/Link bleibt dessen eigener Klick; Pfeile auf einem Knopf mit Menü (Wahl-Chip) öffnen dessen Menü.

export type TastenWirkung = 'runter' | 'hoch' | 'runterWaehlen' | 'hochWaehlen' | 'oeffnen' | 'auswaehlen' | 'erledigen' | 'neu' | 'leeren';

/** Wo der Fokus steht: Eingabe (tippen), Knopf/Link (eigener Klick), Knopf mit Menü (Pfeile gehören ihm), sonst. */
export type ZielArt = 'eingabe' | 'knopf' | 'menue' | 'sonst';

export interface TastenLage {
  /** `KeyboardEvent.key` */
  key: string;
  shift?: boolean;
  meta?: boolean;
  ctrl?: boolean;
  alt?: boolean;
  /** Taste wird gehalten (Wiederholung) — nur fürs Wandern erlaubt. */
  wiederholt?: boolean;
  /** IME setzt gerade Zeichen zusammen. */
  komponiert?: boolean;
  /** Ein anderer Empfänger hat schon `preventDefault()` gerufen. */
  schonBehandelt?: boolean;
  /** Rückfrage, Menü oder Dialog offen. */
  modal?: boolean;
  ziel: ZielArt;
  /** Wie viele Aufgaben gerade ausgewählt sind. */
  auswahl: number;
}

/** Die Tastenliste zum Anzeigen (Hilfe, Bericht) — dieselbe Reihenfolge wie oben. */
export const TASTEN: readonly { tasten: string; wirkung: string }[] = [
  { tasten: 'j · ↓', wirkung: 'nächste Aufgabe' },
  { tasten: 'k · ↑', wirkung: 'vorige Aufgabe' },
  { tasten: '⇧J · ⇧↓ / ⇧K · ⇧↑', wirkung: 'weiter und mit auswählen' },
  { tasten: 'Enter', wirkung: 'öffnen' },
  { tasten: 'x', wirkung: 'auswählen / abwählen' },
  { tasten: 'e', wirkung: 'erledigt umschalten (mit Auswahl: alle Ausgewählten)' },
  { tasten: 'c', wirkung: 'neue Aufgabe' },
  { tasten: 'Esc', wirkung: 'Auswahl leeren' },
];

const TEXT_TYPEN = new Set(['', 'text', 'search', 'email', 'url', 'tel', 'password', 'number', 'date', 'datetime-local', 'month', 'week', 'time', 'color', 'range', 'file']);

/** Was für ein Element den Fokus hat — als schlichte Angaben, damit die Regel ohne DOM testbar bleibt. */
export function zielArt(el: { tagName?: string; type?: string; isContentEditable?: boolean; hatMenue?: boolean; rolle?: string | null } | null | undefined): ZielArt {
  if (!el || !el.tagName) return 'sonst';
  const tag = el.tagName.toUpperCase();
  if (el.isContentEditable) return 'eingabe';
  if (tag === 'TEXTAREA' || tag === 'SELECT') return 'eingabe';
  if (tag === 'INPUT') return TEXT_TYPEN.has((el.type ?? '').toLowerCase()) ? 'eingabe' : 'knopf';
  const rolle = (el.rolle ?? '').toLowerCase();
  if (rolle === 'textbox' || rolle === 'combobox' || rolle === 'searchbox' || rolle === 'spinbutton') return 'eingabe';
  if (el.hatMenue) return 'menue';
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY' || rolle === 'button' || rolle === 'link' || rolle === 'checkbox' || rolle === 'menuitem' || rolle === 'option' || rolle === 'tab') return 'knopf';
  return 'sonst';
}

/** Taste → Wirkung, oder `null` = nicht unsere Taste (dann passiert nichts und das Ereignis läuft normal weiter). */
export function tasteDeuten(l: TastenLage): TastenWirkung | null {
  if (l.meta || l.ctrl || l.alt) return null;
  if (l.komponiert || l.schonBehandelt || l.modal) return null;
  if (l.ziel === 'eingabe') return null;
  const k = l.key.length === 1 ? l.key.toLowerCase() : l.key;
  const pfeil = k === 'ArrowDown' || k === 'ArrowUp';
  if (pfeil && l.ziel === 'menue') return null;
  if (k === 'j' || k === 'ArrowDown') return l.shift ? 'runterWaehlen' : 'runter';
  if (k === 'k' || k === 'ArrowUp') return l.shift ? 'hochWaehlen' : 'hoch';
  // Alles Weitere einmal je Druck — gehaltene Tasten schalten nicht im Takt hin und her.
  if (l.wiederholt) return null;
  if (l.shift) return null;
  if (k === 'Enter') return l.ziel === 'sonst' ? 'oeffnen' : null;
  if (k === 'x') return 'auswaehlen';
  if (k === 'e') return 'erledigen';
  if (k === 'c') return 'neu';
  if (k === 'Escape') return l.auswahl > 0 ? 'leeren' : null;
  return null;
}

/**
 * Die Zeile nach `aktuell` in Richtung `schritt` (+1 runter, −1 hoch). Ohne (sichtbare) aktuelle Zeile: runter → erste,
 * hoch → letzte. Am Rand bleibt sie stehen (kein Umlauf). Leere Reihe → null.
 */
export function naechsteZeile(reihe: readonly string[], aktuell: string | null | undefined, schritt: 1 | -1): string | null {
  if (!reihe.length) return null;
  const i = aktuell ? reihe.indexOf(aktuell) : -1;
  if (i < 0) return schritt > 0 ? reihe[0] : reihe[reihe.length - 1];
  const j = Math.min(reihe.length - 1, Math.max(0, i + schritt));
  return reihe[j];
}
