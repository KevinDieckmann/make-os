'use client';
import { hauch } from '@/lib/make-one/hauch';
import { suchPasst } from '@/lib/text/such-norm';
import { useSpace } from '@/hooks/useSpace';

// ─── MAKE OS — Schnellsuche (⌘K / Strg+K) ──────────────────────────────────
// Von jeder Seite aus: Kontakte, Firmen, Chancen, Mandate, Kampagnen, Gesellschaften, Verträge, Beschlüsse — und die
// Bereiche selbst. Pfeile wählen, Enter springt hinein, Esc schließt. Oben im
// Kopf gibt es dafür auch die Lupe (Ereignis „make-suche“).
// Gesucht wird im Bereich des Kopf-Schalters (Privat: eure Menschen + private Aufgaben; Business: Kartei, Deals, Mandate, Register,
// Business-Aufgaben). Seit 09.10. (kein „Alles“ mehr im Kopf) gibt es unten „Auch in <anderer Bereich> suchen“ — dann kommen die
// Treffer des anderen Bereichs gekennzeichnet dazu (die Server-Routen filtern wie immer selbst; ein Konto „nur Business“ sieht den
// Knopf nicht).
// Befehlspalette (25.12.): oben die Gruppe „Befehle“ (lib/make-one/befehle.ts — Aufgabe/Termin/Kontakt anlegen, Rechnung schreiben, Fokus
// starten, Bereich wechseln, melden, Manni …): leer = die fünf häufigsten dieses Geräts, sonst nach Worten gefiltert; nur Befehle der Sicht.
// Weitere Treffer (Termine, Rechnungen, Produkte, Brain-Titel) kommen von /api/suche — der Server filtert nach `?space=`.

import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { FARBE as C, SCHRIFT, TYP, RADIUS } from '@/lib/make-one/design';
import { LEUCHT } from './ui';
import { useTasks } from '@/context/TasksContext';
import { spaceVonAufgabe, SPACE_LABEL, SPACE_FARBE, type SpaceId } from '@/lib/make-one/space-regeln';
import { useNurBusiness, useOperativ, useFreigabeModule } from './useInhaber';
import { operativSeiteErlaubt } from '@/lib/zugang/freigabe';
import { einheitName } from '@/lib/einheiten';
import { WEG } from '@/lib/wege';
import { SEITEN_SUCHE, seitenFuer, type SeitenTreffer } from '@/lib/make-one/seiten';
import { useCrmQuelle } from './brevo/useCrmQuelle';
import type { Task } from '@/types/tasks';
import { MARKE_EVENTS } from '@/lib/crm/marke';
import { MANNI_FRAGEN_EREIGNIS } from '@/lib/manni/crm-bezug';
import { assistentName } from '@/lib/make-one/assistent';
import { befehleFuer, befehleZeigen, befehlGezaehlt, zaehlerAus, BEFEHLE_MERKER, type Befehl } from '@/lib/make-one/befehle';
import { wechselZiel } from '@/lib/make-one/spaces';
import { localDay } from '@/lib/zeit';

