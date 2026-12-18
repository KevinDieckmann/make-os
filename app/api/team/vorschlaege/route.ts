// ─── Team-Vorschläge entscheiden (14.11., M8 — lib/crm/team-vorschlaege.ts) ─────────────────────────────────────────────────────────────
//   GET                                          offene und kürzlich entschiedene Vorschläge (mit Name der vorhandenen Person — nur für Inhaber)
//   POST { id, aktion: 'anhaengen' | 'freigeben' | 'verwerfen' }   entscheiden (nur offene; Art. 18 → 409)
// Nur ein Inhaber per eigener Sitzung — Dienstweg 403 (Manni, Takt, Skripte entscheiden nie), Team-Konten 403. Kein Manni-Stapel.
import { NextResponse } from 'next/server';
import { istInhaber, personDerSitzung } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { vorschlaegeLesen, vorschlagEntscheiden, type TeamVorschlagAktion } from '@/lib/crm/team-vorschlaege';
import { kontakteFuerVerarbeitung } from '@/lib/crm/verarbeitung';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler, error: fehler }, { status, headers: { 'Cache-Control': 'no-store' } });
const AKTIONEN: readonly TeamVorschlagAktion[] = ['anhaengen', 'freigeben', 'verwerfen'];

async function inhaberDerSitzung(req: Request): Promise<string | null> {
  const p = personDerSitzung(req);
  return p && (await istInhaber(p)) ? p : null;
}

export async function GET(req: Request) {
  const person = await inhaberDerSitzung(req);
  if (!person) return nein(403, 'Nur ein Inhaber mit eigener Anmeldung.');
  const [liste, kartei] = await Promise.all([vorschlaegeLesen(), kontakteFuerVerarbeitung()]);
  const name = new Map(kartei.map(k => [k.id, `${k.vorname ?? ''} ${k.nachname ?? ''}`.trim() || k.email || '(ohne Namen)']));
  const vorschlaege = liste.map(v => ({ ...v, treffer: name.get(v.trefferId) ?? null }));
  if (vorschlaege.length) leseZugriff(req, 'kontakte', { anzahl: vorschlaege.length });
  return NextResponse.json({ ok: true, vorschlaege }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const person = await inhaberDerSitzung(req);
  if (!person) return nein(403, 'Nur ein Inhaber mit eigener Anmeldung.');
  const bau = bauPruefen(req);
  if (bau) return bau;
  let b: { id?: unknown; aktion?: unknown };
  try { b = await jsonBegrenzt(req, 8_000); } catch (e) { return jsonZuGross(e) ?? nein(400, 'Kein gültiges JSON.'); }
  if (typeof b.id !== 'string' || !/^tv-[a-z0-9-]{1,60}$/.test(b.id)) return nein(400, 'Kennung fehlt.');
  if (!AKTIONEN.includes(b.aktion as TeamVorschlagAktion)) return nein(400, 'aktion: anhaengen, freigeben oder verwerfen.');
  const r = await vorschlagEntscheiden({ id: b.id, aktion: b.aktion as TeamVorschlagAktion, person, wer: werAus(req) });
  if (!r.ok) return nein(r.status ?? 400, r.fehler ?? 'Das ging nicht.');
  return NextResponse.json({ ok: true, vorschlag: r.vorschlag, ...(r.gefuellt ? { gefuellt: r.gefuellt } : {}) }, { headers: { 'Cache-Control': 'no-store' } });
}
