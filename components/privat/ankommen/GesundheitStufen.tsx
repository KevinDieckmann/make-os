'use client';

// ─── Ankommen › Gesundheit: die drei Stufen der Art.-9-Einwilligung (29.11.) ───────────────────────────────────────────────────────────
// Nur Darstellung — Wortlaut, Fassung und Reihenfolge kommen vom Server (GET/POST /api/datenschutz/gesundheit, nur die Person selbst).
// Der Wortlaut wird vollständig gezeigt (Einwilligung nur auf den Text, den man gesehen hat). Widerruf jederzeit hier oder unter Datenschutz.

import { useCallback, useEffect, useState } from 'react';

type Zweck = 'verarbeiten' | 'ki' | 'partner';
interface Antwort { stand: Record<Zweck, { an: boolean }>; fassung: string; texte: { zweck: Zweck; titel: string; text: string }[] }

const KURZ: Record<Zweck, string> = {
  verarbeiten: 'Stufe 1 · Hier speichern und für dich auswerten',
  ki: 'Stufe 2 · Maki darf deine Werte kennen',
  partner: 'Stufe 3 · Dein Partner darf sie sehen',
};

export function GesundheitStufen() {
  const [d, setD] = useState<Antwort | null>(null);
  const [offen, setOffen] = useState<Zweck | null>(null);
  const [meldung, setMeldung] = useState('');
  const laden = useCallback(() => {
    void fetch('/api/datenschutz/gesundheit', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then(x => setD(x)).catch(() => setD(null));
  }, []);
  useEffect(() => { laden(); }, [laden]);

  async function setzen(zweck: Zweck, an: boolean) {
    if (!d) return;
    setMeldung('');
    const r = await fetch('/api/datenschutz/gesundheit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ zweck, an, fassung: d.fassung }) })
      .then(async x => ({ ok: x.ok, j: await x.json().catch(() => ({})) })).catch(() => ({ ok: false, j: {} as { error?: string } }));
    if (!r.ok) setMeldung((r.j as { error?: string }).error ?? 'Das hat nicht geklappt.');
    laden();
  }

  if (!d) return <p className="zh-leise">Einen Moment …</p>;
  return (
    <div className="zh-karten">
      {d.texte.map((t, i) => {
        const an = !!d.stand[t.zweck]?.an;
        const vorher = i === 0 || !!d.stand[d.texte[i - 1].zweck]?.an;
        return (
          <div key={t.zweck} className="zh-frage" style={{ display: 'grid', gap: 10, opacity: vorher || an ? 1 : 0.6 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, justifyContent: 'space-between', flexWrap: 'wrap' }}>
              <strong style={{ fontSize: 16 }}>{KURZ[t.zweck]}</strong>
              <button type="button" role="switch" aria-checked={an} aria-label={KURZ[t.zweck]} disabled={!vorher && !an}
                className={`zh-schalter${an ? ' zh-an' : ''}`} onClick={() => void setzen(t.zweck, !an)}>
                <span aria-hidden />{an ? 'Erlaubt' : 'Nicht erlaubt'}
              </button>
            </div>
            <button type="button" className="zh-link" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 14, minHeight: 32 }}
              aria-expanded={offen === t.zweck} onClick={() => setOffen(o => (o === t.zweck ? null : t.zweck))}>
              {offen === t.zweck ? 'Wortlaut zuklappen' : 'Genauer Wortlaut'} ›
            </button>
            {offen === t.zweck && <p className="zh-leise" style={{ fontSize: 14, lineHeight: 1.55 }}><strong>{t.titel}.</strong> {t.text}</p>}
            {!vorher && !an && <p className="zh-leise" style={{ fontSize: 14 }}>Erst möglich, wenn die Stufe davor erlaubt ist.</p>}
          </div>
        );
      })}
      {meldung && <p className="zh-leise" role="alert">{meldung}</p>}
      <p className="zh-leise" style={{ fontSize: 14 }}>Ohne Stufe 1 speichert die App keine Gesundheitswerte von dir. Fürs Teilen mit deinem Partner wählst du unter Konto zusätzlich, mit wem.</p>
    </div>
  );
}