interface Treffer { art: string; id: string; titel: string; unter?: string; href: string; space?: 'privat' | 'business'; /** Treffer aus dem anderen Bereich (Knopf „Auch in … suchen“). */ anders?: SpaceId; /** Ein Befehl (Gruppe „Befehle“). */ befehl?: Befehl }
// Alle Seiten (08.10., Aufräumen Etappe 1): EINE Liste in lib/make-one/seiten.ts — auch Seiten, die nicht mehr im Menü stehen.
const SEITEN: (Treffer & Pick<SeitenTreffer, 'nur'>)[] = SEITEN_SUCHE;
const ART: Record<string, { label: string; farbe: string }> = {
  kontakt: { label: 'Person', farbe: LEUCHT.business }, firma: { label: 'Firma', farbe: LEUCHT.puls }, chance: { label: 'Deal', farbe: LEUCHT.achtung },
  mandat: { label: 'Mandat', farbe: LEUCHT.geld }, kampagne: { label: 'Kampagne', farbe: LEUCHT.beziehung }, seite: { label: 'Bereich', farbe: C.inkDim }, mensch: { label: 'Mensch', farbe: LEUCHT.beziehung },
  aufgabe: { label: 'Aufgabe', farbe: LEUCHT.achtung },
  // „Manni fragen: …“ (Audit 18.12.): der getippte Text geht als Frage an Manni (Dock in Vision Control, sonst das Chat-Fenster).
  manni: { label: assistentName(), farbe: LEUCHT.agenten },
  // Events (M4): besuchte Veranstaltungen (Reiter „Events“) und unsere eigenen Abende (Make.One) getrennt gekennzeichnet — der Link kommt vom Server (`eventLink`).
  besuch: { label: 'Event', farbe: LEUCHT.beziehung }, event: { label: MARKE_EVENTS, farbe: LEUCHT.beziehung },
  // Gesellschafts-Register (04.10.): Treffer kommen vom Server (/api/gesellschaften?suche=register, nur Haushalt des Inhabers).
  gesellschaft: { label: 'Gesellschaft', farbe: LEUCHT.business }, vertrag: { label: 'Vertrag', farbe: LEUCHT.business }, beschluss: { label: 'Beschluss', farbe: LEUCHT.business },
  // Befehlspalette (25.12.): Befehle und die Quellen von /api/suche.
  befehl: { label: 'Befehl', farbe: C.aktiv },
  termin: { label: 'Termin', farbe: LEUCHT.achtung }, rechnung: { label: 'Rechnung', farbe: LEUCHT.geld }, produkt: { label: 'Produkt', farbe: LEUCHT.geld }, notiz: { label: 'Brain', farbe: LEUCHT.agenten },
};
/** Höchstens so viele Befehle, wenn getippt wird (leer: `BEFEHLE_LEER`). */
const BEFEHLE_GETIPPT = 6;

/** Zähler „häufigste Befehle“ dieses Geräts — nie werfen (privater Modus, voller Speicher). */
function zaehlerLesen(): Record<string, number> { try { return zaehlerAus(localStorage.getItem(BEFEHLE_MERKER)); } catch { return {}; } }
function zaehlerMerken(z: Record<string, number>) { try { localStorage.setItem(BEFEHLE_MERKER, JSON.stringify(z)); } catch { /* egal */ } }

/** Offene Aufgaben des aktiven Space, deren Titel passt — im Business mit der Einheit im Untertitel (27.09.). */
function aufgabenTreffer(tasks: readonly Task[], q: string, space: 'privat' | 'business'): Treffer[] {
  return tasks
    .filter(a => a.status !== 'done' && suchPasst([a.title], q) && spaceVonAufgabe(a) === space)
    .slice(0, 4)
    .map(a => ({
      art: 'aufgabe', id: a.id, titel: a.title, href: WEG.aufgabe(a.id), space,
      unter: [space === 'business' ? einheitName(a.einheit) ?? 'ohne Einheit' : '', a.dueDate ? `fällig ${a.dueDate.slice(8)}.${a.dueDate.slice(5, 7)}.` : ''].filter(Boolean).join(' · ') || undefined,
    }));
}

