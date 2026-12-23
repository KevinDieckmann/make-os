// ─── Prognose je Zeitraum (22.12.; Manni „Schaffen wir den Monat?“) — rein ───────────────────────────────────────────────────────
// Gewichtete Pipeline des Monats bzw. Quartals gegen das Vertriebsziel. Bausteine wie überall: `gesamtwert`, `wahrscheinlichkeit` (eigene Quoten je Stufe
// der Instanz) und `OFFENE_STUFEN` aus lib/crm/pipeline.ts; das Ziel ist `crm.wertelisten.ziele.umsatzNeuMonat` (dieselbe Messlatte wie die Kennzahl
// „Neuumsatz gegen Ziel“ in lib/crm/kennzahlen.ts — Quartal = drei Monate). Ohne Ziel nur die Summen. Gezählt wird ein Deal im Zeitraum über sein
// erwartetes Abschlussdatum (`erwartetAm`), ein gewonnener über den Tag des Gewinns. Keine Namen, Firmen, Beträge im Code.

import { tagVon } from '@/lib/zeit';
import type { Chance, CrmBestand } from './typen';
import { OFFENE_STUFEN, echtesGespraech, gesamtwert, wahrscheinlichkeit, winRate, WIN_RATE } from './pipeline';

export type PrognoseArt = 'monat' | 'quartal';
export type PrognoseUrteil = 'ohne_ziel' | 'geschafft' | 'auf_kurs' | 'knapp' | 'luecke';

/** Hebel-Schwelle: ab dieser Stufe gilt ein Deal als „nah am Abschluss“. */
export const PROGNOSE_SPAET_AB = ['angebot', 'abschluss'] as const;

const zwei = (n: number) => String(n).padStart(2, '0');
const letzterTag = (j: number, m: number) => new Date(Date.UTC(j, m, 0)).getUTCDate();

/** Zeitraum (Berliner Tage, `bis` einschließlich) zu `heute`. */
export function zeitraum(art: PrognoseArt, heute: string): { von: string; bis: string; name: string } {
  const j = Number(heute.slice(0, 4)), m = Number(heute.slice(5, 7));
  if (art === 'monat') return { von: `${j}-${zwei(m)}-01`, bis: `${j}-${zwei(m)}-${zwei(letzterTag(j, m))}`, name: `${j}-${zwei(m)}` };
  const q = Math.floor((m - 1) / 3), m1 = q * 3 + 1, m3 = m1 + 2;
  return { von: `${j}-${zwei(m1)}-01`, bis: `${j}-${zwei(m3)}-${zwei(letzterTag(j, m3))}`, name: `Q${q + 1} ${j}` };
}

