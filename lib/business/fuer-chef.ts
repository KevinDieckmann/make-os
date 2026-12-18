// ─── Business-Index für den Head of Finance und Manni (25.09.) ─────────────
// Kevin: „tiefer verankern — Manni & Head of Finance“. Der Head of Finance
// arbeitet mit denselben Kennzahlen wie das Cockpit und warnt, wenn eine rot
// ist oder der Monatsabschluss fehlt. Manni beantwortet Fragen dazu.

import { localDay } from '@/lib/zeit';
import { SCOPES, SAEULEN, SAEULEN_TEXT, KENNZAHL, type Scope } from './register';
import { ladeRoh, bestandFuer, businessSchreibStand } from './speicher';
import { berechne, type BusinessIndex, type KennzahlStand } from './index';
import { schwellenText } from './text';
import { indexStatus } from '@/lib/kennzahlen/kern';
import { BUSINESS_GESELLSCHAFTEN, finanzOrtName } from '@/lib/einheiten';
import { RUNWAY_ERKLAERUNG } from '@/lib/finanzen/runway';

/** Säulen „nur mit Messung“ (Kapazität, Fulfillment): ohne Messung keine Messlücken (Prüf-Fund 11.10.). */
const NUR_MIT_MESSUNG: ReadonlySet<string> = new Set(SAEULEN.filter(s => s.nurMitMessung).map(s => s.id));

export interface ChefHinweis { schwere: 'hoch' | 'mittel' | 'niedrig'; bereich: 'business' | 'daten'; text: string; quelle: string }

let zwischen: { t: number; tag: string; stand: number; alle: Record<Scope, BusinessIndex>; abschlussFehlt: { firma: string; monat: string }[] } | null = null;

/** Alle Sichten (Gesamt + die Business-Gesellschaften, ohne Schnappschuss; seit 05.10. ohne die Selbstständigkeit) — eine Minute zwischengespeichert. */
export async function sichtenFuerChef(heute = localDay()) {
  if (zwischen && zwischen.tag === heute && zwischen.stand === businessSchreibStand() && Date.now() - zwischen.t < 60_000) return zwischen;
  const roh = await ladeRoh(heute);
  const alle = Object.fromEntries(SCOPES.map(s => [s.id, berechne(bestandFuer(roh, s.id))])) as Record<Scope, BusinessIndex>;
  // Der letzte volle Monat: fehlt sein Abschluss (und für Consulting auch die Grundlage)?
  const d = new Date(`${heute}T12:00:00`); d.setDate(1); d.setMonth(d.getMonth() - 1);
  const vormonat = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  // Die MAKE Innovation GmbH wird erst angemahnt, wenn sie überhaupt Abschlüsse führt (wie die Gesamtsicht, messen.ts).
  const pflicht = BUSINESS_GESELLSCHAFTEN.filter(f => f !== 'ug' || roh.abschluesse.some(a => a.firma === 'ug'));
  const abschlussFehlt = pflicht
    .filter(f => !roh.abschluesse.some(a => a.firma === f && a.monat === vormonat) && !(f === 'kdc' && roh.grundlageMonate.some(m => m.monat === vormonat)))
    .map(firma => ({ firma, monat: vormonat }));
  zwischen = { t: Date.now(), tag: heute, stand: businessSchreibStand(), alle, abschlussFehlt };
  return zwischen;
}

const FIRMA: Record<string, string> = { gesamt: 'Gesamt', ...Object.fromEntries(BUSINESS_GESELLSCHAFTEN.map(g => [g, finanzOrtName(g)])) };
const kurz = (k: KennzahlStand) => ({ kennzahl: k.label, wert: k.anzeige, ampel: k.ampel, schwellen: schwellenText(k), quelle: k.quelle });

/** Der Block im Datenpaket des Head of Finance + seine Hinweise. */
export async function businessFuerChef(heute = localDay()): Promise<{ block: Record<string, unknown>; hinweise: ChefHinweis[] }> {
  const { alle, abschlussFehlt } = await sichtenFuerChef(heute);
  const g = alle.gesamt;
  const hinweise: ChefHinweis[] = [];
  for (const s of SCOPES) {
    const bi = alle[s.id];
    for (const saeule of bi.saeulen) for (const k of saeule.kennzahlen) {
      if (k.ampel !== 'rot') continue;
      // Finanzielle Gesundheit wiegt schwer (50 %), der Rest mittel.
      hinweise.push({ schwere: saeule.id === 'fh' ? 'hoch' : 'mittel', bereich: 'business', text: `Business-Index (${FIRMA[s.id]}): ${k.label} ist rot — ${k.anzeige} (${schwellenText(k)}). ${k.quelle}`, quelle: `business-index.${s.id}.${k.id}` });
    }
  }
  for (const f of abschlussFehlt) {
    hinweise.push({ schwere: 'niedrig', bereich: 'daten', text: `Monatsabschluss ${f.monat} für ${FIRMA[f.firma]} fehlt — er schließt Quick Ratio, Eigenkapitalquote, Personalquote und mehr (/os/finanzen?s=business#abschluss).`, quelle: 'business-index.abschluss' });
  }
  const block = {
    erklaerung: `Business-Index mit eigenen Zahlen: ${SAEULEN_TEXT}. Punkte je Kennzahl: rote Schwelle 20, grüne 100. Eine Säule zählt ab 40 % gemessener Kennzahlen.`,
    gesamt: { index: g.index, label: g.label, abdeckung_prozent: Math.round(g.abdeckung * 100), groesster_hebel: g.hebel?.label ?? null },
    je_firma: Object.fromEntries(BUSINESS_GESELLSCHAFTEN.map(f => [FIRMA[f], { index: alle[f].index, label: alle[f].label }])),
    saeulen: g.saeulen.map(s => ({ saeule: s.label, score: s.zuDuenn ? null : s.score, gemessen: `${s.kennzahlen.filter(k => k.gemessen).length}/${s.kennzahlen.length}` })),
    finanzielle_gesundheit: g.saeulen.find(s => s.id === 'fh')!.kennzahlen.filter(k => k.gemessen).map(kurz),
    rot: g.saeulen.flatMap(s => s.kennzahlen.filter(k => k.ampel === 'rot').map(kurz)),
    // Säulen „nur mit Messung“ (Kapazität, Fulfillment) ohne Messung sind keine Lücke — sie zählen dann gar nicht (wie im Kern).
    messluecken: g.saeulen.filter(s => !(NUR_MIT_MESSUNG.has(s.id) && (s.score == null || s.zuDuenn))).flatMap(s => s.kennzahlen.filter(k => !k.gemessen).map(k => ({ kennzahl: k.label, fehlt: k.quelle }))),
    monatsabschluss_fehlt: abschlussFehlt.map(f => `${FIRMA[f.firma]} ${f.monat}`),
  };
  return { block, hinweise };
}

