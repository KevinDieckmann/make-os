// ─── MAKE OS — Finanz-Grundlage (Bestand) ───────────────────────────────────
// Der Export aus Malins Finanz-Dashboard liegt hier im Original. MAKE OS
// rechnet damit, verändert ihn aber nie — gepflegt wird im Dashboard.
//
// Beim nächsten Stand: den Export erneut als PUT schicken. Der alte Stand
// wird ersetzt, die Ableitung rechnet sich neu. Ein Export mit deutlich
// weniger Positionen als der gespeicherte wird abgelehnt (409) — ein halb
// geladenes Dashboard soll die Grundlage nicht auslöschen.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { loadJson, updateGeschuetzt } from '@/lib/store/local-db';
import { lesen, kennzahlen, monatsBild, kostenNachKategorie, type MalinExport } from '@/lib/make-one/grundlage';
import { zuGross, ZU_GROSS } from '@/lib/zugang/umfang';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';

import { localDay } from '@/lib/zeit';
import { firmenFinanzenGesperrt, nurOperativ } from '@/lib/zugang/operativ';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Business-Zahlen gehören zum Haushalt des Inhabers — wie der Business-Index (26.09.).
const KEIN_HAUSHALT = { ok: false, error: 'Kein Zugang zu den Business-Zahlen — sie gehören zum Haushalt des Inhabers (Einstellungen › Konto).' };

interface Datei { roh: MalinExport; stand: string; geladen: string }

const positionen = (d: Datei | null) =>
  (d?.roh?.s?.invOut?.length ?? 0) + (d?.roh?.p?.bank?.length ?? 0) + (d?.roh?.p?.sch?.length ?? 0);

export async function GET(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_HAUSHALT, { status: 403 });
  const d = await loadJson<Datei>('grundlage');
  if (!d?.roh) {
    return NextResponse.json({ vorhanden: false, hinweis: 'Noch kein Export aus dem Finanz-Dashboard geladen.' });
  }
  const g = lesen(d.roh, d.stand);
  // 24.09.: Privates bleibt draußen. Das Privatkonto (p.bank) und die privaten
  // Schulden (p.sch) aus Malins altem Export gehören in die Haushaltsfinanzen —
  // diese Route liest jedes Konto, auch ohne Haushalt.
  const { privat: _p, schulden: _s, ...business } = g;
  const { schuldenRest: _r, schuldenRateMonat: _m, ...kz } = kennzahlen(g);
  return NextResponse.json({
    vorhanden: true,
    stand: d.stand,
    geladen: d.geladen,
    grundlage: { ...business, privat: [], schulden: [] },
    kennzahlen: { ...kz, schuldenRest: 0, schuldenRateMonat: 0 },
    monate: monatsBild(g),
    kategorien: kostenNachKategorie(g),
  });
}

export async function PUT(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_HAUSHALT, { status: 403 });
  if (zuGross(req, 4000000)) return ZU_GROSS(4000000);
  let body: { roh?: MalinExport; stand?: string };
  try { body = await jsonBegrenzt(req, 4000000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const roh = body.roh;
  if (!roh || typeof roh !== 'object' || (!roh.s?.invOut && !roh.p?.bank)) {
    return NextResponse.json({ ok: false, error: 'Das sieht nicht nach einem Export aus dem Finanz-Dashboard aus (s.invOut/p.bank fehlen).' }, { status: 400 });
  }
  const stand = /^\d{4}-\d{2}-\d{2}$/.test(String(body.stand)) ? String(body.stand) : localDay();
  const neu: Datei = { roh, stand, geladen: new Date().toISOString() };

  const { ok, next } = await updateGeschuetzt<Datei>('grundlage', neu, positionen);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Abgelehnt: der neue Export hat weniger als die Hälfte der bisherigen Positionen.' }, { status: 409 });
  }
  const g = lesen(next.roh, next.stand);
  return NextResponse.json({ ok: true, stand: next.stand, kennzahlen: kennzahlen(g) });
}
