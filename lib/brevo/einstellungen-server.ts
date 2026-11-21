// ─── Brevo — Einstellungen lesen/schreiben (Server, 13.11.2026, Paket A) ────────────────────────────────────────────────
// EINE Schreibstelle für `brevo-einstellungen` (je Instanz). Schreiben prüft den Stand in der Sperre (veraltet → 409) und säubert
// über `einstellungenPruefen` (400/413, nie kürzen). Wer schreiben darf, prüft die Route (nur Inhaber per Sitzung).

import { loadJson, updateJson } from '@/lib/store/local-db';
import { brevoKonfiguriert, type Umgebung } from './konfig';
import { BREVO_EINSTELLUNGEN, einstellungenLesen, einstellungenPruefen, einstellungenStand, type BrevoEinstellungen } from './einstellungen';

export async function ladeBrevoEinstellungen(): Promise<{ einstellungen: BrevoEinstellungen; stand: string }> {
  const e = einstellungenLesen(await loadJson<unknown>(BREVO_EINSTELLUNGEN));
  return { einstellungen: e, stand: einstellungenStand(e) };
}

export type SpeichernErgebnis =
  | { ok: true; einstellungen: BrevoEinstellungen; stand: string }
  | { ok: false; status: 400 | 409 | 413; fehler: string; einstellungen?: BrevoEinstellungen; stand?: string };

class Veraltet extends Error {}

/** Der Satz, wenn „CRM in Brevo“ ohne Einrichtung gespeichert werden soll (409). */
export const BREVO_NICHT_EINGERICHTET = 'Brevo ist nicht eingerichtet — „CRM in Brevo“ geht erst, wenn der Schlüssel am Server hinterlegt ist (deploy/brevo-verbinden.sh). Nichts gespeichert.';

/** Speichern mit Stand (Pflicht). `konten` = erlaubte Speichernamen für die Nutzer-Zuordnung. */
export async function speichereBrevoEinstellungen(roh: unknown, stand: unknown, konten: readonly string[], env: Umgebung = process.env, jetzt: () => string = () => new Date().toISOString()): Promise<SpeichernErgebnis> {
  if (typeof stand !== 'string' || !stand) return { ok: false, status: 409, fehler: 'Stand fehlt — bitte neu laden.' };
  const p = einstellungenPruefen(roh, konten);
  if (!p.ok) return { ok: false, status: p.status, fehler: p.fehler };
  // „CRM in Brevo“ nur mit eingerichtetem Brevo (Prüfung 13.11.) — sonst stünde ein Schalter, der nichts tut (crmQuelleLesen liest ihn ohne
  // Schlüssel als `make`). Ausschalten geht immer.
  if (p.wert.crmQuelle === 'brevo' && !brevoKonfiguriert(env)) return { ok: false, status: 409, fehler: BREVO_NICHT_EINGERICHTET };
  try {
    let gespeichert: BrevoEinstellungen = p.wert;
    await updateJson<unknown>(BREVO_EINSTELLUNGEN, cur => {
      const alt = einstellungenLesen(cur);
      if (einstellungenStand(alt) !== stand) throw new Veraltet();
      // „Seit wann Brevo führt“ (B7) nur vom Server: beim Umschalten auf `brevo` jetzt, solange es an bleibt der alte Zeitpunkt, sonst weg.
      const { crmQuelleSeit: _browser, ...wert } = p.wert;
      gespeichert = wert.crmQuelle === 'brevo' ? { ...wert, crmQuelleSeit: alt.crmQuelle === 'brevo' && alt.crmQuelleSeit ? alt.crmQuelleSeit : jetzt() } : wert;
      return gespeichert;
    });
    return { ok: true, einstellungen: gespeichert, stand: einstellungenStand(gespeichert) };
  } catch (e) {
    if (e instanceof Veraltet) {
      const akt = await ladeBrevoEinstellungen();
      return { ok: false, status: 409, fehler: 'Die Einstellungen wurden inzwischen geändert — bitte neu laden.', einstellungen: akt.einstellungen, stand: akt.stand };
    }
    throw e;
  }
}
