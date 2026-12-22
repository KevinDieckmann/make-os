// ─── Mannis Stimme aus der Wolke (21.12., Stimme „Conrad“) — GET: gibt es sie? POST { text } → MP3 eines Satzes oder { rueckfall: true } ─────
// NUR Business: steht in ROUTEN_BEREICH (Middleware 403 bei `?space=privat`) und verlangt `?space=business` ausdrücklich — was Manni in Privat
// vorliest, geht nie an den Dienst. Haushalt des Inhabers mit Person, POST nie Dienstweg, Bau-Kennung, Drossel je Person, Körper ≤ 8 KB.
// Ohne Schlüssel in der Umgebung gibt es den Weg nicht (GET moeglich:false, POST 404 mit Rückfall). Logik: lib/sprache/stimme-wolke{,-server}.ts.
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { rate } from '@/lib/zugang/drossel';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';
import { VORLESEN_JE_MINUTE, vorlesenText } from '@/lib/sprache/stimme-wolke';
import { vorlesenAntwort, vorlesenMoeglichAntwort } from '@/lib/sprache/stimme-wolke-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nurBusiness = () => NextResponse.json({ ok: false, rueckfall: true, grund: 'nur-business' }, { status: 409 });

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (sichtDerAnfrage(req) !== 'business') return NextResponse.json({ ok: true, moeglich: false, grund: 'nur-business' });
  return vorlesenMoeglichAntwort();
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (zugang.dienst) return NextResponse.json({ ok: false, fehler: 'Vorlesen gibt es nur für Menschen.' }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  if (sichtDerAnfrage(req) !== 'business') return nurBusiness();
  const r = rate(`vorlesen:${zugang.person}`, VORLESEN_JE_MINUTE, 60_000);
  if (!r.erlaubt) return NextResponse.json({ ok: false, rueckfall: true, grund: 'drossel' }, { status: 429, headers: { 'Retry-After': String(r.warteSek) } });
  let b: { text?: unknown };
  try { b = await jsonBegrenzt(req, 8 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  const text = vorlesenText(b?.text);
  if (!text) return NextResponse.json({ ok: false, fehler: 'Kein Text.' }, { status: 400 });
  if (text === 'zu-lang') return NextResponse.json({ ok: false, rueckfall: true, grund: 'zu-lang' }, { status: 413 });
  return vorlesenAntwort(text);
}
