// ─── Brevo als Versand — die Newsletter-Liste abgleichen (rein, 14.11.2026) ─────────────────────────────────────────────────────
// Kevin 13.11. spät: „CRM bleibt in MAKE OS, Brevo nur noch als Versand.“ Die Newsletter-Liste in Brevo (`newsletterListe` der Einstellungen)
// folgt der Kartei von MAKE OS — EINE Regel, wer darauf gehört (`newsletterEmpfaenger`):
//   • Newsletter-Einwilligung mit VOLLEM Nachweis (`hatVolleNewsletterEinwilligung`, nicht widerrufen — Double-Opt-in)
//   • nie `ausgenommen` (Werbesperre oder Art. 18), nie auf der Sperrliste, nie eine Sammeladresse (info@ …), nur mit gültiger Adresse,
//   • nie eine Adresse mit dauerhaftem Rückläufer (`hauptUnzustellbar`, 14.11.) — dieselbe Regel wie die Kanal-Ampel (Newsletter dann nur gelb).
// Hinzu kommt nur per Klick („Empfänger abgleichen“ → Aufträge im Ausgang); herunter nimmt auch der Takt (Abmeldung, Werbesperre, Art. 18,
// Art. 17) — aber NUR, wen MAKE OS selbst auf die Liste gesetzt hat (Bestand `brevo-newsletter-liste`): von Hand in Brevo Eingetragenes fasst
// MAKE OS nie an. Der Bestand hält je Kontakt-Kennung die Adresse, mit der er auf der Liste steht (zum Herunternehmen nötig, auch nachdem die
// Akte geändert oder gelöscht ist), sonst nichts. Vorschau und Antworten nennen nur Zahlen — nie Adressen.
//
// Brevo-API (belegt 14.11.2026):
//   POST /v3/contacts/lists/{listId}/contacts/add     { emails: [...] } → 201 { contacts: { success: [...], failure: [...] } }
//        Nur VORHANDENE Kontakte („Add existing contacts to a list“) — https://developers.brevo.com/reference/add-contact-to-list
//   POST /v3/contacts/lists/{listId}/contacts/remove  { emails: [...] } → 201 { contacts: { success, failure } }; 404 = Liste fehlt
//        https://developers.brevo.com/reference/remove-contact-from-list
// Annahmen (nicht belegt): höchstens 150 Adressen je Anfrage (`LISTE_JE_ANFRAGE` — die Doku nennt keine Grenze); `failure` beim Hinzufügen heißt
// „Kontakt fehlt in Brevo“ — dann legt der Ausgang ihn einzeln mit POST /contacts (`listIds`, `updateEnabled`) an.

import type { Kontakt } from '@/lib/make-one/crm';
import { istSammelAdresse } from '@/lib/make-one/crm';
import { ausgenommen } from '@/lib/crm/einschraenkung';
import { hatVolleNewsletterEinwilligung } from '@/lib/newsletter/regeln';
import { nachweisLuecken } from '@/lib/crm/einwilligung';
import { hauptUnzustellbar } from '@/lib/crm/ruecklaeufer';
import { fnv16, type Auftrag, type AusgangBestand } from './ausgang';

export const BREVO_NEWSLETTER_LISTE = 'brevo-newsletter-liste';
/** Annahme (Doku nennt keine Grenze): höchstens so viele Adressen je Anfrage an Brevo. */
export const LISTE_JE_ANFRAGE = 150;
/** Ein Abgleich gilt so lange für „Jetzt versenden“ (Kevin: „nur, wenn die Liste in den letzten 24 h abgeglichen ist“). */
export const ABGLEICH_GILT_MS = 24 * 3600_000;
/** Höchstens so viele Einträge (Kontakte auf der Liste) — darüber lehnt der Abgleich ab (413), nie still gekürzt. */
export const LISTE_MAX = 4000;

export interface ListenEintrag { email: string; liste: number; seit: string }
export interface ListenAbgleich { am: string; von: string; liste: number; empfaenger: number; hinzu: number; runter: number }
export interface ListenBestand {
  /** Kontakt-Kennung → Adresse, mit der MAKE OS ihn auf die Liste gesetzt hat. */
  eintraege: Record<string, ListenEintrag>;
  /** Herunternehmen ohne Akte (Art. 17): Schlüssel `g-<16 hex>` aus der Adresse; fällt nach dem Herunternehmen weg. */
  ausstehend?: Record<string, ListenEintrag>;
  letzterAbgleich?: ListenAbgleich;
}

const MAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,190}\.[a-z]{2,24}$/i;
const KENNUNG = /^[A-Za-z0-9_-]{1,80}$/;
const LISTE_ID = (n: unknown): n is number => typeof n === 'number' && Number.isInteger(n) && n > 0 && n < 1e9;

export const listeLeer = (): ListenBestand => ({ eintraege: {} });
export const ausstehendKennung = (email: string): string => `g-${fnv16(email.trim().toLowerCase())}`;
export const adresseVon = (k: Pick<Kontakt, 'email'>): string => (typeof k.email === 'string' ? k.email.trim().toLowerCase() : '');

function eintragLesen(e: unknown): ListenEintrag | null {
  if (!e || typeof e !== 'object') return null;
  const r = e as Partial<ListenEintrag>;
  return typeof r.email === 'string' && MAIL.test(r.email) && LISTE_ID(r.liste) && typeof r.seit === 'string' ? { email: r.email, liste: r.liste, seit: r.seit } : null;
}
function karteLesen(roh: unknown): Record<string, ListenEintrag> {
  const m: Record<string, ListenEintrag> = {};
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return m;
  for (const [id, e] of Object.entries(roh)) { const x = eintragLesen(e); if (KENNUNG.test(id) && x) m[id] = x; }
  return m;
}

/** Gespeicherten (evtl. beschädigten) Bestand lesen — Ungültiges fällt weg. */
export function listeLesen(roh: unknown): ListenBestand {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return listeLeer();
  const r = roh as Partial<ListenBestand>;
  const ausstehend = karteLesen(r.ausstehend);
  const a = r.letzterAbgleich;
  const abgleich = a && typeof a.am === 'string' && typeof a.von === 'string' && LISTE_ID(a.liste)
    ? { am: a.am, von: a.von, liste: a.liste, empfaenger: Number(a.empfaenger) || 0, hinzu: Number(a.hinzu) || 0, runter: Number(a.runter) || 0 } : undefined;
  return { eintraege: karteLesen(r.eintraege), ...(Object.keys(ausstehend).length ? { ausstehend } : {}), ...(abgleich ? { letzterAbgleich: abgleich } : {}) };
}

// ── Die Regel ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export type Ausschluss = 'einwilligung' | 'sperre' | 'sperrliste' | 'sammeladresse' | 'adresse' | 'ruecklaeufer' | 'doppelt';
export interface Empfaenger { kontaktId: string; email: string }

/**
 * Wer gehört auf die Newsletter-Liste? EINE Regel (rein). `kontakte` kommen aus `kontakteFuerVerarbeitung()` (eingeschränkte fehlen schon);
 * `gesperrt` = Treffer auf der Sperrliste (Fingerabdrücke, lib/crm/sperrliste.ts). Dieselbe Adresse zweimal → nur die erste Akte.
 */
export function newsletterEmpfaenger(kontakte: readonly Kontakt[], o: { gesperrt?: (k: Kontakt) => boolean } = {}): { empfaenger: Empfaenger[]; ohne: Record<Ausschluss, number> } {
  const ohne: Record<Ausschluss, number> = { einwilligung: 0, sperre: 0, sperrliste: 0, sammeladresse: 0, adresse: 0, ruecklaeufer: 0, doppelt: 0 };
  const empfaenger: Empfaenger[] = [];
  const gesehen = new Set<string>();
  for (const k of kontakte) {
    if (!k || !KENNUNG.test(k.id)) continue;
    if (!hatVolleNewsletterEinwilligung(k.einwilligungen, nachweisLuecken)) { ohne.einwilligung++; continue; }
    if (ausgenommen(k)) { ohne.sperre++; continue; }
    const email = adresseVon(k);
    if (!MAIL.test(email)) { ohne.adresse++; continue; }
    if (istSammelAdresse(email)) { ohne.sammeladresse++; continue; }
    if (hauptUnzustellbar(k)) { ohne.ruecklaeufer++; continue; }
    if (o.gesperrt?.(k)) { ohne.sperrliste++; continue; }
    if (gesehen.has(email)) { ohne.doppelt++; continue; }
    gesehen.add(email);
    empfaenger.push({ kontaktId: k.id, email });
  }
  return { empfaenger, ohne };
}

