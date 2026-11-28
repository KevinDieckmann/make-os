// ─── „Euer Start“ — geführter Paar-Einstieg (28.11., nur Instanz-Art „privat“) ────────────────────────────────────────────────
// GET  → Stand der fünf Schritte für die Person (aus IHRER Sicht des Familien-Bestands), Ritual-Vorschläge, ob sie einladen darf.
// POST → { aktion: 'haken', schritt: 'rituale' } | { aktion: 'ausblenden' } | { aktion: 'einblenden' } — nur Zeitpunkte im eigenen Bestand.
// Rituale, Date-Rhythmus, Funktionen und Tagesfrage schreibt die Karte über die VORHANDENEN Wege (PATCH /api/familie), die Einladung über
// /api/konto/einladen. Nur Haushaltsmitglieder (haushaltVon); in jeder anderen Instanz-Art 404 (nach der Zugangsprüfung).

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { instanzArt } from '@/lib/instanz/art';
import { ladeKonten } from '@/lib/zugang/konten';
import { istWirksamerInhaber } from '@/lib/zugang/inhaber';
import { ladeFamilie } from '@/lib/familie/speicher';
import { familieFuerPerson } from '@/lib/familie/logik';
import { startStand, RITUAL_VORSCHLAEGE, RITUALE_MIN, RITUALE_MAX } from '@/lib/familie/paar-start';
import { ladeStart, startSchreiben, partnerLage } from '@/lib/familie/paar-start-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = () => NextResponse.json({ ok: false, fehler: 'Den Start zu zweit gibt es nur für Konten mit Haushalt.' }, { status: 403 });
const NICHT_HIER = () => NextResponse.json({ ok: false, fehler: 'Nicht in dieser Instanz.' }, { status: 404 });

async function antwort(haushalt: string, person: string) {
  const [f, haken, partner, konten] = await Promise.all([ladeFamilie(haushalt), ladeStart(haushalt), partnerLage(haushalt), ladeKonten()]);
  const s = familieFuerPerson(f, person);
  return NextResponse.json({
    ok: true,
    stand: startStand(s, person, partner, haken, instanzArt()),
    vorschlaege: RITUAL_VORSCHLAEGE, min: RITUALE_MIN, max: RITUALE_MAX,
    darfEinladen: istWirksamerInhaber(konten, person),
  });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN() : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  if (instanzArt() !== 'privat') return NICHT_HIER();
  return antwort(z.haushalt, z.person);
}

export async function POST(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN() : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  if (instanzArt() !== 'privat') return NICHT_HIER();
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 4_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  const jetzt = new Date().toISOString();
  if (b.aktion === 'haken' && b.schritt === 'rituale') await startSchreiben(z.haushalt, h => ({ ...h, rituale: h.rituale ?? jetzt }));
  else if (b.aktion === 'ausblenden') await startSchreiben(z.haushalt, h => ({ ...h, ausgeblendet: jetzt }));
  else if (b.aktion === 'einblenden') await startSchreiben(z.haushalt, h => { const n = { ...h }; delete n.ausgeblendet; return n; });
  else return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
  return antwort(z.haushalt, z.person);
}
