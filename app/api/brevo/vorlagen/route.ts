// ─── Brevo — Mail-Vorlagen (13.11.2026 spät) ─────────────────────────────────────────────────────────────────────────────────────────────
//   GET                                 die gemerkten Angaben (Name, Kürzel/Gruppe, Betreff, aktiv, Platzhalter, Stand) — nie Text
//   POST { aktion: 'abholen' }          „Aus Brevo holen“ (GET /v3/smtp/templates) → Bestand `brevo-vorlagen` (lib/brevo/vorlagen-server.ts)
//   POST { aktion: 'vorschau', id, params? }  Vorschau als reiner Text (POST /v3/smtp/template/preview), nie gespeichert, keine Adresse an Brevo
// Nur ein VOLLES Mitglied im Haushalt des Inhabers per Sitzung — Dienstweg 403 (ZOE, Takt, Skripte holen nie).
// TODO nach Merge mit der Team-CRM-Sicht (Branch `brevo`): operative Konten freischalten (dort `darfKontaktSchreiben`) — bis dahin 403.
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { brevoKonfiguriert } from '@/lib/brevo/konfig';
import { brevoSchreibenAn } from '@/lib/brevo/api';
import { ladeVorlagen, vorlagenAbholen, vorlageVorschau } from '@/lib/brevo/vorlagen-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN_CACHE = { 'Cache-Control': 'no-store' };
const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: KEIN_CACHE });

async function zugang(req: Request): Promise<{ person: string } | NextResponse> {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur mit eigener Anmeldung — Mail-Vorlagen gehen nie über den Dienstweg.');
  const k = await kontoSichtLaden(tor.person);
  // TODO nach Merge mit der Team-CRM-Sicht freischalten (operative Konten mit `darfKontaktSchreiben`).
  if (!k.vollesMitglied) return nein(403, 'Mail-Vorlagen nutzen vorerst nur volle Mitglieder des Haushalts.');
  return { person: tor.person };
}

export async function GET(req: Request) {
  const z = await zugang(req);
  if (z instanceof NextResponse) return z;
  const bestand = await ladeVorlagen();
  return NextResponse.json({ ok: true, ...bestand, eingerichtet: brevoKonfiguriert(), sendenAn: brevoSchreibenAn() }, { headers: KEIN_CACHE });
}

export async function POST(req: Request) {
  const z = await zugang(req);
  if (z instanceof NextResponse) return z;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 16 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return nein(400, 'Ungültige Anfrage.');
  if (body.aktion === 'abholen') {
    const r = await vorlagenAbholen({ person: z.person });
    if (!r.ok) return nein(r.status, r.fehler);
    return NextResponse.json({ ok: true, ...r.bestand, neu: r.neu, geaendert: r.geaendert }, { headers: KEIN_CACHE });
  }
  if (body.aktion === 'vorschau') {
    const r = await vorlageVorschau({ id: body.id, params: body.params });
    if (!r.ok) return nein(r.status, r.fehler);
    return NextResponse.json(r, { headers: KEIN_CACHE });
  }
  return nein(400, 'aktion ist abholen oder vorschau.');
}
