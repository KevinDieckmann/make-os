'use client';

// ─── Landingpage — Maki fliegt ein (28.11.) ────────────────────────────────────────────────────────────────────────────────────────
// Eine Hülle um die vorhandene Figur (components/os/maki/MakiFigur.tsx): einmal per CSS einfliegen (transform/opacity, ~1,2 s), danach
// schwebt und blinzelt Maki von selbst. Bei „Bewegung reduzieren“ steht beides still (CSS hier, Figur selbst). Nach der Landung freut sich Maki einmal.

import { useEffect, useState } from 'react';
import { MakiFigur } from '@/components/os/maki/MakiFigur';
import s from './landing.module.css';

export function MakiEinflug({ gruss }: { gruss: string }) {
  const [stoss, setStoss] = useState(0);
  useEffect(() => { const t = window.setTimeout(() => setStoss(1), 1250); return () => window.clearTimeout(t); }, []);
  return (
    <div className={s.buehne}>
      <div className={s.schein} aria-hidden="true" />
      <span className={s.einflug}>
        <MakiFigur groesse={200} zustand={stoss ? 'freut' : 'bereit'} stoss={stoss} titel="Maki" onAntippen={() => setStoss(n => n + 1)} />
      </span>
      <span className={s.blase}>{gruss}</span>
    </div>
  );
}
