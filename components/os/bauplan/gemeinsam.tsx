'use client';

// ─── Bauplan — gemeinsame Bausteine ─────────────────────────────────────────
// Daten (useBauplan: laden, alle 20 s abgleichen, eine Handlung = ein Aufruf),
// das Fenster (Dialog), Bilder (verkleinern, hochladen, zeigen) und das
// Erfassen-Formular — dasselbe im Bauplan und hinter dem Knopf auf jeder Seite.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FARBE as C, SCHRIFT, TYP } from '@/lib/make-one/design';
import { Knopf, Hinweis, feld, LEUCHT } from '../ui';
import { Pillen } from '../crm/teile';
import { useAbgleich } from '@/hooks/useAbgleich';
import type { BacklogItem } from '@/lib/make-one/backlog-data';
import { ARTEN, BEREICHE, bereichName, bereichAusSeite, type Art, type Etappe } from '@/lib/bauplan/board';

/** Eine neue Karte ist da (z. B. aus „Problem oder Idee melden“) — ein offener Bauplan lädt nach. */
export const BAUPLAN_NEU = 'make-bauplan-neu';

export const ART_FARBE: Record<Art, string> = { fehler: LEUCHT.kritisch, verbesserung: LEUCHT.business, neu: LEUCHT.agenten, anbindung: LEUCHT.puls, frage: C.inkDim };
/**
 * Die Wahl beim Melden von jeder Seite (Kevin/Malin 28.09.): drei klare Arten
 * statt der fünf Bauplan-Arten — Anbindung und Frage ordnet der Bauplan später zu.
 */
export const MELDEN_ARTEN: { id: Art; label: string; hinweis: string }[] = [
  { id: 'fehler', label: 'Fehler', hinweis: 'Etwas geht nicht oder zeigt Falsches.' },
  { id: 'neu', label: 'Idee', hinweis: 'Etwas Neues, das es noch nicht gibt.' },
  { id: 'verbesserung', label: 'Wunsch', hinweis: 'Etwas Bestehendes soll besser werden.' },
];
export const PRIO: { id: '1' | '2' | '3'; label: string }[] = [{ id: '1', label: 'Jetzt' }, { id: '2', label: 'Bald' }, { id: '3', label: 'Irgendwann' }];
export const klein = { fontSize: TYP.bedien, color: C.inkLeise, lineHeight: 1.5 } as const;
export const titelKlein = { margin: '0 0 6px', fontSize: TYP.mikro, fontWeight: 700, color: C.inkDim, letterSpacing: '.08em', textTransform: 'uppercase' } as const;

export function useBauplan() {
  const [items, setItems] = useState<BacklogItem[] | null>(null);
  const [etappen, setEtappen] = useState<Etappe[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);
  const unterwegs = useRef(0);
  const laden = useCallback(async () => {
    if (unterwegs.current) return;
    try {
      const d = await fetch('/api/bauplan', { cache: 'no-store' }).then(r => r.json());
      if (d.ok) { setItems(d.items); setEtappen(d.etappen ?? []); setFehler(null); }
    } catch { setFehler('Bauplan nicht erreichbar.'); }
  }, []);
  useEffect(() => { void laden(); }, [laden]);
  // Kevin und Malin gleichzeitig: alle 20 Sekunden den Stand holen (nie während einer Änderung).
  useAbgleich(laden, { alle: 20_000, pausiert: () => unterwegs.current > 0 });
  /** Eine Handlung — optional sofort sichtbar (vorher), dann der echte Stand vom Server. */
  const tu = useCallback(async (body: Record<string, unknown>, vorher?: (l: BacklogItem[]) => BacklogItem[]) => {
    unterwegs.current++;
    if (vorher) setItems(l => (l ? vorher(l) : l));
    try {
      const r = await fetch('/api/bauplan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'keine Verbindung' }));
      if (!r.ok) setFehler(r.fehler ?? 'Nicht gespeichert.');
      return r as { ok: boolean; fehler?: string; karte?: BacklogItem; etappen?: Etappe[] };
    } finally { unterwegs.current--; void laden(); }
  }, [laden]);
  return { items, etappen, fehler, setFehler, laden, tu };
}

export { Fenster } from '../Fenster';

/** Bild verkleinern (höchstens 1600 px, JPEG) — ein Bildschirmfoto wird so rund 200–400 KB groß. */
async function verkleinern(datei: Blob): Promise<string> {
  const url = URL.createObjectURL(datei);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const f = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement('canvas');
    c.width = Math.round(img.width * f); c.height = Math.round(img.height * f);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.82);
  } finally { URL.revokeObjectURL(url); }
}

