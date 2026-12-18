'use client';

// ─── Vision Control › Fenster (13.12., MANNI_PLAN.md › 12, B2) ───────────────────────────────────────────────────────────────────
// Bis zu VIER echte Seiten nebeneinander auf der Bühne. Eine Ansicht = normaler Seitenwechsel (Verlauf, Zurück). Ab der zweiten Ansicht in
// einem Zug (oder per „Daneben öffnen“) zeigt die Bühne ein Raster aus eingebetteten Seiten (`MissionRaster`). Merker je Tab im Sitzungs-
// speicher (`make-fenster`), kein Bestand. Nur eigene Seiten (`/os…`) — eingebettet wird mit `?fenster=1`, die Seite blendet dann Leiste,
// Kopf und Manni aus (`imFenster`, app/globals.css › Fenster).

import { useEffect, useState } from 'react';

export interface Fenster { titel: string; href: string }
export const FENSTER_MAX = 4;
const MERKER = 'make-fenster';
const EREIGNIS = 'make-fenster';

const eigen = (href: string) => /^\/os(?:[/?#]|$)/.test(href) && !href.includes('//');

function lesen(): Fenster[] {
  try {
    const roh = JSON.parse(sessionStorage.getItem(MERKER) ?? '[]') as unknown;
    return Array.isArray(roh) ? roh.filter((f): f is Fenster => !!f && typeof f.href === 'string' && typeof f.titel === 'string' && eigen(f.href)).slice(0, FENSTER_MAX) : [];
  } catch { return []; }
}

/** Die Fenster der Bühne setzen (leer = wieder eine einzelne Seite). Doppelte Adressen fallen weg, höchstens vier — die jüngsten bleiben. */
export function fensterSetzen(liste: Fenster[]) {
  const sauber: Fenster[] = [];
  for (const f of liste) if (eigen(f.href) && !sauber.some(x => x.href === f.href)) sauber.push({ titel: f.titel.slice(0, 120), href: f.href });
  const neu = sauber.slice(-FENSTER_MAX);
  try { if (neu.length) sessionStorage.setItem(MERKER, JSON.stringify(neu)); else sessionStorage.removeItem(MERKER); } catch { /* ohne Speicher: nur dieser Moment */ }
  window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: neu }));
}

/** Eine Ansicht dazulegen — ist noch keine offen, kommt die gerade gezeigte Seite als erstes Fenster mit. */
export function fensterDazu(f: Fenster, aktuell?: Fenster) {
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

/** Die Adresse für die Einbettung. */
export const fensterAdresse = (href: string) => {
  const [pfad, anker = ''] = href.split('#');
  return `${pfad}${pfad.includes('?') ? '&' : '?'}fenster=1${anker ? `#${anker}` : ''}`;
};

/** Läuft diese Seite eingebettet in einem Fenster der Bühne? */
export function imFenster(): boolean {
  if (typeof window === 'undefined') return false;
  try { return window.self !== window.top && new URLSearchParams(window.location.search).get('fenster') === '1'; } catch { return true; }
}
