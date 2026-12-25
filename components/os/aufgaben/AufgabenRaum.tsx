'use client';
// ─── MAKE OS — Aufgaben wie Monday/ClickUp (28.09. abends, Kevin + Malin; Vertiefung 28.09. spät) ───
// Navigation wie in der Markttraktion (Kevin ~22:30): Start ist der Überblick (Kacheln + Karten je Privat/Firma/
// Mandant), oben die Leiste Überblick · Privat · Firmen ▾ · Mandanten ▾ · Archiv, im Space die Brotkrumen
// Space ▾ › Projekt ▾ › Liste ▾. Ein Projekt öffnet seine Projektseite (Reiter Aufgaben · Notizen · Dateien ·
// Felder · Verlauf). Ebenen seit 06.10. (Malins Bauplan-Karte): Projekt › Liste › Aufgabe › Unteraufgabe; ohne Liste/Projekt
// „Sonstige“. „+ Projekt“ öffnet EINEN Dialog (Name, Farbe, optional Vorlage — NeuesProjekt.tsx); alte Links mit `&g=` (Gruppe)
// bzw. `&l=` einer Liste, die eine Aufgabe wurde, leitet `alteAdresseUmleiten` weiter.
// Jeder Zustand steht in der Adresse (lib/aufgaben/adresse.ts, `WEG.aufgaben`) — alte Links (?offen=, ?r=, ?space=)
// gelten weiter. Regeln rein in lib/aufgaben/*; Schreiben über den Aufgaben-Kontext (Einzeländerungen mit Stand).
// Andere Pakete hängen sich mit wenigen Zeilen ein: Dateien (C2) über ProjektDateien, Wiederkehrend/Vorlagen (C3),
// Manni-Stapel (C4, Kachel „Wartet auf Freigabe“), weitere Ansichten (C5, `ansicht=`).
// Paket T2 (29.09.): Filter „Alle · Meine · Beteiligt“, Suchfeld (Titel + Beschreibung, `suchPasst`, #58), Rückfragen und
// „Rückgängig“ über den HandlungProvider, Fokus zurück auf die Zeile nach dem Schließen (#89), Hinweis bei toten Links (#45).
// Werkzeug (22.10. abends, lib/make-one/werkzeuge.ts `AUFGABEN_WERKZEUG`): die frühere Leiste Überblick · Privat · Firmen ▾ · Mandanten ▾ · Archiv ist das Menü
// links (Überblick · Spaces · Zeitstrahl · Automationen & Head · Archiv & Papierkorb) — keine doppelte Navigation. Die Seite legt ihre Spaces als Liste
// `aufgaben-spaces` ab (Kennung, Name, Bereich, Archiv, offen; components/os/werkzeug/listen.ts). Projekt › Liste › Aufgabe bleiben als Brotkrumen in der Seite.

