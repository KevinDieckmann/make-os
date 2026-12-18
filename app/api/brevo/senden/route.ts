// ─── Brevo — EINE Mail aus einer Vorlage an EINEN Kontakt senden (13.11.2026 spät) ───────────────────────────────────────────────────────
//   POST { kontaktId, vorlageId, params?, anwaltBestaetigt?, anfrageId, pruefen? }
//     pruefen: true → nur prüfen (Empfänger, Ampel, Vorlage) für die Rückfrage im Browser, nichts gesendet
//     sonst → POST /v3/smtp/email und Aktivität `mail` am Kontakt (Betreff + messageId, nie Text) — lib/brevo/senden-server.ts
// Nur per Klick einer Person: volles Mitglied im Haushalt des Inhabers per Sitzung, Dienstweg 403 (Manni/Takt senden nie), bauPruefen,
// `einmalig` über die anfrageId (Doppelklick/Wiederholung sendet nie zweimal).
// Team-Konten (14.11., Kevin): operativ mit Modul `crm` — nur an Kontakte ihrer Team-CRM-Sicht (lib/brevo/team-senden.ts); ein fremder
// Kontakt → 403, bevor etwas an Brevo geht. Alle übrigen Prüfungen gelten für sie genauso.
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { einmalig } from '@/lib/store/anfragen';
import { sendenPruefen, vorlageSenden } from '@/lib/brevo/senden-server';
import { brauchtAnwaltBestaetigung, paramNamen } from '@/lib/brevo/vorlagen';
import { teamSendenFreigabe, teamDarfSendenAn, teamDarfVorlageSenden } from '@/lib/brevo/team-senden';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN_CACHE = { 'Cache-Control': 'no-store' };
const nein = (status: number, fehler: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, fehler, error: fehler, ...extra }, { status, headers: KEIN_CACHE });

export async function POST(req: Request) {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return nurHaushalt();
  if (tor.dienst) return nein(403, 'Nur per Klick einer Person — über den Dienstweg geht keine Mail raus.');
  const k = await kontoSichtLaden(tor.person);
  // Volles Mitglied: wie bisher. Sonst nur ein operatives Team-Konto mit Modul CRM — und dann nur an Kontakte seiner Sicht (unten).
  const team = k.vollesMitglied ? null : k.operativ ? await teamSendenFreigabe(tor.person) : null;
  if (!k.vollesMitglied && !team) return nein(403, 'Mails aus Vorlagen senden nur volle Mitglieder des Haushalts und Team-Konten mit „Kontakte & Deals“.');
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = (await jsonBegrenzt(req, 32 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return nein(400, 'Ungültige Anfrage.');
  if (team) {
    // Fremder Kontakt (nicht in der Team-CRM-Sicht) → 403, auch im Prüfmodus — keine Adresse, kein Name, nichts an Brevo.
    const p = await teamDarfSendenAn(team, b.kontaktId);
    if (!p.ok) return nein(p.status, p.fehler);
    // Nur eine Vorlage, die eine Gesellschaft der Freigabe nennt (14.11.) — sonst 403, auch im Prüfmodus.
    const v = await teamDarfVorlageSenden(team, b.vorlageId);
    if (!v.ok) return nein(v.status, v.fehler);
  }
  const eingabe = { kontaktId: b.kontaktId, vorlageId: b.vorlageId, params: b.params, anwaltBestaetigt: b.anwaltBestaetigt };
  if (b.pruefen === true) {
    const g = await sendenPruefen({ ...eingabe, anwaltBestaetigt: true });
    if (!g.ok) { const { ok: _o, status, fehler, ...extra } = g; return nein(status, fehler, extra); }
    return NextResponse.json({
      ok: true, an: `${g.kontakt.vorname ?? ''} ${g.kontakt.nachname ?? ''}`.trim(), email: g.kontakt.email,
      vorlage: { id: g.vorlage.id, name: g.vorlage.name, kuerzel: g.vorlage.kuerzel, betreff: g.vorlage.betreff },
      anwalt: brauchtAnwaltBestaetigung(g.vorlage), ampel: { farbe: g.ampel.farbe, grund: g.ampel.grund },
      // Platzhalter der Vorlage (`params.*`) und die Vorbelegung aus der Akte — die Rückfrage zeigt sie zum Prüfen/Ändern.
      platzhalter: paramNamen(g.vorlage), params: g.params,
    }, { headers: KEIN_CACHE });
  }
  if (typeof b.anfrageId !== 'string') return nein(400, 'anfrageId fehlt — bitte neu laden.');
  const r = await einmalig('brevo-senden', b.anfrageId, async () => {
    const s = await vorlageSenden({ person: tor.person, ...eingabe, trotzdem: b.trotzdem === true });
    return { status: s.ok ? 200 : s.status, body: s };
  }, undefined, { wer: tor.person });
  if (r.wiederholt && r.status === 200) return NextResponse.json({ ...(r.body as object), wiederholt: true }, { headers: KEIN_CACHE });
  if (r.status !== 200) {
    const x = r.body as { fehler?: string; error?: string } & Record<string, unknown>;
    const { ok: _o, status: _s, fehler, error, ...extra } = x;
    return nein(r.status, String(fehler ?? error ?? 'Nicht gesendet.'), extra);
  }
  return NextResponse.json(r.body, { headers: KEIN_CACHE });
}
