// ─── MAKE OS — Ziele je Planungs-Horizont (lokal) ───────────────────────────
// { tag, woche, monat, quartal, jahr: Ziel[] } — die Zielebene über dem
// Taskmanagement. Aufgaben beantworten „was tue ich", Ziele beantworten
// „woran messe ich den Tag/die Woche/den Monat/das Quartal/das Jahr".
// Seit 27.09. (Malins Rückmeldung, Kevins Entscheidung): Rang per Pfeil,
// Business-Einheit, Zahlenziel + Termin am Jahresziel — und nach jedem
// Schreiben läuft die Kaskade (lib/planung/kaskade.ts): Quartal/Monat/Woche/Tag
// werden aus den Jahreszielen nachgezogen, Termin-Ziele werden Meilensteine.
// Seit 28.09. („Mandat an Zielen und Zeit“): Business-Ziele tragen optional `mandatId`/`firmaId`;
// Firma und Einheit werden im Schreibweg aus dem Mandat abgeleitet (lib/planung/mandat.ts).
// Seit 09.10. (E4-Rest, Kevin: „Ja, Privates bleibt privat“): ein Konto „nur Business“ (Konto-Sicht) bekommt Ziele des Privat-Bereichs
// (`wirksamerSpace` — die Selbstständigkeit ist Privat) und die Fokus-Sätze außer `business:…` nicht — in jeder Antwort samt 409, für
// jeden Bestand (geteilte Ziele, eigene, die einer anderen Person). Schreiben auf Vorhandenes im Privat-Bereich → 404, Neues/Verschobenes
// dorthin und Fokus-Sätze außerhalb von `business:` → 403 (lib/planung/bereich-sicht.ts).

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { imHaushaltDesInhabers, nurHaushalt } from '@/lib/zugang/tor';
import { NextResponse } from 'next/server';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { listePatchen, opsLesen, opsFehler } from '@/lib/store/patch-liste';
import { mitStand } from '@/lib/store/fingerabdruck';
import { freigabeAus } from '@/lib/zugang/freigabe-server';
import type { Freigabe } from '@/lib/zugang/freigabe';
import { zieleFuerTeam } from '@/lib/planung/freigabe-sicht';
import { teamSichtbareIds } from '@/lib/planung/freigabe-server';
import { personAus, speicherFuer } from '@/lib/manni/raum';
import { haushaltVon } from '@/lib/finanzen/haushalt/zugriff';
import { ZIEL_HORIZONTE, istZielHorizont, type Ziel, type ZielHorizont, type ZieleDatei, type Meilenstein } from '@/lib/planung/typen';
import { kaskadeAnwenden, meilensteineAbleiten, titelNachRegel } from '@/lib/planung/kaskade';
import { sauberZiel, jahrStempeln } from '@/lib/planung/ziele';
import { fokusFuerLaufendesJahr, fokusSchreibSchluessel, istJahrFokusSchluessel } from '@/lib/planung/jahr-fokus';
import { mitMandatBezug } from '@/lib/planung/mandat';
import { mandateFuerBezug } from '@/lib/planung/mandat-server';
import { localDay } from '@/lib/zeit';
import { meilensteinStrukturSichern, meilensteinListenArchivieren, zieleNachziehen } from '@/lib/planung/meilenstein-aufgaben-server';
import { personStreng } from '@/lib/finanzen/haushalt/zugriff';
import { ohneToteVerweise, zielVerweiseLoesen } from '@/lib/planung/meilenstein-kette';
import { protokolliere, protokolliereBestand, werAus } from '@/lib/store/aenderungsprotokoll';
import { mitFarbe, zielFarbenDesHaushalts } from '@/lib/planung/ziel-farben-server';
import { eigeneZieleSichtFuer } from '@/lib/planung/eigene-ziele-sicht-server';
import { hatGeteiltes, nurGeteilte } from '@/lib/planung/eigene-ziele-sicht';
import { eigeneZieleNachziehen } from '@/lib/planung/eigene-meilensteine-server';
import { BEREICH_GETRENNT, ZIEL_FEHLT, oberzielLoesen, oberzielPruefen, type BezuegeGeloest } from '@/lib/planung/bezuege';
import { zielBezuegeInAufgabenLoesen } from '@/lib/aufgaben/ziel-bezug-server';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { NUR_BUSINESS_PRIVAT, PLANUNG_NICHT_GEFUNDEN, fokusOhnePrivat, fokusSchluesselImPrivat, konflikteOhnePrivat, privatSchreibPruefen, privatStatus, zielImPrivat, zieleOhnePrivat, zieleDateiNurBereich } from '@/lib/planung/bereich-sicht';
import { fahrplanAusgeblendetFuer } from '@/lib/planung/bereich-sicht-server';
import { istFahrplanZiel, zieleOhneFahrplan } from '@/lib/aufgaben/firmenakte-sicht';
import { sichtDerAnfrage } from '@/lib/zugang/sicht-bereich';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export type { Ziel, ZielHorizont as Horizont };
/** Fokus gibt es je Horizont (Kevins Umschalter). */
export type FokusHorizont = ZielHorizont;

