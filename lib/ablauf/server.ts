// ─── Ablauf-Kern: die EINE Schreibstelle (18.12., Vision Control, Paket F1 — VISION_CONTROL_BAU.md › 1.1) ───────────────────────────────────
// Bestand je Haushalt UND Bereich: `ablaeufe--<haushalt>--business` bzw. `…--privat` (nie gemischt; Register IN_BUSINESS / IN_PRIVAT).
//   ablaufStarten · ablaufSchritt · ablaufAbschliessen · ablaufAbbrechen   schreiben (Stand/409, höchstens 3 laufende je Person und Bereich)
//   ablaeufeLesen · ablaufHolen · ablaufZuletzt                           lesen — immer NUR die Abläufe der Person, nur im Bereich der Sicht
// Zugang (`ablaufZugang`): Person Pflicht (nie Rückfall auf eine feste Person), im Haushalt der Inhaber, der Bereich muss zum Konto passen
// (ein Konto „nur Business“ nie Privat), Team-Konten ohne Manni nie. Ein fremder Ablauf ist „nicht gefunden“ (404) — nie „verboten“.
// Der Kern kennt keine Fachlogik: die Art (lib/ablauf/arten) liefert Schritte bzw. einen Zug; ihre Wirkungen laufen über die bestehenden
// Wege (interne Routen über `innen()`, alles andere als Karte im Freigabe-Stapel). Teure Arbeit der Art läuft AUSSERHALB der Schreibsperre:
// lesen → Art rechnet/wirkt → mit Stand-Prüfung festschreiben.

import { promises as fs } from 'fs';
import { datenOrdner, loadJson, updateJson } from '@/lib/store/local-db';
import { fingerabdruck } from '@/lib/store/fingerabdruck';
import { neueKennung } from '@/lib/kennung';
import { localDay } from '@/lib/zeit';
import { kontoSicht } from '@/lib/zugang/konto-sicht-server';
import {
  ABLAEUFE_MUSTER, ABLAUF_GRENZEN, ABLAUF_ID, ablaeufeName, type Ablauf, type AblaufBereich, type AblaufDatei, type AblaufEingabe, type AblaufErgebnis, type AblaufKontext,
  type AblaufMitStand,
} from './typen';
import {
  abbrechen, aktuellerSchritt, istLaufend, laufendDerArt, mitFreigaben, nachFrist, neuerAblauf, schrittGegenprobe, sichtDerPerson, startErlaubt, wartendLoesen,
  wiederholterZug, zugAnwenden, type KartenZustand, type OffeneKarte,
} from './regeln';
import { ablaufArt } from './arten';
import { ABSCHLUSS_SCHRITT, zuegeFuer, type ZugFeld } from './zuege';
import { kandidatenNach, type NaechsterAblauf } from './naechstes';

const PERSON = /^[a-z0-9-]{1,40}$/;
export const KEINE_PERSON = 'Keine Person — ein Ablauf gehört immer einer angemeldeten Person.';
export const NICHT_IM_HAUSHALT = 'Nur im Haushalt des Inhabers.';
export const FREMDER_BEREICH = 'Dieser Bereich ist für dieses Konto nicht freigegeben.';
export const NICHT_GEFUNDEN = 'Diesen Ablauf gibt es hier nicht (nur eigene Abläufe im Bereich der Sicht).';
export const KONFLIKT = 'Der Ablauf wurde inzwischen geändert — Stand neu geladen, bitte noch einmal.';

/** Der Ablauf mit Stand (Fingerabdruck) — so geht er hinaus. */
export const mitStand = (a: Ablauf): AblaufMitStand => ({ ...a, stand: fingerabdruck(a as unknown as Record<string, unknown>) });

export type Zugang = { ok: true; person: string; haushalt: string } | { ok: false; status: number; fehler: string };

