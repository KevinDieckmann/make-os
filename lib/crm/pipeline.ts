import { tagVon } from '@/lib/zeit';
// ─── CRM — Pipeline (rein, getestet) ────────────────────────────────────────
// Übernommen aus KEMARIS Operations (lib/services/pipeline.ts + dealScore.ts):
// fünf Stufen, jede endet mit einem Ereignis auf Kundenseite; bewusst
// vorsichtige Wahrscheinlichkeiten, die durch gemessene Quoten ersetzt werden,
// sobald je Stufe genug Abschlüsse da sind; volle Stufen-Historie; Ampel
// „hängt“. Neu gegenüber Operations: „geparkt“ (nur mit Wiedervorlage), der
// Wert wird je Basis normalisiert (monatlich × Laufzeit statt roher Betrag),
// und Commit/Best-Case wird tatsächlich gerechnet.

import type { Kontakt, Aktivitaet } from '@/lib/make-one/crm';
import type { Chance, ChancenStufe, CrmBestand, Kampagne, KampagnenErgebnis, PowerHourSitzung, Wertelisten } from './typen';
import type { Welt } from './traktion';
import { TEAM, BEIDE, zustaendig } from './team';
import { verschobenGelbAb, VERSCHOBEN_GELB_VORGABE, type CrmStellschrauben } from './stellschrauben';

export const STUFEN: { id: ChancenStufe; label: string; p: number; weiterWenn: string; offen: boolean }[] = [
  // Einstieg der Deal-Ebene: ein qualifizierter Lead (SQL, lib/crm/leads.ts) — die Qualifizierung selbst passiert eine Ebene darüber.
  { id: 'qualifiziert', label: 'SQL', p: 30, weiterWenn: 'Bedarfsgespräch mit dem Entscheider steht im Kalender.', offen: true },
  { id: 'bedarf', label: 'Bedarf', p: 45, weiterWenn: 'Moralischer Vorvertrag: höchstens drei bis fünf Prioritäten, Diagnose-Termin steht.', offen: true },
  { id: 'diagnose', label: 'Diagnose', p: 60, weiterWenn: 'Diagnose mit dem Entscheider gehalten; Wirkung, Budgetrahmen und Zeitpunkt bestätigt.', offen: true },
  { id: 'angebot', label: 'Angebot', p: 75, weiterWenn: 'Optionen live besprochen, Preis ohne Rabatt bestätigt, Entscheidungsdatum genannt.', offen: true },
  { id: 'abschluss', label: 'Abschluss', p: 90, weiterWenn: 'Ja des wirtschaftlichen Entscheiders, Vertrag raus, Zahlungsweg geklärt.', offen: true },
  { id: 'gewonnen', label: 'Gewonnen', p: 100, weiterWenn: '', offen: false },
  { id: 'verloren', label: 'Verloren', p: 0, weiterWenn: '', offen: false },
  { id: 'geparkt', label: 'Geparkt', p: 0, weiterWenn: '', offen: false },
];
export const OFFENE_STUFEN = STUFEN.filter(s => s.offen).map(s => s.id);
// 21.10. (Prozesse C1, M9): „Keine Entscheidung“ fest dazu — der größte Verlustgrund im B2B (der Kunde entscheidet sich gar nicht) war bisher nur als
// „Keine Rückmeldung“ oder „Kein Entscheider“ erfassbar. Angehängt (nie umsortiert); ein gleichnamiger eigener Wert gilt weiter (ohne Doppel).
// 22.10. (Kundengewinnung, Kevins Entscheidung E-V4): derselbe feste Grund trägt die Vorlage V13 („Verloren / keine Entscheidung“).
export const VERLUSTGRUENDE = ['Preis', 'Kein Bedarf', 'Zeitpunkt', 'Wettbewerb', 'Kein Entscheider', 'Intern gelöst', 'Keine Rückmeldung', 'Keine Entscheidung'];

