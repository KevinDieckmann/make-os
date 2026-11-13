// ─── Brevo — Abgleich der Kennzahlen (Server, 13.11.2026, Paket A) ───────────────────────────────────────────────────────
// Holt je Lauf die Rohdaten aus Brevo, rechnet sie SOFORT in Summen (kennzahlen.ts) und legt nur die Summen je Tag ab — Bestand
// `brevo-kennzahlen` (je Instanz). Keine Personen, keine Namen, keine Deal-Namen: die Antworten werden auf schlanke Formen abgebildet und
// danach verworfen. Bewusst NICHT in RAUSCHEN (lib/store/memo.ts): der Traktions-Index liest den Bestand ab Paket B.
//
// Löschfrist: Tage älter als 400 fallen beim nächsten Lauf heraus — so lange wie der Verlauf der Indizes (lib/kennzahlen/speicher.ts,
// 400 Tage); länger braucht kein Vergleich (Jahr + Puffer). Es sind ohnehin nur Summen ohne Personenbezug.
//
// Regeln: ein Lauf zur Zeit (Map `laufend`), idempotent (ein Lauf am selben Tag überschreibt den Tag). Fehler:
//   401 → Zustand „abgelehnt“, EINE Glocke an die Inhaber (Art `verbindung`), keine weiteren Läufe im Takt, bis sich der Schlüssel ändert
//   429 → Pause nach Kopf (api.ts) · 5xx/Netz → Backoff 5 · 3^(n−1) min, höchstens 3 h
// Nie ein Schlüssel oder Wert ins Log oder in den Zustand.

import { createHash } from 'node:crypto';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { brevoAnfrage, brevoSeiten, BrevoApiFehler, BrevoUeberlastet, kurzerFehler, neuerZaehler, type Zaehler } from './api';
import { brevoKonfig } from './konfig';
import { ladeBrevoEinstellungen } from './einstellungen-server';
import type { BrevoEinstellungen } from './einstellungen';
import { brevoKennzahlen, type BrevoRoh, type BrevoWerte, type DealKurz, type KampagneKurz, type TaskKurz } from './kennzahlen';

export const BREVO_KENNZAHLEN_BESTAND = 'brevo-kennzahlen';
export const TAGE_BEHALTEN = 400;
/** Takt: höchstens einmal je Stunde (mit etwas Spiel für den Minutentakt). */
export const ABSTAND_MS = 55 * 60_000;
const BACKOFF_MAX = 3 * 60 * 60_000;

export interface BrevoTag extends BrevoWerte { am: string }
export type BrevoZustand = 'nie' | 'ok' | 'fehler' | 'abgelehnt' | 'pause';
/** Aufbau in Brevo (nur Kennungen und Bezeichnungen der Pipelines/Stufen/Task-Typen — keine Personen), für die Zuordnung. */
export interface BrevoAufbau {
  pipelines: { id: string; name: string; stufen: { id: string; name: string }[] }[]; taskTypen: { id: string; titel: string }[];
  /** Paket B (13.11.): Kennungen der Brevo-Nutzer, die Deals der Pipeline betreuen (`deal_owner`) — nur Kennungen, nie Namen/Adressen,
   *  für die Zuordnung Brevo-Nutzer → Konto in der Brevo-Karte. Höchstens `BESITZER_MAX`. Fehlt bei älteren Ständen. */
  besitzer?: string[];
}
export const BESITZER_MAX = 50;

export interface BrevoKennzahlenBestand {
  tage: Record<string, BrevoTag>;
  zustand: BrevoZustand;
  letzterVersuch?: string;
  letzterErfolg?: string;
  fehler?: string;
  fehlversuche: number;
  pauseBis?: number;
  /** Glocke „Schlüssel abgelehnt“ schon gemeldet (bis zum nächsten Erfolg). */
  abgelehntGemeldet?: boolean;
  /** Kurzer Fingerabdruck (8 Zeichen SHA-256) des abgelehnten Schlüssels — ein neuer Schlüssel gibt den Takt wieder frei. */
  abgelehntSchluessel?: string;
  aufbau?: BrevoAufbau;
  /** Anfragen des letzten Laufs (gegen die Grenze von 100 je Stunde). */
  anfragen?: number;
}

export const standLeer = (): BrevoKennzahlenBestand => ({ tage: {}, zustand: 'nie', fehlversuche: 0 });

export async function ladeBrevoStand(): Promise<BrevoKennzahlenBestand> {
  const s = await loadJson<BrevoKennzahlenBestand>(BREVO_KENNZAHLEN_BESTAND);
  return s && typeof s === 'object' && s.tage ? { ...standLeer(), ...s } : standLeer();
}

