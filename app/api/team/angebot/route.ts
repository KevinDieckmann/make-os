// ─── /api/team/angebot — Angebote & Verträge für Team-Konten (14.11., Kevin: „Stellen + senden, Rabatt braucht Freigabe.“) ────────────────
// NUR für operative Konten mit Modul `crm` (lib/zugang/freigabe.ts) — Inhaber und volle Mitglieder arbeiten in der Markttraktion (/api/crm/angebot).
// Sicht, Katalog, Prüfung und Fingerabdruck rechnet EINE reine Stelle: lib/crm/team-angebot.ts; der Umfang (Gesellschaften, Kontakte, Firmen,
// Deals) kommt aus lib/crm/team-sicht.ts `teamUmfang`. Geschrieben wird NUR über die vorhandenen Server-Wege (angebotSpeichern, angebotStellen,
// angebotFreigabeAnfragen, angebotAnnehmen/-Ablehnen, brevoBelegVorschau/-Senden mit Rahmen) — dieselben Regeln (Stand/409, Ampel, Art. 18,
// Werbesperre, Grenzen) wie ein Klick in der Markttraktion. Antworten tragen nur Whitelist-Felder (nie Absender-Schnappschuss, nie Deal/Mandat
// außerhalb der Sicht, nie Beträge außer denen der eigenen Angebote); jeder weitergereichte Text läuft durch `ohneFremdeNamen`.
//
// GET  → { angebote, vertraege, fertigstellen (je Entwurf team|inhaber), probelauf (nur eigene Gesellschaften), katalog je Gesellschaft, namen } · ?pdf=<angebotId> → das gestellte PDF (nur in der Sicht)
// POST → { aktion }:
//   speichern            { id?, stand?, felder, produkt?: { leistungId, optionIds? } } → Entwurf (Kontakt/Firma/Gesellschaft der Sicht; Produkt nur aus dem Katalog)
//   freigabe-anfragen    { id, stand }   → hält die Abweichungen + Fingerabdruck fest, EINE Glocke an die Inhaber (ohne Beträge)
//   stellen              { id, stand, nachfassenAm? } → Nummer + PDF; mit Abweichung ohne gültige Freigabe 409 `freigabe-noetig`
//   brevo-vorschau|brevo-senden { id, an?, anfrageId, … } → Angebot über Brevo (Absender MAKE Innovation), Rahmen = Sicht
//   angenommen           { id, stand }   → angenommen (Deal gewonnen, Vertragsentwurf entsteht wie bisher)
//   abgelehnt            { id, stand, grund } → abgelehnt (Grund Pflicht)
//   vertrag-brevo-vorschau|vertrag-brevo-senden { id, an?, anfrageId, … } → fertigen Vertrag (Entwurf aus einem angenommenen Angebot) über Brevo
//   vertrag-fertigstellen { id, stand, trotzdemWerbesperre? } → Vertrag fertigstellen (P5, 14.11., Kevin: „der Vertrag muss direkt sauber rausgehen“) —
//                        NUR, wenn er aus einem ANGENOMMENEN Angebot der Sicht kommt, das dem Katalog entspricht (Listenpreis) oder eine gültige Freigabe
//                        trägt, und die Vorlage keine Warnung hat (geprüfte Vorlage, kein abweichender Paragraph). Sonst bleibt das Fertigstellen bei
//                        den Inhabern (409 `inhaber`, EINE Glocke). Art. 18 → 409 gesperrt; Werbesperre → Rückfrage (409 `werbesperre`).
//   multipart { aktion: vertrag-unterschrift, id, stand, am?, datei (PDF ≤ 15 MB) } → unterschriebenen Vertrag hochladen (nur in der Sicht)
// Freigaben ENTSCHEIDEN gibt es hier nicht — nur /api/crm/angebot `freigabe-entscheiden` (Inhaber bzw. volles Mitglied per Sitzung).
// Nur per Sitzung — der Dienstweg (Manni, Takt, Skripte) bekommt 403. Unsichtbares → 403/404 ohne Namen.

