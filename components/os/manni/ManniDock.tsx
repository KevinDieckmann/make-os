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
// Bewertung 19.12.: Fehler mit Ausweg (Hinweis mit Grund + „Nochmal senden“ — derselbe Satz mit derselben `anfrageId`, nichts geht verloren; offline die
// Chips, die ohne KI gehen: Startbefehle und „öffne …“) · das Feld wächst mit dem Text bis acht Zeilen · Symbol-Knöpfe über `SymbolKnopf`, nur „Senden“
// trägt die Hauptfarbe · „Daneben“ an einer Antwort legt ihre Ansicht neben die aktuelle (`fensterDazu`).
// Handy (19.12., `/os/manni?chat=1` ≤ 720 px; Bausteine HandyTeile.tsx, Regeln handy.ts): EIN ruhiger Bildschirm — eine Kopfzeile (zurück · Licht klein ·
// Zustand · „N warten“ · Menü), das Gespräch füllt, unten höchstens vier Vorschläge, das Feld und der große Mikrofon-Knopf (antippen oder halten),
// Büroklammer, Senden. Freigaben als Blatt von unten, eine nach der anderen (nur Tippen); Ansichten als Blatt über dem Gespräch; der aktuelle Schritt
// eines Ablaufs als kompakte Karte über dem Feld. Am Rechner ändert davon nichts etwas (jeder Zweig hängt an `handy`).

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { LichtManni } from './LichtManni';
import { VisionModusSchalter } from './VisionModusSchalter';
import { buehneOeffnen, handyGespraech, FREIGABEN_BLATT_EREIGNIS, type FreigabenBlattWunsch } from './buehne-oeffnen';
import { HandyKopf, HandyMenue, HandyMikro, HandySchritt, HandyVorschlaege, MikroHinweis, useHandyGespraech, useHandyTastatur } from './HandyTeile';
import { FreigabenBlatt } from './FreigabenBlatt';
import { WasKannIchSagen } from './WasKannIchSagen';
import { mikroLage, vorlageMitSatz, vorlageUnberuehrt, type FeldVorlage } from './handy';
import type { FigurZustand } from '@/lib/manni/figur-zeichnung';
import { assistentName } from '@/lib/make-one/assistent';
import { useSpace } from '@/hooks/useSpace';
import { useStimme } from '@/hooks/useStimme';
import { useManniOhr } from '@/hooks/useManniOhr';
import { postMitStrom } from '@/lib/http/strom-client';
import { zufallsUuid } from '@/lib/kennung';
import { BEDEUTUNG_FARBE, FARBE, ECKE, VISION, AKZENT_MODUS } from '@/lib/make-one/design';
import { missionSetzen, missionSichtbar, useMission } from './useMission';
import { fensterDazu, fensterSetzen, type Fenster } from './fenster';
import { ansichtenSammler, dazuGewuenscht } from './buehne-staffel';
import { einstiegeFuer, handyEinstiegeFuer, type HandyEinstieg } from '@/lib/manni/einstiege';
import { befehlSaetze } from '@/lib/manni/befehle';
import { gegenstandVorlagen } from '@/lib/manni/befehle-gegenstand';
import { jaNein, kartenFuer } from '@/lib/manni/ja';
import { MANNI_FRAGEN_EREIGNIS, CRM_BEZUG_LABEL, crmBezugAus, type CrmBezug } from '@/lib/manni/crm-bezug';
import { oeffnenBefehl } from '@/lib/manni/oeffnen';
import { sichtBefehl } from '@/lib/manni/sicht-befehle';
import { useVisionSeiten, visionSeiteSetzen, visionSeiteUmschalten } from './vision-seiten';
import { FELD_ZEILEN_MIN, feldHoehe } from '@/lib/manni/huelle';
import { stadtBlickOeffnen, useStaedte, BRIEFING_STARTEN } from './stadt-blick';
import { buehnenZiel } from '@/lib/manni/buehne';
import { SEITEN_SUCHE } from '@/lib/make-one/seiten';
import { suchPasst } from '@/lib/text/such-norm';
import { fuerStimme as ohneMarkdownFuerStimme, wannText } from '@/lib/make-one/manni-verlauf';
import { localDay } from '@/lib/zeit';
import { WEG } from '@/lib/wege';
import { Erklaert, Hinweis, Knopf, SymbolKnopf, useMedien } from '../ui';
import { AudioLines, Ear, Mic, Volume2, VolumeX } from 'lucide-react';
import { klarMelden, useKlarStand } from './klar-buehne';
import { useGespraechModus } from './useGespraechModus';
import { fehlschlagGrund, ohneKiChips, type Fehlschlag, type OhneKiChip } from '@/lib/manni/offline';
import { befehlErkennen } from '@/lib/manni/befehle';
import type { RundePunkt } from '@/lib/manni/runde';
import type { FadenKurz } from '@/lib/agenten/typen';
import { ArbeitsFaden, arbeitKurzZeigen } from './ArbeitsPlan';
import { planKarte, planNach, planStart, planZu, planAusLauf, schrittZurAnsicht, type ArbeitsPlan } from '@/lib/manni/arbeit-plan';
import { istProzessWerkzeug } from '@/lib/manni/arbeit-prozess';
import { karteAus, naechsteOffene, PER_KLICK_TEXT, type Karte, type Per, type StapelZeile } from './karte';
import { ENDSTAND, ablaufPerKnopf, karteEntscheiden } from './entscheiden';
import { FreigabeKarte, karteFokussieren } from './FreigabeKarte';
import { FreigabenListe, useSichtbarLaden } from './Freigaben';
import { AnhangChips, AnhangKnoepfe, useDockAnhaenge } from './DockAnhang';
import { NUR_ANHANG_TEXT } from '@/lib/manni/chat-anhang';
import { externKnoepfeAus } from '@/lib/manni/extern-adresse';
import { rueckfrageAus } from '@/lib/manni/rueckfrage';
import { antwortBildAus } from '@/lib/manni/antwort-bild';
import { AntwortBildKarte } from './AntwortBild';
import { gespraechKosten, kostenText, EntstehendeAntwort, fadenLaden, faedenLaden, schrittNach, stromSpeicher, STROM_LEER, ZugAnsicht, zuegeAusFaden, werkzeugText, type Lauf, type Schritt, type Zug, type ZugAktionen } from './DockGespraech';

const ASSISTENT_NAME = assistentName();
const MERKER_STIMME = 'make-mission-stimme';
/** Je Gerät: das Mikrofon wurde schon einmal benutzt — die Erklärung „beim ersten Mal …“ entfällt dann (Handy). */
const MERKER_MIKRO = 'make-manni-mikro-bekannt';
const neuId = () => zufallsUuid();

/** Für die Sprachausgabe: ohne Markdown-Zeichen und Verweise in Klammern. */
const fuerStimme = (t: string) => ohneMarkdownFuerStimme(t.replace(/\(([^)]*\/os[^)]*)\)/g, ''));

