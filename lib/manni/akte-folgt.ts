// ─── Vision Control › „Akte folgt“ (19.12., Tempo) — rein, client-sicher ──────────────────────────────────────────────────────────────
// Wechselt der aktuelle Schritt eines Ablaufs und hat er ein Bühnen-Ziel (Kontakt, Deal, Rechnung …), öffnet es sich von selbst — damit nach
// „Nicht erreicht“ sofort die nächste Akte dasteht. Abschaltbar je Gerät (Merker im Browser, kein Bestand: eine Bedienart, keine Einstellung der Person).
//
// Die Regel, wann NICHT geöffnet wird — bewusst die einfachste sichere:
//   1. Nie beim ersten Blick: was die Leiste beim Laden (Seite öffnen, Neuladen, Modus wechseln) vorfindet, öffnet nichts. Es zählt nur ein
//      Wechsel, den die Leiste in dieser Sitzung selbst gesehen hat.
//   2. Nie, solange die Person in einer SEITE tippt (Feld, Auswahl, Text in der Mitte — auch in einem eingebetteten Fenster). Der Wechsel gilt
//      dann als gesehen und wird nicht nachgeholt; ein Klick auf den Schritt öffnet ihn wie bisher. Das Gespräch mit Manni und die Felder der
//      Leiste selbst zählen nicht als Seite.
//   3. Nur bei sichtbarem Tab, nur für einen Schritt, der läuft (ein wartender zeigt auf seine Karte), nur mit Ziel.
//   4. Ein anderer Ablauf rückt nur nach vorn, wenn er gerade erst gestartet wurde (≤ 2 Minuten) — nicht, weil ein anderer zu Ende ging.

export const AKTE_FOLGT_MERKER = 'make-vision-akte-folgt';
/** So lange gilt ein Ablauf als „gerade gestartet“. */
export const AKTE_FOLGT_FRISCH_MS = 120_000;

/** Vorgabe an — gespeichert wird nur das Abschalten. */
export const akteFolgtAus = (roh: string | null | undefined): boolean => roh !== 'aus';

export interface FolgeLage {
  /** Der Schalter „Akte folgt“ dieses Geräts. */
  an: boolean;
  /** Was die Leiste zuletzt gesehen hat: `null` = noch nichts geladen (erster Blick), sonst Ablauf + Schritt (beide `''`, wenn keiner lief). */
  vorher: { ablauf: string; schritt: string } | null;
  jetzt: { ablauf: string; schritt: string; zustand: string; mitZiel: boolean; start: string };
  sichtbar: boolean;
  tipptInSeite: boolean;
  jetztMs: number;
}

/** Soll sich das Ziel des aktuellen Schritts von selbst öffnen? */
export function akteDarfFolgen(l: FolgeLage): boolean {
  if (!l.an || !l.vorher || !l.sichtbar || l.tipptInSeite) return false;
  if (!l.jetzt.ablauf || !l.jetzt.schritt || !l.jetzt.mitZiel || l.jetzt.zustand !== 'laeuft') return false;
  if (l.vorher.ablauf === l.jetzt.ablauf) return l.vorher.schritt !== l.jetzt.schritt;
  const start = Date.parse(l.jetzt.start);
  return Number.isFinite(start) && l.jetztMs - start >= 0 && l.jetztMs - start <= AKTE_FOLGT_FRISCH_MS;
}

/** Tippt jemand gerade in einer Seite? `inSeite` = das Element liegt in der Mitte (`<main>`), aber nicht in der Schritt-Leiste. */
export function tipptIn(el: { tag: string; editierbar: boolean; inSeite: boolean } | null): boolean {
  if (!el || !el.inSeite) return false;
  return el.editierbar || ['INPUT', 'TEXTAREA', 'SELECT', 'IFRAME'].includes(el.tag.toUpperCase());
}
