// ─── Vision Control › Zusammenhänge (22.12., MANNI_5X_PLAN.md › A2) ────────────────────────────────────────────────────────────────────
// Rein, client- und serversicher. „Zeig mir alles zu <Firma/Kontakt/Deal>“, „Mach den Deal … mit Angebot und letzter Mail auf“: Manni öffnet 2–4
// ZUSAMMENGEHÖRENDE Ansichten nebeneinander — das Hauptobjekt links, die Bezüge rechts, verbunden durch einen Lichtfaden.
//
// Diese Datei entscheidet nur, WELCHE Bezüge eines Datensatzes auf die Bühne kommen (`zusammenhangWaehlen`) und wie ein Satz zerlegt wird
// (`zusammenhangWunsch`). Das Netz (`ZNetz`) baut allein der Server (lib/manni/zusammenhang-server.ts) — und zwar NUR aus Datensätzen, die die Person
// in der Sicht sehen darf (dieselben Leser wie `ansicht_zeigen`; Art.-18-Kontakte und alles, was an ihnen hängt, fehlen ganz). Was nicht im Netz
// steht, kann hier nie gewählt werden: ein Verweis auf eine unbekannte Kennung fällt still weg.
//
// Regeln:
//   · höchstens vier Ansichten (`ZUSAMMENHANG_MAX`): das Hauptobjekt + bis zu drei Bezüge; der Rest zählt als „+n weitere“ (`mehr`)
//   · gewünschte Arten zuerst („mit Angebot und letzter Mail“), dann je Art EINER nach der festen Rangfolge des Hauptobjekts (Vielfalt vor Menge),
//     erst danach ein zweiter derselben Art
//   · innerhalb einer Art: offene Deals vor geschlossenen, aktive Mandate zuerst, jüngstes Angebot/Gespräch zuerst, der nächste Termin (sonst der letzte)
//   · nur Business — Markttraktion gibt es in der Sicht Privat nicht (`zusammenhangInSicht`)

export type ZArt = 'kontakt' | 'firma' | 'deal' | 'angebot' | 'mandat' | 'fall' | 'gespraech' | 'termin';
export const ZUSAMMENHANG_ARTEN: readonly ZArt[] = ['kontakt', 'firma', 'deal', 'angebot', 'mandat', 'fall', 'gespraech', 'termin'];
export const istZArt = (a: unknown): a is ZArt => typeof a === 'string' && (ZUSAMMENHANG_ARTEN as readonly string[]).includes(a);

/** Höchstens so viele Ansichten zugleich (Hauptobjekt eingerechnet) — wie das Raster der Bühne. */
export const ZUSAMMENHANG_MAX = 4;

/** Zusammenhänge gibt es nur im Business (alle Arten hängen an der Markttraktion; Termine/Gespräche nur mit Bezug in die Kartei). */
export const zusammenhangInSicht = (sicht: unknown): sicht is 'business' => sicht === 'business';

/** Das Netz der SICHTBAREN Datensätze — nur Kennungen und das, was die Reihenfolge braucht (kein Name, kein Text). */
export interface ZNetz {
  kontakte: readonly { id: string; firmaId?: string }[];
  firmen: readonly { id: string }[];
  deals: readonly { id: string; kontaktIds: readonly string[]; firmaId?: string; stufe?: string; geaendert?: string }[];
  angebote: readonly { id: string; kontaktId?: string; firmaId?: string; dealId?: string; mandatId?: string; status?: string; geaendert?: string }[];
  mandate: readonly { id: string; kontaktIds: readonly string[]; firmaId?: string; chanceId?: string; status?: string; geaendert?: string }[];
  /** Mandate mit Lieferung (Fulfillment) — Kennung = Mandat. */
  faelle: readonly string[];
  /** Gespräche der Inbox mit Zuordnung — Kennung neutral (`ig-…`), `am` = letzte Nachricht. */
  gespraeche: readonly { kennung: string; kontaktId?: string; firmaId?: string; dealId?: string; am?: string }[];
  /** Termine mit Bezug (Kalender › Bezug) — `kontaktIds` = Bezug-Kontakt und Gäste aus der Kartei. */
  termine: readonly { kennung: string; tag?: string; kontaktIds: readonly string[]; firmaId?: string; dealId?: string; mandatId?: string }[];
}

