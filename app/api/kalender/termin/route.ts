// ─── Kalender — Termin anlegen, ändern, löschen (iCloud) ────────────────────
// POST   { titel, kalender? | wer?, start, ende, ganztags?, ort?, notiz?,
//          art?, farbe?, beschaeftigt?, sichtbarkeit?, zone?, wiederholung?, erinnerungenMin?, arbeitsort?, blockArt?, bezug?,
//          gaeste?: [{ email, name?, kontaktId? }], einladungBestaetigt?, uid? }
//                                         → { uid, kalender, gaeste?, crm?, werbesperre?, schonDa?, hinweis? }
//          F1 (Prüfer 1 #6): `uid` (Format `UID_FEST`, lib/kalender/eingabe.ts) erzeugt der Browser und merkt sie im
//          Entwurf — ein zweites Senden nach verlorener Antwort findet den Termin (`schonDa` = Erfolg, nichts doppelt).
//          Was NACH dem gelungenen iCloud-Schreiben scheitert (Bezug, Protokoll, CRM), kommt als `hinweis`, nie als 502 —
//          sonst sendet der Browser erneut, obwohl der Termin längst steht. Dasselbe beim PATCH (Bezug zu groß → hinweis).
// PATCH  { uid, stand?, titel?, start?, ende?, ort?, notiz?, art?, farbe?, beschaeftigt?, sichtbarkeit?, bezug?,
//          gaeste?, antwort?: 'zugesagt'|'abgesagt'|'vielleicht', einladungBestaetigt? }
//          Termin-Felder nur für Einzeltermine; `bezug` (nur Kennungen) geht auch bei Serien —
//          (K5: Art „block“ + blockArt = ein Block aus dem Modus „Planen“)
//          er liegt nie im Termin, nur im Bestand `kalender-bezug` (lib/kalender/bezug.ts).
//          `stand` = ETag, den der Browser zuletzt sah → veraltet: 409 { konflikt, aktuell } („Deine Fassung“ bleibt im Browser).
// DELETE ?uid=…&stand=…&einladungBestaetigt=1   (dito — die Oberfläche fragt vorher)
// Seit R-K1 (29.09.): `uid` bei PATCH/DELETE ist der Schlüssel `kalender|uid` (`objektSchluessel(termin)`) — alte reine
// UIDs gehen weiter, solange sie in genau einem Kalender stehen (sonst 409). Bezug und Protokoll laufen über den
// Schlüssel; POST liefert ihn mit (`schluessel`). Fremd-private Termine (privat, gehören der anderen Person) lehnen
// PATCH/DELETE mit 403 ab (#96). POST nimmt `endZone` (Zone des Endes, #13).
// Zeiten als Wandzeit „YYYY-MM-DDTHH:mm(:ss)“ — beim Anlegen in `zone` (Standard Europe/Berlin), sonst Berlin;
// ganztags: Tag, Ende exklusiv. Eingaben prüft lib/kalender/eingabe.ts.
// Seit 29.09. (K1): Build-Kennung (409 `neuLaden`), jede Schreibaktion im Änderungsprotokoll (wer, UID, Aktion,
// Feldnamen — nie Titel), Bezug + Sicherung (Art, privat, wer angelegt hat) im Neben-Bestand.
// Seit 30.09. (K3, Kevin: „Echte Einladung nach Klick“):
//   · Gäste → ATTENDEE (ORGANIZER = das iCloud-Konto, SCHEDULE-AGENT=SERVER) — iCloud verschickt. Jede Schreibaktion,
//     die Post an Gäste auslöst (Einladung, Änderung, Absage, eigene Antwort als Gast), braucht `einladungBestaetigt:
//     true`, sonst 409 { einladung, anzahl, adressen } und NICHTS wird geschrieben. Art. 18: eingeschränkte Personen
//     nie (auch nicht per frei eingegebener Adresse); Werbesperre erlaubt (1:1), die Antwort nennt die Zahl.
//   · Protokoll der Einladungen: Liste „einladungen“/„antworten“, UID + Anzahl der Gäste — NIE Adressen.
//   · Nur von Hand (KALENDER_FEHLER_PRUEFLISTE #K2/#59): Der Dienstweg (Manni, Takt, Skripte) darf weder Gäste schreiben
//     noch bestätigen noch antworten → 403. Ohne Bestätigung lehnt schon lib/kalender/icloud.ts jede Schreibaktion an
//     einem Termin mit Gästen ab (Teilnehmer-Sperre für alle anderen Schreibwege).
//   · CRM: Kontakt + Gäste aus dem CRM am Termin → je Kontakt EINE Aktivität „Meeting“ mit `terminUid` (Zeit liest die
//     Akte aus dem Termin, lib/crm/termin-aktivitaet.ts). Kontakt gelöst oder Termin gelöscht, solange er in der Zukunft
//     lag → die Meeting-Aktivität fällt weg (mit Löschmarke). Serien: die Vorkommen legt der Signal-Lauf an.
// Seit 06.10. (iCloud je Person, lib/kalender/icloud-person.ts): in einen Kalender aus der EIGENEN iCloud-Verbindung einer
// Person schreibt nur diese Person (POST in ihren Kalender → 403); ihre Termine sind für alle anderen fremd-privat (403).
// Seit 08.10. (Business-frei, Lücke 7, lib/arbeitsrahmen/regel.ts): ein Business-Termin (Bereich Business bzw. Business-Kalender,
// nie Abwesend/Arbeitsort) in einer Business-freien Zeit der anlegenden Person oder der Person des Kalenders → 409
// { businessFrei: true } ohne Zeiten/Namen, NICHTS geschrieben — erst `businessFreiBestaetigt: true` aus dem Dialog legt an.
// Bestätigen nur von Hand (Dienstweg 403). Privat, Familie und Gemeinsam bleiben frei; bestehende Termine bleiben, wie sie sind.

