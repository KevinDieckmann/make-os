// ─── MAKE OS — Manni' Gedächtnis ───────────────────────────────────────────
// Baustein 4a (07.09.). Vorher war Manni' Gedächtnis eine Datei mit einem
// einzigen Gespräch: alles, was nicht im laufenden Faden stand, war weg.
//
// Entscheidung vom 06.09.: „Sofort merken, sichtbar in einer Liste."
// Also kein Vorschlagsstapel für Fakten — Manni merkt sich etwas im Vorbeigehen,
// und die Person sieht später, was da steht, und wirft raus, was nicht stimmt.
//
// Bewusst strukturierte Fakten und NICHT Vektorsuche: „wann habe ich Anna
// zuletzt gesprochen" ist eine Frage nach einem Feld, keine nach Ähnlichkeit.
// Der wörtliche Satz bleibt trotzdem erhalten — die Formulierung ist oft die
// eigentliche Information.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { neueKennung } from '@/lib/kennung';
import { faktPasstZuBereich, type Bereich } from './bereich';
import { GEDAECHTNIS, ablageName, ablagenAlle, ablageFaecherFuerSicht, fachAus } from './ablagen';

// 18.12. (Audit „Firma und Privat getrennt — auch in der Datenhaltung“): neue Merksätze liegen je Haushalt und Bereich in
// `zoe-gedaechtnis--<haushalt>--business|privat|neutral` (lib/manni/ablagen.ts; neutral = ohne Bereich, INSTANZ „gemischt“). Der Altbestand
// `zoe-gedaechtnis` wird nur noch gelesen; Vergessen ändert einen Eintrag dort, wo er liegt. Grenze je Fach.

/** Wozu ein Fakt gehört. Grob genug, dass Manni nicht rätselt. */
export type FaktArt = 'person' | 'firma' | 'vorliebe' | 'entscheidung' | 'termin' | 'zahl' | 'sonstiges';

export const ART_LABEL: Record<FaktArt, string> = {
  person: 'Person', firma: 'Firma', vorliebe: 'Vorliebe', entscheidung: 'Entscheidung',
  termin: 'Termin', zahl: 'Zahl', sonstiges: 'Sonstiges',
};

export interface Fakt {
  id: string;
  zeit: string;
  tag: string;
  art: FaktArt;
  /** Worum es geht — „Anna Beispiel", „Beispiel GmbH", „Urlaub". */
  thema: string;
  /** Der Fakt selbst, so wie er gesagt wurde. */
  satz: string;
  /** Woher er stammt: ein Satz der Person, eine Mail, ein Agentenlauf. */
  woher?: string;
  /** Wem er gehört: Speichername der Person oder „gemeinsam“ (lib/manni/raum.ts). Altbestand trägt den Speichernamen, mit dem er
   *  geschrieben wurde — er wird so gelesen, nie umgeschrieben. */
  raum: string;
  /** Ab wann er nicht mehr gilt — für Dinge mit Verfallsdatum. */
  bis?: string;
  /**
   * Bereich (09.10. spät, lib/manni/bereich.ts): Privat oder Business — aus dem freigegebenen Vorschlag. Fehlt er (Altbestand), ist der
   * Merksatz NEUTRAL und gilt in jedem Gespräch. Ein Gespräch im Bereich X bekommt nur Merksätze aus X und neutrale (`lies({ bereich })`).
   */
  bereich?: Bereich;
  /**
   * 18.12. (Bank-Härtung): entstanden nach fremdem Text (Mail, Web, Notiz …) — gesetzt NUR vom Server (`fakt_merken` bei der Freigabe eines Vorschlags
   * mit `fremdGelesen`). Solche Merksätze gibt nur ein Klick frei (lib/manni/freigabe-schutz.ts) und `fuerPrompt` kennzeichnet sie. Altbestand ohne Feld.
   */
  fremd?: true;
  geloeschtAm?: string;
}

interface Stand { fakten: Fakt[] }

export const GRENZE = 1200;

/**
 * Über der Grenze wird nie still gekürzt (09.10., Agenten-Datenschicht — vorher `slice(0, 1200)`: der älteste AKTIVE Fakt fiel weg).
 * Platz machen dürfen nur Einträge, die nichts mehr tragen: zuerst die Nachweise vergessener Fakten (älteste zuerst), dann Fakten, deren
 * eigene Frist (`bis`) abgelaufen ist. Reicht das nicht, wird nichts gemerkt: `GedaechtnisVoll` (413-Satz, beginnt mit „Fehlgeschlagen“ —
 * so erkennen Werkzeug-Aufruf und Stapel den Fehlschlag). Rein, getestet (tests/agenten-datenschicht.test.ts).
 */
