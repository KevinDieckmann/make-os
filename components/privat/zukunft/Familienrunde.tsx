'use client';

// ─── Familienrunde (29.11., Etappe C, Rang 13) — als „Praxis“ gekennzeichnet ────────────────────────────────────────────────────
// Ein kleines Wochenritual: jede in der Runde sagt ihren schönsten Moment und einen Wunsch. Eigener Bestand (`familienrunde--<haushalt>`),
// nie in Paarfragen, Index oder KI. Es zählt nichts — keine Serien, keine Zahlen.

import { useCallback, useEffect, useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import type { Familienrunde as Runde, RundenBeitrag } from '@/lib/familie/familienrunde';
import { Meldung, Leer, datumText } from './teile';

interface Daten { ok: true; person: string; fragen: { highlight: string; wunsch: string }; praxis: string; runden: (Runde & { stand: string })[] }

export function Familienrunde({ heute }: { heute: string }) {
  const [d, setD] = useState<Daten | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [beitraege, setBeitraege] = useState<RundenBeitrag[]>([{ wer: '', highlight: '', wunsch: '' }]);
  const [notiz, setNotiz] = useState('');
  const laden = useCallback(async () => {
    const r = await fetch('/api/familie/runde', { cache: 'no-store' }).then(x => x.json()).catch(() => null);
    if (r?.ok) setD(r); else setFehler(typeof r?.fehler === 'string' ? r.fehler : 'Gerade nicht erreichbar.');
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  if (!d) return <Meldung text={fehler} fehler />;

  const senden = async (body: Record<string, unknown>) => {
    const r = await fetch('/api/familie/runde', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { setD(j); setFehler(null); return true; }
    setFehler(typeof j.fehler === 'string' ? j.fehler : 'Nicht gespeichert.');
    if (r.status === 409) void laden();
    return false;
  };
  const speichern = async () => {
    const b = beitraege.filter(x => x.wer.trim() || x.highlight.trim() || x.wunsch.trim());
    if (await senden({ op: 'upsert', eintrag: { id: neueKennung('fr'), datum: heute, beitraege: b, notiz } })) { setBeitraege([{ wer: '', highlight: '', wunsch: '' }]); setNotiz(''); }
  };
  const setB = (i: number, t: Partial<RundenBeitrag>) => setBeitraege(beitraege.map((x, j) => (j === i ? { ...x, ...t } : x)));
  const runden = [...d.runden].sort((a, b) => b.datum.localeCompare(a.datum));

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <span className="zh-chip" style={{ justifySelf: 'start' }}>Praxis</span>
      <p className="zh-leise">{d.praxis}</p>
      <form className="zh-karte" onSubmit={e => { e.preventDefault(); void speichern(); }}>
        <span className="zh-karte-titel">Runde von heute</span>
        {beitraege.map((b, i) => (
          <div key={i} style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: i ? '1px solid #ECE2D5' : undefined }}>
            <label className="zh-feld-block"><span>Wer erzählt? (Vorname oder Spitzname)</span><input className="zh-feld" maxLength={40} value={b.wer} onChange={e => setB(i, { wer: e.target.value })} /></label>
            <label className="zh-feld-block"><span>{d.fragen.highlight}</span><input className="zh-feld" maxLength={300} value={b.highlight} onChange={e => setB(i, { highlight: e.target.value })} /></label>
            <label className="zh-feld-block"><span>{d.fragen.wunsch}</span><input className="zh-feld" maxLength={300} value={b.wunsch} onChange={e => setB(i, { wunsch: e.target.value })} /></label>
          </div>
        ))}
        {beitraege.length < 10 && <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => setBeitraege([...beitraege, { wer: '', highlight: '', wunsch: '' }])}>Noch jemand</button>}
        <label className="zh-feld-block"><span>Was wir uns merken (optional)</span><textarea className="zh-textfeld" maxLength={600} value={notiz} onChange={e => setNotiz(e.target.value)} /></label>
        <button type="submit" className="zh-knopf" style={{ justifySelf: 'start' }}>Runde festhalten</button>
      </form>
      <Meldung text={fehler} fehler />
      {runden.length === 0 ? <Leer>Noch keine Runde. Beim Abendessen am Sonntag passt sie gut.</Leer> : (
        <ul className="zh-liste">
          {runden.map(r => (
            <li key={r.id} style={{ padding: '12px 16px', display: 'grid', gap: 6 }}>
              <span className="zh-klein">{datumText(r.datum)}</span>
              {r.beitraege.map((b, i) => <span key={i}>{b.wer ? <strong>{b.wer}: </strong> : null}{b.highlight}{b.wunsch ? ` · wünscht sich: ${b.wunsch}` : ''}</span>)}
              {r.notiz && <span className="zh-leise">{r.notiz}</span>}
              <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => void senden({ op: 'weg', id: r.id, stand: r.stand })}>Entfernen</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