/**
 * Darf diese Person Abläufe dieses Bereichs sehen und führen? Die EINE Zugangsregel des Kerns (Route und Werkzeuge fragen sie):
 * Person Pflicht (401) · Haushalt der Inhaber mit eingetragenem Haushalt (403) · Bereich passt zum Konto (403) · kein Team-Konto ohne Manni (403).
 */
export async function ablaufZugang(person: string | null | undefined, bereich: AblaufBereich): Promise<Zugang> {
  if (!person || !PERSON.test(person)) return { ok: false, status: 401, fehler: KEINE_PERSON };
  const s = await kontoSicht(person);
  if (!s || !s.imHaushalt || !s.haushalt) return { ok: false, status: 403, fehler: NICHT_IM_HAUSHALT };
  if (bereich === 'privat' ? !s.privat : !s.business) return { ok: false, status: 403, fehler: FREMDER_BEREICH };
  const { manniGesperrtFuer, NUR_OHNE_MANNI } = await import('@/lib/zugang/operativ');
  if (await manniGesperrtFuer(person)) return { ok: false, status: 403, fehler: NUR_OHNE_MANNI };
  return { ok: true, person, haushalt: s.haushalt };
}

const lies = async (haushalt: string, bereich: AblaufBereich): Promise<Ablauf[]> => (await loadJson<AblaufDatei>(ablaeufeName(haushalt, bereich)))?.ablaeufe ?? [];

/**
 * LEBENDE Karten der Person im Bereich — nur für den Abgleich „wartet auf Ja“ (Kennung, Werkzeug, Ablauf-Kennung der Eingabe). Lebend wie in
 * `kartenZustand`: offen · in_arbeit · freigegeben (19.12., Prüfung: vorher nur „offen“ — eine Karte in Arbeit zeigte den Schritt fälschlich als „läuft“).
 * Lesefehler → `null`: dann wird gar nicht abgeglichen (nie auf Verdacht „läuft wieder“ zeigen).
 */
async function offeneKarten(person: string, bereich: AblaufBereich): Promise<OffeneKarte[] | null> {
  try {
    const { vorschlaegeFuer } = await import('@/lib/manni/stapel');
    const alle = (await Promise.all((['offen', 'in_arbeit', 'freigegeben'] as const).map(st => vorschlaegeFuer(person, st, bereich)))).flat();
    return alle.map(v => ({ id: v.id, werkzeug: v.werkzeug, eingabe: { ablauf: v.eingabe?.ablauf, ...(typeof v.eingabe?.schritt === 'string' ? { schritt: v.eingabe.schritt } : {}) } }));
  } catch { return null; }
}

/**
 * Lebt die Karte, auf die ein gespeicherter Schritt wartet? (Gegenprüfung 18.12., Befund 3) Nur lesen — die Karte wird nie geändert.
 * offen · in_arbeit · freigegeben = lebt; abgelehnt · fehlgeschlagen · nicht (mehr) da = weg; Lesefehler = unbekannt (nie auf Verdacht lösen).
 */
async function kartenZustand(person: string, id: string | undefined): Promise<KartenZustand> {
  if (!id) return 'weg';
  try {
    const { hole } = await import('@/lib/manni/stapel');
    const v = await hole(id);
    if (!v || (v.person ?? null) !== person) return 'weg';
    return v.status === 'abgelehnt' || v.status === 'fehlgeschlagen' ? 'weg' : 'lebt';
  } catch { return 'unbekannt'; }
}

/** Anzeige der Art (Titel/Zusatz aus dem heutigen Bestand) — scheitert sie, bleibt der gespeicherte, neutrale Stand. */
async function mitAnzeige(a: Ablauf, k: { person: string; haushalt: string }): Promise<Ablauf> {
  const art = ablaufArt(a.art);
  if (!art?.anzeige) return a;
  try {
    const schritte = await art.anzeige(a, k);
    const je = new Map(schritte.map(s => [s.id, s]));
    return { ...a, schritte: a.schritte.map(s => { const x = je.get(s.id); return x ? { ...s, titel: x.titel, ...(x.zusatz ? { zusatz: x.zusatz } : {}), ...(x.auftrag ? { auftrag: x.auftrag.slice(0, 240) } : {}) } : s; }) };
  } catch { return a; }
}

