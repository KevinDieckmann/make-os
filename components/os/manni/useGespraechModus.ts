'use client';

// ─── Vision Control › Gesprächsmodus im Dock (19.12. spät) — führt die reine Schleife (gespraech-schleife.ts) aus ───────────────────────
// Reden — Manni antwortet satzweise laut, sobald der Strom Sätze liefert — danach hört er von selbst wieder zu. Ins Wort fallen hält nur das
// Vorlesen an (die Antwort läuft weiter, der Text bleibt). Ende: Esc, Knopf, „danke, das war's“/„Ende“/„stopp“ oder zweimal Stille.
// Ja/Nein per Stimme wirkt nur auf die EINE zuletzt angesagte, noch offene Karte, und nie, wo der Klick Pflicht ist (karte.ts › klickPflicht);
// entschieden wird über den vorhandenen Weg des Docks (`entscheiden(…, 'wort')`, der Server prüft selbst). Nichts wird gespeichert, kein Bestand.

import { useCallback, useEffect, useRef, useState } from 'react';
import { SCHLEIFE_AUS, SATZ, ansage, istEcho, saetzeAus, schritt, startSatz, type Ereignis, type Schleife, type Wirkung } from './gespraech-schleife';
import { klickPflicht, type Karte } from './karte';
import { klarMelden } from './klar-buehne';

interface Ohr { hoert: boolean; schreibt: boolean; wach: boolean; einmal: () => void; fertig: () => void }
interface Stimme { spricht: boolean; lies: (text: string, danach?: () => void) => void; vorbereiten?: (text: string) => void; schweig: () => void }
interface Zug { id: string; wer: 'ich' | 'manni'; text: string; karten?: Karte[] }
interface Strom { lies: () => { text: string }; abo: (h: () => void) => () => void }

export interface GespraechModus {
  an: boolean;
  lage: Schleife['zustand'];
  /** Was zuletzt gehört wurde und welchen Satz Manni gerade sagt (Untertitel). */
  gehoert: string;
  sagt: string;
  starten: () => void;
  beenden: () => void;
  /** Ein Satz vom Mikrofon — `true`, wenn der Modus ihn übernommen hat (dann geht er nicht den normalen Weg). */
  satz: (t: string) => boolean;
  /** Manni wurde ins Wort gefallen (das Dock hat das Vorlesen schon angehalten). */
  unterbrochen: () => void;
}

