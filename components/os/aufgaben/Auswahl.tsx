'use client';
// ─── Aufgaben: Auswahl, Massenbearbeitung und Tastatur (25.12., Kevin: „Tastatur wie Linear und Massenbearbeitung“) ─────
// · `AuswahlProvider` hält die Auswahl der Seite (Kennungen) — nur im Browser, nie gespeichert; sie leert sich, wenn Space,
//   Projekt oder Darstellung wechseln, und verliert, was es nicht mehr gibt (gelöscht, gefiltert).
// · `AuswahlKaestchen` = das Häkchen „auswählen“ (Tabelle immer, Liste sobald etwas ausgewählt ist). Umschalt-Klick wählt einen
//   Bereich, ⌘/Strg-Klick auf den Titel schaltet eine Zeile um (`auswahlKlick`). Am Handy: Zeilen-Menü „⋯“ › Auswählen.
// · `AuswahlSteuerung` = die schwebende Leiste unten (über der unteren Leiste am Handy): „n ausgewählt · Erledigt · Datum ·
//   Person · Liste · Papierkorb · ✕“ und die Tastatur (Regeln rein in lib/aufgaben/tasten.ts). Was eine Aktion trifft/überspringt,
//   rechnet lib/aufgaben/massen.ts; geschrieben wird NUR über die vorhandenen Wege des Aufgaben-Kontexts (Einzeländerungen mit
//   Stand, `ZEILEN_SETZEN` wie beim Umwandeln, Papierkorb über `DELETE_TASK`) — kein eigener Server-Weg. Je Aktion EIN „Rückgängig“
//   über `useRueckgaengig`; der Papierkorb fragt vorher mit dem Umfang. Die Massen-Wache (viele Erledigungen auf einmal) fragt
//   wie immer der Kontext selbst.
// Zeilen tragen `data-aufgabe-zeile="<id>"`, ihr Titel-Knopf die Klasse `aufgabe-titel` — daraus liest die Tastatur die sichtbare
// Reihe (so, wie sie gerade aufgeklappt/gefiltert/sortiert dasteht). Fokusrahmen und Auswahl-Fläche: app/globals.css › „Aufgaben: Tastatur“.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react';
import { Check } from 'lucide-react';
import { FARBE as C, SCHRIFT, TYP, ECKE, RAND, gewaehltStil } from '@/lib/make-one/design';
import { Knopf, SymbolKnopf, useRueckgaengig, useRueckfrage } from '../ui';
import { Wahl } from '../crm/Wahl';
import { useTasks } from '@/context/TasksContext';
import { tasteDeuten, zielArt, naechsteZeile } from '@/lib/aufgaben/tasten';
import {
  auswahlUmschalten, bereichWaehlen, auswahlBereinigen, ausgewaehlte, erledigtPlan, datumPlan, personPlan, listePlan, papierkorbPlan, listenZiele, type FeldPlan,
} from '@/lib/aufgaben/massen';
import { zeilenAenderungen } from '@/lib/aufgaben/umwandeln';
import { nachfahrenIn } from '@/lib/aufgaben/ebenen';
import { datumSchnellwahl } from '@/lib/aufgaben/firmen-lage';
import { kurzTag } from '@/lib/aufgaben/wiederholung';
import { useHandlung } from './Handlung';
import { dateienZaehlen } from './Papierkorb';
import { DatumFeld } from './DatumFeld';
import type { Person } from './hilfe';

// ── Auswahl ─────────────────────────────────────────────────────────────────────

export interface AuswahlWert {
  gewaehlt: ReadonlySet<string>;
  /** Ist gerade etwas ausgewählt? (Dann zeigt auch die Liste ihre Häkchen.) */
  an: boolean;
  umschalten: (id: string) => void;
  /** Umschalt-Klick: von der zuletzt angefassten Zeile bis `id` (in der sichtbaren Reihe) dazunehmen. */
  bereich: (id: string, reihe: readonly string[]) => void;
  dazu: (ids: readonly string[]) => void;
  leeren: () => void;
}

