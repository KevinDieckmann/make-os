// ─── Vision Control › Stadt-Blick: Öffnen und Verzeichnis (19.12.) ─────────────────────────────────────────────────────────────────────
// EIN Ereignis öffnet den Stadt-Blick (die Hülle zeichnet ihn), EIN Abruf holt das Verzeichnis der Städte, deren Luftbilder auf dieser
// Instanz liegen (GET /api/welt/stadt, einmal je Seite gemerkt). Ohne Bilder gibt es keinen Knopf und keine Karte — nichts Leeres.
'use client';

import { useEffect, useState } from 'react';
import type { Stadt, StadtOrt } from '@/lib/welt/staedte';

export const STADT_BLICK_EREIGNIS = 'make-stadt-blick';
export interface StadtBlickWunsch { stadt: string; ort?: string; rundgang?: boolean }

export function stadtBlickOeffnen(w: StadtBlickWunsch): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<StadtBlickWunsch>(STADT_BLICK_EREIGNIS, { detail: w }));
}

export type StadtMitBildern = Omit<Stadt, 'orte'> & { orte: (StadtOrt & { scharf: boolean })[] };

let gemerkt: Promise<StadtMitBildern[]> | null = null;
function laden(): Promise<StadtMitBildern[]> {
  gemerkt ??= fetch('/api/welt/stadt')
    .then(r => (r.ok ? r.json() : null))
    .then(d => (Array.isArray(d?.staedte) ? (d.staedte as StadtMitBildern[]) : []))
    .catch(() => { gemerkt = null; return []; });
  return gemerkt;
}

/** Die Städte dieser Instanz (leer, solange nichts geladen ist oder keine Bilder liegen). */
export function useStaedte(): StadtMitBildern[] {
  const [liste, setListe] = useState<StadtMitBildern[]>([]);
  useEffect(() => { let an = true; void laden().then(l => { if (an) setListe(l); }); return () => { an = false; }; }, []);
  return liste;
}
