// ─── Manni — „Stell die Rechnung für Mandat X / Angebot Y“ · „Mahne Rechnung Z“ per Satz (18.12., rein) ───────────────────────────────────────
// Die Aktionen rechnung_entwurf · rechnung_stellen · rechnung_mahnen · rechnung_bezahlt · angebot_stellen (lib/manni/aktionen.ts) verlangten bisher die
// interne Kennung — die Person sagt aber „Mandat <Name>“, „Angebot <Nummer>“, „Rechnung <Nummer>“. Diese Datei löst das VOR der Katalog-Prüfung auf:
//   · Name/Nummer → Kennung, nur aus den Listen, die die Person selbst sieht (der Aufrufer liest sie wie ein Klick: Rechte und Sicht der Route).
//     Mehrdeutig oder nicht gefunden → Rückfrage mit den Treffern, nie geraten.
//   · „Stell die Rechnung für Mandat X“: gibt es den Entwurf schon (z. B. aus dem Morgenlauf) → Karte „Rechnung stellen“ (Klasse geld, mit Stand);
//     gibt es ihn nicht → Karte „Rechnungsentwurf anlegen“ mit `stellen: true` — nach dem Ja liegt die Karte zum Stellen bereit (eigener Klick).
//   · „Mahne Rechnung Z“: die nächste Stufe (nie eine überspringen), nur gestellt + überfällig; sonst der Grund als Satz.
//   · Zusatz für die Karte: Wofür · Betrag aus dem Bestand (Mandat-Honorar, Angebots-Summe, Rechnungsbetrag) — nie ein Betrag aus der Eingabe.
// Geschrieben wird hier nichts. Keine Namen, Firmen, Beträge im Code.

import { suchPasst } from '@/lib/text/such-norm';

type Felder = Record<string, unknown>;
export type GeldFehler = { ok: false; klasse: 'eingabe' | 'nicht_gefunden' | 'konflikt' | 'rechte' | 'voruebergehend'; fehler: string };
export type GeldAufloesung = { ok: true; aktion: string; felder: Felder; /** Zeile für die Karte: Wofür · Betrag aus dem Bestand. */ zusatz?: string; /** Satz ans Modell, wenn die Aktion gewechselt wurde. */ hinweis?: string } | GeldFehler;

/** Aktionen, deren Bezüge hier aufgelöst werden. In Sicht Privat bereitet Manni keine davon vor (lib/manni/aktion-werkzeug.ts). */
export const GELD_SATZ_AKTIONEN: ReadonlySet<string> = new Set(['rechnung_entwurf', 'rechnung_stellen', 'rechnung_mahnen', 'rechnung_bezahlt', 'angebot_stellen',
  // 19.12. (Abdeckung P3 Finanzen, lib/manni/aktionen/finanzen.ts): stornieren · zurückziehen · kopieren · zuordnen — Nummer → Kennung, nur aus den
  // Business-Rechnungen der Person (eine Rechnung einer Privat-Einheit wird so nie gefunden), Status vorab geprüft.
  'rechnung_stornieren', 'rechnung_zurueckziehen', 'rechnung_kopieren', 'rechnung_zuordnen']);
/** Der neutrale Satz in Sicht Privat — ohne Namen, Nummern, Beträge aus dem Business. */
export const GELD_NUR_BUSINESS = 'Nicht vorbereitet: Angebote, Rechnungen und Mahnungen gehören zum Business — im Privat-Bereich liest und bereitet Manni dazu nichts vor. Bitte in den Business-Bereich wechseln.';

export interface RechnungZeile { id: string; nummer?: string; kunde?: string; titel?: string; betrag?: number; status?: string; faellig?: string; art?: string; mandatId?: string; angebotId?: string; leistungVon?: string; mahnungen?: { stufe: number; am?: string }[]; empfaenger?: { firma?: string; name?: string } }
export interface MandatZeile { id: string; titel?: string; kunde?: string; status?: string; honorar?: { betrag?: number; basis?: string; netto?: boolean }; geloeschtAm?: string }
export interface AngebotZeile { id: string; nummer?: string; titel?: string; status?: string; empfaenger?: { firma?: string; name?: string }; geloeschtAm?: string }

