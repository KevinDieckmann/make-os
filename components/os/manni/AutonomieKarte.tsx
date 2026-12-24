'use client';
// ─── Vision Control: Autonomie-Stufen je Bereich (24.12., MANNI_AUTONOMIE_PLAN.md Phase A, Schritte 1–3) ─────────────────────────────
// Zeigt je Bereich (Aufgaben anlegen · Notizen im Brain) einen Schalter „Manni macht das selbst“ für den Modus der Seite, die heute selbst
// erledigten Karten und das gemessene Vertrauen. Rechnet nichts: Stufen, Liste und Vertrauen kommen aus GET /api/manni/autonomie, Setzen über
// POST mit Stand (409 → neu laden). Was „selbst“ werden darf, entscheidet allein der Server (nur eigene, interne, umkehrbare Handgriffe).
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Hinweis, Karte, Schalter } from '../ui';
import { FARBE } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';

type Stufe = 'vorschlag' | 'selbst';
type Bereich = { id: string; name: string; erklaerung: string };
type Selbst = { id: string; zeit: string; werkzeug: string; titel: string; space: 'business' | 'privat'; ok: boolean };
type Vertrauen = { bereich: string; space: 'business' | 'privat'; angenommen: number; abgelehnt: number; vorschlagen: boolean };
type Stand = { stufen: Record<string, Stufe>; stand: string; bereiche: Bereich[]; heute: Selbst[]; vertrauen: Vertrauen[] };

function wo(werkzeug: string, space: 'business' | 'privat'): string {
  return werkzeug === 'create_task' ? WEG.aufgaben({ space }) : WEG.manniBrain(space);
}

export function AutonomieKarte({ privat }: { privat: boolean }) {
  const space: 'business' | 'privat' = privat ? 'privat' : 'business';
  const [d, setD] = useState<Stand | null>(null);
  const [fehler, setFehler] = useState(false);
  const [meldung, setMeldung] = useState<string | null>(null);

  const laden = useCallback(() => {
    setFehler(false);
    fetch('/api/manni/autonomie', { cache: 'no-store' })
      .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .then((x: Stand & { ok?: boolean }) => { if (!x.ok || !Array.isArray(x.bereiche)) throw new Error('form'); setD(x); })
      .catch(() => { setD(null); setFehler(true); });
  }, []);
  useEffect(() => { laden(); }, [laden]);

  const setzen = async (bereich: string, an: boolean) => {
    if (!d) return;
    setMeldung(null);
    const r = await fetch('/api/manni/autonomie', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stufen: { ...d.stufen, [`${space}:${bereich}`]: an ? 'selbst' : 'vorschlag' }, stand: d.stand }),
    }).catch(() => null);
    if (!r || !r.ok) {
      const t = r ? ((await r.json().catch(() => ({}))) as { error?: string }).error : undefined;
      setMeldung(r?.status === 409 ? 'Zwischendurch geändert — der neue Stand ist geladen, bitte noch einmal.' : (t ?? 'Nicht gespeichert — bitte noch einmal.'));
    }
    laden();
  };

  if (fehler) return <Hinweis art="achtung">Autonomie-Stufen konnten nicht geladen werden. <button type="button" onClick={laden} style={{ textDecoration: 'underline' }}>Erneut laden</button></Hinweis>;
  if (!d) return null;
  const heute = d.heute.filter(h => h.space === space);
  const vertrauen = d.vertrauen.filter(v => v.space === space);

  return (
    <Karte>
      <div style={{ display: 'grid', gap: 12 }}>
        <div style={{ fontSize: 15, fontWeight: 600 }}>Was Manni selbst erledigt</div>
        <div style={{ fontSize: 13, color: FARBE.inkDim }}>Alles mit Wirkung nach außen, Geld oder Löschen bleibt immer eine Karte zum Freigeben.</div>
        <div style={{ fontSize: 13, color: FARBE.inkDim }}>Alles sofort anhalten und die Kosten von heute sehen: <Link href={WEG.agenten()}>Agenten › Not-Aus und Kosten</Link></div>
        {d.bereiche.map(b => {
          const an = d.stufen[`${space}:${b.id}`] === 'selbst';
          const v = vertrauen.find(x => x.bereich === b.id);
          return (
            <div key={b.id} style={{ display: 'grid', gap: 4 }}>
              {b.id === 'notizen'
                ? <Schalter an={an} onChange={x => { void setzen(b.id, x); }} erklaerung="manni.autonomie.notizen">{b.name}</Schalter>
                : <Schalter an={an} onChange={x => { void setzen(b.id, x); }} erklaerung="manni.autonomie.aufgaben">{b.name}</Schalter>}
              {v && (v.angenommen + v.abgelehnt > 0) && (
                <div style={{ fontSize: 13, color: FARBE.inkDim }}>
                  {v.angenommen} angenommen · {v.abgelehnt} abgelehnt (30 Tage){!an && v.vorschlagen ? ' — passt fast immer, du kannst das an Manni abgeben.' : ''}
                </div>
              )}
            </div>
          );
        })}
        {meldung && <Hinweis art="achtung">{meldung}</Hinweis>}
        <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>Heute selbst gemacht</div>
        <div style={{ fontSize: 13, color: FARBE.inkDim }}>Passt etwas nicht, öffne es und lösche es dort — es liegt dann 30 Tage im Papierkorb.</div>
        {heute.length === 0
          ? <div style={{ fontSize: 13, color: FARBE.inkDim }}>Noch nichts.</div>
          : <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, fontSize: 13 }}>
              {heute.map(h => (
                <li key={h.id}>
                  {h.ok ? '' : 'Nicht geklappt: '}{h.titel}{' '}
                  {h.ok && <Link href={wo(h.werkzeug, space)} style={{ color: FARBE.inkDim, textDecoration: 'underline' }}>öffnen</Link>}
                </li>
              ))}
            </ul>}
      </div>
    </Karte>
  );
}
