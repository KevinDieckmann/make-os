// ─── Ankommen — der geführte erste Start (29.11., nur die private App) ─────────────────────────────────────────────────────────────
import { Suspense } from 'react';
import { notFound } from 'next/navigation';
import { instanzArt } from '@/lib/instanz/art';
import { Ankommen } from '@/components/privat/ankommen/Ankommen';

export const dynamic = 'force-dynamic';

export default function AnkommenSeite() {
  if (instanzArt() !== 'privat') notFound();
  return <Suspense fallback={null}><Ankommen /></Suspense>;
}
