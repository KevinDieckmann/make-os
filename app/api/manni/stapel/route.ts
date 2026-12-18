// ─── MAKE OS — Der Freigabe-Stapel (Route) ──────────────────────────────────
// GET  liefert die offenen Vorschläge (und auf Wunsch die entschiedenen).
// POST entscheidet: freigeben · ändern und freigeben · ablehnen.
//
// Die Ausführung läuft über fuehreAus mit erzwingen:true — das ist der einzige
// Ort, an dem ein freigabepflichtiges Werkzeug wirklich wirkt, und auch er
// schreibt ins Protokoll. Ausnahme (28.09., C4): Vorschläge mit `bezug` gehören
// einer Art (lib/manni/stapel-arten.ts) — deren Freigabe-Funktion übernimmt und
// entscheidet selbst; nach dem Ablehnen macht die Art ihren Folgeschritt.
//
// 29.09. (B1): Jede Entscheidung trägt die Person (`von`) und steht dauerhaft in `zoe-entscheidungen` (lib/manni/stapel.ts
// `entscheide`). Freigeben beansprucht den Vorschlag zuerst in der Sperre (`beanspruche`) — ein Doppelklick, ein zweites
// Fenster oder „alle freigeben“ führt nichts doppelt aus. Nichts wird mehr still gekürzt: ein Grund über GRUND_MAX
// oder eine zu große geänderte Eingabe → 413 mit Grund.
// 29.09. (#94/#97): Sammelfreigabe („alle“) nur für risikoarme Vorschläge — Manni-Aufgaben-Vorschläge, die nur einen
// Notiz-Entwurf und/oder Unteraufgaben ergänzen. Nie für CRM, Deals, Löschen, Versand oder andere Werkzeuge: die brauchen
// je einen Blick (Antwort `einzeln`). Jede Sammelfreigabe bekommt eine Charge (`sammel`, „Charge rückgängig“).
// S1 (29.09.): Tor `imHaushaltDesInhabers` für GET und POST (403 sonst) — Vorschläge des Systems (ohne Person) sieht und
// entscheidet nur der Haushalt des Inhabers; ausgeführt wird immer als die ausdrücklich benannte Person (`personStreng`),
// nie mehr über den Rückfall `personAus` → „kevin“. Schreibaufrufe aus dem Browser prüfen die Bau-Kennung (`bauPruefen`).
// 09.10. spät (Wunsch: „Manni muss unterscheiden, wo wir schreiben … und das dem richtigen Stapel zuordnen“): jeder Vorschlag trägt seinen
// Bereich (lib/manni/bereich.ts). GET `?space=privat|business` liefert NUR Vorschläge dieses Bereichs und die „unklaren“ (auch Altbestand) —
// serverseitig, nie nur versteckt: Privat bekommt nie einen Business-Vorschlag und umgekehrt (der Kopf kennt nur Privat · Business;
// ohne `space` bzw. `space=alles` wie bisher alles). Jeder Vorschlag trägt seinen `stand`; POST `{ aktion: 'bereich', id, bereich, stand }` setzt
// den Bereich von Hand („Bereich wählen“), veraltet → 409. Freigeben mit `stand` prüft ihn ebenso (409 statt einer Entscheidung über etwas, das
// man so nicht gesehen hat). „Alle freigeben“ mit `space` nimmt nur Vorschläge GENAU dieses Bereichs (unklare brauchen erst ihren Bereich).
// Ohne Bereich KEINE Freigabe (Entscheidung 09.10. spät) — einzeln 409 `code: 'bereich-fehlt'`, in der Sammelfreigabe nie dabei; Ablehnen jederzeit.
// 18.12. (Bank-Härtung): Geld · Außenwirkung · Löschen (Rechteklasse aus Vorschlag, Vertrag oder Aktions-Katalog — lib/manni/freigabe-schutz.ts) gibt NUR
// ein Klick der Person in ihrer Sitzung frei: Dienstweg → 403 `nur-sitzung`, `per: 'wort'` (Ja per Stimme/Text) → 409 `nur-klick`, ohne `stand` → 409
// `stand-fehlt`; nie in einer Sammelfreigabe. Vor der Wirkung steht das Ja in der Hash-Kette (`vorabFesthalten`, Fingerabdruck der Eingabe, Stand, Kanal)
// — scheitert das, läuft nichts (503). Ein Ja per Wort prüft auch für alle anderen Vorschläge die Regel „nach fremdem Text nur per Klick“.

