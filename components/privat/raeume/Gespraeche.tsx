'use client';

// ─── Gespräche zu zweit im Raum „Wir“ (29.11., Etappe B der privaten App) ───────────────────────────────────────────────────────────
// Wochengespräch · Stressmodus · Konflikt-Reflexion · Wie tief eure Fragen gehen. Alles liest und schreibt NUR über /api/familie/gespraeche
// (`useGespraeche`, ein gemeinsamer Stand für alle Karten); der Server entscheidet, was die Person sieht („nur ich“, „erst nach dir“).
// Keine Punkte, keine Serien, kein „du hast nicht …“. Jeder Schritt ist freiwillig. Nichts Persönliches im Code — Namen aus den Konten.

import { useEffect, useState } from 'react';
import { useGespraeche } from '@/components/os/familie/gespraeche-daten';
import { neueKennung } from '@/lib/kennung';
import { EBENEN, ebeneName, HINWEIS_TIEF } from '@/lib/familie/tiefe';

const datumKurz = (tag: string) => new Intl.DateTimeFormat('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' }).format(new Date(`${tag}T12:00:00Z`));

function Fehler({ text }: { text: string | null }) {
  return text ? <p className="zh-fehler" role="alert">{text}</p> : null;
}

/** Ein Feld, das beim Verlassen bzw. mit Enter speichert. */
function Feld({ wert, platzhalter, label, onFertig, max }: { wert: string; platzhalter: string; label: string; onFertig: (t: string) => void; max: number }) {
  const [t, setT] = useState(wert);
  useEffect(() => { setT(wert); }, [wert]);
  const fertig = () => { if (t.trim() !== wert.trim()) onFertig(t.trim()); };
  return <input className="zh-feld" value={t} maxLength={max} placeholder={platzhalter} aria-label={label} onChange={e => setT(e.target.value)} onBlur={fertig} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); fertig(); } }} style={{ width: '100%' }} />;
}

// ── 3. Wochengespräch am Date-Slot ───────────────────────────────────────────────────────────────────────────────────────────────
export function WochengespraechKarte() {
  const { d, tue, name, fehler } = useGespraeche();
  if (!d) return null;
  const w = d.woche;
  const basis = { woche: w.woche, datum: w.datum, fragen: w.fragen.map(f => f.id) };
  const eigen = w.eintraege.find(e => e.person === d.person)?.fortschritt ?? '';
  const andere = w.eintraege.filter(e => e.person !== d.person && e.fortschritt);
  return (
    <section className="zh-karte" aria-label="Unser Wochengespräch">
      <div className="zh-karte-kopf">
        <h2 className="zh-karte-titel">Unser Wochengespräch</h2>
        <span className="zh-klein">{w.heute ? 'heute' : datumKurz(w.datum)}</span>
      </div>
      {w.maki.map((s, i) => <p key={i} className="zh-maki-satz">{s}</p>)}
      <ol className="zh-fragen">
        {w.fragen.map(f => <li key={f.id}>{f.text} <span className="zh-klein">· {ebeneName(f.tiefe)}</span></li>)}
      </ol>
      {w.fragen.some(f => f.tiefe >= 3) && <p className="zh-klein">{HINWEIS_TIEF}</p>}
      <div style={{ display: 'grid', gap: 8 }}>
        <label className="zh-klein" htmlFor="zh-woche-fortschritt">Dein Fortschritt diese Woche</label>
        <Feld wert={eigen} max={300} label="Dein Fortschritt diese Woche" platzhalter="Was ist dir vorangegangen?" onFertig={t => void tue({ aktion: 'woche-fortschritt', ...basis, fortschritt: t })} />
        {!eigen && w.ideen.length > 0 && (
          <div className="zh-reihe">
            <span className="zh-klein">Nur für dich — vielleicht bei:</span>
            {w.ideen.map(i => <button key={i} type="button" className="zh-pille" onClick={() => void tue({ aktion: 'woche-fortschritt', ...basis, fortschritt: i })}>{i}</button>)}
          </div>
        )}
        {andere.map(e => <p key={e.person} className="zh-leise"><b>{name(e.person)}:</b> {e.fortschritt}</p>)}
      </div>
      <div style={{ display: 'grid', gap: 8 }}>
        <span className="zh-klein">Eine Sache für nächste Woche</span>
        <Feld wert={w.vorhaben?.text ?? ''} max={300} label="Eine Sache für nächste Woche" platzhalter="z. B. ein Abend ohne Termine"
          onFertig={t => void tue({ aktion: 'woche-vorhaben', ...basis, text: t, stand: w.stand })} />
      </div>
      <p className="zh-klein">Zehn, zwanzig Minuten reichen. Kein Pflichtprogramm — lasst weg, was heute nicht passt.</p>
      <Fehler text={fehler} />
    </section>
  );
}

