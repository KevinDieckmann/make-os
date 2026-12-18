'use client';

// ─── MAKE OS — Stimme ───────────────────────────────────────────────────────
// Kevins Ansage: „und gleichzeitig auch mit ihm sprechen."
//
// Zuhören (14.12.): NICHT mehr über die Spracherkennung des Browsers (Chrome schickte den Ton an Google), sondern über unseren Server —
// das Gerät nimmt auf, `/api/sprache/hoeren` schreibt mit whisper.cpp ab, der Ton wird sofort gelöscht (hooks/useManniOhr.ts, reines Diktat
// ohne Weckwort). Vorlesen bleibt im Browser (SpeechSynthesis), nur mit Stimmen auf dem Gerät. Bei uns wird nichts gespeichert.
//
// Regeln, die hier drinstecken:
//   · Beim Vorlesen wird nichts geschickt — sonst hört Manni sich selbst zu.
//   · Diktat endet von selbst nach einer kurzen Stille; der fertige Satz geht dann als Nachricht raus.
//   · Deutsche Stimme wird gezielt gewählt, nicht dem Zufall überlassen.

import { useCallback, useEffect, useRef, useState } from 'react';
import { nurGeraeteStimmen } from '@/lib/manni/stimme';
import { useManniOhr } from './useManniOhr';

/**
 * Deutsche Stimmen in der Reihenfolge, in der sie sich am wenigsten nach
 * Automat anhören. „Anna" ist die alte macOS-Stimme und klingt blechern —
 * die neueren (Reed, Sandy, Shelley, Flo) sind die modernen Siri-Stimmen und
 * stehen deshalb vorn. Kevin kann die Stimme trotzdem selbst wählen.
 */
const LIEBLINGE = ['reed', 'sandy', 'shelley', 'flo', 'rocko', 'eddy', 'google deutsch', 'petra', 'markus', 'anna'];

export function deutscheStimmen(alle: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  // 14.12. (Manni-Stimme): nur Stimmen auf dem Gerät — eine Netz-Stimme (z. B. „Google Deutsch“) schickte den vorgelesenen Text an einen Dritten.
  const de = nurGeraeteStimmen(alle).filter(v => v.lang?.toLowerCase().startsWith('de'));
  const rang = (v: SpeechSynthesisVoice) => {
    const i = LIEBLINGE.findIndex(n => v.name.toLowerCase().includes(n));
    return i === -1 ? LIEBLINGE.length : i;
  };
  return de.slice().sort((a, b) => rang(a) - rang(b));
}

function besteStimme(alle: SpeechSynthesisVoice[], wunsch?: string): SpeechSynthesisVoice | null {
  const de = deutscheStimmen(alle);
  if (!de.length) return null;
  if (wunsch) {
    const gewaehlt = de.find(v => v.name === wunsch);
    if (gewaehlt) return gewaehlt;
  }
  return de[0];
}

/** Kurzform des Namens: „Reed (Deutsch (Deutschland))" → „Reed". */
export const stimmKurz = (name: string) => name.split('(')[0].trim();

export interface Stimme {
  /** Kann unser Server zuhören (und das Gerät aufnehmen)? */
  kannHoeren: boolean;
  /** Ausgabe im Browser vorhanden? */
  kannSprechen: boolean;
  hoert: boolean;
  spricht: boolean;
  /** Was gerade erkannt wird, noch nicht abgeschickt. */
  teil: string;
  /** Letzter Fehler im Klartext (z. B. Mikrofon verweigert). */
  fehler: string;
  stimmName: string;
  /** Alle deutschen Stimmen des Rechners, beste zuerst. */
  stimmen: { name: string; kurz: string }[];
  waehleStimme(name: string): void;
  hoerZu(): void;
  hoerAuf(): void;
  lies(text: string, danach?: () => void): void;
  schweig(): void;
}

const MERKER_STIMME = 'make-os-zoe-stimmname';

