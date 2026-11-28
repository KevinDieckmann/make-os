'use client';

// ─── Maki spielt mit uns (28.11., Private App) ──────────────────────────────────────────────────────────────────────────────────
// Kevin: „Maki spielt mit uns“ — vier Spiele: „Wie gut kennst du mich?“, Frage des Tages, Date-Glücksrad, Kleine Mutprobe; Inhalte
// erfindet Maki per KI (Server, /api/familie/spiele; ohne KI aus dem Vorrat). Die Wahl der anderen Person liefert der Server erst nach
// dem eigenen Eintrag. Das Glücksrad plant über den vorhandenen Dates-Weg (`/api/familie` → `/api/kalender/spiegel`) — erst auf Klick.
// Öffnen: Ereignis `MAKI_SPIELE_EREIGNIS` (Maki auf Heute, Familie › Wir zwei); das Fenster hängt in `MakiSpieleHost`.

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Fenster } from '../Fenster';
import { Knopf, Hinweis, Leer, feld } from '../ui';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { WEG } from '@/lib/wege';
import { neueKennung } from '@/lib/kennung';
import { MakiFigur } from './MakiFigur';
import { MakiBlase } from './MakiBegleiter';
import { MAKI, type MakiZustand } from './figur';
import type { SpieleSicht, KennenSicht, KennenErgebnis, Mutprobe } from '@/lib/familie/spiele';

export const MAKI_SPIELE_EREIGNIS = 'make-maki-spiele';
export const makiSpieleOeffnen = () => window.dispatchEvent(new CustomEvent(MAKI_SPIELE_EREIGNIS));

type Spiel = 'kennen' | 'frage' | 'rad' | 'mut';
interface Antwort {
  ok: boolean; fehler?: string; person: string; mitglieder: { person: string; name: string }[]; heute: string; woche: string;
  spiele: SpieleSicht; ergebnisse: Record<string, KennenErgebnis>; quote: { richtig: number; gesamt: number; runden: number } | null;
  mutprobe: Mutprobe | null; tagesfrage: { text: string; selbst: boolean; andere: boolean } | null; quelle?: 'maki' | 'vorrat';
}

const SPIELE: { id: Spiel; titel: string; satz: string }[] = [
  { id: 'kennen', titel: 'Wie gut kennst du mich?', satz: 'Ich stelle eine Frage. Jeder antwortet für sich — und tippt, was der andere sagt.' },
  { id: 'frage', titel: 'Frage des Tages', satz: 'Eine Frage für heute. Die Antwort des anderen seht ihr erst nach eurer eigenen.' },
  { id: 'rad', titel: 'Date-Glücksrad', satz: 'Ich drehe für euch. Was rauskommt, plant ihr mit einem Klick ein.' },
  { id: 'mut', titel: 'Kleine Mutprobe', satz: 'Eine kleine Mutprobe für diese Woche. Wer sie schafft, hakt sie ab.' },
];

/** Hängt einmal auf der Seite und öffnet das Fenster auf das Ereignis. */
export function MakiSpieleHost() {
  const [offen, setOffen] = useState(false);
  useEffect(() => {
    const auf = () => setOffen(true);
    window.addEventListener(MAKI_SPIELE_EREIGNIS, auf);
    return () => window.removeEventListener(MAKI_SPIELE_EREIGNIS, auf);
  }, []);
  return offen ? <MakiSpiele onZu={() => setOffen(false)} /> : null;
}

