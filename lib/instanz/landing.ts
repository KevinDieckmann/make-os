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

const SEITE = /^\/willkommen(\/impressum|\/datenschutz)?$/;
const API = /^\/api\/warteliste$/;

/** Ohne Sitzung offen: GET/HEAD `/willkommen` (+ genau `/impressum`, `/datenschutz` darunter) und NUR POST `/api/warteliste` (Lesen/Löschen der Liste bleibt Sitzung + Inhaber). */
export function landingOffen(pfad: string, methode: string): boolean {
  if (SEITE.test(pfad)) return methode === 'GET' || methode === 'HEAD';
  return API.test(pfad) && methode === 'POST';
}

/** Name des Angebots auf der Seite — je Instanz über `MAKE_OS_LANDING_NAME` (Plattform-Regel: nie fest), Vorgabe „Nur für uns“. */
export function landingName(): string {
  const n = String(process.env.MAKE_OS_LANDING_NAME ?? '').trim();
  return n && n.length <= 60 ? n : 'Nur für uns';
}

export const IMPRESSUM_PFAD = '/willkommen/impressum';
export const DATENSCHUTZ_PFAD = '/willkommen/datenschutz';

/** Impressum außerhalb der Instanz — nur, wenn `MAKE_OS_IMPRESSUM_URL` (nur https) gesetzt ist; sonst gilt die eigene Seite `IMPRESSUM_PFAD`. */
export function landingImpressum(): string | null {
  const roh = (process.env.MAKE_OS_IMPRESSUM_URL ?? '').trim();
  if (!roh || roh.length > 300) return null;
  try { const u = new URL(roh); return u.protocol === 'https:' ? u.toString() : null; } catch { return null; }
}

// ── Preise (29.11., Auftrag: „19,90 für Paare, 29,90 im Monat für Familien mit bis zu 6 Accounts, darüber hinaus normale Rabatte bei
// jährlicher Buchung“ — Klickrunde: Monat + Jahr, Jahr = zwei Monate geschenkt; der Einmalpreis vom 28.11. entfällt) ──────────────────
// Angezeigt als geplante Preise („bald verfügbar“, nur Warteliste — es wird nichts verkauft). Je Instanz über die Umgebung änderbar
// (Plattform-Regel), Vorgabe die Werte vom 29.11.. Beträge in Cent, Anzeige deutsch.

export interface LandingTarif { monatCent: number; jahrCent: number; konten: number }
export interface LandingPreise { paar: LandingTarif; familie: LandingTarif }
export const PREIS_VORGABE: LandingPreise = {
  paar: { monatCent: 1990, jahrCent: 19900, konten: 2 },
  familie: { monatCent: 2990, jahrCent: 29900, konten: 6 },
};

function centAus(roh: string | undefined, vorgabe: number): number {
  const t = String(roh ?? '').trim().replace(',', '.');
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return vorgabe;
  const c = Math.round(Number(t) * 100);
  return c > 0 && c <= 9999900 ? c : vorgabe;
}

function kontenAus(roh: string | undefined, vorgabe: number): number {
  const t = String(roh ?? '').trim();
  return /^\d{1,2}$/.test(t) && Number(t) >= 2 && Number(t) <= 20 ? Number(t) : vorgabe;
}

/** Geplante Preise — je Tarif `MAKE_OS_LANDING_PREIS_<PAAR|FAMILIE>_<MONAT|JAHR>` in Euro („19,90“) und
 *  `MAKE_OS_LANDING_KONTEN_<PAAR|FAMILIE>`, sonst die Vorgabe. Ein Jahrespreis über zwölf Monatspreisen fällt auf die Vorgabe zurück. */
export function landingPreise(env: Record<string, string | undefined> = process.env): LandingPreise {
  const tarif = (k: 'PAAR' | 'FAMILIE', v: LandingTarif): LandingTarif => {
    const monatCent = centAus(env[`MAKE_OS_LANDING_PREIS_${k}_MONAT`], v.monatCent);
    let jahrCent = centAus(env[`MAKE_OS_LANDING_PREIS_${k}_JAHR`], v.jahrCent);
    if (jahrCent > monatCent * 12) jahrCent = Math.min(v.jahrCent, monatCent * 12);
    return { monatCent, jahrCent, konten: kontenAus(env[`MAKE_OS_LANDING_KONTEN_${k}`], v.konten) };
  };
  return { paar: tarif('PAAR', PREIS_VORGABE.paar), familie: tarif('FAMILIE', PREIS_VORGABE.familie) };
}

/** Ersparnis der Jahresbuchung gegenüber zwölf Monaten — in ganzen Monaten (abgerundet) und Prozent (gerundet). */
export function jahresVorteil(t: LandingTarif): { monate: number; prozent: number } {
  const voll = t.monatCent * 12;
  if (voll <= 0 || t.jahrCent >= voll) return { monate: 0, prozent: 0 };
  return { monate: Math.floor((voll - t.jahrCent) / t.monatCent + 1e-9), prozent: Math.round(((voll - t.jahrCent) / voll) * 100) };
}

/** „19,90 €“ bzw. „199 €“ (ganze Euro ohne Nachkommastellen). */
export function euroText(cent: number): string {
  const ganz = cent % 100 === 0;
  return `${(cent / 100).toLocaleString('de-DE', { minimumFractionDigits: ganz ? 0 : 2, maximumFractionDigits: 2 })} €`;
}

/** Zusatzangaben fürs Impressum, die nicht im Verantwortlichen stehen (Register, USt-IdNr.) — nur aus der Umgebung, nie fest. */
export function impressumZusatz(env: Record<string, string | undefined> = process.env): { register: string | null; ustId: string | null } {
  const kurz = (v: string | undefined, n: number) => { const t = String(v ?? '').trim(); return t && t.length <= n ? t : null; };
  return { register: kurz(env.MAKE_OS_IMPRESSUM_REGISTER, 160), ustId: kurz(env.MAKE_OS_IMPRESSUM_USTID, 40) };
}