import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { freigabeAus, nichtFreigegeben, type OperativeFreigabe } from '@/lib/zugang/freigabe-server';
import { modulFrei } from '@/lib/zugang/freigabe';
import { businessHaushaltVon } from '@/lib/zugang/konto-sicht-server';
import { bauPruefen } from '@/lib/bau/pruefen';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { ladeCrm } from '@/lib/crm/speicher';
import { kontakteFuerVerarbeitung } from '@/lib/crm/verarbeitung';
import { teamUmfang, teamGesellschaften, fremdeNamen, ohneFremdeNamen, NICHT_SICHTBAR, type TeamUmfang } from '@/lib/crm/team-sicht';
import {
  angebotImTeam, angebotFuerTeam, angeboteFuerTeam, vertragImTeam, vertraegeFuerTeam, teamKatalog, teamKatalogLeistungen, teamAngebotPruefen,
  freigabeFingerabdruck, freigabeGilt, FREIGABE_NOETIG, FREIGABE_ABGELEHNT,
} from '@/lib/crm/team-angebot';
import {
  AngebotFehler, angebotSpeichern, angebotStellen, angebotFreigabeAnfragen, angebotAnnehmen, angebotAblehnen, gesellschaftenLaden, mitStand,
} from '@/lib/crm/angebot-server';
import { mitVorgaben, type Gesellschaft } from '@/lib/crm/gesellschaften';
import { angebotVorlage, angebotTitelAus, produktTexteFuer } from '@/lib/crm/angebote';
import { angebotPositionenAusProdukt } from '@/lib/crm/produkt-karte';
import { OFFENE_STUFEN } from '@/lib/crm/pipeline';
import { WEG } from '@/lib/wege';
import { localDay } from '@/lib/zeit';
import type { Angebot, AngebotPosition, CrmBestand } from '@/lib/crm/typen';
import type { Kontakt } from '@/lib/make-one/crm';

export const dynamic = 'force-dynamic';

const NUR_SITZUNG = 'Nur aus einer eigenen Sitzung.';
const NICHT_GEFUNDEN = 'Nicht gefunden — oder nicht in deiner Freigabe.';
const nein = (status: number, fehler: string, extra: Record<string, unknown> = {}) => NextResponse.json({ ok: false, fehler, ...extra }, { status });

/** Tor: Haushalt des Inhabers, per Sitzung, operatives Konto MIT Modul `crm` — sonst 403. Haushalt für Absender/PDF/Verträge über `businessHaushaltVon`. */
async function tor(req: Request): Promise<{ person: string; f: OperativeFreigabe; haushalt: string } | Response> {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return nein(403, 'Nur im Haushalt des Inhabers.');
  if (zugang.dienst) return nein(403, NUR_SITZUNG);
  const f = await freigabeAus(req);
  if (!f || f.person !== zugang.person || !modulFrei(f, 'crm')) return nichtFreigegeben();
  const h = await businessHaushaltVon(req);
  if (!h || h.person !== zugang.person) return nein(403, 'Kein Haushalt für dieses Konto.');
  return { person: zugang.person, f, haushalt: h.haushalt };
}

interface Lage { crm: CrmBestand; kartei: Kontakt[]; u: TeamUmfang; gesellschaften: Gesellschaft[]; namen: string[] }
async function laden(t: { person: string; f: OperativeFreigabe; haushalt: string }): Promise<Lage> {
  const [crm, kartei, gesellschaften] = await Promise.all([ladeCrm(), kontakteFuerVerarbeitung(), gesellschaftenLaden(t.haushalt)]);
  const u = teamUmfang(crm, kartei, t.f, t.person);
  return { crm, kartei, u, gesellschaften, namen: fremdeNamen(crm, kartei, u) };
}

/** Kontext je Gesellschaft für Summen und Prüfung (Kleinunternehmer, Zahlungsziel der Vorgabe). */
function ctxFuer(l: Lage, gesellschaft: string) {
  const g = l.gesellschaften.find(x => x.id === gesellschaft);
  return { leistungen: l.crm.leistungen, kleinunternehmer: !!g?.kleinunternehmer, ...(g ? { zielVorgabe: mitVorgaben(g).zahlungszielTage } : {}) };
}
const teamSicht = (l: Lage, a: Angebot) => angebotFuerTeam(mitStand(a), l.u, ctxFuer(l, String(a.gesellschaft)));

/** Ein Angebot der Sicht (sonst null) — aus dem frischen Bestand. */
function angebotDerSicht(l: Lage, id: unknown): Angebot | null {
  if (typeof id !== 'string') return null;
  const a = (l.crm.angebote ?? []).find(x => x.id === id);
  return a && !a.archiviertAm && angebotImTeam(a, l.u) ? a : null;
}

