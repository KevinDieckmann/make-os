// ─── Brevo — Anfragen an die API v3 (Server, 13.11.2026, Paket A) ───────────────────────────────────────────────────────
// EINE Stelle für jeden Aufruf von api.brevo.com. Lesende GET-Anfragen (Paket C: dazu EIN schreibender Weg `brevoSchreiben`, nur mit
// `BREVO_SCHREIBEN=1`); der Schlüssel geht nur im Kopf `api-key` mit, nie in
// die Adresse, nie ins Log, nie in einen Fehlertext. Keine Umleitungen (`redirect: 'error'`), nur Host api.brevo.com.
//
// Belegt (abgerufen 13.11.2026):
//   · Rate-Limit-Köpfe `x-sib-ratelimit-limit`, `x-sib-ratelimit-remaining`, `x-sib-ratelimit-reset` (Sekunden bis zum Zurücksetzen)
//     und 429 bei Überschreitung — https://developers.brevo.com/docs/limit-headers
//   · Grenzen: „alle übrigen Endpunkte“ (CRM, Kampagnen) 100 Anfragen je Stunde (General) bzw. 200 (Professional); `/v3/contacts/*`
//     deutlich mehr — https://developers.brevo.com/docs/api-limits  → deshalb ein Anfrage-Budget je Lauf (`BUDGET_JE_LAUF`).
//   · Seiten über `offset` + `limit` (Vorgabe 50) — https://developers.brevo.com/reference/get-all-deals,
//     https://developers.brevo.com/reference/get-all-tasks
// Paket E (13.11., Ausgang lib/brevo/ausgang-server.ts) — schreibende Wege, belegt am 13.11.2026:
//   · POST /v3/contacts (Kontakt anlegen; `updateEnabled: true` aktualisiert einen vorhandenen) — 201 bzw. 204 —
//     https://developers.brevo.com/reference/createcontact
//   · POST /v3/events (`event_name`, `identifiers`, `event_date`, `event_properties`) — 204 — https://developers.brevo.com/reference/createevent
//   · PATCH /v3/crm/deals/{id} (`attributes.pipeline` + `attributes.deal_stage` zum Verschieben) — 204 —
//     https://developers.brevo.com/reference/patch_crm-deals-id
// Mail-Vorlagen (13.11. spät, lib/brevo/vorlagen-server.ts, senden-server.ts):
//   · GET /v3/smtp/templates (`templateStatus`, `limit` bis 1000, `offset`) → `{ count, templates[] }` mit `id`, `name`, `subject`, `isActive`,
//     `htmlContent`, `modifiedAt` — https://developers.brevo.com/reference/getsmtptemplates
//   · POST /v3/smtp/template/preview (`templateId`, `params` bzw. `email`) → gerendertes `html` + `subject` — LIEST nur (kein Versand) —
//     https://developers.brevo.com/reference/post_smtp-template-preview  (Annahme: Antwortfelder `html`/`subject` wie in der Referenz-Vorschau;
//     fehlen sie, zeigt MAKE OS „keine Vorschau“).
//   · POST /v3/smtp/email (`templateId`, `to[]` { email, name }, `params`) → 201 `{ messageId }` — https://developers.brevo.com/reference/sendtransacemail
// Annahme: Fehlt der Reset-Kopf bei 429, warten wir 60 s (die Doku nennt keinen Rückfall).
// Fehler:
//   BrevoUeberlastet   429 — Pause nach `x-sib-ratelimit-reset` bzw. `retry-after`
//   BrevoApiFehler     401 (`abgelehnt`), 5xx/Netz (`vorlaeufig`), sonst endgültig
// Tests ersetzen `fetch` über `_fetchSetzen` (nie Netz zu Brevo in Tests).

import { BREVO_API, brevoHost, brevoKonfig, type Umgebung } from './konfig';
import { schreibPlatzNehmen } from './schreibbudget';