// ── 4. Stressmodus ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
export function StressmodusKarte() {
  const { d, tue, fehler } = useGespraeche();
  const [tage, setTage] = useState(3);
  const [teilen, setTeilen] = useState(true);
  if (!d) return null;
  const eigen = d.stress.eigen;
  const phase = eigen ? d.gespraeche.stressphasen.find(p => p.id === eigen.id) : undefined;
  return (
    <section className="zh-karte" aria-label="Gerade viel los">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Gerade viel los?</h2></div>
      {/* Der private Hinweis an die ANDERE Person — nie eine Frage an die gestresste. */}
      {d.stress.entlasten.map(e => <p key={e.person} className="zh-maki-satz">Bei {e.name} ist gerade viel los. {e.satz}</p>)}
      {eigen ? (
        <>
          <p className="zh-leise">{eigen.satz} Bis {datumKurz(eigen.bis)}.</p>
          <div className="zh-reihe"><button type="button" className="zh-pille" onClick={() => void tue({ aktion: 'stress-aus', id: eigen.id, stand: phase?.stand })}>Es ist wieder ruhiger</button></div>
        </>
      ) : (
        <>
          <p className="zh-leise">Ein Tipp genügt: Maki hält eure Fragen dann leicht. Ohne Gesundheitswerte, nichts an die KI.</p>
          <div className="zh-reihe" role="group" aria-label="Wie lange">
            {[{ n: 1, t: 'Heute' }, { n: 3, t: 'Ein paar Tage' }, { n: 7, t: 'Eine Woche' }, { n: 14, t: 'Zwei Wochen' }].map(x => (
              <button key={x.n} type="button" className={`zh-pille${tage === x.n ? ' zh-an' : ''}`} aria-pressed={tage === x.n} onClick={() => setTage(x.n)}>{x.t}</button>
            ))}
          </div>
          <button type="button" role="switch" aria-checked={teilen} className={`zh-schalter${teilen ? ' zh-an' : ''}`} onClick={() => setTeilen(!teilen)} style={{ alignSelf: 'flex-start' }}>
            <span aria-hidden />{teilen ? 'Mein Gegenüber bekommt einen leisen Hinweis' : 'Nur für mich'}
          </button>
          <div className="zh-reihe"><button type="button" className="zh-knopf" onClick={() => void tue({ aktion: 'stress-an', id: neueKennung('st'), tage, sichtbarkeit: teilen ? 'paar' : 'nur-ich' })}>Leichter machen</button></div>
        </>
      )}
      <Fehler text={fehler} />
    </section>
  );
}

