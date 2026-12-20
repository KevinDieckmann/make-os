// ─── Morgen-Briefing über der Welt › Kapitel, Quellen, Blick (18.12., Vision Control Paket B1) — rein, Browser UND Server ──────────────────
// Die fünf Kapitel des Welt-Briefings (Börse · Deutschland · Weltlage · USA · Innovation & Tech) als DATEN, die Vorgabe der Quellen (nur
// Feed-Adressen öffentlich-rechtlicher bzw. großer Redaktionen — keine Schlüssel; je Instanz änderbar), die Säuberung einer eigenen Quellen-
// Liste, die Bildung der Kapitel aus gelesenen Meldungen (Ort je Meldung, Bögen, Ton) und der Blick der Erde je Kapitel.
// Gespeichert wird nur Titel · Link · Zeit · Quelle · Ort (lib/welt-briefing/server.ts). Nie erfundene Meldungen: ohne Meldung kein Kapitel.

import { weltGegend } from '@/lib/welt/orte';
import { STAEDTE, ortImText } from '@/lib/welt/staedte';
import type { FeedEintrag } from './feeds';
import { linkSauber, reinerText } from './feeds';
import { ortAusText, stadtOrt, type MeldungsOrt } from './orte';

// 'stadt' (19.12.): Meldungen aus der Stadt des Stadt-Blicks (lib/welt/staedte.json) — Orte darin werden auf den Platz genau gezeigt.
export const KAPITEL_IDS = ['boerse', 'deutschland', 'stadt', 'welt', 'usa', 'tech'] as const;
export type KapitelId = typeof KAPITEL_IDS[number];
export const istKapitelId = (x: unknown): x is KapitelId => typeof x === 'string' && (KAPITEL_IDS as readonly string[]).includes(x);

export interface KapitelArt {
  id: KapitelId;
  titel: string;
  /** Ort, wenn eine Meldung keinen eigenen nennt (Kennung im Städte-Verzeichnis). */
  heimat: string;
  /** Gegend des Blicks, wenn die Meldungen nichts Genaueres sagen. */
  gegend: string;
}
export const KAPITEL: readonly KapitelArt[] = [
  { id: 'boerse', titel: 'Börse', heimat: 'frankfurt', gegend: 'europa' },
  { id: 'deutschland', titel: 'Deutschland', heimat: 'berlin', gegend: 'dach' },
  { id: 'stadt', titel: STAEDTE[0]?.name ?? 'Stadt', heimat: STAEDTE[0]?.id ?? 'berlin', gegend: 'dach' },
  { id: 'welt', titel: 'Weltlage', heimat: 'bruessel', gegend: 'welt' },
  { id: 'usa', titel: 'USA', heimat: 'washington', gegend: 'nordamerika' },
  { id: 'tech', titel: 'Innovation & Tech', heimat: 'san-francisco', gegend: 'welt' },
];
export const kapitelArt = (id: KapitelId): KapitelArt => KAPITEL.find(k => k.id === id) ?? KAPITEL[0];

// ── Quellen ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Quelle { kapitel: KapitelId; name: string; url: string }

/** Vorgabe ab Werk: öffentliche RSS/Atom-Feeds seriöser Redaktionen (nur Adressen, keine Schlüssel). Die Instanz kann sie ersetzen. */
export const QUELLEN_VORGABE: readonly Quelle[] = [
  { kapitel: 'boerse', name: 'tagesschau.de', url: 'https://www.tagesschau.de/wirtschaft/finanzen/index~rss2.xml' },
  { kapitel: 'boerse', name: 'Deutschlandfunk', url: 'https://www.deutschlandfunk.de/wirtschaft-106.rss' },
  { kapitel: 'deutschland', name: 'tagesschau.de', url: 'https://www.tagesschau.de/inland/index~rss2.xml' },
  { kapitel: 'deutschland', name: 'Deutschlandfunk', url: 'https://www.deutschlandfunk.de/politikportal-100.rss' },
  { kapitel: 'stadt', name: 'rbb24', url: 'https://www.rbb24.de/aktuell/index.xml/feed=rss.xml' },
  { kapitel: 'welt', name: 'tagesschau.de', url: 'https://www.tagesschau.de/ausland/index~rss2.xml' },
  { kapitel: 'welt', name: 'Deutschlandfunk', url: 'https://www.deutschlandfunk.de/nachrichten-100.rss' },
  { kapitel: 'usa', name: 'tagesschau.de', url: 'https://www.tagesschau.de/ausland/amerika/index~rss2.xml' },
  { kapitel: 'tech', name: 'tagesschau.de', url: 'https://www.tagesschau.de/wissen/technologie/index~rss2.xml' },
  { kapitel: 'tech', name: 'heise online', url: 'https://www.heise.de/rss/heise-atom.xml' },
];

