// ─── Vision Control › „Laufende Aufträge“ (18.12.): GET → { ok, auftraege, weitere, regeln } ──────────────────────────────────────────────
// Die Aufträge, die Manni für DIESE Person an Business-Heads gegeben hat — je Auftrag der Plan in Schritten (gesendet · Plan · Aufträge an
// Mitarbeiter · Bericht) mit Stand je Schritt, dazu die Zahl ihrer eigenen Regeln. Nur Haushalt des Inhabers mit Person. Seit 18.12. in zwei
// Modi (lib/manni/modus.ts): die Route filtert SELBST — `?space=` Pflicht (400), Privat nie für ein Konto „nur Business“ (403); Business = Aufträge
// an Business-Heads + eigene Regeln, Privat = nur Aufträge an Privat-Heads (Regeln gibt es dort nicht). Nur eigene Threads, Heads nach der Sicht
// des Kontos (lib/agenten/sicht.ts). Rein lesend,
// ohne KI. Gelesen an EINER Stelle `auftraegeFuer` (lib/manni/auftraege-anzeige-server.ts), Regeln in lib/manni/auftraege-anzeige.ts.
import { createHash } from 'node:crypto';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { auftraegeFuer } from '@/lib/manni/auftraege-anzeige-server';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const daten = { ok: true, modus: m.modus, ...(await auftraegeFuer(zugang.person, new Date(), m.modus)) };
  // Die rechte Spalte fragt regelmäßig — unverändert → 304 ohne Inhalt. ETag je Person und Inhalt.
  const etag = etagAus('manni-laufend', createHash('sha256').update(`${zugang.person}|${m.modus}|${JSON.stringify(daten)}`).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
