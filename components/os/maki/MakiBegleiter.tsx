'use client';

// ─── Maki auf „Heute“ (28.11., Private App) ──────────────────────────────────────────────────────────────────────────────────────
// Kevin: „… dass ich da Maki einfach drin habe und der auch mal so ein bisschen mit uns spielt, redet … immer so ein bisschen mit dabei ist,
// auch mal mit ins Bild reinkommt … Hi, ich bin Maki.“ Maki steht oben auf Heute, grüßt mit einer Sprechblase (tippend wie im Studio),
// freut sich beim Antippen und sagt dann einen kleinen Spiel-Satz, schläft nach einer Weile ohne Bewegung ein und wacht beim Antippen auf.
// „Mit Maki reden“ öffnet den Chat (dasselbe Ereignis wie „Manni fragen“). Nichts wird gespeichert, nichts geht an ein Modell.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';
import { MakiFigur } from './MakiFigur';
import { MAKI, MAKI_SPIEL, makiGruss, type MakiZustand } from './figur';
import { MakiSpieleHost, makiSpieleOeffnen } from './Spiele';

/** Nach so vielen Sekunden ohne Bewegung schläft Maki ein. */
const EINSCHLAFEN_NACH = 75;

/** Sprechblase mit Schreibmaschine (wie `typeBubble` im Studio). */
export function MakiBlase({ text, onFertig }: { text: string; onFertig?: () => void }) {
  const [n, setN] = useState(0);
  const fertigRef = useRef(onFertig);
  fertigRef.current = onFertig;
  useEffect(() => {
    const ruhig = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (ruhig) { setN(text.length); fertigRef.current?.(); return; }
    setN(0);
    let i = 0;
    const id = window.setInterval(() => {
      i += 1; setN(i);
      if (i >= text.length) { window.clearInterval(id); fertigRef.current?.(); }
    }, 28);
    return () => window.clearInterval(id);
  }, [text]);
  return (
    <div role="status" aria-label={text} style={{ position: 'relative', background: hauch(.06), border: `1px solid ${MAKI.akzent}40`,
      borderRadius: 18, padding: '12px 16px', color: C.ink, fontFamily: SCHRIFT.display, fontSize: TYP.titel, lineHeight: 1.35, minHeight: 50 }}>
      <span aria-hidden style={{ position: 'absolute', left: -7, top: 22, width: 12, height: 12, transform: 'rotate(45deg)', background: 'inherit',
        borderLeft: `1px solid ${MAKI.akzent}40`, borderBottom: `1px solid ${MAKI.akzent}40` }} />
      <span aria-hidden>{text.slice(0, n)}</span>
    </div>
  );
}

export function MakiBegleiter() {
  const [zustand, setZustand] = useState<MakiZustand>('spricht');
  const [satz, setSatz] = useState('');
  const naechster = useRef(0);
  const ruheSeit = useRef(Date.now());

  useEffect(() => {
    // formatToParts: „de-DE“ formatiert sonst „12 Uhr“ — Number() ergäbe NaN und Maki sagte mittags „Schon spät“.
    const teil = new Intl.DateTimeFormat('de-DE', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Europe/Berlin' }).formatToParts(new Date()).find(t => t.type === 'hour');
    const stunde = Number(teil?.value ?? 12);
    setSatz(makiGruss(stunde));
    naechster.current = Math.floor(Math.random() * MAKI_SPIEL.length);
  }, []);

  // Einschlafen nach einer Weile ohne Bewegung — wie im Studio („Zzz … tipp mich an.“).
  useEffect(() => {
    const wach = () => { ruheSeit.current = Date.now(); };
    window.addEventListener('pointermove', wach, { passive: true });
    window.addEventListener('keydown', wach);
    const id = window.setInterval(() => {
      if (Date.now() - ruheSeit.current > EINSCHLAFEN_NACH * 1000) setZustand(z => (z === 'bereit' ? 'schlaeft' : z));
    }, 5000);
    return () => { window.removeEventListener('pointermove', wach); window.removeEventListener('keydown', wach); window.clearInterval(id); };
  }, []);

  const fertig = useCallback(() => setZustand(z => (z === 'spricht' ? 'bereit' : z)), []);

  const antippen = () => {
    ruheSeit.current = Date.now();
    if (zustand === 'schlaeft') { setZustand('spricht'); setSatz('Oh! Ich war kurz weg. Da bin ich wieder.'); return; }
    setZustand('freut');
    const s = MAKI_SPIEL[naechster.current % MAKI_SPIEL.length];
    naechster.current += 1;
    window.setTimeout(() => { setZustand('spricht'); setSatz(s); }, 700);
  };

  const reden = () => window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe' } }));

  return (
    <section aria-label="Maki" style={{ display: 'flex', alignItems: 'center', gap: 14, margin: '4px 0 16px' }}>
      <MakiFigur groesse={92} zustand={zustand} onAntippen={antippen} titel="Maki — antippen" />
      <div style={{ display: 'grid', gap: 8, minWidth: 0, flex: '1 1 auto' }}>
        {satz ? <MakiBlase text={satz} onFertig={fertig} /> : <div style={{ minHeight: 50 }} />}
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', paddingLeft: 4 }}>
          <button type="button" onClick={reden} className="fassbar"
            style={{ background: 'none', border: 'none', padding: '10px 0', minHeight: 44, color: C.aktiv, fontSize: TYP.body, fontWeight: 600, cursor: 'pointer' }}>
            Mit Maki reden ›
          </button>
          <button type="button" onClick={zustand === 'schlaeft' ? antippen : makiSpieleOeffnen} className="fassbar"
            style={{ background: 'none', border: 'none', padding: '10px 0', minHeight: 44, color: C.inkDim, fontSize: TYP.body, cursor: 'pointer' }}>
            {zustand === 'schlaeft' ? 'Aufwecken' : 'Spielen'}
          </button>
        </div>
      </div>
      <MakiSpieleHost />
    </section>
  );
}
