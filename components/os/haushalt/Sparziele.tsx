'use client';

// ─── Sparziele zu zweit (28.11., private Instanz) ────────────────────────────────────────────────────────────────────────────────
// Ruhig, ohne Wertung, ohne Punkte: je Ziel „bisher / Ziel“, was noch fehlt und — mit Datum — welche Rate im Monat nötig ist.
// Gelesen und geschrieben NUR über /api/haushalt/sparziele (Stand je Eintrag, 409 → neuer Stand wird gezeigt). Regeln in
// lib/finanzen/sparziele.ts (dieselben Funktionen wie auf dem Server).

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FARBE as C, TYP } from '@/lib/make-one/design';
import { hauch } from '@/lib/make-one/hauch';
import { fortschritt, euro, type Sparziel } from '@/lib/finanzen/sparziele';
import { neueKennung } from '@/lib/kennung';
import { Karte, Knopf, Leerzustand, Fortschritt, Hinweis, Feldzeile, feld, ZeileAktionen, LEUCHT } from '../ui';

const WEG_API = '/api/haushalt/sparziele';
type Antwort = { ok: boolean; heute?: string; ziele?: Sparziel[]; fehler?: string };

const datumDe = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}.${t.slice(0, 4)}`;

export function Sparziele() {
  const [ziele, setZiele] = useState<Sparziel[] | null>(null);
  const [heute, setHeute] = useState<string | undefined>();
  const [fehler, setFehler] = useState<string | null>(null);
  const [neuAuf, setNeuAuf] = useState(false);
  const [archivAuf, setArchivAuf] = useState(false);

  const uebernehmen = (j: Antwort) => { if (j.ziele) setZiele(j.ziele); if (j.heute) setHeute(j.heute); };

  const laden = useCallback(async () => {
    try {
      const r = await fetch(WEG_API, { cache: 'no-store' });
      const j = (await r.json()) as Antwort;
      if (!r.ok) { setFehler(j.fehler ?? 'Sparziele konnten nicht geladen werden.'); return; }
      uebernehmen(j); setFehler(null);
    } catch { setFehler('Keine Verbindung — Sparziele konnten nicht geladen werden.'); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  /** Eine Änderung senden. true = gespeichert; bei Fehler bleibt die Eingabe stehen und der Text erscheint. */
  const senden = useCallback(async (ops: unknown[]): Promise<boolean> => {
    try {
      const r = await fetch(WEG_API, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) });
      const j = (await r.json().catch(() => ({ ok: false }))) as Antwort;
      uebernehmen(j);
      if (!r.ok) { setFehler(j.fehler ?? 'Nicht gespeichert.'); return false; }
      setFehler(null); return true;
    } catch { setFehler('Keine Verbindung — nicht gespeichert.'); return false; }
  }, []);

  if (ziele === null) return fehler ? <Hinweis art="achtung">{fehler}</Hinweis> : <div style={{ color: C.inkDim, fontSize: TYP.body }}>Lade Sparziele …</div>;

  const aktiv = ziele.filter(z => !z.archiviert);
  const archiv = ziele.filter(z => z.archiviert);

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {fehler && <Hinweis art="achtung">{fehler}</Hinweis>}
      {!aktiv.length && !neuAuf && (
        <Leerzustand symbol="◎" ton={LEUCHT.geld} titel="Worauf spart ihr gemeinsam?"
          aktion={<Knopf haupt voll farbe={LEUCHT.geld} onClick={() => setNeuAuf(true)}>Sparziel anlegen</Knopf>}>
          Urlaub, Polster, Wohnung … Legt ein Ziel an und tragt ein, was schon da ist.
        </Leerzustand>
      )}
      {aktiv.map(z => <ZielKarte key={z.id} z={z} heute={heute} senden={senden} />)}
      {neuAuf
        ? <NeuesZiel senden={senden} onZu={() => setNeuAuf(false)} />
        : aktiv.length > 0 && <Knopf leise onClick={() => setNeuAuf(true)}>+ Sparziel</Knopf>}
      {archiv.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          <Knopf leise onClick={() => setArchivAuf(a => !a)}>{archivAuf ? 'Archiv zuklappen' : `Archiv (${archiv.length})`}</Knopf>
          {archivAuf && archiv.map(z => <ZielKarte key={z.id} z={z} heute={heute} senden={senden} />)}
        </div>
      )}
    </div>
  );
}

function ZielKarte({ z, heute, senden }: { z: Sparziel; heute?: string; senden: (ops: unknown[]) => Promise<boolean> }) {
  const f = fortschritt(z, heute);
  const [einzahlen, setEinzahlen] = useState(false);
  const [betrag, setBetrag] = useState('');
  const [entnahme, setEntnahme] = useState(false);

  const buchen = async (e?: FormEvent) => {
    e?.preventDefault();
    const roh = betrag.trim();
    if (!roh) return;
    const wert = entnahme ? `-${roh.replace(/^-/, '')}` : roh;
    if (await senden([{ op: 'einzahlen', id: z.id, stand: z.geaendert, betrag: wert }])) { setBetrag(''); setEinzahlen(false); setEntnahme(false); }
  };

  return (
    <ZeileAktionen titel={z.titel} archiviert={z.archiviert}
      onArchivieren={() => senden([{ op: 'archivieren', id: z.id, stand: z.geaendert, archiviert: !z.archiviert }])}
      onLoeschen={() => senden([{ op: 'loeschen', id: z.id, stand: z.geaendert }])}>
      <Karte flach dicht>
        <div style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, flexWrap: 'wrap' }}>
            <span style={{ fontSize: TYP.titel, fontWeight: 650, color: C.ink }}>{z.titel}</span>
            <span style={{ fontSize: TYP.body, color: C.inkDim }}>{euro(z.bisher)} von {euro(z.zielBetrag)}</span>
          </div>
          <Fortschritt anteil={f.anteil} farbe={LEUCHT.geld} />
          <div style={{ display: 'grid', gap: 4, fontSize: TYP.body, color: C.inkDim, lineHeight: 1.45 }}>
            {f.erreicht
              ? <span style={{ color: C.ink }}>Geschafft{z.erreichtAm ? ` am ${datumDe(z.erreichtAm.slice(0, 10))}` : ''}.</span>
              : <span>Noch {euro(f.noch)}</span>}
            {z.bis && !f.erreicht && f.noetigJeMonat !== null && (
              <span>Bis {datumDe(z.bis)}: {euro(f.noetigJeMonat)} im Monat nötig{z.monatlich ? ` · geplant ${euro(z.monatlich)}` : ''}</span>
            )}
            {f.vorbei && z.bis && <span>Das Datum ({datumDe(z.bis)}) ist vorbei — legt ein neues Datum fest, wenn ihr weiterspart.</span>}
            {!z.bis && z.monatlich ? <span>Geplant: {euro(z.monatlich)} im Monat</span> : null}
            {z.notiz && <span style={{ whiteSpace: 'pre-wrap' }}>{z.notiz}</span>}
          </div>
          {!z.archiviert && (einzahlen ? (
            <form onSubmit={buchen} style={{ display: 'grid', gap: 8, borderTop: `1px solid ${hauch(.08)}`, paddingTop: 10 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Knopf leise={entnahme} onClick={() => setEntnahme(false)}>Einzahlen</Knopf>
                <Knopf leise={!entnahme} onClick={() => setEntnahme(true)}>Entnehmen</Knopf>
              </div>
              <Feldzeile label="Betrag in €">
                <input style={feld} inputMode="decimal" value={betrag} onChange={e => setBetrag(e.target.value)} placeholder="z. B. 150" autoFocus />
              </Feldzeile>
              <div style={{ display: 'flex', gap: 8 }}>
                <Knopf typ="submit" farbe={LEUCHT.geld}>{entnahme ? 'Entnehmen' : 'Einzahlen'}</Knopf>
                <Knopf leise onClick={() => { setEinzahlen(false); setBetrag(''); }}>Abbrechen</Knopf>
              </div>
            </form>
          ) : (
            <div><Knopf farbe={LEUCHT.geld} onClick={() => setEinzahlen(true)}>Einzahlen</Knopf></div>
          ))}
        </div>
      </Karte>
    </ZeileAktionen>
  );
}

function NeuesZiel({ senden, onZu }: { senden: (ops: unknown[]) => Promise<boolean>; onZu: () => void }) {
  const [titel, setTitel] = useState('');
  const [ziel, setZiel] = useState('');
  const [bisher, setBisher] = useState('');
  const [bis, setBis] = useState('');
  const [rate, setRate] = useState('');
  // Kennung einmal je Formular: ein doppelter Klick oder eine Wiederholung legt keine zweite Zeile an.
  const [id] = useState(() => neueKennung('sz'));

  const anlegen = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!titel.trim() || !ziel.trim()) return;
    const ok = await senden([{ op: 'anlegen', id, titel, zielBetrag: ziel, ...(bisher.trim() ? { bisher } : {}), ...(bis ? { bis } : {}), ...(rate.trim() ? { monatlich: rate } : {}) }]);
    if (ok) onZu();
  };

  return (
    <Karte flach dicht>
      <form onSubmit={anlegen} style={{ display: 'grid', gap: 10 }}>
        <Feldzeile label="Wofür?"><input style={feld} value={titel} maxLength={120} onChange={e => setTitel(e.target.value)} placeholder="z. B. Urlaub im Sommer" autoFocus /></Feldzeile>
        <Feldzeile label="Zielbetrag in €"><input style={feld} inputMode="decimal" value={ziel} onChange={e => setZiel(e.target.value)} placeholder="z. B. 3.000" /></Feldzeile>
        <Feldzeile label="Schon gespart (optional)"><input style={feld} inputMode="decimal" value={bisher} onChange={e => setBisher(e.target.value)} placeholder="0" /></Feldzeile>
        <Feldzeile label="Bis wann? (optional)"><input style={feld} type="date" value={bis} onChange={e => setBis(e.target.value)} /></Feldzeile>
        <Feldzeile label="Geplante Rate im Monat in € (optional)"><input style={feld} inputMode="decimal" value={rate} onChange={e => setRate(e.target.value)} /></Feldzeile>
        <div style={{ display: 'flex', gap: 8 }}>
          <Knopf typ="submit" haupt farbe={LEUCHT.geld} aus={!titel.trim() || !ziel.trim()}>Anlegen</Knopf>
          <Knopf leise onClick={onZu}>Abbrechen</Knopf>
        </div>
      </form>
    </Karte>
  );
}
