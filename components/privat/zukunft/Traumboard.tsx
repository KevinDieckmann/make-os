'use client';

// ─── Visionboard aus Traumkarten (29.11., Etappe C, Rang 5, WOOP) ────────────────────────────────────────────────────────────────
// Erst träumt jede Person für sich (Entwurf, sieht niemand), dann sagen alle „bereit“ → gemeinsames Aufdecken. Danach Warum je Person,
// Wahrscheinlichkeit 1–10, das innere Hindernis, EIN Wenn-dann, höchstens drei erste Schritte — per Klick als Aufgabe. Loslassen ist ein
// gutes Ergebnis. Maki führt als Interviewer (Regelwerk lib/familie/traumkarte.ts, keine KI). Eigenes Foto über /api/familie/zukunft/bild.

import { useState } from 'react';
import { neueKennung } from '@/lib/kennung';
import { MakiFigur } from '@/components/os/maki/MakiFigur';
import { naechsteFrage, makiZurKarte, traumArt, TRAUM_STATUS_TEXT, TRAUM_GRENZEN, type Traumkarte, type TraumSchritt } from '@/lib/familie/traumkarte';
import { naechstesQuartal } from '@/lib/familie/zukunft-grund';
import { alsAufgabe, fotoVerkleinern, type ZukunftApi } from './daten';
import { Feld, WennDannFeld, Meldung, Leer, datumText } from './teile';

type Karte = Traumkarte & { stand: string };
const ART_TEXT = { gemeinsam: 'Gemeinsam', spannung: 'Spannung — reden wir drüber', meiner: 'Mein Traum', deiner: 'Dein Traum' } as const;

