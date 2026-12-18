// ─── Brevo führt — was MAKE OS dann zeigt (rein, client-sicher, Paket B, 13.11.) ─────────────────────────────────────────────────
// Kevin 13.11.: „Alles passiert in Brevo — MAKE OS holt nur die Kennzahlen.“ Steht der Schalter `crmQuelle` auf `brevo`, ist die Markttraktion
// EINE Kennzahlen-Seite: die Navigation zeigt nur Überblick, „Inhalte & Social“ und Events, alte Adressen (Kontakte, Firmen, Deals, Follow-up,
// Qualifizierung, die CRM-nahen Marketing-Ansichten, Auswertung, Netzwerken) landen mit Hinweis dort. NICHTS wird gelöscht: die Daten bleiben im Bestand.
// Angebote und Verträge (14.11., Kevin: „Angebot und Vertragserstellung müssen über MAKE OS laufen und dann zu Brevo“) bleiben IMMER in MAKE OS —
// angelegt, gestellt und versendet (über Brevo, lib/brevo/beleg-senden.ts); der Punkt „Angebot“ bleibt in der Navigation. Ohne Schalter gilt keine dieser Regeln (alle Funktionen geben „wie bisher“ zurück).
// Den Schalter liest der Server (lib/brevo/quelle-server.ts); die Seiten-Weiterleitung steht in app/os/markttraktion/page.tsx und
// app/os/netzwerken/page.tsx (serverseitig, nie nur ausgeblendet). Der Browser erfährt ihn über GET /api/brevo?nur=quelle.

import { aufloesen, type Bereich, type HubOrtId } from '@/lib/crm/adresse';

/** Parameter der Kennzahlen-Seite, wenn eine alte Adresse dorthin geleitet wurde. */
export const BREVO_HINWEIS_PARAM = 'hinweis';
export const BREVO_HINWEIS_WERT = 'brevo';
/** Die Kennzahlen-Seite mit Hinweis „läuft jetzt in Brevo“. */
export const BREVO_KENNZAHLEN_HINWEIS = `/os/markttraktion?${BREVO_HINWEIS_PARAM}=${BREVO_HINWEIS_WERT}`;
/** Der Satz über der Kennzahlen-Seite nach einer Umleitung. */
export const BREVO_HINWEIS_TEXT = 'Kontakte, Firmen, Deals, Follow-ups, Segmente, Kampagnen und Netzwerken laufen jetzt in Brevo. Hier stehen die Kennzahlen daraus — Bestehendes bleibt gespeichert. Angebote und Verträge entstehen weiter hier und gehen über Brevo raus; Social, Redaktion, Newsletter-Texte, Mail-Vorlagen und Positionierung bleiben unter „Inhalte & Social“.';

/**
 * Diese Punkte des Hubs stehen unter `brevo` noch in der Navigation. Marketing bleibt (Kevin 13.11.: „Alles mit Inhalten bleibt in MAKE OS“) —
 * aber nur mit den Inhalts-Ansichten (`BREVO_MARKETING_ANSICHTEN`) und unter dem Namen `BREVO_MARKETING_NAME`; die Kennung bleibt `marketing`.
 */
export const BREVO_HUB_SICHTBAR: readonly HubOrtId[] = ['ueberblick', 'angebot', 'marketing', 'events'];
export const hubPunktUnterBrevo = (id: HubOrtId): boolean => BREVO_HUB_SICHTBAR.includes(id);

/**
 * Marketing unter `brevo` (13.11.): Social, Redaktion, Newsletter-Texte, Mail-Vorlagen (13.11. spät) und Positionierung bleiben in MAKE OS — Brevo versendet nur. Die CRM-nahen
 * Ansichten (Übersicht, Anfragen, Homepage-Funde, Segmente, Kampagnen) laufen in Brevo und leiten auf die Kennzahlen-Seite. Start = Social.
 */
export const BREVO_MARKETING_ANSICHTEN = ['social', 'redaktion', 'newsletter', 'vorlagen', 'positionierung'] as const;
export type BrevoMarketingAnsicht = typeof BREVO_MARKETING_ANSICHTEN[number];
export const BREVO_MARKETING_START: BrevoMarketingAnsicht = 'social';
export const BREVO_MARKETING_NAME = 'Inhalte & Social';
export const BREVO_MARKETING_TITEL = 'Social, Redaktionsplan, Newsletter-Texte, Positionierung — versendet wird über Brevo';
/** Die Adresse des Marketing-Punkts unter `brevo` (Start = Social). */
export const BREVO_MARKETING_ZIEL = `/os/markttraktion?s=marketing&a=${BREVO_MARKETING_START}`;
export const marketingAnsichtUnterBrevo = (a: string | null | undefined): a is BrevoMarketingAnsicht => !!a && (BREVO_MARKETING_ANSICHTEN as readonly string[]).includes(a);

/**
 * Diese Bereiche leiten unter `brevo` auf die Kennzahlen-Seite. Planung, Website, Formulare, Automationen und Stammdaten (Wertelisten-Ziele,
 * Datenschutz) bleiben über ihre Adresse erreichbar — sie stehen nur nicht mehr in der Navigation.
 */
export const BREVO_UMLEITEN: readonly Bereich[] = ['kontakte', 'firmen', 'deals', 'followup', 'qualifizierung', 'auswertung'];

/**
 * Wohin eine Adresse der Markttraktion unter `brevo` führt — null = bleibt (Überblick, Angebot & Verträge, Events, Erreichbares).
 * Rein: liest nur die Parameter.
 */
export function brevoUmleitung(q: { s?: string | null; a?: string | null; k?: string | null }): string | null {
  const z = aufloesen(q.s ?? null, q.a ?? null);
  // Marketing: Inhalts-Ansichten bleiben; ohne Ansicht → Start Social; eine CRM-nahe Ansicht (auch ausdrücklich `a=uebersicht`) → Kennzahlen.
  if (z.s === 'marketing') {
    if (marketingAnsichtUnterBrevo(z.a)) return null;
    return !z.a && !q.a ? BREVO_MARKETING_ZIEL : BREVO_KENNZAHLEN_HINWEIS;
  }
  return BREVO_UMLEITEN.includes(z.s) ? BREVO_KENNZAHLEN_HINWEIS : null;
}

/** Die Handy-Leiste unten unter `brevo` — Netzwerken weicht den Aufgaben (höchstens fünf, Wächter wie `HANDY_LEISTE`). */
export const HANDY_LEISTE_BREVO = ['Heute', 'Inbox', 'Menü', 'Manni', 'Aufgaben'] as const;

/**
 * Seiten der Schnellsuche, die unter `brevo` fehlen (Kennungen aus lib/make-one/seiten.ts). „Meine Visitenkarten“ (QR) bleibt — die eigene Karte ist
 * kein CRM, sie erfasst niemanden.
 */
export const BREVO_OHNE_SEITEN: readonly string[] = ['netzwerken'];
export const seiteUnterBrevo = (id: string): boolean => !BREVO_OHNE_SEITEN.includes(id);
