'use client';

// ─── Raum „Reden“ — Maki hört zu, fasst zusammen, hilft formulieren (30.11., KOMMUNIKATION_PLAN.md › R2/R3) ────────────────────────────
// Zuhören: JEDE Person stimmt je Runde auf dem EIGENEN Gerät zu (zurückziehen jederzeit — dann ist die Abschrift sofort weg). Aufgenommen wird
// auf genau EINEM Gerät, in Stücken von einer Minute; jedes Stück geht an den eigenen Server, wird dort abgeschrieben und der Ton sofort gelöscht.
// Bei Pause, Abschluss, Abbruch oder Verlassen der Seite hört das Gerät sofort auf. Niemand kann die Abschrift lesen — Maki macht daraus am Ende
// höchstens je drei Vorschläge, die erst gelten, wenn ihr beide freigebt.

import { useCallback, useEffect, useRef, useState } from 'react';
import { MAKI, type Runde } from '@/lib/familie/reden';
import type { useReden, RedenAntwort } from './daten';

type Api = ReturnType<typeof useReden>;
const STUECK_MS = 60_000;

export function ZuhoerenKarte({ api, d, r }: { api: Api; d: RedenAntwort; r: Runde }) {
  if (!d.zuhoeren) return null;
  const ich = d.person;
  const zust = r.aufnahme?.zustimmung ?? [];
  const beide = r.personen.every(p => zust.includes(p));
  const meins = zust.includes(ich);
  const bei = r.aufnahme?.laeuftBei;
  return (
    <div className="zh-reden-zuhoeren" style={{ display: 'grid', gap: 8 }}>
      <span className="zh-klein"><b>Maki hört zu</b> — {r.personen.map(p => `${api.name(p)}: ${zust.includes(p) ? 'einverstanden' : 'noch nicht'}`).join(' · ')}</span>
      {!meins && (
        <>
          <p className="zh-klein" style={{ lineHeight: 1.5 }}>
            Wenn ihr beide zustimmt, schreibt euer eigener Server mit, was ihr sagt. Der Ton wird sofort gelöscht, die Abschrift liest niemand — Maki macht am Ende
            nur Vorschläge, die ihr beide freigebt. Danach ist auch die Abschrift weg.
          </p>
          <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-aufnahme', id: r.id, ja: true })}>Ich bin einverstanden, dass Maki zuhört</button>
        </>
      )}
      {meins && !beide && <p className="zh-klein">Wartet auf {api.name(r.personen.find(p => p !== ich))}. Ohne beide hört Maki nicht zu.</p>}
      {beide && r.phase === 'laeuft' && !d.pause && (!bei || bei === ich) && <Aufnehmen api={api} r={r} aktiv={bei === ich} />}
      {beide && bei && bei !== ich && <p className="zh-klein">● Maki hört auf dem Gerät von {api.name(bei)} zu{r.aufnahme?.teile ? ` · ${r.aufnahme.teile} Min.` : ''}.</p>}
      {meins && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-aufnahme', id: r.id, ja: false })}>Zustimmung zurückziehen — Abschrift löschen</button>}
    </div>
  );
}

/** Nimmt in Ein-Minuten-Stücken auf, solange `aktiv` (Server: `laeuftBei` = ich). Jedes Stück ist eine eigene, abspielbare Datei. */
function Aufnehmen({ api, r, aktiv }: { api: Api; r: Runde; aktiv: boolean }) {
  const [fehler, setFehler] = useState<string | null>(null);
  // Nur die stabilen Teile (useCallback bzw. Modul-Funktion) — sonst liefe der Effekt bei jedem Neuzeichnen und schaltete das Mikrofon neu.
  const { tue, neuLaden } = api;
  const strom = useRef<MediaStream | null>(null);
  const rec = useRef<MediaRecorder | null>(null);
  const weiter = useRef(false);
  const uhr = useRef<ReturnType<typeof setTimeout> | null>(null);

  const senden = useCallback(async (blob: Blob) => {
    if (blob.size < 200) return;
    const res = await fetch(`/api/familie/reden/aufnahme?runde=${encodeURIComponent(r.id)}`, { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob, keepalive: blob.size < 60_000 })
      .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung — dieses Stück fehlt.' }));
    if (!res.ok) { setFehler(res.fehler ?? 'Nicht angekommen.'); if (/beendet|zugestimmt|Pause|läuft/.test(res.fehler ?? '')) weiter.current = false; }
    void neuLaden();
  }, [r.id, neuLaden]);

  const stueck = useCallback(() => {
    const s = strom.current;
    if (!s || !weiter.current) return;
    const m = new MediaRecorder(s);
    const teile: Blob[] = [];
    m.ondataavailable = e => { if (e.data.size) teile.push(e.data); };
    m.onstop = () => { void senden(new Blob(teile, { type: m.mimeType })); if (weiter.current) stueck(); };
    rec.current = m;
    m.start();
    uhr.current = setTimeout(() => { if (m.state === 'recording') m.stop(); }, STUECK_MS);
  }, [senden]);

  const aufhoeren = useCallback(() => {
    weiter.current = false;
    if (uhr.current) clearTimeout(uhr.current);
    if (rec.current?.state === 'recording') rec.current.stop();
    strom.current?.getTracks().forEach(t => t.stop());
    strom.current = null;
  }, []);

  // Server sagt „aktiv“ → Mikrofon an; sonst (Pause, Abschluss, anderes Gerät, Zurückziehen) sofort aus. Verlassen der Seite: aus.
  useEffect(() => {
    if (!aktiv) { aufhoeren(); return; }
    let ab = false;
    navigator.mediaDevices?.getUserMedia({ audio: true }).then(s => {
      if (ab) { s.getTracks().forEach(t => t.stop()); return; }
      strom.current = s; weiter.current = true; setFehler(null); stueck();
    }).catch(() => { setFehler('Kein Zugriff aufs Mikrofon — bitte im Browser erlauben.'); void tue({ aktion: 'runde-aufnahme-stop', id: r.id }); });
    return () => { ab = true; aufhoeren(); };
  }, [aktiv, aufhoeren, stueck, tue, r.id]);

  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {aktiv
        ? <div className="zh-reihe"><span className="zh-klein" aria-live="polite">● Maki hört auf diesem Gerät zu{r.aufnahme?.teile ? ` · ${r.aufnahme.teile} Min.` : ''}</span>
            <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => { aufhoeren(); void api.tue({ aktion: 'runde-aufnahme-stop', id: r.id }); }}>Aufnahme anhalten</button></div>
        : <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-aufnahme-start', id: r.id })}>Auf diesem Gerät zuhören lassen</button>}
      {fehler && <p className="zh-fehler" role="alert">{fehler}</p>}
    </div>
  );
}