const LEER: ZieleDatei = { tag: [], woche: [], monat: [], quartal: [], jahr: [], fokus: {} };
/**
 * Fokus-Schlüssel: Horizont oder Priorität, optional je Space („privat:jahr“, „business:prio:umsatz“) — 26.09.;
 * seit 30.09. das Jahr auch je Jahr („business:jahr:2027“, lib/planung/jahr-fokus.ts; ±10 Jahre).
 */
const FOKUS_SCHLUESSEL = /^(?:(?:privat|business):)?(?:tag|woche|monat|quartal|jahr(?::\d{4})?|prio:[a-z0-9-]{1,40})$/;
const laufendesJahr = () => Number(localDay().slice(0, 4));
/** Höchstzahl Ziele je Horizont — darüber wird abgelehnt, nie gekürzt (28.09.). */
const JE_HORIZONT = 100;

/**
 * Wessen Ziele/Fokus (26.09., Kevin: „Malin hat ihre eigenen Ziele, wir haben gemeinsame“):
 * `wir` (Standard, der geteilte Bestand) · `ich` (der eigene) · <speicher> einer Person im
 * Haushalt (nur lesen). Rückgabe: Speichername + ob geschrieben werden darf.
 * Seit 08.10. (Kevin): die eigenen Ziele einer ANDEREN Person nur, wenn sie sie mit mir teilt (Konto › `teilt.ziele`,
 * lib/planung/eigene-ziele-sicht.ts) — sonst `geteilt: false` → 403, nichts aus dem Bestand.
 * Seit 09.10. (Kevin: „und jeder für sich … irgendwie müssen wir das Ganze ja sehen“): teilt sie nicht alles, aber einzelne Ziele
 * (`geteilt: true`) bzw. Fokus-Sätze (`fokusGeteilt`), bekommt ein anderes volles Mitglied des Haushalts NUR diese (`nurGeteilte`);
 * gibt es nichts Geteiltes, bleibt es bei 403 — ein ungeteiltes Ziel kommt nie an.
 */
async function speicherFuerAnfrage(req: Request, fuer: string | null): Promise<{ name: string; darfSchreiben: boolean; fuer: string; nurGeteilte?: true } | { geteilt: false } | null> {
  const ich = personAus(req);
  if (!fuer || fuer === 'wir') return { name: 'ziele', darfSchreiben: true, fuer: 'wir' };
  if (fuer === 'ich' || fuer === ich) return { name: speicherFuer('ziele-eigen', ich), darfSchreiben: true, fuer: ich };
  if (!/^[a-z0-9-]{1,40}$/.test(fuer)) return null;
  const z = await haushaltVon(req);
  if (!z) return null;
  const sicht = await eigeneZieleSichtFuer(fuer, personStreng(req));
  if (sicht === 'nichts') return { geteilt: false };
  return { name: speicherFuer('ziele-eigen', fuer), darfSchreiben: false, fuer, ...(sicht === 'geteilte' ? { nurGeteilte: true as const } : {}) };
}
const NICHT_GETEILT = 'Diese Person teilt ihre eigenen Ziele nicht mit dir.';
const nichtGeteilt = () => NextResponse.json({ ok: false, error: NICHT_GETEILT, geteilt: false }, { status: 403 });

