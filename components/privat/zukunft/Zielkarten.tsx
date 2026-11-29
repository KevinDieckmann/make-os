'use client';

// ─── Zielkarten (29.11., Etappe C, Rang 4) — Wenn-dann-Plan, Warum je Person, Prüftermin, Wir-Fortschritt, bestärken statt kontrollieren ─
// Regeln rein in lib/familie/zielkarte.ts; geschrieben nur über /api/familie/zukunft (Stand je Karte). Kein Score, keine Rangliste je Person:
// gemeinsame Ziele haben EINEN Wir-Balken, persönliche nur den eigenen (und der ist nur sichtbar, wenn geteilt). Andocken an vorhandene Ziele
// („Unsere Ziele“/„Meine Ziele“) über `bezug` — die Liste kommt aus /api/state/ziele (nur lesen).

import { useEffect, useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import { ZIEL_ARTEN, ZIEL_ART_TEXT, HILFEN, HILFE_TEXT, istVermeidung, ANNAEHERUNG_SATZ, ZIEL_GRENZEN, type Zielkarte, type ZielArt, type Hilfe } from '@/lib/familie/zielkarte';
import { PRUEF_TAKTE, pruefTerminAus, wennDannSatz, type PruefTakt, type WennDann } from '@/lib/familie/zukunft-grund';
import type { ZukunftApi } from './daten';
import { Feld, WennDannFeld, Meldung, WahlReihe, Leer, datumText } from './teile';

type Karte = Zielkarte & { stand: string };
const TAKT_TEXT: Record<PruefTakt, string> = { woche: 'Jede Woche', monat: 'Jeden Monat', quartal: 'Jedes Quartal' };

interface Entwurf { id: string; titel: string; art: ZielArt; sicht: 'wir' | 'nurIch'; traeger: string; warum: string; wennDann: WennDann; hindernis: string; pruefTakt: PruefTakt; abende: string; geld: boolean; kraft: '' | 'wenig' | 'mittel' | 'viel'; bezug: string }
const leer = (): Entwurf => ({ id: neueKennung('zk'), titel: '', art: 'gemeinsam', sicht: 'nurIch', traeger: 'beide', warum: '', wennDann: { wenn: '', dann: '' }, hindernis: '', pruefTakt: 'monat', abende: '', geld: false, kraft: '', bezug: '' });
const ausKarte = (k: Karte, person: string): Entwurf => ({
  id: k.id, titel: k.titel, art: k.art, sicht: k.sicht, traeger: k.traeger, warum: k.warum.find(w => w.person === person)?.text ?? '', wennDann: k.wennDann[0] ?? { wenn: '', dann: '' },
  hindernis: k.hindernis, pruefTakt: k.pruefTakt, abende: k.bedarf.abende ? String(k.bedarf.abende) : '', geld: !!k.bedarf.geld, kraft: k.bedarf.kraft ?? '', bezug: k.bezug ? `${k.bezug.art}:${k.bezug.id}` : '',
});

/** Vorhandene Ziele zum Andocken (nur lesen): Unsere Ziele + Meine Ziele des laufenden Jahres. */
function useVorhandeneZiele() {
  const [ziele, setZiele] = useState<{ wert: string; titel: string }[]>([]);
  useEffect(() => {
    const hol = (url: string, art: 'unser' | 'mein') => fetch(url, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).catch(() => null)
      .then(j => (Array.isArray(j?.jahr) ? (j.jahr as { id: string; titel: string; erledigt?: boolean }[]).filter(z => !z.erledigt).map(z => ({ wert: `${art}:${z.id}`, titel: `${art === 'unser' ? 'Unser Ziel' : 'Mein Ziel'}: ${z.titel}` })) : []));
    void Promise.all([hol('/api/state/ziele?space=privat', 'unser'), hol('/api/state/ziele?fuer=ich&space=privat', 'mein')]).then(([a, b]) => setZiele([...a, ...b]));
  }, []);
  return ziele;
}

export function Zielkarten({ api }: { api: ZukunftApi }) {
  const d = api.d!;
  const [entwurf, setEntwurf] = useState<Entwurf | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const vorhanden = useVorhandeneZiele();
  const aktiv = d.zielkarten.filter(k => k.status === 'aktiv' || k.status === 'pausiert');
  const archiv = d.zielkarten.filter(k => k.status === 'erreicht' || k.status === 'abgelegt');

  const speichern = async () => {
    if (!entwurf) return;
    const alt = d.zielkarten.find(k => k.id === entwurf.id);
    const [bArt, bId] = entwurf.bezug ? entwurf.bezug.split(':') : ['', ''];
    const eintrag: Record<string, unknown> = { id: entwurf.id, warum: entwurf.warum };
    if (!alt || alt.von === d.person || alt.art !== 'meins') {
      Object.assign(eintrag, {
        titel: entwurf.titel, art: entwurf.art, sicht: entwurf.sicht, traeger: entwurf.art === 'meins' ? d.person : entwurf.traeger,
        wennDann: entwurf.wennDann.wenn || entwurf.wennDann.dann ? [entwurf.wennDann] : [], hindernis: entwurf.hindernis, pruefTakt: entwurf.pruefTakt,
        bedarf: { abende: entwurf.abende || undefined, geld: entwurf.geld, kraft: entwurf.kraft || undefined },
        bezug: bId ? { art: bArt, id: bId } : null,
      });
      if (!alt || alt.pruefTakt !== entwurf.pruefTakt) eintrag.pruefAm = pruefTerminAus(entwurf.pruefTakt, d.heute);
    }
    if (await api.senden([{ bereich: 'zielkarten', op: 'upsert', eintrag, ...(alt ? { stand: alt.stand } : {}) }])) { setEntwurf(null); setMeldung('Gespeichert.'); }
  };
  const aendern = (k: Karte, felder: Record<string, unknown>) => api.senden([{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: k.id, ...felder }, stand: k.stand }]);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <p className="zh-leise">Wenige Ziele, gut geplant: höchstens drei gemeinsame und je eines für dich. Ein Wenn-dann-Plan und ein fester Blick darauf tragen weiter als guter Wille.</p>
      {d.konflikte.map(k => <p key={k.art} className="zh-meldung"><strong>Maki:</strong> {k.satz}</p>)}
      {entwurf ? (
        <ZielEditor e={entwurf} setE={setEntwurf} vorhanden={vorhanden} mitglieder={d.mitglieder} person={d.person} fremd={(() => { const a = d.zielkarten.find(k => k.id === entwurf.id); return !!a && a.art === 'meins' && a.von !== d.person; })()} onSpeichern={speichern} onAbbrechen={() => setEntwurf(null)} />
      ) : (
        <button type="button" className="zh-knopf" style={{ justifySelf: 'start' }} onClick={() => { setMeldung(null); setEntwurf(leer()); }}>Neues Ziel</button>
      )}
      <Meldung text={api.fehler} fehler />
      <Meldung text={meldung} />
      {aktiv.length === 0 && !entwurf ? <Leer>Noch keine Zielkarte. Fangt mit einem Ziel an, das euch beiden Freude macht — zum Beispiel „Jeden Sonntagvormittag Familienzeit ohne Handy“.</Leer> : null}
      {aktiv.map(k => <ZielKarteAnsicht key={k.id} k={k} api={api} faellig={d.faellig.ziele.includes(k.id)} onBearbeiten={() => setEntwurf(ausKarte(k, d.person))} onAendern={f => aendern(k, f)} vorhanden={vorhanden} />)}
      {archiv.length > 0 && (
        <details>
          <summary className="zh-link" style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>Archiv ohne Scham ({archiv.length === 1 ? 'ein Ziel' : `${archiv.length} Ziele`})</summary>
          <ul className="zh-liste" style={{ marginTop: 8 }}>
            {archiv.map(k => (
              <li key={k.id}><div className="zh-zeile"><span className="zh-zeile-text">{k.titel}</span><span className="zh-zeile-neben">{k.status === 'erreicht' ? 'Erreicht' : 'Abgelegt'}</span>
                <button type="button" className="zh-knopf-leise" onClick={() => void aendern(k, { status: 'aktiv' })}>Wieder aufnehmen</button></div></li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function ZielKarteAnsicht({ k, api, faellig, onBearbeiten, onAendern, vorhanden }: { k: Karte; api: ZukunftApi; faellig: boolean; onBearbeiten: () => void; onAendern: (f: Record<string, unknown>) => Promise<boolean>; vorhanden: { wert: string; titel: string }[] }) {
  const d = api.d!;
  const eigen = k.art !== 'meins' || k.von === d.person;
  const darfFortschritt = k.art !== 'meins' ? true : k.von === d.person;
  const [wert, setWert] = useState(k.fortschritt);
  useEffect(() => setWert(k.fortschritt), [k.fortschritt]);
  const eigeneHilfe = k.hilfe.find(h => h.person === d.person)?.wie ?? [];
  const bezug = k.bezug ? vorhanden.find(v => v.wert === `${k.bezug!.art}:${k.bezug!.id}`)?.titel : null;
  return (
    <article className="zh-karte" aria-label={k.titel}>
      <div className="zh-karte-kopf">
        <div style={{ display: 'grid', gap: 6 }}>
          <span className="zh-karte-titel">{k.titel}</span>
          <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <span className="zh-chip">{k.art === 'meins' ? (k.von === d.person ? 'Mein Ziel' : `Ziel von ${api.name(k.von)}`) : ZIEL_ART_TEXT[k.art]}</span>
            {k.art !== 'meins' && k.traeger !== 'beide' && <span className="zh-chip">trägt {api.name(k.traeger)}</span>}
            {k.art === 'meins' && k.von === d.person && <span className="zh-chip">{k.sicht === 'wir' ? 'mit dir geteilt' : 'nur ich'}</span>}
            {k.status === 'pausiert' && <span className="zh-chip">pausiert</span>}
            {faellig && <span className="zh-chip zh-chip-terra">Heute draufschauen</span>}
          </span>
        </div>
        {eigen && <button type="button" className="zh-knopf-leise" onClick={onBearbeiten}>Bearbeiten</button>}
      </div>
      {bezug && <span className="zh-klein">Gehört zu: {bezug}</span>}
      <div style={{ display: 'grid', gap: 6 }}>
        <span className="zh-klein">{k.art === 'meins' ? 'Mein Stand' : 'Unser Stand'} · {wert} von 100</span>
        <div className="zh-balken" aria-hidden><span style={{ width: `${wert}%` }} /></div>
        {darfFortschritt && <input type="range" min={0} max={100} step={5} value={wert} aria-label="Fortschritt" onChange={e => setWert(Number(e.target.value))} onPointerUp={() => { if (wert !== k.fortschritt) void onAendern({ fortschritt: wert }); }} onKeyUp={() => { if (wert !== k.fortschritt) void onAendern({ fortschritt: wert }); }} />}
      </div>
      {k.warum.length > 0 && <div style={{ display: 'grid', gap: 4 }}>{k.warum.map(w => <span key={w.person}><span className="zh-klein">Warum {w.person === d.person ? 'mir' : api.name(w.person)} wichtig: </span>{w.text}</span>)}</div>}
      {k.wennDann.map((w, i) => <span key={i}>{wennDannSatz(w)}.</span>)}
      {k.hindernis && <span><span className="zh-klein">Hindernis in uns: </span>{k.hindernis}</span>}
      {k.hilfe.filter(h => h.person !== d.person && h.wie.length).map(h => <span key={h.person} className="zh-klein">So hilfst du {api.name(h.person)}: {h.wie.map(w => HILFE_TEXT[w]).join(' · ')}</span>)}
      <div style={{ display: 'grid', gap: 6 }}>
        <span className="zh-klein">Wie hilfst du mir am besten? (Du wählst — kein „erinnere mich“.)</span>
        <WahlReihe<Hilfe> beschriftung="Wie du dir Unterstützung wünschst" werte={HILFEN} wahl={eigeneHilfe} text={w => HILFE_TEXT[w]}
          onWahl={w => void onAendern({ hilfe: eigeneHilfe.includes(w) ? eigeneHilfe.filter(x => x !== w) : [...eigeneHilfe, w] })} />
      </div>
      <span className="zh-klein">Nächster Blick: {k.pruefAm ? datumText(k.pruefAm) : '—'} ({TAKT_TEXT[k.pruefTakt]})</span>
      {eigen && (
        <div className="zh-zeile-knoepfe">
          {faellig && <button type="button" className="zh-knopf-leise" onClick={() => void onAendern({ pruefAm: pruefTerminAus(k.pruefTakt, d.heute) })}>Angeschaut</button>}
          {k.status === 'aktiv' ? <button type="button" className="zh-knopf-leise" onClick={() => void onAendern({ status: 'pausiert' })}>Pausieren</button>
            : <button type="button" className="zh-knopf-leise" onClick={() => void onAendern({ status: 'aktiv' })}>Weitermachen</button>}
          <button type="button" className="zh-knopf-leise" onClick={() => void onAendern({ status: 'erreicht' })}>Erreicht</button>
          <button type="button" className="zh-knopf-leise" onClick={() => void onAendern({ status: 'abgelegt' })}>Ablegen</button>
        </div>
      )}
    </article>
  );
}

function ZielEditor({ e, setE, vorhanden, mitglieder, person, fremd, onSpeichern, onAbbrechen }: { e: Entwurf; setE: (e: Entwurf) => void; vorhanden: { wert: string; titel: string }[]; mitglieder: { person: string; name: string }[]; person: string; fremd: boolean; onSpeichern: () => Promise<void>; onAbbrechen: () => void }) {
  const set = <K extends keyof Entwurf>(k: K, v: Entwurf[K]) => setE({ ...e, [k]: v });
  if (fremd) return (
    <form className="zh-karte" onSubmit={ev => { ev.preventDefault(); void onSpeichern(); }}>
      <span className="zh-karte-titel">{e.titel}</span>
      <Feld label="Warum ist mir dein Ziel wichtig?" wert={e.warum} max={ZIEL_GRENZEN.warum} mehrzeilig onAendern={v => set('warum', v)} />
      <div className="zh-zeile-knoepfe"><button type="submit" className="zh-knopf">Speichern</button><button type="button" className="zh-knopf-leise" onClick={onAbbrechen}>Abbrechen</button></div>
    </form>
  );
  return (
    <form className="zh-karte" onSubmit={ev => { ev.preventDefault(); void onSpeichern(); }}>
      <Feld label="Was wollt ihr erreichen? (als Gewinn formuliert)" wert={e.titel} max={ZIEL_GRENZEN.titel} platzhalter="Jeden Sonntagvormittag Familienzeit ohne Handy" onAendern={v => set('titel', v)} />
      {e.titel && istVermeidung(e.titel) && <p className="zh-meldung"><strong>Maki:</strong> {ANNAEHERUNG_SATZ}</p>}
      <div className="zh-feld-block"><span>Art</span>
        <WahlReihe<ZielArt> beschriftung="Art des Ziels" werte={ZIEL_ARTEN} wahl={e.art} text={a => ZIEL_ART_TEXT[a].replace(' (du unterstützt)', '')} onWahl={a => set('art', a)} />
      </div>
      {e.art === 'meins' ? (
        <div className="zh-feld-block"><span>Wer sieht es?</span>
          <WahlReihe beschriftung="Sichtbarkeit" werte={['nurIch', 'wir'] as const} wahl={e.sicht} text={s => (s === 'wir' ? 'Mit dir geteilt' : 'Nur ich')} onWahl={s => set('sicht', s)} />
        </div>
      ) : (
        <div className="zh-feld-block"><span>Wer trägt es?</span>
          <WahlReihe beschriftung="Wer trägt es" werte={['beide', ...mitglieder.map(m => m.person)]} wahl={e.traeger} text={p => (p === 'beide' ? 'Beide' : p === person ? 'Ich' : mitglieder.find(m => m.person === p)?.name ?? p)} onWahl={p => set('traeger', p)} />
        </div>
      )}
      <Feld label="Warum ist es mir wichtig?" wert={e.warum} max={ZIEL_GRENZEN.warum} mehrzeilig onAendern={v => set('warum', v)} />
      <div className="zh-feld-block"><span>Wenn-dann-Plan</span><WennDannFeld wert={e.wennDann} onAendern={w => set('wennDann', w)} /></div>
      <Feld label="Was in uns könnte im Weg stehen?" wert={e.hindernis} max={ZIEL_GRENZEN.hindernis} platzhalter="Müdigkeit am Abend, alte Gewohnheit …" onAendern={v => set('hindernis', v)} />
      <div className="zh-feld-block"><span>Wie oft schaut ihr drauf?</span>
        <WahlReihe<PruefTakt> beschriftung="Prüftakt" werte={PRUEF_TAKTE} wahl={e.pruefTakt} text={t => TAKT_TEXT[t]} onWahl={t => set('pruefTakt', t)} />
      </div>
      <details>
        <summary className="zh-link" style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>Was es braucht (für Makis Konfliktprüfung)</summary>
        <div style={{ display: 'grid', gap: 10, marginTop: 8 }}>
          <Feld label="Abende pro Woche (0–7)" wert={e.abende} max={1} onAendern={v => set('abende', v.replace(/[^0-7]/g, ''))} />
          <label className={`zh-schalter${e.geld ? ' zh-an' : ''}`} style={{ justifySelf: 'start' }}><input type="checkbox" className="zh-unsichtbar" checked={e.geld} onChange={x => set('geld', x.target.checked)} /><span aria-hidden />Braucht Geld</label>
          <div className="zh-feld-block"><span>Kraft</span>
            <WahlReihe beschriftung="Kraft" werte={['wenig', 'mittel', 'viel'] as const} wahl={e.kraft as 'wenig'} text={k => k[0].toUpperCase() + k.slice(1)} onWahl={k => set('kraft', e.kraft === k ? '' : k)} />
          </div>
          {vorhanden.length > 0 && (
            <label className="zh-feld-block"><span>Gehört zu einem Jahresziel?</span>
              <select className="zh-feld" value={e.bezug} onChange={x => set('bezug', x.target.value)}>
                <option value="">— keins —</option>
                {vorhanden.map(v => <option key={v.wert} value={v.wert}>{v.titel}</option>)}
              </select>
            </label>
          )}
        </div>
      </details>
      <div className="zh-zeile-knoepfe"><button type="submit" className="zh-knopf" disabled={!e.titel.trim()}>Speichern</button><button type="button" className="zh-knopf-leise" onClick={onAbbrechen}>Abbrechen</button></div>
    </form>
  );
}
