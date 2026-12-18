// ─── Manni auf WhatsApp — Einrichtung der Manni-Nummer aus der Umgebung (Server, 08.10.2026) ─────────────────────────────────
// Kevin 08.10. (R5): „Zweite Business-Nummer nur für Manni.“ Roadmap Lücke 5: Manni erreicht euch über eine eigene WhatsApp-Business-
// Nummer — 7-Uhr-Briefing, Wochenstart, Rückblick, Erinnerungen, Sicherheits-Hinweise; je Person mit Einwilligung, Vorlage „Briefing
// bereit“ außerhalb des 24-h-Fensters. Telegram wirkt online nicht (Abholer nur am Mac) und ist ein Drittland-Dienst ohne AVV.
//
// Die Manni-Nummer gehört der INSTANZ und ist eine EIGENE Konfiguration neben der Business-Nummer (lib/whatsapp/konfig.ts) — andere
// Variablen, eigener Webhook (`/api/manni/whatsapp/webhook`), eigene Bestände. Die Bausteine der Business-Nummer werden wiederverwendet
// (Graph-Zugriff lib/whatsapp/graph.ts, Signaturprüfung lib/whatsapp/signatur.ts, Fehlertexte lib/whatsapp/fehler.ts).
// Gesetzt NUR über `deploy/zoe-whatsapp-verbinden.sh` (fragt verdeckt, schreibt /srv/make-os/app/.env). Ohne Konfiguration ist alles
// aus: der Webhook antwortet 404, niemand kann verbinden, Hinweise laufen wie bisher (Telegram bzw. gar nicht).
//
//   WHATSAPP_ZOE_TELEFONNUMMER_ID    Telefonnummer-ID der Manni-Nummer (Ziffern) — NIE dieselbe wie WHATSAPP_TELEFONNUMMER_ID
//   WHATSAPP_ZOE_WABA_ID             WhatsApp-Business-Konto der Manni-Nummer (für die Vorlage „Briefing bereit“)
//   WHATSAPP_ZOE_ZUGRIFFSSCHLUESSEL  dauerhafter Zugriffsschlüssel eines System-Users
//   WHATSAPP_ZOE_APP_GEHEIMNIS       App-Geheimnis — prüft X-Hub-Signature-256 jedes Webhooks der Manni-Nummer
//   WHATSAPP_ZOE_VERIFY_TOKEN        Zufallswert für die Verifizierung des Webhooks (GET)
//   WHATSAPP_ZOE_VORLAGE             optional: Name der genehmigten Vorlage (Vorgabe `briefing_bereit`)
//   WHATSAPP_ZOE_VORLAGE_SPRACHE     optional: Sprache der Vorlage (Vorgabe `de`)
//
// Annahme (Meta nennt es so nicht ausdrücklich für zwei Nummern): Meta schickt die Webhooks an die Rückruf-Adresse der APP. Deshalb
// gehört die Manni-Nummer in eine EIGENE Meta-App (eigenes App-Geheimnis, eigene Rückruf-Adresse). Liegt sie doch in der App der
// Business-Nummer, kommen ihre Meldungen bei /api/whatsapp/webhook an und werden dort als fremde Telefonnummer-ID übersprungen —
// Manni erführe nichts (UPDATES.md › 08.10. „Manni auf WhatsApp“).

import { WA_ENV, ZUGRIFF_FORM, GEHEIMNIS_FORM, VERIFY_FORM } from '@/lib/whatsapp/konfig';
import { aussenAdresse } from '@/lib/innen';

export const MANNI_WA_ENV = {
  telefonnummerId: 'WHATSAPP_ZOE_TELEFONNUMMER_ID',
  wabaId: 'WHATSAPP_ZOE_WABA_ID',
  zugriff: 'WHATSAPP_ZOE_ZUGRIFFSSCHLUESSEL',
  appGeheimnis: 'WHATSAPP_ZOE_APP_GEHEIMNIS',
  verifyToken: 'WHATSAPP_ZOE_VERIFY_TOKEN',
  vorlage: 'WHATSAPP_ZOE_VORLAGE',
  vorlageSprache: 'WHATSAPP_ZOE_VORLAGE_SPRACHE',
} as const;

// Bei Meta eingetragen ist die Adresse von vor der Umbenennung (14.12.) — sie bleibt die angezeigte und gilt weiter; `/api/manni/whatsapp/webhook`
// führt zur selben Route (next.config.mjs › rewrites, middleware.ts › ZOE_WHATSAPP_WEBHOOK). Nie ändern, ohne die Adresse bei Meta mit umzustellen.
export const MANNI_WEBHOOK_PFAD = '/api/zoe/whatsapp/webhook';
/** Vorgabe der Vorlage außerhalb des 24-h-Fensters (bei Meta als UTILITY einreichen, Text in UPDATES.md). */
export const VORLAGE_VORGABE = { name: 'briefing_bereit', sprache: 'de' } as const;

