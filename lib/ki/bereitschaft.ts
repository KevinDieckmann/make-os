// ─── Ist gerade ein Modell erreichbar? (18.12.2026, „ausfallsicher“) — Server ─────────────────────────────────────────────────────
// Ein kleiner Zustand für die Oberfläche (Manni-Chat, Vision Control) und die Route `GET /api/manni/bereit`: `{ bereit, grund?, anbieter?,
// rueckfall? }` — nie Schlüssel, Projekt, Konto oder Beträge. Dieselbe Auswahl wie ein echter Aufruf (lib/anthropic.ts `kiAufruf`):
//   · ohne Anbieter-Tor: Anthropic direkt, solange Schlüssel da, Guthaben nicht pausiert und nicht eben gestört — sonst ein erlaubter
//     Ersatz-Zugang (lib/ki/tor.ts `textErsatz`), sonst nicht bereit mit Grund
//   · mit Anbieter-Tor: `anbieterWaehlen` für allgemeine Daten mit den gerade pausierten Zugängen
// Person-gebundene Schalter (Hintergrund-KI, Bereiche, Einwilligungen) prüft erst der Aufruf selbst — dieser Zustand sagt nur, ob ÜBERHAUPT
// ein Modell antworten kann. Lesen schreibt nichts (auch keine Budget-Glocke).

import type { AnbieterId } from './anbieter';
import type { KiOffline } from './ausfall';

export type BereitGrund = KiOffline | 'budget';
export interface KiBereitschaft {
  bereit: boolean;
  /** Warum nicht (bzw. warum ein Ersatz läuft). */
  grund?: BereitGrund;
  /** Welcher Zugang antworten würde. */
  anbieter?: AnbieterId;
  /** true = nicht die erste Wahl, sondern ein Ersatz-Zugang (die erste Wahl ist gerade nicht nutzbar). */
  rueckfall?: boolean;
}

/** Gibt es in dieser Instanz überhaupt einen Text-Zugang (Schlüssel oder erlaubter Ersatz)? Für den Kurzweg „kein Schlüssel“ der Chat-Route. */
export async function textZugangVorhanden(): Promise<boolean> {
  const { hasAnthropicKey } = await import('@/lib/anthropic');
  if (hasAnthropicKey()) return true;
  const { textErsatz } = await import('./tor');
  return !!(await textErsatz(['allgemein'], ['anthropic']));
}

export async function kiBereitschaft(): Promise<KiBereitschaft> {
  const [{ hasAnthropicKey, guthabenLeer, gestoerteZugaenge }, tor, { torModus }, { anbieterWaehlen }] = await Promise.all([
    import('@/lib/anthropic'), import('./tor'), import('./konfig'), import('./anbieter'),
  ]);
  if (await tor.budgetErreicht()) return { bereit: false, grund: 'budget' };
  const leer = guthabenLeer();
  const gestoert = gestoerteZugaenge();
  const modus = torModus();
  if (modus === 'aus') {
    const schluessel = hasAnthropicKey();
    if (schluessel && !leer && !gestoert.includes('anthropic')) return { bereit: true, anbieter: 'anthropic' };
    const grund: KiOffline = !schluessel ? 'kein-zugang' : leer ? 'guthaben' : 'stoerung';
    const e = await tor.textErsatz(['allgemein'], ['anthropic', ...gestoert.filter(id => id !== 'anthropic')]);
    if (e) return { bereit: true, anbieter: e.anbieter, rueckfall: true, grund };
    return { bereit: false, grund };
  }
  const pausiert: AnbieterId[] = [...(leer ? ['anthropic' as const] : []), ...gestoert.filter(id => !(leer && id === 'anthropic'))];
  const zustand = await tor.anbieterZustaende();
  const w = anbieterWaehlen({ faehigkeit: 'text', kategorien: ['allgemein'], zustand, streng: modus === 'streng', ausgefallen: pausiert });
  if (w.ok) {
    if (!w.rueckfall || !pausiert.length) return { bereit: true, anbieter: w.anbieter };
    return { bereit: true, anbieter: w.anbieter, rueckfall: true, grund: leer ? 'guthaben' : 'stoerung' };
  }
  if (w.grund === 'anbieter-ausgefallen') return { bereit: false, grund: leer ? 'guthaben' : 'stoerung' };
  return { bereit: false, grund: 'kein-zugang' };
}
