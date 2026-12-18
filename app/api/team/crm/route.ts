// ─── /api/team/crm — Kontakte & Deals für Team-Konten (13.11. spät, Kevin: „dürfen nur auf die Sachen zugreifen, die ihnen freigegeben
// sind. Das ist ganz wichtig.“) ─────────────────────────────────────────────────────────────────────────────────────────────────────────
// NUR für operative Konten mit dem Modul `crm` (lib/zugang/freigabe.ts) — alle anderen bekommen 403 (Inhaber und volle Mitglieder arbeiten
// in der Markttraktion wie bisher; die CRM-/Kartei-Routen bleiben für Team-Konten gesperrt, die Middleware lässt nur DIESE Route durch).
// Was sichtbar ist, rechnet EINE reine Stelle: lib/crm/team-sicht.ts (`crmFuerTeam`, `teamUmfang`, `darf…`).
//
// GET  → die gefilterte Sicht (Whitelist je Feld), ETag mit Person + Freigabe. Dazu (14.11.) `powerHour` = die Power Hour des Kontos aus dem
//        festen Regelwerk über genau diese Sicht (lib/crm/team-powerhour.ts, ohne KI) und `brevoSenden` = darf der Knopf „Aus Brevo-Vorlage
//        senden“ erscheinen (Brevo eingerichtet + Schreiben an; die Prüfung je Kontakt macht /api/brevo/senden).
// POST → { aktion } — kontakt-neu · kontakt-teil · deal-neu · deal-teil · aktivitaet · followup. Jede Aktion prüft ZUERST gegen die Sicht
//        (unsichtbar → 403, nie still ignoriert) und schreibt dann über den VORHANDENEN Weg (personAnlegen, Kartei-PATCH, dealAnlegen,
//        wendeCrmAn, Aktivitäts- und Follow-up-Route) — dieselben Regeln (Stand/409, Art. 18, Werbesperre, Grenzen) wie ein Klick in der
//        Markttraktion. Antworten tragen nie Daten außerhalb der Sicht (der Browser lädt danach neu). Löschen gibt es hier nicht (403).
// Nur per Sitzung — der Dienstweg (Manni, Takt, Skripte) bekommt 403.

import { NextResponse } from 'next/server';
import { imHaushaltDesInhabers } from '@/lib/zugang/haushalt-inhaber';
import { freigabeAus, nichtFreigegeben, type OperativeFreigabe } from '@/lib/zugang/freigabe-server';
import { modulFrei } from '@/lib/zugang/freigabe';
import { bauPruefen } from '@/lib/bau/pruefen';
import { BAU_KOPF } from '@/lib/bau/kennung';
import { jsonBegrenzt, jsonZuGross } from '@/lib/zugang/json-grenze';
import { etagAus, unveraendert, jsonAntwort } from '@/lib/http/json-antwort';
import { speicherStand } from '@/lib/store/local-db';
import { leseZugriff } from '@/lib/store/leseprotokoll';
import { werAus } from '@/lib/store/aenderungsprotokoll';
import { mitStand } from '@/lib/store/fingerabdruck';
import { ladeCrm, aendereCrm, wendeCrmAn, type CrmAnwendung } from '@/lib/crm/speicher';
import { crmMitStand } from '@/lib/crm/crm-stand';
import { kontakteFuerVerarbeitung } from '@/lib/crm/verarbeitung';
import { aendereKontakte } from '@/lib/crm/kartei-schreiben';
import { crmFuerTeam, teamUmfang, darfKontaktSchreiben, darfDealSchreiben, darfDealAnlegen, darfAktivitaet, darfFollowupAnlegen, followupSichtbar, teamGesellschaften, offeneDealsDaneben, fremdeNamen, ohneFremdeNamen, NICHT_SICHTBAR, type TeamUmfang } from '@/lib/crm/team-sicht';
import { localDay } from '@/lib/zeit';
import { teamPowerHour } from '@/lib/crm/team-powerhour';
import { brevoKonfiguriert } from '@/lib/brevo/konfig';
import { brevoSchreibenAn } from '@/lib/brevo/api';
import type { Kontakt } from '@/lib/make-one/crm';
import type { ListenOp } from '@/lib/sync';

export const dynamic = 'force-dynamic';

const NUR_SITZUNG = 'Nur aus einer eigenen Sitzung.';