import { jsonBegrenzt } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { kalenderZugang, KEIN_KALENDER } from '@/lib/kalender/zugang';
import { verbunden, anlegen, aendern, loeschen, antwortSenden, terminAufloesen, terminLesen, termineZurPruefung, ladeStand, kalenderNachName, KalenderFehler, KalenderKonflikt, EinladungNoetig } from '@/lib/kalender/icloud';
import { hauptZugangAuffrischen, personenMitIcloud, persoenlichFremd } from '@/lib/kalender/icloud-person';
import { kalenderZiel, googleKalenderNamen, businessZiel } from '@/lib/kalender/google/ziel';
import { ladeEinstellungen, wemGehoert, fachVonPerson, type Wer } from '@/lib/kalender/einstellungen';
import { anlegenPruefen, aendernPruefen, text } from '@/lib/kalender/eingabe';
import { bezugSetzen, ladeBezuege, BezugZuGross } from '@/lib/kalender/bezug-server';
import { mitBezug, maskieren, kontakteVon, fremdPrivat, bezugVon, objektSchluessel, type TerminBezug } from '@/lib/kalender/bezug';
import type { Termin } from '@/lib/kalender/ics';
import { gaestePruefenCrm } from '@/lib/kalender/gaeste-server';
import { wandzeit } from '@/lib/kalender/zeit';
import { ausWandzeitIn, STANDARD_ZONE } from '@/lib/kalender/zeitzone';
import { bauPruefen } from '@/lib/bau/pruefen';
import { protokolliere, werAus } from '@/lib/store/aenderungsprotokoll';
import { terminAktivitaetenSetzen, terminAktivitaetenLoeschen } from '@/lib/crm/termin-aktivitaet-server';
import { terminVorbei } from '@/lib/crm/termin-aktivitaet';
import { istDienst } from '@/lib/zugang/dienst';
import { spaceVonKalender } from '@/lib/kalender/space';
import { kalenderNurBusiness } from '@/lib/kalender/konto-bereich';
import { NUR_BUSINESS_PRIVAT } from '@/lib/zugang/konto-sicht';
import { tagPlus } from '@/lib/kalender/zeit';
import { terminIstBusiness, ueberlappt, BUSINESS_FREI_FEHLER } from '@/lib/arbeitsrahmen/regel';
import { businessFreiFensterFuer } from '@/lib/arbeitsrahmen/server';
import type { AnlegeEingabe } from '@/lib/kalender/eingabe';
import { ueberschneidungenFuer } from '@/lib/kalender/google/zusatz';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function antwortFehler(e: unknown, person: string) {
  if (e instanceof EinladungNoetig) {
    // Rückfrage in der Oberfläche: „Einladung an n Personen über iCloud senden?“ — die Adressen nur hier, nie im Protokoll.
    return NextResponse.json({ ok: false, einladung: e.was, anzahl: e.adressen.length, adressen: e.adressen, fehler: e.message }, { status: 409 });
  }
  if (e instanceof KalenderKonflikt) {
    // Der aktuelle Termin (mit Bezug, für die Person maskiert) — der Browser behält die eigene Fassung daneben.
    const [einst, bezuege] = await Promise.all([ladeEinstellungen(), ladeBezuege().catch(() => null)]);
    const aktuell = e.aktuell ? maskieren({ ...mitBezug(e.aktuell, bezuege), wer: wemGehoert(einst, e.aktuell.kalender) }, person) : null;
    return NextResponse.json({ ok: false, konflikt: true, fehler: e.message, aktuell }, { status: 409 });
  }
  if (e instanceof KalenderFehler) return NextResponse.json({ ok: false, fehler: e.message }, { status: e.status });
  if (e instanceof BezugZuGross) return NextResponse.json({ ok: false, fehler: e.message }, { status: 413 });
  return NextResponse.json({ ok: false, fehler: 'iCloud nicht erreichbar.' }, { status: 502 });
}