/** Die Listen, wie die Person sie sieht — der Aufrufer liest sie über die Route (Rechte, Sicht, Lese-Protokoll). */
export interface GeldLesen {
  rechnungen: () => Promise<{ ok: true; liste: RechnungZeile[] } | { ok: false; fehler: string }>;
  mandate: () => Promise<{ ok: true; liste: MandatZeile[] } | { ok: false; fehler: string }>;
  angebote: () => Promise<{ ok: true; liste: AngebotZeile[] } | { ok: false; fehler: string }>;
}

const text = (v: unknown, n = 160) => (typeof v === 'string' ? v.replace(/\u0000/g, '').trim().slice(0, n) : '');
const norm = (s: string) => s.normalize('NFC').toLowerCase().replace(/\s+/g, '');
const nein = (klasse: GeldFehler['klasse'], fehler: string): GeldFehler => ({ ok: false, klasse, fehler });
const eur = (n: number) => new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' }).format(Math.round((n || 0) * 100) / 100);
const TAG = /^\d{4}-\d{2}-\d{2}$/;
const tageZwischen = (von: string, bis: string) => Math.round((Date.UTC(+bis.slice(0, 4), +bis.slice(5, 7) - 1, +bis.slice(8, 10)) - Date.UTC(+von.slice(0, 4), +von.slice(5, 7) - 1, +von.slice(8, 10))) / 864e5);
const datum = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;

const kundeVon = (r: RechnungZeile) => text(r.empfaenger?.firma) || text(r.empfaenger?.name) || text(r.kunde) || '—';
export const rechnungKurz = (r: RechnungZeile) => `${r.nummer ? `Nr. ${r.nummer}` : 'Entwurf ohne Nummer'} · ${kundeVon(r).slice(0, 60)} · ${eur(r.betrag ?? 0)} brutto [${r.id}]`;

type Fund<T> = { ok: true; e: T } | GeldFehler;
function finde<T extends { id: string }>(liste: readonly T[], hinweis: string, was: string, nummer: (x: T) => string | undefined, felder: (x: T) => (string | undefined)[], zeile: (x: T) => string, lesen: string): Fund<T> {
  if (!hinweis) return nein('eingabe', `Rückfrage nötig: Welche ${was}? Kennung, Nummer oder Name fehlt — ${lesen}`);
  const genau = liste.find(x => x.id === hinweis) ?? liste.find(x => { const n = nummer(x); return !!n && norm(n) === norm(hinweis); });
  if (genau) return { ok: true, e: genau };
  const treffer = liste.filter(x => suchPasst(felder(x), hinweis));
  if (treffer.length === 1) return { ok: true, e: treffer[0] };
  if (!treffer.length) return nein('nicht_gefunden', `Nicht gefunden: ${was} „${hinweis.slice(0, 60)}“ — ${lesen} Nichts vorbereitet.`);
  return nein('eingabe', `Rückfrage nötig: ${was} „${hinweis.slice(0, 40)}“ ist mehrdeutig — ${treffer.slice(0, 6).map(zeile).join(' oder ')}. Frag, welche gemeint ist.`);
}

export const rechnungFinden = (liste: readonly RechnungZeile[], hinweis: unknown): Fund<RechnungZeile> =>
  finde(liste.filter(r => r.art !== 'storno'), text(hinweis), 'Rechnung', r => r.nummer, r => [r.nummer, r.kunde, r.titel, r.empfaenger?.firma, r.empfaenger?.name], rechnungKurz, 'erst mit rechnungen_lage nachsehen.');
