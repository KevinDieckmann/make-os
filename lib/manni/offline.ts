// ─── Manni offline: EIN verständlicher Satz, wenn kein Modell antworten kann (18.12.2026) — rein ─────────────────────────────────
// Anlass: Das KI-Guthaben beim Anbieter war leer, und Manni antwortete gar nicht — im Chat stand kein Grund. Jetzt sagt der Chat (Route
// `/api/kimmi`, Strom und JSON) in einem Satz, WAS los ist und WAS ohne KI trotzdem geht. Der Grund kommt typisiert aus dem Modellaufruf
// (lib/ki/ausfall.ts: `offline` bzw. `ki-offline:<grund>`; Budget = `ki-gesperrt:budget`). Keine Namen, keine Beträge, keine Technik.

import { offlineCode, offlineGrund, type ErgebnisKurz, type KiOffline } from '@/lib/ki/ausfall';

export type ManniOfflineGrund = KiOffline | 'budget';

/** Was ohne KI weiter funktioniert — ein Satz, überall gleich. */
export const OHNE_KI_GEHT = 'Ohne KI geht trotzdem: Freigaben entscheiden, „Was hängt“ ansehen und alle Seiten wie gewohnt benutzen.';

const WAS_LOS: Record<ManniOfflineGrund, string> = {
  guthaben: 'Das KI-Guthaben beim Anbieter ist aufgebraucht, und ein gleich gut geschützter Ersatz-Zugang ist nicht eingerichtet — bitte beim Anbieter aufladen (ein Inhaber).',
  stoerung: 'Der KI-Anbieter hat gerade eine Störung (überlastet, bremst die Anfragen oder ist nicht erreichbar), und ein gleich gut geschützter Ersatz-Zugang ist nicht eingerichtet — bitte in ein paar Minuten noch einmal.',
  'kein-zugang': 'In dieser Instanz ist kein KI-Zugang eingerichtet, oder der Schlüssel wird vom Anbieter abgelehnt — ein Inhaber kann das unter Einstellungen › Head of IT prüfen.',
  budget: 'Das KI-Budget dieser Instanz ist erreicht — ein Inhaber kann es unter Einstellungen › Datenschutz › KI anheben.',
};

/** Der Satz für den Chat (rein): was los ist + was ohne KI geht. */
export function manniOfflineSatz(grund: ManniOfflineGrund): string {
  return `Ich bin gerade offline. ${WAS_LOS[grund]} ${OHNE_KI_GEHT}`;
}

/** Aus einem Modell-Ergebnis: Grund, Code für die Oberfläche und Satz — null, wenn es kein Ausfall (und kein erreichtes Budget) ist. */
export function manniOffline(r: ErgebnisKurz | null | undefined): { grund: ManniOfflineGrund; code: string; satz: string } | null {
  if (!r || r.ok) return null;
  if (r.error === 'ki-gesperrt:budget') return { grund: 'budget', code: 'ki-gesperrt:budget', satz: manniOfflineSatz('budget') };
  const g = offlineGrund(r);
  return g ? { grund: g, code: offlineCode(g), satz: manniOfflineSatz(g) } : null;
}