export interface ManniWaKonfig {
  telefonnummerId: string;
  wabaId: string;
  zugriff: string;
  appGeheimnis: string;
  verifyToken: string;
  vorlage: { name: string; sprache: string };
}

const ZIFFERN = /^[0-9]{5,25}$/;
const VORLAGE_NAME = /^[a-z0-9_]{1,512}$/;
const VORLAGE_SPRACHE = /^[a-z]{2,3}(_[A-Za-z]{2,4})?$/;
const wert = (env: NodeJS.ProcessEnv, k: string) => (env[k] ?? '').trim();

/** Welche Pflicht-Variablen fehlen bzw. haben keine gültige Form (nur NAMEN — nie Werte). Rein über `env`. */
export function manniWhatsappFehlend(env: NodeJS.ProcessEnv = process.env): string[] {
  const f: string[] = [];
  if (!ZIFFERN.test(wert(env, MANNI_WA_ENV.telefonnummerId))) f.push(MANNI_WA_ENV.telefonnummerId);
  if (!ZIFFERN.test(wert(env, MANNI_WA_ENV.wabaId))) f.push(MANNI_WA_ENV.wabaId);
  if (!ZUGRIFF_FORM.test(wert(env, MANNI_WA_ENV.zugriff))) f.push(MANNI_WA_ENV.zugriff);
  if (!GEHEIMNIS_FORM.test(wert(env, MANNI_WA_ENV.appGeheimnis))) f.push(MANNI_WA_ENV.appGeheimnis);
  if (!VERIFY_FORM.test(wert(env, MANNI_WA_ENV.verifyToken))) f.push(MANNI_WA_ENV.verifyToken);
  const v = wert(env, MANNI_WA_ENV.vorlage), s = wert(env, MANNI_WA_ENV.vorlageSprache);
  if (v && !VORLAGE_NAME.test(v)) f.push(MANNI_WA_ENV.vorlage);
  if (s && !VORLAGE_SPRACHE.test(s)) f.push(MANNI_WA_ENV.vorlageSprache);
  return f;
}

/**
 * Dieselbe Nummer wie die Business-Nummer? Dann ist die Manni-Nummer AUS (Hinweise an uns selbst dürfen nie im Business-Postfach der
 * Inbox landen, und Meta kennt je Nummer nur einen Webhook). Rein über `env`.
 */
export function manniWhatsappKonflikt(env: NodeJS.ProcessEnv = process.env): boolean {
  const zoe = wert(env, MANNI_WA_ENV.telefonnummerId);
  return ZIFFERN.test(zoe) && zoe === wert(env, WA_ENV.telefonnummerId);
}

/** Die Einrichtung — null, solange etwas fehlt oder die Nummer der Business-Nummer gleicht. */
export function manniWhatsappKonfig(env: NodeJS.ProcessEnv = process.env): ManniWaKonfig | null {
  if (manniWhatsappFehlend(env).length || manniWhatsappKonflikt(env)) return null;
  return {
    telefonnummerId: wert(env, MANNI_WA_ENV.telefonnummerId), wabaId: wert(env, MANNI_WA_ENV.wabaId), zugriff: wert(env, MANNI_WA_ENV.zugriff),
    appGeheimnis: wert(env, MANNI_WA_ENV.appGeheimnis), verifyToken: wert(env, MANNI_WA_ENV.verifyToken),
    vorlage: { name: wert(env, MANNI_WA_ENV.vorlage) || VORLAGE_VORGABE.name, sprache: wert(env, MANNI_WA_ENV.vorlageSprache) || VORLAGE_VORGABE.sprache },
  };
}

export const manniWhatsappEingerichtet = (env: NodeJS.ProcessEnv = process.env): boolean => manniWhatsappKonfig(env) !== null;

/**
 * Prüfung beim Start (instrumentation.ts): gleicht die Manni-Nummer der Business-Nummer, steht es einmal im Log (nur Namen, nie Werte) —
 * und der Head of IT zeigt es rot (lib/hoi/lage.ts `zoeWhatsappBefunde`). Liefert true bei Konflikt.
 */
export function manniWhatsappStartPruefung(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!manniWhatsappKonflikt(env)) return false;
  console.error(`[zoe-whatsapp] ${MANNI_WA_ENV.telefonnummerId} gleicht ${WA_ENV.telefonnummerId} — die Manni-Nummer bleibt AUS. Bitte eine eigene Nummer eintragen (deploy/zoe-whatsapp-verbinden.sh).`);
  return true;
}

/** Die öffentliche HTTPS-Adresse des Webhooks der Manni-Nummer (für die Anleitung) — null ohne öffentliche Adresse (lokal). */
export function manniWebhookAdresse(): string | null {
  const a = aussenAdresse();
  if (!a) return null;
  try {
    const u = new URL(a);
    if (u.protocol !== 'https:' || u.hostname === 'localhost' || u.hostname.endsWith('.localhost') || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return null;
    return `${u.origin}${MANNI_WEBHOOK_PFAD}`;
  } catch { return null; }
}