export interface ZZiel { art: ZArt; kennung: string }
export interface ZWahl {
  /** Das Hauptobjekt zuerst, dann die gewählten Bezüge in Reihenfolge der Anzeige (links → rechts/oben → unten). */
  ziele: ZZiel[];
  /** Bezüge, die es gibt, aber nicht mehr auf die Bühne passen. */
  mehr: number;
  /** Zahl der gefundenen Bezüge je Art (ohne Hauptobjekt). */
  je: Partial<Record<ZArt, number>>;
}

/** Rangfolge der Bezug-Arten je Hauptobjekt — was zu einem Deal zuerst gehört, ist etwas anderes als zu einer Firma. */
export const RANG: Readonly<Record<ZArt, readonly ZArt[]>> = {
  kontakt: ['deal', 'angebot', 'gespraech', 'termin', 'firma', 'mandat'],
  firma: ['deal', 'kontakt', 'angebot', 'mandat', 'gespraech', 'termin'],
  deal: ['angebot', 'gespraech', 'kontakt', 'termin', 'firma', 'mandat'],
  angebot: ['deal', 'kontakt', 'gespraech', 'firma', 'mandat', 'termin'],
  mandat: ['fall', 'kontakt', 'angebot', 'termin', 'firma', 'gespraech', 'deal'],
  fall: ['mandat', 'kontakt', 'termin', 'firma', 'angebot', 'gespraech'],
  termin: ['kontakt', 'deal', 'mandat', 'firma', 'angebot', 'gespraech'],
  gespraech: ['kontakt', 'deal', 'angebot', 'firma', 'termin', 'mandat'],
};

const GESCHLOSSEN = new Set(['gewonnen', 'verloren', 'geparkt']);
const ab = (a?: string, b?: string) => String(b ?? '').localeCompare(String(a ?? '')); // jüngstes zuerst
const voll = (x: string | undefined): x is string => typeof x === 'string' && x.length > 0;

