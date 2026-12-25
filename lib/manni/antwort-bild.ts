// ─── Manni zeigt statt erzählt (22.12., Paket A3 aus MANNI_5X_PLAN.md) — rein, client-sicher ─────────────────────────────────────────
// Werkzeuge mit Zahlen geben neben ihrem Text EIN schlankes Bild-Objekt zurück (`erfolg(text, { bild })`); die Gesprächs-Route nimmt es aus
// `lauf.ergebnis.daten.bild`, schickt es NUR durch `antwortBildAus` (diese Datei) und reicht höchstens EINES je Antwort an die Oberfläche
// (`bild` im Antwort-Körper). Die Zeichner in components/os/manni/AntwortBild.tsx rechnen nichts — Wörter, Wege und Sätze kommen von hier.
//
// Regeln (Wächter `tests/manni-antwort-bild.test.ts`):
//   · NIE Fremdtext: keine Titel, Namen, Firmen, Notizen, Termintitel. Erlaubt sind nur Zahlen, Tage, feste Kennungen (Deal `ch-…`) und
//     Schlüssel aus festen Listen dieser Datei — die Wörter dazu stehen hier im Code. Was nicht passt, fällt weg (lieber kein Bild als ein falsches).
//   · Art.-18-Kontakte kommen gar nicht vor: die Bauer nehmen nur Zahlen/Deal-Kennungen aus der Sicht der Person (`crmSicht`, Art. 18 fehlt dort).
//   · Grenzen: Trichter ≤ 8 Stufen, Ampel-Liste ≤ 5 Punkte (Rest gezählt), Zeitstrahl ≤ 14 Tage, Beträge 0 … 1e10.
//   · Rot nur bei echter Dringlichkeit: in der Ampel-Liste die roten Deals; eine Ziel-Lücke ist gelb, ein Rückgang im Vergleich gelb.
//   · 23.12. (Planen per Stimme): `liquiditaet` (Wochenstände, Rot nur unter null), `last` (Wochen belastbar gegen Bedarf, Rot nur „zu viel“),
//     `plan` (drei Ampeln Zeit · Geld · To-dos mit je einem Wert aus `PLAN_GRUND`), `weg` (Ziel → Meilensteine als Punkte, nur Kennungen,
//     Lage aus `LAGE_WORT` und Zahl offener Aufgaben — keine Titel; die zeigt die Bühne).
//   · 24.12. (Aufgaben je Firma): `firmen` — je Space (fest · Register-Gesellschaft `g-…` · Mandant `m-…`) nur Kennung und Zahlen (offen, überfällig,
//     7 Tage, kritisch, ohne Zuständige); Namen der festen Spaces aus `FESTE_SPACES`, sonst nur die Art („Gesellschaft“, „Kunde“). Rot nur bei Überfälligem.
// Neue Art = Typ + Bauer + Prüfung in `antwortBildAus` + Weg in `bildZiel` + Satz in `bildSatz` + Zeichner + Test.

import { WEG } from '@/lib/wege';
import { FESTE_SPACES, istSpaceId } from '@/lib/aufgaben/struktur';
import { lebenBildAus, lebenBildZiel, lebenBildTitel, lebenBildSatz, type LebenradBild } from './antwort-bild-leben';
import { ausblickBildAus, ausblickBildZiel, ausblickBildTitel, ausblickBildSatz, type AusblickBild } from './antwort-bild-ausblick';
import { GESUNDHEIT_BILD_ARTEN, gesundheitBildAus, gesundheitBildZiel, gesundheitBildTitel, gesundheitBildSatz, type GesundheitBild, type GesundheitBildArt } from './antwort-bild-gesundheit';

export const BILD_ARTEN = ['trichter', 'ampel', 'ziel', 'zeitstrahl', 'vergleich', 'liquiditaet', 'last', 'plan', 'weg', 'firmen'] as const;
export type BildArt = (typeof BILD_ARTEN)[number];

export const BILD_GRENZEN = { stufen: 8, punkte: 5, tage: 14, betrag: 1e10, anzahl: 1_000_000, wochen: 12, meilensteine: 8, stunden: 10_000, firmen: 8 } as const;

/** Überschrift je Art — fest im Code. */
export const BILD_TITEL: Readonly<Record<BildArt, string>> = {
  trichter: 'Pipeline nach Stufen',
  ampel: 'Deals in Gefahr',
  ziel: 'Prognose gegen Ziel',
  zeitstrahl: 'Termine',
  vergleich: 'Vorher und jetzt',
  liquiditaet: 'Liquidität je Woche',
  last: 'Last je Woche',
  plan: 'Passt der Plan?',
  weg: 'Weg zum Ziel',
  firmen: 'Aufgaben je Firma',
};

/** Stufen der Kapazität (lib/kapazitaet/modell.ts `stufeVon`) — Wörter fest. */
export const LAST_WORT: Readonly<Record<string, string>> = { leer: 'nichts geplant', gut: 'passt', eng: 'eng', ueber: 'zu viel' };
/** Lage eines Meilensteins auf dem Weg — Wörter fest (wie planung_lage: frei · wartet · überfällig, dazu erledigt). */
export const LAGE_WORT: Readonly<Record<string, string>> = { frei: 'frei', wartet: 'wartet', ueberfaellig: 'überfällig', erledigt: 'erledigt' };
/** Die drei Teile der Plan-Prüfung. */
export const PLAN_TEILE = ['zeit', 'geld', 'todos'] as const;
export type PlanTeil = (typeof PLAN_TEILE)[number];
export const PLAN_TEIL_WORT: Readonly<Record<PlanTeil, string>> = { zeit: 'Zeit', geld: 'Geld', todos: 'To-dos' };
/**
 * Gründe der Plan-Prüfung (lib/manni/plan-pruefen.ts) — je Grund Teil, Wort und Einheit des Werts. `ohne` = kein Wert (Zugang, Sperre, keine Daten).
 * Der Wert ist eine Zahl; Euro dürfen negativ sein (Tiefpunkt unter null).
 */
