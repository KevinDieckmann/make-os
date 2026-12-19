// ─── Vision Control › die neue Hülle: die Regeln (18.12., Paket F3b; VISION_CONTROL_BAU.md › 1.4) — rein, Browser UND Server ──────────────
// Was die Hülle zeichnet, entscheidet sie nie selbst — sie liest den Server (Abläufe, Instrumente, Freigaben) und rechnet hier nur die Darstellung:
//   · Lage der Hülle: Ruhe (Manni groß in der Mitte, die Erde dahinter) oder offen (Manni links im Gespräch, die Bühne in der Mitte).
//   · Die Schritt-Leiste: welcher Ablauf vorn steht, wie ein Schritt aussieht und was ein Klick tut — nur aus dem Zustand des Servers.
//   · Die eine wichtige Zahl beim Start (Antwort zuerst): aus den Instrumenten, die es schon gibt — hier wird nichts neu gerechnet.
//   · Der Gruß nach der Berliner Uhrzeit, die Zustände des Licht-Manni aus den Zuständen der Figur, die Lage der Erde je Lage der Hülle.
// Keine Namen, keine Beträge, keine Texte Dritter: Titel und Zahlen kommen fertig vom Server.

import type { Ablauf, AblaufSchritt, SchrittZustand } from '@/lib/ablauf/typen';
import type { MissionModus } from './modus';
import type { Instrument, InstrumentTon } from './instrumente';
import type { PrivatInstrument } from './instrumente-privat';
import type { FigurZustand } from './figur-zeichnung';

// ── Lage der Hülle ─────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type HuellenLage = 'ruhe' | 'offen';
/** Ruhe = die Startseite von Vision Control ohne Raster. Jede andere Seite (oder ein Raster aus mehreren Ansichten) ist „offen“. */
export function huellenLage(pfad: string | null | undefined, fensterZahl: number, ansicht?: string | null): HuellenLage {
  // Die Ansicht Brain (18.12.) ist eine offene Bühne: Manni gleitet ins Gespräch, die Kugel bzw. das Netz steht in der Mitte.
  if (ansicht === VISION_ANSICHT_BRAIN) return 'offen';
  return (pfad ?? '').replace(/\/+$/, '') === '/os/manni' && fensterZahl < 2 ? 'ruhe' : 'offen';
}

/** Die Ansichten von Vision Control neben der Ruhe (`?ansicht=`) — KEIN Modus: Brain gibt es in Business und Privat, jeweils nur mit dessen Inhalten. */
export const VISION_ANSICHT_BRAIN = 'brain';
export const istBrainAnsicht = (ansicht: string | null | undefined): boolean => ansicht === VISION_ANSICHT_BRAIN;

// ── Gruß ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Stunde in Berlin (0–23) — „heute“ und die Tageszeit sind immer die Berliner. */
export function berlinerStunde(d: Date = new Date()): number {
  const h = Number(new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).format(d));
  return Number.isFinite(h) ? h % 24 : d.getHours();
}
export function grussFuer(stunde: number): string {
  if (stunde >= 5 && stunde < 11) return 'Guten Morgen.';
  if (stunde >= 11 && stunde < 18) return 'Guten Tag.';
  return 'Guten Abend.';
}
/** „Freitag, 18. Dezember“ — Berliner Tag. */
export function datumZeile(d: Date = new Date()): string {
  return new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' }).format(d);
}

// ── Die eine wichtige Zahl ────────────────────────────────────────────────────────────────────────────────────────────────────────
export interface WichtigeZahl { id: string; titel: string; anzeige: string; ton: InstrumentTon; href: string; /** Warum gerade diese Zahl (fester Satz). */ warum: string }
type InstrumentWie = Pick<Instrument, 'titel' | 'anzeige' | 'ton' | 'href'> & { id: string };