export const mandatFinden = (liste: readonly MandatZeile[], hinweis: unknown): Fund<MandatZeile> => {
  const da = liste.filter(m => !m.geloeschtAm);
  const h = text(hinweis);
  // Aktive zuerst: „Mandat <Kunde>“ meint das laufende, nicht ein beendetes gleichen Namens.
  const aktiv = da.filter(m => m.status === 'aktiv');
  const f = finde(aktiv, h, 'Mandat', () => undefined, m => [m.titel, m.kunde], m => `${text(m.titel, 60) || '—'} · ${text(m.kunde, 60)} [${m.id}]`, 'erst mit mandate_lage nachsehen.');
  return f.ok || f.klasse !== 'nicht_gefunden' ? f : finde(da, h, 'Mandat', () => undefined, m => [m.titel, m.kunde], m => `${text(m.titel, 60) || '—'} · ${text(m.kunde, 60)} (${m.status ?? '—'}) [${m.id}]`, 'erst mit mandate_lage nachsehen.');
};
export const angebotFinden = (liste: readonly AngebotZeile[], hinweis: unknown): Fund<AngebotZeile> =>
  finde(liste.filter(a => !a.geloeschtAm), text(hinweis), 'Angebot', a => a.nummer, a => [a.nummer, a.titel, a.empfaenger?.firma, a.empfaenger?.name], a => `${a.nummer ? `Nr. ${a.nummer}` : 'Entwurf'} · ${text(a.titel, 60)} (${a.status ?? '—'}) [${a.id}]`, 'erst mit angebote_lage nachsehen.');

export const mahnstufeBisher = (r: Pick<RechnungZeile, 'mahnungen'>): number => (r.mahnungen ?? []).reduce((m, x) => (x.stufe > m ? x.stufe : m), 0);

/** Welche Mahnstufe ist dran? Nur gestellt + überfällig, immer die nächste (nie eine überspringen) — sonst der Grund. Rein. */
export function mahnstufeFuer(r: RechnungZeile, heute: string, wunsch?: unknown): { ok: true; stufe: 1 | 2 | 3; bisher: number; tage: number } | GeldFehler {
  const wer = rechnungKurz(r);
  if (r.art === 'storno' || r.status === 'storniert') return nein('konflikt', `Nicht vorbereitet: ${wer} ist storniert — keine Mahnung.`);
  if (r.status === 'bezahlt') return nein('konflikt', `Nicht vorbereitet: ${wer} ist schon bezahlt — keine Mahnung.`);
  if (r.status !== 'gestellt') return nein('konflikt', `Nicht vorbereitet: ${wer} ist noch nicht gestellt — gemahnt wird nur eine gestellte, offene Rechnung.`);
  if (!r.faellig || !TAG.test(r.faellig)) return nein('konflikt', `Nicht vorbereitet: ${wer} hat keine Fälligkeit — bitte an der Rechnung prüfen.`);
  if (r.faellig >= heute) return nein('konflikt', `Nicht vorbereitet: ${wer} ist erst am ${datum(r.faellig)} fällig — noch nicht überfällig, keine Mahnung.`);
  const bisher = mahnstufeBisher(r);
  if (bisher >= 3) return nein('konflikt', `Nicht vorbereitet: ${wer} steht schon auf Mahnstufe 3 — eine weitere Stufe gibt es nicht. Bitte mit der Person klären, wie es weitergeht.`);
  const naechste = (bisher + 1) as 1 | 2 | 3;
  const w = wunsch === undefined || wunsch === null || wunsch === '' ? naechste : Number(wunsch);
  if (w !== naechste) return nein('konflikt', `Nicht vorbereitet: ${wer} steht auf ${bisher ? `Mahnstufe ${bisher}` : '„nicht gemahnt“'} — dran ist Mahnstufe ${naechste}, Stufen gehen der Reihe nach.`);
  return { ok: true, stufe: naechste, bisher, tage: tageZwischen(r.faellig, heute) };
}

/** Der offene Entwurf zu einem Mandat (optional: Leistungsmonat) bzw. zu einem Angebot. Rein. */
export function entwuerfeZu(rechnungen: readonly RechnungZeile[], b: { mandatId?: string; monat?: string; angebotId?: string }): RechnungZeile[] {
  return rechnungen.filter(r => r.status === 'geplant' && r.art !== 'storno'
    && ((b.angebotId && r.angebotId === b.angebotId) || (b.mandatId && r.mandatId === b.mandatId && (!b.monat || (r.leistungVon ?? '').startsWith(b.monat)))));
}

