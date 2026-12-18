// ─── Vision Control › Live-Ticker (13.12., F5): GET → { zeilen: TickerZeile[] } ───────────────────────────────────────────────────
// Nur Haushalt des Inhabers mit Person (Sitzung), Sichtregel der Ereignisstelle je Person (`betrachterFuer` → `ereignisseFuer`). Seit 18.12. in
// zwei Modi (lib/manni/modus.ts): die Route filtert SELBST — `?space=` Pflicht (400), Privat nie für ein Konto „nur Business“ (403); die Zeilen
// tragen nur Ereignisse GENAU dieses Bereichs (`tickerZeilen(…, modus)`), nie eines ohne Bereich oder des anderen. Die Antwort trägt nur Art,
// Stufe, Zeit und einen Link — keine Namen, keine Inhalte; `leer` ist der ehrliche Satz für den Leerzustand.
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { tickerZeilen, TICKER_LEER } from '@/lib/manni/ticker';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { createHash } from 'node:crypto';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const [{ betrachterFuer, ereignisseLaden }, { ereignisseFuer }] = await Promise.all([import('@/lib/ereignisse/server'), import('@/lib/ereignisse/typen')]);
  const b = await betrachterFuer(zugang.person);
  if (!b) return nurHaushalt();
  const seit = new Date(Date.now() - 72 * 3600_000).toISOString();
  const bestand = await ereignisseLaden();
  const daten = { modus: m.modus, zeilen: tickerZeilen(ereignisseFuer(bestand.eintraege, b, { seit, bereich: m.modus }), 20, m.modus), leer: TICKER_LEER[m.modus] };
  // Tempo (13.12., T2): die rechte Spalte fragt jede Minute — unverändert → 304 ohne Inhalt. ETag je Person und Inhalt.
  const etag = etagAus('ticker', createHash('sha256').update(`${zugang.person}|${m.modus}|${JSON.stringify(daten)}`).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
