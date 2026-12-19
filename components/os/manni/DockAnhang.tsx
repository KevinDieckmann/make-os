'use client';

// ─── Vision Control › Dateien und Fotos ins Gespräch (18.12.) ───────────────────────────────────────────────────────────────────────
// Datei ins Eingabefeld ziehen, über die Büroklammer wählen oder (am Handy) fotografieren → Upload über den BESTEHENDEN Weg der Aufgaben-
// Ablage (`POST /api/aufgaben/dateien`: Typ am Inhalt, Größe, aktive Inhalte, verschlüsselt je Haushalt) an den Eingangs-Ort „Sonstige“ des
// Bereichs (lib/manni/chat-eingang.ts). Die Nachricht trägt danach nur die Kennung; den Inhalt liest der Assistent auf dem Server mit
// `datei_lesen` — als Text Dritter, jede Wirkung daraus nur als Karte. Hier steht nie ein Dateiinhalt im Text.
// Ein Chip, der vor dem Senden entfernt wird, nimmt seine Datei wieder aus der Ablage (sie hinge sonst an nichts).

import { useCallback, useRef, useState, type CSSProperties, type DragEvent } from 'react';
import { BEDEUTUNG_FARBE, FARBE, ECKE, AKZENT_MODUS } from '@/lib/make-one/design';
import { AUFGABEN_ANNEHMEN, MAX_AUFGABEN_DATEI_BYTES, TYP_LABEL, typGruppe } from '@/lib/dateien/aufgaben-regeln';
import { groesseText } from '@/lib/dateien/regeln';
import { MAX_CHAT_ANHAENGE } from '@/lib/manni/chat-anhang';
import { manniEingang } from '@/lib/manni/chat-eingang';
import type { Anhang } from '@/lib/agenten/typen';

export interface DockAnhang { id: string; name: string; typ: string; groesse: number }

export interface DockAnhaenge {
  liste: DockAnhang[];
  laedt: number;
  fehler: string | null;
  zieht: boolean;
  hinzu: (dateien: readonly File[]) => Promise<void>;
  entfernen: (id: string) => void;
  /** Die Anhänge für eine Nachricht herausnehmen (das Feld ist danach leer) — bei einem Fehlschlag mit `zurueck` wieder hineinlegen. */
  nimm: () => DockAnhang[];
  zurueck: (l: readonly DockAnhang[]) => void;
  ziehen: { onDragOver: (e: DragEvent) => void; onDragLeave: (e: DragEvent) => void; onDrop: (e: DragEvent) => void };
}

const hatDateien = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');

