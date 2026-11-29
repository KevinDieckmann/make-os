'use client';

// ─── Rückblick: Monat und Quartal, geführt (29.11., Etappe C, Rang 6) ────────────────────────────────────────────────────────────
// Monat: gut · gestresst · danke · Wunsch · Thema; Quartal: was hat getragen · Träume · Ziele · Konflikt · Grenzen. Jede antwortet für
// sich, die Antworten des Gegenübers erscheinen erst nach den eigenen (Server: lib/familie/monats-check.ts). Danach nebeneinander —
// und per Tipp wird daraus eine Zielkarte, eine Aufgabe oder ein Date. Keine Zahlen, keine Serien.

import { useCallback, useEffect, useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import { tagePlus } from '@/lib/zeit';
import { alsAufgabe, alsDate, type ZukunftApi } from './daten';
import { Meldung, datumText } from './teile';

interface Eintrag { person: string; am: string; verborgen?: true; antworten?: Record<string, string> }
interface Runde { eintraege: Eintrag[] }
interface CheckDaten {
  ok: true; person: string; monat: string; jetzt: Runde; satz: string; hilfe: string; fragen: { id: string; text: string }[];
  quartal: { quartal: string; jetzt: Runde; satz: string; fragen: { id: string; text: string }[] };
}

export function Rueckblick({ api }: { api: ZukunftApi }) {
  const z = api.d!;
  const [c, setC] = useState<CheckDaten | null>(null);
  const [art, setArt] = useState<'monat' | 'quartal'>('monat');
  const [meldung, setMeldung] = useState<string | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const laden = useCallback(async () => {
    const r = await fetch('/api/familie/monats-check', { cache: 'no-store' }).then(x => x.json()).catch(() => null);
    if (r?.ok) setC(r); else setFehler('Rückblick gerade nicht erreichbar.');
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  if (!c) return <Meldung text={fehler} fehler />;

  const runde = art === 'monat' ? c.jetzt : c.quartal.jetzt;
  const fragen = art === 'monat' ? c.fragen : c.quartal.fragen;
  const satz = art === 'monat' ? c.satz : c.quartal.satz;
  const meins = runde.eintraege.find(e => e.person === c.person);
  const andere = runde.eintraege.filter(e => e.person !== c.person);

  const speichern = async (antworten: Record<string, string>) => {
    const r = await fetch('/api/familie/monats-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(art === 'quartal' ? { art: 'quartal', antworten } : { antworten }) });
    const j = await r.json().catch(() => ({}));
    if (r.ok && j.ok) { setC(j); setFehler(null); setMeldung('Gespeichert.'); } else setFehler(typeof j.fehler === 'string' ? j.fehler : 'Nicht gespeichert.');
  };
  const machen = async (was: 'ziel' | 'aufgabe' | 'date', text: string) => {
    setMeldung(null);
    if (was === 'aufgabe') { const r = await alsAufgabe(text, { beschreibung: 'Aus dem Rückblick.' }); setMeldung('fehler' in r ? r.fehler : 'Als Aufgabe angelegt.'); return; }
    if (was === 'date') { setMeldung((await alsDate(text, c.person, tagePlus(z.heute, 7))) ? 'Als Date vorgemerkt — in Familie › Dates.' : 'Date nicht angelegt.'); return; }
    if (await api.senden([{ bereich: 'zielkarten', op: 'upsert', eintrag: { id: neueKennung('zk'), titel: text.slice(0, 160), art: 'gemeinsam' } }])) setMeldung('Als Zielkarte angelegt — unter Ziele.');
  };

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="zh-wahl-reihe" role="group" aria-label="Rückblick wählen">
        <button type="button" className="zh-knopf-leise" aria-pressed={art === 'monat'} onClick={() => setArt('monat')}>Dieser Monat</button>
        <button type="button" className="zh-knopf-leise" aria-pressed={art === 'quartal'} onClick={() => setArt('quartal')}>Dieses Quartal</button>
      </div>
      <p className="zh-leise">{satz}</p>
      {art === 'quartal' && (z.faellig.ziele.length > 0 || z.faellig.traeume.length > 0) && (
        <div className="zh-karte">
          <span className="zh-karte-titel">Diesmal draufschauen</span>
          {z.zielkarten.filter(k => z.faellig.ziele.includes(k.id)).map(k => <span key={k.id}>Ziel: {k.titel}</span>)}
          {z.traeume.filter(k => z.faellig.traeume.includes(k.id)).map(k => <span key={k.id}>Traum: {k.wunsch}</span>)}
          <span className="zh-klein">Auffrischen, umbauen oder bewusst loslassen — alles ist ein gutes Ergebnis.</span>
        </div>
      )}
      <Fragebogen key={`${art}-${meins?.am ?? ''}`} fragen={fragen} alt={meins?.antworten ?? {}} onSpeichern={speichern} />
      <Meldung text={fehler} fehler />
      <Meldung text={meldung} />
      {meins && andere.length > 0 && (
        <section className="zh-karte" aria-label="Nebeneinander">
          <span className="zh-karte-titel">Nebeneinander</span>
          {fragen.map(f => {
            const zeilen = [meins, ...andere].map(e => ({ e, t: e.antworten?.[f.id] })).filter(x => x.t);
            if (!zeilen.length) return null;
            return (
              <div key={f.id} style={{ display: 'grid', gap: 6 }}>
                <span className="zh-klein">{f.text}</span>
                {zeilen.map(({ e, t }) => (
                  <div key={e.person} className="zh-zeile" style={{ padding: '6px 0', minHeight: 0, flexWrap: 'wrap' }}>
                    <span className="zh-zeile-text"><strong>{e.person === c.person ? 'Ich' : api.name(e.person)}:</strong> {t}</span>
                    {(f.id === 'wunsch' || f.id === 'thema' || f.id === 'traeume' || f.id === 'ziele') && (
                      <span className="zh-zeile-knoepfe">
                        <button type="button" className="zh-knopf-leise" onClick={() => void machen('ziel', t!)}>Zielkarte</button>
                        <button type="button" className="zh-knopf-leise" onClick={() => void machen('aufgabe', t!)}>Aufgabe</button>
                        <button type="button" className="zh-knopf-leise" onClick={() => void machen('date', t!)}>Date</button>
                      </span>
                    )}
                  </div>
                ))}
              </div>
            );
          })}
        </section>
      )}
      {meins && andere.some(e => e.verborgen) && <p className="zh-leise">Sobald {andere.filter(e => e.verborgen).map(e => api.name(e.person)).join(', ')} geantwortet hat, seht ihr es nebeneinander.</p>}
      {meins && andere.length === 0 && <p className="zh-leise">Deine Antworten sind gespeichert ({datumText(meins.am.slice(0, 10))}). Dein Gegenüber sieht sie erst, wenn auch dort geantwortet ist.</p>}
      <p className="zh-klein">{c.hilfe}</p>
    </div>
  );
}

function Fragebogen({ fragen, alt, onSpeichern }: { fragen: { id: string; text: string }[]; alt: Record<string, string>; onSpeichern: (a: Record<string, string>) => Promise<void> }) {
  const [a, setA] = useState<Record<string, string>>(alt);
  const [i, setI] = useState(0);
  const f = fragen[Math.min(i, fragen.length - 1)];
  return (
    <form className="zh-karte" onSubmit={e => { e.preventDefault(); void onSpeichern(a); }}>
      <span className="zh-klein">Frage {Math.min(i, fragen.length - 1) + 1} von {fragen.length}</span>
      <label className="zh-feld-block"><span className="zh-karte-titel">{f.text}</span>
        <textarea className="zh-textfeld" maxLength={600} value={a[f.id] ?? ''} onChange={e => setA({ ...a, [f.id]: e.target.value })} />
      </label>
      <div className="zh-zeile-knoepfe">
        {i > 0 && <button type="button" className="zh-knopf-leise" onClick={() => setI(i - 1)}>Zurück</button>}
        {i < fragen.length - 1 && <button type="button" className="zh-knopf-leise" onClick={() => setI(i + 1)}>Weiter</button>}
        <button type="submit" className="zh-knopf">Speichern</button>
      </div>
    </form>
  );
}
