// ─── Vision Control › Manni von selbst: die Runde „Was hängt“ (14.12., MANNI_PLAN.md › Von selbst) ────────────────────────────────────────
// GET ?space=business|privat → { ok, modus, satz, punkte: RundePunkt[], gesamt }. Nur Haushalt des Inhabers mit Person. Seit 18.12. in zwei
// Modi (lib/manni/modus.ts): die Route filtert SELBST — `?space=` ist Pflicht (400), der Modus Privat nie für ein Konto „nur Business“ (403), und die
// Antwort trägt nur Punkte dieses Modus (Business: Aufgaben, Deals, Follow-ups, Fristen · Privat: private Aufgaben, Routinen, Fristen des Haushalts,
// Vereinbarungen der Familie). Rein lesend, ohne KI — gelesen an EINER Stelle `rundeLesen` (lib/manni/runde-server.ts), die auch der Morgenlauf
// (Glocke, nur Business) nimmt; Regeln in lib/manni/runde.ts.
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { rundeLesen } from '@/lib/manni/runde-server';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const r = await rundeLesen(zugang.person, undefined, m.modus);
  return NextResponse.json({ ok: true, modus: m.modus, ...r }, { headers: { 'Cache-Control': 'no-store' } });
}