/** Tor: Haushalt des Inhabers, per Sitzung, operatives Konto MIT Modul `crm` — sonst 403. */
async function tor(req: Request): Promise<{ person: string; f: OperativeFreigabe } | Response> {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return NextResponse.json({ ok: false, fehler: 'Nur im Haushalt des Inhabers.' }, { status: 403 });
  if (zugang.dienst) return NextResponse.json({ ok: false, fehler: NUR_SITZUNG }, { status: 403 });
  const f = await freigabeAus(req);
  // Kein operatives Konto (Inhaber, volles Mitglied): die Markttraktion ist ihr Weg — diese Sicht gilt nur für Team-Konten.
  if (!f || f.person !== zugang.person || !modulFrei(f, 'crm')) return nichtFreigegeben();
  return { person: zugang.person, f };
}

/** Bestand und Kartei (ohne Art.-18-Personen — `kontakteFuerVerarbeitung`) und daraus der sichtbare Umfang. */
async function laden(person: string, f: OperativeFreigabe) {
  const [crm, kartei] = await Promise.all([ladeCrm(), kontakteFuerVerarbeitung()]);
  return { crm, kartei, umfang: teamUmfang(crm, kartei, f, person) };
}

export async function GET(req: Request) {
  const t = await tor(req);
  if (t instanceof Response) return t;
  // Anzeigenamen NUR der freigegebenen Gesellschaften (feste + Register) — nie die Liste aller Gesellschaften der Instanz.
  const namen = await gesellschaftNamen(teamGesellschaften(t.f));
  const brevoSenden = brevoKonfiguriert() && brevoSchreibenAn();
  const etag = etagAus('tc2', await speicherStand(['crm', 'kontakte']), t.person, t.f.gesellschaften.join(','), t.f.module.join(','), localDay(), JSON.stringify(namen), brevoSenden ? 'b1' : 'b0');
  const gleich = unveraendert(req, etag);
  if (gleich) return gleich;
  const { crm, kartei } = await laden(t.person, t.f);
  // Stand je Eintrag VOR dem Filtern rechnen — er beschreibt den gespeicherten Datensatz (Änderungen laufen mit Stand, 409).
  const sicht = crmFuerTeam(crmMitStand(crm), mitStand(kartei), t.f, t.person);
  leseZugriff(req, 'kontakte', { anzahl: sicht.kontakte.length });
  const powerHour = teamPowerHour(crm, kartei, t.f, t.person, localDay());
  return jsonAntwort(req, { ok: true, ...sicht, namen, powerHour, brevoSenden }, etag);
}

/** Kennung → Anzeigename für genau diese Gesellschaften (Rückfall: die Kennung). */
async function gesellschaftNamen(ids: string[]): Promise<Record<string, string>> {
  const { einheitenNamen } = await import('@/lib/gesellschaften/sicht-server');
  const namen = await einheitenNamen().catch(() => new Map<string, string>());
  const aus: Record<string, string> = {};
  for (const id of ids) {
    let name: string | undefined;
    for (const [n, k] of namen) if (k === id && (!name || n.length > name.length)) name = n; // der lange Name vor dem Kurznamen
    aus[id] = name ?? id;
  }
  return aus;
}

// ── POST ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const nein = (status: number, fehler: string) => NextResponse.json({ ok: false, fehler }, { status });
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : undefined);
const tag = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

/** Eine vorhandene Route im selben Prozess aufrufen — mit der Person der Sitzung und der Bau-Kennung, ohne Dienstschlüssel. */
async function weiter(req: Request, pfad: string, methode: 'POST' | 'PATCH', body: unknown, laden: () => Promise<Record<string, (r: Request) => Promise<Response>>>): Promise<{ status: number; daten: Record<string, unknown> }> {
  const kopf = new Headers({ 'content-type': 'application/json' });
  const user = req.headers.get('x-make-user'); if (user) kopf.set('x-make-user', user);
  const bau = req.headers.get(BAU_KOPF); if (bau) kopf.set(BAU_KOPF, bau);
  const mod = await laden();
  const r = await mod[methode](new Request(new URL(pfad, req.url), { method: methode, headers: kopf, body: JSON.stringify(body) }));
  let daten: Record<string, unknown> = {};
  try { daten = (await r.json()) as Record<string, unknown>; } catch { /* leer */ }
  return { status: r.status, daten };
}

const GETEILT_FOLLOWUP = 'Festgehalten. Der nächste Schritt steht als dein Follow-up — am Kontakt selbst bleibt er, wie er war (geteilter Kontakt).';
const GETEILT_FOLLOWUP_FEHLT = 'Festgehalten. Den nächsten Schritt bitte als Follow-up anlegen (am geteilten Kontakt wird er nicht gesetzt).';

