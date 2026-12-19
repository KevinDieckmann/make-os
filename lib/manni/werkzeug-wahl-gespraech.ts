// ─── Manni: die Werkzeug-Wahl bleibt im Gespräch stehen (rein, 19.12.2026) ──────────────────────────────────────────────────
// Gemessen im ersten Lauf mit echtem Modell: die Wahl je Zug (lib/manni/werkzeug-wahl.ts) wechselt mit jeder Frage ein wenig — und weil die
// Werkzeuge VOR dem Grundauftrag in der Anfrage stehen (tools → system → messages), schrieb JEDER Zug den Cache neu (rund 10–15 Cent statt
// 1 Cent fürs Lesen). Darum: innerhalb eines Gesprächs kommen Werkzeuge nur DAZU. Die Wahl dieses Zugs wird mit der Wahl der früheren Fragen
// desselben Gesprächs vereinigt (jede mit den Rechten und dem Modus von JETZT gerechnet — nichts kommt herein, was die Person gerade nicht haben
// darf). Solange eine Frage nichts Neues braucht, bleibt die Liste Byte für Byte gleich und der Cache trägt.
// Grenze: die Wahl EINES Zugs bleibt bei 20 (Entscheidung 09.10.); im Gespräch dürfen es bis `GESPRAECH_GRENZE` werden. Passt die Vereinigung
// nicht, fallen die Werkzeuge der ÄLTESTEN Fragen zuerst weg (dann wird einmal neu geschrieben) — die Wahl dieses Zugs fehlt nie.
// Sicherheit: reine Auswahl aus dem, was `manniWerkzeugWahl` für diese Person und diesen Modus ohnehin anbieten würde; kein Werkzeug des anderen
// Modus, kein gesperrtes. Wächter tests/manni-werkzeug-wahl-gespraech.test.ts.

export const GESPRAECH_GRENZE = 30;
/** So viele frühere Fragen zählen (die jüngsten). */
export const GESPRAECH_FRAGEN = 10;

export interface Wahl { namen: string[]; bereiche: string[] }

/**
 * `jetzt` = Wahl dieses Zugs; `fruehereFragen` = frühere Fragen der Person, älteste zuerst; `waehle(frage, davor)` rechnet die Wahl einer
 * früheren Frage mit den Rechten von jetzt (`davor` = die zwei Fragen vor ihr — wie der Zug selbst rechnet). `fest` = Namen, die nicht mitzählen
 * (Oberflächen-Werkzeuge) und immer bleiben.
 * Von der ältesten zur jüngsten gefaltet: jede Frage bringt ihre Werkzeuge dazu; passt es nicht mehr unter die Grenze, beginnt die Liste mit
 * DIESER Frage neu (alles Ältere fällt weg, einmal wird neu geschrieben). So hängt die Liste nur an der Folge der Fragen: der nächste Zug hat
 * dieselbe Liste oder mehr — nie eine anders gemischte.
 */
export function wahlImGespraech(jetzt: Wahl, fruehereFragen: readonly string[], waehle: (frage: string, davor: readonly string[]) => Wahl, o: { grenze?: number; fest?: readonly string[] } = {}): Wahl {
  const grenze = o.grenze ?? GESPRAECH_GRENZE;
  const fest = new Set(o.fest ?? []);
  const zahl = (l: readonly string[]) => l.filter(n => !fest.has(n)).length;
  const fragen = fruehereFragen.filter(f => typeof f === 'string' && f.trim()).slice(-GESPRAECH_FRAGEN);
  const folge: Wahl[] = [...fragen.map((f, i) => waehle(f, fragen.slice(Math.max(0, i - 2), i))), jetzt];
  let namen: string[] = [];
  let bereiche: string[] = [];
  for (const w of folge) {
    const neu = w.namen.filter(n => !namen.includes(n));
    if (zahl(namen) + zahl(neu) > grenze) { namen = [...w.namen]; bereiche = [...w.bereiche]; continue; }
    namen.push(...neu);
    for (const b of w.bereiche) if (!bereiche.includes(b)) bereiche.push(b);
  }
  // Feste Reihenfolge der Bereiche (alphabetisch) — der Katalog-Text hängt daran und soll über die Züge gleich bleiben.
  return { namen, bereiche: [...bereiche].sort() };
}
