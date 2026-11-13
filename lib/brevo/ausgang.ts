// ─── Brevo Paket E — der EINE Ausgang MAKE OS → Brevo (rein, 13.11.2026) ─────────────────────────────────────────────────
// Kevin 13.11.: „Da müssen wir auch die ganzen Sachen zwischen Brevo und MAKE OS automatisieren, wenn z. B. Ergebnisse verschickt werden oder
// Formulare.“ Drei Automatiken, je ein Schalter in den Brevo-Einstellungen (Vorgabe aus):
//   eingang      Formular/Check/Buchung/Newsletter → Kontakt in Brevo anlegen bzw. aktualisieren (Liste + Herkunft je Formular-Art)
//   ergebnis     Check-Ergebnis verschickt / Termin gebucht → Ereignis am Kontakt (nur Check-Art, Datum, Link-Typ — nie Antworten, Texte, Beträge)
//   fulfillment  Projekt abgeschlossen / Mandat beendet → Notiz am Brevo-Deal (+ Stufe, wenn zugeordnet) — nur Fälle aus „Projekt starten“ (Paket C)
// Aufrufer legen NUR einen Auftrag ab (`auftragNeu`, Kennung aus Quelle + Kennung + Art — ein zweites Ablegen ist ein Nichts); gesendet wird
// gebündelt im Takt (lib/brevo/ausgang-server.ts) mit eigenem Stundenbudget. Ein Auftrag hält nur Kennungen (Kontakt, Deal, Mandat) und die
// erlaubten Ereignis-Merkmale — nie Name oder Adresse (die liest der Sender frisch aus der Kartei, damit Art. 18/Werbesperre/Sperrliste im
// Augenblick des Sendens gelten). Nach Erfolg fällt alles außer den Kennungen weg; nach 30 Tagen der ganze Auftrag (Morgenlauf).
// Seit 14.11.2026 dazu `liste` (Brevo nur Versand): Kontakt auf die Newsletter-Liste bzw. herunter — abgelegt nur per Klick („Empfänger
// abgleichen“) bzw. herunter auch vom Takt; gebündelt gesendet (lib/brevo/newsletter-liste.ts). Auch hier nur die Kennung, nie die Adresse.

import { FORMULAR_ARTEN, type FormularArt } from './einstellungen';

export const BREVO_AUSGANG = 'brevo-ausgang';

export const AUFTRAG_ARTEN = ['eingang', 'ereignis', 'abschluss', 'liste'] as const;
export type AuftragArt = typeof AUFTRAG_ARTEN[number];
export type AuftragStatus = 'offen' | 'gesendet' | 'gescheitert' | 'entfallen';

/** Die Ereignisse nach Brevo (Name in Brevo: Buchstaben, Ziffern, `-`, `_` — belegt, https://developers.brevo.com/reference/createevent). */
export const EREIGNISSE = ['check_ergebnis_versendet', 'termin_gebucht'] as const;
export type EreignisName = typeof EREIGNISSE[number];

/** Erlaubte Merkmale eines Ereignisses — alles andere fällt beim Ablegen weg (nie Antworten, Ergebnistexte, Beträge, Namen). */
export const EREIGNIS_MERKMALE = ['check_art', 'datum', 'link_typ'] as const;
export type EreignisMerkmal = typeof EREIGNIS_MERKMALE[number];
const MERKMAL_WERT = /^[a-z0-9][a-z0-9_-]{0,39}$/;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export type AbschlussAnlass = 'fall' | 'mandatsende';
export const ABSCHLUSS_TEXT: Record<AbschlussAnlass, string> = {
  fall: 'Projekt in MAKE OS abgeschlossen.', mandatsende: 'Mandat in MAKE OS beendet.',
};

