// ─── Raum „Reden“ — Maki (30.11., KOMMUNIKATION_PLAN.md › R2/R3) ────────────────────────────────────────────────────────────────────
// POST { aktion: 'einstieg', text } → Maki formuliert einen sanften Einstieg. Nichts wird gespeichert; nur die schreibende Person sieht ihn.
// POST { aktion: 'zusammenfassen', runde } → aus der Abschrift (beide haben zugestimmt, Runde im Abschluss) höchstens je drei Vorschläge
//   (Vereinbarung · Nachfrage · Wertschätzung), Namen pseudonymisiert; danach ist die Abschrift sofort gelöscht. In die Runde kommen sie mit
//   leerer Freigabe — gültig wird nur, was BEIDE freigeben. Kein Urteil, keine Analyse von Ton oder Gefühlen.
// Modell über das KI-Tor (`kiAus(req, ['familie'])`, Bereich „familie“ abschaltbar), `modellSchranke` zuerst. Dienstweg 403.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { istDienst } from '@/lib/zugang/dienst';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { modellSchranke } from '@/lib/zugang/umfang';
import { kiAus } from '@/lib/datenschutz/ki-lauf';
import { aufnahmeGilt } from '@/lib/familie/reden';
import { ladeReden, redenMitglieder, makiVorschlaegeEintragen } from '@/lib/familie/reden-server';
import { abschriftLesen, abschriftLoeschen } from '@/lib/familie/reden-abschrift';
import { einstiegUmformulieren, rundeZusammenfassen } from '@/lib/familie/reden-ki';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (fehler: string, status: number) => NextResponse.json({ ok: false, fehler }, { status });
const AUS = 'Maki ist gerade nicht erreichbar — versucht es später noch einmal.';

export async function POST(req: Request) {
  const gesperrt = modellSchranke(req);
  if (gesperrt) return gesperrt;
  if (istDienst(req)) return nein('Reden ist nur für Menschen.', 403);
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? nein('Reden gibt es nur für Konten mit Haushalt.', 403) : nein('Bitte anmelden.', 401);
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 8_000); } catch (e) { return jsonZuGross(e) ?? nein('Ungültige Anfrage.', 400); }
  const ki = kiAus(req, ['familie']);

  if (b?.aktion === 'einstieg') {
    const text = typeof b.text === 'string' ? b.text.normalize('NFC').trim() : '';
    if (!text) return nein('Schreib erst auf, was du sagen möchtest.', 400);
    if (text.length > 1_500) return nein('Bitte kürzer — höchstens 1.500 Zeichen.', 413);
    const v = await einstiegUmformulieren(text, ki);
    return v ? NextResponse.json({ ok: true, ...v }) : nein(AUS, 503);
  }

  if (b?.aktion === 'zusammenfassen') {
    const id = typeof b.runde === 'string' ? b.runde : '';
    const g = await ladeReden(z.haushalt);
    const r = g.runden.find(x => x.id === id);
    if (!r || !r.personen.includes(z.person)) return nein('Diese Runde gibt es nicht (mehr).', 404);
    if (r.phase !== 'abschluss') return nein('Maki fasst erst zum Abschluss der Runde zusammen.', 409);
    if (!aufnahmeGilt(r)) return nein('Maki hat in dieser Runde nicht zugehört.', 409);
    if (r.aufnahme?.makiAm) return NextResponse.json({ ok: true, schon: true });
    const jetzt = new Date().toISOString();
    const abschrift = await abschriftLesen(z.haushalt, r.id, jetzt);
    if (!abschrift.trim()) return nein('Maki hat nichts gehört, das sich zusammenfassen lässt.', 409);
    const mit = await redenMitglieder(z.haushalt);
    const namen = r.personen.map(p => mit.find(m => m.person === p)?.name ?? '');
    const v = await rundeZusammenfassen(abschrift, namen, { ...ki, anzahl: 1 });
    if (!v) return nein(AUS, 503);
    await makiVorschlaegeEintragen(z.haushalt, r.id, [
      ...v.vereinbarungen.map(text => ({ art: 'vereinbarung' as const, text })),
      ...v.nachfragen.map(text => ({ art: 'nachfrage' as const, text })),
      ...v.wertschaetzung.map(text => ({ art: 'wertschaetzung' as const, text })),
    ], jetzt);
    // Vorschläge sind da → die Abschrift ist weg (Leitplanke: nichts bleibt liegen, was beide nicht freigegeben haben).
    await abschriftLoeschen(z.haushalt, r.id, jetzt);
    return NextResponse.json({ ok: true, anzahl: v.vereinbarungen.length + v.nachfragen.length + v.wertschaetzung.length });
  }

  return nein('Unbekannte Aktion.', 400);
}
