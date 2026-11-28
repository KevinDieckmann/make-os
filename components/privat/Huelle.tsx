'use client';

// ─── Zuhause — die Hülle der privaten Instanz (28.11., Entwurf „A · Unser Zuhause“) ────────────────────────────────────────────
// Statt Leiste links und Kopf oben: das Datum und die Zeichen des Haushalts, darunter die vier Räume als Pillen (Heute · Wir · Zuhause ·
// Ich) und ein ruhiges „Mehr“ für alles Übrige (Kalender, Aufgaben, Planung, Finanzen, Kontakte, Unternehmen, Einstellungen, Suche,
// Melden). Unten die dunkle Pille „Maki, was steht noch an?“ — sie öffnet das vorhandene Gespräch (ZoePanel, Ereignis `make-zoe-fragen`)
// mit dem getippten Text; das Mikrofon öffnet es zum Sprechen. Nur in der privaten Instanz eingehängt (app/os/layout.tsx) — volle und
// Business-Instanz zeichnen den Rahmen wie bisher. Handy zuerst (375 px), Ziele ≥ 44 px, Eingaben 16 px. Stil: app/globals.css `.zh-*`.

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { RAEUME, MEHR_EINTRAEGE, aktiverRaum, kuerzel } from '@/lib/make-one/zuhause-raeume';
import { ZOE_FRAGEN_EREIGNIS } from '@/lib/zoe/crm-bezug';
import { assistentName } from '@/lib/make-one/assistent';
import { Glocke } from '@/components/os/Glocke';

export interface HuellePerson { id: string; name: string }

export function PrivatHuelle({ personen, children }: { personen: HuellePerson[]; children: React.ReactNode }) {
  const [mehr, setMehr] = useState(false);
  return (
    <div className="zh-huelle">
      <header className="zh-kopf">
        <Datum />
        <div className="zh-kopf-rechts">
          <Glocke />
          <div className="zh-zeichen" aria-label="Euer Haushalt">
            {personen.slice(0, 4).map((p, i) => (
              <span key={p.id} className={`zh-zeichen-eins ${i % 2 ? 'zh-zwei' : 'zh-eins'}`} title={p.name} aria-hidden>{kuerzel(p.name)}</span>
            ))}
          </div>
        </div>
      </header>
      <Suspense fallback={<nav className="zh-raeume" aria-label="Räume" />}>
        <RaumLeiste mehrOffen={mehr} onMehr={() => setMehr(m => !m)} />
      </Suspense>
      {mehr && <MehrBlatt onZu={() => setMehr(false)} />}
      <main className="zh-inhalt">{children}</main>
      <MakiPille />
    </div>
  );
}

function Datum() {
  const [d, setD] = useState('');
  useEffect(() => { setD(new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Berlin' })); }, []);
  return <span className="zh-datum" suppressHydrationWarning>{d}</span>;
}

function RaumLeiste({ mehrOffen, onMehr }: { mehrOffen: boolean; onMehr: () => void }) {
  const pfad = usePathname() ?? '/os';
  const raum = aktiverRaum(pfad, useSearchParams()?.get('raum'));
  return (
    <nav className="zh-raeume" aria-label="Räume">
      {RAEUME.map(r => (
        <Link key={r.id} href={r.href} className={`zh-pille${raum === r.id ? ' zh-an' : ''}`} aria-current={raum === r.id ? 'page' : undefined}>{r.name}</Link>
      ))}
      <button type="button" className={`zh-pille zh-mehr${mehrOffen ? ' zh-an' : ''}`} aria-expanded={mehrOffen} aria-controls="zh-mehr" onClick={onMehr}>Mehr</button>
    </nav>
  );
}

function MehrBlatt({ onZu }: { onZu: () => void }) {
  const pfad = usePathname();
  const erster = useRef(pfad);
  // Beim Wechsel der Seite (ein Punkt wurde gewählt) schließt das Blatt; Escape schließt auch.
  useEffect(() => { if (pfad !== erster.current) onZu(); }, [pfad, onZu]);
  useEffect(() => {
    const t = (e: KeyboardEvent) => { if (e.key === 'Escape') onZu(); };
    window.addEventListener('keydown', t);
    return () => window.removeEventListener('keydown', t);
  }, [onZu]);
  const ereignis = (name: string) => { onZu(); window.dispatchEvent(new Event(name)); };
  return (
    <div id="zh-mehr" className="zh-mehr-blatt" role="dialog" aria-label="Mehr">
      <ul>
        {MEHR_EINTRAEGE.map(e => <li key={e.href}><Link href={e.href} onClick={onZu}>{e.label}</Link></li>)}
        <li><button type="button" onClick={() => ereignis('make-suche')}>Suchen</button></li>
        <li><button type="button" onClick={() => ereignis('make-idee')}>Problem oder Idee melden</button></li>
      </ul>
    </div>
  );
}

/** Die Pille unten: Text → das Gespräch öffnet sich mit dieser Frage; Mikrofon → das Gespräch öffnet sich (Sprechen dort). */
function MakiPille() {
  const [text, setText] = useState('');
  const name = assistentName();
  const oeffnen = (frage?: string) => {
    window.dispatchEvent(new CustomEvent(ZOE_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', ...(frage ? { text: frage } : {}) } }));
    if (frage) textUebergeben(frage, name);
  };
  return (
    <form className="zh-maki" role="search" aria-label={`${name} fragen`}
      onSubmit={e => { e.preventDefault(); const t = text.trim(); oeffnen(t || undefined); setText(''); }}>
      <span className="zh-maki-punkt" aria-hidden />
      <label htmlFor="zh-maki-feld" className="zh-unsichtbar">{name} fragen</label>
      <input id="zh-maki-feld" value={text} onChange={e => setText(e.target.value)} placeholder={`${name}, was steht noch an?`} autoComplete="off" enterKeyHint="send" maxLength={2000} />
      <button type="button" className="zh-maki-mikro" aria-label="Sprechen" onClick={() => oeffnen()}>
        <svg aria-hidden width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
      </button>
    </form>
  );
}

/** Das Gespräch (components/os/ZoePanel.tsx) wird hier nicht verändert: der getippte Text kommt über das Eingabefeld des geöffneten Gesprächs an
 *  (nativer Setter + input-Ereignis, damit React ihn übernimmt). Gesendet wird erst dort per Enter/Klick. Findet sich das Feld nicht, öffnet
 *  sich das Gespräch leer. */
function textUebergeben(text: string, name: string, versuch = 0) {
  const feld = document.querySelector<HTMLTextAreaElement>(`textarea[aria-label="Nachricht an ${CSS.escape(name)}"]`)
    ?? document.querySelector<HTMLTextAreaElement>('textarea[aria-label^="Nachricht an "]');
  if (!feld) { if (versuch < 20) requestAnimationFrame(() => textUebergeben(text, name, versuch + 1)); return; }
  const setzer = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
  setzer?.call(feld, text);
  feld.dispatchEvent(new Event('input', { bubbles: true }));
  feld.focus();
}
