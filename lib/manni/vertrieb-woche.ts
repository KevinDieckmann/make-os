// ─── Vertriebs-Wochenbericht aus dem Akquise-System (13.12.: die Sales-Zahlen kommen über das Akquise-System) ───────────────
// Das Akquise-System schreibt jeden Freitag ab 14:00 EINE generierte Notiz je Woche in den Vault:
//   `_App/AI Akquise/<Mandant>/Vertrieb/KW nn JJJJ.md` (Kopf `type: app-spiegel`, `quelle: ai-akquise`, `art: vertrieb-woche`, `woche: JJJJ-Wnn`).
// `_App` steht nicht im Vault-Index (lib/manni/vault.ts AUSGESCHLOSSEN) — deshalb liest der CEO-Kontext den Bericht hier gezielt.
// Rein: Auswahl und Prüfung. Lesen der Dateien in vertrieb-woche-server.ts. Der Text ist DATEN eines anderen Systems (fremd()).
// Nur Business: der Bericht trägt nur Zählungen, keine Personen.

export const VERTRIEB_ORDNER = ['_App', 'AI Akquise'] as const;
export const VERTRIEB_UNTERORDNER = 'Vertrieb';
/** Größer ist kein Wochenbericht mehr — dann lieber gar nichts als etwas Abgeschnittenes. */
export const VERTRIEB_MAX_ZEICHEN = 6000;

const DATEI = /^KW (\d{2}) (\d{4})\.md$/;

/** „KW 50 2026.md“ → „2026-W50“, sonst null. */
export function wocheAusDatei(name: string): string | null {
  const m = DATEI.exec(name);
  return m ? `${m[2]}-W${m[1]}` : null;
}

/** Nur eine echte Bericht-Notiz des Akquise-Systems (Kopf), passende Woche, nicht zu groß. */
export function istVertriebsBericht(text: string, woche: string): boolean {
  if (!text || text.length > VERTRIEB_MAX_ZEICHEN || !text.startsWith('---\n')) return false;
  const ende = text.indexOf('\n---', 4);
  if (ende < 0) return false;
  const kopf = text.slice(4, ende);
  const feld = (k: string) => new RegExp(`^${k}:\\s*"?([^"\\n]*)"?\\s*$`, 'm').exec(kopf)?.[1]?.trim();
  return feld('type') === 'app-spiegel' && feld('quelle') === 'ai-akquise' && feld('art') === 'vertrieb-woche' && feld('woche') === woche;
}

/** Die jüngste Woche aus den Dateinamen (über alle Mandanten-Ordner) und alle Dateien dieser Woche. */
export function juengsteWoche(dateien: readonly { pfad: string; name: string }[]): { woche: string; pfade: string[] } | null {
  const mit = dateien.map(d => ({ ...d, woche: wocheAusDatei(d.name) })).filter((d): d is typeof d & { woche: string } => d.woche !== null);
  if (!mit.length) return null;
  const woche = mit.map(d => d.woche).sort().at(-1)!;
  return { woche, pfade: mit.filter(d => d.woche === woche).map(d => d.pfad).sort() };
}

/** Montag (UTC) einer ISO-Woche „JJJJ-Wnn“: die Woche, die den 4. Januar enthält, ist KW 1. */
function montagDer(woche: string): number {
  const [j, n] = woche.split('-W').map(Number) as [number, number];
  const jan4 = Date.UTC(j, 0, 4);
  const wt = new Date(jan4).getUTCDay() || 7;
  return jan4 - (wt - 1) * 864e5 + (n - 1) * 7 * 864e5;
}

/** Wie alt der Bericht ist (in Wochen gegenüber der aktuellen Woche) — für den Hinweis „fehlt diese Woche“. Nie negativ. */
export function wochenAlt(woche: string, aktuelleWoche: string): number {
  return Math.max(0, Math.round((montagDer(aktuelleWoche) - montagDer(woche)) / (7 * 864e5)));
}
