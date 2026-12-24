'use client';

// ─── MAKE OS — Der Kopf über jeder Seite (Aufräumen Etappe 1, 08.10.) ───────
// Kevin (08.10.): „Die Software wirkt unaufgeräumt und überladen.“ Seitdem trägt der Kopf nur noch vier Dinge: links den
// Schalter Privat · Business (EIN Schalter, oben — die Leiste zeigt die Punkte der Wahl, Heute folgt ihm; am Handy kompakt;
// seit 09.10. ohne „Alles“, Kevin: „es gibt nur Business oder Privat“), in der Mitte die Suche (⌘K), rechts
// die Glocke und den Fokus-Knopf. Heute, Inbox und Kalender stehen in der Leiste; der Score des Bereichs (seit 21.10. nur noch zwei:
// Privat- und Business-Score) steht oben auf Heute (und unter Fokus › Wirkung). Datei hieß bis 26.09. WachstumsKopf.tsx.
// 10.10. (Entscheidung: „Den Fokus-Bereich oben rechts aufbauen“): der Fokus-Knopf öffnet die Fokus-Seite (/os/fokus — Fokus, Prioritäten,
// Zeit, Wirkung, folgt dem Schalter); läuft ein Fokus, zeigt er die Uhr und beendet ihn per Klick wie bisher (components/os/zeit/fokus-beenden.ts).

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { FARBE as C, SCHRIFT, TYP, WERKZEUG_STIL } from '@/lib/make-one/design';
import { useRueckfrage } from './ui';
import { Search, Timer, Square, Tag } from 'lucide-react';
import { useSpace } from '@/hooks/useSpace';
import { SPACE_WAHLEN, SPACE_SCHALTER, spaceVon, wechselZiel, adresseOhneAlles, type SpaceId, type SpaceWahl } from '@/lib/make-one/spaces';
import { teile } from '@/lib/zeitmessung/modell';
import { gemerkterFokus, fokusMerken, fokusAbgleichen, FOKUS_MERKER, FOKUS_EREIGNIS, type LaufenderFokus } from '@/lib/zeitmessung/fokus-laufend';
import { useTasks } from '@/context/TasksContext';
import { ZuordnungWahl, type Zuordnung } from './zeit/Zuordnung';
import { useMandate } from './zeit/useMandate';
import { fokusTitel } from '@/lib/zeitmessung/fokus-regeln';
import { Glocke } from './Glocke';
import { MissionKnopf } from './manni/MissionKnopf';
import { KlarSymbole } from './manni/KlarSymbole';
import { useMissionSichtbar } from './manni/useMission';
import { UpdateHinweis } from './UpdateHinweis';
import { useNurBusiness, useOperativ } from './useInhaber';
import { WEG } from '@/lib/wege';
import { privatSeite, NUR_BUSINESS_START } from '@/lib/zugang/privat-seite';
import { fokusBeenden, uhr, ZEIT_EREIGNIS } from './zeit/fokus-beenden';

/** Zeit-Ereignis: der Fokus-Zähler meldet einen gespeicherten Block (Zeit je Einheit/Mandat laden dann neu) — Quelle: zeit/fokus-beenden.ts. */
export { ZEIT_EREIGNIS };

/**
 * Der Schalter: zwei Knöpfe Privat · Business in ihrer Farbe — der EINE Ort, an dem der Bereich gewählt wird (Heute hat keinen
 * eigenen). Ein Klick wechselt die Wahl; steht man auf einem Punkt der Leiste mit Gegenstück im anderen Space (Inbox, Aufgaben,
 * Finanzen …), geht es dorthin, sonst zu dessen Heute; gemeinsame Seiten bleiben stehen (`wechselZiel`). „Alles“ gibt es seit
 * 09.10. nicht mehr (Kevin: „es gibt nur Business oder Privat“) — ein altes `?space=alles` schreibt der Schalter einmal auf den
 * wirksamen Space um (replace, kein Verlaufseintrag), sobald der Merker gelesen ist.
 */