const MONAT = /^\d{4}-(0[1-9]|1[0-2])$/;
const honorarText = (m: MandatZeile) => (m.honorar && typeof m.honorar.betrag === 'number' && m.honorar.betrag > 0
  ? `Honorar ${eur(m.honorar.betrag)} ${m.honorar.basis === 'monat' ? 'je Monat' : m.honorar.basis === 'tag' ? 'je Tag' : 'einmalig'} ${m.honorar.netto === false ? 'brutto' : 'netto'} laut Mandat`
  : 'Betrag aus dem Mandat');

/**
 * Bezüge einer Geld-Aktion auflösen (siehe Kopf). `felder` ist die rohe Eingabe des Modells; zurück kommen Felder mit Kennungen, ggf. eine andere
 * Aktion (stellen ↔ Entwurf) und der Zusatz für die Karte. Liest nur über `lesen`.
 */
export async function geldAufloesen(aktion: string, roh: unknown, lesen: GeldLesen, heute: string): Promise<GeldAufloesung> {
  const felder: Felder = roh && typeof roh === 'object' && !Array.isArray(roh) ? { ...(roh as Felder) } : {};
  if (!GELD_SATZ_AKTIONEN.has(aktion)) return { ok: true, aktion, felder };
  const lies = async <T>(f: () => Promise<{ ok: true; liste: T[] } | { ok: false; fehler: string }>): Promise<T[] | GeldFehler> => {
    const r = await f();
    return r.ok ? r.liste : nein('rechte', r.fehler);
  };
  const istFehler = (x: unknown): x is GeldFehler => !!x && typeof x === 'object' && !Array.isArray(x) && (x as GeldFehler).ok === false;

  if (aktion === 'angebot_stellen') {
    const l = await lies(lesen.angebote); if (istFehler(l)) return l;
    const a = angebotFinden(l, felder.id); if (!a.ok) return a;
    if (a.e.status !== 'entwurf') return nein('konflikt', `Nicht vorbereitet: Das Angebot ${a.e.nummer ? `Nr. ${a.e.nummer}` : `„${text(a.e.titel, 60)}“`} ist ${a.e.status ?? 'kein Entwurf'} — gestellt wird nur ein Entwurf.`);
    return { ok: true, aktion, felder: { ...felder, id: a.e.id } };
  }

  const rechnungen = await lies(lesen.rechnungen); if (istFehler(rechnungen)) return rechnungen;

  if (aktion === 'rechnung_mahnen') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    const m = mahnstufeFuer(r.e, heute, felder.stufe); if (!m.ok) return m;
    return { ok: true, aktion, felder: { ...felder, id: r.e.id, stufe: String(m.stufe) }, zusatz: `${m.tage} ${m.tage === 1 ? 'Tag' : 'Tage'} überfällig (fällig ${datum(r.e.faellig!)}) · bisher ${m.bisher ? `Mahnstufe ${m.bisher}` : 'nicht gemahnt'} · vermerkt Stufe ${m.stufe} und liefert den Mahntext — verschickt wird im eigenen Postfach` };
  }

  if (aktion === 'rechnung_bezahlt') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    if (r.e.status !== 'gestellt') return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist ${r.e.status === 'bezahlt' ? 'schon bezahlt' : r.e.status === 'geplant' ? 'noch ein Entwurf' : String(r.e.status ?? 'nicht offen')} — als bezahlt vermerkt wird nur eine gestellte Rechnung.`);
    return { ok: true, aktion, felder: { ...felder, id: r.e.id } };
  }

  // 19.12. (Abdeckung P3): Storno, Zurückziehen, Kopie, Zuordnung — die Regeln selbst prüft die Route (lib/finanzen/rechnung/server.ts); hier nur,
  // was ohne Karte schon klar ist, damit keine Karte entsteht, die sicher scheitert.
  if (aktion === 'rechnung_stornieren') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    if (r.e.status === 'storniert') return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist schon storniert.`);
    if (r.e.status === 'geplant') return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist ein Entwurf — ein Entwurf wird in der Oberfläche gelöscht, nicht storniert.`);
    return { ok: true, aktion, felder: { ...felder, id: r.e.id }, zusatz: 'es entsteht eine Stornorechnung mit eigener Nummer und die Gegenbuchung — die Rechnung bleibt als „storniert“ stehen, gelöscht wird nichts' };
  }
  if (aktion === 'rechnung_zurueckziehen') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    if (r.e.status !== 'gestellt' || !r.e.nummer) return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist ${r.e.status === 'geplant' ? 'ein Entwurf' : String(r.e.status ?? 'nicht gestellt')} — zurückgezogen wird nur eine gestellte, noch nicht versendete, gemahnte oder bezahlte Rechnung. Sonst: stornieren.`);
    if (mahnstufeBisher(r.e) > 0) return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist schon gemahnt — eine gemahnte Rechnung wird storniert, nicht zurückgezogen.`);
    // Die Bestätigung der Route ist die Rechnungsnummer: sie kommt aus dem Bestand (nie vom Modell) und steht an der Karte — das Ja ist der Klick der Person.
    return { ok: true, aktion, felder: { ...felder, id: r.e.id, nummer: r.e.nummer }, zusatz: `Rechnung Nr. ${r.e.nummer} wird GELÖSCHT (Archivkopie bleibt auf dem Server, die Nummer wird wieder frei) — nicht rückholbar über die Oberfläche` };
  }
  if (aktion === 'rechnung_kopieren') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    return { ok: true, aktion, felder: { id: r.e.id }, zusatz: `${r.e.status === 'storniert' ? 'Korrektur' : 'Kopie'} von ${rechnungKurz(r.e)} — nur ein Entwurf, gestellt wird mit eigenem Ja` };
  }
  if (aktion === 'rechnung_zuordnen') {
    const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
    if (r.e.status === 'storniert') return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist storniert — keine Zuordnung mehr.`);
    // Entwurf → Weg „Kunde aus der Kartei“, gestellt → „Zuordnung nachtragen“ (Beleg und PDF bleiben): das entscheidet der Status, nie das Modell.
    return { ok: true, aktion, felder: { ...felder, id: r.e.id, entwurf: r.e.status === 'geplant' } };
  }

  // rechnung_stellen / rechnung_entwurf: Mandat bzw. Angebot auflösen.
  const monat = text(felder.monat, 7);
  if (monat && !MONAT.test(monat)) return nein('eingabe', 'monat: Leistungsmonat als JJJJ-MM.');
  let mandat: MandatZeile | undefined;
  let angebot: AngebotZeile | undefined;
  if (text(felder.mandatId)) {
    const l = await lies(lesen.mandate); if (istFehler(l)) return l;
    const m = mandatFinden(l, felder.mandatId); if (!m.ok) return m;
    mandat = m.e;
  }
  if (text(felder.angebotId)) {
    const l = await lies(lesen.angebote); if (istFehler(l)) return l;
    const a = angebotFinden(l, felder.angebotId); if (!a.ok) return a;
    angebot = a.e;
  }
  const bezug = { ...(mandat ? { mandatId: mandat.id } : {}), ...(angebot ? { angebotId: angebot.id } : {}), ...(monat ? { monat } : {}) };
  const wofuer = mandat
    ? `Mandat „${text(mandat.titel, 60) || text(mandat.kunde, 60)}“${mandat.kunde && mandat.titel ? ` (${text(mandat.kunde, 60)})` : ''} · ${monat ? `Leistungsmonat ${monat}` : 'Leistungsmonat nach Vorgabe des Mandats'} · ${honorarText(mandat)}`
    : angebot ? `Angebot ${angebot.nummer ? `Nr. ${angebot.nummer}` : ''} „${text(angebot.titel, 60)}“${text(angebot.empfaenger?.firma) || text(angebot.empfaenger?.name) ? ` an ${text(angebot.empfaenger?.firma) || text(angebot.empfaenger?.name)}` : ''} · Betrag aus den Positionen des Angebots` : '';

  if (aktion === 'rechnung_stellen') {
    if (text(felder.id)) {
      const r = rechnungFinden(rechnungen, felder.id); if (!r.ok) return r;
      if (r.e.status !== 'geplant') return nein('konflikt', `Nicht vorbereitet: ${rechnungKurz(r.e)} ist ${r.e.status === 'gestellt' ? 'schon gestellt' : String(r.e.status ?? 'kein Entwurf')} — gestellt wird nur ein Entwurf. Ändern nur über Storno.`);
      return { ok: true, aktion, felder: { id: r.e.id } };
    }
    if (!mandat && !angebot) return nein('eingabe', 'Rückfrage nötig: Welche Rechnung soll gestellt werden? id (Kennung oder Nummer), mandatId (Kennung oder Name) oder angebotId (Kennung oder Nummer) fehlt — nachsehen mit rechnungen_lage (Filter entwurf) bzw. mandate_lage.');
    const da = entwuerfeZu(rechnungen, bezug);
    if (da.length === 1) return { ok: true, aktion, felder: { id: da[0].id }, zusatz: `Entwurf zu ${wofuer}` };
    if (da.length > 1) return nein('eingabe', `Rückfrage nötig: Es gibt ${da.length} Entwürfe dazu — ${da.slice(0, 6).map(rechnungKurz).join(' oder ')}. Frag, welcher gestellt werden soll${mandat && !monat ? ' (oder nenne den Leistungsmonat)' : ''}.`);
    // Kein Entwurf: erst anlegen (intern), danach liegt die Karte zum Stellen bereit — zwei Ja, weil erst der Entwurf Betrag und Empfänger zeigt.
    if (angebot && angebot.status !== 'angenommen') return nein('konflikt', `Nicht vorbereitet: Das Angebot ist ${angebot.status ?? 'nicht angenommen'} — eine Rechnung entsteht nur aus einem angenommenen Angebot (erst angebot_annehmen).`);
    return {
      ok: true, aktion: 'rechnung_entwurf', felder: { ...bezug, stellen: true }, zusatz: `${wofuer} · danach liegt die Karte „Rechnung stellen“ mit Betrag und Empfänger bereit (eigenes Ja)`,
      hinweis: 'Es gab noch keinen Entwurf — vorbereitet ist deshalb zuerst der Rechnungsentwurf; nach dem Ja liegt die Karte „Rechnung stellen“ bereit.',
    };
  }

  // rechnung_entwurf
  if (!mandat && !angebot && !text(felder.firmaId)) return nein('eingabe', 'Rückfrage nötig: Wofür ist die Rechnung? mandatId (Kennung oder Name, optional monat JJJJ-MM) oder angebotId (Kennung oder Nummer eines angenommenen Angebots) fehlt — frag die Person, statt einen leeren Entwurf anzulegen.');
  if (angebot && angebot.status !== 'angenommen') return nein('konflikt', `Nicht vorbereitet: Das Angebot ist ${angebot.status ?? 'nicht angenommen'} — eine Rechnung entsteht nur aus einem angenommenen Angebot (erst angebot_annehmen).`);
  const stellen = felder.stellen === true;
  const da = mandat || angebot ? entwuerfeZu(rechnungen, bezug) : [];
  if (da.length && (monat || angebot)) {
    if (stellen && da.length === 1) return { ok: true, aktion: 'rechnung_stellen', felder: { id: da[0].id }, zusatz: `Entwurf zu ${wofuer}`, hinweis: 'Den Entwurf gab es schon — vorbereitet ist deshalb gleich das Stellen.' };
    return nein('konflikt', `Nicht vorbereitet: Den Entwurf gibt es schon — ${da.slice(0, 6).map(rechnungKurz).join(' · ')}. Nichts doppelt angelegt; zum Stellen: rechnung_stellen mit dieser Kennung.`);
  }
  return {
    ok: true, aktion, felder: { ...(text(felder.firmaId) && !mandat && !angebot ? { firmaId: text(felder.firmaId, 80) } : {}), ...bezug, ...(stellen ? { stellen: true } : {}) },
    ...(wofuer ? { zusatz: `${wofuer}${stellen ? ' · danach liegt die Karte „Rechnung stellen“ mit Betrag und Empfänger bereit (eigenes Ja)' : ' · nur ein Entwurf — gestellt wird mit eigenem Ja'}` } : {}),
  };
}