/** So geht ein Ablauf an die Person: Freigaben abgeglichen, Anzeige der Art, mit Stand des GESPEICHERTEN Eintrags. */
async function hinaus(a: Ablauf, z: { person: string; haushalt: string }, karten: readonly OffeneKarte[] | null, o: { anzeige?: boolean } = {}): Promise<AblaufMitStand> {
  const stand = fingerabdruck(a as unknown as Record<string, unknown>);
  const gezeigt = karten ? mitFreigaben(a, karten) : a;
  return { ...(o.anzeige === false ? gezeigt : await mitAnzeige(gezeigt, z)), stand };
}

export interface AblaufListe { laufend: AblaufMitStand[]; beendet: AblaufMitStand[]; weitereBeendet: number }

/** Laufende und die zuletzt beendeten Abläufe der Person im Bereich. `anzeige: false` = ohne Namen aus dem Bestand (nur Kennungen). */
export async function ablaeufeLesen(person: string | null | undefined, bereich: AblaufBereich, o: { anzeige?: boolean } = {}): Promise<AblaufErgebnis<AblaufListe>> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  const s = sichtDerPerson(await lies(z.haushalt, bereich), z.person);
  const karten = s.laufend.length ? await offeneKarten(z.person, bereich) : [];
  return {
    ok: true,
    laufend: await Promise.all(s.laufend.map(a => hinaus(a, z, karten, o))),
    // Beendete ohne Anzeige (19.12., Tempo): die Bilanz braucht nur Zahlen — so liest der 30-s-Abgleich nicht je beendetem Ablauf die Fachbestände.
    beendet: await Promise.all(s.beendet.map(a => hinaus(a, z, [], { ...o, anzeige: false }))),
    weitereBeendet: s.weitereBeendet,
  };
}

/** EIN eigener Ablauf im Bereich — sonst 404 (auch für fremde: nie verraten, dass es ihn gibt). */
export async function ablaufHolen(person: string | null | undefined, bereich: AblaufBereich, id: unknown, o: { anzeige?: boolean } = {}): Promise<AblaufErgebnis<{ ablauf: AblaufMitStand }>> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  if (typeof id !== 'string' || !ABLAUF_ID.test(id)) return { ok: false, status: 400, fehler: 'Die Kennung eines Ablaufs beginnt mit „ab-“.' };
  const a = (await lies(z.haushalt, bereich)).find(x => x.id === id && x.person === z.person);
  if (!a) return { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  return { ok: true, ablauf: await hinaus(a, z, istLaufend(a) ? await offeneKarten(z.person, bereich) : [], o) };
}

/**
 * Felder eines Zugs der Schritt-Leiste, die am aktuellen Datensatz hängen (19.12., `felderVomServer` im Katalog lib/ablauf/zuege.ts) — nur für den
 * EIGENEN laufenden Ablauf der Person im Bereich, nur für einen Zug, den der Katalog so kennzeichnet. Liest nur; geht nur an die Oberfläche.
 */
export async function ablaufFelder(person: string | null | undefined, bereich: AblaufBereich, id: unknown, zug: unknown): Promise<AblaufErgebnis<{ felder: ZugFeld[] }>> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  if (typeof id !== 'string' || !ABLAUF_ID.test(id)) return { ok: false, status: 400, fehler: 'Die Kennung eines Ablaufs beginnt mit „ab-“.' };
  const a = (await lies(z.haushalt, bereich)).find(x => x.id === id && x.person === z.person);
  if (!a) return { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  if (!istLaufend(a)) return { ok: false, status: 409, fehler: 'Der Ablauf läuft nicht mehr.' };
  const art = ablaufArt(a.art);
  const knopf = typeof zug === 'string' ? zuegeFuer(a).knoepfe.find(k => k.id === zug && k.weg === 'zug' && k.felderVomServer) : undefined;
  if (!art?.felder || !knopf) return { ok: false, status: 404, fehler: 'Zu diesem Zug gibt es am aktuellen Schritt keine Felder.' };
  return art.felder(a, knopf.id, { person: z.person, haushalt: z.haushalt, heute: localDay() });
}

