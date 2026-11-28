'use client';

// Wochen-Check zu zweit (28.11.) — Karte auf Heute (Privat) und in Familie › Wir zwei.
// Jede Person schätzt einmal je Woche Gesundheit · Sport · Routinen · Beziehung (1–5) ein, dazu ein Wunsch für die nächste Woche.
// Die andere Person sieht man erst nach dem eigenen Eintrag; Gesundheit/Sport der anderen nur, wenn sie ihre Gesundheit teilt —
// beides entscheidet der Server (/api/familie/wochen-check, lib/familie/wochen-check.ts). Makis Sätze kommen nach Regeln, ohne Modell.
import { useCallback, useEffect, useState } from 'react';
import { Karte, Ueberschrift, Knopf, Hinweis, eingabe } from '../ui';
import { FARBE as C, TYP, LEUCHT } from '@/lib/make-one/design';
import { BEREICHE, BEREICH_NAME, GESUNDHEIT_BEREICHE, type Bereich, type CheckEintragSicht, type Werte } from '@/lib/familie/wochen-check';
import { MakiSymbol } from '../maki/MakiSymbol';

interface Antwort {
  ok: boolean; fehler?: string; person: string; woche: string;
  mitglieder: { person: string; name: string }[];
  jetzt: { woche: string; eintraege: CheckEintragSicht[] };
  maki: string[]; gesundheitErlaubt: boolean; ohneGesundheit?: boolean;
}

const FARBE: Record<Bereich, string> = { gesundheit: LEUCHT.gut, sport: LEUCHT.puls, routinen: LEUCHT.planung, beziehung: LEUCHT.beziehung };

function Stufen({ wert, farbe, onWahl, aus }: { wert?: number; farbe: string; onWahl?: (n: number) => void; aus?: boolean }) {
  return (
    <div style={{ display: 'flex', gap: 6 }} role={onWahl ? 'radiogroup' : undefined}>
      {[1, 2, 3, 4, 5].map(n => {
        const an = typeof wert === 'number' && n <= wert;
        const stil = { width: onWahl ? 44 : 14, height: onWahl ? 44 : 14, borderRadius: 999, border: `1px solid ${an ? farbe : C.inkLeise}`, background: an ? `${farbe}33` : 'transparent', color: an ? farbe : C.inkDim, fontSize: TYP.body, cursor: onWahl && !aus ? 'pointer' : 'default', padding: 0 } as const;
        return onWahl
          ? <button key={n} type="button" role="radio" aria-checked={wert === n} aria-label={`${n} von 5`} disabled={aus} onClick={() => onWahl(n)} style={stil}>{n}</button>
          : <span key={n} style={stil} />;
      })}
    </div>
  );
}

