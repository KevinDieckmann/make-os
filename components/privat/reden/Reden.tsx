'use client';

// ─── Raum „Reden“ — Kommunikation zu zweit (30.11., KOMMUNIKATION_PLAN.md) ─────────────────────────────────────────────────────────
// Oben, was gerade gilt: eine laufende Pause (Atemhilfe), eine offene Runde, Anfragen an dich. Dann der Knopf „Wir müssen reden“, der Stopp-Knopf,
// Themen, der sanfte Einstieg, eure Regeln, die Redezeit und eure Vereinbarungen. Alles über /api/familie/reden (components/privat/reden/daten.ts).
// Leitplanken: kein Zähler, wer öfter pausiert oder fragt; kein Urteil, wer recht hat; der sanfte Einstieg wird nie gespeichert.
// Nichts Persönliches im Code — Namen kommen aus den Konten.

import { useEffect, useMemo, useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import {
  REGEL_VORSCHLAEGE, EINSTIEG_TEILE, PAUSE_MINUTEN, RUNDEN_TEXTE, WOCHENTAGE, einstiegSatz, einstiegHinweise, giltFuer, offeneRunde, rundeLage,
  type EinstiegTeile, type Schwere, type Runde,
} from '@/lib/familie/reden';
import { useReden, useNachfragen, uhrVon, wandzeitText, wandzeitIn, type RedenAntwort } from './daten';
import { ZuhoerenKarte, MakiZusammenfassen, MakiEinstieg, vorschlagEtikett } from './Zuhoeren';

type Api = ReturnType<typeof useReden>;

export function RaumReden() {
  const api = useReden();
  const d = api.d;
  const runde = d ? offeneRunde({ ...d, redezeit: d.redezeit ?? undefined }, d.person) : null;
  // Nachfragen nur, solange etwas Gemeinsames läuft (Runde oder Pause) — so sehen beide Geräte denselben Schritt.
  useNachfragen(!!runde || !!d?.pause);
  const [anfrageOffen, setAnfrageOffen] = useState<{ thema: string; schwere: Schwere } | null>(null);
  if (!d) return <div className="zh-raum"><h1 className="zh-titel">Reden</h1><p className="zh-leise">Einen Moment …</p></div>;
  const anMich = d.anfragen.filter(a => a.an === d.person && !a.erledigtAm);
  const vonMir = d.anfragen.filter(a => a.von === d.person && !a.erledigtAm);
  return (
    <div className="zh-raum">
      <div>
        <h1 className="zh-titel">Reden</h1>
        <p className="zh-leise" style={{ marginTop: 6 }}>Wie ihr miteinander redet und wann — ruhig, einer nach dem anderen, mit Pause, wenn es zu viel wird.</p>
      </div>
      {api.fehler && <p className="zh-fehler" role="alert">{api.fehler}</p>}
      {d.pause && <PauseKarte api={api} d={d} />}
      {runde ? <RundeKarte api={api} d={d} r={runde} /> : (
        <div className="zh-reihe" style={{ gap: 10 }}>
          <button type="button" className="zh-knopf" style={{ minHeight: 52, fontSize: 17 }} onClick={() => setAnfrageOffen({ thema: '', schwere: 'schwer' })}>Wir müssen reden</button>
          <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-neu', id: neueKennung('rr') })}>Jetzt eine Runde starten</button>
        </div>
      )}
      {anfrageOffen && <AnfrageForm api={api} d={d} start={anfrageOffen} onZu={() => setAnfrageOffen(null)} />}
      {!d.pause && <StoppKnopf api={api} />}
      {anMich.length > 0 && (
        <section className="zh-karte" aria-label="Anfragen an dich">
          <div className="zh-karte-kopf"><h2 className="zh-karte-titel">{anMich.length === 1 ? 'Eine Gesprächs-Anfrage an dich' : 'Gesprächs-Anfragen an dich'}</h2></div>
          {anMich.map(a => <AnfrageZeile key={a.id} api={api} d={d} a={a} />)}
        </section>
      )}
      {vonMir.length > 0 && (
        <section className="zh-karte" aria-label="Deine Anfragen">
          <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Deine Anfragen</h2></div>
          {vonMir.map(a => <AnfrageZeile key={a.id} api={api} d={d} a={a} />)}
        </section>
      )}
      <ThemenKarte d={d} onThema={(thema, schwere) => setAnfrageOffen({ thema, schwere })} />
      <EinstiegKarte onThema={thema => setAnfrageOffen({ thema, schwere: 'schwer' })} />
      <RegelnKarte api={api} d={d} />
      <RedezeitKarte api={api} d={d} />
      <VereinbarungenKarte api={api} d={d} />
      <p className="zh-klein" style={{ lineHeight: 1.5 }}>{d.beratung}</p>
    </div>
  );
}

// ── Pause (Stopp-Knopf) ──────────────────────────────────────────────────────────────────────────────────────────────────────────

function StoppKnopf({ api }: { api: Api }) {
  const [offen, setOffen] = useState(false);
  if (!offen) return (
    <button type="button" className="zh-hinweis" style={{ cursor: 'pointer', textAlign: 'left', width: '100%' }} onClick={() => setOffen(true)}>
      <span className="zh-art" aria-hidden /><span style={{ flex: 1 }}><b>Stopp — ich brauche eine Pause</b><br /><span className="zh-klein">Wenn es laut wird oder du merkst, dass du nicht mehr zuhören kannst.</span></span><span aria-hidden>›</span>
    </button>
  );
  return (
    <section className="zh-karte" aria-label="Pause">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Pause — wie lange?</h2></div>
      <p className="zh-leise">Mindestens 20 Minuten, damit der Puls runterkommt. Ihr redet danach weiter — spätestens morgen. Die andere Person bekommt nur: „Kurze Pause — ihr redet später weiter.“</p>
      <div className="zh-reihe">
        {PAUSE_MINUTEN.map(m => <button key={m} type="button" className="zh-pille" onClick={async () => { if (await api.tue({ aktion: 'pause-start', id: neueKennung('rp'), minuten: m })) setOffen(false); }}>{m} Min.</button>)}
        <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => setOffen(false)}>Doch nicht</button>
      </div>
    </section>
  );
}

