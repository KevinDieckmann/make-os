// ─── Vision Control › mehrere Ansichten aus EINER Antwort, gestaffelt (19.12. abends, „geschmeidig“) ─────────────────────────────────────
// Kevin 19.12.: „er muss gleichzeitig viel öffnen und machen … die Bewegungen müssen sehr geschmeidig laufen“. Rein (ohne React, ohne DOM) — die
// Regeln, nach denen die Bühne mehrere Ansichten aufnimmt; gezeichnet wird in MissionRaster.tsx, gesammelt in ManniDock.tsx.
//   · Sammeln: Ansichten, die Manni im selben Zug kurz nacheinander wählt (parallele Werkzeuge), gehen ZUSAMMEN auf — nie erst eine Seite und
//     Augenblicke später das Raster darüber (das sprang). Ein kurzes Fenster (`SAMMEL_MS`), gedeckelt (`SAMMEL_MAX_MS`), damit eine einzelne
//     Ansicht kaum wartet.
//   · Reihenfolge = Reihenfolge der Wahl; höchstens vier (`FENSTER_MAX`) — die fünfte verdrängt die älteste (am Handy: Reiter, `blattDazu`).
//   · Staffel: neue Fenster gleiten nacheinander herein (`STAFFEL_MS` Abstand), nur über transform/opacity (app/globals.css › „Vision · Bewegung“).
//   · Laufende Arbeitsschritte: mehrere gleichzeitig („öffnet Pipeline ✓ · liest Rechnungen …“) als EINE Zeile mit Zähler.

import { FENSTER_MAX, fensterGrenze, fensterSauber, istGruppe, type Fenster } from './fenster';

/** Gemeinsame Dauer und Kurve aller Bühnen-Übergänge — dieselben Werte stehen als `--vision-dauer`/`--vision-kurve` in app/globals.css. */
export const BUEHNE_DAUER_MS = 420;
export const BUEHNE_KURVE = 'cubic-bezier(.22,1,.36,1)';
/** Abstand, in dem mehrere neue Fenster nacheinander hereingleiten (60–90 ms wirken wie EINE Bewegung, nicht wie ein Ruck). */
export const STAFFEL_MS = 75;
/** So lange sammelt die Bühne nach einer Wahl weitere Ansichten desselben Zugs … */
export const SAMMEL_MS = 160;
/** … aber nie länger als das ab der ersten (eine einzelne Ansicht soll sofort wirken). */
export const SAMMEL_MAX_MS = 420;