export const PLAN_GRUND: Readonly<Record<string, { teil: PlanTeil; wort: string; einheit: 'wochen' | 'euro' | 'anzahl' | 'kw' | 'ohne' }>> = {
  zeit_passt: { teil: 'zeit', wort: 'Wochen, alle passen', einheit: 'wochen' },
  zeit_eng: { teil: 'zeit', wort: 'Wochen eng', einheit: 'wochen' },
  zeit_eng_posten: { teil: 'zeit', wort: 'Posten eng', einheit: 'anzahl' },
  zeit_ueber: { teil: 'zeit', wort: 'Wochen zu viel', einheit: 'wochen' },
  zeit_nicht_machbar: { teil: 'zeit', wort: 'Posten nicht machbar', einheit: 'anzahl' },
  zeit_leer: { teil: 'zeit', wort: 'nichts geplant', einheit: 'ohne' },
  geld_tiefpunkt: { teil: 'geld', wort: 'tiefster Stand', einheit: 'euro' },
  geld_engpass: { teil: 'geld', wort: 'unter null ab KW', einheit: 'kw' },
  geld_luft: { teil: 'geld', wort: 'Luft pro Monat', einheit: 'euro' },
  geld_ohne_zugang: { teil: 'geld', wort: 'nicht für dein Konto', einheit: 'ohne' },
  geld_gesperrt: { teil: 'geld', wort: 'für Manni ausgeschaltet', einheit: 'ohne' },
  geld_ohne_daten: { teil: 'geld', wort: 'noch keine Zahlen', einheit: 'ohne' },
  todos_ueberfaellig: { teil: 'todos', wort: 'Meilensteine überfällig', einheit: 'anzahl' },
  todos_ohne_aufgaben: { teil: 'todos', wort: 'Meilensteine ohne Aufgaben', einheit: 'anzahl' },
  todos_offen: { teil: 'todos', wort: 'offene Aufgaben', einheit: 'anzahl' },
  todos_leer: { teil: 'todos', wort: 'keine offenen Meilensteine', einheit: 'ohne' },
};

/** Stufen der Pipeline — Schlüssel und Wort fest (dieselben Kennungen wie lib/crm/pipeline.ts `STUFEN`, offene Stufen). */
export const STUFE_WORT: Readonly<Record<string, string>> = {
  qualifiziert: 'Qualifiziert', bedarf: 'Bedarf', diagnose: 'Diagnose', angebot: 'Angebot', abschluss: 'Abschluss',
};

/** Gründe der Deal-Gesundheit (lib/crm/deal-gesundheit.ts `GesundheitGrund`) in kurzen eigenen Worten. */
export const GRUND_WORT: Readonly<Record<string, string>> = {
  still: 'still', ohneSchritt: 'ohne nächsten Schritt', schrittUeberfaellig: 'Schritt überfällig', keineAntwort: 'keine Antwort',
  einKontakt: 'nur ein Kontakt', angebotOhneAntwort: 'Angebot ohne Antwort', stufeZuLange: 'Stufe zu lange', abschlussVorbei: 'Abschlussdatum vorbei',
};

export type Ampel = 'rot' | 'gelb' | 'gruen';
export type Urteil = 'ohne_ziel' | 'geschafft' | 'auf_kurs' | 'knapp' | 'luecke';
export const URTEIL_WORT: Readonly<Record<Urteil, string>> = {
  ohne_ziel: 'ohne Ziel', geschafft: 'geschafft', auf_kurs: 'auf Kurs', knapp: 'knapp', luecke: 'Lücke zum Ziel',
};

/** Größen, die ein Vergleich zeigen darf — Wort und Einheit fest. */
export const GROESSE: Readonly<Record<string, { wort: string; einheit: 'punkte' | 'euro' | 'prozent' | 'anzahl' }>> = {
  'traktion-index': { wort: 'Traktions-Index', einheit: 'punkte' },
};
/** Wann der Vorher-Wert gilt — feste Wörter. */
export const WANN_WORT: Readonly<Record<string, string>> = { 'vor-30': 'vor 30 Tagen', 'vorwoche': 'Vorwoche', 'vormonat': 'Vormonat' };

export interface TrichterBild { art: 'trichter'; stufen: { stufe: string; anzahl: number; wert: number; gewichtet: number }[]; offen: number; gewichtet: number }
export interface AmpelBild { art: 'ampel'; zaehler: { rot: number; gelb: number }; punkte: { id: string; wert: number; ampel: Ampel; grund?: string }[]; weitere: number }
export interface ZielBild { art: 'ziel'; zeitraum: string; gewonnen: number; gewichtet: number; best: number; ziel: number | null; urteil: Urteil }
export interface ZeitstrahlBild { art: 'zeitstrahl'; von: string; tage: { tag: string; anzahl: number; belegt: number }[] }
export interface VergleichBild { art: 'vergleich'; groesse: string; wann: string; vorher: number; jetzt: number }
/** Wochenstände der Liquidität (`vorschau(…).wochen[].stand`), ab `von` (Montag der ersten Woche); `mitPlan` = dieselben Wochen im Was-wäre-wenn. */
export interface LiquiditaetBild { art: 'liquiditaet'; von: string; start: number; staende: number[]; mitPlan?: number[] }
/** Wochen der Kapazität: belastbar gegen Bedarf in Stunden, Stufe aus `LAST_WORT`. */
export interface LastBild { art: 'last'; wochen: { woche: string; belastbar: number; bedarf: number; stufe: string }[] }
/** Drei Ampeln: je Teil Ampel, Grund aus `PLAN_GRUND` und ein Wert (oder null). */
export interface PlanBild { art: 'plan'; teile: { teil: PlanTeil; ampel: Ampel; grund: string; wert: number | null }[] }
/** Ziel → Meilensteine (Kennungen, Lage, offene Aufgaben, Fälligkeit). */
export interface WegBild { art: 'weg'; ziel: string; punkte: { id: string; lage: string; offen: number; faellig?: string }[]; weitere: number }
/** 24.12.: Aufgaben je Firma — je Space nur Kennung und Zahlen (kein Name, kein Titel). */
export interface FirmenBild { art: 'firmen'; zeilen: { space: string; offen: number; ueberfaellig: number; bald: number; kritisch: number; ohneZustaendig: number }[]; weitere: number }
export type AntwortBild = FirmenBild | TrichterBild | AmpelBild | ZielBild | ZeitstrahlBild | VergleichBild | LiquiditaetBild | LastBild | PlanBild | WegBild | GesundheitBild | LebenradBild | AusblickBild;

// ── Prüfbausteine ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const TAG = /^\d{4}-\d{2}-\d{2}$/;
const DEAL_ID = /^[a-z]{1,8}-[a-z0-9-]{1,80}$/i;
const ZEITRAUM = /^(\d{4}-\d{2}|Q[1-4] \d{4})$/;
const istObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const betrag = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= BILD_GRENZEN.betrag ? Math.round(x * 100) / 100 : null);
const zahl = (x: unknown, max: number = BILD_GRENZEN.anzahl): number | null => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= max ? x : null);
/** Beträge mit Vorzeichen (Liquidität darf unter null fallen) — auf den Cent. */
const betragMitVorzeichen = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= BILD_GRENZEN.betrag ? Math.round(x * 100) / 100 : null);
const stunden = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x >= 0 && x <= BILD_GRENZEN.stunden ? Math.round(x * 10) / 10 : null);
/** Kennung eines Ziels/Meilensteins — nie ein Titel (keine Leerzeichen, kurz). */
const PLAN_ID = /^[A-Za-z0-9][A-Za-z0-9_.:~-]{0,79}$/;
const ampelVon = (x: unknown): Ampel | null => (x === 'rot' || x === 'gelb' || x === 'gruen' ? x : null);
const URTEILE = Object.keys(URTEIL_WORT) as Urteil[];