function PauseKarte({ api, d }: { api: Api; d: RedenAntwort }) {
  const p = d.pause!;
  const [jetzt, setJetzt] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 1000); return () => clearInterval(t); }, []);
  const rest = Math.max(0, Date.parse(p.zurueck) - jetzt);
  const min = Math.ceil(rest / 60_000);
  return (
    <section className="zh-karte zh-reden-pause" aria-label="Pause" aria-live="polite">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Pause bis {uhrVon(p.zurueck)}</h2><span className="zh-klein">{rest > 0 ? `noch ${min} Min.` : 'Zeit, wieder zu reden'}</span></div>
      <div className="zh-atem" aria-hidden><span /></div>
      <p className="zh-leise" style={{ textAlign: 'center' }}>Ein beim Größerwerden, aus beim Kleinerwerden. Nicht weiter grübeln, was du sagen willst — lieber rausgehen, Wasser trinken, etwas anderes tun.</p>
      {p.eigen
        ? <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'pause-ende', id: p.id })}>{rest > 0 ? 'Ich bin wieder bereit' : 'Pause beenden'}</button>
        : <p className="zh-klein" style={{ textAlign: 'center' }}>Gib Raum — ihr redet um {uhrVon(p.zurueck)} weiter.</p>}
    </section>
  );
}

// ── Anfrage ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

