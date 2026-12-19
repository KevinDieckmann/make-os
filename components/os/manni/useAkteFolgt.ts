'use client';

// ─── Vision Control › „Akte folgt“ — der Schalter je Gerät (19.12., Tempo) ────────────────────────────────────────────────────────────
// Ein Merker im Browser (wie Vision Control selbst und das Einklappen der Seiten): kein Bestand, keine Einstellung der Person. Die Regel,
// wann sich etwas öffnet, steht rein in lib/manni/akte-folgt.ts — hier nur der Merker und der Blick, ob gerade in einer Seite getippt wird.

import { useCallback, useEffect, useState } from 'react';
import { AKTE_FOLGT_MERKER, akteFolgtAus, tipptIn } from '@/lib/manni/akte-folgt';

const EREIGNIS = 'make-vision-akte-folgt';

function lesen(): boolean {
  try { return akteFolgtAus(localStorage.getItem(AKTE_FOLGT_MERKER)); } catch { return true; }
}

export function useAkteFolgt(): { an: boolean; setzen: (an: boolean) => void } {
  // Vorgabe an — der Merker wird erst nach dem Aufbau gelesen (kein Unterschied zwischen Server und Browser).
  const [an, setAn] = useState(true);
  useEffect(() => {
    const neu = () => setAn(lesen());
    neu();
    const speicher = (e: StorageEvent) => { if (e.key === AKTE_FOLGT_MERKER) neu(); };
    window.addEventListener(EREIGNIS, neu);
    window.addEventListener('storage', speicher);
    return () => { window.removeEventListener(EREIGNIS, neu); window.removeEventListener('storage', speicher); };
  }, []);
  const setzen = useCallback((wert: boolean) => {
    try { if (wert) localStorage.removeItem(AKTE_FOLGT_MERKER); else localStorage.setItem(AKTE_FOLGT_MERKER, 'aus'); } catch { /* privater Modus: nur für diese Seite */ }
    setAn(wert);
    window.dispatchEvent(new Event(EREIGNIS));
  }, []);
  return { an, setzen };
}

/** Tippt die Person gerade in einer Seite der Mitte (nicht im Gespräch mit Manni, nicht in der Schritt-Leiste)? */
export function tipptInSeite(): boolean {
  if (typeof document === 'undefined') return false;
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  return tipptIn({ tag: el.tagName, editierbar: el.isContentEditable, inSeite: !!el.closest('main') && !el.closest('.vision-schritte') });
}
