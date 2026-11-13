// ─── Brevo — Rückmeldungen zu versendeten Mails (13.11.2026; Kevin: „CRM bleibt in MAKE OS, Brevo ist nur noch Versand“) ───────────────
// OHNE Sitzung erreichbar (Middleware lässt genau diesen Pfad durch, nur POST) — „offen, aber selbst geprüft“:
//   POST nur mit `Authorization: Bearer <BREVO_WEBHOOK_TOKEN>` ODER `X-Make-Brevo-Token: <BREVO_WEBHOOK_TOKEN>` (zeitkonstant) → sonst 401 leer,
//   Fehlversuche je Netz gedrosselt. Ohne Schlüssel oder ohne Token (≥ 24 Zeichen) 404.
//   Körper: ein Ereignis oder ein Bündel (Array, bis 1.000) — ≤ 1 MB (ein Brevo-Bündel hat bis 500 Ereignisse, ~350 KB; 256 KB reichten nicht).
//   Erst in die Eingangs-Schlange (verschlüsselt), DANN 200 leer — Arbeit per `after`, Rückfall im Takt. Schlange voll/nicht schreibbar → 429
//   (Brevo wiederholt nur bei 429; jeder andere 4xx/5xx verwirft das Ereignis bei Brevo — https://developers.brevo.com/docs/retry-mechanism).
// Handelt für niemanden, liefert NIE Daten, loggt nie eine Adresse. Regeln: lib/brevo/rueckmeldung.ts, Server: lib/brevo/rueckmeldung-server.ts.
import { after, NextResponse } from 'next/server';
import { brevoKonfig } from '@/lib/brevo/konfig';
import { ereignisseAus, rueckmeldungTokenGueltig } from '@/lib/brevo/rueckmeldung';
import { einreihen, rueckmeldungenAbarbeiten, rmAbgelehnt, rmAngenommen, EingangVoll } from '@/lib/brevo/rueckmeldung-server';
import { adresseNetz, pruefe, fehlschlag } from '@/lib/zugang/drossel';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const RM_KOERPER_MAX = 1024 * 1024;

const leer = (status: number) => new NextResponse(null, { status, headers: { 'Cache-Control': 'no-store' } });

export async function POST(req: Request) {
  const k = brevoKonfig();
  if (!k?.webhookToken) return leer(404);
  const netz = `brevo-rueckmeldung:${adresseNetz(req)}`;
  if (!pruefe(netz).erlaubt) return leer(429);
  if (!rueckmeldungTokenGueltig({ authorization: req.headers.get('authorization'), eigen: req.headers.get('x-make-brevo-token') }, k.webhookToken)) {
    fehlschlag(netz, Date.now(), 20); rmAbgelehnt(); return leer(401);
  }
  let roh: unknown;
  try { roh = await jsonBegrenzt(req, RM_KOERPER_MAX); }
  catch (e) { return jsonZuGross(e) ? leer(413) : leer(400); }
  const jetzt = Date.now();
  const { ereignisse, zuViele, ungueltig } = ereignisseAus(roh, jetzt);
  if (zuViele) return leer(413);
  if (ungueltig) return leer(400);
  rmAngenommen(jetzt);
  if (!ereignisse.length) return leer(200);
  try { await einreihen(ereignisse); }
  catch (e) {
    console.warn(`[brevo] Rückmeldung nicht angenommen: ${e instanceof EingangVoll ? 'Schlange voll' : e instanceof Error ? e.name : 'Fehler'}`);
    return leer(429);
  }
  const arbeit = () => rueckmeldungenAbarbeiten().then(() => undefined).catch(e => console.warn(`[brevo] Rückmeldung: ${e instanceof Error ? e.name : 'Fehler'}`));
  // Nach der Antwort (Next `after`); außerhalb einer Anfrage (Tests) im Hintergrund — der Takt holt Verpasstes nach.
  try { after(arbeit); } catch { void arbeit(); }
  return leer(200);
}
