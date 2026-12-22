// ─── Deal-Gesundheit 0–100 (22.12.; Manni „Welche Deals sind in Gefahr?“) — rein ─────────────────────────────────────────────────
// Ein Wert 0–100 je OFFENEM Deal, Ampel, 1–3 Gründe und 1–3 nächste Schritte — allein aus Regeln (kein Modell). Die Schwellen stehen als Daten in
// `DEAL_GESUNDHEIT_SCHWELLEN`; neue Regel = Feld dort + Zweig in `dealGesundheit` + Fall in tests/deal-gesundheit.test.ts.
// Die bisherige Ampel `gesundheit` (lib/crm/pipeline.ts) bleibt, wie sie ist (Kennzahlen, Pipeline-Review); dieses Bild kommt dazu und liest
// zusätzlich die Aktivitäten der Personen am Deal und die Angebote. Texte ohne Namen, Firmen, Beträge — die Kennung des Deals trägt der Aufrufer.

import { tagVon } from '@/lib/zeit';
import type { Aktivitaet } from '@/lib/make-one/crm';
import type { Angebot, Chance, ChancenStufe } from './typen';

export type GesundheitAmpel = 'gruen' | 'gelb' | 'rot';
type OffeneStufe = 'qualifiziert' | 'bedarf' | 'diagnose' | 'angebot' | 'abschluss';
const OFFEN: readonly ChancenStufe[] = ['qualifiziert', 'bedarf', 'diagnose', 'angebot', 'abschluss'];

/** Die Schwellen als Daten (Tage bzw. Punkte). Je Stufe enger, je näher am Abschluss. */
export const DEAL_GESUNDHEIT_SCHWELLEN = {
  /** Keine Aktivität am Deal seit so vielen Tagen → „still“. */
  stilleTage: { qualifiziert: 14, bedarf: 14, diagnose: 10, angebot: 7, abschluss: 5 } as Record<OffeneStufe, number>,
  /** So lange in derselben Stufe → „Stufe zu lange“. */
  stufeTage: { qualifiziert: 30, bedarf: 30, diagnose: 30, angebot: 21, abschluss: 14 } as Record<OffeneStufe, number>,
  /** Letzte ausgehende Nachricht ohne eingehende danach seit so vielen Tagen → „Kunde antwortet nicht“. */
  antwortTage: 7,
  /** Angebot gestellt/versendet ohne Reaktion seit so vielen Tagen. */
  angebotTage: 7,
  /** Ab dieser Stufe zählt „nur ein Kontakt“ (Einzelfaden-Risiko). */
  einKontaktAb: 'diagnose' as OffeneStufe,
  /** Abzüge je Grund (Start 100). */
  abzug: { still: 30, ohneSchritt: 30, schrittUeberfaellig: 20, keineAntwort: 20, einKontakt: 10, angebotOhneAntwort: 20, stufeZuLange: 15, abschlussVorbei: 20 },
  /** Ab diesen Werten gelb bzw. grün. */
  ampel: { gruen: 75, gelb: 50 },
} as const;
export type DealSchwellen = typeof DEAL_GESUNDHEIT_SCHWELLEN;

export type GesundheitGrund = keyof DealSchwellen['abzug'];

/** Was die Rechnung je Deal braucht — Aktivitäten der Personen am Deal (nur Art, Zeit, Ergebnis, Bezug), Angebote des Deals. */
export interface DealGesundheitKontext {
  heute: string;
  aktivitaeten?: readonly Pick<Aktivitaet, 'art' | 'am' | 'wann' | 'ergebnis' | 'bezug'>[];
  angebote?: readonly Pick<Angebot, 'status' | 'gestelltAm' | 'versendet' | 'geloeschtAm'>[];
  schwellen?: DealSchwellen;
}

export interface DealGesundheit {
  wert: number;
  ampel: GesundheitAmpel;
  /** 1–3 Gründe, der schwerste zuerst (eigene Worte, ohne Namen). */
  gruende: string[];
  /** 1–3 nächste Schritte zu den Gründen. */
  schritte: string[];
  /** Maschinenlesbar, für Tests und Sortierung. */
  arten: GesundheitGrund[];
}

