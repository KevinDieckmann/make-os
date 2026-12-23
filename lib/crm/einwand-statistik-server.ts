// ─── Einwand-Bibliothek: Häufigkeiten zählen (22.12., Kundengewinnung 2.6 · D) ──────────────────────────────────────────────────────────
// Bestand `einwand-statistik--<haushalt>` (Business, Register IN_BUSINESS mit Rechtsgrundlage/Löschfrist): je Monat (JJJJ-MM) die Zahl je Einwand-Art
// (lib/crm/einwaende.ts) und je Antwort-Art (lib/crm/antwort-einordnung.ts) und je Quelle — NUR Kategorien und Zahlen. Gegen Doppelzählung je Monat
// pseudonyme Marken (HMAC der Kennung des Vorgangs mit Pepper) — nie Wortlaut, Namen, Adressen oder Kontakt-Kennungen.
// Geschrieben wird NUR über `einwaendeZaehlen` (eine Sperre, idempotent je Marke). Aufrufer: der Auslöser „Antwort kam“
// (lib/manni/ausloeser-server.ts) und die Gesprächs-Auswertung (lib/manni/gespraech-auswerten-server.ts, Quelle `gespraech`, Marke aus dem Wortlaut der Eingabe). Löschfrist: Monate älter als 24 fallen beim nächsten Schreiben weg.

import { loadJson, updateJson } from '@/lib/store/local-db';
import { hmacHex, shaHex } from '@/lib/datenschutz/pepper';
import { istEinwandArt, type EinwandArt } from './einwaende';
import { istAntwortArt, type AntwortArt } from './antwort-einordnung';
import { WIRKUNGEN, istWirkung, wirkungKennung, type WirkungEintrag, type WirkungZahlen } from './einwand-wirkung';

const HAUSHALT = /^[a-z0-9][a-z0-9-]{0,60}$/;
const MONAT = /^\d{4}-\d{2}$/;
export const STATISTIK_MONATE = 24;
/** Marken je Monat höchstens so viele — darüber wird nicht mehr gezählt (abgelehnt, nie gekürzt). */
export const MARKEN_JE_MONAT_MAX = 20_000;
export type ZaehlQuelle = 'antwort' | 'gespraech';
export const ZAEHL_QUELLEN: readonly ZaehlQuelle[] = ['antwort', 'gespraech'];

export interface MonatsZahlen {
  einwaende: Partial<Record<EinwandArt, number>>;
  antworten: Partial<Record<AntwortArt, number>>;
  quellen: Partial<Record<ZaehlQuelle, number>>;
  marken: string[];
  /** 23.12. (Einwand-Training): Einwände je Tag des Monats (`DD`) — für „Welche Einwände kamen diese Woche?“. Optional (Altbestand ohne). */
  tage?: Record<string, Partial<Record<EinwandArt, number>>>;
  /** 23.12. (Einwand-Training): Ausgang je `<art>|<antwort-schlüssel>` (lib/crm/einwand-wirkung.ts) — nur Zahlen. Optional. */
  wirkung?: Record<string, WirkungZahlen>;
}
export interface EinwandStatistik { monate: Record<string, MonatsZahlen> }

export function einwandStatistikName(haushalt: string): string {
  if (!HAUSHALT.test(haushalt)) throw new Error('Unzulässiger Haushalt.');
  return `einwand-statistik--${haushalt}`;
}

const zahl = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

