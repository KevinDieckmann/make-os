'use client';

// ─── Finanzen › Überblick: Kopf „Antwort zuerst“ (18.12., Vision-Stil; Daten rein in lib/finanzen/antwort-kopf.ts) ──────────────────────────
// Liest die verdichteten Kennzahlen, die die Seite ohnehin abfragt (`/api/finanzplan?nur=kennzahlen`) — mit `sicht=<bereich>`, damit der Server
// in Business nur Business liefert. Zeichnet nur; ohne Plan (leer) oder ohne Zugang erscheint nichts.

import { useEffect, useState } from 'react';
import { AntwortKopf } from '../ui';
import { finanzKopf, type FinanzKennzahlenKurz } from '@/lib/finanzen/antwort-kopf';
import { antwortKopfErklaerung } from '@/lib/erklaerungen/antwort-kopf';
import type { FinanzBereich } from '@/lib/finanzen/navigation';

export function FinanzKopf({ bereich }: { bereich: FinanzBereich }) {
  const [k, setK] = useState<FinanzKennzahlenKurz | null>(null);
  useEffect(() => {
    let weg = false;
    setK(null);
    fetch(`/api/finanzplan?nur=kennzahlen&sicht=${bereich}`).then(r => (r.ok ? r.json() : null)).then(d => { if (!weg) setK(d?.ok ? d : null); }).catch(() => { if (!weg) setK(null); });
    return () => { weg = true; };
  }, [bereich]);
  const daten = finanzKopf(k, bereich);
  if (!daten) return null;
  return <AntwortKopf daten={daten} erklaerung={antwortKopfErklaerung} label={`Finanzen ${bereich === 'business' ? 'Business' : 'Privat'} — Antwort zuerst`} />;
}