/** Nächster Schritt / Wiedervorlage an einem geteilten Kontakt → Text und Tag des eigenen Follow-ups (nie in der Vergangenheit). */
function geteiltFollowup(naechster: { text?: unknown; datum?: unknown } | undefined, wiedervorlage: unknown, heute = localDay()): { text: string; faellig: string } | null {
  const ntag = naechster ? tag(naechster.datum) : undefined;
  const faellig = ntag ?? tag(wiedervorlage);
  if (!faellig) return null;
  const t = (naechster && ntag ? text(naechster.text, 300) : undefined) || 'Wiedervorlage';
  return { text: t, faellig: faellig < heute ? heute : faellig };
}

/** Nur die Rückmeldung — nie Datensätze (Kontakt, Konflikt-Einträge, Kartei) aus der weitergereichten Antwort. */
// Jeder weitergereichte Text läuft durch `ohneFremdeNamen` (lib/crm/team-sicht.ts): nennt er einen Namen außerhalb der Freigabe → neutraler Satz.
function nurRueckmeldung(w: { status: number; daten: Record<string, unknown> }, namen: readonly string[]): Response {
  const d = w.daten;
  const sauber = (v: unknown) => (typeof v === 'string' ? ohneFremdeNamen(v, namen) : undefined);
  const fehler = sauber(typeof d.fehler === 'string' ? d.fehler : d.error);
  const ok = w.status < 400 && d.ok !== false;
  const hinweis = sauber(d.hinweis), textOk = sauber(d.text);
  return NextResponse.json({
    ok, ...(fehler ? { fehler } : {}), ...(hinweis ? { hinweis } : {}), ...(textOk ? { text: textOk } : {}),
    ...(d.schonDa === true ? { schonDa: true } : {}), ...(d.neuLaden === true ? { neuLaden: true } : {}), ...(Array.isArray(d.konflikte) ? { konflikt: true } : {}),
  }, { status: w.status });
}