/** Suche in EINEM Bereich — Privat: eure Menschen (Familie) + private Aufgaben; Business: Kartei/CRM, Register, Business-Aufgaben. */
async function sucheIn(space: SpaceId, t: string, signal: AbortSignal, aufgaben: readonly Task[]): Promise<Treffer[]> {
  const json = (url: string) => fetch(url, { signal }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  if (space === 'privat') {
    // Privat-Space (26.09.): eure Menschen statt der Kartei — das Business-Kontaktbuch ist die Markttraktion.
    const [d, mehr] = await Promise.all([json('/api/familie'), json(`/api/suche?q=${encodeURIComponent(t)}&space=privat`)]);
    const menschen = ((d?.familie?.menschen ?? []) as { id: string; name: string; rolle: string; notiz?: string }[])
      .filter(m => suchPasst([m.name, m.rolle, m.notiz], t)).slice(0, 8)
      .map(m => ({ art: 'mensch', id: m.id, titel: m.name, unter: m.rolle, href: '/os/menschen' }));
    return [...menschen, ...aufgabenTreffer(aufgaben, t, 'privat'), ...((mehr?.treffer ?? []) as Treffer[])];
  }
  // Register ohne Zugang (anderes Konto → 403) liefert einfach nichts.
  const [crm, reg, mehr] = await Promise.all([json(`/api/crm/suche?q=${encodeURIComponent(t)}`), json(`/api/gesellschaften?suche=register&q=${encodeURIComponent(t)}`), json(`/api/suche?q=${encodeURIComponent(t)}&space=business`)]);
  return [...((crm?.treffer ?? []) as Treffer[]), ...((reg?.treffer ?? []) as Treffer[]), ...aufgabenTreffer(aufgaben, t, 'business'), ...((mehr?.treffer ?? []) as Treffer[])];
}

export function Schnellsuche() {
  const { space, wahl, suche: adressSuche, setzen } = useSpace();
  const pfad = usePathname() ?? '/os';
  const anderer: SpaceId = space === 'privat' ? 'business' : 'privat';
  // Konto „nur Business“: unter Privat liefert der Server ihm nichts — kein Knopf.
  const nurBusiness = useNurBusiness();
  const crmBrevo = useCrmQuelle() === 'brevo'; // Brevo (13.11.): Netzwerken fehlt dann in der Suche
  // Team-Konto (13.11.): nur Seiten der Whitelist, keine Datensuche außer den eigenen (schon gefilterten) Aufgaben.
  const operativ = useOperativ();
  const freieModule = useFreigabeModule();
  const team = operativ ? (freieModule ?? []) : null;
  const teamSchluessel = team ? team.join(',') : '';
  // Head of IT und Unternehmen nur für volle Mitglieder (15.10., Abnahme 2 B8 — die Routen lehnen ein Konto „nur Business“ ab).
  const [auchAnders, setAuchAnders] = useState(false);
  const beide = auchAnders && !nurBusiness;
  const router = useRouter();
  const { state: aufgabenStand } = useTasks();
  const aufgabenRef = useRef<readonly Task[]>(aufgabenStand.tasks);
  aufgabenRef.current = aufgabenStand.tasks;
  const [offen, setOffen] = useState(false);
  const [q, setQ] = useState('');
  const [treffer, setTreffer] = useState<Treffer[]>([]);
  const [i, setI] = useState(0);
  const feldRef = useRef<HTMLInputElement>(null);
  const [zaehler, setZaehler] = useState<Record<string, number>>({});
  const schliessen = useCallback(() => { setOffen(false); setQ(''); setTreffer([]); setI(0); setAuchAnders(false); }, []);

  useEffect(() => {
    const taste = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOffen(o => !o); } };
    const auf = () => setOffen(true);
    window.addEventListener('keydown', taste);
    window.addEventListener('make-suche', auf);
    return () => { window.removeEventListener('keydown', taste); window.removeEventListener('make-suche', auf); };
  }, []);
  useEffect(() => { if (offen) { setZaehler(zaehlerLesen()); setTimeout(() => feldRef.current?.focus(), 30); } }, [offen]);
  // Befehle der Sicht (nie die des anderen Bereichs — auch nicht mit „Auch in … suchen“). Team-Konten: nur Wege ihrer Freigabe und „melden“.
  const befehle = useMemo(() => {
    const alle = befehleFuer({ sicht: space, heute: localDay(), nurBusiness });
    if (!team) return alle;
    return alle.filter(b => {
      if (b.wirkung.art === 'ereignis') return b.id === 'idee-melden';
      if (b.wirkung.art === 'bereich') return false;
      const u = new URL(b.wirkung.href, 'http://x');
      return operativSeiteErlaubt(u.pathname, u.searchParams, team);
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `team` steckt in teamSchluessel
  }, [space, nurBusiness, teamSchluessel]);
  useEffect(() => {
    if (!offen) return;
    const t = q.trim();
    // Im aktiven Space (Malin 26.09.): Seiten des anderen Space nur, wenn „auch dort“ an ist — seit 10.10. auch nicht mehr über einen
    // Suchbegriff (Entscheidung 10.10.: „Business-Themen sind Business-Themen und Privat Privat“; „Familie“ in Business fand die Familien-Seite).
    const seiten = seitenFuer(SEITEN, { nurBusiness, crmBrevo, team: !!team }).filter(s => (!t || suchPasst([s.titel], t)) && (!s.space || s.space === space || beide))
      .filter(s => { if (!team) return true; const u = new URL(s.href, 'http://x'); return operativSeiteErlaubt(u.pathname, u.searchParams, team); });
    if (team) {
      const aufgaben = team.includes('aufgaben') && t.length >= 2 ? aufgabenTreffer(aufgabenRef.current, t, 'business') : [];
      setTreffer([...aufgaben, ...seiten.slice(0, 8)]); setI(0); return;
    }
    if (t.length < 2) { setTreffer(seiten.slice(0, 8)); setI(0); return; }
    const ab = new AbortController();
    const timer = setTimeout(() => {
      Promise.all([sucheIn(space, t, ab.signal, aufgabenRef.current), beide ? sucheIn(anderer, t, ab.signal, aufgabenRef.current) : Promise.resolve([] as Treffer[])])
        .then(([eigen, fremd]) => {
          if (ab.signal.aborted) return;
          setTreffer([...eigen, ...fremd.map(x => ({ ...x, anders: anderer })), ...seiten.slice(0, 3)]); setI(0);
        }).catch(() => {});
    }, 140);
    return () => { clearTimeout(timer); ab.abort(); };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `team` steckt in teamSchluessel
  }, [q, offen, space, anderer, beide, nurBusiness, crmBrevo, teamSchluessel]);

  // Immer zuletzt (wie „Ask AI“): „Manni fragen: <Text>“ — nicht für Teammitglieder mit eingeschränkten Modulen.
  const frage = q.trim();
  const befehlTreffer: Treffer[] = (offen ? befehleZeigen(befehle, frage, zaehler).slice(0, frage ? BEFEHLE_GETIPPT : undefined) : [])
    .map(b => ({ art: 'befehl', id: b.id, titel: b.titel, unter: b.unter, href: b.wirkung.art === 'ereignis' ? '' : b.wirkung.href, befehl: b }));
  const mitBefehlen = [...befehlTreffer, ...treffer];
  const liste: Treffer[] = frage && !team ? [...mitBefehlen, { art: 'manni', id: 'manni-fragen', titel: `${assistentName()} fragen: ${frage}`, href: '' }] : mitBefehlen;
  const ausfuehren = (b: Befehl) => {
    const z = befehlGezaehlt(zaehlerLesen(), b.id);
    zaehlerMerken(z); setZaehler(z);
    const w = b.wirkung;
    if (w.art === 'ereignis') { window.dispatchEvent(new CustomEvent(w.name, w.detail ? { detail: w.detail } : undefined)); return; }
    if (w.art === 'bereich') {
      // Wie der Schalter im Kopf: Wahl merken, dann das Gegenstück der Seite (bzw. Heute) — schon da: stehen bleiben.
      if (w.nach === wahl) return;
      setzen(w.nach);
      const ziel = wechselZiel(pfad, adressSuche, w.nach);
      if (ziel) router.push(ziel);
      return;
    }
    router.push(w.href);
  };
  const oeffne = (t: Treffer) => {
    schliessen();
    if (t.befehl) { ausfuehren(t.befehl); return; }
    if (t.art === 'manni') { window.dispatchEvent(new CustomEvent(MANNI_FRAGEN_EREIGNIS, { detail: { ziel: 'zoe', text: frage.slice(0, 2000), senden: true } })); return; }
    router.push(t.href);
  };
  if (!offen) return null;
  return (
    <div onClick={schliessen} style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(5,7,8,.62)', backdropFilter: 'blur(4px)', display: 'flex', justifyContent: 'center', alignItems: 'flex-start', paddingTop: '12vh', paddingInline: 16 }}>
      <div onClick={e => e.stopPropagation()} role="dialog" aria-label="Schnellsuche" style={{ width: 'min(640px, 100%)', background: C.flaeche, borderRadius: 16, boxShadow: '0 30px 80px -20px rgba(0,0,0,.8)', border: `1px solid ${hauch(.07)}`, overflow: 'hidden' }}>
        <input ref={feldRef} value={q} onChange={e => setQ(e.target.value)} placeholder={beide ? 'Privat und Business: Person, Firma, Familie, Aufgabe, Seite oder Befehl …' : space === 'business' ? 'Business: Person, Firma, Deal, Termin, Rechnung, Seite oder Befehl …' : 'Privat: Familie, Aufgabe, Termin, Seite oder Befehl …'} aria-label="Suchen"
          onKeyDown={e => {
            if (e.key === 'Escape') schliessen();
            else if (e.key === 'ArrowDown') { e.preventDefault(); setI(x => Math.min(liste.length - 1, x + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setI(x => Math.max(0, x - 1)); }
            else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && frage && !team) { e.preventDefault(); oeffne(liste[liste.length - 1]); }
            else if (e.key === 'Enter' && liste[i]) oeffne(liste[i]);
          }}
          style={{ width: '100%', background: 'transparent', border: 'none', borderBottom: `1px solid ${hauch(.07)}`, padding: '18px 20px', color: C.ink, fontFamily: SCHRIFT.text, fontSize: 17, outline: 'none' }} />
        <div style={{ maxHeight: '52vh', overflowY: 'auto', padding: 6 }}>
          {liste.map((t, j) => (
            <Fragment key={`${t.art}-${t.id}`}>
            {/* Gruppen-Köpfe (25.12.): „Befehle“ oben, „Ergebnisse“ darunter — nur, wenn beide da sind bzw. über den Befehlen. */}
            {j === 0 && t.befehl && <GruppenKopf>Befehle</GruppenKopf>}
            {j > 0 && !t.befehl && liste[j - 1].befehl && <GruppenKopf>{frage ? 'Ergebnisse' : 'Seiten'}</GruppenKopf>}
            <button onMouseEnter={() => setI(j)} onClick={() => oeffne(t)}
              style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 12, padding: '10px 14px', border: 'none', borderRadius: 10, cursor: 'pointer', textAlign: 'left', background: j === i ? hauch(.07) : 'transparent', color: C.ink }}>
              <span style={{ fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: ART[t.art]?.farbe ?? C.inkDim, width: 66, flex: '0 0 auto' }}>{ART[t.art]?.label ?? t.art}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: TYP.body, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.titel}</span>
                {t.unter && <span style={{ display: 'block', fontSize: TYP.bedien, color: C.inkLeise, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.unter}</span>}
              </span>
              {t.anders && <span style={{ flex: '0 0 auto', fontSize: TYP.bedien, fontWeight: 600, color: SPACE_FARBE[t.anders] }}>{SPACE_LABEL[t.anders]}</span>}
              {t.befehl?.kuerzel && <kbd className="nur-tastatur" style={{ flex: '0 0 auto', fontFamily: SCHRIFT.text, fontSize: TYP.mikro, color: C.inkLeise, border: `1px solid ${hauch(.12)}`, borderRadius: RADIUS.bauteil, padding: '1px 7px' }}>{t.befehl.kuerzel}</kbd>}
            </button>
            </Fragment>
          ))}
          {!treffer.length && q.trim().length >= 2 && team && <div style={{ padding: '14px 16px', color: C.inkLeise, fontSize: TYP.bedien }}>Nichts gefunden.</div>}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, padding: '4px 16px', borderTop: `1px solid ${hauch(.06)}`, fontSize: TYP.bedien, color: C.inkLeise }}>
          <span style={{ flex: '1 1 220px' }}>↑↓ wählen · Enter öffnen · ⌘↵ {assistentName()} fragen · Esc schließen · ⌘K von überall</span>
          {nurBusiness === false && (
            <button type="button" aria-pressed={auchAnders} onClick={() => { setAuchAnders(a => !a); feldRef.current?.focus(); }} className="fassbar"
              style={{ minHeight: 44, padding: '0 12px', borderRadius: 999, cursor: 'pointer', fontFamily: SCHRIFT.text, fontSize: TYP.bedien, fontWeight: 600,
                border: `1px solid ${auchAnders ? `${SPACE_FARBE[anderer]}66` : hauch(.1)}`, background: auchAnders ? `${SPACE_FARBE[anderer]}1F` : 'transparent', color: auchAnders ? SPACE_FARBE[anderer] : C.inkDim }}>
              Auch in {SPACE_LABEL[anderer]} suchen
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Kopf einer Gruppe in der Liste (Beschriftung in Großbuchstaben, ruhig). */
function GruppenKopf({ children }: { children: ReactNode }) {
  return <div role="presentation" style={{ padding: '8px 14px 4px', fontSize: TYP.mikro, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: C.inkLeise }}>{children}</div>;
}