export function MakiSpiele({ onZu }: { onZu: () => void }) {
  const [d, setD] = useState<Antwort | null>(null);
  const [fehler, setFehler] = useState<string | null>(null);
  const [spiel, setSpiel] = useState<Spiel | null>(null);
  const [zustand, setZustand] = useState<MakiZustand>('spricht');
  const [satz, setSatz] = useState('Lust auf ein Spiel? Such dir eins aus.');

  const laden = useCallback(async () => {
    const r = await fetch('/api/familie/spiele', { cache: 'no-store' }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }));
    if (r.ok) { setD(r); setFehler(null); } else setFehler(r.fehler ?? 'Nicht erreichbar.');
  }, []);
  useEffect(() => { void laden(); }, [laden]);

  const sag = (s: string, z: MakiZustand = 'spricht') => { setZustand(z); setSatz(s); };
  const tun = async (body: Record<string, unknown>, denkt = false): Promise<Antwort | null> => {
    if (denkt) sag('Moment, ich denke mir was aus …', 'denkt');
    const r: Antwort = await fetch('/api/familie/spiele', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      .then(x => x.json()).catch(() => ({ ok: false, fehler: 'Keine Verbindung.' }) as Antwort);
    if (!r.ok) { sag(r.fehler ?? 'Hm, das hat nicht geklappt.', 'fehler'); return null; }
    setD(r);
    return r;
  };

  const waehle = (s: Spiel) => { setSpiel(s); sag(SPIELE.find(x => x.id === s)!.satz); };
  const name = (p: string) => d?.mitglieder.find(m => m.person === p)?.name ?? 'Du';
  const andere = d?.mitglieder.find(m => m.person !== d.person);

  return (
    <Fenster titel="Maki spielt mit euch" onZu={onZu} breit={640}>
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <MakiFigur groesse={76} zustand={zustand} onAntippen={() => sag('Hihi! Weiter geht’s.', 'freut')} titel="Maki" />
          <div style={{ flex: 1, minWidth: 0 }}><MakiBlase text={satz} onFertig={() => setZustand(z => (z === 'spricht' ? 'bereit' : z))} /></div>
        </div>
        {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
        {!d ? <Leer>Lädt …</Leer> : !spiel ? (
          <div style={{ display: 'grid', gap: 10, gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
            {SPIELE.map(s => (
              <button key={s.id} type="button" className="fassbar" onClick={() => waehle(s.id)}
                style={{ textAlign: 'left', minHeight: 88, padding: '14px 16px', borderRadius: 16, cursor: 'pointer', color: C.ink,
                  background: 'rgba(255,255,255,.04)', border: `1px solid ${MAKI.akzent}33`, display: 'grid', gap: 4 }}>
                <span style={{ fontFamily: SCHRIFT.display, fontSize: TYP.titel, fontWeight: 600 }}>{s.titel}</span>
                <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>{unterzeile(s.id, d)}</span>
              </button>
            ))}
          </div>
        ) : (
          <div style={{ display: 'grid', gap: 12 }}>
            <button type="button" onClick={() => { setSpiel(null); sag('Was spielen wir als Nächstes?'); }} className="fassbar"
              style={{ justifySelf: 'start', background: 'none', border: 'none', color: C.aktiv, fontSize: TYP.body, minHeight: 44, cursor: 'pointer', padding: 0 }}>‹ Alle Spiele</button>
            {spiel === 'kennen' && <Kennen d={d} tun={tun} sag={sag} name={name} andere={andere?.name} />}
            {spiel === 'frage' && <Frage d={d} />}
            {spiel === 'rad' && <Rad d={d} tun={tun} sag={sag} />}
            {spiel === 'mut' && <Mut d={d} tun={tun} sag={sag} name={name} />}
          </div>
        )}
      </div>
    </Fenster>
  );
}

function unterzeile(s: Spiel, d: Antwort): string {
  if (s === 'kennen') {
    const offen = d.spiele.kennen.filter(r => !d.ergebnisse[r.id]?.fertig && !r.eintraege.some(e => e.person === d.person)).length;
    if (offen) return `${offen} Frage${offen > 1 ? 'n warten' : ' wartet'} auf dich`;
    return d.quote ? `${d.quote.richtig} von ${d.quote.gesamt} richtig getippt` : 'Noch nicht gespielt';
  }
  if (s === 'frage') return !d.tagesfrage ? 'Ausgeschaltet' : d.tagesfrage.selbst ? 'Heute schon beantwortet' : d.tagesfrage.andere ? 'Wartet auf deine Antwort' : 'Noch offen';
  if (s === 'rad') return d.spiele.rad?.gedreht ? `Zuletzt: ${d.spiele.rad.ideen.find(i => i.id === d.spiele.rad!.gedreht!.ideeId)?.titel ?? '—'}` : 'Noch nicht gedreht';
  return d.mutprobe ? (d.mutprobe.erledigt.some(e => e.person === d.person) ? 'Diese Woche geschafft' : 'Wartet auf euch') : 'Für diese Woche noch keine';
}

type Tun = (body: Record<string, unknown>, denkt?: boolean) => Promise<Antwort | null>;
type Sag = (s: string, z?: MakiZustand) => void;

const OPTION = (aktiv: boolean, farbe: string) => ({
  minHeight: 48, padding: '10px 14px', borderRadius: 12, cursor: 'pointer', textAlign: 'left' as const, fontSize: TYP.body, color: C.ink,
  background: aktiv ? `${farbe}26` : 'rgba(255,255,255,.04)', border: `1px solid ${aktiv ? farbe : 'rgba(255,255,255,.10)'}`,
});

// ── Wie gut kennst du mich? ──
function Kennen({ d, tun, sag, name, andere }: { d: Antwort; tun: Tun; sag: Sag; name: (p: string) => string; andere?: string }) {
  const offen = d.spiele.kennen.find(r => !r.eintraege.some(e => e.person === d.person));
  const fertige = d.spiele.kennen.filter(r => d.ergebnisse[r.id]?.fertig).slice(0, 5);
  const wartend = d.spiele.kennen.filter(r => !d.ergebnisse[r.id]?.fertig && r.eintraege.some(e => e.person === d.person));
  const neu = async () => { const r = await tun({ aktion: 'kennen-neu' }, true); if (r) sag(r.quelle === 'maki' ? 'Hab mir was Neues ausgedacht!' : 'Hier eine aus meiner Schatzkiste.', 'freut'); };
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {offen ? <KennenSpielen r={offen} tun={tun} sag={sag} andere={andere} /> : (
        <Knopf haupt onClick={neu}>Maki, stell uns eine Frage</Knopf>
      )}
      {wartend.map(r => <div key={r.id} style={{ fontSize: TYP.bedien, color: C.inkDim }}>„{r.frage}“ — wartet auf {andere ?? 'die andere Person'}.</div>)}
      {fertige.length > 0 && (
        <div style={{ display: 'grid', gap: 10 }}>
          {d.quote && <div style={{ fontSize: TYP.body, color: C.ink }}>Ihr kennt euch: <b>{d.quote.richtig} von {d.quote.gesamt}</b> Tipps richtig.</div>}
          {fertige.map(r => <KennenAufloesung key={r.id} r={r} erg={d.ergebnisse[r.id]} name={name} />)}
        </div>
      )}
    </div>
  );
}

function KennenSpielen({ r, tun, sag, andere }: { r: KennenSicht; tun: Tun; sag: Sag; andere?: string }) {
  const [selbst, setSelbst] = useState<number | null>(null);
  const [tipp, setTipp] = useState<number | null>(null);
  const senden = async () => {
    const a = await tun({ aktion: 'kennen-spielen', id: r.id, selbst, tipp });
    if (!a) return;
    const e = a.ergebnisse[r.id];
    if (!e?.fertig) { sag(`Gespeichert! Jetzt ist ${andere ?? 'die andere Person'} dran — dann löse ich auf.`); return; }
    const alle = e.treffer.every(t => t.richtig), keiner = e.treffer.every(t => !t.richtig);
    sag(alle ? 'Volltreffer, beide! Ihr kennt euch richtig gut.' : keiner ? 'Huch — da gibt es noch was zu entdecken. Erzählt mal!' : 'Einer lag richtig! Wer war’s?', alle ? 'freut' : 'spricht');
  };
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ fontFamily: SCHRIFT.display, fontSize: TYP.titel, color: C.ink }}>{r.frage}</div>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise, textTransform: 'uppercase', letterSpacing: '.06em' }}>Deine Antwort</div>
      <div style={{ display: 'grid', gap: 8 }}>{r.optionen.map((o, i) => <button key={i} type="button" className="fassbar" style={OPTION(selbst === i, MAKI.akzent)} onClick={() => setSelbst(i)}>{o}</button>)}</div>
      <div style={{ fontSize: TYP.bedien, color: C.inkLeise, textTransform: 'uppercase', letterSpacing: '.06em' }}>Was sagt {andere ?? 'die andere Person'}?</div>
      <div style={{ display: 'grid', gap: 8 }}>{r.optionen.map((o, i) => <button key={i} type="button" className="fassbar" style={OPTION(tipp === i, MAKI.wange)} onClick={() => setTipp(i)}>{o}</button>)}</div>
      <Knopf haupt aus={selbst === null || tipp === null} onClick={senden}>Abschicken</Knopf>
    </div>
  );
}

