'use client';

// ─── Vision Control › links: Manni (13.12., MANNI_PLAN.md › E5; Vorbild: Mission Control im AI-Akquise-System) ─────────────────────────
// Die Figur, das Gespräch, Sprechen und Zuhören. Gesprochen wird über DENSELBEN Weg wie überall (`/api/kimmi`, Strom, Thread der Person,
// Werkzeug-Verträge, Stapel) — neu ist nur `buehne: true`: Manni darf dann mit `ansicht_zeigen` eine Ansicht öffnen, und die Antwort trägt
// `buehne { href, titel }`. Die Ansicht öffnet sich in der Mitte über den normalen Seitenwechsel (`router.push`, Verlauf und Zurück bleiben).
// Mitgeschickt wird der Pfad der gerade gezeigten Seite (`ansicht`); in den Prompt geht davon nur der Titel einer bekannten Seite.
// Karten zum Ja (13.12., F2): was Manni in einer Antwort vorbereitet hat (Freigabe-Stapel), steht direkt darunter mit „Ja“ und „Nein“. Ein
// reines Ja/„alle“/Nein (lib/manni/ja.ts) entscheidet genau diese Karten — im Browser, mit der Sitzung (`/api/manni/stapel`), nie über das Modell.
// Audit 18.12. (modern wie Claude/ChatGPT/Linear/Raycast, im Haus-Stil):
//   · Das Gespräch kommt zurück (jüngster Thread mit Nachrichten), „Neu“ und eine einklappbare Liste der Gespräche; je Antwort kopieren · nochmal · vorlesen.
//   · Karten sagen, was passiert (FreigabeKarte: Was · Wofür · Bezug · volle nachher-Zeile · Chip „geht nach außen“/„Geld“/„Löschen“), kurz „Rückgängig“.
//     Entschieden wird IMMER mit Stand und `per` ('wort' für gesprochenes/getipptes ja/alle, 'klick' für Knöpfe); Geld/Außen/Löschen nimmt ein Wort nie an.
//   · Tempo: Nachrichten gemerkt, der wachsende Text in eigenem Speicher, Mitscrollen nur, wenn man unten ist.
//   · Tastatur: ⌘J ins Feld · Esc hält an · / Befehle · ↑ letzte Frage · Leertaste halten (Feld leer) = sprechen · ⌘↵ auf einer Karte = freigeben.
//   · Antworten als Markdown mit KI-Marke, Werkzeug-Chips (`ran`) und live Arbeitsschritten, danach eingeklappt.
//   · 1024–1279 px (ohne rechte Spalte): Freigaben-Pille im Kopf öffnet ein Blatt.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LichtManni } from './LichtManni';
import { VisionModusSchalter } from './VisionModusSchalter';
import { buehneOeffnen } from './buehne-oeffnen';
import type { FigurZustand } from '@/lib/manni/figur-zeichnung';
import { assistentName } from '@/lib/make-one/assistent';
import { useSpace } from '@/hooks/useSpace';
import { useStimme } from '@/hooks/useStimme';
import { useManniOhr } from '@/hooks/useManniOhr';
import { postMitStrom } from '@/lib/http/strom-client';
import { zufallsUuid } from '@/lib/kennung';
import { BEDEUTUNG_FARBE, FARBE, ECKE, VISION, AKZENT_MODUS } from '@/lib/make-one/design';
import { missionSetzen, missionSichtbar, useMission } from './useMission';
import { fensterSetzen, type Fenster } from './fenster';
import { einstiegeFuer } from '@/lib/manni/einstiege';
import { jaNein, kartenFuer } from '@/lib/manni/ja';
import { MANNI_FRAGEN_EREIGNIS, CRM_BEZUG_LABEL, crmBezugAus, type CrmBezug } from '@/lib/manni/crm-bezug';
import { oeffnenBefehl } from '@/lib/manni/oeffnen';
import { sichtBefehl } from '@/lib/manni/sicht-befehle';
import { stadtBlickOeffnen, useStaedte, BRIEFING_STARTEN } from './stadt-blick';
import { buehnenZiel } from '@/lib/manni/buehne';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { suchPasst } from '@/lib/text/such-norm';
import { fuerStimme as ohneMarkdownFuerStimme, wannText } from '@/lib/make-one/manni-verlauf';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import { useMedien } from '../ui';
import type { RundePunkt } from '@/lib/manni/runde';
import type { FadenKurz } from '@/lib/agenten/typen';
import { karteAus, PER_KLICK_TEXT, type Karte, type Per, type StapelZeile } from './karte';
import { ENDSTAND, karteEntscheiden } from './entscheiden';
import { FreigabeKarte, karteFokussieren } from './FreigabeKarte';
import { FreigabenListe, useSichtbarLaden } from './Freigaben';
import { AnhangChips, AnhangKnoepfe, useDockAnhaenge } from './DockAnhang';
import { NUR_ANHANG_TEXT } from '@/lib/manni/chat-anhang';
import { gespraechKosten, kostenText, EntstehendeAntwort, fadenLaden, faedenLaden, schrittNach, stromSpeicher, STROM_LEER, ZugAnsicht, zuegeAusFaden, werkzeugText, type Lauf, type Schritt, type Zug, type ZugAktionen } from './DockGespraech';

const ASSISTENT_NAME = assistentName();
const MERKER_STIMME = 'make-mission-stimme';
const neuId = () => zufallsUuid();

/** Für die Sprachausgabe: ohne Markdown-Zeichen und Verweise in Klammern. */
const fuerStimme = (t: string) => ohneMarkdownFuerStimme(t.replace(/\(([^)]*\/os[^)]*)\)/g, ''));