async function vorab(req: Request): Promise<{ person: string } | NextResponse> {
  const z = await kalenderZugang(req);
  if (!z) return NextResponse.json(KEIN_KALENDER, { status: 403 });
  const alterBau = bauPruefen(req);
  if (alterBau) return alterBau;
  // iCloud ODER ein verbundener Google-Kalender (03.10.) ODER eine iCloud-Verbindung je Person (06.10.) — welcher, entscheidet
  // der Kalender des Termins.
  await hauptZugangAuffrischen();
  if (!verbunden() && !Object.keys(await googleKalenderNamen()).length && !(await personenMitIcloud().catch(() => [] as string[])).length) return NextResponse.json({ ok: false, fehler: 'Kein Kalender verbunden — unter Kalender › Einstellungen deinen iCloud- oder Google-Kalender verbinden.' }, { status: 409 });
  return { person: z.person };
}

/**
 * Rechte (R-K1 #96): ein privater Termin der ANDEREN Person (in geteilten Sichten nur „Belegt“) lässt sich über die API
 * weder ändern noch löschen — auch nicht mit bekannter UID. Der Bezug (Kennungen) zählt mit (`von` = Eigentümer).
 */
async function fremdPrivatFuer(t: Termin, person: string): Promise<boolean> {
  const [einst, bezuege] = await Promise.all([ladeEinstellungen(), ladeBezuege().catch(() => null)]);
  // Konten „nur Business“ (Gesamtprüfung 12.10.): Termine außerhalb der Business-Kalender gibt es für sie gar nicht (GET filtert sie
  // weg, `kalenderBereich`) — auch nicht mit bekannter UID ändern oder löschen.
  if (spaceVonKalender(einst, t.kalender) !== 'business' && await kalenderNurBusiness(person)) return true;
  return fremdPrivat({ ...mitBezug(t, bezuege), wer: wemGehoert(einst, t.kalender) }, person);
}
/** Gehört ein schon vorhandener Termin (feste UID, `schonDa`) der anfragenden Person? Bezug mit Anleger → der zählt; ohne
 *  Bezug der Kalender (nur der eigene, nie „beide“). Lesefehler → nein (lieber 409 als ein fremder Bezug). */
async function schonDaGehoert(schluessel: string, uid: string, kalender: string, person: string, einst: Awaited<ReturnType<typeof ladeEinstellungen>>): Promise<boolean> {
  let b: TerminBezug | undefined;
  try { b = bezugVon(await ladeBezuege(), { id: schluessel, uid }); } catch { return false; }
  if (b?.von) return b.von === person;
  return wemGehoert(einst, kalender) === person;
}
const nichtDeiner = () => NextResponse.json({ ok: false, fehler: 'Privater Termin der anderen Person — nur sie kann ihn ändern oder löschen.' }, { status: 403 });

/**
 * Rechte vor JEDEM Schreiben (PATCH: Termin, Bezug, Antwort; DELETE) — fail-closed (Abnahme 14.10.): jedes Objekt zum Verweis
 * wird gezielt gelesen, auch weit außerhalb des Holfensters. Ein privates Objekt der anderen Person → 403; ein Objekt, das da,
 * aber nicht lesbar ist → 409 (nie „unbekannt = nicht fremd“). Liefert sonst den ersten Termin (für Protokoll und CRM-Folgen).
 */
async function rechteVorSchreiben(ref: string, person: string): Promise<{ termin: Termin | null } | NextResponse> {
  const p = await termineZurPruefung(ref);
  if (!p.da) return { termin: null };
  if (p.termine.some(t => !t)) return NextResponse.json({ ok: false, fehler: 'Diesen Termin kann MAKE OS gerade nicht lesen — er bleibt unverändert. Bitte in Apple bzw. Google ansehen.' }, { status: 409 });
  for (const t of p.termine) if (t && await fremdPrivatFuer(t, person)) return nichtDeiner();
  return { termin: p.termine[0] ?? null };
}

/** Der Kalender (Eintrag im Stand) zu einem Namen — Lesefehler → unbekannt (das Anlegen scheitert dann ohnehin). */
async function kalenderEintrag(name: string) {
  try { return kalenderNachName(await ladeStand(), name); } catch { return undefined; }
}

