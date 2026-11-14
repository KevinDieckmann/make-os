// ─── Verbindungsprüfung: Zuständig unbekannt (rein, getestet, 14.11., Team-Konten N4) ─────────────────────────────────────
// `Kontakt.besitzer` („Hält die Beziehung“), `Chance.besitzer` und `FollowUp.zustaendig` tragen einen Speichernamen. Seit es operative
// Team-Konten gibt, kann dort ein Name stehen, den es nicht (mehr) gibt — ein gelöschtes Team-Konto, ein Tippfehler aus einem Import.
// Die Leser fallen dann still auf die/den Verantwortliche(n) zurück (`zustaendig` in lib/crm/team.ts), das Team-Konto selbst sieht den
// Eintrag aber nicht mehr (`teamUmfang.eigene`) — niemand fühlt sich zuständig. Diese Prüfung macht das sichtbar.
// Eingehängt in lib/crm/verbindungen.ts (Katalog, Prüfen, Reparieren); die Konten (`VerbindungsBestaende.konten`) gibt die Route mit.
//   zustaendig-unbekannt   Zuständig ist weder Team noch „beide“ noch ein Konto. „Auf Verantwortliche setzen“ setzt die/den
//                          Verantwortliche(n) der Welt Sales (dieselbe Regel wie der stille Rückfall der Leser).
// Leer/ohne Angabe ist KEIN Befund (dann gilt ohnehin die/der Verantwortliche). Ohne Konten-Liste (null/undefined) wird nicht geprüft.
// Beispiele sind Kennungen der Einträge — nie Namen.

import { TEAM, BEIDE, verantwortlich } from './team';

const e = (n: number, ein: string, mehr: string) => (n === 1 ? ein : mehr);

export const PRUEFUNGEN_TEAM = {
  'zustaendig-unbekannt': { schwere: 'hinweis', bereich: 'kontakte', reparierbar: true, art: 'kennung', knopf: 'Auf Verantwortliche setzen', text: (n: number) => `${n} ${e(n, 'Eintrag nennt', 'Einträge nennen')} als zuständig eine Person, die es im Team nicht (mehr) gibt — „Auf Verantwortliche setzen“ gibt ${e(n, 'ihn', 'sie')} der/dem Verantwortlichen für Sales.` },
} as const;
export type TeamPruefungId = keyof typeof PRUEFUNGEN_TEAM;

/** Was die Prüfung braucht — nur Kennungen und das Zuständig-Feld. */
export interface TeamZustaendigStand<K extends { id: string; besitzer?: string }, C extends { id: string; besitzer?: string }, F extends { id: string; zustaendig?: string }> {
  kontakte: readonly K[];
  chancen: readonly C[];
  followups: readonly F[];
  /** Speichernamen aller Konten der Instanz. null/undefined = nicht geprüft. */
  konten?: readonly string[] | null;
}

const norm = (v: unknown) => String(v ?? '').trim().toLowerCase();

/** Gültige Zuständige: Team, „beide“, jedes Konto (auch operative Team-Konten). */
export function gueltigeZustaendige(konten: readonly string[]): Set<string> {
  return new Set([BEIDE, ...TEAM.map(t => t.id), ...konten.map(norm)].filter(Boolean));
}

/** Ein gesetzter, aber unbekannter Wert? Leer zählt nie. */
const unbekannt = (v: unknown, gueltig: ReadonlySet<string>) => !!norm(v) && !gueltig.has(norm(v));

export function teamZustaendigPruefen<K extends { id: string; besitzer?: string }, C extends { id: string; besitzer?: string }, F extends { id: string; zustaendig?: string }>(
  s: TeamZustaendigStand<K, C, F>, melde: (id: TeamPruefungId, kennung: string) => void,
): void {
  if (!s.konten) return;
  const g = gueltigeZustaendige(s.konten);
  for (const k of s.kontakte) if (unbekannt(k.besitzer, g)) melde('zustaendig-unbekannt', k.id);
  for (const c of s.chancen) if (unbekannt(c.besitzer, g)) melde('zustaendig-unbekannt', c.id);
  for (const f of s.followups) if (unbekannt(f.zustaendig, g)) melde('zustaendig-unbekannt', f.id);
}

/**
 * Reparieren (rein): unbekannte Zuständige → Verantwortliche(r) Sales. Nur dieses eine Feld, keine Zeitstempel (eine Bereinigung ist
 * keine Handarbeit). Unveränderte Einträge behalten ihre Referenz; zweimal angewandt ändert sich nichts mehr.
 */
export function teamZustaendigReparieren<K extends { id: string; besitzer?: string }, C extends { id: string; besitzer?: string }, F extends { id: string; zustaendig?: string }>(
  s: TeamZustaendigStand<K, C, F>, will: ReadonlySet<string>,
): { kontakte: K[]; chancen: C[]; followups: F[]; aenderungen: { befundId: TeamPruefungId; speicher: 'kontakte' | 'crm'; anzahl: number; text: string }[] } {
  const unveraendert = { kontakte: [...s.kontakte], chancen: [...s.chancen], followups: [...s.followups], aenderungen: [] };
  if (!s.konten || !will.has('zustaendig-unbekannt')) return unveraendert;
  const g = gueltigeZustaendige(s.konten);
  const ziel = verantwortlich('sales');
  let nk = 0, nc = 0, nf = 0;
  const kontakte = s.kontakte.map(k => (unbekannt(k.besitzer, g) ? (nk++, { ...k, besitzer: ziel }) : k));
  const chancen = s.chancen.map(c => (unbekannt(c.besitzer, g) ? (nc++, { ...c, besitzer: ziel }) : c));
  const followups = s.followups.map(f => (unbekannt(f.zustaendig, g) ? (nf++, { ...f, zustaendig: ziel }) : f));
  const aenderungen: { befundId: TeamPruefungId; speicher: 'kontakte' | 'crm'; anzahl: number; text: string }[] = [];
  if (nk) aenderungen.push({ befundId: 'zustaendig-unbekannt', speicher: 'kontakte', anzahl: nk, text: `${nk} ${e(nk, 'Person', 'Personen')}: Zuständig auf die Verantwortliche/den Verantwortlichen gesetzt` });
  if (nc + nf) aenderungen.push({ befundId: 'zustaendig-unbekannt', speicher: 'crm', anzahl: nc + nf, text: `${nc + nf} ${e(nc + nf, 'Deal/Follow-up', 'Deals/Follow-ups')}: Zuständig auf die Verantwortliche/den Verantwortlichen gesetzt` });
  return { kontakte, chancen, followups, aenderungen };
}
