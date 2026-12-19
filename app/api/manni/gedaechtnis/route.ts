// ─── MAKE OS — Manni' Gedächtnis (Route) ───────────────────────────────────
// GET zeigt, was er sich gemerkt hat. DELETE wirft einen Fakt raus. PATCH korrigiert einen Satz (18.12.).
// Bedingung: sofort merken, dafür sichtbar und jederzeit löschbar.

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { korrigiere, lies, vergiss, SATZ_MAX, type FaktArt } from '@/lib/manni/gedaechtnis';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { bereichAus } from '@/lib/manni/bereich';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const p = new URL(req.url).searchParams;
  // Sicht Privat/Business (09.10. spät): `?space=privat|business` → nur Merksätze dieses Bereichs und die neutralen; ohne bzw. `alles` → alle.
  const space = p.get('space');
  if (space && space !== 'alles' && !bereichAus(space)) return NextResponse.json({ ok: false, error: 'space ist privat, business oder alles.' }, { status: 400 });
  // Nach Raum gefiltert: die Liste zeigt nur den eigenen und den gemeinsamen
  // Bestand. Ohne das sähe eine Person in der Oberfläche, was eine andere Manni
  // erzählt hat — obwohl Manni es ihr im Gespräch korrekt verschweigt.
  const fakten = await lies({
    thema: p.get('thema') ?? undefined,
    art: (p.get('art') as FaktArt) ?? undefined,
    raum: zugang.person,
    anzahl: Math.max(1, Math.min(500, Number(p.get('anzahl')) || 200)),
    bereich: bereichAus(space),
  });
  return NextResponse.json({ ok: true, fakten });
}

export async function DELETE(req: Request) {
  // Sicherheitsprüfung 19.12. (N7): Person aus dem Tor (nie ein zweiter Leser), Bau-Kennung wie bei PATCH, gesucht über ALLE eigenen Merksätze
  // (vorher nur die 500 neuesten — ältere ließen sich nicht löschen), „nicht gefunden“ ist 404.
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const alt = bauPruefen(req);
  if (alt) return alt;
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ ok: false, error: 'Keine id.' }, { status: 400 });
  // Nur Fakten des eigenen oder gemeinsamen Raums (26.09.).
  const eigene = await lies({ raum: zugang.person, anzahl: Number.MAX_SAFE_INTEGER });
  if (!eigene.some(f => f.id === id)) return NextResponse.json({ ok: false, error: 'Nicht gefunden.' }, { status: 404 });
  const weg = await vergiss(id);
  return weg ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: 'Nicht gefunden.' }, { status: 404 });
}

/** Korrigieren: `{ id, satz }` — nur Merksätze des eigenen oder gemeinsamen Raums; der alte Satz wird vergessen, der neue steht an seiner Stelle. */
export async function PATCH(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nurHaushalt();
  const alt = bauPruefen(req);
  if (alt) return alt;
  let body: { id?: unknown; satz?: unknown };
  try { body = await jsonBegrenzt(req) as typeof body; } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const id = typeof body.id === 'string' ? body.id : '';
  const satz = typeof body.satz === 'string' ? body.satz.trim() : '';
  if (!id || !satz) return NextResponse.json({ ok: false, error: 'id und satz fehlen.' }, { status: 400 });
  if (satz.length > SATZ_MAX) return NextResponse.json({ ok: false, error: `Der Satz ist länger als ${SATZ_MAX} Zeichen — nichts gespeichert.` }, { status: 413 });
  const eigene = await lies({ raum: zugang.person, anzahl: Number.MAX_SAFE_INTEGER });
  if (!eigene.some(f => f.id === id)) return NextResponse.json({ ok: false, error: 'Nicht gefunden.' }, { status: 404 });
  const fakt = await korrigiere(id, satz);
  return fakt ? NextResponse.json({ ok: true, fakt }) : NextResponse.json({ ok: false, error: 'Nicht gefunden.' }, { status: 404 });
}