const abdruck = (k: string) => createHash('sha256').update(k).digest('hex').slice(0, 8);
const tagMinus = (heute: string, n: number) => { const d = new Date(`${heute}T12:00:00Z`); d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };

/** Ist ein Lauf im Takt fällig? Nur konfiguriert, nie in einer Pause, nie bei abgelehntem (unverändertem) Schlüssel, höchstens stündlich. */
export function brevoFaellig(s: BrevoKennzahlenBestand | null, jetzt = Date.now(), env: Readonly<Record<string, string | undefined>> = process.env): boolean {
  const k = brevoKonfig(env);
  if (!k) return false;
  if (!s) return true;
  if (s.pauseBis && s.pauseBis > jetzt) return false;
  if (s.zustand === 'abgelehnt' && s.abgelehntSchluessel === abdruck(k.apiKey)) return false;
  const letzt = s.letzterVersuch ? Date.parse(s.letzterVersuch) : 0;
  return !(letzt && jetzt - letzt < ABSTAND_MS);
}

const laufend = new Map<string, Promise<BrevoLaufErgebnis>>();
export const brevoAbgleichLaeuft = (): boolean => laufend.has('instanz');

export type BrevoLaufErgebnis =
  | { ok: true; tag: string; anfragen: number }
  | { ok: false; grund: 'aus' | 'pause' | 'frisch' | 'abgelehnt' | 'fehler'; fehler?: string; pauseBis?: number };

// ── Abbildung der Brevo-Antworten auf schlanke Formen (alles andere fällt sofort weg) ──
const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' && Number.isFinite(v) ? String(v) : null);
const zahl = (v: unknown): number => { const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN; return Number.isFinite(n) && n > 0 ? n : 0; };
const items = (j: unknown): Record<string, unknown>[] => {
  const l = (j as { items?: unknown } | null)?.items;
  return Array.isArray(l) ? l.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];
};
const ids = (v: unknown): string[] => (Array.isArray(v) ? v.map(text).filter((x): x is string => !!x) : []);

export function dealKurz(x: Record<string, unknown>, e: BrevoEinstellungen): DealKurz | null {
  const id = text(x.id);
  const a = (x.attributes && typeof x.attributes === 'object' ? x.attributes : {}) as Record<string, unknown>;
  const stufe = text(a.deal_stage);
  if (!id || !stufe) return null;
  if (e.pipelineId && text(a.pipeline) && text(a.pipeline) !== e.pipelineId) return null;
  let marketing = false;
  if (e.herkunftFeld && e.marketingWerte.length) {
    const roh = a[e.herkunftFeld];
    const werte = (Array.isArray(roh) ? roh : [roh]).map(text).filter((v): v is string => !!v).map(v => v.normalize('NFC').toLowerCase());
    const mk = new Set(e.marketingWerte.map(v => v.toLowerCase()));
    marketing = werte.some(v => mk.has(v));
  }
  return { id, stufe, betrag: zahl(a.amount), angelegt: text(a.created_at), stufeSeit: text(a.stage_updated_at), letzteAktivitaet: text(a.last_activity_date), marketing };
}

export function taskKurz(x: Record<string, unknown>): TaskKurz | null {
  const id = text(x.id);
  if (!id) return null;
  return { id, typ: text(x.taskTypeId), faellig: text(x.date), erledigt: x.done === true, geaendert: text(x.updatedAt), deals: ids(x.dealsIds) };
}

export function kampagneKurz(x: Record<string, unknown>): KampagneKurz {
  const g = ((x.statistics as { globalStats?: unknown } | undefined)?.globalStats ?? {}) as Record<string, unknown>;
  return { gesendetAm: text(x.sentDate), gesendet: zahl(g.sent), abmeldungen: zahl(g.unsubscriptions) };
}