function AnfrageForm({ api, d, start, onZu }: { api: Api; d: RedenAntwort; start: { thema: string; schwere: Schwere }; onZu: () => void }) {
  const [thema, setThema] = useState(start.thema);
  const [schwere, setSchwere] = useState<Schwere>(start.schwere);
  const [wann, setWann] = useState('');
  useEffect(() => { setThema(start.thema); setSchwere(start.schwere); }, [start]);
  const partner = d.mitglieder.find(m => m.person !== d.person);
  const hinweise = einstiegHinweise(thema);
  return (
    <section className="zh-karte" aria-label="Gesprächs-Anfrage">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Worüber möchtest du reden?</h2></div>
      <p className="zh-leise">{partner ? `${partner.name} bekommt` : 'Die andere Person bekommt'} eine Anfrage und sagt, wann es passt — kein Überfall zwischen Tür und Angel.</p>
      <label className="zh-klein" htmlFor="zh-anfrage-thema">Thema</label>
      <input id="zh-anfrage-thema" className="zh-feld" value={thema} maxLength={200} onChange={e => setThema(e.target.value)} placeholder="z. B. wie wir abends ankommen" />
      {hinweise.map(h => <p key={h} className="zh-klein">💡 {h}</p>)}
      <div className="zh-reihe">
        <button type="button" className={`zh-pille${schwere === 'leicht' ? ' zh-an' : ''}`} aria-pressed={schwere === 'leicht'} onClick={() => setSchwere('leicht')}>Eher leicht</button>
        <button type="button" className={`zh-pille${schwere === 'schwer' ? ' zh-an' : ''}`} aria-pressed={schwere === 'schwer'} onClick={() => setSchwere('schwer')}>Eher schwer</button>
      </div>
      <label className="zh-klein" htmlFor="zh-anfrage-wann">Dein Zeitvorschlag (optional)</label>
      <input id="zh-anfrage-wann" type="datetime-local" className="zh-feld" value={wann} min={wandzeitIn(0)} onChange={e => setWann(e.target.value)} />
      <div className="zh-reihe">
        <button type="button" className="zh-knopf" disabled={!thema.trim()} onClick={async () => {
          if (await api.tue({ aktion: 'anfrage-neu', id: neueKennung('ra'), thema, schwere, ...(wann ? { wann } : {}) })) onZu();
        }}>Anfrage schicken</button>
        <button type="button" className="zh-knopf zh-knopf-leise" onClick={onZu}>Abbrechen</button>
      </div>
    </section>
  );
}

function AnfrageZeile({ api, d, a }: { api: Api; d: RedenAntwort; a: RedenAntwort['anfragen'][number] }) {
  const [zeit, setZeit] = useState(false);
  const [wann, setWann] = useState(wandzeitIn(180));
  const anMich = a.an === d.person;
  const wer = d.mitglieder.find(m => m.person === (anMich ? a.von : a.an))?.name ?? 'Dein Gegenüber';
  const antwortText = a.antwort ? (a.antwort.art === 'jetzt' ? 'jetzt' : a.antwort.art === 'redezeit' ? 'in eurer Redezeit' : a.antwort.wann ? wandzeitText(a.antwort.wann, d.heute) : '') : null;
  return (
    <div className="zh-zeile zh-zeile-umbruch" style={{ alignItems: 'flex-start' }}>
      <div className="zh-zeile-text" style={{ display: 'grid', gap: 4 }}>
        <span><b>{a.thema}</b> <span className="zh-chip">{a.schwere === 'leicht' ? 'leicht' : 'schwer'}</span></span>
        <span className="zh-klein">
          {anMich ? `${wer} möchte reden` : `an ${wer}`}{a.wann ? ` · Vorschlag ${wandzeitText(a.wann, d.heute)}` : ''}{antwortText ? ` · ${anMich ? 'du hast gesagt' : `${wer} sagt`}: ${antwortText}` : !anMich ? ' · wartet auf Antwort' : ''}
        </span>
        {anMich && !a.antwort && !zeit && (
          <div className="zh-reihe">
            <button type="button" className="zh-pille" onClick={async () => { if (await api.tue({ aktion: 'anfrage-antwort', id: a.id, stand: a.stand, art: 'jetzt' })) await api.tue({ aktion: 'runde-neu', id: neueKennung('rr'), anfrage: a.id }); }}>Jetzt reden</button>
            {a.wann && <button type="button" className="zh-pille" onClick={() => void api.tue({ aktion: 'anfrage-antwort', id: a.id, stand: a.stand, art: 'zeit', wann: a.wann })}>Passt: {wandzeitText(a.wann, d.heute)}</button>}
            <button type="button" className="zh-pille" onClick={() => setZeit(true)}>Andere Zeit</button>
            {d.redezeitGilt && <button type="button" className="zh-pille" onClick={() => void api.tue({ aktion: 'anfrage-antwort', id: a.id, stand: a.stand, art: 'redezeit' })}>In unserer Redezeit</button>}
          </div>
        )}
        {zeit && (
          <div className="zh-reihe">
            <input type="datetime-local" className="zh-feld" value={wann} min={wandzeitIn(0)} onChange={e => setWann(e.target.value)} style={{ maxWidth: 240 }} />
            <button type="button" className="zh-knopf" onClick={async () => { if (await api.tue({ aktion: 'anfrage-antwort', id: a.id, stand: a.stand, art: 'zeit', wann })) setZeit(false); }}>Vorschlagen</button>
          </div>
        )}
      </div>
      <div className="zh-zeile-knoepfe">
        {a.antwort && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-neu', id: neueKennung('rr'), anfrage: a.id })}>Runde starten</button>}
        <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'anfrage-erledigt', id: a.id, stand: a.stand })}>Besprochen</button>
        {!anMich && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'anfrage-weg', id: a.id, stand: a.stand })}>Zurückziehen</button>}
      </div>
    </div>
  );
}

