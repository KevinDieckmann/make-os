// ─── Manni · Autonomie-Stufen (24.12., MANNI_AUTONOMIE_PLAN.md Phase A) ─────────────────────────────────────────────────────────────
// GET → { ok, stufen, stand, bereiche, heute, vertrauen } — NUR für die Person der Sitzung (eigene Stufen, eigene selbst erledigte Karten,
// Vertrauen aus den eigenen entschiedenen Karten). POST { stufen, stand } setzt die eigenen Stufen (Stand → 409, unbekannte Schlüssel → 400).
// Nie über den Dienstweg (403): eine Stufe ist die Entscheidung der Person selbst, nie die eines Laufs. Regeln rein in lib/manni/autonomie.ts,
// EINE Schreibstelle lib/manni/autonomie-server.ts. Was „selbst“ werden darf, ist fest (nur interne, umkehrbare Werkzeuge der Person).
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { autonomieLesen, autonomieSetzen, selbstHeute, vertrauenFuer } from '@/lib/manni/autonomie-server';
import { AUTONOMIE_BEREICHE } from '@/lib/manni/autonomie';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const NUR_SELBST = 'Die Autonomie-Stufen stellt nur die angemeldete Person selbst.';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (istDienst(req)) return NextResponse.json({ error: NUR_SELBST }, { status: 403 });
  const [e, heute, vertrauen] = await Promise.all([autonomieLesen(zugang.person), selbstHeute(zugang.person), vertrauenFuer(zugang.person)]);
  const bereiche = Object.entries(AUTONOMIE_BEREICHE).map(([id, b]) => ({ id, name: b.name, erklaerung: b.erklaerung }));
  return NextResponse.json({ ok: true, stufen: e.stufen, stand: e.stand, bereiche, heute, vertrauen }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (istDienst(req)) return NextResponse.json({ error: NUR_SELBST }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: { stufen?: unknown; stand?: unknown };
  try { body = await jsonBegrenzt(req, 16_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 }); }
  const r = await autonomieSetzen(zugang.person, body?.stufen, typeof body?.stand === 'string' ? body.stand : null);
  if (!r.ok) return NextResponse.json({ error: r.fehler }, { status: r.status });
  return NextResponse.json({ ok: true, stand: r.stand });
}
