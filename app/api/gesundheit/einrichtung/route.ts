// ─── MAKE OS — Gesundheit einrichten: was steht schon? (25.12.) ─────────────────────────────────────────────────────────────────────────────────
// GET → die Lage aller Einstellungen des Bereichs Gesundheit (lib/gesundheit/einrichtung.ts): je Schritt nur fertig/offen/gesperrt und ein kurzer
// Befund ohne Werte. NUR die Person selbst (personStreng, kein ?fuer, Dienstweg 403) — auch bei geteilter Gesundheit nie für andere.

import { NextResponse } from 'next/server';
import { istDienst, personStreng, ohnePerson } from '@/lib/zugang/tor';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { einrichtungLesen } from '@/lib/gesundheit/einrichtung-server';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NUR_SELBST = () => NextResponse.json({ ok: false, error: 'Die Einrichtung der Gesundheit sieht nur die Person selbst — angemeldet, nie über den Dienstweg.' }, { status: 403 });

export async function GET(req: Request) {
  if (istDienst(req)) return NUR_SELBST();
  const person = personStreng(req);
  if (!person) return ohnePerson();
  leseZugriff(req, 'gesundheit', { betroffen: person }); // Lese-Protokoll (Art. 9 — auch ja/nein über eigene Gesundheits-Einstellungen)
  return NextResponse.json({ ok: true, ...(await einrichtungLesen(person)) }, { headers: { 'Cache-Control': 'no-store' } });
}
