// ─── Push versenden — die EINE Funktion (Server; 18.12.) ────────────────────────────────────────────────────────────────────────────
// `pushAnPerson(person, nachricht)` ist der einzige Ort, der einen Push-Dienst anspricht. Aufgerufen wird sie NUR aus der einen Meldestelle
// (lib/meldungen/speicher.ts › `pushHaken`) und für den eigenen Test-Push (Route /api/push). Regeln:
//   · Ohne VAPID-Schlüssel in der Umgebung: kein Versand, Rückmeldung `nicht-eingerichtet` (kein Fehler, kein Log-Lärm).
//   · Inhalt = `PushNachricht` (fester neutraler Satz + Pfad in die App), verschlüsselt für das Gerät — der Push-Dienst sieht ihn nicht.
//   · Nur an Adressen bekannter Push-Dienste (`endpunktErlaubt`), 5 s je Gerät, wirft nie.
//   · Antwortet der Dienst 404/410 (Abo erloschen), wird das Gerät aus dem Bestand genommen.

import { endpunktErlaubt, pushInhalteFinden, pushLinkSicher, type PushAbo, type PushNachricht } from './regeln';
import { pushVerschluesseln, vapidAusUmgebung, vapidKontakt, vapidKopf } from './krypto';
import { aboAus, abosVon } from './speicher';

export interface PushErgebnis {
  ok: boolean;
  gesendet: number;
  /** Erloschene Geräte, die dabei entfernt wurden. */
  entfernt: number;
  grund?: 'nicht-eingerichtet' | 'kein-kontakt' | 'kein-abo' | 'inhalt' | 'fehler';
}
export const PUSH_NICHT_EINGERICHTET = 'Push nicht eingerichtet';

type Holen = (adresse: string, init: RequestInit) => Promise<{ status: number }>;

/** Ein Gerät beliefern → HTTP-Status des Push-Dienstes (0 = nicht erreichbar). */
async function anGeraet(abo: PushAbo, koerper: Buffer, kopf: string, holen: Holen): Promise<number> {
  const ctrl = new AbortController();
  const uhr = setTimeout(() => ctrl.abort(), 5000);
  try {
    const r = await holen(abo.endpoint, {
      method: 'POST', signal: ctrl.signal, redirect: 'error',
      headers: { Authorization: kopf, 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
      body: new Uint8Array(koerper),
    });
    return r.status;
  } catch { return 0; } finally { clearTimeout(uhr); }
}

export async function pushAnPerson(person: string, nachricht: PushNachricht, holen: Holen = fetch): Promise<PushErgebnis> {
  const leer = { ok: false, gesendet: 0, entfernt: 0 };
  const v = vapidAusUmgebung();
  if (!v) return { ...leer, grund: 'nicht-eingerichtet' };
  const kontakt = vapidKontakt();
  if (!kontakt) return { ...leer, grund: 'kein-kontakt' };
  // Sicherheitsnetz wie bei Telegram: ein Text mit Zahl, Betrag, Adresse oder Zitat geht nicht hinaus — auch wenn ein Aufrufer ihn baut.
  if (pushInhalteFinden(nachricht).length) return { ...leer, grund: 'inhalt' };
  try {
    const abos = (await abosVon(person)).filter(a => endpunktErlaubt(a.endpoint));
    if (!abos.length) return { ...leer, grund: 'kein-abo' };
    const klartext = Buffer.from(JSON.stringify({ titel: nachricht.titel, text: nachricht.text, link: pushLinkSicher(nachricht.link) }));
    let gesendet = 0, entfernt = 0;
    for (const abo of abos) {
      const status = await anGeraet(abo, pushVerschluesseln(klartext, abo.p256dh, abo.auth), vapidKopf(v, abo.endpoint, kontakt), holen);
      if (status >= 200 && status < 300) gesendet++;
      else if (status === 404 || status === 410) entfernt += await aboAus(person, { id: abo.id }).catch(() => 0);
    }
    return { ok: gesendet > 0, gesendet, entfernt, ...(gesendet ? {} : { grund: 'fehler' as const }) };
  } catch {
    return { ...leer, grund: 'fehler' };
  }
}