import { jsonBegrenzt, jsonZuGross, JSON_GROSS } from '@/lib/zugang/json-grenze';
import { NextResponse } from 'next/server';
import { liesFuer, hole, entscheide, beanspruche, loslassen, vorschlagSichtbar, vorschlagStand, bereichSetzen, BEREICH_FEHLT, BEREICH_FEHLT_CODE, type Vorschlag } from '@/lib/manni/stapel';
import { bereichAus, passtZurSicht, genauImBereich, type Bereich } from '@/lib/manni/bereich';
import { fuehreAus } from '@/lib/manni/ausfuehren';
import { stapelArtVon, UNBEKANNTE_ART } from '@/lib/manni/stapel-arten';
import { innenAdresse } from '@/lib/innen';
import { imHaushaltDesInhabers, KARTEI_GESPERRT } from '@/lib/zugang/haushalt-inhaber';
import { bauPruefen } from '@/lib/bau/pruefen';
import { sammelTauglich } from '@/lib/manni/ja';
import { neueKennung } from '@/lib/kennung';
import { FINANZPLAN_ALTWEG_WERKZEUGE } from '@/lib/manni/finanz-werkzeuge';
import { privatFinanzZugang } from '@/lib/finanzen/haushalt/zugriff';
import { privatAusgeblendetFuer } from '@/lib/zugang/konto-sicht-server';
import { brauchtSitzungsKlick, freigabeWegPruefen, kanalVon, perAus, rechteVon, wortErlaubt, PROTOKOLL_FEHLT_TEXT } from '@/lib/manni/freigabe-schutz';
import { vorabFesthalten } from '@/lib/manni/entscheidungen';

// Darf in eine Sammelfreigabe? `sammelTauglich` (lib/manni/ja.ts, rein): nur Manni-Aufgaben-Vorschläge, die nichts überschreiben (Notiz/Unteraufgaben),
// und seit 22.10. spät (Prozesse M6) „Firma ergänzen“ mit Sammelfreigabe. Seit 18.12. dieselbe Regel im Dock von Vision Control („alle“).

/** Längster Ablehnungs-Grund (Zeichen) — länger → 413, nie gekürzt. */
const GRUND_MAX = 400;
/** Grenzen für „Ändern & freigeben“ — darüber 413 mit Grund, nie gekürzt. */
const EINGABE_GRENZEN = { felder: 40, text: 4000, liste: 100, listenText: 1000 } as const;
type Sauber = { ok: true; wert: Record<string, unknown> | null } | { ok: false; status: 400 | 413; fehler: string };

/**
 * „Ändern & freigeben“: nur einfache Werte — den Rest prüft das Werkzeug selbst (26.09.). Seit 29.09. nie still:
 * zu lang/zu viele → 413, unbekannte Feldnamen oder verschachtelte Werte → 400 (ein verschachtelter Wert, der
 * unverändert aus dem Vorschlag kommt, bleibt stehen).
 */
