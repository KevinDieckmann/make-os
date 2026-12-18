// ─── Brevo — Rückmeldungen ohne Kontakt (14.11.2026, N1; Kevin: „keine Daten dürfen ins Leere laufen“) ──────────────────────────────────
//   GET                                          Haushalt des Inhabers — Liste „ohne Kontakt“: Adresse NUR maskiert, Arten mit Zähler, erstes/letztes
//                                                Ereignis, „mehrdeutig“; dazu `verworfen` (über der Obergrenze, sichtbar gezählt). Nie eine volle Adresse.
//   POST { aktion: 'ignorieren', h }             ausblenden (bleibt bis zur Frist liegen, damit es nicht sofort wieder auftaucht)
//   POST { aktion: 'zuordnen', h, kontaktId }    die Adresse an einen vorhandenen Kontakt hängen (weitere Adresse; Art. 18 → 409)
//   POST { aktion: 'anlegen', h, vorname?, nachname?, firma? }                neuer Kontakt nur mit der Adresse über den EINEN Anlege-Weg (Dubletten, Art. 18, Sperrliste)
// POST nur ein volles Mitglied im Haushalt des Inhabers per Sitzung (Dienstweg 403 — Manni, Takt, Skripte ordnen nie zu), bauPruefen.
// Server: lib/brevo/unzugeordnet-server.ts. Lese-Protokoll Bereich „kontakte“ (nur Anzahl).
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { inhalteGesperrt, nurOhneInhalte } from '@/lib/zugang/operativ';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { istKontaktKennung } from '@/lib/kennung';
import { localDay } from '@/lib/zeit';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { unzugeordnetLesen, unzugeordnetIgnorieren, unzugeordnetUebernehmen, UnzugeordnetFehler } from '@/lib/brevo/unzugeordnet-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: { 'Cache-Control': 'no-store' } });
const H_OK = /^[a-f0-9]{32}$/;

export async function GET(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  try {
    const r = await unzugeordnetLesen();
    leseZugriff(req, 'kontakte', { anzahl: r.zeilen.length });
    return NextResponse.json({ ok: true, ...r }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[brevo] Liste ohne Kontakt nicht lesbar:', e instanceof Error ? e.name : 'Fehler');
    return nein(503, 'Die Liste ist gerade nicht lesbar — bitte gleich noch einmal laden.');
  }
}

export async function POST(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur mit eigener Anmeldung — Rückmeldungen ordnet nie der Dienstweg zu.');
  const k = await kontoSichtLaden(tor.person);
  if (!k.vollesMitglied) return nein(403, 'Zuordnen dürfen nur volle Mitglieder des Haushalts.');
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 2 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return nein(400, 'Ungültige Anfrage.');
  const h = typeof body.h === 'string' && H_OK.test(body.h) ? body.h : null;
  if (!h) return nein(400, 'Unbekannter Eintrag.');
  try {
    if (body.aktion === 'ignorieren') { await unzugeordnetIgnorieren(h, new Date().toISOString()); return NextResponse.json({ ok: true }); }
    if (body.aktion === 'zuordnen') {
      if (typeof body.kontaktId !== 'string' || !istKontaktKennung(body.kontaktId)) return nein(400, 'Bitte einen Kontakt wählen.');
      return NextResponse.json({ ok: true, ...(await unzugeordnetUebernehmen(h, { kontaktId: body.kontaktId }, tor.person, localDay())) });
    }
    if (body.aktion === 'anlegen') {
      const feld = (x: unknown) => typeof x === 'string' && x.trim() ? x.trim() : undefined;
      const angaben = { vorname: feld(body.vorname), nachname: feld(body.nachname), firma: feld(body.firma) };
      // Nie still kürzen: zu lang → 413.
      if (Object.values(angaben).some(v => v && v.length > 80)) return nein(413, 'Name oder Firma ist zu lang (höchstens 80 Zeichen).');
      return NextResponse.json({ ok: true, ...(await unzugeordnetUebernehmen(h, { anlegen: angaben }, tor.person, localDay())) });
    }
    return nein(400, 'Unbekannte Aktion.');
  } catch (e) {
    if (e instanceof UnzugeordnetFehler) return nein(e.status, e.message);
    console.error('[brevo] Zuordnen gescheitert:', e instanceof Error ? e.name : 'Fehler');
    return nein(500, 'Das hat nicht geklappt — nichts geändert. Bitte noch einmal versuchen.');
  }
}
