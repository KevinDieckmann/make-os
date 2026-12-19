'use client';

// ─── Manni hört zu — im Browser (14.12., MANNI_PLAN.md › Stimme) ─────────────────────────────────────────────────────────────────────────
// Statt der Spracherkennung des Browsers (Chrome schickt den Ton an Google) nimmt das Gerät selbst auf und schickt JEDE Äußerung an unseren
// Server (`/api/manni/hoeren`, whisper.cpp, Ton sofort gelöscht). Sprechen und Stille erkennt das Gerät am Pegel (AudioContext) —
// eine Äußerung endet nach `OHR_STILLE_MS` Stille oder `OHR_MAX_SEK`. Der Recorder läuft schon VOR dem ersten Wort, damit der Name vorne
// nicht abgeschnitten wird; reine Stille wird verworfen und nie geschickt.
//   · `einmal()` — eine Äußerung, dann Mikrofon aus (Knopf „Sprechen“).
//   · `weckwortSetzen(true)` — hört dauernd; nur Äußerungen, die mit dem Namen beginnen, kommen zurück (Server prüft, sonst kein Text).
//   · `pausiert` — solange Manni vorliest, wird nichts geschickt (er hört sich sonst selbst).
//   · `onUnterbrechen` (Audit 18.12., Barge-in) — spricht die Person deutlich LAUTER als die Schwelle, während pausiert ist (Manni liest vor), meldet
//     das Ohr es einmal; das Dock hält dann die Sprachausgabe an. Gesendet wird in dieser Zeit weiter nichts.
//   · `fertig()` (Push-to-talk, Leertaste loslassen) — beendet NUR die Einmal-Aufnahme (auch wenn das Mikrofon noch startet); das Weckwort bleibt.

import { useCallback, useEffect, useRef, useState } from 'react';
import { OHR_MAX_SEK, OHR_MIN_MS, OHR_SCHWELLE, OHR_STILLE_MS } from '@/lib/manni/stimme';

const NUR_STILLE_MS = 10_000;
const MERKER_WECK = 'make-manni-weckwort';

export interface ManniOhr {
  /** Kann der Server zuhören? null = noch unbekannt. */
  moeglich: boolean | null;
  /** Mikrofon offen (einmal oder Weckwort). */
  hoert: boolean;
  /** Dauerhaft auf das Weckwort hören. */
  wach: boolean;
  /** Gerade wird gesprochen (Pegel über der Schwelle). */
  spricht: boolean;
  /** Eine Äußerung wird abgeschrieben. */
  schreibt: boolean;
  fehler: string;
  einmal(): void;
  stopp(): void;
  weckwortSetzen(an: boolean): void;
  /** Push-to-talk losgelassen: die Einmal-Aufnahme abschließen (abschicken, wenn gesprochen) — Weckwort bleibt, wie es ist. */
  fertig(): void;
}

/** Barge-in: so viel lauter als die Sprech-Schwelle und so viele Takte (à 100 ms) hintereinander. */
const UNTERBRECHEN_FAKTOR = 2.5;
const UNTERBRECHEN_TAKTE = 4;

function format(): string | undefined {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') return undefined;
  return ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'].find(t => MediaRecorder.isTypeSupported(t));
}