export const QUELLEN_MAX = 20;
export const QUELLEN_JE_KAPITEL_MAX = 4;

/** Eine eigene Quellen-Liste prüfen: nur https, kein IP-Literal, kein localhost, ≤ 20, ≤ 4 je Kapitel, Name ≤ 60. Fehler als Satz — nie still gekürzt. */
export function quellenPruefen(roh: unknown): { ok: true; quellen: Quelle[] } | { ok: false; fehler: string; status: 400 | 413 } {
  if (!Array.isArray(roh)) return { ok: false, fehler: 'quellen ist eine Liste.', status: 400 };
  if (roh.length > QUELLEN_MAX) return { ok: false, fehler: `Höchstens ${QUELLEN_MAX} Quellen.`, status: 413 };
  const raus: Quelle[] = [];
  for (const q of roh as Record<string, unknown>[]) {
    if (!q || typeof q !== 'object' || !istKapitelId(q.kapitel)) return { ok: false, fehler: `Jede Quelle braucht ein Kapitel (${KAPITEL_IDS.join(', ')}).`, status: 400 };
    const url = linkSauber(typeof q.url === 'string' ? q.url : '');
    if (!url || !url.startsWith('https://')) return { ok: false, fehler: 'Nur https-Adressen sind als Quelle erlaubt.', status: 400 };
    const host = new URL(url).hostname;
    if (!host.includes('.') || /^[\d.]+$/.test(host) || host.includes(':') || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal'))
      return { ok: false, fehler: `Keine öffentliche Adresse: ${host}`, status: 400 };
    const name = reinerText(typeof q.name === 'string' && q.name.trim() ? q.name : host.replace(/^www\./, ''), 60);
    if (raus.some(x => x.url === url && x.kapitel === q.kapitel)) continue;
    raus.push({ kapitel: q.kapitel, name, url });
  }
  for (const id of KAPITEL_IDS) if (raus.filter(q => q.kapitel === id).length > QUELLEN_JE_KAPITEL_MAX) return { ok: false, fehler: `Höchstens ${QUELLEN_JE_KAPITEL_MAX} Quellen je Kapitel.`, status: 413 };
  return { ok: true, quellen: raus };
}

// ── Kapitel bilden ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface Meldung { titel: string; link: string; zeit: string | null; quelle: string; ort: MeldungsOrt | null }
export type KapitelTon = 'ruhig' | 'achtung';
export interface Kapitel {
  id: KapitelId;
  titel: string;
  /** Höchstens `MELDUNGEN_JE_KAPITEL`, neueste zuerst. */
  meldungen: Meldung[];
  /** Optional: ein Satz aus den Titeln (nur mit KI); sonst steht der erste Titel groß. */
  satz?: string;
  ton: KapitelTon;
}

export const MELDUNGEN_JE_KAPITEL = 4;
/** Älter als das zählt nicht mehr (und wird nicht gespeichert). */
export const MELDUNG_MAX_ALTER_MS = 36 * 3_600_000;

/** Wörter, bei denen die Weltlage „angespannt“ gezeichnet wird (Ton der Bögen/Orte — nie Panik, nur eine wärmere Farbe). */
const ANGESPANNT = ['krieg', 'angriff', 'angriffe', 'rakete', 'raketen', 'drohne', 'drohnen', 'gefecht', 'offensive', 'anschlag', 'beschuss', 'konflikt', 'eskalation', 'tote', 'opfer', 'waffenruhe', 'militär', 'luftangriff'];
export function angespannt(titel: string): boolean {
  const t = ` ${titel.toLowerCase()} `;
  return ANGESPANNT.some(w => { const i = t.indexOf(w); return i > 0 && !/[\p{L}]/u.test(t[i - 1]); });
}

/** Im Stadt-Kapitel: ein Ort der Stadt, der in der Überschrift steht (Platz, Park, Bauwerk) — sonst null. */
function stadtTeilOrt(titel: string): MeldungsOrt | null {
  const s = STAEDTE[0];
  const o = s ? ortImText(s, titel) : null;
  return o ? { id: `${s!.id}-${o.id}`, name: o.name, lat: o.lat, lon: o.lon, kontinent: 'europa' } : null;
}

/** Gleiche Meldung aus zwei Quellen erkennen: Titel normiert (Kleinschreibung, nur Buchstaben/Ziffern). */
/**
 * Blaulicht-Meldung? (20.12., Rundgang: im Stadt-Blick stand morgens eine Mord-Meldung neben den Sehenswürdigkeiten.) Für das STADT-Kapitel fallen
 * Gewalt-, Unfall- und Polizeimeldungen weg — die Stadt soll Lust auf die Stadt machen. Welt/Deutschland bleiben ungefiltert (Lage ist gewollt).
 */
export function blaulicht(titel: string): boolean {
  const t = String(titel ?? '');
  // ganze Wörter (sonst träfe „Raub“ das Raubtierhaus) …
  if (/(^|[^\p{L}])(mord|morde|raub|überfall|messer|leiche|schüsse|unfall)(?=$|[^\p{L}])/iu.test(t)) return true;
  // … und eindeutige Wortanfänge.
  return /(^|[^\p{L}])(ermordet|mordfall|totschlag|getötet|tötung|tot aufgefunden|messerangriff|messerattacke|erstochen|erschossen|vergewaltig|missbrauch|festgenommen|festnahme|raubüberfall|verunglückt|tödlich|vermisst|unfallflucht)/iu.test(t);
}

const titelSchluessel = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 90);

