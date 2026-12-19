// ─── Raum „Reden“ — „Maki hört zu“: ein Stück Ton annehmen (30.11., KOMMUNIKATION_PLAN.md › R3) ────────────────────────────────────
// POST ?runde=<id>, Körper = Ton (audio/webm, ≤ 8 MB). Angenommen NUR, wenn: Person im Haushalt (Sitzung, Dienstweg 403), an der Runde
// beteiligt, die Runde läuft, BEIDE haben auf ihrem Gerät zugestimmt (`aufnahmeGilt`), keine Pause läuft und genau dieses Gerät aufnimmt
// (`laeuftBei`). Der Ton wird HIER abgeschrieben (whisper.cpp) und sofort gelöscht; gespeichert wird nur Text, bis Maki die Vorschläge macht.
// DELETE ?runde=<id> → Abschrift sofort weg (jede beteiligte Person, ohne Begründung).
// Antwort nie mit Text — nur die Zahl der Stücke.

import { bytesBegrenzt, AnfrageZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { zuGross, ZU_GROSS } from '@/lib/zugang/umfang';
import { aufnahmeGilt, pauseAktiv } from '@/lib/familie/reden';
import { ladeReden, aufnahmeGezaehlt } from '@/lib/familie/reden-server';
import { abschriftAnhaengen, abschriftLoeschen, tonAbschreiben, zuhoerenMoeglich, AbschriftVoll, TON_MAX } from '@/lib/familie/reden-abschrift';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (fehler: string, status: number) => NextResponse.json({ ok: false, fehler }, { status });

async function zugang(req: Request) {
  if (istDienst(req)) return { fehler: nein('Reden ist nur für Menschen.', 403) };
  const z = await haushaltVon(req);
  if (!z?.haushalt) return { fehler: z ? nein('Reden gibt es nur für Konten mit Haushalt.', 403) : nein('Bitte anmelden.', 401) };
  const runde = new URL(req.url).searchParams.get('runde') ?? '';
  if (!/^[a-z0-9-]{1,80}$/i.test(runde)) return { fehler: nein('Welche Runde?', 400) };
  const g = await ladeReden(z.haushalt);
  const r = g.runden.find(x => x.id === runde);
  if (!r || !r.personen.includes(z.person)) return { fehler: nein('Diese Runde gibt es nicht (mehr).', 404) };
  return { z: z as { person: string; haushalt: string }, g, r };
}

export async function POST(req: Request) {
  const a = await zugang(req);
  if (!a.z) return a.fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  if (zuGross(req, TON_MAX)) return ZU_GROSS(TON_MAX);
  const { z, g, r } = a;
  const jetzt = new Date().toISOString();
  if (!aufnahmeGilt(r)) return nein('Maki hört nur zu, wenn ihr beide auf eurem Gerät zugestimmt habt.', 409);
  if (r.phase !== 'laeuft') return nein('Aufgenommen wird nur, während die Runde läuft.', 409);
  if (pauseAktiv(g.pausen, jetzt)) return nein('Gerade ist Pause — da hört Maki nicht zu.', 409);
  if (r.aufnahme?.laeuftBei !== z.person) return nein('Auf diesem Gerät läuft gerade keine Aufnahme.', 409);
  if (!(await zuhoerenMoeglich())) return nein('Zuhören ist auf diesem Server noch nicht eingerichtet.', 503);
  let ton: Uint8Array;
  try { ton = await bytesBegrenzt(req, TON_MAX); } catch (e) { if (e instanceof AnfrageZuGross) return ZU_GROSS(TON_MAX); throw e; }
  if (ton.byteLength < 200) return NextResponse.json({ ok: true, teile: r.aufnahme?.teile ?? 0 });
  const t = await tonAbschreiben(ton);
  if (!t.ok) return nein(t.fehler, 502);
  // Zwischen Abschreiben und Ablegen kann jemand zurückgezogen oder die Runde beendet haben — dann wird nichts abgelegt.
  const frisch = (await ladeReden(z.haushalt)).runden.find(x => x.id === r.id);
  if (!frisch || !aufnahmeGilt(frisch) || frisch.phase !== 'laeuft') { await abschriftLoeschen(z.haushalt, r.id, jetzt); return nein('Die Aufnahme wurde inzwischen beendet — nichts gespeichert.', 409); }
  try {
    const teile = await abschriftAnhaengen(z.haushalt, r.id, t.text, jetzt);
    await aufnahmeGezaehlt(z.haushalt, r.id, teile);
    return NextResponse.json({ ok: true, teile });
  } catch (e) {
    if (e instanceof AbschriftVoll) return nein(e.message, 413);
    throw e;
  }
}

export async function DELETE(req: Request) {
  const a = await zugang(req);
  if (!a.z) return a.fehler;
  const bau = bauPruefen(req);
  if (bau) return bau;
  await abschriftLoeschen(a.z.haushalt, a.r.id, new Date().toISOString());
  await aufnahmeGezaehlt(a.z.haushalt, a.r.id, 0);
  return NextResponse.json({ ok: true, teile: 0 });
}
