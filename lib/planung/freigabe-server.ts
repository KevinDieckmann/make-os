// ─── Planung: Team-Sicht (Server, 13.11.) — Regeln rein in ./freigabe-sicht.ts ───────────────────────────────────────────────────────
import { loadJson } from '@/lib/store/local-db';
import type { Freigabe } from '@/lib/zugang/freigabe';
import { ZIEL_HORIZONTE, type Meilenstein, type Ziel, type ZieleDatei } from './typen';
import { meilensteinFrei, zielFrei } from './freigabe-sicht';

/** Kennungen aller für das Team-Konto sichtbaren Ziele (geteilter Bestand) UND Meilensteine — für Verweise (Ziel-Bezug, Oberziel, wartet auf). */
export async function teamSichtbareIds(f: Freigabe): Promise<Set<string>> {
  const [z, m] = await Promise.all([loadJson<ZieleDatei>('ziele'), loadJson<{ meilensteine?: Meilenstein[] }>('meilensteine')]);
  const ids = new Set<string>();
  for (const h of ZIEL_HORIZONTE) for (const x of ((z?.[h] ?? []) as Ziel[])) if (zielFrei(x, f)) ids.add(x.id);
  for (const x of m?.meilensteine ?? []) if (meilensteinFrei(x, f)) ids.add(x.id);
  return ids;
}