/**
 * Aus den gelesenen Feeds je Kapitel die Meldungen machen: nur die letzten 36 h (ohne Zeit zählt der Abruf), doppelte Links/Titel raus, neueste zuerst,
 * höchstens vier, Ort je Meldung aus dem Titel (sonst der Ort des Kapitels). Ein Kapitel ohne Meldung fehlt — es wird nie etwas erfunden.
 */
export function kapitelBilden(gelesen: readonly { quelle: Quelle; eintraege: readonly FeedEintrag[] }[], jetzt = Date.now()): Kapitel[] {
  const raus: Kapitel[] = [];
  const linksGesehen = new Set<string>();
  for (const art of KAPITEL) {
    const kandidaten: Meldung[] = [];
    const titelGesehen = new Set<string>();
    for (const g of gelesen.filter(x => x.quelle.kapitel === art.id)) {
      for (const e of g.eintraege) {
        const ms = e.zeit ? Date.parse(e.zeit) : jetzt;
        if (!Number.isFinite(ms) || jetzt - ms > MELDUNG_MAX_ALTER_MS) continue;
        if (art.id === 'stadt' && blaulicht(e.titel)) continue;
        const s = titelSchluessel(e.titel);
        if (!s || titelGesehen.has(s) || linksGesehen.has(e.link)) continue;
        titelGesehen.add(s);
        kandidaten.push({ titel: e.titel, link: e.link, zeit: e.zeit, quelle: g.quelle.name, ort: (art.id === 'stadt' ? stadtTeilOrt(e.titel) : null) ?? ortAusText(e.titel) ?? stadtOrt(art.heimat) });
      }
    }
    kandidaten.sort((a, b) => (b.zeit ?? '').localeCompare(a.zeit ?? ''));
    const meldungen = kandidaten.slice(0, MELDUNGEN_JE_KAPITEL); // Auswahl der Anzeige — der Bestand selbst wird je Abruf neu gebildet, nie gekürzt
    if (!meldungen.length) continue;
    for (const m of meldungen) linksGesehen.add(m.link);
    raus.push({ id: art.id, titel: art.titel, meldungen, ton: art.id === 'welt' && meldungen.some(m => angespannt(m.titel)) ? 'achtung' : 'ruhig' });
  }
  return raus;
}

// ── Auf der Erde ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface KapitelWelt {
  /** Mittelpunkt des Blicks [Breite, Länge] und halber Winkel (Grad), der ins Bild passen soll. */
  mitte: [number, number];
  weite: number;
  orte: { id: string; lat: number; lon: number; ton: KapitelTon; puls: boolean }[];
  boegen: { von: [number, number]; nach: [number, number]; ton: KapitelTon }[];
  /** Der Ort der ersten Meldung (pulsiert). */
  haupt: { name: string; lat: number; lon: number } | null;
}

