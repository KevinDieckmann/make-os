// ─── Ablauf: einen Zug als Karte ablegen — in BEIDEN Bereichen (18.12., Paket A5b) ──────────────────────────────────────────────────────────
// Wie `zugAlsKarte` (./zug-karte.ts, dort fest Business/Markttraktion), aber mit dem Bereich des Ablaufs und der Gruppe der Art — für Arten, die es
// in Privat UND Business gibt (Tag starten, Inbox-Durchgang). Die Karte ist `ablauf_weiter` mit der genauen Eingabe des Zugs; erst das Ja wirkt.

import type { AblaufBereich, AblaufErgebnis, AblaufKontext, AblaufZug } from './typen';
import { kartenEingabe, type KartenZug } from './zug-karte';

export async function zugAlsKarteIm(bereich: AblaufBereich, gruppe: string, k: AblaufKontext, z: KartenZug): Promise<AblaufErgebnis<AblaufZug>> {
  const { lege } = await import('@/lib/manni/stapel');
  const v = await lege({
    werkzeug: 'ablauf_weiter', gruppe,
    titel: `${k.fremdGelesen ? 'Prüfen · ' : ''}${z.titel}`.slice(0, 160),
    nachher: z.nachher,
    eingabe: kartenEingabe(k, z),
    person: k.person, quelle: 'gespraech', rechte: z.rechte ?? 'intern',
    ...(k.fremdGelesen ? { fremdGelesen: true as const } : {}),
  }, { gespraech: bereich });
  if (k.person) await (await import('./karte-ersetzen')).aeltereSchrittKartenErsetzen(k.person, z.ablaufId, k.schritt ?? null, v.id);
  return { ok: true, schritt: 'wartet_ja', vorschlagId: v.id, zusatz: z.zusatz, meldung: z.meldung(v.id) };
}