const Ctx = createContext<AuswahlWert | null>(null);
/** Die Auswahl — ohne Provider (Meilenstein, Flächen) `null`: dann gibt es keine Häkchen und keine Leiste. */
export const useAuswahl = (): AuswahlWert | null => useContext(Ctx);

export function AuswahlProvider({ children, schluessel, sichtbar }: {
  children: ReactNode;
  /** Wechselt er (Space, Projekt, Darstellung), leert sich die Auswahl. */
  schluessel: string;
  /** Die Aufgaben, die die Ansicht gerade zeigt (Filter, Suche) — was herausfällt, fällt auch aus der Auswahl: nie unsichtbar mitändern. */
  sichtbar: ReadonlySet<string>;
}) {
  const [gewaehlt, setGewaehlt] = useState<ReadonlySet<string>>(new Set());
  const anker = useRef<string | null>(null);
  useEffect(() => { setGewaehlt(new Set()); anker.current = null; }, [schluessel]);
  // Was es nicht mehr gibt oder nicht mehr zu sehen ist (Papierkorb, Filter, anderswo gelöscht), fällt heraus.
  useEffect(() => { setGewaehlt(g => auswahlBereinigen(g, sichtbar)); }, [sichtbar]);
  const umschalten = useCallback((id: string) => { anker.current = id; setGewaehlt(g => auswahlUmschalten(g, id)); }, []);
  const bereich = useCallback((id: string, reihe: readonly string[]) => { const a = anker.current; anker.current = id; setGewaehlt(g => bereichWaehlen(reihe, g, a, id)); }, []);
  const dazu = useCallback((ids: readonly string[]) => { if (ids.length) anker.current = ids[ids.length - 1]; setGewaehlt(g => { const n = new Set(g); for (const i of ids) n.add(i); return n; }); }, []);
  const leeren = useCallback(() => { anker.current = null; setGewaehlt(new Set()); }, []);
  const wert = useMemo<AuswahlWert>(() => ({ gewaehlt, an: gewaehlt.size > 0, umschalten, bereich, dazu, leeren }), [gewaehlt, umschalten, bereich, dazu, leeren]);
  return <Ctx.Provider value={wert}>{children}</Ctx.Provider>;
}

/** Die sichtbaren Zeilen in Bildschirm-Reihenfolge (so, wie sie gerade aufgeklappt, gefiltert und sortiert dastehen). */
export function reiheIn(box: ParentNode | null | undefined): string[] {
  if (!box) return [];
  const ids: string[] = [];
  const gesehen = new Set<string>();
  box.querySelectorAll<HTMLElement>('[data-aufgabe-zeile]').forEach(el => { const id = el.dataset.aufgabeZeile; if (id && !gesehen.has(id)) { gesehen.add(id); ids.push(id); } });
  return ids;
}
const boxVon = (el: Element | null): ParentNode => el?.closest('[data-aufgaben-box]') ?? document;

/**
 * Klick auf einen Titel mit Umschalt (Bereich) oder ⌘/Strg (eine Zeile) wählt aus, statt zu öffnen. `true` = erledigt,
 * der Aufrufer öffnet dann nicht.
 */
export function auswahlKlick(a: AuswahlWert | null, e: ReactMouseEvent<HTMLElement>, id: string): boolean {
  if (!a || !(e.shiftKey || e.metaKey || e.ctrlKey)) return false;
  e.preventDefault();
  if (e.shiftKey) a.bereich(id, reiheIn(boxVon(e.currentTarget))); else a.umschalten(id);
  return true;
}

