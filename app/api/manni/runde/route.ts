// ─── Vision Control › Manni von selbst: die Runde „Was hängt“ (14.12., MANNI_PLAN.md › Von selbst) ────────────────────────────────────────
// GET → { ok, satz, punkte: RundePunkt[], gesamt }. Nur Haushalt des Inhabers mit Person, nur Business (ROUTEN_BEREICH). Rein lesend, ohne KI —
// gelesen an EINER Stelle `rundeLesen` (lib/manni/runde-server.ts), die auch der Morgenlauf (Glocke) nimmt; Regeln in lib/manni/runde.ts.
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { rundeLesen } from '@/lib/manni/runde-server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const r = await rundeLesen(zugang.person);
  return NextResponse.json({ ok: true, ...r }, { headers: { 'Cache-Control': 'no-store' } });
}
