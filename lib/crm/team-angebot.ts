// ─── Team-Konten: Angebot & Vertrag (14.11., Kevin: „Stellen + senden, Rabatt braucht Freigabe.“) — die EINE reine Stelle ──────────────────
// Ein operatives Konto mit Modul `crm` macht Angebote für Kontakte/Firmen SEINER Sicht (lib/crm/team-sicht.ts `teamUmfang`), stellt sie und sendet
// sie über Brevo (Absender immer MAKE Innovation). Inhalt NUR aus dem Katalog (`crm.leistungen`) zum Listenpreis mit dem Leistungstext des Produkts;
// die Menge darf es ändern, eine wählbare Laufzeit wählen. Jede andere Abweichung (Rabatt, eigener Preis, freie Position, andere Basis/Einheit,
// anderer Text, Zahlungsweise/-ziel) braucht VOR dem Stellen ein „ja“ der Inhaber bzw. eines vollen Mitglieds — und gilt genau für den Inhalt,
// der angefragt wurde (Fingerabdruck); jede spätere Änderung macht die Freigabe ungültig.
// Hier: Sicht (`angebotImTeam`, `angeboteFuerTeam`, `vertraegeFuerTeam`), Katalog (`teamKatalog`), Prüfung (`teamAngebotPruefen`), Fingerabdruck
// (`freigabeFingerabdruck`, `freigabeGilt`). Rein — nur `crypto` (Server). Die Oberfläche importiert diese Datei NICHT (sie bekommt die Sätze vom Server).

import { createHash } from 'crypto';
import type { Angebot, AngebotPosition, Leistung } from './typen';
import type { TeamUmfang } from './team-sicht';
import type { Vertrag } from '@/lib/vertraege/modell';
import { angebotPositionenAusProdukt, laufzeitenZurWahl } from './produkt-karte';
import { positionNachLaufzeit, produktAngebotFehlt, angebotSummen, type AngebotSummen } from './angebote';

// ── Sicht ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Liegt das Angebot in der Sicht des Team-Kontos? Gesellschaft freigegeben UND Empfänger sichtbar UND (falls gesetzt) Firma sichtbar. */
export function angebotImTeam(a: Pick<Angebot, 'gesellschaft' | 'kontaktId' | 'firmaId' | 'geloeschtAm'>, u: Pick<TeamUmfang, 'gesellschaften' | 'kontakte' | 'firmen'>): boolean {
  if (a.geloeschtAm) return false;
  if (!u.gesellschaften.has(String(a.gesellschaft))) return false;
  if (!a.kontaktId || !u.kontakte.has(a.kontaktId)) return false;
  return !a.firmaId || u.firmen.has(a.firmaId);
}

/** Was ein Team-Konto von einem Angebot sieht — Whitelist je Feld (nie Absender-Schnappschuss mit IBAN, nie Deal/Mandat außerhalb der Sicht). */
export interface TeamAngebot {
  id: string; stand?: string; nummer?: string; status: Angebot['status']; titel: string; gesellschaft: string;
  kontaktId?: string; firmaId?: string; dealId?: string;
  positionen: AngebotPosition[]; einleitung: string; schluss: string; gueltigBis: string; zahlungszielTage: number; zahlweise?: Angebot['zahlweise'];
  summen: Pick<AngebotSummen, 'einmalig' | 'monat' | 'aufwand' | 'jahr' | 'gesamt'>;
  gestelltAm?: string; angenommenAm?: string; abgelehntAm?: string; grund?: string; version: number; pdf: boolean;
  versand?: Angebot['versand']; freigabe?: Angebot['freigabe'];
  /** Abweichungen vom Katalog (Sätze ohne Beträge) — leer = darf ohne Freigabe gestellt werden. Nur bei Entwürfen. */
  abweichungen?: string[];
  /** Freigabe gilt für genau diesen Inhalt (nur Entwürfe). */
  freigabeGilt?: boolean;
  geaendert: string;
}

