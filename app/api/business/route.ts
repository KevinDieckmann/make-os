// ─── Business-Index (25.09.) ────────────────────────────────────────────────
// GET  ?scope=gesamt|<Business-Gesellschaft> → Index, Säulen, Kennzahlen (Wert, Ampel, Formel,
//      Quelle oder Messlücke, die Punkte dahinter mit Links), Trend, Ampel-Wechsel,
//      Monatsabschlüsse, Einstellungen, Geschäftsmodell (Umsatz je Linie/Produkt/Mandat)
// POST { aktion: 'abschluss', firma, monat, umsatz?, kosten?, personal?, … }
//      { aktion: 'abschluss_weg', firma, monat }
//      { aktion: 'tabelle_vorschau' | 'tabelle_uebernehmen' | 'tabelle_zurueck', firma, zeilen, basis?, auswahl?, laufId? } — Monatsabschlüsse aus
//        Excel/BWA einfügen (09.10., lib/business/abschluss-tabelle-server.ts): Vorschau schreibt nichts, Übernehmen nur mit der Vorschau-Kennung
//        (409), Rückgängig nur Unverändertes; nur von Hand (Dienstweg 403), Bau-Kennung.
//      { aktion: 'einstellungen', fte?: { kdv?, ug? }, ziele?: { kdv?, ug? }, kapazitaet?: { kdv?, ug? },
//        schwelle?: { id, sicht: 'alle'|'gesamt'|'kdv'|'ug', gruen, rot } | { id, sicht, zuruecksetzen: true } }
// Seit 05.10. nur der Business-Bereich (lib/einheiten.ts `bereichVon`): die Selbstständigkeit (kdc) gehört zu Privat — keine Sicht,
// nicht in „Gesamt“, ihre Abschlüsse/Einstellungen werden weder ausgeliefert noch geschrieben (400 „gehört zu Privat“); gespeichert bleibt alles.
// GET  ?kompakt=1 → nur diese Sicht, ohne Verlauf/Abschlüsse (für die Fachseiten)
// Nur der Haushalt des Inhabers (Kevin & Malin) und der Dienstweg.

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { alleSichten, vergleich, speichereAbschluss, loescheAbschluss, speichereEinstellungen, ladeEinstellungen, ladeRoh, bestandFuer } from '@/lib/business/speicher';
import { berechne } from '@/lib/business/index';
import { fixkostenDer } from '@/lib/business/messen';
import { geschaeftsmodell } from '@/lib/business/modell';
import { SCOPES, HOLDING_VORGABE, type Scope } from '@/lib/business/register';
import { GEHOERT_ZU_PRIVAT, istBusinessGesellschaft, istGesellschaft } from '@/lib/einheiten';
import { personAus } from '@/lib/manni/raum';
import { zeitBildFuer } from '@/lib/zeitmessung/speicher';
import { abschlussLaeufe, abschlussTabelleAktion } from '@/lib/business/abschluss-tabelle-server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { firmenFinanzenGesperrt, nurOperativ } from '@/lib/zugang/operativ';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const KEIN_ZUGANG = { ok: false, fehler: 'Kein Zugang zum Business-Index — er gehört zum Haushalt des Inhabers (Einstellungen › Konto).' };

