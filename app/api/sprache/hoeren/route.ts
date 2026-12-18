// ─── Diktat über unseren Server (14.12.) — für jedes Mikrofon in MAKE OS (Chat, Start, Kontakte, Agenten) ─────────────────────────────────
// Ersetzt die Spracherkennung des Browsers (Chrome schickt den Ton an Google). GET → { ok, moeglich }; POST, Körper = Ton (≤ 8 MB) → { ok, text }.
// Neutral (Privat UND Business): gibt nur den eben gesprochenen Text der Person zurück, speichert nichts, liest keinen Bestand — deshalb nicht in
// ROUTEN_BEREICH. KEIN Weckwort hier (das gibt es nur in Vision Control, /api/manni/hoeren). Haushalt des Inhabers mit Person, POST nie Dienstweg.
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { hoerenRate } from '@/lib/zugang/drossel';
import { hoerenAntwort, hoerenMoeglichAntwort } from '@/lib/sprache/hoeren';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  return hoerenMoeglichAntwort();
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (zugang.dienst) return NextResponse.json({ ok: false, fehler: 'Diktat gibt es nur für Menschen.' }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  // 18.12. (Bank-Härtung): höchstens HOEREN_JE_MINUTE Abschriften je Person und Minute (beide Ton-Routen zusammen) — sonst 429.
  const r = hoerenRate(zugang.person);
  if (!r.erlaubt) return NextResponse.json({ ok: false, fehler: `Zu viele Aufnahmen in kurzer Zeit — bitte ${r.warteSek} s warten.` }, { status: 429, headers: { 'Retry-After': String(r.warteSek) } });
  return hoerenAntwort(req, zugang.person);
}