/**
 * Fehlt ein iCloud-Kalender aus der Zuordnung im Stand? Dann die wählbaren iCloud-Kalender des Haushalts (schreibbar, nicht je Person,
 * nicht Google). Kalender da, Google-Kalender, Stand nicht lesbar oder nichts zur Wahl → null (dann gilt der bisherige Weg).
 */
async function icloudAuswahlWennFehlt(name: string): Promise<string[] | null> {
  try {
    const s = await ladeStand();
    if (kalenderNachName(s, name)) return null;
    const auswahl = s.kalender.filter(k => k.schreibbar !== false && !k.person && (!k.quelle || k.quelle === 'icloud')).map(k => k.name);
    return auswahl.length ? auswahl.slice(0, 40) : null;
  } catch { return null; }
}

/** CRM-Gäste und Gäste aus dem Haushalt (Business „Gemeinsam“) — jede Adresse einmal. */
function gaesteVereint(crm: readonly { email: string; name?: string }[], haushalt: readonly { email: string; name?: string }[]): { email: string; name?: string }[] {
  const raus: { email: string; name?: string }[] = [];
  const da = new Set<string>();
  for (const x of [...crm, ...haushalt]) { const m = x.email.toLowerCase(); if (da.has(m)) continue; da.add(m); raus.push({ email: x.email, ...(x.name ? { name: x.name } : {}) }); }
  return raus;
}

/** Einladungen, Post an Gäste und Antworten nur von Hand — nie über den Dienstweg (Manni, Takt, Skripte). */
const nurVonHand = () => NextResponse.json({ ok: false, fehler: 'Einladungen, Änderungen an Gäste und Antworten nur von Hand — nie über Manni oder Skripte.' }, { status: 403 });

async function json(req: Request): Promise<Record<string, unknown> | null> {
  try { const b = await jsonBegrenzt(req); return b && typeof b === 'object' ? b as Record<string, unknown> : null; } catch { return null; }
}

/**
 * Liegt der neue Termin in einer Business-freien Zeit (Lücke 7)? Geprüft für die anlegende Person und — falls der Kalender
 * einer bestimmten Person gehört (Google der Person, Zuordnung in den Einstellungen) — für diese. Zeiten in Berliner Wandzeit;
 * bei einer Serie zählt das erste Vorkommen.
 */
async function inBusinessFreierZeit(e: AnlegeEingabe, kalender: string, person: string, einst: Awaited<ReturnType<typeof ladeEinstellungen>>): Promise<boolean> {
  const start = e.ganztags || e.zone === STANDARD_ZONE ? e.start : wandzeit(ausWandzeitIn(e.start, e.zone));
  const endZone = e.endZone ?? e.zone;
  const ende = e.ganztags || endZone === STANDARD_ZONE ? e.ende : wandzeit(ausWandzeitIn(e.ende, endZone));
  const w = wemGehoert(einst, kalender);
  const eigner = einst.google?.[kalender] ?? (w === 'beide' ? null : w);
  for (const p of Array.from(new Set([person, ...(eigner ? [eigner] : [])]))) {
    const spannen = await businessFreiFensterFuer(p, start.slice(0, 10), tagPlus(ende.slice(0, 10), 1)).catch(() => []);
    if (ueberlappt(spannen, start, ende)) return true;
  }
  return false;
}

/** Einladungen protokollieren: wer, UID, Anzahl der Gäste — nie Adressen (K3). */
const einladungProtokoll = (req: Request, uid: string, op: 'neu' | 'geaendert' | 'geloescht', anzahl: number) =>
  anzahl ? protokolliere('kalender', [{ liste: 'einladungen', op, id: uid, felder: [`gaeste:${anzahl}`] }], werAus(req)) : Promise.resolve();