/** Zuerst, was brennt (rot), sonst die Leitzahl des Modus (Business: Nordstern, Privat: Privat-Score), sonst die erste vorhandene Zahl. */
const LEITZAHL: Record<MissionModus, readonly string[]> = {
  business: ['nordstern', 'mrr', 'pipeline', 'runway', 'ueberfaellig'],
  privat: ['privat-score', 'routinen', 'haushalt', 'familie', 'erholung'],
};
export function wichtigeZahl(modus: MissionModus, liste: readonly (Instrument | PrivatInstrument | InstrumentWie)[] | null | undefined): WichtigeZahl | null {
  const da = (liste ?? []).filter((i): i is InstrumentWie & { anzeige: string } => typeof i?.anzeige === 'string' && i.anzeige.length > 0);
  if (!da.length) return null;
  const rot = da.find(i => i.ton === 'rot');
  if (rot) return { id: rot.id, titel: rot.titel, anzeige: rot.anzeige, ton: rot.ton, href: rot.href, warum: 'Das braucht heute zuerst deinen Blick.' };
  for (const id of LEITZAHL[modus]) {
    const i = da.find(x => x.id === id);
    if (i) return { id: i.id, titel: i.titel, anzeige: i.anzeige, ton: i.ton, href: i.href, warum: modus === 'business' ? 'Daran misst sich das Jahr.' : 'So steht es um dich und euch.' };
  }
  const i = da[0];
  return { id: i.id, titel: i.titel, anzeige: i.anzeige, ton: i.ton, href: i.href, warum: '' };
}

// ── Schritt-Leiste ────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Der Ablauf vorn in der Leiste: der zuletzt bewegte laufende (wartet zählt als laufend). Ohne laufenden: keiner. */
export function aktiverAblauf<A extends Pick<Ablauf, 'zustand' | 'geaendert'>>(laufend: readonly A[] | null | undefined): A | null {
  const l = (laufend ?? []).filter(a => a.zustand === 'laeuft' || a.zustand === 'wartet');
  if (!l.length) return null;
  return [...l].sort((a, b) => (a.geaendert < b.geaendert ? 1 : a.geaendert > b.geaendert ? -1 : 0))[0];
}

export function fortschritt(a: Pick<Ablauf, 'schritte'>): { fertig: number; gesamt: number; anteil: number } {
  const gesamt = a.schritte.length;
  const fertig = a.schritte.filter(s => s.zustand === 'fertig' || s.zustand === 'uebersprungen').length;
  return { fertig, gesamt, anteil: gesamt ? fertig / gesamt : 0 };
}

export type SchrittTon = 'fertig' | 'aktiv' | 'ja' | 'leise' | 'fehler';
export type SchrittKlick = { art: 'buehne'; schritt: string } | { art: 'freigabe'; vorschlagId: string } | null;
export interface SchrittBild {
  id: string;
  nummer: number;
  titel: string;
  zusatz: string;
  ton: SchrittTon;
  /** Zeichen im Kreis: ✓ · Nummer · ! · – */
  zeichen: string;
  /** Für Vorleser: „Schritt 3 von 6, läuft: Akte lesen“. */
  vorlesen: string;
  /** Was ein Klick tut — `wartet_ja` zeigt auf die Freigabe-Karte, ein Ziel öffnet den Datensatz auf der Bühne, sonst nichts. */
  klick: SchrittKlick;
  /** Die Linie zum nächsten Schritt ist schon „gegangen“. */
  linieFertig: boolean;
  /** Was in diesem Schritt zu erreichen ist (aus `anzeige`, eigene Worte) — leer, wenn die Art keins nennt. */
  auftrag: string;
}

export const SCHRITT_WORT: Record<SchrittZustand, string> = {
  offen: 'kommt noch', laeuft: 'läuft', wartet_ja: 'wartet auf dein Ja', fertig: 'erledigt', uebersprungen: 'übersprungen', fehler: 'ging nicht',
};
const TON: Record<SchrittZustand, SchrittTon> = { offen: 'leise', laeuft: 'aktiv', wartet_ja: 'ja', fertig: 'fertig', uebersprungen: 'leise', fehler: 'fehler' };

