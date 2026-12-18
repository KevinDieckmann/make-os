// ─── Der Name des Assistenten — EINE Stelle (13.12.: der frühere Name ZOE weicht, der Assistent heißt Manni — MANNI_PLAN.md) ─────────────────────
// Plattform-Regel: der Name gehört der Instanz. Vorgabe des Produkts ist „Manni“; eine Instanz setzt ihren eigenen über
// NEXT_PUBLIC_MAKE_OS_ASSISTENT (beim Bau eingesetzt, gilt für Server und Browser gleich). Sichtbare Texte, Prompts und Meldungen
// nehmen den Namen NUR von hier — nie „Manni“ oder „Manni“ fest in einen Text schreiben. Kennungen im Code und Bestandsnamen ziehen
// getrennt um (MANNI_PLAN.md › E4b, verlustfrei).

const VORGABE = 'Manni';

function aufgeraeumt(roh: string | undefined): string | null {
  const n = (roh ?? '').trim();
  // Nur ein kurzer Name aus Buchstaben (auch Umlaute), Leerzeichen und Bindestrich — der Wert landet in Prompts und Überschriften.
  return n && n.length <= 24 && /^[\p{L}][\p{L} -]*$/u.test(n) ? n : null;
}

/** Der Name des Assistenten dieser Instanz. */
export const ASSISTENT_NAME: string = aufgeraeumt(process.env.NEXT_PUBLIC_MAKE_OS_ASSISTENT) ?? VORGABE;

/** Für Tests: dieselbe Regel mit einem beliebigen Wert. */
export const assistentNameAus = (roh: string | undefined): string => aufgeraeumt(roh) ?? VORGABE;
