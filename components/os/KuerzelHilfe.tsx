'use client';
// ─── Tastenkürzel-Fenster „?“ (25.12., Bewertung „10/10“) ────────────────────────────────────────────────────────────────────────────
// „?“ auf jeder Seite (nie in Eingabefeldern) zeigt die allgemeinen Kürzel und die der aktuellen Seite — eine Liste in lib/make-one/kuerzel.ts.
// Auch über das Ereignis `make-kuerzel` zu öffnen (Befehlspalette). In der Prozess-Werkstatt bleibt ihr eigenes Fenster.
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { FARBE as C, TYP, SCHRIFT } from '@/lib/make-one/design';
import { hauch } from '@/lib/make-one/hauch';
import { kuerzelFuer, kuerzelHilfeAus } from '@/lib/make-one/kuerzel';

export const KUERZEL_EREIGNIS = 'make-kuerzel';

const inEingabe = (t: EventTarget | null): boolean => {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

export function KuerzelHilfe() {
  const pfad = usePathname() ?? '/os';
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOffen(false); return; }
      if (e.key !== '?' || e.metaKey || e.ctrlKey || e.altKey || inEingabe(e.target) || kuerzelHilfeAus(window.location.pathname)) return;
      e.preventDefault();
      setOffen(o => !o);
    };
    const auf = () => setOffen(true);
    window.addEventListener('keydown', taste);
    window.addEventListener(KUERZEL_EREIGNIS, auf);
    return () => { window.removeEventListener('keydown', taste); window.removeEventListener(KUERZEL_EREIGNIS, auf); };
  }, []);
  useEffect(() => { setOffen(false); }, [pfad]);
  if (!offen) return null;
  const gruppen = kuerzelFuer(pfad);
  return (
    <div onClick={() => setOffen(false)} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(5,7,8,.62)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '12vh', paddingInline: 16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Tastenkürzel" style={{ width: 'min(560px, 100%)', maxHeight: '72vh', overflowY: 'auto', background: C.flaeche, borderRadius: 16, boxShadow: '0 30px 80px -20px rgba(0,0,0,.8)', border: `1px solid ${hauch(.07)}`, padding: '18px 22px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 12, marginBottom: 6 }}>
          <h2 style={{ margin: 0, fontFamily: SCHRIFT.display, fontSize: TYP.titel, fontWeight: 700, color: C.ink }}>Tastenkürzel</h2>
          <button type="button" onClick={() => setOffen(false)} aria-label="Schließen" style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontSize: TYP.body, minWidth: 44, minHeight: 44 }}>✕</button>
        </div>
        {gruppen.map(g => (
          <section key={g.id} style={{ marginTop: 14 }}>
            <div style={{ fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise, marginBottom: 6 }}>{g.titel}</div>
            <dl style={{ display: 'grid', gridTemplateColumns: 'minmax(110px, auto) 1fr', gap: '6px 16px', margin: 0 }}>
              {g.kuerzel.map(k => (
                <div key={k.taste} style={{ display: 'contents' }}>
                  <dt><kbd style={{ fontFamily: SCHRIFT.mono, fontSize: TYP.bedien, color: C.ink, padding: '2px 8px', borderRadius: 6, background: hauch(.06), border: `1px solid ${hauch(.1)}`, whiteSpace: 'nowrap' }}>{k.taste}</kbd></dt>
                  <dd style={{ margin: 0, fontSize: TYP.body, color: C.inkDim }}>{k.was}</dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>
  );
}
