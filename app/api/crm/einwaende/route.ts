// ─── Markttraktion · eigene Einwand-Antworten (19.12.) ──────────────────────────────────────────────────────────────────────
// GET   → { arten: [{ art, name, standard, eigene }], stand, grenzen } — Haushalt des Inhabers (auch Dienstweg mit Person)
// PATCH { art, antworten: string[] | null, stand } → eigene Sätze einer Art setzen (null/leer = Standard). Nur angemeldete Person (Dienstweg 403),
//        Stand veraltet 409, über den Grenzen 413 — nie gekürzt. Schreibstelle lib/crm/einwaende-server.ts (Bestand `einwand-antworten--<haushalt>`, Business).

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { karteiHaushalt } from '@/lib/crm/sperrliste';
import { EINWAND_ANTWORT_GRENZEN, EINWAND_ARTEN, EINWAND_NAME, STANDARD_ANTWORTEN } from '@/lib/crm/einwaende';
import { eigeneEinwandAntworten, einwandAntwortenSchreiben, einwandStand } from '@/lib/crm/einwaende-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const eigene = await eigeneEinwandAntworten(await karteiHaushalt());
  return NextResponse.json({
    ok: true, stand: einwandStand(eigene), grenzen: EINWAND_ANTWORT_GRENZEN,
    arten: EINWAND_ARTEN.map(art => ({ art, name: EINWAND_NAME[art], standard: STANDARD_ANTWORTEN[art], eigene: eigene[art] ?? null })),
  });
}

export async function PATCH(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (zugang.dienst) return NextResponse.json({ ok: false, fehler: 'Die Einwand-Antworten ändert nur eine angemeldete Person von Hand.' }, { status: 403 });
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  let b: { art?: unknown; antworten?: unknown; stand?: unknown };
  try { b = await jsonBegrenzt(req, 64 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  const r = await einwandAntwortenSchreiben(await karteiHaushalt(), b.art, b.antworten ?? null, b.stand);
  if (r.ok) return NextResponse.json({ ok: true, stand: r.stand, eigene: r.eigene });
  return NextResponse.json({ ok: false, fehler: r.fehler, ...(r.stand ? { stand: r.stand, eigene: r.eigene, konflikt: r.status === 409 } : {}) }, { status: r.status });
}