export class BrevoApiFehler extends Error {
  constructor(message: string, public status: number, public vorlaeufig = false, public abgelehnt = false) { super(message); }
}
export class BrevoUeberlastet extends BrevoApiFehler {
  constructor(message: string, public sekunden: number) { super(message, 429, true); }
}
/** Das gemeinsame Stundenbudget aller schreibenden Aufrufe ist voll (Prüfung 13.11., B5, lib/brevo/schreibbudget.ts) — nichts gesendet. */
export class BrevoSchreibGrenze extends BrevoUeberlastet {
  constructor(sekunden: number) { super(`Schreib-Budget für Brevo dieser Stunde aufgebraucht — nichts gesendet, neuer Versuch in ${Math.ceil(sekunden / 60)} min.`, sekunden); }
}
/** Das Anfrage-Budget des Laufs ist aufgebraucht — die Zahlen dieses Laufs wären unvollständig. */
export class BrevoBudgetErschoepft extends BrevoApiFehler {
  constructor() { super('Zu viele Seiten für einen Lauf — Abgleich unvollständig, neuer Versuch später.', 429, true); }
}

type FetchFn = (url: string, init: RequestInit) => Promise<Response>;
let fetchFn: FetchFn = (url, init) => fetch(url, init);
/** Nur für Tests: einen Fake für `fetch` setzen (null = zurück zum echten). */
export const _fetchSetzen = (f: FetchFn | null): void => { fetchFn = f ?? ((url, init) => fetch(url, init)); };

/** Höchstens so viele Anfragen je Lauf — klar unter 100 je Stunde (General-Tarif, siehe Kopf). */
export const BUDGET_JE_LAUF = 60;
/** Seitengröße (Vorgabe der Doku; ein Maximum nennt sie für Deals/Tasks nicht — deshalb nicht größer). */
export const SEITE = 50;
/** Höchstens so viele Seiten je Sammlung (1.000 Einträge). */
export const SEITEN_MAX = 20;

/** Pause nach 429 in Sekunden: Reset-Kopf (belegt), sonst Retry-After, sonst 60 s (Annahme) — gedeckelt auf eine Stunde. */
export function pauseSekunden(kopf: Headers): number {
  for (const n of ['x-sib-ratelimit-reset', 'retry-after']) {
    const v = Number((kopf.get(n) ?? '').trim());
    if (Number.isFinite(v) && v > 0) return Math.min(3600, Math.ceil(v));
  }
  return 60;
}

/** Ein Lauf zählt seine Anfragen hier mit (Budget). */
export interface Zaehler { anfragen: number; budget: number }
export const neuerZaehler = (budget = BUDGET_JE_LAUF): Zaehler => ({ anfragen: 0, budget });

export type Abfrage = Record<string, string | number | boolean | undefined>;

/** Erlaubte Pfade: Buchstaben, Ziffern, `_`, `-`, `/` (Brevo-Kennungen in Pfaden sind Hex bzw. Zahlen — Paket C liest einzelne Deals/Firmen/Kontakte). */
const PFAD = /^\/[A-Za-z0-9_/-]{1,120}$/;

