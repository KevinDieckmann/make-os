'use client';

// ─── Vision Control › „Klarer Bildschirm“ — die Steuerung im Browser (19.12. spät) ────────────────────────────────────────────────────
// Ein kleiner Merker im Tab (kein Bestand): die Ansicht je Gerät (`make-vision-ansicht`, Vorgabe „klar“), welche Tafel die Person geöffnet hat,
// ob der Ablauf ausgeklappt ist — und was die Bausteine melden (Dock: tippt/hört/antwortet/Karte; Schritt-Leiste: Ablauf läuft; rechts: Zahlen).
// `useKlarSteuerung()` (einmal, in der VisionHuelle) rechnet daraus mit der REINEN Regel `klarBild` (klar-zustand.ts) das Bild und setzt es als
// Merkmale am <html>: `data-vision-ansicht="klar"`, `data-klar-blase`, `data-klar-tafel`, `data-klar-ablauf`, `data-klar-ruht`. Die Regeln dazu
// stehen in app/globals.css › „Vision Control · Klarer Bildschirm“ — die Bausteine selbst bleiben geladen (nichts wird abgebaut).

import { useEffect, useState, useSyncExternalStore } from 'react';
import { ANSICHT_VORGABE, istAnsicht, klarBild, klarTaste, naechsterBlick, type KlarBild, type KlarTafel, type VisionAnsicht } from './klar-zustand';
import { bewegungMelden } from '@/lib/make-one/bewegungs-takt';
import { BUEHNE_DAUER_MS } from './buehne-staffel';

const MERKER = 'make-vision-ansicht';

export interface KlarMeldung {
  tippt: boolean; hoert: boolean; antwortet: boolean; offeneKarte: boolean; gespraechFrisch: boolean; gespraechsModus: boolean; bild: boolean;
  ablauf: boolean;
  wartet: number; kritisch: number; laeuft: number;
}

interface Stand extends KlarMeldung {
  ansicht: VisionAnsicht;
  tafel: KlarTafel | null;
  ablaufOffen: boolean;
  letzteRegung: number;
}

const START: Stand = {
  ansicht: ANSICHT_VORGABE, tafel: null, ablaufOffen: false, letzteRegung: 0,
  tippt: false, hoert: false, antwortet: false, offeneKarte: false, gespraechFrisch: false, gespraechsModus: false, bild: false, ablauf: false, wartet: 0, kritisch: 0, laeuft: 0,
};
let stand: Stand = START;
const hoerer = new Set<() => void>();
const melden = () => { for (const h of hoerer) h(); };
const jetzt = () => Date.now();

function setze(teil: Partial<Stand>): void {
  let anders = false;
  for (const k of Object.keys(teil) as (keyof Stand)[]) if (stand[k] !== teil[k]) { anders = true; break; }
  if (!anders) return;
  stand = { ...stand, ...teil };
  melden();
}

/** Ansicht des Geräts lesen (Merker im Browser; ohne Speicher die Vorgabe). */
export function ansichtLesen(): VisionAnsicht {
  try { const w = localStorage.getItem(MERKER); return istAnsicht(w) ? w : ANSICHT_VORGABE; } catch { return ANSICHT_VORGABE; }
}

/** Ansicht je Gerät setzen: „klar“ oder „alles“ (die frühere Spaltenansicht). */
export function ansichtSetzen(a: VisionAnsicht): void {
  try { if (a === ANSICHT_VORGABE) localStorage.removeItem(MERKER); else localStorage.setItem(MERKER, a); } catch { /* privater Modus: nur dieser Tab */ }
  setze({ ansicht: a, tafel: null });
}

/** Bausteine melden ihren Teil (nur geänderte Werte lösen etwas aus). Eine neue Antwort zählt als Regung. */
export function klarMelden(teil: Partial<KlarMeldung>, regung = false): void {
  setze(regung ? { ...teil, letzteRegung: jetzt() } : teil);
}

/** Eine Regung (Maus, Taste, neue Antwort) — Tafeln bleiben noch `RUHE_MS` stehen. */
export function klarRegung(): void { stand = { ...stand, letzteRegung: jetzt() }; melden(); }

/** Tafel öffnen/schließen (Symbol oben, Taste G, Esc). Dieselbe Tafel noch einmal = zu. */
export function tafelUmschalten(t: KlarTafel | null): void {
  const neu = t && stand.tafel === t ? null : t;
  if (neu) bewegungMelden(BUEHNE_DAUER_MS);
  setze({ tafel: neu, letzteRegung: jetzt() });
}

export function ablaufAufklappen(offen: boolean): void { setze({ ablaufOffen: offen, letzteRegung: jetzt() }); }

const lesen = () => stand;
const abo = (f: () => void) => { hoerer.add(f); return () => { hoerer.delete(f); }; };

/** Der Stand im Tab (für Symbole und Schalter). */
export function useKlarStand(): Stand {
  return useSyncExternalStore(abo, lesen, () => START);
}

/** Ist die klare Ansicht gerade wirksam (Merkmal am <html>)? */
export function klarWirksam(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.visionAnsicht === 'klar';
}

