// ─── Vision Control › Morgen-Briefing über der Welt (18.12., Paket B1; lib/welt-briefing) ───────────────────────────────────────────────────
// GET  ?space=business|privat → { ok, modus, kapitel, geholt, quellen, eigeneQuellen, fehler, ki, gesehenHeute, darfHolen, inhaber } — nur LESEN des
//      zuletzt geholten Stands (kein Netz im Seitenpfad), ETag. Weltnachrichten in beiden Modi; „Dein Tag“ holt die Oberfläche aus /api/heute/briefing.
// POST { aktion: 'gesehen' }  → merkt den Berliner Tag für die Person der Sitzung (Dienstweg 403).
//      { aktion: 'holen' }    → holt jetzt (Klick „Neu holen“), frühestens 10 Minuten nach dem letzten Abruf (429).
//      { aktion: 'quellen', quellen } → eigene Feed-Liste der Instanz (nur Inhaber; leer = Vorgabe ab Werk).
// Tor: Haushalt des Inhabers mit Person; `?space=` über `modusDerAnfrage` (Konto „nur Business“ bekommt Privat nie).

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt, istInhaber, nurDerInhaber } from '@/lib/zugang/tor';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { briefingHolen, briefingLesen, gesehenHeute, gesehenMerken, holenErlaubt, holenReservieren, quellenSetzen } from '@/lib/welt-briefing/server';
import { modellSchranke } from '@/lib/zugang/umfang';
import { quellenPruefen } from '@/lib/welt-briefing/kapitel';
import { kiKennzeichen } from '@/lib/datenschutz/ki-kennzeichnung';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const [b, gesehen, inhaber] = await Promise.all([briefingLesen(), gesehenHeute(zugang.person), istInhaber(zugang.person).catch(() => false)]);
  const etag = etagAus('welt', m.modus, b.geholt ?? '-', String(b.quellen.length), b.eigeneQuellen ? 'e' : 'v', gesehen ? 'g' : 'n', inhaber ? 'i' : 'p');
  const nicht = unveraendert(req, etag);
  if (nicht) return nicht;
  return jsonAntwort(req, {
    ok: true, modus: m.modus, kapitel: b.kapitel, geholt: b.geholt, quellen: b.quellen, eigeneQuellen: b.eigeneQuellen, fehler: b.fehler,
    gesehenHeute: gesehen, darfHolen: holenErlaubt(b.geholt ?? undefined), inhaber, ...(b.ki ? { ki: kiKennzeichen() } : {}),
  }, etag);
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  if (zugang.dienst) return NextResponse.json({ ok: false, error: 'Nur aus der eigenen Sitzung.' }, { status: 403 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: { aktion?: unknown; quellen?: unknown };
  try { body = await jsonBegrenzt(req, 64 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Ungültiger Körper.' }, { status: 400 }); }

  if (body.aktion === 'gesehen') return NextResponse.json({ ok: true, tag: await gesehenMerken(zugang.person) });

  if (body.aktion === 'holen') {
    // 19.12. (Prüfung): Modellaufruf nur über die Schranke, Abruf reserviert (nie doppelt), KI-Etikett mit der Person des Klicks.
    const schranke = modellSchranke(req); if (schranke) return schranke;
    if (!(await holenReservieren())) return NextResponse.json({ ok: false, error: 'Gerade erst geholt — in ein paar Minuten wieder.' }, { status: 429 });
    const r = await briefingHolen({ person: zugang.person });
    return NextResponse.json({ ok: true, ...r });
  }

  if (body.aktion === 'quellen') {
    if (!(await istInhaber(zugang.person))) return nurDerInhaber();
    const p = quellenPruefen(body.quellen);
    if (!p.ok) return NextResponse.json({ ok: false, error: p.fehler }, { status: p.status });
    return NextResponse.json({ ok: true, quellen: await quellenSetzen(p.quellen) });
  }
  return NextResponse.json({ ok: false, error: 'aktion ist gesehen, holen oder quellen.' }, { status: 400 });
}