import { hauch } from '@/lib/make-one/hauch';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FARBE as C, TYP, SCHRIFT } from '@/lib/make-one/design';
import { Seite, Karte, Spalten, Spalte, Segmente, Leer, feld, useBreit } from '../ui';
import { Wahl, type WahlEintrag } from '../crm/Wahl';
import { nachOben } from '../Verlauf';
import { useTasks } from '@/context/TasksContext';
import { useSpace } from '@/hooks/useSpace';
import { localDay } from '@/lib/zeit';
import { baum, passtFilter, statusListe, bereichVonSpace, wohinVorgabe, FILTER_STANDARD, sonstigeProjektId, istSonstigeProjekt, type AufgabenFilter, type FaelligFilter } from '@/lib/aufgaben/struktur';
import { adresseLesen, aufgabenLink, alteAdresseUmleiten, type AufgabenAdresse } from '@/lib/aufgaben/adresse';
import type { Task } from '@/types/tasks';
import { Seil } from '../seil/Seil';
import { SchnellAnlegen } from './SchnellAnlegen';
import { AufgabeDetail } from './AufgabeDetail';
import { StatusVerwalten } from './StatusVerwalten';
import { StatusBoard } from './StatusBoard';
import { AnsichtTabelle } from './AnsichtTabelle';
import { AnsichtKalender } from './AnsichtKalender';
import { BaumAnsicht, leiseKnopf } from './BaumAnsicht';
import { ProjektSeite } from './ProjektSeite';
import { Brotkrumen, MandantKopf } from './Navigation';
import { useWerkzeugListe } from '../werkzeug/listen';
import { BereichAutomationen } from '../werkzeug/BereichAutomationen';
import { AUFGABEN_SPACES, AUFGABEN_WERKZEUG } from '@/lib/make-one/werkzeuge';
import { AufgabenUeberblick, AufgabenArchiv } from './Ueberblick';
import { VorlagenKnopf } from './VorlagenDialog';
import { ManniAufgabenSicht } from './ManniAufgabe';
import { NeuAnfangenKnopf } from './NeuAnfangen';
import { HandlungProvider } from './Handlung';
import { AuswahlProvider, AuswahlSteuerung } from './Auswahl';
import { suchPasst } from '@/lib/text/such-norm';
import { kette, nachIdKarte, kinderKarte, nachfahren } from '@/lib/aufgaben/ebenen';
import { imArchiv } from '@/lib/aufgaben/neustart';
import { spacesOderFest, usePersonen, useIch } from './hilfe';
import { NeuesProjektDialog } from './NeuesProjekt';
import { FirmenLage } from './FirmenLage';
import { KalenderAufgabenSchalter } from '../KalenderAufgabenSchalter';
import { kalenderLink } from '@/lib/kalender/modus';
import { assistentName } from '@/lib/make-one/assistent';

const RAUM_MERKER = 'make-aufgaben-raum';
const FILTER_MERKER = 'make-aufgaben-filter';
const lies = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const merke = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* egal */ } };
const LEER: ReadonlySet<string> = new Set();
const FAELLIG: { id: FaelligFilter; label: string }[] = [{ id: 'alle', label: 'Jederzeit' }, { id: 'ueberfaellig', label: 'Überfällig' }, { id: 'heute', label: 'Bis heute' }, { id: 'woche', label: '7 Tage' }, { id: 'ohne', label: 'Ohne Datum' }];