/** Die Bezüge eines Datensatzes je Art — sortiert, ohne das Hauptobjekt selbst. `null`: das Hauptobjekt steht nicht im Netz (nicht sichtbar). */
export function bezuegeVon(netz: ZNetz, start: ZZiel, heute: string): Record<ZArt, string[]> | null {
  const kontakt = new Map(netz.kontakte.map(k => [k.id, k]));
  const firma = new Set(netz.firmen.map(f => f.id));
  const deal = new Map(netz.deals.map(d => [d.id, d]));
  const angebot = new Map(netz.angebote.map(a => [a.id, a]));
  const mandat = new Map(netz.mandate.map(m => [m.id, m]));
  const gespraech = new Map(netz.gespraeche.map(g => [g.kennung, g]));
  const termin = new Map(netz.termine.map(t => [t.kennung, t]));
  const fall = new Set(netz.faelle);
  const da: Record<ZArt, (id: string) => boolean> = {
    kontakt: id => kontakt.has(id), firma: id => firma.has(id), deal: id => deal.has(id), angebot: id => angebot.has(id),
    mandat: id => mandat.has(id), fall: id => fall.has(id) && mandat.has(id), gespraech: id => gespraech.has(id), termin: id => termin.has(id),
  };
  if (!da[start.art](start.kennung)) return null;

  const K = new Set<string>(), F = new Set<string>(), D = new Set<string>(), A = new Set<string>(), M = new Set<string>();
  const add = (s: Set<string>, ...ids: (string | undefined)[]) => { for (const i of ids) if (voll(i)) s.add(i); };
  // 1) Was das Hauptobjekt selbst nennt.
  switch (start.art) {
    case 'kontakt': add(K, start.kennung); add(F, kontakt.get(start.kennung)?.firmaId); break;
    case 'firma': add(F, start.kennung); break;
    case 'deal': { const d = deal.get(start.kennung)!; add(D, d.id); add(K, ...d.kontaktIds); add(F, d.firmaId); break; }
    case 'angebot': { const a = angebot.get(start.kennung)!; add(A, a.id); add(D, a.dealId); add(K, a.kontaktId); add(F, a.firmaId); add(M, a.mandatId); break; }
    case 'mandat': case 'fall': { const m = mandat.get(start.kennung)!; add(M, m.id); add(K, ...m.kontaktIds); add(F, m.firmaId); add(D, m.chanceId); break; }
    case 'termin': { const t = termin.get(start.kennung)!; add(K, ...t.kontaktIds); add(F, t.firmaId); add(D, t.dealId); add(M, t.mandatId); break; }
    case 'gespraech': { const g = gespraech.get(start.kennung)!; add(K, g.kontaktId); add(F, g.firmaId); add(D, g.dealId); break; }
  }
  // 2) Breit nur bei Person und Firma: alle ihre Deals, Mandate, Angebote; die Firma bringt ihre Menschen mit.
  const breit = start.art === 'kontakt' || start.art === 'firma';
  if (start.art === 'firma') for (const k of netz.kontakte) if (k.firmaId === start.kennung) K.add(k.id);
  const anK = (ids: readonly (string | undefined)[]) => ids.some(i => voll(i) && K.has(i));
  if (breit || ((start.art === 'gespraech' || start.art === 'termin') && !D.size)) {
    for (const d of netz.deals) if (anK(d.kontaktIds) || (start.art === 'firma' && d.firmaId === start.kennung)) D.add(d.id);
  }
  for (const m of netz.mandate) {
    if ((voll(m.chanceId) && D.has(m.chanceId) && start.art !== 'angebot') || (breit && (anK(m.kontaktIds) || (start.art === 'firma' && m.firmaId === start.kennung)))) M.add(m.id);
  }
  for (const a of netz.angebote) {
    if ((voll(a.dealId) && D.has(a.dealId)) || (voll(a.mandatId) && M.has(a.mandatId) && start.art !== 'deal')
      || (breit && (anK([a.kontaktId]) || (start.art === 'firma' && a.firmaId === start.kennung)))) A.add(a.id);
  }
  const G = netz.gespraeche.filter(g => (voll(g.kontaktId) && K.has(g.kontaktId)) || (voll(g.dealId) && D.has(g.dealId))
    || (start.art === 'firma' && g.firmaId === start.kennung)).map(g => g.kennung);
  const T = netz.termine.filter(t => anK(t.kontaktIds) || (voll(t.dealId) && D.has(t.dealId)) || (voll(t.mandatId) && M.has(t.mandatId))
    || (start.art === 'firma' && t.firmaId === start.kennung)).map(t => t.kennung);

  // 3) Sortieren — nur Sichtbares, ohne das Hauptobjekt.
  const sichtbar = (art: ZArt, ids: Iterable<string>) => Array.from(new Set(ids)).filter(i => da[art](i) && !(art === start.art && i === start.kennung));
  const deals = sichtbar('deal', D).sort((x, y) => {
    const gx = GESCHLOSSEN.has(String(deal.get(x)?.stufe)) ? 1 : 0, gy = GESCHLOSSEN.has(String(deal.get(y)?.stufe)) ? 1 : 0;
    return gx - gy || ab(deal.get(x)?.geaendert, deal.get(y)?.geaendert);
  });
  const mandate = sichtbar('mandat', M).sort((x, y) => (mandat.get(x)?.status === 'aktiv' ? 0 : 1) - (mandat.get(y)?.status === 'aktiv' ? 0 : 1) || ab(mandat.get(x)?.geaendert, mandat.get(y)?.geaendert));
  const angebote = sichtbar('angebot', A).sort((x, y) => (angebot.get(x)?.status === 'ersetzt' ? 1 : 0) - (angebot.get(y)?.status === 'ersetzt' ? 1 : 0) || ab(angebot.get(x)?.geaendert, angebot.get(y)?.geaendert));
  const gespraeche = sichtbar('gespraech', G).sort((x, y) => ab(gespraech.get(x)?.am, gespraech.get(y)?.am));
  const termine = sichtbar('termin', T).sort((x, y) => {
    const tx = termin.get(x)?.tag ?? '', ty = termin.get(y)?.tag ?? '';
    const kx = tx >= heute ? 0 : 1, ky = ty >= heute ? 0 : 1;
    return kx - ky || (kx === 0 ? tx.localeCompare(ty) : ty.localeCompare(tx));
  });
  const faelle = start.art === 'fall' ? [] : sichtbar('fall', Array.from(M).concat(start.art === 'mandat' ? [start.kennung] : []).filter(i => fall.has(i)));
  return {
    kontakt: sichtbar('kontakt', K), firma: sichtbar('firma', F), deal: deals, angebot: angebote,
    mandat: start.art === 'fall' ? sichtbar('mandat', [start.kennung]) : mandate,
    fall: start.art === 'mandat' ? faelle.filter(i => i === start.kennung) : faelle, gespraech: gespraeche, termin: termine,
  };
}

