'use client';

// ─── Einstieg „Ziele & Zukunft“ für den Raum „Wir“ (29.11., Etappe C) — eine Zeile mit dem nächsten Schritt ────────────────────
// Liest /api/familie/zukunft (Sicht der Person): nächster erster Schritt eines Traums, sonst Fälliges, sonst die Einladung.

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { WEG } from '@/lib/wege';

interface Kurz { naechste?: { wunsch: string; schritt: { text: string } }[]; faellig?: { ziele: string[]; traeume: string[]; grenzen: boolean } }

export function ZukunftEinstieg() {
  const [d, setD] = useState<Kurz | null>(null);
  useEffect(() => {
    let weg = false;
    void fetch('/api/familie/zukunft', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null).then(j => { if (!weg && j?.ok) setD(j); });
    return () => { weg = true; };
  }, []);
  const n = d?.naechste?.[0];
  const f = d?.faellig;
  const satz = n ? `Nächster Schritt: ${n.schritt.text}`
    : f && (f.ziele.length || f.traeume.length) ? 'Ein Ziel oder Traum wartet auf euren Blick.'
      : f?.grenzen ? 'Zeit, eure Grenzkarte anzuschauen.'
        : 'Ziele, Träume, eure Geschichte.';
  const ziel = n ? WEG.zukunft('traeume')
    : f && f.ziele.length ? WEG.zukunft('ziele')
      : f && f.traeume.length ? WEG.zukunft('traeume')
        : f?.grenzen ? WEG.zukunft('grenzen') : WEG.zukunft();
  return (
    <Link href={ziel} className="zh-hinweis">
      <span className="zh-art" aria-hidden />
      <span style={{ flex: 1, display: 'grid', gap: 2 }}><span>Ziele & Zukunft</span><span className="zh-klein">{satz}</span></span>
      <span aria-hidden>›</span>
    </Link>
  );
}