export interface Auftrag {
  /** `ba-<16 hex>` aus Quelle + Kennung + Art (`auftragKennung`). */
  id: string;
  art: AuftragArt;
  status: AuftragStatus;
  angelegt: string;
  versuche: number;
  /** Frühester nächster Versuch (ISO) nach einem vorläufigen Fehler (Backoff 5 · 3^(n−1) min, höchstens 3 h). */
  naechsterVersuch?: string;
  erledigtAm?: string;
  /** Kurzer Grund (nie Inhalte, nie Adressen) bei gescheitert/entfallen bzw. dem letzten vorläufigen Fehler. */
  grund?: string;
  // ── Bezug (nur Kennungen) ──
  kontaktId?: string;
  dealId?: string;
  mandatId?: string;
  // ── Inhalt (fällt nach dem Senden weg) ──
  formular?: FormularArt;
  ereignis?: EreignisName;
  merkmale?: Partial<Record<EreignisMerkmal, string>>;
  anlass?: AbschlussAnlass;
  /** Abschluss: die Notiz ist schon gesetzt (ein zweiter Versuch setzt nur noch die Stufe). */
  notizGesetzt?: true;
  // ── Liste (14.11.): Brevo-Liste und Richtung; `kontaktId` ist die Kontakt-Kennung bzw. `g-…` (ausstehend nach Art. 17) ──
  liste?: number;
  listeAktion?: 'hinzu' | 'runter';
  /** Liste: Brevo kannte den Kontakt nicht — der nächste Versuch legt ihn einzeln an (POST /contacts mit `listIds`). */
  einzeln?: true;
}

export interface AusgangBestand {
  auftraege: Record<string, Auftrag>;
  /** Stundenfenster des Budgets (Beginn ISO, gezählte Anfragen). */
  stunde?: { beginn: string; anfragen: number };
  /** Pause nach 429/401 (ISO). */
  pauseBis?: string;
  letzterLauf?: string;
  /** Zähler seit Beginn (nur Zahlen — Head of IT). */
  zaehler: { gesendet: number; gescheitert: number; entfallen: number };
  /**
   * Grabsteine erledigter Abschlüsse (Prüfung 13.11.): Kennung `ba-…` → Tag der Erledigung. Der Auftrag selbst fällt nach 30 Tagen weg; ohne
   * Grabstein legte ein späteres Mandatsende zum selben Deal eine ZWEITE Notiz in Brevo an. Nur Kennungen (aus der Brevo-Deal-Kennung), nie Inhalte.
   */
  abschlussErledigt?: Record<string, string>;
}

/** Höchstens so viele Grabsteine — darüber fallen die ältesten weg (Deal-Kennungen, kein Personenbezug; ein Deal so alt bekommt höchstens eine zweite Notiz). */
export const GRABSTEINE_MAX = 20_000;

export const ausgangLeer = (): AusgangBestand => ({ auftraege: {}, zaehler: { gesendet: 0, gescheitert: 0, entfallen: 0 } });

/** Höchstens so viele Anfragen je Stunde für den Ausgang — ein Teil der 100 je Stunde (General-Tarif; Kennzahlen + „Deal gewonnen?“ brauchen den Rest). */
export const AUSGANG_JE_STUNDE = 20;
/** Höchstens so viele Aufträge je Lauf. */
export const AUSGANG_JE_LAUF = 10;
/** Höchstens so viele Aufträge im Bestand — darüber wird ein neuer abgelehnt (sichtbar im Log, nie ein alter still gelöscht). */
export const AUSGANG_MAX = 5000;
/** Nach so vielen vorläufigen Fehlern gilt ein Auftrag als gescheitert. */
export const VERSUCHE_MAX = 8;
/** Aufträge (offen wie erledigt) fallen nach so vielen Tagen weg (Morgenlauf). */
export const AUSGANG_FRIST_TAGE = 30;
/** Abstand zwischen zwei Läufen im Takt. */
export const LAUF_ABSTAND_MS = 2 * 60_000;