export function angebotFuerTeam(a: Angebot & { stand?: string }, u: Pick<TeamUmfang, 'deals'>, ctx: { leistungen: readonly Leistung[]; kleinunternehmer?: boolean; zielVorgabe?: number }): TeamAngebot {
  const s = angebotSummen(a, { kleinunternehmer: a.absender ? !!a.absender.kleinunternehmer : !!ctx.kleinunternehmer });
  const entwurf = a.status === 'entwurf';
  return {
    id: a.id, ...(a.stand ? { stand: a.stand } : {}), ...(a.nummer ? { nummer: a.nummer } : {}), status: a.status, titel: a.titel, gesellschaft: String(a.gesellschaft),
    ...(a.kontaktId ? { kontaktId: a.kontaktId } : {}), ...(a.firmaId ? { firmaId: a.firmaId } : {}), ...(a.dealId && u.deals.has(a.dealId) ? { dealId: a.dealId } : {}),
    positionen: a.positionen, einleitung: a.einleitung, schluss: a.schluss, gueltigBis: a.gueltigBis, zahlungszielTage: a.zahlungszielTage, ...(a.zahlweise ? { zahlweise: a.zahlweise } : {}),
    summen: { einmalig: s.einmalig, monat: s.monat, aufwand: s.aufwand, jahr: s.jahr, gesamt: s.gesamt },
    ...(a.gestelltAm ? { gestelltAm: a.gestelltAm } : {}), ...(a.angenommenAm ? { angenommenAm: a.angenommenAm } : {}), ...(a.abgelehntAm ? { abgelehntAm: a.abgelehntAm } : {}),
    ...(a.grund ? { grund: a.grund } : {}), version: a.version, pdf: !!a.pdfDateiId,
    ...(a.versand ? { versand: a.versand } : {}), ...(a.freigabe ? { freigabe: a.freigabe } : {}),
    ...(entwurf ? { abweichungen: teamAngebotPruefen(a, ctx.leistungen, { kleinunternehmer: ctx.kleinunternehmer, zielVorgabe: ctx.zielVorgabe }), freigabeGilt: freigabeGilt(a) } : {}),
    geaendert: a.geaendert,
  };
}

/** Die Angebote der Sicht (ohne Papierkorb und Archiv), jüngste zuerst. */
export function angeboteFuerTeam<A extends Angebot & { stand?: string }>(angebote: readonly A[], u: Pick<TeamUmfang, 'gesellschaften' | 'kontakte' | 'firmen'>): A[] {
  return angebote.filter(a => !a.archiviertAm && angebotImTeam(a, u)).sort((x, y) => (x.geaendert < y.geaendert ? 1 : x.geaendert > y.geaendert ? -1 : 0));
}

/** Liegt der Vertrag in der Sicht? Gesellschaft freigegeben UND Empfänger sichtbar. */
export function vertragImTeam(v: Pick<Vertrag, 'gesellschaft' | 'kontaktId'>, u: Pick<TeamUmfang, 'gesellschaften' | 'kontakte'>): boolean {
  return u.gesellschaften.has(String(v.gesellschaft)) && !!v.kontaktId && u.kontakte.has(v.kontaktId);
}
/** Was ein Team-Konto von einem Vertrag sieht (Whitelist). */
export interface TeamVertrag { id: string; stand?: string; nummer?: string; titel: string; status: Vertrag['status']; gesellschaft: string; kontaktId?: string; angebotId?: string; versand?: Vertrag['versand'] }
export function vertraegeFuerTeam<V extends Vertrag & { stand?: string }>(vertraege: readonly V[], u: Pick<TeamUmfang, 'gesellschaften' | 'kontakte'>): TeamVertrag[] {
  return vertraege.filter(v => vertragImTeam(v, u)).map(v => ({
    id: v.id, ...(v.stand ? { stand: v.stand } : {}), ...(v.nummer ? { nummer: v.nummer } : {}), titel: v.titel, status: v.status, gesellschaft: String(v.gesellschaft),
    ...(v.kontaktId ? { kontaktId: v.kontaktId } : {}), ...(v.angebotId ? { angebotId: v.angebotId } : {}), ...(v.versand ? { versand: v.versand } : {}),
  }));
}

// ── Katalog ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Produkt im Team-Katalog — nur Name, Kurzbeschreibung und wählbare Optionen (Beträge zeigt erst das Angebot). */
export interface TeamProdukt { id: string; name: string; beschreibung?: string; optionen: { id: string; name: string }[]; laufzeiten: number[] }