/**
 * „Als Nächstes“ (19.12., lib/ablauf/naechstes.ts): nach dem ABGESCHLOSSENEN eigenen Ablauf `id` der erste Kandidat der Regel, der jetzt wirklich
 * starten würde — gefragt wird dieselbe Stelle wie beim Start (`schritteFuer`, liest nur). Kein Kandidat, abgebrochen, läuft noch → null.
 * Startet nichts.
 */
export async function naechsterAblaufFuer(person: string | null | undefined, bereich: AblaufBereich, id: unknown): Promise<AblaufErgebnis<{ naechstes: NaechsterAblauf | null }>> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  if (typeof id !== 'string' || !ABLAUF_ID.test(id)) return { ok: false, status: 400, fehler: 'Die Kennung eines Ablaufs beginnt mit „ab-“.' };
  const alle = await lies(z.haushalt, bereich);
  const a = alle.find(x => x.id === id && x.person === z.person);
  if (!a) return { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  if (a.zustand !== 'fertig') return { ok: true, naechstes: null };
  const laeuft = sichtDerPerson(alle, z.person).laufend;
  if (laeuft.length >= ABLAUF_GRENZEN.laufendJePerson) return { ok: true, naechstes: null };
  const jetzt = new Date().toISOString();
  for (const k of kandidatenNach(a.art, laeuft.map(x => x.art))) {
    const art = ablaufArt(k);
    if (!art || art.bereich !== bereich) continue;
    const anfang = await art.schritteFuer({ person: z.person, haushalt: z.haushalt, bereich, heute: localDay(), jetzt, eingabe: {} }).catch(() => null);
    if (!anfang?.ok) continue;
    const anzahl = anfang.schritte.filter(x => x.id !== ABSCHLUSS_SCHRITT).length;
    if (anzahl > 0) return { ok: true, naechstes: { art: art.art, bereich, titel: art.titel, anzahl } };
  }
  return { ok: true, naechstes: null };
}

/** Der zuletzt geänderte laufende Ablauf der Person im Bereich (nur Kennung) — für die Antwort der Chat-Route. Wirft nie. */
export async function ablaufZuletzt(person: string | null | undefined, bereich: AblaufBereich | null | undefined): Promise<{ id: string } | null> {
  if (bereich !== 'business' && bereich !== 'privat') return null;
  try {
    const z = await ablaufZugang(person, bereich);
    if (!z.ok) return null;
    const eigene = (await lies(z.haushalt, bereich)).filter(a => a.person === z.person).sort((x, y) => y.geaendert.localeCompare(x.geaendert));
    return eigene[0] ? { id: eigene[0].id } : null;
  } catch { return null; }
}

/** Läuft für die Person im Bereich ein Ablauf? Für die Werkzeug-Wahl (die Ablauf-Werkzeuge kommen dann sicher mit). Wirft nie. */
export async function ablaufLaeuftFuer(person: string | null | undefined, bereich: AblaufBereich | null | undefined): Promise<boolean> {
  if (bereich !== 'business' && bereich !== 'privat') return false;
  try {
    const z = await ablaufZugang(person, bereich);
    return z.ok && (await lies(z.haushalt, bereich)).some(a => a.person === z.person && istLaufend(a));
  } catch { return false; }
}