/**
 * DIE Prüfstelle: alles, was aus einem Werkzeug-Ergebnis an die Oberfläche geht (und was die Oberfläche aus der Antwort liest), läuft hier durch.
 * Unbekannte Felder fallen weg, Texte gibt es nur als Schlüssel fester Listen; ein Verstoß an einer Pflichtstelle → `null` (kein Bild).
 */
export function antwortBildAus(x: unknown): AntwortBild | null {
  // 24.12.: die Bilder der eigenen Gesundheit (Modus Privat) prüft ihre eigene Stelle (lib/manni/antwort-bild-gesundheit.ts).
  if (istObj(x) && x.art === 'lebensrad') return lebenBildAus(x);
  if (istObj(x) && x.art === 'ausblick') return ausblickBildAus(x);
  if (istObj(x) && GESUNDHEIT_BILD_ARTEN.includes(x.art as GesundheitBildArt)) return gesundheitBildAus(x);
  if (!istObj(x) || !BILD_ARTEN.includes(x.art as BildArt)) return null;
  switch (x.art as BildArt) {
    case 'trichter': {
      if (!Array.isArray(x.stufen) || !x.stufen.length || x.stufen.length > BILD_GRENZEN.stufen) return null;
      const stufen: TrichterBild['stufen'] = [];
      for (const s of x.stufen) {
        if (!istObj(s) || typeof s.stufe !== 'string' || !STUFE_WORT[s.stufe]) return null;
        const anzahl = zahl(s.anzahl), wert = betrag(s.wert), gewichtet = betrag(s.gewichtet);
        if (anzahl === null || wert === null || gewichtet === null) return null;
        stufen.push({ stufe: s.stufe, anzahl, wert, gewichtet });
      }
      const offen = betrag(x.offen), gewichtet = betrag(x.gewichtet);
      return offen === null || gewichtet === null ? null : { art: 'trichter', stufen, offen, gewichtet };
    }
    case 'ampel': {
      if (!istObj(x.zaehler) || !Array.isArray(x.punkte) || x.punkte.length > BILD_GRENZEN.punkte) return null;
      const rot = zahl(x.zaehler.rot), gelb = zahl(x.zaehler.gelb), weitere = zahl(x.weitere ?? 0);
      if (rot === null || gelb === null || weitere === null) return null;
      const punkte: AmpelBild['punkte'] = [];
      for (const p of x.punkte) {
        if (!istObj(p) || typeof p.id !== 'string' || !DEAL_ID.test(p.id)) return null;
        const wert = zahl(p.wert, 100), ampel = ampelVon(p.ampel);
        if (wert === null || !ampel) return null;
        punkte.push({ id: p.id, wert, ampel, ...(typeof p.grund === 'string' && GRUND_WORT[p.grund] ? { grund: p.grund } : {}) });
      }
      return { art: 'ampel', zaehler: { rot, gelb }, punkte, weitere };
    }
    case 'ziel': {
      if (typeof x.zeitraum !== 'string' || !ZEITRAUM.test(x.zeitraum) || !URTEILE.includes(x.urteil as Urteil)) return null;
      const gewonnen = betrag(x.gewonnen), gewichtet = betrag(x.gewichtet), best = betrag(x.best);
      const ziel = x.ziel === null ? null : betrag(x.ziel);
      if (gewonnen === null || gewichtet === null || best === null || (x.ziel !== null && ziel === null)) return null;
      return { art: 'ziel', zeitraum: x.zeitraum, gewonnen, gewichtet, best, ziel: ziel && ziel > 0 ? ziel : null, urteil: x.urteil as Urteil };
    }
    case 'zeitstrahl': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || !Array.isArray(x.tage) || !x.tage.length || x.tage.length > BILD_GRENZEN.tage) return null;
      const tage: ZeitstrahlBild['tage'] = [];
      for (const t of x.tage) {
        if (!istObj(t) || typeof t.tag !== 'string' || !TAG.test(t.tag)) return null;
        const anzahl = zahl(t.anzahl, 500), belegt = zahl(t.belegt ?? 0, 500);
        if (anzahl === null || belegt === null) return null;
        tage.push({ tag: t.tag, anzahl, belegt });
      }
      return { art: 'zeitstrahl', von: x.von, tage };
    }
    case 'vergleich': {
      if (typeof x.groesse !== 'string' || !GROESSE[x.groesse] || typeof x.wann !== 'string' || !WANN_WORT[x.wann]) return null;
      const vorher = betrag(x.vorher), jetzt = betrag(x.jetzt);
      return vorher === null || jetzt === null ? null : { art: 'vergleich', groesse: x.groesse, wann: x.wann, vorher, jetzt };
    }
    case 'liquiditaet': {
      if (typeof x.von !== 'string' || !TAG.test(x.von) || !Array.isArray(x.staende) || !x.staende.length || x.staende.length > BILD_GRENZEN.wochen) return null;
      const start = betragMitVorzeichen(x.start);
      const staende = x.staende.map(betragMitVorzeichen);
      if (start === null || staende.some(v => v === null)) return null;
      let mitPlan: number[] | undefined;
      if (x.mitPlan !== undefined) {
        if (!Array.isArray(x.mitPlan) || x.mitPlan.length !== staende.length) return null;
        const m = x.mitPlan.map(betragMitVorzeichen);
        if (m.some(v => v === null)) return null;
        mitPlan = m as number[];
      }
      return { art: 'liquiditaet', von: x.von, start, staende: staende as number[], ...(mitPlan ? { mitPlan } : {}) };
    }
    case 'last': {
      if (!Array.isArray(x.wochen) || !x.wochen.length || x.wochen.length > BILD_GRENZEN.wochen) return null;
      const wochen: LastBild['wochen'] = [];
      for (const w of x.wochen) {
        if (!istObj(w) || typeof w.woche !== 'string' || !TAG.test(w.woche) || typeof w.stufe !== 'string' || !LAST_WORT[w.stufe]) return null;
        const belastbar = stunden(w.belastbar), bedarf = stunden(w.bedarf);
        if (belastbar === null || bedarf === null) return null;
        wochen.push({ woche: w.woche, belastbar, bedarf, stufe: w.stufe });
      }
      return { art: 'last', wochen };
    }
    case 'plan': {
      if (!Array.isArray(x.teile) || x.teile.length !== PLAN_TEILE.length) return null;
      const teile: PlanBild['teile'] = [];
      for (const [i, t] of x.teile.entries()) {
        if (!istObj(t) || t.teil !== PLAN_TEILE[i] || typeof t.grund !== 'string' || PLAN_GRUND[t.grund]?.teil !== t.teil) return null;
        const ampel = ampelVon(t.ampel);
        if (!ampel) return null;
        const e = PLAN_GRUND[t.grund].einheit;
        const wert = e === 'ohne' ? null : e === 'euro' ? betragMitVorzeichen(t.wert) : zahl(t.wert, e === 'kw' ? 53 : BILD_GRENZEN.anzahl);
        if (e !== 'ohne' && wert === null) return null;
        teile.push({ teil: t.teil as PlanTeil, ampel, grund: t.grund, wert });
      }
      return { art: 'plan', teile };
    }
    case 'weg': {
      if (typeof x.ziel !== 'string' || !PLAN_ID.test(x.ziel) || !Array.isArray(x.punkte) || x.punkte.length > BILD_GRENZEN.meilensteine) return null;
      const weitere = zahl(x.weitere ?? 0);
      if (weitere === null) return null;
      const punkte: WegBild['punkte'] = [];
      for (const p of x.punkte) {
        if (!istObj(p) || typeof p.id !== 'string' || !PLAN_ID.test(p.id) || typeof p.lage !== 'string' || !LAGE_WORT[p.lage]) return null;
        const offen = zahl(p.offen, 10_000);
        if (offen === null || (p.faellig !== undefined && (typeof p.faellig !== 'string' || !TAG.test(p.faellig)))) return null;
        punkte.push({ id: p.id, lage: p.lage, offen, ...(typeof p.faellig === 'string' ? { faellig: p.faellig } : {}) });
      }
      return { art: 'weg', ziel: x.ziel, punkte, weitere };
    }
    case 'firmen': {
      if (!Array.isArray(x.zeilen) || !x.zeilen.length || x.zeilen.length > BILD_GRENZEN.firmen) return null;
      const weitere = zahl(x.weitere ?? 0);
      if (weitere === null) return null;
      const zeilen: FirmenBild['zeilen'] = [];
      for (const z of x.zeilen) {
        if (!istObj(z) || typeof z.space !== 'string' || !istSpaceId(z.space) || zeilen.some(y => y.space === z.space)) return null;
        const w = ['offen', 'ueberfaellig', 'bald', 'kritisch', 'ohneZustaendig'].map(k => zahl(z[k] ?? 0, 100_000));
        if (w.some(v => v === null)) return null;
        const [offen, ueberfaellig, bald, kritisch, ohneZustaendig] = w as number[];
        zeilen.push({ space: z.space, offen, ueberfaellig, bald, kritisch, ohneZustaendig });
      }
      return { art: 'firmen', zeilen, weitere };
    }
  }
  return null;
}