/**
 * Welche Ansichten auf die Bühne kommen (rein): das Hauptobjekt + bis zu drei Bezüge. `wunsch` = ausdrücklich genannte Arten („mit Angebot und
 * letzter Mail“) — je Art der jüngste; ist davon etwas da, kommen NUR sie (der Rest zählt in `mehr`). Ohne Wunsch je Art einer nach `RANG`, dann ein
 * zweiter. `null`: das Hauptobjekt ist nicht sichtbar.
 */
export function zusammenhangWaehlen(netz: ZNetz, start: ZZiel, o: { heute: string; wunsch?: readonly ZArt[]; max?: number }): ZWahl | null {
  const b = bezuegeVon(netz, start, o.heute);
  if (!b) return null;
  const max = Math.max(1, Math.min(ZUSAMMENHANG_MAX, Math.floor(o.max ?? ZUSAMMENHANG_MAX)));
  const plaetze = max - 1;
  const gewaehlt: ZZiel[] = [];
  const genommen = new Map<ZArt, number>();
  const nimm = (art: ZArt) => {
    const i = genommen.get(art) ?? 0;
    const k = b[art][i];
    if (!k || gewaehlt.length >= plaetze) return false;
    gewaehlt.push({ art, kennung: k });
    genommen.set(art, i + 1);
    return true;
  };
  const wunsch = Array.from(new Set((o.wunsch ?? []).filter(istZArt)));
  for (const art of wunsch) nimm(art);
  // Hat die Person genau gesagt, was sie sehen will, und ist davon etwas da, bleibt es dabei — der Bildschirm bleibt klar, der Rest wird gezählt.
  const nurWunsch = wunsch.length > 0 && gewaehlt.length > 0;
  const rang = nurWunsch ? [] : RANG[start.art];
  for (const art of rang) if (!genommen.has(art)) nimm(art);
  // Zweite Runde: gewünschte Arten zuerst noch einmal, dann der Rang.
  for (let runde = 0; runde < 3 && gewaehlt.length < plaetze; runde++) {
    let neu = false;
    for (const art of nurWunsch ? [] : [...wunsch, ...rang]) if (nimm(art)) neu = true;
    if (!neu) break;
  }
  const je: Partial<Record<ZArt, number>> = {};
  let gesamt = 0;
  for (const art of ZUSAMMENHANG_ARTEN) { const n = b[art].length; if (n) { je[art] = n; gesamt += n; } }
  return { ziele: [start, ...gewaehlt], mehr: Math.max(0, gesamt - gewaehlt.length), je };
}

