// ─── Vision Control › Instrumente je Modus (18.12., VISION_CONTROL_BAU.md › 1.3): GET ?space=business|privat ──────────────────────────────
// → { ok, modus, instrumente }. Nur Haushalt des Inhabers mit Person; `?space=` ist Pflicht (400), der Modus Privat nie für ein Konto „nur
// Business“ (403). Die Route filtert SELBST:
//   · Privat: die fünf Instrumente der Person (Privat-Score · Routinen heute · Erholung · Haushalt · Familie) — gelesen an EINER Stelle
//     `privatInstrumenteFuer` (lib/manni/instrumente-privat-server.ts), nur über die vorhandenen Rechenstellen. Erholung nur mit der eigenen
//     Art.-9-Einwilligung (a), Haushalt nur mit privatem Finanzzugang — sonst trägt das Instrument den Satz, was fehlt. Es gibt keinen Parameter
//     für eine andere Person.
//   · Business: `instrumente` bleibt leer und `quelle: 'business-index'` — die Business-Instrumente rechnet die Oberfläche wie bisher aus dem
//     Business-Index und den Jahreszielen (lib/manni/instrumente.ts); hier steht in dieser Sicht nie etwas Privates.
// Rein lesend im Rumpf, ohne KI. (Wie /api/scores hält das Rechnen des Privat-Scores einmal am Tag den Tagespunkt im EIGENEN Verlauf fest —
// in lib/scores/server.ts, nicht hier.)
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { nurHaushalt } from '@/lib/zugang/tor';
import { modusDerAnfrage } from '@/lib/manni/modus-server';
import { leseZugriff } from '@/lib/store/leseprotokoll';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const m = await modusDerAnfrage(req, zugang.person);
  if (m.antwort) return m.antwort;
  const kopf = { headers: { 'Cache-Control': 'no-store' } };
  if (m.modus === 'business') return NextResponse.json({ ok: true, modus: 'business', instrumente: [], quelle: 'business-index' }, kopf);
  const { privatInstrumenteFuer } = await import('@/lib/manni/instrumente-privat-server');
  const instrumente = await privatInstrumenteFuer(zugang.person);
  // Lese-Protokoll: die Antwort kann Gesundheit (Erholung, Privat-Score) und Haushaltsfinanzen der Person tragen — nur Bereich und Zahl.
  void leseZugriff(req, 'gesundheit', { betroffen: zugang.person, anzahl: instrumente.filter(i => i.anzeige !== null).length });
  return NextResponse.json({ ok: true, modus: 'privat', instrumente }, kopf);
}
