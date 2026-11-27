// ─── Brücke „Belegt“ — der Leser in der BUSINESS-Instanz (27.11., Private App Etappe 4) ─────────────────────────────────────────────
// Ist `MAKE_OS_BRUECKE_ADRESSE` UND `MAKE_OS_BRUECKE_KEY` gesetzt, holt `brueckeBelegt` je Person die Belegt-Fenster aus der privaten Instanz
// (`GET /api/bruecke/belegt`, Kopf `x-make-bruecke`). `verfuegbarkeitFuer` legt sie als zusätzliche „Belegt“-Zeiten dazu (Titel nie — es gibt
// keinen), damit Kapazität, Buchungsseiten, Planen und die freie-Zeit-Suche sie mitzählen.
// Fällt die Brücke aus (Netz, Zeitüberschreitung, Schlüssel abgelehnt, ungültige Antwort): NIE still „frei“ — das Ergebnis trägt
// `ausgefallen`, `verfuegbarkeitFuer` setzt `brueckeAusgefallen` (Buchungsseiten bieten dann für diese Person nichts an, `istFrei` ist falsch),
// der HOI zeigt gelb „Brücke zur privaten Instanz nicht erreichbar“ (`brueckeLage`, nur Zähler/Zustände).
// Ohne Konfiguration: `konfiguriert: false`, KEIN Aufruf, kein Befund — das Verhalten ist exakt das bisherige.
// Die Konfiguration kommt nur aus der Umgebung (nie fest im Code). Erlaubt: https; http nur für Loopback/private Adressen/Docker-Dienstnamen
// (ein Name ohne Punkt) — der Schlüssel reist nie unverschlüsselt über das Internet. Nie Schlüssel oder Adresse ins Log.

import { BRUECKE_KOPF, BRUECKE_ANTWORT_MARKE } from '@/lib/zugang/bruecke';
import { EINGESCHRAENKT_MIN, istPrivateAdresse } from '@/lib/zugang/intern';
import { belegtSaeubern, type BelegtFenster } from './belegt';

const ZEITGRENZE_MS = 3000;
const CACHE_MS = 5 * 60_000;
const FEHLER_CACHE_MS = 30_000;
const ANTWORT_MAX = 512 * 1024;
const CACHE_MAX = 500;

export type BrueckeErgebnis =
  | { konfiguriert: false }
  | { konfiguriert: true; ausgefallen: false; fenster: BelegtFenster[] }
  | { konfiguriert: true; ausgefallen: true; grund: BrueckeGrund };
export type BrueckeGrund = 'netz' | 'zeit' | 'abgelehnt' | 'ungueltig' | 'fehler';

interface Konfig { url: URL; schluessel: string }

/** Die Konfiguration aus der Umgebung — null, wenn etwas fehlt oder die Adresse nicht erlaubt ist (dann gilt „nicht eingerichtet“, nie ein halber Aufruf). */
export function brueckeKonfig(env: Record<string, string | undefined> = process.env): Konfig | null {
  const a = env.MAKE_OS_BRUECKE_ADRESSE?.trim(), s = env.MAKE_OS_BRUECKE_KEY?.trim();
  if (!a || !s || s.length < EINGESCHRAENKT_MIN) return null;
  let url: URL;
  try { url = new URL(a); } catch { return null; }
  if (url.username || url.password) return null;
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const intern = host === 'localhost' || !host.includes('.') || istPrivateAdresse(host);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && intern)) return null;
  return { url, schluessel: s };
}

/** Ist die Brücke in dieser Instanz eingerichtet? */
export const brueckeEingerichtet = (): boolean => brueckeKonfig() !== null;

// ── Zustand für den HOI (nur Zähler und Zeitpunkte, in diesem Prozess) ──
interface Zustand { letzterErfolg?: number; letzterFehler?: number; grund?: BrueckeGrund; fehlerFolge: number; erfolge: number; fehler: number }
const Z = (): Zustand => {
  const g = globalThis as unknown as { __brueckeZustand?: Zustand };
  return (g.__brueckeZustand ??= { fehlerFolge: 0, erfolge: 0, fehler: 0 });
};
export interface BrueckeLage { letzterErfolgVorMin: number | null; letzterFehlerVorMin: number | null; grund: BrueckeGrund | null; fehlerFolge: number; erfolge: number; fehler: number }
/** Lage der Brücke für den HOI — null, wenn nicht eingerichtet. Nur Zahlen und Zustände. */
export function brueckeLage(jetzt = Date.now()): BrueckeLage | null {
  if (!brueckeEingerichtet()) return null;
  const z = Z();
  const vorMin = (t?: number) => (t === undefined ? null : Math.max(0, Math.round((jetzt - t) / 60000)));
  return { letzterErfolgVorMin: vorMin(z.letzterErfolg), letzterFehlerVorMin: vorMin(z.letzterFehler), grund: z.grund ?? null, fehlerFolge: z.fehlerFolge, erfolge: z.erfolge, fehler: z.fehler };
}

