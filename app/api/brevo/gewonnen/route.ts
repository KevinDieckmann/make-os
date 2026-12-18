// ─── Brevo — „Neuer Kunde: Projekt starten“ (13.11.2026, Paket C) ────────────────────────────────────────────────────────────────────
//   GET                                                         Karten, die DIESES Konto sehen darf (EINE Filterstelle `kartenFuer`): Inhaber und
//                                                               volle Mitglieder alle, ein Konto „nur Business“ nur die, für die es zuständig ist.
//   POST { aktion: 'starten', id, stand, gesellschaft?, firma? } Projekt starten (Firma, Kontakt, Mandat, Liquiplan, Fall, Projekt) — Absicht `brevo-gewonnen`.
//   POST { aktion: 'verwerfen', id, stand }                     Karte verwerfen (nichts wird angelegt).
// Nur eine Person im Haushalt des Inhabers mit eigener Sitzung — Dienstweg 403 (Manni, Takt, Skripte starten nie ein Projekt). Fremde Karte → 404.
import { NextResponse } from 'next/server';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { bauPruefen } from '@/lib/bau/pruefen';
import { kontoSichtLaden } from '@/lib/zugang/konto-sicht-server';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { gewonnenFuer, gewonnenStarten, gewonnenVerwerfen } from '@/lib/brevo/gewonnen-server';
import type { GewonnenKarte } from '@/lib/brevo/gewonnen';
import { freigabeAus, nichtFreigegeben, type OperativeFreigabe } from '@/lib/zugang/freigabe-server';
import { modulFrei, gesellschaftFrei } from '@/lib/zugang/freigabe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Prüfung 13.11. (B6): Karten nicht lesbar (beschädigter Bestand) → 503 mit Satz statt 500 ohne Antwort. */
const NICHT_LESBAR = 'Neue Kunden aus Brevo sind gerade nicht lesbar — nichts geändert. Bitte gleich noch einmal laden.';
async function gewonnenSicher(k: Parameters<typeof gewonnenFuer>[0]) {
  try { return await gewonnenFuer(k); } catch (e) { console.error('[brevo] gewonnen nicht lesbar:', e instanceof Error ? e.name : 'Fehler'); return null; }
}

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler }, { status, headers: { 'Cache-Control': 'no-store' } });

async function sicht(req: Request) {
  const tor = await imHaushaltDesInhabers(req);
  if (!tor) return { antwort: nurHaushalt() };
  if (tor.dienst) return { antwort: nein(403, 'Nur mit eigener Anmeldung — „Projekt starten“ geht nie über den Dienstweg.') };
  const k = await kontoSichtLaden(tor.person);
  if (!k.imHaushalt) return { antwort: nurHaushalt() };
  // Team-Freigaben (13.11.): ein operatives Konto nur mit Modul Fulfillment (die Middleware sperrt schon davor — zweite Schicht).
  const team = await freigabeAus(req);
  if (team && !modulFrei(team, 'fulfillment')) return { antwort: nichtFreigegeben() };
  return { k, team };
}

/**
 * Karte für ein operatives Konto: ohne Betrag (null — die Oberfläche zeigt dann keinen), Firma nur Name/Domain (keine Anschrift aus dem CRM);
 * nach dem Start ohne Kartei-Kennungen (Firma, Kontakt) und ohne Liquiplan-Hinweise (14.11., Prüfung — die können Beträge tragen).
 */
const teamKarte = (x: GewonnenKarte): GewonnenKarte => ({
  ...x, betrag: null, ...(x.firma ? { firma: { name: x.firma.name, ...(x.firma.domain ? { domain: x.firma.domain } : {}) } } : {}),
  ...(x.gestartet ? { gestartet: {
    am: x.gestartet.am, von: x.gestartet.von, mandatId: x.gestartet.mandatId, firmaId: '', projektId: x.gestartet.projektId, fall: x.gestartet.fall,
    hinweise: x.gestartet.hinweise.filter(t => !/liquiplan|mandat nicht gefunden/i.test(t)),
  } } : {}),
});
const fuerTeam = <T extends { karte?: GewonnenKarte }>(r: T, team: OperativeFreigabe | null | undefined): T => (team && r.karte ? { ...r, karte: teamKarte(r.karte) } : r);