/** Im Abschluss: Maki macht aus dem Gehörten Vorschläge (einmal je Runde). */
export function MakiZusammenfassen({ api, r }: { api: Api; r: Runde }) {
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const a = r.aufnahme;
  if (!a || !r.personen.every(p => a.zustimmung.includes(p))) return null;
  if (a.makiAm) return <p className="zh-klein">Makis Vorschläge stehen unten. Die Abschrift ist gelöscht.</p>;
  if (!a.teile) return <p className="zh-klein">Maki hat in dieser Runde noch nichts gehört.</p>;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <button type="button" className="zh-knopf" disabled={laeuft} onClick={async () => {
        setLaeuft(true); setFehler(null);
        const j = await fetch('/api/familie/reden/maki', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'zusammenfassen', runde: r.id }) })
          .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }));
        setLaeuft(false);
        if (!j.ok) setFehler(j.fehler ?? 'Hat nicht geklappt.');
        void api.neuLaden();
      }}>{laeuft ? 'Maki denkt nach …' : 'Maki, was nehmen wir mit?'}</button>
      <span className="zh-klein">Maki schlägt höchstens je drei Punkte vor: Vereinbarungen, offene Fragen, Wertschätzung. Kein Urteil, wer recht hat. Danach ist die Abschrift gelöscht.</span>
      {fehler && <p className="zh-fehler" role="alert">{fehler}</p>}
    </div>
  );
}

/** Etikett eines Vorschlags im Abschluss. */
export function vorschlagEtikett(v: { art: string; von: string }): string | null {
  const art = v.art === 'nachfrage' ? 'offene Frage' : v.art === 'wertschaetzung' ? 'Wertschätzung' : null;
  return [v.von === MAKI ? 'Maki' : null, art].filter(Boolean).join(' · ') || null;
}

/** Im sanften Einstieg: frei aufschreiben, Maki formuliert sanfter. Nichts wird gespeichert. */
export function MakiEinstieg() {
  const [roh, setRoh] = useState('');
  const [aus, setAus] = useState<{ satz: string; hinweis: string } | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [kopiert, setKopiert] = useState(false);
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      <label className="zh-klein" htmlFor="zh-maki-roh">Oder schreib es so auf, wie es dir gerade kommt — Maki hilft, es sanfter zu sagen</label>
      <textarea id="zh-maki-roh" className="zh-feld" rows={3} maxLength={1500} value={roh} onChange={e => { setRoh(e.target.value); setAus(null); }} placeholder="Was dich gerade stört, ganz ungefiltert …" />
      <div className="zh-reihe">
        <button type="button" className="zh-knopf zh-knopf-leise" disabled={!roh.trim() || laeuft} onClick={async () => {
          setLaeuft(true); setFehler(null);
          const j = await fetch('/api/familie/reden/maki', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'einstieg', text: roh }) })
            .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }));
          setLaeuft(false);
          if (j.ok) setAus({ satz: j.satz, hinweis: j.hinweis }); else setFehler(j.fehler ?? 'Hat nicht geklappt.');
        }}>{laeuft ? 'Maki formuliert …' : 'Maki, hilf mir'}</button>
      </div>
      {fehler && <p className="zh-fehler" role="alert">{fehler}</p>}
      {aus && (
        <>
          <p className="zh-maki-satz">„{aus.satz}“</p>
          {aus.hinweis && <p className="zh-klein">{aus.hinweis}</p>}
          <button type="button" className="zh-knopf zh-knopf-leise" onClick={async () => { try { await navigator.clipboard.writeText(aus.satz); setKopiert(true); setTimeout(() => setKopiert(false), 2000); } catch { /* Satz steht da */ } }}>{kopiert ? 'Kopiert' : 'Kopieren'}</button>
        </>
      )}
    </div>
  );
}
