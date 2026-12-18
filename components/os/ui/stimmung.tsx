'use client';

// ─── Standard · Stimmung des Modus für alle Bausteine (18.12., Paket D1 — DESIGN_STANDARD.md › Vision-Stil) ─────────────────────────────
// Setzt am <html> die Variablen der Stimmung (`--ui-akzent`, `--ui-glas`, `--ui-schein`) und das Merkmal `data-ui-stimmung` (business|privat) —
// die Werte NUR aus den Token (`stimmungWerte` → VISION). Gilt, wenn Vision Control an ist ODER die Seite in der Bühne steht (`?fenster=1`,
// eigener Rahmen ohne Hülle). Sonst nichts: die Bausteine fallen dann auf ihre Vorgaben zurück (unser Akzent, dunkles Glas).
// Eigene Variablennamen (nicht `--vision-*` der Hülle), damit sich die beiden nie gegenseitig wegräumen. Reine Darstellung, kein Abruf.

import { useEffect } from 'react';
import { useMission } from '../manni/useMission';
import { imFenster } from '../manni/fenster';
import { stimmungWerte } from '@/lib/make-one/design';
import { istZuhause } from '@/lib/make-one/zuhause';

/** Welche Stimmung gilt? Rein: Vision Control an oder in der Bühne → der Modus; die helle Zuhause-Instanz nie (dort gelten ihre eigenen Werte). */
export function stimmungFuer(an: boolean, fenster: boolean, modus: 'business' | 'privat', zuhause: boolean): 'business' | 'privat' | null {
  if (zuhause) return null;
  return an || fenster ? modus : null;
}

export function Stimmung() {
  const { an, modus } = useMission();
  useEffect(() => {
    const h = document.documentElement;
    const s = stimmungFuer(an, imFenster(), modus, istZuhause());
    const werte = stimmungWerte(modus);
    const weg = () => { delete h.dataset.uiStimmung; for (const k of Object.keys(werte)) h.style.removeProperty(k); };
    if (!s) { weg(); return; }
    h.dataset.uiStimmung = s;
    for (const [k, v] of Object.entries(stimmungWerte(s))) h.style.setProperty(k, v);
    return weg;
  }, [an, modus]);
  return null;
}