function datei(roh: ZieleDatei | null | undefined): ZieleDatei {
  const aus: ZieleDatei = { ...LEER, fokus: roh?.fokus && typeof roh.fokus === 'object' ? roh.fokus : {} };
  for (const h of ZIEL_HORIZONTE) aus[h] = Array.isArray(roh?.[h]) ? roh![h] : [];
  return aus;
}

export async function GET(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  const sp = await speicherFuerAnfrage(req, new URL(req.url).searchParams.get('fuer'));
  if (!sp) return NextResponse.json({ ok: false, error: 'Diese Person gehört nicht zu deinem Haushalt.' }, { status: 403 });
  if ('geteilt' in sp) return nichtGeteilt();
  const roh = await loadJson<ZieleDatei>(sp.name);
  // Einzeln geteilt (09.10.): NUR die geteilten Ziele/Sätze — ohne etwas Geteiltes dieselbe Antwort wie „nicht geteilt“.
  if (sp.nurGeteilte && !hatGeteiltes(roh)) return nichtGeteilt();
  const f = datei(sp.nurGeteilte ? nurGeteilte(roh) : roh);
  // Sicht Privat · Business (10.10.): mit `?space=` nur der Bereich der Sicht (Ziele aller Horizonte + Fokus-Sätze; lib/planung/bereich-sicht.ts).
  // Titel abgeleiteter Ziele nach der geltenden Regel (14.10., nur Anzeige — der Stand bleibt der gespeicherte; geschrieben wird über die Kaskade).
  const team = await freigabeAus(req);
  const aus = zieleDateiNurBereich(titelNachRegel(await mitStaenden(f, await ohnePrivatFuer(req), await ohneAkteFuer(req)), laufendesJahr()), sichtDerAnfrage(req));
  return NextResponse.json({ fuer: sp.fuer, darfSchreiben: team ? false : sp.darfSchreiben, ...(sp.nurGeteilte ? { nurGeteilte: true } : {}), ...(team ? await zieleFuerTeamDatei(aus, team) : aus) });
}

/**
 * Team-Freigaben (13.11., lib/planung/freigabe-sicht.ts): ein OPERATIVES Konto bekommt nur Ziele einer freigegebenen Gesellschaft (Bereich
 * Business), ohne Finanz-/Kapazitätsbezug und ohne Fokus-Sätze. Schreiben darf es Ziele nie (Middleware: nur GET; hier zweite Schicht).
 */
const TEAM_ZIELE = 'Ziele ändern Team-Konten nicht — nur Fortschritt an freigegebenen Meilensteinen.';
async function zieleFuerTeamDatei(d: ZieleDatei, team: Freigabe): Promise<ZieleDatei> {
  const sichtbar = await teamSichtbareIds(team);
  const aus = { ...d, fokus: {} } as ZieleDatei;
  for (const h of ZIEL_HORIZONTE) if (Array.isArray(d[h])) (aus as Record<string, unknown>)[h] = zieleFuerTeam(d[h] as Ziel[], team, sichtbar);
  return aus;
}

/** Konto „nur Business“ (09.10., EINE Konto-Sicht)? Systemlauf → nein; Konten unlesbar → ja (fail-closed, nie auf Verdacht zeigen). */
const ohnePrivatFuer = (req: Request) => privatAusgeblendetFuer(personStreng(req)).catch(() => true);
/**
 * Ohne Zugang zur Firmen-Akte (14.10., Abnahme-Reste 2 — z. B. Konto „nur Business“)? Dann gibt es das Ziel des Gründungsfahrplans (samt
 * Abgeleitetem) für die Person nicht: in keiner Antwort (auch nicht im 409), ändern/löschen/mit seiner Kennung anlegen → 404 — wie die Aufgaben
 * der Firmen-Akte (lib/aufgaben/firmenakte-sicht.ts). Systemlauf → nein; unlesbar → ja.
 */
const ohneAkteFuer = (req: Request) => fahrplanAusgeblendetFuer(personStreng(req));