// ── Satz zerlegen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const norm = (s: string): string => s.toLowerCase()
  .replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
  .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();

/** Wörter für die Arten — normalisiert; „letzte Mail“ ist das jüngste Gespräch. */
const WORT: readonly [RegExp, ZArt][] = [
  [/^(?:kontakt|kontakte|person|ansprechpartner(?:in)?|akte)$/, 'kontakt'],
  [/^(?:firma|firmen|unternehmen|kunde|kunden|firmenakte)$/, 'firma'],
  [/^(?:deal|deals|chance|chancen|pipeline)$/, 'deal'],
  [/^(?:angebot|angebote|angebots)$/, 'angebot'],
  [/^(?:mandat|mandate|auftrag)$/, 'mandat'],
  [/^(?:lieferung|fulfillment|fall)$/, 'fall'],
  [/^(?:mail|mails|email|emails|e mail|nachricht|nachrichten|gespraech|gespraeche|inbox|korrespondenz)$/, 'gespraech'],
  [/^(?:termin|termine|meeting|meetings|treffen)$/, 'termin'],
];
const artVon = (w: string): ZArt | null => { const n = norm(w); for (const [r, a] of WORT) if (r.test(n)) return a; return null; };
/** Arten, die als Hauptobjekt taugen (eine Mail oder ein Termin wird über ihren Namen nicht gesucht). */
const HAUPT_ARTEN: readonly ZArt[] = ['kontakt', 'firma', 'deal', 'angebot', 'mandat', 'fall'];

export interface ZWunsch {
  /** Art des Hauptobjekts — fehlt sie („alles zu Beispiel GmbH“), sucht der Server unter Kontakt, Firma, Deal, Mandat. */
  art?: ZArt;
  /** Der Name, wie getippt (verglichen wird erst beim Suchen). */
  name: string;
  /** Ausdrücklich gewünschte Bezug-Arten in Reihenfolge. */
  wunsch: ZArt[];
}

const VERB = '(?:zeig(?:e)?(?:\\s+mir)?|oeffne|öffne|mach(?:e)?|hol(?:e)?(?:\\s+mir)?|bring(?:e)?(?:\\s+mir)?|leg(?:e)?(?:\\s+mir)?)';
const ARTIKEL = /^(?:die|den|das|dem|der|des|meine[nmrs]?|unsere[nmrs]?)\s+/i;

/**
 * Einen Zusammenhangs-Befehl zerlegen — `null`, wenn der Satz keiner ist. Erkannt werden (Groß/Klein egal, Satzzeichen am Ende egal):
 *   · „Zeig mir alles zu|über|von|rund um <Name>“, „Alles zu <Name>“, „Was haben wir alles zu <Name>?“
 *   · „Öffne|Zeig|Mach den Deal <Name> mit (dem) Angebot und (der) letzten Mail (auf)“
 *   · „<Art> <Name> mit allem|mit allen Bezügen|im Zusammenhang (öffnen)“
 * Ein Satz mit „mit“, dessen Teile keine Art-Wörter sind („öffne Kalender mit Termin“), ist KEIN Zusammenhang — dann gilt der bisherige Weg.
 */