/** Produkte, die ein Team-Konto anbieten darf: aktiv, nicht gelöscht, der Gesellschaft (oder ohne Gesellschaft), MIT Leistungstext. */
export function teamKatalogLeistungen(leistungen: readonly Leistung[], gesellschaft: string): Leistung[] {
  return leistungen.filter(l => l.status === 'aktiv' && !l.geloeschtAm && (l.gesellschaft === gesellschaft || l.gesellschaft === 'offen') && !produktAngebotFehlt(l).length);
}
export function teamKatalog(leistungen: readonly Leistung[], gesellschaft: string): TeamProdukt[] {
  return teamKatalogLeistungen(leistungen, gesellschaft).map(l => ({
    id: l.id, name: l.angebot?.titel?.trim() || l.name, ...(l.beschreibung?.trim() ? { beschreibung: l.beschreibung.trim().slice(0, 300) } : {}),
    optionen: (l.preise ?? []).filter(t => t.rolle === 'option').map(t => ({ id: t.id, name: (t.text?.trim() || t.einheit?.trim() || t.art).slice(0, 80) })),
    laufzeiten: laufzeitenZurWahl(l),
  })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

// ── Prüfung: was weicht vom Katalog ab? ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Höchstens so viele Erfolgs-Optionen werden als Teilmengen durchprobiert (sie stehen als Satz im Text der ersten Position, nicht als Position). */
const ERFOLG_MAX = 4;
const gleich = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** Alle Teilmengen (kleine Listen). */
function teilmengen<T>(l: readonly T[]): T[][] {
  return l.reduce<T[][]>((acc, x) => acc.concat(acc.map(s => [...s, x])), [[]]);
}

/**
 * Die Abweichungen eines Angebots vom Katalog — Sätze OHNE Beträge (sie gehen in die Glocke der Inhaber). Leer = darf ohne Freigabe gestellt werden.
 * Frei ist: die Menge (> 0), eine wählbare Laufzeit (die Artikelnummer folgt ihr), Titel, Einleitung, Schluss, „gültig bis“.
 */
export function teamAngebotPruefen(a: Pick<Angebot, 'positionen' | 'gesellschaft' | 'zahlweise' | 'zahlungszielTage'>, leistungen: readonly Leistung[], opt: { kleinunternehmer?: boolean; zielVorgabe?: number } = {}): string[] {
  const out: string[] = [];
  const erlaubt = new Map(teamKatalogLeistungen(leistungen, String(a.gesellschaft)).map(l => [l.id, l]));
  a.positionen.forEach((p, i) => {
    const n = `Position ${i + 1}`;
    if (!p.leistungId) { out.push(`${n}: freie Position (kein Produkt aus dem Katalog)`); return; }
    const l = erlaubt.get(p.leistungId);
    if (!l) { out.push(`${n}: Produkt nicht im Katalog dieser Gesellschaft`); return; }
    // Die Vergleichs-Positionen: alle Grund-Teile + die Optionen, die im Angebot stehen, + jede Teilmenge der Erfolgs-Optionen (Text der ersten Position).
    const imAngebot = a.positionen.filter(x => x.leistungId === l.id && x.preisTeilId).map(x => x.preisTeilId as string);
    const erfolg = (l.preise ?? []).filter(t => t.rolle === 'option' && t.art === 'erfolg').map(t => t.id).slice(0, ERFOLG_MAX);
    const kandidaten = teilmengen(erfolg).flatMap(e => angebotPositionenAusProdukt(l, [...imAngebot, ...e], { kleinunternehmer: opt.kleinunternehmer }));
    const passend = kandidaten.filter(r => (p.preisTeilId ? r.preisTeilId === p.preisTeilId : !r.preisTeilId));
    if (!passend.length) { out.push(`${n}: Preis-Teil gehört nicht zum Produkt`); return; }
    const laufzeiten = laufzeitenZurWahl(l);
    const r0 = passend[0];
    // Laufzeit: die des Produkts oder eine wählbare; die Artikelnummer folgt ihr (`positionNachLaufzeit`).
    if (p.basis === r0.basis && p.basis !== 'einmalig' && p.laufzeitMonate !== r0.laufzeitMonate && !(p.laufzeitMonate && laufzeiten.includes(p.laufzeitMonate))) out.push(`${n}: Laufzeit nicht wählbar`);
    const ref = (r: AngebotPosition) => positionNachLaufzeit(p.basis === r.basis && p.basis !== 'einmalig' && p.laufzeitMonate ? { ...r, laufzeitMonate: p.laufzeitMonate } : r, leistungen);
    if (p.rabattProzent) out.push(`${n}: Rabatt`);
    const r = ref(r0);
    if (p.einzelpreisCent !== r.einzelpreisCent) out.push(`${n}: eigener Preis`);
    if (p.basis !== r.basis || p.einheit !== r.einheit || (p.satz ?? null) !== (r.satz ?? null)) out.push(`${n}: andere Basis oder Einheit`);
    if (p.ustSatz !== r.ustSatz) out.push(`${n}: anderer Umsatzsteuersatz`);
    if (!(p.menge > 0)) out.push(`${n}: Menge fehlt`);
    if (p.titel !== r.titel || !passend.some(x => ref(x).text === p.text)) out.push(`${n}: Titel oder Leistungstext geändert`);
    if ((p.artikelnummer ?? '') !== (r.artikelnummer ?? '')) out.push(`${n}: andere Artikelnummer`);
    if (!gleich(p.vereinbart, r.vereinbart)) out.push(`${n}: anderer Zahlplan oder Deckel`);
  });
  if (a.zahlweise) out.push('Eigene Zahlungsweise (Raten, Anzahlung oder frei)');
  if (typeof opt.zielVorgabe === 'number' && a.zahlungszielTage !== opt.zielVorgabe) out.push('Anderes Zahlungsziel');
  return out;
}

// ── Freigabe ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** SHA-256 über alles, was die Freigabe deckt: Positionen (ohne Kennung), Zahlungsweise, Zahlungsziel, Gesellschaft, Empfänger. */
export function freigabeFingerabdruck(a: Pick<Angebot, 'positionen' | 'zahlweise' | 'zahlungszielTage' | 'gesellschaft' | 'kontaktId' | 'firmaId'>): string {
  const pos = a.positionen.map(p => {
    const { id: _id, ...rest } = p;
    return Object.fromEntries(Object.entries(rest).sort(([x], [y]) => (x < y ? -1 : 1)));
  });
  const kanon = JSON.stringify({ g: a.gesellschaft, k: a.kontaktId ?? null, f: a.firmaId ?? null, z: a.zahlungszielTage, w: a.zahlweise ?? null, p: pos });
  return createHash('sha256').update(kanon).digest('hex');
}

/** Gilt die Freigabe für genau diesen Inhalt? (ja + derselbe Fingerabdruck) */
export function freigabeGilt(a: Pick<Angebot, 'freigabe' | 'positionen' | 'zahlweise' | 'zahlungszielTage' | 'gesellschaft' | 'kontaktId' | 'firmaId'>): boolean {
  return a.freigabe?.ergebnis === 'ja' && a.freigabe.fingerabdruck === freigabeFingerabdruck(a);
}
/** Wartet die Freigabe noch auf eine Entscheidung (für genau diesen Inhalt)? */
export function freigabeOffen(a: Pick<Angebot, 'freigabe' | 'positionen' | 'zahlweise' | 'zahlungszielTage' | 'gesellschaft' | 'kontaktId' | 'firmaId'>): boolean {
  return !!a.freigabe && !a.freigabe.ergebnis && a.freigabe.fingerabdruck === freigabeFingerabdruck(a);
}

/** Text der 409-Antwort beim Stellen ohne gültige Freigabe — derselbe in Oberfläche und Server. */
export const FREIGABE_NOETIG = 'Dieses Angebot weicht vom Katalog ab — erst „Freigabe anfragen“; gestellt wird es, sobald die Inhaberin bzw. der Inhaber zugestimmt hat. Nichts gestellt.';
export const FREIGABE_ABGELEHNT = 'Die Freigabe wurde abgelehnt — bitte zurück auf Listenpreis und Katalog-Texte oder neu anfragen. Nichts gestellt.';
