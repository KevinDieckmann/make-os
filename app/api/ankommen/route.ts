// ─── Ankommen — die Spur des geführten ersten Starts (29.11., nur private App) ─────────────────────────────────────────────────────
// NUR die Person selbst (Sitzung), kein `?fuer=`, kein Dienstweg (403). Antwort ohne Inhalte — nur Kennungen und Zeitpunkte.
// GET  → { ok, stand, inhaber }
// POST { aktion: 'schritt', id, uebersprungen? } | { aktion: 'fertig' } | { aktion: 'neu' } → { ok, stand }

import { NextResponse } from 'next/server';
import { istDienst, istInhaber, personStreng, ohnePerson } from '@/lib/zugang/tor';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { opAus } from '@/lib/ankommen/schritte';
import { ankommenAendern, ankommenLesen } from '@/lib/ankommen/server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NUR_SELBST = () => NextResponse.json({ ok: false, error: 'Das Ankommen sieht und ändert nur die Person selbst — angemeldet, nie über den Dienstweg.' }, { status: 403 });

export async function GET(req: Request) {
  if (istDienst(req)) return NUR_SELBST();
  const person = personStreng(req);
  if (!person) return ohnePerson();
  const [stand, inhaber] = await Promise.all([ankommenLesen(person), istInhaber(person)]);
  return NextResponse.json({ ok: true, stand, inhaber }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (istDienst(req)) return NUR_SELBST();
  const person = personStreng(req);
  if (!person) return ohnePerson();
  { const alt = bauPruefen(req); if (alt) return alt; }
  let b: unknown;
  try { b = await jsonBegrenzt(req, 2_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const op = opAus(b);
  if (!op) return NextResponse.json({ ok: false, error: 'Unbekannte Aktion oder unbekannter Schritt.' }, { status: 400 });
  if (op.aktion === 'schritt' && op.id === 'instanz' && !(await istInhaber(person))) return NextResponse.json({ ok: false, error: 'Diesen Schritt hat nur ein Inhaber.' }, { status: 403 });
  const stand = await ankommenAendern(person, op);
  return NextResponse.json({ ok: true, stand });
}
