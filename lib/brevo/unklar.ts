// ─── Brevo — „Vorlage gesendet? unklar“ (rein, 14.11., M7; Kevin: „keine Daten dürfen ins Leere laufen“) ─────────────────────────────────
// Antwortet Brevo beim Senden einer Vorlage nicht eindeutig (Zeitüberschreitung, Netzfehler, 5xx), kann die Mail trotzdem raus sein. Dann:
//   · am Kontakt EINE System-Aktivität „Vorlage gesendet? unklar“ mit `brevoUnklar.vorlageId` (nie Betreff, nie Mailtext, nie Adresse);
//   · ein neuer Klick für denselben Kontakt und dieselbe Vorlage innerhalb von 24 h → 409 `unklar` (die Person entscheidet mit `trotzdem`);
//   · eine spätere Rückmeldung von Brevo (Webhook, `template_id` an genau diesem Kontakt) klärt den Eintrag (`geklaert`) — dann gilt die Sperre nicht mehr.
// Server: lib/brevo/senden-server.ts (anlegen, prüfen) und lib/brevo/rueckmeldung-server.ts (klären).

import type { RmArt } from './rueckmeldung-text';

export interface BrevoUnklar {
  vorlageId: number;
  /** Rückmeldung von Brevo, die zeigt, dass die Mail raus ist (Tag + Art). */
  geklaert?: { am: string; art: RmArt };
}

/** So lange sperrt ein ungeklärter Versand einen neuen Klick (Stunden). */
export const UNKLAR_STUNDEN = 24;

export const UNKLAR_TEXT = 'Vorlage gesendet? unklar — Brevo hat nicht eindeutig geantwortet; die Mail kann raus sein. Erst eine Rückmeldung von Brevo klärt es.';

export function unklarSaeubern(roh: unknown): BrevoUnklar | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const o = roh as Record<string, unknown>;
  const vorlageId = Number(o.vorlageId);
  if (!Number.isInteger(vorlageId) || vorlageId < 1 || vorlageId > 1e9) return undefined;
  const g = o.geklaert && typeof o.geklaert === 'object' ? o.geklaert as Record<string, unknown> : null;
  const geklaert = g && typeof g.am === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(g.am) && typeof g.art === 'string' && /^[a-z]{2,20}$/.test(g.art) ? { am: g.am, art: g.art as RmArt } : undefined;
  return { vorlageId, ...(geklaert ? { geklaert } : {}) };
}

interface MitUnklar { am: string; brevoUnklar?: BrevoUnklar }

/** Gibt es einen ungeklärten Versand derselben Vorlage aus den letzten 24 h? (für den Riegel im Senden) */
export function unklarOffen(aktivitaeten: readonly MitUnklar[] | undefined, vorlageId: number, jetztMs: number): boolean {
  const grenze = jetztMs - UNKLAR_STUNDEN * 3_600_000;
  return (aktivitaeten ?? []).some(a => a.brevoUnklar?.vorlageId === vorlageId && !a.brevoUnklar.geklaert && Date.parse(a.am) >= grenze);
}

/**
 * Rückmeldungen anwenden: jede ungeklärte Aktivität derselben Vorlage, deren Tag nicht nach dem Tag der Rückmeldung liegt, gilt als geklärt.
 * Ein Soft-Bounce klärt nichts (Brevo versucht weiter). Idempotent; ohne Änderung kommt dieselbe Liste zurück (gleiche Referenz).
 */
export function unklarKlaeren<A extends MitUnklar>(aktivitaeten: readonly A[], rueck: readonly { vorlageId: string; art: RmArt; am: string }[]): readonly A[] {
  const zaehlt = rueck.filter(r => r.art !== 'soft');
  if (!zaehlt.length || !aktivitaeten.some(a => a.brevoUnklar && !a.brevoUnklar.geklaert)) return aktivitaeten;
  let anders = false;
  const neu = aktivitaeten.map(a => {
    const u = a.brevoUnklar;
    if (!u || u.geklaert) return a;
    const tag = a.am.slice(0, 10);
    const r = zaehlt.find(x => Number(x.vorlageId) === u.vorlageId && x.am >= tag);
    if (!r) return a;
    anders = true;
    return { ...a, brevoUnklar: { ...u, geklaert: { am: r.am, art: r.art } } };
  });
  return anders ? neu : aktivitaeten;
}
