// ─── Brevo — „Deal gewonnen“ → Karte „Neuer Kunde: Projekt starten“ (rein, client-sicher, 13.11.2026, Paket C) ─────────────────────
// Kevin 13.11. (BREVO_PLAN.md 3): Das CRM läuft in Brevo; Projektmanagement und Fulfillment bleiben in MAKE OS. Wird ein Deal in Brevo gewonnen,
// entsteht hier EINE Karte — angelegt wird erst auf Klick („Projekt starten“, lib/brevo/gewonnen-server.ts). Diese Datei ist rein (Server UND Browser):
//   · Form des Bestands `brevo-gewonnen--<haushalt>` und der Karte (nur, was das Starten braucht: Deal-Kennung, Deal-Name, Betrag, Firma mit
//     Anschrift, EINE Kontaktperson mit Name + Mail, wer zuständig ist) — keine weiteren Brevo-Felder, keine Notizen, keine Verläufe.
//   · „gewonnen?“ NUR über die Stufen-Zuordnung der Brevo-Karte (Kategorie `gewonnen`) — ohne Zuordnung nie (nie raten).
//   · wer eine Karte sehen und starten darf (`darfSehen`, `kartenFuer`) — EINE Filterstelle für GET und POST.
// Abbildung der Brevo-Antworten (Deal, Firma, Kontakt): Form nach https://developers.brevo.com/reference/get-a-deal,
// …/get-a-company und …/get-contact-info (abgerufen 13.11.2026). Welche Attribute eine Firma für die Anschrift trägt, legt Brevo nicht fest
// (Firmen-Attribute sind je Konto frei) — Annahme: `address`/`street`, `zip`/`postal_code`, `city`; fehlt alles, bleibt die Anschrift leer.
// Kontakt-Namen: Standard-Attribute `FIRSTNAME`/`LASTNAME` (belegt in der Kontakt-Doku), deutschsprachige Konten oft `VORNAME`/`NACHNAME` (Annahme).

import type { BrevoEinstellungen } from './einstellungen';
import type { KontoSicht } from '@/lib/zugang/konto-sicht';

export const BREVO_GEWONNEN_PRAEFIX = 'brevo-gewonnen';
export const gewonnenBestand = (haushalt: string): string => `${BREVO_GEWONNEN_PRAEFIX}--${haushalt}`;

/** Grenzen — nie kürzen: Karten über der Grenze werden nicht angelegt (Zähler `uebergangen`), Texte über der Grenze → 400 bzw. leer. */
export const GEWONNEN_GRENZEN = { karten: 500, gesehen: 5000, text: 200, adresse: 120 } as const;

/** Brevo-Kennungen (Deal, Firma, Kontakt): Hex-Kennungen bzw. Zahlen — nichts, was einen Pfad sprengen könnte. */
export const BREVO_ID = /^[A-Za-z0-9_-]{1,64}$/;
export const istBrevoId = (v: unknown): v is string => typeof v === 'string' && BREVO_ID.test(v);

export interface GewonnenFirma { brevoId?: string; name: string; domain?: string; adresse?: { strasse?: string; plz?: string; ort?: string } }
export interface GewonnenKontakt { brevoId?: string; vorname?: string; nachname?: string; email?: string }

export type GewonnenStatus = 'offen' | 'gestartet' | 'verworfen';