/** Rohdaten holen (mit Anfrage-Budget). Reihenfolge: Einzelabfragen zuerst, dann die Sammlungen. */
async function rohHolen(e: BrevoEinstellungen, heute: string, jetzt: number, vorher: BrevoKennzahlenBestand, z: Zaehler): Promise<{ roh: BrevoRoh; aufbau: BrevoAufbau }> {
  // Aufbau (https://developers.brevo.com/reference/get-all-pipelines, …/get-all-task-types)
  const pl = await brevoAnfrage<unknown>('/crm/pipeline/details/all', {}, { zaehler: z });
  const pipelines = (Array.isArray(pl.json) ? pl.json : []).filter((p): p is Record<string, unknown> => !!p && typeof p === 'object').map(p => ({
    id: text(p.pipeline) ?? '', name: text(p.pipeline_name) ?? '',
    stufen: (Array.isArray(p.stages) ? p.stages : []).filter((s): s is Record<string, unknown> => !!s && typeof s === 'object').map(s => ({ id: text(s.id) ?? '', name: text(s.name) ?? '' })).filter(s => s.id),
  })).filter(p => p.id);
  const tt = await brevoAnfrage<unknown>('/crm/tasktypes', {}, { zaehler: z });
  const taskTypen = (Array.isArray(tt.json) ? tt.json : []).filter((t): t is Record<string, unknown> => !!t && typeof t === 'object').map(t => ({ id: text(t.id) ?? '', titel: text(t.title) ?? '' })).filter(t => t.id);

  // Kampagnen (https://developers.brevo.com/reference/get-email-campaigns) — eine Seite, die neuesten zuerst.
  const kp = await brevoAnfrage<{ campaigns?: unknown }>('/emailCampaigns', { status: 'sent', statistics: 'globalStats', excludeHtmlContent: true, sort: 'desc', limit: 20, offset: 0 }, { zaehler: z });
  const kampagnen = (Array.isArray(kp.json?.campaigns) ? kp.json!.campaigns as unknown[] : []).filter((c): c is Record<string, unknown> => !!c && typeof c === 'object').map(kampagneKurz);

  // Newsletter-Liste (https://developers.brevo.com/reference/get-list). Annahme: `totalSubscribers` = aktive Abonnenten (gesperrte stehen
  // getrennt in `totalBlacklisted`).
  let abonnenten: number | null = null;
  if (e.newsletterListe) {
    const l = await brevoAnfrage<Record<string, unknown> | null>(`/contacts/lists/${e.newsletterListe}`, {}, { zaehler: z });
    if (l.status !== 404 && l.json) { const n = Number(l.json.totalSubscribers); abonnenten = Number.isFinite(n) && n >= 0 ? n : null; }
  }
  // Abonnenten vor 30 Tagen aus dem eigenen Verlauf (Stand am Ende des Tages vor dem Fenster; ± 2 Tage, falls ein Tag fehlt).
  let abonnentenVor30: number | null = null;
  for (const d of [30, 31, 29, 32, 28]) { const v = vorher.tage[tagMinus(heute, d)]?.roh?.abonnenten; if (typeof v === 'number') { abonnentenVor30 = v; break; } }

  // Anfragen (https://developers.brevo.com/reference/get-contacts): Kontakte der Liste, angelegt seit 90 Tagen. Annahme: `count` = Gesamtzahl
  // der Treffer. Der eine mitgelieferte Kontakt wird nicht angesehen und sofort verworfen.
  let anfragen90: number | null = null;
  if (e.anfragenListe) {
    const seit = new Date(`${tagMinus(heute, 89)}T00:00:00Z`).toISOString();
    const c = await brevoAnfrage<{ count?: unknown } | null>('/contacts', { listIds: e.anfragenListe, createdSince: seit, limit: 1, offset: 0 }, { zaehler: z });
    if (c.status !== 404) { const n = Number(c.json?.count); anfragen90 = Number.isFinite(n) && n >= 0 ? n : null; }
  }

  // Deals der Pipeline (https://developers.brevo.com/reference/get-all-deals).
  let deals: BrevoRoh['deals'] = null;
  const besitzer = new Set<string>();
  if (e.pipelineId) {
    const r = await brevoSeiten('/crm/deals', { 'filters[attributes.pipeline]': e.pipelineId }, items, { zaehler: z });
    deals = { liste: r.eintraege.map(x => dealKurz(x, e)).filter((d): d is DealKurz => !!d), vollstaendig: r.vollstaendig };
    for (const x of r.eintraege) {
      const b = text(((x.attributes && typeof x.attributes === 'object' ? x.attributes : {}) as Record<string, unknown>).deal_owner);
      if (b && besitzer.size < BESITZER_MAX && /^[A-Za-z0-9_.:-]{1,80}$/.test(b)) besitzer.add(b);
    }
  }
  // Tasks (https://developers.brevo.com/reference/get-all-tasks): offene; erledigte mit Fälligkeit in 90 Tagen.
  const o = await brevoSeiten('/crm/tasks', { 'filter[status]': 'undone' }, items, { zaehler: z });
  const tasksOffen = { liste: o.eintraege.map(taskKurz).filter((t): t is TaskKurz => !!t), vollstaendig: o.vollstaendig };
  const von = Date.parse(`${tagMinus(heute, 89)}T00:00:00Z`);
  const er = await brevoSeiten('/crm/tasks', { 'filter[status]': 'done', 'filter[date]': 'range', dateFrom: von, dateTo: jetzt }, items, { zaehler: z });
  const tasksErledigt = { liste: er.eintraege.map(taskKurz).filter((t): t is TaskKurz => !!t), vollstaendig: er.vollstaendig };

  return { roh: { deals, tasksOffen, tasksErledigt, taskTypen, kampagnen, abonnenten, abonnentenVor30, anfragen90 }, aufbau: { pipelines, taskTypen, ...(besitzer.size ? { besitzer: Array.from(besitzer).sort() } : {}) } };
}

