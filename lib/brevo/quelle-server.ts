// ─── Brevo als Quelle — Schalter lesen (Server, Paket B, 13.11.) ─────────────────────────────────────────────────────────────────
// EINE Lesestelle für den Schalter `crmQuelle` (Bestand `brevo-einstellungen`, gesetzt nur vom Inhaber über POST /api/brevo) und für die
// Tageswerte, die der Traktions-Index unter `brevo` nimmt. Ohne Schalter (Vorgabe `make`) liefert `brevoQuelleLaden` undefined — dann rechnet
// jeder Aufrufer genau wie vorher. Nie Rohdaten, nie Personen: nur Tag, Werte, Gründe, Quellentexte.

import { ladeBrevoEinstellungen } from './einstellungen-server';
import { ladeBrevoStand } from './abgleich';
import type { BrevoQuelle } from './traktion';

export type CrmQuelle = 'make' | 'brevo';

/** Der Schalter — beschädigter/fehlender Bestand = `make` (wie bisher). */
export async function crmQuelleLesen(): Promise<CrmQuelle> {
  try { return (await ladeBrevoEinstellungen()).einstellungen.crmQuelle === 'brevo' ? 'brevo' : 'make'; } catch { return 'make'; }
}

export const istBrevoAktiv = async (): Promise<boolean> => (await crmQuelleLesen()) === 'brevo';

/** Die Tage aus `brevo-kennzahlen` (aufsteigend) — nur unter `brevo`, sonst undefined. */
export async function brevoQuelleLaden(): Promise<BrevoQuelle | undefined> {
  if (!(await istBrevoAktiv())) return undefined;
  const s = await ladeBrevoStand();
  const tage = Object.keys(s.tage).sort().map(am => { const t = s.tage[am]; return { am, werte: t.werte ?? {}, gruende: t.gruende ?? {}, quellen: t.quellen ?? {} }; });
  return { tage, zustand: s.zustand, ...(s.letzterErfolg ? { letzterErfolg: s.letzterErfolg } : {}) };
}

/** Der Satz, mit dem Schreibwege antworten, die unter `brevo` nicht mehr gelten (409). */
export const LAEUFT_IN_BREVO = 'Das läuft jetzt in Brevo — bitte dort anlegen. Bestehendes bleibt hier lesbar.';
