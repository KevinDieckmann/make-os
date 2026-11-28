// ─── MAKE OS — „Wir“ in Worten (28.11., Abendlicht der privaten Instanz) ───────────────────────────────────────────────────────
// Kevin 28.11.: „nicht so, als wenn das Business ist und überall Zahlen, Zahlen, Zahlen, sondern es geht ja darum, dass wir uns näher
// Verbindungen aufbauen.“ Der Pflege-Rhythmus (lib/familie/logik.ts) bleibt die eine Rechnung — hier wird er nur in Worte übersetzt:
// ein Satz über das Paar und höchstens EIN sanfter Vorschlag. Nie eine Zahl, nie eine Person einzeln. Rein, getestet (tests/abendlicht.test.ts).

import type { Rhythmus } from './logik';

export interface WirSatz { satz: string; vorschlag: string | null }

/** Ein Vorschlag je Baustein des Rhythmus — eine Einladung, kein Befund. */
export const WIR_VORSCHLAG: Record<string, string> = {
  gespraech: 'Ein ruhiges Gespräch zu zweit diese Woche täte euch gut.',
  paarzeit: 'Plant einen Abend nur für euch zwei.',
  rituale: 'Zehn Minuten am Tag nur für euch — das trägt.',
  neues: 'Erlebt mal wieder etwas Neues zusammen.',
  wertschaetzung: 'Sagt euch heute, was ihr aneinander schätzt.',
  reparatur: 'Etwas ist noch offen zwischen euch — sprecht es sanft an.',
  grenzen: 'Lasst die Arbeit am Abend draußen.',
  karten: 'Schaut gemeinsam, wer im Alltag gerade was trägt.',
  tage: 'Ein wichtiger Tag steht an — denkt rechtzeitig daran.',
};

const SATZ: Record<Rhythmus['stufe'], string> = {
  'im-takt': 'Ihr seid gerade schön im Takt miteinander.',
  stabil: 'Ihr seid gut miteinander verbunden.',
  'aus-dem-takt': 'Der Alltag war zuletzt laut — gönnt euch bald Zeit zu zweit.',
  fundament: 'Ihr habt euch etwas aus den Augen verloren. Ein ruhiger Abend zu zweit hilft am meisten.',
  pause: 'Gerade ist eine Ausnahmezeit — ihr dürft euch Ruhe gönnen.',
  leer: 'Schön, dass ihr hier seid. Fangt klein an: mit eurem nächsten Gespräch zu zweit.',
};

/** Der Rhythmus in Worten: ein Satz, dazu der Baustein mit der größten Wirkung als Vorschlag (im Takt, Pause, leer: keiner). */
export function wirSatz(r: Rhythmus): WirSatz {
  const satz = SATZ[r.stufe] ?? SATZ.leer;
  if (r.stufe === 'im-takt' || r.stufe === 'pause' || r.stufe === 'leer') return { satz, vorschlag: null };
  const hebel = r.bausteine.filter(b => b.wert < 1 && WIR_VORSCHLAG[b.id]).sort((a, b) => b.gewicht * (1 - b.wert) - a.gewicht * (1 - a.wert))[0];
  return { satz, vorschlag: hebel ? WIR_VORSCHLAG[hebel.id] : null };
}
