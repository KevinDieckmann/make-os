// ─── Brevo — „Neuer Kunde: Projekt starten“ (13.11.2026, Paket C) ────────────────────────────────────────────────────────────────────
//   GET                                                         Karten, die DIESES Konto sehen darf (EINE Filterstelle `kartenFuer`): Inhaber und
//                                                               volle Mitglieder alle, ein Konto „nur Business“ nur die, für die es zuständig ist.
//   POST { aktion: 'starten', id, stand, gesellschaft?, firma? } Projekt starten (Firma, Kontakt, Mandat, Liquiplan, Fall, Projekt) — Absicht `brevo-gewonnen`.
//   POST { aktion: 'verwerfen', id, stand }                     Karte verwerfen (nichts wird angelegt).
// Nur eine Person im Haushalt des Inhabers mit eigener Sitzung — Dienstweg 403 (ZOE, Takt, Skripte starten nie ein Projekt). Fremde Karte → 404.
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { gewonnenFuer, gewonnenStarten, gewonnenVerwerfen } from '@/lib/brevo/gewonnen-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler }, { status, headers: { 'Cache-Control': 'no-store' } });

async function sicht(req: Request) {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return { antwort: nurHaushalt() };
  if (tor.dienst) return { antwort: nein(403, 'Nur mit eigener Anmeldung — „Projekt starten“ geht nie über den Dienstweg.') };
  const k = await kontoSichtLaden(tor.person);
  if (!k.imHaushalt) return { antwort: nurHaushalt() };
  return { k };
}

export async function GET(req: Request) {
  const s = await sicht(req);
  if (!s.k) return s.antwort!;
  const r = await gewonnenFuer(s.k);
  if (r.karten.length) await leseZugriff(req, 'kontakte', { anzahl: r.karten.length });
  return NextResponse.json({ ok: true, ...r }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const s = await sicht(req);
  if (!s.k) return s.antwort!;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 16 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return nein(400, 'Ungültige Anfrage.');
  const wer = { art: 'person' as const, person: s.k.person };
  const r = body.aktion === 'starten'
    ? await gewonnenStarten({ id: body.id, stand: body.stand, gesellschaft: body.gesellschaft, firma: body.firma, sicht: s.k, wer })
    : body.aktion === 'verwerfen'
      ? await gewonnenVerwerfen({ id: body.id, stand: body.stand, sicht: s.k })
      : null;
  if (!r) return nein(400, 'Unbekannte Aktion.');
  if (!r.ok) return NextResponse.json(r, { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(r, { headers: { 'Cache-Control': 'no-store' } });
}
