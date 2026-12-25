// ─── Glocke: Hinweis-Budget und „Weniger davon“ (25.12., Bewertung „Manni von selbst 7/10“) — rein, Server UND Browser ─────────────────────
// Manni meldet sich von selbst (Morgen-Runde, Vertriebs-Assistenten, neuer Lead, Meeting-Protokoll). Damit das nicht zum Rauschen wird:
//   · Tagesbudget je Person: höchstens `budget` (Vorgabe `HINWEIS_BUDGET_VORGABE`) nicht-dringende Hinweise am Berliner Tag stehen einzeln in
//     der Glocke; Dringendes (`dringend`) zählt nicht mit und kommt immer einzeln.
//   · „Weniger davon“ je Hinweis-Art: die Person setzt es aus der Glocke heraus; solche Hinweise kommen nur noch gesammelt.
//   · Nichts wird still verworfen: was über dem Budget liegt oder „weniger“ ist, wird gespeichert (`gesammelt` = Tag) und in der Sicht je Tag
//     zu EINER Meldung „+N weitere Hinweise“ gefaltet (`hinweiseFalten`, aufklappbar wie die Sammlung „aus der freien Zeit“). Gesammeltes geht
//     nie an Telegram oder Push.
// Welche Meldung ein Hinweis ist, sagt allein der Aufrufer über `MeldungEingabe.hinweis` (eine Art aus `HINWEIS_ARTEN`) — alle anderen Meldungen
// (Zuweisungen, Fristen, Wächter, die man selbst bestellt hat …) laufen wie bisher.

export const HINWEIS_ARTEN = ['runde', 'vertrieb', 'lead', 'meeting'] as const;
export type HinweisArt = (typeof HINWEIS_ARTEN)[number];
export const istHinweisArt = (v: unknown): v is HinweisArt => (HINWEIS_ARTEN as readonly unknown[]).includes(v);

/** Wörter für die Glocke (Knopf „Weniger davon“, Einstellungen). */
export const HINWEIS_LABEL: Readonly<Record<HinweisArt, string>> = {
  runde: 'Morgen-Runde von Manni',
  vertrieb: 'Vertriebs-Hinweise',
  lead: 'Neue Leads',
  meeting: 'Protokolle zum Auswerten',
};

export const HINWEIS_BUDGET_VORGABE = 3;
export const HINWEIS_BUDGET_MAX = 20;

export interface HinweisEinstellungen {
  /** Nicht-dringende Hinweise je Tag einzeln (0 = alle gesammelt). Ohne Feld: Vorgabe. */
  budget?: number;
  /** Hinweis-Arten, die nur gesammelt kommen. */
  weniger?: HinweisArt[];
}

/** Tolerant lesen — ohne gültige Angaben `undefined` (der Bestand bleibt dann bit-gleich). */
export function hinweisEinstellungenSaeubern(roh: unknown): HinweisEinstellungen | undefined {
  if (!roh || typeof roh !== 'object') return undefined;
  const o = roh as { budget?: unknown; weniger?: unknown };
  const budget = typeof o.budget === 'number' && Number.isInteger(o.budget) && o.budget >= 0 && o.budget <= HINWEIS_BUDGET_MAX ? o.budget : undefined;
  const weniger = Array.isArray(o.weniger) ? [...new Set(o.weniger.filter(istHinweisArt))] : [];
  if (budget === undefined && !weniger.length) return undefined;
  return { ...(budget !== undefined ? { budget } : {}), ...(weniger.length ? { weniger } : {}) };
}

export const budgetVon = (e?: HinweisEinstellungen) => e?.budget ?? HINWEIS_BUDGET_VORGABE;