/** Rangfolge, wenn mehrere Werkzeuge in einem Zug Bilder liefern (23.12., Bewertung: die Wahl hing an der Reihenfolge, in der parallele Werkzeuge
 *  fertig wurden). Das Gesamtbild schlägt die Einzelteile: Plan vor Weg vor Ziel … Gleiche Art → das zuletzt gelieferte (die jüngste Frage zählt). */
export const BILD_RANG: Record<AntwortBild['art'], number> = { firmen: 19, plan: 9, weg: 8, ziel: 7, ampel: 6, trichter: 5, liquiditaet: 4, last: 3, vergleich: 2, zeitstrahl: 1, 'gesundheit-woche': 12, gesundheitsplan: 11, raster: 10, tagesform: 14, koerper: 13, lebensrad: 15, ausblick: 1.5, 'reha-woche': 16, wirkung: 17, jahr: 18 };

/** Höchstens EIN Bild je Antwort: das gültige mit dem höchsten Rang (`BILD_RANG`), bei gleichem Rang das zuletzt gelieferte — fest, nie Zufall. */
export function bildDerAntwort(kandidaten: readonly unknown[]): AntwortBild | null {
  let best: AntwortBild | null = null;
  for (const k of kandidaten) { const b = antwortBildAus(k); if (b && (!best || BILD_RANG[b.art] >= BILD_RANG[best.art])) best = b; }
  return best;
}

/** Satz für das Modell, wenn ein Werkzeug-Ergebnis ein Bild trägt: das Bild steht auf dem Bildschirm, die Antwort wiederholt die Zahlen nicht. */
/** 23.12. (Prüfrunde: „Ich lege den Termin an … passt das so?“, obwohl die Karte schon lag): nach einem Vorschlag im Stapel weiß das Modell, dass
 *  nichts mehr anzulegen ist — es sagt, dass die Karte bereitliegt, und fragt höchstens nach einer Änderung an ihr. */
export const KARTE_HINWEIS = '[Hinweis für Manni: Die Karte liegt schon im Freigabe-Stapel und wartet auf das Ja. Sag „liegt als Karte bereit“ — nie „ich lege an“ oder „soll ich anlegen?“.]';
export const BILD_HINWEIS = '[Hinweis für Manni: Ein Bild auf dem Bildschirm zeigt diese Zahlen. Nenne nur das Ergebnis in einem Satz und den nächsten Schritt — keine Aufzählung der Werte.]';

/** Das Bild aus `WerkzeugErgebnis.daten` (Feld `bild`) — nie wirft es. */
export function bildAusDaten(daten: unknown): AntwortBild | null {
  return istObj(daten) ? antwortBildAus(daten.bild) : null;
}

// ── Bauer: nehmen NUR Zahlen, Tage, Kennungen — die Typen lassen keinen Titel zu ────────────────────────────────────────────────────

/** Trichter aus `prognose(…).jeStufe` (lib/crm/pipeline.ts). Leere Pipeline → kein Bild. */
export function trichterBild(jeStufe: readonly { stufe: string; anzahl: number; wert: number; gewichtet: number }[]): TrichterBild | null {
  const stufen = jeStufe.filter(s => STUFE_WORT[s.stufe]).slice(0, BILD_GRENZEN.stufen).map(s => ({ stufe: s.stufe, anzahl: s.anzahl, wert: s.wert, gewichtet: s.gewichtet }));
  if (!stufen.some(s => s.anzahl > 0)) return null;
  return antwortBildAus({ art: 'trichter', stufen, offen: stufen.reduce((a, s) => a + s.wert, 0), gewichtet: stufen.reduce((a, s) => a + s.gewichtet, 0) }) as TrichterBild | null;
}

/** Ampel-Liste aus `dealsInGefahr` (schlechteste zuerst) — je Deal nur Kennung, Wert, Ampel und der schwerste Grund als Schlüssel. */
export function ampelBild(liste: readonly { id: string; wert: number; ampel: Ampel; arten?: readonly string[] }[]): AmpelBild | null {
  const gefahr = liste.filter(d => d.ampel !== 'gruen');
  if (!gefahr.length) return null;
  const punkte = gefahr.slice(0, BILD_GRENZEN.punkte).map(d => ({ id: d.id, wert: Math.max(0, Math.min(100, Math.round(d.wert))), ampel: d.ampel, ...(d.arten?.[0] ? { grund: d.arten[0] } : {}) }));
  return antwortBildAus({ art: 'ampel', zaehler: { rot: gefahr.filter(d => d.ampel === 'rot').length, gelb: gefahr.filter(d => d.ampel === 'gelb').length }, punkte, weitere: gefahr.length - punkte.length }) as AmpelBild | null;
}

