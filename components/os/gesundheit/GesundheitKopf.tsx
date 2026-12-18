'use client';

// ─── Gesundheit › Heute: Antwort zuerst (18.12., Vision-Stil; Daten rein in lib/gesundheit/antwort-kopf.ts) ─────────────────────────────
// NUR in der eigenen Ansicht eingebaut (Art. 9) — liest nur Werte, die die Seite für die eigene Person schon hat, rechnet nichts selbst.

import { useMemo } from 'react';
import { AntwortKopf } from '../ui';
import { gesundheitKopf } from '@/lib/gesundheit/antwort-kopf';
import { antwortKopfErklaerung } from '@/lib/erklaerungen/antwort-kopf';

export function GesundheitKopf({ rec, schlaf, vonGestern, routinen }: { rec?: number; schlaf?: number; vonGestern?: boolean; routinen: readonly { label: string; heute: boolean }[] }) {
  const daten = useMemo(() => gesundheitKopf({ rec, schlaf, vonGestern, routinen }), [rec, schlaf, vonGestern, routinen]);
  return <AntwortKopf daten={daten} erklaerung={antwortKopfErklaerung} label="Gesundheit — Antwort zuerst" />;
}
