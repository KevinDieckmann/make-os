'use client';

// ─── Aufgaben › Überblick: Antwort zuerst (18.12., Vision-Stil; Daten rein in lib/aufgaben/antwort-kopf.ts) ────────────────────────────────
// EINE Zahl „Heute dran“, daneben „Meine offenen“ und „Erledigt · 7 Tage“, darunter höchstens drei Aufgaben zum Anfassen. Rechnet nichts selbst,
// liest nur die Aufgaben, die der Überblick schon hat (Space der Sicht gefiltert).

import { useMemo } from 'react';
import type { Task } from '@/types/tasks';
import { AntwortKopf } from '../ui';
import { aufgabenKopf } from '@/lib/aufgaben/antwort-kopf';
import { manniAufgaben } from '@/lib/aufgaben/manni';
import { antwortKopfErklaerung } from '@/lib/erklaerungen/antwort-kopf';

export function AufgabenKopf({ tasks, ich, heute, bereich }: { tasks: readonly Task[]; ich: string; heute: string; bereich?: 'privat' | 'business' }) {
  const daten = useMemo(
    () => aufgabenKopf({ tasks, ich, heute, bereich, wartetFreigabe: manniAufgaben({ tasks: [...tasks] }).wartet.length }),
    [tasks, ich, heute, bereich],
  );
  return <AntwortKopf daten={daten} erklaerung={antwortKopfErklaerung} label="Aufgaben — Antwort zuerst" />;
}
