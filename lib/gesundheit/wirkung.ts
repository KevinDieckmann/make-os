// ─── Was hing mit meiner Erholung zusammen? · Jahres-Raster (24.12.) — rein, Server UND Browser ─────────────────────────────────────
// Zwei Rechnungen aus den EIGENEN Daten einer Person (Art. 9 — gelesen nur über lib/gesundheit/wirkung-server.ts, an Manni nur über
// `gesundheit_lage` mit Einwilligung (b)). Nichts wird gespeichert, nichts geraten, kein Rat.
//
// 1) Wirkungs-Liste (Vorbild: Tagebuch-/Monatsauswertung von Fitness-Trackern): für jedes eigene Ja/Nein-Verhalten der letzten
//    `WIRKUNG.tage` (90) Tage — Routine erledigt/nicht erledigt (nur an Tagen, an denen sie dran war), Reha-Übungen gemacht, eine
//    Erholungsart eingetragen, Training — wird die Recovery des NÄCHSTEN Morgens an Ja-Tagen mit der an Nein-Tagen verglichen.
//    Ein Tag zählt nur mit Recovery am Folgetag. Gezeigt wird ein Verhalten erst ab `WIRKUNG.mindestJa` Ja- UND `WIRKUNG.mindestNein`
//    Nein-Tagen (sonst nur gezählt). Unterschied = Schnitt Ja − Schnitt Nein in Prozentpunkten der Recovery, eingeordnet mit festen
//    Schwellen `WIRKUNG_SCHWELLEN`:
//       ≥ +8 pp  deutlich höher · ≥ +3 pp  höher · zwischen −3 und +3 pp  kaum Unterschied · ≤ −3 pp  niedriger · ≤ −8 pp  deutlich niedriger
//    Immer mit dem festen Satz `WIRKUNG_SATZ` („Zusammenhang, keine Ursache …“). Nie eine Empfehlung — die Wörter beschreiben nur.
// 2) Jahres-Raster: eine Zelle je Tag über 52 Wochen (364 Zellen, Montag bis Sonntag, letzte Spalte = laufende Woche), Wert = eigene
//    Übungs-/Trainingseinheiten des Tages, zweite Sicht Recovery. Tage ohne Eintrag sind ruhig grau — nie rot, keine Serie, kein Druck.

export const WIRKUNG = { tage: 90, mindestJa: 5, mindestNein: 5, zeilenMax: 12 } as const;
/** Feste Schwellen in Prozentpunkten Recovery (Ja-Schnitt minus Nein-Schnitt). */
export const WIRKUNG_SCHWELLEN = { deutlich: 8, spuerbar: 3 } as const;
export const WIRKUNG_SATZ = 'Zusammenhang, keine Ursache — andere Dinge können mitspielen.';

export const WIRKUNG_KLASSEN = ['deutlich-hoeher', 'hoeher', 'kaum', 'niedriger', 'deutlich-niedriger'] as const;
export type WirkungKlasse = (typeof WIRKUNG_KLASSEN)[number];
export const WIRKUNG_KLASSE_WORT: Readonly<Record<WirkungKlasse, string>> = {
  'deutlich-hoeher': 'deutlich höher', hoeher: 'höher', kaum: 'kaum Unterschied', niedriger: 'niedriger', 'deutlich-niedriger': 'deutlich niedriger',
};

export const VERHALTEN_ARTEN = ['routine', 'reha', 'erholung', 'training'] as const;
export type VerhaltenArt = (typeof VERHALTEN_ARTEN)[number];

/** Ein eigenes Ja/Nein-Verhalten: an welchen Tagen Ja, an welchen Nein (Tage, an denen es nicht dran war, fehlen in beiden). */
export interface Verhalten {
  art: VerhaltenArt;
  /** Routine: Kennung; Erholung: Erholungsart; sonst leer. Geht nie in ein Bild — dort steht nur `nr`/`erholungArt`. */
  schluessel: string;
  /** Wort für die Antwort an die Person selbst (Routinen-Name, Erholungsart) — nie im Bild. */
  wort: string;
  ja: readonly string[];
  nein: readonly string[];
}

