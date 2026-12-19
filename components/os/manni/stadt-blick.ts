// ─── Vision Control › Stadt-Blick: Öffnen und Verzeichnis (19.12.) ─────────────────────────────────────────────────────────────────────
// EIN Ereignis öffnet den Stadt-Blick (die Hülle zeichnet ihn), EIN Abruf holt das Verzeichnis der Städte, deren Luftbilder auf dieser
// Instanz liegen (GET /api/welt/stadt, einmal je Seite gemerkt). Ohne Bilder gibt es keinen Knopf und keine Karte — nichts Leeres.
'use client';

import { useEffect, useState } from 'react';
import type { Stadt, StadtOrt } from '@/lib/welt/staedte';

export const STADT_BLICK_EREIGNIS = 'make-stadt-blick';
/** Startet das Morgen-Briefing von vorn (das Dock löst es aus, wenn der Satz „Briefing“ fällt). */
export const BRIEFING_STARTEN = 'make-briefing-starten';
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

/** Eine Meldung des Stadt-Kapitels im Stadt-Blick — `ortId` = Kennung des Ortes in der Stadt, wenn die Überschrift ihn nennt. */
export interface StadtMeldung { titel: string; link: string | null; zeit: string | null; quelle: string; ortId: string | null }

/** Nur Links ins Netz (http/https) — alles andere (javascript:, data:) fällt weg. Text Dritter wird nur als Text gezeigt. */
function sichererLink(l: unknown): string | null {
  if (typeof l !== 'string') return null;
  try { const u = new URL(l); return u.protocol === 'https:' || u.protocol === 'http:' ? u.toString() : null; } catch { return null; }
}

/**
 * Die Meldungen des Stadt-Kapitels aus dem Morgen-Briefing (eigene Route, Bereich des Modus — das Briefing filtert selbst), nur solange der
 * Stadt-Blick offen ist. Nichts wird neu geholt oder gespeichert: es ist dieselbe Liste wie im Briefing.
 */
export function useStadtMeldungen(stadtId: string | null, modus: 'business' | 'privat'): StadtMeldung[] {
  const [liste, setListe] = useState<StadtMeldung[]>([]);
  useEffect(() => {
    if (!stadtId) { setListe([]); return; }
    let an = true;
    const vor = `${stadtId}-`;
    void fetch(`/api/manni/welt-briefing?space=${modus}`)
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        const k = Array.isArray(d?.kapitel) ? (d.kapitel as { id?: unknown; meldungen?: unknown }[]).find(x => x?.id === 'stadt') : null;
        const roh = Array.isArray(k?.meldungen) ? (k!.meldungen as Record<string, unknown>[]) : [];
        const neu = roh.filter(m => typeof m?.titel === 'string').map(m => {
          const ort = m.ort as { id?: unknown } | null;
          const id = typeof ort?.id === 'string' && ort.id.startsWith(vor) ? ort.id.slice(vor.length) : null;
          return { titel: m.titel as string, link: sichererLink(m.link), zeit: typeof m.zeit === 'string' ? m.zeit : null, quelle: typeof m.quelle === 'string' ? m.quelle : '', ortId: id };
        });
        if (an) setListe(neu);
      })
      .catch(() => { if (an) setListe([]); });
    return () => { an = false; };
  }, [stadtId, modus]);
  return liste;
}