/** Ein Befehl hinter „/“: eine Einstiegsfrage, der Start eines geführten Ablaufs (`ablauf` — startet ohne Modell) oder eine Ansicht zum Öffnen. */
interface Befehl { id: string; text: string; art: 'frage' | 'oeffnen' | 'vorlage'; wert: string; ablauf?: true; /** Nur `vorlage`: was hinter dem Namen steht — der Cursor kommt davor. */ ende?: string }
type Modus = 'privat' | 'business';
/** Befehle je Modus (18.12., lib/manni/modus.ts): Einstiege, Ansichten und „Nachsehen“ nur aus dem Bereich des Kopf-Schalters — nie fest Business. */
const befehleBauen = (modus: Modus): { einstieg: Befehl[]; ablaeufe: Befehl[]; vorlagen: Befehl[]; seiten: Befehl[]; nachsehen: Befehl[] } => ({
  einstieg: einstiegeFuer(modus).map((e, i) => ({ id: `e${i}`, text: e.etikett, art: 'frage', wert: e.frage })),
  /** Geführte Abläufe (19.12., Tempo): die Startbefehle des Modus aus `BEFEHL_ARTEN` — der Satz startet den Ablauf im Code, ohne Modell. Was schon Einstieg ist, steht nicht doppelt. */
  ablaeufe: befehlSaetze(modus).filter(a => !einstiegeFuer(modus).some(e => e.frage === a.satz)).map((a, i) => ({ id: `a-${a.art}-${i}`, text: a.satz, art: 'frage', wert: a.satz, ablauf: true })),
  /** Abläufe mit Gegenstand (19.12., Assists): die Vorlage kommt ins Eingabefeld, der Cursor an die Stelle des Namens — gesendet wird erst mit Enter. */
  vorlagen: gegenstandVorlagen(modus).map(v => ({ id: `v-${v.id}`, text: v.text, art: 'vorlage', wert: v.anfang, ende: v.ende, ablauf: true })),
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
  if (!q) return [...b.einstieg, ...b.ablaeufe, ...b.vorlagen, ...b.nachsehen, ...b.seiten.slice(0, 4)];
  return [...b.einstieg, ...b.ablaeufe, ...b.vorlagen, ...b.nachsehen, ...b.seiten].filter(x => suchPasst([x.text], q)).slice(0, 8);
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
  // Einklappen (19.12.): eingeklappt bleibt eine schmale Schiene mit dem Licht — das Gespräch bleibt geladen.
  // Klarer Bildschirm (19.12. spät): dort gibt es kein Einklappen — das Gespräch schwebt; die Einklapp-Merker bleiben für „Alles offen“ liegen.
  const klarAnsicht = useKlarStand().ansicht;
  const handyFrueh = useHandyGespraech();
  const klarAn = klarAnsicht === 'klar' && !handyFrueh;
  const seitenMerker = useVisionSeiten();
  const seiten = klarAn ? { ...seitenMerker, links: false } : seitenMerker;
  // Kam eine Antwort, während das Gespräch eingeklappt war, sagt die Schiene „neu“ — bis es wieder aufgeklappt ist.
  const [neueAntwort, setNeueAntwort] = useState(false);
  const zuegeVorher = useRef(0);
  useEffect(() => { if (!seiten.links) setNeueAntwort(false); }, [seiten.links]);
  const pfad = usePathname() ?? '/os';
  const { space } = useSpace();
  const [zuege, setZuege] = useState<Zug[]>([]);
  const zuegeRef = useRef(zuege); zuegeRef.current = zuege;
  useEffect(() => {
    const letzter = zuege[zuege.length - 1];
    if (seiten.links && zuegeVorher.current > 0 && zuege.length > zuegeVorher.current && letzter?.wer === 'manni') setNeueAntwort(true);
    zuegeVorher.current = zuege.length;
  }, [zuege, seiten.links]);
  const [gruss, setGruss] = useState('');
  const [eingabe, setEingabe] = useState('');
  const [denkt, setDenkt] = useState(false);
  const [fehler, setFehler] = useState(false);
  // Ein Zug kam nicht an (19.12.): Grund, der Satz und seine Anfrage-Kennung — „Nochmal senden“ schickt genau ihn noch einmal.
  const [fehlschlag, setFehlschlag] = useState<{ grund: string; frage: string; anfrageId: string; frageZug: string } | null>(null);
  const fehlschlagRef = useRef(fehlschlag); fehlschlagRef.current = fehlschlag;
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
  const stimme = useStimme(satz => fragRef.current(satz), { bereich: space });
  // Handy (19.12.): das Vollbild-Gespräch — alle Handy-Zweige hängen an diesem einen Wert.
  const handy = useHandyGespraech();
  const eingabeRef = useRef(eingabe); eingabeRef.current = eingabe;
  // Eine Vorlage im Feld (Vorschlag „Neue Aufgabe“, „Kontakt notieren“): der gesprochene Satz kommt hinein statt sie zu ersetzen.
  const [vorlage, setVorlage] = useState<(FeldVorlage & { hinweis?: string }) | null>(null);
  const vorlageRef = useRef(vorlage); vorlageRef.current = vorlage;
  const [mikroNeu, setMikroNeu] = useState(false);
  const [mikroAusErklaert, setMikroAusErklaert] = useState(false);
  const [menue, setMenue] = useState(false);
  useEffect(() => { try { setMikroNeu(localStorage.getItem(MERKER_MIKRO) !== 'ja'); } catch { /* ohne Speicher: keine Erklärung merken */ } }, []);
  /** Ein Satz vom Mikrofon: mit einer Vorlage im Feld als EIN Satz (Rahmen + Gesagtes), sonst allein. */
  const gehoert = (t: string) => {
    setMikroNeu(false); try { localStorage.setItem(MERKER_MIKRO, 'ja'); } catch { /* egal */ }
    fragRef.current(vorlageMitSatz(vorlageRef.current, eingabeRef.current, t) ?? t);
  };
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
  // Gesprächsmodus (19.12. spät): reden — Manni antwortet satzweise laut — er hört wieder zu (useGespraechModus.ts, Regel rein in gespraech-schleife.ts).
  // Im Modus hört das Mikrofon auch, während Manni noch denkt (der Satz wartet dann, bis die Antwort fertig ist); beim Vorlesen bleibt es pausiert.
  const [gespraechAn, setGespraechAn] = useState(false);
  const gAnRef = useRef(gespraechAn); gAnRef.current = gespraechAn;
  const modusRef = useRef<{ satz: (t: string) => boolean; unterbrochen: () => void } | null>(null);
  const ohr = useManniOhr({ onSatz: t => { setGerufen(false); if (modusRef.current?.satz(t)) return; gehoert(t); }, onGeweckt: () => setGerufen(true), onUnterbrechen: () => { if (stimmeRef.current.spricht) { stimmeRef.current.schweig(); modusRef.current?.unterbrochen(); } }, pausiert: stimme.spricht || (denkt && !gespraechAn) });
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
    setZuege([]); setFaeden(null); setFehlschlag(null);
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
    beruehrt.current = true; setListeOffen(false); stimme.schweig(); setFehlschlag(null);
    const ns = await fadenLaden(f.id, space);
    fadenRef.current = f.id; amEnde.current = true;
    setZuege(ns ? zuegeAusFaden(ns) : [{ id: neuId(), wer: 'manni', text: 'Dieses Gespräch ließ sich gerade nicht laden.' }]);
  }, [denkt, space, stimme]);
  const neuesGespraech = useCallback(() => {
    if (denkt) return;
    beruehrt.current = true; fadenRef.current = ''; setZuege([]); setListeOffen(false); stimme.schweig(); setFehlschlag(null);
    // Am Handy kein Fokus von selbst — er holte die Tastatur hoch, und gesprochen wird dort meist.
    if (!handyGespraech()) requestAnimationFrame(() => feld.current?.focus());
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
    // Durcharbeiten (19.12.): stand der Fokus auf dieser Karte (Knopf oder Taste J/N), geht er danach zur nächsten offenen Karte derselben Antwort —
    // auf die Karte selbst, nie auf ihren Ja-Knopf. Ein „ja“ aus dem Eingabefeld lässt den Fokus, wo er ist.
    const fokus = document.activeElement as HTMLElement | null;
    const aufKarte = !!fokus?.closest?.('[data-karte]') && !!logRef.current?.contains(fokus);
    karteSetzen(k.id, { zustand: 'arbeit', meldung: undefined });
    try {
      const e = await karteEntscheiden(k, entscheidung, per);
      karteSetzen(k.id, e.patch);
      if (e.perKlick) karteFokussieren(k.id);
      else if (aufKarte && e.patch.zustand && e.patch.zustand !== 'offen' && logRef.current) {
        const weiter = naechsteOffene(zuegeRef.current.find(z => z.karten?.some(c => c.id === k.id))?.karten ?? [], k.id);
        if (weiter) karteFokussieren(weiter, 'karte', logRef.current);
      }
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
      // Am Handy im Vollbild-Gespräch ist das Dock ebenfalls zuständig (z. B. Ergebnis-Knöpfe „… über Manni“ der Schritt-Karte).
      if (!missionSichtbar() && !handyGespraech()) return;
      const detail = (e as CustomEvent).detail;
      const b = crmBezugAus(detail);
      if (b) setBezug(b);
      const d = detail && typeof detail === 'object' ? detail as { text?: unknown; senden?: unknown } : {};
      if (typeof d.text === 'string' && d.text.trim()) {
        if (d.senden === true) { fragRef.current(d.text.slice(0, 2000)); return; }
        setEingabe(d.text.slice(0, 2000));
      }
      if (handyGespraech()) return;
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
    setEingabe(''); setFehler(false); setBefehlWahl(0); setVorlage(null);
    // Derselbe Satz nach einem Fehlschlag (Knopf „Nochmal senden“ oder noch einmal abgeschickt): die alte Frage-Zeile fällt weg, die Anfrage-Kennung
    // bleibt — war der Zug auf dem Server doch gelungen, kommt sein gemerktes Ergebnis zurück, statt doppelt zu laufen.
    const wieder = fehlschlagRef.current?.frage === q ? fehlschlagRef.current : null;
    setFehlschlag(null);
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
        // Am Handy als Blatt über dem Gespräch (wie der Knopf „Brain“ im Menü), sonst die Ansicht Brain auf der Bühne.
        if (handyGespraech()) buehneOeffnen(router, WEG.manniBrain(space), 'Brain'); else router.push(WEG.manniBrain(space));
        gesagt = 'Geöffnet: das Brain als Netz.';
      }
      if (gesagt) { setZuege(z => [...z, ich, { id: neuId(), wer: 'manni', text: gesagt }]); return; }
    }
    // „öffne …“ ohne Modell (13.12., T1): eindeutige Seiten gehen SOFORT auf — kein Warten, keine KI-Kosten. Sonst antwortet Manni wie bisher.
    const direkt = oeffnenBefehl(q, space);
    if (direkt?.length) {
      // Am Handy gibt es kein Raster: mehrere Seiten liegen als Reiter im selben Blatt.
      if (handyGespraech()) direkt.forEach((d, i) => buehneOeffnen(router, d.href, d.titel, { dazu: i > 0 }));
      else if (direkt.length === 1) buehneOeffnen(router, direkt[0].href, direkt[0].titel); else fensterSetzen(direkt.map(d => ({ titel: d.titel, href: d.href })));
      setZuege(z => [...z, ich, { id: neuId(), wer: 'manni', text: `Geöffnet: ${direkt.map(d => d.titel).join(', ')}.` }]);
      return;
    }
    // Anhänge dieser Nachricht aus dem Feld nehmen — geht der Zug nicht durch, kommen sie zurück (wie der Text).
    const mit = anhangRef.current.nimm();
    setZuege(z => [...z.filter(x => x.id !== wieder?.frageZug), mit.length ? { ...ich, anhaenge: mit.map(a => ({ id: a.id, name: a.name })) } : ich]);
    const anfrageId = wieder?.anfrageId ?? zufallsUuid();
    /** Der Zug kam nicht an: Grund merken, Satz und Anhänge zurück ins Feld — nichts geht verloren. */
    const scheitern = (f: Fehlschlag) => {
      setFehlschlag({ grund: fehlschlagGrund(f), frage: q, anfrageId, frageZug: ich.id });
      setEingabe(x => x || q); setFehler(true); anhangRef.current.zurueck(mit);
      bereitPruefen();
    };
    // 23.12. „Woran Manni arbeitet“: der Plan dieses Zugs, gerechnet aus den Ereignissen des Stroms (lib/manni/arbeit-plan.ts). Die Kennung des Zugs
    // verbindet Schritte mit den Fenstern der Bühne („Schritt 2“) und wird die Kennung der Antwort.
    const lauf = neuId();
    let plan: ArbeitsPlan = planStart(lauf, Date.now());
    setDenkt(true); strom.setze({ ...STROM_LEER, plan }); setStromText(false); setWerkzeugJetzt(null);
    const start = Date.now();
    const planSetzen = (p: ArbeitsPlan) => { plan = p; strom.setze({ ...strom.lies(), plan: p }); };
    // Baut Manni einen Ablauf, holt das Dock die Karte schon während des Stroms — das Bild (Fluss) steht dann live am Schritt.
    const prozessKarteHolen = (werkzeug: string) => {
      void fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' }).then(x => (x.ok ? x.json() : { vorschlaege: [] }))
        .then((st: { vorschlaege?: StapelZeile[] }) => {
          for (const v of st.vorschlaege ?? []) {
            if (v.status !== 'offen' || v.werkzeug !== werkzeug || !v.zeit || Date.parse(v.zeit) < start - 2000) continue;
            const k = karteAus(v);
            planSetzen(planKarte(plan, { id: k.id, titel: k.anzeige.titel, werkzeug: k.werkzeug, prozess: k.prozess }));
          }
        }).catch(() => undefined);
    };
    const ctrl = new AbortController();
    abbruch.current = ctrl;
    // Ansichten öffnen, SOBALD Manni sie wählt (13.12., B2): eine als Seite, mehrere im Raster nebeneinander (höchstens vier, die fünfte verdrängt
    // die älteste). Seit 19.12. abends gesammelt (`ansichtenSammler`, buehne-staffel.ts): was Manni im selben Zug kurz nacheinander wählt (parallele
    // Werkzeuge), geht ZUSAMMEN auf — gestaffelt hereingleitend, nie erst eine Seite und gleich danach das Raster darüber.
    const geoeffnet: Fenster[] = [];
    let seiteOffen = false;
    const sammler = ansichtenSammler(plan => {
      if (plan.art === 'seite' && !seiteOffen) { seiteOffen = true; buehneOeffnen(router, plan.fenster[0].href, plan.fenster[0].titel); }
      else if (plan.art === 'raster') fensterSetzen(plan.fenster);
    }, { jetzt: () => Date.now(), nach: (ms, f) => window.setTimeout(f, ms), weg: h => window.clearTimeout(h as number) });
    // „Öffne zusätzlich …“: die Ansicht kommt NEBEN die gerade gezeigte (Raster), statt sie zu ersetzen.
    const dazu = dazuGewuenscht(q) && !handyGespraech();
    const oeffnen = (roh: Fenster) => {
      if (geoeffnet.some(x => x.href === roh.href)) return;
      // Die Marke „Schritt N“ am Fenster: der Schritt, der diese Ansicht geöffnet hat.
      const nr = schrittZurAnsicht(plan, roh.href);
      const f: Fenster = nr ? { ...roh, schritt: { lauf, nr } } : roh;
      if (nr) arbeitKurzZeigen({ lauf, nr });
      geoeffnet.push(f);
      if (dazu && !f.rolle) {
        const hier = `${window.location.pathname}${window.location.search}`.replace(/([?&])fenster=1(&|$)/, '$1').replace(/[?&]$/, '');
        const weg = window.location.pathname;
        const titel = SEITEN_SUCHE.find(s => s.href.split(/[?#]/)[0] === weg)?.titel ?? 'Aktuelle Ansicht';
        if (weg !== f.href.split(/[?#]/)[0] && !weg.startsWith('/os/manni')) { fensterDazu(f, { titel, href: hier }); return; }
      }
      // Handy: die erste Ansicht als Blatt über dem Gespräch, jede weitere als Reiter dazu (kein Raster, kein Seitenwechsel — das Gespräch bleibt stehen).
      if (handyGespraech()) { buehneOeffnen(router, f.href, f.titel, { dazu: geoeffnet.length > 1 }); return; }
      sammler.dazu(f);
    };
    let schritte: Schritt[] = [];
    try {
      const r = await postMitStrom('/api/kimmi', { message: q, zoeFaden: fadenRef.current || 'neu', space, anfrageId, buehne: true, ansicht: pfad, ...(gAnRef.current ? { stimme: true } : {}), ...(bezug ? { bezug } : {}), ...(mit.length ? { anhaenge: mit.map(a => ({ art: 'datei', id: a.id })) } : {}) }, e => {
        planSetzen(planNach(plan, e.art === 'werkzeug' ? { art: 'werkzeug', name: e.name, status: e.status } : e.art === 'buehne' ? { art: 'buehne', titel: e.titel, href: e.href } : { art: 'text' }, Date.now()));
        if (e.art === 'werkzeug' && e.status === 'vorgeschlagen' && istProzessWerkzeug(e.name)) prozessKarteHolen(e.name);
        const jetzt = strom.lies();
        if (e.art === 'buehne') {
          oeffnen({ titel: e.titel, href: e.href, ...(e.rolle ? { rolle: e.rolle } : {}), ...(e.mehr ? { mehr: e.mehr } : {}) });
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
      if (r.netz) { scheitern({ netz: true }); return; }
      const d = (r.body ?? {}) as { reply?: string; fehler?: unknown; error?: unknown; nachrichtId?: unknown; kostenCent?: unknown; ohneBeleg?: unknown; fadenId?: unknown; ok?: unknown; ran?: unknown; buehne?: { titel?: unknown; href?: unknown }; buehnen?: { titel?: unknown; href?: unknown; rolle?: unknown }[]; zusammenhang?: { mehr?: unknown }; vorschlagIds?: unknown; extern?: unknown; bild?: unknown; rueckfrage?: unknown };
      if (typeof d.fadenId === 'string' && d.fadenId) { fadenRef.current = d.fadenId; void faedenLaden(space).then(fs => { if (fs) setFaeden(fs); }); }
      // Kein Ergebnis (abgerissen, abgelehnt, Modell nicht erreichbar): kein „Ich bin gerade nicht erreichbar.“ — ein Hinweis mit Grund und „Nochmal senden“.
      if (r.unterbrochen || d.ok === false || r.status >= 400) {
        const kurz = (x: unknown) => (typeof x === 'string' && x.trim() ? x : null);
        scheitern({ unterbrochen: !!r.unterbrochen, status: r.status, satz: r.unterbrochen ? null : kurz(d.reply) ?? kurz(d.fehler) ?? (r.status >= 400 && typeof d.error === 'string' && d.error.length <= 200 ? d.error : null) });
        window.dispatchEvent(new Event('make-mission-neu'));
        return;
      }
      const ziel = d.buehne && typeof d.buehne.href === 'string' && d.buehne.href.startsWith('/os') && typeof d.buehne.titel === 'string' ? { href: d.buehne.href, titel: d.buehne.titel } : undefined;
      const antwort = d.reply ?? 'Dazu habe ich gerade keine Antwort.';
      // Karten, die Manni in DIESER Antwort vorbereitet hat — genau die Kennungen, die der Server für diesen Zug meldet (`vorschlagIds`,
      // Prüfung 18.12.); nur ohne das Feld (alter Server) wie früher nach der Zeit. Ja/Nein direkt darunter.
      const ids = Array.isArray(d.vorschlagIds) ? new Set(d.vorschlagIds.filter((x): x is string => typeof x === 'string')) : null;
      const vonDiesemZug = (v: StapelZeile) => (ids ? ids.has(v.id) : !!v.zeit && Date.parse(v.zeit) >= start - 2000);
      const karten: Karte[] = ids && !ids.size ? [] : await fetch(`/api/manni/stapel?space=${space}`, { cache: 'no-store' }).then(x => (x.ok ? x.json() : { vorschlaege: [] }))
        .then((s: { vorschlaege?: StapelZeile[] }) => (s.vorschlaege ?? []).filter(v => v.status === 'offen' && vonDiesemZug(v)).map(karteAus))
        .catch(() => []);
      const ran: Lauf[] = Array.isArray(d.ran) ? (d.ran as Lauf[]).filter(x => x && typeof x.agent === 'string') : [];
      // Ohne Strom (JSON-Rückfall) kennt der Plan noch keine Werkzeuge — dann aus `ran`. Karten des Zugs hängen am Schritt, der sie vorbereitet hat.
      if (!plan.schritte.some(x => x.werkzeug) && ran.length) plan = planAusLauf(lauf, ran);
      for (const k of karten) plan = planKarte(plan, { id: k.id, titel: k.anzeige.titel, werkzeug: k.werkzeug, prozess: k.prozess });
      plan = planZu(plan, Date.now());
      const arbeit = plan;
      setZuege(z => [...z, {
        id: lauf, wer: 'manni', arbeit, text: antwort, frage: q, ki: true as const,
        ...(ziel ? { ansicht: ziel } : {}), ...(karten.length ? { karten } : {}), ...(ran.length ? { ran } : {}), ...(schritte.length ? { schritte } : {}),
        ...(typeof d.nachrichtId === 'string' ? { nachrichtId: d.nachrichtId } : {}),
        ...(typeof d.kostenCent === 'number' && d.kostenCent > 0 ? { kostenCent: d.kostenCent } : {}),
        ...(Array.isArray(d.ohneBeleg) ? { ohneBeleg: d.ohneBeleg.filter((x): x is string => typeof x === 'string') } : {}),
        // 19.12.: Knöpfe nach außen (LinkedIn/WhatsApp/Anruf/Mail) — nur geprüfte Adressen (Allowlist), geöffnet nur per Klick.
        ...(externKnoepfeAus(d.extern).length ? { extern: externKnoepfeAus(d.extern) } : {}),
        // 25.12.: Rückfrage mit Knöpfen — erneut geprüft; ein Klick schickt die Antwort als nächste Nachricht.
        ...(rueckfrageAus(d.rueckfrage) ? { rueckfrage: rueckfrageAus(d.rueckfrage)! } : {}),
        // 22.12. (A3): EIN Bild zur Antwort — erneut durch die Prüfstelle; was nicht passt, erscheint nicht.
        ...(antwortBildAus(d.bild) ? { bild: antwortBildAus(d.bild)! } : {}),
      }]);
      // Ohne Strom (Rückfall auf JSON) kommen die Ansichten erst hier — dieselbe Regel: eine = Seite, mehrere = Raster.
      for (const b of Array.isArray(d.buehnen) ? d.buehnen : ziel ? [ziel] : []) {
        if (typeof b.href !== 'string' || !/^\/os(?:[/?#]|$)/.test(b.href) || typeof b.titel !== 'string') continue;
        // 22.12. (A2): Zusammenhang — Rolle je Ansicht, die Zahl der übrigen Bezüge am Hauptfenster.
        const rolle = 'rolle' in b && (b.rolle === 'haupt' || b.rolle === 'bezug') ? b.rolle : undefined;
        const mehr = rolle === 'haupt' && typeof d.zusammenhang?.mehr === 'number' ? d.zusammenhang.mehr : 0;
        oeffnen({ titel: b.titel, href: b.href, ...(rolle ? { rolle } : {}), ...(mehr > 0 ? { mehr } : {}) });
      }
      sammler.fertig();
      setFreut(n => n + 1);
      bereitPruefen();
      // Im Gesprächsmodus liest der Modus satzweise selbst vor.
      if (vorlesen && !gAnRef.current) stimme.lies(fuerStimme(antwort));
      // Plan & Freigaben rechts neu lesen (ein Vorschlag kann dazugekommen sein).
      window.dispatchEvent(new Event('make-mission-neu'));
    } catch {
      if (ctrl.signal.aborted) { sag('Angehalten.'); setEingabe(x => x || q); anhangRef.current.zurueck(mit); }
      else scheitern({});
    } finally {
      if (abbruch.current === ctrl) abbruch.current = null;
      strom.setze(STROM_LEER); setStromText(false); setWerkzeugJetzt(null); setDenkt(false);
    }
  }, [denkt, space, pfad, router, stimme, vorlesen, zuege, entscheiden, bezug, strom, bereitPruefen, staedte]);
  const anhalten = useCallback(() => { abbruch.current?.abort(); stimme.schweig(); }, [stimme]);
  fragRef.current = t => { void frag(t); };
  const nochmalSenden = useCallback(() => { const f = fehlschlagRef.current; if (f) fragRef.current(f.frage); }, []);
  // Ohne KI (19.12.): Startbefehle starten den geführten Ablauf direkt über seine Route (kein Modell, auch ganz ohne KI-Zugang); „öffne …“ geht
  // über den vorhandenen Weg im Code (`oeffnenBefehl`). Der Bereich ist der des Modus — nie aus dem Satz.
  const ohneKiWahl = useCallback(async (c: OhneKiChip) => {
    if (c.art === 'oeffnen') { fragRef.current(c.satz); return; }
    const art = befehlErkennen(c.satz, space)?.art;
    if (!art) return;
    const r = await ablaufPerKnopf(space, art);
    setZuege(z => [...z, { id: neuId(), wer: 'ich', text: c.satz }, { id: neuId(), wer: 'manni', text: r.ok ? r.meldung : r.fehler }]);
  }, [space]);

  // ── Tastatur (Audit 18.12.): ⌘J ins Feld · Esc hält eine laufende Antwort bzw. das Vorlesen an (nicht, wenn ein Dialog offen ist). ──
  const denktRef = useRef(denkt); denktRef.current = denkt;
  useEffect(() => {
    const taste = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && !e.shiftKey && e.key.toLowerCase() === 'j') { e.preventDefault(); visionSeiteSetzen('links', false); window.setTimeout(() => feld.current?.focus(), 60); return; }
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
    if (b.art === 'vorlage') {
      // Nur vorfüllen: die Person tippt den Namen an der Cursor-Stelle und sendet selbst.
      const text = `${b.wert}${b.ende ?? ''}`;
      setEingabe(text);
      window.setTimeout(() => { const f = feld.current; if (f) { f.focus(); f.setSelectionRange(b.wert.length, b.wert.length); } }, 0);
      return;
    }
    if (b.art === 'frage') { void frag(b.wert); return; }
    buehneOeffnen(router, b.wert, b.text.replace(/^Öffnen: /, ''));
    setZuege(z => [...z, { id: neuId(), wer: 'manni', text: `Geöffnet: ${b.text.replace(/^Öffnen: /, '')}.` }]);
  };
  const letzteFrage = () => [...zuege].reverse().find(z => z.wer === 'ich')?.text ?? '';

  // ── Das Feld wächst mit dem Text bis acht Zeilen, danach rollt es in sich (Regel rein: `feldHoehe`). Verborgen (eingeklappt) wird nicht gemessen. ──
  useEffect(() => {
    const el = feld.current;
    if (!el) return;
    el.style.height = '';
    if (el.offsetParent === null) return;
    const st = getComputedStyle(el);
    const zahl = (w: string) => parseFloat(w) || 0;
    const h = feldHoehe({ inhalt: el.scrollHeight, zeile: zahl(st.lineHeight), polster: zahl(st.paddingTop) + zahl(st.paddingBottom), rahmen: zahl(st.borderTopWidth) + zahl(st.borderBottomWidth) });
    el.style.height = `${h.hoehe}px`;
    el.style.overflowY = h.rollt ? 'auto' : 'hidden';
  }, [eingabe, seiten.links]);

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
    // Eine unberührte Vorlage (Handy-Vorschlag) geht nicht leer los — erst kommt der eigene Satz hinein.
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (vorlageUnberuehrt(vorlageRef.current, eingabe)) return; void frag(eingabe); }
  };
  const loslassen = (e: React.KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === ' ' && ptt.current) { ptt.current = false; ohr.fertig(); } };
  const pttWeg = () => { if (ptt.current) { ptt.current = false; ohr.fertig(); } };

  const zustand: FigurZustand = fehler ? 'fehler' : (ohr.hoert && (ohr.spricht || gerufen || !ohr.wach)) || ohr.schreibt ? 'hoert' : stimme.spricht || stromText ? 'spricht' : denkt ? 'denkt' : 'ruhig';
  const zeile = ohr.schreibt ? 'Ich schreibe mit …' : gerufen ? 'Ja?' : ohr.hoert && !ohr.wach ? 'Ich höre zu …' : denkt ? (werkzeugJetzt ? `${ASSISTENT_NAME} ${werkzeugText(werkzeugJetzt)} …` : `${ASSISTENT_NAME} denkt …`) : stimme.spricht ? `${ASSISTENT_NAME} spricht` : ohr.wach ? `Sag „${ASSISTENT_NAME}, …“` : 'Bereit';

  const mikro = () => { if (ohr.hoert && !ohr.wach) ohr.stopp(); else { stimme.schweig(); ohr.einmal(); } };
  const gespraech = useGespraechModus({ an: gespraechAn, setAn: setGespraechAn, ohr, stimme, denkt, zuege, strom, frag: t => fragRef.current(t), entscheiden: (k, e, per) => entscheiden(k, e, per), aufbereiten: fuerStimme });
  modusRef.current = gespraech;
  // Klarer Bildschirm (19.12. spät): was gerade läuft, melden — die Regel, welche Tafel schwebt, steht rein in klar-zustand.ts.
  const offeneKarte = zuege.slice(-2).some(z => z.karten?.some(k => k.zustand === 'offen'));
  // 23.12.: das Bild der jüngsten Antwort (Plan, Trichter …) — hält die Blase auf dem klaren Bildschirm, steht im Gesprächsmodus unter dem Untertitel.
  const letztesBild = zuege.at(-1)?.bild;
  const [imFeld, setImFeld] = useState(false);
  useEffect(() => {
    klarMelden({ tippt: imFeld || !!eingabe.trim(), hoert: ohr.hoert && !ohr.wach, antwortet: denkt || stimme.spricht || ohr.schreibt, offeneKarte, gespraechFrisch: beruehrt.current && zuege.length > 0, bild: !!letztesBild });
  }, [imFeld, eingabe, ohr.hoert, ohr.wach, ohr.schreibt, denkt, stimme.spricht, offeneKarte, zuege.length, letztesBild]);
  // Klarheit 22.12.: im klaren Bildschirm ist die Eingabe zugeklappt EINE Zeile (`data-zu`, CSS in globals.css) — Symbole und Mehrzeilenfeld erst bei
  // Fokus. Das Zuklappen wartet kurz, damit ein Klick auf ein Symbol (Safari fokussiert Knöpfe nicht) nicht ins Leere geht. Läuft etwas, bleibt sie offen.
  const [feldOffen, setFeldOffen] = useState(false);
  const zuklappen = useRef<number | null>(null);
  useEffect(() => {
    if (zuklappen.current) window.clearTimeout(zuklappen.current);
    if (imFeld) { setFeldOffen(true); return; }
    zuklappen.current = window.setTimeout(() => setFeldOffen(false), 300);
    return () => { if (zuklappen.current) window.clearTimeout(zuklappen.current); };
  }, [imFeld]);
  const eingabeZu = !handy && !feldOffen && !denkt && !ohr.hoert && !gespraechAn && !bezug && anhang.liste.length === 0 && anhang.laedt === 0 && !eingabe.includes('\n');
  // Ein neuer Wechsel zählt als Regung: die Blase bleibt danach noch eine Weile stehen.
  useEffect(() => { if (zuege.length) klarMelden({}, true); }, [zuege.length]);
  const stimmeUmschalten = () => {
    const w = !vorlesen; setVorlesen(w); if (!w) stimme.schweig();
    try { if (w) localStorage.setItem(MERKER_STIMME, 'an'); else localStorage.removeItem(MERKER_STIMME); } catch { /* egal */ }
  };

  // ── Freigaben-Pille (1024–1279 px, ohne rechte Spalte) ──
  const schmal = useMedien('(max-width: 1279px)');
  const [freigabenZahl, setFreigabenZahl] = useState(0);
  const [blatt, setBlatt] = useState(false);
  /** Handy: bei welcher Karte das Freigaben-Blatt beginnt (aus der Schritt-Karte „Zur Karte“). */
  const [blattStart, setBlattStart] = useState<string | undefined>(undefined);
  useEffect(() => {
    const auf = (e: Event) => { setBlattStart((e as CustomEvent<FreigabenBlattWunsch>).detail?.id); setBlatt(true); };
    window.addEventListener(FREIGABEN_BLATT_EREIGNIS, auf);
    return () => window.removeEventListener(FREIGABEN_BLATT_EREIGNIS, auf);
  }, []);
  // Handy: geht die Bildschirm-Tastatur auf, rückt das Gespräch in den sichtbaren Teil und rollt ans Ende — das Feld bleibt über der Tastatur.
  useHandyTastatur(handy, offen => { if (offen) { amEnde.current = true; requestAnimationFrame(() => zumEnde(true)); } });
  const blattZu = useCallback(() => { setBlatt(false); setBlattStart(undefined); }, []);
  const menueZu = useCallback(() => setMenue(false), []);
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
  const pfadRef = useRef(pfad); pfadRef.current = pfad;
  const aktionen = useMemo<ZugAktionen>(() => ({
    // „Daneben“ (19.12.): die Ansicht der Antwort neben die gerade gezeigte Seite legen (Raster, höchstens vier). In der Ruhe — oder wenn sie
    // schon die gezeigte Seite ist — gibt es kein Daneben: dann öffnet sie einfach.
    daneben: f => {
      const p = pfadRef.current.replace(/\/+$/, '');
      if (p === '/os/manni' || f.href.split(/[?#]/)[0] === p) { router.push(f.href); return; }
      fensterDazu(f, { titel: SEITEN_SUCHE.find(s => s.href.split(/[?#]/)[0] === p)?.titel ?? 'Aktuelle Ansicht', href: p });
    },
    kopieren: t => { void navigator.clipboard?.writeText(t).catch(() => undefined); },
    nochmal: f => fragRef.current(f),
    vorlesen: t => { stimmeRef.current.schweig(); stimmeRef.current.lies(fuerStimme(t)); },
    kannVorlesen: stimme.kannSprechen,
    // Am Handy als Blatt über dem Gespräch — der Verlauf des Gesprächs bleibt, ein Tipp auf „‹“ bringt es zurück.
    oeffnen: href => { if (!(handy && buehneOeffnen(router, href, 'Ansicht'))) router.push(href); },
    // Nur am Handy: unter einer Antwort, die etwas direkt erledigt hat, der Weg zum Zurücknehmen (Protokoll der Freigaben, als Blatt).
    ...(handy ? { rueckgaengig: () => { buehneOeffnen(router, WEG.freigaben('protokoll', space), 'Letzte Aktionen'); } } : {}),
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
    // 22.12. (A6): „Warum?“ geöffnet — nur der Zeitpunkt, einmal je Antwort (der Server setzt ihn nur beim ersten Mal); Fehler bleiben still.
    warum: z => {
      const faden = fadenRef.current;
      if (!z.nachrichtId || !faden) return;
      void fetch('/api/agenten/faden', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ aktion: 'warum', fadenId: faden, space, nachrichtId: z.nachrichtId }) }).catch(() => undefined);
    },
  }), [stimme.kannSprechen, router, space, handy]);
  const kartenKontext = useMemo<DockKarten>(() => ({
    space, gesperrt: sammelt || denkt, sammelt,
    entscheiden: (k, e, per) => { void entscheiden(k, e, per); },
    alleFreigeben: frei => { void alleFreigeben(frei); },
  }), [space, sammelt, denkt, entscheiden, alleFreigeben]);

  const knopf = { minHeight: 44, minWidth: 44, borderRadius: ECKE.knopf, border: `1px solid ${FARBE.linie}`, background: FARBE.flaeche, color: FARBE.ink, cursor: 'pointer', fontSize: 13, padding: '0 12px' } as const;
  const heute = localDay();
  /** Was ohne KI geht — als Chips (Startbefehle, „öffne …“); gezeigt, solange kein Modell erreichbar ist. */
  const ohneKiTeil = (
    <div data-manni="ohne-ki" role="group" aria-label="Geht ohne KI" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 8 }}>
      {ohneKiChips(space).map(c => (
        <button key={c.satz} type="button" onClick={() => void ohneKiWahl(c)} title={c.art === 'ablauf' ? 'Startet die geführte Runde — ohne KI' : 'Öffnet die Seite — ohne KI'} style={{ ...knopf, borderRadius: 22 }}>{c.etikett}</button>
      ))}
    </div>
  );

  // ── Handy: Mikrofon-Lage, was sich senden lässt, die Wahl eines Vorschlags ──
  const lage = mikroLage({ moeglich: ohr.moeglich, hoert: ohr.hoert, wach: ohr.wach, spricht: ohr.spricht, schreibt: ohr.schreibt });
  const vorlageSteht = vorlageUnberuehrt(vorlage, eingabe);
  const vorlagePasst = !!vorlage && eingabe.startsWith(vorlage.anfang) && eingabe.endsWith(vorlage.ende);
  const sendbar = (!!eingabe.trim() && !vorlageSteht) || anhang.liste.length > 0;
  const mikroGross = !sendbar && lage !== 'aus' && lage !== 'unbekannt';
  const handyWahl = (e: HandyEinstieg) => {
    if (e.art === 'freigaben') { setBlattStart(undefined); setBlatt(true); return; }
    if (e.art === 'frage') { if (e.frage) void frag(e.frage); return; }
    // Vorlage: der Rahmen steht im Feld — ohne Fokus (keine Tastatur von selbst); gesprochen oder getippt wird zwischen Anfang und Ende.
    const v = { anfang: e.anfang ?? '', ende: e.ende ?? '', ...(e.hinweis ? { hinweis: e.hinweis } : {}) };
    setVorlage(v); setEingabe(`${v.anfang}${v.ende}`); setFehler(false);
  };
  /** „Was kann ich sagen?“ (22.12.): Satz ins Feld setzen — nie senden; am Rechner den Fokus ans Feldende (am Handy keine Tastatur von selbst). */
  const satzInsFeld = (satz: string) => {
    setVorlage(null); setEingabe(satz); setFehler(false); setBefehlWahl(0);
    if (handy) return;
    requestAnimationFrame(() => { const el = feld.current; if (el) { el.focus(); el.setSelectionRange(satz.length, satz.length); } });
  };
  const mikroStart = () => { stimme.schweig(); setMikroAusErklaert(false); ohr.einmal(); };

  return (
    <aside className="mission-dock" data-handy={handy ? 'an' : undefined} aria-label={`Vision Control — ${ASSISTENT_NAME}`}>
      {/* Griff am Rand: klappt das Gespräch ein bzw. auf (⌥1) — die Bühne bekommt den Platz zum Arbeiten. */}
      <button type="button" className="vision-griff vision-griff-links" onClick={() => visionSeiteUmschalten('links')} aria-expanded={!seiten.links}
        aria-label={seiten.links ? 'Gespräch aufklappen' : 'Gespräch einklappen'} title={seiten.links ? 'Gespräch aufklappen (⌥1)' : 'Gespräch einklappen (⌥1) · nur die Bühne: ⌥0'}>
        <span aria-hidden>{seiten.links ? '›' : '‹'}</span>
      </button>
      {/* Schiene (nur eingeklappt sichtbar): das Licht zeigt weiter, ob Manni denkt oder spricht; die Zahl sagt, was auf ein Ja wartet. */}
      <div className="vision-schiene">
        <button type="button" className="vision-schiene-knopf" onClick={() => { visionSeiteSetzen('links', false); window.setTimeout(() => feld.current?.focus(), 60); }} aria-label={`${ASSISTENT_NAME} — Gespräch aufklappen`} title={`${ASSISTENT_NAME} — Gespräch aufklappen (⌘J)`}>
          {seiten.links && <LichtManni zustand={zustand} groesse={40} huepfer={freut} modus={space} anker="dock" />}
        </button>
        {(denkt || neueAntwort) && <span role="status" className="vision-schiene-wort" data-neu={neueAntwort && !denkt ? 'an' : undefined}>{denkt ? 'denkt' : 'neu'}</span>}
        {freigabenZahl > 0 && <span className="vision-schiene-zahl" title={`${freigabenZahl} Freigaben warten`}>{freigabenZahl}</span>}
      </div>
      {/* Neue Hülle (18.12., F3b): oben der Schalter Privat · Business — gewechselt wird nur per Klick (Manni wechselt nie). */}
      {handy && (
        <HandyKopf name={ASSISTENT_NAME} zeile={offline && !denkt ? offline.replace('\n', ' — ') : zeile} achtung={!!offline && !denkt}
          licht={<LichtManni zustand={zustand} groesse={32} huepfer={freut} modus={space} anker="kopf" />}
          wartet={freigabenZahl} menueOffen={menue} onFreigaben={() => { setBlattStart(undefined); setBlatt(true); }} onMenue={() => setMenue(true)} />
      )}
      {!handy && <VisionModusSchalter />}
      {!handy && <div className="manni-dock-kopf" style={{ display: 'flex', alignItems: 'center', gap: schmal ? 6 : 10, padding: schmal ? '10px 8px 6px 10px' : '14px 12px 8px 16px' }}>
        {/* Manni als Licht (F3b); ohne WebGL die bekannte Figur. In Ruhe steht er groß in der Mitte — hier ist sein Platz dann leer (app/globals.css). */}
        {!seiten.links && <LichtManni zustand={zustand} groesse={schmal ? 44 : 64} huepfer={freut} modus={space} anker="dock" />}
        {/* Fehler im Bild 19.12.: der Name brach zu „M…“ ab — er behält seine Breite, die Kosten weichen (kürzen mit „…“). */}
        <div style={{ minWidth: 72, flex: '1 1 auto' }}>
          <div style={{ fontSize: schmal ? 17 : 20, fontWeight: 650, color: FARBE.ink, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ASSISTENT_NAME}</div>
          <div role="status" title={offline ? `${offline.replace('\n', ' — ')}: Freigaben, „Was hängt“ und alle Seiten gehen weiter.` : undefined} style={{ fontSize: 13, lineHeight: 1.3, whiteSpace: 'pre-line', color: offline && !denkt ? BEDEUTUNG_FARBE.achtung : FARBE.inkDim, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{offline && !denkt ? offline : zeile}</div>
        </div>
        {schmal && freigabenZahl > 0 && (
          <button type="button" className="mission-freigaben-pille" onClick={() => setBlatt(true)} aria-haspopup="dialog" aria-label={`${freigabenZahl} Freigaben öffnen`}
            style={{ ...knopf, alignItems: 'center', gap: 6, borderRadius: 999, color: BEDEUTUNG_FARBE.achtung, borderColor: BEDEUTUNG_FARBE.achtung, whiteSpace: 'nowrap', flexShrink: 0, padding: '0 10px' }}>
            {freigabenZahl} warten
          </button>
        )}
        {gespraechKosten(zuege) > 0 && <span title={`Gemessene KI-Kosten dieses Gesprächs: ${kostenText(gespraechKosten(zuege))}`} style={{ fontSize: 12, color: FARBE.inkLeise, whiteSpace: 'nowrap', minWidth: 0, flex: '0 1 auto', overflow: 'hidden', textOverflow: 'ellipsis' }}>Gespräch {kostenText(gespraechKosten(zuege))}</span>}
        <button type="button" onClick={() => setListeOffen(o => !o)} aria-expanded={listeOffen} aria-controls="manni-gespraeche" aria-label="Gespräche" title="Gespräche" style={{ ...knopf, padding: 0 }}>☰</button>
        <button type="button" onClick={neuesGespraech} disabled={denkt} aria-label="Neues Gespräch" title="Neues Gespräch (das alte bleibt in der Liste)" style={{ ...knopf, padding: '0 10px' }}>Neu</button>
        <button type="button" onClick={() => missionSetzen(false)} title="Vision Control verlassen (⌘⇧M)" aria-label="Vision Control verlassen" style={{ ...knopf, padding: 0 }}>✕</button>
      </div>}

      {listeOffen && !handy && (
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
            {offline
              ? <div style={{ marginTop: 12 }}><Hinweis art="achtung" titel={offline.replace('\n', ' — ')}>Fragen an {ASSISTENT_NAME} gehen gerade nicht. Das geht ohne KI:{ohneKiTeil}</Hinweis></div>
              : !handy && (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                  {einstiegeFuer(space).map(e => (
                    <button key={e.etikett} type="button" onClick={() => void frag(e.frage)} title={e.frage} style={{ ...knopf, borderRadius: 22 }}>{e.etikett}</button>
                  ))}
                </div>
              )}
            {!handy && <p style={{ fontSize: 12, color: FARBE.inkLeise, margin: '12px 0 0' }}>Tipp: „/“ zeigt Befehle · ⌘J springt ins Feld · Leertaste halten = sprechen.</p>}
          </div>
        )}
        <DockKartenKontext.Provider value={kartenKontext}>
          {/* Klarer Bildschirm: die Blase zeigt nur den letzten Wechsel — ältere Züge tragen `data-klar-alt` (das ganze Gespräch: Taste G). */}
          {zuege.map((z, i) => <div key={z.id} className="klar-zug" data-klar-alt={i < zuege.length - 2 ? '' : undefined}><ZugAnsicht z={z} aktionen={aktionen} KartenTeil={ZugKarten} /></div>)}
        </DockKartenKontext.Provider>
        {fehlschlag && !denkt && (
          <div data-manni="fehlschlag">
            <Hinweis art="achtung" rolle="alert" titel="Die Antwort kam nicht an" aktion={<Knopf leise onClick={nochmalSenden}>Nochmal senden</Knopf>}>
              {fehlschlag.grund} Dein Satz steht wieder im Feld — nichts ist verloren.
              {offline && zuege.length > 0 && <div style={{ marginTop: 8 }}>Das geht ohne KI:{ohneKiTeil}</div>}
            </Hinweis>
          </div>
        )}
        {denkt && <EntstehendeAntwort speicher={strom} name={ASSISTENT_NAME} onWachsen={wachsen} aktionen={aktionen} />}
        <ArbeitsFaden />
      </div>

      {/* Handy: der aktuelle Schritt eines Ablaufs (Power Hour …) als kompakte Karte über dem Feld — mit den Ergebnis-Knöpfen, der Rest eingeklappt. */}
      {handy && <HandySchritt modus={space} />}

      <form className="manni-eingabe" data-zu={eingabeZu ? 'an' : undefined} onFocus={() => setImFeld(true)} onBlur={() => setImFeld(false)} onSubmit={e => { e.preventDefault(); if (handy && !sendbar) return; void frag(eingabe); }} {...anhang.ziehen} style={{ padding: 12, borderTop: `1px solid ${FARBE.linieWeich}`, display: 'flex', flexDirection: 'column', gap: 8, position: 'relative' }}>
        {/* Handy: höchstens vier Vorschläge — nur solange das Feld leer ist und nichts läuft. */}
        {handy && !denkt && !eingabe.trim() && lage !== 'hoert' && lage !== 'spricht' && lage !== 'schreibt' && !offline && (
          <HandyVorschlaege liste={handyEinstiegeFuer(space)} wartet={freigabenZahl} onWahl={handyWahl} />
        )}
        {befehle.length > 0 && (
          <div role="listbox" id="manni-befehle" aria-label="Befehle" style={{ position: 'absolute', left: 12, right: 12, bottom: '100%', marginBottom: 6, maxHeight: '45vh', overflowY: 'auto', background: FARBE.flaecheHoch, border: `1px solid ${FARBE.linie}`, borderRadius: ECKE.flach, padding: 4, boxShadow: `0 18px 40px -16px ${VISION.schattenTief}`, zIndex: 3 }}>
            {befehle.map((b, i) => (
              <button key={b.id} type="button" role="option" aria-selected={i === befehlWahl} onMouseEnter={() => setBefehlWahl(i)} onMouseDown={ev => ev.preventDefault()} onClick={() => befehlAusfuehren(b)}
                style={{ display: 'flex', width: '100%', alignItems: 'center', gap: 8, minHeight: 40, padding: '6px 10px', border: 'none', borderRadius: 8, textAlign: 'left', cursor: 'pointer', font: 'inherit', fontSize: 14, color: FARBE.ink, background: i === befehlWahl ? FARBE.flaeche : 'transparent' }}>
                <span aria-hidden style={{ color: b.art === 'frage' ? AKZENT_MODUS : FARBE.inkLeise, width: 16 }}>{b.ablauf ? '▶' : b.art === 'frage' ? '✦' : '↗'}</span>{b.text}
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
        <textarea ref={feld} value={eingabe} onChange={e => { setEingabe(e.target.value); setBefehlWahl(0); }} rows={FELD_ZEILEN_MIN} placeholder={handy ? 'Schreib oder sprich …' : `Sag ${ASSISTENT_NAME}, was zu tun ist … ( / für Befehle)`}
          onFocus={handy && vorlageSteht && vorlage ? e => { const el = e.currentTarget, i = vorlage.anfang.length; window.setTimeout(() => el.setSelectionRange(i, i), 0); } : undefined}
          aria-label={`Nachricht an ${ASSISTENT_NAME}`} aria-keyshortcuts="Meta+J" aria-controls={befehle.length ? 'manni-befehle' : undefined}
          onKeyDown={tasteImFeld} onKeyUp={loslassen} onBlur={pttWeg}
          style={{ resize: 'none', width: '100%', boxSizing: 'border-box', fontSize: 16, lineHeight: 1.4, padding: '10px 12px', borderRadius: ECKE.eingabe, border: `1px solid ${FARBE.linie}`, background: FARBE.grund, color: FARBE.ink }} />
        {/* Handy: Büroklammer (und Kamera) · das Mikrofon groß, solange nichts zu senden ist · „Senden“ groß, sobald etwas im Feld steht. Vorlesen und
            Weckwort stehen dort im Menü. Die Hauptfarbe trägt immer genau EIN Knopf dieser Zeile. */}
        {handy && (
          <div className="manni-handy-zeile" style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <AnhangKnoepfe a={anhang} gesperrt={denkt} />
            {/* 22.12.: „Was kann ich sagen?“ — Befehle für Vertrieb und Marketing (nur Business), am Handy als Blatt. */}
            {!denkt && <WasKannIchSagen modus={space} handy onWahl={satzInsFeld} />}
            {denkt
              ? <button type="button" onClick={anhalten} style={{ ...knopf, flex: 1, minHeight: 52, fontSize: 16, fontWeight: 600 }}>■ Stopp</button>
              : (
                <>
                  <HandyMikro lage={lage} gross={mikroGross} laut={ohr.spricht} gesperrt={sammelt} onStart={mikroStart} onStopp={ohr.stopp} onFertig={ohr.fertig} onAus={() => setMikroAusErklaert(x => !x)} />
                  {!mikroGross && <button type="submit" disabled={sammelt || anhang.laedt > 0 || !sendbar} style={{ ...knopf, flex: 1, minHeight: 52, fontSize: 16, background: AKZENT_MODUS, color: FARBE.grund, border: 'none', fontWeight: 600, opacity: sammelt || anhang.laedt > 0 || !sendbar ? 0.5 : 1 }}>Senden</button>}
                </>
              )}
          </div>
        )}
        {handy && <MikroHinweis lage={lage} fehler={ohr.fehler} ersterBlick={mikroNeu} ausErklaert={mikroAusErklaert} vorlage={vorlagePasst ? vorlage?.hinweis : undefined} />}
        {!handy && <div className="manni-eingabe-knoepfe" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Symbol-Knöpfe (Baustein `SymbolKnopf`, ohne Emojis): an = Akzent des Bausteins. Die Hauptfarbe trägt in dieser Zeile nur „Senden“. */}
          {ohr.moeglich && (
            <SymbolKnopf onClick={mikro} gedrueckt={ohr.hoert && !ohr.wach} ariaLabel={ohr.hoert && !ohr.wach ? 'Sprechen beenden' : 'Einmal sprechen'} titel="Einmal sprechen (oder Leertaste halten) — der Ton wird auf unserem Server abgeschrieben und sofort gelöscht">
              {ohr.hoert ? <span className="manni-pegel" data-laut={ohr.spricht ? 'an' : 'aus'} aria-hidden><span /><span /><span /></span> : <Mic size={18} aria-hidden />}
            </SymbolKnopf>
          )}
          {/* Gesprächsmodus: reden, Manni antwortet laut, hört wieder zu (⌘⇧Leertaste; mit Weckwort auch „{Name}, lass uns reden“). */}
          {ohr.moeglich && stimme.kannSprechen && (
            <Erklaert erklaerung="manni.gespraechsmodus" name="Gespräch">
              <SymbolKnopf onClick={() => (gespraech.an ? gespraech.beenden() : gespraech.starten())} gedrueckt={gespraech.an} ariaLabel={gespraech.an ? 'Gespräch beenden' : 'Gespräch starten'}
                titel={gespraech.an ? 'Gespräch beenden (Esc · ⌘⇧Leertaste · „danke, das war’s“)' : 'Gespräch: du redest, ich antworte laut und höre wieder zu (⌘⇧Leertaste)'}><AudioLines size={18} aria-hidden /></SymbolKnopf>
            </Erklaert>
          )}
          {ohr.moeglich && <SymbolKnopf onClick={() => ohr.weckwortSetzen(!ohr.wach)} gedrueckt={ohr.wach} ariaLabel={`Weckwort „${ASSISTENT_NAME}“ ${ohr.wach ? 'ausschalten' : 'einschalten'}`} titel={`Weckwort auf diesem Gerät: ${ASSISTENT_NAME} hört dauernd zu und reagiert nur, wenn ein Satz mit „${ASSISTENT_NAME}“ beginnt — alles andere wird verworfen, nichts gespeichert`}><Ear size={18} aria-hidden /></SymbolKnopf>}
          {stimme.kannSprechen && <SymbolKnopf onClick={stimmeUmschalten} gedrueckt={vorlesen} ariaLabel={vorlesen ? 'Antworten nicht mehr vorlesen' : 'Antworten vorlesen'} titel="Antworten vorlesen">{vorlesen ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}</SymbolKnopf>}
          <AnhangKnoepfe a={anhang} gesperrt={denkt} />
          {/* 22.12.: „Was kann ich sagen?“ — Befehle für Vertrieb und Marketing (nur Business); ein Klick setzt den Satz ins Feld, gesendet wird nicht. */}
          <WasKannIchSagen modus={space} onWahl={satzInsFeld} />
          {denkt
            ? <button type="button" onClick={anhalten} title={`${ASSISTENT_NAME} anhalten (Esc)`} aria-keyshortcuts="Escape" style={{ ...knopf, flex: 1, fontWeight: 600 }}>■ Stopp</button>
            : <button type="submit" disabled={sammelt || anhang.laedt > 0 || (!eingabe.trim() && !anhang.liste.length)} style={{ ...knopf, flex: 1, background: AKZENT_MODUS, color: FARBE.grund, border: 'none', fontWeight: 600, opacity: sammelt || anhang.laedt > 0 || (!eingabe.trim() && !anhang.liste.length) ? 0.5 : 1 }}>Senden</button>}
        </div>}
        {!handy && ohr.fehler && <div role="alert" style={{ fontSize: 13, color: BEDEUTUNG_FARBE.achtung }}>{ohr.fehler}</div>}
      </form>

      {/* Handy: Freigaben als Blatt von unten, eine nach der anderen (nur Tippen) — und das Menü des Gesprächs. */}
      {handy && blatt && <FreigabenBlatt space={space} start={blattStart} onZahl={setFreigabenZahl} onZu={blattZu} />}
      {handy && menue && (
        <HandyMenue name={ASSISTENT_NAME} faeden={faeden} aktuell={fadenRef.current} heute={heute} gesperrt={denkt}
          vorlesen={vorlesen} kannVorlesen={stimme.kannSprechen} wach={ohr.wach} kannHoeren={!!ohr.moeglich} mitStadt={staedte.length > 0}
          onGespraech={f => { setMenue(false); void gespraechOeffnen(f); }} onNeu={() => { setMenue(false); neuesGespraech(); }}
          onVorlesen={stimmeUmschalten} onWeckwort={() => ohr.weckwortSetzen(!ohr.wach)}
          onStadt={() => { setMenue(false); if (staedte[0]) stadtBlickOeffnen({ stadt: staedte[0].id }); }}
          onUebersicht={() => { setMenue(false); router.push(WEG.manni(space)); }} onZu={menueZu} />
      )}
      {/* Gesprächsmodus auf dem klaren Bildschirm: Untertitel unter Manni — was du gesagt hast, was er gerade sagt (je höchstens zwei Zeilen). */}
      {!handy && gespraech.an && (
        <div className="klar-untertitel" role="status" aria-live="polite">
          <span className="klar-untertitel-lage">{gespraech.lage === 'hoert' ? (ohr.schreibt ? 'schreibt mit …' : 'hört zu') : gespraech.lage === 'denkt' ? 'denkt …' : gespraech.lage === 'spricht' ? 'spricht' : ''}</span>
          {gespraech.gehoert && <p className="klar-untertitel-zeile" data-wer="ich" data-alt={gespraech.lage === 'spricht' ? 'an' : undefined}>{gespraech.gehoert}</p>}
          {gespraech.sagt && <p className="klar-untertitel-zeile" data-wer="manni" data-alt={gespraech.lage === 'hoert' ? 'an' : undefined}>{gespraech.sagt}</p>}
          {/* 23.12.: das Bild der Antwort auch im Gesprächsmodus — „Details stehen auf dem Bildschirm“ stimmt so wirklich. */}
          {letztesBild && gespraech.lage !== 'denkt' && <div className="klar-untertitel-bild"><AntwortBildKarte bild={letztesBild} oeffnen={aktionen.oeffnen} /></div>}
        </div>
      )}
      {!handy && blatt && (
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