function KennenAufloesung({ r, erg, name }: { r: KennenSicht; erg: KennenErgebnis; name: (p: string) => string }) {
  return (
    <div style={{ padding: '12px 14px', borderRadius: 14, background: 'rgba(255,255,255,.03)', display: 'grid', gap: 6 }}>
      <div style={{ fontSize: TYP.body, color: C.ink, fontWeight: 600 }}>{r.frage}</div>
      {r.eintraege.map(e => ('selbst' in e) && (
        <div key={e.person} style={{ fontSize: TYP.bedien, color: C.inkDim }}>
          {name(e.person)}: <span style={{ color: C.ink }}>{r.optionen[e.selbst]}</span>
          {(() => { const t = erg.treffer.find(x => x.person === e.person); return t ? <span style={{ color: t.richtig ? C.gut : C.inkLeise }}> · Tipp {t.richtig ? 'richtig ✓' : `daneben (${r.optionen[e.tipp]})`}</span> : null; })()}
        </div>
      ))}
    </div>
  );
}

// ── Frage des Tages (vorhandener Weg in Familie › Wir zwei) ──
function Frage({ d }: { d: Antwort }) {
  if (!d.tagesfrage) return <Hinweis art="info">Die Tagesfrage ist unter Familie › Rahmen › Paar-Funktionen ausgeschaltet.</Hinweis>;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ fontFamily: SCHRIFT.display, fontSize: TYP.titel, color: C.ink }}>{d.tagesfrage.text}</div>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>
        {d.tagesfrage.selbst ? 'Du hast heute schon geantwortet.' : 'Du hast noch nicht geantwortet.'} {d.tagesfrage.andere ? 'Die andere Antwort ist da.' : 'Die andere Antwort fehlt noch.'}
      </div>
      <Knopf haupt href={WEG.familie('wir')}>{d.tagesfrage.selbst ? 'Antworten ansehen' : 'Jetzt antworten'}</Knopf>
    </div>
  );
}

