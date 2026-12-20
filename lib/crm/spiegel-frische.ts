// ─── Frische des Absender-Spiegels (20.12.2026, Gegenprüfung vor dem Upload) ──────────────────────────────────────────────
// Eine Mail, die OHNE Klick rausgeht (vorab freigegebene Kampagnen-Reihe), darf nur gehen, wenn eine Antwort des Ziels sicher
// gesehen worden wäre: der Spiegel des Absender-Postfachs (Gmail bzw. IMAP) ist lesbar, trägt keine abgelehnte Anmeldung und
// sein letzter gelungener Abgleich ist frisch. Dieselbe Regel wie `antwortPruefen` der Follow-up-Regel (FOLLOWUP_REGEL.spiegelMaxMin).
// Fail-closed: jeder Lesefehler, unbekanntes Postfach oder fremde Quelle → nicht frisch. Liest nur Zeitstempel, nie Köpfe oder Text.

import { FOLLOWUP_REGEL } from './followup-regel';

export async function spiegelFrisch(person: string, postfachId: string, jetzt: Date): Promise<boolean> {
  try {
    const { ladePostfaecher } = await import('@/lib/postfach/register');
    const p = (await ladePostfaecher(person)).find(x => x.id === postfachId);
    if (!p) return false;
    const frisch = (at?: string) => !!at && jetzt.getTime() - Date.parse(at) <= FOLLOWUP_REGEL.spiegelMaxMin * 60_000;
    if (p.quelle === 'gmail') {
      const { ladeGmailStand } = await import('@/lib/gmail/stand');
      const g = await ladeGmailStand(person);
      return !!g && !g.fehlerAnmeldung && frisch(g.at);
    }
    if (p.quelle === 'imap') {
      const { ladeImapStand } = await import('@/lib/postfach/spiegel');
      const z = (await ladeImapStand(person)).postfaecher?.[p.id];
      return !!z && !z.fehlerAnmeldung && frisch(z.at);
    }
    return false;
  } catch { return false; }
}
