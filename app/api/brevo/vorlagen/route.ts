// ─── Brevo — Mail-Vorlagen (13.11.2026 spät) ─────────────────────────────────────────────────────────────────────────────────────────────
//   GET                                 die gemerkten Angaben (Name, Kürzel/Gruppe, Betreff, aktiv, Platzhalter, Stand) — nie Text
//   POST { aktion: 'abholen' }          „Aus Brevo holen“ (GET /v3/smtp/templates) → Bestand `brevo-vorlagen` (lib/brevo/vorlagen-server.ts)
//   POST { aktion: 'vorschau', id, params? }  Vorschau als reiner Text (POST /v3/smtp/template/preview), nie gespeichert, keine Adresse an Brevo
// Ein VOLLES Mitglied im Haushalt des Inhabers per Sitzung — Dienstweg 403 (Manni, Takt, Skripte holen nie).
// Team-Konten (14.11., Kevin): operativ mit Modul `crm` dürfen NUR lesen (GET — die Liste für den Knopf „Aus Brevo-Vorlage senden“);
// Abholen und Vorschau (POST) bleiben bei vollen Mitgliedern.
//   POST { aktion: 'gesellschaften', id, gesellschaften: ('kdc'|'kdv'|'ug')[], stand? }  (14.11.) für welche Gesellschaften gilt die Vorlage —
//        nur volle Mitglieder. Team-Konten bekommen im GET NUR Vorlagen mit einer Gesellschaft ihrer Freigabe (leer = für Team-Konten keine),
//        ohne `von` (wer geholt hat) — Filter auf dem Server (`vorlagenFuerTeam`). Gesendet wird ebenso nur eine freigegebene (Senden-Route).
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { brevoKonfiguriert } from '@/lib/brevo/konfig';
import { brevoSchreibenAn } from '@/lib/brevo/api';
import { ladeVorlagen, vorlagenAbholen, vorlageVorschau, vorlageGesellschaftenSetzen } from '@/lib/brevo/vorlagen-server';
import { vorlagenFuerTeam } from '@/lib/brevo/vorlagen';
import { teamSendenFreigabe } from '@/lib/brevo/team-senden';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN_CACHE = { 'Cache-Control': 'no-store' };
const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: KEIN_CACHE });

async function zugang(req: Request, nurLesen = false): Promise<{ person: string; team?: string[] } | NextResponse> {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur mit eigener Anmeldung — Mail-Vorlagen gehen nie über den Dienstweg.');
  const k = await kontoSichtLaden(tor.person);
  if (k.vollesMitglied) return { person: tor.person };
  // Team-Konto mit Modul CRM: nur die Liste lesen (für den Senden-Knopf an Kontakten seiner Sicht) — gefiltert auf seine Gesellschaften.
  const team = nurLesen && k.operativ ? await teamSendenFreigabe(tor.person) : null;
  if (team) return { person: tor.person, team: [...team.gesellschaften] };
  return nein(403, nurLesen ? 'Mail-Vorlagen nutzen nur volle Mitglieder des Haushalts und Team-Konten mit „Kontakte & Deals“.' : 'Vorlagen holen und ansehen nur volle Mitglieder des Haushalts.');
}

export async function GET(req: Request) {
  const z = await zugang(req, true);
  if (z instanceof NextResponse) return z;
  const alle = await ladeVorlagen();
  const bestand = z.team ? vorlagenFuerTeam(alle, z.team) : alle;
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
  if (body.aktion === 'gesellschaften') {
    const r = await vorlageGesellschaftenSetzen({ id: body.id, gesellschaften: body.gesellschaften, stand: body.stand });
    if (!r.ok) return nein(r.status, r.fehler);
    return NextResponse.json({ ok: true, ...r.bestand }, { headers: KEIN_CACHE });
  }
  return nein(400, 'aktion ist abholen, vorschau oder gesellschaften.');
}