// ── 7. Konflikt-Reflexion aus Sicht eines wohlwollenden Dritten ──────────────────────────────────────────────────────────────────
export function ReflexionKarte() {
  const { d, tue, name, fehler } = useGespraeche();
  const [offen, setOffen] = useState(false);
  const [text, setText] = useState('');
  const [teilen, setTeilen] = useState(false);
  const [rest, setRest] = useState<number | null>(null);
  useEffect(() => {
    if (rest === null || rest <= 0) return;
    const t = setTimeout(() => setRest(r => (r === null ? null : r - 1)), 1000);
    return () => clearTimeout(t);
  }, [rest]);
  if (!d) return null;
  const r = d.reflexion;
  const eigene = d.gespraeche.reflexionen.find(x => x.von === d.person && x.tertial === r.tertial);
  const geteilte = d.gespraeche.reflexionen.filter(x => x.von !== d.person && x.geteilt).sort((a, b) => b.am.localeCompare(a.am)).slice(0, 3);
  if (!eigene && !r.anbieten && !geteilte.length) return null;
  const minuten = rest === null ? r.minuten : Math.ceil(rest / 60);
  return (
    <section className="zh-karte" aria-label="Mit etwas Abstand">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Mit etwas Abstand</h2><span className="zh-klein">dreimal im Jahr · {r.minuten} Minuten</span></div>
      {eigene ? (
        <>
          <p className="zh-leise" style={{ whiteSpace: 'pre-wrap' }}>{eigene.text}</p>
          <button type="button" role="switch" aria-checked={eigene.geteilt} className={`zh-schalter${eigene.geteilt ? ' zh-an' : ''}`} style={{ alignSelf: 'flex-start' }}
            onClick={() => void tue({ aktion: 'reflexion', id: eigene.id, geteilt: !eigene.geteilt, stand: eigene.stand })}>
            <span aria-hidden />{eigene.geteilt ? 'Geteilt' : 'Nur für dich'}
          </button>
          <p className="zh-klein">Das nächste Mal lädt Maki im nächsten Drittel des Jahres ein.</p>
        </>
      ) : r.anbieten && !offen ? (
        <>
          <p className="zh-leise">Sieben Minuten für dich: Ihr schaut auf eure letzte Meinungsverschiedenheit, als wärt ihr eine dritte Person, die euch beiden Gutes will. Jeder schreibt für sich — teilen könnt ihr danach, wenn ihr mögt.</p>
          <div className="zh-reihe"><button type="button" className="zh-knopf" onClick={() => { setOffen(true); setRest(r.minuten * 60); }}>Anfangen</button></div>
        </>
      ) : r.anbieten ? (
        <form style={{ display: 'grid', gap: 12 }} onSubmit={async e => {
          e.preventDefault();
          if (text.trim() && await tue({ aktion: 'reflexion', id: neueKennung('rf'), text: text.trim(), geteilt: teilen })) { setOffen(false); setText(''); setRest(null); }
        }}>
          <ol className="zh-fragen">{r.schritte.map((s, i) => <li key={i}>{s}</li>)}</ol>
          <label className="zh-unsichtbar" htmlFor="zh-reflexion">Deine Reflexion</label>
          <textarea id="zh-reflexion" className="zh-textfeld" value={text} maxLength={4000} onChange={e => setText(e.target.value)} placeholder="Schreib einfach los …" />
          <p className="zh-klein" aria-live="polite">{rest !== null && rest > 0 ? `Noch etwa ${minuten} ${minuten === 1 ? 'Minute' : 'Minuten'}` : 'Die sieben Minuten sind um — schreib zu Ende, wenn du magst.'}</p>
          <button type="button" role="switch" aria-checked={teilen} className={`zh-schalter${teilen ? ' zh-an' : ''}`} onClick={() => setTeilen(!teilen)} style={{ alignSelf: 'flex-start' }}>
            <span aria-hidden />{teilen ? 'Mit meinem Gegenüber teilen' : 'Nur für mich'}
          </button>
          <div className="zh-reihe">
            <button type="submit" className="zh-knopf" disabled={!text.trim()}>Festhalten</button>
            <button type="button" className="zh-pille" onClick={() => { setOffen(false); setRest(null); }}>Später</button>
          </div>
        </form>
      ) : null}
      {geteilte.map(x => <p key={x.id} className="zh-leise" style={{ whiteSpace: 'pre-wrap' }}><b>{name(x.von)} teilt:</b> {x.text}</p>)}
      <Fehler text={fehler} />
    </section>
  );
}

// ── 2. Wie tief eure Fragen gehen ────────────────────────────────────────────────────────────────────────────────────────────────
export function FragenTiefeKarte() {
  const { d, tue, fehler } = useGespraeche();
  if (!d) return null;
  const t = d.gespraeche.tiefe;
  const ich = t.ebene4.includes(d.person);
  const wahl = [
    { n: 1, t: 'Leicht' },
    { n: 2, t: 'Leicht und persönlich' },
    { n: 3, t: 'Sonntags auch tief' },
  ];
  return (
    <section className="zh-karte" aria-label="Wie tief eure Fragen gehen">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Wie tief eure Fragen gehen</h2></div>
      <p className="zh-leise">Unter der Woche meist leicht, ab und zu persönlicher. Jede Frage könnt ihr überspringen oder tiefer drehen.</p>
      <div className="zh-reihe" role="group" aria-label="Tägliche Fragen höchstens">
        {wahl.map(x => <button key={x.n} type="button" className={`zh-pille${t.hoechste === x.n ? ' zh-an' : ''}`} aria-pressed={t.hoechste === x.n} onClick={() => void tue({ aktion: 'tiefe', hoechste: x.n, stand: t.stand })}>{x.t}</button>)}
      </div>
      <div style={{ display: 'grid', gap: 6 }}>
        <span className="zh-klein">{EBENEN[3].name}: {EBENEN[3].satz}</span>
        <button type="button" role="switch" aria-checked={ich} className={`zh-schalter${ich ? ' zh-an' : ''}`} style={{ alignSelf: 'flex-start' }} onClick={() => void tue({ aktion: 'tiefe', ebene4: !ich, stand: t.stand })}>
          <span aria-hidden />{ich ? 'Ich bin dabei' : 'Ich lade ein'}
        </button>
        <span className="zh-klein">{d.ebene4Offen ? 'Offen — ihr findet sie unter „Etwas tiefer“ an der Tagesfrage. Sie kommen nie als Mitteilung.' : 'Öffnet sich erst, wenn ihr beide dabei seid.'}</span>
      </div>
      <Fehler text={fehler} />
    </section>
  );
}