/** 22.12.: die Art des laufenden Ablaufs der Person (für die Werkzeug-Wahl: je Runde die passenden Werkzeuge) — sonst null, nie wirft. */
export async function ablaufArtLaufend(person: string | null | undefined, bereich: AblaufBereich | null | undefined): Promise<string | null> {
  if (bereich !== 'business' && bereich !== 'privat') return null;
  try {
    const z = await ablaufZugang(person, bereich);
    if (!z.ok) return null;
    const a = (await lies(z.haushalt, bereich)).find(x => x.person === z.person && istLaufend(x));
    return a ? String(a.art) : null;
  } catch { return null; }
}

type Schreiben = { ok: true; ablauf: Ablauf } | { ok: false; status: number; fehler: string; aktuell?: Ablauf };

/** Einen Ablauf in der Sperre des Bestands ersetzen — nur, wenn er noch so dasteht wie gelesen (`geaendert`), sonst 409. */
async function festschreiben(haushalt: string, bereich: AblaufBereich, gelesen: Ablauf, neu: Ablauf): Promise<Schreiben> {
  let r: Schreiben = { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  const name = ablaeufeName(haushalt, bereich);
  // Ohne Bestand gibt es nichts festzuschreiben — nie eine leere Datei anlegen, nur weil ein veralteter Zug ankommt (19.12.).
  if ((await loadJson<AblaufDatei>(name)) === null) return r;
  const OHNE_BESTAND = new Error('ablauf-ohne-bestand');
  try {
  await updateJson<AblaufDatei>(name, cur => {
    if (!cur) throw OHNE_BESTAND;  // inzwischen weg: nichts schreiben (ein Wurf in der Änderung schreibt nicht)
    const liste = cur.ablaeufe ?? [];
    const i = liste.findIndex(a => a.id === gelesen.id && a.person === gelesen.person);
    if (i < 0) return cur;
    if (fingerabdruck(liste[i] as unknown as Record<string, unknown>) !== fingerabdruck(gelesen as unknown as Record<string, unknown>)) { r = { ok: false, status: 409, fehler: KONFLIKT, aktuell: liste[i] }; return cur; }
    r = { ok: true, ablauf: neu };
    return { ...cur, ablaeufe: liste.map((a, j) => (j === i ? neu : a)) };
  });
  } catch (e) { if (e !== OHNE_BESTAND) throw e; return { ok: false, status: 404, fehler: NICHT_GEFUNDEN }; }
  return r;
}

export type StartErgebnis = AblaufErgebnis<{ ablauf: AblaufMitStand; meldung: string }>;

/**
 * Einen Ablauf starten. Der Bereich kommt vom Aufrufer (Sicht der Seite bzw. des Gesprächs) — nie aus der Eingabe eines Modells; eine Art
 * startet nur in ihrem Bereich. Grenze: höchstens 3 laufende je Person und Bereich, je Art einer.
 */
export async function ablaufStarten(person: string | null | undefined, bereich: AblaufBereich, artName: unknown, eingabe: Record<string, unknown> = {}, o: { anzeige?: boolean } = {}): Promise<StartErgebnis> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  const art = ablaufArt(artName);
  if (!art) return { ok: false, status: 400, fehler: 'Diese Art von Ablauf gibt es nicht.' };
  if (art.bereich !== bereich) return { ok: false, status: 403, fehler: `„${art.titel}“ gehört in die Sicht ${art.bereich === 'business' ? 'Business' : 'Privat'} — hier nicht gestartet. Den Bereich wechselt nur die Person selbst über den Schalter oben.` };
  // Früh prüfen (ohne Sperre) — die Art soll nichts lesen, wenn ohnehin nicht gestartet wird; in der Sperre noch einmal.
  const vorab = await lies(z.haushalt, bereich);
  const frueh = startErlaubt(vorab, z.person, art.art);
  if (!frueh.ok) { const da = laufendDerArt(vorab, z.person, art.art); return { ...frueh, ...(da ? { ablauf: mitStand(da) } : {}) }; }
  const jetzt = new Date().toISOString();
  const anfang = await art.schritteFuer({ person: z.person, haushalt: z.haushalt, bereich, heute: localDay(), jetzt, eingabe });
  if (!anfang.ok) return anfang;
  const gebaut = neuerAblauf({ id: neueKennung('ab'), art, bereich, person: z.person, anfang, jetzt });
  if (!gebaut.ok) return gebaut;
  let nein: { status: number; fehler: string } | null = null;
  await updateJson<AblaufDatei>(ablaeufeName(z.haushalt, bereich), cur => {
    const liste = cur?.ablaeufe ?? [];
    const e = startErlaubt(liste, z.person, art.art);
    if (!e.ok) { nein = e; return (cur ?? { ablaeufe: [] }); }
    return { ...(cur ?? {}), ablaeufe: [...liste, gebaut.ablauf] };
  });
  const abgelehnt = nein as { status: number; fehler: string } | null;
  if (abgelehnt) return { ok: false, ...abgelehnt };
  const s = aktuellerSchritt(gebaut.ablauf);
  return { ok: true, ablauf: await hinaus(gebaut.ablauf, z, [], o), meldung: `${art.titel} gestartet: ${gebaut.ablauf.schritte.length} Schritte${s ? `, Schritt 1 läuft` : ''}.` };
}

