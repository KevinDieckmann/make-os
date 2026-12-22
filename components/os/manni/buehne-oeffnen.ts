'use client';

// ─── Vision Control › etwas auf die Bühne holen (18.12., Paket F3b) ──────────────────────────────────────────────────────────────────
// EIN Weg für „öffne das auf der Bühne“ (Schritt-Leiste, Gespräch): am Rechner der normale Seitenwechsel (Verlauf und Zurück bleiben), am Handy im
// Vollbild-Gespräch (`?chat=1`, ≤ 720 px) ein Blatt von unten mit der Bühnen-Fassung der Seite (`?fenster=1`) — das Gespräch bleibt stehen.
// Nur eigene Adressen (`/os…`); alle Rechte prüft weiter die Seite bzw. der Server.
// Außerdem: auf eine Karte der Freigaben zeigen (`wartet_ja` in der Schritt-Leiste) — hervorheben, wo sie steht, sonst die Seite Freigaben öffnen.

import { fensterSetzen } from './fenster';

export const BLATT_EREIGNIS = 'make-buehne-blatt';
/** `dazu` (19.12., Handy): als weiterer Reiter neben das schon offene Blatt legen (mehrere Ansichten aus EINER Antwort) statt es zu ersetzen. */
export interface BlattWunsch { href: string; titel: string; dazu?: boolean }
/** Am Handy: das Blatt mit den Karten zum Ja öffnen (das Gespräch nimmt es an) — optional gleich bei einer bestimmten Karte. */
export const FREIGABEN_BLATT_EREIGNIS = 'make-freigaben-blatt';
export interface FreigabenBlattWunsch { id?: string }

// Härtung 22.12.: keine Punkt-Segmente („..“, auch kodiert %2e) — sonst führte „/os/../api/…“ aus /os heraus.
const eigen = (href: string) => /^\/os(?:[/?#]|$)/.test(href) && !href.includes('//') && !/(?:^|\/)(?:\.|%2e){1,2}(?:[/?#]|$)/i.test(href.split(/[?#]/)[0]);

/** Läuft gerade das Vollbild-Gespräch am Handy? */
export function handyGespraech(): boolean {
  if (typeof document === 'undefined') return false;
  if (document.documentElement.dataset.missionChat !== 'an') return false;
  try { return window.matchMedia('(max-width: 720px)').matches; } catch { return false; }
}

export function buehneOeffnen(router: { push: (href: string) => void }, href: string, titel = '', opt: { dazu?: boolean } = {}): boolean {
  if (!eigen(href)) return false;
  if (handyGespraech()) {
    window.dispatchEvent(new CustomEvent<BlattWunsch>(BLATT_EREIGNIS, { detail: { href, titel, ...(opt.dazu ? { dazu: true } : {}) } }));
    return true;
  }
  fensterSetzen([]);
  router.push(href);
  return true;
}

/**
 * Nur am Handy im Vollbild-Gespräch: eine eigene Adresse als Blatt über dem Gespräch öffnen (Links an Karten: Bezug, „Rückgängig“). Gibt `true`
 * zurück, wenn das Blatt übernimmt — der Aufrufer hält dann den normalen Seitenwechsel an. Sonst `false`: alles bleibt, wie es ist.
 */
export function imBlattOeffnen(href: string, titel = ''): boolean {
  if (!eigen(href) || !handyGespraech()) return false;
  window.dispatchEvent(new CustomEvent<BlattWunsch>(BLATT_EREIGNIS, { detail: { href, titel } }));
  return true;
}

/** Am Handy im Vollbild-Gespräch das Freigaben-Blatt öffnen. `false`, wenn es dort nicht läuft (der Aufrufer nimmt dann seinen Weg). */
export function freigabenBlattOeffnen(id?: string): boolean {
  if (!handyGespraech()) return false;
  window.dispatchEvent(new CustomEvent<FreigabenBlattWunsch>(FREIGABEN_BLATT_EREIGNIS, { detail: id ? { id } : {} }));
  return true;
}

/** Auf die Freigabe-Karte zeigen: steht sie im Bild (rechte Spalte, Dock), dorthin rollen und kurz hervorheben — sonst `sonst()`. */
export function freigabeZeigen(vorschlagId: string, sonst: () => void) {
  if (typeof document === 'undefined') return;
  const k = Array.from(document.querySelectorAll<HTMLElement>(`[data-karte="${CSS.escape(vorschlagId)}"]`)).find(el => el.getClientRects().length > 0);
  // Am Handy steht die Karte selten im Bild: dann öffnet sich das Freigaben-Blatt bei genau dieser Karte — das Gespräch bleibt stehen.
  if (!k) { if (!freigabenBlattOeffnen(vorschlagId)) sonst(); return; }
  k.scrollIntoView({ block: 'center', behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  k.classList.remove('vision-hervor'); void k.offsetWidth; k.classList.add('vision-hervor');
  k.focus({ preventScroll: true });
  window.setTimeout(() => k.classList.remove('vision-hervor'), 2400);
}