/** Das Häkchen „auswählen“ einer Zeile (40 px Fläche am Rechner, 44 px am Handy — `.aufgaben-wahl`). */
export function AuswahlKaestchen({ id, titel }: { id: string; titel: string }) {
  const a = useAuswahl();
  if (!a) return null;
  const an = a.gewaehlt.has(id);
  const stil = an ? gewaehltStil(C.aktiv, '33') : { border: `1px solid ${RAND.stark}`, background: 'transparent', color: C.inkLeise };
  return (
    <button type="button" role="checkbox" aria-checked={an} aria-label={`„${titel}“ ${an ? 'abwählen' : 'auswählen'}`} className="aufgaben-wahl fassbar"
      onClick={e => { e.stopPropagation(); if (e.shiftKey) a.bereich(id, reiheIn(boxVon(e.currentTarget))); else a.umschalten(id); }}>
      <span aria-hidden style={{ ...stil, width: 18, height: 18, borderRadius: Math.max(4, ECKE.eingabe - 7), display: 'grid', placeItems: 'center', boxSizing: 'border-box' }}>{an && <Check size={13} strokeWidth={3} />}</span>
    </button>
  );
}

/** Auswahl-Fläche einer Zeile (über `gewaehltStil`, im Graphit-Stil die ruhige helle Fläche). */
export const auswahlFlaeche = (an: boolean): string | undefined => (an ? gewaehltStil(C.aktiv, '14').background : undefined);

// ── Leiste + Tastatur ────────────────────────────────────────────────────────────

const OHNE_DATUM = 'ohne';
const KEINE: ReadonlySet<string> = new Set();

