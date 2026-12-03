// ─── Raum „Reden“ — EINE Lese-/Schreibstelle des Bestands `paar-reden--<haushalt>` (30.11.) ──────────────────────────────────────
import { loadJson, updateJson } from '@/lib/store/local-db';
import { ladeKonten } from '@/lib/zugang/konten';
import { neueKennung } from '@/lib/kennung';
import { redenSaeubern, LEER, MAKI, type PaarReden } from './reden';
import { redenAnwenden, type RedenKontext, type RedenNeu } from './reden-schreiben';

export const redenName = (haushalt: string) => `paar-reden--${haushalt}`;

export async function ladeReden(haushalt: string): Promise<PaarReden> {
  return redenSaeubern(await loadJson<PaarReden>(redenName(haushalt)));
}

/** EINE Änderung in EINER Sperre — wirft `RedenFehler`, dann bleibt der Bestand unverändert. */
export async function redenSchreiben(haushalt: string, roh: Record<string, unknown>, k: RedenKontext): Promise<{ reden: PaarReden; neu: RedenNeu }> {
  let aus: { reden: PaarReden; neu: RedenNeu } | null = null;
  await updateJson<PaarReden>(redenName(haushalt), cur => {
    aus = redenAnwenden(redenSaeubern(cur), roh, k);
    return aus.reden;
  });
  return aus!;
}

/** Wer im Haushalt redet: Konten des Haushalts ohne „nur Business“, mit Vornamen (für die Anzeige und die Pseudonymisierung). */
export async function redenMitglieder(haushalt: string): Promise<{ person: string; name: string }[]> {
  const konten = (await ladeKonten()).konten;
  return konten.filter(k => k.haushalt === haushalt && k.finanzRecht !== 'business').map(k => ({ person: k.speicher, name: k.name.split(' ')[0] || k.speicher }));
}

/**
 * NUR der Server: Makis Vorschläge aus einer Aufnahme in die Runde legen (Absender `MAKI`, Freigabe leer — BEIDE müssen freigeben).
 * Kein Weg über `redenAnwenden`, damit niemand im Browser „Maki“ spielen kann.
 */
export async function makiVorschlaegeEintragen(haushalt: string, rundeId: string, liste: { art: 'vereinbarung' | 'nachfrage' | 'wertschaetzung'; text: string }[], jetzt: string): Promise<PaarReden> {
  let aus = LEER;
  await updateJson<PaarReden>(redenName(haushalt), cur => {
    const g = redenSaeubern(cur);
    const r = g.runden.find(x => x.id === rundeId);
    if (!r || !r.aufnahme || r.aufnahme.makiAm) { aus = g; return g; }
    const neu = liste.map(v => ({ id: neueKennung('rv'), art: v.art, text: v.text, von: MAKI, am: jetzt, freigabe: [] as string[] }));
    aus = { ...g, runden: g.runden.map(x => (x.id === rundeId ? { ...x, vorschlaege: [...x.vorschlaege, ...neu], aufnahme: { zustimmung: r.aufnahme!.zustimmung, teile: 0, makiAm: jetzt } } : x)) };
    return aus;
  });
  return aus;
}

/** Nach einem Stück Abschrift: Zähler der Runde hochsetzen (nur Zahl, nie Text). */
export async function aufnahmeGezaehlt(haushalt: string, rundeId: string, teile: number): Promise<void> {
  await updateJson<PaarReden>(redenName(haushalt), cur => {
    const g = redenSaeubern(cur);
    return { ...g, runden: g.runden.map(x => (x.id === rundeId && x.aufnahme ? { ...x, aufnahme: { ...x.aufnahme, teile } } : x)) };
  });
}
