// ─── MAKE OS — Sport (Hyrox · Running · Gym · Erholung), je Person ──────────
// GET  → der eigene Stand + Vitalwerte der letzten 14 Tage (zum Vorbelegen der
//        Erholung) + Bibliothek (Übungen, Vorlagen). ETag aus dem Speicherstand.
// PUT  { ops } → kleine Schritte (lib/sport/modell.ts wendeAn) in EINER Sperre —
//        zu zweit am Handy überschreibt so niemand den anderen.
// Zugang: nur die angemeldete Person (Sitzung → x-make-user; Dienstweg nennt die
// Person). Schreiben NUR die eigene Person. Lesen einer anderen Person (09.10., Wunsch der
// trainierenden Person: „Teilen mit dem Partner“) nur mit `?fuer=` UND wenn sie ihre Gesundheit
// mit der anfragenden Person teilt (`darfGesundheitSehen`, dasselbe Tor wie Gesundheit › Heute) —
// dann schreibgeschützt (`nurLesen`), mit Lese-Protokoll. Ohne Teilen → 403.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { loadJson, updateJson, speicherStand } from '@/lib/store/local-db';
import { jsonAntwort, unveraendert, etagAus } from '@/lib/http/json-antwort';
import { speicherFuer, darfGesundheitSehen } from '@/lib/manni/raum';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { zuGross, ZU_GROSS } from '@/lib/zugang/umfang';
import { localDay } from '@/lib/zeit';
import { saeubere, wendeAn, type Op, type SportStand } from '@/lib/sport/modell';
import { UEBUNGEN, VORLAGEN } from '@/lib/sport/gym';
import { tagPlus } from '@/lib/sport/pace';
import type { VitalsLog } from '@/lib/vitals';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { gesundheitSchreibSperre } from '@/lib/datenschutz/gesundheit-einwilligung';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEINE_PERSON = NextResponse.json({ ok: false, error: 'Bitte anmelden — Sport ist persönlich.' }, { status: 401 });
const MAX_OPS = 100;

export interface VitalTag { schlafH?: number; hrv?: number; ruhepuls?: number; recovery?: number }

/** Die Vitalwerte der Person (WHOOP oder Morgen-Check) der letzten 28 Tage — nur die, die es gibt. */
async function vitalsFuer(person: string, heute: string): Promise<Record<string, VitalTag>> {
  const log = (await loadJson<VitalsLog>(speicherFuer('vitals', person))) ?? {};
  const ab = tagPlus(heute, -28); // 28 Tage (09.10.): Bezug für die Entlastungs-Regel (lib/sport/entlastung.ts, 14 Tage vor dem Fenster)
  const r: Record<string, VitalTag> = {};
  for (const [tag, v] of Object.entries(log)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || tag < ab || tag > heute || !v) continue;
    const t: VitalTag = {};
    if (typeof v.sleep === 'number' && v.sleep > 0) t.schlafH = Math.round(v.sleep * 10) / 10;
    if (typeof v.hrv === 'number' && v.hrv > 0) t.hrv = Math.round(v.hrv);
    if (typeof v.rhr === 'number' && v.rhr > 0) t.ruhepuls = Math.round(v.rhr);
    if (typeof v.rec === 'number' && v.rec > 0) t.recovery = Math.round(v.rec);
    if (Object.keys(t).length) r[tag] = t;
  }
  return r;
}

export async function GET(req: Request) {
  const ich = personStreng(req);
  if (!ich) return KEINE_PERSON;
  const fuer = new URL(req.url).searchParams.get('fuer');
  const person = fuer && /^[a-z0-9-]{1,40}$/.test(fuer) ? fuer : ich;
  if (person !== ich && !(await darfGesundheitSehen(req, person))) return NextResponse.json({ ok: false, error: 'Diese Person teilt ihre Gesundheit nicht mit dir.' }, { status: 403 });
  leseZugriff(req, 'gesundheit', { betroffen: person }); // Lese-Protokoll (Art. 9: Sport mit Körperwerten, 05.10.)
  const heute = localDay();
  const namen = [speicherFuer('sport', person), speicherFuer('vitals', person)];
  const etag = etagAus('sport', await speicherStand(namen), heute, person, ich);
  const gleich = unveraendert(req, etag);
  if (gleich) return gleich;
  const stand = saeubere(await loadJson<unknown>(namen[0]));
  return jsonAntwort(req, { ok: true, ich, ...(person !== ich ? { fuer: person, nurLesen: true } : {}), heute, stand, vitals: await vitalsFuer(person, heute), bibliothek: { uebungen: UEBUNGEN, vorlagen: VORLAGEN } }, etag);
}

export async function PUT(req: Request) {
  const person = personStreng(req);
  if (!person) return KEINE_PERSON;
  const bau = bauPruefen(req); if (bau) return bau;
  // Art. 9 (05.10.): erfasst wird nur mit Einwilligung (a) der Person (Bestand: wie bisher, bis sie erklärt).
  { const sperre = await gesundheitSchreibSperre(person); if (sperre) return sperre; }
  if (zuGross(req, 1_000_000)) return ZU_GROSS(1_000_000);
  let body: { ops?: unknown };
  try { body = await jsonBegrenzt(req, 1_000_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  // Nie still kürzen (29.11., Go-live privat): mehr als MAX_OPS Schritte → 413 mit Text, nichts gespeichert.
  const ops = Array.isArray(body.ops) ? (body.ops as Op[]) : [];
  if (ops.length > MAX_OPS) return NextResponse.json({ ok: false, error: `Zu viele Änderungen auf einmal (höchstens ${MAX_OPS}). Nichts gespeichert.` }, { status: 413 });
  if (!ops.length) return NextResponse.json({ ok: false, error: 'Keine Änderungen.' }, { status: 400 });
  let fehler: string | null = null;
  const stand = await updateJson<SportStand>(speicherFuer('sport', person), aktuell => {
    let s = saeubere(aktuell);
    try { for (const op of ops) s = wendeAn(s, op); }
    catch (e) { fehler = e instanceof Error ? e.message : 'Schritt nicht möglich.'; return saeubere(aktuell); }
    return s;
  });
  if (fehler) return NextResponse.json({ ok: false, error: fehler }, { status: 400 });
  return NextResponse.json({ ok: true, stand });
}
