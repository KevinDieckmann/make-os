// ─── Vertrieb: fünf kleine Assistenten für Manni (23.12.) — rein, Server UND Browser ───────────────────────────────────────────────
// Die Regeln an EINER Stelle; Server und Werkzeuge liegen in lib/manni/vertrieb-assist-server.ts / vertrieb-assist-werkzeuge.ts.
//   · hängende Deals     — kein nächster Schritt, Schritt überfällig, Stufe zu lange (Grenzen je Stufe = DEAL_GESUNDHEIT_SCHWELLEN.stufeTage)
//   · eingeschlafene Leads — offener Lead bzw. Person an einem offenen Deal, letzter echter Kontakt ≥ VERTRIEB_ASSIST.kaltLeadTage
//                            (ohne Werbesperre, ohne Widerspruch; Art. 18 fehlt schon in der Sicht der Person)
//   · Montagsbericht     — letzte Woche (Mo–So) in Zahlen gegen das Ziel + drei Fokus-Punkte
//   · Vertriebs-Block im Morgen-Briefing — Termine mit Kontakten, fällige Follow-ups, wartende Karten, Top 3 hängende Deals, Tagesziel
// Alles nur Zahlen, Kennungen und eigene Sätze — nie Namen oder Titel (die liest der Aufrufer in seiner Sicht nach und kapselt sie).

import type { Aktivitaet, Kontakt } from '@/lib/make-one/crm';
import { letzterKontaktVon } from '@/lib/make-one/crm';
import type { Angebot, Chance, FollowUp } from '@/lib/crm/typen';
import { DEAL_GESUNDHEIT_SCHWELLEN } from './deal-gesundheit';
import { tagePlus, tagVon } from '@/lib/zeit';

/** Die Stellschrauben — EINE Stelle (die Stufen-Grenzen der hängenden Deals stehen in DEAL_GESUNDHEIT_SCHWELLEN.stufeTage). */
export const VERTRIEB_ASSIST = {
  /** Ab so vielen Tagen ohne echten Kontakt gilt ein Lead als eingeschlafen. */
  kaltLeadTage: 60,
  /** Höchstens so viele eingeschlafene Leads bzw. hängende Deals in einer Antwort (der Rest wird gezählt, nie still weggelassen). */
  listeMax: 10,
  /** Höchstens so viele Karten je Zug (die wichtigsten zuerst). */
  kartenMax: 3,
  /** Hängende Deals im Morgen-Briefing. */
  briefingDeals: 3,
  /** Glocken-Warnungen hängender Deals je Person und Morgen — darüber EINE Sammelmeldung „+N weitere“. */
  warnungenMax: 5,
  /** Fokus-Punkte im Montagsbericht. */
  fokusPunkte: 3,
  /** Arbeitstage je Woche (Tagesziel = Wochenziel ÷ Arbeitstage, aufgerundet). */
  arbeitstage: 5,
  /** Tagesziel an Gesprächen, wenn die Instanz kein Wochenziel gesetzt hat (wie das Ziel einer Power Hour). */
  tageszielVorgabe: 4,
} as const;
export const KALT_LEAD_TAGE = VERTRIEB_ASSIST.kaltLeadTage;

const OFFENE = Object.keys(DEAL_GESUNDHEIT_SCHWELLEN.stufeTage) as (keyof typeof DEAL_GESUNDHEIT_SCHWELLEN.stufeTage)[];
const tage = (von: string, bis: string) => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);
const tagDer = (a: Pick<Aktivitaet, 'am' | 'wann'>) => (a.wann ? a.wann.slice(0, 10) : a.am ? tagVon(a.am) : '');

// ── hängende Deals ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type HaengtArt = 'ohneSchritt' | 'schrittUeberfaellig' | 'stufeZuLange';
export interface HaengtGrund { art: HaengtArt; tage: number; satz: string }
export interface HaengenderDeal { id: string; stufe: string; gruende: HaengtGrund[]; /** Sortier-Gewicht: höher = dringender. */ gewicht: number; besitzer?: string }

