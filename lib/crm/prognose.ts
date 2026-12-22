// ─── Prognose je Zeitraum (22.12.; Manni „Schaffen wir den Monat?“) — rein ───────────────────────────────────────────────────────
// Gewichtete Pipeline des Monats bzw. Quartals gegen das Vertriebsziel. Bausteine wie überall: `gesamtwert`, `wahrscheinlichkeit` (eigene Quoten je Stufe
// der Instanz) und `OFFENE_STUFEN` aus lib/crm/pipeline.ts; das Ziel ist `crm.wertelisten.ziele.umsatzNeuMonat` (dieselbe Messlatte wie die Kennzahl
// „Neuumsatz gegen Ziel“ in lib/crm/kennzahlen.ts — Quartal = drei Monate). Ohne Ziel nur die Summen. Gezählt wird ein Deal im Zeitraum über sein
// erwartetes Abschlussdatum (`erwartetAm`), ein gewonnener über den Tag des Gewinns. Keine Namen, Firmen, Beträge im Code.

import { tagVon } from '@/lib/zeit';
import type { Chance, CrmBestand } from './typen';
import { OFFENE_STUFEN, gesamtwert, wahrscheinlichkeit } from './pipeline';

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
const gewonnenAm = (c: Chance) => tagVon(c.historie.filter(h => h.stufe === 'gewonnen').at(-1)?.am ?? c.geaendert ?? c.angelegt);

export interface PrognoseHebel { art: 'abschliessen' | 'datum_setzen' | 'vorziehen' | 'neu_einschaetzen'; satz: string; deals: string[]; wert: number }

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