export function WochenCheckKarte({ i = 0, titel }: { i?: number; titel?: string }) {
  const [d, setD] = useState<Antwort | null | undefined>(undefined);
  const [werte, setWerte] = useState<Werte>({});
  const [wunsch, setWunsch] = useState('');
  const [bearbeiten, setBearbeiten] = useState(false);
  const [fehler, setFehler] = useState('');

  const laden = useCallback(async () => {
    const r: Antwort = await fetch('/api/familie/wochen-check', { cache: 'no-store' }).then(x => x.json()).catch(() => ({ ok: false }));
    setD(r.ok ? r : null);
    const eigen = r.ok ? r.jetzt.eintraege.find(e => e.person === r.person) : undefined;
    if (eigen) { setWerte(eigen.werte ?? {}); setWunsch(eigen.wunsch ?? ''); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  if (!d) return null;
  const name = (p: string) => d.mitglieder.find(m => m.person === p)?.name ?? 'Dein Gegenüber';
  const eigen = d.jetzt.eintraege.find(e => e.person === d.person);
  const andere = d.jetzt.eintraege.filter(e => e.person !== d.person);
  const zeigeForm = !eigen || bearbeiten;

  const speichern = async () => {
    setFehler('');
    const r: Antwort = await fetch('/api/familie/wochen-check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ werte, wunsch }) })
      .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung — nichts gespeichert.' }));
    if (!r.ok) { setFehler(r.fehler ?? 'Nicht gespeichert.'); return; }
    setD(r); setBearbeiten(false);
  };

  return (
    <Karte i={i}>
      <Ueberschrift farbe={LEUCHT.beziehung} rechts={<span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{d.woche.replace('-W', ' · KW ')}</span>}>{titel ?? 'Wochen-Check zu zweit'}</Ueberschrift>
      {zeigeForm ? (
        <div style={{ display: 'grid', gap: 12 }}>
          <div style={{ fontSize: TYP.body, color: C.inkDim }}>Wie lief deine Woche? Dein Gegenüber sieht es erst, wenn ihr beide eingetragen habt.</div>
          {BEREICHE.map(b => {
            const aus = GESUNDHEIT_BEREICHE.has(b) && !d.gesundheitErlaubt;
            return (
              <div key={b} style={{ display: 'grid', gap: 6, opacity: aus ? 0.5 : 1 }}>
                <span style={{ fontSize: TYP.body, color: C.ink }}>{BEREICH_NAME[b]}{aus ? ' · nur mit Einwilligung unter Gesundheit' : ''}</span>
                <Stufen wert={werte[b]} farbe={FARBE[b]} aus={aus} onWahl={n => setWerte(w => ({ ...w, [b]: n }))} />
              </div>
            );
          })}
          <label style={{ display: 'grid', gap: 6 }}>
            <span style={{ fontSize: TYP.body, color: C.ink }}>Das wünsche ich mir nächste Woche</span>
            <input value={wunsch} maxLength={300} onChange={e => setWunsch(e.target.value)} placeholder="z. B. ein Abend nur für uns" style={eingabe} />
          </label>
          {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
          <Knopf haupt onClick={speichern}>{eigen ? 'Aktualisieren' : 'Eintragen'}</Knopf>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {[eigen, ...andere].map(e => e && (
            <div key={e.person} style={{ display: 'grid', gap: 6 }}>
              <span style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>{e.person === d.person ? 'Du' : name(e.person)}</span>
              {e.verborgen ? <span style={{ fontSize: TYP.body, color: C.inkDim }}>hat eingetragen</span> : (
                <>
                  {BEREICHE.filter(b => e.werte?.[b] != null).map(b => (
                    <div key={b} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ width: 90, fontSize: TYP.body, color: C.inkDim }}>{BEREICH_NAME[b]}</span>
                      <Stufen wert={e.werte?.[b]} farbe={FARBE[b]} />
                    </div>
                  ))}
                  {e.ohneGesundheit && <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Gesundheit und Sport teilt {name(e.person)} nicht mit dir.</span>}
                  {e.wunsch && <span style={{ fontSize: TYP.body, color: C.ink }}>„{e.wunsch}“</span>}
                </>
              )}
            </div>
          ))}
          {!andere.length && <span style={{ fontSize: TYP.body, color: C.inkDim }}>Dein Gegenüber hat noch nicht eingetragen.</span>}
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: 14, background: `${LEUCHT.beziehung}14` }}>
            <MakiSymbol size={24} color={LEUCHT.beziehung} />
            <div style={{ display: 'grid', gap: 4 }}>{d.maki.map((s, n) => <span key={n} style={{ fontSize: TYP.body, color: C.ink, lineHeight: 1.45 }}>{s}</span>)}</div>
          </div>
          {d.ohneGesundheit && <Hinweis art="info">Gesundheit und Sport wurden nicht gespeichert — dafür braucht es deine Einwilligung unter Gesundheit.</Hinweis>}
          <Knopf onClick={() => setBearbeiten(true)}>Meinen Eintrag ändern</Knopf>
        </div>
      )}
    </Karte>
  );
}