function eingabeSauber(v: unknown, vorher: Record<string, unknown>): Sauber {
  if (v === undefined || v === null) return { ok: true, wert: null };
  if (typeof v !== 'object' || Array.isArray(v)) return { ok: false, status: 400, fehler: 'Die geänderte Eingabe ist kein Objekt.' };
  const eintraege = Object.entries(v as Record<string, unknown>);
  if (eintraege.length > EINGABE_GRENZEN.felder) return { ok: false, status: 413, fehler: `Abgelehnt: höchstens ${EINGABE_GRENZEN.felder} Felder.` };
  const raus: Record<string, unknown> = {};
  for (const [k, w] of eintraege) {
    if (!/^[a-zA-Z_][a-zA-Z0-9_]{0,40}$/.test(k)) return { ok: false, status: 400, fehler: `Unzulässiger Feldname „${k.slice(0, 40)}“.` };
    if (w === null || typeof w === 'boolean' || (typeof w === 'number' && Number.isFinite(w))) raus[k] = w;
    // Ein Zahl-Feld bleibt eine Zahl (Gegenprüfung 08.10.): Text dort rechnete das Werkzeug still falsch („1.500“ → 1,5;
    // ein Betrag als Text fiel ganz weg). Die Oberfläche liest deutsche Zahlen selbst (lib/manni/stapel-aendern.ts).
    else if (typeof w === 'string' && typeof vorher[k] === 'number') return { ok: false, status: 400, fehler: `„${k}“ ist ein Zahl-Feld — geschickt wurde Text. Nichts übernommen.` };
    else if (typeof w === 'string') {
      if (w.length > EINGABE_GRENZEN.text) return { ok: false, status: 413, fehler: `Abgelehnt: „${k}“ ist länger als ${EINGABE_GRENZEN.text} Zeichen.` };
      raus[k] = w;
    } else if (Array.isArray(w) && w.every(x => ['string', 'number', 'boolean'].includes(typeof x))) {
      if (w.length > EINGABE_GRENZEN.liste) return { ok: false, status: 413, fehler: `Abgelehnt: „${k}“ hat mehr als ${EINGABE_GRENZEN.liste} Einträge.` };
      if (w.some(x => typeof x === 'string' && x.length > EINGABE_GRENZEN.listenText)) return { ok: false, status: 413, fehler: `Abgelehnt: ein Eintrag in „${k}“ ist länger als ${EINGABE_GRENZEN.listenText} Zeichen.` };
      raus[k] = w;
    } else if (JSON.stringify(w) === JSON.stringify(vorher[k])) raus[k] = vorher[k];
    else return { ok: false, status: 400, fehler: `„${k}“ lässt sich hier nicht ändern (verschachtelter Wert).` };
  }
  return { ok: true, wert: raus };
}
/**
 * Sehen und entscheiden: eigene Vorschläge und die des Systems — nur im Haushalt des Inhabers (`vorschlagSichtbar`, eine Regel mit Heute).
 * 09.10. (Funde Abdeckung #1): Vorschläge der Werkzeuge auf den Finanzbeständen `finanzplan`/`liquiplan` (Routen-Klasse `finanz-privat`)
 * nur für Personen mit privatem Finanzzugang — ein Konto „nur Business“ sieht sie nicht und kann sie nicht freigeben (die Route
 * lehnte die Wirkung ohnehin ab; so verbraucht es auch keinen Vorschlag des Systems als „fehlgeschlagen“).
 */
// EINE Konto-Sicht (09.10., E4): `privat` = die Person sieht den Privat-Bereich (lib/zugang/konto-sicht.ts) — ein Konto „nur Business“ sieht
// und entscheidet von den Vorschlägen des Systems nur die sicher geschäftlichen (`vorschlagPrivat`), sonst 404.
// Head of Recht (Prüf-Funde 11.10.): Vorschläge der Art „recht“ nur mit Zugang zur Firmen-Akte (`rechtZugangFuer`) — sehen, ablehnen, freigeben.
const meiner = (v: Vorschlag, person: string, privatFinanzen: boolean, privat: boolean, recht: boolean) =>
  vorschlagSichtbar(v, person, true, privat, recht) && (privatFinanzen || !FINANZPLAN_ALTWEG_WERKZEUGE.has(v.werkzeug ?? ''));
/** Zugang zur Firmen-Akte (lib/recht/server.ts) — unlesbar → nein. */
const rechtZugang = async (person: string) => !!(await (await import('@/lib/recht/server')).rechtZugangFuer(person).catch(() => null));
const GESPERRT = () => NextResponse.json({ ...KARTEI_GESPERRT, error: KARTEI_GESPERRT.fehler }, { status: 403 });
/** Ein Vorschlag, wie er an den Browser geht: mit seinem Stand — und ob er in eine Sammelfreigabe darf (`sammel`, dieselbe Regel wie `alle`). */
const mitStand = (v: Vorschlag) => ({ ...v, stand: vorschlagStand(v), ...(sammelTauglich(v) ? { sammel: true as const } : {}) });
/** Sicht aus `?space=` bzw. `space` im Körper: privat · business · alles (= ohne). Anderes → undefined (400). */
const sichtAus = (v: unknown): Bereich | null | undefined => (v === undefined || v === null || v === '' || v === 'alles' ? null : bereichAus(v) ?? undefined);
const SICHT_FALSCH = () => NextResponse.json({ ok: false, error: 'space ist privat, business oder alles.' }, { status: 400 });

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return GESPERRT();
  const p = new URL(req.url).searchParams;
  const alle = p.get('alle') === '1';
  const space = sichtAus(p.get('space'));
  if (space === undefined) return SICHT_FALSCH();
  const person = zugang.person;
  const privatFinanzen = !!(await privatFinanzZugang(req));
  const privat = !(await privatAusgeblendetFuer(person));
  const recht = await rechtZugang(person);
  // Sicht Privat/Business serverseitig (09.10. spät): unter Privat kein Business-Vorschlag und umgekehrt; „unklar“ in beiden.
  const liste = (await liesFuer(person, alle ? undefined : 'offen', { space, privat })).filter(v => meiner(v, person, privatFinanzen, privat, recht) && passtZurSicht(v, space));
  const offen = liste.filter(v => v.status === 'offen');
  return NextResponse.json({ ok: true, space: space ?? 'alles', vorschlaege: liste.map(mitStand), offen: offen.length, unklar: offen.filter(v => !bereichAus(v.bereich)).length });
}

