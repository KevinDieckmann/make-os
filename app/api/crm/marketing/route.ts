// ─── CRM — Marketing ────────────────────────────────────────────────────────
// GET                                   → { ok, heute, ich, einstellung, kennzahlen, stimmen, freigaben, jePerson, trichter }
//                                         freigaben: was bei wem zur Freigabe liegt (Beiträge, Newsletter)
//                                         jePerson:  Beiträge je Person, 30 Tage (veröffentlicht, Gespräche/Anfragen)
//                                         trichter:  Reichweite → Resonanz → Anfragen → Übergabe mit Kosten (90 Tage; ?tage=30 für 30)
// GET ?segment=<id>&format=csv          → Mitglieder des Segments als CSV (UTF-8 mit BOM):
//                                         name, firma, email (nur bei grüner Mail-Ampel),
//                                         telefon, kreis, phase, kanal_status
// GET ?newsletter=empfaenger&format=csv → nur Double-Opt-in: name, email, abmeldelink, list_unsubscribe, list_unsubscribe_post (05.10.)
// POST { aktion: 'einstellung', einstellung } → Positionierung, ICP, Ton, Säulen speichern
//
// Nie in einer Antwort: Privatnotizen, Personen mit Werbesperre. Versendet
// wird nichts — der Export ist für Kevins eigenes Versandwerkzeug.
// Die Rechnung steckt in lib/crm/marketing.ts (rein, getestet).

import { inhalteGesperrt, nurOhneInhalte } from '@/lib/zugang/operativ';
import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { istDienst } from '@/lib/zugang/dienst';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { NextResponse } from 'next/server';
import { jsonAntwort, unveraendert, etagAus } from '@/lib/http/json-antwort';
import { loadJson, speicherStand } from '@/lib/store/local-db';
import { personAus } from '@/lib/manni/raum';
import { localDay } from '@/lib/zeit';
import type { Kontakt } from '@/lib/make-one/crm';
import { ladeCrm, aendereCrm } from '@/lib/crm/speicher';
import { kontextAus } from '@/lib/crm/segmente';
import { abmeldeLink } from '@/lib/datenschutz/abmelden';
import { marketingKennzahlenMitQuellen } from '@/lib/crm/traktion-index';
import { fnv } from '@/lib/crm/kampagnen-post';
import { einstellungAus, saeubereEinstellung, stimmenAus, segmentCsv, newsletterCsv, dateiTeil, freigabeLage, beitraegeJePerson, marketingTrichter } from '@/lib/crm/marketing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Abmeldelink je Empfänger (05.10., Betroffenenrechte v2): Spalten `abmeldelink`, `list_unsubscribe`, `list_unsubscribe_post` — im
 * Versanddienst als Platzhalter in den Fuß jeder Mail bzw. als Kopfzeilen (RFC 8058) übernehmen. Ohne Pepper oder MAKE_OS_ADRESSE bleiben
 * die Spalten leer (die Oberfläche sagt es) — dann trägt der Versanddienst seinen eigenen Abmeldelink.
 */
const abmeldeFn = () => (email: string | undefined) => abmeldeLink(email);

const csvAntwort = (inhalt: string, datei: string) => new Response(inhalt, {
  headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${datei}"`, 'Cache-Control': 'no-store' },
});

export async function GET(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  const url = new URL(req.url);
  const heute = localDay();
  const format = url.searchParams.get('format');
  const segmentId = url.searchParams.get('segment');
  const tage = url.searchParams.get('tage') === '30' ? 30 : 90;
  // ETag für die JSON-Antwort (27.09.): der Marketing-Reiter fragt bei jedem Abgleich — unverändert heißt 304.
  const nurJson = format === null && segmentId === null && url.searchParams.get('newsletter') === null;
  // Quellen außerhalb des CRM (02.11., Prüfung D): Website, Social, Kampagnen-Motor — dieselbe Lesestelle wie der Traktions-Index; ihr Fingerabdruck steht
  // im ETag, damit eine neue Veröffentlichung oder gesendete Mail die Übersicht frisch macht.
  const quellen = nurJson ? await (await import('@/lib/crm/traktion-quellen-server')).traktionQuellenLaden().catch(() => ({})) : {};
  const etag = nurJson ? etagAus('mk', await speicherStand(['crm', 'kontakte', 'crm-scoring']), heute, String(tage), personAus(req), fnv(JSON.stringify(quellen))) : null;
  if (etag) { const gleich = unveraendert(req, etag); if (gleich) return gleich; }
  const kontakte = (await loadJson<{ kontakte: Kontakt[] }>('kontakte'))?.kontakte ?? [];
  const crm = await ladeCrm();

  if (segmentId !== null) {
    if (format !== 'csv') return NextResponse.json({ ok: false, fehler: 'Nur format=csv.' }, { status: 400 });
    const s = crm.segmente.find(x => x.id === segmentId);
    if (!s) return NextResponse.json({ ok: false, fehler: 'Segment nicht gefunden.' }, { status: 404 });
    // Export nur aus der eigenen Sitzung (01.11., Welle A — wie der Kunden-Export besuchter Events): Dienstweg → 403. Mit Betrieben ohne Person.
    if (istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Export nur aus der eigenen Sitzung.' }, { status: 403 });
    leseZugriff(req, 'kontakte', { anzahl: kontakte.length });
    return csvAntwort(segmentCsv(kontakte, s.kriterien, kontextAus(crm, heute), abmeldeFn(), crm.firmen.filter(f => !f.geloeschtAm)), `MAKE-OS-Segment-${dateiTeil(s.name)}-${heute}.csv`);
  }
  if (url.searchParams.get('newsletter') !== null) {
    if (url.searchParams.get('newsletter') !== 'empfaenger' || format !== 'csv') return NextResponse.json({ ok: false, fehler: 'Nur newsletter=empfaenger&format=csv.' }, { status: 400 });
    return csvAntwort(newsletterCsv(kontakte, abmeldeFn()), `MAKE-OS-Newsletter-Empfaenger-${heute}.csv`);
  }

  return jsonAntwort(req, {
    ok: true, heute, ich: personAus(req),
    einstellung: einstellungAus(crm),
    // EINE Rechnung mit dem Traktions-Index (02.11., Prüfung D): mit Social, Website und Kampagnen-Motor.
    kennzahlen: marketingKennzahlenMitQuellen({ kontakte, crm, heute, ...quellen }),
    stimmen: stimmenAus(kontakte, 30),
    freigaben: freigabeLage(crm),
    jePerson: beitraegeJePerson(crm.beitraege ?? [], heute),
    trichter: marketingTrichter(kontakte, crm, heute, tage),
  }, etag ?? undefined);
}

export async function POST(req: Request) {
  if (await inhalteGesperrt(req)) return nurOhneInhalte();
  if (!(await imHaushaltDesInhabers(req))) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  let body: { aktion?: unknown; einstellung?: unknown };
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 }); }
  if (body?.aktion !== 'einstellung') return NextResponse.json({ ok: false, fehler: 'Unbekannte Aktion.' }, { status: 400 });
  const einstellung = saeubereEinstellung(body.einstellung);
  const b = await aendereCrm(cur => ({ ...cur, marketing: einstellung }));
  return NextResponse.json({ ok: true, einstellung: einstellungAus(b) });
}