export class GedaechtnisVoll extends Error {
  readonly status = 413;
  constructor() { super(`Fehlgeschlagen: Das Gedächtnis ist voll (höchstens ${GRENZE.toLocaleString('de-DE')} Fakten) — erst Fakten unter Manni › Gedächtnis vergessen, dann neu merken. Nichts gemerkt.`); }
}
export function platzMachen(liste: readonly Fakt[], heute: string, grenze = GRENZE): Fakt[] | null {
  if (liste.length <= grenze) return [...liste];
  let ueber = liste.length - grenze;
  const raus = new Set<number>();
  // Liste: neueste zuerst — also von hinten (älteste) her.
  for (const regel of [(f: Fakt) => !!f.geloeschtAm, (f: Fakt) => !f.geloeschtAm && !!f.bis && f.bis < heute]) {
    for (let i = liste.length - 1; i >= 0 && ueber > 0; i--) if (!raus.has(i) && regel(liste[i])) { raus.add(i); ueber--; }
  }
  return ueber > 0 ? null : liste.filter((_, i) => !raus.has(i));
}

/**
 * Ein vergessener Fakt (Nachschliff 09.10.: „vergessen heißt vergessen“): nur Kennung, Raum, Art und die Zeitpunkte bleiben als Nachweis —
 * Thema, Satz, Herkunft und Frist sind weg. Vorher blieb der Satz mit `geloeschtAm` im Bestand (nur ausgeblendet). Rein.
 */
export function vergessenerFakt(f: Fakt): Fakt {
  return { id: f.id, zeit: f.zeit, tag: f.tag, art: f.art, thema: '', satz: '', raum: f.raum, geloeschtAm: f.geloeschtAm ?? new Date().toISOString() };
}
/** Altbestand säubern (beim nächsten Schreiben): vergessene Fakten, die noch Text tragen, auf den Nachweis kürzen. Rein, idempotent. */
export function ohneVergessenenText(liste: readonly Fakt[]): Fakt[] {
  return liste.map(f => (f.geloeschtAm && (f.thema || f.satz || f.woher || f.bis) ? vergessenerFakt(f) : f));
}

/** Zwei Fakten sind dasselbe, wenn Thema und Satz übereinstimmen. Verhindert,
 *  dass derselbe Hinweis bei jedem Gespräch erneut abgelegt wird. */
const kennung = (thema: string, satz: string) =>
  `${thema.toLowerCase().trim()}|${satz.toLowerCase().replace(/\s+/g, ' ').trim()}`;

/** Haushalt eines Merksatzes: der der Person (Raum bzw. schreibende Person), ohne Person der des Inhabers. */
async function haushaltVonRaum(raum: string | undefined, person?: string): Promise<string> {
  const { haushaltFuer } = await import('./entscheidungen');
  return haushaltFuer(person ?? (raum && raum !== 'gemeinsam' ? raum : null));
}

/**
 * Einen Fakt ablegen — der Raum ist Pflicht (Person oder „gemeinsam“): nie ein Rückfall auf eine feste Person (09.10.). `person` = wer schreibt
 * (bestimmt bei „gemeinsam“ den Haushalt). Seit 18.12. ins Fach seines Haushalts und Bereichs; „schon da?“ über alle Fächer des Haushalts + Altbestand.
 */
export async function merke(neu: Omit<Fakt, 'id' | 'zeit' | 'tag'>, opt: { person?: string } = {}): Promise<{ fakt: Fakt; neu: boolean }> {
  const fakt: Fakt = {
    ...neu,
    id: neueKennung('f'),
    zeit: new Date().toISOString(),
    tag: localDay(),
  };
  const haushalt = await haushaltVonRaum(neu.raum, opt.person);
  const ziel = ablageName(GEDAECHTNIS, haushalt, fachAus(GEDAECHTNIS, neu.bereich));
  const gleich = (f: Fakt) => !f.geloeschtAm && kennung(f.thema, f.satz) === kennung(fakt.thema, fakt.satz);
  for (const n of [...(await ablagenAlle(GEDAECHTNIS, haushalt)), GEDAECHTNIS.basis]) {
    if (n === ziel) continue;
    if (((await loadJson<Stand>(n))?.fakten ?? []).some(gleich)) return { fakt, neu: false };
  }
  let warNeu = true;
  await updateJson<Stand>(ziel, current => {
    const alle = ohneVergessenenText(current?.fakten ?? []);
    if (alle.some(gleich)) { warNeu = false; return { fakten: alle }; }
    const mitNeu = platzMachen([fakt, ...alle], fakt.tag);
    if (!mitNeu) throw new GedaechtnisVoll();
    return { fakten: mitNeu };
  });
  // Datenschutz-Säuberung des Altbestands (wie vor der Teilung „beim nächsten Schreiben“): NUR vergessene Fakten, die noch Text tragen, auf den
  // Nachweis kürzen — sonst bleibt er unberührt (kein Umzug, keine Migration; `updateJson` schreibt nicht, wenn sich nichts ändert).
  if (((await loadJson<Stand>(GEDAECHTNIS.basis))?.fakten ?? []).some(f => f.geloeschtAm && (f.thema || f.satz || f.woher || f.bis))) {
    await updateJson<Stand>(GEDAECHTNIS.basis, cur => ({ ...(cur ?? {}), fakten: ohneVergessenenText(cur?.fakten ?? []) }));
  }
  return { fakt, neu: warNeu };
}