const KONTAKT = /^[A-Za-z0-9_-]{1,80}$/;
const BREVO_ID = /^[A-Za-z0-9_-]{1,80}$/;
const MANDAT = /^[A-Za-z0-9_-]{1,80}$/;

/** FNV-1a 64 Bit (zwei 32-Bit-Hälften) über einen Text → 16 Hex. Rein, ohne Node-Krypto (Kennungen tragen nichts Geheimes). */
export function fnv16(s: string): string {
  let a = 0x811c9dc5, b = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a ^= c; a = Math.imul(a, 0x01000193) >>> 0;
    b ^= c; b = Math.imul(b, 0x01000193 + 0x3b) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** Die Kennung eines Auftrags — dieselbe Quelle + Kennung + Art ergibt denselben Auftrag (ein zweites Ablegen ändert nichts). */
export const auftragKennung = (quelle: string, kennung: string, art: AuftragArt): string => `ba-${fnv16(`${quelle}|${kennung}|${art}`)}`;
/** Abschluss am Deal: EIN Auftrag je Deal, egal ob von Hand abgeschlossen oder durch das Mandatsende (sonst zwei Notizen). */
export const abschlussKennung = (dealId: string): string => auftragKennung('fulfillment', dealId, 'abschluss');

/** Nur die erlaubten Merkmale, gesäubert (Kleinbuchstaben-Kennungen bzw. ein Tag). */
export function merkmaleSaeubern(roh: Record<string, unknown> | undefined): Partial<Record<EreignisMerkmal, string>> {
  const m: Partial<Record<EreignisMerkmal, string>> = {};
  for (const k of EREIGNIS_MERKMALE) {
    const v = roh?.[k];
    if (typeof v !== 'string') continue;
    const t = v.trim().toLowerCase();
    if (k === 'datum' ? TAG.test(t) : MERKMAL_WERT.test(t)) m[k] = t;
  }
  return m;
}

export type AuftragEingabe =
  | { art: 'eingang'; quelle: string; kennung: string; kontaktId: string; formular: FormularArt }
  | { art: 'ereignis'; quelle: string; kennung: string; kontaktId: string; ereignis: EreignisName; merkmale?: Record<string, unknown> }
  | { art: 'abschluss'; dealId: string; mandatId: string; anlass: AbschlussAnlass };

/** Einen Auftrag bauen (rein) — null, wenn die Eingabe nicht passt (nie werfen: Aufrufer liegen auf Formular-Wegen). */
export function auftragNeu(e: AuftragEingabe, jetzt: string): Auftrag | null {
  const basis = { status: 'offen' as const, angelegt: jetzt, versuche: 0 };
  if (e.art === 'abschluss') {
    if (!BREVO_ID.test(e.dealId) || !MANDAT.test(e.mandatId) || !(e.anlass in ABSCHLUSS_TEXT)) return null;
    return { id: abschlussKennung(e.dealId), art: 'abschluss', ...basis, dealId: e.dealId, mandatId: e.mandatId, anlass: e.anlass };
  }
  if (!KONTAKT.test(e.kontaktId) || !e.quelle || !e.kennung || e.quelle.length > 60 || e.kennung.length > 120) return null;
  if (e.art === 'eingang') {
    if (!FORMULAR_ARTEN.includes(e.formular)) return null;
    return { id: auftragKennung(e.quelle, e.kennung, 'eingang'), art: 'eingang', ...basis, kontaktId: e.kontaktId, formular: e.formular };
  }
  if (!EREIGNISSE.includes(e.ereignis)) return null;
  return { id: auftragKennung(e.quelle, e.kennung, 'ereignis'), art: 'ereignis', ...basis, kontaktId: e.kontaktId, ereignis: e.ereignis, merkmale: merkmaleSaeubern(e.merkmale) };
}

/** Ablegen (rein): schon da → unverändert (`neu: false`); über der Grenze → `voll`. */
export function auftragAblegen(b: AusgangBestand, a: Auftrag): { bestand: AusgangBestand; neu: boolean; voll?: true } {
  if (b.auftraege[a.id] || b.abschlussErledigt?.[a.id]) return { bestand: b, neu: false };
  if (Object.keys(b.auftraege).length >= AUSGANG_MAX) return { bestand: b, neu: false, voll: true };
  return { bestand: { ...b, auftraege: { ...b.auftraege, [a.id]: a } }, neu: true };
}

/** Pause nach dem n-ten vorläufigen Fehler: 5 · 3^(n−1) Minuten, höchstens 3 h (wie der Takt, lib/zoe/takt.ts). */
export const backoffMs = (n: number): number => Math.min(3 * 3600_000, 5 * 60_000 * 3 ** Math.max(0, n - 1));

/** Fällig: offen und kein Backoff mehr. Älteste zuerst; ein Ereignis wartet, solange der Eingang desselben Kontakts noch offen ist. */
export function faellige(b: AusgangBestand, jetztMs: number): Auftrag[] {
  const offen = Object.values(b.auftraege).filter(a => a.status === 'offen');
  const eingangOffen = new Set(offen.filter(a => a.art === 'eingang').map(a => a.kontaktId));
  return offen
    .filter(a => !a.naechsterVersuch || Date.parse(a.naechsterVersuch) <= jetztMs)
    .filter(a => a.art !== 'ereignis' || !eingangOffen.has(a.kontaktId))
    .sort((x, y) => x.angelegt.localeCompare(y.angelegt) || x.id.localeCompare(y.id));
}

/** Nach dem Senden: nur Kennungen bleiben (Art, Status, Zeitpunkte, Kontakt/Deal/Mandat). */
export function aufKennungen(a: Auftrag, status: AuftragStatus, jetzt: string, grund?: string): Auftrag {
  return {
    id: a.id, art: a.art, status, angelegt: a.angelegt, versuche: a.versuche, erledigtAm: jetzt,
    ...(a.kontaktId ? { kontaktId: a.kontaktId } : {}), ...(a.dealId ? { dealId: a.dealId } : {}), ...(a.mandatId ? { mandatId: a.mandatId } : {}),
    ...(grund ? { grund: grund.slice(0, 120) } : {}),
  };
}

/** Wie viele Anfragen das Stundenfenster noch erlaubt (neues Fenster nach einer Stunde). */
export function budgetFrei(b: AusgangBestand, jetztMs: number): number {
  const s = b.stunde;
  if (!s || jetztMs - Date.parse(s.beginn) >= 3600_000) return AUSGANG_JE_STUNDE;
  return Math.max(0, AUSGANG_JE_STUNDE - s.anfragen);
}
/** Das Fenster nach einem Lauf mit `n` Anfragen fortschreiben. */
export function budgetZaehlen(b: AusgangBestand, n: number, jetzt: string): AusgangBestand['stunde'] {
  const s = b.stunde;
  if (!s || Date.parse(jetzt) - Date.parse(s.beginn) >= 3600_000) return n ? { beginn: jetzt, anfragen: n } : s;
  return { beginn: s.beginn, anfragen: s.anfragen + n };
}

/** Morgenlauf: Aufträge älter als die Frist (nach `erledigtAm`, sonst `angelegt`) fallen weg. */
export function ausgangAufraeumen(b: AusgangBestand, jetztMs: number, tage = AUSGANG_FRIST_TAGE): { bestand: AusgangBestand; n: number } {
  const grenze = jetztMs - tage * 86_400_000;
  const bleibt = Object.entries(b.auftraege).filter(([, a]) => Date.parse(a.erledigtAm ?? a.angelegt) >= grenze);
  const n = Object.keys(b.auftraege).length - bleibt.length;
  if (!n) return { bestand: b, n };
  // Erledigte Abschlüsse hinterlassen einen Grabstein (nur Kennung + Tag) — kein zweiter Abschluss zum selben Deal.
  const steine: Record<string, string> = { ...(b.abschlussErledigt ?? {}) };
  for (const a of Object.values(b.auftraege)) {
    if (a.art === 'abschluss' && a.status === 'gesendet' && Date.parse(a.erledigtAm ?? a.angelegt) < grenze) steine[a.id] = (a.erledigtAm ?? a.angelegt).slice(0, 10);
  }
  const sortiert = Object.entries(steine).sort((x, y) => y[1].localeCompare(x[1]) || x[0].localeCompare(y[0])).slice(0, GRABSTEINE_MAX);
  return { bestand: { ...b, auftraege: Object.fromEntries(bleibt), ...(sortiert.length ? { abschlussErledigt: Object.fromEntries(sortiert) } : {}) }, n };
}

/** Art. 17: Aufträge eines Kontakts fallen weg (rein). */
export function ausgangOhneKontakt(b: AusgangBestand, kontaktIds: readonly string[]): { bestand: AusgangBestand; n: number } {
  const bleibt = Object.entries(b.auftraege).filter(([, a]) => !a.kontaktId || !kontaktIds.includes(a.kontaktId));
  const n = Object.keys(b.auftraege).length - bleibt.length;
  return { bestand: n ? { ...b, auftraege: Object.fromEntries(bleibt) } : b, n };
}

/** Einen gespeicherten (evtl. beschädigten) Bestand lesen — Ungültiges fällt weg. */
export function ausgangLesen(roh: unknown): AusgangBestand {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return ausgangLeer();
  const r = roh as Partial<AusgangBestand>;
  const auftraege: Record<string, Auftrag> = {};
  for (const [id, a] of Object.entries(r.auftraege && typeof r.auftraege === 'object' ? r.auftraege : {})) {
    if (a && typeof a === 'object' && a.id === id && AUFTRAG_ARTEN.includes(a.art) && typeof a.angelegt === 'string' && ['offen', 'gesendet', 'gescheitert', 'entfallen'].includes(a.status)) auftraege[id] = { ...a, versuche: typeof a.versuche === 'number' ? a.versuche : 0 };
  }
  const z = r.zaehler && typeof r.zaehler === 'object' ? r.zaehler : { gesendet: 0, gescheitert: 0, entfallen: 0 };
  return {
    auftraege,
    zaehler: { gesendet: Number(z.gesendet) || 0, gescheitert: Number(z.gescheitert) || 0, entfallen: Number(z.entfallen) || 0 },
    ...(r.stunde && typeof r.stunde.beginn === 'string' && typeof r.stunde.anfragen === 'number' ? { stunde: { beginn: r.stunde.beginn, anfragen: r.stunde.anfragen } } : {}),
    ...(typeof r.pauseBis === 'string' ? { pauseBis: r.pauseBis } : {}),
    ...(typeof r.letzterLauf === 'string' ? { letzterLauf: r.letzterLauf } : {}),
    ...(grabsteineLesen(r.abschlussErledigt)),
  };
}

function grabsteineLesen(roh: unknown): Pick<AusgangBestand, 'abschlussErledigt'> {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return {};
  const s: Record<string, string> = {};
  for (const [id, tag] of Object.entries(roh as Record<string, unknown>)) if (/^ba-[0-9a-f]{16}$/.test(id) && typeof tag === 'string' && TAG.test(tag)) s[id] = tag;
  return Object.keys(s).length ? { abschlussErledigt: s } : {};
}

/** Zähler für den Head of IT (nur Zahlen). */
export function ausgangZaehler(b: AusgangBestand): { offen: number; gescheitert: number; gesendet: number; entfallen: number } {
  const l = Object.values(b.auftraege);
  return { offen: l.filter(a => a.status === 'offen').length, gescheitert: l.filter(a => a.status === 'gescheitert').length, gesendet: b.zaehler.gesendet, entfallen: b.zaehler.entfallen };
}
