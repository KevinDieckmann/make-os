// ─── Dateien im Manni-Chat · der Eingangs-Ort (rein, client-sicher; 18.12.) ─────────────────────────────────────────────────────────
// Eigene kleine Datei, damit die Regeln der Anhänge (lib/manni/chat-anhang.ts, auch vom Thread-Kern gelesen) die Aufgaben-Struktur nicht mitziehen.

import { FESTE_SPACES, sonstigeProjektId, wohinVorgabe } from '@/lib/aufgaben/struktur';
import { MANNI_EINGANG_NOTIZ, type ChatBereich } from './chat-anhang';

/**
 * Der Eingangs-Ort des Bereichs in der Aufgaben-Ablage: „Sonstige“ des ersten Firmen-Space (Business) bzw. des Privat-Space. Rein — dieselbe
 * Regel wie „wohin geht eine neue Aufgabe“ (`wohinVorgabe`), nie eine feste Firma im Code.
 */
export function manniEingang(bereich: ChatBereich): { projektId: string; bereich: ChatBereich; notiz: string } {
  return { projektId: sonstigeProjektId(wohinVorgabe(FESTE_SPACES, bereich)), bereich, notiz: MANNI_EINGANG_NOTIZ };
}