/** Welche Bestände ein Leser öffnet: mit Raum (= Person) nur die Fächer ihres Haushalts in der Sicht (+ Altbestand), ohne Raum alle. */
async function bestaendeFuer(raum: string | undefined, bereich: Bereich | null | undefined): Promise<{ namen: string[]; privat: boolean }> {
  if (!raum || raum === 'gemeinsam') return { namen: [...(await ablagenAlle(GEDAECHTNIS)), GEDAECHTNIS.basis], privat: true };
  const { kontoSicht } = await import('@/lib/zugang/konto-sicht-server');
  // Fail-closed (Sicherheitsprüfung 19.12., c4): Lesefehler der Konto-Sicht → kein Privat-Fach, keine Privat-Merksätze (vorher `.catch(() => null)`
  // → `!undefined` = Privat frei).
  const privat = await kontoSicht(raum).then(k => !!k && !k.nurBusiness, () => false);
  const haushalt = await haushaltVonRaum(raum);
  return { namen: [...ablageFaecherFuerSicht(GEDAECHTNIS, bereich ?? null, privat).map(f => ablageName(GEDAECHTNIS, haushalt, f)), GEDAECHTNIS.basis], privat };
}

/**
 * Merksätze lesen — die EINE Stelle, durch die sie in einen Prompt gehen (Manni-Gespräch, frag_gedaechtnis). `bereich` (09.10. spät) = Bereich
 * des Gesprächs: nur Merksätze dieses Bereichs und die neutralen (ohne Bereich); ohne Angabe (Gespräch ohne Space, z. B. ein Kanal) alle.
 */
export async function lies(opt: { thema?: string; art?: FaktArt; raum?: Fakt['raum']; anzahl?: number; bereich?: Bereich | null } = {}): Promise<Fakt[]> {
  const { namen, privat } = await bestaendeFuer(opt.raum, opt.bereich);
  const heute = localDay();
  const roh: Fakt[] = [];
  for (const n of namen) roh.push(...((await loadJson<Stand>(n))?.fakten ?? []));
  roh.sort((a, b) => (a.zeit < b.zeit ? 1 : a.zeit > b.zeit ? -1 : 0));
  let liste = roh.filter(f => !f.geloeschtAm && (!f.bis || f.bis >= heute) && faktPasstZuBereich(f, opt.bereich) && (privat || f.bereich !== 'privat'));
  if (opt.raum) liste = liste.filter(f => f.raum === opt.raum || f.raum === 'gemeinsam');
  if (opt.art) liste = liste.filter(f => f.art === opt.art);
  if (opt.thema) {
    const suche = opt.thema.toLowerCase().trim();
    liste = liste.filter(f => f.thema.toLowerCase().includes(suche) || f.satz.toLowerCase().includes(suche));
  }
  return liste.slice(0, opt.anzahl ?? 200);
}

/**
 * Vergessen: der Text ist sofort weg (Nachschliff 09.10.) — es bleibt nur der Nachweis „Fakt X am … vergessen“ (`vergessenerFakt`: Kennung,
 * Raum, Art, Zeitpunkte). Altbestand mit `geloeschtAm` und Satz wird dabei mit gesäubert. Art. 15 und Konto-Export zeigen Vergessenes nie.
 */
export async function vergiss(id: string): Promise<boolean> {
  let gefunden = false;
  for (const n of [...(await ablagenAlle(GEDAECHTNIS)), GEDAECHTNIS.basis]) {
    if (!((await loadJson<Stand>(n))?.fakten ?? []).some(f => f.id === id && !f.geloeschtAm)) continue;
    await vergissIn(n, id, () => { gefunden = true; });
  }
  return gefunden;
}

/** Höchstlänge eines korrigierten Merksatzes — darüber lehnt die Route ab (413), nie gekürzt. */
export const SATZ_MAX = 400;