function SpaceSchalter({ wahl, setzen }: { wahl: SpaceWahl; setzen: (s: SpaceWahl) => void }) {
  const router = useRouter();
  const pfad = usePathname() ?? '/os';
  const { suche, ausAdresse, bereit, wahl: wirksam } = useSpace();
  // Konto „nur Business“ (09.10., E4-Rest): kein Knopf „Privat“ — der Server liefert dort nichts aus dem Haushalt. Seit 15.10. (Abnahme 2 B8)
  // ist die Wahl dieses Kontos immer Business (`wahlVon`), und eine Seite des Privat-Bereichs (`?space=privat`, Gesundheit, Familie …) führt
  // nach Business-Heute — die Middleware leitet schon serverseitig um, hier nur der Rückfall (z. B. Stand der Middleware noch nicht frisch).
  const nurBusiness = useNurBusiness();
  // Alte Adresse `?space=alles` → der wirksame Space (für „nur Business“ immer Business) — erst, wenn Merker und Konto gelesen sind.
  useEffect(() => {
    if (!bereit || nurBusiness === null) return;
    const ziel = adresseOhneAlles(pfad, suche, nurBusiness ? 'business' : wirksam);
    if (ziel) router.replace(ziel, { scroll: false });
  }, [bereit, nurBusiness, pfad, suche, wirksam, router]);
  const wahlen = nurBusiness ? SPACE_WAHLEN.filter(id => id !== 'privat') : SPACE_WAHLEN;
  useEffect(() => {
    if (!nurBusiness) return;
    if (privatSeite(pfad, suche)) router.replace(NUR_BUSINESS_START, { scroll: false });
    else if (wahl === 'privat' && !ausAdresse) setzen('business');
  }, [nurBusiness, wahl, ausAdresse, setzen, pfad, suche, router]);
  const waehlen = (s: SpaceWahl) => {
    if (s === wahl) return;
    setzen(s);
    const ziel = wechselZiel(pfad, suche, s);
    if (ziel) router.push(ziel);
  };
  return (
    <span role="group" aria-label="Bereich wählen" className="kopf-space" style={{ display: 'inline-flex', gap: 2, padding: 3, borderRadius: 999, background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.08)', flex: '0 0 auto' }}>
      {SPACE_WAHLEN.map(id => {
        if (!wahlen.includes(id)) return null;
        const s = spaceVon(id);
        const an = id === wahl;
        return (
          <button key={id} type="button" onClick={() => waehlen(id)} aria-pressed={an} title={an ? `${s.label} ist gewählt` : `Zu ${s.label} wechseln`} className="fassbar"
            style={{ minHeight: 40, minWidth: 44, padding: '0 14px', borderRadius: 999, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 700, whiteSpace: 'nowrap',
              ...(WERKZEUG_STIL
                // Werkzeug-Stil (Graphit): Segment wie am Mac — aktive Seite hell hinterlegt, die Bereichsfarbe nur als Punkt.
                ? { border: '1px solid transparent', background: an ? 'rgba(255,255,255,.10)' : 'transparent', color: an ? C.ink : C.inkDim, display: 'inline-flex', alignItems: 'center', gap: 7 }
                : { border: `1px solid ${an ? `${s.farbe}66` : 'transparent'}`, background: an ? `${s.farbe}1F` : 'transparent', color: an ? s.farbe : C.inkDim }) }}>
            {WERKZEUG_STIL && an && <span aria-hidden style={{ width: 6, height: 6, borderRadius: '50%', background: s.farbe }} />}
            {s.label}
          </button>
        );
      })}
    </span>
  );
}

// ── Fokus-Zähler (Kevin 26.09. spät: „mit Fokus auch wieder messen“) ────────
// Startet bewusste Zeit für den Bereich, auf dem man gerade ist. Läuft über Seitenwechsel
// hinweg (localStorage, lib/zeitmessung/fokus-laufend.ts) und wird beim Stopp als Block verbucht
// (/api/state/zeit). Seit 27.09. spät: im Business lässt sich der laufende Block gleich einer
// Aufgabe oder Einheit zuordnen (Chip neben dem Zähler); das Aufgaben-Detail kann ihn starten.
// Seit 28.09. auch einem Mandat (Kevin: „Mandat an Zielen und Zeit“ — Zeit je Mandat).
/**
 * Zuordnen im Kopf (27.09. spät): ein kleiner Knopf neben dem laufenden Zähler öffnet ein Feld mit Aufgabe und Einheit —
 * zwei Chips direkt im Kopf hätten ihn überlaufen lassen. Punkt am Knopf = zugeordnet.
 */
const MENUES = '[data-wahl-menue],.wahl-hinter,[role="listbox"],[role="menu"]';
function FokusZuordnenKnopf({ wert, setzen }: { wert: Zuordnung; setzen: (z: Zuordnung) => void }) {
  const [auf, setAuf] = useState(false);
  const feldRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!auf) return;
    // Die Menüs der Chips hängen als Portal am Seitenende — ein Klick dort schließt das Feld nicht.
    const weg = (e: MouseEvent) => {
      const z = e.target as HTMLElement | null;
      if (feldRef.current?.contains(z) || z?.closest?.(MENUES)) return;
      setAuf(false);
    };
    const taste = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector(MENUES)) setAuf(false); };
    document.addEventListener('mousedown', weg);
    document.addEventListener('keydown', taste);
    return () => { document.removeEventListener('mousedown', weg); document.removeEventListener('keydown', taste); };
  }, [auf]);
  const gesetzt = !!(wert.aufgabeId || wert.einheit || wert.mandatId);
  return (
    <span ref={feldRef} className="wachstum-kopf-label" style={{ position: 'relative', display: 'inline-flex' }}>
      <button type="button" onClick={() => setAuf(a => !a)} aria-expanded={auf} aria-label="Fokus einer Aufgabe, einem Mandat oder einer Einheit zuordnen" title={gesetzt ? 'Zuordnung ändern' : 'Einer Aufgabe, einem Mandat oder einer Einheit zuordnen'} className="fassbar kopf-rund" style={{ ...rund(gesetzt), position: 'relative', cursor: 'pointer', background: 'none', padding: 0 }}>
        <Tag size={14} strokeWidth={1.9} />
      </button>
      {auf && (
        <span role="group" aria-label="Fokus zuordnen" style={{ position: 'absolute', top: 'calc(100% + 10px)', right: 0, zIndex: 40, display: 'grid', gap: 8, padding: '12px 14px', minWidth: 280, maxWidth: 380, borderRadius: 14, background: C.flaeche, border: '1px solid rgba(255,255,255,.08)', boxShadow: '0 18px 50px -12px rgba(0,0,0,.75)' }}>
          <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>Fokus zuordnen</span>
          <ZuordnungWahl klein wert={wert} setzen={setzen} />
          <span style={{ fontSize: TYP.bedien, color: C.inkLeise }}>Zählt auf das Mandat und seine Einheit — sonst auf die Einheit der Aufgabe oder die gewählte.</span>
        </span>
      )}
    </span>
  );
}