interface Eingang {
  id?: string;
  entscheidung?: 'freigeben' | 'ablehnen';
  /** Geänderte Eingabe — „ändern und freigeben". */
  eingabe?: Record<string, unknown>;
  grund?: string;
  /** Alles auf einmal freigeben; optional auf eine Gruppe beschränkt. */
  alle?: boolean;
  gruppe?: string;
  /** Sicht der Sammelfreigabe (privat · business · alles) — nur Vorschläge dieses Bereichs (09.10. spät). */
  space?: string;
  /** `bereich`: den Bereich von Hand setzen (09.10. spät). */
  aktion?: string;
  bereich?: string;
  /** Stand des Vorschlags, wie der Browser ihn gesehen hat (GET) — veraltet → 409. */
  stand?: string;
  /** 18.12.: Weg des Ja — `klick` (Standard, auch ohne Angabe) oder `wort` (Ja per Stimme/Text in Vision Control). */
  per?: string;
}

export async function POST(req: Request) {
  const zugang = await imHaushaltDesInhabers(req);
  if (!zugang) return GESPERRT();
  const alterBau = bauPruefen(req); if (alterBau) return alterBau;
  let body: Eingang;
  try { body = await jsonBegrenzt(req, JSON_GROSS); } catch (e) { return jsonZuGross(e) ?? NextResponse.json({ ok: false, error: 'Kein gültiges JSON.' }, { status: 400 }); }
  const origin = innenAdresse(req);
  // Die ausdrücklich benannte Person (Sitzung oder Dienstweg mit Person) — sie entscheidet und in ihrem Namen läuft es.
  const wer = zugang.person;
  const privatFinanzen = !!(await privatFinanzZugang(req));
  const privat = !(await privatAusgeblendetFuer(wer));
  const recht = await rechtZugang(wer);
  const darf = (v: Vorschlag) => (meiner(v, wer, privatFinanzen, privat, recht) ? null : { status: 404 as const, fehler: 'Vorschlag nicht gefunden.' });
  const stand = typeof body.stand === 'string' && body.stand ? body.stand.slice(0, 40) : null;
  const per = perAus(body.per);
  const VERALTET = 'Inzwischen geändert (Bereich oder Inhalt) — bitte neu ansehen. Nichts freigegeben.';
  /** Sicht der Person UND (mit Stand) unverändert seit dem Ansehen — sonst nichts. */
  const darfMitStand = (v: Vorschlag) => darf(v) ?? (stand && stand !== vorschlagStand(v) ? { status: 409 as const, fehler: VERALTET } : null);

  // ── Bereich von Hand setzen („Bereich wählen“, 09.10. spät) ──
  if (body.aktion === 'bereich') {
    const id = String(body.id ?? '');
    const bereich = bereichAus(body.bereich);
    if (!id || !bereich) return NextResponse.json({ ok: false, error: 'id und bereich (privat oder business) angeben.' }, { status: 400 });
    const r = await bereichSetzen(id, bereich, { von: wer, stand, pruefe: darf });
    if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler, ...(r.v && r.status === 409 ? { vorschlag: mitStand(r.v) } : {}) }, { status: r.status });
    return NextResponse.json({ ok: true, vorschlag: mitStand(r.v) });
  }
  if (body.aktion !== undefined) return NextResponse.json({ ok: false, error: 'Unbekannte Aktion.' }, { status: 400 });

  /** Ein gewöhnlicher Werkzeug-Vorschlag: beanspruchen (in der Sperre), ausführen, entscheiden. */
  const werkzeugFreigeben = async (id: string, eingabeNeu: Record<string, unknown> | null) => {
    const a = await beanspruche(id, wer, darfMitStand);
    if (!a.ok) return { ok: false as const, status: a.status, text: a.fehler, vorschlag: null, ...(a.code ? { code: a.code } : {}) };
    const eingabe = eingabeNeu ?? a.v.eingabe;
    let lauf: Awaited<ReturnType<typeof fuehreAus>>;
    // Der Bereich des Vorschlags geht als Kontext an das Werkzeug (nie aus der Eingabe) — „Fakt merken“ legt den Merksatz in diesem Bereich ab.
    try { lauf = await fuehreAus(a.v.werkzeug, eingabe, origin, { erzwingen: true, person: wer, freigegebenVon: wer, vorschlagId: a.v.id, bereich: bereichAus(a.v.bereich), ...(a.v.fremdGelesen ? { vorschlagFremd: true } : {}) }); }
    catch (e) { await loslassen(id); throw e; }
    // Prüf-Funde 11.10.: scheitert NUR die Eingabe-Prüfung des Vertrags (alter offener Vorschlag aus der Zeit vor V3, „Ändern & freigeben“ mit
    // einem Wert außerhalb des Rasters), ist nichts gelaufen — der Vorschlag bleibt offen (loslassen) statt endgültig „fehlgeschlagen“; 400 mit Satz.
    if (!lauf.ok && lauf.ergebnis.klasse === 'eingabe') {
      await loslassen(id);
      return { ok: false as const, status: 400 as const, text: `${lauf.text} Der Vorschlag bleibt offen — bitte die Werte ändern oder ablehnen.`, vorschlag: null };
    }
    const raus = await entscheide(id, lauf.ok ? 'freigegeben' : 'fehlgeschlagen', { ergebnis: lauf.text, ...(eingabeNeu ? { eingabe } : {}), von: wer, ausArbeit: true });
    return { ok: lauf.ok, status: 200 as const, text: lauf.text, vorschlag: raus };
  };

  // ── Sammel-Freigabe: „durcharbeiten" ──
  if (body.alle) {
    const space = sichtAus(body.space);
    if (space === undefined) return SICHT_FALSCH();
    const alleOffen = (await liesFuer(wer, 'offen', { space, privat })).filter(v => (!body.gruppe || v.gruppe === body.gruppe) && meiner(v, wer, privatFinanzen, privat, recht) && genauImBereich(v, space) && !!bereichAus(v.bereich));
    // 18.12.: Geld/Außenwirkung/Löschen nie in einer Sammelfreigabe; ein Ja per Wort nimmt nur, was ein Wort freigeben darf.
    const offen = alleOffen.filter(v => sammelTauglich(v) && !brauchtSitzungsKlick(v) && (per !== 'wort' || wortErlaubt(v)));
    const einzeln = alleOffen.length - offen.length;
    if (!offen.length) return NextResponse.json({ ok: true, erledigt: 0, ergebnisse: [], einzeln });
    const sammel = neueKennung('ch');
    // Nacheinander, nicht parallel: mehrere Vorschläge fassen oft denselben
    // Bestand an (zwei Rechnungen desselben Kunden). Parallel würde der eine
    // den anderen überschreiben. Jeder wird einzeln beansprucht — was ein anderes Fenster gerade übernimmt, bleibt liegen.
    const ergebnisse: { id: string; ok: boolean; text: string }[] = [];
    for (const v of offen) {
      // Vorschlag einer Art (z. B. „aufgabe“): deren Freigabe (beansprucht selbst) — nie fuehreAus, auch wenn die Art unbekannt ist.
      if (v.bezug) {
        const art = await stapelArtVon(v);
        const r = art ? await art.freigeben(v, wer, { sammel, sitzung: !zugang.dienst }) : UNBEKANNTE_ART;
        ergebnisse.push({ id: v.id, ok: r.ok, text: r.ok ? r.text : r.fehler });
      }
    }
    return NextResponse.json({ ok: true, erledigt: ergebnisse.filter(e => e.ok).length, ergebnisse, einzeln, sammel });
  }

  const id = String(body.id ?? '');
  const v = id ? await hole(id) : null;
  if (!v) return NextResponse.json({ ok: false, error: 'Vorschlag nicht gefunden.' }, { status: 404 });
  if (!meiner(v, wer, privatFinanzen, privat, recht)) return NextResponse.json({ ok: false, error: 'Vorschlag nicht gefunden.' }, { status: 404 });
  if (v.status === 'in_arbeit') return NextResponse.json({ ok: false, error: 'Wird gerade übernommen.' }, { status: 409 });
  if (v.status !== 'offen') return NextResponse.json({ ok: false, error: `Schon entschieden (${v.status}).` }, { status: 409 });
  // Freigeben mit Stand (09.10. spät): hat sich der Vorschlag seit dem Ansehen geändert (z. B. Bereich in einem anderen Fenster), nichts freigeben.
  if (body.entscheidung !== 'ablehnen' && stand && stand !== vorschlagStand(v)) return NextResponse.json({ ok: false, error: VERALTET, vorschlag: mitStand(v) }, { status: 409 });
  // Ohne Bereich keine Freigabe (09.10. spät) — erst „Bereich wählen“. Ablehnen geht jederzeit.
  if (body.entscheidung !== 'ablehnen' && !bereichAus(v.bereich)) return NextResponse.json({ ok: false, code: BEREICH_FEHLT_CODE, error: BEREICH_FEHLT, vorschlag: mitStand(v) }, { status: 409 });

  if (body.entscheidung === 'ablehnen') {
    const grund = typeof body.grund === 'string' ? body.grund.replace(/\u0000/g, '').trim() : '';
    if (grund.length > GRUND_MAX) return NextResponse.json({ ok: false, error: `Abgelehnt: der Grund ist länger als ${GRUND_MAX} Zeichen.` }, { status: 413 });
    const raus = await entscheide(id, 'abgelehnt', { grund, von: wer });
    if (!raus) return NextResponse.json({ ok: false, error: 'Schon entschieden oder gerade in Arbeit.' }, { status: 409 });
    // Folgeschritt der Art (z. B. Aufgabe → „abgelehnt“); ein Fehler dort macht das Ablehnen nicht rückgängig.
    if (v.bezug) { try { await (await stapelArtVon(v))?.nachAblehnen?.(v, wer); } catch { /* Ablehnen bleibt stehen */ } }
    return NextResponse.json({ ok: true, vorschlag: raus });
  }

  // 18.12. (Bank-Härtung): Weg des Ja prüfen — Dienstweg/Wort/ohne Stand bei Geld, Außenwirkung, Löschen; nach fremdem Text nie per Wort.
  const weg = freigabeWegPruefen(v, { dienst: !!zugang.dienst, per, stand });
  if (weg) return NextResponse.json({ ok: false, code: weg.code, error: weg.fehler, vorschlag: mitStand(v) }, { status: weg.status });

  const sauber = eingabeSauber(body.eingabe, v.eingabe);
  if (!sauber.ok) return NextResponse.json({ ok: false, error: sauber.fehler }, { status: sauber.status });
  // Das Ja VOR der Wirkung in die Hash-Kette (nur Geld/Außenwirkung/Löschen) — gelingt das nicht, läuft nichts (fail-closed).
  if (brauchtSitzungsKlick(v)) {
    try {
      await vorabFesthalten(v, { von: wer, stand, kanal: kanalVon({ dienst: !!zugang.dienst, per }), rechte: rechteVon(v) ?? 'aussen', eingabe: sauber.wert ?? v.eingabe });
    } catch (e) {
      console.error('[stapel] Freigabe nicht festgehalten — nichts ausgeführt:', e instanceof Error ? e.message.slice(0, 160) : e);
      return NextResponse.json({ ok: false, code: 'protokoll-fehlt', error: PROTOKOLL_FEHLT_TEXT }, { status: 503 });
    }
  }
  if (v.bezug) {
    // Nichts übernommen (z. B. inzwischen geändert) → der Vorschlag bleibt offen.
    const art = await stapelArtVon(v);
    const r = art ? await art.freigeben(v, wer, { eingabe: sauber.wert, sitzung: !zugang.dienst }) : UNBEKANNTE_ART;
    if (!r.ok) return NextResponse.json({ ok: false, error: r.fehler }, { status: r.status });
    return NextResponse.json({ ok: true, ergebnis: r.text, vorschlag: await hole(v.id) });
  }
  const r = await werkzeugFreigeben(id, sauber.wert);
  if (r.status !== 200) return NextResponse.json({ ok: false, error: r.text, ...('code' in r && r.code ? { code: r.code } : {}) }, { status: r.status });
  return NextResponse.json({ ok: r.ok, ergebnis: r.text, vorschlag: r.vorschlag });
}