/**
 * Jede Zeile trägt ihren Stand (Fingerabdruck — der Browser schickt ihn mit jeder Änderung zurück) und ihre Farbe (Review
 * 03.10.: EINE Stelle, lib/planung/ziel-farben-server.ts, über alle Ziele des Haushalts — dieselbe wie in den Lichtfäden;
 * Clients rechnen nie selbst). `farbe` zählt nicht zum Stand und wird nie gespeichert (`sauberZiel` kennt sie nicht).
 * `ohnePrivat` (Konto „nur Business“, 09.10.): Ziele des Privat-Bereichs und Fokus-Sätze außer `business:…` fallen weg — JEDE Antwort
 * dieser Route geht hier durch. Der Fokus wird NACH der Jahres-Ableitung gefiltert (sie setzt auch Schlüssel ohne Präfix).
 */
async function mitStaenden(f: ZieleDatei, ohnePrivat: boolean, ohneAkte = false): Promise<ZieleDatei> {
  const farben = await zielFarbenDesHaushalts();
  // Fokus des laufenden Jahres unter dem Schlüssel ohne Jahr — der vorgeplante Satz gilt ab Januar (30.09.).
  const fokus = fokusFuerLaufendesJahr(f.fokus, laufendesJahr());
  const aus: ZieleDatei = { ...f, fokus: ohnePrivat ? fokusOhnePrivat(fokus) : fokus };
  for (const h of ZIEL_HORIZONTE) {
    const l = ohnePrivat ? zieleOhnePrivat(f[h] ?? []) : (f[h] ?? []);
    aus[h] = mitFarbe(mitStand(ohneAkte ? zieleOhneFahrplan(l) : l), farben);
  }
  return aus;
}

/**
 * PUT: nur noch den Fokus-Satz setzen. Ziele gehen seit 28.09. als Einzeländerungen (PATCH) —
 * der alte Weg „ganzen Horizont ersetzen“ überschrieb still, was der andere inzwischen angelegt hatte.
 */
export async function PUT(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  if (await freigabeAus(req)) return NextResponse.json({ ok: false, error: TEAM_ZIELE }, { status: 403 });
  let body: { horizont?: string; ziele?: unknown; fokus?: string; fuer?: string };
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const sp = await speicherFuerAnfrage(req, body.fuer ?? null);
  if (!sp) return NextResponse.json({ ok: false, error: 'Diese Person gehört nicht zu deinem Haushalt.' }, { status: 403 });
  if ('geteilt' in sp) return nichtGeteilt();
  if (!sp.darfSchreiben) return NextResponse.json({ ok: false, error: 'Den Fokus einer anderen Person kannst du nur lesen.' }, { status: 403 });
  const h = body.horizont;
  if (Array.isArray(body.ziele)) {
    return NextResponse.json({ ok: false, error: 'Ziele bitte einzeln ändern (PATCH { horizont, ops }) — Seite neu laden.' }, { status: 409 });
  }
  if (typeof body.fokus !== 'string' || !h || !FOKUS_SCHLUESSEL.test(h) || (/(?:^|:)jahr:\d{4}$/.test(h) && !istJahrFokusSchluessel(h, laufendesJahr()))) {
    return NextResponse.json({ ok: false, error: 'horizont + fokus (tag|woche|monat|quartal|jahr|prio:<thema>) nötig.' }, { status: 400 });
  }
  // Konto „nur Business“ (09.10.): nur Fokus-Sätze des Business (`business:…`) — der gemeinsame Satz und Privat sind für es nicht da.
  const ohnePrivat = await ohnePrivatFuer(req);
  if (ohnePrivat && fokusSchluesselImPrivat(h)) return NextResponse.json({ ok: false, error: NUR_BUSINESS_PRIVAT }, { status: 403 });
  let fokusVorher: Record<string, string> = {};
  const next = await updateJson<ZieleDatei>(sp.name, current => {
    const basis = datei(current);
    fokusVorher = { ...basis.fokus };
    // Das laufende Jahr steht mit und ohne Jahr (alte Leser, alter Online-Stand), andere Jahre nur mit (30.09.).
    const text = (body.fokus as string).slice(0, 300);
    basis.fokus = { ...basis.fokus, ...Object.fromEntries(fokusSchreibSchluessel(h, laufendesJahr()).map(k => [k, text])) };
    return basis;
  });
  // Änderungsprotokoll (09.10., „Manni-Schreibwege“ — `setze_fokus` schreibt seither über diesen Weg): nur „fokus geändert“, nie der Satz.
  await protokolliereBestand(sp.name, { fokus: fokusVorher }, { fokus: datei(next).fokus }, werAus(req));
  return NextResponse.json({ ok: true, fuer: sp.fuer, ...await mitStaenden(datei(next), ohnePrivat, await ohneAkteFuer(req)) });
}

