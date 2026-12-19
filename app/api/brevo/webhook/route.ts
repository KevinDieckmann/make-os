// ─── Brevo — Webhook „Deal geändert“ (13.11.2026, Paket C) ───────────────────────────────────────────────────────────────────────────
// OHNE Sitzung erreichbar (Middleware lässt genau diesen Pfad durch, nur POST) — „offen, aber selbst geprüft“:
//   POST nur mit `Authorization: Bearer <BREVO_WEBHOOK_TOKEN>` (zeitkonstant) → sonst 401 leer, Fehlversuche je Netz gedrosselt; Körper ≤ 64 KB.
//   Aus dem Körper zählt NUR die Deal-Kennung — den Deal liest der Server danach frisch aus Brevo (Pull-Back, lib/brevo/gewonnen-server.ts).
//   Antwort schnell 200 leer, Arbeit per `after`; Rückfall ist der Abgleich im Takt (alle 15 Min.).
// Ohne Schlüssel oder ohne Token (≥ 24 Zeichen) 404. Handelt für niemanden, liefert NIE Daten. Lage: lib/brevo/webhook.ts.
import { bytesBegrenzt, AnfrageZuGross } from '@/lib/zugang/json-grenze';
import { after, NextResponse } from 'next/server';
import { brevoKonfig } from '@/lib/brevo/konfig';
import { WEBHOOK_KOERPER_MAX, tokenGueltig, dealIdAus, dealAnstossen, abgleichAnstossen, webhookArbeit, abgelehntZaehlen, angenommenZaehlen } from '@/lib/brevo/webhook';
import { adresseNetz, pruefe, fehlschlag } from '@/lib/zugang/drossel';
import { zuGross } from '@/lib/zugang/umfang';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const leer = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  const k = brevoKonfig();
  if (!k?.webhookToken) return leer(404);
  const netz = `brevo-webhook:${adresseNetz(req)}`;
  if (!pruefe(netz).erlaubt) return leer(429);
  if (!tokenGueltig(req.headers.get('authorization'), k.webhookToken)) { fehlschlag(netz, Date.now(), 20); abgelehntZaehlen(); return leer(401); }
  if (zuGross(req, WEBHOOK_KOERPER_MAX)) return leer(413);
  let roh: Buffer;
  try { roh = Buffer.from(await bytesBegrenzt(req, WEBHOOK_KOERPER_MAX)); } catch (e) { return leer(e instanceof AnfrageZuGross ? 413 : 400); }
  if (roh.length > WEBHOOK_KOERPER_MAX) return leer(413);
  angenommenZaehlen();
  const dealId = dealIdAus(roh);
  if (dealId ? dealAnstossen(dealId) : abgleichAnstossen()) {
    const arbeit = () => webhookArbeit(dealId);
    // Nach der Antwort (Next `after`); außerhalb einer Anfrage (Tests) im Hintergrund — der Takt holt Verpasstes nach.
    try { after(arbeit); } catch { void arbeit(); }
  }
  return leer(200);
}
