'use client';

// ─── Vision Control › Fenster (13.12., MANNI_PLAN.md › 12, B2) ───────────────────────────────────────────────────────────────────
// Bis zu VIER echte Seiten nebeneinander auf der Bühne. Eine Ansicht = normaler Seitenwechsel (Verlauf, Zurück). Ab der zweiten Ansicht in
// einem Zug (oder per „Daneben öffnen“) zeigt die Bühne ein Raster aus eingebetteten Seiten (`MissionRaster`). Merker je Tab im Sitzungs-
// speicher (`make-fenster`), kein Bestand. Nur eigene Seiten (`/os…`) — eingebettet wird mit `?fenster=1`, die Seite blendet dann Leiste,
// Kopf und Manni aus (`imFenster`, app/globals.css › Fenster).

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

/**
 * Eine Ansicht der Bühne. `rolle`/`mehr` (22.12., A2 Zusammenhänge): die Fenster eines Zusammenhangs — `haupt` (links, im Fokus) und `bezug` (rechts,
 * mit Lichtfaden zum Hauptobjekt); `mehr` = weitere Bezüge, die nicht mehr passen (nur am Hauptfenster). Eine Gruppe darf auch im klaren Bildschirm vier.
 */
export interface Fenster { titel: string; href: string; rolle?: 'haupt' | 'bezug'; mehr?: number; schritt?: FensterSchritt }
/**
 * Welcher Arbeitsschritt dieses Fenster geöffnet hat (23.12., „Woran Manni arbeitet“): Kennung des Zugs + Nummer des Schritts. Nur Darstellung —
 * die Marke „Schritt 2“ am Fenster und der Lichtfaden zum Schritt im Gespräch (components/os/manni/ArbeitsFaden.tsx).
 */
export interface FensterSchritt { lauf: string; nr: number }
/** Nur eine gültige Schritt-Marke (rein). */
export const schrittSauber = (x: unknown): FensterSchritt | null => {
  const o = (x && typeof x === 'object' ? x : {}) as { lauf?: unknown; nr?: unknown };
  return typeof o.lauf === 'string' && /^[a-z0-9-]{1,60}$/i.test(o.lauf) && typeof o.nr === 'number' && Number.isInteger(o.nr) && o.nr >= 1 && o.nr <= 99 ? { lauf: o.lauf, nr: o.nr } : null;
};
/** Ist die Liste ein Zusammenhang (erstes Fenster = Hauptobjekt, dahinter nur Bezüge)? (rein) */
export const istGruppe = (liste: readonly Fenster[]): boolean => liste.length >= 2 && liste[0].rolle === 'haupt' && liste.slice(1).every(f => f.rolle === 'bezug');
/** Nur die Felder, die eine Ansicht tragen darf (rein) — Rolle und Zahl nur in gültiger Form. */
export const fensterSauber = (f: Fenster): Fenster => ({
  titel: String(f.titel ?? '').slice(0, 120), href: f.href,
  ...(f.rolle === 'haupt' || f.rolle === 'bezug' ? { rolle: f.rolle } : {}),
  ...(f.rolle === 'haupt' && typeof f.mehr === 'number' && Number.isInteger(f.mehr) && f.mehr > 0 ? { mehr: Math.min(f.mehr, 999) } : {}),
  ...(schrittSauber(f.schritt) ? { schritt: schrittSauber(f.schritt)! } : {}),
});
export const FENSTER_MAX = 4;
/** Im klaren Bildschirm höchstens zwei Ansichten zugleich (Inhaber 20.12.: „er soll immer nur die wichtigsten Sachen laden“). „Alles offen“: vier. */
export const KLAR_FENSTER_MAX = 2;
const klarAn = (): boolean => typeof document !== 'undefined' && document.documentElement.dataset.visionAnsicht === 'klar';
/** Wie viele Ansichten gerade nebeneinander stehen dürfen. */
export const fensterGrenze = (): number => (klarAn() ? KLAR_FENSTER_MAX : FENSTER_MAX);
const MERKER = 'make-fenster';
const EREIGNIS = 'make-fenster';

const eigen = (href: string) => /^\/os(?:[/?#]|$)/.test(href) && !href.includes('//');

function lesen(): Fenster[] {
  try {
    const roh = JSON.parse(sessionStorage.getItem(MERKER) ?? '[]') as unknown;
    return Array.isArray(roh) ? roh.filter((f): f is Fenster => !!f && typeof f.href === 'string' && typeof f.titel === 'string' && eigen(f.href)).slice(0, FENSTER_MAX).map(fensterSauber) : [];
  } catch { return []; }
}

/** Die Fenster der Bühne setzen (leer = wieder eine einzelne Seite). Doppelte Adressen fallen weg, höchstens vier — die jüngsten bleiben. */
export function fensterSetzen(liste: Fenster[]) {
  const sauber: Fenster[] = [];
  for (const f of liste) if (eigen(f.href) && !sauber.some(x => x.href === f.href)) sauber.push(fensterSauber(f));
  // Ein Zusammenhang (A2) bleibt ganz — bis zu vier auch im klaren Bildschirm; alles andere wie bisher (die jüngsten bleiben).
  const gruppe = istGruppe(sauber);
  const neu = gruppe ? sauber.slice(0, FENSTER_MAX) : sauber.slice(-fensterGrenze()).map(f => ({ titel: f.titel, href: f.href, ...(f.schritt ? { schritt: f.schritt } : {}) }));
  try { if (neu.length) sessionStorage.setItem(MERKER, JSON.stringify(neu)); else sessionStorage.removeItem(MERKER); } catch { /* ohne Speicher: nur dieser Moment */ }
  window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: neu }));
}