export function Traumboard({ api }: { api: ZukunftApi }) {
  const d = api.d!;
  const [offen, setOffen] = useState<string | null>(null);
  const [meldung, setMeldung] = useState<string | null>(null);
  const entwuerfe = d.traeume.filter(k => !k.aufgedecktAm);
  const board = d.traeume.filter(k => k.aufgedecktAm && k.status !== 'losgelassen');
  const losgelassen = d.traeume.filter(k => k.aufgedecktAm && k.status === 'losgelassen');
  const ichBereit = d.aufdecken.bereit.includes(d.person);
  const andereVorbereitet = d.aufdecken.vorbereitet.filter(v => v.person !== d.person && v.anzahl > 0);

  // Frisch angelegt und noch nicht gespeichert (30.11., Klicktest): „Abbrechen“ räumt den leeren Entwurf wieder weg, statt ihn liegen zu lassen.
  const [frisch, setFrisch] = useState<string | null>(null);
  const neu = async () => {
    const id = neueKennung('tk');
    if (await api.senden([{ bereich: 'traeume', op: 'upsert', eintrag: { id, wunsch: 'Mein Traum' } }])) { setFrisch(id); setOffen(id); }
  };
  const bereit = () => api.senden([{ bereich: 'aufdecken', op: ichBereit ? 'weg' : 'upsert' }]);
  const entwurfOffen = !!offen && entwuerfe.some(k => k.id === offen);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <p className="zh-leise">Träumt zuerst jeweils für euch allein. Erst wenn ihr beide „bereit“ sagt, deckt ihr gemeinsam auf — so färbt niemand den Traum der anderen Person.</p>

      <section className="zh-karte" aria-label="Meine Entwürfe">
        <div className="zh-karte-kopf"><span className="zh-karte-titel">Meine Entwürfe</span><button type="button" className="zh-knopf" onClick={() => void neu()}>Neuer Traum</button></div>
        {entwuerfe.length === 0 ? <span className="zh-leise">Noch kein Entwurf. Maki fragt dich Schritt für Schritt.</span> : (
          <ul className="zh-liste">
            {entwuerfe.map(k => (
              <li key={k.id}><div className="zh-zeile zh-zeile-umbruch">
                <span className="zh-zeile-text">{k.wunsch}</span>
                {/* Solange der Entwurf offen ist, gibt es nur Speichern/Abbrechen im Editor (30.11., Klicktest: „Zeigen“ oder „Zu“ mitten im
                    Schreiben ließ die Eingaben still verfallen). */}
                {offen !== k.id && <>
                  <label className={`zh-schalter${k.bereit ? ' zh-an' : ''}`}><input type="checkbox" className="zh-unsichtbar" aria-label={`${k.wunsch} zeigen`} checked={k.bereit} onChange={e => void api.senden([{ bereich: 'traeume', op: 'upsert', eintrag: { id: k.id, bereit: e.target.checked }, stand: k.stand }])} /><span aria-hidden />Zeigen</label>
                  <button type="button" className="zh-knopf-leise" onClick={() => setOffen(k.id)}>Weiter träumen</button>
                </>}
              </div>{offen === k.id && <TraumEditor k={k} api={api} frisch={frisch === k.id} onZu={() => { setOffen(null); setFrisch(null); }} />}</li>
            ))}
          </ul>
        )}
        <div className="zh-zeile" style={{ marginTop: 6 }}>
          <span className="zh-zeile-text">
            {entwurfOffen ? 'Speichere zuerst deinen offenen Traum.' : ichBereit ? 'Du bist bereit.' : 'Bereit zum Aufdecken?'}
            {andereVorbereitet.length ? ` ${andereVorbereitet.map(v => api.name(v.person)).join(', ')} hat auch etwas vorbereitet.` : ''}
            {d.aufdecken.bereit.filter(p => p !== d.person).length ? ` ${d.aufdecken.bereit.filter(p => p !== d.person).map(api.name).join(', ')} wartet schon.` : ''}
          </span>
          <button type="button" className={ichBereit ? 'zh-knopf-leise' : 'zh-knopf'} disabled={entwurfOffen} title={entwurfOffen ? 'Speichere zuerst deinen offenen Traum' : undefined} onClick={() => void bereit()}>{ichBereit ? 'Doch noch nicht' : 'Ich bin bereit'}</button>
        </div>
      </section>

      <Meldung text={api.fehler} fehler />
      <Meldung text={meldung} />

      {d.ueberschneidungen.length > 0 && (
        <p className="zh-meldung"><strong>Maki:</strong> Da träumt ihr Ähnliches — {d.ueberschneidungen.map(u => u.woerter.join(', ')).join(' · ')}. Vielleicht ein gemeinsamer Traum?</p>
      )}

      {board.length === 0 ? <Leer>Euer Board ist noch leer. Sobald ihr aufdeckt, stehen eure Träume hier — mit Bild und erstem Schritt.</Leer> : (
        <div className="zh-board">
          {board.map(k => <TraumKachel key={k.id} k={k} api={api} offen={offen === k.id} onOffen={() => setOffen(offen === k.id ? null : k.id)} onMeldung={setMeldung} />)}
        </div>
      )}

      {losgelassen.length > 0 && (
        <details>
          <summary className="zh-link" style={{ minHeight: 44, display: 'flex', alignItems: 'center', cursor: 'pointer' }}>Losgelassen — mit gutem Gefühl ({losgelassen.length})</summary>
          <ul className="zh-liste" style={{ marginTop: 8 }}>
            {losgelassen.map(k => <li key={k.id}><div className="zh-zeile"><span className="zh-zeile-text">{k.wunsch}</span>
              <button type="button" className="zh-knopf-leise" onClick={() => void api.senden([{ bereich: 'traeume', op: 'upsert', eintrag: { id: k.id, status: 'traum' }, stand: k.stand }])}>Wieder träumen</button></div></li>)}
          </ul>
        </details>
      )}
    </div>
  );
}

