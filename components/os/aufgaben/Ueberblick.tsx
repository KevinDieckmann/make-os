'use client';
// ─── Aufgaben-Überblick (Kevin 28.09. ~22:30) ───────────────────────────────
// Oben vier Kacheln: meine offenen · heute fällig · überfällig · wartet auf Freigabe (Platz für Mannis Stapel, Paket C4).
// Ein Klick auf eine Kachel zeigt ihre Aufgaben darunter. Dann je Bereich eine Karte — Privat, die Firmen
// (Selbstständigkeit · KD Ventures · MAKE Innovation GmbH), die Mandanten — mit offenen/fälligen Aufgaben und den Projekten.
// Jede Karte öffnet ihren Space, jedes Projekt seine Projektseite. Rechnung rein in lib/aufgaben/uebersicht.ts.
// 06.10. (Malins Bauplan-Karte): „+ Projekt“ je Firma/Space — ein Dialog mit Name, Farbe und optional Vorlage (NeuesProjekt.tsx).

import { hauch } from '@/lib/make-one/hauch';
import { useMemo, useState, type CSSProperties } from 'react';
import { FARBE as C, SCHRIFT, TYP, LEUCHT, TIEF } from '@/lib/make-one/design';
import { Karte, Leer, Punkt, prioFarbe, HakenZiel, FlussKarte, flussInInstanz } from '../ui';
import { kachelAufgaben, spaceStaende, wartetNoch, type KachelArt, type SpaceStand } from '@/lib/aufgaben/uebersicht';
import { manniAufgaben } from '@/lib/aufgaben/manni';
import type { AufgabenSpace } from '@/lib/aufgaben/struktur';
import type { AufgabenAdresse } from '@/lib/aufgaben/adresse';
import type { Task, TasksState } from '@/types/tasks';
import type { Dispatch } from 'react';
import type { AufgabenAktion } from '@/context/TasksContext';
import { tagKurz, spaceLabel, projektTitel } from './hilfe';
import { Papierkorb } from './Papierkorb';
import { NeustartArchiv } from './NeustartArchiv';
import { EinzelArchiv } from './EinzelArchiv';
import { NeuesProjektDialog } from './NeuesProjekt';
import { useHandlung } from './Handlung';
import { NurIchZeichen, PrioZeichen } from './Zeichen';
import { Flaeche, Kachel } from '../flaeche/Flaeche';
import { assistentName } from '@/lib/make-one/assistent';
import { AufgabenKopf } from './AufgabenKopf';
import { firmenLage } from '@/lib/aufgaben/firmen-lage';
import type { Person } from './hilfe';

type Gehe = (z: Partial<AufgabenAdresse>) => void;
const KACHELN: { id: KachelArt; label: string; farbe: string; leer: string }[] = [
  { id: 'meine', label: 'Meine offenen', farbe: C.aktiv, leer: 'Nichts offen für dich.' },
  { id: 'heute', label: 'Heute fällig', farbe: LEUCHT.achtung, leer: 'Heute ist nichts fällig.' },
  { id: 'ueberfaellig', label: 'Überfällig', farbe: LEUCHT.kritisch, leer: 'Nichts überfällig.' },
  // Seit 29.09. (#36): wer noch auf eine andere Aufgabe wartet, ist nicht „überfällig“, sondern steht hier.
  { id: 'wartet', label: 'Wartet auf andere', farbe: LEUCHT.achtung, leer: 'Nichts wartet auf eine andere Aufgabe.' },
  { id: 'freigabe', label: 'Wartet auf Freigabe', farbe: LEUCHT.agenten, leer: `Nichts wartet — hier legt ${assistentName()} ab, was sie für euch vorbereitet hat.` },
];
const mikro: CSSProperties = { fontFamily: SCHRIFT.text, fontSize: TYP.mikro, fontWeight: 600, letterSpacing: '.1em', textTransform: 'uppercase', color: C.inkLeise };

