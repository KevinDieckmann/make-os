// ─── Manni offline: EIN verständlicher Satz, wenn kein Modell antworten kann (18.12.2026) — rein ─────────────────────────────────
// Anlass: Das KI-Guthaben beim Anbieter war leer, und Manni antwortete gar nicht — im Chat stand kein Grund. Jetzt sagt der Chat (Route
// `/api/kimmi`, Strom und JSON) in einem Satz, WAS los ist und WAS ohne KI trotzdem geht. Der Grund kommt typisiert aus dem Modellaufruf
// (lib/ki/ausfall.ts: `offline` bzw. `ki-offline:<grund>`; Budget = `ki-gesperrt:budget`). Keine Namen, keine Beträge, keine Technik.

import { offlineCode, offlineGrund, type ErgebnisKurz, type KiOffline } from '@/lib/ki/ausfall';

export type ManniOfflineGrund = KiOffline | 'budget';

/** Was ohne KI weiter funktioniert — ein Satz, überall gleich. */
export const OHNE_KI_GEHT = 'Ohne KI geht trotzdem: Freigaben entscheiden, „Was hängt“ ansehen und alle Seiten wie gewohnt benutzen.';

const WAS_LOS: Record<ManniOfflineGrund, string> = {
  guthaben: 'Das KI-Guthaben beim Anbieter ist aufgebraucht, und ein gleich gut geschützter Ersatz-Zugang ist nicht eingerichtet — bitte beim Anbieter aufladen (ein Inhaber).',
  stoerung: 'Der KI-Anbieter hat gerade eine Störung (überlastet, bremst die Anfragen oder ist nicht erreichbar), und ein gleich gut geschützter Ersatz-Zugang ist nicht eingerichtet — bitte in ein paar Minuten noch einmal.',
  'kein-zugang': 'In dieser Instanz ist kein KI-Zugang eingerichtet, oder der Schlüssel wird vom Anbieter abgelehnt — ein Inhaber kann das unter Einstellungen › Head of IT prüfen.',
  budget: 'Das KI-Budget dieser Instanz ist erreicht — ein Inhaber kann es unter Einstellungen › Datenschutz › KI anheben.',
};

/** Der Satz für den Chat (rein): was los ist + was ohne KI geht. */
export function manniOfflineSatz(grund: ManniOfflineGrund): string {
  return `Ich bin gerade offline. ${WAS_LOS[grund]} ${OHNE_KI_GEHT}`;
}

/** Aus einem Modell-Ergebnis: Grund, Code für die Oberfläche und Satz — null, wenn es kein Ausfall (und kein erreichtes Budget) ist. */
export function manniOffline(r: ErgebnisKurz | null | undefined): { grund: ManniOfflineGrund; code: string; satz: string } | null {
  if (!r || r.ok) return null;
  if (r.error === 'ki-gesperrt:budget') return { grund: 'budget', code: 'ki-gesperrt:budget', satz: manniOfflineSatz('budget') };
  const g = offlineGrund(r);
  return g ? { grund: g, code: offlineCode(g), satz: manniOfflineSatz(g) } : null;
}

// ── Fehler mit Ausweg im Gespräch (19.12., Bewertung „Fehler mit Ausweg“) — rein ──────────────────────────────────────────────────────────
// Statt „Ich bin gerade nicht erreichbar.“ sagt das Dock, WAS schiefging (soweit bekannt), bietet „Nochmal senden“ an (derselbe Satz, dieselbe
// `anfrageId` — ein Zug, der auf dem Server doch gelungen ist, läuft so nicht doppelt) und zeigt offline, was ohne KI geht.

export interface Fehlschlag { netz?: boolean; unterbrochen?: boolean; status?: number; satz?: string | null }

const GRUND_MAX = 420;

/** Der Grund in einem Satz — der Satz des Servers gewinnt (er nennt schon, was los ist), sonst nach Art des Fehlschlags. Nie Technik, nie Rohdaten. */
export function fehlschlagGrund(f: Fehlschlag): string {
  const satz = typeof f.satz === 'string' ? f.satz.trim() : '';
  if (satz) return satz.length > GRUND_MAX ? `${satz.slice(0, GRUND_MAX - 1)}…` : satz;
  if (f.netz) return 'Der Server war nicht erreichbar — vermutlich fehlt gerade das Netz.';
  if (f.unterbrochen) return 'Die Verbindung ist mitten in der Antwort abgerissen.';
  if (f.status === 401) return 'Deine Anmeldung ist abgelaufen — bitte neu anmelden.';
  if (f.status === 403) return 'Dafür fehlt diesem Konto der Zugang.';
  if (f.status === 413) return 'Die Nachricht ist zu groß — bitte kürzen oder eine Datei weniger anhängen.';
  if (f.status === 429) return 'Gerade kommen zu viele Anfragen — bitte einen Moment warten.';
  if (f.status && f.status >= 500) return 'Der Server hatte einen Fehler bei dieser Anfrage.';
  return 'Die Antwort kam nicht an.';
}

/** Ein Chip, der ohne KI geht: ein Startbefehl (startet einen geführten Ablauf) oder „öffne …“ (öffnet eine Seite). */
export interface OhneKiChip { etikett: string; art: 'ablauf' | 'oeffnen'; satz: string }

/**
 * Was Manni offline anbietet — je Modus. Jeder Satz MUSS ohne Modell auflösbar sein: Startbefehle über `befehlErkennen` (lib/manni/befehle.ts),
 * „öffne …“ über `oeffnenBefehl` (lib/manni/oeffnen.ts). Der Wächter (tests/vision-tempo-freigaben.test.ts) prüft jeden Eintrag gegen beide.
 * Keine Namen, keine Firmen — nur Seiten und Runden, die es in jeder Instanz gibt.
 */
export const OHNE_KI_CHIPS: Readonly<Record<'business' | 'privat', readonly OhneKiChip[]>> = {
  business: [
    { etikett: 'Tag starten', art: 'ablauf', satz: 'Tag starten' },
    { etikett: 'Freigaben durchgehen', art: 'ablauf', satz: 'Freigaben durchgehen' },
    { etikett: 'Follow-up-Runde', art: 'ablauf', satz: 'Follow-up-Runde starten' },
    { etikett: 'Öffne Aufgaben', art: 'oeffnen', satz: 'Öffne Aufgaben' },
    { etikett: 'Öffne Kalender', art: 'oeffnen', satz: 'Öffne Kalender' },
  ],
  privat: [
    { etikett: 'Tag starten', art: 'ablauf', satz: 'Tag starten' },
    { etikett: 'Freigaben durchgehen', art: 'ablauf', satz: 'Freigaben durchgehen' },
    { etikett: 'Öffne Aufgaben', art: 'oeffnen', satz: 'Öffne Aufgaben' },
    { etikett: 'Öffne Kalender', art: 'oeffnen', satz: 'Öffne Kalender' },
  ],
};
export const ohneKiChips = (modus: 'business' | 'privat' | null | undefined): readonly OhneKiChip[] => OHNE_KI_CHIPS[modus === 'privat' ? 'privat' : 'business'];