// ── Plan des Abgleichs ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface AbgleichPlan {
  liste: number;
  /** Wer nach dem Abgleich auf der Liste steht (von MAKE OS gesetzt). */
  empfaenger: number;
  schonDrauf: number;
  hinzu: string[];
  /** Kontakt-Kennungen bzw. `g-…` (ausstehend), die herunter müssen. */
  runter: string[];
  ohne: Record<Ausschluss, number>;
}

/**
 * Was ein Abgleich tun würde (rein). Herunter nur, wen MAKE OS selbst auf eine Liste gesetzt hat: Einträge, die nicht mehr passen, deren Adresse
 * sich geändert hat oder die auf einer ANDEREN Liste stehen (Liste in den Einstellungen gewechselt), und alles Ausstehende (Art. 17).
 */
export function abgleichPlanen(b: ListenBestand, e: { empfaenger: Empfaenger[]; ohne: Record<Ausschluss, number> }, liste: number): AbgleichPlan {
  const soll = new Map(e.empfaenger.map(x => [x.kontaktId, x.email]));
  const hinzu: string[] = [], runter: string[] = [];
  let schonDrauf = 0;
  for (const [id, x] of Object.entries(b.eintraege)) {
    const s = soll.get(id);
    if (s && s === x.email && x.liste === liste) { schonDrauf++; continue; }
    runter.push(id);
  }
  for (const { kontaktId, email } of e.empfaenger) {
    const x = b.eintraege[kontaktId];
    if (!x || x.email !== email || x.liste !== liste) hinzu.push(kontaktId);
  }
  runter.push(...Object.keys(b.ausstehend ?? {}));
  return { liste, empfaenger: e.empfaenger.length, schonDrauf, hinzu, runter, ohne: e.ohne };
}

/** Die Vorschau für die Oberfläche — nur Zahlen, nie Adressen oder Kennungen. */
export function planZahlen(p: AbgleichPlan): { liste: number; empfaenger: number; schonDrauf: number; hinzu: number; runter: number; ohne: Record<Ausschluss, number> } {
  return { liste: p.liste, empfaenger: p.empfaenger, schonDrauf: p.schonDrauf, hinzu: p.hinzu.length, runter: p.runter.length, ohne: { ...p.ohne } };
}

/** Takt: wer herunter muss (nur Herunternehmen, nie Hinzufügen). `passt` = Kontakt-Kennung → aktuelle Adresse der Empfänger. */
export function runterImTakt(b: ListenBestand, passt: ReadonlyMap<string, string>, liste: number | undefined): string[] {
  const r: string[] = [];
  for (const [id, x] of Object.entries(b.eintraege)) if (passt.get(id) !== x.email || (liste !== undefined && x.liste !== liste)) r.push(id);
  r.push(...Object.keys(b.ausstehend ?? {}));
  return r;
}

/** Die Adresse eines Herunter-Auftrags (aus dem Bestand — die Akte kann schon geändert oder gelöscht sein). */
export const eintragFuer = (b: ListenBestand, kennung: string): ListenEintrag | undefined => b.eintraege[kennung] ?? b.ausstehend?.[kennung];

/** Nach einem gelungenen Senden (rein): hinzu → Eintrag, runter → weg. */
export function listeNachSenden(b: ListenBestand, erledigt: { hinzu: { kontaktId: string; email: string; liste: number }[]; runter: string[] }, jetzt: string): ListenBestand {
  if (!erledigt.hinzu.length && !erledigt.runter.length) return b;
  const eintraege = { ...b.eintraege };
  const ausstehend = { ...(b.ausstehend ?? {}) };
  for (const k of erledigt.runter) { delete eintraege[k]; delete ausstehend[k]; }
  for (const x of erledigt.hinzu) eintraege[x.kontaktId] = { email: x.email, liste: x.liste, seit: eintraege[x.kontaktId]?.email === x.email && eintraege[x.kontaktId]?.liste === x.liste ? eintraege[x.kontaktId].seit : jetzt };
  const { ausstehend: _a, ...rest } = b;
  return { ...rest, eintraege, ...(Object.keys(ausstehend).length ? { ausstehend } : {}) };
}

/** Art. 17 (rein): der Eintrag der Person wandert nach `ausstehend` (nur Adresse, ohne Kennung) — der Takt nimmt sie in Brevo herunter (Art. 17/19). */
export function listeOhnePerson(b: ListenBestand, p: { id: string; emails: readonly string[] }): { bestand: ListenBestand; n: number } {
  const eintraege = { ...b.eintraege };
  const ausstehend = { ...(b.ausstehend ?? {}) };
  let n = 0;
  for (const [id, x] of Object.entries(b.eintraege)) {
    if (id !== p.id && !p.emails.includes(x.email)) continue;
    delete eintraege[id];
    ausstehend[ausstehendKennung(x.email)] = x;
    n++;
  }
  return n ? { bestand: { ...b, eintraege, ausstehend }, n } : { bestand: b, n: 0 };
}