function Zahlen({ s, bald }: { s: SpaceStand; bald?: number }) {
  return (
    <span style={{ display: 'inline-flex', gap: 12, flexWrap: 'wrap', fontSize: TYP.bedien, fontVariantNumeric: 'tabular-nums', color: C.inkDim }}>
      <span><b style={{ color: C.ink, fontFamily: SCHRIFT.display, fontSize: 18 }}>{s.offen}</b> offen</span>
      {s.ueberfaellig > 0 && <span style={{ color: LEUCHT.kritisch }}>{s.ueberfaellig} überfällig</span>}
      {s.heute > 0 && <span style={{ color: LEUCHT.achtung }}>{s.heute} heute</span>}
      {!!bald && bald > s.heute && <span>{bald} in 7 Tagen</span>}
    </span>
  );
}

/**
 * „Wer hat was“ je Firma (24.12.): je Person im Haushalt die offenen (und überfälligen) Aufgaben dieser Firma — ein Klick öffnet den Space,
 * gefiltert wird dort über die Lage. Nur, wenn es mehr als eine Person gibt oder jemand etwas hat.
 */
function WerHatWas({ tasks, s, heute, personen, ich }: { tasks: readonly Task[]; s: SpaceStand; heute: string; personen: readonly Person[]; ich: string }) {
  if (!personen.length || !s.offen) return null;
  const l = firmenLage(tasks, s.space.id, heute, personen.map(p => p.speicher));
  return (
    <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 6, fontSize: TYP.bedien, color: C.inkLeise, fontVariantNumeric: 'tabular-nums' }}>
      {l.jePerson.map(j => (
        <span key={j.person}>
          <span style={{ color: C.inkDim }}>{j.person === ich ? 'du' : personen.find(p => p.speicher === j.person)?.name ?? j.person}</span> {j.offen}
          {j.ueberfaellig > 0 && <span style={{ color: LEUCHT.kritisch }}> · {j.ueberfaellig} überf.</span>}
        </span>
      ))}
      {l.ohneZustaendig > 0 && <span style={{ color: LEUCHT.achtung }}>{l.ohneZustaendig} ohne Zuständige</span>}
    </div>
  );
}

function SpaceKarte({ s, i, gehe, tasks, heute, personen = [], ich = '' }: { s: SpaceStand; i: number; gehe: Gehe; tasks?: readonly Task[]; heute?: string; personen?: readonly Person[]; ich?: string }) {
  const bald = tasks && heute ? firmenLage(tasks, s.space.id, heute).bald : undefined;
  const projekte = s.projekte.slice(0, 5);
  const [neu, setNeu] = useState(false);
  return (
    <Karte i={i} akzent={s.space.farbe}>
      <button onClick={() => gehe({ ansicht: 'space', s: s.space.id })} className="fassbar" style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 10, background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', marginBottom: 10 }}>
        <Punkt farbe={s.space.farbe} groesse={10} />
        <span style={{ fontFamily: SCHRIFT.display, fontSize: 17, fontWeight: 700, color: C.ink, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.space.label}</span>
        <span style={{ color: C.aktiv, fontSize: TYP.bedien }}>öffnen ›</span>
      </button>
      <Zahlen s={s} bald={bald} />
      {tasks && heute && <WerHatWas tasks={tasks} s={s} heute={heute} personen={personen} ich={ich} />}
      <div style={{ marginTop: 10, display: 'grid' }}>
        {projekte.map(p => (
          <button key={p.id} onClick={() => gehe({ ansicht: 'space', s: s.space.id, p: p.id })} className="fassbar" style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'none', border: 'none', borderTop: `1px solid ${hauch(.05)}`, padding: '7px 0', cursor: 'pointer', textAlign: 'left', fontFamily: SCHRIFT.text, fontSize: TYP.bedien }}>
            <Punkt farbe={p.farbe} groesse={7} />
            <span style={{ color: C.ink, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.titel}</span>
            {p.gesamt > 0 && <span aria-hidden style={{ width: 42, height: 4, borderRadius: 3, background: hauch(.08), overflow: 'hidden', flex: '0 0 auto' }}><span style={{ display: 'block', height: '100%', width: `${Math.round((p.fertig / p.gesamt) * 100)}%`, background: TIEF.verlauf(LEUCHT.gut) }} /></span>}
            <span style={{ color: p.ueberfaellig ? LEUCHT.kritisch : C.inkLeise, fontSize: TYP.bedien, fontVariantNumeric: 'tabular-nums', minWidth: 54, textAlign: 'right' }}>{p.ueberfaellig ? `${p.ueberfaellig} überf.` : `${p.offen} offen`}</span>
          </button>
        ))}
        {!s.projekte.length && <span style={{ fontSize: TYP.bedien, color: C.inkLeise, paddingTop: 4 }}>Noch kein Projekt.</span>}
        {s.projekte.length > projekte.length && <button onClick={() => gehe({ ansicht: 'space', s: s.space.id })} style={{ background: 'none', border: 'none', color: C.inkLeise, cursor: 'pointer', fontSize: TYP.bedien, textAlign: 'left', padding: '6px 0', fontFamily: SCHRIFT.text }}>+ {s.projekte.length - projekte.length} weitere Projekte ›</button>}
        {!s.space.archiv && <button onClick={() => setNeu(true)} className="fassbar" style={{ background: 'none', border: 'none', borderTop: `1px solid ${hauch(.05)}`, color: C.aktiv, cursor: 'pointer', fontSize: TYP.bedien, fontWeight: 600, textAlign: 'left', padding: '10px 0 2px', minHeight: 44, fontFamily: SCHRIFT.text }}>+ Projekt in {s.space.label}</button>}
      </div>
      {neu && <NeuesProjektDialog space={s.space} onZu={() => setNeu(false)} onAngelegt={id => gehe({ ansicht: 'space', s: s.space.id, p: id })} />}
    </Karte>
  );
}

