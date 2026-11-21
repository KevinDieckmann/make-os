// ─── Offene Maßnahmen je Kennzahl (Server, Paket B, 13.11.) ──────────────────────────────────────────────────────────────────────
// Zählt, wie viele offene Aufgaben, Meilensteine und Ziele die Marke `[kennzahl:<id>]` tragen (lib/brevo/massnahme.ts) — für „n Maßnahmen offen“
// an der Kachel und für den Head im Kennzahlen-Modus. Gelesen wird mit der Sicht der Person (Aufgaben: „nur ich“ anderer zählt nie, Meilensteine:
// `meilensteineSichtbarFuer`); heraus gehen NUR Zahlen je Kennzahl — nie Titel, nie Inhalte.

import { loadJson } from '@/lib/store/local-db';
import { ladeAufgabenSicht } from '@/lib/aufgaben/sicht';
import { istOffen } from '@/lib/aufgaben/struktur';
import { meilensteineSichtbarFuer } from '@/lib/planung/eigene-ziele-sicht-server';
import { ZIEL_HORIZONTE, type Meilenstein, type ZieleDatei } from '@/lib/planung/typen';
import { massnahmenZaehlen } from './massnahme';

export async function massnahmenFuer(person: string | null): Promise<Record<string, number>> {
  const [aufgaben, ms, ziele] = await Promise.all([
    ladeAufgabenSicht(person).catch(() => null),
    loadJson<{ meilensteine?: Meilenstein[] }>('meilensteine').then(f => meilensteineSichtbarFuer(f?.meilensteine, person)).catch(() => [] as Meilenstein[]),
    loadJson<ZieleDatei>('ziele').catch(() => null),
  ]);
  return massnahmenZaehlen({
    aufgaben: (aufgaben?.tasks ?? []).map(t => ({ description: t.description, offen: istOffen(t) })),
    meilensteine: ms,
    ziele: ziele ? ZIEL_HORIZONTE.flatMap(h => (Array.isArray(ziele[h]) ? ziele[h] : [])) : [],
  });
}