/** Eine GET-Anfrage an Brevo. Wirft `BrevoApiFehler`. 404 kommt als `{ status: 404 }` zurück (z. B. Liste gelöscht). */
export async function brevoAnfrage<T = unknown>(pfad: string, query: Abfrage = {}, o: { zaehler?: Zaehler; env?: Umgebung } = {}): Promise<{ status: number; json: T }> {
  const k = brevoKonfig(o.env);
  if (!k) throw new BrevoApiFehler('Brevo ist nicht eingerichtet.', 503);
  if (!PFAD.test(pfad)) throw new BrevoApiFehler('Ungültiger Pfad.', 400);
  const u = new URL(`${BREVO_API}${pfad}`);
  for (const [a, b] of Object.entries(query)) if (b !== undefined) u.searchParams.set(a, String(b));
  if (!brevoHost(u.toString())) throw new BrevoApiFehler('Unerwartete Adresse — Abbruch.', 502);
  if (o.zaehler) { if (o.zaehler.anfragen >= o.zaehler.budget) throw new BrevoBudgetErschoepft(); o.zaehler.anfragen++; }
  let r: Response;
  try {
    r = await fetchFn(u.toString(), { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(25_000), headers: { 'api-key': k.apiKey, Accept: 'application/json' } });
  } catch (e) {
    const name = (e as { name?: string } | null)?.name;
    throw new BrevoApiFehler(name === 'TimeoutError' || name === 'AbortError' ? 'Brevo antwortet nicht (Zeitüberschreitung).' : 'Brevo ist gerade nicht erreichbar.', 504, true);
  }
  if (r.status === 429) throw new BrevoUeberlastet('Brevo bittet um Pause (429) — neuer Versuch später.', pauseSekunden(r.headers));
  if (r.status === 401) throw new BrevoApiFehler('Brevo lehnt den API-Schlüssel ab (401).', 401, false, true);
  if (r.status >= 500) throw new BrevoApiFehler(`Brevo meldet einen Fehler (${r.status}).`, r.status, true);
  if (r.status === 404) return { status: 404, json: null as T };
  if (!r.ok) throw new BrevoApiFehler(`Brevo lehnt die Anfrage ab (${r.status}).`, r.status);
  let json: unknown = null;
  if (r.status !== 204) { try { json = await r.json(); } catch { json = null; } }
  return { status: r.status, json: json as T };
}

/** POST-Wege, die bei Brevo NUR lesen (kein Versand, nichts geändert) — nur diese gehen über `brevoLesenPost`. */
const LESE_POSTS: ReadonlySet<string> = new Set(['/smtp/template/preview']);

/**
 * Eine LESENDE POST-Anfrage (Vorschau einer Vorlage). Gleiche Regeln wie `brevoAnfrage` (Host, Schlüssel nur im Kopf, keine Umleitungen,
 * Fehlerklassen), kein `BREVO_SCHREIBEN`, kein Schreib-Budget — dafür nur die Pfade in `LESE_POSTS`.
 */
export async function brevoLesenPost<T = unknown>(pfad: string, koerper: Record<string, unknown>, o: { zaehler?: Zaehler; env?: Umgebung } = {}): Promise<{ status: number; json: T }> {
  const k = brevoKonfig(o.env);
  if (!k) throw new BrevoApiFehler('Brevo ist nicht eingerichtet.', 503);
  if (!LESE_POSTS.has(pfad)) throw new BrevoApiFehler('Ungültiger Pfad.', 400);
  const u = `${BREVO_API}${pfad}`;
  if (!brevoHost(u)) throw new BrevoApiFehler('Unerwartete Adresse — Abbruch.', 502);
  if (o.zaehler) { if (o.zaehler.anfragen >= o.zaehler.budget) throw new BrevoBudgetErschoepft(); o.zaehler.anfragen++; }
  let r: Response;
  try {
    r = await fetchFn(u, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000), headers: { 'api-key': k.apiKey, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(koerper) });
  } catch {
    throw new BrevoApiFehler('Brevo ist gerade nicht erreichbar.', 504, true);
  }
  if (r.status === 429) throw new BrevoUeberlastet('Brevo bittet um Pause (429) — neuer Versuch später.', pauseSekunden(r.headers));
  if (r.status === 401) throw new BrevoApiFehler('Brevo lehnt den API-Schlüssel ab (401).', 401, false, true);
  if (r.status >= 500) throw new BrevoApiFehler(`Brevo meldet einen Fehler (${r.status}).`, r.status, true);
  if (r.status === 404) return { status: 404, json: null as T };
  if (!r.ok) throw new BrevoApiFehler(`Brevo lehnt die Anfrage ab (${r.status}).`, r.status);
  let json: unknown = null;
  try { json = await r.json(); } catch { json = null; }
  return { status: r.status, json: json as T };
}

/** Schreiben nach Brevo ist nur mit `BREVO_SCHREIBEN=1` an (Paket C: die Notiz „Projekt in MAKE OS gestartet“) — Vorgabe aus. */
export const brevoSchreibenAn = (env: Umgebung = process.env): boolean => env.BREVO_SCHREIBEN === '1';