export function schrittBild(s: AblaufSchritt, index: number, gesamt: number): SchrittBild {
  const nummer = index + 1;
  const zeichen = s.zustand === 'fertig' ? '✓' : s.zustand === 'fehler' ? '!' : s.zustand === 'uebersprungen' ? '–' : String(nummer);
  const klick: SchrittKlick = s.zustand === 'wartet_ja' && s.vorschlagId ? { art: 'freigabe', vorschlagId: s.vorschlagId }
    : s.ziel && typeof s.ziel.seite === 'string' && s.ziel.seite ? { art: 'buehne', schritt: s.id } : null;
  const zusatz = s.zustand === 'wartet_ja' ? 'Dein Ja' : (s.zusatz ?? '');
  return {
    id: s.id, nummer, titel: s.titel, zusatz, ton: TON[s.zustand] ?? 'leise', zeichen, klick,
    vorlesen: `Schritt ${nummer} von ${gesamt}, ${SCHRITT_WORT[s.zustand] ?? s.zustand}: ${s.titel}`,
    linieFertig: s.zustand === 'fertig' || s.zustand === 'uebersprungen',
    auftrag: (s.auftrag ?? '').slice(0, 240),
  };
}
export const schrittBilder = (a: Pick<Ablauf, 'schritte'>): SchrittBild[] => a.schritte.map((s, i) => schrittBild(s, i, a.schritte.length));

/** Der Schritt, auf den der Lichtstrom zeigt: der erste, der läuft oder auf ein Ja wartet. */
export function schrittImFokus(a: Pick<Ablauf, 'schritte'>): string | null {
  return a.schritte.find(s => s.zustand === 'laeuft' || s.zustand === 'wartet_ja')?.id ?? null;
}

// ── Licht-Manni ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Zustand der Figur → Regler des Lichts (0…1). „hoert“ ist ein leises Schimmern, „freut“ ein kurzes Aufleuchten, „fehler“ eine warme Tönung. */
export function lichtRegler(z: FigurZustand): { sprech: number; denkt: number; fehler: number } {
  switch (z) {
    case 'spricht': return { sprech: 1, denkt: 0, fehler: 0 };
    case 'denkt': return { sprech: 0, denkt: 1, fehler: 0 };
    case 'hoert': return { sprech: 0.32, denkt: 0, fehler: 0 };
    case 'freut': return { sprech: 0.55, denkt: 0, fehler: 0 };
    case 'fehler': return { sprech: 0, denkt: 0, fehler: 1 };
    default: return { sprech: 0, denkt: 0, fehler: 0 };
  }
}
/** Ein Regler nähert sich seinem Ziel weich an (unabhängig von der Bildrate; `tau` in Sekunden). */
export const naehern = (ist: number, ziel: number, dt: number, tau = 0.35): number => ziel + (ist - ziel) * Math.exp(-Math.max(0, dt) / Math.max(1e-3, tau));

/** Seitenlänge der Leinwand in Gerätepunkten: Fläche × Pixeldichte (≤ 3 — bis 4K scharf), höchstens 2048. */
export function lichtKante(cssKante: number, dpr: number): number {
  const d = Math.min(3, Math.max(1, Number.isFinite(dpr) ? dpr : 1));
  return Math.max(2, Math.min(2048, Math.round(cssKante * d)));
}

// ── Erde hinter der Hülle ─────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Wo die Erde steht: in Ruhe hinter Manni in der Mitte, offen groß und angeschnitten unten links (ruhiger Grund unter dem Gespräch). */
export function erdBlick(lage: HuellenLage, modus: MissionModus, f: { breite: number; hoehe: number; mitteX: number }): { lon: number; lat: number; radius: number; x: number; y: number; alpha: number } {
  const b = Math.max(1, f.breite), h = Math.max(1, f.hoehe);
  const lon = modus === 'privat' ? 11 : -18, lat = modus === 'privat' ? 47 : 30;
  if (lage === 'ruhe') return { lon, lat, radius: Math.min(b, h) * 0.3, x: f.mitteX, y: h * 0.38, alpha: 1 };
  return { lon: lon + 18, lat: lat + 6, radius: h * 0.95, x: b * 0.3, y: h * 1.22, alpha: 0.85 };
}

// ─── Bilanz eines beendeten Vertriebs-Ablaufs (Prüf-Schleife 19.12.) ──────────────────────────────────────────────────────────────────
// Die Arten legen beim Abschluss `daten.bilanz` ab (nur Zahlen und Kennungen, lib/ablauf/arten/*). Hier wird daraus EIN Bild: eine Zeile
// „Ziel erreicht / nicht erreicht“, höchstens vier Zahlen mit Wort und die Zahl „für morgen“ — ohne Kennungen, ohne Namen. Rechnet nicht neu.

