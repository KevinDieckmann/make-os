'use client';

// ─── Kalender: Antwort zuerst in der linken Spalte (18.12., Vision-Stil; Daten rein in lib/kalender/antwort-kopf.ts) ──────────────────────────
// Das Raster bleibt unverändert (DESIGN_STANDARD › Kalender) — oben in der linken Spalte steht, was als Nächstes kommt, wie viele Termine heute
// anstehen, wie viel Zeit frei ist, und höchstens drei Handgriffe. Nur, wenn der gezeigte Zeitraum heute enthält. Liest nur, was der Kalender schon
// geladen hat (Termine der Sicht, Aufgaben-Stand), rechnet nichts selbst.

import { useEffect, useMemo, useState } from 'react';
import type { Task } from '@/types/tasks';
import { AntwortKopf } from '../ui';
import { kalenderKopf, type KopfTermin } from '@/lib/kalender/antwort-kopf';
import { aufgabenFuerKalender, ohneTermin, type AufgabenFilter } from '@/lib/kalender/aufgaben';
import { tagPlus, wandzeit } from '@/lib/kalender/zeit';
import { antwortKopfErklaerung } from '@/lib/erklaerungen/antwort-kopf';

/** Wandzeit „jetzt“, je Minute neu (für „Als Nächstes“ und „frei“). */
function useJetzt(): string {
  const [jetzt, setJetzt] = useState(() => wandzeit(new Date()));
  useEffect(() => { const t = setInterval(() => setJetzt(wandzeit(new Date())), 60_000); return () => clearInterval(t); }, []);
  return jetzt;
}

export function KalenderKopf({ termine, tasks, filter, heute }: { termine: readonly KopfTermin[]; tasks: readonly Task[]; filter: AufgabenFilter; heute: string }) {
  const jetzt = useJetzt();
  const daten = useMemo(() => {
    const offen = aufgabenFuerKalender(tasks, tagPlus(heute, -366), tagPlus(heute, 1), filter).filter(a => !a.done);
    return kalenderKopf({
      termine, heute, jetzt,
      aufgabenHeute: offen.filter(a => a.tag === heute).length,
      aufgabenUeber: offen.filter(a => a.tag < heute).length,
      ohneTermin: ohneTermin(tasks, filter).length,
    });
  }, [termine, tasks, filter, heute, jetzt]);
  return <AntwortKopf daten={daten} erklaerung={antwortKopfErklaerung} label="Kalender — Antwort zuerst" />;
}