export async function bildHochladen(datei: Blob): Promise<{ name?: string; fehler?: string }> {
  try {
    const daten = await verkleinern(datei);
    const r = await fetch('/api/bauplan/bild', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ daten }) }).then(x => x.json());
    return r.ok ? { name: r.name } : { fehler: r.fehler ?? 'Nicht hochgeladen.' };
  } catch { return { fehler: 'Das Bild ließ sich nicht lesen.' }; }
}

export const bildUrl = (name: string) => `/api/bauplan/bild?name=${encodeURIComponent(name)}`;

/** Bilder einer Karte: Vorschau, groß ansehen, entfernen, hinzufügen (Datei, Kamera oder Einfügen). */
export function Bilder({ namen, onAendern, max = 4 }: { namen: string[]; onAendern?: (n: string[]) => void; max?: number }) {
  const [gross, setGross] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const [fehler, setFehler] = useState<string | null>(null);
  const dazu = async (dateien: Blob[]) => {
    if (!onAendern) return;
    setLaeuft(true); setFehler(null);
    const neu: string[] = [];
    for (const d of dateien.slice(0, max - namen.length)) { const r = await bildHochladen(d); if (r.name) neu.push(r.name); else setFehler(r.fehler ?? null); }
    setLaeuft(false);
    if (neu.length) onAendern([...namen, ...neu]);
  };
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {namen.map(n => (
          <div key={n} style={{ position: 'relative' }}>
            <button onClick={() => setGross(n)} aria-label="Bild groß ansehen" style={{ padding: 0, border: `1px solid ${hauch(.1)}`, borderRadius: 10, overflow: 'hidden', cursor: 'zoom-in', background: 'none', display: 'block' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={bildUrl(n)} alt="Bildschirmfoto" style={{ width: 120, height: 80, objectFit: 'cover', display: 'block' }} />
            </button>
            {onAendern && <button onClick={() => onAendern(namen.filter(x => x !== n))} aria-label="Bild entfernen" style={{ position: 'absolute', top: 4, right: 4, width: 24, height: 24, borderRadius: 8, border: 'none', background: 'rgba(0,0,0,.7)', color: '#fff' /* hell-ok: Weiß auf dunklem Knopf über dem Bild */, cursor: 'pointer', fontSize: 14, lineHeight: 1 }}>×</button>}
          </div>
        ))}
        {onAendern && namen.length < max && (
          <label className="fassbar" style={{ width: 120, height: 80, borderRadius: 10, border: `1px dashed ${hauch(.2)}`, display: 'grid', placeItems: 'center', cursor: 'pointer', color: C.inkDim, fontSize: TYP.bedien, textAlign: 'center', padding: 6 }}>
            {laeuft ? 'lädt …' : '+ Bild'}
            <input type="file" accept="image/*" multiple onChange={e => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void dazu(f); }} style={{ display: 'none' }} />
          </label>
        )}
      </div>
      {onAendern && <div style={klein}>Bildschirmfoto: <b style={{ color: C.inkDim }}>Cmd+Ctrl+Shift+4</b> kopiert es in die Zwischenablage, dann hier <b style={{ color: C.inkDim }}>Cmd+V</b>. Oder das Vorschaubild unten rechts (bzw. die Datei vom Schreibtisch) einfach in dieses Fenster ziehen. Am Handy: „+ Bild“ → Kamera oder Album. Höchstens {max}.</div>}
      {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
      {gross && (
        <div onClick={() => setGross(null)} style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(0,0,0,.88)', display: 'grid', placeItems: 'center', padding: 20, cursor: 'zoom-out' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={bildUrl(gross)} alt="Bildschirmfoto groß" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 10 }} />
        </div>
      )}
      <EinfuegenHorcher aktiv={!!onAendern && namen.length < max} onBild={b => void dazu([b])} />
      <AblegenHorcher aktiv={!!onAendern && namen.length < max} onBilder={b => void dazu(b)} />
    </div>
  );
}

/** Bilder ins Fenster ziehen (Vorschaubild nach Cmd+Shift+4 oder Datei vom Schreibtisch) → hochladen. */
function AblegenHorcher({ aktiv, onBilder }: { aktiv: boolean; onBilder: (b: Blob[]) => void }) {
  const ref = useRef(onBilder); ref.current = onBilder;
  const [ueber, setUeber] = useState(false);
  useEffect(() => {
    if (!aktiv) return;
    let tiefe = 0;
    const rein = (e: DragEvent) => { if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) { tiefe++; setUeber(true); } };
    const raus = () => { tiefe = Math.max(0, tiefe - 1); if (!tiefe) setUeber(false); };
    const drueber = (e: DragEvent) => { if (Array.from(e.dataTransfer?.types ?? []).includes('Files')) { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'; } };
    const ablegen = (e: DragEvent) => {
      const bilder = Array.from(e.dataTransfer?.files ?? []).filter(f => f.type.startsWith('image/'));
      tiefe = 0; setUeber(false);
      if (!bilder.length) return;
      e.preventDefault(); ref.current(bilder);
    };
    window.addEventListener('dragenter', rein); window.addEventListener('dragleave', raus); window.addEventListener('dragover', drueber); window.addEventListener('drop', ablegen);
    return () => { window.removeEventListener('dragenter', rein); window.removeEventListener('dragleave', raus); window.removeEventListener('dragover', drueber); window.removeEventListener('drop', ablegen); };
  }, [aktiv]);
  if (!aktiv || !ueber) return null;
  return <div style={{ position: 'fixed', inset: 0, zIndex: 119, background: 'rgba(61,226,139,.10)', border: `3px dashed ${LEUCHT.gut}`, display: 'grid', placeItems: 'center', pointerEvents: 'none', fontSize: TYP.body, fontWeight: 700, color: LEUCHT.gut }}>Bild hier ablegen</div>;
}

/** Cmd+V mit einem Bild in der Zwischenablage → hochladen (nur solange das Formular offen ist). */
function EinfuegenHorcher({ aktiv, onBild }: { aktiv: boolean; onBild: (b: Blob) => void }) {
  const ref = useRef(onBild); ref.current = onBild;
  useEffect(() => {
    if (!aktiv) return;
    const f = (e: ClipboardEvent) => { const b = Array.from(e.clipboardData?.items ?? []).find(i => i.type.startsWith('image/'))?.getAsFile(); if (b) { e.preventDefault(); ref.current(b); } };
    window.addEventListener('paste', f);
    return () => window.removeEventListener('paste', f);
  }, [aktiv]);
  return null;
}

/**
 * Eine Karte anlegen — mit Auswahl statt Freitext, wo es geht: Art, Bereich
 * (aus der Seite vorbelegt), Dringlichkeit; dazu die Vorlage (Problem · Wunsch
 * · Warum · Fertig wenn) und Bildschirmfotos. Pflicht ist nur der Titel.
 */
/** `melden`: das Fenster „Problem oder Idee melden“ — die Art steht oben als klare Wahl Fehler · Idee · Wunsch. */
export function ErfassenFormular({ seite, melden, onFertig, onAbbruch }: { seite?: string; melden?: boolean; onFertig: (k: BacklogItem) => void; onAbbruch: () => void }) {
  const [f, setF] = useState({ titel: '', art: 'verbesserung' as Art, bereich: bereichAusSeite(seite), prio: '2' as '1' | '2' | '3', problem: '', wunsch: '', warum: '', fertigWenn: '' });
  const [bilder, setBilder] = useState<string[]>([]);
  // Kevin (26.09.): „So genau wie möglich beschreiben“ — die Felder sind deshalb von Anfang an offen.
  const [mehr, setMehr] = useState(true);
  const [fehler, setFehler] = useState<string | null>(null);
  const [laeuft, setLaeuft] = useState(false);
  const titelRef = useRef<HTMLInputElement>(null);
  const problemRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { titelRef.current?.focus(); }, []);
  const anlegen = async () => {
    if (!f.titel.trim() || laeuft) return;
    setLaeuft(true); setFehler(null);
    const r = await fetch('/api/bauplan', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ aktion: 'anlegen', ...f, prio: Number(f.prio), bilder, ...(seite ? { seite } : {}) }) }).then(x => x.json()).catch(() => ({ ok: false, fehler: 'keine Verbindung' }));
    setLaeuft(false);
    if (r.ok && r.karte) onFertig(r.karte); else setFehler(r.fehler ?? 'Nicht gespeichert.');
  };
  const eingabe = { ...feld, fontSize: TYP.bedien, padding: '9px 12px' };
  const feldText = (k: 'problem' | 'wunsch' | 'warum' | 'fertigWenn', label: string, platz: string) => (
    <label style={{ display: 'grid', gap: 4 }}><span style={klein}>{label}</span>
      <textarea ref={k === 'problem' ? problemRef : undefined} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} rows={k === 'problem' ? 4 : 2} placeholder={platz} style={{ ...eingabe, resize: 'vertical', lineHeight: 1.5 }} /></label>
  );
  const meldenArt = MELDEN_ARTEN.find(a => a.id === f.art);
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      {melden && (
        <div>
          <h3 style={titelKlein}>Was möchtest du melden?</h3>
          <Pillen liste={MELDEN_ARTEN} aktiv={f.art} onWahl={art => setF({ ...f, art })} farbe={ART_FARBE[f.art]} />
          {meldenArt && <div style={{ ...klein, marginTop: 6 }}>{meldenArt.hinweis}</div>}
        </div>
      )}
      <div style={{ display: 'grid', gap: 4 }}>
        <input ref={titelRef} value={f.titel} onChange={e => setF({ ...f, titel: e.target.value })}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (e.metaKey || e.ctrlKey) void anlegen(); else problemRef.current?.focus(); } }}
          placeholder="Was ist dir aufgefallen? (ein Satz)" aria-label="Titel" style={{ ...eingabe, fontSize: TYP.body, padding: '11px 14px' }} />
        <span style={klein}>{f.titel.length > 140 ? 'Lang — der erste Satz bleibt Titel, der Rest wandert von selbst nach „Problem“.' : 'Enter springt zur Beschreibung, Cmd+Enter speichert. Keine Längenbegrenzung — je genauer, desto besser.'}</span>
      </div>
      {!melden && <div><h3 style={titelKlein}>Art</h3><Pillen liste={ARTEN} aktiv={f.art} onWahl={art => setF({ ...f, art })} farbe={ART_FARBE[f.art]} /></div>}
      <div><h3 style={titelKlein}>Bereich</h3><Pillen liste={BEREICHE.map(b => ({ id: b, label: bereichName(b) }))} aktiv={f.bereich} onWahl={bereich => setF({ ...f, bereich })} /></div>
      <div><h3 style={titelKlein}>Wie dringend?</h3><Pillen liste={PRIO} aktiv={f.prio} onWahl={prio => setF({ ...f, prio })} /></div>
      {!mehr ? (
        <button onClick={() => setMehr(true)} style={{ justifySelf: 'start', background: 'none', border: 'none', color: LEUCHT.business, cursor: 'pointer', fontSize: TYP.bedien, padding: 0, fontFamily: SCHRIFT.text }}>+ Genauer beschreiben (Problem, Wunsch, woran wir merken, dass es fertig ist)</button>
      ) : (
        <div style={{ display: 'grid', gap: 10 }}>
          {feldText('problem', 'Was ist das Problem?', 'z. B. Beim Anlegen einer Person fehlt die Firma …')}
          {feldText('wunsch', 'Was wünschst du dir?', 'z. B. Firma direkt beim Anlegen auswählen')}
          {feldText('warum', 'Warum ist das wichtig?', 'z. B. Ich tippe jede Firma doppelt')}
          {feldText('fertigWenn', 'Fertig, wenn …', 'z. B. Ich lege eine Person an und die Firma ist gleich dabei')}
        </div>
      )}
      <div><h3 style={titelKlein}>Bildschirmfoto</h3><Bilder namen={bilder} onAendern={setBilder} /></div>
      {seite && <div style={klein}>Aufgefallen auf: {seite}</div>}
      {fehler && <Hinweis art="kritisch">{fehler}</Hinweis>}
      <div style={{ display: 'flex', gap: 8 }}>
        <Knopf aus={!f.titel.trim() || laeuft} onClick={() => void anlegen()}>{laeuft ? 'Speichert …' : 'In den Bauplan'}</Knopf>
        <Knopf leise onClick={onAbbruch}>Abbrechen</Knopf>
      </div>
    </div>
  );
}

