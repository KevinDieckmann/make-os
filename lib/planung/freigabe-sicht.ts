// ─── Planung: Sicht eines OPERATIVEN Team-Kontos (rein, 13.11. — Team-Freigaben) ─────────────────────────────────────────────────────
// EINE Regel (dokumentiert in UPDATES.md › Team-Freigaben): ein Ziel bzw. Meilenstein ist für ein operatives Konto mit Modul „planung“
// sichtbar, wenn sein wirksamer Bereich Business ist UND seine Einheit zu einer freigegebenen Gesellschaft gehört
// (`gesellschaftAusEinheit`, lib/einheiten.ts). Ohne Einheit, mit Mandat-Bezug (Kunde) oder eigener Einheit: NICHT sichtbar (fail-closed).
// Ausgeliefert wird ohne Finanz- und Kapazitätsbezug: kein Mandat/Firma, kein Zahlenziel/Messgröße, kein Aufwand/Personen; Verweise
// (Oberziel, abgeleitet, Ziel-Bezug, „wartet auf“) nur auf ebenfalls sichtbare Einträge. Fokus-Sätze, Nordstern und Kapazität gibt es nie.
// Schreiben: Ziele nie (die Route ist für operative Konten nur GET); Meilensteine nur Fortschritt/erledigt an sichtbaren (`meilensteinTeilErlaubt`).

import { gesellschaftAusEinheit } from '@/lib/einheiten';
import { gesellschaftFrei, modulFrei, type Freigabe } from '@/lib/zugang/freigabe';
import { wirksamerSpace } from './bereich';
import { meilensteinSpace } from './meilensteine';

type MitEinheit = { space?: unknown; einheit?: unknown; mandatId?: unknown };

/** Darf das Konto diesen Eintrag sehen? (Ziel: `wirksamerSpace`, Meilenstein: `meilensteinSpace`) */
function eintragFrei(x: MitEinheit, space: string | undefined, f: Freigabe): boolean {
  if (!modulFrei(f, 'planung') || space !== 'business' || x.mandatId) return false;
  return gesellschaftFrei(f, gesellschaftAusEinheit(typeof x.einheit === 'string' ? x.einheit : null));
}

export const zielFrei = (z: MitEinheit, f: Freigabe): boolean =>
  eintragFrei(z, wirksamerSpace(z as Parameters<typeof wirksamerSpace>[0]), f);
export const meilensteinFrei = (m: MitEinheit & { bereich?: unknown }, f: Freigabe): boolean => eintragFrei(m, meilensteinSpace(m), f);

/** Felder, die ein Team-Konto nie bekommt (Finanz- und Kapazitätsbezug). */
const OHNE = ['mandatId', 'firmaId', 'zielwert', 'messgroesse', 'ist', 'aufwand', 'personen'] as const;

function schlank<T extends object>(x: T, sichtbar: ReadonlySet<string>): T {
  const r = { ...x } as Record<string, unknown>;
  for (const k of OHNE) delete r[k];
  for (const k of ['oberzielId', 'abgeleitetVon', 'zielId'] as const) if (typeof r[k] === 'string' && !sichtbar.has(r[k] as string)) delete r[k];
  if (Array.isArray(r.wartetAuf)) r.wartetAuf = (r.wartetAuf as unknown[]).filter(v => typeof v === 'string' && sichtbar.has(v));
  return r as T;
}

/** Ziele (alle Horizonte zusammen als Liste) nur, was frei ist — schlank. `sichtbar` = Kennungen sichtbarer Ziele UND Meilensteine. */
export function zieleFuerTeam<Z extends MitEinheit & { id: string }>(ziele: readonly Z[], f: Freigabe, sichtbar?: ReadonlySet<string>): Z[] {
  const frei = ziele.filter(z => zielFrei(z, f));
  const s = sichtbar ?? new Set(frei.map(z => z.id));
  return frei.map(z => schlank(z, s));
}

export function meilensteineFuerTeam<M extends MitEinheit & { id: string; bereich?: unknown }>(ms: readonly M[], f: Freigabe, sichtbar?: ReadonlySet<string>): M[] {
  const frei = ms.filter(m => meilensteinFrei(m, f));
  const s = sichtbar ?? new Set(frei.map(m => m.id));
  return frei.map(m => schlank(m, s));
}

/** Felder, die ein Team-Konto an einem sichtbaren Meilenstein ändern darf. */
export const TEAM_MEILENSTEIN_FELDER: readonly string[] = ['fortschritt', 'erledigt', 'erledigtAm'];

/**
 * Darf ein Team-Konto diese Änderung an einem Meilenstein machen? Nur `teil` an einem vorhandenen, sichtbaren Meilenstein mit
 * ausschließlich Fortschritt/erledigt — sonst der Satz für 403/404 (rein).
 */
export function meilensteinTeilErlaubt(
  op: { op?: unknown; id?: unknown; eintrag?: { id?: unknown } | null; felder?: unknown; teil?: unknown },
  alt: (MitEinheit & { bereich?: unknown }) | undefined, f: Freigabe,
): { status: 403 | 404; fehler: string } | null {
  if (!alt || !meilensteinFrei(alt, f)) return { status: 404, fehler: 'Meilenstein nicht gefunden.' };
  if (op.op !== 'teil') return { status: 403, fehler: 'Team-Konten ändern an Meilensteinen nur Fortschritt und „erledigt“.' };
  const felder = (op.felder ?? op.teil) as Record<string, unknown> | null | undefined;
  if (!felder || typeof felder !== 'object' || !Object.keys(felder).length || Object.keys(felder).some(k => !TEAM_MEILENSTEIN_FELDER.includes(k))) {
    return { status: 403, fehler: 'Team-Konten ändern an Meilensteinen nur Fortschritt und „erledigt“.' };
  }
  return null;
}