/** Balken gegen Ziel aus `prognoseZeitraum` (lib/crm/prognose.ts). */
export function zielBild(p: { name: string; gewonnen: number; gewichtet: number; bestCase: number; ziel: number | null; urteil: Urteil }): ZielBild | null {
  return antwortBildAus({ art: 'ziel', zeitraum: p.name, gewonnen: p.gewonnen, gewichtet: p.gewichtet, best: p.bestCase, ziel: p.ziel, urteil: p.urteil }) as ZielBild | null;
}

const plusTage = (tag: string, n: number) => new Date(Date.parse(`${tag}T12:00:00Z`) + n * 864e5).toISOString().slice(0, 10);

/** Zeitstrahl: je Tag die Zahl der Termine (und der nur „Belegt“-Zeiten) — aus den Starttagen, nie aus Titeln. Mehr als 14 Tage → die ersten 14. */
export function zeitstrahlBild(von: string, tageAnzahl: number, termine: readonly { start: string; belegt?: boolean }[]): ZeitstrahlBild | null {
  if (!TAG.test(von) || !termine.length) return null;
  const n = Math.max(1, Math.min(BILD_GRENZEN.tage, Math.floor(tageAnzahl)));
  const tage = Array.from({ length: n }, (_, i) => ({ tag: plusTage(von, i), anzahl: 0, belegt: 0 }));
  const je = new Map(tage.map(t => [t.tag, t]));
  for (const t of termine) {
    const d = je.get(String(t.start).slice(0, 10));
    if (d) { if (t.belegt) d.belegt++; else d.anzahl++; }
  }
  if (!tage.some(t => t.anzahl + t.belegt > 0)) return null;
  return antwortBildAus({ art: 'zeitstrahl', von, tage }) as ZeitstrahlBild | null;
}

/** Vergleich zweier Werte derselben Größe (z. B. Traktions-Index heute gegen vor 30 Tagen). Ohne Vorher-Wert → kein Bild. */
export function vergleichBild(groesse: string, wann: string, vorher: number | null | undefined, jetzt: number | null | undefined): VergleichBild | null {
  if (vorher === null || vorher === undefined || jetzt === null || jetzt === undefined) return null;
  return antwortBildAus({ art: 'vergleich', groesse, wann, vorher, jetzt }) as VergleichBild | null;
}

/** Liquidität aus `vorschau(…)` (lib/make-one/liquiditaet.ts): Start und Wochenstände; `mitPlan` = die Stände des Was-wäre-wenn (gleiche Wochen). */
export function liquiditaetBild(v: { start: number; wochen: readonly { von: string; stand: number }[] }, mitPlan?: { wochen: readonly { stand: number }[] } | null): LiquiditaetBild | null {
  const w = v.wochen.slice(0, BILD_GRENZEN.wochen);
  if (!w.length) return null;
  return antwortBildAus({ art: 'liquiditaet', von: w[0].von, start: v.start, staende: w.map(x => x.stand), ...(mitPlan ? { mitPlan: mitPlan.wochen.slice(0, w.length).map(x => x.stand) } : {}) }) as LiquiditaetBild | null;
}

/** Last aus `KapaStand.team.wochen` — nur Woche, Stunden, Stufe. Nichts belastbar und nichts geplant → kein Bild. */
export function lastBild(wochen: readonly { woche: string; belastbar: number; bedarf: number; stufe: string }[], anzahl = 8): LastBild | null {
  const w = wochen.slice(0, Math.max(1, Math.min(BILD_GRENZEN.wochen, anzahl))).map(x => ({ woche: x.woche, belastbar: Math.max(0, x.belastbar), bedarf: Math.max(0, x.bedarf), stufe: x.stufe }));
  if (!w.some(x => x.belastbar > 0 || x.bedarf > 0)) return null;
  return antwortBildAus({ art: 'last', wochen: w }) as LastBild | null;
}

/** Die drei Ampeln der Plan-Prüfung. */
export function planBild(teile: readonly { teil: PlanTeil; ampel: Ampel; grund: string; wert: number | null }[]): PlanBild | null {
  return antwortBildAus({ art: 'plan', teile: PLAN_TEILE.map(t => teile.find(x => x.teil === t)) }) as PlanBild | null;
}

/** Weg zum Ziel: Meilensteine in Reihenfolge (nach Fälligkeit), je Kennung, Lage, offene Aufgaben. Ohne Meilensteine → kein Bild. */
export function wegBild(ziel: string, punkte: readonly { id: string; lage: string; offen: number; faellig?: string }[]): WegBild | null {
  if (!punkte.length) return null;
  const p = punkte.slice(0, BILD_GRENZEN.meilensteine).map(x => ({ id: x.id, lage: x.lage, offen: x.offen, ...(x.faellig && TAG.test(x.faellig) ? { faellig: x.faellig } : {}) }));
  return antwortBildAus({ art: 'weg', ziel, punkte: p, weitere: punkte.length - p.length }) as WegBild | null;
}

/** Der gemerkte Tageswert „vor 30 Tagen“ (wie lib/kennzahlen/speicher.ts `verlaufAus`: jüngster Tag ≤ heute − 30, sonst der älteste vor heute). */
export function vorDreissig(tage: Readonly<Record<string, { index: number | null }>>, heute: string): number | null {
  const frueher = Object.keys(tage).filter(t => t < heute).sort();
  const t30 = frueher.filter(t => t <= plusTage(heute, -30)).at(-1) ?? frueher[0];
  return t30 ? tage[t30].index ?? null : null;
}

// ── Für die Zeichner: Wege, Sätze, Zahlen in Worten (die Zeichner rechnen nichts) ────────────────────────────────────────────────────