/** Rein: gelesener Bestand → gültige Form (Unbekanntes fällt beim Lesen nicht weg — nur Zahlen/Arten werden gelesen). */
export function statistikAus(roh: unknown): EinwandStatistik {
  const monate: Record<string, MonatsZahlen> = {};
  const m = (roh as { monate?: Record<string, unknown> } | null)?.monate;
  if (!m || typeof m !== 'object') return { monate };
  for (const [monat, w] of Object.entries(m)) {
    if (!MONAT.test(monat) || !w || typeof w !== 'object') continue;
    const x = w as Record<string, unknown>;
    const einwaende: MonatsZahlen['einwaende'] = {}, antworten: MonatsZahlen['antworten'] = {}, quellen: MonatsZahlen['quellen'] = {};
    for (const [k, v] of Object.entries((x.einwaende ?? {}) as Record<string, unknown>)) if (istEinwandArt(k) && zahl(v)) einwaende[k] = zahl(v);
    for (const [k, v] of Object.entries((x.antworten ?? {}) as Record<string, unknown>)) if (istAntwortArt(k) && zahl(v)) antworten[k] = zahl(v);
    for (const [k, v] of Object.entries((x.quellen ?? {}) as Record<string, unknown>)) if ((ZAEHL_QUELLEN as readonly string[]).includes(k) && zahl(v)) quellen[k as ZaehlQuelle] = zahl(v);
    const tage: NonNullable<MonatsZahlen['tage']> = {};
    for (const [t, w2] of Object.entries((x.tage ?? {}) as Record<string, unknown>)) {
      if (!/^\d{2}$/.test(t) || !w2 || typeof w2 !== 'object') continue;
      const je: Partial<Record<EinwandArt, number>> = {};
      for (const [k, v] of Object.entries(w2 as Record<string, unknown>)) if (istEinwandArt(k) && zahl(v)) je[k] = zahl(v);
      if (Object.keys(je).length) tage[t] = je;
    }
    const wirkung: NonNullable<MonatsZahlen['wirkung']> = {};
    for (const [k, w2] of Object.entries((x.wirkung ?? {}) as Record<string, unknown>)) {
      const [art, schl] = k.split('|');
      if (!istEinwandArt(art) || !/^(a[0-9a-f]{12}|frei)$/.test(schl ?? '') || !w2 || typeof w2 !== 'object') continue;
      const z = Object.fromEntries(WIRKUNGEN.map(a => [a, zahl((w2 as Record<string, unknown>)[a])])) as WirkungZahlen;
      if (WIRKUNGEN.some(a => z[a])) wirkung[k] = z;
    }
    monate[monat] = {
      einwaende, antworten, quellen, marken: Array.isArray(x.marken) ? x.marken.filter((y): y is string => typeof y === 'string') : [],
      ...(Object.keys(tage).length ? { tage } : {}), ...(Object.keys(wirkung).length ? { wirkung } : {}),
    };
  }
  return { monate };
}

/** Rein: der Monat, ab dem gezählt bleibt (heute − 23 Monate). */
export function fristMonat(heute: string, monate = STATISTIK_MONATE): string {
  const [j, mo] = heute.slice(0, 7).split('-').map(Number);
  const idx = j * 12 + (mo - 1) - (monate - 1);
  return `${Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, '0')}`;
}

export interface Zaehlung {
  quelle: ZaehlQuelle; kennung: string; einwaende?: readonly EinwandArt[]; antwort?: AntwortArt | null; heute: string;
  /** 23.12. (Einwand-Training): je Einwand die Antwort aus der eigenen Bibliothek (Schlüssel) und wie es weiterging — nur aus der Gesprächs-Auswertung. */
  wirkung?: readonly WirkungEintrag[];
}

