// ─── MAKE OS — Controlling-Zustand persistieren (lokal) ─────────────────────
import { mitEroeffnung, geltendeLaden } from '@/lib/business/eroeffnung-server';
import { controllingNullpunkt } from '@/lib/business/eroeffnung';
import { ladeControlling } from '@/lib/finanzen/controlling-server';
import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { schwellen } from '@/lib/schwellen';
import { geschaeftsKasse, DEFAULT_FINANCE, type FinanceState, type MonthRow } from '@/lib/make-one/finance-data';
import { runwayDesIndex } from '@/lib/business/fuer-chef';
import { wendeAn, type ListenOp } from '@/lib/sync';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { werAus, protokolliereBestand } from '@/lib/store/aenderungsprotokoll';
import { firmenFinanzenGesperrt, nurOperativ } from '@/lib/zugang/operativ';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Business-Zahlen gehören zum Haushalt des Inhabers — wie der Business-Index (26.09.).
const KEIN_HAUSHALT = { ok: false, error: 'Kein Zugang zu den Business-Zahlen — sie gehören zum Haushalt des Inhabers (Einstellungen › Konto).' };

export async function GET(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_HAUSHALT, { status: 403 });
  // 0-Punkt (05.10.) EINMAL geladen: Kasse aus den Konten ab der Eröffnung, und (17.10., L2 R2) dieselben Controlling-Monate wie der
  // Business-Index — Abschlüsse vor dem Stichtag zählen nicht, Monate vor dem 0-Punkt auch nicht (`ladeControlling`).
  const geltende = await geltendeLaden();
  const [state, plan, grenzen] = await Promise.all([
    // Eine Wahrheit (26.09.): liegt ein Monatsabschluss (je Firma, Business-Index) vor, gilt er — die hier gepflegten Monate sind nur noch
    // Rückfall. So zählt derselbe Umsatz nicht doppelt. Seit 17.10. an EINER Stelle (`ladeControlling` → `mitAbschluessen`, auch für Head of
    // Finance, Manni und Schilde) und nur Abschlüsse der Business-Gesellschaften (die Selbstständigkeit gehört zu Privat).
    ladeControlling(geltende),
    loadJson<{ firmen?: { id: string; kontostand?: number | null; stand?: string | null }[] }>('finanzplan').then(f => (f ? mitEroeffnung(f, geltende) : f)),
    schwellen(),
  ]);
  // Monate vor dem 0-Punkt (JJJJ-MM) — die Seite zeigt sie gesperrt („vor dem 0-Punkt“), damit keine Eingabe dort einen archivierten Wert überschreibt.
  const nullpunkt = controllingNullpunkt(geltende).abMonat;
  // EINE Runway (17.10., Abnahme 3 · B1): die Zahl des Business-Index (Gesamt) — Kasse der Business-Konten ÷ Ø Netto-Verbrauch der
  // letzten drei abgeschlossenen Monate (lib/finanzen/runway.ts). Dieselbe für jede Person im Haushalt, auch ein Konto „nur Business“.
  const runwayIst = await runwayDesIndex().catch(() => null);
  // Die Kasse kommt aus den Firmenkonten; `state.cash` bleibt nur Rückfall.
  return NextResponse.json({ state, kasse: geschaeftsKasse(plan?.firmen, state?.cash), runway: { rot: grenzen.runwayRot, amber: grenzen.runwayAmber }, runwayIst, nullpunkt });
}

export async function PUT(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_HAUSHALT, { status: 403 });
  let body: unknown;
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const s = body as Partial<FinanceState>;
  if (!s || !Array.isArray(s.months) || typeof s.zielUmsatz !== 'number') {
    return NextResponse.json({ ok: false, error: 'Ungültiger Zustand.' }, { status: 400 });
  }
  // Schrumpf-Wächter: die Ansicht schickt immer die komplette Monatsreihe.
  // Ein Client, der seinen Stand nicht laden konnte, würde damit das ganze
  // Controlling-Jahr auf ein paar leere Monate zurücksetzen.
  let verloren: string | null = null;
  await updateJson<FinanceState>('finance', current => {
    const neu: FinanceState = {
      jahr: s.jahr ?? 2026,
      zielUmsatz: s.zielUmsatz!,
      zielGewinn: s.zielGewinn ?? 0,
      cash: s.cash ?? 0,
      months: s.months!,
      // Startmonat mitschreiben — ohne ihn zählt die Rechnung ab Januar.
      ...(typeof s.startMonat === 'number' && s.startMonat >= 0 && s.startMonat <= 11 ? { startMonat: Math.round(s.startMonat) } : {}),
    };
    const alt = current?.months?.length ?? 0;
    if (alt >= 6 && neu.months.length < alt / 2) {
      verloren = `${alt} → ${neu.months.length} Monate`;
      return current!;
    }
    return neu;
  });

  if (verloren) {
    return NextResponse.json(
      { ok: false, error: `Verweigert: die Monatsreihe wäre von ${verloren} geschrumpft. Der alte Stand bleibt stehen — Seite neu laden.` },
      { status: 409 },
    );
  }
  return NextResponse.json({ ok: true });
}

/**
 * Zu zweit (24.09.): Einzeländerungen — Monate über ihren Namen
 * ({ ops: [{ liste: 'months', op: 'upsert', eintrag: { m, umsatz, kosten } }] })
 * und Einzelfelder ({ felder: { zielUmsatz, zielGewinn, cash, startMonat, jahr } }).
 */
export async function PATCH(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_HAUSHALT, { status: 403 });
  let body: { ops?: ListenOp[]; felder?: Record<string, unknown> };
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const zahl = (v: unknown) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : undefined);
  let angewandt = 0;
  let vorher: FinanceState | null = null;
  const next = await updateJson<FinanceState>('finance', current => {
    vorher = current ?? null;
    const f: FinanceState = current ?? { ...DEFAULT_FINANCE, months: DEFAULT_FINANCE.months.map(m => ({ ...m })) };
    // Monate: nur Umsatz/Kosten eines bekannten Monats — das Raster bleibt immer zwölf lang.
    const monatsOps = (body.ops ?? []).filter(o => o.liste === 'months' && o.op === 'upsert');
    const r = wendeAn(f.months as unknown as Record<string, unknown>[], monatsOps, 'm', roh => {
      if (!f.months.some(x => x.m === roh.m)) return null;
      return { m: String(roh.m), umsatz: zahl(roh.umsatz) ?? 0, kosten: zahl(roh.kosten) ?? 0 };
    });
    angewandt += r.angewandt;
    const reihenfolge = f.months.map(x => x.m);
    const months = reihenfolge.map(m => (r.liste as unknown as MonthRow[]).find(x => x.m === m)!);
    const fe = body.felder ?? {};
    const neu: FinanceState = { ...f, months };
    for (const k of ['jahr', 'zielUmsatz', 'zielGewinn', 'cash'] as const) if (k in fe && zahl(fe[k]) !== undefined) { neu[k] = zahl(fe[k])!; angewandt++; }
    if ('startMonat' in fe && zahl(fe.startMonat) !== undefined && zahl(fe.startMonat)! >= 0 && zahl(fe.startMonat)! <= 11) { neu.startMonat = zahl(fe.startMonat); angewandt++; }
    return neu;
  });
  // Änderungsprotokoll (09.10., „Manni-Schreibwege“ — `setze_ziele` schreibt seither über diesen Weg): Feldnamen, nie Werte.
  if (angewandt) await protokolliereBestand('finance', vorher, next, werAus(req));
  return NextResponse.json({ ok: true, angewandt, stand: next });
}