export function useDockAnhaenge(space: 'privat' | 'business'): DockAnhaenge {
  const [liste, setListe] = useState<DockAnhang[]>([]);
  const [laedt, setLaedt] = useState(0);
  const [fehler, setFehler] = useState<string | null>(null);
  const [zieht, setZieht] = useState(false);
  const stand = useRef<DockAnhang[]>([]);
  stand.current = liste;
  const unterwegs = useRef(0);

  const hinzu = useCallback(async (dateien: readonly File[]) => {
    if (!dateien.length) return;
    setFehler(null);
    const frei = MAX_CHAT_ANHAENGE - stand.current.length - unterwegs.current;
    if (dateien.length > frei) { setFehler(`Höchstens ${MAX_CHAT_ANHAENGE} Dateien je Nachricht.`); if (frei <= 0) return; }
    const eingang = manniEingang(space);
    for (const datei of dateien.slice(0, Math.max(0, frei))) {
      if (datei.size > MAX_AUFGABEN_DATEI_BYTES) { setFehler(`„${datei.name}“ ist zu groß (höchstens ${MAX_AUFGABEN_DATEI_BYTES / 1024 / 1024} MB).`); continue; }
      if (!datei.size) { setFehler(`„${datei.name}“ ist leer.`); continue; }
      unterwegs.current++; setLaedt(n => n + 1);
      try {
        const form = new FormData();
        form.set('datei', datei, datei.name);
        form.set('meta', JSON.stringify({ projektId: eingang.projektId, bereich: eingang.bereich, notiz: eingang.notiz }));
        const r = await fetch('/api/aufgaben/dateien', { method: 'POST', body: form });
        const d = await r.json().catch(() => ({})) as { ok?: boolean; fehler?: string; eintrag?: { id?: string; datei?: { name?: string; typ?: string; groesse?: number } } };
        const e = d.eintrag;
        if (!r.ok || !e?.id || !e.datei?.name) { setFehler(d.fehler ?? 'Die Datei ließ sich nicht hochladen.'); continue; }
        const neu: DockAnhang = { id: e.id, name: e.datei.name, typ: e.datei.typ ?? '', groesse: e.datei.groesse ?? datei.size };
        setListe(l => (l.some(x => x.id === neu.id) ? l : [...l, neu]));
      } catch {
        setFehler('Gerade nicht erreichbar — die Datei wurde nicht hochgeladen.');
      } finally { unterwegs.current--; setLaedt(n => n - 1); }
    }
  }, [space]);

  const entfernen = useCallback((id: string) => {
    setListe(l => l.filter(x => x.id !== id));
    // Nicht gesendet → wieder aus der Ablage nehmen. Schlägt das fehl, liegt die Datei unter „Sonstige“ und lässt sich dort löschen.
    void fetch(`/api/aufgaben/dateien?id=${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => undefined);
  }, []);
  const nimm = useCallback(() => { const l = stand.current; setListe([]); setFehler(null); return l; }, []);
  const zurueck = useCallback((l: readonly DockAnhang[]) => { if (l.length) setListe(cur => [...l.filter(x => !cur.some(y => y.id === x.id)), ...cur]); }, []);

  const ziehen = {
    onDragOver: (e: DragEvent) => { if (!hatDateien(e)) return; e.preventDefault(); setZieht(true); },
    onDragLeave: (e: DragEvent) => { if (!(e.currentTarget as Node).contains(e.relatedTarget as Node | null)) setZieht(false); },
    onDrop: (e: DragEvent) => { if (!hatDateien(e)) return; e.preventDefault(); setZieht(false); void hinzu(Array.from(e.dataTransfer.files)); },
  };
  return { liste, laedt, fehler, zieht, hinzu, entfernen, nimm, zurueck, ziehen };
}

const etikett = (typ: string) => (typ ? TYP_LABEL[typGruppe(typ)] : 'Datei');

/** Büroklammer (Datei wählen) und — auf Geräten mit Fingerbedienung — Kamera. Beide 44 px, `stil` = der Knopf-Stil des Docks. */
export function AnhangKnoepfe({ a, stil, gesperrt }: { a: DockAnhaenge; stil: CSSProperties; gesperrt?: boolean }) {
  const datei = useRef<HTMLInputElement>(null);
  const kamera = useRef<HTMLInputElement>(null);
  const voll = a.liste.length + a.laedt >= MAX_CHAT_ANHAENGE;
  const waehlen = (el: HTMLInputElement) => { const l = Array.from(el.files ?? []); el.value = ''; void a.hinzu(l); };
  return (
    <>
      <input ref={datei} type="file" multiple accept={AUFGABEN_ANNEHMEN} hidden onChange={e => waehlen(e.currentTarget)} />
      <input ref={kamera} type="file" accept="image/*" capture="environment" hidden onChange={e => waehlen(e.currentTarget)} />
      <button type="button" disabled={gesperrt || voll} onClick={() => datei.current?.click()} aria-label="Datei anhängen" title="Datei oder Foto anhängen (PDF, Bild, Word, Excel, PowerPoint, CSV, Text) — oder ins Feld ziehen"
        style={{ ...stil, padding: 0, opacity: gesperrt || voll ? 0.5 : 1 }}><span aria-hidden>📎</span></button>
      <button type="button" className="manni-kamera" disabled={gesperrt || voll} onClick={() => kamera.current?.click()} aria-label="Foto aufnehmen" title="Foto aufnehmen"
        style={{ ...stil, padding: 0, opacity: gesperrt || voll ? 0.5 : 1 }}><span aria-hidden>📷</span></button>
    </>
  );
}

/** Die angehängten Dateien über dem Feld: Name, Typ, Größe, „entfernen“ — dazu der Stand des Hochladens und ein Fehler in einfachen Worten. */
export function AnhangChips({ a }: { a: DockAnhaenge }) {
  if (!a.liste.length && !a.laedt && !a.fehler && !a.zieht) return null;
  return (
    <div style={{ display: 'grid', gap: 6 }}>
      {a.zieht && <div style={{ fontSize: 13, color: AKZENT_MODUS, border: `1px dashed ${AKZENT_MODUS}`, borderRadius: ECKE.flach, padding: '10px 12px', textAlign: 'center' }}>Hier loslassen, um die Datei anzuhängen</div>}
      {a.liste.map(x => (
        <div key={x.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: FARBE.ink, background: FARBE.flaeche, border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach, padding: '0 0 0 10px' }}>
          <span aria-hidden>📎</span>
          <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name}</span>
          <span style={{ color: FARBE.inkDim, whiteSpace: 'nowrap' }}>{etikett(x.typ)} · {groesseText(x.groesse)}</span>
          <button type="button" onClick={() => a.entfernen(x.id)} aria-label={`Anhang ${x.name} entfernen`} style={{ minHeight: 44, minWidth: 44, border: 'none', background: 'transparent', color: FARBE.inkDim, cursor: 'pointer', fontSize: 14 }}>✕</button>
        </div>
      ))}
      {a.laedt > 0 && <div role="status" style={{ fontSize: 13, color: FARBE.inkDim }}>{a.laedt === 1 ? 'Eine Datei wird hochgeladen …' : `${a.laedt} Dateien werden hochgeladen …`}</div>}
      {a.liste.some(x => typGruppe(x.typ) === 'bild') && <div style={{ fontSize: 13, color: FARBE.inkDim }}>Bilder werden abgelegt, aber nicht gelesen — schreib dazu, was darauf steht.</div>}
      {a.fehler && <div role="alert" style={{ fontSize: 13, color: BEDEUTUNG_FARBE.achtung }}>{a.fehler}</div>}
    </div>
  );
}

/** An der eigenen Nachricht im Verlauf: die angehängten Dateien als Links zum Herunterladen (über die Ablage-Route, mit ihren Rechten). */
export function AnhangAnNachricht({ anhaenge }: { anhaenge: readonly Pick<Anhang, 'id' | 'name'>[] }) {
  if (!anhaenge.length) return null;
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
      {anhaenge.map(x => (
        <a key={x.id} href={`/api/aufgaben/dateien?id=${encodeURIComponent(x.id)}`} download
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, minHeight: 32, maxWidth: '100%', padding: '0 10px', fontSize: 13, color: FARBE.ink, textDecoration: 'none', background: FARBE.flaeche, border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach }}>
          <span aria-hidden>📎</span><span style={{ minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.name ?? 'Datei'}</span>
        </a>
      ))}
    </div>
  );
}