/** Rein: warum ein offener Deal hängt — leer, wenn er nicht hängt (oder nicht offen ist). */
export function haengtGruende(c: Pick<Chance, 'stufe' | 'historie' | 'angelegt' | 'naechsterSchritt'>, heute: string): HaengtGrund[] {
  if (!(OFFENE as string[]).includes(c.stufe)) return [];
  const raus: HaengtGrund[] = [];
  if (!c.naechsterSchritt?.datum) raus.push({ art: 'ohneSchritt', tage: 0, satz: 'kein nächster Schritt mit Datum' });
  else if (c.naechsterSchritt.datum < heute) { const n = tage(c.naechsterSchritt.datum, heute); raus.push({ art: 'schrittUeberfaellig', tage: n, satz: `nächster Schritt seit ${n} ${n === 1 ? 'Tag' : 'Tagen'} überfällig` }); }
  const grenze = DEAL_GESUNDHEIT_SCHWELLEN.stufeTage[c.stufe as (typeof OFFENE)[number]];
  const seit = [...(c.historie ?? [])].reverse().find(h => h.stufe === c.stufe)?.am ?? c.angelegt;
  const inStufe = seit ? tage(tagVon(seit), heute) : 0;
  if (inStufe >= grenze) raus.push({ art: 'stufeZuLange', tage: inStufe, satz: `seit ${inStufe} Tagen in der Stufe ${c.stufe} (Grenze ${grenze})` });
  return raus;
}

/** Rein: alle hängenden Deals, dringendste zuerst (kein Schritt > überfällig nach Tagen > Stufe zu lange). */
export function dealsHaengen(chancen: readonly Chance[], heute: string): HaengenderDeal[] {
  const raus: HaengenderDeal[] = [];
  for (const c of chancen) {
    const g = haengtGruende(c, heute);
    if (!g.length) continue;
    const gewicht = g.reduce((n, x) => n + (x.art === 'ohneSchritt' ? 1000 : x.art === 'schrittUeberfaellig' ? 500 + x.tage : 100 + x.tage), 0);
    raus.push({ id: c.id, stufe: c.stufe, gruende: g, gewicht, ...(c.besitzer ? { besitzer: c.besitzer } : {}) });
  }
  return raus.sort((a, b) => b.gewicht - a.gewicht || a.id.localeCompare(b.id));
}

/** Rein: der nächste Werktag nach `heute` (Sa/So → Montag). */
export function naechsterWerktag(heute: string): string {
  let t = tagePlus(heute, 1);
  for (let i = 0; i < 3; i++) { const w = new Date(`${t}T12:00:00Z`).getUTCDay(); if (w !== 0 && w !== 6) break; t = tagePlus(t, 1); }
  return t;
}

/** Rein: der vorbereitete nächste Schritt für einen hängenden Deal (eigene Worte, keine Namen) — für die Karte `crm_vorschlag` `deal_aendern`. */
export function schrittVorschlag(d: Pick<HaengenderDeal, 'gruende'>, heute: string): { naechster_schritt: string; faellig: string } {
  const art = d.gruende[0]?.art;
  const text = art === 'schrittUeberfaellig' ? 'Nachfassen und neuen nächsten Schritt vereinbaren'
    : art === 'stufeZuLange' ? 'Entscheidung klären: weiter, parken oder verloren'
      : 'Nächsten Schritt mit Datum vereinbaren';
  return { naechster_schritt: text, faellig: naechsterWerktag(heute) };
}