/** Rein: eine Zählung anwenden — idempotent je Marke, Löschfrist angewandt. `null` = schon gezählt bzw. nichts zu zählen. */
export function zaehlungAnwenden(s: EinwandStatistik, z: Zaehlung, marke: string): EinwandStatistik | null {
  const arten = Array.from(new Set((z.einwaende ?? []).filter(istEinwandArt)));
  const antwort = z.antwort && istAntwortArt(z.antwort) ? z.antwort : null;
  if (!arten.length && !antwort) return null;
  const monat = z.heute.slice(0, 7);
  if (!MONAT.test(monat)) return null;
  const ab = fristMonat(z.heute);
  const monate: Record<string, MonatsZahlen> = {};
  for (const [k, v] of Object.entries(s.monate)) if (k >= ab) monate[k] = v;
  const alt = monate[monat] ?? { einwaende: {}, antworten: {}, quellen: {}, marken: [] };
  if (alt.marken.includes(marke)) return null;
  if (alt.marken.length >= MARKEN_JE_MONAT_MAX) return null;
  const einwaende = { ...alt.einwaende };
  for (const a of arten) einwaende[a] = (einwaende[a] ?? 0) + 1;
  const antworten = { ...alt.antworten };
  if (antwort) antworten[antwort] = (antworten[antwort] ?? 0) + 1;
  // 23.12.: je Tag (für die Woche) und je Antwort der Ausgang — nur, was diese Zählung auch als Einwand zählt; je Art + Antwort einmal.
  const tag = z.heute.slice(8, 10);
  const tage = { ...(alt.tage ?? {}) };
  if (arten.length && /^\d{2}$/.test(tag)) { const je = { ...(tage[tag] ?? {}) }; for (const a of arten) je[a] = (je[a] ?? 0) + 1; tage[tag] = je; }
  const wirkung = { ...(alt.wirkung ?? {}) };
  const gesehen = new Set<string>();
  for (const w of z.wirkung ?? []) {
    if (!istEinwandArt(w.art) || !arten.includes(w.art) || !istWirkung(w.wirkung) || !/^(a[0-9a-f]{12}|frei)$/.test(w.schluessel)) continue;
    const k = wirkungKennung(w.art, w.schluessel);
    if (gesehen.has(k)) continue;
    gesehen.add(k);
    const bisher = wirkung[k];
    const v: WirkungZahlen = { weiter: bisher?.weiter ?? 0, offen: bisher?.offen ?? 0, abgelehnt: bisher?.abgelehnt ?? 0 };
    v[w.wirkung]++;
    wirkung[k] = v;
  }
  monate[monat] = {
    einwaende, antworten, quellen: { ...alt.quellen, [z.quelle]: (alt.quellen[z.quelle] ?? 0) + 1 }, marken: [...alt.marken, marke],
    ...(Object.keys(tage).length ? { tage } : {}), ...(Object.keys(wirkung).length ? { wirkung } : {}),
  };
  return { monate };
}

/** Pseudonyme Marke einer Kennung (HMAC mit Pepper; ohne Pepper SHA-256 mit festem Vorsatz). */
export const zaehlMarke = (quelle: ZaehlQuelle, kennung: string): string => (hmacHex('einwand-statistik', `${quelle}|${kennung}`) ?? shaHex(`einwand-statistik|${quelle}|${kennung}`)).slice(0, 24);

/** Zählen (Server). Wirft nie — eine Statistik darf keinen Lauf umwerfen. true = gezählt. */
export async function einwaendeZaehlen(z: Zaehlung, haushalt?: string): Promise<boolean> {
  try {
    if (!ZAEHL_QUELLEN.includes(z.quelle) || !z.kennung) return false;
    const h = haushalt ?? (await (await import('./sperrliste')).karteiHaushalt());
    const marke = zaehlMarke(z.quelle, z.kennung);
    let gezaehlt = false;
    await updateJson<EinwandStatistik>(einwandStatistikName(h), cur => {
      const neu = zaehlungAnwenden(statistikAus(cur), z, marke);
      if (!neu) return cur ?? { monate: {} };
      gezaehlt = true;
      return neu;
    });
    return gezaehlt;
  } catch (e) {
    console.warn('[einwand-statistik]', e instanceof Error ? e.message.slice(0, 120) : e);
    return false;
  }
}

export interface Haeufigkeit { einwaende: { art: EinwandArt; anzahl: number }[]; antworten: { art: AntwortArt; anzahl: number }[]; quellen: Partial<Record<ZaehlQuelle, number>>; monate: string[] }