/**
 * Prüfung 14.11. (vor dem Upload): eine GESTARTETE Karte gehört zu einer Gesellschaft (der des Mandats) — das Team-Konto sieht sie nur, wenn das
 * Mandat in einer freigegebenen Gesellschaft liegt (startet die Inhaberin die Karte des Teammitglieds in einer anderen Gesellschaft, verschwindet sie
 * für das Team). Mandat fehlt/gelöscht oder CRM nicht lesbar → nicht sichtbar (fail-closed). Offene/verworfene Karten tragen noch keine Gesellschaft
 * (Brevo-Deal der zuständigen Person — gestartet wird nur in einer freigegebenen, siehe POST).
 */
async function gestartetNurFrei(karten: GewonnenKarte[], team: OperativeFreigabe): Promise<GewonnenKarte[]> {
  if (!karten.some(x => x.status === 'gestartet')) return karten;
  let mandate: { id: string; gesellschaft?: unknown; geloeschtAm?: unknown }[] = [];
  try { const { ladeCrm } = await import('@/lib/crm/speicher'); mandate = (await ladeCrm()).mandate ?? []; } catch { mandate = []; }
  const frei = new Set(mandate.filter(m => !m.geloeschtAm && typeof m.gesellschaft === 'string' && gesellschaftFrei(team, m.gesellschaft)).map(m => m.id));
  return karten.filter(x => x.status !== 'gestartet' || (!!x.gestartet?.mandatId && frei.has(x.gestartet.mandatId)));
}

export async function GET(req: Request) {
  const s = await sicht(req);
  if (!s.k) return s.antwort!;
  const r = await gewonnenSicher(s.k);
  if (!r) return nein(503, NICHT_LESBAR);
  if (r.karten.length) await leseZugriff(req, 'kontakte', { anzahl: r.karten.length });
  const aus = s.team ? { ...r, karten: (await gestartetNurFrei(r.karten, s.team)).map(teamKarte) } : r;
  return NextResponse.json({ ok: true, ...aus }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function POST(req: Request) {
  const s = await sicht(req);
  if (!s.k) return s.antwort!;
  const bau = bauPruefen(req);
  if (bau) return bau;
  let body: Record<string, unknown>;
  try { body = (await jsonBegrenzt(req, 16 * 1024)) as Record<string, unknown>; }
  catch (e) { return jsonZuGross(e) ?? nein(400, 'Ungültige Anfrage.'); }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return nein(400, 'Ungültige Anfrage.');
  const wer = { art: 'person' as const, person: s.k.person };
  // Team-Konto startet nur in einer freigegebenen Gesellschaft (ohne Angabe gilt die Vorgabe der Brevo-Einstellungen — auch sie muss frei sein).
  if (s.team && body.aktion === 'starten') {
    let g: string | null;
    if (typeof body.gesellschaft === 'string' && body.gesellschaft) g = body.gesellschaft;
    else { const r = await gewonnenSicher(s.k); if (!r) return nein(503, NICHT_LESBAR); g = r.gesellschaft; }
    if (!gesellschaftFrei(s.team, g)) return nichtFreigegeben();
  }
  const r = body.aktion === 'starten'
    ? await gewonnenStarten({ id: body.id, stand: body.stand, gesellschaft: body.gesellschaft, firma: body.firma, sicht: s.k, wer })
    : body.aktion === 'verwerfen'
      ? await gewonnenVerwerfen({ id: body.id, stand: body.stand, sicht: s.k })
      : null;
  if (!r) return nein(400, 'Unbekannte Aktion.');
  // Dieselbe Regel wie im GET: eine in einer nicht freigegebenen Gesellschaft gestartete Karte gibt es für das Team-Konto nicht.
  if (s.team && r.karte?.status === 'gestartet' && !(await gestartetNurFrei([r.karte], s.team)).length) return nein(404, 'Diese Karte gibt es nicht (mehr).');
  if (!r.ok) return NextResponse.json(fuerTeam(r, s.team), { status: r.status, headers: { 'Cache-Control': 'no-store' } });
  return NextResponse.json(fuerTeam(r, s.team), { headers: { 'Cache-Control': 'no-store' } });
}
