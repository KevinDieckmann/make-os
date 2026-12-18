// ─── Vision Control › Live-Ticker (13.12., F5): GET → { zeilen: TickerZeile[] } ───────────────────────────────────────────────────
// Nur Haushalt des Inhabers mit Person (Sitzung), nur Business (Middleware: `?space=privat` → 403, ROUTEN_BEREICH), Sichtregel der Ereignis-
// stelle je Person (`betrachterFuer` → `ereignisseFuer`). Die Antwort trägt nur Art, Stufe, Zeit und einen Link — keine Namen, keine Inhalte.
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { tickerZeilen } from '@/lib/manni/ticker';
import { createHash } from 'node:crypto';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const [{ betrachterFuer, ereignisseLaden }, { ereignisseFuer }] = await Promise.all([import('@/lib/ereignisse/server'), import('@/lib/ereignisse/typen')]);
  const b = await betrachterFuer(zugang.person);
  if (!b) return nurHaushalt();
  const seit = new Date(Date.now() - 72 * 3600_000).toISOString();
  const bestand = await ereignisseLaden();
  const daten = { zeilen: tickerZeilen(ereignisseFuer(bestand.eintraege, b, { seit, bereich: 'business' })) };
  // Tempo (13.12., T2): die rechte Spalte fragt jede Minute — unverändert → 304 ohne Inhalt. ETag je Person und Inhalt.
  const etag = etagAus('ticker', createHash('sha256').update(`${zugang.person}|${JSON.stringify(daten)}`).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
