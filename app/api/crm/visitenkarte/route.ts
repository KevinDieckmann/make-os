// ─── Markttraktion · Visitenkarte lesen ─────────────────────────────────────
// POST { bild (Data-URL oder Base64), medientyp } → { ok, daten, unsicher }
// bzw. { ok: false, fehler }.
//
// Auf Events und in Terminen: Karte fotografieren, Felder sind vorausgefüllt,
// Person in Sekunden angelegt. Diese Route LIEST nur — sie legt niemanden an.
// Seit 08.10. (Woche 1 · 5.13) nutzen sie Kartei, Make.One-Abend UND Netzwerken (lib/crm/netzwerken-karte.ts) — EINE Erkennung.
// Angelegt wird im Formular, nachdem Kevin oder Malin die Felder gesehen haben
// (Erkennungsfehler sollen nicht unbemerkt in die Kartei rutschen).
//
// Das Foto wird NICHT gespeichert: es geht einmal an das Modell und ist nach
// der Antwort weg. Kein Log, keine Datei — nur die Verbrauchszeile (Tokens).
//
// Modell: die schnelle Stufe (Haiku) — für das Lesen einer Karte reicht sie
// und kostet einen Bruchteil. Die Notbremse ANTHROPIC_MODEL gilt wie überall.
// Geputzt wird die Antwort in lib/crm/visitenkarte.ts (rein, getestet).

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { NextResponse } from 'next/server';
import { pruefeBild, MAX_BILD_MB } from '@/lib/crm/visitenkarte';
import { visitenkarteLesen } from '@/lib/crm/visitenkarte-lesen';
import { modellSchranke } from '@/lib/zugang/umfang';
import { kiAus } from '@/lib/datenschutz/ki-lauf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const antwort = (body: Record<string, unknown>, status = 200) => NextResponse.json(body, { status });

export async function POST(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const schranke = modellSchranke(req); if (schranke) return schranke;
  // Grob vorab: Base64 ist ~4/3 der Bildgröße — was deutlich darüber liegt, wird gar nicht erst gelesen.
  const laenge = Number(req.headers.get('content-length') ?? 0);
  if (laenge > (MAX_BILD_MB * 4 / 3 + 1) * 1024 * 1024) {
    return antwort({ ok: false, fehler: `Das Foto ist zu groß — bis ${MAX_BILD_MB} MB geht es.` }, 413);
  }

  let body: { bild?: unknown; medientyp?: unknown };
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? antwort({ ok: false, fehler: 'Kein gültiges JSON.' }, 400); }

  const bild = pruefeBild(body.bild, body.medientyp);
  if (!bild.ok) return antwort({ ok: false, fehler: bild.fehler }, bild.status);

  const k = await visitenkarteLesen(bild, kiAus(req, ['crm'], { anzahl: 1 }));
  if (!k.ok) return antwort({ ok: false, fehler: k.fehler });
  return antwort({ ok: true, daten: k.daten, unsicher: k.unsicher });
}
