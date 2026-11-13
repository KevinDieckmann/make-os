// ─── Brevo — Newsletter „Als Entwurf an Brevo“ (13.11.2026) ──────────────────────────────────────────────────────────────────────────
//   POST { id }   die Newsletter-Ausgabe als ENTWURF einer E-Mail-Kampagne in Brevo anlegen bzw. den Entwurf aktualisieren (lib/brevo/newsletter-server.ts).
// Inhalte gehören Kevin und Malin (13.11.): nur ein VOLLES Mitglied im Haushalt des Inhabers mit eigener Sitzung — Dienstweg 403 (ZOE, Takt,
// Skripte übertragen nie), Konto „nur Business“ bzw. operativ 403 (die Middleware sperrt operative Konten schon davor — zweite Schicht).
// Versendet wird nur in Brevo; MAKE OS schickt nie `scheduledAt`/`sendNow`.
import { inhalteGesperrt, nurOhneInhalte } from '@/lib/zugang/operativ';
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { newsletterAnBrevo } from '@/lib/brevo/newsletter-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur mit eigener Anmeldung — Newsletter gehen nie über den Dienstweg an Brevo.');
  const k = await kontoSichtLaden(tor.person);
  if (!k.vollesMitglied) return nein(403, 'Newsletter und Inhalte bearbeiten nur volle Mitglieder des Haushalts.');
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 4 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return nein(400, 'Ungültige Anfrage.');
  const r = await newsletterAnBrevo({ id: body.id, person: tor.person });
  if (!r.ok) return nein(r.status, r.fehler);
  return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
