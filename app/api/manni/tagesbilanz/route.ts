// ─── Vision Control › Tagesbilanz am Abend (19.12.): GET ?space=business|privat → { ok, modus, tag, abend, bloecke, satz, weg } ────────────
// Ab 17 Uhr (Berliner Zeit) „Heute erledigt · offen · morgen“ für DIESE Person — gezählt nur, was sie heute getan hat. Nur Haushalt des Inhabers mit
// Person. Die Route filtert SELBST (Vision Control in zwei Modi, lib/manni/modus.ts): `?space=` Pflicht (400), Privat nie für ein Konto „nur Business“
// (403); Business = Aufgaben, CRM-Aktivitäten, Abläufe, Follow-ups des Bereichs · Privat = nur private Aufgaben, Abläufe und Freigaben (keine CRM-Quelle).
// Rein lesend, ohne KI; gelesen an EINER Stelle `tagesbilanzLesen` (lib/manni/tagesbericht-server.ts), Regeln in lib/manni/tagesbericht.ts. Vor 17 Uhr
// liest sie nichts (`abend: false`). Stehen Follow-ups aus der Kartei unter „morgen“, hält das Lese-Protokoll nur ihre Zahl fest.
import { createHash } from 'node:crypto';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { tagesbilanzLesen } from '@/lib/manni/tagesbericht-server';
import { bilanzWegSchluessel } from '@/lib/manni/tagesbericht';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { etagAus, jsonAntwort, unveraendert } from '@/lib/http/json-antwort';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const { ausKartei, ...bilanz } = await tagesbilanzLesen(zugang.person, m.modus);
  if (ausKartei > 0) leseZugriff(req, 'kontakte', { anzahl: ausKartei });
  const daten = { ok: true, ...bilanz, modus: m.modus, weg: bilanzWegSchluessel(zugang.person, bilanz.tag, m.modus) };
  // Die Ruhe fragt höchstens alle fünf Minuten — unverändert → 304 ohne Inhalt. ETag je Person, Modus und Inhalt.
  const etag = etagAus('manni-tagesbilanz', createHash('sha256').update(`${zugang.person}|${m.modus}|${JSON.stringify(daten)}`).digest('base64url').slice(0, 22));
  return unveraendert(req, etag) ?? jsonAntwort(req, daten, etag);
}
