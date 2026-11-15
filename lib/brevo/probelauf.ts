// ─── Brevo P5 — Probelauf „würde an Brevo gehen“ (rein, client-sicher, 14.11.2026) ─────────────────────────────────────────────────
// Kevin 14.11.: „Immer nur testen und ich gebe dann frei, dann kann es direkt raus. Jede Änderung in Brevo bedarf der Freigabe.“
// Solange der Schalter einer Brevo-Änderung (lib/brevo/aenderung-freigabe.ts) AUS ist, landet die Änderung hier statt in Brevo — sichtbar in
// der Brevo-Karte („Probelauf ansehen“). Bestand `brevo-probelauf` (je Instanz). Nur Kennungen und Feldnamen, NIE Adressen, Namen, Inhalte.
// Regeln: EIN Eintrag je Sache (Kennung = die des Ausgang-Auftrags, idempotent); nie kürzen — über `PROBELAUF_MAX` → abgelehnt (413);
// Frist `PROBELAUF_FRIST_TAGE` (Morgenlauf); Art. 17 nimmt Einträge der Person heraus; leeren nur der Inhaber.

import { BREVO_AENDERUNGEN, type BrevoAenderung } from './einstellungen';
import { leadFaktenSaeubern, type LeadFakten } from './lead-daten';

export const BREVO_PROBELAUF = 'brevo-probelauf';
export const PROBELAUF_MAX = 2000;
export const PROBELAUF_FRIST_TAGE = 90;

/** Warum es nicht rausging: Schalter aus bzw. Schreiben am Server aus (`BREVO_SCHREIBEN`). */
export type ProbeGrund = 'schalter-aus' | 'schreiben-aus';
export const PROBE_GRUND_TEXT: Record<ProbeGrund, string> = {
  'schalter-aus': 'Schalter in den Brevo-Einstellungen aus — würde an Brevo gehen',
  'schreiben-aus': 'Schreiben am Server aus (BREVO_SCHREIBEN) — würde an Brevo gehen',
};

export interface ProbeEintrag {
  /** Kennung `ba-<16 hex>` — dieselbe wie der Ausgang-Auftrag, der beim Einschalten entstünde. */
  id: string;
  funktion: BrevoAenderung;
  am: string;
  grund: ProbeGrund;
  kontaktId: string;
  /** Gewonnen: Kennung des Deals in MAKE OS. */
  dealId?: string;
  /** Gesellschaft des Deals (Sicht der Team-Konten). Sperre: keine — sie sehen nur volle Mitglieder. */
  gesellschaft?: string;
  /** Was in Brevo gesetzt würde — nur Feldnamen (Attribute bzw. `emailBlacklisted`). */
  felder: string[];
  /**
   * Homepage-Leads (15.11., lib/brevo/lead-daten.ts): die gesäuberten Fakten des Ereignisses — dieselben, die der Ausgang-Auftrag trüge
   * (Kennungen, Zahlen, Tage, Katalog-Bezeichnungen; nie Adressen, Namen der Person oder freie Texte). Daraus rechnet die Vorschau
   * „genau das ginge an Brevo“ frisch aus der Akte (GET /api/brevo?nur=lead-daten) — die Werte der Person stehen nie hier.
   */
  lead?: LeadFakten;
}

export interface ProbeBestand { eintraege: Record<string, ProbeEintrag> }
export const probeLeer = (): ProbeBestand => ({ eintraege: {} });

const KENNUNG = /^ba-[0-9a-f]{16}$/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;
/** Feldnamen wie in Brevo — dort gibt es auch `DOUBLE_OPT-IN`. */
const FELD = /^[A-Za-z][A-Za-z0-9_-]{0,59}$/;

/** Ablegen (rein): schon da → unverändert (`neu: false`); voll → `voll` (der Aufrufer meldet 413, nie still kürzen). */
export function probeAblegen(b: ProbeBestand, e: ProbeEintrag): { bestand: ProbeBestand; neu: boolean; voll?: true } {
  if (b.eintraege[e.id]) return { bestand: b, neu: false };
  if (Object.keys(b.eintraege).length >= PROBELAUF_MAX) return { bestand: b, neu: false, voll: true };
  return { bestand: { eintraege: { ...b.eintraege, [e.id]: e } }, neu: true };
}