// ── Date-Glücksrad ──
function Rad({ d, tun, sag }: { d: Antwort; tun: Tun; sag: Sag }) {
  const rad = d.spiele.rad;
  const [dreht, setDreht] = useState(false);
  const [plan, setPlan] = useState<{ datum: string; planer: string } | null>(null);
  const [lage, setLage] = useState<'still' | 'laeuft' | 'fertig'>('still');
  const gewonnen = rad?.gedreht ? rad.ideen.find(i => i.id === rad.gedreht!.ideeId) : undefined;
  const drehen = async () => {
    setDreht(true); setPlan(null); setLage('still'); sag('Und los … es dreht sich …', 'denkt');
    const [r] = await Promise.all([tun({ aktion: 'rad-drehen' }), new Promise(ok => setTimeout(ok, 1400))]);
    setDreht(false);
    const g = r?.spiele.rad?.ideen.find(i => i.id === r.spiele.rad?.gedreht?.ideeId);
    if (g) sag(`Tadaa: ${g.titel}! Wollt ihr das einplanen?`, 'freut');
  };
  const einplanen = async () => {
    if (!plan || !gewonnen) return;
    setLage('laeuft');
    const id = neueKennung('d');
    const a = await fetch('/api/familie', { method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ops: [{ liste: 'dates', op: 'upsert', eintrag: { id, titel: gewonnen.titel, ideeId: null, datum: plan.datum, planer: plan.planer, status: 'geplant', neuesErlebnis: true, nachklang: [] } }] }) })
      .then(x => x.json()).catch(() => ({ ok: false }));
    if (!a.ok) { setLage('still'); sag(a.fehler ?? 'Das Date ließ sich nicht anlegen.', 'fehler'); return; }
    const k = await fetch('/api/kalender/spiegel', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ art: 'date', id }) })
      .then(x => x.json()).catch(() => ({ ok: false }));
    setLage('fertig');
    sag(k.ok ? 'Steht im Kalender! Ich freu mich für euch.' : 'Das Date steht bei euren Dates — in den Kalender ging es gerade nicht, das geht dort mit einem Klick.', k.ok ? 'freut' : 'spricht');
  };
  if (!rad) return <Knopf haupt onClick={async () => { const r = await tun({ aktion: 'rad-neu' }, true); if (r) sag('Das Rad ist bestückt. Dreht ihr?', 'freut'); }}>Maki, bestück das Rad</Knopf>;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ display: 'grid', gap: 6 }}>
        {rad.ideen.map((i, n) => (
          <div key={i.id} className={dreht ? 'maki-rad-dreht' : undefined}
            style={{ ...OPTION(!dreht && gewonnen?.id === i.id, MAKI.akzent), cursor: 'default', animationDelay: `${n * 90}ms` }}>{i.titel}<span style={{ color: C.inkLeise, fontSize: TYP.bedien }}> · {DAUER[i.dauer]}</span></div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Knopf haupt aus={dreht} onClick={drehen}>{gewonnen ? 'Nochmal drehen' : 'Drehen'}</Knopf>
        <Knopf leise aus={dreht} onClick={async () => { const r = await tun({ aktion: 'rad-neu' }, true); if (r) sag('Neue Ideen sind drauf!', 'freut'); }}>Neue Ideen</Knopf>
      </div>
      {gewonnen && !dreht && lage !== 'fertig' && (plan ? (
        <div style={{ display: 'grid', gap: 8, padding: 12, borderRadius: 12, background: 'rgba(255,255,255,.03)' }}>
          <label style={{ fontSize: TYP.bedien, color: C.inkDim }}>Wann? <input type="date" value={plan.datum} min={d.heute} onChange={e => setPlan({ ...plan, datum: e.target.value })} style={{ ...feld, width: 'auto', colorScheme: 'dark' }} /></label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: TYP.bedien, color: C.inkDim }}>Wer plant?</span>
            {d.mitglieder.map(m => <button key={m.person} type="button" className="fassbar" style={OPTION(plan.planer === m.person, MAKI.akzent)} onClick={() => setPlan({ ...plan, planer: m.person })}>{m.name}</button>)}
          </div>
          <Knopf haupt aus={lage === 'laeuft' || !plan.datum} onClick={einplanen}>{lage === 'laeuft' ? 'Trägt ein …' : 'In den Kalender'}</Knopf>
        </div>
      ) : <Knopf onClick={() => setPlan({ datum: d.heute, planer: d.person })}>Einplanen …</Knopf>)}
      {lage === 'fertig' && <Link href={WEG.familie('wir')} style={{ color: C.aktiv, fontSize: TYP.body }}>Zu euren Dates ›</Link>}
    </div>
  );
}
const DAUER = { abend: 'ein Abend', halbtag: 'ein halber Tag', tag: 'ein Tag', wochenende: 'ein Wochenende' } as const;

