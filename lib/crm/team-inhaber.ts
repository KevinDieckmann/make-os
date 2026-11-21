// ─── Team-Konten → Inhaberin bzw. Inhaber: EINE Stelle für Übergaben in die Glocke (14.11., „Team-Konten: Sicherheit nachgeschärft“) ─────────
// Wenn ein Team-Konto etwas nicht selbst erledigen darf (vorhandene Firma/Person außerhalb seiner Freigabe, Liquiplan, zweiter Deal an einer Firma,
// die es nicht sieht), wird der Fall NIE still verworfen: die Inhaber bekommen EINE Glocke (Art `team`, Bezug `team:<kennung>` — je Bezug eine
// ungelesene, neuere ersetzt die ältere). Titel ohne Namen, Firmen und Beträge (sie können auf einen Messenger gehen — lib/meldungen/speicher.ts).

import type { MeldungArt } from '@/lib/meldungen/melden';

const BEZUG_OK = /^[A-Za-z0-9_-]{1,80}$/;

/** Glocke an alle Inhaber der Instanz (nie an die auslösende Person selbst — `melde` lässt das ohnehin weg). Wirft nie. */
export async function anInhaber(m: { titel: string; link: string; bezug?: string; von?: string; art?: MeldungArt }): Promise<number> {
  try {
    const [{ melde }, { alleInhaberSpeicher }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/zugang/haushalt-inhaber')]);
    const an = await alleInhaberSpeicher().catch(() => [] as string[]);
    for (const p of an) {
      await melde({
        an: p, art: m.art ?? 'team', titel: m.titel, link: m.link, ...(m.von ? { von: m.von } : {}),
        ...(m.bezug && BEZUG_OK.test(m.bezug) ? { bezug: { art: 'team' as const, id: m.bezug } } : {}),
      });
    }
    return an.length;
  } catch (e) {
    console.error('[team] Glocke an die Inhaber nicht abgelegt:', e instanceof Error ? e.message : e);
    return 0;
  }
}