export function AuswahlSteuerung({ spaceId, personen, heute, offenId, onOeffnen, onSchliessen, tasten, box }: {
  spaceId: string;
  personen: readonly Person[];
  heute: string;
  offenId: string | null;
  /** Öffnet (nie zu) — für Enter. */
  onOeffnen: (id: string) => void;
  /** Detail schließen (eine offene Aufgabe geht in den Papierkorb). */
  onSchliessen: () => void;
  /** Tastatur an (Liste und Tabelle). */
  tasten: boolean;
  /** Der Bereich mit den Zeilen. */
  box: RefObject<HTMLElement>;
}) {
  const { state, voll, dispatch } = useTasks();
  const a = useAuswahl();
  const handlung = useHandlung(dispatch, state.statusEigen);
  const { melden, hinweis } = useRueckgaengig();
  const { bestaetigen, dialog } = useRueckfrage();
  const [datumRunde, setDatumRunde] = useState(0);
  const gewaehlt = a?.gewaehlt ?? KEINE;
  const ids = Array.from(gewaehlt);
  const auswahl = ausgewaehlte(state, ids);
  const alleErledigt = auswahl.length > 0 && auswahl.every(t => t.status === 'done');

  const feldAnwenden = useCallback((p: FeldPlan) => {
    if (!p.teile.length) { melden(p.uebersprungen.length ? p.text : 'Nichts zu ändern — alle haben den Wert schon.'); return; }
    for (const x of p.teile) dispatch({ type: 'UPDATE_TASK', payload: { id: x.id, ...x.teil } });
    melden(p.text, () => { for (const x of p.teile) dispatch({ type: 'UPDATE_TASK', payload: { id: x.id, ...x.alt } }); });
  }, [dispatch, melden]);

  const erledigt = useCallback(() => feldAnwenden(erledigtPlan(state, gewaehlt, new Date().toISOString())), [feldAnwenden, state, gewaehlt]);
  const datum = (wahl: string) => {
    const e = datumSchnellwahl(heute).find(x => x.id === wahl);
    const tag = wahl === OHNE_DATUM ? null : e?.tag ?? (/^\d{4}-\d{2}-\d{2}$/.test(wahl) ? wahl : null);
    if (wahl !== OHNE_DATUM && !tag) return;
    feldAnwenden(datumPlan(state, gewaehlt, tag, tag ? `${e ? `${e.label} · ` : ''}${kurzTag(tag)}` : undefined));
  };
  const person = (speicher: string) => feldAnwenden(personPlan(state, gewaehlt, speicher, personen.find(p => p.speicher === speicher)?.name));
  const ziele = useMemo(() => listenZiele(state, spaceId), [state, spaceId]);
  const liste = (zielId: string) => {
    const z = ziele.find(x => x.id === zielId);
    if (!z) return;
    const r = listePlan(voll, gewaehlt, z, new Date().toISOString(), z.label);
    if (!r.state) { melden(r.text); return; }
    const d = zeilenAenderungen(voll, r.state);
    dispatch({ type: 'ZEILEN_SETZEN', payload: d.zeilen });
    melden(r.text, () => dispatch({ type: 'ZEILEN_SETZEN', payload: d.rueck }));
  };
  const papierkorb = async () => {
    const vorab = papierkorbPlan(state, gewaehlt);
    if (!vorab.ids.length) { melden(vorab.text); return; }
    // Dateien zählen wie beim Einzel-Löschen — bei sehr vielen Aufgaben nicht (dann sagt der Text „Dateien bleiben an den Aufgaben“).
    const dateien = vorab.ids.length <= 30 ? (await Promise.all(vorab.ids.map(id => dateienZaehlen({ aufgabeId: id })))).reduce((s, n) => s + n, 0) : undefined;
    const p = papierkorbPlan(state, gewaehlt, dateien);
    if (!(await bestaetigen({ titel: p.frage.titel, text: p.frage.text, ja: 'In den Papierkorb', gefahr: true }))) return;
    const betroffen = new Set(p.ids.flatMap(id => [id, ...nachfahrenIn(id, state.tasks).map(t => t.id)]));
    if (offenId && betroffen.has(offenId)) onSchliessen();
    for (const id of p.ids) dispatch({ type: 'DELETE_TASK', payload: { id } });
    a?.leeren();
    melden(p.text, () => { for (const id of p.ids) dispatch({ type: 'WIEDERHERSTELLEN', payload: { art: 'aufgabe', id } }); });
  };

  // ── Tastatur (Regeln rein in lib/aufgaben/tasten.ts) ──
  const letzte = useRef<string | null>(null);
  const jetzt = useRef({ a, state, offenId, onOeffnen, erledigt, handlung });
  jetzt.current = { a, state, offenId, onOeffnen, erledigt, handlung };
  useEffect(() => {
    if (!tasten) return;
    const fokussieren = (b: HTMLElement, id: string) => {
      letzte.current = id;
      const el = b.querySelector<HTMLElement>(`[data-aufgabe-zeile="${CSS.escape(id)}"] .aufgabe-titel`);
      if (!el) return;
      el.focus({ preventScroll: true });
      el.scrollIntoView({ block: 'nearest' });
    };
    const taste = (e: KeyboardEvent) => {
      const b = box.current;
      if (!b) return;
      const el = (e.target instanceof HTMLElement ? e.target : null);
      // Nur auf der Seite selbst oder in der Liste/Tabelle — nie aus dem Detail, dem Kopf oder einem anderen Bereich heraus.
      if (el && el !== document.body && !b.contains(el) && !el.closest('.aufgaben-massen')) return;
      const { a: aw, state: st, offenId: offen, onOeffnen: oeffnen, erledigt: alleErledigen, handlung: h } = jetzt.current;
      const modal = !!document.querySelector('[aria-modal="true"], [role="listbox"], [role="menu"], [role="alertdialog"]');
      const w = tasteDeuten({
        key: e.key, shift: e.shiftKey, meta: e.metaKey, ctrl: e.ctrlKey, alt: e.altKey, wiederholt: e.repeat, komponiert: e.isComposing,
        schonBehandelt: e.defaultPrevented, modal, auswahl: aw?.gewaehlt.size ?? 0,
        ziel: zielArt(el ? { tagName: el.tagName, type: (el as HTMLInputElement).type, isContentEditable: el.isContentEditable, hatMenue: el.hasAttribute('aria-haspopup'), rolle: el.getAttribute('role') } : null),
      });
      if (!w) return;
      const reihe = reiheIn(b);
      const hier = (el?.closest<HTMLElement>('[data-aufgabe-zeile]')?.dataset.aufgabeZeile) ?? (letzte.current && reihe.includes(letzte.current) ? letzte.current : null) ?? (offen && reihe.includes(offen) ? offen : null);
      switch (w) {
        case 'runter': case 'hoch': case 'runterWaehlen': case 'hochWaehlen': {
          const z = naechsteZeile(reihe, hier, w === 'runter' || w === 'runterWaehlen' ? 1 : -1);
          if (!z) return;
          e.preventDefault();
          if ((w === 'runterWaehlen' || w === 'hochWaehlen') && aw) aw.dazu(hier ? [hier, z] : [z]);
          fokussieren(b, z);
          return;
        }
        case 'oeffnen':
          if (!hier) return;
          e.preventDefault(); oeffnen(hier); return;
        case 'auswaehlen': {
          const z = hier ?? naechsteZeile(reihe, null, 1);
          if (!z || !aw) return;
          e.preventDefault(); aw.umschalten(z); fokussieren(b, z); return;
        }
        case 'erledigen': {
          if (aw?.an) { e.preventDefault(); alleErledigen(); return; }
          const t = hier ? st.tasks.find(x => x.id === hier) : undefined;
          if (!t) return;
          e.preventDefault(); h.erledigen(t); return;
        }
        case 'neu': {
          const feld = document.querySelector<HTMLInputElement>('[data-aufgaben-schnell]');
          if (!feld) return;
          e.preventDefault(); feld.focus(); feld.scrollIntoView({ block: 'nearest' }); return;
        }
        case 'leeren':
          if (!aw?.an) return;
          e.preventDefault(); aw.leeren(); return;
      }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [tasten, box]);

  const n = auswahl.length;
  return (
    <>
      {a && n > 0 && (
        <div role="toolbar" aria-label={`${n} Aufgaben ausgewählt — Aktionen`} className="aufgaben-massen" style={{ background: C.flaecheHoch, border: `1px solid ${RAND.stark}`, borderRadius: ECKE.knopf, fontFamily: SCHRIFT.text, fontSize: TYP.bedien, color: C.ink }}>
          <span aria-live="polite" style={{ fontWeight: 700, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', padding: '0 6px' }}>{n} ausgewählt</span>
          <Knopf leise onClick={erledigt}>{alleErledigt ? 'Wieder öffnen' : 'Erledigt'}</Knopf>
          <Wahl label="Datum" leer="Datum" wert={null}
            liste={[...datumSchnellwahl(heute).map(e => ({ id: e.id, label: `${e.label} · ${kurzTag(e.tag)}` })), { id: OHNE_DATUM, label: 'Ohne Datum' }]}
            onWahl={datum} />
          <span className="ui-nur-breit">
            <DatumFeld key={datumRunde} label="Anderes Datum für alle Ausgewählten" onWert={tag => { if (tag) { datum(tag); setDatumRunde(r => r + 1); } }}
              style={{ background: 'transparent', border: `1px solid ${RAND.stark}`, borderRadius: ECKE.eingabe, color: C.ink, fontFamily: SCHRIFT.text, fontSize: TYP.bedien, padding: '0 8px', colorScheme: 'dark' }} />
          </span>
          {personen.length > 0 && <Wahl label="Person" leer="Person" wert={null} liste={personen.map(p => ({ id: p.speicher, label: p.name }))} onWahl={person} />}
          <Wahl label="Liste" leer="Liste" wert={null} liste={ziele.map(z => ({ id: z.id, label: z.label, ...(z.punkt ? { punkt: z.punkt } : {}) }))} onWahl={liste} />
          <Knopf leise onClick={papierkorb}>Papierkorb</Knopf>
          <SymbolKnopf onClick={() => a.leeren()} ariaLabel="Auswahl aufheben (Esc)" titel="Auswahl aufheben (Esc)">×</SymbolKnopf>
        </div>
      )}
      {dialog}
      {hinweis}
    </>
  );
}