export interface WirkungZeile {
  art: VerhaltenArt;
  schluessel: string;
  wort: string;
  ja: number;
  nein: number;
  mittelJa: number;
  mittelNein: number;
  /** Ja − Nein in Prozentpunkten, auf eine Stelle gerundet. */
  diff: number;
  klasse: WirkungKlasse;
}

export interface WirkungListe {
  von: string;
  bis: string;
  /** Tage im Fenster mit Recovery am Folgetag. */
  tageMitRecovery: number;
  zeilen: WirkungZeile[];
  /** Verhalten mit zu wenigen Ja- oder Nein-Tagen (nur gezählt). */
  zuWenig: number;
  weitere: number;
}

const zwei = (n: number) => String(n).padStart(2, '0');
/** Tag + n Tage (UTC-Mittag, ohne Zeitzone der Maschine). */
export function tagPlus(tag: string, n: number): string {
  const d = new Date(`${tag}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n);
  return `${d.getUTCFullYear()}-${zwei(d.getUTCMonth() + 1)}-${zwei(d.getUTCDate())}`;
}
const runde1 = (n: number) => Math.round(n * 10) / 10;
const mittel = (a: readonly number[]) => a.reduce((s, x) => s + x, 0) / a.length;

/** Einordnung eines Unterschieds (pp) nach den festen Schwellen. */
export function wirkungKlasse(diff: number): WirkungKlasse {
  const d = runde1(diff);
  if (d >= WIRKUNG_SCHWELLEN.deutlich) return 'deutlich-hoeher';
  if (d >= WIRKUNG_SCHWELLEN.spuerbar) return 'hoeher';
  if (d <= -WIRKUNG_SCHWELLEN.deutlich) return 'deutlich-niedriger';
  if (d <= -WIRKUNG_SCHWELLEN.spuerbar) return 'niedriger';
  return 'kaum';
}

/** Fenster der Verhaltens-Tage: die letzten 90 Tage bis gestern (heute hat noch keinen Folgemorgen). */
export function wirkungFenster(heute: string): { von: string; bis: string } {
  return { von: tagPlus(heute, -WIRKUNG.tage), bis: tagPlus(heute, -1) };
}

/**
 * Die Wirkungs-Liste. `recovery` = Recovery (0–100) je Tag des Aufwachens — für ein Verhalten am Tag d zählt `recovery[d + 1]`.
 * Sortiert nach Betrag des Unterschieds (größter zuerst), bei Gleichstand nach Ja-Tagen; höchstens `WIRKUNG.zeilenMax`.
 */
export function wirkungListe(heute: string, recovery: Readonly<Record<string, number | undefined>>, verhalten: readonly Verhalten[]): WirkungListe {
  const { von, bis } = wirkungFenster(heute);
  const folge = (d: string): number | null => {
    const r = recovery[tagPlus(d, 1)];
    return typeof r === 'number' && Number.isFinite(r) && r >= 0 && r <= 100 ? r : null;
  };
  let tageMitRecovery = 0;
  for (let d = von; d <= bis; d = tagPlus(d, 1)) if (folge(d) !== null) tageMitRecovery++;
  const zeilen: WirkungZeile[] = [];
  let zuWenig = 0;
  for (const v of verhalten) {
    const jaSet = new Set(v.ja.filter(d => d >= von && d <= bis));
    const neinSet = new Set(v.nein.filter(d => d >= von && d <= bis && !jaSet.has(d)));
    const ja = [...jaSet].map(folge).filter((x): x is number => x !== null);
    const nein = [...neinSet].map(folge).filter((x): x is number => x !== null);
    if (ja.length < WIRKUNG.mindestJa || nein.length < WIRKUNG.mindestNein) { zuWenig++; continue; }
    const mJ = mittel(ja), mN = mittel(nein), diff = runde1(mJ - mN);
    zeilen.push({ art: v.art, schluessel: v.schluessel, wort: v.wort, ja: ja.length, nein: nein.length, mittelJa: runde1(mJ), mittelNein: runde1(mN), diff, klasse: wirkungKlasse(diff) });
  }
  zeilen.sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff) || b.ja - a.ja || a.schluessel.localeCompare(b.schluessel));
  return { von, bis, tageMitRecovery, zeilen: zeilen.slice(0, WIRKUNG.zeilenMax), zuWenig, weitere: Math.max(0, zeilen.length - WIRKUNG.zeilenMax) };
}

/** Beschreibender Satz zu einer Zeile — nie ein Rat („solltest“, „empfehle“ …). */
export function wirkungZeileSatz(z: Pick<WirkungZeile, 'wort' | 'ja' | 'nein' | 'mittelJa' | 'mittelNein' | 'diff' | 'klasse'>): string {
  const pp = `${z.diff > 0 ? '+' : ''}${String(z.diff).replace('.', ',')} Punkte`;
  return `${z.wort}: Recovery am Morgen danach ${String(z.mittelJa).replace('.', ',')} % an ${z.ja} Ja-Tagen gegen ${String(z.mittelNein).replace('.', ',')} % an ${z.nein} Nein-Tagen — ${WIRKUNG_KLASSE_WORT[z.klasse]} (${pp})`;
}

// ── Jahres-Raster ────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const JAHR = { wochen: 52, zellen: 364, einheitenMax: 50 } as const;

/** Montag der Woche von `tag`. */
export function montag(tag: string): string {
  const wt = new Date(`${tag}T12:00:00Z`).getUTCDay();
  return tagPlus(tag, -((wt + 6) % 7));
}

/** Erster Tag des Rasters: Montag der Woche 51 Wochen vor der laufenden — 52 Spalten × 7 Zeilen = 364 Zellen. */
export function jahrVon(heute: string): string {
  return tagPlus(montag(heute), -7 * (JAHR.wochen - 1));
}

export interface JahrDaten {
  von: string;
  heute: string;
  /** 364 Werte: Einheiten des Tages (0 = Pause), null = Tag liegt nach heute. */
  einheiten: (number | null)[];
  /** 364 Werte: Recovery des Tages (0–100), null = kein Wert bzw. Zukunft. */
  recovery: (number | null)[];
}

export function jahrDaten(heute: string, einheitenJeTag: Readonly<Record<string, number | undefined>>, recovery: Readonly<Record<string, number | undefined>>): JahrDaten {
  const von = jahrVon(heute);
  const einheiten: (number | null)[] = [];
  const rec: (number | null)[] = [];
  for (let i = 0; i < JAHR.zellen; i++) {
    const d = tagPlus(von, i);
    if (d > heute) { einheiten.push(null); rec.push(null); continue; }
    const e = einheitenJeTag[d];
    einheiten.push(typeof e === 'number' && Number.isFinite(e) && e > 0 ? Math.min(JAHR.einheitenMax, Math.round(e)) : 0);
    const r = recovery[d];
    rec.push(typeof r === 'number' && Number.isFinite(r) && r >= 0 && r <= 100 ? Math.round(r) : null);
  }
  return { von, heute, einheiten, recovery: rec };
}

/** Farbstufe 0–4 (0 = ruhig grau). Einheiten: 0 · 1 · 2 · 3 · ≥ 4; Recovery: kein Wert · < 34 · < 50 · < 67 · ≥ 67 — alles im Akzent, nie rot. */
export function jahrStufe(sicht: 'einheiten' | 'recovery', v: number | null): 0 | 1 | 2 | 3 | 4 {
  if (v === null) return 0;
  if (sicht === 'einheiten') return (v <= 0 ? 0 : v >= 4 ? 4 : v) as 0 | 1 | 2 | 3 | 4;
  return v < 34 ? 1 : v < 50 ? 2 : v < 67 ? 3 : 4;
}