/**
 * Einzelne Ziele eines Horizonts ändern (28.09.): `PATCH { horizont, ops, fuer? }` —
 * `ops` wie überall (`upsert` mit Eintrag, `delete` mit id, je mit `stand`). Anlegen,
 * Ändern, Rang, Erledigt, Löschen sind je Ziel eine Änderung. Veralteter Stand → 409
 * mit dem aktuellen Horizont und `konflikte[]` (aktueller Eintrag), nichts überschrieben.
 * Die Kaskade läuft danach in DERSELBEN Sperre (lib/planung/kaskade.ts).
 */
export async function PATCH(req: Request) {
  if (!(await imHaushaltDesInhabers(req))) return nurHaushalt();
  if (await freigabeAus(req)) return NextResponse.json({ ok: false, error: TEAM_ZIELE }, { status: 403 });
  let body: { horizont?: string; ops?: unknown; fuer?: string };
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const sp = await speicherFuerAnfrage(req, body.fuer ?? null);
  if (!sp) return NextResponse.json({ ok: false, error: 'Diese Person gehört nicht zu deinem Haushalt.' }, { status: 403 });
  if ('geteilt' in sp) return nichtGeteilt();
  if (!sp.darfSchreiben) return NextResponse.json({ ok: false, error: 'Die Ziele einer anderen Person kannst du nur lesen.' }, { status: 403 });
  const h = body.horizont;
  if (!istZielHorizont(h)) return NextResponse.json({ ok: false, error: 'horizont (tag|woche|monat|quartal|jahr) nötig.' }, { status: 400 });
  if (Array.isArray(body.ops) && body.ops.length > JE_HORIZONT * 2) {
    return NextResponse.json({ ok: false, error: `Abgelehnt: höchstens ${JE_HORIZONT * 2} Änderungen je Aufruf.` }, { status: 413 });
  }
  // Mandat an Zielen (28.09.): Firma und Einheit kommen aus dem Mandat — das CRM wird nur gelesen, wenn eins genannt ist.
  const mandate = await mandateFuerBezug(body.ops);
  const ops = opsLesen<Ziel>(body.ops, e => { const z = sauberZiel(e); return z && mitMandatBezug(z, mandate, z.space === 'business'); }, JE_HORIZONT * 2);
  if (!ops) return NextResponse.json({ ok: false, error: opsFehler(body.ops, JE_HORIZONT * 2) }, { status: Array.isArray(body.ops) ? 413 : 400 });
  const jahr = laufendesJahr();
  const ohnePrivat = await ohnePrivatFuer(req);
  const ohneAkte = await ohneAkteFuer(req);
  // Oberziel (07.10., Seil): Ziele, deren „zahlt ein auf“ mit einem gelöschten Ziel wegfiel — für die Antwort und „Rückgängig“.
  let oberGeloest = new Map<string, string[]>();
  const alleIn = (f: ZieleDatei | Record<string, unknown>): Ziel[] => ZIEL_HORIZONTE.flatMap(x => (Array.isArray((f as ZieleDatei)[x]) ? (f as ZieleDatei)[x] : []));

  const r = await listePatchen<Ziel, ZieleDatei & Record<string, unknown>>(sp.name, h, ops, 6, undefined, {
    // Grenze je Horizont: ablehnen, nie kürzen. Konto „nur Business“ (09.10.) zuerst: Ziele des Privat-Bereichs gibt es nicht (404),
    // neue/verschobene dorthin → 403 (`teil` wie der Schreibweg: Felder auf den gespeicherten Eintrag).
    pruefen: (liste, o) => {
      const privat = ohnePrivat ? privatSchreibPruefen(liste, o, zielImPrivat) : null;
      if (privat) return privat;
      // Gründungsfahrplan ohne Zugang zur Firmen-Akte (14.10.): vorhanden oder mit seiner Kennung neu — es gibt ihn nicht (404).
      if (ohneAkte && privatSchreibPruefen(liste, o, istFahrplanZiel)) return PLANUNG_NICHT_GEFUNDEN;
      const ids = new Set(liste.map(z => z.id));
      const neu = new Set(o.filter(x => x.op === 'upsert' && !ids.has(x.eintrag!.id)).map(x => x.eintrag!.id));
      return liste.length + neu.size > JE_HORIZONT && neu.size > 0 ? `Abgelehnt: höchstens ${JE_HORIZONT} Ziele je Horizont.` : null;
    },
    // Oberziel (07.10., Seil — lib/planung/bezuege.ts): über ALLEN Horizonten nach der Änderung — nur neu gesetzte „zahlt ein auf“:
    // Ziel vorhanden (im selben Bestand), Bereich passt, kein Kreis, höchstens 8 Ebenen.
    pruefenNachher: (nachher, vorher) => oberzielPruefen(alleIn(nachher), ops.filter(o => o.op === 'upsert').map(o => o.eintrag!.id), new Map(alleIn(vorher).map(z => [z.id, z.oberzielId]))),
    // Jahresziele ohne `jahr` bekommen es beim Schreiben (30.09., lib/planung/ziele.ts) — erst dann die Kaskade (nur das laufende Jahr).
    // Danach (07.10.): wer auf ein Ziel einzahlte, das es nicht mehr gibt (gelöscht oder von der Kaskade entfernt), verliert nur den Verweis.
    danach: f => {
      const d = datei(f); if (h === 'jahr') d.jahr = jahrStempeln(d.jahr, jahr);
      const k = kaskadeAnwenden(d, jahr) as ZieleDatei;
      const ids = new Set(alleIn(k).map(z => z.id));
      const tot = new Set(alleIn(k).map(z => z.oberzielId).filter((x): x is string => !!x && !ids.has(x)));
      const je = new Map<string, string[]>();
      if (tot.size) for (const x of ZIEL_HORIZONTE) {
        const vor = new Map(k[x].map(z => [z.id, z.oberzielId]));
        const rr = oberzielLoesen(k[x], tot);
        for (const id of rr.geloest) { const o = vor.get(id)!; je.set(o, [...(je.get(o) ?? []), id]); }
        k[x] = rr.liste;
      }
      oberGeloest = je;
      return k as ZieleDatei & Record<string, unknown>;
    },
  });
  if (!r.ok) {
    const aktuell = datei(await loadJson<ZieleDatei>(sp.name));
    // Bereich/Ziel fehlt (07.10.) = 400; Kreis und andere Ablehnungen 409; Grenzen 413.
    const status = privatStatus(r.fehler) ?? (r.konflikte?.length ? 409 : r.fehler?.startsWith('Abgelehnt: höchstens') ? 413 : r.fehler === BEREICH_GETRENNT || r.fehler === ZIEL_FEHLT ? 400 : r.fehler?.startsWith('Abgelehnt') ? 409 : 400);
    const k0 = ohnePrivat ? konflikteOhnePrivat(r.konflikte ?? [], zielImPrivat) : (r.konflikte ?? []);
    const konflikte = ohneAkte ? konflikteOhnePrivat(k0, istFahrplanZiel) : k0;
    return NextResponse.json({ ok: false, error: r.fehler, konflikte, fuer: sp.fuer, horizont: h, ...await mitStaenden(aktuell, ohnePrivat, ohneAkte) }, { status });
  }
  const next = datei(r.next);

  // Termin-Ziele des geteilten Bestands werden Meilensteine (der Meilenstein-Bestand ist gemeinsam).
  if (h === 'jahr' && sp.fuer === 'wir') {
    let vorher: string[] = [];
    // Fällt ein abgeleiteter Meilenstein mit seinem Ziel weg, verschwindet er auch aus „wartet auf“ der anderen (01.10.).
    const ms = await updateJson<{ meilensteine: Meilenstein[] }>('meilensteine', cur => { vorher = (cur?.meilensteine ?? []).map(m => m.id); return { ...(cur ?? {}), meilensteine: ohneToteVerweise(meilensteineAbleiten(next.jahr, Array.isArray(cur?.meilensteine) ? cur!.meilensteine : [])).liste }; });
    // Meilenstein ↔ Aufgaben (30.09.): abgeleitete Meilensteine bekommen ihre Aufgaben-Liste wie alle anderen; fällt einer
    // mit seinem Ziel weg, wird seine Liste archiviert (Aufgaben bleiben).
    const jetzt = new Set((ms.meilensteine ?? []).map(m => m.id));
    const abgeleitet = (ms.meilensteine ?? []).filter(m => m.abgeleitetVon).map(m => m.id);
    if (abgeleitet.length) await meilensteinStrukturSichern(abgeleitet, { person: personStreng(req) });
    const weg = vorher.filter(id => !jetzt.has(id));
    if (weg.length) await meilensteinListenArchivieren(weg, { person: personStreng(req) });
  }
  // Gelöschte Ziele (01.10., Ziel ↔ Meilenstein): ihre Meilensteine bleiben stehen und verlieren nur den Ziel-Bezug (`zielId`) —
  // nie mitlöschen. Rückgängig im Browser legt Ziel und Bezug wieder an. Nur der geteilte Bestand hat Meilensteine als Kinder.
  // Seit 07.10. (Seil) genauso: Aufgaben und Projekte, die direkt darauf einzahlen (`zielId`), und Unterziele (`oberzielId`, oben in
  // `danach`). Die Antwort nennt je Ziel die Kennungen (`bezuegeGeloest`) — „Rückgängig“ setzt sie über POST /api/planung/bezuege zurück.
  let zielBezugGeloest = 0;
  const bezuegeGeloest: BezuegeGeloest[] = [];
  {
    const lebend = new Set(ZIEL_HORIZONTE.flatMap(x => next[x].map(z => z.id)));
    const tot = new Set(ops.filter(o => o.op === 'delete' && o.id && !lebend.has(o.id)).map(o => o.id!));
    const msJe = new Map<string, string[]>();
    let aufJe = new Map<string, { aufgaben: string[]; projekte: string[] }>();
    if (tot.size && sp.fuer === 'wir') {
      let geloest: string[] = [];
      await updateJson<{ meilensteine?: Meilenstein[] } & Record<string, unknown>>('meilensteine', cur => {
        const l = Array.isArray(cur?.meilensteine) ? cur!.meilensteine : [];
        msJe.clear();
        for (const m of l) if (m.zielId && tot.has(m.zielId)) msJe.set(m.zielId, [...(msJe.get(m.zielId) ?? []), m.id]);
        const r = zielVerweiseLoesen(l, tot);
        geloest = r.geloest;
        return geloest.length ? { ...(cur ?? {}), meilensteine: r.liste } : (cur ?? { meilensteine: l });
      });
      zielBezugGeloest = geloest.length;
      if (geloest.length) await protokolliere('meilensteine', geloest.map(id => ({ op: 'geaendert' as const, id, felder: ['zielId'] })), werAus(req));
      aufJe = await zielBezuegeInAufgabenLoesen(tot, personStreng(req) ?? 'system');
    }
    for (const id of tot) {
      const g: BezuegeGeloest = { zielId: id, ziele: oberGeloest.get(id) ?? [], meilensteine: msJe.get(id) ?? [], aufgaben: aufJe.get(id)?.aufgaben ?? [], projekte: aufJe.get(id)?.projekte ?? [] };
      if (g.ziele.length || g.meilensteine.length || g.aufgaben.length || g.projekte.length) bezuegeGeloest.push(g);
    }
  }
  // Ziel-Fortschritt aus Meilensteinen (30.09.): hat ein Ziel Meilensteine, gilt ihr Mittelwert (auch nach einer Änderung von Hand).
  // Eigene Ziele (10.10.): dieselbe Regel mit den EIGENEN Meilensteinen der Person (`meilensteine-eigen--<person>`, lib/planung/eigene-meilensteine.ts).
  if (sp.fuer === 'wir' ? await zieleNachziehen() : await eigeneZieleNachziehen(sp.fuer)) {
    const f = datei(await loadJson<ZieleDatei>(sp.name));
    return NextResponse.json({ ok: true, angewandt: r.angewandt, fuer: sp.fuer, horizont: h, zielBezugGeloest, bezuegeGeloest, ...await mitStaenden(f, ohnePrivat, ohneAkte) });
  }
  return NextResponse.json({ ok: true, angewandt: r.angewandt, fuer: sp.fuer, horizont: h, zielBezugGeloest, bezuegeGeloest, ...await mitStaenden(next, ohnePrivat, ohneAkte) });
}
