// ─── MAKE OS — Manni' Protokoll (Route) ────────────────────────────────────
// GET  zeigt, was Manni getan hat — neueste zuerst.
// POST nimmt einen Eintrag zurück, sofern er eine Rücknahme trägt.
//
// Rückgängig heißt hier: dasselbe Werkzeug noch einmal mit dem alten Wert.
// Kein Schnappschuss der Datei — das würde fremde Änderungen mitlöschen, die
// seitdem passiert sind (eine andere Person arbeitet im zweiten Fenster).

import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { lies, eintrag, stempleZurueckgenommen } from '@/lib/manni/protokoll';
import { fuehreAus } from '@/lib/manni/ausfuehren';
import { uebersicht } from '@/lib/manni/ausfuehren';
import { innenAdresse } from '@/lib/innen';
import { haushaltVon, personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { bereichAusGruppe } from '@/lib/werkzeuge/register';
import { bereichPasst } from '@/lib/werkzeuge/vertrag';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Gehört der Eintrag in die Sicht? Der Bereich der Werkzeug-Gruppe kommt aus der EINEN Regel der Verträge (`bereichAusGruppe`, lib/werkzeuge/
 * register.ts — Business: Markttraktion, Kontakte, Kunden, CRM, Business, Bauplan, Finanzen; Privat: Gesundheit, Haushalt, Familie); übrige Gruppen
 * stehen in beiden Sichten. Prüf-Funde 11.10.: vorher eine eigene Liste ohne `finanzen` und `bauplan` — Business-Finanzen standen unter Privat.
 */
const gruppeInSicht = (gruppe: unknown, sicht: 'privat' | 'business' | null): boolean =>
  !sicht || typeof gruppe !== 'string' || bereichPasst(bereichAusGruppe(gruppe), sicht);

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const p = new URL(req.url).searchParams;
  const anzahl = Math.max(1, Math.min(200, Number(p.get('anzahl')) || 60));
  // Einträge der Haushaltsfinanzen nur für Haushaltsmitglieder (24.09.).
  const z = await haushaltVon(req);
  // Nur die eigenen Einträge und die des Systems — Manni' Protokoll trägt
  // Journal, Gedächtnis und Mailinhalte der jeweiligen Person (26.09.).
  const person = personStreng(req);
  // Sicht Privat · Business (10.10., Entscheidung: „Business-Themen sind Business-Themen und Privat Privat“): mit `?space=` ohne die Werkzeug-Gruppen
  // des anderen Bereichs (Business: keine Gesundheit/Haushaltsfinanzen; Privat: keine Markttraktion/Business-Finanzen) — `gruppeInSicht`.
  const sicht = sichtDerAnfrage(req);
  // 18.12.: nur die Fächer des eigenen Haushalts und der Sicht (lib/manni/ablagen.ts) — das Fach des anderen Bereichs wird gar nicht geöffnet.
  const eintraege = (await lies(anzahl, { person, space: sicht })).filter(e => (z || e.gruppe !== 'haushalt') && (!e.person || e.person === person) && gruppeInSicht(e.gruppe, sicht));
  return NextResponse.json({ ok: true, eintraege, werkzeuge: uebersicht() });
}

/** Rücknahmen, die gerade laufen (je Eintrag eine) — zwei gleichzeitige Klicks setzen den alten Wert nie zweimal (19.12., Härtung b). */
const RUECKNAHME_LAEUFT = new Set<string>();
const NICHT_GEFUNDEN = () => NextResponse.json({ ok: false, error: 'Eintrag nicht gefunden.' }, { status: 404 });

export async function POST(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  let body: { id?: string };
  try { body = await jsonBegrenzt(req, 8 * 1024); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const id = String(body.id ?? '');
  if (id.length > 120) return NICHT_GEFUNDEN();
  const person = personStreng(req);
  // 19.12. (Härtung b): dieselben Regeln wie GET — nur die Fächer des eigenen Haushalts und der Sicht des Kontos (vorher: `eintrag(id)` über ALLE
  // Haushalte und beide Bereiche), Haushaltsfinanzen nur für Haushaltsmitglieder, ein Konto „nur Business“ nie eine Privat-Gruppe (auch nicht im Altbestand).
  const e = id ? await eintrag(id, { person }) : null;
  if (!e) return NICHT_GEFUNDEN();
  // Zurücknehmen darf nur, wessen Eintrag es ist (Systemeinträge: jede angemeldete Person des Haushalts).
  if (e.person && e.person !== person) return NICHT_GEFUNDEN();
  if (e.gruppe === 'haushalt' && !(await haushaltVon(req))) return NICHT_GEFUNDEN();
  if (person) {
    const k = await kontoSicht(person).catch(() => null);
    if ((!k || k.nurBusiness) && !gruppeInSicht(e.gruppe, 'business')) return NICHT_GEFUNDEN();
  }
  if (e.zurueckgenommenAm) return NextResponse.json({ ok: false, error: 'Schon zurückgenommen.' }, { status: 409 });
  if (!e.ruecknahme) return NextResponse.json({ ok: false, error: 'Für diesen Schritt gibt es keine Rücknahme.' }, { status: 409 });
  if (RUECKNAHME_LAEUFT.has(e.id)) return NextResponse.json({ ok: false, error: 'Diese Rücknahme läuft schon.' }, { status: 409 });

  RUECKNAHME_LAEUFT.add(e.id);
  try {
    const origin = innenAdresse(req);
    const lauf = await fuehreAus(e.ruecknahme.werkzeug, e.ruecknahme.eingabe, origin, { erzwingen: true, person: e.person ?? person ?? undefined });
    if (lauf.ok) await stempleZurueckgenommen(e.id);
    return NextResponse.json({ ok: lauf.ok, ergebnis: lauf.text });
  } finally { RUECKNAHME_LAEUFT.delete(e.id); }
}