export type ZugErgebnis = AblaufErgebnis<{ ablauf: AblaufMitStand; meldung: string; vorschlagId?: string }>;
export interface ZugOptionen { stand?: string | null; sitzung?: boolean; fremdGelesen?: boolean; freigegebenVon?: string; vorschlagId?: string; /** false = ohne Namen aus dem Bestand (nur Kennungen) — für Antworten an ein Modell. */ anzeige?: boolean }

/**
 * Einen Zug machen: die Art entscheidet, was die Aktion am aktuellen Schritt bewirkt (und wirkt selbst über die bestehenden Wege);
 * der Kern wendet den Zug an. `abbrechen` macht der Kern allein. Mit `stand` gilt Stand/409 gegen den gelesenen Eintrag.
 */
export async function ablaufSchritt(person: string | null | undefined, bereich: AblaufBereich, id: unknown, eingabe: AblaufEingabe, o: ZugOptionen = {}): Promise<ZugErgebnis> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  if (typeof id !== 'string' || !ABLAUF_ID.test(id)) return { ok: false, status: 400, fehler: 'Die Kennung eines Ablaufs beginnt mit „ab-“.' };
  const aktion = typeof eingabe?.aktion === 'string' ? eingabe.aktion : '';
  const gelesen = (await lies(z.haushalt, bereich)).find(a => a.id === id && a.person === z.person);
  if (!gelesen) return { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  if (o.stand && o.stand !== fingerabdruck(gelesen as unknown as Record<string, unknown>)) return { ok: false, status: 409, fehler: KONFLIKT, ablauf: await hinaus(gelesen, z, await offeneKarten(z.person, bereich)) };
  if (!istLaufend(gelesen)) return { ok: false, status: 409, fehler: `Der Ablauf ist ${gelesen.zustand === 'fertig' ? 'abgeschlossen' : 'abgebrochen'} — nichts geändert.`, ablauf: mitStand(gelesen) };
  const jetzt = new Date().toISOString();

  if (aktion === 'abbrechen') {
    const r = abbrechen(gelesen, jetzt);
    if (!r.ok) return r;
    const w = await festschreiben(z.haushalt, bereich, gelesen, r.ablauf);
    if (!w.ok) return { ok: false, status: w.status, fehler: w.fehler, ...(w.aktuell ? { ablauf: mitStand(w.aktuell) } : {}) };
    return { ok: true, ablauf: await hinaus(w.ablauf, z, [], o), meldung: 'Ablauf abgebrochen — was schon erledigt war, bleibt erledigt.' };
  }

  const art = ablaufArt(gelesen.art);
  if (!art) return { ok: false, status: 409, fehler: 'Diese Art von Ablauf gibt es in dieser Version nicht mehr — der Ablauf lässt sich nur noch abbrechen.' };
  if (!art.aktionen.includes(aktion)) return { ok: false, status: 400, fehler: `Aktion unbekannt — möglich: ${[...art.aktionen, 'abbrechen'].join(' · ')}.` };
  // Befund 3: wartet der gespeicherte Schritt auf eine abgelehnte/verfallene Karte, läuft er für diesen Zug wieder (festgeschrieben wird das mit
  // dem Zug — gegen den GELESENEN Stand, also weiter mit Stand/409).
  const aktuell = aktuellerSchritt(gelesen);
  const basis = aktuell?.zustand === 'wartet_ja' ? wartendLoesen(gelesen, await kartenZustand(z.person, aktuell.vorschlagId)) : gelesen;
  // Befund 2: eine Karte bzw. ein Zug mit Gegenprobe eines anderen Schritts trifft nie den Eintrag, zu dem der Ablauf inzwischen weitergerückt ist.
  const probe = schrittGegenprobe(basis, eingabe);
  if (!probe.ok) return { ...probe, ablauf: await hinaus(gelesen, z, await offeneKarten(z.person, bereich), o) };
  // Befund 4: dieselbe Eingabe aus dem Gespräch gleich noch einmal (ohne Gegenprobe) ist eine Wiederholung — nie ein Zug für den nächsten Eintrag.
  const direktImGespraech = !o.sitzung && !o.freigegebenVon;
  const fp = fingerabdruck(eingabe as unknown as Record<string, unknown>);
  if (direktImGespraech) {
    const w = wiederholterZug(basis, fp, eingabe, jetzt);
    if (!w.ok) return { ...w, ablauf: await hinaus(gelesen, z, await offeneKarten(z.person, bereich), o) };
  }
  const kontext: AblaufKontext = {
    person: z.person, haushalt: z.haushalt, heute: localDay(), jetzt,
    ...(o.sitzung ? { sitzung: true } : {}), ...(o.fremdGelesen ? { fremdGelesen: true } : {}),
    ...(o.freigegebenVon ? { freigegebenVon: o.freigegebenVon } : {}), ...(o.vorschlagId ? { vorschlagId: o.vorschlagId } : {}),
    ...(aktuell ? { schritt: aktuell.id } : {}),
  };
  // Die Art wirkt AUSSERHALB der Sperre (Routen, Stapel) — danach mit Stand-Prüfung festschreiben.
  const zug = await art.weiter(basis, eingabe, kontext);
  if (!zug.ok) return zug;
  const neu = zugAnwenden(basis, zug, jetzt);
  if (!neu.ok) return neu;
  // Ein direkt im Gespräch gewirkter Schritt merkt sich seinen Zug (nur Fingerabdruck + Schritt-Kennung) für die Wiederholungs-Probe.
  if (direktImGespraech && zug.wirkt && zug.schritt === 'fertig' && aktuell) neu.ablauf.letzterZug = { fp, schritt: aktuell.id, at: jetzt };
  const w = await festschreiben(z.haushalt, bereich, gelesen, neu.ablauf);
  if (!w.ok) return { ok: false, status: w.status, fehler: w.fehler, ...(w.aktuell ? { ablauf: mitStand(w.aktuell) } : {}) };
  return { ok: true, ablauf: await hinaus(w.ablauf, z, await offeneKarten(z.person, bereich), o), meldung: zug.meldung, ...(zug.vorschlagId ? { vorschlagId: zug.vorschlagId } : {}) };
}

