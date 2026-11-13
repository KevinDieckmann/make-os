// ─── Brevo führt — was MAKE OS dann zeigt (rein, client-sicher, Paket B, 13.11.) ─────────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen.“ Steht der Schalter `crmQuelle` auf `brevo`, ist die Markttraktion
// EINE Kennzahlen-Seite: die Navigation zeigt nur Überblick und Events, alte Adressen (Kontakte, Firmen, Deals, Follow-up, Qualifizierung,
// Marketing, Auswertung, Angebote, Netzwerken) landen mit Hinweis dort. NICHTS wird gelöscht: die Daten bleiben im Bestand, ein gestelltes
// Angebot bleibt über seinen Link (`?s=angebot&k=…`) lesbar. Ohne Schalter gilt keine dieser Regeln (alle Funktionen geben „wie bisher“ zurück).
// Den Schalter liest der Server (lib/brevo/quelle-server.ts); die Seiten-Weiterleitung steht in app/os/markttraktion/page.tsx und
// app/os/netzwerken/page.tsx (serverseitig, nie nur ausgeblendet). Der Browser erfährt ihn über GET /api/brevo?nur=quelle.

import { aufloesen, type Bereich, type HubOrtId } from '@/lib/crm/adresse';

/** Parameter der Kennzahlen-Seite, wenn eine alte Adresse dorthin geleitet wurde. */
export const BREVO_HINWEIS_PARAM = 'hinweis';
export const BREVO_HINWEIS_WERT = 'brevo';
/** Die Kennzahlen-Seite mit Hinweis „läuft jetzt in Brevo“. */
export const BREVO_KENNZAHLEN_HINWEIS = `/os/markttraktion?${BREVO_HINWEIS_PARAM}=${BREVO_HINWEIS_WERT}`;
/** Der Satz über der Kennzahlen-Seite nach einer Umleitung. */
export const BREVO_HINWEIS_TEXT = 'Kontakte, Firmen, Deals, Angebote, Follow-ups und Netzwerken laufen jetzt in Brevo. Hier stehen die Kennzahlen daraus — Bestehendes bleibt gespeichert.';

/** Diese Punkte des Hubs stehen unter `brevo` noch in der Navigation. */
export const BREVO_HUB_SICHTBAR: readonly HubOrtId[] = ['ueberblick', 'events'];
export const hubPunktUnterBrevo = (id: HubOrtId): boolean => BREVO_HUB_SICHTBAR.includes(id);

/**
 * Diese Bereiche leiten unter `brevo` auf die Kennzahlen-Seite. Planung, Website, Formulare, Automationen und Stammdaten (Wertelisten-Ziele,
 * Datenschutz) bleiben über ihre Adresse erreichbar — sie stehen nur nicht mehr in der Navigation.
 */
export const BREVO_UMLEITEN: readonly Bereich[] = ['kontakte', 'firmen', 'deals', 'followup', 'qualifizierung', 'marketing', 'auswertung', 'angebot'];

/**
 * Wohin eine Adresse der Markttraktion unter `brevo` führt — null = bleibt (Überblick, Events, Erreichbares, ein Angebot mit Kennung zum Lesen).
 * Rein: liest nur die Parameter.
 */
export function brevoUmleitung(q: { s?: string | null; a?: string | null; k?: string | null }): string | null {
  const z = aufloesen(q.s ?? null, q.a ?? null);
  if (z.s === 'angebot' && q.k && z.a !== 'vertraege') return null;  // ein bestehendes Angebot bleibt lesbar
  return BREVO_UMLEITEN.includes(z.s) ? BREVO_KENNZAHLEN_HINWEIS : null;
}

/** Die Handy-Leiste unten unter `brevo` — Netzwerken weicht den Aufgaben (höchstens fünf, Wächter wie `HANDY_LEISTE`). */
export const HANDY_LEISTE_BREVO = ['Heute', 'Inbox', 'Menü', 'ZOE', 'Aufgaben'] as const;

/**
 * Seiten der Schnellsuche, die unter `brevo` fehlen (Kennungen aus lib/make-one/seiten.ts). „Meine Visitenkarten“ (QR) bleibt — die eigene Karte ist
 * kein CRM, sie erfasst niemanden.
 */
export const BREVO_OHNE_SEITEN: readonly string[] = ['netzwerken'];
export const seiteUnterBrevo = (id: string): boolean => !BREVO_OHNE_SEITEN.includes(id);
