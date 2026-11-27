'use client';
// ─── Führt Brevo das CRM? (Paket B, 13.11.) ─────────────────────────────────────────────────────────────────────────────────────
// Der Schalter `crmQuelle` liegt im Bestand `brevo-einstellungen`; der SERVER entscheidet (Weiterleitungen, 409 für Neues, Index aus Brevo).
// Dieser Haken holt ihn einmal je Seite über GET /api/brevo?nur=quelle (keine Geheimnisse, nur `make` | `brevo`) — die Leiste blendet damit
// aus, was unter Brevo ohnehin auf die Kennzahlen-Seite leitet. `null` = noch unbekannt (dann wie bisher); ohne Zugang = `make`.
// Nach dem Umschalten (Brevo-Karte) löst die Karte `BREVO_GEAENDERT` aus — dann wird neu gefragt.
import { useEffect, useState } from 'react';
import { instanzArt } from '@/lib/instanz/art';

export type CrmQuelle = 'make' | 'brevo';
export const BREVO_GEAENDERT = 'make-brevo-geaendert';

/** Newsletter über Brevo (14.11.): Entwurf möglich (Einrichtung + Schreiben + Liste) und Versand per Klick (dazu der Schalter). */
export interface NewsletterBrevoLage { entwurf: boolean; versand: boolean }
interface Antwort { quelle: CrmQuelle; newsletter: NewsletterBrevoLage }
const NICHTS: NewsletterBrevoLage = { entwurf: false, versand: false };

let roh: Promise<Antwort> | null = null;
const holenRoh = (): Promise<Antwort> => {
  // Private Instanz: Brevo gibt es dort nicht (Route nur Business) — gar nicht erst fragen.
  if (!roh && instanzArt() === 'privat') roh = Promise.resolve({ quelle: 'make' as CrmQuelle, newsletter: NICHTS });
  if (!roh) {
    roh = fetch('/api/brevo?nur=quelle', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((d: { crmQuelle?: unknown; newsletter?: { entwurf?: unknown; versand?: unknown } } | null) => ({
        quelle: (d?.crmQuelle === 'brevo' ? 'brevo' : 'make') as CrmQuelle,
        newsletter: { entwurf: d?.newsletter?.entwurf === true, versand: d?.newsletter?.versand === true },
      }))
      .catch(() => ({ quelle: 'make' as CrmQuelle, newsletter: NICHTS }));
  }
  return roh;
};
const lesen = (): Promise<CrmQuelle> => holenRoh().then(a => a.quelle);

/** Geht der Newsletter über Brevo (Entwurf / Versand)? `null` = noch unbekannt. Nach `BREVO_GEAENDERT` neu gefragt. */
export function useNewsletterBrevo(): NewsletterBrevoLage | null {
  const [wert, setWert] = useState<NewsletterBrevoLage | null>(null);
  useEffect(() => {
    let lebt = true;
    const holen = () => { void holenRoh().then(a => { if (lebt) setWert(a.newsletter); }); };
    const neu = () => { roh = null; holen(); };
    holen();
    window.addEventListener(BREVO_GEAENDERT, neu);
    return () => { lebt = false; window.removeEventListener(BREVO_GEAENDERT, neu); };
  }, []);
  return wert;
}

export function useCrmQuelle(): CrmQuelle | null {
  const [wert, setWert] = useState<CrmQuelle | null>(null);
  useEffect(() => {
    let lebt = true;
    const holen = () => { void lesen().then(v => { if (lebt) setWert(v); }); };
    const neu = () => { roh = null; holen(); };
    holen();
    window.addEventListener(BREVO_GEAENDERT, neu);
    return () => { lebt = false; window.removeEventListener(BREVO_GEAENDERT, neu); };
  }, []);
  return wert;
}