/** Ein Befehl hinter „/“: eine Einstiegsfrage oder eine Ansicht zum Öffnen. */
interface Befehl { id: string; text: string; art: 'frage' | 'oeffnen'; wert: string }
type Modus = 'privat' | 'business';
/** Befehle je Modus (18.12., lib/manni/modus.ts): Einstiege, Ansichten und „Nachsehen“ nur aus dem Bereich des Kopf-Schalters — nie fest Business. */
const befehleBauen = (modus: Modus): { einstieg: Befehl[]; seiten: Befehl[]; nachsehen: Befehl[] } => ({
  einstieg: einstiegeFuer(modus).map((e, i) => ({ id: `e${i}`, text: e.etikett, art: 'frage', wert: e.frage })),
  seiten: SEITEN_SUCHE
    .map(s => buehnenZiel(s.id, '', { sicht: modus, nurBusiness: null }))
    .filter((z): z is NonNullable<typeof z> => !!z)
    .filter((z, i, a) => a.findIndex(x => x.href === z.href) === i)
    .map(z => ({ id: `s-${z.id}`, text: `Öffnen: ${z.titel}`, art: 'oeffnen', wert: z.href })),
  /** Nachsehen und zurücknehmen (18.12.): was Manni getan hat (mit Rückgängig) und was er sich gemerkt hat (korrigieren, vergessen). */
  nachsehen: [
    { id: 'n-aktionen', text: 'Letzte Aktionen · zurücknehmen', art: 'oeffnen', wert: WEG.freigaben('protokoll', modus) },
    { id: 'n-wissen', text: `Was ${ASSISTENT_NAME} weiß · korrigieren`, art: 'oeffnen', wert: WEG.freigaben('protokoll', modus) },
    // Den Freitags-Rückblick gibt es als festen Lauf nur im Business (lib/manni/ceo-laeufe.ts › weekly) — dort jederzeit auf Zuruf.
    ...(modus === 'business' ? [
      { id: 'n-woche', text: 'Wochenrückblick jetzt', art: 'frage', wert: 'Mach den Wochenrückblick: Was war diese Woche geplant, was ist erledigt (mit Beleg), was hängt und warum? Dazu die Kennzahlen mit Quelle und dein Vorschlag für die Top 3 der nächsten Woche als Karten zum Ja.' } as Befehl,
    ] : []),
  ],
});
const BEFEHLE: Record<Modus, ReturnType<typeof befehleBauen>> = { business: befehleBauen('business'), privat: befehleBauen('privat') };
function befehleFuer(eingabe: string, modus: Modus): Befehl[] {
  if (!eingabe.startsWith('/')) return [];
  const b = BEFEHLE[modus];
  const q = eingabe.slice(1).trim();
  if (!q) return [...b.einstieg, ...b.nachsehen, ...b.seiten.slice(0, 4)];
  return [...b.einstieg, ...b.nachsehen, ...b.seiten].filter(x => suchPasst([x.text], q)).slice(0, 8);
}

/** Karten-Entscheidungen für die Karten unter einer Antwort — aus dem Dock, ohne die gemerkten Züge neu zu zeichnen. */
interface DockKarten { space: 'privat' | 'business'; gesperrt: boolean; sammelt: boolean; entscheiden: (k: Karte, e: 'freigeben' | 'ablehnen', per: Per) => void; alleFreigeben: (karten: Karte[]) => void }
const DockKartenKontext = createContext<DockKarten | null>(null);

/** Die Karten unter einer Antwort, mit „Alle freigeben“ für die sammeltauglichen. */
function ZugKarten({ z }: { z: Zug }) {
  const c = useContext(DockKartenKontext);
  if (!c) return null;
  // Mehrere Karten aus EINER Antwort (14.12., Mehrschritt): ein Klick gibt alle frei, die per Wort gehen — jede läuft einzeln über
  // ihre Route (Stand, Rechte, Protokoll); „nur Klick“-Karten (außen/Geld nach fremdem Text) bleiben ausgenommen.
  // Seit 18.12. nur, was auch der Server gesammelt freigibt (`sammel`, lib/manni/ja.ts `sammelTauglich`); gesperrt, solange es läuft.
  const offenHier = (z.karten ?? []).filter(k => k.zustand === 'offen' && !k.nurKlick && !brauchtKlick(k));
  const frei = offenHier.filter(k => k.sammel);
  return (
    <div style={{ display: 'grid', gap: 8, marginTop: 8 }}>
      {frei.length >= 2 && (
        <>
          <button type="button" disabled={c.gesperrt} onClick={() => c.alleFreigeben(frei)}
            style={{ minHeight: 44, borderRadius: ECKE.knopf, border: 'none', background: AKZENT_MODUS, color: FARBE.grund, fontWeight: 600, fontSize: 14, cursor: 'pointer', opacity: c.gesperrt ? 0.6 : 1 }}>
            {c.sammelt ? 'Läuft …' : `Alle freigeben (${frei.length})`}
          </button>
          {offenHier.length > frei.length && <div style={{ fontSize: 13, color: FARBE.inkDim }}>Die übrigen Karten bitte einzeln prüfen.</div>}
        </>
      )}
      {z.karten!.map(k => <FreigabeKarte key={k.id} karte={k} space={c.space} onEntscheiden={c.entscheiden} gesperrt={c.sammelt} />)}
    </div>
  );
}

/** Geld, Außenwirkung und Löschen nimmt ein „ja“ per Wort nie an — nur der Klick (der Server lehnt `per: 'wort'` dort mit 409 ab). */
const brauchtKlick = (k: Karte) => !!k.wirkung && k.wirkung !== 'intern';

/** Nur eingeschaltet geladen — ausgeschaltet holt Vision Control nichts vom Server. */
export function ManniDock() {
  const { an } = useMission();
  return an ? <ManniDockInhalt /> : null;
}

