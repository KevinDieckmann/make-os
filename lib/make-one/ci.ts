// ─── Erscheinungsbild der Instanz (19.12.2026; Kevin: „ein komplett neues CI … für ALLES“ — als Entwurf zum Ansehen) ────────────────────
// Jede Instanz hat EIN Erscheinungsbild. Vorgabe `klar` = das heutige (Klar·DARK, bit-gleich); weitere stehen als Token-Sätze daneben und
// werden über die Umgebung gewählt (`MAKE_OS_CI`, je Instanz — wie die Instanz-Art, lib/instanz/art.ts). Der Server setzt die Wahl als
// `data-make-ci` am <html> (app/layout.tsx); der Browser liest sie dort — so läuft EIN gebautes Bild mit jedem Erscheinungsbild, und ein
// Wechsel braucht nur einen Neustart, keinen Bau. Die private Instanz („Zuhause“) bleibt, wie sie ist: dort zählt diese Wahl nicht.
// Rein, client- und serversicher; keine Farben hier — die stehen im Token-Satz des Erscheinungsbilds (lib/make-one/aurora.ts · graphit.ts · papier.ts; Form in ci-satz.ts).

export const CI_NAMEN = ['klar', 'aurora', 'graphit', 'papier'] as const;
export type CiName = typeof CI_NAMEN[number];
/** Vorgabe seit 24.12. (Kevin: „sobald es in die Software geht … Graphit, das moderne Apple-Werkzeug — die Welt bleibt bei Manni im Hintergrund“).
 *  Vision Control behält den Welt-Look (Graphit trägt dafür die Vision-Werte von Aurora). Rückweg je Instanz: `MAKE_OS_CI=aurora` bzw. `klar`. */
export const CI_VORGABE: CiName = 'graphit';
export const CI_ATTRIBUT = 'data-make-ci';

/** Ein Rohwert → Name des Erscheinungsbilds; leer oder unbekannt = Vorgabe (nie ein Fehler: die Oberfläche bleibt immer benutzbar). */
export function ciAus(roh: string | null | undefined): CiName {
  const w = String(roh ?? '').trim().toLowerCase();
  return (CI_NAMEN as readonly string[]).includes(w) ? (w as CiName) : CI_VORGABE;
}

const amServer = (): boolean => typeof window === 'undefined';

/** Das Erscheinungsbild dieser Instanz. Server: `MAKE_OS_CI`; Browser: ein beim Bauen gesetzter Wert, sonst das Merkmal am <html>. */
export function ciName(): CiName {
  // Wörtlich `process.env.NEXT_PUBLIC_…`, damit Next den Wert im Browser-Bündel einsetzt.
  const oeffentlich = typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_MAKE_OS_CI : undefined;
  const server = amServer() && typeof process !== 'undefined' ? process.env.MAKE_OS_CI : undefined;
  const imDokument = !amServer() && !(oeffentlich && oeffentlich.trim()) && typeof document !== 'undefined'
    ? document.documentElement?.getAttribute(CI_ATTRIBUT) ?? undefined : undefined;
  return ciAus(server && server.trim() ? server : imDokument ?? oeffentlich);
}