/** `adresse`: die Hör-Route (Vorgabe Vision Control); `weckwort: false` = reines Diktat (useStimme, /api/sprache/hoeren) — nie gemerktes Weckwort. */
export function useManniOhr({ onSatz, onGeweckt, onUnterbrechen, pausiert, adresse = '/api/manni/hoeren?space=business', weckwort = true }: { onSatz: (text: string) => void; onGeweckt?: () => void; onUnterbrechen?: () => void; pausiert: boolean; adresse?: string; weckwort?: boolean }): ManniOhr {
  const [moeglich, setMoeglich] = useState<boolean | null>(null);
  const [hoert, setHoert] = useState(false);
  const [wach, setWach] = useState(false);
  const [spricht, setSpricht] = useState(false);
  const [schreibt, setSchreibt] = useState(false);
  const [fehler, setFehler] = useState('');

  const satzRef = useRef(onSatz); satzRef.current = onSatz;
  const weckRef = useRef(onGeweckt); weckRef.current = onGeweckt;
  const unterbrechenRef = useRef(onUnterbrechen); unterbrechenRef.current = onUnterbrechen;
  /** Push-to-talk wurde losgelassen, während das Mikrofon noch startete — gleich nach dem Start wieder schließen. */
  const fertigNachStart = useRef(false);
  const pauseRef = useRef(pausiert); pauseRef.current = pausiert;
  const modus = useRef<'aus' | 'einmal' | 'weck'>('aus');
  const strom = useRef<MediaStream | null>(null);
  const ctx = useRef<AudioContext | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const takt = useRef<ReturnType<typeof setInterval> | null>(null);
  const beschaeftigt = useRef(false);
  /** Höchstens EINE Äußerung wartet, solange die vorige abgeschrieben wird (Prüfung 18.12.: vorher fiel sie still weg). */
  const wartet = useRef<{ blob: Blob; weck: boolean } | null>(null);
  /** Ein Start läuft (getUserMedia wartet) — ein zweiter `starte` öffnet kein zweites Mikrofon (Prüfung 18.12.). */
  const startet = useRef(false);
  /** Der Modus, mit dem der laufende Start beginnt — ein zweiter Aufruf während des Wartens ändert nur ihn. */
  const startModus = useRef<'einmal' | 'weck'>('weck');
  /** Zählt jedes `ganzAus` — ein Start, dessen Mikrofon erst nach dem Ausschalten kommt, schließt es sofort wieder. */
  const generation = useRef(0);

  useEffect(() => {
    let ab = false;
    fetch(adresse, { cache: 'no-store' }).then(r => r.json()).then(j => { if (!ab) setMoeglich(!!j?.moeglich); }).catch(() => { if (!ab) setMoeglich(false); });
    return () => { ab = true; };
  }, [adresse]);

  const ganzAus = useCallback(() => {
    modus.current = 'aus';
    generation.current++;
    if (takt.current) clearInterval(takt.current);
    takt.current = null;
    const r = rec.current; rec.current = null;
    if (r && r.state !== 'inactive') { r.ondataavailable = null; r.onstop = null; try { r.stop(); } catch { /* egal */ } }
    strom.current?.getTracks().forEach(t => t.stop());
    strom.current = null;
    void ctx.current?.close().catch(() => undefined);
    ctx.current = null;
    setHoert(false); setSpricht(false);
  }, []);

  const schicken = useCallback(async (blob: Blob, weck: boolean): Promise<void> => {
    if (blob.size < 200) return;
    if (beschaeftigt.current) { wartet.current = { blob, weck }; return; }
    beschaeftigt.current = true; setSchreibt(true);
    try {
      const j = await fetch(weck ? `${adresse}${adresse.includes('?') ? '&' : '?'}weckwort=1` : adresse, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob })
        .then(r => r.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }));
      if (!j.ok) { if (!weck) setFehler(j.fehler ?? 'Nicht verstanden.'); return; }
      setFehler('');
      if (weck) {
        if (!j.geweckt) return;
        const befehl = String(j.befehl ?? '').trim();
        // Nur gerufen („Manni?“): die NÄCHSTE Äußerung ist der Auftrag — ohne Namen davor.
        if (befehl) satzRef.current(befehl); else { if (modus.current === 'weck') modus.current = 'einmal'; weckRef.current?.(); }
        return;
      }
      const text = String(j.text ?? '').trim();
      if (text) satzRef.current(text); else setFehler('Ich habe nichts verstanden.');
    } finally {
      beschaeftigt.current = false;
      const naechsteAeusserung = wartet.current; wartet.current = null;
      if (naechsteAeusserung) void schicken(naechsteAeusserung.blob, naechsteAeusserung.weck);
      else setSchreibt(false);
    }
  }, [adresse]);

  /** Ein Recorder für eine Äußerung; danach entscheidet der Modus, ob der nächste startet. */
  const naechste = useCallback(() => {
    const s = strom.current, c = ctx.current;
    if (!s || !c || modus.current === 'aus') return;
    const typ = format();
    const r = typ ? new MediaRecorder(s, { mimeType: typ }) : new MediaRecorder(s);
    const teile: Blob[] = [];
    const quelle = c.createMediaStreamSource(s);
    const an = c.createAnalyser(); an.fftSize = 1024; quelle.connect(an);
    const puffer = new Float32Array(an.fftSize);
    let beginn = Date.now();
    let erstesWort = 0, letztesWort = 0, verwerfen = false, lautUeber = 0;
    r.ondataavailable = e => { if (e.data.size) teile.push(e.data); };
    r.onstop = () => {
      quelle.disconnect();
      const weck = modus.current === 'weck';
      const gesprochen = erstesWort && letztesWort - erstesWort >= OHR_MIN_MS;
      if (!verwerfen && gesprochen && !pauseRef.current) void schicken(new Blob(teile, { type: r.mimeType }), weck);
      if (modus.current === 'einmal' && (gesprochen || !verwerfen)) { ganzAus(); return; }
      if (modus.current !== 'aus') naechste();
    };
    rec.current = r;
    r.start(250);
    if (takt.current) clearInterval(takt.current);
    takt.current = setInterval(() => {
      if (r.state !== 'recording') return;
      an.getFloatTimeDomainData(puffer);
      let summe = 0; for (const x of puffer) summe += x * x;
      const pegel = Math.sqrt(summe / puffer.length);
      const laut = pegel > OHR_SCHWELLE && !pauseRef.current;
      // Barge-in: deutlich lauter als die Schwelle, während Manni vorliest → einmal melden (die Echo-Unterdrückung nimmt seine eigene Stimme weg).
      if (pauseRef.current && unterbrechenRef.current) {
        lautUeber = pegel > OHR_SCHWELLE * UNTERBRECHEN_FAKTOR ? lautUeber + 1 : 0;
        if (lautUeber >= UNTERBRECHEN_TAKTE) { lautUeber = 0; unterbrechenRef.current(); }
      } else lautUeber = 0;
      const jetzt = Date.now();
      // Während Manni vorliest (pausiert), zählt die Stille nicht — sonst endete das offene Mikrofon des Gesprächsmodus mitten in seiner Antwort (19.12. spät).
      if (pauseRef.current && !erstesWort) beginn = jetzt;
      setSpricht(laut);
      if (laut) { if (!erstesWort) erstesWort = jetzt; letztesWort = jetzt; }
      if (erstesWort && jetzt - letztesWort > OHR_STILLE_MS) r.stop();
      else if (jetzt - beginn > OHR_MAX_SEK * 1000) r.stop();
      else if (!erstesWort && jetzt - beginn > NUR_STILLE_MS) {
        // Nur Stille: verwerfen. Einmal-Modus endet hier (mit Hinweis), Weckwort hört neu an.
        verwerfen = true;
        if (modus.current === 'einmal') { setFehler('Ich habe nichts gehört.'); modus.current = 'aus'; ganzAus(); return; }
        r.stop();
      }
    }, 100);
  }, [ganzAus, schicken]);

  const starte = useCallback(async (m: 'einmal' | 'weck') => {
    setFehler('');
    if (modus.current !== 'aus') { modus.current = m; return; }
    // Schon ein Start unterwegs (Weckwort-Merker UND „wach, hört nicht“ zugleich): kein zweites Mikrofon, kein zweiter Recorder.
    if (startet.current) { startModus.current = m; return; }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') { setFehler('Dieses Gerät kann nicht aufnehmen.'); return; }
    startet.current = true; startModus.current = m;
    const gen = generation.current;
    let neu: MediaStream;
    try {
      neu = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch { startet.current = false; setFehler('Mikrofon nicht erlaubt — im Browser freigeben.'); return; }
    startet.current = false;
    // Inzwischen ausgeschaltet, oder es läuft schon ein Strom: dieses Mikrofon sofort wieder zu (sonst bliebe es an, ohne dass jemand es stoppt).
    if (gen !== generation.current || strom.current) { neu.getTracks().forEach(t => t.stop()); return; }
    strom.current = neu;
    ctx.current = new AudioContext();
    modus.current = startModus.current;
    setHoert(true);
    if (fertigNachStart.current && modus.current === 'einmal') { fertigNachStart.current = false; ganzAus(); return; }
    fertigNachStart.current = false;
    naechste();
  }, [naechste, ganzAus]);

  const einmal = useCallback(() => { fertigNachStart.current = false; void starte('einmal'); }, [starte]);
  const fertig = useCallback(() => {
    if (startet.current) { if (startModus.current === 'einmal') fertigNachStart.current = true; return; }
    if (modus.current !== 'einmal') return;
    const r = rec.current;
    if (r?.state === 'recording') r.stop(); else ganzAus();
  }, [ganzAus]);
  const stopp = useCallback(() => {
    // Laufende Äußerung noch abschicken (Knopf „Fertig“), dann aus — Weckwort bleibt aus, bis es wieder eingeschaltet wird.
    const r = rec.current;
    if (modus.current === 'einmal' && r?.state === 'recording') { r.stop(); return; }
    // Reines Diktat (useStimme) fasst den Weckwort-Merker des Docks nie an — sonst schaltete jedes Vorlesen ihn ab.
    if (weckwort) { setWach(false); try { localStorage.removeItem(MERKER_WECK); } catch { /* egal */ } }
    ganzAus();
  }, [ganzAus, weckwort]);

  const weckwortSetzen = useCallback((ein: boolean) => {
    if (ein && !weckwort) return;
    setWach(ein);
    try { if (ein) localStorage.setItem(MERKER_WECK, 'an'); else localStorage.removeItem(MERKER_WECK); } catch { /* egal */ }
    if (ein) void starte('weck'); else ganzAus();
  }, [starte, ganzAus, weckwort]);

  // Weckwort je Gerät gemerkt — aber erst, wenn der Server zuhören kann (sonst nie das Mikrofon öffnen).
  useEffect(() => {
    if (!moeglich || !weckwort) return;
    let an = false; try { an = localStorage.getItem(MERKER_WECK) === 'an'; } catch { /* egal */ }
    if (an) { setWach(true); void starte('weck'); }
  }, [moeglich, starte, weckwort]);

  // Nach einem Einmal-Satz im Weckwort-Betrieb geht es mit dem Weckwort weiter.
  useEffect(() => { if (wach && !hoert && moeglich && !schreibt) void starte('weck'); }, [wach, hoert, moeglich, schreibt, starte]);

  useEffect(() => () => ganzAus(), [ganzAus]);

  return { moeglich, hoert, wach, spricht, schreibt, fehler, einmal, stopp, weckwortSetzen, fertig };
}