/** Ist der letzte Abgleich frisch genug zum Versenden? */
export function abgleichFrisch(b: ListenBestand, liste: number, jetztMs: number): boolean {
  const a = b.letzterAbgleich;
  return !!a && a.liste === liste && jetztMs - Date.parse(a.am) <= ABGLEICH_GILT_MS;
}

// ── Aufträge im Ausgang ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export type ListeAktion = 'hinzu' | 'runter';

/** Offene Listen-Aufträge (für „erst abgleichen“ und die Anzeige). */
export const listeOffen = (a: AusgangBestand): number => Object.values(a.auftraege).filter(x => x.art === 'liste' && x.status === 'offen').length;

/**
 * Listen-Aufträge ablegen (rein): je Kennung höchstens EIN offener je Aktion; ein neuer Auftrag der Gegenrichtung macht den offenen hinfällig
 * („überholt“). Kennung mit Zeitpunkt — ein späterer Abgleich darf dieselbe Person erneut setzen.
 */
export function listeAuftraege(b: AusgangBestand, plan: { liste: number; hinzu: readonly string[]; runter: readonly string[] }, jetzt: string, max: number): { bestand: AusgangBestand; neu: number; voll: boolean } {
  const auftraege: Record<string, Auftrag> = { ...b.auftraege };
  const offen = new Map<string, Auftrag>();
  for (const a of Object.values(auftraege)) if (a.art === 'liste' && a.status === 'offen' && a.kontaktId) offen.set(`${a.kontaktId}|${a.listeAktion}`, a);
  let neu = 0, voll = false;
  const ablegen = (kennung: string, aktion: ListeAktion) => {
    const gleich = offen.get(`${kennung}|${aktion}`);
    if (gleich && gleich.liste === plan.liste) return;
    const gegen = offen.get(`${kennung}|${aktion === 'hinzu' ? 'runter' : 'hinzu'}`);
    if (gegen) auftraege[gegen.id] = { id: gegen.id, art: 'liste', status: 'entfallen', angelegt: gegen.angelegt, versuche: gegen.versuche, erledigtAm: jetzt, kontaktId: gegen.kontaktId, grund: 'überholt' };
    if (Object.keys(auftraege).length >= max) { voll = true; return; }
    const id = `ba-${fnv16(`liste|${plan.liste}|${kennung}|${aktion}|${jetzt}`)}`;
    if (auftraege[id]) return;
    auftraege[id] = { id, art: 'liste', status: 'offen', angelegt: jetzt, versuche: 0, kontaktId: kennung, liste: plan.liste, listeAktion: aktion };
    neu++;
  };
  // Herunter zuerst: bei geänderter Adresse geht die alte vom Platz, bevor die neue dazukommt.
  for (const k of plan.runter) ablegen(k, 'runter');
  for (const k of plan.hinzu) ablegen(k, 'hinzu');
  return { bestand: neu || voll ? { ...b, auftraege } : b, neu, voll };
}

/** Fällige Listen-Aufträge in Bündel je (Liste, Aktion), höchstens `LISTE_JE_ANFRAGE` je Bündel (rein). */
export function listeBuendel(l: readonly Auftrag[]): { liste: number; aktion: ListeAktion; auftraege: Auftrag[] }[] {
  const g = new Map<string, { liste: number; aktion: ListeAktion; auftraege: Auftrag[] }>();
  const r: { liste: number; aktion: ListeAktion; auftraege: Auftrag[] }[] = [];
  for (const a of l) {
    if (a.art !== 'liste' || !a.liste || !a.listeAktion) continue;
    const key = `${a.liste}|${a.listeAktion}`;
    let x = g.get(key);
    if (!x || x.auftraege.length >= LISTE_JE_ANFRAGE) { x = { liste: a.liste, aktion: a.listeAktion, auftraege: [] }; g.set(key, x); r.push(x); }
    x.auftraege.push(a);
  }
  // Herunter vor Hinzu (Adresswechsel, Listenwechsel).
  return r.sort((x, y) => (x.aktion === y.aktion ? 0 : x.aktion === 'runter' ? -1 : 1));
}