/** Fehler eines Server-Wegs → Antwort mit Whitelist (nie `aktuell` mit vollem Datensatz), Text ohne fremde Namen. */
function ausFehler(e: unknown, namen: readonly string[]): Response {
  if (e instanceof AngebotFehler) {
    const x = e.extra as Record<string, unknown>;
    return nein(e.status, ohneFremdeNamen(e.message, namen), {
      ...(typeof x.grund === 'string' ? { grund: ohneFremdeNamen(x.grund, namen) } : {}),
      ...(Array.isArray(x.fehlt) ? { fehlt: x.fehlt.filter((s): s is string => typeof s === 'string').map(s => ohneFremdeNamen(s, namen)) } : {}),
      ...(x.ampel === 'rot' ? { ampel: 'rot' } : {}),
      ...(x.aktuell ? { neuLaden: true } : {}),
    });
  }
  const status = (e as { status?: number })?.status;
  if (typeof status === 'number' && status >= 400 && status < 600) return nein(status, ohneFremdeNamen((e as Error).message, namen));
  console.error('[team/angebot]', (e as Error)?.message);
  return nein(500, 'Nicht gespeichert — interner Fehler.');
}

// ── GET ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export async function GET(req: Request) {
  const t = await tor(req);
  if (t instanceof Response) return t;
  const l = await laden(t);
  const q = new URL(req.url).searchParams;
  const pdf = q.get('pdf');
  if (pdf !== null) {
    const a = angebotDerSicht(l, pdf);
    if (!a?.pdfDateiId) return nein(404, NICHT_GEFUNDEN);
    const [{ lesen }, { dateinameAscii }] = await Promise.all([import('@/lib/dateien/ablage'), import('@/lib/dateien/regeln')]);
    const d = await lesen(t.haushalt, a.pdfDateiId).catch(() => null);
    if (!d?.eintrag.datei) return nein(404, NICHT_GEFUNDEN);
    leseZugriff(req, 'firmen', { ids: [a.id] });
    const name = d.eintrag.datei.name;
    return new Response(new Uint8Array(d.bytes), {
      headers: {
        'Content-Type': d.eintrag.datei.typ, 'Content-Length': String(d.bytes.length),
        'Content-Disposition': `attachment; filename="${dateinameAscii(name)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
        'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Cache-Control': 'no-store, private',
      },
    });
  }
  const angebote = angeboteFuerTeam(l.crm.angebote ?? [], l.u).map(a => teamSicht(l, a));
  const { vertraegeLaden, mitStand: vertragMitStand } = await import('@/lib/vertraege/server');
  const alleVertraege = await vertraegeLaden(t.haushalt);
  const vertraege = vertraegeFuerTeam(alleVertraege.map(vertragMitStand), l.u);
  // P5: je Entwurf, wer ihn fertigstellt (`team` | `inhaber`) — damit die Oberfläche „Als Nächstes“ ehrlich zeigt; nie der Grund mit Beträgen.
  const fertigstellen = Object.fromEntries(alleVertraege.filter(v => v.status === 'entwurf' && vertragImTeam(v, l.u)).map(v => [v.id, teamDarfFertigstellen(l, v) ? 'inhaber' : 'team']));
  // P5: Probelauf „würde an Brevo gehen“ — nur Einträge der eigenen Gesellschaften (Sperren nie).
  const { ladeProbelauf } = await import('@/lib/brevo/aenderung-freigabe');
  const { probeFuer } = await import('@/lib/brevo/probelauf');
  const probelauf = probeFuer(await ladeProbelauf().catch(() => ({ eintraege: {} })), { gesellschaften: [...l.u.gesellschaften], kontakte: l.u.kontakte });
  const gesellschaften = teamGesellschaften(t.f);
  const katalog = Object.fromEntries(gesellschaften.map(g => [g, teamKatalog(l.crm.leistungen, g)]));
  const namen = await gesellschaftNamen(gesellschaften);
  leseZugriff(req, 'firmen', { anzahl: angebote.length });
  if (vertraege.length) leseZugriff(req, 'vertraege', { anzahl: vertraege.length });
  return NextResponse.json({ ok: true, angebote, vertraege, fertigstellen, probelauf, katalog, namen }, { headers: { 'Cache-Control': 'no-store, private' } });
}

/** Kennung → Anzeigename für genau diese Gesellschaften (Rückfall: die Kennung). */
async function gesellschaftNamen(ids: string[]): Promise<Record<string, string>> {
  const { einheitenNamen } = await import('@/lib/gesellschaften/sicht-server');
  const namen = await einheitenNamen().catch(() => new Map<string, string>());
  const aus: Record<string, string> = {};
  for (const id of ids) {
    let name: string | undefined;
    for (const [n, k] of namen) if (k === id && (!name || n.length > name.length)) name = n;
    aus[id] = name ?? id;
  }
  return aus;
}

// ── POST ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Felder, die ein Team-Konto am Entwurf setzen darf (Mandat, Titel-von-Hand und Deal-Wahl setzt die Route selbst). */
const TEAM_FELDER = ['gesellschaft', 'kontaktId', 'firmaId', 'dealId', 'titel', 'positionen', 'einleitung', 'schluss', 'gueltigBis', 'zahlungszielTage', 'zahlweise'] as const;

export async function POST(req: Request) {
  const t = await tor(req);
  if (t instanceof Response) return t;
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  if ((req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) return unterschriftHochladen(req, t);
  let b: Record<string, unknown>;
  try { b = (await jsonBegrenzt(req, 256 * 1024)) as Record<string, unknown>; } catch (e) { return jsonZuGross(e) ?? nein(400, 'Kein gültiges JSON.'); }
  if (!b || typeof b !== 'object') return nein(400, 'Kein gültiges JSON.');
  const wer = werAus(req);
  const l = await laden(t);
  try {
    switch (b.aktion) {
      case 'speichern': return await speichern(t, l, b, wer);
      case 'freigabe-anfragen': {
        const a = angebotDerSicht(l, b.id);
        if (!a) return nein(404, NICHT_GEFUNDEN);
        if (a.status !== 'entwurf') return nein(409, 'Nur ein Entwurf braucht eine Freigabe.');
        if (mitStand(a).stand !== b.stand) return nein(409, 'Wurde inzwischen geändert — neu geladen, bitte noch einmal.', { neuLaden: true });
        const abw = teamAngebotPruefen(a, l.crm.leistungen, ctxFuer(l, String(a.gesellschaft)));
        if (!abw.length) return nein(400, 'Dieses Angebot entspricht dem Katalog — es braucht keine Freigabe, du kannst es direkt stellen.');
        const neu = await angebotFreigabeAnfragen({ id: a.id, stand: b.stand, person: t.person, abweichungen: abw, fingerabdruck: freigabeFingerabdruck(a), wer });
        // EINE Glocke an die Inhaber — ohne Beträge, ohne Namen; der Link führt zum Angebot in der Markttraktion.
        const { anInhaber } = await import('@/lib/crm/team-inhaber');
        await anInhaber({ titel: 'Ein Team-Angebot wartet auf Freigabe', link: WEG.angebot({ angebotId: a.id }), bezug: `af-${a.id}`.slice(0, 80), von: t.person }).catch(() => 0);
        return NextResponse.json({ ok: true, angebot: teamSicht(l, neu), text: 'Freigabe angefragt — sobald die Inhaberin bzw. der Inhaber zustimmt, kannst du stellen.' });
      }
      case 'stellen': {
        const a = angebotDerSicht(l, b.id);
        if (!a) return nein(404, NICHT_GEFUNDEN);
        const abw = a.status === 'entwurf' ? teamAngebotPruefen(a, l.crm.leistungen, ctxFuer(l, String(a.gesellschaft))) : [];
        if (abw.length && !freigabeGilt(a)) {
          const abgelehnt = a.freigabe?.ergebnis === 'nein' && a.freigabe.fingerabdruck === freigabeFingerabdruck(a);
          return nein(409, abgelehnt ? FREIGABE_ABGELEHNT : FREIGABE_NOETIG, { grund: abgelehnt ? 'freigabe-abgelehnt' : 'freigabe-noetig', abweichungen: abw });
        }
        // Deal nur aus der Sicht: sonst nähme das Stellen einen offenen Deal einer anderen Gesellschaft (`angebotStellen` sucht an Person/Firma).
        if (a.status === 'entwurf' && !dealWahlInSicht(a, l)) return nein(409, 'Bitte das Angebot einmal speichern — der Deal wird dabei auf deine Freigabe gesetzt. Nichts gestellt.', { neuLaden: true });
        const r = await angebotStellen({ id: a.id, stand: b.stand, person: t.person, haushalt: t.haushalt, nachfassenAm: b.nachfassenAm, wer });
        return NextResponse.json({ ok: true, angebot: teamSicht(l, r.angebot), hinweise: r.hinweise.map(h => ohneFremdeNamen(h, l.namen)) });
      }
      case 'brevo-vorschau':
      case 'brevo-senden':
      case 'vertrag-brevo-vorschau':
      case 'vertrag-brevo-senden': {
        const vertrag = String(b.aktion).startsWith('vertrag-');
        if (vertrag) {
          const { vertraegeLaden } = await import('@/lib/vertraege/server');
          const v = (await vertraegeLaden(t.haushalt)).find(x => x.id === b.id);
          if (!v || !vertragImTeam(v, l.u)) return nein(404, NICHT_GEFUNDEN);
        } else if (!angebotDerSicht(l, b.id)) return nein(404, NICHT_GEFUNDEN);
        const id = String(b.id);
        const scope = { gesellschaften: [...l.u.gesellschaften], kontaktIds: [...l.u.kontakte] };
        const { brevoBelegSenden, brevoBelegVorschau } = await import('@/lib/brevo/beleg-senden');
        const art = vertrag ? 'vertrag' as const : 'angebot' as const;
        const r = String(b.aktion).endsWith('vorschau')
          ? await brevoBelegVorschau({ art, id, person: t.person, haushalt: t.haushalt, an: b.an }, scope)
          : await brevoBelegSenden({ art, id, person: t.person, haushalt: t.haushalt, anfrageId: b.anfrageId, an: b.an, trotzdemWerbesperre: b.trotzdemWerbesperre === true, uwgBestaetigt: b.uwgBestaetigt === true, trotzdem: b.trotzdem === true, wer }, scope);
        const body = { ...r.body };
        if (typeof body.fehler === 'string') body.fehler = ohneFremdeNamen(body.fehler, l.namen);
        return NextResponse.json(body, { status: r.status });
      }
      case 'angenommen': {
        const a = angebotDerSicht(l, b.id);
        if (!a) return nein(404, NICHT_GEFUNDEN);
        const r = await angebotAnnehmen({ id: a.id, stand: b.stand, person: t.person, haushalt: t.haushalt, wer });
        const frisch = await laden(t);
        return NextResponse.json({ ok: true, angebot: teamSicht(frisch, r.angebot), ...(r.vertrag.vertragId ? { vertragId: r.vertrag.vertragId } : {}), text: 'Angenommen — der Vertragsentwurf liegt bereit. Als Nächstes: Vertrag fertigstellen und senden.' });
      }
      case 'abgelehnt': {
        const a = angebotDerSicht(l, b.id);
        if (!a) return nein(404, NICHT_GEFUNDEN);
        const r = await angebotAblehnen({ id: a.id, stand: b.stand, person: t.person, grund: b.grund, wiedervorlage: b.wiedervorlage, wer });
        return NextResponse.json({ ok: true, angebot: teamSicht(l, r.angebot) });
      }
      case 'vertrag-fertigstellen': return await vertragFertig(t, l, b, wer);
      case 'vertrag-unterschrift': return nein(415, 'Die Unterschrift als multipart/form-data hochladen (aktion, id, stand, datei).');
      case 'freigabe-entscheiden': return nein(403, 'Team-Konten entscheiden keine Freigaben — das macht die Inhaberin bzw. der Inhaber.');
      case 'loeschen': return nein(403, 'Löschen gibt es für Team-Konten nicht.');
      default: return nein(400, 'aktion: speichern, freigabe-anfragen, stellen, brevo-vorschau, brevo-senden, angenommen, abgelehnt, vertrag-fertigstellen, vertrag-brevo-vorschau, vertrag-brevo-senden oder vertrag-unterschrift.');
    }
  } catch (e) { return ausFehler(e, l.namen); }
}

/** Steht die Deal-Wahl am Entwurf innerhalb der Sicht? (`deal` nur mit offenem Deal der Sicht, sonst `neu` ohne Deal) */
function dealWahlInSicht(a: Angebot, l: Lage): boolean {
  if (a.dealWahl === 'neu') return !a.dealId;
  return a.dealWahl === 'deal' && !!a.dealId && l.u.deals.has(a.dealId) && l.crm.chancen.some(c => c.id === a.dealId && OFFENE_STUFEN.includes(c.stufe));
}

async function speichern(t: { person: string; haushalt: string }, l: Lage, b: Record<string, unknown>, wer: ReturnType<typeof werAus>): Promise<Response> {
  const roh = (b.felder && typeof b.felder === 'object' ? b.felder : {}) as Record<string, unknown>;
  const felder: Record<string, unknown> = {};
  for (const k of TEAM_FELDER) if (k in roh) felder[k] = roh[k];
  const alt = b.id !== undefined ? angebotDerSicht(l, b.id) : null;
  if (b.id !== undefined && !alt) return nein(404, NICHT_GEFUNDEN);
  if (alt && alt.status !== 'entwurf') return nein(409, 'Gestellt und festgeschrieben — Änderungen nur als neue Version (die macht die Inhaberin bzw. der Inhaber).');
  // Gesellschaft: freigegeben; bei EINER Freigabe gilt sie für einen neuen Entwurf von selbst.
  const gs = [...l.u.gesellschaften];
  const gesellschaft = String(felder.gesellschaft ?? alt?.gesellschaft ?? (gs.length === 1 ? gs[0] : ''));
  if (!gesellschaft) return nein(400, 'Bitte die Gesellschaft wählen.');
  if (!l.u.gesellschaften.has(gesellschaft)) return nein(403, NICHT_SICHTBAR);
  felder.gesellschaft = gesellschaft;
  const kontaktId = (felder.kontaktId ?? alt?.kontaktId) as string | undefined;
  if (!kontaktId) return nein(400, 'Bitte die Person wählen, an die das Angebot geht.');
  if (!l.u.kontakte.has(kontaktId)) return nein(403, NICHT_SICHTBAR);
  const kontakt = l.kartei.find(k => k.id === kontaktId);
  const firmaId = ('firmaId' in felder ? felder.firmaId : alt?.firmaId ?? kontakt?.firmaId) as string | null | undefined;
  if (firmaId && !l.u.firmen.has(firmaId)) return nein(403, NICHT_SICHTBAR);
  felder.firmaId = firmaId || null;
  // Deal nur aus der Sicht (offen) — sonst „neuer Deal“; ein Mandat setzt das Team-Konto nie.
  const dealId = (felder.dealId ?? alt?.dealId) as string | undefined;
  const dealOk = !!dealId && l.u.deals.has(dealId) && l.crm.chancen.some(c => c.id === dealId && OFFENE_STUFEN.includes(c.stufe));
  felder.dealId = dealOk ? dealId : null;
  felder.dealWahl = dealOk ? 'deal' : 'neu';
  felder.mandatId = null;
  // Produkt aus dem Katalog anhängen (Positionen rechnet der Server — Listenpreis, Leistungstext).
  let positionen = (Array.isArray(felder.positionen) ? felder.positionen : alt?.positionen ?? []) as AngebotPosition[];
  const g = l.gesellschaften.find(x => x.id === gesellschaft);
  const produkt = b.produkt as { leistungId?: unknown; optionIds?: unknown } | undefined;
  if (produkt) {
    const leistung = teamKatalogLeistungen(l.crm.leistungen, gesellschaft).find(x => x.id === produkt.leistungId);
    if (!leistung) return nein(403, 'Dieses Produkt steht nicht im Katalog deiner Gesellschaft.');
    const optionen = Array.isArray(produkt.optionIds) ? produkt.optionIds.filter((x): x is string => typeof x === 'string').slice(0, 20) : [];
    const n = positionen.length;
    positionen = [...positionen, ...angebotPositionenAusProdukt(leistung, optionen, { idBasis: `p-${n + 1}-${randomUUID().slice(0, 8)}`, kleinunternehmer: !!g?.kleinunternehmer })];
    felder.positionen = positionen;
  }
  // Titel und Texte: leer → aus dem Produkt bzw. der Vorlage (wie der Editor).
  const firma = firmaId ? l.crm.firmen.find(f => f.id === firmaId)?.name : undefined;
  const titel = String(felder.titel ?? alt?.titel ?? '').trim() || angebotTitelAus({ positionen }, l.crm.leistungen, firma ?? null);
  felder.titel = titel;
  const einl = String(felder.einleitung ?? alt?.einleitung ?? '').trim();
  const schl = String(felder.schluss ?? alt?.schluss ?? '').trim();
  if (!einl || !schl) {
    const v = angebotVorlage({ anrede: kontakt?.anrede === 'Du' ? 'Du' : 'Sie', ...(kontakt?.vorname ? { vorname: kontakt.vorname } : {}), ...(kontakt?.nachname ? { nachname: kontakt.nachname } : {}), titel, ...(g ? { absender: mitVorgaben(g).name } : {}), ...(firma ? { firma } : {}), heute: localDay() }, produktTexteFuer({ positionen }, l.crm.leistungen));
    if (!einl) felder.einleitung = v.einleitung;
    if (!schl) felder.schluss = v.schluss;
  }
  const a = await angebotSpeichern({ ...(alt ? { id: alt.id } : {}), felder, stand: b.stand, person: t.person, haushalt: t.haushalt, wer });
  return NextResponse.json({ ok: true, angebot: teamSicht(l, a) });
}

// ── Vertrag fertigstellen und Unterschrift (P5) ──────────────────────────────────────────────────────────────────────────────────────────

const INHABER_TEXT = 'Diesen Vertrag stellen die Inhaberin bzw. der Inhaber fertig — sie haben eine Nachricht bekommen. Nichts fertiggestellt.';

/**
 * Darf ein Team-Konto diesen Vertrags-Entwurf fertigstellen? (rein über die Lage) — `null` = ja, sonst der Grund für die Inhaber.
 * Regel: Entwurf aus einem angenommenen Angebot der Sicht; das Angebot entspricht dem Katalog oder trägt eine gültige Freigabe.
 */
function teamDarfFertigstellen(l: Lage, v: { angebotId?: string; status: string }): string | null {
  if (v.status !== 'entwurf') return null;
  if (!v.angebotId) return 'Der Vertrag kommt nicht aus einem Angebot.';
  const a = angebotDerSicht(l, v.angebotId);
  if (!a || a.status !== 'angenommen') return 'Das Angebot zum Vertrag ist (noch) nicht angenommen.';
  const abw = teamAngebotPruefen(a, l.crm.leistungen, ctxFuer(l, String(a.gesellschaft)));
  if (abw.length && !freigabeGilt(a)) return 'Das Angebot weicht vom Katalog ab und hat keine gültige Freigabe.';
  return null;
}

async function inhaberUebernehmen(t: { person: string }, v: { id: string }, grund: string): Promise<Response> {
  const { anInhaber } = await import('@/lib/crm/team-inhaber');
  await anInhaber({ titel: 'Ein Team-Vertrag wartet auf Fertigstellung', link: WEG.vertrag({ vertragId: v.id }), bezug: `vf-${v.id}`.slice(0, 80), von: t.person }).catch(() => 0);
  return nein(409, INHABER_TEXT, { grund: 'inhaber', warum: grund });
}

/** Art. 18: die Person ist eingeschränkt — Sicht fehlt in `l.kartei` (kontakteFuerVerarbeitung), deshalb die volle Kartei nur für diese Prüfung. */
async function eingeschraenkt(kontaktId: string | undefined): Promise<boolean> {
  if (!kontaktId) return false;
  const alle = await kontakteFuerVerarbeitung({ mitEingeschraenkten: true }).catch(() => [] as Kontakt[]);
  return !!alle.find(k => k.id === kontaktId)?.eingeschraenkt;
}
const GESPERRT = 'Die Verarbeitung dieser Person ist eingeschränkt (Art. 18 DSGVO) — kein Vertrag, kein Versand. Nichts fertiggestellt.';

async function vertragFertig(t: { person: string; f: OperativeFreigabe; haushalt: string }, l: Lage, b: Record<string, unknown>, wer: ReturnType<typeof werAus>): Promise<Response> {
  const { vertraegeLaden, vertragFertigstellen, mitStand: vertragMitStand } = await import('@/lib/vertraege/server');
  const v = (await vertraegeLaden(t.haushalt)).find(x => x.id === b.id);
  if (!v || !l.u.gesellschaften.has(String(v.gesellschaft))) return nein(404, NICHT_GEFUNDEN);
  if (await eingeschraenkt(v.kontaktId)) return nein(409, GESPERRT, { grund: 'eingeschraenkt' });
  if (!vertragImTeam(v, l.u)) return nein(404, NICHT_GEFUNDEN);
  if (v.status !== 'entwurf') return nein(409, `Schon fertiggestellt (${v.nummer ?? v.status}).`, { neuLaden: true });
  if (vertragMitStand(v).stand !== b.stand) return nein(409, 'Wurde inzwischen geändert — neu geladen, bitte noch einmal.', { neuLaden: true });
  const nicht = teamDarfFertigstellen(l, v);
  if (nicht) return inhaberUebernehmen(t, v, nicht);
  const k = l.kartei.find(x => x.id === v.kontaktId);
  if (k?.werbesperre && b.trotzdemWerbesperre !== true) {
    return nein(409, 'Für diese Person ist eine Werbesperre vermerkt. Ein Vertrag zu einem angenommenen Angebot ist keine Werbung — trotzdem fertigstellen?', { grund: 'werbesperre' });
  }
  try {
    // Nie `trotzdem` vom Team-Konto: eine Warnung der Vorlage (ungeprüft, abweichende Paragraphen) entscheiden die Inhaber.
    const r = await vertragFertigstellen({ haushalt: t.haushalt, person: t.person, id: v.id, stand: b.stand, wer });
    const [neu] = vertraegeFuerTeam([vertragMitStand(r.vertrag)], l.u);
    return NextResponse.json({ ok: true, vertrag: neu, text: 'Fertiggestellt — als Nächstes: Mail-Vorschau ansehen und den Vertrag senden.' });
  } catch (e) {
    if ((e as { extra?: { grund?: string } })?.extra?.grund === 'warnung') return inhaberUebernehmen(t, v, 'Die Vorlage braucht eine Bestätigung.');
    throw e;
  }
}

const UNTERSCHRIFT_MAX = 15 * 1024 * 1024;

/** Unterschriebenen Vertrag hochladen (multipart) — derselbe Server-Weg wie unter Vertrieb › Verträge, aber nur in der Sicht des Team-Kontos. */
async function unterschriftHochladen(req: Request, t: { person: string; f: OperativeFreigabe; haushalt: string }): Promise<Response> {
  const art = req.headers.get('content-type') ?? '';
  const { begrenztLesen } = await import('@/lib/dateien/begrenzt-lesen');
  const roh = await begrenztLesen(req, UNTERSCHRIFT_MAX + 64 * 1024);
  if (!roh) return nein(413, 'Datei zu groß (höchstens 15 MB).');
  let form: FormData;
  try { form = await new Response(new Uint8Array(roh), { headers: { 'content-type': art } }).formData(); } catch { return nein(400, 'Upload nicht lesbar.'); }
  if (form.get('aktion') !== 'vertrag-unterschrift') return nein(400, 'aktion: vertrag-unterschrift (als multipart).');
  const datei = form.get('datei');
  if (!datei || typeof datei === 'string' || !datei.size) return nein(400, 'Datei fehlt.');
  const l = await laden(t);
  const { vertraegeLaden, vertragUnterschrieben, mitStand: vertragMitStand } = await import('@/lib/vertraege/server');
  const id = String(form.get('id') ?? '');
  const v = (await vertraegeLaden(t.haushalt)).find(x => x.id === id);
  if (!v || !vertragImTeam(v, l.u)) return nein(404, NICHT_GEFUNDEN);
  try {
    const r = await vertragUnterschrieben({
      haushalt: t.haushalt, person: t.person, id: v.id, stand: String(form.get('stand') ?? ''), am: form.get('am') ?? undefined,
      datei: { bytes: Buffer.from(await datei.arrayBuffer()), name: datei.name || 'Vertrag unterschrieben.pdf' }, wer: werAus(req),
    });
    const [neu] = vertraegeFuerTeam([vertragMitStand(r.vertrag)], l.u);
    return NextResponse.json({ ok: true, vertrag: neu, hinweise: r.hinweise.map(h => ohneFremdeNamen(h, l.namen)), text: 'Unterschrieben abgelegt — der Abschluss ist komplett.' });
  } catch (e) { return ausFehler(e, l.namen); }
}
