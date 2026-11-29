'use client';

// ─── Ziele & Zukunft — kleine Bausteine im Zuhause-Stil (29.11.) ───────────────────────────────────────────────────────────────
import type { WennDann } from '@/lib/familie/zukunft-grund';

export function Feld({ label, wert, onAendern, mehrzeilig, max, platzhalter, typ = 'text' }: { label: string; wert: string; onAendern: (v: string) => void; mehrzeilig?: boolean; max: number; platzhalter?: string; typ?: 'text' | 'date' }) {
  return (
    <label className="zh-feld-block">
      <span>{label}</span>
      {mehrzeilig
        ? <textarea className="zh-textfeld" value={wert} maxLength={max} placeholder={platzhalter} onChange={e => onAendern(e.target.value)} />
        : <input className="zh-feld" type={typ} value={wert} maxLength={max} placeholder={platzhalter} onChange={e => onAendern(e.target.value)} />}
    </label>
  );
}

export function WennDannFeld({ wert, onAendern }: { wert: WennDann; onAendern: (w: WennDann) => void }) {
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <Feld label="Wenn …" wert={wert.wenn} max={200} platzhalter="es Sonntag 10 Uhr ist" onAendern={v => onAendern({ ...wert, wenn: v })} />
      <Feld label="… dann" wert={wert.dann} max={200} platzhalter="legen wir die Handys in die Schublade" onAendern={v => onAendern({ ...wert, dann: v })} />
    </div>
  );
}

export function Meldung({ text, fehler }: { text: string | null; fehler?: boolean }) {
  if (!text) return null;
  return <p className={`zh-meldung${fehler ? ' zh-meldung-fehler' : ''}`} role={fehler ? 'alert' : 'status'}>{text}</p>;
}

export function WahlReihe<T extends string>({ werte, wahl, onWahl, text, beschriftung }: { werte: readonly T[]; wahl: T | T[]; onWahl: (w: T) => void; text: (w: T) => string; beschriftung: string }) {
  const an = (w: T) => (Array.isArray(wahl) ? wahl.includes(w) : wahl === w);
  return (
    <div className="zh-wahl-reihe" role="group" aria-label={beschriftung}>
      {werte.map(w => <button key={w} type="button" className="zh-knopf-leise" aria-pressed={an(w)} onClick={() => onWahl(w)}>{text(w)}</button>)}
    </div>
  );
}

export function Leer({ children }: { children: React.ReactNode }) {
  return <p className="zh-leise" style={{ padding: '14px 16px', background: '#FFFFFF', borderRadius: 18 }}>{children}</p>;
}

/** Datum lang (Berliner Kalendertag „YYYY-MM-DD“, auch „YYYY-MM“ und „YYYY“). */
export function datumText(d: string): string {
  if (/^\d{4}$/.test(d)) return d;
  if (/^\d{4}-\d{2}$/.test(d)) return new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}-15T12:00:00Z`));
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) return new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${d}T12:00:00Z`));
  return d;
}
