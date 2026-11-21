// ─── Brevo — Mail-Stand eines Kontakts für die Akte (13.11.2026) ─────────────────────────────────────────────────────────────────────────
//   GET ?id=<Kontakt-Kennung>[&messageId=<Brevo-message-id>]  Haushalt des Inhabers — je Mail Tag, Art (Transaktion/Kampagne), Kampagnen-Name und
//                                                             Stufen („zugestellt · geöffnet · geklickt“ …). Nie Adressen, nie Betreff/Links.
//   `messageId` ist der Haken für eine Aktivität mit Brevo-messageId (Senden per Klick): dann nur genau diese Mail.
// Lese-Protokoll: Bereich „kontakte“ (Kennung als Fingerabdruck).
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { istKontaktKennung } from '@/lib/kennung';
import { mailStandLesen } from '@/lib/brevo/rueckmeldung-server';
import { leseZugriff } from '@/lib/store/leseprotokoll';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const p = new URL(req.url).searchParams;
  const id = p.get('id') ?? '';
  if (!istKontaktKennung(id)) return NextResponse.json({ ok: false, fehler: 'Unbekannte Kontakt-Kennung.' }, { status: 400 });
  const mid = (p.get('messageId') ?? '').trim();
  if (mid && !/^<?[\x21-\x7e]{1,250}>?$/.test(mid)) return NextResponse.json({ ok: false, fehler: 'Ungültige message-id.' }, { status: 400 });
  try {
    const mails = await mailStandLesen(id, mid || undefined);
    leseZugriff(req, 'kontakte', { ids: [id], anzahl: 1 });
    return NextResponse.json({ ok: true, mails }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[brevo] Mail-Stand nicht lesbar:', e instanceof Error ? e.name : 'Fehler');
    return NextResponse.json({ ok: false, fehler: 'Der Mail-Stand ist gerade nicht lesbar — bitte gleich noch einmal laden.' }, { status: 503 });
  }
}
