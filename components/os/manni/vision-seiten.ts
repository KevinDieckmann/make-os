'use client';

// ─── Vision Control › Seiten einklappen (19.12.; Kevin: „die Seiten müssen einzuklappen sein, es muss darin auch gearbeitet werden“) ─────
// Links das Gespräch, rechts „Wartet auf dich“ — beide lassen sich je Gerät einklappen, damit die Bühne in der Mitte Platz zum Arbeiten hat.
// Ein Merker im Browser (kein Bestand: Bedienart des Geräts, keine Einstellung der Person). Der Zustand steht als `data-vision-links="zu"` /
// `data-vision-rechts="zu"` am <html>; die Regeln stehen in app/globals.css › „Vision Control · Seiten einklappen“. Eingeklappt bleibt eine
// schmale Schiene mit dem Licht bzw. der Zahl der wartenden Freigaben — ein Klick klappt wieder auf. Nichts wird abgebaut: Gespräch, Verlauf
// und Freigaben bleiben geladen. Tasten: ⌥1 links · ⌥2 rechts · ⌥0 beide (nur die Bühne).

import { useCallback, useEffect, useState } from 'react';

export type VisionSeite = 'links' | 'rechts';
const MERKER: Record<VisionSeite, string> = { links: 'make-vision-links', rechts: 'make-vision-rechts' };
const EREIGNIS = 'make-vision-seiten';

function lesen(seite: VisionSeite): boolean {
  try { return localStorage.getItem(MERKER[seite]) === 'zu'; } catch { return false; }
}

function anwenden(): void {
  if (typeof document === 'undefined') return;
  const h = document.documentElement;
  for (const s of ['links', 'rechts'] as const) {
    const schluessel = s === 'links' ? 'visionLinks' : 'visionRechts';
    if (lesen(s)) h.dataset[schluessel] = 'zu'; else delete h.dataset[schluessel];
  }
}

/** Eine Seite ein- oder aufklappen (von überall: Griff, Schiene, Taste, „Manni fragen“). */
export function visionSeiteSetzen(seite: VisionSeite, zu: boolean): void {
  try { if (zu) localStorage.setItem(MERKER[seite], 'zu'); else localStorage.removeItem(MERKER[seite]); } catch { /* privater Modus: nur für diese Seite */ }
  anwenden();
  window.dispatchEvent(new Event(EREIGNIS));
}

export const visionSeiteUmschalten = (seite: VisionSeite): void => visionSeiteSetzen(seite, !lesen(seite));

/** „Nur die Bühne“: sind beide zu, klappen beide auf — sonst klappen beide zu. */
export function visionBeideUmschalten(): void {
  const zu = !(lesen('links') && lesen('rechts'));
  visionSeiteSetzen('links', zu);
  visionSeiteSetzen('rechts', zu);
}

/** Der Zustand beider Seiten (true = eingeklappt); hält `data-vision-*` am <html> aktuell. */
export function useVisionSeiten(): { links: boolean; rechts: boolean } {
  const [z, setZ] = useState({ links: false, rechts: false });
  const neu = useCallback(() => { anwenden(); setZ({ links: lesen('links'), rechts: lesen('rechts') }); }, []);
  useEffect(() => {
    neu();
    const speicher = (e: StorageEvent) => { if (e.key === MERKER.links || e.key === MERKER.rechts) neu(); };
    window.addEventListener(EREIGNIS, neu);
    window.addEventListener('storage', speicher);
    return () => { window.removeEventListener(EREIGNIS, neu); window.removeEventListener('storage', speicher); };
  }, [neu]);
  return z;
}

/** Die Tasten ⌥1 · ⌥2 · ⌥0 — einmal im Rahmen (VisionHuelle). `code` statt `key`: ⌥+Ziffer tippt am Mac ein Sonderzeichen. */
export function useVisionSeitenTasten(an: boolean): void {
  useEffect(() => {
    if (!an) return;
    const taste = (e: KeyboardEvent) => {
      if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.code === 'Digit1') { e.preventDefault(); visionSeiteUmschalten('links'); }
      else if (e.code === 'Digit2') { e.preventDefault(); visionSeiteUmschalten('rechts'); }
      else if (e.code === 'Digit0') { e.preventDefault(); visionBeideUmschalten(); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [an]);
}