export interface BilanzBild {
  /** null = die Art hat kein Ziel (z. B. Follow-up-Runde). */
  zielErreicht: boolean | null;
  satz: string;
  zahlen: { wort: string; wert: string }[];
  /** Wie viele Einträge morgen wieder dran sind (Summe der Listen unter `morgen`). */
  morgen: number;
}

const zahl = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const liste = (v: unknown): number => (Array.isArray(v) ? v.length : zahl(v) ?? 0);

export function bilanzBild(a: Pick<Ablauf, 'art' | 'daten'>): BilanzBild | null {
  const b = a.daten?.bilanz;
  if (!b || typeof b !== 'object') return null;
  const r = b as Record<string, unknown>;
  const morgenRoh = r.morgen && typeof r.morgen === 'object' ? (r.morgen as Record<string, unknown>) : {};
  const morgen = Object.values(morgenRoh).reduce<number>((s, v) => s + liste(v), 0);
  const z = (wort: string, v: unknown, ziel?: unknown) => { const n = zahl(v); if (n === null) return null; const zz = zahl(ziel); return { wort, wert: zz !== null ? `${n} / ${zz}` : String(n) }; };
  const nicht = <T,>(x: T | null): x is T => x !== null;

  if (a.art === 'power-hour') {
    const ziel = (r.ziel ?? {}) as Record<string, unknown>;
    const erreicht = r.gespraecheErreicht === true && r.termineErreicht === true;
    return { zielErreicht: erreicht, satz: erreicht ? 'Ziel erreicht' : 'Ziel nicht erreicht', morgen,
      zahlen: [z('Gespräche', r.gespraeche, ziel.gespraeche), z('Termine', r.termine, ziel.termine), z('Rückrufe', r.rueckrufe), z('Absagen', r.absagen)].filter(nicht) };
  }
  if (a.art === 'followup-runde') {
    return { zielErreicht: null, satz: `${zahl(r.erledigt) ?? 0} von ${zahl(r.followups) ?? 0} erledigt`, morgen,
      zahlen: [z('Erledigt', r.erledigt), z('Verschoben', r.verschoben), z('Entwürfe', r.entwuerfe), z('Offen', r.offen)].filter(nicht) };
  }
  if (a.art === 'pipeline-review') {
    const offen = zahl(r.offen) ?? 0;
    return { zielErreicht: offen === 0, satz: offen === 0 ? 'Alle Deals durchgesehen' : `${offen} Deals nicht durchgesehen`, morgen,
      zahlen: [z('Deals', r.deals), z('Nächster Schritt', r.naechster), z('Stufe', r.stufe), z('Gewonnen', r.gewonnen)].filter(nicht) };
  }
  if (a.art === 'qualifizierung-runde') {
    return { zielErreicht: null, satz: `${zahl(r.qualifiziert) ?? 0} von ${zahl(r.leads) ?? 0} qualifiziert`, morgen,
      zahlen: [z('Qualifiziert', r.qualifiziert), z('Beantwortet', r.beantwortet), z('Geparkt', r.geparkt), z('Raus', r.raus)].filter(nicht) };
  }
  return { zielErreicht: null, satz: 'Abgeschlossen', morgen, zahlen: [] };
}

// ── Eingabefeld im Gespräch (19.12.): wächst mit dem Text, bis acht Zeilen — danach rollt es in sich ───────────────────────────────────────────
export const FELD_ZEILEN_MIN = 2;
export const FELD_ZEILEN_MAX = 8;
/**
 * Höhe des Feldes aus der Höhe seines Inhalts (rein): `inhalt` = scrollHeight (Text + Polster), `zeile` = Zeilenhöhe, `polster` = oben + unten,
 * `rahmen` = Randstärke oben + unten (das Feld misst mit Rand). Nie kleiner als zwei, nie größer als acht Zeilen; `rollt` = der Text ist länger.
 */
export function feldHoehe(m: { inhalt: number; zeile: number; polster: number; rahmen: number }): { hoehe: number; rollt: boolean } {
  const zeile = m.zeile > 0 ? m.zeile : 22;
  const min = Math.ceil(zeile * FELD_ZEILEN_MIN + m.polster + m.rahmen);
  const max = Math.ceil(zeile * FELD_ZEILEN_MAX + m.polster + m.rahmen);
  const soll = Math.ceil(m.inhalt + m.rahmen);
  return { hoehe: Math.max(min, Math.min(soll, max)), rollt: soll > max };
}
