// ─── /api/brain/loops — Wissens-Loops des Brains (22.12.) ──────────────────────────────────────────────────────────────────────
// GET (Haushalt): Stand je Loop (an/aus, Takt, letzter Lauf, Sperre), Budget, Schalter der Instanz — gefiltert nach `?space=` UND Instanz-Art
//      auf dem Server (Business sieht keine Privat-Loops, Privat keine Business-Loops).
// POST (nur Inhaber): { fassung, loops?: { <id>: { an?, takt? } }, budget?, standort? } — Einstellung mit Fassung (veraltet → 409);
//      { aktion: 'jetzt', id } — EIN Loop sofort (übergeht an/aus und den Zeitraum, nie Web-Suche/Budget). Regeln: lib/brain/wissens-loops.ts.

import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurInhaber, haushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt, nurDerInhaber } from '@/lib/zugang/tor';
import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';
import { bauPruefen } from '@/lib/bau/pruefen';
import { modellSchranke } from '@/lib/zugang/umfang';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const hh = await haushaltDesInhabers();
  if (!hh) return nurHaushalt();
  const { loopsStand } = await import('@/lib/brain/wissens-loops-server');
  try {
    return NextResponse.json({ ok: true, ...(await loopsStand(hh, sichtDerAnfrage(req))) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch {
    return NextResponse.json({ ok: false, fehler: 'Stand der Loops nicht lesbar.' }, { status: 503 });
  }
}

export async function POST(req: Request) {
  if (!(await nurInhaber(req))) return nurDerInhaber();
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurDerInhaber(); // nur aus der Sitzung bzw. mit Person — nie als personloser Systemlauf
  const hh = await haushaltDesInhabers();
  if (!hh) return nurHaushalt();
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  let b: { aktion?: unknown; id?: unknown; fassung?: unknown; loops?: unknown; budget?: unknown; standort?: unknown };
  try { b = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  const S = await import('@/lib/brain/wissens-loops-server');
  if (b.aktion === 'jetzt') {
    const schranke = modellSchranke(req); if (schranke) return schranke;
    const r = await S.loopJetzt(hh, String(b.id ?? ''));
    return NextResponse.json({ ok: r.ok, ergebnis: r }, { status: r.ok || r.status === 'gesperrt' || r.status === 'fehler' ? 200 : 400 });
  }
  if (b.aktion !== undefined) return NextResponse.json({ ok: false, fehler: "aktion: nur 'jetzt'." }, { status: 400 });
  const r = await S.loopsEinstellen(hh, { fassung: b.fassung, loops: b.loops, budget: b.budget, standort: b.standort }, zugang.person);
  if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler }, { status: r.status });
  return NextResponse.json({ ok: true, ...(await S.loopsStand(hh, sichtDerAnfrage(req))) });
}
