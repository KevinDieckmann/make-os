// ─── Rückläufer einer Mail-Adresse (13.11.2026, rein, client-sicher) ──────────────────────────────────────────────────────────
// `Kontakt.mailUnzustellbar` setzt nur der Server aus Brevos Rückmeldungen (lib/brevo/rueckmeldung-server.ts). Diese Datei liest es —
// für die Kanal-Ampel (lib/crm/recht.ts) und die Akte. Kein node:crypto, kein Speicher.

import { adresseNorm } from './emails';
import type { Kontakt } from '@/lib/make-one/crm';

/** Ist die Hauptadresse als unzustellbar vermerkt? → Tag des Rückläufers, sonst null. */
export function hauptUnzustellbar(k: { email?: string; mailUnzustellbar?: { adresse: string; seit: string }[] }): { seit: string } | null {
  const h = adresseNorm(k.email);
  const u = h ? (k.mailUnzustellbar ?? []).find(x => x.adresse === h) : undefined;
  return u ? { seit: u.seit } : null;
}

/** Text der Akte, wenn eine Person die Adresse nach einem Rückläufer geprüft und wieder freigegeben hat — ohne die Adresse selbst. */
export const FREIGABE_TEXT = (haupt: boolean): string => `E-Mail-Adresse nach Rückläufer geprüft und wieder freigegeben (${haupt ? 'Hauptadresse' : 'weitere Adresse'})`;

/**
 * „Adresse geprüft, wieder freigeben“ (14.11., Kevin): nimmt den Vermerk `mailUnzustellbar` für GENAU diese Adresse heraus und hängt EINE
 * System-Zeile an (wer = Person der Sitzung, wann = jetzt; nie die Adresse im Text). Ohne Vermerk → derselbe Wert (idempotent).
 * Werbesperre und Einschränkung bleiben unberührt — das prüft der Aufrufer (Art. 18 → keine Änderung).
 */
export function unzustellbarFreigeben<K extends { email?: string; mailUnzustellbar?: { adresse: string; seit: string }[]; aktivitaeten?: Kontakt['aktivitaeten'] }>(k: K, adresse: string, von: string, jetztIso: string): K {
  const a = adresseNorm(adresse);
  const liste = k.mailUnzustellbar ?? [];
  if (!a || !liste.some(u => u.adresse === a)) return k;
  const rest = liste.filter(u => u.adresse !== a);
  const { mailUnzustellbar: _weg, ...ohne } = k;
  return {
    ...(ohne as K), ...(rest.length ? { mailUnzustellbar: rest } : {}),
    aktivitaeten: [...(k.aktivitaeten ?? []), { am: jetztIso, art: 'system' as const, von, text: FREIGABE_TEXT(adresseNorm(k.email) === a) }],
  };
}