// ── Moderierte Runde ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

function Uhr({ seit, minuten }: { seit: string; minuten: number }) {
  const [jetzt, setJetzt] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setJetzt(Date.now()), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((jetzt - Date.parse(seit)) / 1000));
  const ueber = s > minuten * 60;
  return <span className="zh-klein" aria-label="Zeit seit Beginn">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')}{ueber ? ' · gern zum Punkt kommen' : ''}</span>;
}

function RundeKarte({ api, d, r }: { api: Api; d: RedenAntwort; r: Runde & { stand?: string } }) {
  const name = api.name;
  const ich = d.person;
  const du = r.personen.find(p => p !== ich) ?? ich;
  const lage = rundeLage(r, ich);
  const regeln = d.regeln.filter(x => giltFuer(x.zustimmung, d.mitglieder.map(m => m.person)));
  const stand = (r as { stand?: string }).stand;
  const schritt = (s: string) => void api.tue({ aktion: 'runde-schritt', id: r.id, stand, schritt: s });
  return (
    <section className="zh-karte zh-reden-runde" aria-label="Gesprächsrunde" aria-live="polite">
      <div className="zh-karte-kopf">
        <h2 className="zh-karte-titel">{r.thema ? `Runde: ${r.thema}` : 'Eure Gesprächsrunde'}</h2>
        {r.zug && <span className="zh-klein">Beitrag {r.zug.runde}</span>}
      </div>
      {lage.schritt === 'bereit' && (
        <>
          <p className="zh-maki-satz">Bevor ihr anfangt: Handys weg, hinsetzen, ein Thema. Einer spricht, der andere hört zu und fasst zusammen — dann wechselt ihr.</p>
          {regeln.length > 0 && <ul className="zh-liste">{regeln.map(x => <li key={x.id} className="zh-klein">{x.text}</li>)}</ul>}
          <p className="zh-klein">{r.personen.map(p => `${name(p)}: ${r.bereit.some(b => b.person === p) ? 'bereit' : 'noch nicht bereit'}`).join(' · ')}</p>
          {!r.bereit.some(b => b.person === ich)
            ? <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'runde-bereit', id: r.id, nurZuZweit: true })}>Ich bin bereit — nur wir zwei sind im Raum</button>
            : <p className="zh-leise">Warte auf {name(du)} …</p>}
        </>
      )}
      {r.phase === 'laeuft' && r.zug && (
        <>
          <div className="zh-reden-wort">
            <span className="zh-klein">{lage.schritt === 'sprechen' || lage.schritt === 'zuhoeren' ? 'Das Wort hat' : 'Zusammenfassen'}</span>
            <strong>{name(lage.wer ?? undefined)}</strong>
            <Uhr seit={r.zug.seit} minuten={r.minutenJe} />
          </div>
          {lage.schritt === 'sprechen' && <><p className="zh-maki-satz">{RUNDEN_TEXTE.sprechen}</p><button type="button" className="zh-knopf" onClick={() => schritt('zusammenfassen')}>Ich bin fertig</button></>}
          {lage.schritt === 'zuhoeren' && <p className="zh-maki-satz">{RUNDEN_TEXTE.zuhoeren}</p>}
          {lage.schritt === 'zusammenfassen' && <p className="zh-maki-satz">{RUNDEN_TEXTE.zusammenfassen} {name(du)} sagt dir gleich, ob es passt.</p>}
          {lage.schritt === 'bestaetigen' && (
            <>
              <p className="zh-maki-satz">{name(du)} fasst zusammen, was du gesagt hast. {RUNDEN_TEXTE.bestaetigen}</p>
              <div className="zh-reihe">
                <button type="button" className="zh-knopf" onClick={() => schritt('passt')}>Passt — Wechsel</button>
                <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => schritt('nochmal')}>Noch nicht ganz</button>
              </div>
            </>
          )}
          <div className="zh-reihe" style={{ marginTop: 6 }}>
            <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => schritt('abschluss')}>Zum Abschluss</button>
          </div>
        </>
      )}
      {(r.phase === 'bereit' || r.phase === 'laeuft') && <ZuhoerenKarte api={api} d={d} r={r} />}
      {lage.schritt === 'abschluss' && <Abschluss api={api} d={d} r={r} />}
      <div className="zh-reihe" style={{ justifyContent: 'space-between' }}>
        {!d.pause && <PauseInRunde api={api} />}
        <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-abbrechen', id: r.id })}>Runde abbrechen</button>
      </div>
    </section>
  );
}

