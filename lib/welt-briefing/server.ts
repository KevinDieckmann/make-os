// ─── Morgen-Briefing über der Welt › Server (18.12., Vision Control Paket B1) ─────────────────────────────────────────────────────────────
// Holen NUR im Morgenlauf (app/api/tagesstart, Schritt „Welt-Briefing“) oder auf ausdrücklichen Klick „Neu holen“ — nie im Seitenpfad (Tempo):
//   · je Quelle ein GET mit Schutz: nur https, DNS einmal auflösen und prüfen (lib/netz/oeffentlich.ts — nie ins eigene Netz), mit genau dieser
//     Adresse verbinden, höchstens 3 Weiterleitungen (je neu geprüft, nur https), 8 s je Feed, höchstens 1 MB, nur XML/RSS/Atom/Text;
//   · gelesen wird nur Titel · Link · Zeit (lib/welt-briefing/feeds.ts), dazu Quelle und Ort (Regelwerk) — keine Beschreibungen, keine Bilder;
//   · optional EIN Modellaufruf: je Kapitel ein kurzer Satz aus den Titeln (KI-Tor, Kategorie `web`, Hintergrund — mit ausgeschalteter
//     Hintergrund-KI gar kein Aufruf); die Titel gehen nur in `fremd()`. Ohne KI stehen die Titel selbst da — der Weg ohne Modell ist vollständig.
// Bestände: `welt-briefing` (Instanz: Quellen-Einstellung + die Meldungen des letzten Abrufs — jeder Abruf ERSETZT sie, nur 36 h, kein Personenbezug)
// und `welt-briefing-gesehen--<person>` (je Person nur der Berliner Tag, an dem das Briefing zuletzt lief). Lesen schreibt nie.

import { lookup as dnsLookup } from 'node:dns/promises';
import { loadJson, updateJson } from '@/lib/store/local-db';
import { localDay } from '@/lib/zeit';
import { oeffentlichesZiel, istIpAdresse, type Ziel } from '@/lib/netz/oeffentlich';
import { httpAbrufen, type Antwort } from '@/lib/fulfillment/analyse/web-lesen';
import { feedLesen, reinerText, type FeedEintrag } from './feeds';
import { KAPITEL_IDS, QUELLEN_VORGABE, blaulicht, kapitelBilden, istKapitelId, type Kapitel, type KapitelId, type Quelle } from './kapitel';

export const BRIEFING_BESTAND = 'welt-briefing';
export const gesehenBestand = (person: string) => `welt-briefing-gesehen--${person}`;

export const ABRUF = { gesamtMs: 8_000, verbindenMs: 4_000, maxBytes: 1024 * 1024, weiterleitungen: 3 } as const;
/** Der Morgenlauf holt nur, wenn der letzte Abruf älter ist; „Neu holen“ per Klick frühestens nach `HOLEN_PAUSE_MS`. */
export const MORGEN_ALTER_MS = 3 * 3_600_000;
export const HOLEN_PAUSE_MS = 10 * 60_000;

export interface BriefingDatei {
  /** Eigene Quellen der Instanz (fehlt = Vorgabe ab Werk). */
  quellen?: Quelle[];
  kapitel: Kapitel[];
  /** Zeitpunkt des letzten Abrufs (ISO). */
  geholt?: string;
  /** Quellen, die beim letzten Abruf nicht lesbar waren — nur Name + Grund (kein fremder Text). */
  fehler?: { quelle: string; grund: string }[];
  /** Hat ein Modell die Sätze geschrieben? (KI-Kennzeichnung) */
  ki?: boolean;
  /** Ein Klick „Neu holen“ läuft seit (ISO) — Reservierung, damit zwei gleichzeitige Klicks nicht doppelt holen (19.12.). */
  holtSeit?: string;
}

export const quellenWirksam = (d: Pick<BriefingDatei, 'quellen'> | null | undefined): Quelle[] => (d?.quellen?.length ? d.quellen : [...QUELLEN_VORGABE]);

// ── Das Netz (austauschbar für Tests — dort nie ein echter Abruf) ─────────────────────────────────────────────────────────────────────
export interface BriefingNetz {
  aufloesen(host: string): Promise<{ address: string; family: number }[]>;
  abrufen(a: { url: URL; ziel: Ziel; signal: AbortSignal; maxBytes: number; verbindenMs: number; kopf: Record<string, string> }): Promise<Antwort>;
}
const ECHT: BriefingNetz = { aufloesen: h => dnsLookup(h, { all: true, verbatim: true }), abrufen: httpAbrufen };
let netz: BriefingNetz = ECHT;
/** Nur Tests: ein nachgebautes Netz (null = das echte). */
export function _briefingNetzSetzen(n: BriefingNetz | null): void { netz = n ?? ECHT; }

const TYPEN = ['xml', 'rss', 'atom', 'rdf', 'text/plain', 'text/html'];