/** Die Ziele aus Stammdaten › Wertelisten (für Neuumsatz) — Fehler → keine Ziele. */
async function zieleLaden() {
  try { const { ladeCrm } = await import('@/lib/crm/speicher'); return (await ladeCrm()).wertelisten?.ziele ?? null; } catch { return null; }
}

/** Die Glocke „Schlüssel abgelehnt“ — einmal je Ablehnung, an alle Inhaber. */
async function abgelehntMelden(): Promise<void> {
  const [{ melde }, { alleInhaberSpeicher }] = await Promise.all([import('@/lib/meldungen/melden'), import('@/lib/zugang/haushalt-inhaber')]);
  for (const an of await alleInhaberSpeicher().catch(() => [] as string[])) {
    await melde({ an, art: 'verbindung', titel: 'Brevo lehnt den API-Schlüssel ab — bitte am Server neu hinterlegen.', link: '/os/hoi' });
  }
}

/** Ein Lauf. `erzwingen` (Knopf): auch bei abgelehntem Schlüssel und vor Ablauf der Stunde — nie in einer 429-/Fehler-Pause. */
export function brevoAbgleichen(o: { jetzt?: number; erzwingen?: boolean } = {}): Promise<BrevoLaufErgebnis> {
  const da = laufend.get('instanz');
  if (da) return da;
  const p = lauf(o).finally(() => laufend.delete('instanz'));
  laufend.set('instanz', p);
  return p;
}

async function lauf(o: { jetzt?: number; erzwingen?: boolean }): Promise<BrevoLaufErgebnis> {
  const jetzt = o.jetzt ?? Date.now();
  const k = brevoKonfig();
  if (!k) return { ok: false, grund: 'aus' };
  const vorher = await ladeBrevoStand();
  if (vorher.pauseBis && vorher.pauseBis > jetzt) return { ok: false, grund: 'pause', pauseBis: vorher.pauseBis };
  if (!o.erzwingen && !brevoFaellig(vorher, jetzt)) return { ok: false, grund: vorher.zustand === 'abgelehnt' ? 'abgelehnt' : 'frisch' };
  const iso = new Date(jetzt).toISOString();
  const heute = localDay(new Date(jetzt));
  const z = neuerZaehler();
  try {
    const { einstellungen } = await ladeBrevoEinstellungen();
    const { roh, aufbau } = await rohHolen(einstellungen, heute, jetzt, vorher, z);
    const w = brevoKennzahlen(roh, einstellungen, heute, await zieleLaden());
    const grenze = tagMinus(heute, TAGE_BEHALTEN);
    await updateJson<BrevoKennzahlenBestand>(BREVO_KENNZAHLEN_BESTAND, cur => {
      const s = cur && cur.tage ? { ...standLeer(), ...cur } : standLeer();
      const tage = Object.fromEntries(Object.entries({ ...s.tage, [heute]: { ...w, am: iso } }).filter(([t]) => t >= grenze));
      return { tage, zustand: 'ok', letzterVersuch: iso, letzterErfolg: iso, fehlversuche: 0, aufbau, anfragen: z.anfragen };
    });
    return { ok: true, tag: heute, anfragen: z.anfragen };
  } catch (e) {
    const fehler = kurzerFehler(e);
    const abgelehnt = e instanceof BrevoApiFehler && e.abgelehnt;
    let melden = false;
    const neu = await updateJson<BrevoKennzahlenBestand>(BREVO_KENNZAHLEN_BESTAND, cur => {
      const s = cur && cur.tage ? { ...standLeer(), ...cur } : standLeer();
      const basis = { ...s, letzterVersuch: iso, fehler, anfragen: z.anfragen };
      if (abgelehnt) {
        melden = !s.abgelehntGemeldet;
        return { ...basis, zustand: 'abgelehnt', abgelehntGemeldet: true, abgelehntSchluessel: abdruck(k.apiKey), pauseBis: undefined };
      }
      if (e instanceof BrevoUeberlastet) return { ...basis, zustand: 'pause', pauseBis: jetzt + e.sekunden * 1000 };
      const n = s.fehlversuche + 1;
      return { ...basis, zustand: 'fehler', fehlversuche: n, pauseBis: jetzt + Math.min(BACKOFF_MAX, 5 * 60_000 * 3 ** (n - 1)) };
    });
    if (melden) await abgelehntMelden().catch(() => {});
    return { ok: false, grund: abgelehnt ? 'abgelehnt' : 'fehler', fehler, pauseBis: neu.pauseBis };
  }
}