export function zusammenhangWunsch(text: string): ZWunsch | null {
  const roh = String(text ?? '').replace(/[.!?]+\s*$/, '').replace(/\s+/g, ' ').trim().replace(/^bitte\s+/i, '').replace(/\s+bitte$/i, '');
  if (!roh || roh.length > 200) return null;
  // „alles zu X“
  const alles = new RegExp(`^(?:${VERB}\\s+)?(?:mir\\s+)?(?:was\\s+(?:haben|hast)\\s+(?:wir|du)\\s+)?alles\\s+(?:zu[rm]?|ueber|über|von|rund\\s+um|zum\\s+thema)\\s+(.+?)(?:\\s+(?:auf|an|haben\\s+wir|gibt\\s+es))?$`, 'i').exec(roh);
  if (alles) return teilAus(alles[1], []);
  // „<Verb> <Art> <Name> mit … (auf)“ bzw. „<Verb> <Art> <Name> im Zusammenhang“
  const mit = new RegExp(`^${VERB}\\s+(?:mir\\s+)?(.+?)\\s+(?:mit|samt|inklusive|inkl|plus)\\s+(.+?)(?:\\s+(?:auf|an|zusammen|nebeneinander|daneben))?$`, 'i').exec(roh)
    ?? new RegExp(`^(?:${VERB}\\s+)?(?:mir\\s+)?(.+?)\\s+(?:mit|samt)\\s+(.+?)\\s+(?:auf|oeffnen|öffnen|zeigen)$`, 'i').exec(roh);
  if (mit) {
    const rest = norm(mit[2]);
    if (/^(?:allem|allen bezuegen|allen verknuepfungen|alles drum und dran|drum und dran|zusammenhang|allen zusammenhaengen)$/.test(rest)) {
      const t = teilAus(mit[1], []);
      return t && t.art ? t : null;
    }
    const wunsch: ZArt[] = [];
    for (const stueck of rest.split(/\s*(?:\bund\b|\bsowie\b|\bplus\b|,)\s*/).filter(Boolean)) {
      const worte = stueck.replace(/^(?:dem|der|den|die|das|seinem|seiner|seinen|ihrem|ihrer|ihren)\s+/, '').replace(/^(?:letzten?|letzter|neuesten?|naechsten?|aktuellen?|offenen?)\s+/, '').trim();
      const a = artVon(worte);
      if (!a) return null; // ein Teil ohne Art-Wort → kein Zusammenhang
      if (!wunsch.includes(a)) wunsch.push(a);
    }
    if (!wunsch.length) return null;
    const t = teilAus(mit[1], wunsch);
    return t && t.art ? t : null;
  }
  const zus = new RegExp(`^(?:${VERB}\\s+)?(?:mir\\s+)?(.+?)\\s+im\\s+zusammenhang$`, 'i').exec(roh);
  if (zus) { const t = teilAus(zus[1], []); return t && t.art ? t : null; }
  return null;
}

function teilAus(stueck: string, wunsch: ZArt[]): ZWunsch | null {
  const ohne = stueck.trim().replace(ARTIKEL, '').replace(/^[„"'“]+|[“"'”]+$/g, '').trim();
  if (!ohne) return null;
  const leer = ohne.indexOf(' ');
  const art = leer > 0 ? artVon(ohne.slice(0, leer)) : null;
  if (art && HAUPT_ARTEN.includes(art)) {
    const name = ohne.slice(leer + 1).replace(/^(?:von|zu|zum|zur|namens|fuer|für)\s+/i, '').replace(/^[„"'“]+|[“"'”]+$/g, '').trim();
    return name.length >= 2 ? { art, name, wunsch: wunsch.filter(w => w !== art) } : null;
  }
  if (artVon(ohne)) return null; // nur ein Art-Wort („alles zu Deals“) — das ist eine Liste, kein Datensatz
  return ohne.length >= 2 ? { name: ohne, wunsch } : null;
}

// ── Antwort ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Der Satz zur geöffneten Gruppe — nur Art-Namen und Zahlen (nie ein Titel; die stehen in den Kopfzeilen der Fenster). */
export function zusammenhangSatz(neutral: readonly string[], mehr: number): string {
  if (!neutral.length) return '';
  const [haupt, ...rest] = neutral;
  const bezug = rest.length ? ` mit ${rest.length === 1 ? rest[0] : `${rest.slice(0, -1).join(', ')} und ${rest[rest.length - 1]}`}` : ' — dazu gibt es keine weiteren Bezüge';
  return `Geöffnet: ${haupt}${bezug}.${mehr > 0 ? ` +${mehr} weitere — sag, welche du sehen willst.` : ''}`;
}