export async function GET(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json(KEIN_ZUGANG, { status: 403 });
  const q = new URL(req.url).searchParams;
  const s = q.get('scope');
  // Ausdrücklich eine Privat-Einheit angefragt (Selbstständigkeit): ehrlich ablehnen statt still „Gesamt“ zu liefern (05.10.).
  if (istGesellschaft(s) && !istBusinessGesellschaft(s)) return NextResponse.json({ ok: false, fehler: GEHOERT_ZU_PRIVAT(s) }, { status: 400 });
  const scope: Scope = SCOPES.some(x => x.id === s) ? (s as Scope) : 'gesamt';
  // Zeit & Fokus der anfragenden Person — vierte Säule, persönlich (26.09. spät).
  const zeit = await zeitBildFuer(personAus(req)).catch(() => null);
  if (q.get('kompakt') === '1') {
    // Fachseiten (Zahlen, Markttraktion, Mandate): nur diese Sicht, schnell.
    const roh = await ladeRoh();
    return NextResponse.json({ ok: true, scope, bi: berechne(bestandFuer(roh, scope, zeit)) }, { headers: { 'Cache-Control': 'no-store' } });
  }
  const { roh, ergebnis } = await alleSichten(undefined, zeit);
  const bi = ergebnis[scope];
  const { vor30, wechsel } = vergleich(roh.verlauf, scope, roh.heute, bi);
  const verlauf = Object.entries(roh.verlauf.tage ?? {}).filter(([t]) => t < roh.heute).sort(([a], [b]) => a.localeCompare(b)).slice(-90)
    .map(([tag, je]) => ({ tag, index: je[scope]?.index ?? null, saeulen: je[scope]?.saeulen ?? {}, werte: je[scope]?.werte ?? {} }));
  verlauf.push({ tag: roh.heute, index: bi.index, saeulen: Object.fromEntries(bi.saeulen.map(x => [x.id, x.score])), werte: Object.fromEntries(bi.saeulen.flatMap(x => x.kennzahlen.map(k => [k.id, k.wert]))) });
  return NextResponse.json({
    ok: true, scope, bi,
    // Holding laut Register (Rolle im Steckbrief) — die Oberfläche nennt es und führt ins Register.
    holding: scope !== 'gesamt' && (roh.holdings ?? HOLDING_VORGABE).includes(scope),
    sichten: Object.fromEntries(SCOPES.map(x => [x.id, { index: ergebnis[x.id].index, label: ergebnis[x.id].label }])),
    vor30, wechsel, verlauf,
    // Die Karte zeigt auch die Abschlüsse vor dem 0-Punkt (archiviert, zählen nicht — `stichtage` markiert sie).
    abschluesse: [...roh.abschluesse, ...roh.abschluesseArchiv].sort((a, b) => b.monat.localeCompare(a.monat) || a.firma.localeCompare(b.firma)).slice(0, 36),
    stichtage: Object.fromEntries(Object.entries(roh.eroeffnung).map(([f, e]) => [f, e!.stichtag])),
    einstellungen: await ladeEinstellungen(),
    // Einfügungen aus Excel/BWA (09.10.) — nur Kennung, Gesellschaft, Zeitraum, Anzahl (für „Rückgängig“ nach dem Neuladen).
    abschlussLaeufe: await abschlussLaeufe('business'),
    modell: geschaeftsmodell(roh.mandate, roh.leistungen, scope, fixkostenDer(bestandFuer(roh, scope, zeit))),
  }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  if (await firmenFinanzenGesperrt(req)) return nurOperativ(); // operative Konten: keine Firmenfinanzen/kein Management (05.11.)
  const wer = await imHaushaltDesInhabers(req);
  if (!wer) return NextResponse.json(KEIN_ZUGANG, { status: 403 });
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  if (b.aktion === 'abschluss') {
    const r = await speichereAbschluss(b, wer.person);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }
  if (b.aktion === 'abschluss_weg') {
    if (!istGesellschaft(b.firma) || !/^\d{4}-\d{2}$/.test(String(b.monat))) return NextResponse.json({ ok: false, fehler: 'Firma und Monat nötig.' }, { status: 400 });
    if (!istBusinessGesellschaft(b.firma)) return NextResponse.json({ ok: false, fehler: GEHOERT_ZU_PRIVAT(b.firma) }, { status: 400 });
    await loescheAbschluss(String(b.firma), String(b.monat));
    return NextResponse.json({ ok: true });
  }
  if (typeof b.aktion === 'string' && b.aktion.startsWith('tabelle_')) {
    // Viele Monate auf einmal: nur ein Mensch in der App (Human-in-the-Loop), nie Manni oder ein Hintergrundlauf.
    if (wer.dienst) return NextResponse.json({ ok: false, fehler: 'Einfügen aus Excel/BWA geht nur von Hand, nicht über den Dienstweg.' }, { status: 403 });
    const alterBau = bauPruefen(req);
    if (alterBau) return alterBau;
    const r = await abschlussTabelleAktion('business', b, wer.person);
    if (r) return NextResponse.json(r.body, { status: r.status });
  }
  if (b.aktion === 'einstellungen') {
    const r = await speichereEinstellungen(b);
    return NextResponse.json(r, { status: r.ok ? 200 : 400 });
  }
  return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
}