/** Morgenlauf: Einträge älter als die Frist fallen weg. */
export function probeAufraeumen(b: ProbeBestand, jetztMs: number, tage = PROBELAUF_FRIST_TAGE): { bestand: ProbeBestand; n: number } {
  const grenze = jetztMs - tage * 86_400_000;
  const bleibt = Object.entries(b.eintraege).filter(([, e]) => Date.parse(e.am) >= grenze);
  const n = Object.keys(b.eintraege).length - bleibt.length;
  return { bestand: n ? { eintraege: Object.fromEntries(bleibt) } : b, n };
}

/** Art. 17: Einträge der Person fallen weg. */
export function probeOhneKontakt(b: ProbeBestand, kontaktIds: readonly string[]): { bestand: ProbeBestand; n: number } {
  const bleibt = Object.entries(b.eintraege).filter(([, e]) => !kontaktIds.includes(e.kontaktId));
  const n = Object.keys(b.eintraege).length - bleibt.length;
  return { bestand: n ? { eintraege: Object.fromEntries(bleibt) } : b, n };
}

/**
 * Die Sicht (rein, die EINE Filterstelle): volle Mitglieder sehen alles; ein Team-Konto nur Einträge mit Gesellschaft in seiner Freigabe
 * (Sperren tragen keine Gesellschaft → nie) und — mit `kontakte` — nur Personen seiner Sicht. Jüngste zuerst.
 */
export function probeFuer(b: ProbeBestand, sicht: { alles: true } | { gesellschaften: readonly string[]; kontakte?: ReadonlySet<string> }): ProbeEintrag[] {
  const l = Object.values(b.eintraege).filter(e => 'alles' in sicht
    || (!!e.gesellschaft && sicht.gesellschaften.includes(e.gesellschaft) && (!sicht.kontakte || sicht.kontakte.has(e.kontaktId))));
  return l.sort((x, y) => y.am.localeCompare(x.am) || x.id.localeCompare(y.id));
}

/** Einen gespeicherten (evtl. beschädigten) Bestand lesen — Ungültiges fällt weg. */
export function probeLesen(roh: unknown): ProbeBestand {
  const r = roh && typeof roh === 'object' && !Array.isArray(roh) ? (roh as { eintraege?: unknown }).eintraege : null;
  if (!r || typeof r !== 'object' || Array.isArray(r)) return probeLeer();
  const eintraege: Record<string, ProbeEintrag> = {};
  for (const [id, v] of Object.entries(r as Record<string, unknown>)) {
    const e = v as Partial<ProbeEintrag> | null;
    if (!e || typeof e !== 'object' || e.id !== id || !KENNUNG.test(id)) continue;
    if (!(BREVO_AENDERUNGEN as readonly unknown[]).includes(e.funktion) || !e.funktion || typeof e.am !== 'string' || typeof e.kontaktId !== 'string' || !ID.test(e.kontaktId)) continue;
    if (e.grund !== 'schalter-aus' && e.grund !== 'schreiben-aus') continue;
    eintraege[id] = {
      id, funktion: e.funktion, am: e.am, grund: e.grund, kontaktId: e.kontaktId,
      ...(typeof e.dealId === 'string' && ID.test(e.dealId) ? { dealId: e.dealId } : {}),
      ...(typeof e.gesellschaft === 'string' && ID.test(e.gesellschaft) ? { gesellschaft: e.gesellschaft } : {}),
      felder: Array.isArray(e.felder) ? e.felder.filter((f): f is string => typeof f === 'string' && FELD.test(f)) : [],
      ...(() => { const lead = e.lead ? leadFaktenSaeubern(e.lead) : null; return lead ? { lead } : {}; })(),
    };
  }
  return { eintraege };
}
