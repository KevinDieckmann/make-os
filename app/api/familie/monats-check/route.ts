// ─── Monats-Check-up zu zweit „Wie geht es uns?“ — Schnittstelle (28.11.) ────
// GET  → laufender Monat + Verlauf (12) in der Sicht der Person (Antworten der anderen erst nach den eigenen), Fragen, ruhiger Satz.
// POST → { antworten: { gut?, danke?, wunsch?, thema? } } für den laufenden Monat (ersetzt die eigenen).
// Nur Haushaltsmitglieder (haushaltVon, streng), ohne Haushalt 403, ohne Sitzung 401.

import { NextResponse } from 'next/server';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ladeKonten } from '@/lib/zugang/konten';
import { ladeMonatsCheck, monatsCheckSchreiben } from '@/lib/familie/monats-check-server';
import { monatsCheckFuerPerson, monatsSatz, antwortenSaeubern, MonatsCheckFehler, FRAGEN, FRAGE_TEXT, HILFE_SATZ, type MonatsCheck } from '@/lib/familie/monats-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const kein = (req: Request) => personStreng(req)
  ? NextResponse.json({ ok: false, fehler: 'Den Monats-Check gibt es nur für Konten mit Haushalt.' }, { status: 403 })
  : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });

async function antwort(c: MonatsCheck, person: string, haushalt: string) {
  const konten = (await ladeKonten()).konten;
  const mit = konten.filter(k => k.haushalt === haushalt).map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
  const name = (p: string) => mit.find(m => m.person === p)?.name ?? 'Dein Gegenüber';
  const monat = heuteBerlin().slice(0, 7);
  const monate = monatsCheckFuerPerson(c, person);
  const jetzt = monate.find(m => m.monat === monat) ?? { monat, eintraege: [] };
  return NextResponse.json({
    ok: true, person, mitglieder: mit, monat, jetzt,
    satz: monatsSatz(jetzt, person, name), hilfe: HILFE_SATZ,
    fragen: FRAGEN.map(id => ({ id, text: FRAGE_TEXT[id] })),
    verlauf: monate.filter(m => m.monat !== monat).reverse(),
  });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  return antwort(await ladeMonatsCheck(z.haushalt), z.person, z.haushalt);
}

export async function POST(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return kein(req);
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 12_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    const neu = await monatsCheckSchreiben(z.haushalt, { monat: heuteBerlin().slice(0, 7), antworten: antwortenSaeubern(b.antworten) }, z.person);
    return antwort(neu, z.person, z.haushalt);
  } catch (e) {
    if (e instanceof MonatsCheckFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}
