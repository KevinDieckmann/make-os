// ─── MAKE OS — Meldungen der Glocke (28.09. abends, Paket B2) ───────────────
// GET  → { ok, meldungen, ungelesen, einstellungen, heute } · ETag (Person + Berliner Tag + Stand
//        von `meldungen--<person>` und `tasks`) → 304, wenn sich nichts geändert hat.
// POST { aktion: 'gelesen', ids?: string[], alle?: true }  → dieselbe Sicht, frisch.
// POST { aktion: 'einstellungen', telegram: boolean }      → Kanal vorgesehen, versendet noch nichts.
// POST { aktion: 'ruhe', ruhe: { von, bis } | null }      → eigene Ruhezeit (28.11.): Familie/Chat still sammeln, Dringendes kommt durch.
// POST { aktion: 'hinweise', weniger?: { art, an }, budget?: number | null } → eigenes Hinweis-Budget / „Weniger davon“ (25.12., lib/meldungen/hinweis-budget.ts).
// Zugang: angemeldete Person im Haushalt des Inhabers (`imHaushaltDesInhabers` — streng, Regel 5);
// Dienstweg ohne Person → 403. Es gibt nur die EIGENEN Meldungen — keine Abfrage für andere Personen.

import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { ruheSaeubern } from '@/lib/meldungen/ruhe';
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { zuGross } from '@/lib/zugang/umfang';
import { etagAus, unveraendert, jsonAntwort } from '@/lib/http/json-antwort';
import { heuteBerlin, hinweiseEinstellen, meldungenEinstellen, meldungenGelesen, meldungenSicht, meldungenStand, ruheEinstellen } from '@/lib/meldungen/speicher';
import { HINWEIS_BUDGET_MAX, istHinweisArt } from '@/lib/meldungen/hinweis-budget';
import { GELESEN_IDS_MAX, MELDUNG_ID_OK, nurTeamMeldungen, type MeldungenSicht } from '@/lib/meldungen/regeln';
import { freigabeFuer } from '@/lib/zugang/freigabe-server';
import { ladeAufgabenSicht } from '@/lib/aufgaben/sicht';
import { speicherStand } from '@/lib/store/local-db';
import { sichtAus, sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const GESPERRT = { ok: false, fehler: 'Meldungen nur für eine angemeldete Person im Haushalt des Inhabers.' } as const;

/** Die eigene Person — oder null (→ 403). Kein Rückfall, kein Systemlauf. */
async function eigenePerson(req: Request): Promise<string | null> {
  const w = await imHaushaltDesInhabers(req);
  if (!w) return null;
  // Doppelt gesichert: die Person der Sitzung (bzw. des Dienstwegs) muss genau diese sein.
  return personStreng(req) === w.person || (w.dienst && req.headers.get('x-make-person') === w.person) ? w.person : null;
}

/**
 * Team-Freigaben (13.11.): für ein operatives Konto nur Meldungen zu freigegebenen Aufgaben (`nurTeamMeldungen`), sonst unverändert.
 * Positiv (14.11.): nur Aufgaben, die die Aufgaben-Sicht der Person enthält (es gibt sie, nicht im Papierkorb, im freigegebenen Projekt).
 */
async function fuerKonto(person: string, s: MeldungenSicht): Promise<MeldungenSicht> {
  if (!(await freigabeFuer(person))) return s;
  return nurTeamMeldungen(s, new Set((await ladeAufgabenSicht(person)).tasks.map(t => t.id)));
}

export async function GET(req: Request) {
  const person = await eigenePerson(req);
  if (!person) return NextResponse.json(GESPERRT, { status: 403 });
  const jetzt = new Date();
  // Sicht Privat · Business (10.10.): mit `?space=` nur die Meldungen dieses Bereichs (lib/meldungen/speicher.ts `meldungenSicht`).
  const bereich = sichtDerAnfrage(req);
  // Team-Konto (14.11.): welche Mandanten-Spaces frei sind, rechnet die Freigabe aus dem CRM — dessen Stand gehört dann ins ETag (Konten und
  // Aufgaben stehen schon in `meldungenStand`).
  const teamStand = (await freigabeFuer(person)) ? await speicherStand(['crm']) : '-';
  const etag = etagAus('meldungen2', person, heuteBerlin(jetzt), bereich ?? 'alle', await meldungenStand(person, jetzt), teamStand);
  const nichts = unveraendert(req, etag);
  if (nichts) return nichts;
  const sicht = await fuerKonto(person, await meldungenSicht(person, jetzt, bereich));
  return jsonAntwort(req, { ok: true, ...sicht }, etag);
}

export async function POST(req: Request) {
  const person = await eigenePerson(req);
  if (!person) return NextResponse.json(GESPERRT, { status: 403 });
  if (zuGross(req, 200_000)) return NextResponse.json({ ok: false, fehler: 'Zu groß.' }, { status: 413 });
  let body: { aktion?: unknown; ids?: unknown; alle?: unknown; telegram?: unknown; space?: unknown; ruhe?: unknown; weniger?: unknown; budget?: unknown };
  try { body = await jsonBegrenzt(req, 200_000); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein gültiges JSON.' }, { status: 400 }); }

  if (body.aktion === 'gelesen') {
    const alle = body.alle === true;
    if (body.ids !== undefined && !Array.isArray(body.ids)) return NextResponse.json({ ok: false, fehler: 'ids muss eine Liste sein.' }, { status: 400 });
    const roh = (body.ids ?? []) as unknown[];
    // Nie still kürzen: zu viele Kennungen → 413 mit Text.
    if (roh.length > GELESEN_IDS_MAX) return NextResponse.json({ ok: false, fehler: `Höchstens ${GELESEN_IDS_MAX} Meldungen auf einmal — „alle“ nutzen.` }, { status: 413 });
    const ids = roh.filter((x): x is string => typeof x === 'string' && MELDUNG_ID_OK.test(x));
    if (!alle && !ids.length) return NextResponse.json({ ok: false, fehler: 'ids oder alle angeben.' }, { status: 400 });
    // Sicht (10.10.): `space` im Körper oder in der Adresse — „alle gelesen“ setzt dann nur, was diese Sicht zeigt.
    const bereich = sichtAus(typeof body.space === 'string' ? body.space : null) ?? sichtDerAnfrage(req);
    // Team-Konto: „alle gelesen“ setzt nur, was es sieht.
    const team = await freigabeFuer(person);
    const auswahl = team && alle ? { ids: (await fuerKonto(person, await meldungenSicht(person, new Date(), bereich))).meldungen.map(m => m.id) } : { ids, alle };
    const sicht = await fuerKonto(person, await meldungenGelesen(person, auswahl, new Date(), bereich));
    return NextResponse.json({ ok: true, ...sicht });
  }
  if (body.aktion === 'einstellungen') {
    if (typeof body.telegram !== 'boolean') return NextResponse.json({ ok: false, fehler: 'telegram muss an oder aus sein.' }, { status: 400 });
    const sicht = await fuerKonto(person, await meldungenEinstellen(person, { telegram: body.telegram }));
    return NextResponse.json({ ok: true, ...sicht });
  }
  if (body.aktion === 'ruhe') {
    // Nur die eigene Ruhezeit — es gibt keinen Personen-Parameter. `null` schaltet aus; ein ungültiges Fenster → 400 (nie still aus).
    if (body.ruhe !== null && !ruheSaeubern(body.ruhe)) return NextResponse.json({ ok: false, fehler: 'Ruhezeit: bitte „von“ und „bis“ als HH:MM (verschieden).' }, { status: 400 });
    const sicht = await fuerKonto(person, await ruheEinstellen(person, body.ruhe));
    return NextResponse.json({ ok: true, ...sicht });
  }
  if (body.aktion === 'hinweise') {
    // Nur die eigene Einstellung — kein Personen-Parameter. Ungültiges → 400 mit Satz (nie still übergangen).
    const w = body.weniger as { art?: unknown; an?: unknown } | undefined;
    if (w !== undefined && (!w || typeof w !== 'object' || !istHinweisArt(w.art) || typeof w.an !== 'boolean')) return NextResponse.json({ ok: false, fehler: 'weniger: { art, an } mit bekannter Hinweis-Art.' }, { status: 400 });
    const b = body.budget;
    if (b !== undefined && b !== null && !(typeof b === 'number' && Number.isInteger(b) && b >= 0 && b <= HINWEIS_BUDGET_MAX)) return NextResponse.json({ ok: false, fehler: `budget: ganze Zahl von 0 bis ${HINWEIS_BUDGET_MAX} (null = Vorgabe).` }, { status: 400 });
    if (w === undefined && b === undefined) return NextResponse.json({ ok: false, fehler: 'weniger oder budget angeben.' }, { status: 400 });
    const aenderung: Parameters<typeof hinweiseEinstellen>[1] = {};
    if (w && istHinweisArt(w.art)) aenderung.weniger = { art: w.art, an: w.an === true };
    if (b !== undefined) aenderung.budget = b as number | null;
    const bereich = sichtAus(typeof body.space === 'string' ? body.space : null) ?? sichtDerAnfrage(req);
    const sicht = await fuerKonto(person, await hinweiseEinstellen(person, aenderung, new Date(), bereich));
    return NextResponse.json({ ok: true, ...sicht });
  }
  return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
}
