// ─── Grenzen des Brain-Chats (POST /api/manni/wissen) — rein, auch im Browser (Sicherheitsprüfung 19.12., c3) ──────────────────────────
// Bis 19.12. las die Route den Körper mit JSON_GROSS (20 MB) und kürzte danach still (`.slice(-12)` Züge, `.slice(0, 4000)` je Zug). Jetzt:
// kleine Körpergrenze, und was darüber liegt, bekommt 413 mit einem Satz — nichts wird still abgeschnitten. Der Browser (components/os/WissenView.tsx)
// schickt nur die letzten `verlaufZuege` Züge; das Modell bekommt davon wie bisher sein Fenster (lib/manni/brain-chat.ts `verlaufNachrichten`).
export const WISSEN_GRENZEN = {
  /** Längste Frage (Zeichen). */
  frage: 1500,
  /** Höchstens so viele frühere Züge je Anfrage. */
  verlaufZuege: 12,
  /** Längster einzelner Zug (Zeichen) — eine Antwort des Brains bleibt darunter (höchstens 3.500 Token). */
  zugZeichen: 20_000,
  /** Größter Körper (Bytes) — reicht für die Frage plus `verlaufZuege` volle Züge. */
  koerper: 512 * 1024,
} as const;

/** Prüft den Verlauf aus dem Körper — `null` = in Ordnung, sonst der Satz für die 413. Rein. */
export function wissenVerlaufZuGross(verlauf: unknown): string | null {
  if (!Array.isArray(verlauf)) return null;
  if (verlauf.length > WISSEN_GRENZEN.verlaufZuege) return `Zu viel Verlauf (${verlauf.length} Züge, höchstens ${WISSEN_GRENZEN.verlaufZuege}) — nichts gesendet.`;
  const lang = verlauf.find(z => typeof (z as { text?: unknown })?.text === 'string' && (z as { text: string }).text.length > WISSEN_GRENZEN.zugZeichen);
  return lang ? `Ein Zug im Verlauf ist zu lang (höchstens ${WISSEN_GRENZEN.zugZeichen} Zeichen) — nichts gesendet.` : null;
}