/** Rein: Summe über die letzten `n` Monate (inkl. dem laufenden), häufigste zuerst. */
export function haeufigkeiten(s: EinwandStatistik, heute: string, n: number): Haeufigkeit {
  const ab = fristMonat(heute, Math.max(1, Math.min(STATISTIK_MONATE, n)));
  const bis = heute.slice(0, 7);
  const e: Partial<Record<EinwandArt, number>> = {}, a: Partial<Record<AntwortArt, number>> = {}, q: Partial<Record<ZaehlQuelle, number>> = {};
  const monate: string[] = [];
  for (const [m, w] of Object.entries(s.monate)) {
    if (m < ab || m > bis) continue;
    monate.push(m);
    for (const [k, v] of Object.entries(w.einwaende)) e[k as EinwandArt] = (e[k as EinwandArt] ?? 0) + (v ?? 0);
    for (const [k, v] of Object.entries(w.antworten)) a[k as AntwortArt] = (a[k as AntwortArt] ?? 0) + (v ?? 0);
    for (const [k, v] of Object.entries(w.quellen)) q[k as ZaehlQuelle] = (q[k as ZaehlQuelle] ?? 0) + (v ?? 0);
  }
  const sortiert = <T extends string>(o: Partial<Record<T, number>>) => (Object.entries(o) as [T, number][]).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([art, anzahl]) => ({ art, anzahl }));
  return { einwaende: sortiert(e), antworten: sortiert(a), quellen: q, monate: monate.sort() };
}

/** Lesen (Server). Ein Lesefehler wirft (nie still „leer“). */
export async function einwandStatistikLesen(haushalt?: string): Promise<EinwandStatistik> {
  const h = haushalt ?? (await (await import('./sperrliste')).karteiHaushalt());
  return statistikAus(await loadJson<unknown>(einwandStatistikName(h)));
}

/** Rein (23.12.): Ausgang je Antwort über die letzten `n` Monate summiert. */
export function wirkungSumme(s: EinwandStatistik, heute: string, n = STATISTIK_MONATE): Record<string, WirkungZahlen> {
  const ab = fristMonat(heute, Math.max(1, Math.min(STATISTIK_MONATE, n)));
  const raus: Record<string, WirkungZahlen> = {};
  for (const [m, w] of Object.entries(s.monate)) {
    if (m < ab || m > heute.slice(0, 7)) continue;
    for (const [k, v] of Object.entries(w.wirkung ?? {})) {
      const r = raus[k] ?? { weiter: 0, offen: 0, abgelehnt: 0 };
      for (const a of WIRKUNGEN) r[a] += v[a] ?? 0;
      raus[k] = r;
    }
  }
  return raus;
}

/** Rein (23.12.): Einwände von `ab` bis `bis` (Tage YYYY-MM-DD) aus den Tageszahlen; `tageDa` = ob es für den Zeitraum überhaupt Tageszahlen gibt. */
export function einwaendeZeitraum(s: EinwandStatistik, ab: string, bis: string): { einwaende: { art: EinwandArt; anzahl: number }[]; tageDa: boolean } {
  const e: Partial<Record<EinwandArt, number>> = {};
  let tageDa = false;
  for (const [m, w] of Object.entries(s.monate)) {
    if (m < ab.slice(0, 7) || m > bis.slice(0, 7)) continue;
    if (w.tage && Object.keys(w.tage).length) tageDa = true;
    for (const [t, je] of Object.entries(w.tage ?? {})) {
      const tag = `${m}-${t}`;
      if (tag < ab || tag > bis) continue;
      for (const [k, v] of Object.entries(je)) e[k as EinwandArt] = (e[k as EinwandArt] ?? 0) + (v ?? 0);
    }
  }
  const einwaende = (Object.entries(e) as [EinwandArt, number][]).filter(([, v]) => v > 0).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([art, anzahl]) => ({ art, anzahl }));
  return { einwaende, tageDa };
}
