// ─── Belegpflicht für Zahlen (18.12., Ausbau „Manni messbar“) — rein, Server und Browser ──────────────────────────────────────────
// Eine Zahl in Mannis Antwort soll aus den Daten kommen, nicht aus dem Modell. Diese Prüfung ist bewusst einfach und deterministisch
// (kein zweiter Modellaufruf, keine Kosten): Sie zieht Geldbeträge, Prozentwerte und große Zahlen aus der Antwort und sieht nach, ob
// derselbe Wert in dem steht, was die Werkzeuge in DIESEM Zug geliefert haben — oder in der Frage selbst. Was nicht wörtlich vorkommt,
// meldet sie als „ohne Beleg“. Das ist ein Hinweis zum Nachprüfen, kein Urteil: eine Summe, die Manni selbst gebildet hat, steht auch
// nicht wörtlich in den Daten. Nie wird die Antwort deshalb geändert oder gekürzt.
// Ausgenommen: Datums- und Uhrzeitangaben, Jahreszahlen, Aufzählungsnummern, kleine Zahlen ohne Einheit (Mengen wie „drei Punkte“).

/** Eine Zahl aus einem Text: der Wert und so, wie sie dastand (für die Anzeige). */
export interface Zahl { wert: number; text: string; art: 'geld' | 'prozent' | 'zahl' }

const DATUM = /\b\d{1,2}\.\d{1,2}\.(?:\d{2,4})?|\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}:\d{2}(?::\d{2})?\b/g;
const ZAHL = /(?<![\w.,])(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d+))?(?:\s?(Mio\.?|Tsd\.?|k)(?![a-zäöüß]))?(?:\s?(€|EUR|Euro|%|Prozent)(?![a-zäöüß]))?/gi;
/** Ab hier zählt auch eine Zahl ohne Einheit (darunter sind es meist Mengen, Tage, Nummern). */
export const BELEG_AB = 1000;
/** Höchstens so viele Fundstellen in der Anzeige. */
export const BELEG_MAX = 6;

/** Deutsche Zahl → Wert („1.500,50“ → 1500.5; „12 Tsd.“ → 12000). */
function wertAus(ganz: string, komma: string | undefined, faktor: string | undefined): number {
  const basis = Number(`${ganz.replace(/\./g, '')}${komma ? `.${komma}` : ''}`);
  const f = !faktor ? 1 : /^mio/i.test(faktor) ? 1_000_000 : 1000;
  return basis * f;
}

/** Alle Zahlen eines Textes (ohne Datum/Uhrzeit). `alle` nimmt auch kleine Zahlen ohne Einheit — für die Quellen-Seite. */
export function zahlenAus(text: string, alle = false): Zahl[] {
  const ohneDatum = text.replace(DATUM, ' ');
  const aus: Zahl[] = [];
  for (const m of ohneDatum.matchAll(ZAHL)) {
    const [roh, ganz, komma, faktor, einheit] = m;
    const wert = wertAus(ganz, komma, faktor);
    if (!Number.isFinite(wert)) continue;
    const art: Zahl['art'] = !einheit ? 'zahl' : /%|prozent/i.test(einheit) ? 'prozent' : 'geld';
    if (!alle && art === 'zahl') {
      if (wert < BELEG_AB) continue;
      if (Number.isInteger(wert) && wert >= 1990 && wert <= 2100 && !ganz.includes('.')) continue; // Jahreszahl
    }
    aus.push({ wert, text: roh.trim(), art });
  }
  return aus;
}

/** Zwei Werte gelten als derselbe, wenn sie gleich sind oder sich nur durch Rundung unterscheiden (auf ganze Einheit bzw. eine Stelle). */
function gleich(a: number, b: number): boolean {
  if (a === b) return true;
  if (Math.round(a) === Math.round(b) && Math.abs(a - b) < 1) return true;
  return Math.abs(a - b) <= 0.051 && Math.round(a * 10) === Math.round(b * 10);
}

export interface BelegErgebnis {
  /** Geprüfte Zahlen der Antwort. */
  geprueft: number;
  /** Zahlen, die weder in den Werkzeug-Ergebnissen noch in der Frage stehen — so, wie sie in der Antwort stehen, ohne Dopplungen. */
  ohneBeleg: string[];
}

/**
 * Antwort gegen die Quellen des Zugs prüfen. `quellen` = Texte der Werkzeug-Ergebnisse dieses Zugs + die Frage der Person.
 * Ohne Quellen (kein Werkzeug gelaufen) gilt jede geprüfte Zahl als ohne Beleg — genau der Fall, vor dem die Regel schützt.
 */
export function belegPruefen(antwort: string, quellen: readonly string[]): BelegErgebnis {
  const zahlen = zahlenAus(antwort);
  if (!zahlen.length) return { geprueft: 0, ohneBeleg: [] };
  const bekannt = quellen.flatMap(q => zahlenAus(q, true)).map(z => z.wert);
  const ohne: string[] = [];
  for (const z of zahlen) {
    if (bekannt.some(b => gleich(b, z.wert))) continue;
    if (!ohne.includes(z.text)) ohne.push(z.text);
  }
  return { geprueft: zahlen.length, ohneBeleg: ohne.slice(0, BELEG_MAX) };
}

/** Der Hinweis unter der Antwort — oder null, wenn alles belegt ist. */
export function belegHinweis(ohneBeleg: readonly string[]): string | null {
  if (!ohneBeleg.length) return null;
  return ohneBeleg.length === 1
    ? `Die Zahl ${ohneBeleg[0]} steht so nicht in den abgerufenen Daten — bitte prüfen.`
    : `${ohneBeleg.length} Zahlen stehen so nicht in den abgerufenen Daten (${ohneBeleg.join(' · ')}) — bitte prüfen.`;
}

/**
 * Belegte Zahlen aus früheren Antworten desselben Gesprächs (20.12., Fehlalarm im Bild: „Gleicher Stand wie eben“ ohne neuen Werkzeugaufruf meldete
 * jede Zahl als ohne Beleg). Eine frühere Antwort zählt als Quelle — aber OHNE die Zahlen, die schon damals ohne Beleg waren, sonst würde eine
 * unbelegte Zahl durch Wiederholen „belegt“. Nur die letzten `n` Antworten von Manni.
 */
export function fruehereBelege(nachrichten: readonly { rolle: string; von?: string; text: string; ohneBeleg?: readonly string[] }[], n = 4): string[] {
  return nachrichten.filter(x => x.rolle === 'agent').slice(-n).map(x => {
    let t = x.text;
    for (const o of x.ohneBeleg ?? []) t = t.split(o).join(' ');
    return t;
  });
}
