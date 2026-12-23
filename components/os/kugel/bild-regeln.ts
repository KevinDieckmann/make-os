// ─── MAKE OS — Bild-Regeln der Brain-Ansichten (rein, 23.12.2026) ────────────────────────────────────────────────────────────────────
// Kevin 23.12.: „Grafiken nochmals verbessern, auch die Hirngrafiken … ich will nicht immer viel sehen, sondern das Wichtigste mit Klarheit.“
// EINE Stelle für das, was Netz und Sonnensystem zeichnen, OHNE selbst zu zeichnen (getestet in tests/brain-bild-regeln.test.ts):
//   · `leinwandDichte` — Schärfe auf hochauflösenden Schirmen (bis 3), bei sehr vielen Knoten höchstens 2 (jedes Bild bleibt flüssig);
//   · `kantenRuhe` — wie laut die Linien sind: ohne Auswahl sehr leise, mit Auswahl nur die des Gezeigten kräftig;
//   · `beschriftungenWaehlen` — Namen ohne Überlappung (gierig nach Gewicht, Pflicht-Namen zuerst), gekürzt mit „…“, nur im Bild;
//   · `schilderStapeln` — Namensschilder am Rand untereinander, nie übereinander, immer innerhalb der Fläche;
//   · `wachstum` — die Antwort-Zeile: welche Bereiche in den letzten Tagen wachsen.
// Keine Farben, kein DOM, keine Zeit aus der Uhr (heute kommt herein).

/** Kleinste Schrift für Namen im Bild (Kevin: „immer lesbar“). */
export const SCHRIFT_MIN = 12;
/** Ab so vielen Knoten zeichnet das Netz mit höchstens Dichte 2 (sonst kostet jedes Bild auf 4K zu viel). */
export const VIELE_KNOTEN = 6000;

/** Pixeldichte der 2D-Leinwand: die des Geräts, höchstens 3 (Handy und sehr große Netze: 2), nie unter 1. */
export function leinwandDichte(geraet: number | undefined, opt: { handy?: boolean; knoten?: number } = {}): number {
  const d = Number.isFinite(geraet) && (geraet as number) > 0 ? (geraet as number) : 1;
  const deckel = opt.handy || (opt.knoten ?? 0) > VIELE_KNOTEN ? 2 : 3;
  return Math.max(1, Math.min(deckel, d));
}

/** Leinwand auf eine Fläche einstellen — nur, wenn sich die Pixelgröße wirklich ändert (sonst löscht `width =` das Bild je Frame). */
export function leinwandMass(breiteCss: number, hoeheCss: number, dichte: number): { w: number; h: number } {
  return { w: Math.max(1, Math.round(breiteCss * dichte)), h: Math.max(1, Math.round(hoeheCss * dichte)) };
}

/** Deckkraft der Linien: ohne Auswahl leise (je mehr Knoten, desto leiser), mit Auswahl fast weg — nur die des Gezeigten tragen. */
export function kantenRuhe(knoten: number, auswahl: boolean): { rest: number; aktiv: number; schein: number } {
  const rest = auswahl ? 0.035 : knoten > 3000 ? 0.06 : knoten > 800 ? 0.09 : 0.14;
  return { rest, aktiv: 0.85, schein: 0.16 };
}

/** Text höchstens `max` Zeichen, sonst mit „…“ gekürzt (am Wortende, wenn eins nah ist). */
export function kuerzen(text: string, max: number): string {
  const t = text.trim();
  if (t.length <= max) return t;
  const roh = t.slice(0, Math.max(1, max - 1));
  const wort = roh.lastIndexOf(' ');
  return `${(wort > max * 0.6 ? roh.slice(0, wort) : roh).trimEnd()}…`;
}

export interface NamenKandidat {
  /** Kennung des Knotens (wird zurückgegeben). */
  i: number;
  /** Mittelpunkt des Knotens auf dem Schirm (CSS-px) und sein Radius. */
  x: number; y: number; r: number;
  /** Je größer, desto eher bekommt er einen Namen (Verbindungen, Aktualität). */
  gewicht: number;
  text: string;
  /** Pflicht (der Gezeigte): bekommt seinen Namen immer, als Erster. */
  pflicht?: boolean;
}
export interface Namensschild { i: number; text: string; x: number; y: number; w: number; h: number }
export interface NamenOptionen {
  breite: number; hoehe: number;
  /** Breite eines Texts in px (im Browser `measureText`, im Test eine Schätzung). */
  messen: (t: string) => number;
  schrift?: number;
  max?: number;
  zeichen?: number;
  /** Abstand zwischen Schildern. */
  luft?: number;
  /** Rechtecke, die frei bleiben (Bedienelemente, Karten). */
  frei?: readonly { x: number; y: number; w: number; h: number }[];
}

const ueberlappt = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }, luft: number) =>
  a.x < b.x + b.w + luft && b.x < a.x + a.w + luft && a.y < b.y + b.h + luft && b.y < a.y + a.h + luft;