/** Winkelabstand zweier Orte in Grad (Großkreis). */
function abstandGrad(a: [number, number], b: [number, number]): number {
  const r = Math.PI / 180, [p1, l1] = [a[0] * r, a[1] * r], [p2, l2] = [b[0] * r, b[1] * r];
  const c = Math.sin(p1) * Math.sin(p2) + Math.cos(p1) * Math.cos(p2) * Math.cos(l2 - l1);
  return Math.acos(Math.min(1, Math.max(-1, c))) / r;
}

/** Wohin die Erde dreht, welche Orte leuchten (der erste pulsiert) und welche ruhigen Bögen vom Hauptort zu den anderen gehen. */
export function kapitelWelt(k: Pick<Kapitel, 'id' | 'meldungen' | 'ton'>): KapitelWelt {
  const art = kapitelArt(k.id);
  const orte: KapitelWelt['orte'] = [];
  for (const m of k.meldungen) {
    if (!m.ort || orte.some(o => o.id === m.ort!.id)) continue;
    orte.push({ id: m.ort.id, lat: m.ort.lat, lon: m.ort.lon, ton: k.ton, puls: orte.length === 0 });
  }
  const haupt = orte[0] ? { name: k.meldungen.find(m => m.ort?.id === orte[0].id)?.ort?.name ?? '', lat: orte[0].lat, lon: orte[0].lon } : null;
  const boegen = orte.slice(1, 4).map(o => ({ von: [orte[0].lat, orte[0].lon] as [number, number], nach: [o.lat, o.lon] as [number, number], ton: k.ton }));
  const g = weltGegend(art.gegend) ?? weltGegend('welt')!;
  if (!haupt) return { mitte: [g.lat, g.lon], weite: g.weite, orte, boegen, haupt };
  // Weite: so, dass alle Orte ins Bild passen — mindestens die Gegend des Kapitels (Deutschland eng), höchstens die halbe Kugel.
  const weitester = orte.reduce((m, o) => Math.max(m, abstandGrad([haupt.lat, haupt.lon], [o.lat, o.lon])), 0);
  if (k.id === 'stadt') return { mitte: [haupt.lat, haupt.lon], weite: 4, orte, boegen: [], haupt };
  const weite = Math.min(80, Math.max(k.id === 'deutschland' ? 9 : 18, weitester * 0.75 + 8, art.id === 'welt' || art.id === 'tech' ? 0 : g.weite * 0.8));
  return { mitte: [haupt.lat, haupt.lon], weite, orte, boegen, haupt };
}

/** Der Satz, wenn kein Modell zusammenfasst: der neueste Titel (fremder Text — nur Anzeige). */
export const kapitelKopf = (k: Pick<Kapitel, 'satz' | 'meldungen'>): string => k.satz || k.meldungen[0]?.titel || '';

// ── Reihenfolge des Briefings (19.12., Bewertung „Dein Tag zuerst“) ────────────────────────────────────────────────────────────────────
// Im Business steht „Dein Tag“ VOR den Weltkapiteln: erst die eigene Lage (Termine, Top 3, was hängt), dann die Welt. In Privat gibt es kein
// „Dein Tag“ (das Tages-Briefing ist Business) — dort nur die Welt. Ohne Meldungen steht an der Stelle der Welt der ehrliche Leerzustand.

export type BriefingModus = 'business' | 'privat';

/** Die Schritte in der Reihenfolge, in der sie laufen. `tag` nur im Business — und dann immer als Erstes. (rein) */
export function briefingFolge<T>(modus: BriefingModus, teile: { tag: T; welt: readonly T[]; leer: T; stadt?: T | null }): T[] {
  return [...(modus === 'business' ? [teile.tag] : []), ...(teile.welt.length ? teile.welt : [teile.leer]), ...(teile.stadt ? [teile.stadt] : [])];
}

/** Die Kopfzeile des Briefings je Modus — sagt, was zuerst kommt. */
export const BRIEFING_KOPF: Readonly<Record<BriefingModus, string>> = { business: 'Erst dein Tag, dann die Welt', privat: 'Die Welt am Morgen' };