const tageZwischen = (a: string, b: string) => Math.round((Date.parse(`${b.slice(0, 10)}T12:00:00Z`) - Date.parse(`${a.slice(0, 10)}T12:00:00Z`)) / 864e5);
const tagDer = (a: Pick<Aktivitaet, 'am' | 'wann'>) => (a.wann ? a.wann.slice(0, 10) : tagVon(a.am));
const spaeter = (a?: string, b?: string) => (!a ? b : !b ? a : a > b ? a : b);

/** Kam etwas vom Kunden (Antwort, Gespräch, Termin, Anruf mit Gespräch)? */
export function istEingehend(a: Pick<Aktivitaet, 'art' | 'ergebnis'>): boolean {
  return a.art === 'antwort' || a.art === 'gespraech' || a.art === 'termin' || (a.art === 'anruf' && (a.ergebnis === 'gespraech' || a.ergebnis === 'termin'));
}
/** Ging etwas an den Kunden, das eine Antwort erwartet (Mail, LinkedIn, WhatsApp, Anruf ohne Gespräch)? */
export function istAusgehend(a: Pick<Aktivitaet, 'art' | 'ergebnis'>): boolean {
  return a.art === 'mail' || a.art === 'linkedin' || a.art === 'whatsapp' || (a.art === 'anruf' && !istEingehend(a));
}

const SATZ: Record<GesundheitGrund, (n: number) => { grund: string; schritt: string }> = {
  still: n => ({ grund: `seit ${n} Tagen keine Aktivität am Deal`, schritt: 'heute melden (Anruf oder kurze Mail) und festhalten' }),
  ohneSchritt: () => ({ grund: 'kein nächster Schritt eingetragen', schritt: 'nächsten Schritt mit Datum eintragen' }),
  schrittUeberfaellig: n => ({ grund: `nächster Schritt seit ${n} Tagen überfällig`, schritt: 'überfälligen Schritt erledigen oder neu terminieren' }),
  keineAntwort: n => ({ grund: `Kunde antwortet seit ${n} Tagen nicht`, schritt: 'über einen anderen Kanal nachfassen (Anruf statt Mail)' }),
  einKontakt: () => ({ grund: 'nur eine Person am Deal', schritt: 'weitere Person einbinden (Entscheider oder Fachseite)' }),
  angebotOhneAntwort: n => ({ grund: `Angebot seit ${n} Tagen ohne Reaktion`, schritt: 'zum Angebot nachfassen und Fragen klären' }),
  stufeZuLange: n => ({ grund: `seit ${n} Tagen in derselben Stufe`, schritt: 'Stufe prüfen: weiter, parken oder verloren' }),
  abschlussVorbei: n => ({ grund: `erwartetes Abschlussdatum seit ${n} Tagen vorbei`, schritt: 'Abschlussdatum neu einschätzen' }),
};

