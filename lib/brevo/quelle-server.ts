// ─── Brevo als Quelle — Schalter lesen (Server, Paket B, 13.11.) ─────────────────────────────────────────────────────────────────
// EINE Lesestelle für den Schalter `crmQuelle` (Bestand `brevo-einstellungen`, gesetzt nur vom Inhaber über POST /api/brevo) und für die
// Tageswerte, die der Traktions-Index unter `brevo` nimmt. Ohne Schalter (Vorgabe `make`) liefert `brevoQuelleLaden` undefined — dann rechnet
// jeder Aufrufer genau wie vorher. Nie Rohdaten, nie Personen: nur Tag, Werte, Gründe, Quellentexte.

import { ladeBrevoEinstellungen } from './einstellungen-server';
import { brevoKonfiguriert } from './konfig';
import { ladeBrevoStand } from './abgleich';
import type { BrevoQuelle } from './traktion';

export type CrmQuelle = 'make' | 'brevo';

/**
 * Der Schalter — beschädigter/fehlender Bestand = `make` (wie bisher). „Brevo führt“ gilt NUR mit Einrichtung UND Schalter (Prüfung 13.11.):
 * steht der Schalter auf `brevo`, fehlt aber der Schlüssel am Server, läuft die Markttraktion wie mit `make` (nichts umgeleitet, nichts gesperrt) —
 * der HOI meldet das gelb („Brevo als Quelle gewählt, aber nicht eingerichtet“, `brevoLage`).
 */
export async function crmQuelleLesen(): Promise<CrmQuelle> {
  if (!brevoKonfiguriert()) return 'make';
  return (await schalterLesen()) ? 'brevo' : 'make';
}

/** Nur der gespeicherte Schalter (ohne Einrichtung) — für den HOI-Befund. */
export async function schalterLesen(): Promise<boolean> {
  try { return (await ladeBrevoEinstellungen()).einstellungen.crmQuelle === 'brevo'; } catch { return false; }
}

/** Brevo führt das CRM: eingerichtet UND Schalter an. */
export const istBrevoAktiv = async (): Promise<boolean> => (await crmQuelleLesen()) === 'brevo';

/**
 * Prüfung 13.11. (B7): Brevo führt — und seit wann (ISO; `null` = nicht aktiv, `''` = aktiv, Zeitpunkt unbekannt). Netzwerken nimmt eine Erfassung
 * an, die VOR diesem Zeitpunkt auf dem Gerät entstand (Offline-Warteschlange beim Umschalten) — danach gilt „läuft in Brevo“.
 */
export async function brevoAktivSeit(): Promise<string | null> {
  if (!(await istBrevoAktiv())) return null;
  try { return (await ladeBrevoEinstellungen()).einstellungen.crmQuelleSeit ?? ''; } catch { return ''; }
}

/** Der Satz an eine Netzwerken-Erfassung NACH dem Umschalten (409) — mit Weg: in Brevo anlegen, dann auf dem Gerät verwerfen. */
export const NETZWERKEN_IN_BREVO = 'Netzwerken läuft seit dem Umschalten in Brevo — bitte diese Person in Brevo anlegen (Kontakte › Kontakt hinzufügen) und die Erfassung danach hier verwerfen. Bis dahin bleibt sie auf dem Gerät.';

/** Die Tage aus `brevo-kennzahlen` (aufsteigend) — nur unter `brevo`, sonst undefined. */
export async function brevoQuelleLaden(): Promise<BrevoQuelle | undefined> {
  if (!(await istBrevoAktiv())) return undefined;
  const s = await ladeBrevoStand();
  const tage = Object.keys(s.tage).sort().map(am => { const t = s.tage[am]; return { am, werte: t.werte ?? {}, gruende: t.gruende ?? {}, quellen: t.quellen ?? {} }; });
  return { tage, zustand: s.zustand, ...(s.letzterErfolg ? { letzterErfolg: s.letzterErfolg } : {}) };
}

/** Der Satz, mit dem Schreibwege antworten, die unter `brevo` nicht mehr gelten (409). */
export const LAEUFT_IN_BREVO = 'Das läuft jetzt in Brevo — bitte dort anlegen. Bestehendes bleibt hier lesbar.';
