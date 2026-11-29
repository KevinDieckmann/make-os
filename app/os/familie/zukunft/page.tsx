// ─── Ziele & Zukunft zu zweit (29.11., nur die private App, Etappe C) ──────────────────────────────────────────────────────────────
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { instanzArt } from '@/lib/instanz/art';
import { Zukunft } from '@/components/privat/zukunft/Zukunft';

export const dynamic = 'force-dynamic';

export default function ZukunftSeite() {
  if (instanzArt() !== 'privat') notFound();
  return <Suspense fallback={null}><Zukunft /></Suspense>;
}