/** Eine Änderung aus der Glocke anwenden (rein): „weniger“ an/aus je Art, Budget setzen (null = Vorgabe). */
export function hinweisEinstellungAendern(alt: HinweisEinstellungen | undefined, aenderung: { weniger?: { art: HinweisArt; an: boolean }; budget?: number | null }): HinweisEinstellungen | undefined {
  const weniger = new Set(alt?.weniger ?? []);
  if (aenderung.weniger) { if (aenderung.weniger.an) weniger.add(aenderung.weniger.art); else weniger.delete(aenderung.weniger.art); }
  const budget = aenderung.budget === null ? undefined : aenderung.budget !== undefined ? aenderung.budget : alt?.budget;
  return hinweisEinstellungenSaeubern({ budget, weniger: HINWEIS_ARTEN.filter(a => weniger.has(a)) });
}

/** Was die Regel über einen Eintrag wissen muss. */
export interface HinweisEintrag {
  id: string;
  art: string;
  am: string;
  gelesen?: boolean;
  bezug?: { art: string; id: string };
  hinweis?: HinweisArt;
  dringend?: true;
  /** Berliner Tag, an dem der Hinweis gesammelt statt einzeln abgelegt wurde. */
  gesammelt?: string;
}

const schluessel = (e: Pick<HinweisEintrag, 'art' | 'bezug'>) => (e.bezug ? `${e.art}|${e.bezug.art}:${e.bezug.id}` : null);

/**
 * Einzeln oder gesammelt? (rein) — `null` = einzeln, sonst der Tag (`gesammelt`). Dringendes und Nicht-Hinweise immer einzeln. „Weniger“ →
 * gesammelt. Ersetzt der neue Hinweis einen ungelesenen EINZELN stehenden derselben Art + Bezug (die Glocke hält je Bezug einen), bleibt er
 * einzeln — er verbraucht kein neues Budget. Sonst zählt, was heute schon einzeln dasteht (ohne den, den er ersetzt).
 */
export function hinweisEinordnen(bestehend: readonly HinweisEintrag[], neu: Pick<HinweisEintrag, 'art' | 'bezug' | 'hinweis' | 'dringend'>, heute: string, tagVon: (iso: string) => string, e?: HinweisEinstellungen): string | null {
  if (!neu.hinweis || neu.dringend) return null;
  if (e?.weniger?.includes(neu.hinweis)) return heute;
  const k = schluessel(neu);
  const ersetzt = k ? bestehend.find(x => !x.gelesen && schluessel(x) === k) : undefined;
  if (ersetzt && !ersetzt.gesammelt) return null;
  const heuteEinzeln = bestehend.filter(x => x !== ersetzt && x.hinweis && !x.dringend && !x.gesammelt && tagVon(x.am) === heute).length;
  return heuteEinzeln >= budgetVon(e) ? heute : null;
}

/** Kennung der gefalteten Meldung eines Tages. */
export const hinweiseId = (tag: string) => `hinweise:${tag}`;

/**
 * Gesammelte Hinweise je Tag zu EINER Meldung falten (rein): „+N weitere Hinweise“, `enthalten` = die Hinweise (neueste zuerst), gelesen nur,
 * wenn alle darin gelesen sind; sie zählt an der Glocke als eine. `gruppen` löst „gelesen“ der Faltung auf die Hinweise darin auf.
 */
export function hinweiseFalten<M extends HinweisEintrag & { titel: string; link: string }>(liste: readonly M[], baue: (tag: string, drin: M[]) => M): { meldungen: M[]; gruppen: Map<string, string[]> } {
  const jeTag = new Map<string, M[]>();
  const raus: M[] = [];
  for (const m of liste) {
    if (!m.gesammelt) { raus.push(m); continue; }
    jeTag.set(m.gesammelt, [...(jeTag.get(m.gesammelt) ?? []), m]);
  }
  const gruppen = new Map<string, string[]>();
  for (const [tag, drin] of jeTag) {
    const sortiert = [...drin].sort((a, b) => (a.am < b.am ? 1 : a.am > b.am ? -1 : 0));
    raus.push(baue(tag, sortiert));
    gruppen.set(hinweiseId(tag), sortiert.map(m => m.id));
  }
  return { meldungen: raus, gruppen };
}

export const hinweiseTitel = (n: number) => `+${n} weitere${n === 1 ? 'r' : ''} Hinweis${n === 1 ? '' : 'e'} von Manni`;