export function AufgabenUeberblick({ state, dispatch, spaces, ich, heute, gehe, nur, personen = [] }: {
  state: TasksState; dispatch: Dispatch<AufgabenAktion>; spaces: readonly AufgabenSpace[]; ich: string; heute: string; gehe: Gehe;
  /** Personen des Haushalts — „Wer hat was“ je Firma (24.12.). */
  personen?: readonly Person[];
  /** Seitenleiste „Business“: nur Firmen und Mandanten. */
  nur?: 'privat' | 'business';
}) {
  const [kachel, setKachel] = useState<KachelArt | null>(null);
  const aktiveSpaces = spaces.filter(s => !s.archiv && (!nur || s.bereich === nur));
  const ids = new Set(aktiveSpaces.map(s => s.id));
  const tasks = useMemo(() => state.tasks.filter(t => ids.has(t.spaceId ?? '')), [state.tasks, ids.size]); // eslint-disable-line react-hooks/exhaustive-deps
  const staende = useMemo(() => spaceStaende(state, aktiveSpaces, heute), [state, aktiveSpaces.length, heute]); // eslint-disable-line react-hooks/exhaustive-deps
  // „Wartet auf Freigabe“ = Mannis Stapel (Paket C4, `manniAufgaben(state).wartet`) — ein Klick öffnet die Sicht „Manni“.
  const zahl = (k: KachelArt) => (k === 'freigabe' ? manniAufgaben({ tasks }).wartet.length : kachelAufgaben(tasks, k, ich, heute).length);
  const liste = kachel ? kachelAufgaben(tasks, kachel, ich, heute) : [];
  const gruppe = (art: AufgabenSpace['art']) => staende.filter(s => s.space.art === art);
  const handlung = useHandlung(dispatch, state.statusEigen);
  const zeile = (t: Task) => (
    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '6px 0', borderBottom: `1px solid ${hauch(.05)}` }}>
      <HakenZiel an={false} onChange={() => handlung.erledigen(t)} farbe={prioFarbe(t.priority)} label={t.title} />
      <PrioZeichen p={t.priority} />
      <button onClick={() => gehe({ ansicht: 'space', s: t.spaceId, a: t.id })} className="fassbar" style={{ flex: 1, minWidth: 0, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: '2px 0', display: 'grid', gap: 1, fontFamily: SCHRIFT.text }}>
        <span style={{ color: C.ink, fontSize: 14, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.title}</span>
        <span style={{ color: C.inkLeise, fontSize: TYP.bedien, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{spaceLabel(spaces, t.spaceId)} › {projektTitel(state, t.projectId)}</span>
      </button>
      {t.sichtbarkeit === 'nur-ich' && <NurIchZeichen />}
      {wartetNoch(t, tasks) && <span title="wartet noch auf eine andere Aufgabe" style={{ fontSize: TYP.bedien, color: LEUCHT.achtung }}>wartet</span>}
      {t.dueDate && <span style={{ fontSize: TYP.bedien, fontVariantNumeric: 'tabular-nums', color: t.dueDate < heute && !wartetNoch(t, tasks) ? LEUCHT.kritisch : t.dueDate === heute ? LEUCHT.achtung : C.inkLeise }} aria-label={t.dueDate < heute && !wartetNoch(t, tasks) ? `überfällig seit ${tagKurz(t.dueDate)}` : undefined}>{t.dueDate < heute && !wartetNoch(t, tasks) ? '! ' : ''}{tagKurz(t.dueDate)}</span>}
    </div>
  );
  // Anpassbar (30.10., Kevin: „den Überblick selber anpassen“): Fläche je Sicht der Seitenleiste (alle · nur Privat · nur Business) — Standard = der
  // bisherige Aufbau untereinander. Die Zahlen-Kacheln und ihre aufgeklappte Liste bleiben EINE Karte (die Liste gehört zur gewählten Zahl).
  const gruppeInhalt = (art: 'privat' | 'firma' | 'mandant') => {
    const l = gruppe(art);
    if (!l.length && art !== 'mandant') return null;
    if (art === 'mandant' && nur === 'privat') return null;
    return (
      <section>
        {art !== 'privat' && <div style={{ ...mikro, margin: '0 2px 8px' }}>{art === 'firma' ? 'Firmen' : 'Mandanten'}</div>}
        {l.length ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
            {l.map((s, i) => <SpaceKarte key={s.space.id} s={s} i={i + 2} gehe={gehe} tasks={state.tasks} heute={heute} personen={personen} ich={ich} />)}
          </div>
        ) : <Karte i={2}><Leer>Kein aktives Mandat — jede CRM-Firma mit aktivem Mandat bekommt hier automatisch einen Space.</Leer></Karte>}
      </section>
    );
  };
  return (
    <>
    {/* Antwort zuerst (18.12., Vision-Stil): EINE Zahl „Heute dran“, höchstens drei Handgriffe — lib/aufgaben/antwort-kopf.ts. */}
    <div style={{ marginBottom: 16 }}><AufgabenKopf tasks={tasks} ich={ich} heute={heute} bereich={nur} /></div>
    <Flaeche seite={nur ? `aufgaben-ueberblick-${nur}` : 'aufgaben-ueberblick'}>
      {/* Überblick „Für dich“ (04.10. abends): Ist der letzten 3 Monate → heute → Prognose aus echten Daten; serverseitig gefiltert (FlussKarte, /api/fluss). */}
      {flussInInstanz() && <Kachel id="fluss" titel="Für dich" breite={6}><FlussKarte bereich="aufgaben" space={nur ?? null} farbe={LEUCHT.planung} /></Kachel>}
      <Kachel id="zahlen" titel="Auf einen Blick" breite={6}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
        {KACHELN.map((k, i) => {
          const an = kachel === k.id;
          const n = zahl(k.id);
          return (
            <button key={k.id} onClick={() => (k.id === 'freigabe' ? gehe({ ansicht: 'ueberblick', darstellung: 'zoe' }) : setKachel(an ? null : k.id))} aria-pressed={an} className="karte os-auf fassbar"
              style={{ ['--i' as string]: i, textAlign: 'left', cursor: 'pointer', padding: '14px 16px', border: `1px solid ${an ? `${k.farbe}88` : hauch(.06)}`, background: an ? TIEF.flaeche(k.farbe) : undefined, fontFamily: SCHRIFT.text }}>
              <div style={mikro}>{k.label}</div>
              <div style={{ fontFamily: SCHRIFT.display, fontSize: TYP.zahl, fontWeight: 700, color: n ? k.farbe : C.inkLeise, fontVariantNumeric: 'tabular-nums', marginTop: 4 }}>{n}</div>
            </button>
          );
        })}
      </div>
      {kachel && (
        <Karte i={1}>
          <div style={{ ...mikro, marginBottom: 6 }}>{KACHELN.find(k => k.id === kachel)!.label}</div>
          {liste.slice(0, 30).map(zeile)}
          {liste.length > 30 && <div style={{ fontSize: TYP.bedien, color: C.inkLeise, paddingTop: 6 }}>… und {liste.length - 30} weitere.</div>}
          {!liste.length && <Leer>{KACHELN.find(k => k.id === kachel)!.leer}</Leer>}
        </Karte>
      )}
      </Kachel>
      <Kachel id="privat" titel="Privat" breite={6}>{gruppeInhalt('privat')}</Kachel>
      <Kachel id="firmen" titel="Firmen" breite={6}>{gruppeInhalt('firma')}</Kachel>
      <Kachel id="mandanten" titel="Mandanten" breite={6}>{gruppeInhalt('mandant')}</Kachel>
    </Flaeche>
    </>
  );
}