/** Das Eingabefeld des Docks fokussieren (Taste „/“, ⌘J tut es im Dock selbst). */
export function feldFokussieren(): void {
  const f = document.querySelector<HTMLTextAreaElement>('.mission-dock .manni-eingabe textarea');
  f?.focus();
}

const MERKMALE = ['visionAnsicht', 'klarBlase', 'klarTafel', 'klarAblauf', 'klarRuht', 'klarKritisch', 'klarStimme'] as const;

/** Einmal im Rahmen (VisionHuelle): rechnet das Bild, setzt die Merkmale, hört auf Regungen und Tasten. `aktiv` = Vision Control an, Rechner, kein Handy-Vollbild. */
export function useKlarSteuerung(aktiv: boolean): KlarBild | null {
  const s = useKlarStand();
  const [, neu] = useState(0);
  // Ansicht aus dem Merker beim ersten Bild (und wenn ein anderer Tab sie ändert).
  useEffect(() => {
    setze({ ansicht: ansichtLesen() });
    const speicher = (e: StorageEvent) => { if (e.key === MERKER) setze({ ansicht: ansichtLesen() }); };
    window.addEventListener('storage', speicher);
    return () => window.removeEventListener('storage', speicher);
  }, []);
  const bild = aktiv ? klarBild({ ...s, rechner: true, jetzt: jetzt() }) : null;
  // Merkmale am <html>.
  useEffect(() => {
    const h = document.documentElement.dataset;
    const weg = () => { for (const m of MERKMALE) delete h[m]; };
    if (!bild || !bild.klar) { weg(); return; }
    h.visionAnsicht = 'klar';
    if (bild.blase) h.klarBlase = 'an'; else delete h.klarBlase;
    if (bild.tafel) h.klarTafel = bild.tafel; else delete h.klarTafel;
    if (bild.ablauf !== 'aus') h.klarAblauf = bild.ablauf; else delete h.klarAblauf;
    if (bild.ruht) h.klarRuht = 'an'; else delete h.klarRuht;
    if (bild.kritischPunkt) h.klarKritisch = 'an'; else delete h.klarKritisch;
    if (s.gespraechsModus) h.klarStimme = 'an'; else delete h.klarStimme;
  }, [bild?.klar, bild?.blase, bild?.tafel, bild?.ablauf, bild?.ruht, bild?.kritischPunkt, s.gespraechsModus, bild]);
  useEffect(() => () => { const h = document.documentElement.dataset; for (const m of MERKMALE) delete h[m]; }, []);
  // Zeitgeber: zur Ruhe neu entscheiden.
  const warte = aktiv ? naechsterBlick({ ...s, rechner: true, jetzt: jetzt() }) : null;
  useEffect(() => {
    if (warte === null) return;
    const t = window.setTimeout(() => neu(n => n + 1), warte);
    return () => window.clearTimeout(t);
  }, [warte, s.letzteRegung]);
  // Regungen (gedrosselt) und Tasten — nur in der klaren Ansicht.
  const klar = !!bild?.klar;
  useEffect(() => {
    if (!klar) return;
    let zuletzt = 0;
    const regung = () => { const t = jetzt(); if (t - zuletzt > 400) { zuletzt = t; klarRegung(); } };
    const taste = (e: KeyboardEvent) => {
      const ziel = e.target as HTMLElement | null;
      const imFeld = !!ziel && (ziel.tagName === 'INPUT' || ziel.tagName === 'TEXTAREA' || ziel.tagName === 'SELECT' || ziel.isContentEditable);
      const was = klarTaste({ key: e.key, meta: e.metaKey, ctrl: e.ctrlKey, alt: e.altKey, imFeld, dialog: !!document.querySelector('[role="dialog"][aria-modal="true"]'), tafelOffen: !!stand.tafel });
      regung();
      if (was === 'feld') { e.preventDefault(); feldFokussieren(); }
      else if (was === 'gespraech') { e.preventDefault(); tafelUmschalten('gespraech'); }
      else if (was === 'zu') tafelUmschalten(null);
    };
    // Klick daneben schließt eine offene Tafel (Klicks in Tafeln, Symbolen, Dialogen und der Eingabe zählen nicht).
    const daneben = (e: PointerEvent) => {
      regung();
      if (!stand.tafel) return;
      const ziel = e.target as HTMLElement | null;
      if (ziel?.closest('.mission-dock, .mission-rechts, .klar-symbole, [role="dialog"], .vision-schritte')) return;
      tafelUmschalten(null);
    };
    window.addEventListener('pointermove', regung, { passive: true });
    window.addEventListener('wheel', regung, { passive: true });
    window.addEventListener('keydown', taste);
    window.addEventListener('pointerdown', daneben);
    return () => {
      window.removeEventListener('pointermove', regung); window.removeEventListener('wheel', regung);
      window.removeEventListener('keydown', taste); window.removeEventListener('pointerdown', daneben);
    };
  }, [klar]);
  return bild;
}
