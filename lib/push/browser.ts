// ─── Push · Browser-Seite (client, 18.12.) ──────────────────────────────────────────────────────────────────────────────────────────
// Ein-/Ausschalten für DIESES Gerät: Erlaubnis des Browsers, Service Worker `/push-sw.js` (nur push + Klick, kein Cache, kein fetch),
// Abo beim Push-Dienst mit dem öffentlichen Schlüssel der Instanz, Meldung an `/api/push`. Nichts hier kennt Inhalte.

import type { AboSicht, PushGeraet } from './regeln';

export const PUSH_WORKER = '/push-sw.js';

export type PushKann = 'ja' | 'nicht-unterstuetzt' | 'erst-installieren' | 'gesperrt';

/** Kann dieser Browser Push? iPhone/iPad nur als installierte App (zum Home-Bildschirm hinzugefügt). */
export function pushKann(): PushKann {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return 'nicht-unterstuetzt';
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installiert = window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return ios && !installiert ? 'erst-installieren' : 'nicht-unterstuetzt';
  if (Notification.permission === 'denied') return 'gesperrt';
  return 'ja';
}

/** Grobe Geräte-Art aus der Fensterbreite — nie der User-Agent an den Server. */
export function geraetArt(): PushGeraet {
  if (typeof window === 'undefined') return 'rechner';
  const grob = window.matchMedia?.('(pointer: coarse)').matches;
  if (!grob) return 'rechner';
  return Math.min(window.screen.width, window.screen.height) < 600 ? 'handy' : 'tablet';
}

const schluesselBytes = (b64url: string): Uint8Array => {
  const b = atob(b64url.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64url.length % 4)) % 4));
  return Uint8Array.from(b, c => c.charCodeAt(0));
};

async function registrierung(): Promise<ServiceWorkerRegistration | undefined> {
  return navigator.serviceWorker.getRegistration('/');
}

/** Das Abo DIESES Geräts beim Push-Dienst (falls an). */
export async function eigenesAbo(): Promise<PushSubscription | null> {
  try { return (await (await registrierung())?.pushManager.getSubscription()) ?? null; } catch { return null; }
}

export interface PushStatus { eingerichtet: boolean; schluessel: string | null; abos: AboSicht[] }
export async function pushStatus(): Promise<PushStatus | null> {
  try {
    const r = await fetch('/api/push', { cache: 'no-store' });
    if (!r.ok) return null;
    const d = await r.json() as Partial<PushStatus>;
    return { eingerichtet: d.eingerichtet === true, schluessel: typeof d.schluessel === 'string' ? d.schluessel : null, abos: Array.isArray(d.abos) ? d.abos : [] };
  } catch { return null; }
}

const post = async (koerper: unknown): Promise<{ ok: boolean; fehler?: string; abos?: AboSicht[]; gesendet?: number }> => {
  try {
    const r = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(koerper) });
    const d = await r.json().catch(() => ({})) as { ok?: boolean; fehler?: string; error?: string; abos?: AboSicht[]; gesendet?: number };
    return { ok: r.ok && d.ok !== false, fehler: d.fehler ?? d.error, abos: d.abos, gesendet: d.gesendet };
  } catch { return { ok: false, fehler: 'Gerade nicht erreichbar.' }; }
};

/** Dieses Gerät einschalten. Fragt die Erlaubnis des Browsers ab — das geht nur nach einem Klick. */
export async function pushEinschalten(schluessel: string): Promise<{ ok: boolean; fehler?: string; abos?: AboSicht[] }> {
  if (pushKann() !== 'ja') return { ok: false, fehler: 'Dieses Gerät kann hier keinen Push empfangen.' };
  const erlaubnis = await Notification.requestPermission();
  if (erlaubnis !== 'granted') return { ok: false, fehler: 'Der Browser hat Mitteilungen nicht erlaubt. Du kannst das in seinen Einstellungen ändern.' };
  try {
    await navigator.serviceWorker.register(PUSH_WORKER, { scope: '/' });
    const reg = await navigator.serviceWorker.ready;
    const abo = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: schluesselBytes(schluessel) as BufferSource });
    const r = await post({ aktion: 'an', abo: abo.toJSON(), geraet: geraetArt() });
    // Nimmt der Server das Abo nicht an, bleibt auch beim Push-Dienst nichts stehen.
    if (!r.ok) await abo.unsubscribe().catch(() => false);
    return r;
  } catch {
    return { ok: false, fehler: 'Das Einschalten hat nicht geklappt. Bitte noch einmal versuchen.' };
  }
}

/** Dieses Gerät ausschalten: Abo beim Push-Dienst kündigen, beim Server austragen, Worker entfernen (er hätte nichts mehr zu tun). */
export async function pushAusschalten(): Promise<{ ok: boolean; fehler?: string; abos?: AboSicht[] }> {
  const abo = await eigenesAbo();
  const endpoint = abo?.endpoint;
  await abo?.unsubscribe().catch(() => false);
  await (await registrierung().catch(() => undefined))?.unregister().catch(() => false);
  return endpoint ? post({ aktion: 'aus', endpoint }) : { ok: true };
}

export const pushGeraetAus = (id: string) => post({ aktion: 'aus', id });
export const pushTesten = () => post({ aktion: 'test' });
