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
import { MERK_ANZAHL, vorlesenStuecke } from '@/lib/sprache/stimme-wolke';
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
  /** Text schon abrufen, bevor er dran ist (nur die Stimme aus der Wolke; sonst nichts). */
  vorbereiten(text: string): void;
  schweig(): void;
}

const MERKER_STIMME = 'make-os-zoe-stimmname';
/** 21.12.: Stimme aus der Wolke („Conrad“) — gewählt, solange dieser Merker NICHT gesetzt ist (Vorgabe: Wolke, wenn eingerichtet). */
const MERKER_GERAET_STATT_WOLKE = 'make-os-stimme-geraet-statt-wolke';
/** Name der Wolken-Stimme in der Auswahlliste (keine echte Geräte-Stimme heißt so). */
export const WOLKE = '__wolke';

/**
 * `bereich` (21.12.): NUR im Bereich Business liest Manni mit der Stimme aus der Wolke vor (der Server prüft es noch einmal) — in Privat
 * (Gesundheit, Familie, Haushalt) bleibt es bei der Stimme des Geräts. Ohne Angabe gilt Privat (sicher).
 */
export function useStimme(onSatz: (text: string) => void, opt?: { bereich?: 'privat' | 'business' }): Stimme {
  const bereich = opt?.bereich ?? 'privat';
  const [kannSprechen, setKannSprechen] = useState(false);
  // ── Stimme aus der Wolke: Kurzname, wenn eingerichtet und im Bereich Business; sonst null ──
  const [wolke, setWolke] = useState<string | null>(null);
  const [geraetStattWolke, setGeraetStattWolke] = useState(false);
  const wolkeAn = !!wolke && !geraetStattWolke;
  const wolkeRef = useRef(false);
  wolkeRef.current = wolkeAn;
  const tonRef = useRef<HTMLAudioElement | null>(null);
  const tonUrl = useRef<string | null>(null);
  /** Jede neue Ansage (und jedes Schweigen) zählt hoch — ein älterer Lauf spielt danach nichts mehr ab. */
  const laufNr = useRef(0);
  /** Fertige Stücke der Wolke (Text → Ton), zuletzt benutzte hinten; nur im Arbeitsspeicher dieser Seite. */
  const merk = useRef(new Map<string, Promise<Blob | null>>());
  const abrufe = useRef(new Set<AbortController>());
  useEffect(() => {
    try { setGeraetStattWolke(localStorage.getItem(MERKER_GERAET_STATT_WOLKE) === '1'); } catch { /* egal */ }
    merk.current.clear();
    if (bereich !== 'business') { setWolke(null); return; }
    let aus = false;
    fetch('/api/sprache/vorlesen?space=business', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then((d: { moeglich?: boolean; stimme?: string } | null) => { if (!aus) setWolke(d?.moeglich && d.stimme ? d.stimme : null); })
      .catch(() => { /* ohne Wolke: Gerät */ });
    return () => { aus = true; };
  }, [bereich]);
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
    if (name === WOLKE) {
      wolkeRef.current = !!wolke;   // sofort, damit die Hörprobe gleich so klingt
      setGeraetStattWolke(false);
      try { localStorage.removeItem(MERKER_GERAET_STATT_WOLKE); } catch { /* egal */ }
      return;
    }
    wolkeRef.current = false;
    if (wolke) { setGeraetStattWolke(true); try { localStorage.setItem(MERKER_GERAET_STATT_WOLKE, '1'); } catch { /* egal */ } }
    wunsch.current = name;
    try { localStorage.setItem(MERKER_STIMME, name); } catch { /* egal */ }
    const v = window.speechSynthesis.getVoices().find(x => x.name === name);
    if (v) { stimme.current = v; setStimmName(v.name); }
  }, [wolke]);

  const ohrStopp = ohr.stopp, ohrEinmal = ohr.einmal;
  const hoerAuf = useCallback(() => { ohrStopp(); }, [ohrStopp]);

  /** Abspielenden Ton der Wolke freigeben (ohne den Lauf zu beenden). */
  const tonFrei = useCallback(() => {
    const t = tonRef.current; tonRef.current = null;
    if (t) { t.onended = null; t.onerror = null; try { t.pause(); } catch { /* egal */ } }
    if (tonUrl.current) { URL.revokeObjectURL(tonUrl.current); tonUrl.current = null; }
  }, []);
  /** Laufende Ansage der Wolke beenden (vorab abgerufene Stücke bleiben im Speicher). */
  const tonStopp = useCallback(() => { laufNr.current += 1; tonFrei(); }, [tonFrei]);

  /** Ein Stück aus der Wolke holen — aus dem Speicher, sonst vom Server. Fehler → null (und nie gemerkt). */
  const holen = useCallback((stueck: string): Promise<Blob | null> => {
    const m = merk.current;
    const da = m.get(stueck);
    if (da) { m.delete(stueck); m.set(stueck, da); return da; }
    const ac = new AbortController();
    abrufe.current.add(ac);
    const p = fetch('/api/sprache/vorlesen?space=business', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: stueck }), signal: ac.signal, cache: 'no-store',
    }).then(async r => {
      if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('audio/')) {
        // Nicht eingerichtet, Monatsgrenze, nur Business → für diese Sitzung gar nicht mehr fragen.
        if (r.status === 404 || r.status === 409 || r.status === 429) { wolkeRef.current = false; setWolke(null); }
        return null;
      }
      return await r.blob();
    }).catch(() => null).finally(() => { abrufe.current.delete(ac); });
    void p.then(b => { if (!b && m.get(stueck) === p) m.delete(stueck); });
    m.set(stueck, p);
    while (m.size > MERK_ANZAHL) { const alt = m.keys().next().value; if (alt === undefined) break; m.delete(alt); }
    return p;
  }, []);

  const schweig = useCallback(() => {
    danachRef.current = null;
    tonStopp();
    // Wer Manni unterbricht, will die angefangenen Abrufe nicht mehr — sie kosten sonst Zeichen.
    for (const ac of abrufe.current) ac.abort();
    abrufe.current.clear();
    try { window.speechSynthesis.cancel(); } catch { /* egal */ }
    setSpricht(false);
  }, [tonStopp]);

  const hoerZu = useCallback(() => {
    // Nie gleichzeitig reden und hören — sonst diktiert Manni sich selbst.
    schweig();
    ohrEinmal();
  }, [schweig, ohrEinmal]);

  const raus = useCallback(() => {
    setSpricht(false);
    const d = danachRef.current;
    danachRef.current = null;
    d?.();
  }, []);

  /** Mit der Stimme des Geräts vorlesen (auch der Rückfall, wenn die Wolke nicht antwortet). */
  const geraetLies = useCallback((sauber: string) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) { raus(); return; }
    const u = new SpeechSynthesisUtterance(sauber.slice(0, 4000));
    if (stimme.current) u.voice = stimme.current;
    u.lang = stimme.current?.lang ?? 'de-DE';
    u.rate = 1.02;   // ruhig, aber nicht schläfrig
    u.pitch = 0.95;
    u.onstart = () => setSpricht(true);
    u.onend = raus;
    u.onerror = raus;
    window.speechSynthesis.speak(u);
  }, [raus]);

  const lies = useCallback((text: string, danach?: () => void) => {
    if (typeof window === 'undefined') { danach?.(); return; }
    hoerAuf();
    tonStopp();
    try { window.speechSynthesis?.cancel(); } catch { /* egal */ }
    const sauber = text.trim();
    if (!sauber) { danach?.(); return; }
    danachRef.current = danach ?? null;
    if (!wolkeRef.current) { geraetLies(sauber); return; }
    // Stimme aus der Wolke (nur Business), in Stücken: das erste kurz (Manni beginnt sofort), das nächste wird geholt, während das
    // vorige läuft. Jeder Fehler → der Rest mit der Stimme des Geräts.
    const stuecke = vorlesenStuecke(sauber);
    const lauf = laufNr.current;
    setSpricht(true);   // schon beim Abruf: das Ohr pausiert, Manni hört sich nicht selbst
    let i = 0;
    const aktuell = () => laufNr.current === lauf;
    const rueckfall = () => { if (!aktuell()) return; const rest = stuecke.slice(i).join(' '); tonStopp(); geraetLies(rest || sauber); };
    const spiele = async (): Promise<void> => {
      if (!aktuell()) return;
      if (i >= stuecke.length) { tonFrei(); raus(); return; }
      const blob = await holen(stuecke[i]);
      if (!aktuell()) return;
      if (!blob) { rueckfall(); return; }
      if (i + 1 < stuecke.length) void holen(stuecke[i + 1]);
      tonFrei();
      const url = URL.createObjectURL(blob);
      tonUrl.current = url;
      const t = new Audio(url);
      tonRef.current = t;
      t.onended = () => { if (!aktuell()) return; i += 1; void spiele(); };
      t.onerror = rueckfall;
      try { await t.play(); } catch { rueckfall(); }
    };
    void spiele();
  }, [hoerAuf, tonStopp, tonFrei, holen, geraetLies, raus]);

  const vorbereiten = useCallback((text: string) => {
    if (!wolkeRef.current) return;
    for (const s of vorlesenStuecke(text.trim())) void holen(s);
  }, [holen]);

  // Beim Verlassen der Seite nicht weiterreden.
  useEffect(() => () => { tonStopp(); try { window.speechSynthesis?.cancel(); } catch { /* egal */ } }, [tonStopp]);

  // Die Wolken-Stimme steht in der Auswahl vorn; gewählt ist sie, solange niemand eine Stimme des Geräts nimmt.
  const alleStimmen = wolke ? [{ name: WOLKE, kurz: `${wolke} (Server)` }, ...stimmen] : stimmen;
  const gewaehlt = wolkeAn ? WOLKE : stimmName;

  return { kannHoeren, kannSprechen: kannSprechen || !!wolke, hoert, spricht, teil, fehler, stimmName: gewaehlt, stimmen: alleStimmen, waehleStimme, hoerZu, hoerAuf, lies, vorbereiten, schweig };
}