export async function POST(req: Request) {
  const t = await tor(req);
  if (t instanceof Response) return t;
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  let b: Record<string, unknown>;
  try { b = await jsonBegrenzt(req, 64 * 1024); } catch (e) { return jsonZuGross(e) ?? nein(400, 'Kein JSON.'); }
  const { person, f } = t;
  const { crm, kartei, umfang: u } = await laden(person, f);
  const namen = fremdeNamen(crm, kartei, u);

  switch (b.aktion) {
    case 'kontakt-neu': return kontaktNeu(req, b, person, u, crm.firmen);
    case 'kontakt-teil': {
      const id = String(b.id ?? '');
      const felder = (b.felder && typeof b.felder === 'object' ? b.felder : {}) as Record<string, unknown>;
      const p = darfKontaktSchreiben(u, id, felder);
      if (!p.ok) return nein(p.status, p.fehler);
      const fertig = { ...felder };
      if ('werbesperre' in fertig) fertig.werbesperre = { seit: localDay(), grund: String((felder.werbesperre as { grund: string }).grund).trim().slice(0, 300) };
      const { PATCH } = await import('@/app/api/state/kontakte/route');
      return nurRueckmeldung(await weiter(req, '/api/state/kontakte', 'PATCH', { ops: [{ op: 'teil', id, felder: fertig, ...(typeof b.stand === 'string' ? { stand: b.stand } : {}) }] }, async () => ({ PATCH })), namen);
    }
    case 'deal-neu': {
      const e = { gesellschaft: b.gesellschaft, kontaktIds: b.kontaktIds, firmaId: b.firmaId || undefined };
      const p = darfDealAnlegen(u, e);
      if (!p.ok) return nein(p.status, p.fehler);
      const schritt = (b.schritt ?? {}) as Record<string, unknown>;
      // Nur offene Deals IN der Sicht zählen als „schon offen“ (409 mit Titel). Ein offener Deal nur außerhalb wird nie genannt — der neue Deal
      // entsteht trotzdem (eine Ablehnung verriete ihn) und die Inhaber bekommen eine neutrale Glocke (lib/crm/team-sicht.ts › offeneDealsDaneben).
      const daneben = offeneDealsDaneben({ kontaktIds: Array.isArray(b.kontaktIds) ? (b.kontaktIds as string[]).filter(x => typeof x === 'string') : [], ...(typeof e.firmaId === 'string' ? { firmaId: e.firmaId } : {}) }, crm, kartei, u);
      if (daneben.sichtbar && b.trotzdem !== true) {
        return NextResponse.json({ ok: false, fehler: `Es gibt schon einen offenen Deal: „${daneben.sichtbar.titel}“. Lieber dort weiterarbeiten — oder bewusst einen zweiten anlegen.`, zweiter: true, offen: daneben.sichtbar }, { status: 409 });
      }
      const { dealAnlegen } = await import('@/lib/crm/deal-anlegen');
      const r = await dealAnlegen({
        titel: text(b.titel, 160) || undefined, kontaktIds: (b.kontaktIds as string[]).slice(0, 20), ...(typeof e.firmaId === 'string' ? { firmaId: e.firmaId } : {}),
        art: typeof b.art === 'string' ? (b.art as never) : undefined, schritt: { text: text(schritt.text, 300), datum: tag(schritt.datum) },
        gesellschaft: e.gesellschaft as never, erwartetAm: tag(b.erwartetAm), notiz: text(b.notiz, 2000) || undefined, startWunsch: tag(b.startWunsch),
        besitzer: person, trotzdem: b.trotzdem === true || daneben.fremd > 0,
      }, person, undefined, werAus(req));
      if (!r.ok) {
        // Ein offener Deal AUSSERHALB der Sicht wird nie genannt (Titel, Kennung) — auch nicht, dass es ihn gibt (seit eben entstanden).
        const offenSichtbar = r.offen && u.deals.has(r.offen.id);
        if (r.offen && !offenSichtbar) return nein(409, 'Wurde inzwischen geändert — bitte neu laden und noch einmal.');
        return NextResponse.json({ ok: false, fehler: ohneFremdeNamen(r.fehler, namen), ...(offenSichtbar ? { zweiter: true, offen: r.offen } : {}) }, { status: r.status });
      }
      if (daneben.fremd > 0) {
        const { anInhaber } = await import('@/lib/crm/team-inhaber');
        const { WEG } = await import('@/lib/wege');
        await anInhaber({ titel: 'Team-Konto hat einen Deal angelegt — an derselben Firma läuft schon ein weiterer offener Deal. Bitte abstimmen.', link: WEG.deal(r.chance.id), bezug: `dz-${r.chance.id}`, von: person });
      }
      return NextResponse.json({ ok: true, id: r.chance.id, text: ohneFremdeNamen(r.text, namen) });
    }
    case 'deal-teil': {
      const id = String(b.id ?? '');
      const felder = (b.felder && typeof b.felder === 'object' ? b.felder : {}) as Record<string, unknown>;
      const p = darfDealSchreiben(u, id, felder);
      if (!p.ok) return nein(p.status, p.fehler);
      if (typeof b.stand !== 'string') return nein(400, 'Stand fehlt — bitte neu laden.');
      const ops = [{ liste: 'chancen', op: 'teil', id, felder, stand: b.stand }] as unknown as ListenOp[];
      const halter: { r?: CrmAnwendung } = {};
      await aendereCrm(cur => { halter.r = wendeCrmAn(cur, ops, new Date().toISOString(), person, {}); return halter.r.bestand; }, werAus(req));
      const e = halter.r!;
      if (e.konflikte.length) return NextResponse.json({ ok: false, fehler: 'Wurde inzwischen geändert — neu geladen, bitte noch einmal.', konflikt: true }, { status: 409 });
      if (e.sperren.length) return nein(409, e.sperren.map(s => s.text).join(' · '));
      if (e.grenze.length) return nein(413, e.grenze.join(' · '));
      if (e.ungueltig?.length) return nein(400, e.ungueltig.join(' · '));
      if (e.abgelehnt?.length) return nein(409, e.abgelehnt.join(' · '));
      if (e.fehler.length) return nein(409, e.fehler.join(' · '));
      return NextResponse.json({ ok: true });
    }
    case 'aktivitaet': {
      const id = String(b.id ?? '');
      const p = darfAktivitaet(u, id, b.art, b.bezug);
      if (!p.ok) return nein(p.status, p.fehler);
      const naechster = b.naechster && typeof b.naechster === 'object' ? b.naechster as { text?: unknown; datum?: unknown } : undefined;
      // Geteilter Kontakt (14.11.): nächster Schritt und Wiedervorlage AM KONTAKT gehören der ganzen Beziehung (auch Gesellschaften, die das
      // Team-Konto nicht sieht) — die Aktivitäts-Route lässt sie stehen (`kontaktSchrittLassen`). Ein nächster Schritt geht nur an einen
      // sichtbaren Deal (dessen Schritt); sonst wird er — wie eine Wiedervorlage — ein eigenes Follow-up des Team-Kontos.
      const geteilt = u.geteilt.has(id);
      const dealBezug = typeof b.bezug === 'string' && u.deals.has(b.bezug);
      const body = {
        id, art: b.art, text: text(b.text, 4000), ...(typeof b.ergebnis === 'string' ? { ergebnis: b.ergebnis } : {}), ...(typeof b.bezug === 'string' && b.bezug ? { bezug: b.bezug } : {}),
        ...(naechster && (!geteilt || dealBezug) ? { naechster } : {}), ...(!geteilt && tag(b.wiedervorlage) ? { wiedervorlage: b.wiedervorlage } : {}), ...(typeof b.wann === 'string' ? { wann: b.wann } : {}),
        ...(typeof b.ort === 'string' ? { ort: text(b.ort, 300) } : {}), ...(typeof b.anlass === 'string' ? { anlass: text(b.anlass, 300) } : {}),
        ...(geteilt ? { kontaktSchrittLassen: true } : {}),
      };
      const { POST: AKT } = await import('@/app/api/crm/aktivitaet/route');
      const w = await weiter(req, '/api/crm/aktivitaet', 'POST', body, async () => ({ POST: AKT }));
      if (!geteilt || w.status >= 400 || w.daten.ok === false || w.daten.schonDa === true) return nurRueckmeldung(w, namen);
      const fu = geteiltFollowup(naechster && !dealBezug ? naechster : undefined, b.wiedervorlage);
      if (!fu) return nurRueckmeldung(w, namen);
      const { POST: FU } = await import('@/app/api/crm/followup/route');
      const f2 = await weiter(req, '/api/crm/followup', 'POST', { aktion: 'anlegen', bezug: { art: 'kontakt', id }, kontaktId: id, art: 'sonstig', text: fu.text, faellig: fu.faellig, zustaendig: person }, async () => ({ POST: FU }));
      const ok = f2.status < 400 && f2.daten.ok !== false;
      return NextResponse.json({ ok: true, hinweis: ok ? GETEILT_FOLLOWUP : GETEILT_FOLLOWUP_FEHLT }, { status: 200 });
    }
    case 'followup': {
      const was = b.was;
      let body: Record<string, unknown>;
      if (was === 'anlegen') {
        const p = darfFollowupAnlegen(u, b.bezug, b.kontaktId);
        if (!p.ok) return nein(p.status, p.fehler);
        body = { aktion: 'anlegen', bezug: b.bezug, ...(typeof b.kontaktId === 'string' && b.kontaktId ? { kontaktId: b.kontaktId } : {}), art: b.art, text: text(b.text, 300), faellig: b.faellig, uhrzeit: b.uhrzeit, notiz: text(b.notiz, 1000), zustaendig: person };
      } else if (was === 'erledigen' || was === 'verschieben' || was === 'absagen') {
        const id = String(b.id ?? '');
        const fu = (crm.followups ?? []).find(x => x.id === id);
        if (!fu || !followupSichtbar(fu, u, person)) return nein(403, NICHT_SICHTBAR);
        body = was === 'erledigen' ? { aktion: 'erledigen', id, ...(typeof b.ergebnis === 'string' ? { ergebnis: b.ergebnis } : {}), notiz: text(b.notiz, 1000), ...(b.naechster && typeof b.naechster === 'object' ? { naechster: b.naechster } : {}) }
          : was === 'verschieben' ? { aktion: 'verschieben', id, ...(tag(b.faellig) ? { faellig: b.faellig } : { tage: Number(b.tage) || 1 }) }
            : { aktion: 'absagen', id };
      } else return nein(400, 'Unbekannte Follow-up-Aktion.');
      const { POST: FU } = await import('@/app/api/crm/followup/route');
      return nurRueckmeldung(await weiter(req, '/api/crm/followup', 'POST', body, async () => ({ POST: FU })), namen);
    }
    default:
      // Löschen, Zusammenführen, Export, Import, Datenschutz … gibt es für Team-Konten nicht (Whitelist).
      return nein(403, 'Das ist für Team-Konten nicht freigegeben.');
  }
}

