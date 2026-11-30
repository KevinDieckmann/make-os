'use client';

// ─── Grenzkarte Geschäft & Familie (29.11., Etappe C, Rang 10) ──────────────────────────────────────────────────────────────────
// Tabuzeiten (z. B. Sonntagvormittag ohne Arbeit) und Entscheidungsregeln (was entscheiden wir gemeinsam, was allein). Quartalsweise
// überprüft. EINE Karte je Haushalt, geschrieben über /api/familie/zukunft (Bereich `grenzen`, Stand). Keine Firmen, keine Beträge.

import { useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import type { Tabuzeit, Entscheidungsregel } from '@/lib/familie/zukunft';
import type { ZukunftApi } from './daten';
import { Meldung, WahlReihe, datumText } from './teile';

const TAGE = ['1', '2', '3', '4', '5', '6', '7'] as const;
const TAG_TEXT: Record<string, string> = { 1: 'Mo', 2: 'Di', 3: 'Mi', 4: 'Do', 5: 'Fr', 6: 'Sa', 7: 'So' };

export function Grenzkarte({ api }: { api: ZukunftApi }) {
  const d = api.d!;
  const g = d.grenzen;
  const [tabu, setTabu] = useState<Tabuzeit[]>(g?.tabu ?? []);
  const [regeln, setRegeln] = useState<Entscheidungsregel[]>(g?.regeln ?? []);
  const [meldung, setMeldung] = useState<string | null>(null);

  const speichern = async (extra: Record<string, unknown> = {}) => {
    setMeldung(null);
    if (await api.senden([{ bereich: 'grenzen', op: 'upsert', eintrag: { tabu, regeln, ...extra }, ...(g ? { stand: g.stand } : {}) }])) setMeldung(extra.geprueft ? 'Angeschaut — bis zum nächsten Quartal.' : 'Gespeichert.');
  };
  const setT = (i: number, t: Partial<Tabuzeit>) => setTabu(tabu.map((x, j) => (j === i ? { ...x, ...t } : x)));
  const setR = (i: number, r: Partial<Entscheidungsregel>) => setRegeln(regeln.map((x, j) => (j === i ? { ...x, ...r } : x)));

  return (
    <form style={{ display: 'grid', gap: 18 }} onSubmit={e => { e.preventDefault(); void speichern(); }}>
      <p className="zh-leise">Was gehört der Familie, was der Arbeit? Ein paar klare Abmachungen ersparen viele Einzelentscheidungen — und ihr schaut einmal im Quartal, ob sie noch passen.</p>
      {d.faellig.grenzen && <p className="zh-meldung"><strong>Maki:</strong> Es ist Zeit, eure Grenzkarte anzuschauen. Passt sie noch?</p>}

      <section className="zh-karte" aria-label="Tabuzeiten">
        <span className="zh-karte-titel">Tabuzeiten</span>
        {tabu.length === 0 && <span className="zh-leise">Zum Beispiel: Sonntag 9 bis 13 Uhr — keine Arbeit, keine Arbeits-Mails.</span>}
        {tabu.map((t, i) => (
          <div key={t.id} style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: i ? '1px solid #ECE2D5' : undefined }}>
            <WahlReihe beschriftung="Wochentage" werte={TAGE} wahl={t.tage.map(String) as (typeof TAGE)[number][]} text={x => TAG_TEXT[x]}
              onWahl={x => { const n = Number(x); setT(i, { tage: t.tage.includes(n) ? t.tage.filter(y => y !== n) : [...t.tage, n].sort() }); }} />
            <div className="zh-zeile-knoepfe">
              <label className="zh-feld-block"><span>Von</span><input className="zh-feld" type="time" value={t.von} onChange={e => setT(i, { von: e.target.value })} /></label>
              <label className="zh-feld-block"><span>Bis</span><input className="zh-feld" type="time" value={t.bis} onChange={e => setT(i, { bis: e.target.value })} /></label>
            </div>
            <label className="zh-feld-block"><span>Was gilt da?</span><input className="zh-feld" maxLength={160} value={t.text} onChange={e => setT(i, { text: e.target.value })} placeholder="Handys weg, keine Arbeit" /></label>
            <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => setTabu(tabu.filter((_, j) => j !== i))}>Entfernen</button>
          </div>
        ))}
        <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => setTabu([...tabu, { id: neueKennung('t'), tage: [7], von: '09:00', bis: '13:00', text: '' }])}>Tabuzeit dazu</button>
      </section>

      <section className="zh-karte" aria-label="Entscheidungsregeln">
        <span className="zh-karte-titel">Wer entscheidet was?</span>
        {regeln.length === 0 && <span className="zh-leise">Zum Beispiel: Wochenend-Termine entscheiden wir gemeinsam · Arbeitszeit unter der Woche entscheidet jede Person selbst.</span>}
        {regeln.map((r, i) => (
          <div key={r.id} style={{ display: 'grid', gap: 8, paddingTop: 8, borderTop: i ? '1px solid #ECE2D5' : undefined }}>
            <label className="zh-feld-block"><span>Thema</span><input className="zh-feld" maxLength={120} value={r.thema} onChange={e => setR(i, { thema: e.target.value })} placeholder="Termine am Wochenende" /></label>
            <WahlReihe beschriftung="Wer entscheidet" werte={['gemeinsam', 'allein'] as const} wahl={r.wer} text={w => (w === 'gemeinsam' ? 'Gemeinsam' : 'Eine Person allein')} onWahl={w => setR(i, { wer: w, person: w === 'allein' ? r.person || d.person : '' })} />
            {r.wer === 'allein' && (
              <WahlReihe beschriftung="Wer" werte={d.mitglieder.map(m => m.person)} wahl={r.person} text={p => (p === d.person ? 'Ich' : api.name(p))} onWahl={p => setR(i, { person: p })} />
            )}
            <label className="zh-feld-block"><span>Abmachung</span><input className="zh-feld" maxLength={300} value={r.text} onChange={e => setR(i, { text: e.target.value })} placeholder="Wir sprechen bis Donnerstag darüber" /></label>
            <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => setRegeln(regeln.filter((_, j) => j !== i))}>Entfernen</button>
          </div>
        ))}
        <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => setRegeln([...regeln, { id: neueKennung('r'), thema: '', wer: 'gemeinsam', person: '', text: '' }])}>Regel dazu</button>
      </section>

      <Meldung text={api.fehler} fehler />
      <Meldung text={meldung} />
      <div className="zh-zeile-knoepfe">
        <button type="submit" className="zh-knopf">Speichern</button>
        {g && <button type="button" className="zh-knopf-leise" onClick={() => void speichern({ geprueft: true })}>Angeschaut, passt</button>}
      </div>
      {g && <span className="zh-klein">Nächster Blick: {datumText(g.pruefAm)}{g.geprueftAm ? ` · zuletzt angeschaut ${datumText(g.geprueftAm.slice(0, 10))}` : ''}</span>}
    </form>
  );
}