export async function POST(req: Request) {
  const z = await vorab(req); if (z instanceof NextResponse) return z;
  const b = await json(req);
  if (!b) return NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 });
  const p = anlegenPruefen(b);
  if (!p.ok) return NextResponse.json({ ok: false, fehler: p.fehler }, { status: 400 });
  const e = p.e;
  if ((e.gaeste.length || e.einladungBestaetigt) && istDienst(req)) return nurVonHand();
  // Gäste gegen die Kartei (Art. 18 → 409, Werbesperre zählen, Adresse → Kontakt-Kennung).
  const g = await gaestePruefenCrm(e.gaeste);
  if (!g.ok) return NextResponse.json({ ok: false, fehler: g.fehler, eingeschraenkt: true }, { status: 409 });
  const einst = await ladeEinstellungen();
  // Ohne Angabe: der Kalender der anlegenden Person — S1 #17: nie mehr „sonst Kevins“ (Regel 5). Hat die Person keinen
  // eigenen Kalender in den Einstellungen und nennt weder Kalender noch `wer`, lehnt der Server ab (400).
  // Das Fach der Person über die Konten (30.10., neutral — vorher nur zwei feste Speichernamen).
  const wer: Wer | null = e.wer ?? (await fachVonPerson(z.person));
  if (!e.kalender && !wer) return NextResponse.json({ ok: false, fehler: 'In welchen Kalender? Bitte einen Kalender wählen.' }, { status: 400 });
  // Ohne gewählten Kalender: `bereich` (Standard „privat“ wie bisher) → EINE Zuordnung (`kalenderZiel`): Business → Google Kalender der Person, sonst iCloud.
  // Business (01.11.): die Person → ihr Google-Kalender; „Gemeinsam“ → der Google-Kalender der anlegenden Person, die anderen als Gäste
  // (Einladung nur nach Bestätigung — `anlegen` fragt). Ohne Google-Verbindung eine Meldung mit dem Weg dorthin.
  let kalender = e.kalender;
  let haushaltGaeste: { email: string; name?: string }[] = [];
  if (!kalender && e.bereich === 'business') {
    const bz = await businessZiel(z.person, wer!, einst);
    if ('fehler' in bz) return NextResponse.json({ ok: false, fehler: bz.fehler, verbinden: bz.verbinden }, { status: 409 });
    kalender = bz.kalender; haushaltGaeste = bz.gaeste;
  }
  kalender ||= (await kalenderZiel(wer!, e.bereich ?? 'privat', einst)).kalender;
  if (!kalender) return NextResponse.json({ ok: false, fehler: 'Für diese Person ist kein Kalender hinterlegt — bitte einen Kalender wählen.' }, { status: 400 });
  // iCloud-Ziel fehlt (01.11.: z. B. „Gemeinsam“ gibt es in iCloud nicht): statt eines Fehlers die vorhandenen Kalender zur Wahl —
  // die Oberfläche legt den Kalender einmal fest (Kalender-Einstellungen) und speichert dann.
  if (!e.kalender) {
    const wahl = await icloudAuswahlWennFehlt(kalender);
    if (wahl) return NextResponse.json({ ok: false, fehler: `Den Kalender „${kalender}“ gibt es in iCloud nicht — bitte einmal festlegen, wohin diese Termine gehen.`, kalenderWaehlen: { fach: wer, auswahl: wahl } }, { status: 409 });
  }
  // Konten „nur Business“ (Gesamtprüfung 12.10.): nur in Business-Kalender — der Privat-Bereich des Haushalts bleibt zu.
  if (spaceVonKalender(einst, kalender) !== 'business' && await kalenderNurBusiness(z.person)) return NextResponse.json({ ok: false, fehler: NUR_BUSINESS_PRIVAT }, { status: 403 });
  // iCloud je Person (06.10.): in den Kalender aus der eigenen Verbindung einer anderen Person schreibt niemand sonst.
  if (persoenlichFremd(await kalenderEintrag(kalender), z.person)) return NextResponse.json({ ok: false, fehler: 'Dieser Kalender gehört zur iCloud-Verbindung einer anderen Person — nur sie kann dort Termine anlegen.' }, { status: 403 });
  // Business-frei (Lücke 7): Rückfrage statt still anlegen — die Antwort sagt nur ja/nein, nie wann oder warum.
  if (e.businessFreiBestaetigt && istDienst(req)) return NextResponse.json({ ok: false, fehler: 'Einen Termin in einer Business-freien Zeit bestätigt nur ein Mensch — nie Manni oder ein Skript.' }, { status: 403 });
  if (!e.businessFreiBestaetigt && terminIstBusiness({ art: e.art, bereich: e.bereich, kalenderBusiness: spaceVonKalender(einst, kalender) === 'business' })
    && await inBusinessFreierZeit(e, kalender, z.person, einst)) {
    return NextResponse.json({ ok: false, businessFrei: true, fehler: BUSINESS_FREI_FEHLER }, { status: 409 });
  }
  try {
    const r = await anlegen({
      ...(e.uid ? { uid: e.uid } : {}),
      titel: e.titel, kalender, start: e.start, ende: e.ende, ganztags: e.ganztags,
      ...(e.ort ? { ort: e.ort } : {}), ...(e.notiz ? { notiz: e.notiz } : {}), ...(e.wiederholung ? { wiederholung: e.wiederholung } : {}),
      erinnerungenMin: e.erinnerungenMin, art: e.art, ...(e.farbe ? { farbe: e.farbe } : {}), beschaeftigt: e.beschaeftigt,
      sichtbarkeit: e.sichtbarkeit, zone: e.zone, ...(e.endZone ? { endZone: e.endZone } : {}), ...(e.arbeitsort ? { arbeitsort: e.arbeitsort } : {}), ...(e.blockArt ? { blockArt: e.blockArt } : {}),
      ...(g.gaeste.length || haushaltGaeste.length ? { gaeste: gaesteVereint(g.gaeste, haushaltGaeste) } : {}),
    }, { einladungBestaetigt: e.einladungBestaetigt });
    // Sicht-Prüfung 08.10.: eine mitgeschickte UID, die es SCHON gibt (`schonDa`), ist nur der Wiederholversuch der eigenen
    // Anlage — der Bezug (`von`, „privat“) wird nur dann geschrieben, wenn der Termin dieser Person gehört (eigener Bezug, sonst
    // eigener Kalender). Vorher machte ein POST mit fremder UID die anfragende Person zur Eigentümerin eines fremden Termins
    // (`eigentuemer` liest `von` zuerst) — damit ließ sich „privat“ setzen oder eine Maske aufheben.
    if (r.schonDa && !(await schonDaGehoert(r.schluessel, r.uid, r.kalender, z.person, einst))) {
      return NextResponse.json({ ok: false, fehler: 'Diese Termin-Kennung ist schon vergeben.' }, { status: 409 });
    }
    // Starttag in Berlin (für die Verbindungsprüfung) — bei einer anderen Zone umgerechnet, nie über new Date(wandzeit).
    const startBerlin = e.ganztags || e.zone === STANDARD_ZONE ? e.start : wandzeit(ausWandzeitIn(e.start, e.zone));
    const tag = startBerlin.slice(0, 10);
    const gastKontakte = g.gaeste.map(x => x.kontaktId).filter((x): x is string => !!x);
    let hinweis: string | undefined;
    let bezug: TerminBezug | null = null;
    try {
      bezug = await bezugSetzen(r.schluessel, { ...e.bezug, ...(gastKontakte.length ? { gastKontakte } : {}), von: z.person, tag, ...(e.art !== 'termin' ? { art: e.art } : {}), ...(e.sichtbarkeit === 'privat' ? { privat: true } : {}), ...(e.farbe ? { farbe: e.farbe } : {}) });
    } catch { hinweis = 'Termin angelegt — der Bezug zu MAKE OS ließ sich gerade nicht speichern (Art und Sichtbarkeit stehen im Termin).'; }
    // Protokoll erst nach dem iCloud-Schreiben: ein Fehler hier wird zum Hinweis (F1 #6); ein zweites Senden (`schonDa`)
    // protokolliert nicht noch einmal.
    if (!r.schonDa) {
      try {
        await protokolliere('kalender', [{ liste: 'termine', op: 'neu', id: r.schluessel, felder: ['art', ...(Object.keys(e.bezug)), ...(gastKontakte.length ? ['gastKontakte'] : [])] }], werAus(req));
        await einladungProtokoll(req, r.schluessel, 'neu', r.gaeste);
      } catch (err) {
        console.warn(`[kalender] Protokoll nach dem Anlegen offen: ${err instanceof Error ? err.message.slice(0, 160) : 'Fehler'}`);
        hinweis ??= 'Termin angelegt — der Eintrag im Änderungsprotokoll ließ sich gerade nicht schreiben.';
      }
    }
    // CRM: der Termin wird zur Aktivität „Meeting“ (nur echte Termine; Serien → Signal-Lauf je Vorkommen).
    let crm: { neu: number; eingeschraenkt: number } | undefined;
    const kontakte = kontakteVon(bezug);
    if (e.art === 'termin' && !e.wiederholung && kontakte.length) {
      crm = await terminAktivitaetenSetzen({ id: r.schluessel, uid: r.uid, titel: e.titel, start: startBerlin, ...(e.sichtbarkeit === 'privat' ? { privat: true } : {}), kontaktIds: kontakte, ...(bezug?.dealId ? { dealId: bezug.dealId } : {}), von: z.person }, werAus(req))
        .catch(() => { hinweis = 'Termin angelegt — die Aktivität im CRM entsteht beim nächsten Abgleich.'; return undefined; });
    }
    // Weitere Google-Konten (30.10.): Überschneidung mit einem Termin dort → Hinweis (nie blockieren), nur für die eigene Person.
    const ueber = e.ganztags || istDienst(req) ? [] : await ueberschneidungenFuer(z.person, startBerlin, e.zone === STANDARD_ZONE && !e.endZone ? e.ende : wandzeit(ausWandzeitIn(e.ende, e.endZone ?? e.zone)), r.uid);
    return NextResponse.json({ ok: true, uid: r.uid, schluessel: r.schluessel, kalender: r.kalender, ...(r.gaeste ? { gaeste: r.gaeste } : {}), ...(g.werbesperre ? { werbesperre: g.werbesperre } : {}), ...(crm ? { crm } : {}), ...(r.schonDa ? { schonDa: true } : {}), ...(hinweis ? { hinweis } : {}), ...(ueber.length ? { ueberschneidungen: ueber } : {}) });
  } catch (err) { return antwortFehler(err, z.person); }
}