export function AufgabenRaum() {
  const { state, voll, dispatch, spaces: rohSpaces, ready } = useTasks();
  const [suche, setSuche] = useState('');
  const spaces = spacesOderFest(rohSpaces);
  const params = useSearchParams();
  const router = useRouter();
  const adresse = adresseLesen(params);
  const { space: bereichGemerkt, setzen: bereichSetzen } = useSpace();
  const breit = useBreit();
  const personen = usePersonen();
  const ich = useIch();
  const heute = localDay();

  const [filter, setFilterRoh] = useState<AufgabenFilter>(FILTER_STANDARD);
  const [raumGemerkt, setRaumGemerkt] = useState<string | null>(null);
  const [statusZeigen, setStatusZeigen] = useState(false);
  const [neuProjekt, setNeuProjekt] = useState(false);

  useEffect(() => {
    try { const f = JSON.parse(lies(FILTER_MERKER) ?? 'null') as Partial<AufgabenFilter> | null; if (f) setFilterRoh({ ...FILTER_STANDARD, ...f }); } catch { /* egal */ }
    setRaumGemerkt(lies(RAUM_MERKER));
  }, []);
  // Konflikte, Ablehnungen und „wird erneut versucht“ zeigt seit 29.09. der globale Speicher-Hinweis (TasksProvider) —
  // überall gleich, mit „Deine Fassung“ (übernehmen/kopieren) statt eines Hinweises, der die eigene Eingabe verwirft.
  const setFilter = (f: Partial<AufgabenFilter>) => setFilterRoh(alt => { const n = { ...alt, ...f }; merke(FILTER_MERKER, JSON.stringify({ wer: n.wer, status: n.status, faellig: n.faellig })); return n; });

  // ── Wohin: ein neuer Ort = neuer Eintrag im Verlauf (Zurück führt zurück), Gleichrangiges tauscht nur ──
  const aktuell = aufgabenLink(adresse);
  const gehe = useCallback((z: Partial<AufgabenAdresse>, wie: 'push' | 'replace' = 'push') => {
    const ziel = aufgabenLink({ bereich: adresse.bereich, ...(z.ansicht === 'space' || (!z.ansicht && z.s) ? { darstellung: adresse.darstellung } : {}), ...z });
    if (ziel === aktuell) return;
    router[wie](ziel, { scroll: false });
    if (wie === 'push' && (z.ansicht !== adresse.ansicht || z.s !== adresse.s || z.p !== adresse.p)) nachOben();
  }, [router, aktuell, adresse.bereich, adresse.darstellung, adresse.ansicht, adresse.s, adresse.p]);

  const offenId = adresse.a ?? null;
  const offen = offenId ? state.tasks.find(t => t.id === offenId) : undefined;
  // Alter Link (?offen=<Aufgabe> ohne Space) → in den Space der Aufgabe (ersetzt den Eintrag).
  useEffect(() => {
    if (adresse.ansicht !== 'space' && offen?.spaceId) router.replace(aufgabenLink({ ansicht: 'space', s: offen.spaceId, a: offen.id, darstellung: adresse.darstellung }), { scroll: false });
  }, [adresse.ansicht, offen?.spaceId, offen?.id, adresse.darstellung, router]);
  const setOffen = (id: string | null) => gehe({ ...adresse, a: id ?? undefined }, offenId && id ? 'replace' : id ? 'push' : 'replace');
  // Schließen: Fokus zurück auf die Zeile, die das Detail geöffnet hat (#89).
  const schliessen = () => {
    const war = offenId;
    setOffen(null);
    if (war) setTimeout(() => document.getElementById(`oeffnen-${war}`)?.focus(), 80);
  };
  // Alte Links (06.10., Umbau v3): Gruppe → ihre Liste; Liste, die eine Aufgabe wurde → die Aufgabe (ersetzt den Eintrag).
  useEffect(() => {
    if (!ready) return;
    const neu = alteAdresseUmleiten(adresse, state);
    if (neu) router.replace(aufgabenLink(neu), { scroll: false });
  }, [ready, adresse.g, adresse.l, state.listen, state.tasks]); // eslint-disable-line react-hooks/exhaustive-deps
  // Toter Link (#45): Aufgabe gelöscht, im Papierkorb oder archiviert → Hinweis statt stillem Überblick.
  const tot = ready && offenId && !offen ? (() => {
    const v = voll.tasks.find(t => t.id === offenId);
    if (!v) return 'weg' as const;
    if (v.geloeschtAm) return 'papierkorb' as const;
    if (imArchiv(v) || voll.projects.some(p => p.id === v.projectId && imArchiv(p))) return 'archiv' as const;
    return 'unsichtbar' as const;
  })() : null;
  // Am Handy steht das Detail über dem Baum — beim Öffnen dorthin springen.
  useEffect(() => {
    if (!offenId || breit) return;
    const t = setTimeout(() => document.getElementById(`aufgabe-${offenId}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [offenId, breit]);

  // ── Space ──
  const raumId = adresse.ansicht === 'space' && adresse.s ? adresse.s : null;
  const raum = raumId ? spaces.find(s => s.id === raumId) ?? { id: raumId, label: 'Mandant', bereich: 'business' as const, art: 'mandant' as const, farbe: C.inkDim, archiv: true } : null;
  useEffect(() => {
    if (!raumId) return;
    const b = bereichVonSpace(raumId);
    if (b !== bereichGemerkt) bereichSetzen(b);
    merke(RAUM_MERKER, raumId); setRaumGemerkt(raumId);
  }, [raumId]); // eslint-disable-line react-hooks/exhaustive-deps
  // Ein Privat-Space, den der Server nicht liefert (Konto „nur Business“, 09.10., E4 — z. B. ein alter Link): zurück zum Überblick statt
  // eines leeren Raums, in dem jedes Anlegen abgelehnt würde.
  const raumVerborgen = ready && !!raumId && rohSpaces.length > 0 && !spaces.some(s => s.id === raumId) && bereichVonSpace(raumId) === 'privat';
  useEffect(() => {
    if (raumVerborgen) router.replace(aufgabenLink({ ansicht: 'ueberblick' }), { scroll: false });
  }, [raumVerborgen, router]);
  const projektId = raumId && adresse.p && (state.projects.some(p => p.id === adresse.p) || adresse.p === sonstigeProjektId(raumId)) ? adresse.p : null;

  const offenJe = useMemo(() => {
    const m = new Map<string, number>();
    for (const t of state.tasks) if (!t.parentId && t.status !== 'done' && t.spaceId) m.set(t.spaceId, (m.get(t.spaceId) ?? 0) + 1);
    return m;
  }, [state.tasks]);
  // Die Spaces für das Werkzeug-Menü (22.10. abends): nur Kennung, Name, Bereich, Archiv und die Zahl offener Aufgaben — welche dort stehen (Bereich der Wahl,
  // nur laufende Mandanten), sagt die Regel `aufgabenSpaceImMenue`.
  useWerkzeugListe(AUFGABEN_SPACES, spaces.map(x => ({ id: x.id, label: x.label, bereich: x.bereich, ...(x.archiv ? { archiv: true } : {}), ...(offenJe.get(x.id) ? { zahl: offenJe.get(x.id) } : {}) })));

  const zeigen = (t: Task) => passtFilter(t, { ...filter, ich }, heute) && (!suche.trim() || suchPasst([t.title, t.description], suche));
  const standard = filter.wer === 'alle' && filter.person === undefined && filter.faellig === 'alle' && (filter.status === 'offen' || filter.status === 'alle') && !suche.trim();
  const projekteBaum = useMemo(() => (raumId ? baum(state, raumId, zeigen, standard) : []), [state, raumId, filter, ich, heute, suche]); // eslint-disable-line react-hooks/exhaustive-deps
  const baumProjekt = projektId ? projekteBaum.find(p => p.id === projektId) : undefined;
  const imRaum = raumId ? state.tasks.filter(t => t.spaceId === raumId && zeigen(t) && (!projektId || t.projectId === projektId || (istSonstigeProjekt(projektId) && !state.projects.some(p => p.id === t.projectId && p.spaceId === raumId)))) : [];
  const statusWahl: WahlEintrag<string>[] = [{ id: 'offen', label: 'Nicht erledigt' }, { id: 'alle', label: 'Alle' }, ...statusListe(raumId ?? undefined, state.statusEigen ?? []).map(s => ({ id: s.id, label: s.label, punkt: s.farbe }))];
  const darstellung = adresse.darstellung === 'board' || adresse.darstellung === 'tabelle' || adresse.darstellung === 'kalender' || adresse.darstellung === 'zoe' || adresse.darstellung === 'zeitstrahl' ? adresse.darstellung : 'liste';
  // Zeitstrahl (Seil, 07.10.): bis 08.10. nur im alten Bau /os/aufgaben/board — jetzt eine Darstellung des Überblicks (`ansicht=zeitstrahl`).
  const seilSchluessel = useMemo(() => state.tasks.map(t => `${t.id}:${t.status}:${t.dueDate ?? ''}:${t.zielId ?? ''}:${(t.abhaengigVon ?? []).join(',')}`).join('|'), [state.tasks]);
  const manniSicht = <ManniAufgabenSicht state={state} personen={personen} ich={ich} offenId={offenId} onOeffnen={id => setOffen(offenId === id ? null : id)} />;
  const board = darstellung === 'board';
  // Tabelle/Kalender (C5): Kontext = Space bzw. Projekt, dazu die Liste aus der Adresse.
  const imKontext = imRaum.filter(t => !adresse.l || t.listeId === adresse.l);
  // Tastatur + Massenbearbeitung (25.12., Auswahl.tsx): in Liste und Tabelle. Die Auswahl gilt nur für das, was die Ansicht zeigt.
  const zeilenBox = useRef<HTMLDivElement>(null);
  const mitAuswahl = !!raum && (darstellung === 'liste' || darstellung === 'tabelle');
  // Liste: was der Baum zeigt — Hauptaufgaben des Filters samt ALLER Unteraufgaben (die Zeilen klappen sie ungefiltert auf); Tabelle: ihre Zeilen.
  const imBaum = useMemo(() => {
    const ps = projektId ? (baumProjekt ? [baumProjekt] : []) : projekteBaum;
    const ids: string[] = [];
    const kinder = kinderKarte(state.tasks);
    for (const p of ps) for (const l of p.listen) {
      if (projektId && adresse.l && l.id !== adresse.l) continue;
      for (const x of l.aufgaben) { ids.push(x.task.id); for (const u of nachfahren(x.task.id, kinder)) ids.push(u.id); }
    }
    return ids;
  }, [projekteBaum, baumProjekt, projektId, adresse.l, state.tasks]);
  const sichtbarSchluessel = (darstellung === 'tabelle' ? imKontext.map(t => t.id) : imBaum).join('|');
  const sichtbar = useMemo(() => new Set(sichtbarSchluessel ? sichtbarSchluessel.split('|') : []), [sichtbarSchluessel]);

  const detail = (t: Task) => (
    <AufgabeDetail task={t} state={state} dispatch={dispatch} spaces={spaces} personen={personen} ich={ich} onSchliessen={schliessen} onOeffnen={id => setOffen(id)} />
  );

  const vorbelegt = raumId
    ? { spaceId: raumId, ...(projektId ? { projectId: projektId } : {}), ...(projektId && adresse.l ? { listeId: adresse.l } : {}) }
    // B16 (14.10.): der AKTIVE Bereich (Adresse, sonst die Wahl im Kopf) entscheidet — gemerkter Raum nur, wenn er zu ihm gehört (die
    // Selbstständigkeit steht im Privat-Bereich); ohne Privat-Space (Konto „nur Business“) immer Business. Regel: `wohinVorgabe`.
    : { spaceId: wohinVorgabe(spaces, adresse.bereich ?? bereichGemerkt, raumGemerkt) };

  const filterZeile = raum && (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', margin: '0 0 12px' }}>
      <Segmente liste={[{ id: 'alle', label: 'Alle' }, { id: 'meine', label: 'Meine' }, { id: 'beteiligt', label: 'Beteiligt' }]} aktiv={filter.wer} onWahl={w => setFilter({ wer: w })} />
      <input type="search" value={suche} onChange={e => setSuche(e.target.value)} aria-label="Aufgaben durchsuchen" placeholder="Suchen …"
        style={{ ...feld, fontSize: TYP.bedien, padding: '7px 12px', width: 180, minHeight: 36 }} />
      <Wahl klein label="Status" liste={statusWahl} wert={filter.status} onWahl={s => setFilter({ status: s })} />
      <Wahl klein label="Fällig" liste={FAELLIG} wert={filter.faellig} onWahl={f => setFilter({ faellig: f })} />
      {filter.person !== undefined && (
        <button type="button" onClick={() => setFilter({ person: undefined })} className="fassbar" aria-label="Filter Zuständig entfernen"
          style={{ ...leiseKnopf, color: C.aktiv, border: `1px solid ${C.aktiv}55`, borderRadius: 999, padding: '4px 12px' }}>
          Zuständig: {filter.person === '' ? 'ohne' : personen.find(p => p.speicher === filter.person)?.name ?? filter.person} ×
        </button>
      )}
      <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: 4, alignItems: 'center', flexWrap: 'wrap' }}>
        {projektId && <button onClick={() => gehe({ ansicht: 'space', s: raum.id })} style={leiseKnopf}>‹ alle Projekte</button>}
        {!raum.archiv && <button onClick={() => setNeuProjekt(true)} style={{ ...leiseKnopf, color: C.aktiv }}>+ Projekt</button>}
        {!raum.archiv && <VorlagenKnopf spaceId={raum.id} projektId={projektId && !istSonstigeProjekt(projektId) ? projektId : undefined} />}
        <button onClick={() => setStatusZeigen(z => !z)} style={leiseKnopf}>{statusZeigen ? 'Status schließen' : 'Status verwalten'}</button>
      </span>
      {neuProjekt && <NeuesProjektDialog space={raum} onZu={() => setNeuProjekt(false)} onAngelegt={id => gehe({ ansicht: 'space', s: raum.id, p: id })} />}
    </div>
  );

  const inhalt = raum && (board
    ? <StatusBoard state={state} dispatch={dispatch} spaceId={raum.id} aufgaben={imRaum} personen={personen} heute={heute} offenId={offenId} onOeffnen={id => setOffen(offenId === id ? null : id)} />
    : darstellung === 'tabelle'
      ? <AnsichtTabelle state={state} dispatch={dispatch} spaceId={raum.id} aufgaben={imKontext} personen={personen} heute={heute} ich={ich} offenId={offenId} onOeffnen={id => setOffen(offenId === id ? null : id)} />
    : darstellung === 'zoe'
      ? manniSicht
    : darstellung === 'kalender'
      ? <AnsichtKalender state={state} dispatch={dispatch} aufgaben={imKontext} offenId={offenId} onOeffnen={id => setOffen(offenId === id ? null : id)} />
    : projektId
      ? <ProjektSeite projektId={projektId} baumProjekt={baumProjekt} state={state} dispatch={dispatch} space={raum} adresse={adresse} gehe={gehe} breit={breit} personen={personen} heute={heute} offenId={offenId} onOeffnen={setOffen} />
      : <>
          <BaumAnsicht projekte={projekteBaum} state={state} dispatch={dispatch} raumId={raum.id} offenId={offenId} onOeffnen={setOffen} onProjekt={id => gehe({ ansicht: 'space', s: raum.id, p: id })} breit={breit} personen={personen} heute={heute} />
          {ready && (!projekteBaum.length || projekteBaum.every(p => p.virtuell && p.listen.every(l => !l.aufgaben.length))) && (
            <Karte i={2}><Leer>{!standard ? 'Nichts passt zum Filter.' : `Noch nichts in ${raum.label}. Oben eine Aufgabe tippen — oder „+ Projekt“ (z. B. Launch) mit Listen wie Marketing, Sales, Operations.`}</Leer></Karte>
          )}
        </>);

  // Darstellung (Liste · Board · Tabelle · Kalender · Manni): am Rechner im Kopf, am Handy als eigene wischbare Zeile im Inhalt (Standard: breite Umschalter nicht im Kopf).
  const darstellungWahl = <Segmente liste={[{ id: 'liste', label: 'Liste' }, { id: 'board', label: 'Board' }, { id: 'tabelle', label: 'Tabelle' }, { id: 'kalender', label: 'Kalender' }, { id: 'zoe', label: assistentName() }]} aktiv={darstellung} onWahl={a => gehe({ ...adresse, darstellung: a === 'liste' ? undefined : a }, 'replace')} />;
  // Der Zeitstrahl ist seit 22.10. abends ein Punkt im Werkzeug-Menü — hier bleibt nur „Neu anfangen …“.
  const nebenWege = <>{!raum && adresse.ansicht !== 'automationen' && <NeuAnfangenKnopf klein />}</>;
  const titel = raum ? `Aufgaben · ${raum.label}` : adresse.ansicht === 'archiv' ? 'Aufgaben · Archiv' : adresse.ansicht === 'automationen' ? 'Aufgaben · Automationen & Head' : 'Aufgaben';
  const treffer = adresse.ansicht === 'ueberblick' && suche.trim() ? state.tasks.filter(t => suchPasst([t.title, t.description], suche)).slice(0, 40) : [];
  return (
    <HandlungProvider>
    <AuswahlProvider schluessel={`${raumId ?? ''}|${projektId ?? ''}|${darstellung}|${adresse.l ?? ''}`} sichtbar={mitAuswahl ? sichtbar : LEER}>
    <Seite titel={titel} rechts={
      <span style={{ display: 'inline-flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        {/* Umschalter Kalender | Aufgaben (29.09., K5): springt mit Space/Projekt/Filter in den Kalender. */}
        <KalenderAufgabenSchalter aktiv="aufgaben" aufgaben={{ href: aktuell }}
          kalender={{ href: kalenderLink({ ...(raumId ? { space: bereichVonSpace(raumId), as: raumId } : {}), ...(projektId ? { ap: projektId } : {}), ...(filter.wer !== 'alle' ? { wer: filter.wer } : {}) }) }} />
        {raum && <span className="ui-nur-breit">{darstellungWahl}</span>}
        <span className="ui-nur-breit"><span style={{ display: 'inline-flex', gap: 10, alignItems: 'center' }}>{nebenWege}</span></span>
      </span>
    }>
      <div className="ui-nur-schmal">
        <div style={{ display: 'grid', gap: 8 }}>
          {raum && darstellungWahl}
          <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>{nebenWege}</div>
        </div>
      </div>
      {adresse.ansicht !== 'automationen' && <SchnellAnlegen state={state} dispatch={dispatch} spaces={spaces} vorbelegt={vorbelegt} />}

      {!ready && <Karte i={1}><Leer>lade …</Leer></Karte>}
      {tot && (
        <Karte i={1}>
          <div role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', fontSize: TYP.bedien, color: C.inkDim }}>
            <span>{tot === 'papierkorb' ? 'Diese Aufgabe liegt im Papierkorb.' : tot === 'archiv' ? 'Diese Aufgabe ist archiviert — unter Aufgaben › Archiv zurückzuholen.' : tot === 'unsichtbar' ? 'Diese Aufgabe ist hier nicht sichtbar.' : 'Diese Aufgabe gibt es nicht mehr.'}</span>
            {(tot === 'papierkorb' || tot === 'archiv') && <button onClick={() => gehe({ ansicht: 'archiv' })} style={{ ...leiseKnopf, color: C.aktiv }}>Zum Archiv ›</button>}
            <button onClick={() => setOffen(null)} style={{ ...leiseKnopf, marginLeft: 'auto' }}>schließen</button>
          </div>
        </Karte>
      )}
      {ready && adresse.ansicht === 'ueberblick' && darstellung !== 'zoe' && darstellung !== 'zeitstrahl' && (
        <div style={{ margin: '0 0 12px' }}>
          <input type="search" value={suche} onChange={e => setSuche(e.target.value)} aria-label="In allen Aufgaben suchen" placeholder="In allen Aufgaben suchen …"
            style={{ ...feld, fontSize: TYP.bedien, padding: '9px 12px' }} />
          {suche.trim() && (
            <Karte i={1} style={{ marginTop: 8 }}>
              {treffer.map(t => (
                <button key={t.id} id={`oeffnen-${t.id}`} onClick={() => gehe({ ansicht: 'space', s: t.spaceId, a: t.id })} className="fassbar"
                  style={{ display: 'flex', width: '100%', gap: 10, alignItems: 'baseline', textAlign: 'left', background: 'none', border: 'none', borderBottom: `1px solid ${hauch(.05)}`, padding: '9px 2px', minHeight: 44, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, color: t.status === 'done' || t.status === 'cancelled' ? C.inkLeise : C.ink }}>
                  <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', textDecoration: t.status === 'done' || t.status === 'cancelled' ? 'line-through' : 'none' }}>{t.title}</span>
                  {t.parentId && <span title="Teil von" style={{ fontSize: TYP.bedien, color: C.inkLeise, minWidth: 0, maxWidth: '40%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>in {kette(t, nachIdKarte(state.tasks)).map(x => x.title).join(' › ')}</span>}
                  <span style={{ fontSize: TYP.bedien, color: C.inkLeise, whiteSpace: 'nowrap' }}>{spaces.find(x => x.id === t.spaceId)?.label ?? ''}</span>
                </button>
              ))}
              {!treffer.length && <Leer>Nichts gefunden.</Leer>}
            </Karte>
          )}
        </div>
      )}

      {ready && adresse.ansicht === 'ueberblick' && (darstellung === 'zoe'
        ? <>{offen && <div style={{ marginBottom: 14 }}>{detail(offen)}</div>}{manniSicht}</>
        : darstellung === 'zeitstrahl'
        ? <Seil ebene="aufgaben" bereich={adresse.bereich ?? bereichGemerkt} titel="Zeitstrahl · Stränge zum Ziel" i={1} schluessel={seilSchluessel} />
        // Sicht Privat · Business (10.10.): der Überblick zeigt nur den Bereich der Adresse bzw. des Kopf-Schalters — vorher zeigte Privat auch
        // Firmen, Mandanten und ihre Aufgaben (nur Business war begrenzt).
        : <AufgabenUeberblick state={state} dispatch={dispatch} spaces={spaces} ich={ich} heute={heute} gehe={gehe} personen={personen} nur={adresse.bereich ?? bereichGemerkt} />)}
      {ready && adresse.ansicht === 'archiv' && <AufgabenArchiv state={state} dispatch={dispatch} spaces={spaces} heute={heute} gehe={gehe} />}
      {/* „Automationen & Head“ (22.10. abends): Business — Head of Operations, Head-Takt und Morgenlauf (Serien); Privat — die Persönliche Assistenz. */}
      {adresse.ansicht === 'automationen' && <BereichAutomationen werkzeug={AUFGABEN_WERKZEUG} space={adresse.bereich ?? bereichGemerkt} />}

      {ready && raum && <>
        <Brotkrumen adresse={adresse} state={state} spaces={spaces} gehe={gehe} />
        {raum.art === 'mandant' && <MandantKopf space={raum} personen={personen} />}
        {/* Lage der Firma (24.12.): offen · überfällig · 7 Tage · kritisch und „Wer hat was“ — jede Kachel/Person filtert die Liste darunter. */}
        {darstellung !== 'zoe' && <FirmenLage tasks={state.tasks} spaceId={raum.id} heute={heute} personen={personen} ich={ich} filter={filter} setFilter={setFilter} />}
        {filterZeile}
        {breit ? (
          <Spalten verhaeltnis="3:2">
            <Spalte><div ref={zeilenBox} data-aufgaben-box="">{inhalt}</div></Spalte>
            <Spalte klebt>
              {offen ? detail(offen) : <Karte i={1}><Leer>Eine Aufgabe antippen — hier stehen Status, Deadline, Zuständig, Felder, „wartet auf“, Notiz, Unteraufgaben, Zeit, Dateien, Kommentare und Verlauf.</Leer></Karte>}
              {statusZeigen && <StatusVerwalten state={state} dispatch={dispatch} spaceId={raum.id} spaceLabel={raum.label} i={3} />}
            </Spalte>
          </Spalten>
        ) : (
          <>
            {offen && <div style={{ marginBottom: 12 }}>{detail(offen)}</div>}
            {statusZeigen && <StatusVerwalten state={state} dispatch={dispatch} spaceId={raum.id} spaceLabel={raum.label} />}
            <div ref={zeilenBox} data-aufgaben-box="">{inhalt}</div>
          </>
        )}
      </>}
      {mitAuswahl && raum && <AuswahlSteuerung spaceId={raum.id} personen={personen} heute={heute} offenId={offenId} onOeffnen={id => setOffen(id)} onSchliessen={schliessen} tasten box={zeilenBox} />}
    </Seite>
    </AuswahlProvider>
    </HandlungProvider>
  );
}