const geld = (n: number) => Math.round(n * 100) / 100;
const tagPlus = (d: string, n: number) => { const x = new Date(`${d}T12:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const gewonnenAm = (c: Chance) => tagVon(c.historie.filter(h => h.stufe === 'gewonnen').at(-1)?.am ?? c.geaendert ?? c.angelegt);

export interface PrognoseHebel { art: 'abschliessen' | 'datum_setzen' | 'vorziehen' | 'neu_einschaetzen' | 'neue_pipeline'; satz: string; deals: string[]; wert: number }

// ── Neue Pipeline (23.12.; „Reicht die Pipeline für unser Umsatzziel?“) ─────────────────────────────────────────────────────────────
// Lücke ÷ (Ø Deal-Wert × Win Rate) = nötige NEUE Deals. Ø Deal-Wert und Win Rate kommen NUR aus den Daten (gewonnene bzw. entschiedene Deals im
// Fenster der Win Rate); fehlt eine Grundlage, sagt die Rechnung „zu wenig Daten“ — nie eine erfundene Zahl.
export const BEDARF = { mindestGewonnen: 3, mindestDeals: 5, mindestGespraeche: 5 } as const;

/** Ø Wert gewonnener Deals und Win Rate im Fenster der Win Rate (`WIN_RATE.tage`). `null` = zu wenig Daten. Rein. */
export function dealBasis(chancen: readonly Chance[], heute: string): { wert: number | null; gewonnen: number; quote: number | null } {
  const ab = tagPlus(heute, -WIN_RATE.tage);
  const g = chancen.filter(c => c.stufe === 'gewonnen' && gewonnenAm(c) >= ab && gesamtwert(c) > 0);
  const wert = g.length >= BEDARF.mindestGewonnen ? geld(g.reduce((n, c) => n + gesamtwert(c), 0) / g.length) : null;
  return { wert, gewonnen: g.length, quote: winRate([...chancen], heute).quote };
}

/** Nötige neue Deals für eine Lücke — `null` ohne Grundlage. Rein. */
export function noetigeDeals(luecke: number, basis: { wert: number | null; quote: number | null }): number | null {
  if (!(luecke > 0) || !basis.wert || !basis.quote) return null;
  return Math.ceil(luecke / (basis.wert * basis.quote / 100));
}

export interface ZeitraumPrognose {
  art: PrognoseArt; von: string; bis: string; name: string;
  /** Schon gewonnen im Zeitraum. */
  gewonnen: number; gewonnenAnzahl: number;
  /** Offene Deals mit erwartetem Abschluss im Zeitraum: Summe und gewichtet. */
  offen: number; gewichtet: number; offenAnzahl: number;
  /** gewonnen + gewichtet. */
  erwartet: number;
  /** gewonnen + alle offenen im Zeitraum (wenn alle gewinnen). */
  bestCase: number;
  ziel: number | null;
  /** Ziel − erwartet (nie negativ); null ohne Ziel. */
  luecke: number | null;
  urteil: PrognoseUrteil;
  /** 1–3 Hebel, der wirksamste zuerst. */
  hebel: PrognoseHebel[];
}

/**
 * Die Prognose eines Zeitraums. `ziel` = Umsatz neu je MONAT (aus den Wertelisten); im Quartal mal drei. 0/negativ/fehlend = ohne Ziel.
 */
export function prognoseZeitraum(chancen: readonly Chance[], heute: string, o: { art?: PrognoseArt; eigene?: CrmBestand['wahrscheinlichkeiten']; zielMonat?: number | null } = {}): ZeitraumPrognose {
  const art = o.art ?? 'monat';
  const z = zeitraum(art, heute);
  const imZeitraum = (t?: string) => !!t && t >= z.von && t <= z.bis;
  const gewonnenListe = chancen.filter(c => c.stufe === 'gewonnen' && imZeitraum(gewonnenAm(c)));
  const offenAlle = chancen.filter(c => OFFENE_STUFEN.includes(c.stufe));
  const offenListe = offenAlle.filter(c => imZeitraum(c.erwartetAm));
  const w = (c: Chance) => gesamtwert(c) * wahrscheinlichkeit(c.stufe, o.eigene) / 100;
  const gewonnen = geld(gewonnenListe.reduce((n, c) => n + gesamtwert(c), 0));
  const offen = geld(offenListe.reduce((n, c) => n + gesamtwert(c), 0));
  const gewichtet = geld(offenListe.reduce((n, c) => n + w(c), 0));
  const erwartet = geld(gewonnen + gewichtet);
  const bestCase = geld(gewonnen + offen);
  const ziel = typeof o.zielMonat === 'number' && o.zielMonat > 0 ? geld(o.zielMonat * (art === 'quartal' ? 3 : 1)) : null;
  const luecke = ziel === null ? null : geld(Math.max(0, ziel - erwartet));
  const urteil: PrognoseUrteil = ziel === null ? 'ohne_ziel'
    : gewonnen >= ziel ? 'geschafft'
      : erwartet >= ziel ? 'auf_kurs'
        : bestCase >= ziel ? 'knapp'
          : 'luecke';

  // Hebel: was die Lücke am ehesten schließt — nur Regeln, keine Namen.
  const hebel: PrognoseHebel[] = [];
  const summe = (l: Chance[]) => geld(l.reduce((n, c) => n + gesamtwert(c), 0));
  const nachWert = (l: Chance[]) => [...l].sort((a, b) => gesamtwert(b) - gesamtwert(a) || a.id.localeCompare(b.id));
  const spaet = (c: Chance) => (PROGNOSE_SPAET_AB as readonly string[]).includes(c.stufe);
  const nah = nachWert(offenListe.filter(spaet));
  if (nah.length) hebel.push({ art: 'abschliessen', satz: `${nah.length} Deal${nah.length === 1 ? '' : 's'} in Angebot/Abschluss mit Abschluss im Zeitraum — diese zuerst zum Abschluss bringen`, deals: nah.slice(0, 5).map(c => c.id), wert: summe(nah) });
  const vorbei = nachWert(offenAlle.filter(c => c.erwartetAm && c.erwartetAm < z.von));
  if (vorbei.length) hebel.push({ art: 'neu_einschaetzen', satz: `${vorbei.length} Deal${vorbei.length === 1 ? '' : 's'} mit verstrichenem Abschlussdatum — neu einschätzen, dann zählen sie wieder`, deals: vorbei.slice(0, 5).map(c => c.id), wert: summe(vorbei) });
  const vorziehen = nachWert(offenAlle.filter(c => spaet(c) && c.erwartetAm && c.erwartetAm > z.bis));
  if (vorziehen.length) hebel.push({ art: 'vorziehen', satz: `${vorziehen.length} Deal${vorziehen.length === 1 ? '' : 's'} in Angebot/Abschluss erst nach dem Zeitraum erwartet — prüfen, ob sie vorgezogen werden können`, deals: vorziehen.slice(0, 5).map(c => c.id), wert: summe(vorziehen) });
  const ohneDatum = nachWert(offenAlle.filter(c => !c.erwartetAm));
  if (ohneDatum.length) hebel.push({ art: 'datum_setzen', satz: `${ohneDatum.length} offene${ohneDatum.length === 1 ? 'r Deal' : ' Deals'} ohne erwartetes Abschlussdatum — Datum setzen, sonst zählen sie in keiner Prognose`, deals: ohneDatum.slice(0, 5).map(c => c.id), wert: summe(ohneDatum) });
  // Ist das Ziel erreicht, braucht es keine Hebel für die Lücke — nur Datenpflege bleibt sinnvoll.
  const hebelWahl = urteil === 'geschafft' || urteil === 'auf_kurs' ? hebel.filter(h => h.art === 'datum_setzen' || h.art === 'neu_einschaetzen') : hebel;
  // 23.12.: reicht selbst der beste Fall nicht (oder nur knapp), braucht es NEUE Pipeline — gerechnet nur aus den Daten, sonst kein Hebel.
  if ((urteil === 'luecke' || urteil === 'knapp') && luecke) {
    const b = dealBasis(chancen, heute);
    const n = noetigeDeals(luecke, b);
    if (n !== null) {
      const neu: PrognoseHebel = { art: 'neue_pipeline', satz: `${n} neue${n === 1 ? 'r Deal' : ' Deals'} nötig, um die Lücke zu schließen (Win Rate ${b.quote} %, Ø-Deal aus ${b.gewonnen} Gewinnen der letzten ${WIN_RATE.tage} Tage)`, deals: [], wert: luecke };
      return { art, ...z, gewonnen, gewonnenAnzahl: gewonnenListe.length, offen, gewichtet, offenAnzahl: offenListe.length, erwartet, bestCase, ziel, luecke, urteil, hebel: [...hebelWahl.slice(0, 2), neu] };
    }
  }

  return { art, ...z, gewonnen, gewonnenAnzahl: gewonnenListe.length, offen, gewichtet, offenAnzahl: offenListe.length, erwartet, bestCase, ziel, luecke, urteil, hebel: hebelWahl.slice(0, 3) };
}

/** Der Antwortsatz auf „Schaffen wir den Monat?“ — eigene Worte, Beträge kommen erst zur Laufzeit aus dem Bestand. */
export function prognoseSatz(p: ZeitraumPrognose, eur: (n: number) => string): string {
  const wann = p.art === 'monat' ? 'den Monat' : 'das Quartal';
  const basis = `gewonnen ${eur(p.gewonnen)} + gewichtet offen ${eur(p.gewichtet)} = erwartet ${eur(p.erwartet)}`;
  switch (p.urteil) {
    case 'ohne_ziel': return `Kein Vertriebsziel eingetragen — ${basis} (wenn alle offenen gewinnen: ${eur(p.bestCase)}). Ziel setzen: vertriebsziel_setzen (umsatzNeuMonat).`;
    case 'geschafft': return `Ziel für ${wann} ist schon erreicht: ${eur(p.gewonnen)} gewonnen von ${eur(p.ziel!)}.`;
    case 'auf_kurs': return `Auf Kurs für ${wann}: ${basis} gegen Ziel ${eur(p.ziel!)}.`;
    case 'knapp': return `Knapp: ${basis} gegen Ziel ${eur(p.ziel!)} — Lücke ${eur(p.luecke!)}; erreichbar nur, wenn fast alle offenen Deals im Zeitraum gewinnen (${eur(p.bestCase)}).`;
    default: return `Nach heutigem Stand nicht: ${basis} gegen Ziel ${eur(p.ziel!)} — Lücke ${eur(p.luecke!)}; selbst wenn alle offenen im Zeitraum gewinnen, reicht es nicht (${eur(p.bestCase)}).`;
  }
}

// ── Bedarf an Aktivitäten (23.12.; „Wie viele Termine brauche ich diese Woche fürs Ziel?“) ───────────────────────────────────────────
// Nötige neue Deals (s. o.) → Gespräche (Verhältnis echte Gespräche ÷ neu angelegte Deals) → Anrufe (Anrufe ÷ echte Gespräche), alles aus den
// eigenen Daten im Fenster der Win Rate, verteilt auf die restlichen Wochen des Zeitraums und gegen das Vertriebsziel `gespraecheWoche`.
// Ohne Ziel bzw. ohne genug Daten sagt die Rechnung das ehrlich (`stand`, `fehlt`) — sie setzt nie eine Annahme ein.

type AktKurz = { art: string; ergebnis?: string; von?: string; am: string };
export interface PipelineBedarf {
  stand: 'ohne_ziel' | 'reicht' | 'zu_wenig_daten' | 'bedarf';
  luecke: number | null; dealWert: number | null; winRate: number | null; deals: number | null;
  gespraecheJeDeal: number | null; anrufeJeGespraech: number | null;
  gespraeche: number | null; anrufe: number | null;
  /** Restliche Wochen im Zeitraum (mindestens 1). */
  wochen: number; gespraecheJeWoche: number | null; anrufeJeWoche: number | null;
  zielGespraecheWoche: number | null;
  /** Welche Grundlage fehlt — feste Sätze, keine Namen. */
  fehlt: string[];
}

const rund1 = (n: number) => Math.round(n * 10) / 10;

/** Der Bedarf an neuen Deals, Gesprächen und Anrufen für die Lücke der Prognose. Rein. */
export function pipelineBedarf(p: ZeitraumPrognose, chancen: readonly Chance[], kontakte: readonly { aktivitaeten?: readonly AktKurz[] }[], heute: string, o: { gespraecheWoche?: number | null } = {}): PipelineBedarf {
  const tageRest = Math.max(1, Math.round((Date.parse(`${p.bis}T12:00:00Z`) - Date.parse(`${heute}T12:00:00Z`)) / 86_400_000) + 1);
  const wochen = Math.max(1, Math.ceil(tageRest / 7));
  const zielW = typeof o.gespraecheWoche === 'number' && o.gespraecheWoche > 0 ? o.gespraecheWoche : null;
  const leer: PipelineBedarf = { stand: 'ohne_ziel', luecke: p.luecke, dealWert: null, winRate: null, deals: null, gespraecheJeDeal: null, anrufeJeGespraech: null, gespraeche: null, anrufe: null, wochen, gespraecheJeWoche: null, anrufeJeWoche: null, zielGespraecheWoche: zielW, fehlt: [] };
  if (p.ziel === null) return { ...leer, fehlt: ['kein Vertriebsziel „Umsatz neu je Monat“ eingetragen'] };
  if (!p.luecke) return { ...leer, stand: 'reicht' };
  const b = dealBasis(chancen, heute);
  const fehlt: string[] = [];
  if (b.wert === null) fehlt.push(`weniger als ${BEDARF.mindestGewonnen} gewonnene Deals mit Wert in den letzten ${WIN_RATE.tage} Tagen (Ø-Deal unbekannt)`);
  if (b.quote === null) fehlt.push(`weniger als ${WIN_RATE.mindestens} entschiedene Deals in den letzten ${WIN_RATE.tage} Tagen (Win Rate unbekannt)`);
  const deals = noetigeDeals(p.luecke, b);
  const ab = tagPlus(heute, -WIN_RATE.tage);
  const neueDeals = chancen.filter(c => tagVon(c.angelegt) >= ab).length;
  let gespraeche = 0, anrufe = 0;
  for (const k of kontakte) for (const a of k.aktivitaeten ?? []) {
    if (!a.am || tagVon(a.am) < ab || a.von === 'system') continue;
    if (echtesGespraech(a as Parameters<typeof echtesGespraech>[0])) gespraeche++;
    if (a.art === 'anruf') anrufe++;
  }
  const gJeDeal = neueDeals >= BEDARF.mindestDeals && gespraeche > 0 ? rund1(gespraeche / neueDeals) : null;
  const aJeG = gespraeche >= BEDARF.mindestGespraeche && anrufe > 0 ? rund1(anrufe / gespraeche) : null;
  if (gJeDeal === null) fehlt.push(`zu wenig neue Deals bzw. Gespräche in den letzten ${WIN_RATE.tage} Tagen (Gespräche je Deal unbekannt)`);
  const g = deals !== null && gJeDeal !== null ? Math.ceil(deals * gJeDeal) : null;
  const an = g !== null && aJeG !== null ? Math.ceil(g * aJeG) : null;
  return {
    stand: deals === null ? 'zu_wenig_daten' : 'bedarf', luecke: p.luecke, dealWert: b.wert, winRate: b.quote, deals, gespraecheJeDeal: gJeDeal, anrufeJeGespraech: aJeG,
    gespraeche: g, anrufe: an, wochen, gespraecheJeWoche: g !== null ? Math.ceil(g / wochen) : null, anrufeJeWoche: an !== null ? Math.ceil(an / wochen) : null, zielGespraecheWoche: zielW, fehlt,
  };
}

/** Der Satz zum Bedarf — eigene Worte, Zahlen nur aus der Rechnung. Rein. */
export function bedarfSatz(b: PipelineBedarf, eur: (n: number) => string): string {
  if (b.stand === 'ohne_ziel') return 'Bedarf: nicht rechenbar — kein Vertriebsziel eingetragen (vertriebsziel_setzen, umsatzNeuMonat). Ich nenne keine geschätzte Zahl.';
  if (b.stand === 'reicht') return 'Bedarf: keine neue Pipeline nötig — die erwarteten Abschlüsse decken das Ziel.';
  if (b.stand === 'zu_wenig_daten') return `Bedarf: nicht rechenbar — zu wenig Daten: ${b.fehlt.join(' · ')}. Ich nenne keine geschätzte Zahl.`;
  const teile = [`Bedarf für die Lücke ${eur(b.luecke ?? 0)}: ${b.deals} neue Deals (Ø-Deal ${eur(b.dealWert ?? 0)}, Win Rate ${b.winRate} %)`];
  if (b.gespraeche !== null) teile.push(`≈ ${b.gespraeche} Gespräche/Termine (${b.gespraecheJeDeal} je Deal) — ${b.gespraecheJeWoche} je Woche in den restlichen ${b.wochen} ${b.wochen === 1 ? 'Woche' : 'Wochen'}${b.zielGespraecheWoche ? ` gegen Vertriebsziel ${b.zielGespraecheWoche} je Woche${(b.gespraecheJeWoche ?? 0) > b.zielGespraecheWoche ? ' (darüber)' : ' (darin)'}` : ' (kein Wochenziel für Gespräche eingetragen)'}`);
  if (b.anrufe !== null) teile.push(`≈ ${b.anrufe} Anrufe (${b.anrufeJeGespraech} je Gespräch) — ${b.anrufeJeWoche} je Woche`);
  if (b.fehlt.length) teile.push(`nicht rechenbar: ${b.fehlt.join(' · ')}`);
  return teile.join(' · ');
}
