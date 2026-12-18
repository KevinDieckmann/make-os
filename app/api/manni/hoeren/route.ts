// ─── Vision Control › Manni hört zu (14.12., MANNI_PLAN.md › Stimme) ─────────────────────────────────────────────────────────────────────
// GET → { ok, moeglich } — kann dieser Server zuhören (ffmpeg + whisper.cpp + Modell)?
// POST, Körper = Ton (audio/webm|mp4, ≤ 8 MB) → { ok, text }. Mit `?weckwort=1`: { ok, geweckt, befehl } — beginnt die Äußerung NICHT mit
//   dem Namen des Assistenten, ist die Antwort { geweckt: false } OHNE Text (alles verworfen).
// Leitplanken: nur Haushalt des Inhabers mit Person aus der Sitzung, nie Dienstweg; nur Business (ROUTEN_BEREICH). Abschreiben und Antwort im
// gemeinsamen Kern lib/sprache/hoeren.ts — Ton sofort gelöscht, gespeichert/protokolliert/an ein Modell gegeben wird NICHTS.
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { hoerenRate } from '@/lib/zugang/drossel';
import { assistentName } from '@/lib/make-one/assistent';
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
  if (zugang.dienst) return NextResponse.json({ ok: false, fehler: 'Zuhören gibt es nur für Menschen.' }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  // 18.12. (Bank-Härtung): höchstens HOEREN_JE_MINUTE Abschriften je Person und Minute (beide Ton-Routen zusammen) — sonst 429.
  const r = hoerenRate(zugang.person);
  if (!r.erlaubt) return NextResponse.json({ ok: false, fehler: `Zu viele Aufnahmen in kurzer Zeit — bitte ${r.warteSek} s warten.` }, { status: 429, headers: { 'Retry-After': String(r.warteSek) } });
  const weck = new URL(req.url).searchParams.get('weckwort') === '1';
  return hoerenAntwort(req, zugang.person, weck ? assistentName() : undefined);
}