export interface GewonnenKarte {
  /** Kennung der Karte (`bg-<16 hex>`, aus der Deal-Kennung abgeleitet — gewonnen-server.ts). */
  id: string;
  dealId: string;
  /** Die Brevo-Stufe, in der der Deal gewonnen wurde (für die Idempotenz „Deal + Stufe“). */
  stufe: string;
  dealName: string;
  /** Betrag aus Brevo (Annahme: netto, Währung des Kontos) — null, wenn keiner steht. */
  betrag: number | null;
  firma?: GewonnenFirma;
  kontakt?: GewonnenKontakt;
  /** Speichername der zuständigen Person (Brevo-Nutzer → Konto über die Nutzer-Zuordnung) — null = ohne Zuordnung (dann sieht sie nur der Haushalt). */
  zustaendig: string | null;
  status: GewonnenStatus;
  erkanntAm: string;
  /** Stand für 409 (Server-Zeit der letzten Änderung). */
  geaendert: string;
  gestartet?: { am: string; von: string; mandatId: string; firmaId: string; kontaktId?: string; projektId: string; fall: boolean; hinweise: string[] };
  verworfen?: { am: string; von: string };
  /**
   * Ein Team-Konto wollte starten, aber Firma bzw. Ansprechperson stehen schon außerhalb seiner Freigabe (14.11., Prüfung): an die Inhaber
   * weitergegeben — nur Zeitpunkt, Speichername und Art des Treffers, nie Namen. Die Karte bleibt offen; die Inhaber starten sie selbst.
   */
  uebergabe?: { am: string; von: string; grund: 'firma' | 'kontakt' };
}

export interface GewonnenBestand {
  karten: Record<string, GewonnenKarte>;
  /** Deal-Kennung → Stufe, in der er schon als gewonnen erkannt wurde (nur Kennungen — verhindert eine zweite Karte, auch nach Art. 17 der Karte). */
  gesehen: Record<string, string>;
  /** Letzter Abgleich über `modifiedSince` (ISO, Server-Zeit) — der nächste fragt ab diesem Zeitpunkt (minus Spiel). */
  letzterLauf?: string;
  /** Pause nach 429/Fehler (ms seit 1970). */
  pauseBis?: number;
  fehlversuche?: number;
  /** Karten, die wegen der Grenze nicht angelegt wurden (sichtbar in der Antwort, nie still). */
  uebergangen?: number;
  /** Letzter gültiger Ping (ISO) — nur für den Head of IT. */
  letzterPing?: string;
}

export const gewonnenLeer = (): GewonnenBestand => ({ karten: {}, gesehen: {} });

const text = (v: unknown, max: number = GEWONNEN_GRENZEN.text): string | undefined => {
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  if (typeof v !== 'string') return undefined;
  const t = v.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
  return t && t.length <= max ? t : undefined;
};
const MAIL = /^[^\s@<>()",;:]{1,64}@[^\s@<>()",;:]{1,190}\.[A-Za-z]{2,24}$/;
const attribute = (x: Record<string, unknown>): Record<string, unknown> => (x.attributes && typeof x.attributes === 'object' && !Array.isArray(x.attributes) ? x.attributes as Record<string, unknown> : {});
const ersteId = (v: unknown): string | undefined => (Array.isArray(v) ? v.map(x => (typeof x === 'number' ? String(x) : x)).find(istBrevoId) : undefined);

/** Die schlanke Form eines Deals aus GET /crm/deals bzw. /crm/deals/{id} — nur, was die Erkennung braucht. */
export interface DealRoh { id: string; stufe: string; pipeline?: string; name: string; betrag: number | null; besitzer?: string; kontaktId?: string; firmaId?: string }

export function dealAus(x: unknown): DealRoh | null {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const o = x as Record<string, unknown>;
  const a = attribute(o);
  const id = typeof o.id === 'number' ? String(o.id) : o.id;
  const stufe = text(a.deal_stage, 80);
  if (!istBrevoId(id) || !stufe) return null;
  const betrag = typeof a.amount === 'number' && Number.isFinite(a.amount) ? Math.round(a.amount * 100) / 100 : typeof a.amount === 'string' && a.amount.trim() && Number.isFinite(Number(a.amount)) ? Math.round(Number(a.amount) * 100) / 100 : null;
  const pipeline = text(a.pipeline, 80), besitzer = text(a.deal_owner, 80);
  const kontaktId = ersteId(o.linkedContactsIds), firmaId = ersteId(o.linkedCompaniesIds);
  return {
    id, stufe, name: text(a.deal_name) ?? 'Deal ohne Namen', betrag,
    ...(pipeline ? { pipeline } : {}), ...(besitzer ? { besitzer } : {}), ...(kontaktId ? { kontaktId } : {}), ...(firmaId ? { firmaId } : {}),
  };
}

