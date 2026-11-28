// ─── „Euer Start“ — EINE Lese-/Schreibstelle des Bestands `paar-start--<haushalt>` (28.11.) ──────────────────────────────────────
// Der Bestand trägt NUR Zeitpunkte (`rituale`, `ausgeblendet`) — alles Übrige leitet `startStand` aus Familie und Konten ab.
import { loadJson, updateJson } from '@/lib/store/local-db';
import { ladeKonten } from '@/lib/zugang/konten';
import { hakenSaeubern, startName, type StartHaken, type PartnerLage } from './paar-start';

export async function ladeStart(haushalt: string): Promise<StartHaken> {
  return hakenSaeubern(await loadJson<StartHaken>(startName(haushalt)));
}

export async function startSchreiben(haushalt: string, aendern: (h: StartHaken) => StartHaken): Promise<StartHaken> {
  let neu: StartHaken = {};
  await updateJson<StartHaken>(startName(haushalt), cur => (neu = hakenSaeubern(aendern(hakenSaeubern(cur)))));
  return neu;
}

/** Nur Zähler: Mitglieder des Haushalts, offene Einladungen eines Mitglieds, Konten ohne Haushalt, die ein Mitglied eingeladen hat. */
export async function partnerLage(haushalt: string, jetzt = Date.now()): Promise<PartnerLage> {
  const k = await ladeKonten();
  const mit = new Set(k.konten.filter(x => x.haushalt === haushalt).map(x => x.speicher));
  return {
    mitglieder: mit.size,
    eingeladen: k.einladungen.filter(i => mit.has(i.von) && Date.parse(i.bis) > jetzt).length,
    wartend: k.konten.filter(x => !x.haushalt && !!x.eingeladenVon && mit.has(x.eingeladenVon)).length,
  };
}