function FokusZaehler({ pfad, space }: { pfad: string; space: SpaceId }) {
  const [laufend, setLaufend] = useState<LaufenderFokus | null>(null);
  const [jetzt, setJetzt] = useState(0);
  const { state } = useTasks();
  const { bestaetigen, dialog: frage } = useRueckfrage();
  // Der Kopf hat `backdrop-filter` (.wachstum-kopf) — darin wäre das fixierte Overlay auf die Kopfhöhe begrenzt: ins <body> hängen.
  const dialog = frage && typeof document !== 'undefined' ? createPortal(frage, document.body) : null;
  // Mandat im Kopf nennen (29.09.) — die Mandate nur laden, wenn eins zugeordnet ist (der Kopf steht auf jeder Seite).
  const { karte: mandate } = useMandate(!!laufend?.mandatId);
  useEffect(() => {
    const lesen = () => { setLaufend(gemerkterFokus()); setJetzt(Date.now()); };
    lesen();
    // Der Server hält den laufenden Fokus je Person (29.09.) — beim Öffnen und bei Fokus abgleichen (anderes Gerät, Tab-Verlust).
    void fokusAbgleichen();
    const fokus = () => { void fokusAbgleichen(); };
    const fremd = (e: StorageEvent) => { if (e.key === FOKUS_MERKER) lesen(); };
    window.addEventListener(FOKUS_EREIGNIS, lesen);
    window.addEventListener('storage', fremd);
    window.addEventListener('focus', fokus);
    return () => { window.removeEventListener(FOKUS_EREIGNIS, lesen); window.removeEventListener('storage', fremd); window.removeEventListener('focus', fokus); };
  }, []);
  useEffect(() => {
    if (!laufend) return;
    const t = setInterval(() => setJetzt(Date.now()), 1000);
    return () => clearInterval(t);
  }, [laufend]);
  const zuordnen = (z: Zuordnung) => {
    if (!laufend) return;
    const { aufgabeId: _a, einheit: _e, mandatId: _m, ...rest } = laufend;
    fokusMerken({ ...rest, ...(z.aufgabeId ? { aufgabeId: z.aufgabeId } : {}), ...(z.einheit ? { einheit: z.einheit } : {}), ...(z.mandatId ? { mandatId: z.mandatId } : {}) });
  };
  // Beenden (10.10.): EINE Stelle für Kopf und Fokus-Seite — erst der fertige Block, dann den laufenden löschen.
  const stoppen = async () => { if (laufend) await fokusBeenden(laufend, bestaetigen); };
  if (laufend) {
    const sek = Math.max(0, Math.round((jetzt - Date.parse(laufend.von)) / 1000));
    const aufgabe = laufend.aufgabeId ? state.tasks.find(t => t.id === laufend.aufgabeId)?.title : undefined;
    const titel = fokusTitel(laufend, aufgabe, laufend.mandatId ? mandate.get(laufend.mandatId) : null);
    const text = titel.length > 22 ? `${titel.slice(0, 21)}…` : titel;
    return (
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: '0 0 auto', minWidth: 0 }}>
        <button onClick={stoppen} title={`Fokus „${titel}“ beenden`} className="fassbar fokus-laeuft" style={{ display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 14px', minHeight: 40, borderRadius: 999, border: `1px solid ${C.aktiv}66`, background: `${C.aktiv}14`, color: C.ink, cursor: 'pointer', font: 'inherit', whiteSpace: 'nowrap', flex: '0 0 auto' }}>
          <span aria-hidden style={{ width: 8, height: 8, borderRadius: '50%', background: C.aktiv, boxShadow: `0 0 8px ${C.aktiv}` }} />
          <span style={{ fontFamily: SCHRIFT.display, fontWeight: 700, fontSize: 14, fontVariantNumeric: 'tabular-nums' }}>{uhr(sek)}</span>
          <span className="wachstum-kopf-label" style={{ fontSize: TYP.bedien, color: C.inkDim }}>{text}</span>
          <Square size={10} fill="currentColor" strokeWidth={0} style={{ color: C.inkLeise }} />
        </button>
        {teile(laufend.schluessel).space === 'business' && (
          <FokusZuordnenKnopf wert={{ aufgabeId: laufend.aufgabeId, einheit: laufend.einheit, mandatId: laufend.mandatId }} setzen={zuordnen} />
        )}
        {dialog}
      </span>
    );
  }
  // Kein Fokus läuft: der Knopf öffnet die Fokus-Seite (dort Fokus, Prioritäten, Zeit — und „Fokus starten“ je Thema).
  const aufFokus = pfad === '/os/fokus';
  return (
    <>
      <Link href={WEG.fokus()} title={`Fokus ${spaceVon(space).label} — Prioritäten, Zeit und Wirkung`} aria-label={`Fokus öffnen (${spaceVon(space).label})`} aria-current={aufFokus ? 'page' : undefined} className="kopf-knopf" style={{ textDecoration: 'none', color: 'inherit' }}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}><div className="kopf-rund" style={rund(aufFokus)}><Timer size={15} strokeWidth={1.9} /></div><span className="wachstum-kopf-label" style={{ fontSize: TYP.mikro, color: aufFokus ? C.aktiv : C.inkLeise }}>Fokus</span></div>
      </Link>
      {dialog}
    </>
  );
}