/** Die Runway, wie das Cockpit sie zeigt (Business-Index Gesamt, `runway`) — Controlling und Head of Finance lesen genau diese Zahl. */
export interface RunwayDesIndex { anzeige: string; monate: number | null; keinVerbrauch: boolean; gemessen: boolean; ampel: string; quelle: string; erklaerung: string }

/** EINE Runway (17.10., Abnahme 3 · B1): aus dem Business-Index, Rechnung in lib/finanzen/runway.ts. */
export async function runwayDesIndex(heute = localDay()): Promise<RunwayDesIndex | null> {
  const { alle } = await sichtenFuerChef(heute);
  const k = alle.gesamt.saeulen.flatMap(s => s.kennzahlen).find(x => x.id === 'runway');
  if (!k) return null;
  const keinVerbrauch = k.gemessen && k.anzeige === 'kein Verbrauch';
  return {
    anzeige: k.gemessen && k.anzeige ? k.anzeige : '—', monate: k.gemessen && !keinVerbrauch ? k.wert : null, keinVerbrauch, gemessen: k.gemessen,
    ampel: k.ampel, quelle: k.quelle, erklaerung: RUNWAY_ERKLAERUNG,
  };
}

/** Text für Manni: der Index — oder eine Kennzahl im Detail. */
export async function businessText(sicht: Scope, kennzahl?: string, heute = localDay()): Promise<string> {
  const { alle } = await sichtenFuerChef(heute);
  const bi = alle[sicht];
  if (kennzahl) {
    const def = KENNZAHL[kennzahl];
    const k = bi.saeulen.flatMap(s => s.kennzahlen).find(x => x.id === kennzahl);
    if (!def) return `Unbekannte Kennzahl „${kennzahl}“.`;
    if (!k) return `${def.label} gibt es in der Sicht ${FIRMA[sicht]} nicht (nur gesamt).`;
    return k.gemessen
      ? `${k.label} (${FIRMA[sicht]}): ${k.anzeige} — ${k.ampel === 'gruen' ? 'grün' : k.ampel === 'gelb' ? 'gelb' : 'rot'} (${schwellenText(k)}${k.angepasst ? ', eigene Schwellen' : ''}). Formel: ${k.formel}. Gerechnet: ${k.quelle}. Cockpit: /os/finanzen?s=business${sicht !== 'gesamt' ? `&f=${sicht}` : ''}&k=${k.id}`
      : `${k.label} (${FIRMA[sicht]}) ist noch nicht messbar: ${k.quelle}.${k.pflegen ? ` So schließen: ${k.pflegen.text} (${k.pflegen.href}).` : ''}`;
  }
  const saeulen = bi.saeulen.map(s => `${s.label} ${s.zuDuenn ? '— (zu wenig Daten)' : s.score ?? '—'}`).join(' · ');
  const rot = bi.saeulen.flatMap(s => s.kennzahlen.filter(k => k.ampel === 'rot').map(k => `${k.label} ${k.anzeige}`));
  const gelb = bi.saeulen.flatMap(s => s.kennzahlen.filter(k => k.ampel === 'gelb').map(k => `${k.label} ${k.anzeige}`));
  // Derselbe Status wie in der Oberfläche (14.10., B1: indexStatus) — „Vorläufig“ statt „Noch keine Daten“, wenn schon gemessen ist.
  return `Business-Index ${FIRMA[sicht]}: ${bi.index ?? '—'} (${indexStatus(bi).titel}), ${Math.round(bi.abdeckung * 100)} % auf echten Daten. ${saeulen}.` +
    `${rot.length ? ` Rot: ${rot.join(', ')}.` : ' Nichts rot.'}${gelb.length ? ` Gelb: ${gelb.join(', ')}.` : ''}` +
    `${bi.hebel ? ` Größter Hebel: ${bi.hebel.label}.` : ''} ${bi.luecken} Messlücken. Cockpit: /os/finanzen?s=business${sicht !== 'gesamt' ? `&f=${sicht}` : ''}`;
}
