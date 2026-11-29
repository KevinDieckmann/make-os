'use client';

// ─── Gespräche zu zweit — Daten im Browser (29.11.) ──────────────────────────────────────────────────────────────────────────────
// EIN gemeinsamer Stand für alle Karten einer Seite (Tagesfrage, gute Nachrichten, Wochengespräch, Stressmodus, Reflexion): eine Abfrage,
// jede Änderung schickt genau EINE Aktion an /api/familie/gespraeche und übernimmt die Antwort für alle Karten. Der Server entscheidet,
// was die Person sieht; hier wird nichts gefiltert.

import { useCallback, useEffect, useState } from 'react';
import type { TagesFrage } from '@/lib/familie/paar-fragen';
import type { Reaktion, Stressphase, Wochengespraech, Reflexion, TiefeEinstellung, WochenEintrag } from '@/lib/familie/gespraeche';

type MitStand<T> = T & { stand: string };
export interface GespraecheAntwort {
  ok: boolean; fehler?: string; person: string; heute: string;
  mitglieder: { person: string; name: string }[];
  frage: (TagesFrage & { hinweis: string | null; beantwortet: boolean }) | null;
  ebene4Offen: boolean;
  gespraeche: { reaktionen: MitStand<Reaktion>[]; tiefe: TiefeEinstellung & { stand: string | null }; stressphasen: MitStand<Stressphase>[]; wochen: MitStand<Wochengespraech>[]; reflexionen: MitStand<Reflexion>[] };
  stress: { eigen: { id: string; bis: string; satz: string } | null; entlasten: { person: string; name: string; satz: string }[] };
  woche: { woche: string; datum: string; heute: boolean; fragen: TagesFrage[]; eingefroren: boolean; eintraege: WochenEintrag[]; vorhaben: { text: string; von: string; am: string } | null; stand: string | null; vorwoche: { text: string } | null; maki: string[]; ideen: string[] };
  angebote: { id: string; titel: string; art: 'ziel' | 'meilenstein'; text: string }[];
  reflexion: { anbieten: boolean; tertial: string; schritte: string[]; minuten: number };
}

let stand: GespraecheAntwort | null = null;
let laeuft: Promise<void> | null = null;
const hoerer = new Set<(d: GespraecheAntwort | null) => void>();
const setze = (d: GespraecheAntwort | null) => { stand = d; for (const h of hoerer) h(d); };

async function laden(): Promise<void> {
  if (laeuft) return laeuft;
  laeuft = fetch('/api/familie/gespraeche', { cache: 'no-store' })
    .then(r => r.json()).then((j: GespraecheAntwort) => { if (j?.ok) setze(j); })
    .catch(() => undefined)
    .finally(() => { laeuft = null; });
  return laeuft;
}

export function useGespraeche() {
  const [d, setD] = useState<GespraecheAntwort | null>(stand);
  const [fehler, setFehler] = useState<string | null>(null);
  useEffect(() => {
    hoerer.add(setD);
    if (!stand) void laden();
    return () => { hoerer.delete(setD); };
  }, []);
  /** Eine Aktion schicken; bei Erfolg übernimmt jede Karte die Antwort. Fehler stehen sichtbar an der Karte (nichts still verworfen). */
  const tue = useCallback(async (body: Record<string, unknown>): Promise<boolean> => {
    const j: GespraecheAntwort = await fetch('/api/familie/gespraeche', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(r => r.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung — nichts gespeichert.' }));
    if (!j.ok) { setFehler(j.fehler ?? 'Nicht gespeichert.'); if (/neu laden/.test(j.fehler ?? '')) void laden(); return false; }
    setFehler(null); setze(j); return true;
  }, []);
  const name = useCallback((p?: string) => d?.mitglieder.find(m => m.person === p)?.name ?? 'Dein Gegenüber', [d]);
  return { d, fehler, tue, name, neuLaden: laden };
}
