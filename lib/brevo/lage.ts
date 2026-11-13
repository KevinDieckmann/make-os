// ─── Brevo — Lage für den Head of IT (13.11.2026, Paket A) ──────────────────────────────────────────────────────────────
// Nur der eigene Zustand aus `brevo-kennzahlen` — kein Aufruf bei Brevo, nie der Schlüssel, nie Werte. Befund rein in lib/hoi/lage.ts.

import type { BrevoLage } from '@/lib/hoi/lage';
import { brevoKonfiguriert } from './konfig';
import { ladeBrevoStand } from './abgleich';

export async function brevoLage(jetzt = Date.now()): Promise<BrevoLage | null> {
  if (!brevoKonfiguriert()) return null;
  const s = await ladeBrevoStand();
  const erfolg = s.letzterErfolg ? Date.parse(s.letzterErfolg) : NaN;
  return {
    eingerichtet: true,
    zustand: s.zustand,
    erfolgVorMin: Number.isFinite(erfolg) ? Math.max(0, Math.round((jetzt - erfolg) / 60_000)) : null,
    anfragen: typeof s.anfragen === 'number' ? s.anfragen : null,
  };
}
