'use client';

// ─── Ankommen › Sicherheit: zweiten Faktor einrichten (29.11.) ──────────────────────────────────────────────────────────────────────────
// Derselbe Weg wie Konto › Zweiter Faktor (POST /api/konto/zwei-faktor: beginnen → bestätigen → Wiederherstellungscodes einmal zeigen),
// nur der Einrichtungs-Teil; Ausschalten bleibt im Konto (Passwort + Code). Nach dem Bestätigen meldet der Server alle anderen Geräte ab.

import { useState } from 'react';

const post = (body: Record<string, unknown>) => fetch('/api/konto/zwei-faktor', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  .then(r => r.json()).catch(() => ({ error: 'Gerade nicht erreichbar.' }));

export function ZweiFaktorEinrichten({ an, onAn }: { an: boolean; onAn: () => void }) {
  const [phase, setPhase] = useState<'start' | 'einrichten' | 'codes'>('start');
  const [geheimnis, setGeheimnis] = useState('');
  const [link, setLink] = useState('');
  const [code, setCode] = useState('');
  const [codes, setCodes] = useState<string[]>([]);
  const [meldung, setMeldung] = useState('');

  async function beginnen() {
    setMeldung('');
    const r = await post({ aktion: 'beginnen' });
    if (r.error) { setMeldung(r.error); return; }
    setGeheimnis(r.geheimnis ?? ''); setLink(r.link ?? ''); setPhase('einrichten');
  }
  async function bestaetigen() {
    setMeldung('');
    const r = await post({ aktion: 'bestaetigen', code: code.replace(/\s/g, '') });
    if (r.error) { setMeldung(r.error); return; }
    setCodes(r.codes ?? []); setPhase('codes'); onAn();
  }

  if (phase === 'codes') {
    return (
      <div className="zh-frage" style={{ display: 'grid', gap: 12 }}>
        <strong>Geschafft — der zweite Faktor ist an.</strong>
        <p className="zh-leise">Diese Wiederherstellungscodes gelten je einmal, falls das Handy weg ist. Leg sie jetzt in deinen Passwort-Manager — sie werden nie wieder angezeigt.</p>
        <div className="zh-ankommen-codes">{codes.map(c => <code key={c}>{c}</code>)}</div>
      </div>
    );
  }
  if (an) {
    return (
      <div className="zh-frage" style={{ display: 'grid', gap: 6 }}>
        <strong>Dein zweiter Faktor ist schon an.</strong>
        <p className="zh-leise">Ausschalten oder Geräte verwalten kannst du unter Einstellungen › Konto.</p>
      </div>
    );
  }
  if (phase === 'einrichten') {
    return (
      <div className="zh-frage" style={{ display: 'grid', gap: 12 }}>
        <ol className="zh-ankommen-liste">
          <li>Öffne die Passwörter- oder Authenticator-App (Apple Passwörter, Google Authenticator, 1Password).</li>
          <li>Am Handy: <a className="zh-link" href={link}>direkt in der App öffnen ›</a> — sonst diesen Schlüssel eintippen:</li>
        </ol>
        <code className="zh-ankommen-schluessel">{geheimnis.replace(/(.{4})/g, '$1 ').trim()}</code>
        <form style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }} onSubmit={e => { e.preventDefault(); if (code.replace(/\s/g, '').length === 6) void bestaetigen(); }}>
          <label className="zh-unsichtbar" htmlFor="ankommen-code">Sechsstelliger Code aus der App</label>
          <input id="ankommen-code" className="zh-feld" placeholder="Sechsstelliger Code" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" style={{ letterSpacing: '.15em' }} />
          <button type="submit" className="zh-knopf" disabled={code.replace(/\s/g, '').length !== 6}>Bestätigen</button>
        </form>
        {meldung && <p className="zh-leise" role="alert">{meldung}</p>}
        <p className="zh-leise" style={{ fontSize: 14 }}>Nach dem Bestätigen werden deine anderen Geräte abgemeldet — dort einfach neu anmelden.</p>
      </div>
    );
  }
  return (
    <div className="zh-frage" style={{ display: 'grid', gap: 12 }}>
      <p className="zh-leise">Beim Anmelden gibst du dann zusätzlich einen Sechssteller aus der App ein. Auf gemerkten Geräten seltener.</p>
      <div><button type="button" className="zh-knopf" onClick={() => void beginnen()}>Jetzt einrichten</button></div>
      {meldung && <p className="zh-leise" role="alert">{meldung}</p>}
    </div>
  );
}