export function AufgabenArchiv({ state, dispatch, spaces, heute, gehe }: { state: TasksState; dispatch: Dispatch<AufgabenAktion>; spaces: readonly AufgabenSpace[]; heute: string; gehe: Gehe }) {
  const archiv = spaces.filter(s => s.archiv);
  const staende = spaceStaende(state, archiv, heute);
  const projekte = state.projects.filter(p => p.archived || p.status === 'abgeschlossen').sort((a, b) => a.title.localeCompare(b.title, 'de'));
  return (
    <>
      <div style={{ ...mikro, margin: '0 2px 8px' }}>Mandanten ohne aktives Mandat</div>
      {staende.length ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
          {staende.map((s, i) => <SpaceKarte key={s.space.id} s={s} i={i + 1} gehe={gehe} />)}
        </div>
      ) : <Karte i={1}><Leer>Kein Mandant im Archiv.</Leer></Karte>}
      <div style={{ ...mikro, margin: '18px 2px 8px' }}>Abgeschlossene und archivierte Projekte</div>
      <Karte i={2}>
        {projekte.map(p => (
          <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', borderBottom: `1px solid ${hauch(.05)}`, flexWrap: 'wrap' }}>
            <Punkt farbe={p.color} />
            <button onClick={() => gehe({ ansicht: 'space', s: p.spaceId, p: p.id })} className="fassbar" style={{ background: 'none', border: 'none', color: C.ink, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: 14, padding: 0, textAlign: 'left' }}>{p.title}</button>
            <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>{spaceLabel(spaces, p.spaceId)} · {p.archived ? 'archiviert' : 'abgeschlossen'}</span>
            <button onClick={() => dispatch({ type: 'UPDATE_PROJECT', payload: { id: p.id, archived: false, status: 'aktiv' } })} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: C.aktiv, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien }}>wieder aktiv</button>
          </div>
        ))}
        {!projekte.length && <Leer>Kein Projekt im Archiv.</Leer>}
      </Karte>
      <EinzelArchiv spaces={spaces} />
      <NeustartArchiv spaces={spaces} />
      <Papierkorb spaces={spaces} />
      {/* Export (29.09., #81): alles, was du sehen darfst, als eine JSON-Datei (Umzug, Auskunft). Kein Seitenwechsel — ein Download. */}
      <div style={{ margin: '14px 2px 0', fontSize: TYP.bedien, color: C.inkLeise }}>
        <a href="/api/aufgaben/export" download style={{ color: C.aktiv, textDecoration: 'none' }}>Alle Aufgaben exportieren (JSON)</a>
        {' '}— Spaces, Projekte, Listen, Aufgaben, Serien, Abhängigkeiten, Kommentare und die Dateiliste.
      </div>
    </>
  );
}