/** Ist der Deal gewonnen? NUR über die Stufen-Zuordnung (Kategorie `gewonnen`) und, falls gesetzt, die gezählte Pipeline. Ohne Zuordnung: nie. */
export function istGewonnen(d: Pick<DealRoh, 'stufe' | 'pipeline'>, e: Pick<BrevoEinstellungen, 'stufen' | 'pipelineId'>): boolean {
  if (e.pipelineId && d.pipeline && d.pipeline !== e.pipelineId) return false;
  return e.stufen[d.stufe]?.kategorie === 'gewonnen';
}

/** Firma aus GET /companies/{id} (Anschrift: Annahme, siehe Kopf). */
export function firmaAus(x: unknown, brevoId?: string): GewonnenFirma | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const a = attribute(x as Record<string, unknown>);
  const name = text(a.name ?? (x as Record<string, unknown>).name, 160);
  if (!name) return undefined;
  const strasse = text(a.address ?? a.street ?? a.strasse, GEWONNEN_GRENZEN.adresse);
  const plz = text(a.zip ?? a.postal_code ?? a.zip_code ?? a.plz, 12);
  const ort = text(a.city ?? a.ort, 80);
  const domain = text(a.domain, 120);
  const adresse = strasse || plz || ort ? { ...(strasse ? { strasse } : {}), ...(plz ? { plz } : {}), ...(ort ? { ort } : {}) } : undefined;
  return { ...(brevoId && istBrevoId(brevoId) ? { brevoId } : {}), name, ...(domain ? { domain } : {}), ...(adresse ? { adresse } : {}) };
}

/** EINE Kontaktperson aus GET /contacts/{id}: Vorname, Nachname, Mail — sonst nichts. */
export function kontaktAus(x: unknown, brevoId?: string): GewonnenKontakt | undefined {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const o = x as Record<string, unknown>, a = attribute(o);
  const vorname = text(a.FIRSTNAME ?? a.VORNAME, 80), nachname = text(a.LASTNAME ?? a.NACHNAME ?? a.NAME, 80);
  const mail = text(o.email, 254)?.toLowerCase();
  const email = mail && MAIL.test(mail) ? mail : undefined;
  if (!vorname && !nachname && !email) return undefined;
  return { ...(brevoId && istBrevoId(brevoId) ? { brevoId } : {}), ...(vorname ? { vorname } : {}), ...(nachname ? { nachname } : {}), ...(email ? { email } : {}) };
}

/** Wer ist zuständig? Brevo-Nutzer (`deal_owner`) → Speichername über die Nutzer-Zuordnung der Brevo-Karte; sonst null. */
export const zustaendigFuer = (besitzer: string | undefined, e: Pick<BrevoEinstellungen, 'nutzer'>): string | null => (besitzer && e.nutzer[besitzer]) || null;

// ── Rechte (EINE Stelle für GET und POST) ─────────────────────────────────────────────────────────────────────────────────────────────
// Kevin 13.11.: starten darf der Inhaber, die Partnerin (volles Mitglied) und das zuständige Teammitglied (Konto „nur Business“/operativ, Brevo-Nutzer
// über die Zuordnung). Ein Konto „nur Business“ sieht NUR die Karten, für die es zuständig ist — Karten ohne Zuständigkeit sieht es nicht.

export type GewonnenSicht = Pick<KontoSicht, 'person' | 'inhaber' | 'vollesMitglied' | 'imHaushalt' | 'nurBusiness'>;

/** Sieht dieses Konto alle Karten des Haushalts? (Inhaber, volles Mitglied.) */
export const siehtAlle = (k: GewonnenSicht): boolean => k.imHaushalt && (k.inhaber || k.vollesMitglied);

