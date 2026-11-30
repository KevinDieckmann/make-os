'use client';

// ─── Ziele & Zukunft zu zweit — die Seite (29.11., Private App Etappe C) ────────────────────────────────────────────────────────
// Reiter über `?r=` (Gleichrangiges tauschen = replace): Ziele · Träume · Rückblick · Grenzen · Woher wir kommen · Familienrunde.
// Daten nur über /api/familie/zukunft (Sicht der Person); Rückblick über /api/familie/monats-check, Familienrunde über /api/familie/runde.

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { WEG } from '@/lib/wege';
import { useZukunft } from './daten';
import { Meldung } from './teile';
import { Zielkarten } from './Zielkarten';
import { Traumboard } from './Traumboard';
import { Rueckblick } from './Rueckblick';
import { Grenzkarte } from './Grenzkarte';
import { Woher } from './Woher';
import { Familienrunde } from './Familienrunde';

const REITER = [
  { id: 'ziele', text: 'Ziele' },
  { id: 'traeume', text: 'Träume' },
  { id: 'rueckblick', text: 'Rückblick' },
  { id: 'grenzen', text: 'Grenzen' },
  { id: 'woher', text: 'Woher wir kommen' },
  { id: 'runde', text: 'Familienrunde' },
] as const;
type ReiterId = (typeof REITER)[number]['id'];

export function Zukunft() {
  const api = useZukunft();
  const such = useSearchParams();
  const router = useRouter();
  const pfad = usePathname();
  const roh = such.get('r');
  const reiter: ReiterId = REITER.some(r => r.id === roh) ? (roh as ReiterId) : 'ziele';
  const wechsel = (r: ReiterId) => router.replace(`${pfad}?r=${r}`, { scroll: false });

  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel">Ziele & Zukunft</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Wohin ihr wollt, woher ihr kommt — und was euch dabei schützt.</p>
      </div>
      <nav className="zh-reiter" aria-label="Bereiche">
        {REITER.map(r => (
          <button key={r.id} type="button" className={`zh-pille${r.id === reiter ? ' zh-an' : ''}`} aria-current={r.id === reiter ? 'page' : undefined} onClick={() => wechsel(r.id)}>{r.text}</button>
        ))}
      </nav>
      {!api.d ? (api.fehler ? <Meldung text={api.fehler} fehler /> : <p className="zh-leise">Einen Moment …</p>) : (
        <>
          {reiter === 'ziele' && <Zielkarten api={api} />}
          {reiter === 'traeume' && <Traumboard api={api} />}
          {reiter === 'rueckblick' && <Rueckblick api={api} />}
          {reiter === 'grenzen' && <Grenzkarte key={api.d.grenzen?.stand ?? 'neu'} api={api} />}
          {reiter === 'woher' && <Woher api={api} />}
          {reiter === 'runde' && <Familienrunde heute={api.d.heute} />}
        </>
      )}
      <Link href={WEG.wir()} className="zh-link" style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}>Zurück zu „Wir“ ›</Link>
    </div>
  );
}
