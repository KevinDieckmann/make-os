// ─── Brevo-Rückmeldungen — Arten und Texte (13.11.2026, rein, client-sicher) ─────────────────────────────────────────────────────
// Für Brevo-Karte und Akte (Browser). Die Regeln stehen in ./rueckmeldung.ts (Server, node:crypto).

export const RM_ARTEN = ['zugestellt', 'geoeffnet', 'geklickt', 'soft', 'hard', 'blockiert', 'spam', 'abmeldung'] as const;
export type RmArt = typeof RM_ARTEN[number];

export const RM_ART_TEXT: Record<RmArt, string> = {
  zugestellt: 'zugestellt', geoeffnet: 'geöffnet', geklickt: 'geklickt', soft: 'vorübergehend nicht zugestellt', hard: 'unzustellbar',
  blockiert: 'von Brevo blockiert', spam: 'als Spam gemeldet', abmeldung: 'abgemeldet',
};

/** Stand einer Mail für die Akte (nur Tage und Stufen, nie Adressen/Betreff/Links). */
export interface MailStand { tag: string; quelle: 't' | 'k'; kampagneName?: string; stufen: string[]; messageId?: string; vorlageId?: string }
