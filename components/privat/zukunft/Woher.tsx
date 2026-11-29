'use client';

// ─── „Woher wir kommen“ + Brief an uns (29.11., Etappe C, Rang 11) ──────────────────────────────────────────────────────────────
// Zeitleiste eurer Geschichte (Kennenlernen, Meilensteine, was ihr gemeistert habt — Gemeistertes ist hervorgehoben) und EIN Brief je
// Jahr an euch in zehn Jahren. Versiegelt kann ihn niemand lesen oder ändern, bis das Datum da ist — das prüft der Server.

import { useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import { WOHER_ARTEN, WOHER_TEXT, ZUKUNFT_GRENZEN, type WoherArt } from '@/lib/familie/zukunft';
import type { ZukunftApi } from './daten';
import { Feld, Meldung, WahlReihe, Leer, datumText } from './teile';

export function Woher({ api }: { api: ZukunftApi }) {
  const d = api.d!;
  const [neu, setNeu] = useState<{ titel: string; datum: string; text: string; art: WoherArt } | null>(null);
  const zeit = [...d.woher].sort((a, b) => a.datum.localeCompare(b.datum));

  const anlegen = async () => {
    if (!neu) return;
    const datum = neu.datum.trim();
    if (await api.senden([{ bereich: 'woher', op: 'upsert', eintrag: { id: neueKennung('wo'), ...neu, datum } }])) setNeu(null);
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <p className="zh-leise">Paare, die ihre gemeinsame Geschichte gern erzählen, halten zusammen. Schreibt auf, wie alles anfing — und was ihr schon gemeistert habt.</p>
      {zeit.length === 0 && !neu ? <Leer>Noch leer. Wie habt ihr euch kennengelernt?</Leer> : (
        <ol className="zh-zeitleiste">
          {zeit.map(w => (
            <li key={w.id} className={w.art === 'gemeistert' ? 'zh-gemeistert' : undefined}>
              <span className="zh-klein">{w.datum ? datumText(w.datum) : 'ohne Datum'} · {WOHER_TEXT[w.art]}</span>
              <strong>{w.titel}</strong>
              {w.text && <span className="zh-leise">{w.text}</span>}
              <button type="button" className="zh-knopf-leise" style={{ justifySelf: 'start' }} onClick={() => void api.senden([{ bereich: 'woher', op: 'weg', id: w.id, stand: w.stand }])}>Entfernen</button>
            </li>
          ))}
        </ol>
      )}
      {neu ? (
        <form className="zh-karte" onSubmit={e => { e.preventDefault(); void anlegen(); }}>
          <WahlReihe beschriftung="Art" werte={WOHER_ARTEN} wahl={neu.art} text={a => WOHER_TEXT[a]} onWahl={a => setNeu({ ...neu, art: a })} />
          <Feld label="Titel" wert={neu.titel} max={ZUKUNFT_GRENZEN.woherTitel} platzhalter="Unser erstes Treffen" onAendern={v => setNeu({ ...neu, titel: v })} />
          <Feld label="Wann? (Jahr, Monat oder Tag — JJJJ, JJJJ-MM oder JJJJ-MM-TT)" wert={neu.datum} max={10} platzhalter="2019-06" onAendern={v => setNeu({ ...neu, datum: v })} />
          <Feld label="Erzählt es" wert={neu.text} max={ZUKUNFT_GRENZEN.woherText} mehrzeilig onAendern={v => setNeu({ ...neu, text: v })} />
          <div className="zh-zeile-knoepfe"><button type="submit" className="zh-knopf" disabled={!neu.titel.trim()}>Speichern</button><button type="button" className="zh-knopf-leise" onClick={() => setNeu(null)}>Abbrechen</button></div>
        </form>
      ) : <button type="button" className="zh-knopf" style={{ justifySelf: 'start' }} onClick={() => setNeu({ titel: '', datum: '', text: '', art: zeit.length ? 'meilenstein' : 'kennenlernen' })}>Eintrag dazu</button>}
      <Meldung text={api.fehler} fehler />
      <Briefe api={api} />
    </div>
  );
}

function Briefe({ api }: { api: ZukunftApi }) {
  const d = api.d!;
  const jahr = Number(d.heute.slice(0, 4));
  const diesesJahr = d.briefe.find(b => b.jahr === jahr);
  const [text, setText] = useState(diesesJahr && !diesesJahr.zu ? diesesJahr.text ?? '' : '');
  const [frage, setFrage] = useState(false);
  const offenBar = diesesJahr && !diesesJahr.versiegeltAm;

  const speichern = async (versiegeln = false) => {
    const op = diesesJahr
      ? { bereich: 'briefe' as const, op: 'upsert' as const, eintrag: { id: diesesJahr.id, text, ...(versiegeln ? { versiegeln: true } : {}) }, stand: diesesJahr.stand }
      : { bereich: 'briefe' as const, op: 'upsert' as const, eintrag: { id: neueKennung('br'), text, ...(versiegeln ? { versiegeln: true } : {}) } };
    if (await api.senden([op])) setFrage(false);
  };

  return (
    <section className="zh-karte" aria-label="Brief an uns">
      <span className="zh-karte-titel">Brief an uns in zehn Jahren</span>
      {!diesesJahr || offenBar ? (
        <>
          <span className="zh-leise">Einmal im Jahr: Was wünscht ihr euch, was soll euer zukünftiges Ich wissen? Schreibt zusammen. Ist er versiegelt, liest ihn niemand vor dem Datum — auch ihr nicht.</span>
          <textarea className="zh-textfeld" maxLength={ZUKUNFT_GRENZEN.brief} value={text} onChange={e => setText(e.target.value)} aria-label="Brief" style={{ minHeight: 180 }} />
          {diesesJahr && <span className="zh-klein">Öffnet sich am {datumText(diesesJahr.offenAb)}.</span>}
          {frage ? (
            <div className="zh-meldung" style={{ display: 'grid', gap: 8 }}>
              <span>Versiegeln heißt: bis {datumText(diesesJahr?.offenAb ?? `${jahr + 10}${d.heute.slice(4)}`)} kann ihn niemand lesen oder ändern. Wirklich versiegeln?</span>
              <div className="zh-zeile-knoepfe"><button type="button" className="zh-knopf" onClick={() => void speichern(true)}>Ja, versiegeln</button><button type="button" className="zh-knopf-leise" onClick={() => setFrage(false)}>Noch nicht</button></div>
            </div>
          ) : (
            <div className="zh-zeile-knoepfe">
              <button type="button" className="zh-knopf" disabled={!text.trim()} onClick={() => void speichern()}>Entwurf speichern</button>
              <button type="button" className="zh-knopf-leise" disabled={!text.trim()} onClick={() => setFrage(true)}>Versiegeln …</button>
            </div>
          )}
        </>
      ) : <span className="zh-leise">Euer Brief für dieses Jahr ist versiegelt — er öffnet sich am {datumText(diesesJahr.offenAb)}.</span>}
      {d.briefe.filter(b => b.jahr !== jahr).sort((a, b) => b.jahr - a.jahr).map(b => (
        <div key={b.id} style={{ display: 'grid', gap: 4, paddingTop: 8, borderTop: '1px solid #ECE2D5' }}>
          <span className="zh-klein">Brief aus {b.jahr}</span>
          {b.zu ? <span className="zh-leise">Versiegelt bis {datumText(b.offenAb)}.</span> : <span style={{ whiteSpace: 'pre-wrap' }}>{b.text}</span>}
        </div>
      ))}
    </section>
  );
}
