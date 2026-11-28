// ─── Öffentliche Landingpage der privaten App (28.11.) — EINE Lesestelle ─────────────────────────────────────────────────────────────
// Die Seite `/willkommen` (Warteliste für Unternehmer-Paare) gibt es NUR in einer Instanz der Art `privat` UND nur mit `MAKE_OS_LANDING=an`.
// Sonst antworten Seite und Warteliste-Route mit 404, und `/` leitet wie bisher in die App. Gelesen wird bei jedem Aufruf (Tests setzen
// die Umgebung um). Rein, ohne Abhängigkeiten außer der Instanz-Art — läuft auch in der Middleware (Edge). Nur Server (`MAKE_OS_…`).

import { artAus } from './art';

export const LANDING_PFAD = '/willkommen';
export const WARTELISTE_API = '/api/warteliste';

/** Ist die Landingpage an? Art `privat` (Server-Variable zuerst, wie `instanzArt`) UND `MAKE_OS_LANDING=an`. */
export function landingAn(env?: Record<string, string | undefined>): boolean {
  // Einzeln gelesen (nicht `process.env` als Ganzes weitergeben) — in der Middleware ist `process.env` kein gewöhnliches Objekt.
  if (!env) env = { MAKE_OS_INSTANZ: process.env.MAKE_OS_INSTANZ, NEXT_PUBLIC_MAKE_OS_INSTANZ: process.env.NEXT_PUBLIC_MAKE_OS_INSTANZ, MAKE_OS_LANDING: process.env.MAKE_OS_LANDING };
  const roh = env.MAKE_OS_INSTANZ && env.MAKE_OS_INSTANZ.trim() ? env.MAKE_OS_INSTANZ : env.NEXT_PUBLIC_MAKE_OS_INSTANZ;
  if (artAus(roh) !== 'privat') return false;
  return String(env.MAKE_OS_LANDING ?? '').trim().toLowerCase() === 'an';
}

const SEITE = /^\/willkommen$/;
const API = /^\/api\/warteliste$/;

/** Ohne Sitzung offen: GET/HEAD `/willkommen` und NUR POST `/api/warteliste` (Lesen/Löschen der Liste bleibt Sitzung + Inhaber). */
export function landingOffen(pfad: string, methode: string): boolean {
  if (SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  return API.test(pfad) && methode === 'POST';
}

/** Name des Angebots auf der Seite — je Instanz über `MAKE_OS_LANDING_NAME` (Plattform-Regel: nie fest), Vorgabe „Nur für uns“. */
export function landingName(): string {
  const n = String(process.env.MAKE_OS_LANDING_NAME ?? '').trim();
  return n && n.length <= 60 ? n : 'Nur für uns';
}

/** Impressum der Landingpage — Adresse der Instanz aus `MAKE_OS_IMPRESSUM_URL` (nur https), nie fest im Code. Ohne Angabe kein Link. */
export function landingImpressum(): string | null {
  const roh = (process.env.MAKE_OS_IMPRESSUM_URL ?? '').trim();
  if (!roh || roh.length > 300) return null;
  try { const u = new URL(roh); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
}