const eigen = (href: string) => /^\/os(?:[/?#]|$)/.test(href) && !href.includes('//');

/** Verzögerung des i-ten NEUEN Fensters einer Staffel (das erste sofort). Bei „weniger Bewegung“ alle sofort. */
export const staffelVerzug = (i: number, ruhig = false): number => (ruhig ? 0 : Math.max(0, Math.floor(i)) * STAFFEL_MS);

/**
 * Was die Bühne mit den gewählten Ansichten eines Zugs macht (rein): doppelte und fremde Adressen fallen weg, die Reihenfolge der Wahl bleibt,
 * höchstens vier — bei mehr verdrängt die jüngste die älteste. Eine Ansicht = die Seite selbst, ab zwei = Raster.
 */
export function ansichtenPlan(liste: readonly Fenster[], max = fensterGrenze()): { art: 'nichts' | 'seite' | 'raster'; fenster: Fenster[] } {
  const sauber: Fenster[] = [];
  for (const f of liste) {
    if (!f || typeof f.href !== 'string' || !eigen(f.href)) continue;
    const da = sauber.findIndex(x => x.href === f.href);
    if (da >= 0) continue;
    sauber.push(fensterSauber(f));
  }
  // Zusammenhang (22.12., A2): ab dem jüngsten Hauptobjekt zählt nur seine Gruppe — Hauptobjekt zuerst, bis zu vier, auch im klaren Bildschirm.
  const h = sauber.map(f => f.rolle === 'haupt').lastIndexOf(true);
  if (h >= 0) {
    const gruppe = [sauber[h], ...sauber.slice(h + 1).filter(f => f.rolle === 'bezug')].slice(0, FENSTER_MAX);
    if (istGruppe(gruppe)) return { art: 'raster', fenster: gruppe };
    return { art: 'seite', fenster: [{ titel: gruppe[0].titel, href: gruppe[0].href }] };
  }
  const fenster = sauber.slice(-Math.max(1, max)).map(f => ({ titel: f.titel, href: f.href, ...(f.schritt ? { schritt: f.schritt } : {}) }));
  return { art: fenster.length === 0 ? 'nichts' : fenster.length === 1 ? 'seite' : 'raster', fenster };
}

/** Aufteilung des Rasters (rein): zwei nebeneinander, drei = zwei oben und eines breit unten, vier = 2 × 2. */
export function rasterLage(n: number): { spalten: string; zeilen: string; breit: (i: number) => boolean } {
  return {
    spalten: '1fr 1fr',
    zeilen: n <= 2 ? '1fr' : '1fr 1fr',
    breit: i => n === 3 && i === 2,
  };
}

/**
 * Aufteilung eines Zusammenhangs (rein; 22.12., A2): das Fenster im Fokus groß links über alle Zeilen, die übrigen rechts untereinander in der
 * Reihenfolge der Liste. Eingeklappte Bezüge bekommen nur ihre Kopfzeile (`auto`); sind alle eingeklappt, nimmt eine leere Zeile den Rest auf.
 * Die Plätze werden über das Raster vergeben — die Reihenfolge im DOM bleibt, eingebettete Seiten laden beim Fokus-Wechsel nicht neu.
 */
export function gruppenLage(hrefs: readonly string[], fokus: string, zu: ReadonlySet<string> = new Set()): {
  spalten: string; zeilen: string; platz: Map<string, { spalte: string; zeile: string }>;
} {
  const f = hrefs.includes(fokus) ? fokus : hrefs[0];
  const rechts = hrefs.filter(h => h !== f);
  const zeilen = rechts.map(h => (zu.has(h) ? 'auto' : 'minmax(0, 1fr)'));
  if (rechts.length && rechts.every(h => zu.has(h))) zeilen.push('minmax(0, 1fr)');
  const platz = new Map<string, { spalte: string; zeile: string }>();
  if (f !== undefined) platz.set(f, { spalte: '1', zeile: '1 / -1' });
  rechts.forEach((h, i) => platz.set(h, { spalte: '2', zeile: String(i + 1) }));
  return { spalten: rechts.length ? 'minmax(0, 1.4fr) minmax(0, 1fr)' : '1fr', zeilen: zeilen.join(' ') || '1fr', platz };
}

/** Welche Fenster sind NEU gegenüber dem vorigen Stand (für die Staffel) — und an welcher Stelle der Staffel stehen sie? */
export function neueFenster(vorher: readonly Fenster[], jetzt: readonly Fenster[]): Map<string, number> {
  const alt = new Set(vorher.map(f => f.href));
  const neu = new Map<string, number>();
  for (const f of jetzt) if (!alt.has(f.href)) neu.set(f.href, neu.size);
  return neu;
}

// ── Sammeln (mit eingesetzter Uhr — testbar ohne echte Zeit) ─────────────────────────────────────────────────────────────────────────────

export interface Uhr { jetzt(): number; nach(ms: number, f: () => void): unknown; weg(h: unknown): void }

/**
 * Sammelt die Ansichten eines Zugs und übergibt sie gebündelt an `oeffnen` (Ergebnis von `ansichtenPlan`). Jede neue Wahl verlängert das
 * Fenster um `SAMMEL_MS`, höchstens bis `SAMMEL_MAX_MS` nach der ersten. Kommt nach dem Öffnen noch eine Ansicht im selben Zug, wird mit ALLEN
 * bisherigen neu geöffnet (dann als Raster, die schon offenen bleiben stehen). `fertig()` öffnet sofort (Ende der Antwort).
 */
export function ansichtenSammler(oeffnen: (plan: ReturnType<typeof ansichtenPlan>) => void, uhr: Uhr, o: { sammelMs?: number; maxMs?: number } = {}) {
  const sammelMs = o.sammelMs ?? SAMMEL_MS, maxMs = o.maxMs ?? SAMMEL_MAX_MS;
  const alle: Fenster[] = [];
  let offen = 0;          // wie viele davon schon auf der Bühne stehen
  let erste = 0, griff: unknown = null;
  const ausloesen = () => {
    if (griff !== null) { uhr.weg(griff); griff = null; }
    if (alle.length === offen) return;
    offen = alle.length;
    oeffnen(ansichtenPlan(alle));
  };
  return {
    /** Eine Ansicht wählen (doppelte zählen nicht). Gibt zurück, ob sie neu war. */
    dazu(f: Fenster): boolean {
      if (!f || !eigen(f.href) || alle.some(x => x.href === f.href)) return false;
      if (alle.length === offen) erste = uhr.jetzt();
      alle.push(f);
      if (griff !== null) uhr.weg(griff);
      const rest = Math.max(0, erste + maxMs - uhr.jetzt());
      griff = uhr.nach(Math.min(sammelMs, rest), () => { griff = null; ausloesen(); });
      return true;
    },
    /** Sofort öffnen, was noch wartet (Ende der Antwort, Abbruch). */
    fertig: ausloesen,
    /** Alles gewählt (in Reihenfolge) — auch das, was schon offen ist. */
    gewaehlt: (): readonly Fenster[] => alle,
  };
}

// ── Mehrere Arbeitsschritte zugleich ─────────────────────────────────────────────────────────────────────────────────────────────────

export interface SchrittKurz { stand: 'laeuft' | 'fertig' | 'fehler' | 'vorgeschlagen' }

/** Zusammenfassung paralleler Arbeitsschritte (rein): wie viele laufen gerade gleichzeitig, wie viele sind durch — und der Satz dazu. */
export function schritteLage(schritte: readonly SchrittKurz[]): { laufen: number; durch: number; gesamt: number; satz: string } {
  const laufen = schritte.filter(s => s.stand === 'laeuft').length;
  const gesamt = schritte.length;
  const durch = gesamt - laufen;
  const satz = laufen >= 2 ? `${laufen} Schritte laufen gleichzeitig${durch ? ` · ${durch} fertig` : ''}`
    : laufen === 1 && gesamt > 1 ? `${durch} von ${gesamt} fertig`
    : '';
  return { laufen, durch, gesamt, satz };
}

/**
 * Will die Person die neue Ansicht NEBEN die gerade gezeigte legen? (20.12., Rundgang: „Öffne zusätzlich die Rechnungen“ ersetzte die Pipeline,
 * obwohl Manni „nebeneinander“ sagte.) Erkennt Wörter wie zusätzlich · dazu · daneben · nebeneinander · parallel · auch noch.
 */
export function dazuGewuenscht(text: string): boolean {
  return /(^|[^\p{L}])(zusätzlich|zusaetzlich|dazu|daneben|nebeneinander|parallel|auch noch|ebenfalls)(?=$|[^\p{L}])/iu.test(String(text ?? ''));
}
