// ─── Brevo — Auswahl für die Einstellungen der Brevo-Karte (Paket B, 13.11.) ──────────────────────────────────────────────────
// Die Karte unter Einstellungen › Verbindungen ordnet Stufen, Herkunft-Feld, Listen und Nutzer zu. Pipelines, Stufen und Task-Typen stehen
// schon im Aufbau des letzten Abgleichs; Listen und Deal-Felder holt diese Stelle auf Klick des Inhabers aus Brevo (zwei Anfragen, eigenes
// Budget). Nur Kennungen und Namen von Listen/Feldern — nie Kontakte, nie Adressen. Rein: `auswahlAus`; Server: `brevoAuswahlLaden`.
// Belegt (Doku): GET /contacts/lists → `{ lists: [{ id, name, … }] }` (https://developers.brevo.com/reference/get-lists);
// GET /crm/attributes/deals → `[{ internalName, label, attributeTypeName, attributeOptions? }]` (https://developers.brevo.com/reference/get-deal-attributes).
// Annahme: `attributeOptions` trägt bei Auswahlfeldern `[{ key, value }]` — fehlt es, gibt es keine Vorschläge (freie Eingabe bleibt).

import { brevoAnfrage, kurzerFehler, neuerZaehler } from './api';

export interface BrevoListe { id: number; name: string }
export interface BrevoDealFeld { name: string; label: string; werte: string[] }
export interface BrevoAuswahl { listen: BrevoListe[]; dealFelder: BrevoDealFeld[] }

/** Höchstens so viele Listen/Felder/Werte gehen an den Browser (Auswahl, keine Kartei). */
export const AUSWAHL_MAX = { listen: 100, felder: 80, werte: 40 } as const;

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, 80) : null);

/** Rein: Antworten von Brevo → schlanke Auswahl. Unbekannte Formen fallen weg (nie raten). */
export function auswahlAus(listenJson: unknown, felderJson: unknown): BrevoAuswahl {
  const rohListen = (listenJson as { lists?: unknown } | null)?.lists;
  const listen = (Array.isArray(rohListen) ? rohListen : [])
    .filter((l): l is Record<string, unknown> => !!l && typeof l === 'object')
    .map(l => ({ id: typeof l.id === 'number' && Number.isInteger(l.id) && l.id > 0 ? l.id : NaN, name: text(l.name) ?? '' }))
    .filter(l => Number.isFinite(l.id) && l.name)
    .slice(0, AUSWAHL_MAX.listen);
  const dealFelder = (Array.isArray(felderJson) ? felderJson : [])
    .filter((f): f is Record<string, unknown> => !!f && typeof f === 'object')
    .map(f => {
      const name = text(f.internalName);
      const opt = Array.isArray(f.attributeOptions) ? f.attributeOptions : [];
      const werte = opt.map(o => (o && typeof o === 'object' ? text((o as Record<string, unknown>).value) ?? text((o as Record<string, unknown>).key) : text(o)))
        .filter((w): w is string => !!w).slice(0, AUSWAHL_MAX.werte);
      return name && /^[A-Za-z0-9_.-]{1,80}$/.test(name) ? { name, label: text(f.label) ?? name, werte } : null;
    })
    .filter((f): f is BrevoDealFeld => !!f)
    .slice(0, AUSWAHL_MAX.felder);
  return { listen, dealFelder };
}

/** Server: beide Anfragen (Budget 2). Fehler → leere Auswahl mit kurzem Text (nie der Schlüssel). */
export async function brevoAuswahlLaden(): Promise<BrevoAuswahl & { fehler?: string }> {
  const z = neuerZaehler(2);
  try {
    const l = await brevoAnfrage<unknown>('/contacts/lists', { limit: 50, offset: 0, sort: 'desc' }, { zaehler: z });
    const f = await brevoAnfrage<unknown>('/crm/attributes/deals', {}, { zaehler: z });
    return auswahlAus(l.json, f.json);
  } catch (e) {
    return { listen: [], dealFelder: [], fehler: kurzerFehler(e) };
  }
}
