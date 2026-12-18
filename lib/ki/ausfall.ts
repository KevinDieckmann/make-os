// ─── KI-Ausfall: Wann ist ein Zugang „nicht nutzbar“, und welcher Grund geht an die Oberfläche (18.12.2026) — rein ─────────────────
// Anlass: Das Guthaben beim ersten Anbieter war leer, Manni antwortete gar nicht mehr — im Chat stand kein klarer Grund. Seitdem gilt:
//   · Ein Ergebnis von askText/askStream, das einen AUSFALL des Zugangs zeigt (Guthaben leer, Pause danach, Überlast/5xx/429, Netz,
//     Schlüssel abgelehnt), lohnt den nächsten erlaubten Zugang in `ROUTEN` (lib/anthropic.ts `kiAufruf`, Auswahl lib/ki/tor.ts `textErsatz`
//     — nie schwächer, nie ohne Umgebung, Mindeststufen bleiben).
//   · Gibt es keinen, trägt das Ergebnis `offline` mit EINEM von drei Gründen; der Code dazu heißt `ki-offline:<grund>`.
// Sperren durch Datenschutz-Schalter, Budget oder Einwilligung (`ki-gesperrt:…`) sind KEIN Ausfall — dort geht nichts hinaus, und ein
// anderer Zugang änderte daran nichts. Ein Abbruch durch den Browser und eine Zeitgrenze sind es auch nicht (die Frage war evtl. zu groß;
// ein zweiter Anbieter verdoppelte nur Wartezeit und Kosten).

/** Warum gerade kein Modell antwortet. */
export type KiOffline = 'guthaben' | 'stoerung' | 'kein-zugang';
export const KI_OFFLINE_GRUENDE: readonly KiOffline[] = ['guthaben', 'stoerung', 'kein-zugang'];
export const KI_OFFLINE_PRAEFIX = 'ki-offline:';
/** Der typisierte Code für Antworten an die Oberfläche (`ki-offline:guthaben` …). */
export const offlineCode = (g: KiOffline): `ki-offline:${KiOffline}` => `ki-offline:${g}`;

/** Die Form, die askText/askStream liefern (nur, was hier gebraucht wird). */
export interface ErgebnisKurz { ok?: boolean; status: number; error?: string; offline?: KiOffline }

/**
 * Zeigt dieses Ergebnis einen Ausfall des Zugangs (rein)? Dann lohnt ein Ersatz-Zugang — und ohne einen ist es der Offline-Grund.
 * `null` = kein Ausfall (Erfolg, Sperre, Abbruch, Zeitgrenze, abgelehnte Anfrage 400/413).
 */
export function ausfallArt(r: ErgebnisKurz | null | undefined): KiOffline | null {
  if (!r || r.ok) return null;
  const e = r.error ?? '';
  if (e.startsWith('ki-gesperrt:')) return null;
  if (e.startsWith(KI_OFFLINE_PRAEFIX)) { const g = e.slice(KI_OFFLINE_PRAEFIX.length); return (KI_OFFLINE_GRUENDE as readonly string[]).includes(g) ? g as KiOffline : null; }
  if (e === 'abgebrochen') return null;
  if (e === 'guthaben-leer' || r.status === 402) return 'guthaben';
  if (e === 'no-key' || r.status === 401) return 'kein-zugang';
  if (r.status === 429 || r.status === 529 || r.status >= 500) return 'stoerung';
  if (/overloaded/i.test(e)) return 'stoerung';
  // Status 0 = keine Antwort: Netz weg, Verbindung abgerissen — außer der eigenen Zeitgrenze (siehe Kopf).
  if (r.status === 0 && e && !/^Timeout/i.test(e)) return 'stoerung';
  return null;
}

/** Der Offline-Grund eines Ergebnisses: der gesetzte (`offline`), sonst aus dem Fehler abgeleitet (auch für Ergebnisse von vor diesem Stand). */
export function offlineGrund(r: ErgebnisKurz | null | undefined): KiOffline | null {
  if (!r || r.ok) return null;
  if (r.offline && (KI_OFFLINE_GRUENDE as readonly string[]).includes(r.offline)) return r.offline;
  return ausfallArt(r);
}

/** Wie lange eine Störung (5xx/Überlast/Netz) einen Zugang als „gerade gestört“ markiert — in dieser Zeit geht ein Aufruf gleich an den Ersatz. */
export const STOERUNG_FENSTER_MS = 2 * 60_000;
