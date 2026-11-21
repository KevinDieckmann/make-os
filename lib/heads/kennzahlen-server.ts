// ─── Datenpaket des Kennzahlen-Modus laden (Server, Paket B, 13.11.) ─────────────────────────────────────────────────────────────
// EINE Lesestelle für Lauf (lib/heads/lauf.ts) und „Was sieht der Head“ (POST /api/heads/[head] `daten`): derselbe Traktions-Index wie der
// Überblick (Tageswerte aus Brevo, eigene Schwellen) und die offenen Maßnahmen je Kennzahl aus der Sicht der Person. Kontakte und CRM liest
// nur die Rechnung — ins Paket gehen allein die Zahlen der eigenen Welt (`kennzahlenPaket`).

import { loadJson } from '@/lib/store/local-db';
import type { Kontakt } from '@/lib/make-one/crm';
import { ladeCrm } from '@/lib/crm/speicher';
import { ladeIndexDatei } from '@/lib/kennzahlen/speicher';
import { traktionsIndex, ersterLauf } from '@/lib/crm/traktion-index';
import { traktionQuellenLaden } from '@/lib/crm/traktion-quellen-server';
import { massnahmenFuer } from '@/lib/brevo/massnahmen-server';
import { kennzahlenPaket, type KennzahlenPaket } from './kennzahlen-modus';
import type { HeadId } from './prompt';

export async function kennzahlenPaketLaden(head: HeadId, person: string | null, heute: string): Promise<KennzahlenPaket> {
  const [kontakte, crm, datei, quellen, massnahmen] = await Promise.all([
    loadJson<{ kontakte: Kontakt[] }>('kontakte').then(x => x?.kontakte ?? []),
    ladeCrm(),
    ladeIndexDatei('traktion-index'),
    traktionQuellenLaden(),
    massnahmenFuer(person).catch(() => ({} as Record<string, number>)),
  ]);
  const index = traktionsIndex({ kontakte, crm, heute, schwellen: datei.schwellen, ersterLauf: ersterLauf(datei, heute), ...quellen });
  return kennzahlenPaket(head, index, massnahmen, heute, quellen.brevo?.letzterErfolg ?? null);
}
