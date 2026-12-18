// ─── Brevo als Versand — Newsletter-Empfänger abgleichen (14.11.2026) ─────────────────────────────────────────────────────────────
//   GET                          Vorschau: nur Zahlen (wer dazukäme, wer herunter müsste, warum andere fehlen, letzter Abgleich) — nie Adressen
//   POST { aktion: 'abgleichen' } Aufträge im Ausgang ablegen (hinzu/herunter, gesendet im Takt) und den Abgleich festhalten
// Nur ein VOLLES Mitglied im Haushalt des Inhabers mit eigener Sitzung — Dienstweg 403 (Manni, Takt, Skripte gleichen nie ab), operative Konten
// 403 (Middleware + `inhalteGesperrt`). Regeln: lib/brevo/newsletter-liste.ts, Server: lib/brevo/newsletter-liste-server.ts.
import { inhalteGesperrt, nurOhneInhalte } from '@/lib/zugang/operativ';
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { empfaengerAbgleichen, empfaengerVorschau } from '@/lib/brevo/newsletter-liste-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KOPF = { 'Cache-Control': 'no-store' };
const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: KOPF });

async function zugang(req: Request): Promise<{ person: string } | NextResponse> {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur mit eigener Anmeldung — die Newsletter-Liste wird nie über den Dienstweg abgeglichen.');
  const k = await kontoSichtLaden(tor.person);
  if (!k.vollesMitglied) return nein(403, 'Die Newsletter-Liste gleichen nur volle Mitglieder des Haushalts ab.');
  return { person: tor.person };
}

export async function GET(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  const z = await zugang(req);
  if (z instanceof NextResponse) return z;
  return NextResponse.json(await empfaengerVorschau(), { headers: KOPF });
}

export async function POST(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  const z = await zugang(req);
  if (z instanceof NextResponse) return z;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 2 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body) || body.aktion !== 'abgleichen') return nein(400, 'Unbekannte Aktion.');
  const r = await empfaengerAbgleichen({ person: z.person });
  if (!r.ok) return nein(r.status, r.fehler);
  return NextResponse.json(r, { headers: KOPF });
}
