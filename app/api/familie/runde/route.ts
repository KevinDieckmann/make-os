// ─── Familienrunde — Schnittstelle (29.11., Private App Etappe C, Rang 13) ──────────────────────────────────────────────────────
// GET   → die Runden des Haushalts (`familienrunde--<haushalt>`, je Runde `stand`), die zwei Fragen, der Praxis-Hinweis. Keine Zahlen.
// PATCH → { op: 'upsert'|'weg', eintrag?, id?, stand? } — veralteter Stand 409, zu lang/zu viele 413.
// Nur Haushaltsmitglieder (haushaltVon, streng), ohne Haushalt 403, ohne Sitzung 401. Die Runde geht nie in Paarfragen, Index oder KI.

import { NextResponse } from 'next/server';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ZukunftFehler } from '@/lib/familie/zukunft-grund';
import { RUNDE_FRAGEN, RUNDE_PRAXIS, type RundenBestand } from '@/lib/familie/familienrunde';
import { ladeRunden, rundeSchreiben, mitgliederVon, fp } from '@/lib/familie/zukunft-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const kein = (req: Request) => personStreng(req)
  ? NextResponse.json({ ok: false, fehler: 'Die Familienrunde gibt es nur für Konten mit Haushalt.' }, { status: 403 })
  : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });

async function antwort(b: RundenBestand, person: string, haushalt: string) {
  return NextResponse.json({ ok: true, person, mitglieder: await mitgliederVon(haushalt), fragen: RUNDE_FRAGEN, praxis: RUNDE_PRAXIS, runden: b.runden.map(r => ({ ...r, stand: fp(r) })) });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  return antwort(await ladeRunden(z.haushalt), z.person, z.haushalt);
}

export async function PATCH(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { op?: unknown; eintrag?: unknown; id?: unknown; stand?: unknown };
  try { b = await jsonBegrenzt(req, 40_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    const op = {
      op: b.op === 'weg' ? 'weg' as const : 'upsert' as const,
      ...(b.eintrag && typeof b.eintrag === 'object' ? { eintrag: b.eintrag as Record<string, unknown> } : {}),
      ...(typeof b.id === 'string' ? { id: b.id } : {}),
      ...(typeof b.stand === 'string' ? { stand: b.stand } : {}),
    };
    return antwort(await rundeSchreiben(z.haushalt, op, z.person), z.person, z.haushalt);
  } catch (e) {
    if (e instanceof ZukunftFehler) return NextResponse.json({ ok: false, fehler: e.message, ...(e.konflikte ? { konflikte: e.konflikte } : {}) }, { status: e.status });
    throw e;
  }
}
