// ─── Haushaltsfinanzen: lesen und einzeln ändern ────────────────────────────
// GET   → der ganze Haushalt der anfragenden Person (Stamm, Buchungen,
//         Schulden, Belege, Planwerte, Meta). Ohne Haushalt am Konto: 403.
// PATCH { teil, ops } → Einzeländerungen mit Stand-Prüfung (409 bei Konflikt).
//
// Massenänderungen (Import, Regel rückwirkend, Fixkosten je Empfänger)
// laufen über /api/haushalt/aktion — mit Vorschau.

import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { jsonAntwort, unveraendert, etagAus } from '@/lib/http/json-antwort';
import { speicherStand } from '@/lib/store/local-db';
import { haushaltVon, KEIN_ZUGANG } from '@/lib/finanzen/haushalt/zugriff';
import { ladeHaushalt, patchen, type Op, speicherName } from '@/lib/finanzen/haushalt/speicher';
import { belegAufgabenAbgleichen } from '@/lib/finanzen/haushalt/aufgaben';
import { faelligeZeilen } from '@/lib/finanzen/haushalt/manni';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { ladeKonten } from '@/lib/zugang/konten';
import { altsystemFuer } from '@/lib/finanzen/haushalt/altsystem';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Höchstens so viele Einzeländerungen je Aufruf — darüber 413 (nie gekürzt). */
const OPS_MAX = 200;
const TEILE = ['buchungen', 'schulden', 'belege', 'plan', 'konten', 'kategorien', 'regeln'] as const;

export async function GET(req: Request) {
  const z = await haushaltVon(req);
  if (!z) return NextResponse.json(KEIN_ZUGANG, { status: 403 });
  // Nur fragen, ob es einen Zugang gibt — ohne die Daten zu laden.
  const nur = new URL(req.url).searchParams.get('nur');
  if (nur === 'zugang') return NextResponse.json({ ok: true, haushalt: z.haushalt });
  leseZugriff(req, 'haushalt'); // Lese-Protokoll (05.10.) — Buchungen, Belege, Schulden, Plan
  // Für die Heute-Seite: nur, was ansteht — Raten, Rechnungen, fehlender Kontoauszug.
  if (nur === 'signale') {
    const h = await ladeHaushalt(z.haushalt);
    return NextResponse.json({ ok: true, punkte: h.buchungen.length ? faelligeZeilen(h) : [], leer: !h.buchungen.length });
  }
  // Tempo (27.09.): der ganze Haushalt (≈1 MB) ging alle 20 s ungepackt raus — jetzt ETag aus den fünf Beständen, 304 wenn nichts neu ist, gepackt.
  const etag = etagAus('hh', await speicherStand([...(['buchungen', 'stamm', 'schulden', 'belege', 'plan'] as Parameters<typeof speicherName>[0][]).map(t => speicherName(t, z.haushalt)), 'konten']), z.haushalt, z.person);
  const gleich = unveraendert(req, etag);
  if (gleich) return gleich;
  const h = await ladeHaushalt(z.haushalt);
  // Wer im Haushalt ist (Vornamen) — für „Inhaber“ an den Haushalts-Konten statt fester Namen im Code (ONBOARDING_PLAN.md › L8, 09.10.).
  const personen = Array.from(new Set((await ladeKonten()).konten.filter(k => k.haushalt === z.haushalt).map(k => k.name.trim().split(/\s+/)[0]).filter(Boolean)));
  // Rundgang 09.10. (Plattform-Regel): die Übernahme aus einem Altsystem bietet die Seite NUR an, wenn der Server eines kennt — sonst
  // der normale Leerzustand (Konto anlegen, Kontoauszug einlesen). Entschieden hier, nicht in der Oberfläche.
  const altsystem = await altsystemFuer(z.haushalt, h.meta);
  return jsonAntwort(req, { ok: true, haushalt: z.haushalt, person: z.person, personen, altsystem, ...h }, etag);
}

export async function PATCH(req: Request) {
  const z = await haushaltVon(req);
  if (!z) return NextResponse.json(KEIN_ZUGANG, { status: 403 });
  const bau = bauPruefen(req); if (bau) return bau;
  let b: { teil?: unknown; ops?: unknown };
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }
  const teil = TEILE.find(t => t === b.teil);
  if (!teil) return NextResponse.json({ ok: false, fehler: 'Unbekannter Teil.' }, { status: 400 });
  if (!Array.isArray(b.ops) || !b.ops.length) return NextResponse.json({ ok: false, fehler: 'Keine Änderungen.' }, { status: 400 });
  // Nie still kürzen (29.11., Go-live privat): mehr als OPS_MAX Schritte → 413 mit Text, nichts gespeichert.
  if (b.ops.length > OPS_MAX) return NextResponse.json({ ok: false, fehler: `Zu viele Änderungen auf einmal (höchstens ${OPS_MAX}). Nichts gespeichert.` }, { status: 413 });
  const ops = (b.ops as Op[]).filter(o => o && (o.op === 'upsert' || o.op === 'delete'));
  // Wer anlegt, steht dabei — nicht, was der Browser behauptet.
  if (teil === 'buchungen') for (const o of ops) if (o.op === 'upsert' && o.eintrag && !o.eintrag.id) o.eintrag.erfasst_von = z.person;
  let e: Awaited<ReturnType<typeof patchen>>;
  try { e = await patchen(z.haushalt, teil, ops); }
  catch (err) {
    // Nie wieder ein 500 ohne JSON (27.09.): die Oberfläche braucht einen Text, den sie zeigen kann.
    console.error('[haushalt PATCH]', teil, err instanceof Error ? err.message : err);
    return NextResponse.json({ ok: false, fehler: 'Nicht gespeichert — unerwarteter Fehler beim Schreiben.' }, { status: 500 });
  }
  if (e.ok && teil === 'belege') await belegAufgabenAbgleichen(z.haushalt).catch(() => null);
  return NextResponse.json(e, { status: e.ok ? 200 : e.status });
}