/** Neue Person: gehört dem Team-Konto (zuständig). Firma nur, wenn sichtbar oder neu — eine fremde vorhandene Firma → 403. */
async function kontaktNeu(req: Request, b: Record<string, unknown>, person: string, u: TeamUmfang, firmen: { id: string; name: string; geloeschtAm?: string }[]): Promise<Response> {
  const { eingabeSaeubern, firmaPlanen } = await import('@/lib/crm/person-anlegen');
  const { personAnlegen } = await import('@/lib/crm/person-anlegen-server');
  const roh = { vorname: b.vorname, nachname: b.nachname, email: b.email, telefon: b.telefon, mobil: b.mobil, position: b.position, linkedin: b.linkedin, anrede: b.anrede, naechsterSchritt: b.naechsterSchritt };
  const s = eingabeSaeubern(roh);
  if (!s.ok) return nein(s.status, s.fehler);
  const e = { ...s.e, zustaendig: person };
  if (typeof b.firmaId === 'string' && b.firmaId) {
    if (!u.firmen.has(b.firmaId)) return nein(403, NICHT_SICHTBAR);
    e.firmaId = b.firmaId;
  } else if (typeof b.firma === 'string' && b.firma.trim()) {
    const plan = firmaPlanen(firmen.filter(x => !x.geloeschtAm) as never, firmen as never, b.firma.trim(), { email: e.email }, localDay(), new Date().toISOString());
    if (plan && plan.art !== 'neu') {
      if (plan.art === 'vorhanden' && u.firmen.has(plan.firma.id)) e.firmaId = plan.firma.id;
      else return nein(403, 'Diese Firma kann hier nicht verknüpft werden — bitte die Inhaberin bzw. den Inhaber fragen. Nichts angelegt.');
    } else e.firma = b.firma.trim().slice(0, 160);
  }
  const r = await personAnlegen(e, { weg: 'kartei', person, wer: werAus(req) });
  if (!r.ok) {
    // Eine Dublette AUSSERHALB der Sicht wird nie genannt (14.11., M8): die Eingabe geht als Vorschlag an die Inhaber (EINE Glocke ohne Namen),
    // das Team-Konto liest „an Inhaber weitergegeben“ — Name und Kennung der vorhandenen Person bleiben verborgen.
    const sichtbar = r.dublette && u.kontakte.has(r.dublette.id);
    if (r.dublette && !sichtbar) {
      const [{ vorschlagAblegen, eingabeFuerVorschlag, TEAM_VORSCHLAG_TEXT, TEAM_VORSCHLAG_GLOCKE }, { anInhaber }, { markttraktion }] = await Promise.all([import('@/lib/crm/team-vorschlaege'), import('@/lib/crm/team-inhaber'), import('@/lib/crm/adresse')]);
      const v = await vorschlagAblegen({ von: person, trefferId: r.dublette.id, eingabe: eingabeFuerVorschlag(s.e as unknown as Record<string, unknown>) });
      if (!v.ok) return nein(v.status, v.fehler);
      await anInhaber({ titel: TEAM_VORSCHLAG_GLOCKE, link: `${markttraktion()}#team-vorschlaege`, bezug: v.id, von: person });
      return NextResponse.json({ ok: false, weitergegeben: true, fehler: TEAM_VORSCHLAG_TEXT }, { status: 409 });
    }
    return NextResponse.json({ ok: false, fehler: r.fehler, ...(sichtbar ? { dublette: r.dublette } : {}) }, { status: r.status });
  }
  // Zuständig = das Team-Konto (neu angelegte Personen gehören ihm). Schon gesetzt, wenn es im Team steht; sonst hier nachziehen.
  if (r.neu && r.kontakt.besitzer !== person) {
    await aendereKontakte<{ kontakte: Kontakt[] }>(cur => { const c = cur ?? { kontakte: [] }; return { ...c, kontakte: c.kontakte.map(k => (k.id === r.kontaktId ? { ...k, besitzer: person } : k)) }; }, werAus(req));
  }
  // Hinweise mit Namen anderer Personen nie weitergeben.
  const hinweise = r.hinweise.map(h => (h.startsWith('Gibt es vermutlich schon') ? 'Es gibt vermutlich schon eine ähnliche Person in der Kartei — bitte bei Gelegenheit prüfen lassen.' : h));
  return NextResponse.json({ ok: true, id: r.kontaktId, neu: r.neu, ...(hinweise.length ? { hinweise } : {}) });
}
