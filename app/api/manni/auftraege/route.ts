// ─── MAKE OS — Aufträge einreihen und ansehen ───────────────────────────────
// GET  Stand und Liste. POST reiht ein — mehrere auf einmal, das ist der Sinn.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltOderSystemlauf, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { reihe, lies, stand, auftraegeFuerBetrachter, type NeuerAuftrag } from '@/lib/manni/auftraege';
import { haushaltFuer, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { modellSchranke } from '@/lib/zugang/umfang';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MAX_JE_AUFRUF = 40;

export async function GET(req: Request) {
  if (!(await imHaushaltOderSystemlauf(req))) return nurHaushalt();
  // Sichtbar sind die eigenen Aufträge und die des Systems (ohne Person) — nie
  // Eingabe und Ergebnis, die für die andere Person liefen (26.09.).
  // Sicherheitsprüfung 09.10.: Systemläufe nur neutral — der Morgen-/Abendlauf, Tageslauf … rechnet für die Inhaberin, ihr Ergebnis ist deren
  // Bericht (stand vorher voll bei jedem Konto im Haushalt); private Systemläufe für „nur Business“ gar nicht (lib/manni/auftraege.ts).
  const person = personStreng(req);
  const [liste, s] = await Promise.all([lies(), stand()]);
  const privat = person ? !!(await haushaltFuer(person).catch(() => null)) : true;
  const { PRIVAT_SYSTEMLAEUFE, neutralerTitel } = await import('@/lib/agenten/laeufe');
  const sicht = auftraegeFuerBetrachter(liste, person, { privat, privatSystem: PRIVAT_SYSTEMLAEUFE, titel: neutralerTitel });
  return NextResponse.json({ ok: true, stand: s, auftraege: sicht.slice(0, 120) });
}

export async function POST(req: Request) {
  if (!(await imHaushaltOderSystemlauf(req))) return nurHaushalt(); // einreihen auch der Systemlauf (Takt, starte_auftraege)
  const schranke = modellSchranke(req); if (schranke) return schranke;
  let body: { auftraege?: NeuerAuftrag[] };
  try { body = await jsonBegrenzt(req); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  // Die Person kommt aus der Sitzung (bzw. dem Dienstkopf), nie aus dem Body —
  // sonst könnte jedes Konto einen Auftrag als jemand anderes einreihen (26.09.).
  const person = personStreng(req) ?? undefined;
  const neue = (Array.isArray(body.auftraege) ? body.auftraege : [])
    .filter(a => a && (a.art === 'werkzeug' || a.art === 'agent') && typeof a.name === 'string')
    .map(a => ({ ...a, person }));
  if (!neue.length) return NextResponse.json({ ok: false, error: 'Keine Aufträge übergeben.' }, { status: 400 });
  // Nie still kürzen (09.10., Takt robust): mehr als 40 auf einmal → abgelehnt (vorher wurde der Rest stumm verworfen).
  if (neue.length > MAX_JE_AUFRUF) return NextResponse.json({ ok: false, error: `Höchstens ${MAX_JE_AUFRUF} Aufträge auf einmal — nichts eingereiht.` }, { status: 413 });
  const { angelegt, schonDa, abgelehnt } = await reihe(neue);
  if (abgelehnt) return NextResponse.json({ ok: false, error: 'Die Warteschlange ist voll — nicht alle Aufträge eingereiht. Head of IT prüfen.', angelegt: angelegt.length, schonDa, abgelehnt, ids: angelegt.map(a => a.id) }, { status: 413 });
  return NextResponse.json({ ok: true, angelegt: angelegt.length, schonDa, ids: angelegt.map(a => a.id) });
}