/**
 * Welche Knoten einen Namen bekommen: Pflicht zuerst, dann nach Gewicht; ein Name steht unter seinem Knoten (sonst darüber), nie über
 * einem anderen Namen, nie über einem freien Rechteck, nie halb außerhalb. Höchstens `max` Namen — Klarheit vor Masse.
 */
export function beschriftungenWaehlen(kandidaten: readonly NamenKandidat[], o: NamenOptionen): Namensschild[] {
  const h = Math.max(SCHRIFT_MIN, o.schrift ?? SCHRIFT_MIN) + 4;
  const luft = o.luft ?? 4, max = o.max ?? 24, zeichen = o.zeichen ?? 34;
  const reihe = [...kandidaten].sort((a, b) => Number(!!b.pflicht) - Number(!!a.pflicht) || b.gewicht - a.gewicht || a.i - b.i);
  const belegt: { x: number; y: number; w: number; h: number }[] = [...(o.frei ?? [])];
  const aus: Namensschild[] = [];
  for (const k of reihe) {
    if (aus.length >= max && !k.pflicht) break;
    const text = kuerzen(k.text, zeichen);
    if (!text) continue;
    const w = Math.ceil(o.messen(text)) + 6;
    const lagen = [k.y + k.r + 3, k.y - k.r - 3 - h];
    for (const y of lagen) {
      const x = Math.min(Math.max(2, k.x - w / 2), o.breite - w - 2);
      const s = { x, y, w, h };
      if (y < 2 || y + h > o.hoehe - 2 || w > o.breite - 4) continue;
      if (!k.pflicht && belegt.some(b => ueberlappt(s, b, luft))) continue;
      belegt.push(s); aus.push({ i: k.i, text, ...s });
      break;
    }
  }
  return aus;
}

/**
 * Namensschilder am Rand (Bahnen des Sonnensystems): nach ihrer Wunsch-Höhe sortiert, jeweils mindestens `abstand` auseinander,
 * und so verschoben, dass der ganze Stapel in der Fläche bleibt (oben `oben`, unten `unten` frei). Gibt die Höhe je Kennung zurück.
 */
export function schilderStapeln(wunsch: readonly { key: string; y: number }[], o: { hoehe: number; abstand: number; oben?: number; unten?: number }): Map<string, number> {
  const oben = o.oben ?? 0, unten = o.hoehe - (o.unten ?? 0);
  const reihe = [...wunsch].sort((a, b) => a.y - b.y || a.key.localeCompare(b.key));
  const y = reihe.map(r => r.y);
  for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], oben, i ? y[i - 1] + o.abstand : -Infinity);
  // Läuft der Stapel unten hinaus, von unten nach oben zurückschieben (oben bleibt die Grenze, notfalls stehen sie dichter).
  for (let i = y.length - 1; i >= 0; i--) y[i] = Math.min(y[i], unten, i < y.length - 1 ? y[i + 1] - o.abstand : Infinity);
  for (let i = 0; i < y.length; i++) y[i] = Math.max(y[i], oben);
  return new Map(reihe.map((r, i) => [r.key, y[i]]));
}

export interface Wachstum { key: string; name: string; neu: number; gesamt: number }
/**
 * Die Antwort-Zeile: welche Gruppen (Bahnen) in den letzten `tage` Tagen Einträge bekamen, die stärksten zuerst (höchstens `max`).
 * `datum` als JJJJ-MM-TT, `heute` ebenso (Berliner Tag kommt vom Aufrufer).
 */
export function wachstum(gruppen: readonly { key: string; name: string; ids: readonly string[] }[], datumVon: (id: string) => string | null | undefined,
  heute: string, tage = 7, max = 2): Wachstum[] {
  const grenze = Date.parse(`${heute}T12:00:00Z`) - tage * 864e5;
  if (!Number.isFinite(grenze)) return [];
  const aus: Wachstum[] = [];
  for (const g of gruppen) {
    let neu = 0;
    for (const id of g.ids) { const d = datumVon(id); if (d && Date.parse(`${d}T12:00:00Z`) >= grenze) neu++; }
    if (neu > 0) aus.push({ key: g.key, name: g.name, neu, gesamt: g.ids.length });
  }
  return aus.sort((a, b) => b.neu - a.neu || a.name.localeCompare(b.name)).slice(0, max);
}

/** Satz zur Antwort-Zeile: „Wächst: Markttraktion +12, Planung +4 (7 Tage)“ bzw. „Diese Woche kam nichts Neues dazu.“ */
export function wachstumSatz(w: readonly Wachstum[], tage = 7): string {
  if (!w.length) return tage === 7 ? 'Diese Woche kam nichts Neues dazu.' : `In ${tage} Tagen kam nichts Neues dazu.`;
  return `Wächst: ${w.map(x => `${x.name} +${x.neu.toLocaleString('de-DE')}`).join(', ')} (${tage} Tage)`;
}
