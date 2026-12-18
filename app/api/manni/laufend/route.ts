// ─── Vision Control › „Laufende Aufträge“ (18.12.): GET → { ok, auftraege, weitere, regeln } ──────────────────────────────────────────────
// Die Aufträge, die Manni für DIESE Person an Business-Heads gegeben hat — je Auftrag der Plan in Schritten (gesendet · Plan · Aufträge an
// Mitarbeiter · Bericht) mit Stand je Schritt, dazu die Zahl ihrer eigenen Regeln. Nur Haushalt des Inhabers mit Person, nur Business
// (Middleware: `?space=privat` → 403, ROUTEN_BEREICH), nur eigene Threads, Heads nach der Sicht des Kontos (lib/agenten/sicht.ts). Rein lesend,
// ohne KI. Gelesen an EINER Stelle `auftraegeFuer` (lib/manni/auftraege-anzeige-server.ts), Regeln in lib/manni/auftraege-anzeige.ts.
import { createHash } from 'node:crypto';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { auftraegeFuer } from '@/lib/manni/auftraege-anzeige-server';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const daten = { ok: true, ...(await auftraegeFuer(zugang.person)) };
  // Die rechte Spalte fragt regelmäßig — unverändert → 304 ohne Inhalt. ETag je Person und Inhalt.
  const etag = etagAus('manni-laufend', createHash('sha256').update(`${zugang.person}|${JSON.stringify(daten)}`).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