/** Die Gesundheit EINES Deals — null für geschlossene/geparkte Deals. */
export function dealGesundheit(c: Pick<Chance, 'stufe' | 'historie' | 'angelegt' | 'letzteAktivitaet' | 'naechsterSchritt' | 'kontaktIds' | 'erwartetAm' | 'id'>, k: DealGesundheitKontext): DealGesundheit | null {
  if (!OFFEN.includes(c.stufe)) return null;
  const s = k.schwellen ?? DEAL_GESUNDHEIT_SCHWELLEN;
  const stufe = c.stufe as OffeneStufe;
  const heute = k.heute;
  const akt = k.aktivitaeten ?? [];
  const funde: { art: GesundheitGrund; n: number }[] = [];

  // Letzte Bewegung: Aktivität mit Bezug auf den Deal, Stempel am Deal, letzter Stufenwechsel, Anlage.
  const ammDeal = akt.filter(a => a.bezug === c.id).map(tagDer).sort().at(-1);
  const letzte = [ammDeal, c.letzteAktivitaet && tagVon(c.letzteAktivitaet), c.historie.at(-1)?.am && tagVon(c.historie.at(-1)!.am), tagVon(c.angelegt)].reduce<string | undefined>((x, y) => spaeter(x, y ?? undefined), undefined) ?? heute;
  const still = tageZwischen(letzte, heute);
  if (still >= s.stilleTage[stufe]) funde.push({ art: 'still', n: still });

  if (!c.naechsterSchritt?.datum) funde.push({ art: 'ohneSchritt', n: 0 });
  else if (c.naechsterSchritt.datum < heute) funde.push({ art: 'schrittUeberfaellig', n: tageZwischen(c.naechsterSchritt.datum, heute) });

  // Antwort-Verhalten über alle Aktivitäten der Personen am Deal seit seiner Anlage.
  const seit = tagVon(c.angelegt);
  const relevant = akt.filter(a => tagDer(a) >= seit);
  const rein = relevant.filter(istEingehend).map(tagDer).sort().at(-1);
  const raus = relevant.filter(istAusgehend).map(tagDer).sort().at(-1);
  if (raus && (!rein || rein < raus)) {
    const n = tageZwischen(raus, heute);
    if (n >= s.antwortTage) funde.push({ art: 'keineAntwort', n });
  }

  if (OFFEN.indexOf(stufe) >= OFFEN.indexOf(s.einKontaktAb) && (c.kontaktIds?.length ?? 0) <= 1) funde.push({ art: 'einKontakt', n: 0 });

  // Angebot gestellt/versendet und seitdem nichts Eingehendes.
  const offeneAngebote = (k.angebote ?? []).filter(a => !a.geloeschtAm && a.status === 'gestellt');
  const angebotTag = offeneAngebote.map(a => [a.gestelltAm, ...(a.versendet ?? []).map(v => v.am)].filter((x): x is string => !!x).map(tagVon).sort().at(-1)).filter((x): x is string => !!x).sort().at(-1);
  if (angebotTag && (!rein || rein < angebotTag)) {
    const n = tageZwischen(angebotTag, heute);
    if (n >= s.angebotTage) funde.push({ art: 'angebotOhneAntwort', n });
  }

  const inStufeSeit = [...c.historie].reverse().find(h => h.stufe === c.stufe)?.am ?? c.angelegt;
  const inStufe = tageZwischen(tagVon(inStufeSeit), heute);
  if (inStufe >= s.stufeTage[stufe]) funde.push({ art: 'stufeZuLange', n: inStufe });

  if (c.erwartetAm && c.erwartetAm < heute) funde.push({ art: 'abschlussVorbei', n: tageZwischen(c.erwartetAm, heute) });

  // „Keine Antwort“ und „Angebot ohne Antwort“ sagen dasselbe — nur das schwerere zählt.
  const nurEins = funde.some(f => f.art === 'angebotOhneAntwort') ? funde.filter(f => f.art !== 'keineAntwort') : funde;
  const wert = Math.max(0, 100 - nurEins.reduce((n, f) => n + s.abzug[f.art], 0));
  const sortiert = [...nurEins].sort((a, b) => s.abzug[b.art] - s.abzug[a.art] || b.n - a.n);
  const top = sortiert.slice(0, 3);
  const schritte = Array.from(new Set(top.map(f => SATZ[f.art](f.n).schritt)));
  return {
    wert,
    ampel: wert >= s.ampel.gruen ? 'gruen' : wert >= s.ampel.gelb ? 'gelb' : 'rot',
    gruende: top.map(f => SATZ[f.art](f.n).grund),
    schritte: schritte.length ? schritte : [],
    arten: sortiert.map(f => f.art),
  };
}

export interface DealInGefahr extends DealGesundheit { id: string }

/**
 * Alle offenen Deals in Gefahr (gelb und rot), schlechteste zuerst. `kontakte` = die Kartei in der Sicht der Person (Art. 18 fehlt dort schon);
 * je Deal zählen die Aktivitäten seiner Personen, Angebote über `dealId`.
 */
export function dealsInGefahr(e: {
  chancen: readonly Chance[];
  kontakte: readonly { id: string; aktivitaeten?: readonly Aktivitaet[] }[];
  angebote?: readonly Angebot[];
  heute: string;
  schwellen?: DealSchwellen;
  mitGruenen?: boolean;
}): DealInGefahr[] {
  const akt = new Map(e.kontakte.map(k => [k.id, k.aktivitaeten ?? []]));
  const raus: DealInGefahr[] = [];
  for (const c of e.chancen) {
    const g = dealGesundheit(c, {
      heute: e.heute,
      aktivitaeten: (c.kontaktIds ?? []).flatMap(id => akt.get(id) ?? []),
      angebote: (e.angebote ?? []).filter(a => a.dealId === c.id),
      ...(e.schwellen ? { schwellen: e.schwellen } : {}),
    });
    if (g && (e.mitGruenen || g.ampel !== 'gruen')) raus.push({ id: c.id, ...g });
  }
  return raus.sort((a, b) => a.wert - b.wert || a.id.localeCompare(b.id));
}
