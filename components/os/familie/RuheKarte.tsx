'use client';

// Ruhe (28.11., paar-rhythmus) — Karte in Familie › Wir zwei (nur private Instanz).
// 1. Eigene Ruhezeit (z. B. 21:30–07:00, Vorgabe aus, nur die Person selbst): Familie-/Chat-Meldungen werden in der Zeit still gesammelt,
//    nie per Telegram; dringende Chat-Nachrichten kommen durch. Gespeichert über POST /api/meldungen { aktion: 'ruhe' }.
// 2. Konflikt-Pause „Pause — wir reden um … weiter“ (höchstens 24 h): setzt `pauseBisAm` an der offenen Reparatur (oder beginnt eine);
//    nach Ablauf erinnert „Unser Rhythmus“ ruhig ans Zurückkommen.
import { useEffect, useState } from 'react';
import { Karte, Ueberschrift, Knopf, Hinweis, eingabe } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { type FamilieApi, neueId } from './daten';
import type { Ruhezeit } from '@/lib/meldungen/ruhe';

const uhr = (d: Date) => new Intl.DateTimeFormat('de-DE', { timeZone: 'Europe/Berlin', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);

export function RuheKarte({ api, i = 0 }: { api: FamilieApi; i?: number }) {
  const d = api.d!;
  const [ruhe, setRuhe] = useState<Ruhezeit | null | undefined>(undefined);
  const [von, setVon] = useState('21:30');
  const [bis, setBis] = useState('07:00');
  const [fehler, setFehler] = useState('');

  useEffect(() => {
    fetch('/api/meldungen', { cache: 'no-store' }).then(r => r.json()).then(j => {
      const r: Ruhezeit | null = j?.einstellungen?.ruhe ?? null;
      setRuhe(r);
      if (r) { setVon(r.von); setBis(r.bis); }
    }).catch(() => setRuhe(null));
  }, []);

  const ruheSetzen = async (neu: Ruhezeit | null) => {
    setFehler('');
    const r = await fetch('/api/meldungen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'ruhe', ruhe: neu }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) { setFehler(j.fehler ?? 'Nicht gespeichert.'); return; }
    setRuhe(j.einstellungen?.ruhe ?? null);
  };

  const offen = d.familie.reparaturen.filter(r => !r.abgeschlossen).sort((a, b) => b.datum.localeCompare(a.datum))[0];
  const pauseBis = offen?.pauseBisAm && offen.pauseBisAm > new Date().toISOString() ? new Date(offen.pauseBisAm) : null;
  const pause = (minuten: number) => {
    const t = new Date(Date.now() + minuten * 60_000);
    const teil = { pauseBisAm: t.toISOString(), pauseBis: uhr(t) };
    const leer = { person: d.person, gefuehle: '', meineSicht: '', meinAnteil: '', wunsch: '', geteilt: false };
    return offen
      ? api.setze('reparaturen', { ...offen, ...teil })
      : api.setze('reparaturen', { id: neueId('r'), datum: d.heute, ...teil, reflexionen: [leer], abgeschlossen: null, vereinbarung: '' });
  };

  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung}>Ruhe</Ueberschrift>
      <div style={{ display: 'grid', gap: 10 }}>
        <span style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>Pause im Streit</span>
        {pauseBis ? (
          <>
            <span style={{ fontSize: TYP.body, color: C.ink }}>Pause — ihr redet um {uhr(pauseBis)} Uhr weiter.</span>
            <Knopf leise onClick={() => offen && api.setze('reparaturen', { ...offen, pauseBisAm: undefined })}>Pause beenden</Knopf>
          </>
        ) : (
          <>
            <span style={{ fontSize: TYP.body, color: C.inkDim }}>Wenn es zu heiß wird: kurz raus, durchatmen — und ausmachen, wann ihr weiterredet.</span>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Knopf leise onClick={() => pause(30)}>Pause — 30 Min.</Knopf>
              <Knopf leise onClick={() => pause(120)}>2 Stunden</Knopf>
              <Knopf leise onClick={() => pause(24 * 60 - 1)}>Morgen um diese Zeit</Knopf>
            </div>
          </>
        )}
      </div>
      <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
        <span style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>Meine Ruhezeit</span>
        <span style={{ fontSize: TYP.body, color: C.inkDim }}>In dieser Zeit sammelt die Glocke Familie und Chat still. Dringende Nachrichten kommen trotzdem durch.</span>
        <form style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }} onSubmit={e => { e.preventDefault(); void ruheSetzen({ von, bis }); }}>
          <input type="time" value={von} onChange={e => setVon(e.target.value)} aria-label="Ruhezeit von" style={{ ...eingabe, width: 120 }} />
          <span style={{ color: C.inkDim }}>bis</span>
          <input type="time" value={bis} onChange={e => setBis(e.target.value)} aria-label="Ruhezeit bis" style={{ ...eingabe, width: 120 }} />
          <Knopf leise typ="submit">{ruhe ? 'Ändern' : 'Einschalten'}</Knopf>
          {ruhe && <Knopf leise onClick={() => ruheSetzen(null)}>Aus</Knopf>}
        </form>
        {ruhe === null && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Zurzeit aus.</span>}
        {ruhe && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>An: {ruhe.von}–{ruhe.bis} Uhr.</span>}
        {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
      </div>
    </Karte>
  );
}
