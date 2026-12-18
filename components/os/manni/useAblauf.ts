'use client';

// ─── Vision Control › Abläufe lesen (18.12., Paket F3b; VISION_CONTROL_BAU.md › 1.1) ───────────────────────────────────────────────────
// Die Oberfläche zeichnet nur, was der Server sagt: `GET /api/manni/ablauf?space=` (die laufenden und zuletzt beendeten Abläufe DER PERSON im
// Modus; der Server filtert). Neu gelesen beim Öffnen, bei „make-mission-neu“ (Manni hat etwas getan, eine Karte wurde entschieden), beim
// Zurückkommen in den Tab und — nur solange ein Ablauf läuft und der Tab sichtbar ist — alle 30 s. Nie schneller (Server: 1 vCPU).
// „Nicht geladen“ (Fehler) ist etwas anderes als „keiner läuft“.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AblaufMitStand } from '@/lib/ablauf/typen';
import { aktiverAblauf } from '@/lib/manni/huelle';
import type { MissionModus } from '@/lib/manni/modus';

export const ABLAUF_TAKT_MS = 30_000;
export const ablaufAdresse = (space: MissionModus) => `/api/manni/ablauf?space=${space}`;

export interface AblaufStand {
  laufend: AblaufMitStand[] | null;
  beendet: AblaufMitStand[];
  aktiv: AblaufMitStand | null;
  fehler: boolean;
  laden: () => void;
}

export function useAblauf(space: MissionModus, an = true): AblaufStand {
  const [laufend, setLaufend] = useState<AblaufMitStand[] | null>(null);
  const [beendet, setBeendet] = useState<AblaufMitStand[]>([]);
  const [fehler, setFehler] = useState(false);
  const lebt = useRef(true);
  const spaceRef = useRef(space); spaceRef.current = space;

  const laden = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
    const fuer = space;
    fetch(ablaufAdresse(fuer), { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json() as Promise<{ laufend?: AblaufMitStand[]; beendet?: AblaufMitStand[] }>; })
      .then(d => {
        if (!lebt.current || spaceRef.current !== fuer) return;
        setLaufend(Array.isArray(d.laufend) ? d.laufend : []);
        setBeendet(Array.isArray(d.beendet) ? d.beendet : []);
        setFehler(false);
      })
      .catch(() => { if (lebt.current && spaceRef.current === fuer) setFehler(true); });
  }, [space]);

  // Neuer Modus: nichts aus dem anderen stehen lassen.
  useEffect(() => { setLaufend(null); setBeendet([]); setFehler(false); }, [space]);

  useEffect(() => {
    lebt.current = true;
    if (!an) return () => { lebt.current = false; };
    laden();
    const sicht = () => { if (document.visibilityState === 'visible') laden(); };
    window.addEventListener('make-mission-neu', laden);
    document.addEventListener('visibilitychange', sicht);
    return () => { lebt.current = false; window.removeEventListener('make-mission-neu', laden); document.removeEventListener('visibilitychange', sicht); };
  }, [laden, an]);

  const aktiv = aktiverAblauf(laufend);
  // Nur solange einer läuft: alle 30 s nachsehen (die Schritte wechseln auch durch Klicks in anderen Tabs).
  const laeuft = !!aktiv;
  useEffect(() => {
    if (!an || !laeuft) return;
    const iv = window.setInterval(laden, ABLAUF_TAKT_MS);
    return () => window.clearInterval(iv);
  }, [an, laeuft, laden]);

  return { laufend, beendet, aktiv, fehler, laden };
}