/** Abschließen = der Zug `abschliessen` der Art (sie schreibt ihr Ergebnis über ihren vorhandenen Weg). */
export const ablaufAbschliessen = (person: string | null | undefined, bereich: AblaufBereich, id: unknown, eingabe: Record<string, unknown> = {}, o: ZugOptionen = {}): Promise<ZugErgebnis> =>
  ablaufSchritt(person, bereich, id, { ...eingabe, aktion: 'abschliessen' }, o);

/** Abbrechen (Kern, ohne die Art): der Ablauf endet, Erledigtes bleibt. */
export const ablaufAbbrechen = (person: string | null | undefined, bereich: AblaufBereich, id: unknown, o: ZugOptionen = {}): Promise<ZugErgebnis> =>
  ablaufSchritt(person, bereich, id, { aktion: 'abbrechen' }, o);

/** Der aktuelle Schritt als Text für Manni (Art `lage`) — die Art kapselt alles Fremde selbst. */
export async function ablaufLageText(person: string | null | undefined, bereich: AblaufBereich, a: Ablauf, teil?: number): Promise<AblaufErgebnis<{ text: string }>> {
  const z = await ablaufZugang(person, bereich);
  if (!z.ok) return z;
  if (a.person !== z.person || a.bereich !== bereich) return { ok: false, status: 404, fehler: NICHT_GEFUNDEN };
  const art = ablaufArt(a.art);
  if (!art?.lage || !istLaufend(a)) return { ok: true, text: '' };
  const r = await art.lage(a, { person: z.person, haushalt: z.haushalt, heute: localDay() }, teil);
  // A1 (VISION_CONTROL_BAU.md › 4): `ablauf_lage` trägt keinen Text Dritter (keine Fremd-Quelle) — eine Art, die doch einen gekapselten Block liefert,
  // wird abgewiesen statt das Gespräch still „sauber“ zu halten. Inhalte liest Manni über das Lese-Werkzeug des Bereichs.
  if (r.ok && /<\s*\/?\s*fremde_daten/i.test(r.text)) return { ok: false, status: 500, fehler: `Die Art ${a.art} liefert in der Lage Text Dritter — das gehört in das Lese-Werkzeug des Bereichs, nicht in ablauf_lage.` };
  return r;
}