/** ISO-Woche als „JJJJWnn“ (für Merker je Woche — Glocke und Karten). */
export function isoWocheKennung(tag: string): string {
  const d = new Date(`${tag}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wt + 3);
  const jahr = d.getUTCFullYear();
  const erster = new Date(Date.UTC(jahr, 0, 4, 12));
  const kw = 1 + Math.round(((d.getTime() - erster.getTime()) / 86_400_000 - 3 + ((erster.getUTCDay() + 6) % 7)) / 7);
  return `${jahr}W${String(kw).padStart(2, '0')}`;
}

// ── eingeschlafene Leads ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Lead-Status, die noch offen sind (kunde und kein_fit sind entschieden). */
const LEAD_OFFEN = new Set(['neu', 'kontaktiert', 'im_gespraech', 'qualifizierung', 'sql', 'ruht']);

export interface KalterLead { id: string; tage: number; /** woher er zählt */ grund: 'lead' | 'deal'; dealId?: string; zuletzt?: string }

/** Widerspruch gegen Mail/Newsletter/Einladung (wie lib/manni/kampagne-aus-gespraechen.ts `widerrufen`). */
const widerrufen = (k: Kontakt): boolean => (k.einwilligungen ?? []).some(e => (e.kanal === 'mail' || e.kanal === 'newsletter' || e.kanal === 'einladung') && !!e.widerrufenAm);

/**
 * Rein: eingeschlafene Leads. `kontakte` = die Kartei in der Sicht der Person (Art. 18 fehlt dort schon). Raus fallen: archiviert, Werbesperre,
 * Widerspruch, eine offene Wiedervorlage (Follow-up ab heute) — die ist schon geplant. Längste Stille zuerst.
 */
export function kalteLeads(e: { kontakte: readonly Kontakt[]; chancen: readonly Chance[]; followups: readonly FollowUp[]; heute: string; tage?: number }): KalterLead[] {
  const grenze = e.tage ?? KALT_LEAD_TAGE;
  const amDeal = new Map<string, string>();
  for (const c of e.chancen) if ((OFFENE as string[]).includes(c.stufe)) for (const id of c.kontaktIds ?? []) if (!amDeal.has(id)) amDeal.set(id, c.id);
  const geplant = new Set(e.followups.filter(f => f.status === 'offen' && f.faellig >= e.heute && f.kontaktId).map(f => f.kontaktId!));
  const raus: KalterLead[] = [];
  for (const k of e.kontakte) {
    if (k.archiviertAm || k.werbesperre || widerrufen(k) || geplant.has(k.id)) continue;
    const dealId = amDeal.get(k.id);
    const lead = !!k.lead && LEAD_OFFEN.has(k.lead.status);
    if (!lead && !dealId) continue;
    const zuletzt = letzterKontaktVon(k, e.heute) ?? (k.importiertAm ? tagVon(k.importiertAm) : undefined);
    if (!zuletzt) continue;
    const n = tage(zuletzt.slice(0, 10), e.heute);
    if (n < grenze) continue;
    raus.push({ id: k.id, tage: n, grund: lead ? 'lead' : 'deal', ...(dealId ? { dealId } : {}), zuletzt: zuletzt.slice(0, 10) });
  }
  return raus.sort((a, b) => b.tage - a.tage || a.id.localeCompare(b.id));
}

/** Rein: die Karte zur Reaktivierung — ein Follow-up (Anruf) am nächsten Werktag, eigener Satz. */
export function reaktivierungFollowup(l: KalterLead, heute: string): { text: string; faellig: string; followup_art: 'anruf' } {
  return { text: `Wieder melden — seit ${l.tage} Tagen kein Kontakt`, faellig: naechsterWerktag(heute), followup_art: 'anruf' };
}

// ── Montagsbericht ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Die abgeschlossene Woche vor `heute` (Montag bis Sonntag). An einem Montag ist es die Woche bis gestern. */
export function letzteWoche(heute: string): { von: string; bis: string } {
  const wt = (new Date(`${heute}T12:00:00Z`).getUTCDay() + 6) % 7; // Mo = 0
  const montagDieser = tagePlus(heute, -wt);
  return { von: tagePlus(montagDieser, -7), bis: tagePlus(montagDieser, -1) };
}

export interface WochenZahlen { anrufe: number; gespraeche: number; termine: number; angebote: number; gewonnen: number; gewonnenWert: number }

/** Rein: die Woche in Zahlen. `istGespraech` kommt von lib/crm/gespraeche-muster.ts (dieselbe Zählung wie der Wochenabschluss). */
export function wochenZahlen(e: {
  kontakte: readonly Pick<Kontakt, 'aktivitaeten'>[]; chancen: readonly Chance[]; angebote: readonly Angebot[]; von: string; bis: string;
  istGespraech: (a: Aktivitaet) => boolean; wertVon?: (c: Chance) => number;
}): WochenZahlen {
  const drin = (t: string) => !!t && t >= e.von && t <= e.bis;
  let anrufe = 0, gespraeche = 0, termine = 0;
  for (const k of e.kontakte) for (const a of k.aktivitaeten ?? []) {
    if (!drin(tagDer(a))) continue;
    if (a.art === 'anruf') anrufe++;
    if (e.istGespraech(a)) gespraeche++;
    if (a.art === 'termin' || a.ergebnis === 'termin') termine++;
  }
  const gew = e.chancen.filter(c => (c.historie ?? []).some(h => h.stufe === 'gewonnen' && drin(tagVon(h.am))));
  return {
    anrufe, gespraeche, termine,
    angebote: e.angebote.filter(a => !a.geloeschtAm && a.status !== 'entwurf' && !!a.gestelltAm && drin(tagVon(a.gestelltAm))).length,
    gewonnen: gew.length,
    gewonnenWert: Math.round(gew.reduce((n, c) => n + (e.wertVon ? e.wertVon(c) : c.wert?.betrag ?? 0), 0) * 100) / 100,
  };
}

export interface FokusPunkt { titel: string; warum: string }

/** Rein: höchstens drei Fokus-Punkte für die neue Woche — aus Lücken, nicht ausgedacht. */
export function fokusPunkte(e: { zahlen: WochenZahlen; zielGespraeche: number | null; haengen: number; kalt: number; offeneAngebote: number }): FokusPunkt[] {
  const p: FokusPunkt[] = [];
  if (e.haengen) p.push({ titel: `Hängende Deals klären (${e.haengen})`, warum: 'ohne nächsten Schritt, überfällig oder zu lange in der Stufe' });
  if (e.zielGespraeche !== null && e.zahlen.gespraeche < e.zielGespraeche) p.push({ titel: 'Power Hours einplanen', warum: `Gespräche ${e.zahlen.gespraeche} von ${e.zielGespraeche} letzte Woche` });
  if (e.offeneAngebote) p.push({ titel: `Offene Angebote nachfassen (${e.offeneAngebote})`, warum: 'gestellt, noch nicht entschieden' });
  if (e.kalt) p.push({ titel: `Eingeschlafene Leads wecken (${e.kalt})`, warum: `seit ${KALT_LEAD_TAGE} Tagen oder länger kein Kontakt` });
  if (e.zielGespraeche === null && !e.zahlen.gespraeche) p.push({ titel: 'Power Hours einplanen', warum: 'letzte Woche kein Gespräch' });
  return p.slice(0, VERTRIEB_ASSIST.fokusPunkte);
}

/** Rein: Textform des Berichts — Kopfzeile nur Zahlen. */
export function montagsText(e: { von: string; bis: string; zahlen: WochenZahlen; zielGespraeche: number | null; monat?: { gewonnen: number; ziel: number | null; name: string } | null; fokus: readonly FokusPunkt[] }, eur: (n: number) => string): string {
  const z = e.zahlen;
  return [
    `VERTRIEB LETZTE WOCHE (${e.von} bis ${e.bis})`,
    `Anrufe ${z.anrufe} · Gespräche ${z.gespraeche}${e.zielGespraeche !== null ? ` von ${e.zielGespraeche} (Wochenziel${z.gespraeche >= e.zielGespraeche ? ' erreicht' : `, es fehlen ${e.zielGespraeche - z.gespraeche}`})` : ' (kein Wochenziel gesetzt — Markttraktion › Einstellungen)'} · Termine ${z.termine} · Angebote gestellt ${z.angebote} · gewonnen ${z.gewonnen}${z.gewonnen ? ` (${eur(z.gewonnenWert)})` : ''}`,
    e.monat ? `Monat ${e.monat.name}: gewonnen ${eur(e.monat.gewonnen)}${e.monat.ziel ? ` von ${eur(e.monat.ziel)} Ziel` : ' (kein Umsatzziel gesetzt)'}` : '',
    e.fokus.length ? `Fokus diese Woche:\n${e.fokus.map((f, i) => `${i + 1}. ${f.titel} — ${f.warum}`).join('\n')}` : 'Fokus diese Woche: nichts drängt — Pipeline mit neuen Gesprächen füllen.',
  ].filter(Boolean).join('\n');
}

// ── Vertriebs-Block im Morgen-Briefing ──────────────────────────────────────────────────────────────────────────────────────────────

export interface VertriebBriefing {
  termine: { anzahl: number; erster?: string };
  followups: number;
  wartend: number;
  haengen: { anzahl: number; top: { id: string; grund: string }[] };
  tagesziel: { gespraeche: number; heute: number };
}

/** Rein: Tagesziel an Gesprächen aus dem Wochenziel der Instanz (aufgerundet), sonst die Vorgabe. */
export function tageszielGespraeche(gespraecheWoche: number | null | undefined): number {
  return gespraecheWoche && gespraecheWoche > 0 ? Math.ceil(gespraecheWoche / VERTRIEB_ASSIST.arbeitstage) : VERTRIEB_ASSIST.tageszielVorgabe;
}

/** Rein: der eine Satz des Blocks — nur Zahlen. */
export function vertriebSatz(v: VertriebBriefing): string {
  const teile = [
    v.termine.anzahl ? `${v.termine.anzahl} ${v.termine.anzahl === 1 ? 'Termin' : 'Termine'} mit Kontakten${v.termine.erster ? ` (erster ${v.termine.erster} Uhr)` : ''}` : 'keine Termine mit Kontakten',
    `${v.followups} ${v.followups === 1 ? 'Follow-up' : 'Follow-ups'} fällig`,
    v.wartend ? `${v.wartend} ${v.wartend === 1 ? 'Karte wartet' : 'Karten warten'}` : '',
    v.haengen.anzahl ? `${v.haengen.anzahl} ${v.haengen.anzahl === 1 ? 'Deal hängt' : 'Deals hängen'}` : '',
    `Tagesziel ${v.tagesziel.heute}/${v.tagesziel.gespraeche} Gespräche`,
  ].filter(Boolean);
  return `Vertrieb: ${teile.join(' · ')}.`;
}

/** Rein: heutige Gespräche der Person (eigene Aktivitäten, gezählt wie die Seite). */
export function gespraecheHeute(kontakte: readonly Pick<Kontakt, 'aktivitaeten'>[], heute: string, person: string, istGespraech: (a: Aktivitaet) => boolean): number {
  let n = 0;
  for (const k of kontakte) for (const a of k.aktivitaeten ?? []) if (a.von === person && tagDer(a) === heute && istGespraech(a)) n++;
  return n;
}