function PauseInRunde({ api }: { api: Api }) {
  return <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'pause-start', id: neueKennung('rp'), minuten: 20 })}>Stopp — 20 Min. Pause</button>;
}

function Abschluss({ api, d, r }: { api: Api; d: RedenAntwort; r: Runde }) {
  const ich = d.person;
  const eigen = r.mitnehmen.find(m => m.person === ich)?.text ?? '';
  const [satz, setSatz] = useState(eigen);
  const [vorschlag, setVorschlag] = useState('');
  const offen = r.vorschlaege.filter(v => !v.verworfenAm);
  return (
    <div style={{ display: 'grid', gap: 10 }}>
      <p className="zh-maki-satz">{RUNDEN_TEXTE.abschluss}</p>
      <label className="zh-klein" htmlFor="zh-mitnehmen">Was nehme ich mit?</label>
      <div className="zh-reihe">
        <input id="zh-mitnehmen" className="zh-feld" style={{ flex: '1 1 220px' }} value={satz} maxLength={400} onChange={e => setSatz(e.target.value)} placeholder="Ich nehme mit, dass …" />
        {satz.trim() && satz.trim() !== eigen && <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'runde-mitnehmen', id: r.id, text: satz })}>Speichern</button>}
      </div>
      {r.mitnehmen.filter(m => m.person !== ich).map(m => <p key={m.person} className="zh-leise"><b>{api.name(m.person)}:</b> {m.text}</p>)}
      <MakiZusammenfassen api={api} r={r} />
      <span className="zh-klein">Vereinbarungen — gelten, wenn ihr beide freigebt</span>
      {offen.map(v => {
        const beide = r.personen.every(p => v.freigabe.includes(p));
        return (
          <div key={v.id} className="zh-zeile zh-zeile-umbruch">
            <span className="zh-zeile-text">{vorschlagEtikett(v) && <span className="zh-chip" style={{ marginRight: 6 }}>{vorschlagEtikett(v)}</span>}{v.text}</span>
            <span className="zh-zeile-knoepfe">
              {beide ? <span className="zh-chip zh-chip-salbei">{v.art === 'vereinbarung' ? 'vereinbart' : 'behalten'}</span> : v.freigabe.includes(ich) ? <span className="zh-klein">wartet auf {api.name(r.personen.find(p => p !== ich))}</span>
                : <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'runde-freigeben', id: r.id, vid: v.id })}>Freigeben</button>}
              {!beide && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'runde-verwerfen', id: r.id, vid: v.id })}>Verwerfen</button>}
            </span>
          </div>
        );
      })}
      <div className="zh-reihe">
        <input className="zh-feld" style={{ flex: '1 1 220px' }} value={vorschlag} maxLength={300} onChange={e => setVorschlag(e.target.value)} placeholder="z. B. Wir reden sonntags 20 Minuten über die Woche" aria-label="Vereinbarung vorschlagen" />
        {vorschlag.trim() && <button type="button" className="zh-knopf" onClick={async () => { if (await api.tue({ aktion: 'runde-vorschlag', id: r.id, vid: neueKennung('rv'), text: vorschlag })) setVorschlag(''); }}>Vorschlagen</button>}
      </div>
      <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'runde-ende', id: r.id })}>Runde beenden</button>
    </div>
  );
}

