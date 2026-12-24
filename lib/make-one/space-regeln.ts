// ─── MAKE OS — Space-Regeln (26.09., Kevin: „die Aufteilung muss überall greifen“) ──
// Jeder Eintrag gehört zu Privat oder Business. Aufgaben: der Ort (lib/make-one/orte.ts)
// gibt den Space vor — Privat (und Privat-Einheiten) ist Privat, jede andere Gesellschaft
// ist Business; eine Aufgabe kann per Klick abweichen (`space`).
// Client-safe, keine Server-Importe.

import { ortVon } from './orte';
import { ciSatz } from './ci-satz';
import { bereichVon, finanzOrtAusKern, istGesellschaft, selbstImBusiness } from '@/lib/einheiten';

export type SpaceId = 'privat' | 'business';
export const SPACE_LABEL: Record<SpaceId, string> = { privat: 'Privat', business: 'Business' };
/** Tiefe Akzente (Kevin 25.09.: „nicht diese Neonfarben“): Privat warm (Bernstein), Business Indigo wie in Malins Bild. */
// 31.10. (Rückmeldung): Business = das Lila der Event-/Agenturmarke (Website-Token `--akzent`), Privat = etwas Warmes (Terrakotta). Vorher Gold #D9A45B
// bzw. Blau #6E7EF5. EINE Stelle — Aufgaben (PRIVAT_FARBE, MANDANT_FARBE), Leiste, Kopf und Inbox lesen von hier.
// 24.12.: ein Erscheinungsbild darf sie ersetzen (Graphit: Business im ruhigen Blau — Kevin: „das Dunkellila überdenken“).
export const SPACE_FARBE: Record<SpaceId, string> = ciSatz()?.spaceFarbe ?? { privat: '#E8835F', business: '#A78BFA' };
export const istSpace = (v: unknown): v is SpaceId => v === 'privat' || v === 'business';

/**
 * Ort → Space: „privat“ ist Privat — und seit 05.10. jede Einheit, die zu Privat gehört (lib/einheiten.ts `bereichVon`,
 * unsere Instanz: die Selbstständigkeit `kdc`). Jede andere Gesellschaft und jeder unbekannte Altwert: Business.
 */
export const spaceVonOrg = (org: string): SpaceId => (org === 'privat' || (istGesellschaft(org) && bereichVon(org) === 'privat') ? 'privat' : 'business');
/** Bereich eines Aufgaben-Space (`privat` · kdc · kdv · ug · `m-<firma>`): Privat und Privat-Einheiten → privat, Firmen und Mandanten → business. */
export const spaceBereich = (spaceId: string): SpaceId => (spaceId === 'privat' || (istGesellschaft(spaceId) && bereichVon(spaceId) === 'privat') ? 'privat' : 'business');

/**
 * Der Space einer Aufgabe: seit 28.09. abends zuerst der Aufgaben-Space (`spaceId`: privat und Privat-Einheiten wie die
 * Selbstständigkeit → Privat, Business-Firmen und Mandanten → Business, lib/aufgaben/struktur.ts), sonst die eigene Abweichung,
 * sonst der Ort (Text schlägt Projekt).
 */
export function spaceVonAufgabe(t: { id: string; title: string; description?: string; projectId: string; space?: SpaceId; spaceId?: string }, orgZuordnung: Record<string, string> = {}): SpaceId {
  if (typeof t.spaceId === 'string' && t.spaceId) return spaceBereich(t.spaceId);
  return t.space ?? spaceVonOrg(ortVon(t, orgZuordnung));
}

/**
 * Bereich einer Aufgabe nach dem GESPEICHERTEN `space`-Feld (Leser, die bisher `t.space` roh lasen) — mit EINER Ausnahme (02.11.): eine Aufgabe im
 * Space der Selbstständigkeit gilt als Business, wenn die Instanz sie ins Business stellt (`NEXT_PUBLIC_MAKE_OS_EINHEITEN`), auch wenn ihr
 * gespeichertes `space` noch „privat“ sagt (Altbestand, nichts wird umgeschrieben). Ohne Umstellung genau `t.space`.
 */
export function gespeicherterSpace(t: { space?: string; spaceId?: string }): string | undefined {
  if (t.spaceId && t.spaceId === finanzOrtAusKern('selbststaendigkeit') && selbstImBusiness()) return 'business';
  return t.space;
}

// ── Fokus je Space (26.09., Kevin: „Privat und Business separat aufbauen“) ──
// Der Fokus-Satz je Horizont liegt gemeinsam (Schlüssel „jahr“) und je Space
// („privat:jahr“, „business:jahr“). Sichten in einem Space zeigen den Space-
// Fokus und fallen auf den gemeinsamen zurück, wenn er leer ist.
export const FOKUS_HORIZONTE = ['tag', 'woche', 'monat', 'quartal', 'jahr'] as const;
export const fokusSchluessel = (h: string, space: SpaceId | null | undefined): string => (space ? `${space}:${h}` : h);
export function fokusFuerSpace(alle: Record<string, string> | null | undefined, space: SpaceId | null | undefined): Record<string, string> {
  const a = alle ?? {};
  if (!space) return a;
  const aus: Record<string, string> = { ...a };
  for (const h of FOKUS_HORIZONTE) { const v = a[`${space}:${h}`]; if (v && v.trim()) aus[h] = v; }
  return aus;
}

