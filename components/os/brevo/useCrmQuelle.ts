'use client';
// ─── Führt Brevo das CRM? (Paket B, 13.11.) ─────────────────────────────────────────────────────────────────────────────────────
// Der Schalter `crmQuelle` liegt im Bestand `brevo-einstellungen`; der SERVER entscheidet (Weiterleitungen, 409 für Neues, Index aus Brevo).
// Dieser Haken holt ihn einmal je Seite über GET /api/brevo?nur=quelle (keine Geheimnisse, nur `make` | `brevo`) — die Leiste blendet damit
// aus, was unter Brevo ohnehin auf die Kennzahlen-Seite leitet. `null` = noch unbekannt (dann wie bisher); ohne Zugang = `make`.
// Nach dem Umschalten (Brevo-Karte) löst die Karte `BREVO_GEAENDERT` aus — dann wird neu gefragt.
import { useEffect, useState } from 'react';

export type CrmQuelle = 'make' | 'brevo';
export const BREVO_GEAENDERT = 'make-brevo-geaendert';

let anfrage: Promise<CrmQuelle> | null = null;
const lesen = (): Promise<CrmQuelle> => {
  if (!anfrage) {
    anfrage = fetch('/api/brevo?nur=quelle', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((d: { crmQuelle?: unknown } | null) => (d?.crmQuelle === 'brevo' ? 'brevo' : 'make') as CrmQuelle)
      .catch(() => 'make' as CrmQuelle);
  }
  return anfrage;
};

export function useCrmQuelle(): CrmQuelle | null {
  const [wert, setWert] = useState<CrmQuelle | null>(null);
  useEffect(() => {
    let lebt = true;
    const holen = () => { void lesen().then(v => { if (lebt) setWert(v); }); };
    const neu = () => { anfrage = null; holen(); };
    holen();
    window.addEventListener(BREVO_GEAENDERT, neu);
    return () => { lebt = false; window.removeEventListener(BREVO_GEAENDERT, neu); };
  }, []);
  return wert;
}