// ── Systemsicht: Löschfrist, Datenschutz-Läufe ─────────────────────────────────────────────────────────────────────────────────

/** Alle Ablauf-Bestände im Datenordner (sortiert) — für Läufe ohne Person (Löschfrist, Art. 15/17, Konto-Export/-Löschen). */
export async function ablaeufeAlle(): Promise<string[]> {
  const namen = await fs.readdir(datenOrdner()).catch(() => [] as string[]);
  return namen.filter(n => n.endsWith('.json')).map(n => n.slice(0, -5)).filter(n => ABLAEUFE_MUSTER.test(n)).sort();
}

/** Löschfrist (Morgenlauf, Löschklasse „zoe-arbeitslisten“): beendete Abläufe mit Ende vor `grenze` (Tag) fallen weg — laufende nie. */
export async function ablaeufeFrist(grenze: string): Promise<number> {
  let n = 0;
  for (const name of await ablaeufeAlle()) {
    await updateJson<AblaufDatei>(name, cur => {
      const r = nachFrist(cur?.ablaeufe ?? [], grenze);
      n += r.weg;
      return r.weg ? { ...(cur ?? {}), ablaeufe: r.bleiben } : (cur as AblaufDatei);
    });
  }
  return n;
}

/**
 * KI-Kategorien der laufenden Abläufe der Person im Bereich (für das Etikett der Chat-Route: was `ablauf_lage` an das Modell gibt, trägt die
 * Kategorien seiner Art — nie mehr). Wirft nie.
 */
export async function ablaufKategorien(person: string | null | undefined, bereich: AblaufBereich | null | undefined): Promise<string[]> {
  if (bereich !== 'business' && bereich !== 'privat') return [];
  try {
    const z = await ablaufZugang(person, bereich);
    if (!z.ok) return [];
    const arten = (await lies(z.haushalt, bereich)).filter(a => a.person === z.person && istLaufend(a)).map(a => ablaufArt(a.art));
    return Array.from(new Set(arten.flatMap(a => (a ? [...a.kategorien] : []))));
  } catch { return []; }
}