/** Eine Ansicht dazulegen — ist noch keine offen, kommt die gerade gezeigte Seite als erstes Fenster mit. */
export function fensterDazu(f: Fenster, aktuell?: Fenster) {
  // Neben einen Zusammenhang gelegt, ist die Liste keine Gruppe mehr (die Rollen fallen in `fensterSetzen` weg).
  const jetzt = lesen();
  fensterSetzen(jetzt.length ? [...jetzt, f] : [...(aktuell ? [aktuell] : []), f]);
}

export function useFenster(): Fenster[] {
  const [liste, setListe] = useState<Fenster[]>([]);
  useEffect(() => {
    setListe(lesen());
    const hoer = (e: Event) => setListe((e as CustomEvent<Fenster[]>).detail ?? lesen());
    window.addEventListener(EREIGNIS, hoer);
    return () => window.removeEventListener(EREIGNIS, hoer);
  }, []);
  return liste;
}

// ── Bühnen-Fassung einer Seite (18.12., VISION_CONTROL_BAU.md › 1.2, Paket F2) ────────────────────────────────────────────────────────────────
// `?fenster=1` = die Seite zeigt NUR ihren Inhalt: ohne Leiste, Kopf, Manni (Dock, Kugel, Panel), Instrumente, Anwesenheit, Glocke, Update-Hinweis.
// Gilt eingebettet (iframe der Bühne) UND direkt geöffnet. Entschieden wird schon beim Bauen der Seite auf dem Server (`useBuehnenFassung` liest die
// Adresse — die Rahmen-Teile stehen gar nicht erst im HTML, also kein Aufblitzen), app/os/layout.tsx hängt daran (components/os/BuehnenFassung.tsx).
// `&rahmen=1` = der einbettende Rahmen trägt den Titel schon → der Titel-Block des Bausteins `Seite` fällt weg (app/globals.css › Fenster).
// Reine Darstellung: die Marke ändert KEIN Recht — jede Seite und jede Route prüft weiter serverseitig (Wächter tests/manni-fenster-fassung.test.ts).

export const FENSTER_PARAMETER = 'fenster';
export const RAHMEN_PARAMETER = 'rahmen';

type Abfrage = { get(name: string): string | null } | null | undefined;
/** Trägt die Adresse die Marke der Bühnen-Fassung? (rein) */
export const fensterMarke = (q: Abfrage): boolean => q?.get(FENSTER_PARAMETER) === '1';
/** Trägt der Rahmen den Titel schon? Nur zusammen mit der Bühnen-Fassung. (rein) */
export const rahmenTraegtTitel = (q: Abfrage): boolean => fensterMarke(q) && q?.get(RAHMEN_PARAMETER) === '1';

/**
 * Die Adresse für die Einbettung (rein): `fenster=1`, und — wenn der Rahmen den Titel zeigt (Vorgabe, so macht es das Raster) — `rahmen=1`.
 * Schon gesetzte Marken werden nicht verdoppelt; der Anker bleibt am Ende.
 */
export const fensterAdresse = (href: string, o: { titelImRahmen?: boolean } = {}) => {
  const [pfad, anker = ''] = href.split('#');
  const [weg, abfrage = ''] = pfad.split('?');
  const q = new URLSearchParams(abfrage);
  q.set(FENSTER_PARAMETER, '1');
  if (o.titelImRahmen === false) q.delete(RAHMEN_PARAMETER); else q.set(RAHMEN_PARAMETER, '1');
  return `${weg}?${q.toString()}${anker ? `#${anker}` : ''}`;
};

const eingebettet = (): boolean => { try { return typeof window !== 'undefined' && window.self !== window.top; } catch { return true; } };
/** Eingebettet bleibt die Fassung bestehen, auch wenn ein Link in der Seite die Marke nicht weiterträgt (je Dokument, nie auf dem Server gesetzt). */
let eingebettetGemerkt: { titelImRahmen: boolean } | null = null;

/** Läuft diese Seite gerade in der Bühnen-Fassung? Die Marke in der Adresse genügt — eingebettet oder direkt geöffnet. */
export function imFenster(): boolean {
  if (typeof window === 'undefined') return false;
  try { return fensterMarke(new URLSearchParams(window.location.search)) || (eingebettet() && !!eingebettetGemerkt); } catch { return true; }
}

/**
 * Die Bühnen-Fassung als Hook — auf dem Server aus der Adresse der Anfrage, im Browser dieselbe Antwort beim ersten Bild (kein Aufblitzen, kein
 * Hydrations-Unterschied). `fassung` = nur Inhalt; `titelImRahmen` = der Rahmen zeigt den Titel schon.
 */
export function useBuehnenFassung(): { fassung: boolean; titelImRahmen: boolean } {
  const q = useSearchParams();
  const marke = fensterMarke(q);
  const titel = rahmenTraegtTitel(q);
  const [gemerkt, setGemerkt] = useState<{ titelImRahmen: boolean } | null>(null);
  useEffect(() => {
    if (marke && eingebettet()) eingebettetGemerkt = { titelImRahmen: titel };
    setGemerkt(eingebettet() ? eingebettetGemerkt : null);
  }, [marke, titel]);
  const fassung = marke || !!gemerkt;
  // Dasselbe Merkmal am <html> (useMission setzt es ebenso): für alles, was außerhalb des Rahmens hängt.
  useEffect(() => {
    const h = document.documentElement;
    if (fassung) h.dataset.fenster = 'an'; else delete h.dataset.fenster;
  }, [fassung]);
  return { fassung, titelImRahmen: marke ? titel : !!gemerkt?.titelImRahmen };
}
