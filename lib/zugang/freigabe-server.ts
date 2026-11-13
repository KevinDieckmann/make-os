// ─── Team-Freigaben — Server-Lader (13.11.) — die Regeln stehen rein in ./freigabe.ts ─────────────────────────────────────────────────
// `freigabeFuer(person)`: für ein OPERATIVES Konto seine Freigabe (Gesellschaften, Module), sonst null — Inhaber, Partner, volle Mitglieder und
// Systemläufe bekommen null und verhalten sich bit-gleich wie vorher. Konten unlesbar → die leere Freigabe (fail-closed), nie null.

import { ladeKonten } from './konten';
import { kontoSichtAus } from './konto-sicht';
import { freigabeVon, websitesFrei, KEINE_FREIGABE, NICHT_FREIGEGEBEN, type Freigabe } from './freigabe';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';

export interface OperativeFreigabe extends Freigabe { person: string }

const PERSON = /^[a-z0-9-]{1,40}$/;

/** Freigabe eines operativen Kontos — null = nicht operativ (oder Systemlauf ohne Person). */
export async function freigabeFuer(person: string | null | undefined): Promise<OperativeFreigabe | null> {
  if (!person || !PERSON.test(person)) return null;
  try {
    const st = await ladeKonten();
    if (!kontoSichtAus(st, person).operativ) return null;
    return { person, ...freigabeVon(st.konten.find(k => k.speicher === person)) };
  } catch {
    // Konten unlesbar: wir wissen nicht, ob operativ — die Routen dahinter haben eigene Tore (Haushalt), die dann ebenfalls scheitern.
    return { person, ...KEINE_FREIGABE };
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