export async function PATCH(req: Request) {
  const z = await vorab(req); if (z instanceof NextResponse) return z;
  const b = await json(req);
  if (!b) return NextResponse.json({ ok: false, fehler: 'Kein JSON.' }, { status: 400 });
  const p = aendernPruefen(b);
  if (!p.ok) return NextResponse.json({ ok: false, fehler: p.fehler }, { status: 400 });
  const { uid, stand, termin, bezug, gaeste, antwort, einladungBestaetigt } = p.e;
  if ((gaeste || antwort || einladungBestaetigt) && istDienst(req)) return nurVonHand();
  try {
    // Rechte zuerst (R-K1 #96): fremd-private Termine gibt es für diese Person nur als „Belegt“.
    // Fehler beim Lesen → Abbruch (antwortFehler), nie „kein Termin“ und dann doch schreiben (08.10., fail-closed).
    const recht = await rechteVorSchreiben(uid, z.person);
    if (recht instanceof NextResponse) return recht;
    const bisher = recht.termin;
    // Als Gast antworten (K3): nur PARTSTAT, nach Bestätigung — sonst nichts an diesem Aufruf.
    if (antwort) {
      await antwortSenden(uid, antwort, { ...(stand ? { stand } : {}), einladungBestaetigt });
      await protokolliere('kalender', [{ liste: 'antworten', op: 'geaendert', id: bisher ? objektSchluessel(bisher) : uid, felder: [antwort] }], werAus(req));
      return NextResponse.json({ ok: true });
    }
    const g = gaeste ? await gaestePruefenCrm(gaeste) : null;
    if (g && !g.ok) return NextResponse.json({ ok: false, fehler: g.fehler, eingeschraenkt: true }, { status: 409 });
    const felder = Object.keys(termin);
    if (!felder.length && !bezug && !g) return NextResponse.json({ ok: true });
    // Schlüssel (Kalender + UID) des Objekts — alte reine UIDs werden hier aufgelöst (R-K1 #46).
    let ziel = await terminAufloesen(uid);
    if (!ziel) return NextResponse.json({ ok: false, fehler: 'Termin nicht gefunden — vielleicht gerade in Apple gelöscht.' }, { status: 404 });
    const bestand = await ladeBezuege().catch(() => null);
    const alt = bezugVon(bestand, { id: ziel.schluessel });
    let hinweis: string | undefined;
    /** F1 #6: iCloud ist schon geschrieben — was danach scheitert, ist ein Hinweis, kein Fehler (sonst sendet der Browser erneut). */
    let geschrieben = false;
    if (felder.length || g) {
      const r = await aendern(uid, { ...termin, ...(g ? { gaeste: g.gaeste.map(x => ({ email: x.email, ...(x.name ? { name: x.name } : {}) })) } : {}) }, { ...(stand ? { stand } : {}), einladungBestaetigt });
      ziel = { schluessel: r.schluessel, uid: r.uid, eindeutig: r.eindeutig };
      geschrieben = true;
      await einladungProtokoll(req, ziel.schluessel, 'geaendert', r.gaeste).catch(() => { hinweis = 'Termin geändert — der Eintrag im Änderungsprotokoll ließ sich gerade nicht schreiben.'; });
    }
    const schluessel = ziel.schluessel;
    // Sicherung (Art, privat) und Bezüge nachziehen — Kennungen nie in den Termin.
    const teil: Record<string, unknown> = {
      ...(bezug ?? {}),
      ...(g ? { gastKontakte: g.gaeste.map(x => x.kontaktId).filter(Boolean) } : {}),
      ...(termin.art !== undefined ? { art: termin.art === 'termin' ? null : termin.art } : {}),
      ...(termin.sichtbarkeit !== undefined ? { privat: termin.sichtbarkeit === 'privat' ? true : null } : {}),
      // Farbe gespiegelt (R-K1 #47): Apple verliert COLOR beim Bearbeiten — die Sicherung füllt sie beim Lesen nach.
      ...(termin.farbe !== undefined ? { farbe: termin.farbe ?? null } : {}),
      ...(termin.start ? { tag: termin.start.slice(0, 10) } : {}),
    };
    let neu: TerminBezug | null = alt ?? null;
    try {
      neu = Object.keys(teil).length ? await bezugSetzen(schluessel, teil, undefined, { altSchluessel: ziel.uid, altBehalten: !ziel.eindeutig }) : alt ?? null;
      await protokolliere('kalender', [{ liste: 'termine', op: 'geaendert', id: schluessel, felder: [...felder, ...Object.keys(bezug ?? {}), ...(g ? ['gaeste'] : [])] }], werAus(req));
    } catch (err) {
      // Nur ein Bezug geändert (nichts in iCloud) → Fehler wie bisher (413 bei zu groß). Sonst: Termin steht, Hinweis.
      if (!geschrieben) throw err;
      hinweis = err instanceof BezugZuGross ? 'Termin geändert — der Bezug zu MAKE OS ist zu groß und blieb wie vorher.' : 'Termin geändert — Bezug oder Protokoll ließen sich gerade nicht speichern.';
    }
    // CRM-Folgen einer Bezug-Änderung: neue Kontakte → Meeting-Aktivität, gelöste (Termin noch in der Zukunft) → weg.
    const vorher = new Set(kontakteVon(alt)), nachher = kontakteVon(neu);
    const dazu = nachher.filter(k => !vorher.has(k)), weg = [...vorher].filter(k => !nachher.includes(k));
    if (dazu.length || weg.length) {
      const t = await terminLesen(schluessel).catch(() => null);
      if (t && !t.serie && t.art !== 'abwesend' && t.art !== 'fokus' && t.art !== 'arbeitsort') {
        if (dazu.length) await terminAktivitaetenSetzen({ id: t.id, uid: t.uid, titel: t.titel, start: t.start, ...(t.sichtbarkeit === 'privat' || neu?.privat ? { privat: true } : {}), kontaktIds: dazu, ...(neu?.dealId ? { dealId: neu.dealId } : {}), von: z.person }, werAus(req)).catch(() => { hinweis = 'Die Aktivität im CRM entsteht beim nächsten Abgleich.'; });
        if (weg.length && !terminVorbei(t.start, new Date().toISOString())) await terminAktivitaetenLoeschen(schluessel, werAus(req), weg).catch(() => {});
      }
    }
    // Weitere Google-Konten (30.10.): nach dem Verschieben Überschneidung → Hinweis (nie blockieren), nur für die eigene Person.
    const nStart = typeof termin.start === 'string' ? termin.start : bisher?.start, nEnde = typeof termin.ende === 'string' ? termin.ende : bisher?.ende;
    const ueber = (termin.start || termin.ende) && nStart && nEnde && nStart.includes('T') && !istDienst(req) ? await ueberschneidungenFuer(z.person, nStart, nEnde, ziel.uid) : [];
    return NextResponse.json({ ok: true, ...(g?.ok && g.werbesperre ? { werbesperre: g.werbesperre } : {}), ...(hinweis ? { hinweis } : {}), ...(ueber.length ? { ueberschneidungen: ueber } : {}) });
  } catch (err) { return antwortFehler(err, z.person); }
}

