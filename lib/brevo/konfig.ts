// ─── Brevo — Konfiguration (rein, 13.11.2026, Paket A) ───────────────────────────────────────────────────────────────────
// Kevin 13.11. (BREVO_PLAN.md): Brevo ist das CRM — MAKE OS holt NUR Kennzahlen (Summen je Tag, keine Personen).
// Zugang: Kopf `api-key`, Basis https://api.brevo.com/v3 (belegt in den Referenz-Seiten, z. B.
// https://developers.brevo.com/reference/get-all-deals — abgerufen 13.11.2026).
//
// Umgebung (Server-.env, nie im Repo, nie im Browser; gesetzt über deploy/brevo-verbinden.sh):
//   BREVO_API_KEY          API-Schlüssel des Brevo-Kontos (nur lesend genutzt)
//   BREVO_WEBHOOK_TOKEN    Zufallswert für den Webhook „Deal gewonnen“ (Paket C, `/api/brevo/webhook`; ≥ 24 Zeichen, sonst aus)
//   BREVO_SCHREIBEN=1      erlaubt Schreiben nach Brevo: die Notiz „Projekt in MAKE OS gestartet“ (Paket C) und den Ausgang der Automatik (Paket E, lib/brevo/ausgang-server.ts — zusätzlich Schalter je Automatik); Vorgabe aus
// Fehlt der Schlüssel, ist Brevo aus: nichts wird abgefragt, kein Takt, kein Befund — eine leere Instanz startet sauber.

/** Basis der API (belegt, siehe Kopf). */
export const BREVO_API = 'https://api.brevo.com/v3';
/** Hierhin darf der Schlüssel gehen — sonst nirgends. */
export const BREVO_HOSTS: readonly string[] = ['api.brevo.com'];
export const brevoHost = (u: string): boolean => {
  try { const x = new URL(u); return x.protocol === 'https:' && !x.username && !x.password && BREVO_HOSTS.includes(x.hostname); } catch { return false; }
};

/** Die Umgebung (process.env oder ein Ausschnitt in Tests). */
export type Umgebung = Readonly<Record<string, string | undefined>>;

export interface BrevoKonfig { apiKey: string; webhookToken: string | null }

/** Ein Schlüssel ohne Leer- und Steuerzeichen (sonst wäre der Kopf kaputt) — nie den Wert melden. */
const sauber = (v: string | undefined): string | null => {
  const t = (v ?? '').trim();
  return t && t.length <= 400 && /^[\x21-\x7e]+$/.test(t) ? t : null;
};

/** Was fehlt, damit Brevo läuft — nur NAMEN der Variablen (nie Werte). */
export function brevoFehlt(env: Umgebung = process.env): string[] {
  return sauber(env.BREVO_API_KEY) ? [] : ['BREVO_API_KEY'];
}

/** Die Konfiguration aus der Umgebung — null, solange der Schlüssel fehlt. */
export function brevoKonfig(env: Umgebung = process.env): BrevoKonfig | null {
  const apiKey = sauber(env.BREVO_API_KEY);
  if (!apiKey) return null;
  const t = sauber(env.BREVO_WEBHOOK_TOKEN);
  return { apiKey, webhookToken: t && t.length >= 24 ? t : null };
}

export const brevoKonfiguriert = (env: Umgebung = process.env): boolean => brevoKonfig(env) !== null;
