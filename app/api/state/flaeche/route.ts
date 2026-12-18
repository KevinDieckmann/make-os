// ─── MAKE OS — Flächen-Layout je Person ─────────────────────────────────────
// GET  ?seite=heute        → gespeichertes Layout dieser Seite für die angemeldete Person (oder null)
// PUT  { seite, layout }   → Layout speichern (leer/Standard = Eintrag löschen)
// Jede Person hat ihr eigenes (speicherFuer): Kevin und Malin gestalten unabhängig.

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { personStreng, ohnePerson } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { personAus, speicherFuer } from '@/lib/manni/raum';
import { sauberDatei, sauberLayout, seiteOk, type FlaecheDatei } from '@/lib/flaeche/modell';
import { fremdePlaetze, layoutFuerSeite, mitVerborgenenPlaetzen } from '@/lib/flaeche/sicht';
import { freigabeAus, nichtFreigegeben } from '@/lib/zugang/freigabe-server';
import { TEAM_FLAECHE, teamWidgetFrei } from '@/lib/zugang/freigabe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!personStreng(req)) return ohnePerson();
  const seite = new URL(req.url).searchParams.get('seite') ?? '';
  if (!seiteOk(seite)) return NextResponse.json({ ok: false, error: 'Seite fehlt.' }, { status: 400 });
  const d = sauberDatei(await loadJson<FlaecheDatei>(speicherFuer('flaeche', personAus(req))));
  // Sicht Privat · Business (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“): eine Fläche mit Bereich (Heute › Business,
  // Gesundheit, Markttraktion …) bekommt nur Widgets, die dorthin gehören (lib/flaeche/sicht.ts) — auch aus einem älteren gespeicherten Layout.
  const layout = d.seiten[seite];
  // Team-Konto (13.11.): nur die eigene Team-Fläche, darauf nur Karten freigegebener Module — Layouts anderer Seiten gibt es für es nicht.
  const team = await freigabeAus(req);
  if (team) {
    const plaetze = seite === TEAM_FLAECHE && layout ? layout.plaetze.filter(p => teamWidgetFrei(team, p.art)) : null;
    return NextResponse.json({ ok: true, seite, layout: plaetze && layout ? { ...layout, plaetze } : null }, { headers: { 'Cache-Control': 'no-store' } });
  }
  return NextResponse.json({ ok: true, seite, layout: layout ? layoutFuerSeite(seite, layout) : null }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(req: Request) {
  if (!personStreng(req)) return ohnePerson();
  let b: { seite?: string; layout?: unknown };
  try { b = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const seite = String(b.seite ?? '');
  if (!seiteOk(seite)) return NextResponse.json({ ok: false, error: 'Seite fehlt.' }, { status: 400 });
  const layout = b.layout ? sauberLayout(b.layout) : null;
  const team = await freigabeAus(req);
  if (team && (seite !== TEAM_FLAECHE || (layout?.plaetze ?? []).some(p => !teamWidgetFrei(team, p.art)))) return nichtFreigegeben();
  // Ein Widget aus dem anderen Bereich (z. B. Familie & Partnerschaft auf Heute › Business) wird nie gespeichert — sichtbar abgelehnt.
  const fremd = layout ? fremdePlaetze(seite, layout.plaetze) : [];
  if (fremd.length) return NextResponse.json({ ok: false, error: `Abgelehnt: ${fremd.length === 1 ? 'dieses Widget gehört' : 'diese Widgets gehören'} nicht in diese Sicht (${fremd.map(p => p.art).join(', ')}). Nichts gespeichert.` }, { status: 400 });
  const next = await updateJson<FlaecheDatei>(speicherFuer('flaeche', personAus(req)), cur => {
    const d = sauberDatei(cur);
    // Prüf-Fund 11.10.: Plätze, die GET nicht ausgeliefert hat (passen nicht in die Sicht), bleiben unverändert gespeichert.
    const zusammen = mitVerborgenenPlaetzen(seite, layout, d.seiten[seite]);
    if (!zusammen) delete d.seiten[seite]; else d.seiten[seite] = zusammen;
    return d;
  });
  const gespeichert = next.seiten[seite];
  return NextResponse.json({ ok: true, seite, layout: gespeichert ? layoutFuerSeite(seite, gespeichert) : null });
}
