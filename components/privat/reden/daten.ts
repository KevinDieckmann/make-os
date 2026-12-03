'use client';

// ─── Raum „Reden“ — Daten im Browser (30.11.) ────────────────────────────────────────────────────────────────────────────────────
// EIN Stand für den ganzen Raum: eine Abfrage an /api/familie/reden, jede Änderung schickt genau EINE Aktion und übernimmt die Antwort.
// Läuft eine Runde, fragt der Raum alle 3 s nach (nur sichtbar) — so sehen beide Geräte denselben Schritt. Der Server entscheidet, was die
// Person sieht; hier wird nichts gefiltert. Bei 409 („inzwischen geändert“) wird neu geladen und der Fehler sichtbar gezeigt.

import { useCallback, useEffect, useState } from 'react';
import type { Regel, Redezeit, Anfrage, Pause, Runde, Vereinbarung, ThemenVorschlag } from '@/lib/familie/reden';

type MitStand<T> = T & { stand: string };
export interface RedenAntwort {
  ok: boolean; fehler?: string; person: string; heute: string; jetzt: string;
  mitglieder: { person: string; name: string }[];
  regeln: MitStand<Regel>[]; redezeit: MitStand<Redezeit> | null; anfragen: MitStand<Anfrage>[]; pausen: MitStand<Pause>[];
  runden: MitStand<Runde>[]; vereinbarungen: MitStand<Vereinbarung>[];
  redezeitNaechste: string | null; redezeitGilt: boolean;
  pause: (Pause & { eigen: boolean }) | null;
  themen: ThemenVorschlag[];
  beratung: string;
  /** Kann der Server zuhören (ffmpeg + whisper.cpp + Modell)? Sonst zeigt die Runde „Maki hört zu“ gar nicht. */
  zuhoeren: boolean;
}

let stand: RedenAntwort | null = null;
let laeuft: Promise<void> | null = null;
const hoerer = new Set<(d: RedenAntwort | null) => void>();
const setze = (d: RedenAntwort | null) => { stand = d; for (const h of hoerer) h(d); };

async function laden(): Promise<void> {
  if (laeuft) return laeuft;
  laeuft = fetch('/api/familie/reden', { cache: 'no-store' })
    .then(r => r.json()).then((j: RedenAntwort) => { if (j?.ok) setze(j); })
    .catch(() => undefined)
    .finally(() => { laeuft = null; });
  return laeuft;
}

/** Solange etwas Gemeinsames läuft (Runde, Pause): alle 3 s nachfragen, nur bei sichtbarer Seite. */
export function useNachfragen(aktiv: boolean) {
  useEffect(() => {
    if (!aktiv) return;
    const t = setInterval(() => { if (document.visibilityState === 'visible') void laden(); }, 3000);
    const sicht = () => { if (document.visibilityState === 'visible') void laden(); };
    document.addEventListener('visibilitychange', sicht);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', sicht); };
  }, [aktiv]);
}

export function useReden() {
  const [d, setD] = useState<RedenAntwort | null>(stand);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    hoerer.add(setD);
    void laden();
    return () => { hoerer.delete(setD); };
  }, []);
  const tue = useCallback(async (body: Record<string, unknown>): Promise<boolean> => {
    const j: RedenAntwort = await fetch('/api/familie/reden', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(r => r.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung — nichts gespeichert.' }));
    if (!j.ok) { setFehler(j.fehler ?? 'Nicht gespeichert.'); if (/neu laden|gibt es nicht/.test(j.fehler ?? '')) void laden(); return false; }
    setFehler(null); setze(j); return true;
  }, []);
  const name = useCallback((p?: string) => d?.mitglieder.find(m => m.person === p)?.name ?? 'Dein Gegenüber', [d]);
  return { d, fehler, tue, name, neuLaden: laden };
}

/** Uhrzeit eines ISO-Zeitpunkts in Berliner Zeit. */
export const uhrVon = (iso: string) => new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Berlin' });
/** „heute 20:00“ / „Di 20:00“ aus Berliner Wandzeit `JJJJ-MM-TTTHH:MM`. */
export function wandzeitText(w: string, heute: string): string {
  const [datum, uhr] = w.split('T');
  if (datum === heute) return `heute ${uhr}`;
  const [y, m, t] = datum.split('-').map(Number);
  return `${new Date(Date.UTC(y, m - 1, t)).toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' })} ${uhr}`;
}
/** Jetzt als Berliner Wandzeit plus Minuten. */
export function wandzeitIn(minuten: number): string {
  const d = new Date(Date.now() + minuten * 60_000);
  const t = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(d);
  return t.replace(' ', 'T');
}
