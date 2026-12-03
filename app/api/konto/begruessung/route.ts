// ─── Persönlicher Begrüßungs-Link erzeugen (03.12., lib/zugang/begruessung.ts) ─────────────────────────────────────────────────
// POST { person } → { link, bis } — nur ein Inhaber per Sitzung (Dienstweg → 401), nur für ein BESTEHENDES Konto im Haushalt der Inhaber
// (nie für sich selbst, nie für ein Konto „nur Business“ eines anderen Haushalts). Der Link meldet niemanden an: Passwort bleibt Pflicht.
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { personDerSitzung, ohnePerson } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { ladeKonten } from '@/lib/zugang/konten';
import { aussenAdresse } from '@/lib/innen';
import { istWirksamerInhaber, kontenImHaushaltDerInhaber } from '@/lib/zugang/inhaber';
import { begruessungAnlegen, BegruessungVoll } from '@/lib/zugang/begruessung-server';
import { HALLO_TAGE } from '@/lib/zugang/begruessung';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const wer = personDerSitzung(req);
  if (!wer) return ohnePerson();
  const stand = await ladeKonten();
  if (!istWirksamerInhaber(stand, wer)) return NextResponse.json({ error: 'Nur ein Inhaber kann einen Begrüßungs-Link erzeugen.' }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { person?: unknown };
  try { b = await jsonBegrenzt(req, 4_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ error: 'Ungültige Anfrage.' }, { status: 400 }); }
  const person = typeof b?.person === 'string' ? b.person : '';
  if (!person || person === wer) return NextResponse.json({ error: 'Für wen soll der Link sein?' }, { status: 400 });
  const ziel = kontenImHaushaltDerInhaber(stand).find(k => k.speicher === person);
  if (!ziel) return NextResponse.json({ error: 'Diese Person hat kein Konto in eurem Haushalt.' }, { status: 404 });
  try {
    const { token, bis } = await begruessungAnlegen(wer, ziel.speicher);
    const basis = aussenAdresse() ?? new URL(req.url).origin;
    return NextResponse.json({ ok: true, link: `${basis}/anmelden/${token}`, bis, tage: HALLO_TAGE, name: ziel.name.split(' ')[0] || ziel.name });
  } catch (e) {
    if (e instanceof BegruessungVoll) return NextResponse.json({ error: e.message }, { status: 429 });
    throw e;
  }
}