// ── Themen, sanfter Einstieg ─────────────────────────────────────────────────────────────────────────────────────────────────────

function ThemenKarte({ d, onThema }: { d: RedenAntwort; onThema: (t: string, s: Schwere) => void }) {
  const ideen = d.themen.filter(t => t.quelle !== 'anfrage');
  if (!ideen.length) return null;
  return (
    <section className="zh-karte" aria-label="Themen">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Worüber ihr reden könnt</h2></div>
      {ideen.map(t => (
        <button key={t.text} type="button" className="zh-zeile" style={{ cursor: 'pointer', textAlign: 'left', width: '100%', background: 'none', border: 0 }} onClick={() => onThema(t.text.replace(/^Euer Vorhaben der Woche: /, ''), t.schwere)}>
          <span className="zh-zeile-text">{t.text}</span><span className="zh-chip">{t.schwere}</span>
        </button>
      ))}
      <p className="zh-klein">Leichtes verbindet, Schweres klärt. Nicht beides am selben Abend.</p>
    </section>
  );
}

function EinstiegKarte({ onThema }: { onThema: (t: string) => void }) {
  const [t, setT] = useState<EinstiegTeile>({ gefuehl: '', anlass: '', wunsch: '' });
  const satz = useMemo(() => einstiegSatz(t), [t]);
  const hinweise = einstiegHinweise(Object.values(t).join(' '));
  const [kopiert, setKopiert] = useState(false);
  return (
    <section className="zh-karte" aria-label="Sanfter Einstieg">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Sanfter Einstieg</h2><span className="zh-klein">nur für dich · wird nicht gespeichert</span></div>
      <p className="zh-leise">Wie ein Gespräch anfängt, so geht es meist weiter. Sag, was du fühlst und was du dir wünschst — nicht, was die andere Person falsch macht.</p>
      {EINSTIEG_TEILE.map(f => (
        <label key={f.id} style={{ display: 'grid', gap: 4 }}>
          <span className="zh-klein">{f.label}</span>
          <input className="zh-feld" value={t[f.id]} maxLength={200} placeholder={f.platzhalter} onChange={e => setT(x => ({ ...x, [f.id]: e.target.value }))} />
        </label>
      ))}
      {hinweise.map(h => <p key={h} className="zh-klein">💡 {h}</p>)}
      {satz && (
        <>
          <p className="zh-maki-satz">„{satz}“</p>
          <div className="zh-reihe">
            <button type="button" className="zh-knopf zh-knopf-leise" onClick={async () => { try { await navigator.clipboard.writeText(satz); setKopiert(true); setTimeout(() => setKopiert(false), 2000); } catch { /* ohne Zwischenablage: Satz steht da */ } }}>{kopiert ? 'Kopiert' : 'Kopieren'}</button>
            {t.anlass.trim() && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => onThema(t.anlass.trim())}>Als Anfrage schicken</button>}
          </div>
        </>
      )}
      <MakiEinstieg />
    </section>
  );
}

// ── Regeln, Redezeit, Vereinbarungen ────────────────────────────────────────────────────────────────────────────────────────────