// ── Cache (5 Min. je Person + Zeitraum; Fehler kurz, damit ein Ausfall die Seite nicht mit Wartezeiten flutet) ──
const cache = new Map<string, { bis: number; e: BrueckeErgebnis }>();
type Holer = (url: string, init: { headers: Record<string, string>; signal: AbortSignal; redirect: 'error'; cache: 'no-store' }) => Promise<Response>;
let holer: Holer = (u, i) => fetch(u, i);
/** Nur für Tests: statt `fetch`. */
export function _fetchSetzen(f: Holer | null): void { holer = f ?? ((u, i) => fetch(u, i)); }
/** Nur für Tests. */
export function _zuruecksetzen(): void { cache.clear(); const g = globalThis as unknown as { __brueckeZustand?: Zustand }; delete g.__brueckeZustand; }

function ausfall(grund: BrueckeGrund): BrueckeErgebnis {
  const z = Z();
  z.letzterFehler = Date.now(); z.grund = grund; z.fehlerFolge += 1; z.fehler += 1;
  return { konfiguriert: true, ausgefallen: true, grund };
}

async function holen(k: Konfig, person: string, von: string, bis: string): Promise<BrueckeErgebnis> {
  const url = new URL('api/bruecke/belegt', k.url.href.endsWith('/') ? k.url.href : `${k.url.href}/`);
  url.searchParams.set('von', von); url.searchParams.set('bis', bis); url.searchParams.set('person', person);
  let res: Response;
  try {
    res = await holer(url.href, { headers: { [BRUECKE_KOPF]: k.schluessel, accept: 'application/json' }, signal: AbortSignal.timeout(ZEITGRENZE_MS), redirect: 'error', cache: 'no-store' });
  } catch (e) {
    return ausfall(e instanceof Error && (e.name === 'TimeoutError' || e.name === 'AbortError') ? 'zeit' : 'netz');
  }
  // Die Person gibt es dort nicht: die Route antwortet 404 MIT Marke — kein Ausfall, aber auch keine Fenster. 404 ohne Marke = die Route fehlt (Ausfall).
  if (res.status === 404 && res.headers.get(BRUECKE_ANTWORT_MARKE) === '1') { const z = Z(); z.letzterErfolg = Date.now(); z.fehlerFolge = 0; z.erfolge += 1; return { konfiguriert: true, ausgefallen: false, fenster: [] }; }
  if (res.status === 401 || res.status === 403) return ausfall('abgelehnt');
  if (!res.ok) return ausfall('fehler');
  let text: string;
  try { text = await res.text(); } catch { return ausfall('netz'); }
  if (text.length > ANTWORT_MAX) return ausfall('ungueltig');
  let roh: unknown;
  try { roh = JSON.parse(text); } catch { return ausfall('ungueltig'); }
  const s = belegtSaeubern(roh, { person, von, bis });
  if (!s.ok) return ausfall('ungueltig');
  const z = Z(); z.letzterErfolg = Date.now(); z.fehlerFolge = 0; z.erfolge += 1;
  return { konfiguriert: true, ausgefallen: false, fenster: s.fenster };
}

/** Belegt-Fenster einer Person aus der privaten Instanz (Berliner Tage, bis exklusiv). Ohne Konfiguration: `konfiguriert: false`, kein Aufruf. Wirft nie. */
export async function brueckeBelegt(person: string, von: string, bis: string, jetzt = Date.now()): Promise<BrueckeErgebnis> {
  const k = brueckeKonfig();
  if (!k) return { konfiguriert: false };
  const schluessel = `${person}|${von}|${bis}`;
  const da = cache.get(schluessel);
  if (da && da.bis > jetzt) return da.e;
  let e: BrueckeErgebnis;
  try { e = await holen(k, person, von, bis); } catch { e = ausfall('fehler'); }
  if (cache.size >= CACHE_MAX) { for (const [s, v] of cache) if (v.bis <= jetzt) cache.delete(s); if (cache.size >= CACHE_MAX) cache.clear(); }
  cache.set(schluessel, { bis: jetzt + (e.konfiguriert && e.ausgefallen ? FEHLER_CACHE_MS : CACHE_MS), e });
  return e;
}