export async function DELETE(req: Request) {
  const z = await vorab(req); if (z instanceof NextResponse) return z;
  const q = new URL(req.url).searchParams;
  const uid = text(q.get('uid'), 300);
  if (!uid) return NextResponse.json({ ok: false, fehler: 'uid fehlt.' }, { status: 400 });
  const stand = text(q.get('stand'), 200);
  const einladungBestaetigt = q.get('einladungBestaetigt') === '1';
  if (einladungBestaetigt && istDienst(req)) return nurVonHand();
  try {
    // Lesefehler → Abbruch, nie blind löschen (08.10.); außerhalb des Holfensters gezielt gelesen (14.10.).
    const recht = await rechteVorSchreiben(uid, z.person);
    if (recht instanceof NextResponse) return recht;
    const vorher = recht.termin;
    const r = await loeschen(uid, { ...(stand ? { stand } : {}), einladungBestaetigt });
    const schluessel = r.schluessel ?? uid;
    // Bezug weg — unter dem Schlüssel und (UID nur in diesem Kalender) auch der alte Eintrag ohne Kalender.
    await bezugSetzen(schluessel, null, undefined, r.uid ? { altSchluessel: r.uid, altBehalten: !r.eindeutig } : {}).catch(() => { /* die Verbindungsprüfung meldet den Rest (termin-uid-tot) */ });
    await protokolliere('kalender', [{ liste: 'termine', op: 'geloescht', id: schluessel }], werAus(req));
    await einladungProtokoll(req, schluessel, 'geloescht', r.gaeste);
    // Ein Termin in der Zukunft fand nicht statt → seine Meeting-Aktivitäten fallen weg (vergangene bleiben: es gab ihn).
    if (vorher && !terminVorbei(vorher.start, new Date().toISOString())) await terminAktivitaetenLoeschen(schluessel, werAus(req)).catch(() => {});
    return NextResponse.json({ ok: true });
  } catch (err) { return antwortFehler(err, z.person); }
}