/**
 * EINE schreibende Anfrage (POST, Paket E auch PATCH, Newsletter-Entwurf auch PUT) an Brevo — nur, wenn `BREVO_SCHREIBEN=1` (sonst `null`, nichts gesendet). Dieselben Regeln wie
 * `brevoAnfrage` (nur api.brevo.com, keine Umleitungen, Schlüssel nur im Kopf, Fehler ohne Schlüssel). Was im Körper stehen darf, entscheidet der
 * Aufrufer (Paket C: Notiz ohne Personendaten; Paket E: nur der Ausgang, lib/brevo/ausgang-server.ts).
 */
export async function brevoSchreiben<T = unknown>(pfad: string, koerper: Record<string, unknown>, o: { zaehler?: Zaehler; env?: Umgebung; methode?: 'POST' | 'PATCH' | 'PUT' } = {}): Promise<{ status: number; json: T } | null> {
  if (!brevoSchreibenAn(o.env)) return null;
  const k = brevoKonfig(o.env);
  if (!k) throw new BrevoApiFehler('Brevo ist nicht eingerichtet.', 503);
  if (!PFAD.test(pfad)) throw new BrevoApiFehler('Ungültiger Pfad.', 400);
  const u = `${BREVO_API}${pfad}`;
  if (!brevoHost(u)) throw new BrevoApiFehler('Unerwartete Adresse — Abbruch.', 502);
  if (o.zaehler && o.zaehler.anfragen >= o.zaehler.budget) throw new BrevoBudgetErschoepft();
  // EIN Stundenfenster für alle Schreiber (Ausgang, Notiz, Newsletter-Entwurf) — voll → nichts senden, Pause bis zum Fensterende.
  const platz = await schreibPlatzNehmen();
  if (!platz.ok) throw new BrevoSchreibGrenze(platz.pauseSek);
  if (o.zaehler) o.zaehler.anfragen++;
  let r: Response;
  try {
    r = await fetchFn(u, { method: o.methode ?? 'POST', redirect: 'error', signal: AbortSignal.timeout(25_000), headers: { 'api-key': k.apiKey, Accept: 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(koerper) });
  } catch {
    throw new BrevoApiFehler('Brevo ist gerade nicht erreichbar.', 504, true);
  }
  if (r.status === 429) throw new BrevoUeberlastet('Brevo bittet um Pause (429) — neuer Versuch später.', pauseSekunden(r.headers));
  if (r.status === 401) throw new BrevoApiFehler('Brevo lehnt den API-Schlüssel ab (401).', 401, false, true);
  if (r.status >= 500) throw new BrevoApiFehler(`Brevo meldet einen Fehler (${r.status}).`, r.status, true);
  if (!r.ok) throw new BrevoApiFehler(`Brevo lehnt die Anfrage ab (${r.status}).`, r.status);
  let json: unknown = null;
  if (r.status !== 204) { try { json = await r.json(); } catch { json = null; } }
  return { status: r.status, json: json as T };
}

/**
 * Einen Kontakt in Brevo LÖSCHEN (Art. 17, 14.11.2026, Sackgasse H2) — nur über den Ausgang (`loeschen`), nur mit `BREVO_SCHREIBEN=1` (sonst
 * `null`, nichts gesendet). Bezeichner ist die Adresse: `DELETE /v3/contacts/{identifier}` ist belegt
 * (https://developers.brevo.com/reference/deletecontact); dass die Adresse URL-kodiert mit `identifierType=email_id` gilt, ist eine ANNAHME
 * nach der Doku des Kontakt-Endpunkts (Bezeichner „email_id | phone_id | contact_id | ext_id“) — ohne den Parameter nimmt Brevo eine Adresse
 * ebenfalls als E-Mail. 404 (kennt Brevo nicht) = erledigt (`{ status: 404 }`). Dieselben Regeln wie `brevoSchreiben` (Host, Budget, Fehler).
 */
export async function brevoKontaktLoeschen(email: string, o: { zaehler?: Zaehler; env?: Umgebung } = {}): Promise<{ status: number } | null> {
  return kontaktAnfrage('DELETE', email, undefined, o);
}

/**
 * Einen Kontakt in Brevo ändern (P5, 14.11.): `PUT /v3/contacts/{identifier}?identifierType=email_id` mit `attributes` und/oder
 * `emailBlacklisted` (belegt: https://developers.brevo.com/reference/update-contact — Antwort 204, unbekannter Kontakt 404). Legt NIE einen
 * Kontakt an (dafür gäbe es `POST /contacts`). Die Adresse steht nur kodiert in der URL; ohne Schreib-Schalter → null.
 */
export async function brevoKontaktAendern(email: string, koerper: { attributes?: Record<string, string | number | boolean | string[]>; emailBlacklisted?: boolean }, o: { zaehler?: Zaehler; env?: Umgebung } = {}): Promise<{ status: number } | null> {
  return kontaktAnfrage('PUT', email, koerper, o);
}

/**
 * Einen Kontakt in Brevo LESEN (Homepage-Leads, 15.11.): `GET /v3/contacts/{identifier}` — belegt
 * (https://developers.brevo.com/reference/getcontactinfo-1: Antwort mit `email`, `attributes`, `listIds`, `emailBlacklisted`); dass die Adresse
 * URL-kodiert mit `identifierType=email_id` gilt, ist dieselbe ANNAHME wie beim Ändern und Löschen. Ändert nichts (kein Schreib-Schalter, kein
 * Schreib-Budget). 404 = Brevo kennt die Adresse nicht → `null`. Nur für den EINEN Zweck: Felder mit Regel „nur wenn leer / nur aufwärts“ nicht
 * zu überschreiben — die Antwort wird nie gespeichert.
 */
export async function brevoKontaktLesen(email: string, o: { zaehler?: Zaehler; env?: Umgebung } = {}): Promise<{ attributes: Record<string, unknown>; listIds: number[]; emailBlacklisted: boolean } | null> {
  const k = brevoKonfig(o.env);
  if (!k) throw new BrevoApiFehler('Brevo ist nicht eingerichtet.', 503);
  const adresse = email.trim().toLowerCase();
  if (!/^[^\s@/?#]{1,120}@[^\s@/?#]{1,120}$/.test(adresse)) throw new BrevoApiFehler('Ungültige Adresse.', 400);
  const u = `${BREVO_API}/contacts/${encodeURIComponent(adresse)}?identifierType=email_id`;
  if (!brevoHost(u)) throw new BrevoApiFehler('Unerwartete Adresse — Abbruch.', 502);
  if (o.zaehler) { if (o.zaehler.anfragen >= o.zaehler.budget) throw new BrevoBudgetErschoepft(); o.zaehler.anfragen++; }
  let r: Response;
  try {
    r = await fetchFn(u, { method: 'GET', redirect: 'error', signal: AbortSignal.timeout(25_000), headers: { 'api-key': k.apiKey, Accept: 'application/json' } });
  } catch {
    throw new BrevoApiFehler('Brevo ist gerade nicht erreichbar.', 504, true);
  }
  if (r.status === 404) return null;
  if (r.status === 429) throw new BrevoUeberlastet('Brevo bittet um Pause (429) — neuer Versuch später.', pauseSekunden(r.headers));
  if (r.status === 401) throw new BrevoApiFehler('Brevo lehnt den API-Schlüssel ab (401).', 401, false, true);
  if (r.status >= 500) throw new BrevoApiFehler(`Brevo meldet einen Fehler (${r.status}).`, r.status, true);
  if (!r.ok) throw new BrevoApiFehler(`Brevo lehnt die Anfrage ab (${r.status}).`, r.status);
  const j = (await r.json().catch(() => null)) as { attributes?: unknown; listIds?: unknown; emailBlacklisted?: unknown } | null;
  return {
    attributes: j?.attributes && typeof j.attributes === 'object' && !Array.isArray(j.attributes) ? (j.attributes as Record<string, unknown>) : {},
    listIds: Array.isArray(j?.listIds) ? j.listIds.filter((x): x is number => typeof x === 'number') : [],
    emailBlacklisted: j?.emailBlacklisted === true,
  };
}

async function kontaktAnfrage(methode: 'DELETE' | 'PUT', email: string, koerper: unknown, o: { zaehler?: Zaehler; env?: Umgebung }): Promise<{ status: number } | null> {
  if (!brevoSchreibenAn(o.env)) return null;
  const k = brevoKonfig(o.env);
  if (!k) throw new BrevoApiFehler('Brevo ist nicht eingerichtet.', 503);
  const adresse = email.trim().toLowerCase();
  if (!/^[^\s@/?#]{1,120}@[^\s@/?#]{1,120}$/.test(adresse)) throw new BrevoApiFehler('Ungültige Adresse.', 400);
  const u = `${BREVO_API}/contacts/${encodeURIComponent(adresse)}?identifierType=email_id`;
  if (!brevoHost(u)) throw new BrevoApiFehler('Unerwartete Adresse — Abbruch.', 502);
  if (o.zaehler && o.zaehler.anfragen >= o.zaehler.budget) throw new BrevoBudgetErschoepft();
  const platz = await schreibPlatzNehmen();
  if (!platz.ok) throw new BrevoSchreibGrenze(platz.pauseSek);
  if (o.zaehler) o.zaehler.anfragen++;
  let r: Response;
  try {
    const headers: Record<string, string> = { 'api-key': k.apiKey, Accept: 'application/json' };
    if (koerper !== undefined) headers['Content-Type'] = 'application/json';
    r = await fetchFn(u, { method: methode, redirect: 'error', signal: AbortSignal.timeout(25_000), headers, ...(koerper !== undefined ? { body: JSON.stringify(koerper) } : {}) });
  } catch {
    throw new BrevoApiFehler('Brevo ist gerade nicht erreichbar.', 504, true);
  }
  if (r.status === 404) return { status: 404 };
  if (r.status === 429) throw new BrevoUeberlastet('Brevo bittet um Pause (429) — neuer Versuch später.', pauseSekunden(r.headers));
  if (r.status === 401) throw new BrevoApiFehler('Brevo lehnt den API-Schlüssel ab (401).', 401, false, true);
  if (r.status >= 500) throw new BrevoApiFehler(`Brevo meldet einen Fehler (${r.status}).`, r.status, true);
  if (!r.ok) throw new BrevoApiFehler(`Brevo lehnt die Anfrage ab (${r.status}).`, r.status);
  return { status: r.status };
}

/**
 * Eine Sammlung seitenweise lesen (`offset` + `limit`, belegt). `liste` holt die Einträge aus der Antwort (Deals/Tasks: `items`,
 * Kampagnen: `campaigns`). Eine Seite mit weniger als `limit` Einträgen ist die letzte. Mehr als `SEITEN_MAX` Seiten oder Budget aufgebraucht → `vollstaendig: false`.
 */
export async function brevoSeiten<E>(pfad: string, query: Abfrage, liste: (json: unknown) => E[], o: { zaehler?: Zaehler; env?: Umgebung; limit?: number } = {}): Promise<{ eintraege: E[]; vollstaendig: boolean }> {
  const limit = o.limit ?? SEITE;
  const eintraege: E[] = [];
  for (let seite = 0; seite < SEITEN_MAX; seite++) {
    // Budget des Laufs aufgebraucht → was da ist, als unvollständig zurück (die Kennzahlen sagen es dazu).
    if (o.zaehler && o.zaehler.anfragen >= o.zaehler.budget) return { eintraege, vollstaendig: false };
    const r = await brevoAnfrage(pfad, { ...query, limit, offset: seite * limit }, o);
    if (r.status === 404) return { eintraege, vollstaendig: true };
    const teil = liste(r.json);
    eintraege.push(...teil);
    if (teil.length < limit) return { eintraege, vollstaendig: true };
  }
  return { eintraege, vollstaendig: false };
}

/** Kurzer Fehlertext ohne Schlüssel (für Zustand und Log). */
export function kurzerFehler(e: unknown): string {
  if (e instanceof BrevoApiFehler) return e.message;
  return 'Abgleich mit Brevo gescheitert.';
}
