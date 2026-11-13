// ─── Team-Freigaben — Server-Lader (13.11.) — die Regeln stehen rein in ./freigabe.ts ─────────────────────────────────────────────────
// `freigabeFuer(person)`: für ein OPERATIVES Konto seine Freigabe (Gesellschaften, Module), sonst null — Inhaber, Partner, volle Mitglieder und
// Systemläufe bekommen null und verhalten sich bit-gleich wie vorher. Konten unlesbar → die leere Freigabe (fail-closed), nie null.

import { ladeKonten } from './konten';
import { kontoSichtAus } from './konto-sicht';
import { freigabeVon, modulFrei, websitesFrei, KEINE_FREIGABE, NICHT_FREIGEGEBEN, type Freigabe } from './freigabe';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';

export interface OperativeFreigabe extends Freigabe { person: string }

const PERSON = /^[a-z0-9-]{1,40}$/;

/** Freigabe eines operativen Kontos — null = nicht operativ (oder Systemlauf ohne Person). */
export async function freigabeFuer(person: string | null | undefined): Promise<OperativeFreigabe | null> {
  if (!person || !PERSON.test(person)) return null;
  try {
    const st = await ladeKonten();
    if (!kontoSichtAus(st, person).operativ) return null;
    const f = freigabeVon(st.konten.find(k => k.speicher === person));
    return { person, ...f, mandanten: modulFrei(f, 'aufgaben') && f.gesellschaften.length ? await mandantenFrei(f.gesellschaften) : [] };
  } catch {
    // Konten unlesbar: wir wissen nicht, ob operativ — die Routen dahinter haben eigene Tore (Haushalt), die dann ebenfalls scheitern.
    return { person, ...KEINE_FREIGABE };
  }
}

/**
 * Mandanten-Spaces `m-<firma>`, die ein operatives Konto über eine Projekt-Freigabe erreichen darf (14.11., Prüfung): Firmen mit mindestens
 * einem Mandat einer freigegebenen Gesellschaft — dieselbe Regel wie im Fulfillment (`mandatFuerTor`: Gesellschaft des Mandats ∈ Freigabe).
 * CRM unlesbar → keiner (fail-closed). Gemerkt je Gesellschafts-Satz (jede Schreibung setzt den Zwischenspeicher zurück).
 */
async function mandantenFrei(gesellschaften: readonly string[]): Promise<string[]> {
  try {
    const { merken } = await import('@/lib/store/memo');
    return await merken(`freigabe-mandanten:${gesellschaften.join(',')}`, 60_000, async () => {
      const { ladeCrm } = await import('@/lib/crm/speicher');
      const { mandantSpaceId } = await import('@/lib/aufgaben/struktur');
      const frei = new Set<string>();
      for (const m of (await ladeCrm()).mandate ?? []) {
        if (m.firmaId && typeof m.gesellschaft === 'string' && gesellschaften.includes(m.gesellschaft)) frei.add(mandantSpaceId(m.firmaId));
      }
      return [...frei].sort();
    });
  } catch {
    return [];
  }
}

/** Freigabe der Person dieser Anfrage (Sitzung bzw. Dienstweg mit Person). */
export const freigabeAus = (req: Request): Promise<OperativeFreigabe | null> => freigabeFuer(personStreng(req));

/** 403 „nicht freigegeben“ (ein Satz, überall gleich). */
export const nichtFreigegeben = (): Response => Response.json({ ok: false, error: NICHT_FREIGEGEBEN, fehler: NICHT_FREIGEGEBEN, nichtFreigegeben: true }, { status: 403 });

/**
 * Tor der Website-/Check-Routen für Team-Konten: null = kein operatives Konto (alles wie bisher) · 'frei' = operativ mit Modul Websites ·
 * Response = operativ ohne Freigabe (403). Die Middleware sperrt schon davor — das hier ist die zweite Schicht in der Route.
 */
export async function websiteTeam(req: Request): Promise<null | OperativeFreigabe | Response> {
  const f = await freigabeAus(req);
  if (!f) return null;
  return websitesFrei(f) ? f : nichtFreigegeben();
}
