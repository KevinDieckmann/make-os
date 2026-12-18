// ─── MAKE OS — Ist Manni gerade erreichbar? (18.12., „ausfallsicher“) ─────────────────────────────────────────────────────────
// Kleiner Zustand für die Oberfläche: `{ ok, bereit, grund?, anbieter?, rueckfall? }` — ob überhaupt ein Modell antworten kann (Guthaben,
// Störung, Zugang, Budget) und über welchen Zugang. Nie Schlüssel, Projekt, Konto oder Beträge; Lesen schreibt nichts (lib/ki/bereitschaft.ts).

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { kiBereitschaft } from '@/lib/ki/bereitschaft';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const b = await kiBereitschaft().catch(() => ({ bereit: false as const, grund: 'stoerung' as const }));
  return NextResponse.json({ ok: true, ...b }, { headers: { 'cache-control': 'no-store' } });
}