/** Runder Kopf-Knopf: Größe über `.kopf-rund` (globals.css: 40 px am Rechner, 44 px am Handy), hier nur Farbe/Rand nach Zustand. */
const rund = (an: boolean) => ({ border: `2px solid ${an ? C.aktiv : 'rgba(255,255,255,.1)'}`, color: an ? C.aktiv : C.inkDim } as const);

export function Kopf() {
  const pfad = usePathname() ?? '';
  const visionSichtbar = useMissionSichtbar();
  const { space, wahl, setzen } = useSpace();
  const sp = spaceVon(wahl);
  const suchen = () => window.dispatchEvent(new CustomEvent('make-suche', { detail: { space } }));
  const operativ = useOperativ();
  return (
    <div className="wachstum-kopf os-auf">
      {/* Update-Hinweis (08.10., Phase 0): eine ruhige Zeile über dem Kopf, nur solange ein Update läuft bzw. eine neue Version da ist. */}
      <UpdateHinweis />
      <div className="wachstum-kopf-innen">
        {/* Links der Schalter Privat · Business, dann die Suche ausgeglichen in der Mitte (gibt zuerst nach, flex-shrink 1000), rechts Glocke und Fokus. */}
        {/* Instanz mit nur einem Bereich (27.11., lib/instanz/art.ts): kein Schalter. */}
        {/* Ist Vision Control sichtbar an, wählt der Schalter im Dock den Modus — nie zwei Schalter (Prüf-Schleife 18.12.); am Handy bleibt dieser. */}
        {SPACE_SCHALTER && !visionSichtbar && <SpaceSchalter wahl={wahl} setzen={setzen} />}
        <button onClick={suchen} title="Suchen (⌘K)" aria-label="Suchen" className="wachstum-kopf-suche fassbar" style={{ display: 'flex', alignItems: 'center', gap: 10, flex: '1 1000 520px', minWidth: 150, maxWidth: 960, margin: '0 auto', padding: '9px 14px', minHeight: 44, borderRadius: 12, cursor: 'text', border: '1px solid rgba(255,255,255,.08)', background: 'rgba(255,255,255,.04)', color: C.inkLeise, fontFamily: SCHRIFT.text, fontSize: TYP.bedien, textAlign: 'left' }}>
          <Search size={15} strokeWidth={1.9} style={{ flex: '0 0 auto' }} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{sp.suche}</span>
          <span className="nur-tastatur kopf-kuerzel" style={{ flex: '0 0 auto', fontSize: TYP.mikro, border: '1px solid rgba(255,255,255,.12)', borderRadius: 6, padding: '1px 6px', color: C.inkLeise }}>⌘K</span>
        </button>
        <div className="wachstum-kopf-saeulen" style={{ display: 'flex', gap: 12, marginLeft: 'auto', alignItems: 'center', minWidth: 0 }}>
          <button className="wachstum-kopf-lupe kopf-knopf" onClick={suchen} title="Suchen (⌘K)" aria-label="Suchen" style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', color: 'inherit' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 3 }}><div className="kopf-rund" style={rund(false)}><Search size={15} strokeWidth={1.9} /></div><span className="wachstum-kopf-label" style={{ fontSize: TYP.mikro, color: C.inkLeise }}>Suche</span></div>
          </button>
          {/* Vision Control (13.12.): Manni links, Bühne in der Mitte, Freigaben rechts — ein Klick an, ein Klick aus (nur am Rechner sichtbar). */}
          <MissionKnopf />
          {/* Klarer Bildschirm (19.12. spät): Gespräch · Freigaben · Läuft · Heute als kleine Symbole statt fester Spalten — nur in Vision Control. */}
          <KlarSymbole />
          {/* Glocke (28.09. abends): Zuweisungen, Kommentare/Erwähnungen, fällig/überfällig — rot bei Ungelesenem */}
          <Glocke />
          {/* Team-Freigaben (13.11.): Fokus/Zeit ist für operative Konten nicht freigegeben — der Knopf fehlt (der Server sperrt ohnehin). */}
          {!operativ && <FokusZaehler pfad={pfad} space={space} />}
        </div>
      </div>
    </div>
  );
}
