'use client';

// ─── Vision Control an/aus — je Gerät (13.12., MANNI_PLAN.md › E5) ─────────────────────────────────────────────────────────────────────
// Ein Merker im Browser (`make-mission`), kein Bestand: Vision Control ist eine Bedienart des Rahmens, keine Einstellung der Person.
// Der Zustand steht als `data-mission="an"` am <html>; die Regeln in app/globals.css blenden dann Leiste und Chat-Kugel aus und zeigen
// links Manni, rechts Plan & Freigaben (erst ab Rechnerbreite — am Handy bleibt alles, wie es ist).
// Nur Business (13.12., Kevin: „MAKE OS wird zum digitalen CEO … nichts, was privat ist“): im Privat-Bereich ist Vision Control aus —
// der Merker bleibt, gilt aber erst wieder, wenn der Kopf-Schalter auf Business steht (`wirksam`).

import { useCallback, useEffect, useState } from 'react';
import { useSpace } from '@/hooks/useSpace';
import { imFenster } from './fenster';

const MERKER = 'make-mission';
const EREIGNIS = 'make-mission';

function lesen(): boolean {
  try { return localStorage.getItem(MERKER) === 'an'; } catch { return false; }
}

let bereichBusiness = true;
function anwenden(an: boolean) {
  an = an && bereichBusiness;
  if (typeof document === 'undefined') return;
  // Eingebettet in ein Fenster der Bühne (13.12., B2): nur die Seite selbst — ohne Leiste, Kopf und Manni (app/globals.css › Fenster).
  if (imFenster()) { document.documentElement.dataset.fenster = 'an'; delete document.documentElement.dataset.mission; return; }
  if (an) document.documentElement.dataset.mission = 'an';
  else delete document.documentElement.dataset.mission;
}

/** Schaltet Vision Control von überall (Kopf, Seite /os/manni, Tastenkürzel). */
export function missionSetzen(an: boolean) {
  try { if (an) localStorage.setItem(MERKER, 'an'); else localStorage.removeItem(MERKER); } catch { /* privater Modus: nur für diese Seite */ }
  anwenden(an);
  window.dispatchEvent(new CustomEvent(EREIGNIS, { detail: an }));
}

/**
 * Ist Vision Control gerade SICHTBAR an (Merker an, Business, Rechnerbreite wie in app/globals.css)? Dann nimmt das Dock links „Manni fragen“ an, und
 * das schwebende Chat-Fenster (per CSS verborgen) ignoriert es (Prüfung 18.12.). Am Handy bleibt der Chat zuständig.
 */
export function missionSichtbar(): boolean {
  if (typeof document === 'undefined' || document.documentElement.dataset.mission !== 'an') return false;
  try { return window.matchMedia('(min-width: 1024px)').matches; } catch { return true; }
}

/** Vision Control ist nur im Business-Bereich möglich (der digitale CEO sieht nie Privates). */
export function missionMoeglich(wahl: string): boolean { return wahl === 'business'; }

export function useMission(): { an: boolean; moeglich: boolean; setzen: (an: boolean) => void; umschalten: () => void } {
  const { wahl } = useSpace();
  const moeglich = missionMoeglich(wahl);
  const [an, setAn] = useState(false);
  useEffect(() => { bereichBusiness = moeglich; anwenden(lesen()); }, [moeglich]);
  useEffect(() => {
    const jetzt = lesen();
    setAn(jetzt); anwenden(jetzt);
    const hoer = (e: Event) => setAn(!!(e as CustomEvent<boolean>).detail);
    const speicher = (e: StorageEvent) => { if (e.key === MERKER) { const w = lesen(); setAn(w); anwenden(w); } };
    window.addEventListener(EREIGNIS, hoer);
    window.addEventListener('storage', speicher);
    return () => { window.removeEventListener(EREIGNIS, hoer); window.removeEventListener('storage', speicher); };
  }, []);
  const setzen = useCallback((w: boolean) => missionSetzen(w), []);
  const umschalten = useCallback(() => missionSetzen(!lesen()), []);
  return { an: an && moeglich && !imFenster(), moeglich, setzen, umschalten };
}

/**
 * Ist Vision Control gerade SICHTBAR an — als Hook (Audit 18.12.)? An, Business UND Rechnerbreite (≥ 1024 px, wie app/globals.css). Dann braucht es das
 * schwebende Chat-Fenster nicht: es wird gar nicht erst gebaut (`ManniPanelAusserMission`) statt nur per CSS versteckt (Tempo). Am Handy bleibt es.
 */
export function useMissionSichtbar(): boolean {
  const { an } = useMission();
  const [breit, setBreit] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const lesen = () => setBreit(mq.matches);
    lesen();
    mq.addEventListener('change', lesen);
    return () => mq.removeEventListener('change', lesen);
  }, []);
  return an && breit;
}