/**
 * Verlustgründe zur Auswahl (27.09., Stammdaten › Wertelisten): die festen aus
 * dem Code plus die eigenen aus `crm.wertelisten.verlustgruende` — ohne
 * Doppelung (Groß-/Kleinschreibung egal). Pipeline und Deal-Akte nehmen das
 * hier statt `VERLUSTGRUENDE`, damit Gepflegtes sofort greift.
 */
export function verlustgruende(wertelisten?: Pick<Wertelisten, 'verlustgruende'> | null): string[] {
  const gesehen = new Set(VERLUSTGRUENDE.map(g => g.toLowerCase()));
  const eigene: string[] = [];
  for (const roh of wertelisten?.verlustgruende ?? []) {
    const g = String(roh ?? '').replace(/\s+/g, ' ').trim();
    if (!g || gesehen.has(g.toLowerCase())) continue;
    gesehen.add(g.toLowerCase());
    eigene.push(g);
  }
  return [...VERLUSTGRUENDE, ...eigene];
}

/**
 * Verlustgründe, die nur „jetzt nicht“ heißen (02.11., Prüfung C „Lead → zahlender Kunde“): bei ihnen kommt der Lead nach
 * `VERLUST_WIEDERVORLAGE_TAGE` von selbst wieder in die Qualifizierung — sonst war ein „Zeitpunkt passt nicht“ für immer weg.
 * Es sind die festen Gründe aus `VERLUSTGRUENDE` (ein Grund mit Ergänzung „Zeitpunkt — erst 2027“ zählt mit).
 */
