// ─── Brevo — Newsletter „Als Entwurf an Brevo“ (13.11.2026) ──────────────────────────────────────────────────────────────────────────
//   POST { id }   die Newsletter-Ausgabe als ENTWURF einer E-Mail-Kampagne in Brevo anlegen bzw. den Entwurf aktualisieren (lib/brevo/newsletter-server.ts).
// Inhalte gehören Kevin und Malin (13.11.): nur ein VOLLES Mitglied im Haushalt des Inhabers mit eigener Sitzung — Dienstweg 403 (Manni, Takt,
// Skripte übertragen nie), Konto „nur Business“ bzw. operativ 403 (die Middleware sperrt operative Konten schon davor — zweite Schicht).
// Versand (14.11., Kevin: „CRM bleibt in MAKE OS, Brevo nur noch als Versand“) — nur mit dem Schalter „Newsletter über Brevo versenden“
// (lib/brevo/newsletter-versand-server.ts), alles per Klick dieser Person:
//   POST { aktion: 'test', id }                                  Test-Mail NUR an die eigene Konto-Adresse (Antwort nennt sie maskiert)
//   POST { aktion: 'versand-lage', id }                          Zahl der Empfänger für die Rückfrage „An n Empfänger …“ (nur Zahlen)
//   POST { aktion: 'senden', id, anfrageId, bestaetigt, empfaenger }  „Jetzt versenden“ — doppelklick-sicher über `einmalig` (anfrageId Pflicht)
// Nie `scheduledAt`; `sendNow` nur hier und nur per Klick (nie Takt, Manni, Werkstatt — die erreichen diese Route nur über den Dienstweg → 403).
import { inhalteGesperrt, nurOhneInhalte } from '@/lib/zugang/operativ';
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { newsletterAnBrevo } from '@/lib/brevo/newsletter-server';
import { newsletterSenden, newsletterTestMail, newsletterVersandLage } from '@/lib/brevo/newsletter-versand-server';
import { ANFRAGE_ID_OK, einmalig } from '@/lib/store/anfragen';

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
  const ok = (x: object) => NextResponse.json(x, { headers: { 'Cache-Control': 'no-store' } });
  const aktion = body.aktion ?? 'entwurf';
  if (aktion === 'test') {
    const r = await newsletterTestMail({ id: body.id, person: tor.person });
    return r.ok ? ok(r) : nein(r.status, r.fehler);
  }
  if (aktion === 'versand-lage') {
    const r = await newsletterVersandLage({ id: body.id });
    return r.ok ? ok(r) : nein(r.status, r.fehler);
  }
  if (aktion === 'senden') {
    if (typeof body.anfrageId !== 'string' || !ANFRAGE_ID_OK.test(body.anfrageId)) return nein(400, 'Anfrage-Kennung fehlt — bitte neu laden.');
    const e = await einmalig('brevo-newsletter-senden', body.anfrageId, async () => {
      const r = await newsletterSenden({ id: body.id, person: tor.person, bestaetigt: body.bestaetigt, empfaenger: body.empfaenger });
      return r.ok ? { status: 200, body: r as object } : { status: r.status, body: { ok: false, fehler: r.fehler, error: r.fehler } as object };
    }, undefined, { wer: tor.person });
    return NextResponse.json(e.body, { status: e.status, headers: { 'Cache-Control': 'no-store' } });
  }
  if (aktion !== 'entwurf') return nein(400, 'Unbekannte Aktion.');
  const r = await newsletterAnBrevo({ id: body.id, person: tor.person });
  if (!r.ok) return nein(r.status, r.fehler);
  return ok(r);
}
