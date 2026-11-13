// ─── Brevo — Job im Takt (Server, 13.11.2026, Paket A) ───────────────────────────────────────────────────────────────────
// Der Takt (app/api/zoe/takt, jede Minute) hält die Kennzahlen frisch: höchstens stündlich ein Abgleich, nur wenn Brevo eingerichtet ist,
// nie in einer Pause nach Fehler/429, nie bei abgelehntem Schlüssel (bis er sich ändert). Nie blockierend: im Hintergrund gestartet;
// Fehler als EINE Zeile `[brevo] …` ohne Werte. Nichts im Seitenpfad. Vorbild: lib/whoop/takt.ts.

import { brevoKonfiguriert } from './konfig';
import { brevoAbgleichen, brevoAbgleichLaeuft, brevoFaellig, ladeBrevoStand } from './abgleich';

export async function brevoJobsImTakt(jetzt = Date.now()): Promise<{ gestartet: boolean }> {
  if (!brevoKonfiguriert() || brevoAbgleichLaeuft()) return { gestartet: false };
  const s = await ladeBrevoStand().catch(() => null);
  if (!brevoFaellig(s, jetzt)) return { gestartet: false };
  void brevoAbgleichen({ jetzt }).then(r => { if (!r.ok && (r.grund === 'fehler' || r.grund === 'abgelehnt')) console.warn(`[brevo] Abgleich: ${r.fehler ?? 'Fehler'}`); }).catch(e => console.warn(`[brevo] Abgleich: ${e instanceof Error ? e.name : 'Fehler'}`));
  return { gestartet: true };
}
