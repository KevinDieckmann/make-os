// ─── Manni bekommt eine Stimme (14.12.: Sprachassistent mit Weckwort — eigene Stimme statt eines fremden Assistenten) ──────
// Rein, client- und server-sicher. Leitplanken (MANNI_PLAN.md › Stimme):
//   · Hören: der Ton geht NUR an unseren eigenen Server (whisper.cpp, lib/sprache/abschrift.ts) und wird dort nach Sekunden gelöscht —
//     nie an die Spracherkennung des Browsers (Chrome schickt sie an Google).
//   · Weckwort: was nicht mit dem Namen beginnt, wird verworfen — der Server gibt dann KEINEN Text zurück und speichert nichts.
//   · Sprechen auf dem Gerät: nur Stimmen, die dort selbst laufen (`localService`), nie eine Netz-Stimme des Browsers. Seit 21.12. (Inhaber: „Conrad“)
//     im Bereich Business zusätzlich die Stimme aus der Wolke über UNSEREN Server (lib/sprache/stimme-wolke.ts, Empfänger im Register) — Rückfall immer aufs Gerät.

/** Wie lange eine Äußerung höchstens dauert (Sekunden), bevor sie abgeschickt wird. */
export const OHR_MAX_SEK = 20;
/** So lange Stille (ms) nach dem Sprechen beendet eine Äußerung. */
export const OHR_STILLE_MS = 1200;
/** Kürzer als das (ms) gilt als Geräusch, nicht als Satz. */
export const OHR_MIN_MS = 400;
/** Lautstärke (RMS 0…1), ab der jemand spricht. */
export const OHR_SCHWELLE = 0.02;

const klein = (t: string) => t.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

/** Wie whisper den Namen schreibt: „Manni“, „Manny“, „Mani“, „Manie“ … — je Name die Varianten. */
export function weckVarianten(name: string): string[] {
  const n = klein(name).replace(/[^a-z]/g, '');
  if (!n) return [];
  const basis = new Set([n]);
  if (n.endsWith('i')) { basis.add(`${n.slice(0, -1)}y`); basis.add(`${n.slice(0, -1)}ie`); }
  if (/(.)\1/.test(n)) for (const v of [...basis]) basis.add(v.replace(/(.)\1/, '$1'));
  return [...basis];
}

const ANREDE = new Set(['hey', 'hei', 'hallo', 'hi', 'ok', 'okay', 'oke', 'na', 'du', 'he']);

/**
 * Text einer Äußerung → der Auftrag nach dem Weckwort, oder `null`, wenn der Name nicht vorne steht (dann wird alles verworfen).
 * Erlaubt: bis zu zwei Anrede-Wörter davor („Hey Manni, …“, „Okay Manni …“). Leerer Auftrag = nur gerufen ('').
 */
export function weckwortBefehl(text: string, name: string): string | null {
  const varianten = new Set(weckVarianten(name));
  if (!varianten.size) return null;
  const woerter = text.trim().split(/\s+/).filter(Boolean);
  for (let i = 0; i < Math.min(woerter.length, 3); i++) {
    const w = klein(woerter[i]).replace(/[^a-z]/g, '');
    if (varianten.has(w)) return woerter.slice(i + 1).join(' ').replace(/^[\s,.:;!?–-]+/, '').trim();
    if (!ANREDE.has(w)) return null;
  }
  return null;
}

/** Nur Stimmen auf dem Gerät — eine Netz-Stimme (`localService === false`) schickte den vorgelesenen Text an einen Dritten. */
export function nurGeraeteStimmen<T extends { localService?: boolean }>(stimmen: T[]): T[] {
  return stimmen.filter(v => v.localService !== false);
}
