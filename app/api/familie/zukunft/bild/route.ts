// ─── Eigene Fotos der Traumkarten (29.11., Private App Etappe C) ────────────────────────────────────────────────────────────────
// GET    ?name=tb-….jpg      → das Foto — nur, wenn es an einer Karte hängt, die die Person sieht (sonst 404, ohne zu verraten, dass es das gibt)
// POST   { id, daten }        → Foto (data-URL, JPEG/PNG/WebP, ≤ 2 MB, Typ an den ersten Bytes) an die Traumkarte hängen; zu groß → 413
// DELETE { id }               → Foto von der Karte nehmen und aus der Ablage löschen
// Verschlüsselt über lib/store/bild-ablage.ts (Ordner `traumkarten-bilder`, BILD_ORDNER). Streng über haushaltVon; nie ein fremder Dienst.

import { NextResponse } from 'next/server';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { zuGross } from '@/lib/zugang/umfang';
import { ZukunftFehler } from '@/lib/familie/zukunft-grund';
import { bildSichtbar } from '@/lib/familie/zukunft';
import { ladeZukunft, traumBildSpeichern, traumBildEntfernen, traumBildLesen, TRAUM_BILD_MAX } from '@/lib/familie/zukunft-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const kein = (req: Request) => personStreng(req)
  ? NextResponse.json({ ok: false, fehler: 'Nur für Konten mit Haushalt.' }, { status: 403 })
  : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
/** Base64 vergrößert um ein Drittel — dazu etwas Luft für JSON und Kennung. */
const KOERPER_MAX = Math.ceil(TRAUM_BILD_MAX * 4 / 3) + 4_000;
const fehler = (e: unknown) => {
  if (e instanceof ZukunftFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
  throw e;
};

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const name = new URL(req.url).searchParams.get('name') ?? '';
  if (!bildSichtbar(await ladeZukunft(z.haushalt), name, z.person)) return new NextResponse('Nicht gefunden.', { status: 404 });
  const b = await traumBildLesen(name);
  if (!b) return new NextResponse('Nicht gefunden.', { status: 404 });
  return new NextResponse(new Uint8Array(b.daten), { headers: { 'Content-Type': b.mime, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
}

export async function POST(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const bau = bauPruefen(req);
  if (bau) return bau;
  if (zuGross(req, KOERPER_MAX)) return NextResponse.json({ ok: false, fehler: 'Das Foto ist zu groß (höchstens 2 MB) — nichts gespeichert.' }, { status: 413 });
  let b: { id?: unknown; daten?: unknown };
  try { b = await jsonBegrenzt(req, KOERPER_MAX); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    const n = await traumBildSpeichern(z.haushalt, String(b.id ?? ''), b.daten, z.person);
    const k = n.traeume.find(t => t.id === b.id);
    return NextResponse.json({ ok: true, bild: k?.bild?.name ?? null });
  } catch (e) { return fehler(e); }
}

export async function DELETE(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { id?: unknown };
  try { b = await jsonBegrenzt(req, 4_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    await traumBildEntfernen(z.haushalt, String(b.id ?? ''), z.person);
    return NextResponse.json({ ok: true });
  } catch (e) { return fehler(e); }
}