export function useGespraechModus(p: {
  an: boolean; setAn: (an: boolean) => void;
  ohr: Ohr; stimme: Stimme; denkt: boolean; zuege: Zug[]; strom: Strom;
  frag: (t: string) => void;
  entscheiden: (k: Karte, e: 'freigeben' | 'ablehnen', per: 'wort') => Promise<boolean>;
  aufbereiten: (t: string) => string;
}): GespraechModus {
  const [s, setS] = useState<Schleife>(SCHLEIFE_AUS);
  const sRef = useRef(s); sRef.current = s;
  const pRef = useRef(p); pRef.current = p;
  const [gehoertText, setGehoert] = useState('');
  const [sagt, setSagt] = useState('');
  // Vorlesen satzweise: Warteschlange, wie weit der Strom gelesen ist, ob diese Antwort schon unterbrochen wurde.
  const schlange = useRef<string[]>([]);
  const liestGerade = useRef(false);
  const bis = useRef(0);
  const stumm = useRef(false);
  const fertigDanach = useRef<(() => void) | null>(null);
  /** Ein Satz, der kam, während die vorige Antwort noch lief — er geht danach raus. */
  const wartend = useRef<string | null>(null);
  /** Läuft eine Mikrofon-Runde, und kam darin ein Satz? (Stille = Runde zu ohne Satz.) */
  const runde = useRef({ offen: false, satz: false });
  const schluckenBis = useRef(0);
  /** Der bis `bis` gelesene Text des Stroms — passt die fertige Antwort dazu, wird nur der Rest vorgelesen. */
  const gelesenText = useRef('');
  const sendenRef = useRef<(e: Ereignis) => void>(() => {});
  /** Zuletzt vorgelesene Sätze und wann das Vorlesen endete — für den Echo-Schutz (istEcho). */
  const zuletztGesagt = useRef<string[]>([]);
  const vorlesenEnde = useRef(0);
  const fertigRef = useRef<() => void>(() => {});

  const zuhoeren = useCallback(() => {
    const o = pRef.current.ohr;
    runde.current = { offen: true, satz: false };
    if (!o.hoert && !o.schreibt) o.einmal();
  }, []);

  const naechsterSatz = useCallback(() => {
    const st = pRef.current.stimme;
    const satz = schlange.current.shift();
    if (!satz || stumm.current) {
      if (liestGerade.current) vorlesenEnde.current = Date.now();
      liestGerade.current = false;
      const f = fertigDanach.current; fertigDanach.current = null;
      if (!satz) f?.();
      return;
    }
    liestGerade.current = true;
    zuletztGesagt.current = [...zuletztGesagt.current, satz].slice(-4);
    setSagt(satz);
    st.lies(pRef.current.aufbereiten(satz), () => naechsterSatz());
    // Den nächsten Satz schon holen, während dieser läuft (Stimme aus der Wolke) — keine Pause zwischen den Sätzen.
    const folgt = schlange.current[0];
    if (folgt) st.vorbereiten?.(pRef.current.aufbereiten(folgt));
  }, []);
  const vorlesen = useCallback((saetze: string[], danach?: () => void) => {
    schlange.current.push(...saetze.filter(Boolean));
    if (danach) fertigDanach.current = danach;
    if (!liestGerade.current) naechsterSatz();
    else if (schlange.current.length === saetze.filter(Boolean).length && schlange.current[0]) pRef.current.stimme.vorbereiten?.(pRef.current.aufbereiten(schlange.current[0]));
  }, [naechsterSatz]);

  const ausfuehren = useCallback((w: Wirkung[]) => {
    for (const x of w) {
      if (x.art === 'zuhoeren') zuhoeren();
      else if (x.art === 'schweigen') { schlange.current = []; liestGerade.current = false; fertigDanach.current = null; pRef.current.stimme.schweig(); }
      else if (x.art === 'senden') {
        bis.current = 0; gelesenText.current = ''; stumm.current = false; setSagt('');
        if (pRef.current.denkt) wartend.current = x.text;
        else {
          pRef.current.frag(x.text);
          // Erledigt das Dock den Satz ohne Modell (Ansicht öffnen …), beginnt nie ein „denkt“ — dann gilt die Antwort als fertig.
          window.setTimeout(() => { if (sRef.current.zustand === 'denkt' && !pRef.current.denkt && !liestGerade.current) fertigRef.current(); }, 1500);
        }
      } else if (x.art === 'sagen') {
        // Ein fester Satz der Schleife: danach weiter wie nach einer Antwort (zuhören) — außer der Modus ist schon aus.
        stumm.current = false;
        vorlesen([x.text], () => { if (sRef.current.zustand !== 'aus') sendenRef.current({ art: 'antwortEnde' }); });
      } else if (x.art === 'entscheiden') {
        const k = pRef.current.zuege.flatMap(z => z.karten ?? []).find(c => c.id === x.id);
        if (!k) continue;
        void pRef.current.entscheiden(k, x.entscheidung, 'wort').then(ok => {
          const satz = ok ? (x.entscheidung === 'ablehnen' ? 'Verworfen.' : 'Erledigt.') : 'Das ging nicht — an der Karte steht, was fehlt.';
          vorlesen([satz], () => { if (sRef.current.zustand !== 'aus') sendenRef.current({ art: 'antwortEnde' }); });
        });
      } else if (x.art === 'beenden') {
        const o = pRef.current.ohr;
        // Eine laufende Aufnahme schließen; was sie noch liefert, wird verworfen (nicht als normale Frage gesendet).
        schluckenBis.current = Date.now() + 4000;
        if (o.hoert && !o.wach) o.fertig();
        runde.current = { offen: false, satz: false };
        wartend.current = null;
        pRef.current.setAn(false);
      }
    }
  }, [zuhoeren, vorlesen]);

  const senden = useCallback((e: Ereignis) => {
    const r = schritt(sRef.current, e);
    sRef.current = r.s; setS(r.s);
    ausfuehren(r.wirkung);
  }, [ausfuehren]);
  sendenRef.current = senden;

  const starten = useCallback(() => {
    if (sRef.current.zustand !== 'aus') return;
    pRef.current.setAn(true);
    pRef.current.stimme.schweig();
    setGehoert(''); setSagt(SATZ.start);
    senden({ art: 'start' });
  }, [senden]);
  const beenden = useCallback(() => { if (sRef.current.zustand !== 'aus') senden({ art: 'ende' }); }, [senden]);

  const satz = useCallback((t: string): boolean => {
    if (Date.now() < schluckenBis.current) return true;
    if (sRef.current.zustand === 'aus') {
      // Per Stimme starten („Manni, lass uns reden“ — das Weckwort ist schon abgetrennt).
      if (startSatz(t)) { starten(); return true; }
      return false;
    }
    // Echo-Schutz: während Manni vorliest oder bis 2 s danach — klingt der Satz wie das Gesagte, ist es seine eigene Stimme.
    if ((liestGerade.current || Date.now() - vorlesenEnde.current < 2000) && istEcho(t, zuletztGesagt.current)) return true;
    runde.current.satz = true;
    setGehoert(t);
    // Die angesagte Karte frisch aus dem Gespräch: offen und mit Klick-Pflicht?
    const id = sRef.current.angesagt;
    const k = id ? pRef.current.zuege.flatMap(z => z.karten ?? []).find(c => c.id === id) : undefined;
    senden({ art: 'satz', text: t, karte: k ? { id: k.id, offen: k.zustand === 'offen', klickPflicht: klickPflicht(k) || !!k.ohneBereich } : null });
    return true;
  }, [senden, starten]);

  const unterbrochen = useCallback(() => {
    if (sRef.current.zustand === 'aus') return;
    stumm.current = true; schlange.current = []; liestGerade.current = false; fertigDanach.current = null;
    runde.current = { offen: true, satz: false };
    senden({ art: 'unterbrechen' });
  }, [senden]);

  // ── Strom: Sätze vorlesen, sobald sie fertig sind ──
  useEffect(() => {
    if (!p.an) return;
    return p.strom.abo(() => {
      if (sRef.current.zustand === 'aus' || stumm.current || wartend.current) return;
      const text = pRef.current.strom.lies().text;
      if (text.length < bis.current) { bis.current = 0; return; }
      const r = saetzeAus(text, bis.current);
      if (!r.saetze.length) return;
      bis.current = r.bis; gelesenText.current = text.slice(0, r.bis);
      if (sRef.current.zustand === 'denkt') senden({ art: 'antwortSatz' });
      // Während Manni spricht, bleibt das Mikrofon offen — nur für das Ins-Wort-Fallen (die Echo-Unterdrückung nimmt seine Stimme weg).
      if (!runde.current.offen) zuhoeren();
      vorlesen(r.saetze);
    });
  }, [p.an, p.strom, senden, vorlesen, zuhoeren]);

  // ── Antwort fertig: den Rest vorlesen, eine neue Karte ansagen, dann wieder zuhören ──
  const antwortFertig = useCallback(() => {
    const st = sRef.current.zustand;
    if (st !== 'denkt' && st !== 'spricht' && st !== 'hoert') return;
    const w = wartend.current;
    if (w) { wartend.current = null; bis.current = 0; gelesenText.current = ''; stumm.current = false; pRef.current.frag(w); return; }
    const letzte = [...pRef.current.zuege].reverse().find(z => z.wer === 'manni');
    const vorn = gelesenText.current;
    bis.current = 0; gelesenText.current = '';
    const rest = !letzte || stumm.current ? [] : !vorn ? restSaetze(letzte.text, 0) : letzte.text.startsWith(vorn) ? restSaetze(letzte.text, vorn.length) : [];
    const offen = (letzte?.karten ?? []).filter(k => k.zustand === 'offen');
    const erste = offen[0];
    if (erste) senden({ art: 'angesagt', id: erste.id });
    const ansagen = erste ? [ansage({ titel: erste.titel, klickPflicht: klickPflicht(erste) || !!erste.ohneBereich }, offen.length - 1)] : [];
    stumm.current = false;
    if (sRef.current.zustand === 'denkt' && (rest.length || ansagen.length)) senden({ art: 'antwortSatz' });
    vorlesen([...rest, ...ansagen], () => { if (sRef.current.zustand !== 'aus') senden({ art: 'antwortEnde' }); });
  }, [senden, vorlesen]);
  fertigRef.current = antwortFertig;
  const dachte = useRef(p.denkt);
  useEffect(() => {
    const vorher = dachte.current; dachte.current = p.denkt;
    if (p.an && vorher && !p.denkt) antwortFertig();
  }, [p.an, p.denkt, antwortFertig]);

  // ── Stille: die Mikrofon-Runde endete ohne Satz ──
  const hoerteVorher = useRef(false);
  useEffect(() => {
    const vorher = hoerteVorher.current; hoerteVorher.current = p.ohr.hoert;
    if (!p.an || p.ohr.hoert || p.ohr.schreibt) return;
    if (!vorher && !runde.current.offen) return;
    const war = runde.current; runde.current = { offen: false, satz: false };
    if (war.satz || sRef.current.zustand !== 'hoert') return;
    senden({ art: 'stille' });
  }, [p.an, p.ohr.hoert, p.ohr.schreibt, senden]);

  // ── Tasten: ⌘⇧Leertaste an/aus, Esc beendet ──
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && (e.code === 'Space' || e.key === ' ')) {
        e.preventDefault();
        if (sRef.current.zustand === 'aus') starten(); else beenden();
        return;
      }
      if (e.key === 'Escape' && sRef.current.zustand !== 'aus' && !document.querySelector('[role="dialog"][aria-modal="true"]')) { e.preventDefault(); senden({ art: 'esc' }); }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [starten, beenden, senden]);

  // Der klare Bildschirm erfährt, dass die Mitte jetzt Bühne ist (Untertitel statt Tafeln).
  useEffect(() => { klarMelden({ gespraechsModus: p.an }, true); }, [p.an]);
  useEffect(() => () => klarMelden({ gespraechsModus: false }), []);
  // Von außen ausgeschaltet (z. B. Bereich gewechselt): die Schleife ebenfalls.
  useEffect(() => { if (!p.an && sRef.current.zustand !== 'aus') { sRef.current = SCHLEIFE_AUS; setS(SCHLEIFE_AUS); } }, [p.an]);

  return { an: p.an, lage: s.zustand, gehoert: gehoertText, sagt, starten, beenden, satz, unterbrochen };
}

/** Die noch nicht gelesenen Sätze einer fertigen Antwort ab Stelle `ab` (der letzte Satz ohne Satzzeichen zählt mit). */
function restSaetze(text: string, ab: number): string[] {
  const r = saetzeAus(`${text} `, ab);
  const ende = text.slice(Math.min(r.bis, text.length)).trim();
  return ende ? [...r.saetze, ende] : r.saetze;
}