/** Wer bin ich, wie heißen die anderen — für Daumen, Kommentare und „von“. */
export function useIch() {
  const [ich, setIch] = useState('');
  const [namen, setNamen] = useState<Record<string, string>>({});
  useEffect(() => {
    fetch('/api/konto/ich').then(r => r.json()).then((d: { ich?: { speicher: string; name?: string }; andere?: { speicher: string; name?: string }[] }) => {
      if (!d.ich) return;
      setIch(d.ich.speicher);
      const vor = (n?: string, s?: string) => (n ?? '').split(' ')[0] || s || '';
      setNamen(n => ({ ...n, [d.ich!.speicher]: vor(d.ich!.name, d.ich!.speicher), ...Object.fromEntries((d.andere ?? []).map(a => [a.speicher, vor(a.name, a.speicher)])) }));
    }).catch(() => {});
  }, []);
  return { ich, namen };
}

export const datumKurz = (iso?: string) => (iso ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) : '');
export const zeitpunkt = (iso?: string) => (iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');

/** Kleiner runder Anfangsbuchstabe — wer die Karte angelegt hat. */
export function Kopf({ name, farbe = C.inkDim }: { name: string; farbe?: string }) {
  return <span title={name} style={{ width: 22, height: 22, borderRadius: '50%', display: 'inline-grid', placeItems: 'center', fontSize: 11, fontWeight: 700, color: C.grund, background: farbe, flex: '0 0 auto' }}>{(name[0] ?? '?').toUpperCase()}</span>;
}
/** Farbe eines Absenders: ich · andere Person des Haushalts · alles andere (Claude, Loop, System) — 09.10.: keine festen Namen. */
export const personFarbe = (p?: string, ich?: string, namen: Record<string, string> = {}) => (p && p === ich ? LEUCHT.puls : p && namen[p] ? LEUCHT.beziehung : LEUCHT.agenten);