function TraumKachel({ k, api, offen, onOffen, onMeldung }: { k: Karte; api: ZukunftApi; offen: boolean; onOffen: () => void; onMeldung: (t: string) => void }) {
  const d = api.d!;
  const art = traumArt(k, d.person);
  const maki = makiZurKarte(k, d.person);
  const faellig = d.faellig.traeume.includes(k.id);
  const senden = (felder: Record<string, unknown>) => api.senden([{ bereich: 'traeume', op: 'upsert', eintrag: { id: k.id, ...felder }, stand: k.stand }]);
  const schrittAlsAufgabe = async (s: TraumSchritt) => {
    const r = await alsAufgabe(s.text, { wer: s.wer, wann: s.wann, beschreibung: `Erster Schritt zum Traum „${k.wunsch}“.` });
    if ('fehler' in r) { onMeldung(r.fehler); return; }
    const ok = await senden({ schritte: k.schritte.map(x => (x.id === s.id ? { ...x, aufgabeId: r.id } : x)) });
    if (ok) onMeldung('Als Aufgabe angelegt.');
  };
  return (
    <article className="zh-traum" aria-label={k.wunsch}>
      {/* eslint-disable-next-line @next/next/no-img-element -- eigenes, verschlüsseltes Foto aus der Route, kein next/image-Loader */}
      {k.bild ? <img className="zh-traum-bild" src={`/api/familie/zukunft/bild?name=${encodeURIComponent(k.bild.name)}`} alt={k.tun || k.wunsch} /> : <div className="zh-traum-leer" aria-hidden>{k.wunsch.slice(0, 1)}</div>}
      <div className="zh-traum-text">
        <span className="zh-karte-titel">{k.wunsch}</span>
        {k.tun && <span className="zh-leise">{k.tun}</span>}
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className={`zh-chip${art === 'gemeinsam' ? ' zh-chip-salbei' : art === 'spannung' ? ' zh-chip-terra' : ''}`}>{art === 'deiner' ? `Traum von ${api.name(k.von)}` : ART_TEXT[art]}</span>
          {k.status !== 'traum' && <span className="zh-chip">{TRAUM_STATUS_TEXT[k.status]}</span>}
          {faellig && <span className="zh-chip zh-chip-terra">Wieder draufschauen</span>}
        </span>
        {k.schritte[0] && (
          <span className="zh-klein">Erster Schritt: {k.schritte[0].text}{k.schritte[0].wann ? ` · ${datumText(k.schritte[0].wann)}` : ''}{k.schritte[0].aufgabeId ? ' · als Aufgabe angelegt' : ''}</span>
        )}
        {maki && <p className="zh-maki-frage"><strong>Maki:</strong> {maki}</p>}
        <div className="zh-zeile-knoepfe">
          <button type="button" className="zh-knopf-leise" onClick={onOffen}>{offen ? 'Zu' : 'Öffnen'}</button>
          {k.von !== d.person && <button type="button" className="zh-knopf-leise" aria-pressed={k.auch.includes(d.person)} onClick={() => void senden({ auch: !k.auch.includes(d.person) })}>Trage ich mit</button>}
        </div>
        {offen && (
          <>
            <TraumEditor k={k} api={api} onZu={onOffen} />
            {k.schritte.filter(s => !s.aufgabeId).map(s => (
              <button key={s.id} type="button" className="zh-knopf-leise" onClick={() => void schrittAlsAufgabe(s)}>„{s.text}“ als Aufgabe anlegen</button>
            ))}
            <div className="zh-zeile-knoepfe">
              {k.status !== 'aktiv' && <button type="button" className="zh-knopf-leise" onClick={() => void senden({ status: 'aktiv' })}>Wir gehen es an</button>}
              {k.status === 'aktiv' && <button type="button" className="zh-knopf-leise" onClick={() => void senden({ status: 'erlebt' })}>Erlebt</button>}
              <button type="button" className="zh-knopf-leise" onClick={() => void senden({ status: 'umgebaut' })}>Umbauen</button>
              <button type="button" className="zh-knopf-leise" onClick={() => void senden({ status: 'losgelassen' })}>Loslassen</button>
              <button type="button" className="zh-knopf-leise" aria-pressed={k.spannung} onClick={() => void senden({ spannung: !k.spannung })}>Hier ist Spannung</button>
              {faellig && <button type="button" className="zh-knopf-leise" onClick={() => void senden({ pruefAm: naechstesQuartal(d.heute) })}>Angeschaut</button>}
            </div>
          </>
        )}
      </div>
    </article>
  );
}

