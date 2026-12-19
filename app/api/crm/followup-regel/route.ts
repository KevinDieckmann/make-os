// ─── Markttraktion · Follow-up-Regeln (19.12.2026) ──────────────────────────────────────────────────────────────────────────────────
// Dokumentierte Ausnahme von der Eisernen Regel 3 (lib/crm/followup-regel.ts): eine Regel mit vorab freigegebenem Text sendet am Stichtag von selbst.
// GET  → { schalter: { an }, darfSchalten, regeln: [...] } — NUR die eigenen Regeln der Person (Kennungen, Daten, Zustände, eigener Betreff; nie
//        Mailtext, nie eine Adresse, nie die Regeln einer anderen Person); `?kontakt=c-…` grenzt ein, `?alle=1` zeigt auch beendete.
// POST { aktion: 'abbrechen', id }      → die eigene Regel abbrechen (bis zum Senden jederzeit; auch über den Dienstweg MIT Person — die sichere Richtung)
//      { aktion: 'schalter', an: bool } → Schalter der Instanz „Automatische Follow-ups“ (Vorgabe AUS): nur ein Inhaber aus seiner Sitzung, Dienstweg 403.
// Angelegt wird eine Regel NIE hier, sondern nur über die Karte im Freigabe-Stapel (Klick der Person, lib/manni/followup-regel-werkzeuge.ts);
// gesendet wird nur vom Takt (lib/crm/followup-regel-server.ts `regelStufeAbarbeiten`).

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, istInhaber } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt, nurDerInhaber } from '@/lib/zugang/tor';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { istKontaktKennung } from '@/lib/kennung';
import { regelAbbrechen, regelnLageFuer, schalterLesen, schalterSetzen } from '@/lib/crm/followup-regel-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const url = new URL(req.url);
  const kontakt = url.searchParams.get('kontakt') ?? '';
  if (kontakt && !istKontaktKennung(kontakt)) return NextResponse.json({ ok: false, fehler: 'kontakt ist keine Kontakt-Kennung.' }, { status: 400 });
  const [regeln, schalter, inhaber] = await Promise.all([
    regelnLageFuer(zugang.person, { ...(kontakt ? { kontaktId: kontakt } : {}), nurAktiv: url.searchParams.get('alle') !== '1' }),
    schalterLesen().then(s => s.an, () => false),
    istInhaber(zugang.person).catch(() => false),
  ]);
  return NextResponse.json({ ok: true, schalter: { an: schalter }, darfSchalten: inhaber && !zugang.dienst, regeln });
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  let b: { aktion?: unknown; id?: unknown; an?: unknown };
  try { b = await jsonBegrenzt(req, 8 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }

  if (b.aktion === 'abbrechen') {
    const r = await regelAbbrechen(zugang.person, b.id);
    if (!r.ok) return NextResponse.json({ ok: false, fehler: r.fehler }, { status: r.status });
    return NextResponse.json({ ok: true, regel: r.lage, ...(r.schon ? { schonBeendet: true } : {}) });
  }

  if (b.aktion === 'schalter') {
    // Der Schalter erlaubt automatischen Versand — ihn setzt nur ein Inhaber von Hand, nie ein Dienstaufruf (Manni, Takt, Kanal).
    if (zugang.dienst) return NextResponse.json({ ok: false, fehler: 'Automatische Follow-ups schaltet nur ein Inhaber selbst in seiner Sitzung — nicht über den Dienstweg.' }, { status: 403 });
    if (!(await istInhaber(zugang.person).catch(() => false))) return nurDerInhaber();
    if (typeof b.an !== 'boolean') return NextResponse.json({ ok: false, fehler: 'an ist true oder false.' }, { status: 400 });
    const s = await schalterSetzen(b.an, zugang.person);
    return NextResponse.json({ ok: true, schalter: s });
  }
  return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion (abbrechen · schalter).' }, { status: 400 });
}