export const ZEIT_VERLUSTGRUENDE: readonly string[] = ['Zeitpunkt', 'Keine Rückmeldung', 'Keine Entscheidung'];
export const VERLUST_WIEDERVORLAGE_TAGE = 90;
/** Zeitbezogener Grund → Wiedervorlage (Tag) `heute` + 90 Tage; sonst undefined. Rein. */
export function verlustWiedervorlage(grund: string | undefined | null, heute: string): string | undefined {
  const g = String(grund ?? '').trim().toLowerCase();
  if (!g || !ZEIT_VERLUSTGRUENDE.some(z => g === z.toLowerCase() || g.startsWith(`${z.toLowerCase()} `))) return undefined;
  const d = new Date(`${heute}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + VERLUST_WIEDERVORLAGE_TAGE);
  return d.toISOString().slice(0, 10);
}

export function wahrscheinlichkeit(stufe: ChancenStufe, eigene?: CrmBestand['wahrscheinlichkeiten']): number {
  const v = eigene?.[stufe];
  return typeof v === 'number' ? Math.max(0, Math.min(100, v)) : STUFEN.find(s => s.id === stufe)?.p ?? 0;
}

/** Gesamtwert einer Chance: Monatshonorar × Laufzeit (Standard 12), Jahreswert × Jahre, Einmalbetrag. */
/** Höchstzahl Personen an einem Deal (lib/crm/deal-anlegen.ts lehnt mehr mit 413 ab — nie still gekürzt). */
export const DEAL_PERSONEN_MAX = 20;
/**
 * Welche Personen an einen Deal aus dem Lead gehen, wenn niemand ausgewählt hat (2.4, 09.10.): alle — hat die Firma mehr als
 * `DEAL_PERSONEN_MAX`, nur der Hauptkontakt (sonst die erste Person). Vorher kam dann 413 „bitte die wichtigsten auswählen“ ohne Auswahl.
 */
export function dealPersonenVorgabe(personen: readonly string[], haupt?: string): string[] {
  if (personen.length <= DEAL_PERSONEN_MAX) return [...personen];
  return [haupt && personen.includes(haupt) ? haupt : personen[0]];
}

/**
 * Offene Deals ohne Wert (2.13, 09.10.): sie zählen in der Prognose 0 € — ohne diese Zahl sah „0 €“ in einer Spalte wie „nichts drin“ aus.
 * Die Prognose rechnet weiter ohne sie; die Anzeige nennt sie daneben.
 */
export const dealsOhneWert = (chancen: readonly Pick<Chance, 'wert' | 'stufe'>[]): number => chancen.filter(c => OFFENE_STUFEN.includes(c.stufe) && !(gesamtwert(c) > 0)).length;

export function gesamtwert(c: Pick<Chance, 'wert'>): number {
  const { betrag, basis, laufzeitMonate } = c.wert;
  // Einmal-Anteil eines gemischten Deals (24.10., `einmalBetrag`) — nur neben einem laufenden Wert; ohne ihn rechnet alles wie bisher.
  const einmal = basis !== 'einmalig' && typeof c.wert.einmalBetrag === 'number' && c.wert.einmalBetrag > 0 ? c.wert.einmalBetrag : 0;
  if (!(betrag > 0)) return einmal;
  if (basis === 'monat') return betrag * (laufzeitMonate && laufzeitMonate > 0 ? laufzeitMonate : 12) + einmal;
  if (basis === 'jahr') return betrag * (laufzeitMonate && laufzeitMonate > 0 ? laufzeitMonate / 12 : 1) + einmal;
  return betrag;
}
const euroKurz = (n: number) => `${n.toLocaleString('de-DE', { maximumFractionDigits: 2 })} €`;
/**
 * Der Teil des Monatswerts, der aus geplanten Tages-/Stundensätzen kommt (25.10., `wert.geplantBetrag`) — 0 ohne Angabe bzw. bei anderer Basis, nie mehr als der
 * Monatswert. Pipeline und Prognose rechnen weiter mit dem ganzen Wert (`gesamtwert`); Kennzahlen „monatlich wiederkehrend“ nehmen `festerMonatswert`.
 */
export function geplanterMonatswert(c: Pick<Chance, 'wert'>): number {
  const { betrag, basis, geplantBetrag } = c.wert;
  return basis === 'monat' && betrag > 0 && typeof geplantBetrag === 'number' && geplantBetrag > 0 ? Math.min(geplantBetrag, betrag) : 0;
}
/** Das feste Honorar eines Deals je Monat bzw. Jahr (ohne geplante Sätze, ohne Einmal-Anteil) — für Kennzahlen „monatlich wiederkehrend“ (25.10.). */
export const festerMonatswert = (c: Pick<Chance, 'wert'>): number => (c.wert.betrag > 0 && c.wert.basis !== 'einmalig' ? Math.round((c.wert.betrag - geplanterMonatswert(c)) * 100) / 100 : 0);
/** „Tagessätze“, „Stundensätze“ bzw. „Sätze nach Aufwand“ — wie `aufwandLabel` im Angebot. */
const saetzeText = (s: Chance['wert']['geplantSatz']) => (s === 'tag' ? 'Tagessätze' : s === 'stunde' ? 'Stundensätze' : 'Sätze nach Aufwand');
/**
 * Der Wert eines Deals in Worten — EINE Stelle für Deal-Akte, Pipeline, Akten und Zusammenfassung (24.10.): „900 € je Monat · 6 Monate + 1.500 € einmalig“; ohne Wert
 * „ohne Wert“. `kurz`: „900 €/M + 1.500 €“ für Karten. Mit geplanten Sätzen (25.10.) getrennt: „1.100 €/Monat + ca. 3.000 €/Monat Tagessätze (geplant) · 4 Monate
 * + 2.000 € einmalig“ bzw. kurz „1.100 €/M + ca. 3.000 €/M geplant + 2.000 €“ — nie wieder „4.100 € je Monat“ für ein Honorar von 1.100 €.
 */
export function dealWertText(c: Pick<Chance, 'wert'>, opt: { kurz?: boolean } = {}): string {
  const { betrag, basis, laufzeitMonate, einmalBetrag } = c.wert;
  const einmal = basis !== 'einmalig' && typeof einmalBetrag === 'number' && einmalBetrag > 0 ? einmalBetrag : 0;
  if (!(betrag > 0) && !einmal) return 'ohne Wert';
  const geplant = geplanterMonatswert(c);
  const fest = betrag - geplant;
  const dauer = basis !== 'einmalig' && laufzeitMonate ? ` · ${laufzeitMonate} ${laufzeitMonate === 1 ? 'Monat' : 'Monate'}` : '';
  if (geplant) {
    if (opt.kurz) return [fest > 0 ? `${euroKurz(fest)}/M` : '', `ca. ${euroKurz(geplant)}/M geplant`, einmal ? euroKurz(einmal) : ''].filter(Boolean).join(' + ');
    const lauf = [fest > 0 ? `${euroKurz(fest)}/Monat` : '', `ca. ${euroKurz(geplant)}/Monat ${saetzeText(c.wert.geplantSatz)} (geplant)`].filter(Boolean).join(' + ');
    return [`${lauf}${dauer}`, einmal ? `${euroKurz(einmal)} einmalig` : ''].filter(Boolean).join(' + ');
  }
  if (opt.kurz) return [betrag > 0 ? `${euroKurz(betrag)}${basis === 'monat' ? '/M' : basis === 'jahr' ? '/J' : ''}` : '', einmal ? `${euroKurz(einmal)}${betrag > 0 ? '' : ' einmalig'}` : ''].filter(Boolean).join(' + ');
  const lauf = betrag > 0 ? `${euroKurz(betrag)} ${basis === 'monat' ? 'je Monat' : basis === 'jahr' ? 'je Jahr' : 'einmalig'}${dauer}` : '';
  return [lauf, einmal ? `${euroKurz(einmal)} einmalig` : ''].filter(Boolean).join(' + ');
}

const tageZwischen = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 864e5);

/** Wie lange ohne Bewegung (letzte Aktivität, sonst Stufenwechsel, sonst Anlage). */
export function alterTage(c: Chance, heute: string): number {
  const letzte = c.letzteAktivitaet ?? c.historie[c.historie.length - 1]?.am ?? c.angelegt;
  return Math.max(0, tageZwischen(letzte, heute));
}

export type Ampel = 'gruen' | 'gelb' | 'rot';
/**
 * KEMARIS Operations dealScore.ts: überfällig oder > 30 Tage still → rot; ohne Wert oder > 14 Tage → gelb. Neu: ohne nächsten Schritt → gelb.
 * `w` = die Wertelisten (Stellschraube „Deal-Ampel gelb ab Verschiebungen“, 22.10., lib/crm/stellschrauben.ts) — ohne Angabe die Vorgabe (wie vorher).
 */
export function gesundheit(c: Chance, heute: string, w?: { stellschrauben?: CrmStellschrauben } | null): { ampel: Ampel; gruende: string[] } {
  if (!OFFENE_STUFEN.includes(c.stufe)) return { ampel: 'gruen', gruende: [] };
  const alter = alterTage(c, heute);
  const g: string[] = [];
  let ampel: Ampel = 'gruen';
  if (c.naechsterSchritt && c.naechsterSchritt.datum < heute) { ampel = 'rot'; g.push(`nächster Schritt überfällig seit ${tageZwischen(c.naechsterSchritt.datum, heute)} Tagen`); }
  if (alter > 30) { ampel = 'rot'; g.push(`${alter} Tage ohne Bewegung`); }
  if (ampel !== 'rot') {
    if (!(c.wert.betrag > 0)) { ampel = 'gelb'; g.push('kein Wert eingetragen'); }
    if (alter > 14) { ampel = 'gelb'; g.push(`${alter} Tage ohne Bewegung`); }
    if (!c.naechsterSchritt) { ampel = 'gelb'; g.push('kein nächster Schritt mit Datum'); }
  }
  // Ehrlichere Pipeline (28.09., K4, #84): wer „Entscheidung bis“ zweimal nach hinten schiebt, hat keine Zusage mehr — mindestens gelb.
  if ((c.erwartetVerschoben ?? 0) >= verschobenGelbAb(w)) {
    if (ampel === 'gruen') ampel = 'gelb';
    g.push(`Entscheidung ${c.erwartetVerschoben}× verschoben${c.erwartetUrsprung ? ` (ursprünglich ${c.erwartetUrsprung})` : ''}`);
  }
  return { ampel, gruende: g };
}

/** Ab so vielen Verschiebungen von „Entscheidung bis“ wird die Ampel gelb — die VORGABE; wirksam ist `verschobenGelbAb(wertelisten)` (Stellschraube, 22.10.). */
export const VERSCHOBEN_GELB = VERSCHOBEN_GELB_VORGABE;
/**
 * „Entscheidung bis“ nach hinten verschoben (28.09., K4, #84)? Dann merkt sich der Deal das erste Datum (einmal) und zählt mit.
 * Früher legen oder zum ersten Mal setzen zählt nicht. Nur der Server ruft das (lib/crm/speicher.ts dealRegeln).
 */
export function erwartetVerschiebung(alt: Pick<Chance, 'erwartetAm' | 'erwartetUrsprung' | 'erwartetVerschoben'>, felder: Record<string, unknown>): Pick<Chance, 'erwartetUrsprung' | 'erwartetVerschoben'> {
  const bisher = { ...(alt.erwartetUrsprung ? { erwartetUrsprung: alt.erwartetUrsprung } : {}), ...(alt.erwartetVerschoben ? { erwartetVerschoben: alt.erwartetVerschoben } : {}) };
  const neu = typeof felder.erwartetAm === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(felder.erwartetAm) ? felder.erwartetAm : undefined;
  if (!neu || !alt.erwartetAm || neu <= alt.erwartetAm) return bisher;
  return { erwartetUrsprung: alt.erwartetUrsprung ?? alt.erwartetAm, erwartetVerschoben: (alt.erwartetVerschoben ?? 0) + 1 };
}

/** Stufenwechsel mit Historie. Verloren braucht einen Grund, geparkt eine Wiedervorlage. */
export function wechsleStufe(c: Chance, ziel: ChancenStufe, von: string, jetzt: string, extra: { grund?: string; wiedervorlage?: string } = {}): { ok: true; chance: Chance } | { ok: false; fehler: string } {
  if (ziel === 'verloren' && !extra.grund?.trim()) return { ok: false, fehler: 'Verloren braucht einen Grund — nur so lernt die Pipeline.' };
  if (ziel === 'geparkt' && !extra.wiedervorlage) return { ok: false, fehler: 'Geparkt nur mit Wiedervorlage — sonst ist es verloren.' };
  if (ziel === c.stufe) return { ok: true, chance: c };
  return {
    ok: true,
    chance: {
      ...c, stufe: ziel, historie: [...c.historie, { stufe: ziel, am: jetzt, von }],
      ...(extra.grund ? { grund: extra.grund.trim() } : {}), ...(extra.wiedervorlage ? { wiedervorlage: extra.wiedervorlage } : {}),
      // Der Tag in Berliner Zeit, nicht der UTC-Tag des Zeitstempels (28.09., K4) — kurz nach Mitternacht war es sonst „gestern“.
      geaendert: jetzt, letzteAktivitaet: tagVon(jetzt),
    },
  };
}

/**
 * Ein GEWONNENER Deal wird nicht still „verloren“ (Fund 12.10., Ende-zu-Ende-Test): solange ein laufendes Mandat (nicht beendet, nicht im Papierkorb)
 * oder ein angenommenes, nicht archiviertes Angebot an ihm hängt, lehnt der Server den Wechsel ab (409) und sagt, was zuerst zu tun ist.
 * Der Grund bleibt Pflicht (`wechsleStufe`); die Historie behält Gewonnen UND Verloren. Wirkt nur auf neue Wechsel — Bestandsdaten (auch schon
 * „verlorene“ ehemals gewonnene Deals) bleiben, wie sie sind. Rein; `null` = keine Sperre.
 */
export function gewonnenVerlorenSperre(deal: Pick<Chance, 'id' | 'titel'>, bestand: Pick<CrmBestand, 'mandate' | 'angebote'>): string | null {
  const mandate = (bestand.mandate ?? []).filter(m => m.chanceId === deal.id && m.status !== 'beendet' && !m.geloeschtAm);
  const angebote = (bestand.angebote ?? []).filter(a => a.dealId === deal.id && a.status === 'angenommen' && !a.archiviertAm && !a.geloeschtAm);
  if (!mandate.length && !angebote.length) return null;
  const zuerst = [
    ...mandate.map(m => `das Mandat „${m.titel || m.kunde}“ beenden`),
    ...angebote.map(a => `das angenommene Angebot${a.nummer ? ` ${a.nummer}` : ''} archivieren`),
  ].join(' und ');
  return `„${deal.titel}“ ist gewonnen und wird noch gebraucht — erst ${zuerst}; danach lässt sich der Deal mit Grund auf „Verloren“ setzen. Nichts geändert.`;
}

export interface Prognose {
  offen: number; gewichtet: number;
  /** Gewichtet ohne die Deals, die hängen (Ampel rot) — die ehrlichere Zahl für Finanzen (28.09., K4, #85). */
  gewichtetOhneHaengende: number;
  /** Commit: Stufe Abschluss. Best Case: ab Angebot. */
  commit: number; bestCase: number;
  jeStufe: { stufe: ChancenStufe; label: string; anzahl: number; wert: number; gewichtet: number; haengt: number; gewichtetOhneHaengende: number }[];
  ohneSchritt: number;
}
export function prognose(chancen: Chance[], heute: string, eigene?: CrmBestand['wahrscheinlichkeiten']): Prognose {
  const offen = chancen.filter(c => OFFENE_STUFEN.includes(c.stufe));
  const jeStufe = STUFEN.filter(s => s.offen).map(s => {
    const l = offen.filter(c => c.stufe === s.id);
    const wert = l.reduce((a, c) => a + gesamtwert(c), 0);
    const haengend = l.filter(c => gesundheit(c, heute).ampel === 'rot');
    const p = wahrscheinlichkeit(s.id, eigene);
    const wertOhne = wert - haengend.reduce((a, c) => a + gesamtwert(c), 0);
    return { stufe: s.id, label: s.label, anzahl: l.length, wert, gewichtet: Math.round(wert * p / 100), haengt: haengend.length, gewichtetOhneHaengende: Math.round(wertOhne * p / 100) };
  });
  return {
    offen: jeStufe.reduce((a, s) => a + s.wert, 0),
    gewichtet: jeStufe.reduce((a, s) => a + s.gewichtet, 0),
    gewichtetOhneHaengende: jeStufe.reduce((a, s) => a + s.gewichtetOhneHaengende, 0),
    commit: offen.filter(c => c.stufe === 'abschluss').reduce((a, c) => a + gesamtwert(c), 0),
    bestCase: offen.filter(c => c.stufe === 'angebot' || c.stufe === 'abschluss').reduce((a, c) => a + gesamtwert(c), 0),
    jeStufe,
    ohneSchritt: offen.filter(c => !c.naechsterSchritt).length,
  };
}

/**
 * Win Rate nach DevSpec (BUSINESS_KSI_PLAN.md): gewonnen ÷ (gewonnen + verloren), Entscheidungen der letzten 180 Tage, Quote ab 10
 * Entscheidungen — grün ≥ 25 %, rot < 15 %. EINE Definition für Bestand, Business-Index, Traktions-Index und Heads (vorher drei:
 * ab Angebot/gesamt/ab 10 · 180 Tage/alle Stufen/ab 5 · Schwellen 40/20 — Prüfbericht 27.09., Punkt 12).
 */
export const WIN_RATE = { tage: 180, mindestens: 10, gruen: 25, rot: 15 } as const;
/** Texte zur Win Rate — EINE Quelle (2.14, 09.10.): vorher stand „ab 5“ bzw. „Ziel ≥ 40 %“, gerechnet wurde ab 10 und grün ab 25 %. */
export const WIN_RATE_TEXT = {
  label: `Win Rate · ${WIN_RATE.tage} Tage`,
  ohneQuote: `gewonnen · verloren (Quote ab ${WIN_RATE.mindestens})`,
  ziel: `≥ ${WIN_RATE.gruen} %`,
  formel: `gewonnen ÷ (gewonnen + verloren), Entscheidungen der letzten ${WIN_RATE.tage} Tage, erst ab ${WIN_RATE.mindestens}`,
  luecke: `Noch keine ${WIN_RATE.mindestens} Entscheidungen`,
  erstAb: (g: number, v: number) => `erst ab ${WIN_RATE.mindestens} Entscheidungen (${g} gewonnen · ${v} verloren)`,
} as const;
/** Farbe der Win Rate nach denselben Schwellen wie die Kennzahl: grün ab `gruen`, rot unter `rot`, dazwischen gelb. */
export const winRateStufe = (q: number): 'gruen' | 'gelb' | 'rot' => (q >= WIN_RATE.gruen ? 'gruen' : q < WIN_RATE.rot ? 'rot' : 'gelb');
export function winRate(chancen: Chance[], heute: string): { gewonnen: number; verloren: number; quote: number | null; fenster: number } {
  const ab = tagPlus(heute, -WIN_RATE.tage);
  const entschiedenAm = (c: Chance) => tagVon(c.historie.filter(h => h.stufe === 'gewonnen' || h.stufe === 'verloren').pop()?.am ?? c.geaendert);
  const inFenster = chancen.filter(c => (c.stufe === 'gewonnen' || c.stufe === 'verloren') && entschiedenAm(c) >= ab);
  const g = inFenster.filter(c => c.stufe === 'gewonnen').length, v = inFenster.length - g;
  return { gewonnen: g, verloren: v, quote: g + v >= WIN_RATE.mindestens ? Math.round((g / (g + v)) * 100) : null, fenster: WIN_RATE.tage };
}

// ── Sales zu zweit (25.09.) ─────────────────────────────────────────────────
// Kevin verantwortet Sales, Malin macht auch Sales. Die Zahlen je Person
// zeigen, wo was liegt und was als Nächstes dran ist — kein Ranking. Die
// Regeln (verantwortlich je Welt, zuständig je Eintrag) stehen in team.ts.

/** Wer die Aufgabe zu einem Eintrag bekommt: die/der Zuständige — bei „beide“ die Person, die fragt. */
export function bearbeiterFuer(z: string | undefined, welt: Welt, person: string): string {
  const e = zustaendig(z, welt);
  return e === BEIDE ? person : e;
}

/**
 * Zahlen für den Filter „Alle · Meins · Malin“ (components/os/crm/team.tsx):
 * je Wahl, wie viele Einträge passen — Gemeinsames („beide“) zählt bei beiden,
 * genau wie passtWer() filtert.
 */
export function werZahlen<T>(liste: T[], z: (x: T) => string | undefined, welt: Welt, ich: string | null): Record<string, number> {
  const zaehl = (p: string) => liste.filter(x => { const e = zustaendig(z(x), welt); return e === p || e === BEIDE; }).length;
  const r: Record<string, number> = { alle: liste.length };
  for (const t of TEAM) r[t.id] = zaehl(t.id);
  if (ich) r.ich = r[ich] ?? zaehl(ich);
  return r;
}

export interface PersonPrognose { person: string; anzahl: number; offen: number; gewichtet: number; commit: number; haengt: number; ohneSchritt: number }
/** Prognose je Besitzer der Chance (ohne Eintrag: Sales-Verantwortung). „Beide“ nur, wenn es gemeinsame Chancen gibt. */
export function prognoseJePerson(chancen: Chance[], heute: string, eigene?: CrmBestand['wahrscheinlichkeiten']): PersonPrognose[] {
  return [...TEAM.map(t => t.id), BEIDE].map(person => {
    const p = prognose(chancen.filter(c => zustaendig(c.besitzer, 'sales') === person), heute, eigene);
    return {
      person, anzahl: p.jeStufe.reduce((a, s) => a + s.anzahl, 0), offen: p.offen, gewichtet: p.gewichtet, commit: p.commit,
      haengt: p.jeStufe.reduce((a, s) => a + s.haengt, 0), ohneSchritt: p.ohneSchritt,
    };
  }).filter(x => x.person !== BEIDE || x.anzahl > 0);
}

/**
 * Ein echtes Gespräch — EINE Zählregel für Team-Zeile, Kennzahlen, Traktions-Index und Scoreboard (Prüfbericht 27.09., Punkt 25):
 * Ergebnis Gespräch oder Termin, oder ein von Hand festgehaltenes Gespräch bzw. ein Termin ohne Ergebnis-Knopf (der Mensch hält fest,
 * dass er stattfand). Nie System-Einträge — das Termin-Signal aus dem Kalender-Abgleich und Zusammenführungen würden die Zahl aufblasen.
 */
export const echtesGespraech = (a: Pick<Aktivitaet, 'art' | 'ergebnis'> & { von?: string }) =>
  a.von !== 'system' && (a.art as string) !== 'system' && (a.ergebnis === 'gespraech' || a.ergebnis === 'termin' || (!a.ergebnis && (a.art === 'gespraech' || a.art === 'termin')));

export interface TeamTag { person: string; powerHours: { heute: number; woche: number }; gespraeche: { heute: number; woche: number } }
const tagPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
/**
 * Team-Zeile in der Power Hour: abgeschlossene Power Hours (Sitzungen je
 * Person) und echte Gespräche (Verlauf, „von“) — heute und in den letzten
 * sieben Tagen einschließlich heute. System, Manni und Signale zählen nicht.
 */
export function teamZahlen(kontakte: Pick<Kontakt, 'aktivitaeten'>[], sitzungen: Pick<PowerHourSitzung, 'person' | 'datum'>[], heute: string): TeamTag[] {
  const ab = tagPlus(heute, -6);
  const inWoche = (d: string) => d >= ab && d <= heute;
  const gespraeche = new Map<string, string[]>();
  for (const k of kontakte) for (const a of k.aktivitaeten ?? []) if (echtesGespraech(a)) gespraeche.set(a.von, [...(gespraeche.get(a.von) ?? []), a.am.slice(0, 10)]);
  return TEAM.map(t => {
    const s = sitzungen.filter(x => x.person === t.id).map(x => x.datum);
    const g = gespraeche.get(t.id) ?? [];
    return { person: t.id, powerHours: { heute: s.filter(d => d === heute).length, woche: s.filter(inWoche).length }, gespraeche: { heute: g.filter(d => d === heute).length, woche: g.filter(inWoche).length } };
  });
}

export interface KampagnenBeitrag { person: string; angesprochen: number; gespraeche: number; chancen: number }
/**
 * Wer in einer Kampagne wen angesprochen hat (Ergebnisse mit „von“): je Person
 * die Zahl der Personen, mit denen sie etwas festgehalten hat, und wie viele
 * davon zum Gespräch oder zur Chance wurden. Ohne „von“ (ältere Einträge):
 * person = ''.
 */
export function kampagneJePerson(k: Pick<Kampagne, 'ergebnisse'>): KampagnenBeitrag[] {
  const je = new Map<string, Map<string, Set<KampagnenErgebnis>>>();
  for (const e of k.ergebnisse) {
    const p = e.von ?? '';
    const m = je.get(p) ?? new Map<string, Set<KampagnenErgebnis>>();
    m.set(e.kontaktId, (m.get(e.kontaktId) ?? new Set<KampagnenErgebnis>()).add(e.ergebnis));
    je.set(p, m);
  }
  const rang = (p: string) => { const i = TEAM.findIndex(t => t.id === p); return i < 0 ? TEAM.length + (p ? 0 : 1) : i; };
  return Array.from(je.entries()).sort((a, b) => rang(a[0]) - rang(b[0])).map(([person, m]) => {
    const l = Array.from(m.values());
    return { person, angesprochen: m.size, gespraeche: l.filter(s => s.has('gespraech')).length, chancen: l.filter(s => s.has('chance')).length };
  });
}
