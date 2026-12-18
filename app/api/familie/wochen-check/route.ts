// ─── Wochen-Check zu zweit — Schnittstelle (28.11.) ─────────────────────────
// GET  → letzte 12 Wochen in der Sicht der Person (andere erst nach dem eigenen Eintrag, Gesundheit/Sport nur geteilt) + Makis Sätze.
// POST → { werte: { gesundheit?, sport?, routinen?, beziehung? } (1–5), wunsch?, dank? } für die laufende Woche (ersetzt den eigenen).
//        Gesundheit/Sport speichert nur, wer der Verarbeitung (a) zugestimmt hat — sonst fallen sie weg (Antwort `ohneGesundheit`).
// Nur Haushaltsmitglieder (haushaltVon, streng), Dienstweg ohne Person → 401.

import { NextResponse } from 'next/server';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { heuteBerlin } from '@/lib/finanzen/haushalt/monat';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ladeKonten } from '@/lib/zugang/konten';
import { teilenErlaubt } from '@/lib/zugang/konto-sicht';
import { gesundheitVerarbeitungErlaubt } from '@/lib/datenschutz/gesundheit-einwilligung';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { wocheVon } from '@/lib/familie/spiele';
import { ladeCheck, checkSchreiben } from '@/lib/familie/wochen-check-server';
import { checkFuerPerson, makiSaetze, werteSaeubern, CheckFehler, type WochenCheck } from '@/lib/familie/wochen-check';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN = NextResponse.json({ ok: false, fehler: 'Den Wochen-Check gibt es nur für Konten mit Haushalt.' }, { status: 403 });

async function antwort(req: Request, c: WochenCheck, person: string, haushalt: string, extra: Record<string, unknown> = {}) {
  const konten = (await ladeKonten()).konten;
  const mit = konten.filter(k => k.haushalt === haushalt).map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
  const name = (p: string) => mit.find(m => m.person === p)?.name ?? 'Dein Gegenüber';
  // Teilt p seine Gesundheit mit mir? (gleiche Regel wie `darfGesundheitSehen`, lib/manni/raum.ts)
  const teilt = (p: string) => { const k = konten.find(x => x.speicher === p); return !!k && k.teilt.gesundheit.includes(person) && teilenErlaubt(konten, p, person, 'gesundheit'); };
  const woche = wocheVon(heuteBerlin());
  const wochen = checkFuerPerson(c, person, teilt);
  const jetzt = wochen.find(w => w.woche === woche) ?? { woche, eintraege: [] };
  const vor = wochen.filter(w => w.woche < woche).at(-1);
  const fremdeGesundheit = jetzt.eintraege.some(e => e.person !== person && e.werte && ('gesundheit' in e.werte || 'sport' in e.werte));
  if (fremdeGesundheit) leseZugriff(req, 'gesundheit', { anzahl: 1 });
  return NextResponse.json({
    ok: true, person, mitglieder: mit, woche,
    jetzt, maki: makiSaetze(jetzt, person, name, vor),
    verlauf: wochen.reverse().slice(0, 12),
    gesundheitErlaubt: await gesundheitVerarbeitungErlaubt(person),
    ...extra,
  });
}

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  return antwort(req, await ladeCheck(z.haushalt), z.person, z.haushalt);
}

export async function POST(req: Request) {
  const z = await haushaltVon(req);
  if (!z?.haushalt) return z ? KEIN : NextResponse.json({ ok: false, fehler: 'Bitte anmelden.' }, { status: 401 });
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 8_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Ungültige Anfrage.' }, { status: 400 }); }
  try {
    const mitGesundheit = await gesundheitVerarbeitungErlaubt(z.person);
    const roh = (b.werte && typeof b.werte === 'object' ? b.werte : {}) as Record<string, unknown>;
    const werte = werteSaeubern(roh, mitGesundheit);
    const ohneGesundheit = !mitGesundheit && (roh.gesundheit != null || roh.sport != null);
    const neu = await checkSchreiben(z.haushalt, { woche: wocheVon(heuteBerlin()), werte, wunsch: b.wunsch, dank: b.dank }, z.person);
    return antwort(req, neu, z.person, z.haushalt, ohneGesundheit ? { ohneGesundheit: true } : {});
  } catch (e) {
    if (e instanceof CheckFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
    throw e;
  }
}
