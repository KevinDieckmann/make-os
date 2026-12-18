// ─── Push-Abos je Person (Server; 18.12.) ───────────────────────────────────────────────────────────────────────────────────────────
// Bestand `push-abos--<person>` (IMMER mit Suffix, Register JE_PERSON): je Gerät die Adresse beim Push-Dienst, der Schlüssel des Geräts und
// sein Geheimnis — keine Inhalte, keine Dritten. Lesen und schreiben nur die Person selbst (Route /api/push, Tor `eigenePerson`); der Versand
// (lib/push/senden.ts) liest ihn für GENAU die Person, an die eine Meldung geht. Konto löschen entfernt ihn (lib/datenschutz/konto-daten.ts).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { neueKennung } from '@/lib/kennung';
import { aboEntfernen, aboSetzen, bestandSaeubern, pushAbosName, type AboAenderung, type PushAbo, type PushBestand } from './regeln';

export async function abosVon(person: string): Promise<PushAbo[]> {
  return bestandSaeubern(await loadJson<PushBestand>(pushAbosName(person))).abos;
}

/** Dieses Gerät einschalten. Über der Grenze 413 — nichts gespeichert. */
export async function aboAn(person: string, abo: Pick<PushAbo, 'endpoint' | 'p256dh' | 'auth' | 'geraet'>, jetzt = new Date()): Promise<AboAenderung> {
  const halter: { aus?: AboAenderung } = {};
  const ABBRUCH = Symbol('abbruch');
  try {
    await updateJson<PushBestand>(pushAbosName(person), cur => {
      const r = aboSetzen(bestandSaeubern(cur), abo, neueKennung('pa'), jetzt.toISOString());
      halter.aus = r;
      if (!r.ok) throw ABBRUCH;
      return r.bestand;
    });
  } catch (e) { if (e !== ABBRUCH) throw e; }
  return halter.aus ?? { ok: false, status: 500, fehler: 'Push-Abo nicht gespeichert.' };
}

/** Ein Gerät ausschalten (Kennung oder Adresse) — gibt zurück, wie viele Einträge entfielen. Ohne Bestand wird keiner angelegt. */
export async function aboAus(person: string, wahl: { id?: string; endpoint?: string }): Promise<number> {
  if (!(await loadJson<PushBestand>(pushAbosName(person)))) return 0;
  let n = 0;
  await updateJson<PushBestand>(pushAbosName(person), cur => {
    const r = aboEntfernen(bestandSaeubern(cur), wahl);
    n = r.entfernt;
    return r.bestand;
  });
  return n;
}