/** Einen Feed holen — wirft mit kurzem Grund (ohne fremden Text). */
export async function feedHolen(adresse: string, jetzt = Date.now()): Promise<FeedEintrag[]> {
  const ctl = new AbortController();
  const uhr = setTimeout(() => ctl.abort(), ABRUF.gesamtMs);
  try {
    let url = new URL(adresse);
    for (let sprung = 0; sprung <= ABRUF.weiterleitungen; sprung++) {
      if (url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443')) throw new Error('nur https');
      if (istIpAdresse(url.hostname)) throw new Error('keine IP-Adresse');
      const ziel = oeffentlichesZiel(await netz.aufloesen(url.hostname));
      if (!ziel) throw new Error('keine öffentliche Adresse');
      const a = await netz.abrufen({ url, ziel, signal: ctl.signal, maxBytes: ABRUF.maxBytes, verbindenMs: ABRUF.verbindenMs, kopf: { 'User-Agent': 'MAKE-OS-Briefing/1.0', Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.1' } });
      if (a.status >= 300 && a.status < 400 && a.kopf.location) { url = new URL(a.kopf.location, url); continue; }
      if (a.zuGross) throw new Error('zu groß');
      if (a.status !== 200) throw new Error(`Antwort ${a.status}`);
      const typ = (a.kopf['content-type'] ?? '').toLowerCase();
      if (typ && !TYPEN.some(t => typ.includes(t))) throw new Error('kein Feed');
      return feedLesen(a.bytes.toString('utf8'), jetzt);
    }
    throw new Error('zu viele Weiterleitungen');
  } catch (e) {
    throw new Error(ctl.signal.aborted ? 'Zeitgrenze' : e instanceof Error ? e.message.slice(0, 60) : 'nicht lesbar');
  } finally { clearTimeout(uhr); }
}

// ── KI (optional) ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
const KI_SYSTEM = 'Du fasst Nachrichten-Überschriften für ein ruhiges Morgen-Briefing zusammen. Je Kapitel EIN sachlicher deutscher Satz (höchstens 22 Wörter), '
  + 'nur aus den gegebenen Überschriften, ohne Wertung, ohne Spekulation, ohne neue Fakten. Antworte nur mit JSON: {"<kapitel>": "<satz>", …}.';

/** Sätze je Kapitel über das KI-Tor — `null`, wenn kein Modell (kein Schlüssel, Hintergrund-KI aus, Guthaben leer, Fehler). Wirft nie. */
export async function kiSaetze(kapitel: readonly Kapitel[], person: string | null = null): Promise<Partial<Record<KapitelId, string>> | null> {
  if (!kapitel.length) return null;
  try {
    const { askJson, hasAnthropicKey, fremd, FREMD_REGEL } = await import('@/lib/anthropic');
    if (!hasAnthropicKey()) return null;
    const user = kapitel.map(k => `Kapitel ${k.id}:\n${fremd('nachrichten', k.meldungen.map(m => `- ${m.titel}`).join('\n'))}`).join('\n\n');
    const r = await askJson<Record<string, unknown>>({
      zweck: 'welt-briefing', system: `${KI_SYSTEM}\n${FREMD_REGEL}`, user, maxTokens: 1200, timeoutMs: 45_000, retries: 0,
      // Nur öffentliche Überschriften (Web), keine Person, kein Bestand der Instanz — Hintergrundlauf (Takt/Morgenlauf bzw. Klick ohne Gespräch).
      // 19.12.: ein Klick „Neu holen“ ist ein Aufruf DER Person (KI-Protokoll, Schalter der Person) — nur der Takt läuft als Hintergrund.
      ki: { lauf: person ? 'aufruf' : 'hintergrund', person, kategorien: ['web'], anzahl: kapitel.reduce((n, k) => n + k.meldungen.length, 0) },
    });
    if (!r.ok || !r.data || typeof r.data !== 'object') return null;
    const raus: Partial<Record<KapitelId, string>> = {};
    for (const [k, v] of Object.entries(r.data)) if (istKapitelId(k) && typeof v === 'string' && v.trim()) raus[k] = reinerText(v, 220);
    return Object.keys(raus).length ? raus : null;
  } catch { return null; }
}

// ── Holen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface HolErgebnis { kapitel: number; meldungen: number; fehler: number; ki: boolean; geholt: string }

/** Alle Quellen holen (parallel, je mit Zeitgrenze), Kapitel bilden, optional KI-Sätze, den Bestand ERSETZEN (Quellen bleiben). */
export async function briefingHolen(o: { jetzt?: Date; ki?: boolean; person?: string } = {}): Promise<HolErgebnis> {
  const jetzt = o.jetzt ?? new Date();
  const d = await loadJson<BriefingDatei>(BRIEFING_BESTAND);
  const quellen = quellenWirksam(d);
  const fehler: { quelle: string; grund: string }[] = [];
  const gelesen = await Promise.all(quellen.map(async q => {
    try { return { quelle: q, eintraege: await feedHolen(q.url, jetzt.getTime()) }; }
    catch (e) { fehler.push({ quelle: q.name, grund: e instanceof Error ? e.message : 'nicht lesbar' }); return { quelle: q, eintraege: [] as FeedEintrag[] }; }
  }));
  const kapitel = kapitelBilden(gelesen, jetzt.getTime());
  const saetze = o.ki === false ? null : await kiSaetze(kapitel, o.person ?? null);
  const mitSatz = kapitel.map(k => (saetze?.[k.id] ? { ...k, satz: saetze[k.id] } : k));
  const geholt = jetzt.toISOString();
  await updateJson<BriefingDatei>(BRIEFING_BESTAND, cur => ({
    ...(cur?.quellen?.length ? { quellen: cur.quellen } : {}),
    kapitel: mitSatz, geholt, ...(fehler.length ? { fehler } : {}), ...(saetze ? { ki: true } : {}),
  }));
  return { kapitel: mitSatz.length, meldungen: mitSatz.reduce((n, k) => n + k.meldungen.length, 0), fehler: fehler.length, ki: !!saetze, geholt };
}

/** Morgenlauf-Schritt: holt nur, wenn der letzte Abruf älter als 3 h ist. */
export async function briefingMorgenlauf(jetzt = new Date()): Promise<HolErgebnis | { uebersprungen: string }> {
  const d = await loadJson<BriefingDatei>(BRIEFING_BESTAND);
  if (d?.geholt && jetzt.getTime() - Date.parse(d.geholt) < MORGEN_ALTER_MS) return { uebersprungen: 'vor kurzem geholt' };
  return briefingHolen({ jetzt });
}

/**
 * „Neu holen“ reservieren (19.12., Prüfung): in EINER Sperre prüfen und den Zeitpunkt setzen — zwei gleichzeitige Klicks holen nie doppelt.
 * Eine Reservierung gilt so lange wie die Pause (ein abgebrochener Abruf blockiert also höchstens 10 Minuten).
 */
export async function holenReservieren(jetzt = Date.now()): Promise<boolean> {
  let frei = false;
  await updateJson<BriefingDatei>(BRIEFING_BESTAND, cur => {
    const basis: BriefingDatei = cur ?? { kapitel: [] };
    frei = holenErlaubt(basis.geholt, jetzt) && holenErlaubt(basis.holtSeit, jetzt);
    return frei ? { ...basis, holtSeit: new Date(jetzt).toISOString() } : basis;
  });
  return frei;
}

/** Darf „Neu holen“ jetzt laufen? (frühestens 10 Minuten nach dem letzten Abruf) */
export function holenErlaubt(geholt: string | undefined, jetzt = Date.now()): boolean {
  return !geholt || !Number.isFinite(Date.parse(geholt)) || jetzt - Date.parse(geholt) >= HOLEN_PAUSE_MS;
}

// ── Lesen und Merken ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface BriefingSicht {
  kapitel: Kapitel[];
  geholt: string | null;
  quellen: Quelle[];
  eigeneQuellen: boolean;
  fehler: { quelle: string; grund: string }[];
  ki: boolean;
}
export async function briefingLesen(): Promise<BriefingSicht> {
  const d = await loadJson<BriefingDatei>(BRIEFING_BESTAND);
  return {
    // Auch ein schon gespeicherter Abruf zeigt im Stadt-Kapitel keine Blaulicht-Meldung (20.12.) — nur Anzeige, der Bestand bleibt, wie er ist.
    kapitel: Array.isArray(d?.kapitel) ? d!.kapitel.filter(k => istKapitelId(k?.id)).map(k => (k.id === 'stadt' && Array.isArray(k.meldungen) ? { ...k, meldungen: k.meldungen.filter(m => !blaulicht(m?.titel ?? '')) } : k)).filter(k => k.id !== 'stadt' || k.meldungen.length).sort((a, b) => KAPITEL_IDS.indexOf(a.id) - KAPITEL_IDS.indexOf(b.id)) : [],
    geholt: d?.geholt ?? null,
    quellen: quellenWirksam(d),
    eigeneQuellen: !!d?.quellen?.length,
    fehler: Array.isArray(d?.fehler) ? d!.fehler : [],
    ki: !!d?.ki,
  };
}

/** Eigene Quellen setzen (leer = zurück zur Vorgabe). Die Meldungen bleiben bis zum nächsten Abruf. */
export async function quellenSetzen(quellen: Quelle[]): Promise<Quelle[]> {
  const d = await updateJson<BriefingDatei>(BRIEFING_BESTAND, cur => {
    const { quellen: _alt, ...rest } = cur ?? { kapitel: [] };
    void _alt;
    return quellen.length ? { ...rest, kapitel: rest.kapitel ?? [], quellen } : { ...rest, kapitel: rest.kapitel ?? [] };
  });
  return quellenWirksam(d);
}

export async function gesehenHeute(person: string, jetzt = new Date()): Promise<boolean> {
  const g = await loadJson<{ tag?: string }>(gesehenBestand(person));
  return g?.tag === localDay(jetzt);
}
export async function gesehenMerken(person: string, jetzt = new Date()): Promise<string> {
  const tag = localDay(jetzt);
  await updateJson<{ tag?: string }>(gesehenBestand(person), () => ({ tag }));
  return tag;
}