// ── Kleine Mutprobe ──
function Mut({ d, tun, sag, name }: { d: Antwort; tun: Tun; sag: Sag; name: (p: string) => string }) {
  const m = d.mutprobe;
  const selbst = !!m?.erledigt.some(e => e.person === d.person);
  if (!m) return <Knopf haupt onClick={async () => { const r = await tun({ aktion: 'mutprobe-neu' }, true); if (r) sag('Traut ihr euch?', 'freut'); }}>Maki, gib uns eine Mutprobe</Knopf>;
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ fontFamily: SCHRIFT.display, fontSize: TYP.titel, color: C.ink }}>{m.text}</div>
      <div style={{ fontSize: TYP.bedien, color: C.inkDim }}>{m.erledigt.length ? `Geschafft: ${m.erledigt.map(e => name(e.person)).join(' & ')}` : 'Noch hat es keiner geschafft.'}</div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <Knopf haupt={!selbst} onClick={async () => { const r = await tun({ aktion: 'mutprobe-erledigt', erledigt: !selbst }); if (r && !selbst) sag('Mutig! Ich bin stolz auf dich.', 'freut'); }}>{selbst ? 'Doch nicht geschafft' : 'Geschafft!'}</Knopf>
        {!m.erledigt.length && <Knopf leise onClick={async () => { const r = await tun({ aktion: 'mutprobe-neu' }, true); if (r) sag('Okay, eine andere!', 'freut'); }}>Andere Mutprobe</Knopf>}
      </div>
    </div>
  );
}
