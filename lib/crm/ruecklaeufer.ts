// ─── Rückläufer einer Mail-Adresse (13.11.2026, rein, client-sicher) ──────────────────────────────────────────────────────────
// `Kontakt.mailUnzustellbar` setzt nur der Server aus Brevos Rückmeldungen (lib/brevo/rueckmeldung-server.ts). Diese Datei liest es —
// für die Kanal-Ampel (lib/crm/recht.ts) und die Akte. Kein node:crypto, kein Speicher.

import { adresseNorm } from './emails';

/** Ist die Hauptadresse als unzustellbar vermerkt? → Tag des Rückläufers, sonst null. */
export function hauptUnzustellbar(k: { email?: string; mailUnzustellbar?: { adresse: string; seit: string }[] }): { seit: string } | null {
  const h = adresseNorm(k.email);
  const u = h ? (k.mailUnzustellbar ?? []).find(x => x.adresse === h) : undefined;
  return u ? { seit: u.seit } : null;
}