function RegelnKarte({ api, d }: { api: Api; d: RedenAntwort }) {
  const [neu, setNeu] = useState('');
  const personen = d.mitglieder.map(m => m.person);
  const vorschlaege = REGEL_VORSCHLAEGE.filter(v => !d.regeln.some(r => r.text === v));
  const [mehr, setMehr] = useState(false);
  return (
    <section className="zh-karte" aria-label="Unsere Gesprächsregeln">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Unsere Gesprächsregeln</h2></div>
      <p className="zh-leise">Eine Regel gilt, wenn ihr beide zugestimmt habt. Ändert jemand sie, braucht sie wieder beide.</p>
      {d.regeln.length === 0 && <p className="zh-klein">Noch keine. Nehmt eine Idee unten oder schreibt eure eigene.</p>}
      {d.regeln.map(r => {
        const gilt = giltFuer(r.zustimmung, personen);
        const fehlt = personen.filter(p => !r.zustimmung.includes(p));
        return (
          <div key={r.id} className="zh-zeile zh-zeile-umbruch">
            <span className="zh-zeile-text">{r.text}</span>
            <span className="zh-zeile-knoepfe">
              {gilt ? <span className="zh-chip zh-chip-salbei">gilt</span>
                : fehlt.includes(d.person) ? <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'regel-zustimmen', id: r.id, stand: r.stand })}>Zustimmen</button>
                : <span className="zh-klein">wartet auf {fehlt.map(p => api.name(p)).join(', ')}</span>}
              <button type="button" className="zh-knopf zh-knopf-leise" aria-label={`Regel entfernen: ${r.text}`} onClick={() => void api.tue({ aktion: 'regel-weg', id: r.id, stand: r.stand })}>Entfernen</button>
            </span>
          </div>
        );
      })}
      <div className="zh-reihe">
        <input className="zh-feld" style={{ flex: '1 1 220px' }} value={neu} maxLength={200} onChange={e => setNeu(e.target.value)} placeholder="Eigene Regel, z. B. Wir gehen nicht im Streit schlafen" aria-label="Neue Regel" />
        {neu.trim() && <button type="button" className="zh-knopf" onClick={async () => { if (await api.tue({ aktion: 'regel-neu', id: neueKennung('rg'), text: neu })) setNeu(''); }}>Vorschlagen</button>}
      </div>
      {vorschlaege.length > 0 && (
        <>
          <button type="button" className="zh-link" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', minHeight: 44 }} aria-expanded={mehr} onClick={() => setMehr(m => !m)}>{mehr ? 'Ideen ausblenden' : `Ideen für Regeln (${vorschlaege.length})`}</button>
          {mehr && vorschlaege.map(v => (
            <div key={v} className="zh-zeile zh-zeile-umbruch">
              <span className="zh-zeile-text zh-leise">{v}</span>
              <span className="zh-zeile-knoepfe"><button type="button" className="zh-knopf zh-knopf-leise" onClick={() => void api.tue({ aktion: 'regel-neu', id: neueKennung('rg'), text: v })}>Übernehmen</button></span>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

function RedezeitKarte({ api, d }: { api: Api; d: RedenAntwort }) {
  const z = d.redezeit;
  const [bearbeiten, setBearbeiten] = useState(false);
  const [tag, setTag] = useState(z?.tag ?? 7);
  const [uhr, setUhr] = useState(z?.uhr ?? '19:30');
  const [minuten, setMinuten] = useState(z?.minuten ?? 30);
  const personen = d.mitglieder.map(m => m.person);
  return (
    <section className="zh-karte" aria-label="Feste Redezeit">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Feste Redezeit</h2>{z && d.redezeitGilt && d.redezeitNaechste && <span className="zh-klein">nächste: {wandzeitText(`${d.redezeitNaechste}T${z.uhr}`, d.heute)}</span>}</div>
      <p className="zh-leise">Ein ruhiges Fenster je Woche für das, was schwer ist — damit es nicht abends um elf passiert.</p>
      {z && !bearbeiten && (
        <div className="zh-zeile zh-zeile-umbruch">
          <span className="zh-zeile-text">{WOCHENTAGE[z.tag - 1]}s um {z.uhr} · {z.minuten} Min.</span>
          <span className="zh-zeile-knoepfe">
            {d.redezeitGilt ? <span className="zh-chip zh-chip-salbei">gilt</span>
              : z.zustimmung.includes(d.person) ? <span className="zh-klein">wartet auf {personen.filter(p => !z.zustimmung.includes(p)).map(p => api.name(p)).join(', ')}</span>
              : <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'redezeit-zustimmen', stand: z.stand })}>Zustimmen</button>}
            <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => { setTag(z.tag); setUhr(z.uhr); setMinuten(z.minuten); setBearbeiten(true); }}>Ändern</button>
          </span>
        </div>
      )}
      {(!z || bearbeiten) && (
        <div className="zh-reihe">
          <select className="zh-feld" value={tag} onChange={e => setTag(Number(e.target.value))} aria-label="Wochentag" style={{ maxWidth: 160 }}>
            {WOCHENTAGE.map((w, i) => <option key={w} value={i + 1}>{w}</option>)}
          </select>
          <input type="time" className="zh-feld" value={uhr} onChange={e => setUhr(e.target.value)} aria-label="Uhrzeit" style={{ maxWidth: 120 }} />
          <select className="zh-feld" value={minuten} onChange={e => setMinuten(Number(e.target.value))} aria-label="Dauer" style={{ maxWidth: 120 }}>
            {[15, 20, 30, 45, 60, 90].map(m => <option key={m} value={m}>{m} Min.</option>)}
          </select>
          <button type="button" className="zh-knopf" onClick={async () => { if (await api.tue({ aktion: 'redezeit', tag, uhr, minuten, ...(z ? { stand: z.stand } : {}) })) setBearbeiten(false); }}>{z ? 'Speichern' : 'Vorschlagen'}</button>
          {bearbeiten && <button type="button" className="zh-knopf zh-knopf-leise" onClick={() => setBearbeiten(false)}>Abbrechen</button>}
        </div>
      )}
    </section>
  );
}

function VereinbarungenKarte({ api, d }: { api: Api; d: RedenAntwort }) {
  const [neu, setNeu] = useState('');
  const personen = d.mitglieder.map(m => m.person);
  return (
    <section className="zh-karte" aria-label="Unsere Vereinbarungen">
      <div className="zh-karte-kopf"><h2 className="zh-karte-titel">Unsere Vereinbarungen</h2></div>
      {d.vereinbarungen.length === 0 && <p className="zh-klein">Was ihr in einer Runde gemeinsam freigebt, steht hier — damit es nicht im Alltag verloren geht.</p>}
      {d.vereinbarungen.map(v => {
        const gilt = giltFuer(v.freigabe, personen);
        return (
          <div key={v.id} className="zh-zeile zh-zeile-umbruch">
            <span className="zh-zeile-text">{v.text}</span>
            <span className="zh-zeile-knoepfe">
              {gilt ? <span className="zh-chip zh-chip-salbei">vereinbart</span>
                : v.freigabe.includes(d.person) ? <span className="zh-klein">wartet auf {personen.filter(p => !v.freigabe.includes(p)).map(p => api.name(p)).join(', ')}</span>
                : <button type="button" className="zh-knopf" onClick={() => void api.tue({ aktion: 'vereinbarung-zustimmen', id: v.id, stand: v.stand })}>Zustimmen</button>}
              <button type="button" className="zh-knopf zh-knopf-leise" aria-label={`Vereinbarung entfernen: ${v.text}`} onClick={() => void api.tue({ aktion: 'vereinbarung-weg', id: v.id, stand: v.stand })}>Entfernen</button>
            </span>
          </div>
        );
      })}
      <div className="zh-reihe">
        <input className="zh-feld" style={{ flex: '1 1 220px' }} value={neu} maxLength={300} onChange={e => setNeu(e.target.value)} placeholder="Etwas, das ihr ausgemacht habt" aria-label="Neue Vereinbarung" />
        {neu.trim() && <button type="button" className="zh-knopf" onClick={async () => { if (await api.tue({ aktion: 'vereinbarung-neu', id: neueKennung('vb'), text: neu })) setNeu(''); }}>Vorschlagen</button>}
      </div>
    </section>
  );
}