function ManniDockInhalt() {
  const router = useRouter();
  const staedte = useStaedte();
  const pfad = usePathname() ?? '/os';
  const { space } = useSpace();
  const [zuege, setZuege] = useState<Zug[]>([]);
  const [gruss, setGruss] = useState('');
  const [eingabe, setEingabe] = useState('');
  const [denkt, setDenkt] = useState(false);
  const [fehler, setFehler] = useState(false);
  const [freut, setFreut] = useState(0);
  // Ist ein Modell erreichbar? (18.12., ausfallsicher) — beim Öffnen und nach jedem Zug gefragt; offline steht es ehrlich in der Statuszeile.
  const [offline, setOffline] = useState<string | null>(null);
  const bereitPruefen = useCallback(() => {
    void fetch('/api/manni/bereit', { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then((d: { bereit?: boolean; grund?: string } | null) => {
      if (!d) return;
      setOffline(d.bereit === false ? (d.grund === 'guthaben' ? 'Offline\nGuthaben leer' : d.grund === 'budget' ? 'Offline\nBudget erreicht' : d.grund === 'kein-zugang' ? 'Offline\nkein KI-Zugang' : 'Offline\nAnbieter gestört') : null);
    }).catch(() => undefined);
  }, []);
  useEffect(() => { bereitPruefen(); }, [bereitPruefen]);
  // Der Strom lebt außerhalb der Zustände: das Dock erfährt nur, OB Text kommt und welches Werkzeug läuft (gleiche Werte → kein Neuzeichnen).
  const strom = useRef(stromSpeicher()).current;
  const [stromText, setStromText] = useState(false);
  const [werkzeugJetzt, setWerkzeugJetzt] = useState<string | null>(null);
  const [vorlesen, setVorlesen] = useState(false);
  const fadenRef = useRef('');
  const logRef = useRef<HTMLDivElement>(null);
  const amEnde = useRef(true);
  const feld = useRef<HTMLTextAreaElement>(null);
  const fragRef = useRef<(t: string) => void>(() => {});
  const stimme = useStimme(satz => fragRef.current(satz));
  // Hören (14.12.): über UNSEREN Server (whisper.cpp), nie die Browser-Erkennung — die schickt den Ton in Chrome an Google. Kann der Server
  // nicht zuhören, gibt es im Dock kein Mikrofon (Tippen geht immer).
  const [gerufen, setGerufen] = useState(false);
  // Von selbst (14.12.): beim Öffnen sagt Manni ungefragt, was hängt — Regeln ohne KI (lib/manni/runde.ts); ein Tipp schickt die Frage dazu.
  const [runde, setRunde] = useState<{ satz: string; punkte: RundePunkt[] } | null>(null);
  useEffect(() => {
    let ab = false;
    setRunde(null);
    fetch(`/api/manni/runde?space=${space}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null))
      .then(j => { if (!ab && j?.ok && Array.isArray(j.punkte)) setRunde({ satz: String(j.satz ?? ''), punkte: j.punkte as RundePunkt[] }); }).catch(() => undefined);
    return () => { ab = true; };
  }, [space]);
  // Barge-in (Audit 18.12.): spricht die Person, während Manni vorliest, hört er auf.
  const stimmeRef = useRef(stimme); stimmeRef.current = stimme;
  const ohr = useManniOhr({ onSatz: t => { setGerufen(false); fragRef.current(t); }, onGeweckt: () => setGerufen(true), onUnterbrechen: () => { if (stimmeRef.current.spricht) stimmeRef.current.schweig(); }, pausiert: stimme.spricht || denkt });
  // Gerufen, dann nur Stille (Prüfung 18.12.): endet die Aufnahme ohne Satz, steht die Zeile nicht für immer auf „Ja?“.
  useEffect(() => { if (!ohr.hoert) setGerufen(false); }, [ohr.hoert]);

  useEffect(() => { try { setVorlesen(localStorage.getItem(MERKER_STIMME) === 'an'); } catch { /* ohne Speicher: aus */ } }, []);

  // ── Gespräche: der jüngste Thread des Bereichs kommt MIT Nachrichten zurück (wie im Chat-Fenster); die Liste klappt auf. ──
  const [faeden, setFaeden] = useState<FadenKurz[] | null>(null);
  const [listeOffen, setListeOffen] = useState(false);
  const beruehrt = useRef(false);
  useEffect(() => {
    let lebt = true;
    fadenRef.current = ''; beruehrt.current = false;
    setZuege([]); setFaeden(null);
    void faedenLaden(space).then(async fs => {
      if (!lebt) return;
      setFaeden(fs ?? []);
      const erster = fs?.[0];
      if (!erster || beruehrt.current) return;
      const ns = await fadenLaden(erster.id, space);
      if (!lebt || beruehrt.current || !ns?.length) return;
      fadenRef.current = erster.id;
      amEnde.current = true;
      setZuege(zuegeAusFaden(ns));
    });
    fetch(`/api/manni/empfang?space=${space}`).then(r => (r.ok ? r.json() : null)).then((d: { text?: string } | null) => { if (lebt) setGruss(typeof d?.text === 'string' ? d.text : ''); }).catch(() => setGruss(''));
    return () => { lebt = false; };
  }, [space]);

  const gespraechOeffnen = useCallback(async (f: FadenKurz) => {
    if (denkt) return;
    beruehrt.current = true; setListeOffen(false); stimme.schweig();
    const ns = await fadenLaden(f.id, space);
    fadenRef.current = f.id; amEnde.current = true;
    setZuege(ns ? zuegeAusFaden(ns) : [{ id: neuId(), wer: 'manni', text: 'Dieses Gespräch ließ sich gerade nicht laden.' }]);
  }, [denkt, space, stimme]);
  const neuesGespraech = useCallback(() => {
    if (denkt) return;
    beruehrt.current = true; fadenRef.current = ''; setZuege([]); setListeOffen(false); stimme.schweig();
    requestAnimationFrame(() => feld.current?.focus());
  }, [denkt, stimme]);

  // ── Mitscrollen nur, wenn man unten ist (Audit 18.12.): wer nach oben liest, wird nicht weggerissen. ──
  const zumEnde = useCallback((immer = false) => {
    const el = logRef.current;
    if (el && (immer || amEnde.current)) el.scrollTop = el.scrollHeight;
  }, []);
  const beimRollen = () => { const el = logRef.current; if (el) amEnde.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; };
  useEffect(() => { const b = requestAnimationFrame(() => zumEnde()); return () => cancelAnimationFrame(b); }, [zuege, denkt, zumEnde]);
  const wachsen = useCallback(() => zumEnde(), [zumEnde]);

  /** Eine Karte entscheiden — wie der Knopf im Stapel: aus der Sitzung, mit Stand und `per`. */
  const karteSetzen = (id: string, k: Partial<Karte>) => setZuege(z => z.map(x => (x.karten?.some(c => c.id === id) ? { ...x, karten: x.karten.map(c => (c.id === id ? { ...c, ...k } : c)) } : x)));
  // Sperre gegen doppelte Entscheidungen (Prüfung 18.12.): je Karte (Klick, Wort, „Alle freigeben“) und für Sammel-Läufe (Wort, Knopf).
  const inArbeit = useRef(new Set<string>());
  const sammelLaeuft = useRef(false);
  const [sammelt, setSammelt] = useState(false);
  const entscheiden = useCallback(async (k: Karte, entscheidung: 'freigeben' | 'ablehnen', per: Per) => {
    if (inArbeit.current.has(k.id)) return false;
    inArbeit.current.add(k.id);
    karteSetzen(k.id, { zustand: 'arbeit', meldung: undefined });
    try {
      const e = await karteEntscheiden(k, entscheidung, per);
      karteSetzen(k.id, e.patch);
      if (e.perKlick) karteFokussieren(k.id);
      window.dispatchEvent(new Event('make-mission-neu'));
      return e.gut;
    } finally { inArbeit.current.delete(k.id); }
  }, []);

  // Rechts (oder in einem anderen Fenster) entschieden: die Karten hier ziehen nach, statt offen stehen zu bleiben (Prüfung 18.12.).
  useEffect(() => {
    const nachziehen = () => {
      fetch(`/api/manni/stapel?space=${space}&alle=1`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then((s: { vorschlaege?: StapelZeile[] } | null) => {
        if (!s) return;
        const stand = new Map((s.vorschlaege ?? []).map(v => [v.id, v.status ?? '']));
        setZuege(z => (z.some(x => x.karten?.some(k => k.zustand === 'offen' && ENDSTAND[stand.get(k.id) ?? '']))
          ? z.map(x => (x.karten ? { ...x, karten: x.karten.map(k => (k.zustand === 'offen' && ENDSTAND[stand.get(k.id) ?? ''] && !inArbeit.current.has(k.id) ? { ...k, zustand: ENDSTAND[stand.get(k.id)!], meldung: 'Schon entschieden.' } : k)) } : x))
          : z));
      }).catch(() => undefined);
    };
    window.addEventListener('make-mission-neu', nachziehen);
    return () => window.removeEventListener('make-mission-neu', nachziehen);
  }, [space]);

  const alleFreigeben = useCallback(async (frei: Karte[]) => {
    if (sammelLaeuft.current) return;
    sammelLaeuft.current = true; setSammelt(true);
    try { for (const k of frei) await entscheiden(k, 'freigeben', 'klick'); } finally { sammelLaeuft.current = false; setSammelt(false); }
  }, [entscheiden]);

  // „Manni fragen“ / „Mit <Head> sprechen“ (Prüfung 18.12.): in Vision Control nimmt das Dock die Frage an — Text ins Feld, Bezug für die nächste
  // Nachricht (nur Art + geprüfte Kennung, `crmBezugAus`). Das schwebende Chat-Fenster ist dann gar nicht gebaut (PanelWahl).
  // `senden: true` (⌘K „Manni fragen: …“, Audit 18.12.): die Frage geht sofort los.
  const [bezug, setBezug] = useState<CrmBezug | null>(null);
  // Dateien und Fotos ins Gespräch (18.12., DockAnhang.tsx): hochgeladen über die Aufgaben-Ablage, die Nachricht trägt nur die Kennungen.
  const anhang = useDockAnhaenge(space);
  const anhangRef = useRef(anhang); anhangRef.current = anhang;
  // Ein Seitenwechsel nimmt den Bezug zurück (wie im Chat-Fenster).
  useEffect(() => { setBezug(null); }, [pfad]);
  useEffect(() => {
    const fragen = (e: Event) => {
      if (!missionSichtbar()) return;
      const detail = (e as CustomEvent).detail;
      const b = crmBezugAus(detail);
      if (b) setBezug(b);
      const d = detail && typeof detail === 'object' ? detail as { text?: unknown; senden?: unknown } : {};
      if (typeof d.text === 'string' && d.text.trim()) {
        if (d.senden === true) { fragRef.current(d.text.slice(0, 2000)); return; }
        setEingabe(d.text.slice(0, 2000));
      }
      requestAnimationFrame(() => feld.current?.focus());
    };
    window.addEventListener(MANNI_FRAGEN_EREIGNIS, fragen);
    return () => window.removeEventListener(MANNI_FRAGEN_EREIGNIS, fragen);
  }, []);

  /** Stopp, während Manni denkt (Prüfung 18.12.): bricht den Zug im Browser ab — der Server speichert nichts Halbes. */
  const abbruch = useRef<AbortController | null>(null);
  const sag = (text: string, mehr: Partial<Zug> = {}) => setZuege(z => [...z, { id: neuId(), wer: 'manni', text, ...mehr }]);

  const frag = useCallback(async (text: string) => {
    // Nur eine Datei ohne Satz: ein fester Satz bittet um den Vorschlag, wohin sie gehört. Solange ein Upload läuft, wird nicht gesendet.
    const q = text.trim() || (anhangRef.current.liste.length ? NUR_ANHANG_TEXT : '');
    if (!q || denkt || sammelLaeuft.current || anhangRef.current.laedt > 0) return;
    setEingabe(''); setFehler(false); setBefehlWahl(0);
    beruehrt.current = true; amEnde.current = true;
    const ich: Zug = { id: neuId(), wer: 'ich', text: q };
    // Ein reines Ja/„alle“/Nein entscheidet die offenen Karten der jüngsten Antwort MIT Karten — eine Rückfrage oder ein Hinweis von Manni
    // dazwischen (ohne Karten) zählt nicht (Prüfung 18.12.). Ohne das Modell.
    const wort = jaNein(q);
    const letzte = [...zuege].reverse().find(z => z.wer === 'manni' && !!z.karten?.length);
    const alleOffen = (letzte?.karten ?? []).filter(k => k.zustand === 'offen');
    // Karten nach Text Dritter, die nach außen gehen, Geld betreffen oder löschen, nimmt ein Ja per Wort nie an — nur der Klick (Rechte-Prüfung 13.12.).
    // Seit dem Audit 18.12. gilt das für Geld, Außenwirkung und Löschen IMMER (der Server lehnt `per: 'wort'` dort ab).
    const offen = wort && wort !== 'nein' ? alleOffen.filter(k => !k.nurKlick && !brauchtKlick(k)) : alleOffen;
    if (wort && alleOffen.length && !offen.length) {
      setZuege(z => [...z, ich, { id: neuId(), wer: 'manni', text: alleOffen.some(brauchtKlick) ? `${PER_KLICK_TEXT} Tipp direkt auf „Ja, freigeben“ an der Karte.` : 'Diese Karte entstand, nachdem fremder Text im Gespräch war — bitte prüf sie und tipp direkt auf „Ja“ an der Karte.' }]);
      karteFokussieren(alleOffen[0].id);
      return;
    }
    if (wort && offen.length) {
      setZuege(z => [...z, ich]);
      // „alle“ gibt nur frei, was auch der Server in eine Sammelfreigabe nimmt (`sammelTauglich`) — der Rest braucht je einen Blick (Prüfung 18.12.).
      // Bei genau einer Karte ist „alle“ dasselbe wie „ja“.
      const wahl = wort === 'alle' && offen.length > 1 ? offen.filter(k => k.sammel) : offen;
      const einzeln = alleOffen.length - wahl.length;
      if (!wahl.length) {
        const satz = 'Diese Karten gebe ich nicht gesammelt frei — sie ändern mehr als einen Entwurf. Tipp bitte bei jeder einzeln auf „Ja“.';
        sag(satz);
        if (vorlesen) stimme.lies(satz);
        return;
      }
      const w = kartenFuer(wort === 'alle' && wahl.length === 1 ? 'ja' : wort, wahl.map(k => k.id));
      if (w.nachfrage) { sag(w.nachfrage); return; }
      sammelLaeuft.current = true; setSammelt(true);
      let gut = 0;
      try {
        for (const id of w.ids) { const k = wahl.find(x => x.id === id)!; if (await entscheiden(k, wort === 'nein' ? 'ablehnen' : 'freigeben', 'wort')) gut++; }
      } finally { sammelLaeuft.current = false; setSammelt(false); }
      const rest = einzeln && wort !== 'nein' ? ` ${einzeln === 1 ? 'Eine Karte braucht' : `${einzeln} Karten brauchen`} deinen Klick einzeln.` : '';
      const antwort = (wort === 'nein' ? 'Verworfen.' : gut === w.ids.length ? 'Erledigt.' : `${gut} von ${w.ids.length} erledigt — bei den anderen steht, was fehlt.`) + rest;
      sag(antwort);
      if (gut) setFreut(n => n + 1);
      if (vorlesen) stimme.lies(antwort);
      return;
    }
    // Ansichten der Hülle per Satz (19.12.): Stadt-Blick, Morgen-Briefing, Brain-Netz — erkannt im Code, sofort offen, ohne KI-Kosten.
    const sicht = sichtBefehl(q);
    if (sicht) {
      let gesagt = '';
      if (sicht.art === 'stadt' && staedte.some(st => st.id === sicht.stadt && (!sicht.ort || st.orte.some(o => o.id === sicht.ort)))) {
        stadtBlickOeffnen({ stadt: sicht.stadt, ...(sicht.ort ? { ort: sicht.ort } : {}), ...(sicht.rundgang ? { rundgang: true } : {}) });
        gesagt = `Geöffnet: ${sicht.titel} von oben.`;
      } else if (sicht.art === 'briefing') {
        fensterSetzen([]);
        router.push(WEG.manni(space));
        window.setTimeout(() => window.dispatchEvent(new Event(BRIEFING_STARTEN)), 400);
        gesagt = 'Das Briefing läuft.';
      } else if (sicht.art === 'brain') {
        router.push(WEG.manniBrain(space));
        gesagt = 'Geöffnet: das Brain als Netz.';
      }
      if (gesagt) { setZuege(z => [...z, ich, { id: neuId(), wer: 'manni', text: gesagt }]); return; }
    }
    // „öffne …“ ohne Modell (13.12., T1): eindeutige Seiten gehen SOFORT auf — kein Warten, keine KI-Kosten. Sonst antwortet Manni wie bisher.
    const direkt = oeffnenBefehl(q, space);
    if (direkt?.length) {
      if (direkt.length === 1) buehneOeffnen(router, direkt[0].href, direkt[0].titel); else fensterSetzen(direkt.map(d => ({ titel: d.titel, href: d.href })));
      setZuege(z => [...z, ich, { id: neuId(), wer: 'manni', text: `Geöffnet: ${direkt.map(d => d.titel).join(', ')}.` }]);
      return;
    }
    // Anhänge dieser Nachricht aus dem Feld nehmen — geht der Zug nicht durch, kommen sie zurück (wie der Text).
    const mit = anhangRef.current.nimm();
    setZuege(z => [...z, mit.length ? { ...ich, anhaenge: mit.map(a => ({ id: a.id, name: a.name })) } : ich]);
    setDenkt(true); strom.setze(STROM_LEER); setStromText(false); setWerkzeugJetzt(null);
    const start = Date.now();
    const ctrl = new AbortController();
    abbruch.current = ctrl;
    // Ansichten öffnen, SOBALD Manni sie wählt (13.12., B2): die erste als Seite, ab der zweiten im Raster nebeneinander (höchstens vier).
    const geoeffnet: Fenster[] = [];
    const oeffnen = (f: Fenster) => {
      if (geoeffnet.some(x => x.href === f.href)) return;
      geoeffnet.push(f);
      if (geoeffnet.length === 1) buehneOeffnen(router, f.href, f.titel); else fensterSetzen(geoeffnet);
    };
    let schritte: Schritt[] = [];
    try {
      const r = await postMitStrom('/api/kimmi', { message: q, zoeFaden: fadenRef.current || 'neu', space, anfrageId: zufallsUuid(), buehne: true, ansicht: pfad, ...(bezug ? { bezug } : {}), ...(mit.length ? { anhaenge: mit.map(a => ({ art: 'datei', id: a.id })) } : {}) }, e => {
        const jetzt = strom.lies();
        if (e.art === 'buehne') {
          oeffnen({ titel: e.titel, href: e.href });
          // Den jüngsten „öffnet eine Ansicht“-Schritt mit dem Titel beschriften („öffnet Rechnungen ✓“).
          const i = jetzt.schritte.map(s => s.name === 'ansicht_zeigen' && !s.titel).lastIndexOf(true);
          if (i >= 0) { schritte = jetzt.schritte.map((s, j) => (j === i ? { ...s, titel: e.titel } : s)); strom.setze({ ...jetzt, schritte }); }
        } else if (e.art === 'text') {
          strom.setze({ ...jetzt, text: jetzt.text + e.text }); setStromText(true);
        } else {
          schritte = schrittNach(jetzt.schritte, e.name, e.status);
          strom.setze({ ...jetzt, schritte });
          setWerkzeugJetzt(e.status === 'laeuft' ? e.name : schritte.some(s => s.stand === 'laeuft') ? schritte.filter(s => s.stand === 'laeuft').at(-1)!.name : null);
        }
      }, { signal: ctrl.signal });
      if (ctrl.signal.aborted) {
        // Gestoppt: nichts Halbes — die Frage bleibt im Feld (lief schon ein Werkzeug, steht im Thread, was gewirkt hat).
        sag('Angehalten.');
        setEingabe(x => x || q); anhangRef.current.zurueck(mit);
        window.dispatchEvent(new Event('make-mission-neu'));
        return;
      }
      if (r.netz) throw new Error('netz');
      const d = (r.body ?? {}) as { reply?: string; nachrichtId?: unknown; kostenCent?: unknown; ohneBeleg?: unknown; fadenId?: unknown; ok?: unknown; ran?: unknown; buehne?: { titel?: unknown; href?: unknown }; buehnen?: { titel?: unknown; href?: unknown }[]; vorschlagIds?: unknown };
      if (typeof d.fadenId === 'string' && d.fadenId) { fadenRef.current = d.fadenId; void faedenLaden(space).then(fs => { if (fs) setFaeden(fs); }); }
      if (d.ok === false) { setEingabe(x => x || q); setFehler(true); anhangRef.current.zurueck(mit); }
      const ziel = d.buehne && typeof d.buehne.href === 'string' && d.buehne.href.startsWith('/os') && typeof d.buehne.titel === 'string' ? { href: d.buehne.href, titel: d.buehne.titel } : undefined;
      const antwort = r.unterbrochen ? 'Die Verbindung ist abgerissen — frag mich bitte noch einmal.' : d.reply ?? 'Dazu habe ich gerade keine Antwort.';
      // Karten, die Manni in DIESER Antwort vorbereitet hat — genau die Kennungen, die der Server für diesen Zug meldet (`vorschlagIds`,
      // Prüfung 18.12.); nur ohne das Feld (alter Server) wie früher nach der Zeit. Ja/Nein direkt darunter.
      const ids = Array.isArray(d.vorschlagIds) ? new Set(d.vorschlagIds.filter((x): x is string => typeof x === 'string')) : null;
      const vonDiesemZug = (v: StapelZeile) => (ids ? ids.has(v.id) : !!v.zeit && Date.parse(v.zeit) >= start - 2000);
      const karten: Karte[] = ids && !ids.size ? [] : await fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' }).then(x => (x.ok ? x.json() : { vorschlaege: [] }))
        .then((s: { vorschlaege?: StapelZeile[] }) => (s.vorschlaege ?? []).filter(v => v.status === 'offen' && vonDiesemZug(v)).map(karteAus))
        .catch(() => []);
      const ran: Lauf[] = Array.isArray(d.ran) ? (d.ran as Lauf[]).filter(x => x && typeof x.agent === 'string') : [];
      setZuege(z => [...z, {
        id: neuId(), wer: 'manni', text: antwort, frage: q,
        ...(r.unterbrochen ? {} : { ki: true as const }),
        ...(ziel ? { ansicht: ziel } : {}), ...(karten.length ? { karten } : {}), ...(ran.length ? { ran } : {}), ...(schritte.length ? { schritte } : {}),
        ...(typeof d.nachrichtId === 'string' ? { nachrichtId: d.nachrichtId } : {}),
        ...(typeof d.kostenCent === 'number' && d.kostenCent > 0 ? { kostenCent: d.kostenCent } : {}),
        ...(Array.isArray(d.ohneBeleg) ? { ohneBeleg: d.ohneBeleg.filter((x): x is string => typeof x === 'string') } : {}),
      }]);
      // Ohne Strom (Rückfall auf JSON) kommen die Ansichten erst hier — dieselbe Regel: eine = Seite, mehrere = Raster.
      for (const b of Array.isArray(d.buehnen) ? d.buehnen : ziel ? [ziel] : []) {
        if (typeof b.href === 'string' && /^\/os(?:[/?#]|$)/.test(b.href) && typeof b.titel === 'string') oeffnen({ titel: b.titel, href: b.href });
      }
      if (d.ok !== false) setFreut(n => n + 1);
      bereitPruefen();
      if (vorlesen) stimme.lies(fuerStimme(antwort));
      // Plan & Freigaben rechts neu lesen (ein Vorschlag kann dazugekommen sein).
      window.dispatchEvent(new Event('make-mission-neu'));
    } catch {
      if (ctrl.signal.aborted) { sag('Angehalten.'); setEingabe(x => x || q); }
      else { sag('Ich bin gerade nicht erreichbar.'); setEingabe(x => x || q); setFehler(true); }
      anhangRef.current.zurueck(mit);
    } finally {
      if (abbruch.current === ctrl) abbruch.current = null;
      strom.setze(STROM_LEER); setStromText(false); setWerkzeugJetzt(null); setDenkt(false);
    }
  }, [denkt, space, pfad, router, stimme, vorlesen, zuege, entscheiden, bezug, strom, bereitPruefen]);
  const anhalten = useCallback(() => { abbruch.current?.abort(); stimme.schweig(); }, [stimme]);
  fragRef.current = t => { void frag(t); };

  // ── Tastatur (Audit 18.12.): ⌘J ins Feld · Esc hält eine laufende Antwort bzw. das Vorlesen an (nicht, wenn ein Dialog offen ist). ──
  const denktRef = useRef(denkt); denktRef.current = denkt;
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'j') { e.preventDefault(); feld.current?.focus(); return; }
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        if (denktRef.current) { e.preventDefault(); anhalten(); } else if (stimmeRef.current.spricht) stimmeRef.current.schweig();
      }
    };
    window.addEventListener('keydown', taste);
    return () => window.removeEventListener('keydown', taste);
  }, [anhalten]);

  // ── „/“-Befehle und ↑ ──
  const befehle = useMemo(() => befehleFuer(eingabe, space), [eingabe, space]);
  const [befehlWahl, setBefehlWahl] = useState(0);
  const befehlAusfuehren = (b: Befehl) => {
    setEingabe(''); setBefehlWahl(0);
    if (b.art === 'frage') { void frag(b.wert); return; }
    buehneOeffnen(router, b.wert, b.text.replace(/^Öffnen: /, ''));
    setZuege(z => [...z, { id: neuId(), wer: 'manni', text: `Geöffnet: ${b.text.replace(/^Öffnen: /, '')}.` }]);
  };
  const letzteFrage = () => [...zuege].reverse().find(z => z.wer === 'ich')?.text ?? '';

  // ── Push-to-talk: Leertaste halten, solange das Feld leer ist ──
  const ptt = useRef(false);
  const tasteImFeld = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (befehle.length) {
      if (e.key === 'ArrowDown') { e.preventDefault(); setBefehlWahl(i => Math.min(befehle.length - 1, i + 1)); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); setBefehlWahl(i => Math.max(0, i - 1)); return; }
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); befehlAusfuehren(befehle[Math.min(befehlWahl, befehle.length - 1)]); return; }
      if (e.key === 'Escape') { e.preventDefault(); setEingabe(''); return; }
    }
    if (e.key === 'ArrowUp' && !eingabe) { const f = letzteFrage(); if (f) { e.preventDefault(); setEingabe(f); } return; }
    if (e.key === ' ' && !eingabe && ohr.moeglich && !denkt) {
      e.preventDefault();
      if (!e.repeat && !ptt.current) { ptt.current = true; stimme.schweig(); ohr.einmal(); }
      return;
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void frag(eingabe); }
  };
  const loslassen = (e: React.KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === ' ' && ptt.current) { ptt.current = false; ohr.fertig(); } };
  const pttWeg = () => { if (ptt.current) { ptt.current = false; ohr.fertig(); } };

  const zustand: FigurZustand = fehler ? 'fehler' : (ohr.hoert && (ohr.spricht || gerufen || !ohr.wach)) || ohr.schreibt ? 'hoert' : stimme.spricht || stromText ? 'spricht' : denkt ? 'denkt' : 'ruhig';
  const zeile = ohr.schreibt ? 'Ich schreibe mit …' : gerufen ? 'Ja?' : ohr.hoert && !ohr.wach ? 'Ich höre zu …' : denkt ? (werkzeugJetzt ? `${ASSISTENT_NAME} ${werkzeugText(werkzeugJetzt)} …` : `${ASSISTENT_NAME} denkt …`) : stimme.spricht ? `${ASSISTENT_NAME} spricht` : ohr.wach ? `Sag „${ASSISTENT_NAME}, …“` : 'Bereit';

  const mikro = () => { if (ohr.hoert && !ohr.wach) ohr.stopp(); else { stimme.schweig(); ohr.einmal(); } };
  const stimmeUmschalten = () => {
    const w = !vorlesen; setVorlesen(w); if (!w) stimme.schweig();
    try { if (w) localStorage.setItem(MERKER_STIMME, 'an'); else localStorage.removeItem(MERKER_STIMME); } catch { /* egal */ }
  };

  // ── Freigaben-Pille (1024–1279 px, ohne rechte Spalte) ──
  const schmal = useMedien('(max-width: 1279px)');
  const [freigabenZahl, setFreigabenZahl] = useState(0);
  const [blatt, setBlatt] = useState(false);
  const zaehlen = useCallback(() => {
    if (!schmal) return;
    fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' }).then(r => (r.ok ? r.json() : null)).then((d: { offen?: unknown } | null) => { if (d) setFreigabenZahl(Number(d.offen) || 0); }).catch(() => undefined);
  }, [schmal, space]);
  useSichtbarLaden(zaehlen, 60_000);
  useEffect(() => {
    if (!blatt) return;
    const zu = (e: KeyboardEvent) => { if (e.key === 'Escape') setBlatt(false); };
    window.addEventListener('keydown', zu);
    return () => window.removeEventListener('keydown', zu);
  }, [blatt]);

  // ── Stabile Werte für die gemerkten Nachrichten ──
  const aktionen = useMemo<ZugAktionen>(() => ({
    kopieren: t => { void navigator.clipboard?.writeText(t).catch(() => undefined); },
    nochmal: f => fragRef.current(f),
    vorlesen: t => { stimmeRef.current.schweig(); stimmeRef.current.lies(fuerStimme(t)); },
    kannVorlesen: stimme.kannSprechen,
    oeffnen: href => router.push(href),
    // Daumen: sofort zeigen, beim Server festhalten (nur Metadaten); schlägt es fehl, geht die Anzeige zurück.
    bewerten: (z, wert, grund) => {
      const faden = fadenRef.current;
      if (!z.nachrichtId || !faden) return;
      const vorher = z.daumen;
      const setze = (d: Zug['daumen']) => setZuege(zs => zs.map(x => { if (x.id !== z.id) return x; const { daumen: _weg, ...rest } = x; return d ? { ...rest, daumen: d } : rest; }));
      setze(wert ? { wert, ...(grund ? { grund } : {}) } : undefined);
      void fetch('/api/agenten/faden', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ aktion: 'bewerten', fadenId: faden, space, nachrichtId: z.nachrichtId, wert, ...(grund ? { grund } : {}) }) })
        .then(r => { if (!r.ok) setze(vorher); }).catch(() => setze(vorher));
    },
  }), [stimme.kannSprechen, router, space]);
  const kartenKontext = useMemo<DockKarten>(() => ({
    space, gesperrt: sammelt || denkt, sammelt,
    entscheiden: (k, e, per) => { void entscheiden(k, e, per); },
    alleFreigeben: frei => { void alleFreigeben(frei); },
  }), [space, sammelt, denkt, entscheiden, alleFreigeben]);

  const knopf = { minHeight: 44, minWidth: 44, borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', fontSize: 13, padding: '0 12px' } as const;
  const heute = localDay();

  return (
    <aside className="mission-dock" aria-label={`Vision Control — ${ASSISTENT_NAME}`}>
      {/* Neue Hülle (18.12., F3b): oben der Schalter Privat · Business — gewechselt wird nur per Klick (Manni wechselt nie). */}
      <VisionModusSchalter />
      <div style={{ display: 'flex', alignItems: 'center', gap: schmal ? 6 : 10, padding: schmal ? '10px 8px 6px 10px' : '14px 12px 8px 16px' }}>
        {/* Manni als Licht (F3b); ohne WebGL die bekannte Figur. In Ruhe steht er groß in der Mitte — hier ist sein Platz dann leer (app/globals.css). */}
        <LichtManni zustand={zustand} groesse={schmal ? 44 : 64} huepfer={freut} modus={space} anker="dock" />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: schmal ? 17 : 20, fontWeight: 650, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ASSISTENT_NAME}</div>
          <div role="status" title={offline ? `${offline.replace('\n', ' — ')}: Freigaben, „Was hängt“ und alle Seiten gehen weiter.` : undefined} style={{ fontSize: 13, lineHeight: 1.3, whiteSpace: 'pre-line', color: offline && !denkt ? BEDEUTUNG_FARBE.achtung : FARBE.inkDim, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{offline && !denkt ? offline : zeile}</div>
        </div>
        {schmal && freigabenZahl > 0 && (
          <button type="button" className="mission-freigaben-pille" onClick={() => setBlatt(true)} aria-haspopup="dialog" aria-label={`${freigabenZahl} Freigaben öffnen`}
            style={{ ...knopf, alignItems: 'center', gap: 6, borderRadius: 999, color: BEDEUTUNG_FARBE.achtung, borderColor: BEDEUTUNG_FARBE.achtung, whiteSpace: 'nowrap', flexShrink: 0, padding: '0 10px' }}>
            {freigabenZahl} warten
          </button>
        )}
        {gespraechKosten(zuege) > 0 && <span title="Gemessene KI-Kosten dieses Gesprächs" style={{ fontSize: 12, color: FARBE.inkLeise, whiteSpace: 'nowrap' }}>Gespräch {kostenText(gespraechKosten(zuege))}</span>}
        <button type="button" onClick={() => setListeOffen(o => !o)} aria-expanded={listeOffen} aria-controls="manni-gespraeche" aria-label="Gespräche" title="Gespräche" style={{ ...knopf, padding: 0 }}>☰</button>
        <button type="button" onClick={neuesGespraech} disabled={denkt} aria-label="Neues Gespräch" title="Neues Gespräch (das alte bleibt in der Liste)" style={{ ...knopf, padding: '0 10px' }}>Neu</button>
        <button type="button" onClick={() => missionSetzen(false)} title="Vision Control verlassen (⌘⇧M)" aria-label="Vision Control verlassen" style={{ ...knopf, padding: 0 }}>✕</button>
      </div>

      {listeOffen && (
        <nav id="manni-gespraeche" aria-label="Gespräche" style={{ margin: '0 12px 8px', maxHeight: '40vh', overflowY: 'auto', border: `1px solid ${FARBE.linieWeich}`, borderRadius: ECKE.flach, background: FARBE.flaeche }}>
          {faeden === null ? <div style={{ padding: 12 }}><div className="manni-skelett" style={{ height: 36 }} /></div>
            : faeden.length === 0 ? <p style={{ fontSize: 13, color: FARBE.inkDim, margin: 0, padding: 12 }}>Noch keine Gespräche in diesem Bereich.</p>
              : faeden.map(f => (
                <button key={f.id} type="button" onClick={() => void gespraechOeffnen(f)} aria-current={f.id === fadenRef.current || undefined}
                  style={{ display: 'grid', width: '100%', textAlign: 'left', gap: 2, padding: '8px 12px', minHeight: 44, border: 'none', borderBottom: `1px solid ${FARBE.linieWeich}`, background: f.id === fadenRef.current ? FARBE.flaecheHoch : 'transparent', color: FARBE.ink, cursor: 'pointer', font: 'inherit' }}>
                  <span style={{ fontSize: 14, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{f.titel || 'Gespräch'}</span>
                  <span style={{ fontSize: 12, color: FARBE.inkLeise }}>{wannText(f.aktualisiert, heute)}</span>
                </button>
              ))}
        </nav>
      )}

      <div ref={logRef} onScroll={beimRollen} className="manni-log" role="log" aria-live="polite" aria-relevant="additions" aria-busy={denkt}
        style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '8px 16px', display: 'flex', flexDirection: 'column', gap: 14 }}>
        {zuege.length === 0 && (
          <div style={{ fontSize: 15, lineHeight: 1.5, color: FARBE.ink }}>
            {gruss || `Hallo, ich bin ${ASSISTENT_NAME}. Sag mir, woran wir arbeiten — ich hole die passende Ansicht in die Mitte.`}
            {runde && (
              <div data-manni="runde" style={{ marginTop: 12, display: 'grid', gap: 6 }}>
                <div style={{ fontSize: 13, color: FARBE.inkDim }}>{runde.satz}</div>
                {runde.punkte.map(p => (
                  <button key={p.id} type="button" onClick={() => void frag(p.frage)} title={p.frage}
                    style={{ ...knopf, minHeight: 48, textAlign: 'left', padding: '8px 12px', display: 'grid', gap: 2 }}>
                    <span style={{ fontSize: 14, fontWeight: 600, color: FARBE.ink }}>{p.titel}</span>
                    <span style={{ fontSize: 13, color: p.ton === 'achtung' ? BEDEUTUNG_FARBE.achtung : FARBE.inkDim }}>{p.warum}</span>
                  </button>
                ))}
              </div>
            )}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
              {einstiegeFuer(space).map(e => (
                <button key={e.etikett} type="button" onClick={() => void frag(e.frage)} title={e.frage} style={{ ...knopf, borderRadius: 22 }}>{e.etikett}</button>
              ))}
            </div>
            <p style={{ fontSize: 12, color: FARBE.inkLeise, margin: '12px 0 0' }}>Tipp: „/“ zeigt Befehle · ⌘J springt ins Feld · Leertaste halten = sprechen.</p>
          </div>
        )}
        <DockKartenKontext.Provider value={kartenKontext}>
          {zuege.map(z => <ZugAnsicht key={z.id} z={z} aktionen={aktionen} KartenTeil={ZugKarten} />)}
        </DockKartenKontext.Provider>
        {denkt && <EntstehendeAntwort speicher={strom} name={ASSISTENT_NAME} onWachsen={wachsen} />}
      </div>

      <form onSubmit={e => { e.preventDefault(); void frag(eingabe); }} {...anhang.ziehen} style={{ padding: 12, borderTop: `1px solid ${FARBE.linieWeich}`, display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
        {befehle.length > 0 && (
          <div role="listbox" id="manni-befehle" aria-label="Befehle" style={{ position: 'absolute', left: 12, right: 12, bottom: '100%', marginBottom: 6, maxHeight: '45vh', overflowY: 'auto', background: FARBE.flaecheHoch, border: `1px solid ${FARBE.linie}`, borderRadius: ECKE.flach, padding: 4, boxShadow: `0 18px 40px -16px ${VISION.schattenTief}`, zIndex: 3 }}>
            {befehle.map((b, i) => (
              <button key={b.id} type="button" role="option" aria-selected={i === befehlWahl} onMouseEnter={() => setBefehlWahl(i)} onMouseDown={ev => ev.preventDefault()} onClick={() => befehlAusfuehren(b)}
                style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, minHeight: 40, padding: '6px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 14, color: FARBE.ink, background: i === befehlWahl ? FARBE.flaeche : 'transparent' }}>
                <span aria-hidden style={{ color: b.art === 'frage' ? AKZENT_MODUS : FARBE.inkLeise, width: 16 }}>{b.art === 'frage' ? '✦' : '↗'}</span>{b.text}
              </button>
            ))}
          </div>
        )}
        {bezug && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: FARBE.inkDim }}>
            <span style={{ flex: 1, minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Bezug: {CRM_BEZUG_LABEL[bezug.art]}</span>
            <button type="button" onClick={() => setBezug(null)} aria-label="Bezug lösen" style={{ ...knopf, padding: 0 }}>✕</button>
          </div>
        )}
        <AnhangChips a={anhang} />
        <textarea ref={feld} value={eingabe} onChange={e => { setEingabe(e.target.value); setBefehlWahl(0); }} rows={2} placeholder={`Sag ${ASSISTENT_NAME}, was zu tun ist … ( / für Befehle)`}
          aria-label={`Nachricht an ${ASSISTENT_NAME}`} aria-keyshortcuts="Meta+J" aria-controls={befehle.length ? 'manni-befehle' : undefined}
          onKeyDown={tasteImFeld} onKeyUp={loslassen} onBlur={pttWeg}
          style={{ resize: 'none', width: '100%', boxSizing: 'border-box', fontSize: 16, lineHeight: 1.4, padding: '10px 12px', borderRadius: ECKE.eingabe, border: `1px solid ${FARBE.linie}`, background: FARBE.grund, color: FARBE.ink }} />
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {ohr.moeglich && (
            <button type="button" onClick={mikro} aria-pressed={ohr.hoert && !ohr.wach} aria-label={ohr.hoert && !ohr.wach ? 'Sprechen beenden' : 'Einmal sprechen'} title="Einmal sprechen (oder Leertaste halten) — der Ton wird auf unserem Server abgeschrieben und sofort gelöscht"
              style={{ ...knopf, display: 'inline-flex', alignItems: 'center', gap: 6, color: ohr.hoert && !ohr.wach ? AKZENT_MODUS : FARBE.ink }}>
              {ohr.hoert ? <span className="manni-pegel" data-laut={ohr.spricht ? 'an' : 'aus'} aria-hidden><span /><span /><span /></span> : <span aria-hidden>🎙</span>}
              {ohr.hoert && !ohr.wach ? 'Fertig' : 'Sprechen'}
            </button>
          )}
          {ohr.moeglich && <button type="button" onClick={() => ohr.weckwortSetzen(!ohr.wach)} aria-pressed={ohr.wach} aria-label={`Weckwort „${ASSISTENT_NAME}“ ${ohr.wach ? 'ausschalten' : 'einschalten'}`} title={`Weckwort auf diesem Gerät: ${ASSISTENT_NAME} hört dauernd zu und reagiert nur, wenn ein Satz mit „${ASSISTENT_NAME}“ beginnt — alles andere wird verworfen, nichts gespeichert`} style={{ ...knopf, padding: 0, color: ohr.wach ? AKZENT_MODUS : FARBE.inkDim }}><span aria-hidden>👂</span></button>}
          {stimme.kannSprechen && <button type="button" onClick={stimmeUmschalten} aria-pressed={vorlesen} aria-label={vorlesen ? 'Antworten nicht mehr vorlesen' : 'Antworten vorlesen'} title="Antworten vorlesen" style={{ ...knopf, padding: 0, color: vorlesen ? AKZENT_MODUS : FARBE.inkDim }}><span aria-hidden>{vorlesen ? '🔊' : '🔈'}</span></button>}
          <AnhangKnoepfe a={anhang} stil={knopf} gesperrt={denkt} />
          {denkt
            ? <button type="button" onClick={anhalten} title={`${ASSISTENT_NAME} anhalten (Esc)`} aria-keyshortcuts="Escape" style={{ ...knopf, flex: 1, fontWeight: 600 }}>■ Stopp</button>
            : <button type="submit" disabled={sammelt || anhang.laedt > 0 || (!eingabe.trim() && !anhang.liste.length)} style={{ ...knopf, flex: 1, background: AKZENT_MODUS, color: FARBE.grund, border: 'none', fontWeight: 600, opacity: sammelt || anhang.laedt > 0 || (!eingabe.trim() && !anhang.liste.length) ? 0.5 : 1 }}>Senden</button>}
        </div>
        {ohr.fehler && <div role="alert" style={{ fontSize: 13, color: BEDEUTUNG_FARBE.achtung }}>{ohr.fehler}</div>}
      </form>

      {blatt && (
        <>
          <div className="mission-blatt-hinter" onClick={() => setBlatt(false)} aria-hidden />
          <div className="mission-blatt" role="dialog" aria-modal="true" aria-label="Freigaben">
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: 4 }}>
              <button type="button" onClick={() => setBlatt(false)} aria-label="Freigaben schließen" style={{ ...knopf, padding: 0 }}>✕</button>
            </div>
            <FreigabenListe space={space} onZahl={setFreigabenZahl} />
          </div>
        </>
      )}
    </aside>
  );
}