export function euroKurz(n: number): string {
  if (n >= 1_000_000) return `${(Math.round(n / 100_000) / 10).toLocaleString('de-DE')} Mio. €`;
  if (n >= 10_000) return `${Math.round(n / 1000).toLocaleString('de-DE')} Tsd. €`;
  return `${Math.round(n).toLocaleString('de-DE')} €`;
}
const tagKurz = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.`;
const WOCHENTAG = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
export const wochentag = (tag: string): string => WOCHENTAG[new Date(`${tag}T12:00:00Z`).getUTCDay()];
export const tagText = tagKurz;
export function zeitraumText(z: string): string {
  if (/^Q/.test(z)) return z;
  const m = Number(z.slice(5, 7));
  return `${['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'][m - 1] ?? z} ${z.slice(0, 4)}`;
}
export function wertText(groesse: string, n: number): string {
  const e = GROESSE[groesse]?.einheit;
  return e === 'euro' ? euroKurz(n) : e === 'prozent' ? `${Math.round(n)} %` : e === 'punkte' ? `${Math.round(n)} Punkte` : String(Math.round(n));
}

/** Wohin ein Klick auf die Karte (bzw. einen Punkt) führt — nur über WEG. */
export function bildZiel(b: AntwortBild, punktId?: string): { href: string; titel: string } {
  switch (b.art) {
    case 'lebensrad': return lebenBildZiel(b);
    case 'ausblick': return ausblickBildZiel(b);
    case 'gesundheitsplan': case 'raster': case 'gesundheit-woche': case 'koerper': case 'tagesform': case 'reha-woche': case 'wirkung': case 'jahr': return gesundheitBildZiel(b);
    case 'trichter': return { href: WEG.deals(), titel: 'Pipeline' };
    case 'ampel': return punktId && b.punkte.some(p => p.id === punktId) ? { href: WEG.deal(punktId), titel: 'Deal' } : { href: WEG.deals(), titel: 'Deals' };
    case 'ziel': return { href: WEG.deals(), titel: 'Pipeline' };
    case 'zeitstrahl': return { href: WEG.kalender(b.von), titel: 'Kalender' };
    case 'vergleich': return { href: WEG.markttraktion(), titel: 'Markttraktion' };
    case 'liquiditaet': return { href: WEG.liquiditaet(), titel: 'Liquidität' };
    case 'last': return { href: WEG.kapazitaet(), titel: 'Kapazität' };
    case 'plan': return { href: WEG.woche(), titel: 'Woche planen' };
    case 'weg': return punktId && b.punkte.some(p => p.id === punktId) ? { href: WEG.meilenstein(punktId), titel: 'Meilenstein' } : { href: WEG.ziel(b.ziel), titel: 'Ziel' };
    case 'firmen': return punktId && b.zeilen.some(z => z.space === punktId) ? { href: WEG.aufgaben({ s: punktId }), titel: 'Space' } : { href: WEG.aufgaben({ space: 'business' }), titel: 'Aufgaben' };
  }
}

/** Überschrift mit Zeitraum, wo es einen gibt. */
export function bildTitel(b: AntwortBild): string {
  if (b.art === 'lebensrad') return lebenBildTitel(b);
  if (b.art === 'ausblick') return ausblickBildTitel(b);
  if (b.art === 'gesundheitsplan' || b.art === 'raster' || b.art === 'gesundheit-woche' || b.art === 'koerper' || b.art === 'tagesform' || b.art === 'reha-woche' || b.art === 'wirkung' || b.art === 'jahr') return gesundheitBildTitel(b);
  if (b.art === 'ziel') return `${BILD_TITEL.ziel} · ${zeitraumText(b.zeitraum)}`;
  if (b.art === 'zeitstrahl') return `${BILD_TITEL.zeitstrahl} · ${b.tage.length} Tage ab ${tagKurz(b.von)}`;
  if (b.art === 'vergleich') return GROESSE[b.groesse].wort;
  if (b.art === 'liquiditaet') return `${BILD_TITEL.liquiditaet} · ${b.staende.length} Wochen ab KW ${kalenderwoche(b.von)}`;
  if (b.art === 'last') return `${BILD_TITEL.last} · ${b.wochen.length} Wochen ab KW ${kalenderwoche(b.wochen[0].woche)}`;
  return BILD_TITEL[b.art];
}

/** „Was sehe ich?“ — ein Satz, jede Zahl mit ihrem Wort (auch für Vorleser als Beschriftung der Grafik). */
export function bildSatz(b: AntwortBild): string {
  switch (b.art) {
    case 'lebensrad': return lebenBildSatz(b);
    case 'ausblick': return ausblickBildSatz(b);
    case 'gesundheitsplan': case 'raster': case 'gesundheit-woche': case 'koerper': case 'tagesform': case 'reha-woche': case 'wirkung': case 'jahr': return gesundheitBildSatz(b);
    case 'trichter': {
      const n = b.stufen.reduce((a, s) => a + s.anzahl, 0);
      return `${n} offene Deals über ${b.stufen.filter(s => s.anzahl).length} Stufen, zusammen ${euroKurz(b.offen)}, gewichtet ${euroKurz(b.gewichtet)}. Je breiter der Balken, desto mehr Wert liegt in der Stufe.`;
    }
    case 'ampel':
      return `${b.zaehler.rot} rot und ${b.zaehler.gelb} gelb. Jeder Punkt ist ein Deal mit Gesundheit 0–100 und seinem schwersten Grund${b.weitere ? `; ${b.weitere} weitere in der Liste` : ''}.`;
    case 'ziel':
      return b.ziel
        ? `Gewonnen ${euroKurz(b.gewonnen)} plus gewichtet offen ${euroKurz(b.gewichtet)} gegen das Ziel ${euroKurz(b.ziel)} — ${URTEIL_WORT[b.urteil]}. Der helle Strich ist der beste Fall.`
        : `Gewonnen ${euroKurz(b.gewonnen)}, gewichtet offen ${euroKurz(b.gewichtet)}, bester Fall ${euroKurz(b.best)} — ohne Vertriebsziel kein Vergleich.`;
    case 'zeitstrahl': {
      const n = b.tage.reduce((a, t) => a + t.anzahl, 0), bel = b.tage.reduce((a, t) => a + t.belegt, 0);
      return `${n} Termine${bel ? ` und ${bel} belegte Zeiten` : ''} an ${b.tage.filter(t => t.anzahl + t.belegt).length} von ${b.tage.length} Tagen. Je höher der Strich, desto voller der Tag.`;
    }
    case 'vergleich': {
      const d = Math.round(b.jetzt - b.vorher);
      return `${WANN_WORT[b.wann]} ${wertText(b.groesse, b.vorher)}, heute ${wertText(b.groesse, b.jetzt)} — ${d === 0 ? 'unverändert' : d > 0 ? `${d} mehr` : `${-d} weniger`}.`;
    }
    case 'liquiditaet': {
      const t = liquiditaetTeile(b);
      const plan = b.mitPlan ? ` Mit Plan: ${t.reichtMitPlan}, tiefster Stand ${euroMitVorzeichen(t.tiefMitPlan ?? 0)}.` : '';
      return `Heute ${euroMitVorzeichen(b.start)} auf den Konten. ${t.reicht} — tiefster Stand ${euroMitVorzeichen(t.tief.stand)} in KW ${t.tief.kw}. Die Linie ist der Kontostand am Ende jeder Woche, die Mittellinie ist null.${plan}`;
    }
    case 'last': {
      const ueber = b.wochen.filter(w => w.stufe === 'ueber').length, eng = b.wochen.filter(w => w.stufe === 'eng').length;
      return `${b.wochen.length} Wochen: ${ueber} mit zu viel, ${eng} eng, ${b.wochen.length - ueber - eng} passen oder sind leer. Der helle Balken ist die belastbare Zeit, der volle der geplante Bedarf in Stunden.`;
    }
    case 'plan':
      return `${b.teile.map(t => `${PLAN_TEIL_WORT[t.teil]}: ${planWertText(t.grund, t.wert)}`).join(' · ')}. Grün passt, gelb braucht einen Blick, rot braucht jetzt eine Entscheidung.`;
    case 'weg': {
      const n = (l: string) => b.punkte.filter(p => p.lage === l).length;
      const offen = b.punkte.reduce((a, p) => a + p.offen, 0);
      return `${b.punkte.length} Meilensteine auf dem Weg zum Ziel: ${n('erledigt')} erledigt, ${n('frei')} frei, ${n('wartet')} warten, ${n('ueberfaellig')} überfällig; zusammen ${offen} offene Aufgaben${b.weitere ? `; ${b.weitere} weitere Meilensteine` : ''}. Jeder Punkt ist ein Meilenstein, die Zahl darunter seine offenen Aufgaben.`;
    }
    case 'firmen': {
      const sum = (k: 'offen' | 'ueberfaellig' | 'bald' | 'kritisch') => b.zeilen.reduce((a, z) => a + z[k], 0);
      return `${b.zeilen.length} Spaces: zusammen ${sum('offen')} offen, ${sum('ueberfaellig')} überfällig, ${sum('bald')} in den nächsten 7 Tagen fällig, ${sum('kritisch')} kritisch${b.weitere ? `; ${b.weitere} weitere Spaces` : ''}. Je länger der Balken, desto mehr ist offen; rot ist der überfällige Teil.`;
    }
  }
}

/** Anteil 0–1 für Balken (rein, damit die Zeichner nur zeichnen). */
export function anteil(wert: number, max: number): number {
  return max > 0 ? Math.max(0, Math.min(1, wert / max)) : 0;
}

// ── Zeichen-Werte je Art (rein): Anteile 0–1 und fertige Wörter — die Zeichner setzen sie nur ein ────────────────────────────────────

export function trichterZeilen(b: TrichterBild): { stufe: string; wort: string; anteil: number; text: string }[] {
  const max = Math.max(0, ...b.stufen.map(s => s.wert));
  return b.stufen.map(s => ({ stufe: s.stufe, wort: STUFE_WORT[s.stufe], anteil: s.anzahl ? Math.max(0.06, anteil(s.wert, max)) : 0, text: `${s.anzahl} · ${euroKurz(s.wert)}` }));
}

export function ampelZeilen(b: AmpelBild): { id: string; ampel: Ampel; anteil: number; wort: string; text: string }[] {
  return b.punkte.map(p => ({ id: p.id, ampel: p.ampel, anteil: Math.max(0.04, p.wert / 100), wort: p.grund ? GRUND_WORT[p.grund] : 'ohne Grund', text: `${p.wert} von 100` }));
}

export type Ton = 'gut' | 'achtung' | 'neutral';
export function zielTeile(b: ZielBild): { gewonnen: number; offen: number; ziel: number | null; best: number; ton: Ton; urteil: string; zeilen: { wort: string; text: string }[] } {
  const max = Math.max(b.ziel ?? 0, b.best, b.gewonnen + b.gewichtet) * 1.05 || 1;
  const ton: Ton = b.urteil === 'geschafft' || b.urteil === 'auf_kurs' ? 'gut' : b.urteil === 'knapp' || b.urteil === 'luecke' ? 'achtung' : 'neutral';
  return {
    gewonnen: anteil(b.gewonnen, max), offen: anteil(b.gewichtet, max), ziel: b.ziel ? anteil(b.ziel, max) : null, best: anteil(b.best, max), ton, urteil: URTEIL_WORT[b.urteil],
    zeilen: [
      { wort: 'gewonnen', text: euroKurz(b.gewonnen) },
      { wort: 'gewichtet offen', text: euroKurz(b.gewichtet) },
      ...(b.ziel ? [{ wort: 'Ziel', text: euroKurz(b.ziel) }] : [{ wort: 'bester Fall', text: euroKurz(b.best) }]),
    ],
  };
}

export function zeitstrahlSaeulen(b: ZeitstrahlBild): { tag: string; wt: string; datum: string; anteil: number; belegt: number; text: string; heute: boolean }[] {
  const max = Math.max(1, ...b.tage.map(t => t.anzahl + t.belegt));
  return b.tage.map((t, i) => ({
    tag: t.tag, wt: wochentag(t.tag), datum: tagKurz(t.tag), anteil: anteil(t.anzahl, max), belegt: anteil(t.belegt, max), heute: i === 0,
    text: t.anzahl + t.belegt ? `${t.anzahl}${t.belegt ? ` + ${t.belegt} belegt` : ''}` : 'frei',
  }));
}

export function vergleichTeile(b: VergleichBild): { vorher: number; jetzt: number; vorherText: string; jetztText: string; wann: string; richtung: 'auf' | 'ab' | 'gleich'; ton: Ton; delta: string } {
  const max = Math.max(b.vorher, b.jetzt) || 1;
  const d = Math.round(b.jetzt - b.vorher);
  return {
    vorher: Math.max(0.03, anteil(b.vorher, max)), jetzt: Math.max(0.03, anteil(b.jetzt, max)), vorherText: wertText(b.groesse, b.vorher), jetztText: wertText(b.groesse, b.jetzt), wann: WANN_WORT[b.wann],
    richtung: d > 0 ? 'auf' : d < 0 ? 'ab' : 'gleich', ton: d > 0 ? 'gut' : d < 0 ? 'achtung' : 'neutral', delta: d === 0 ? 'unverändert' : `${d > 0 ? '+' : '−'}${Math.abs(d)}`,
  };
}

// ── 23.12. (Planen per Stimme): Zeichen-Werte der neuen Arten ─────────────────────────────────────────────────────────────────────────

/** ISO-Kalenderwoche eines Tages (rein). */
export function kalenderwoche(tag: string): number {
  const d = new Date(`${tag}T12:00:00Z`);
  const wt = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wt + 3);
  const j = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  return 1 + Math.round(((d.getTime() - j.getTime()) / 864e5 - 3 + ((j.getUTCDay() + 6) % 7)) / 7);
}
/** Euro mit Vorzeichen („−3.400 €“). */
export function euroMitVorzeichen(n: number): string {
  return n < 0 ? `−${euroKurz(-n)}` : euroKurz(n);
}
/** Text eines Plan-Werts mit seinem Wort. */
export function planWertText(grund: string, wert: number | null): string {
  const g = PLAN_GRUND[grund];
  if (!g) return '';
  if (g.einheit === 'ohne' || wert === null) return g.wort;
  if (g.einheit === 'euro') return `${g.wort} ${euroMitVorzeichen(wert)}`;
  if (g.einheit === 'kw') return `${g.wort} ${wert}`;
  return `${wert} ${g.wort}`;
}

/** Liquidität für den Zeichner: Punkte 0–1 (y von oben), Nulllinie, Tiefpunkt, Satz „reicht bis …“. */
export function liquiditaetTeile(b: LiquiditaetBild): {
  punkte: { x: number; y: number; stand: number; kw: number; unter: boolean }[]; plan: { x: number; y: number }[] | null; null0: number | null;
  tief: { index: number; stand: number; kw: number }; reicht: string; reichtMitPlan: string | null; tiefMitPlan: number | null; ton: 'gut' | 'achtung' | 'kritisch';
} {
  const alle = [b.start, ...b.staende, ...(b.mitPlan ?? []), 0];
  const max = Math.max(...alle), min = Math.min(...alle);
  const spanne = max - min || 1;
  const y = (v: number) => (max - v) / spanne;
  const n = b.staende.length;
  const x = (i: number) => (n <= 1 ? 0.5 : i / (n - 1));
  const kwVon = (i: number) => kalenderwoche(plusTage(b.von, i * 7));
  const punkte = b.staende.map((s, i) => ({ x: x(i), y: y(s), stand: s, kw: kwVon(i), unter: s < 0 }));
  const ti = b.staende.reduce((m, s, i) => (s < b.staende[m] ? i : m), 0);
  const reichtText = (st: readonly number[]) => {
    const i = st.findIndex(s => s < 0);
    return i < 0 ? `reicht über alle ${st.length} Wochen (bis KW ${kwVon(st.length - 1)})` : i === 0 ? 'schon diese Woche unter null' : `reicht bis KW ${kwVon(i - 1)}`;
  };
  const engpass = b.staende.some(s => s < 0) || (b.mitPlan ?? []).some(s => s < 0);
  return {
    punkte, plan: b.mitPlan ? b.mitPlan.map((s, i) => ({ x: x(i), y: y(s) })) : null,
    null0: min < 0 && max > 0 ? y(0) : min >= 0 ? 1 : 0,
    tief: { index: ti, stand: b.staende[ti], kw: kwVon(ti) },
    reicht: reichtText(b.staende).replace(/^./, c => c.toUpperCase()),
    reichtMitPlan: b.mitPlan ? reichtText(b.mitPlan) : null,
    tiefMitPlan: b.mitPlan ? Math.min(...b.mitPlan) : null,
    ton: engpass ? 'kritisch' : b.staende[ti] < b.start * 0.25 ? 'achtung' : 'gut',
  };
}

/** Last für den Zeichner: je Woche Anteile 0–1 (belastbar, Bedarf), Wort und Ton (Rot nur „zu viel“). */
export function lastSaeulen(b: LastBild): { woche: string; kw: number; belastbar: number; bedarf: number; wort: string; ton: 'gut' | 'achtung' | 'kritisch' | 'neutral'; text: string }[] {
  const max = Math.max(1, ...b.wochen.flatMap(w => [w.belastbar, w.bedarf]));
  return b.wochen.map(w => ({
    woche: w.woche, kw: kalenderwoche(w.woche), belastbar: anteil(w.belastbar, max), bedarf: anteil(w.bedarf, max), wort: LAST_WORT[w.stufe],
    ton: w.stufe === 'ueber' ? 'kritisch' : w.stufe === 'eng' ? 'achtung' : w.stufe === 'gut' ? 'gut' : 'neutral',
    text: `${Math.round(w.bedarf)} von ${Math.round(w.belastbar)} h`,
  }));
}

/** Plan für den Zeichner: je Teil Wort, Ampel, Text. */
export function planZeilen(b: PlanBild): { teil: PlanTeil; wort: string; ampel: Ampel; text: string }[] {
  return b.teile.map(t => ({ teil: t.teil, wort: PLAN_TEIL_WORT[t.teil], ampel: t.ampel, text: planWertText(t.grund, t.wert) }));
}

/** Weg für den Zeichner: Punkte entlang einer Linie (x 0–1), Wort der Lage, Ton (Rot nur überfällig), offene Aufgaben in Worten. */
export function wegPunkte(b: WegBild): { id: string; x: number; lage: string; wort: string; ton: 'gut' | 'achtung' | 'kritisch' | 'neutral'; offen: string; datum: string | null }[] {
  const n = b.punkte.length;
  return b.punkte.map((p, i) => ({
    id: p.id, x: n <= 1 ? 0.5 : i / (n - 1), lage: p.lage, wort: LAGE_WORT[p.lage],
    ton: p.lage === 'ueberfaellig' ? 'kritisch' : p.lage === 'wartet' ? 'achtung' : p.lage === 'erledigt' ? 'gut' : 'neutral',
    offen: p.lage === 'erledigt' ? 'fertig' : `${p.offen} offen`, datum: p.faellig ? tagKurz(p.faellig) : null,
  }));
}

// ── Aufgaben je Firma (24.12.) ──────────────────────────────────────────────────────────────────────────────────────────────────────

/** Bauer: je Space nur Kennung + Zahlen; Spaces ohne Offenes fallen weg, Überfälliges zuerst, dann am meisten offen. Höchstens `BILD_GRENZEN.firmen`. */
export function firmenBild(zeilen: readonly { space: string; offen: number; ueberfaellig: number; bald: number; kritisch: number; ohneZustaendig: number }[]): FirmenBild | null {
  const mit = zeilen.filter(z => z.offen > 0).sort((a, c) => c.ueberfaellig - a.ueberfaellig || c.offen - a.offen || a.space.localeCompare(c.space));
  if (!mit.length) return null;
  const z = mit.slice(0, BILD_GRENZEN.firmen).map(x => ({ space: x.space, offen: x.offen, ueberfaellig: x.ueberfaellig, bald: x.bald, kritisch: x.kritisch, ohneZustaendig: x.ohneZustaendig }));
  return antwortBildAus({ art: 'firmen', zeilen: z, weitere: mit.length - z.length }) as FirmenBild | null;
}

/** Name eines Space für die Zeichnung: feste Spaces mit ihrem Namen, Register-Gesellschaften und Mandanten nur mit ihrer Art (kein Name im Bild). */
export function firmenSpaceWort(space: string): string {
  const f = FESTE_SPACES.find(x => x.id === space);
  return f ? f.label : space.startsWith('g-') ? 'Gesellschaft' : space.startsWith('m-') ? 'Kunde' : 'Space';
}

/** Zeichen-Werte: Anteil offen am größten Space, Anteil überfällig daran, fertige Wörter. */
export function firmenZeilen(b: FirmenBild): { space: string; wort: string; anteil: number; anteilRot: number; text: string; ton: 'kritisch' | 'achtung' | 'neutral' }[] {
  const max = Math.max(0, ...b.zeilen.map(z => z.offen));
  return b.zeilen.map(z => ({
    space: z.space, wort: firmenSpaceWort(z.space), anteil: Math.max(0.04, anteil(z.offen, max)), anteilRot: z.offen ? z.ueberfaellig / z.offen : 0,
    text: [`${z.offen} offen`, z.ueberfaellig ? `${z.ueberfaellig} überfällig` : '', z.bald ? `${z.bald} in 7 Tagen` : '', z.kritisch ? `${z.kritisch} kritisch` : ''].filter(Boolean).join(' · '),
    ton: z.ueberfaellig ? 'kritisch' : z.kritisch || z.bald ? 'achtung' : 'neutral',
  }));
}