/** Darf das Konto diese Karte sehen (und damit starten/verwerfen)? */
export function darfSehen(k: GewonnenSicht, karte: Pick<GewonnenKarte, 'zustaendig'>): boolean {
  if (!k.imHaushalt) return false;
  if (siehtAlle(k)) return true;
  return k.nurBusiness && !!karte.zustaendig && karte.zustaendig === k.person;
}

/** Die Karten, die ein Konto bekommt — offene zuerst, dann die jüngsten. Nie mehr als im Bestand, nie fremde. */
export function kartenFuer(b: GewonnenBestand, k: GewonnenSicht): GewonnenKarte[] {
  const rang = (s: GewonnenStatus) => (s === 'offen' ? 0 : 1);
  return Object.values(b.karten).filter(x => darfSehen(k, x)).sort((a, c) => rang(a.status) - rang(c.status) || c.erkanntAm.localeCompare(a.erkanntAm));
}

/** Anzeigename der Kontaktperson (nur für die Karte). */
export const kontaktName = (k: GewonnenKontakt | undefined): string => [k?.vorname, k?.nachname].filter(Boolean).join(' ') || k?.email || '';

/** Bestand tolerant lesen (Unbrauchbares fällt weg — nie der ganze Bestand). */
export function gewonnenLesen(roh: unknown): GewonnenBestand {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return gewonnenLeer();
  const r = roh as Partial<GewonnenBestand>;
  const karten: Record<string, GewonnenKarte> = {};
  for (const [id, k] of Object.entries(r.karten && typeof r.karten === 'object' ? r.karten : {})) {
    if (k && typeof k === 'object' && k.id === id && istBrevoId(k.dealId) && typeof k.stufe === 'string' && ['offen', 'gestartet', 'verworfen'].includes(k.status)) karten[id] = k;
  }
  const gesehen: Record<string, string> = {};
  for (const [d, s] of Object.entries(r.gesehen && typeof r.gesehen === 'object' ? r.gesehen : {})) if (istBrevoId(d) && typeof s === 'string') gesehen[d] = s;
  return {
    karten, gesehen,
    ...(typeof r.letzterLauf === 'string' ? { letzterLauf: r.letzterLauf } : {}),
    ...(typeof r.pauseBis === 'number' ? { pauseBis: r.pauseBis } : {}),
    ...(typeof r.fehlversuche === 'number' ? { fehlversuche: r.fehlversuche } : {}),
    ...(typeof r.uebergangen === 'number' ? { uebergangen: r.uebergangen } : {}),
    ...(typeof r.letzterPing === 'string' ? { letzterPing: r.letzterPing } : {}),
  };
}

/** Der neutrale Titel der Glocke — ohne Firma, Betrag, Namen (er kann auf einen Messenger gehen). */
export const GLOCKE_TITEL = 'Ein Deal in Brevo ist gewonnen — Projekt starten';

/** Entschiedene Karten (gestartet/verworfen) bleiben so lange sichtbar — danach fallen sie heraus (Firma/Kontakt stehen dann in Kartei und Mandat). */
export const ENTSCHIEDEN_TAGE = 90;

/**
 * Löschfrist der Karten (rein): gestartete und verworfene Karten, deren letzte Änderung älter als `ENTSCHIEDEN_TAGE` ist, fallen heraus.
 * `gesehen` (nur Kennungen) bleibt — sonst entstünde dieselbe Karte beim nächsten Abgleich neu. Offene Karten bleiben immer.
 */
export function entschiedeneAufraeumen(b: GewonnenBestand, jetzt: number, tage = ENTSCHIEDEN_TAGE): GewonnenBestand {
  const grenze = jetzt - tage * 86_400_000;
  const karten = Object.fromEntries(Object.entries(b.karten).filter(([, k]) => k.status === 'offen' || !(Date.parse(k.geaendert) < grenze)));
  return Object.keys(karten).length === Object.keys(b.karten).length ? b : { ...b, karten };
}