export function useStimme(onSatz: (text: string) => void): Stimme {
  const [kannSprechen, setKannSprechen] = useState(false);
  const [spricht, setSpricht] = useState(false);
  const [stimmName, setStimmName] = useState('');

  const stimme = useRef<SpeechSynthesisVoice | null>(null);
  const danachRef = useRef<(() => void) | null>(null);
  // onSatz kommt aus dem Panel und ändert sich bei jedem Render — über den Ref bleibt das Ohr trotzdem aktuell.
  const satzRef = useRef(onSatz);
  satzRef.current = onSatz;

  // ── Zuhören über unseren Server (reines Diktat, kein Weckwort) ──
  const ohr = useManniOhr({ adresse: '/api/sprache/hoeren', weckwort: false, onSatz: t => satzRef.current(t), pausiert: spricht });
  const kannHoeren = ohr.moeglich === true;
  const hoert = ohr.hoert;
  const teil = ohr.schreibt ? 'Ich schreibe mit …' : '';
  const fehler = ohr.fehler;

  // ── Stimme wählen (Liste kommt bei manchen Browsern verzögert) ──
  const [stimmen, setStimmen] = useState<{ name: string; kurz: string }[]>([]);
  const wunsch = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    setKannSprechen(true);
    try { wunsch.current = localStorage.getItem(MERKER_STIMME) ?? undefined; } catch { /* egal */ }
    const waehle = () => {
      const alle = window.speechSynthesis.getVoices();
      const de = deutscheStimmen(alle);
      setStimmen(de.map(v => ({ name: v.name, kurz: stimmKurz(v.name) })));
      const v = besteStimme(alle, wunsch.current);
      if (v) { stimme.current = v; setStimmName(v.name); }
    };
    waehle();
    window.speechSynthesis.addEventListener('voiceschanged', waehle);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', waehle);
      try { window.speechSynthesis.cancel(); } catch { /* egal */ }
    };
  }, []);

  const waehleStimme = useCallback((name: string) => {
    wunsch.current = name;
    try { localStorage.setItem(MERKER_STIMME, name); } catch { /* egal */ }
    const v = window.speechSynthesis.getVoices().find(x => x.name === name);
    if (v) { stimme.current = v; setStimmName(v.name); }
  }, []);

  const ohrStopp = ohr.stopp, ohrEinmal = ohr.einmal;
  const hoerAuf = useCallback(() => { ohrStopp(); }, [ohrStopp]);

  const schweig = useCallback(() => {
    danachRef.current = null;
    try { window.speechSynthesis.cancel(); } catch { /* egal */ }
    setSpricht(false);
  }, []);

  const hoerZu = useCallback(() => {
    // Nie gleichzeitig reden und hören — sonst diktiert Manni sich selbst.
    schweig();
    ohrEinmal();
  }, [schweig, ohrEinmal]);

  const lies = useCallback((text: string, danach?: () => void) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { danach?.(); return; }
    hoerAuf();
    try { window.speechSynthesis.cancel(); } catch { /* egal */ }
    const sauber = text.trim();
    if (!sauber) { danach?.(); return; }
    danachRef.current = danach ?? null;
    const u = new SpeechSynthesisUtterance(sauber.slice(0, 4000));
    if (stimme.current) u.voice = stimme.current;
    u.lang = stimme.current?.lang ?? 'de-DE';
    u.rate = 1.02;   // ruhig, aber nicht schläfrig
    u.pitch = 0.95;
    u.onstart = () => setSpricht(true);
    const raus = () => {
      setSpricht(false);
      const d = danachRef.current;
      danachRef.current = null;
      d?.();
    };
    u.onend = raus;
    u.onerror = raus;
    window.speechSynthesis.speak(u);
  }, [hoerAuf]);

  // Beim Verlassen der Seite nicht weiterreden.
  useEffect(() => () => { try { window.speechSynthesis?.cancel(); } catch { /* egal */ } }, []);

  return { kannHoeren, kannSprechen, hoert, spricht, teil, fehler, stimmName, stimmen, waehleStimme, hoerZu, hoerAuf, lies, schweig };
}