/** Maki fragt die nächste offene Frage; darunter alle Felder zum Nachschärfen. */
function TraumEditor({ k, api, onZu, frisch = false }: { k: Karte; api: ZukunftApi; onZu: () => void; frisch?: boolean }) {
  const d = api.d!;
  const eigen = k.von === d.person;
  const [f, setF] = useState({
    wunsch: k.wunsch, tun: k.tun, warum: k.warum.find(w => w.person === d.person)?.text ?? '',
    wahrscheinlich: String(k.wahrscheinlich.find(w => w.person === d.person)?.wert ?? ''), hindernis: k.hindernis,
    wennDann: k.wennDann[0] ?? { wenn: '', dann: '' }, schritt: k.schritte[0]?.text ?? '', wer: k.schritte[0]?.wer ?? d.person, wann: k.schritte[0]?.wann ?? '',
    pruefAm: k.pruefAm || naechstesQuartal(d.heute),
  });
  const [laedt, setLaedt] = useState(false);
  const frage = naechsteFrage(k, d.person);

  const speichern = async () => {
    const eintrag: Record<string, unknown> = { id: k.id, warum: f.warum, wahrscheinlich: f.wahrscheinlich ? Number(f.wahrscheinlich) : null, hindernis: f.hindernis, pruefAm: f.pruefAm };
    if (eigen) { eintrag.wunsch = f.wunsch; eintrag.tun = f.tun; }
    eintrag.wennDann = f.wennDann.wenn || f.wennDann.dann ? [f.wennDann] : [];
    if (f.schritt.trim()) {
      const alt = k.schritte[0];
      eintrag.schritte = [{ id: alt?.id ?? neueKennung('ts'), text: f.schritt, wer: f.wer, wann: f.wann, ...(alt?.aufgabeId && alt.text === f.schritt ? { aufgabeId: alt.aufgabeId } : {}) }, ...k.schritte.slice(1)];
    } else eintrag.schritte = k.schritte.slice(1);
    if (await api.senden([{ bereich: 'traeume', op: 'upsert', eintrag, stand: k.stand }])) onZu();
  };
  const foto = async (datei: File | undefined) => {
    if (!datei) return;
    setLaedt(true);
    try {
      const daten = await fotoVerkleinern(datei);
      const r = await fetch('/api/familie/zukunft/bild', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: k.id, daten }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) api.setFehler(typeof j.fehler === 'string' ? j.fehler : 'Foto nicht gespeichert.');
      else await api.laden();
    } catch { api.setFehler('Dieses Bild lässt sich nicht lesen.'); } finally { setLaedt(false); }
  };
  const fotoWeg = async () => {
    const r = await fetch('/api/familie/zukunft/bild', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: k.id }) });
    if (r.ok) await api.laden();
  };
  const mit = ['beide', ...d.mitglieder.map(m => m.person)];

  return (
    <form style={{ display: 'grid', gap: 12, marginTop: 10 }} onSubmit={e => { e.preventDefault(); void speichern(); }}>
      {frage && (
        <div className="zh-maki-frage" style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <MakiFigur groesse={44} zustand="spricht" />
          <div style={{ display: 'grid', gap: 4 }}><strong>{frage.frage}</strong><span className="zh-klein">{frage.hilfe}</span></div>
        </div>
      )}
      {eigen && <Feld label="Was wünschst du dir?" wert={f.wunsch} max={TRAUM_GRENZEN.wunsch} onAendern={v => setF({ ...f, wunsch: v })} />}
      {eigen && <Feld label="Was tut ihr da? (das Bild)" wert={f.tun} max={TRAUM_GRENZEN.tun} platzhalter="Wir sitzen abends am Wasser und kochen zusammen" onAendern={v => setF({ ...f, tun: v })} />}
      {eigen && (
        <div className="zh-feld-block"><span>Eigenes Foto (bleibt verschlüsselt bei euch)</span>
          {/* Vorschau des eigenen Fotos (30.11., Klicktest) — sonst sieht man nach dem Hochladen nicht, welches Bild es ist. */}
          {/* eslint-disable-next-line @next/next/no-img-element -- eigenes, verschlüsseltes Foto aus der Route, kein next/image-Loader */}
          {k.bild && <img className="zh-traum-bild" style={{ maxWidth: 240, borderRadius: 12 }} src={`/api/familie/zukunft/bild?name=${encodeURIComponent(k.bild.name)}`} alt="Dein Foto zu diesem Traum" />}
          <div className="zh-zeile-knoepfe">
            <label className="zh-knopf-leise" style={{ cursor: 'pointer' }}>{laedt ? 'Lädt …' : k.bild ? 'Anderes Foto' : 'Foto wählen'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="zh-unsichtbar" onChange={e => void foto(e.target.files?.[0])} /></label>
            {k.bild && <button type="button" className="zh-knopf-leise" onClick={() => void fotoWeg()}>Foto entfernen</button>}
          </div>
        </div>
      )}
      <Feld label="Warum ist es mir wichtig?" wert={f.warum} max={TRAUM_GRENZEN.warum} mehrzeilig onAendern={v => setF({ ...f, warum: v })} />
      <label className="zh-feld-block"><span>Wie wahrscheinlich, dass es klappt? (1–10)</span>
        <select className="zh-feld" value={f.wahrscheinlich} onChange={e => setF({ ...f, wahrscheinlich: e.target.value })}>
          <option value="">—</option>{Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={String(i + 1)}>{i + 1}</option>)}
        </select>
      </label>
      <Feld label="Was in uns könnte im Weg stehen?" wert={f.hindernis} max={TRAUM_GRENZEN.hindernis} onAendern={v => setF({ ...f, hindernis: v })} />
      <div className="zh-feld-block"><span>Wenn das Hindernis kommt</span><WennDannFeld wert={f.wennDann} onAendern={w => setF({ ...f, wennDann: w })} /></div>
      <Feld label="Erster Schritt (klein, diese Woche)" wert={f.schritt} max={TRAUM_GRENZEN.schritt} onAendern={v => setF({ ...f, schritt: v })} />
      {f.schritt && (
        <div className="zh-zeile-knoepfe">
          <label className="zh-feld-block"><span>Wer</span>
            <select className="zh-feld" value={f.wer} onChange={e => setF({ ...f, wer: e.target.value })}>{mit.map(p => <option key={p} value={p}>{p === d.person ? 'Ich' : api.name(p)}</option>)}</select>
          </label>
          <Feld label="Wann" typ="date" wert={f.wann} max={10} onAendern={v => setF({ ...f, wann: v })} />
        </div>
      )}
      <Feld label="Wieder draufschauen am" typ="date" wert={f.pruefAm} max={10} onAendern={v => setF({ ...f, pruefAm: v })} />
      <div className="zh-zeile-knoepfe">
        <button type="submit" className="zh-knopf">Speichern</button>
        <button type="button" className="zh-knopf-leise" onClick={() => { if (frisch && !k.bild) void api.senden([{ bereich: 'traeume', op: 'weg', id: k.id, stand: k.stand }]); onZu(); }}>Abbrechen</button>
        {eigen && <button type="button" className="zh-knopf-leise" onClick={() => void api.senden([{ bereich: 'traeume', op: 'weg', id: k.id, stand: k.stand }])}>Entfernen</button>}
      </div>
    </form>
  );
}
