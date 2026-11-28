'use client';

// ─── Landingpage — Formular der Warteliste (28.11.) ────────────────────────────────────────────────────────────────────────────────
// Sendet nur über `onSubmit` an POST /api/warteliste (Honigtopf `webseite`, signierter Stempel der Seite). Immer dieselbe Antwort —
// ob die Adresse neu war oder schon auf der Liste stand. Es geht nichts automatisch raus: wir melden uns persönlich.

import { useState, type FormEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import s from './landing.module.css';

const WER_MAX = 500;

export function WartelisteFormular({ stempel }: { stempel: string }) {
  const [namen, setNamen] = useState('');
  const [email, setEmail] = useState('');
  const [wer, setWer] = useState('');
  const [kenntnis, setKenntnis] = useState(false);
  const [webseite, setWebseite] = useState('');
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const [danke, setDanke] = useState<string | null>(null);

  const senden = async (e: FormEvent) => {
    e.preventDefault();
    if (laeuft) return;
    setFehler(null);
    if (!kenntnis) { setFehler('Bitte den Datenschutzhinweis zur Kenntnis nehmen.'); return; }
    setLaeuft(true);
    try {
      const r = await fetch('/api/warteliste', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin',
        body: JSON.stringify({ namen, email, wer, kenntnisnahme: true, stempel, webseite }),
      });
      const j = await r.json().catch(() => null) as { ok?: boolean; text?: string; fehler?: string } | null;
      if (r.ok && j?.ok) setDanke(j.text ?? 'Danke!');
      else setFehler(j?.fehler ?? 'Das hat gerade nicht geklappt. Bitte gleich noch einmal versuchen.');
    } catch {
      setFehler('Keine Verbindung. Bitte gleich noch einmal versuchen.');
    } finally { setLaeuft(false); }
  };

  if (danke) return <p className={s.danke} role="status"><CheckCircle2 size={22} aria-hidden="true" />{danke}</p>;

  return (
    <form onSubmit={senden} noValidate>
      <div className={s.feld}>
        <label htmlFor="wl-namen">Wie heißt ihr?</label>
        <input id="wl-namen" className={s.eingabe} value={namen} onChange={e => setNamen(e.target.value)} maxLength={120} autoComplete="name" required placeholder="z. B. Sam und Robin" />
      </div>
      <div className={s.feld}>
        <label htmlFor="wl-mail">E-Mail-Adresse</label>
        <input id="wl-mail" className={s.eingabe} type="email" inputMode="email" value={email} onChange={e => setEmail(e.target.value)} maxLength={160} autoComplete="email" required />
      </div>
      <div className={s.feld}>
        <label htmlFor="wl-wer">Wer seid ihr? <span style={{ fontWeight: 400 }}>(freiwillig)</span></label>
        <textarea id="wl-wer" className={s.eingabe} value={wer} onChange={e => setWer(e.target.value)} maxLength={WER_MAX} placeholder="Ein, zwei Sätze zu euch — was ihr macht, was euch im Alltag zu zweit fehlt." />
        <span className={s.zaehler} aria-live="polite">{wer.length} / {WER_MAX}</span>
      </div>
      {/* Honigtopf: Menschen sehen das Feld nicht. */}
      <div className={s.honig} aria-hidden="true">
        <label htmlFor="wl-webseite">Webseite</label>
        <input id="wl-webseite" tabIndex={-1} autoComplete="off" value={webseite} onChange={e => setWebseite(e.target.value)} />
      </div>
      <label className={s.haken}>
        <input type="checkbox" checked={kenntnis} onChange={e => setKenntnis(e.target.checked)} />
        <span>Ich habe den Datenschutzhinweis unten zur Kenntnis genommen.</span>
      </label>
      {fehler && <p className={s.fehler} role="alert">{fehler}</p>}
      <button type="submit" className={s.haupt} disabled={laeuft}>{laeuft ? 'Wird gesendet …' : 'Auf die Warteliste'}</button>
    </form>
  );
}
