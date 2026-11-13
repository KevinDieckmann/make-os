// ─── Brevo — Webhook „Deal geändert“ annehmen (Server, 13.11.2026, Paket C) ──────────────────────────────────────────────────────────
// Der Webhook ist nur ein ANSTOSS: aus dem Körper zählt höchstens die Deal-Kennung — alles Weitere liest gewonnen-server.ts frisch aus Brevo
// (Pull-Back, `gewonnenPruefen`). Ohne Kennung im Körper stößt er einen Abgleich an (höchstens einmal je Minute).
//
// Zugang: Kopf `Authorization: Bearer <BREVO_WEBHOOK_TOKEN>` (≥ 24 Zeichen, zeitkonstant verglichen). Annahme: Brevo schickt bei Webhooks mit
// hinterlegter Anmeldung genau diesen Kopf (die Doku zu Webhooks nennt „Bearer token“ als Art der Anmeldung —
// https://developers.brevo.com/docs/how-to-use-webhooks, abgerufen 13.11.2026; die Form des CRM-Deal-Pings ist dort NICHT beschrieben).
// Annahme zur Form des Körpers: die Kennung steht in `id`, `deal_id`, `dealId`, `data.id` oder `deal.id` — wir nehmen die erste gültige.
// Nichts aus dem Körper wird gespeichert oder geloggt.

import { timingSafeEqual, createHash } from 'node:crypto';
import { istBrevoId } from './gewonnen';

export const WEBHOOK_KOERPER_MAX = 64 * 1024;

/** Ist der Kopf `Authorization` gültig? Zeitkonstant (über die SHA-256-Summen, damit die Länge nichts verrät). */
export function tokenGueltig(kopf: string | null, token: string | null): boolean {
  if (!token || token.length < 24 || !kopf) return false;
  const m = /^Bearer\s+(\S{1,400})$/i.exec(kopf.trim());
  if (!m) return false;
  const a = createHash('sha256').update(m[1]).digest(), b = createHash('sha256').update(token).digest();
  return timingSafeEqual(a, b);
}

/** Die Deal-Kennung aus dem Körper (Annahme zur Form, siehe Kopf) — sonst null. Nie mehr als die Kennung. */
export function dealIdAus(roh: Buffer): string | null {
  let j: unknown;
  try { j = JSON.parse(roh.toString('utf8')); } catch { return null; }
  if (!j || typeof j !== 'object' || Array.isArray(j)) return null;
  const o = j as Record<string, unknown>;
  const sub = (x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? (x as Record<string, unknown>).id : undefined);
  for (const v of [o.deal_id, o.dealId, sub(o.deal), sub(o.data), o.id]) {
    const s = typeof v === 'number' && Number.isInteger(v) ? String(v) : v;
    if (istBrevoId(s)) return s;
  }
  return null;
}

// ── Zähler und Bremse im Prozess (nur Zahlen, für den Head of IT) ─────────────────────────────────────────────────────────────────

interface WebhookZaehler { abgelehnt: number; angenommen: number; letzterAbgelehnt?: number }
interface WebhookZustand { zaehler: WebhookZaehler; zuletzt: Map<string, number>; abgleichAm: number }
const G = globalThis as unknown as { __brevoWebhook?: WebhookZustand };
const zustand = (): WebhookZustand => (G.__brevoWebhook ??= { zaehler: { abgelehnt: 0, angenommen: 0 }, zuletzt: new Map(), abgleichAm: 0 });

export const webhookZaehler = (): WebhookZaehler => ({ ...zustand().zaehler });
export function abgelehntZaehlen(jetzt = Date.now()): void { const z = zustand().zaehler; z.abgelehnt++; z.letzterAbgelehnt = jetzt; }
export function angenommenZaehlen(): void { zustand().zaehler.angenommen++; }
/** Nur für Tests. */
export function _webhookZuruecksetzen(): void { delete G.__brevoWebhook; }

/** Derselbe Deal höchstens einmal je 30 s nachlesen (Brevo schickt bei einer Änderung oft mehrere Pings). */
export function dealAnstossen(dealId: string, jetzt = Date.now()): boolean {
  const z = zustand();
  const vor = z.zuletzt.get(dealId);
  if (vor && jetzt - vor < 30_000) return false;
  if (z.zuletzt.size > 1000) z.zuletzt.clear();
  z.zuletzt.set(dealId, jetzt);
  return true;
}

/** Ohne Kennung: höchstens einmal je Minute einen Abgleich anstoßen. */
export function abgleichAnstossen(jetzt = Date.now()): boolean {
  const z = zustand();
  if (jetzt - z.abgleichAm < 60_000) return false;
  z.abgleichAm = jetzt;
  return true;
}

/** Die Arbeit nach der Antwort: Pull-Back bzw. Abgleich. Wirft nie (eine Zeile ins Log ohne Werte). */
export async function webhookArbeit(dealId: string | null): Promise<void> {
  try {
    const s = await import('./gewonnen-server');
    if (dealId) await s.gewonnenPruefen(dealId);
    else await s.gewonnenAbgleich({ erzwingen: true });
  } catch (e) {
    console.warn(`[brevo] Webhook: ${e instanceof Error ? e.name : 'Fehler'}`);
  }
}