/**
 * Korrigieren (18.12., „Was Manni weiß“): der alte Satz wird vergessen (nur der Nachweis bleibt), der neue steht an seiner Stelle — im SELBEN
 * Bestand, in EINER Schreibung, mit Art, Thema, Raum, Bereich und Frist des alten. Der neue Satz stammt von der Person selbst (nie `fremd`).
 * Gibt den neuen Merksatz zurück oder null, wenn es den alten (nicht vergessenen) nicht gibt.
 */
export async function korrigiere(id: string, satz: string): Promise<Fakt | null> {
  const text = satz.trim();
  if (!text || text.length > SATZ_MAX) return null;
  for (const n of [...(await ablagenAlle(GEDAECHTNIS)), GEDAECHTNIS.basis]) {
    if (!((await loadJson<Stand>(n))?.fakten ?? []).some(f => f.id === id && !f.geloeschtAm)) continue;
    let neu: Fakt | null = null;
    await updateJson<Stand>(n, current => {
      const liste = ohneVergessenenText(current?.fakten ?? []);
      const alt = liste.find(f => f.id === id && !f.geloeschtAm);
      if (!alt) return { ...(current ?? {}), fakten: liste };
      const { fremd: _fremd, woher: _woher, ...kern } = alt;
      neu = { ...kern, id: neueKennung('f'), zeit: new Date().toISOString(), tag: localDay(), satz: text, woher: 'von Hand korrigiert' };
      return { ...(current ?? {}), fakten: [neu, ...liste.map(f => (f.id === id ? vergessenerFakt({ ...f, geloeschtAm: new Date().toISOString() }) : f))] };
    });
    if (neu) return neu;
  }
  return null;
}

async function vergissIn(name: string, id: string, treffer: () => void): Promise<void> {
  await updateJson<Stand>(name, current => {
    const liste = ohneVergessenenText(current?.fakten ?? []);
    return {
      fakten: liste.map(f => {
        if (f.id !== id || f.geloeschtAm) return f;
        treffer();
        return vergessenerFakt({ ...f, geloeschtAm: new Date().toISOString() });
      }),
    };
  });
}

/** Wörter einer Frage, die für die Auswahl zählen (≥ 4 Zeichen, klein, ohne Satzzeichen). */
const woerter = (t: string): Set<string> => new Set(t.toLocaleLowerCase('de-DE').split(/[^\p{L}\p{N}]+/u).filter(w => w.length >= 4));

/**
 * Was davon in jeden Prompt gehört. Bewusst knapp: das Gedächtnis wächst, der Platz im Kontext nicht. Neueste zuerst, nach Thema gebündelt,
 * gedeckelt. Seit 23.12. (Bewertung Lücke 9) mit der Frage: Themen, die die Frage berührt (Thema oder Satz teilt ein Wort mit ihr), stehen
 * vorn — sonst fiel ausgerechnet der passende Fakt hinter die Grenze. Was nicht mehr passt, wird nie still weggelassen: eine letzte Zeile
 * nennt, wie viele Themen fehlen, und den Weg dorthin (`frag_gedaechtnis`).
 */
export function fuerPrompt(fakten: Fakt[], maxZeichen = 1800, frage?: string): string {
  if (!fakten.length) return '';
  const nachThema = new Map<string, { saetze: string[]; text: string }>();
  for (const f of fakten) {
    const e = nachThema.get(f.thema) ?? { saetze: [], text: f.thema };
    if (e.saetze.length < 4) e.saetze.push(f.fremd ? `${f.satz} [aus fremdem Text]` : f.satz);
    e.text += ` ${f.satz}`;
    nachThema.set(f.thema, e);
  }
  const fw = frage ? woerter(frage) : new Set<string>();
  const trifft = (text: string): number => { let n = 0; for (const w of Array.from(woerter(text))) if (fw.has(w)) n++; return n; };
  // Stabil sortiert: Treffer zuerst (mehr Treffer weiter vorn), sonst die bisherige Reihenfolge (neueste zuerst).
  const themen = Array.from(nachThema.entries()).map(([thema, e], i) => ({ thema, saetze: e.saetze, rang: fw.size ? trifft(e.text) : 0, i }))
    .sort((x, y) => y.rang - x.rang || x.i - y.i);
  const zeilen: string[] = [];
  let laenge = 0;
  let fehlt = 0;
  for (const t of themen) {
    const zeile = `- ${t.thema}: ${t.saetze.join(' · ')}`;
    if (laenge + zeile.length > maxZeichen) { fehlt++; continue; }
    zeilen.push(zeile);
    laenge += zeile.length;
  }
  if (fehlt) zeilen.push(`- (+${fehlt} weitere Themen im Gedächtnis — frag_gedaechtnis findet sie)`);
  return zeilen.join('\n');
}
