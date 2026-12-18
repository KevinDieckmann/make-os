// ─── MAKE OS — Das Werkzeug-Muster (22.10.; Rückmeldung: „Wenn ich Prozesse aufmache, kommt im Grunde ein neues Tool — wie bei Miro. Genauso bei
// Markttraktion wie bei HubSpot. Alles als eigenes Tool betrachten, das ineinandergreift — dann bekommt jeder Bereich mehr Power.“) ─────────────────
// Ein Werkzeug ist ein Bereich, der beim Öffnen seine eigene Leiste bekommt (wie HubSpot): Steht die Adresse in einem Werkzeug, klappt die linke Leiste
// auf dessen Unterpunkte um — oben „← MAKE OS“ (zurück zur Leiste des Space, ohne die Seite zu verlassen), darunter Name und Symbol, dann die Unterpunkte.
// Im Werkzeugmodus (ganzer Bildschirm, `?voll=1` — derselbe Parameter wie das Vollbild der Flächen, nicht ein zweiter) wird die Leiste zur schmalen
// Symbol-Leiste, oben schwebt die Kopfzeile „← MAKE OS · <Werkzeug> · <Titel>“ (components/os/werkzeug/*).
//
// EINE Konfiguration je Werkzeug, als Daten — rein und client-sicher (Leiste, Blatt am Handy, Symbol-Leiste und Tests lesen dieselbe Liste):
//   · `pfade`       welche Adressen zum Werkzeug gehören (Muster wie `passtZu` in ./spaces.ts) — eine Adresse gehört höchstens EINEM Werkzeug
//   · `leistenPunkt` der Punkt der Space-Leiste, der das Werkzeug öffnet (Name wie in ./spaces.ts) — das Werkzeug ersetzt keinen Leistenpunkt
//   · `punkte`      die Unterpunkte: ein Ziel über `WEG` (vorhandene Adressen — alte Links gelten weiter) ODER eine Aktion der Seite (Ereignis
//                   `make-werkzeug`, die Seite des Werkzeugs lauscht); `aktiv` sagt, wann der Punkt leuchtet, `sichtbar`, wann er da ist;
//                   `unter` = eine Ebene darunter (höchstens zwei Ebenen im Werkzeug-Menü — tiefer gehört es in die Seite)
//   · `gruppe`      Überschrift über zusammengehörigen Unterpunkten (z. B. Markttraktion: CRM · Vertrieb · Marketing · Steuerung) — nur eine Beschriftung,
//                   keine Ebene; Punkte einer Gruppe stehen beieinander (Wächter)
//   · `fuss`        Punkte unten im Werkzeug-Menü (z. B. „Präsentieren“, „Stammdaten“)
//   · `automation`  der Standard-Unterpunkt „Automationen & Head“ (Entscheidung 22.10.: „Jeder Bereich hat einen eigenen Automation & Head of Bereich, wo wir die
//                   Automatisierungen dem jeweiligen Bereich bauen können wie mit den Prozessen — also eigentlich die Prozesse.“): welche Bereiche der
//                   Prozess-Landkarte und welcher Head zum Werkzeug gehören, und WO auf der Seite des Werkzeugs der Baustein steht
//                   (components/os/werkzeug/BereichAutomationen.tsx) — ein Parameter an der vorhandenen Seite, keine eigene Seite (keine dritte Ebene, die
//                   Schnellsuche findet die Seite schon, der Rahmen bleibt). Prozesse selbst trägt ihn nicht: dort ist es die ganze Landkarte.
//   · je Space   ein Werkzeug darf in Privat andere Punkte zeigen als in Business (`sichtbar` liest `k.space` — die Wahl im Kopf bzw. `?space=`); „Automationen
//                & Head“ kann je Space eine eigene Fassung tragen (`automation` als Liste mit `spaces`) — in Privat nur, wo es einen Head gibt (Prozesse nur Business)
//   · Heads       NIE eine zweite Zuordnung: welcher Head zu einem Werkzeug gehört, sagt `SEITEN_REGELN` (lib/agenten/kontext-head.ts) über die Ziele seiner Punkte
//                (`headsDerSeiten` — der Head des Einstiegs zuerst); Markttraktion nimmt die Liste aus `HUB_MENUE` (dieselben Heads, Wächter)
// Werkzeuge heute: Prozesse (Miro-Art), Markttraktion (HubSpot-Art, Gruppen-Überschriften, Punkte aus `HUB_MENUE`), Produkte & Mandate, Unternehmen, Finanzen
// (Punkte aus lib/finanzen/navigation.ts) und Planung — die letzten vier seit 22.10. abends (Gruppe A, Entscheidung: „Ja, alle Empfehlungen“); dazu Gruppe B:
// Kalender, Inbox, Aufgaben, Gesundheit, Familie und Manni (dieselbe Entscheidung).
// Ein neues Werkzeug = ein Eintrag in `WERKZEUGE` + die Seite hört seine Aktionen (bzw. hängt den Rahmen ein); nichts in der Leiste ändern.
// Gruppe B (22.10. abends — Kalender, Inbox, Aufgaben, Gesundheit, Familie, Manni; Entscheidung: „Ja, alle Empfehlungen“) bringt zwei Bausteine dazu:
//   · `liste`    Unterpunkte aus den Daten der Person (Bereiche der Inbox, Spaces der Aufgaben): die Seite legt Kennung + Name ab (`werkzeugListeSetzen`,
//                components/os/werkzeug/listen.ts — nie Inhalte, nur was ihre serverseitig gefilterte Antwort schon trägt), die Konfiguration sagt Ziel und Regel
//   · `spalte`   das Werkzeug bringt eine eigene linke Spalte mit (Kalender: Mini-Monat, Kalender, Planen-Bausteine) — breit steht sie IN der Leiste unter dem
//                Menü (EINE Spalte, components/os/werkzeug/spalte.tsx), schmal wie bisher auf der Seite

import type { LucideIcon } from 'lucide-react';
import {
  Workflow, Map as MapIcon, List, Hammer, PencilRuler, History, FlaskConical, LayoutTemplate, Presentation, Bot, TrendingUp,
  Briefcase, Package, Route, UserPlus, Blocks, ChartColumn, RefreshCw, Building2, Gauge, CalendarClock, FileText, TriangleAlert, ShieldCheck, Network, Gavel,
  FileSignature, Landmark, Archive, Trash2, Wallet, LayoutDashboard, Target, Receipt, Waves, BookOpen, Calculator, Scale, Settings2, Anchor, Sun, ListChecks, PiggyBank,
  Flag, CalendarRange, CalendarDays, Repeat, Hourglass, CalendarPlus, Inbox, Layers, Mailbox, LayoutGrid, FolderKanban, ChartGantt, Sunrise, NotebookPen, Dumbbell,
  BatteryCharging, PersonStanding, Salad, ChartLine, HeartPulse, Heart, Users, Shield, BookUser, Sparkles, CheckCheck, Microscope, PenLine, Mic, Radar, Brain,
} from 'lucide-react';
import { assistentName } from './assistent';
import { WEG } from '@/lib/wege';
import { prozesseAusAdresse } from '@/lib/prozesse/adresse';
import { ansichtVorgabe, type ProzessAnsicht } from '@/lib/prozesse/typen';
import { HUB_MENUE, hubOrtFuer, mandateLink, mandateOrt, MANDATE_PFAD, type HubPunkt, type HubOrtId } from '@/lib/crm/adresse';
import { hubPunktUnterBrevo, BREVO_MARKETING_NAME, BREVO_MARKETING_TITEL, BREVO_MARKETING_ZIEL } from '@/lib/brevo/sicht';
import { FULFILLMENT_PFAD, FULFILLMENT_BEREICHE, fulfillmentAusAdresse, type FulfillmentBereich } from '@/lib/fulfillment/adresse';
import { LAGE_REITER, AKTE_REITER, UNTERNEHMEN_FILTER, MIT_WAHL, unternehmenOrt } from '@/lib/gesellschaften/schild/adresse';
import type { SchildReiter } from '@/lib/gesellschaften/schild/ampel';
import { FINANZ_MENUE, FINANZ_FUSS, finanzAdresse, finanzFussAdresse, finanzOrt, finanzMenueId, finanzMenueErlaubt, type FinanzBereich, type FinanzMenueId, type FinanzFussPunkt } from '@/lib/finanzen/navigation';
import { HUB_SYMBOLE } from '@/lib/crm/hub-symbole';
import { kontextHeadFuer } from '@/lib/agenten/kontext-head';
import { adresseLesen as aufgabenAdresseLesen, aufgabenLink } from '@/lib/aufgaben/adresse';
import { kalenderLink, modusAusAdresse } from '@/lib/kalender/modus';
import { passtZu, wahlVon, SPACE_VORGABE } from './spaces';
import { instanzArt } from '@/lib/instanz/art';
import { linkInArt } from '@/lib/instanz/routen-arten';
import type { SpaceId } from './space-regeln';

/**
 * Wo man gerade steht — aus der Adresse (und ob es das Handy-Blatt ist: dort gelten die Vorgaben des Handys). `space` = die Wahl im Kopf (Leiste) bzw. was die
 * Adresse sagt (`?space=` gewinnt, sonst die Seite, sonst Business); `nurBusiness` = ein Konto „nur Business“ (der Server liefert ihm nichts Privates — das
 * Menü zeigt ihm, was es benutzen kann). `listen` = die Einträge, die die Seite zur Laufzeit abgelegt hat (Punkte mit `liste`); ohne: keine solchen Punkte.
 */
export interface WerkzeugKontext { pfad: string; q: URLSearchParams; handy: boolean; space: SpaceId; nurBusiness: boolean; listen?: WerkzeugListen;
  /** Brevo führt das CRM (Paket B, 13.11.: Schalter `crmQuelle`, vom Server über GET /api/brevo?nur=quelle) — die Markttraktion zeigt dann nur Überblick und Events. */
  crmBrevo?: boolean }

/**
 * Ein Eintrag einer Liste, die eine Seite zur Laufzeit liefert (Bereiche der Inbox, Spaces der Aufgaben) — nur Kennung, Name und Merkmale für die Regel
 * (Bereich, Archiv, Zähler); nie Inhalte. Kommt aus der serverseitig gefilterten Antwort der Seite (sie zeigt nur, was die Sicht sehen darf).
 */
export interface ListenEintrag { id: string; label: string; bereich?: SpaceId; archiv?: boolean; zahl?: number }
export type WerkzeugListen = Readonly<Record<string, readonly ListenEintrag[]>>;
/** Ein Unterpunkt je Eintrag einer Liste (statt eines festen Punkts): Ziel, Regel „leuchtet“ und „steht da“ je Eintrag. */
export interface WerkzeugListe {
  /** Unter welchem Schlüssel die Seite die Einträge ablegt (components/os/werkzeug/listen.ts). */
  schluessel: string;
  href: (k: WerkzeugKontext, e: ListenEintrag) => string;
  aktiv: (k: WerkzeugKontext, e: ListenEintrag) => boolean;
  sichtbar?: (k: WerkzeugKontext, e: ListenEintrag) => boolean;
}

export interface WerkzeugPunkt {
  id: string;
  label: string;
  /** Name je Lage (z. B. Markttraktion › „Inhalte & Social“ unter Brevo) — ohne Regel `label`. */
  labelIn?: (k: WerkzeugKontext) => string;
  /** Tooltip je Lage — ohne Regel `titel`. */
  titelIn?: (k: WerkzeugKontext) => string;
  icon: LucideIcon;
  /** Ziel über `WEG` — darf die Lage der Adresse lesen (z. B. den offenen Prozess). */
  href?: (k: WerkzeugKontext) => string;
  /** Statt eines Links: eine Aktion der Seite des Werkzeugs (Ereignis `make-werkzeug` mit `{ werkzeug, aktion }`). */
  aktion?: string;
  /** Leuchtet, wenn … (ohne Regel nie). */
  aktiv?: (k: WerkzeugKontext) => boolean;
  /** Steht nur da, wenn … (ohne Regel immer). */
  sichtbar?: (k: WerkzeugKontext) => boolean;
  /** Erklärung im Tooltip (die schmale Leiste zeigt nur Symbole). */
  titel?: string;
  /** Eine Ebene darunter — höchstens zwei Ebenen (Wächter in tests/werkzeuge.test.ts). */
  unter?: readonly WerkzeugPunkt[];
  /** Überschrift der Gruppe, zu der der Punkt gehört (nur Beschriftung, keine Ebene). */
  gruppe?: string;
  /**
   * Der Punkt führt in einen ANDEREN Bereich (Name, z. B. „Kalender“) — er verlässt das Werkzeug (Planung › „Woche planen“ öffnet Kalender › Planen); im Menü mit
   * ↗ gekennzeichnet. Nur für Fuß-Punkte gedacht; der Wächter verlangt sonst, dass jedes Ziel im Werkzeug bleibt.
   */
  wechselt?: string;
  /** Statt EINES Punkts: je Eintrag einer Liste der Seite ein Punkt (Symbol, Gruppe und Titel von hier). Ohne Einträge steht nichts da. */
  liste?: WerkzeugListe;
}

/**
 * „Automationen & Head“ eines Werkzeugs: die Bereiche der Prozess-Landkarte (`PROZESS_BEREICHE`-Kennungen — eigene Bereiche `lb-…` gehören der Instanz und
 * kommen nie in den Code), der Head (Katalog-Kennung, lib/agenten/katalog.ts) und der Ort auf der Seite des Werkzeugs (`href`, über die Adress-Regeln der Seite).
 */
export interface WerkzeugAutomation {
  /** Ganze Bereiche der Landkarte (feste Kennungen). In Privat leer — Prozesse gibt es nur im Business. */
  bereiche: readonly string[];
  /** Einzelne Prozesse der Landkarte (z. B. `sp-monatsabschluss`), die zum Werkzeug gehören, ohne dass ihr ganzer Bereich dazugehört. */
  prozesse?: readonly string[];
  /** In welchen Spaces diese Fassung gilt (ohne Angabe: in allen Spaces des Werkzeugs) — die erste passende gilt. */
  spaces?: readonly SpaceId[];
  /** Der Head des Werkzeugs (Vorbelegung, „Head fragen“). */
  head?: string;
  /** Weitere Heads des Bereichs (z. B. Markttraktion: Marketing und Event neben Sales) — je eine Karte unter der ersten; ohne: nur `head`. */
  weitereHeads?: readonly string[];
  href: (k: WerkzeugKontext) => string;
  aktiv: (k: WerkzeugKontext) => boolean;
  /** Unter welcher Überschrift der Punkt steht (z. B. „Steuerung“); ohne: am Ende der Unterpunkte. */
  gruppe?: string;
  /** Steht der Punkt da? Ohne Angabe: immer (bzw. je Space nach `spaces`). */
  sichtbar?: (k: WerkzeugKontext) => boolean;
}
/** Name und Symbol des Standard-Unterpunkts — überall gleich. */
export const AUTOMATION_LABEL = 'Automationen & Head';
export const AUTOMATION_ICON: LucideIcon = Bot;
const AUTOMATION_TITEL = 'Die Prozesse dieses Bereichs bauen und steuern — mit seinem Head';
/** Alle Heads eines Werkzeugs, der Head des Werkzeugs zuerst, ohne Doppelte (der Baustein zeichnet je Head eine Karte). */
export function automationHeads(a: WerkzeugAutomation | null | undefined): string[] {
  return a ? [...new Set([...(a.head ? [a.head] : []), ...(a.weitereHeads ?? [])])] : [];
}

export interface Werkzeug {
  id: string;
  name: string;
  icon: LucideIcon;
  /** In welchen Spaces es das Werkzeug gibt (sein Leistenpunkt steht dort). */
  spaces: readonly SpaceId[];
  /** Pfad-Muster (wie `passtZu`): welche Adressen gehören zum Werkzeug. */
  pfade: readonly string[];
  /** Der Einstieg (Klick auf den Namen des Werkzeugs). */
  start: string;
  /** Der Punkt der Space-Leiste, der das Werkzeug öffnet (Name wie in lib/make-one/spaces.ts). */
  leistenPunkt: string;
  punkte: readonly WerkzeugPunkt[];
  fuss?: readonly WerkzeugPunkt[];
  /** „Automationen & Head“ — eine Fassung für alle Spaces oder je Space eine (Liste mit `spaces`). */
  automation?: WerkzeugAutomation | readonly WerkzeugAutomation[];
  /**
   * Nur für volle Mitglieder des Haushalts (wie der Leistenpunkt, `nurVolleMitglieder` in ./spaces.ts): ein Konto „nur Business“ bekommt den Bereich serverseitig
   * nicht (403) — die Leiste zeigt ihm das Menü des Werkzeugs gar nicht erst.
   */
  nurVolleMitglieder?: true;
  /** Firmenfinanzen (05.11.): nicht für ein Konto „operativ“ — wie sein Leistenpunkt (`firmenFinanzen` in ./spaces.ts). */
  firmenFinanzen?: true;
  /**
   * Das Werkzeug bringt eine eigene linke Spalte mit (Kalender): breit steht sie in der Leiste unter dem Menü (EINE Spalte — nie zwei linke Spalten nebeneinander,
   * components/os/werkzeug/spalte.tsx), die Leiste wird dafür breiter; schmal und mit eingeklappter Leiste legt die Seite sie selbst hin.
   */
  spalte?: true;
}

const geteilt = (href: string): { pfad: string; suche: string } => {
  const ohneAnker = href.split('#')[0];
  const i = ohneAnker.indexOf('?');
  return i < 0 ? { pfad: ohneAnker, suche: '' } : { pfad: ohneAnker.slice(0, i), suche: ohneAnker.slice(i) };
};

/** Alle Fassungen von „Automationen & Head“ eines Werkzeugs. */
export function automationenVon(w: Werkzeug): readonly WerkzeugAutomation[] {
  const a = w.automation;
  return !a ? [] : Array.isArray(a) ? a : [a as WerkzeugAutomation];
}
/** Die Fassung von „Automationen & Head“ für einen Space — oder null (dort steht der Punkt nicht). */
export function automationVon(w: Werkzeug, space: SpaceId): WerkzeugAutomation | null {
  return automationenVon(w).find(a => (a.spaces ?? w.spaces).includes(space)) ?? null;
}

/**
 * Die Heads der Seiten eines Werkzeugs — aus `SEITEN_REGELN` (lib/agenten/kontext-head.ts, EINE Zuordnung Seite → Head), in der Reihenfolge der Ziele, ohne
 * Doppelte, nur Heads des Space. So steht nirgends eine zweite Liste „welcher Head gehört zu welchem Bereich“.
 */
export function headsDerSeiten(hrefs: readonly string[], space: SpaceId): string[] {
  const ids = hrefs.map(h => { const g = geteilt(h); return kontextHeadFuer(g.pfad, g.suche, space); });
  return [...new Set(ids.filter((x): x is string => !!x))];
}
/** Die Ziele der Punkte eines Werkzeugs an seinem Einstieg in einem Space (für `headsDerSeiten`) — ohne Punkte, die das Werkzeug verlassen, und ohne Punkte aus Listen der Seite (die haben kein festes Ziel). */
function zieleIm(start: string, punkte: readonly WerkzeugPunkt[], space: SpaceId): string[] {
  const g = geteilt(start);
  const k = werkzeugKontext(g.pfad, g.suche, false, { space });
  return [start, ...punkte.flatMap(p => [p, ...(p.unter ?? [])]).filter(p => !p.wechselt && (p.sichtbar?.(k) ?? true) && p.href).map(p => p.href!(k))];
}
/** „Automationen & Head“ mit den Heads aus `SEITEN_REGELN` — der Head des Einstiegs zuerst, die der übrigen Punkte als weitere Karten. */
function automationMitHeads(start: string, punkte: readonly WerkzeugPunkt[], space: SpaceId, a: Omit<WerkzeugAutomation, 'head' | 'weitereHeads' | 'spaces'>): WerkzeugAutomation {
  const heads = headsDerSeiten(zieleIm(start, punkte, space), space);
  return { ...a, spaces: [space], ...(heads[0] ? { head: heads[0] } : {}), ...(heads.length > 1 ? { weitereHeads: heads.slice(1) } : {}) };
}

// ─── Prozesse (das erste Werkzeug, Miro-Art) ────────────────────────────────────────────────────────────────────────────────────────────────
// Unterpunkte NUR aus den vorhandenen Orten der Seite (lib/prozesse/adresse.ts): Landkarte (Bild, Ebene 1), Liste, Werkstatt (Übersicht) und — mit offenem
// eigenen Prozess — dessen Reiter Bauen · Läufe · Tests; „Vorlagen“ öffnet die Galerie „Aus Vorlage“, „Präsentieren“ den Modus der Seite. Stellschrauben
// haben keinen eigenen Ort (sie stehen unter dem Steckbrief eines System-Prozesses) — darum kein Punkt.
const ansichtIn = (k: WerkzeugKontext): ProzessAnsicht => {
  const a = prozesseAusAdresse(k.q);
  return a.modus === 'praesentieren' ? 'bild' : ansichtVorgabe(a.ansicht ?? null, k.handy);
};
/** Ein eigener Prozess der Werkstatt ist offen (nur die haben Läufe und Tests — System `sp-…`, Fulfillment `fp-…`/`fk-…` nicht). */
const eigenerProzess = (k: WerkzeugKontext): string | null => { const p = prozesseAusAdresse(k.q).p; return p && /^pz-/.test(p) ? p : null; };
const inWerkstatt = (k: WerkzeugKontext) => ansichtIn(k) === 'werkstatt';
const reiterIn = (k: WerkzeugKontext) => prozesseAusAdresse(k.q).w ?? 'bauen';

export const PROZESSE_WERKZEUG: Werkzeug = {
  id: 'prozesse',
  name: 'Prozesse',
  icon: Workflow,
  spaces: ['business'],
  pfade: ['/os/prozesse'],
  start: WEG.prozesse(),
  leistenPunkt: 'Prozesse',
  punkte: [
    { id: 'landkarte', label: 'Landkarte', icon: MapIcon, titel: 'Die Landkarte aller Prozesse — ein Klick fährt hinein', href: () => WEG.prozesse(), aktiv: k => ansichtIn(k) === 'bild' },
    { id: 'liste', label: 'Liste', icon: List, titel: 'Alle Prozesse als Liste', href: () => WEG.prozesse({ ansicht: 'liste' }), aktiv: k => ansichtIn(k) === 'liste' },
    {
      id: 'werkstatt', label: 'Werkstatt', icon: Hammer, titel: 'Prozesse bauen — Übersicht, „+ Prozess“', href: () => WEG.prozesse({ ansicht: 'werkstatt' }), aktiv: inWerkstatt,
      unter: [
        { id: 'bauen', label: 'Bauen', icon: PencilRuler, href: k => WEG.prozesse({ p: eigenerProzess(k) ?? undefined, ansicht: 'werkstatt' }), sichtbar: k => inWerkstatt(k) && !!eigenerProzess(k), aktiv: k => inWerkstatt(k) && reiterIn(k) === 'bauen' },
        { id: 'laeufe', label: 'Läufe', icon: History, titel: 'Jeder Lauf dieses Prozesses auf demselben Bild', href: k => WEG.prozesse({ p: eigenerProzess(k) ?? undefined, ansicht: 'werkstatt', w: 'laeufe' }), sichtbar: k => inWerkstatt(k) && !!eigenerProzess(k), aktiv: k => inWerkstatt(k) && reiterIn(k) === 'laeufe' },
        { id: 'tests', label: 'Tests', icon: FlaskConical, titel: 'Testfälle dieses Prozesses', href: k => WEG.prozesse({ p: eigenerProzess(k) ?? undefined, ansicht: 'werkstatt', w: 'tests' }), sichtbar: k => inWerkstatt(k) && !!eigenerProzess(k), aktiv: k => inWerkstatt(k) && reiterIn(k) === 'tests' },
      ],
    },
    // Am Handy wird nicht gebaut (Werkstatt unter 768 px nur ansehen) — die Galerie legt einen Prozess an, darum dort nicht.
    { id: 'vorlagen', label: 'Vorlagen', icon: LayoutTemplate, titel: 'Einen Prozess aus einer Vorlage anlegen', aktion: 'vorlagen', sichtbar: k => !k.handy },
  ],
  fuss: [
    { id: 'praesentieren', label: 'Präsentieren', icon: Presentation, titel: 'Präsentieren — Rahmen für Rahmen', aktion: 'praesentieren', sichtbar: k => !k.handy },
  ],
};

// ─── Markttraktion (das zweite Werkzeug, HubSpot-Art) ──────────────────────────────────────────────────────────────────────────────────────
// Die Punkte NUR aus `HUB_MENUE` (lib/crm/adresse.ts — Reihenfolge, Namen, Ziele, Gruppen; Symbole aus lib/crm/hub-symbole.ts): Überblick · CRM (Kontakte,
// Firmen) · Vertrieb (Leads & Qualifizierung, Deals, Angebote, Follow-up & Power Hour) · Marketing (Marketing, Events, Netzwerken) · Steuerung (Planung,
// Auswertung, „Automationen & Head“), Fuß Stammdaten. Welcher Punkt leuchtet, sagt NUR `hubOrtFuer` (auch auf der eigenen Seite Netzwerken). Die dritte
// Ebene (Board · Liste, Fällig · Woche …) bleibt als Reiter in der Seite — darum keine `unter`. Keine Aktionen: jeder Punkt ist eine Adresse.
const hubAn = (k: WerkzeugKontext): HubOrtId | null => hubOrtFuer(k.pfad, k.q.toString());
// Unter Brevo (Paket B, 13.11.) stehen nur Überblick, Marketing (als „Inhalte & Social“, Start Social) und Events da (`hubPunktUnterBrevo`);
// ohne Schalter jeder Punkt wie bisher.
const hubPunkt = (p: HubPunkt, gruppe: string | null): WerkzeugPunkt => ({
  id: p.id, label: p.name, icon: HUB_SYMBOLE[p.symbol], titel: p.titel, href: () => p.ziel, aktiv: k => hubAn(k) === p.id, ...(gruppe ? { gruppe } : {}),
  ...(hubPunktUnterBrevo(p.id) ? {} : { sichtbar: (k: WerkzeugKontext) => !k.crmBrevo }),
  ...(p.id === 'marketing' ? {
    labelIn: (k: WerkzeugKontext) => (k.crmBrevo ? BREVO_MARKETING_NAME : p.name),
    titelIn: (k: WerkzeugKontext) => (k.crmBrevo ? BREVO_MARKETING_TITEL : p.titel),
    href: (k: WerkzeugKontext) => (k.crmBrevo ? BREVO_MARKETING_ZIEL : p.ziel),
  } : {}),
});
const hubAutomation = HUB_MENUE.automation;

export const MARKTTRAKTION_WERKZEUG: Werkzeug = {
  id: 'markttraktion',
  name: 'Markttraktion',
  icon: TrendingUp,
  spaces: ['business'],
  // Netzwerken (02.10.) ist eine eigene Seite, gehört aber zum Werkzeug — dort leuchtet „Netzwerken“.
  pfade: ['/os/markttraktion', '/os/netzwerken'],
  start: WEG.markttraktion(),
  leistenPunkt: 'Markttraktion',
  punkte: HUB_MENUE.gruppen.flatMap(g => g.punkte.map(p => hubPunkt(p, g.titel))),
  fuss: HUB_MENUE.fuss.map(p => hubPunkt(p, null)),
  automation: {
    bereiche: hubAutomation.prozessBereiche,
    head: hubAutomation.heads[0],
    weitereHeads: hubAutomation.heads.slice(1),
    href: () => hubAutomation.ziel,
    aktiv: k => hubAn(k) === hubAutomation.id,
    gruppe: HUB_MENUE.gruppen.find(g => g.id === hubAutomation.gruppe)?.titel ?? undefined,
    sichtbar: k => !k.crmBrevo,
  },
};

// ─── Produkte & Mandate (22.10. abends, Gruppe A — Entscheidung: „Ja, alle Empfehlungen“) ─────────────────────────────────────────────────────────────
// Kunden: Mandate · Angebot: Produkte · Fulfillment: Übersicht, Onboarding, Bausteine, Analysen, Kreislauf (Namen aus `FULFILLMENT_BEREICHE`) · „Automationen &
// Head“ (`?s=automationen`: Bereiche Übergabe · Fulfillment · Ausbau + die Prozesse der Produkte über `Leistung.prozessId`; Heads aus `SEITEN_REGELN` = Kundenerfolg,
// unter Produkte Sales). Die frühere Reiterzeile Mandate · Produkte · Fulfillment und die Unter-Reiter des Fulfillments ersetzt dieses Menü (Ebene 1); die dritte
// Ebene bleibt in der Seite (Mandat-Akte, Reiter des Falls, Knoten/Baustein/Editor, Linien-Pillen, Leistungstreppe). Ein Fall (`?m=`) und der Editor (`?e=`)
// gehören zur Übersicht des Fulfillments; alte Adressen (`u=visualisierung`, `r=ablauf` …) liest `fulfillmentAusAdresse`.
type PmOrt = 'mandate' | 'produkte' | 'automationen' | FulfillmentBereich;
const imFulfillment = (k: WerkzeugKontext) => k.pfad === FULFILLMENT_PFAD || k.pfad.startsWith(`${FULFILLMENT_PFAD}/`);
const pmOrt = (k: WerkzeugKontext): PmOrt => (imFulfillment(k) ? fulfillmentAusAdresse(k.q).u : mandateOrt(k.q.get('s')));
const FULFILLMENT_SYMBOL: Record<FulfillmentBereich, LucideIcon> = { prozesse: Route, onboarding: UserPlus, bausteine: Blocks, analysen: ChartColumn, kreislauf: RefreshCw };
const FULFILLMENT_TITEL: Record<FulfillmentBereich, string> = {
  prozesse: 'Heute im Fulfillment, Kunden in Lieferung, die Abläufe — ein Klick öffnet den Fall',
  onboarding: 'Unterschriebene Mandate ins Fulfillment holen',
  bausteine: 'Die Bausteine, aus denen die Abläufe bestehen',
  analysen: 'Analysen und Dossiers der Kunden',
  kreislauf: 'Nach der Leistung: Wirkung, Folgeangebot, Empfehlung',
};
const PM_PUNKTE: readonly WerkzeugPunkt[] = [
  { id: 'mandate', label: 'Mandate', icon: Briefcase, gruppe: 'Kunden', titel: 'Für wen wir gerade arbeiten — Laufzeit, Gesundheit, Umsatz', href: () => mandateLink('mandate'), aktiv: k => pmOrt(k) === 'mandate' },
  { id: 'produkte', label: 'Produkte', icon: Package, gruppe: 'Angebot', titel: 'Was wir anbieten — mit Preis, Ablauf und Unterlagen', href: () => mandateLink('produkte'), aktiv: k => pmOrt(k) === 'produkte' },
  ...FULFILLMENT_BEREICHE.map((b): WerkzeugPunkt => ({
    id: b.id === 'prozesse' ? 'fulfillment' : b.id, label: b.label, icon: FULFILLMENT_SYMBOL[b.id], gruppe: 'Fulfillment', titel: FULFILLMENT_TITEL[b.id],
    href: () => WEG.fulfillment(b.id), aktiv: k => imFulfillment(k) && pmOrt(k) === b.id,
  })),
];

export const PRODUKTE_WERKZEUG: Werkzeug = {
  id: 'produkte-mandate',
  name: 'Produkte & Mandate',
  icon: Briefcase,
  spaces: ['business'],
  pfade: [MANDATE_PFAD],
  start: mandateLink('mandate'),
  leistenPunkt: 'Produkte & Mandate',
  punkte: PM_PUNKTE,
  automation: automationMitHeads(mandateLink('mandate'), PM_PUNKTE, 'business', {
    bereiche: ['uebergabe', 'fulfillment', 'ausbau'],
    href: () => mandateLink('automationen'),
    aktiv: k => !imFulfillment(k) && pmOrt(k) === 'automationen',
  }),
};

// ─── Unternehmen (22.10. abends, Gruppe A) ─────────────────────────────────────────────────────────────────────────────────────────────────────
// Lage: Überblick · Pflichten & Fristen · Dokumente · Risiken · Marken & Versicherungen (Kennung `schutz`) · Akte: Struktur · Beschlüsse & Satzung · Verträge &
// Organe · Gesellschaften · „Automationen & Head“ (`?s=automationen`: Betroffenenrechte aus „Unterstützung“, Head of Recht aus `SEITEN_REGELN`) · Fuß: Archiv ·
// Papierkorb. Namen und Reihenfolge NUR aus lib/gesellschaften/schild/adresse.ts (dort liest auch die Seite, wo sie steht). Die gewählte Gesellschaft (`w`)
// wandert in die Reiter mit, die sie kennen (`MIT_WAHL`) — wie vorher die Reiterzeile. „Was ist passiert?“ bleibt der Knopf im Seitenkopf. Nur volle Mitglieder:
// ein Konto „nur Business“ sieht das Werkzeug nicht (der Server antwortet ihm mit 403).
const UNTERNEHMEN_SYMBOL: Record<SchildReiter, LucideIcon> = {
  ueberblick: Gauge, pflichten: CalendarClock, dokumente: FileText, risiken: TriangleAlert, schutz: ShieldCheck,
  struktur: Network, beschluesse: Gavel, vertraege: FileSignature, gesellschaften: Landmark,
};
const unternehmenPunkt = (r: { id: SchildReiter; label: string }, gruppe: string): WerkzeugPunkt => ({
  id: r.id, label: r.label, icon: UNTERNEHMEN_SYMBOL[r.id], gruppe,
  href: k => WEG.schild(r.id, MIT_WAHL.includes(r.id) ? k.q.get('w') ?? undefined : undefined),
  aktiv: k => unternehmenOrt(k.q) === r.id,
});
const UNTERNEHMEN_PUNKTE: readonly WerkzeugPunkt[] = [
  ...LAGE_REITER.map(r => unternehmenPunkt(r, 'Lage')),
  ...AKTE_REITER.map(r => unternehmenPunkt(r, 'Akte')),
];

export const UNTERNEHMEN_WERKZEUG: Werkzeug = {
  id: 'unternehmen',
  name: 'Unternehmen',
  icon: Building2,
  spaces: ['business'],
  pfade: ['/os/unternehmen'],
  start: WEG.schild(),
  leistenPunkt: 'Unternehmen',
  nurVolleMitglieder: true,
  punkte: UNTERNEHMEN_PUNKTE,
  fuss: UNTERNEHMEN_FILTER.filter(f => f.id !== 'liste').map((f): WerkzeugPunkt => ({
    id: f.id, label: f.label, icon: f.id === 'archiv' ? Archive : Trash2, titel: f.id === 'archiv' ? 'Ruhende und aufgelöste Gesellschaften' : 'Gelöschte Gesellschaften — endgültig nur ohne Verweise',
    href: () => WEG.schild('gesellschaften', undefined, f.id as 'archiv' | 'papierkorb'), aktiv: k => unternehmenOrt(k.q) === f.id,
  })),
  automation: automationMitHeads(WEG.schild(), UNTERNEHMEN_PUNKTE, 'business', {
    bereiche: [],
    prozesse: ['sp-betroffenenrechte'],
    href: () => WEG.schild('automationen'),
    aktiv: k => unternehmenOrt(k.q) === 'automationen',
  }),
};

// ─── Finanzen (22.10. abends, Gruppe A) — in Business UND Privat ───────────────────────────────────────────────────────────────────────────────
// Aufbau NUR in lib/finanzen/navigation.ts (`FINANZ_MENUE`, `FINANZ_FUSS`) — hier wird nichts aufgezählt. Business: Überblick (Cockpit, Controlling & Ziele) ·
// Geldfluss (Rechnungen & Zahlungen, Liquidität, Buchungen) · Planung & Pflichten (Planung, Steuern) · „Automationen & Head“ (= `s=chef`: Monatsabschluss und
// Rechnung, Head of Finance) · Fuß Einstellungen, 0-Punkt. Privat: Überblick · Konten & Buchungen · Planung · Steuern · „Automationen & Head“ (Head „Finanzen
// privat“, keine Prozesse) · Fuß Altbestand. Welcher Punkt leuchtet, sagt dieselbe Regel wie die Seite (`finanzOrt` → `finanzMenueId`); `?space=` steht in
// jedem Ziel. Konto „nur Business“: nur, was es benutzen kann (`finanzMenueErlaubt`).
const FINANZ_SYMBOL: Record<FinanzMenueId, LucideIcon> = {
  privat: Sun, konten: ListChecks, business: LayoutDashboard, controlling: Target, rechnungen: Receipt, liquiditaet: Waves, buchungen: BookOpen,
  finanzplanung: Calculator, steuern: Scale,
};
const FINANZ_FUSS_SYMBOL: Record<FinanzFussPunkt['id'], LucideIcon> = { einstellungen: Settings2, eroeffnung: Anchor, altbestand: PiggyBank };
/** Der Punkt, der an dieser Adresse leuchtet — wie die Seite: Bereich aus `?space=`/Reiter/Wahl, Punkte, die das Konto nicht hat, zählen als der erste. */
function finanzAn(k: WerkzeugKontext): FinanzMenueId | 'chef' {
  const ort = finanzOrt(k.q, { gemerkt: k.space, haushalt: k.nurBusiness ? false : null });
  const id = finanzMenueId(ort);
  if (id === 'chef') return id;
  const erlaubt = FINANZ_MENUE[ort.bereich].filter(m => finanzMenueErlaubt(m.id, { haushalt: !k.nurBusiness }));
  return erlaubt.some(m => m.id === id) ? id : erlaubt[0]?.id ?? 'business';
}
/** Der Bereich der Seite (Privat · Business) — dieselbe Regel wie die Seite. */
const finanzBereich = (k: WerkzeugKontext): FinanzBereich => finanzOrt(k.q, { gemerkt: k.space, haushalt: k.nurBusiness ? false : null }).bereich;
const FINANZ_PUNKTE: readonly WerkzeugPunkt[] = (['business', 'privat'] as const).flatMap(b => FINANZ_MENUE[b].map((m): WerkzeugPunkt => ({
  id: `${b}-${m.id}`, label: m.label, icon: FINANZ_SYMBOL[m.id], titel: m.titel, ...(m.gruppe ? { gruppe: m.gruppe } : {}),
  href: () => finanzAdresse(b, m.id === 'controlling' ? 'controlling' : m.id),
  sichtbar: k => finanzBereich(k) === b && finanzMenueErlaubt(m.id, { haushalt: !k.nurBusiness }),
  aktiv: k => finanzBereich(k) === b && finanzAn(k) === m.id,
})));

export const FINANZEN_WERKZEUG: Werkzeug = {
  id: 'finanzen',
  firmenFinanzen: true,
  name: 'Finanzen',
  icon: Wallet,
  spaces: ['privat', 'business'],
  pfade: ['/os/finanzen'],
  start: finanzAdresse('business', 'business'),
  leistenPunkt: 'Finanzen',
  punkte: FINANZ_PUNKTE,
  fuss: (['business', 'privat'] as const).flatMap(b => FINANZ_FUSS[b].map((f): WerkzeugPunkt => ({
    id: f.id, label: f.label, icon: FINANZ_FUSS_SYMBOL[f.id], titel: f.titel, href: () => finanzFussAdresse(f.id),
    // Der Altbestand gehört Privat — ein Konto „nur Business“ hat ihn nicht.
    sichtbar: k => finanzBereich(k) === b && !(b === 'privat' && k.nurBusiness),
  }))),
  automation: (['business', 'privat'] as const).map(b => automationMitHeads(finanzAdresse(b, b), FINANZ_PUNKTE, b, {
    bereiche: [],
    ...(b === 'business' ? { prozesse: ['sp-monatsabschluss', 'sp-rechnung'] } : {}),
    href: () => finanzAdresse(b, 'chef'),
    aktiv: k => finanzAn(k) === 'chef',
  })),
};

// ─── Planung (22.10. abends, Gruppe A) — in Business UND Privat ────────────────────────────────────────────────────────────────────────────────
// Horizonte: Jahr & Ziele · Quartal · Monat · Tag · Rhythmus & Zeit: Routinen · Kapazität · „Automationen & Head“ (`/os/planung/jahr?s=automationen`: Business
// Ziele & Meilenstein-Kette aus „Führung“ + CEO-Office, unter Kapazität Head of Operations; Privat die Persönliche Assistenz — Heads aus `SEITEN_REGELN`) · Fuß
// „Woche planen ↗“ (Kalender › Planen — verlässt das Werkzeug). Die Seiten eines Ziels und eines Meilensteins leuchten unter Jahr & Ziele. Fokus, Kompass und
// Wachstum gehören NICHT dazu (Fokus-Seite oben rechts im Kopf). `?space=` steht in jedem Ziel. Die frühere Reiterzeile der Planer-Seiten (`PlanerLeiste`)
// ist dieses Menü geworden — dort bleibt nur die Zeitnavigation des Tages.
export const PLANUNG_PFAD = '/os/planung';
type PlanungOrt = 'jahr' | 'quartal' | 'monat' | 'tag' | 'routinen' | 'kapazitaet' | 'automationen';
function planungOrt(k: WerkzeugKontext): PlanungOrt | null {
  const rest = k.pfad === PLANUNG_PFAD ? '' : k.pfad.startsWith(`${PLANUNG_PFAD}/`) ? k.pfad.slice(PLANUNG_PFAD.length + 1).split('/')[0] : null;
  if (rest === null) return null;
  if (rest === '') return 'tag';
  if (rest === 'jahr') return k.q.get('s') === 'automationen' ? 'automationen' : 'jahr';
  if (rest === 'ziel' || rest === 'meilenstein') return 'jahr';
  return rest === 'quartal' || rest === 'monat' || rest === 'routinen' || rest === 'kapazitaet' ? rest : null;
}
/** Eine Adresse mit dem Space der Wahl (wie die Leiste: `/os/planung/jahr?space=…`). */
const mitSpace = (href: string, k: WerkzeugKontext) => { const g = geteilt(href); const q = new URLSearchParams(g.suche.slice(1)); q.set('space', k.space); return `${g.pfad}?${q.toString()}`; };
const planungPunkt = (id: Exclude<PlanungOrt, 'automationen'>, label: string, icon: LucideIcon, gruppe: string, ziel: string, titel: string): WerkzeugPunkt => ({
  id, label, icon, gruppe, titel, href: k => mitSpace(ziel, k), aktiv: k => planungOrt(k) === id,
});
const PLANUNG_PUNKTE: readonly WerkzeugPunkt[] = [
  planungPunkt('jahr', 'Jahr & Ziele', Flag, 'Horizonte', WEG.jahr(), 'Ziele, Meilensteine und Lichtfäden des Jahres — mit dem Nordstern'),
  planungPunkt('quartal', 'Quartal', CalendarRange, 'Horizonte', '/os/planung/quartal', 'Fokus, Ziele und Meilensteine des Quartals'),
  planungPunkt('monat', 'Monat', CalendarDays, 'Horizonte', '/os/planung/monat', 'Fokus, Ziele und Meilensteine des Monats'),
  planungPunkt('tag', 'Tag', Sun, 'Horizonte', WEG.tag(), 'Der Tag mit Blöcken und Aufgaben — die nächsten Tage auf einen Blick'),
  planungPunkt('routinen', 'Routinen', Repeat, 'Rhythmus & Zeit', WEG.routinen(), 'Routinen und die Wochenvorlage'),
  planungPunkt('kapazitaet', 'Kapazität', Hourglass, 'Rhythmus & Zeit', WEG.kapazitaet(), 'Zeit und Machbarkeit je Person und Woche'),
];
const planungAutomationHref = (k: WerkzeugKontext) => mitSpace(`${WEG.jahr()}?s=automationen`, k);

export const PLANUNG_WERKZEUG: Werkzeug = {
  id: 'planung',
  name: 'Planung',
  icon: Target,
  spaces: ['privat', 'business'],
  pfade: [PLANUNG_PFAD],
  start: WEG.jahr(),
  leistenPunkt: 'Planung',
  punkte: PLANUNG_PUNKTE,
  fuss: [{
    id: 'woche', label: 'Woche planen', icon: CalendarPlus, wechselt: 'Kalender', titel: 'Die Woche im Kalender planen — Blöcke, Routinen und Aufgaben einplanen',
    href: k => mitSpace(WEG.woche(), k),
  }],
  automation: (['business', 'privat'] as const).map(b => automationMitHeads(`${WEG.jahr()}?space=${b}`, PLANUNG_PUNKTE, b, {
    bereiche: [],
    ...(b === 'business' ? { prozesse: ['sp-meilensteine'] } : {}),
    href: planungAutomationHref,
    aktiv: k => planungOrt(k) === 'automationen',
  })),
};

// ═══ Gruppe B (22.10. abends — Entscheidung: „Ja, alle Empfehlungen“): Kalender, Inbox, Aufgaben, Gesundheit, Familie, Manni ═══════════════════════════════
// Adressen bleiben, wie sie sind (alte Links leuchten genau EINEN Punkt — Wächter in tests/werkzeuge.test.ts); in Werkzeugen beider Spaces wandert `?space=`
// in jedem Ziel mit (die Wahl im Kopf; `mitSpace` aus der Planung oben — EIN Helfer). Gesundheit und Familie gehören fest zu Privat (die Seite legt den Space fest) — dort braucht es den Parameter nicht.
// „Automationen & Head“ nur, wo es Prozesse (Business) oder einen Head gibt — Heads NUR aus `SEITEN_REGELN` (`automationMitHeads`); Kalender und Inbox haben dort
// keinen Head (Manni antwortet) und tragen darum nur ihre Prozesse.

/** Liegt der Pfad unter einer Seite (gleich oder Unterpfad)? */
const unterSeite = (pfad: string, seite: string): boolean => pfad === seite || pfad.startsWith(`${seite}/`);

// ─── Kalender — Business UND Privat ────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Kalender · Planen (`?modus=planen`) · Aufgaben (`?modus=aufgaben`) — dieselben Modi wie der Umschalter der Seite (lib/kalender/modus.ts); nur Business:
// „Automationen & Head“ (`?s=automationen`: der Prozess Terminbuchung + die Buchungsseiten der Seite; kein Head — `SEITEN_REGELN` gibt dem Kalender Manni). Fuß:
// Einstellungen (`?einstellungen=1` — dieselbe Öffnung wie aus dem Onboarding). Die linke Spalte der Seite (Mini-Monat, Kalender, Planen-Bausteine) steht breit in
// der Leiste unter diesem Menü (`spalte`).
type KalenderOrt = 'kalender' | 'planen' | 'aufgaben' | 'einstellungen' | 'automationen';
export function kalenderOrt(k: WerkzeugKontext): KalenderOrt {
  if (k.q.get('s') === 'automationen' && k.space === 'business') return 'automationen';
  if (k.q.get('einstellungen') === '1') return 'einstellungen';
  return modusAusAdresse(k.q).modus;
}
const KALENDER_PUNKTE: readonly WerkzeugPunkt[] = [
  { id: 'kalender', label: 'Kalender', icon: CalendarDays, titel: 'Tag, Woche, Monat, Jahr — Termine, Fristen und Aufgaben mit Uhrzeit', href: k => mitSpace(WEG.kalender(), k), aktiv: k => kalenderOrt(k) === 'kalender' },
  { id: 'planen', label: 'Planen', icon: Blocks, titel: 'Die Woche planen — Blöcke, Routinen und Aufgaben ins Raster setzen', href: k => mitSpace(WEG.woche(), k), aktiv: k => kalenderOrt(k) === 'planen' },
  { id: 'aufgaben', label: 'Aufgaben', icon: ListChecks, titel: 'Aufgaben nach Fälligkeit — abhaken und einplanen', href: k => mitSpace(kalenderLink({ modus: 'aufgaben' }), k), aktiv: k => kalenderOrt(k) === 'aufgaben' },
];
export const KALENDER_WERKZEUG: Werkzeug = {
  id: 'kalender',
  name: 'Kalender',
  icon: CalendarDays,
  spaces: ['privat', 'business'],
  pfade: ['/os/kalender'],
  start: WEG.kalender(),
  leistenPunkt: 'Kalender',
  spalte: true,
  punkte: KALENDER_PUNKTE,
  fuss: [{ id: 'einstellungen', label: 'Einstellungen', icon: Settings2, titel: 'Kalender verbinden und zuordnen, Dauer, Bereiche, „zählt als belegt“', href: k => mitSpace(`${WEG.kalender()}?einstellungen=1`, k), aktiv: k => kalenderOrt(k) === 'einstellungen' }],
  automation: automationMitHeads(WEG.kalender(), KALENDER_PUNKTE, 'business', {
    bereiche: [],
    prozesse: ['sp-buchung'],
    href: k => mitSpace(`${WEG.kalender()}?s=automationen`, k),
    aktiv: k => kalenderOrt(k) === 'automationen',
  }),
};

// ─── Inbox — Business UND Privat ───────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Inbox (alle Bereiche der Sicht) · Bereiche (je Bereich mit Postfächern der Person — aus der Antwort von GET /api/inbox, die der Server nach Space filtert
// (`imBereich`); die Seite legt sie als Liste `inbox-bereiche` ab, mit Ungelesen-Zähler) · nur Business: „Automationen & Head“ (`?s=automationen`: der Prozess
// Anfrage-Eingang; kein Head — die Inbox gehört Manni) · Fuß Postfächer (`?postfaecher=1`). Die Fächer (Antworten, Nachfassen, Termine …) bleiben in der Seite.
export const INBOX_BEREICHE = 'inbox-bereiche';
type InboxOrt = 'inbox' | 'postfaecher' | 'automationen' | `bereich:${string}`;
export function inboxOrt(k: WerkzeugKontext): InboxOrt {
  if (k.q.get('s') === 'automationen' && k.space === 'business') return 'automationen';
  if (k.q.get('postfaecher') === '1') return 'postfaecher';
  const b = k.q.get('bereich');
  return b && (k.listen?.[INBOX_BEREICHE] ?? []).some(e => e.id === b) ? `bereich:${b}` : 'inbox';
}
const INBOX_PUNKTE: readonly WerkzeugPunkt[] = [
  { id: 'inbox', label: 'Inbox', icon: Inbox, titel: 'Alle Gespräche der Sicht — Wichtiges zuerst', href: k => mitSpace(WEG.inbox(), k), aktiv: k => inboxOrt(k) === 'inbox' },
  {
    id: 'bereich', label: 'Bereiche', icon: Layers, gruppe: 'Bereiche', titel: 'Nur die Gespräche eines Bereichs',
    liste: { schluessel: INBOX_BEREICHE, href: (k, e) => mitSpace(`${WEG.inbox()}?bereich=${encodeURIComponent(e.id)}`, k), aktiv: (k, e) => inboxOrt(k) === `bereich:${e.id}` },
  },
];
export const INBOX_WERKZEUG: Werkzeug = {
  id: 'inbox',
  name: 'Inbox',
  icon: Inbox,
  spaces: ['privat', 'business'],
  pfade: ['/os/inbox'],
  start: WEG.inbox(),
  leistenPunkt: 'Inbox',
  punkte: INBOX_PUNKTE,
  fuss: [{ id: 'postfaecher', label: 'Postfächer', icon: Mailbox, titel: 'Postfächer verbinden, Bereich zuordnen, Absender', href: k => mitSpace(`${WEG.inbox()}?postfaecher=1`, k), aktiv: k => inboxOrt(k) === 'postfaecher' }],
  automation: automationMitHeads(WEG.inbox(), INBOX_PUNKTE, 'business', {
    bereiche: [],
    prozesse: ['sp-anfrage'],
    href: k => mitSpace(`${WEG.inbox()}?s=automationen`, k),
    aktiv: k => inboxOrt(k) === 'automationen',
  }),
};

// ─── Aufgaben — Business UND Privat ────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Überblick · Spaces (die Spaces des Bereichs aus dem Bestand der Person: Privat bzw. die Gesellschaften nach `bereichVon` und NUR laufende Mandanten-Spaces
// `m-<firmaId>` — beendete/pausierte stehen im Archiv; die Seite legt sie als Liste `aufgaben-spaces` ab, mit Zahl offener Aufgaben) · Zeitstrahl
// (`ansicht=zeitstrahl`) · „Automationen & Head“ (`b=automationen`; Business: Head of Operations + Head-Takt und Morgenlauf (Serien); Privat: die Persönliche
// Assistenz — Heads aus `SEITEN_REGELN`) · Fuß Archiv & Papierkorb (`b=archiv`). Projekt › Liste › Aufgabe bleiben Ebene 3 in der Seite (Brotkrumen).
// Adressen NUR über `WEG.aufgaben`/`aufgabenLink` (lib/aufgaben/adresse.ts).
export const AUFGABEN_SPACES = 'aufgaben-spaces';
/** Steht ein Space im Menü? Nur Spaces des Bereichs der Wahl, nie archivierte (beendete/pausierte Mandanten). */
export const aufgabenSpaceImMenue = (k: WerkzeugKontext, e: ListenEintrag): boolean => !e.archiv && (e.bereich ?? 'business') === k.space;
type AufgabenOrt = 'ueberblick' | 'zeitstrahl' | 'archiv' | 'automationen' | `space:${string}`;
export function aufgabenOrt(k: WerkzeugKontext): AufgabenOrt {
  const a = aufgabenAdresseLesen(k.q);
  if (a.ansicht === 'automationen') return 'automationen';
  if (a.ansicht === 'archiv') return 'archiv';
  if (a.ansicht === 'space' && a.s) {
    const e = (k.listen?.[AUFGABEN_SPACES] ?? []).find(x => x.id === a.s);
    if (e?.archiv) return 'archiv';
    return e && aufgabenSpaceImMenue(k, e) ? `space:${a.s}` : 'ueberblick';
  }
  return a.darstellung === 'zeitstrahl' ? 'zeitstrahl' : 'ueberblick';
}
const AUFGABEN_PUNKTE: readonly WerkzeugPunkt[] = [
  { id: 'ueberblick', label: 'Überblick', icon: LayoutGrid, titel: 'Meine, heute, überfällig, wartet — und je Space eine Karte', href: k => WEG.aufgaben({ space: k.space }), aktiv: k => aufgabenOrt(k) === 'ueberblick' },
  {
    id: 'space', label: 'Spaces', icon: FolderKanban, gruppe: 'Spaces', titel: 'Projekte, Listen und Aufgaben eines Space',
    liste: { schluessel: AUFGABEN_SPACES, sichtbar: aufgabenSpaceImMenue, href: (_k, e) => WEG.aufgaben({ s: e.id }), aktiv: (k, e) => aufgabenOrt(k) === `space:${e.id}` },
  },
  { id: 'zeitstrahl', label: 'Zeitstrahl', icon: ChartGantt, titel: 'Stränge zum Ziel — Aufgaben, Projekte und Meilensteine auf dem Zeitstrahl', href: k => aufgabenLink({ ansicht: 'ueberblick', darstellung: 'zeitstrahl', bereich: k.space }), aktiv: k => aufgabenOrt(k) === 'zeitstrahl' },
];
export const AUFGABEN_WERKZEUG: Werkzeug = {
  id: 'aufgaben',
  name: 'Aufgaben',
  icon: ListChecks,
  spaces: ['privat', 'business'],
  pfade: ['/os/aufgaben'],
  start: WEG.aufgaben(),
  leistenPunkt: 'Aufgaben',
  punkte: AUFGABEN_PUNKTE,
  fuss: [{ id: 'archiv', label: 'Archiv & Papierkorb', icon: Archive, titel: 'Beendete Mandanten, archivierte Projekte, „Neu angefangen“ und der Papierkorb', href: k => WEG.aufgaben({ b: 'archiv', space: k.space }), aktiv: k => aufgabenOrt(k) === 'archiv' }],
  automation: (['business', 'privat'] as const).map(b => automationMitHeads(WEG.aufgaben({ space: b }), AUFGABEN_PUNKTE, b, {
    bereiche: [],
    ...(b === 'business' ? { prozesse: ['sp-head-takt', 'sp-morgenlauf'] } : {}),
    href: () => WEG.aufgaben({ b: 'automationen', space: b }),
    aktiv: k => aufgabenOrt(k) === 'automationen',
  })),
};

// ─── Gesundheit — nur Privat ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Heute: Heute · Tagesstart & Tagesende (/os/ritual) · Journal · Körper & Training: Sport · Erholung · Körper · Ernährung · Auswertung: Index · Verlauf ·
// „Automationen & Head“ (`?s=automationen`, Heads aus `SEITEN_REGELN`: Gesundheit & Sport, unter Ernährung Ernährung & Einkauf). Erholung steht EINMAL im Menü
// (Gesundheit › Erholung) — die Adresse des Sport-Reiters `/os/sport?s=erholung` gilt weiter und leuchtet dort. Art. 9: „Körper“ nur in der EIGENEN Ansicht
// (mit `?fuer=` — der Ansicht einer anderen Person — gibt es den Punkt nicht, wie den Reiter); das Menü zeigt nie Werte. Die Ansicht einer anderen Person
// (`?fuer=`) wandert in die Ziele der Gesundheits-Seite mit; Sport, Journal und Tagesritual sind immer die eigenen. Nur volle Mitglieder (Privat).
const GESUNDHEIT_PFAD = '/os/gesundheit';
type GesundheitOrt = 'heute' | 'ritual' | 'journal' | 'sport' | 'erholung' | 'koerper' | 'ernaehrung' | 'index' | 'verlauf' | 'automationen';
/** Die Ansicht einer anderen Person (`?fuer=`) — dort gibt es „Körper“ nicht. */
export const fremdeGesundheit = (k: WerkzeugKontext): boolean => !!k.q.get('fuer');
const GESUNDHEIT_REITER: readonly GesundheitOrt[] = ['erholung', 'koerper', 'ernaehrung', 'index', 'verlauf', 'automationen'];
export function gesundheitOrt(k: WerkzeugKontext): GesundheitOrt {
  const s = k.q.get('s');
  if (unterSeite(k.pfad, '/os/ritual')) return 'ritual';
  if (unterSeite(k.pfad, '/os/journal')) return 'journal';
  if (unterSeite(k.pfad, '/os/sport')) return s === 'erholung' ? 'erholung' : 'sport';
  const r = GESUNDHEIT_REITER.find(x => x === s);
  return !r || (r === 'koerper' && fremdeGesundheit(k)) ? 'heute' : r;
}
/** Ein Reiter der Gesundheits-Seite — mit der Ansicht der anderen Person, wenn sie offen ist. */
const gesundheitZiel = (s: GesundheitOrt | null, k: WerkzeugKontext): string => {
  const q = new URLSearchParams();
  if (s) q.set('s', s);
  const fuer = k.q.get('fuer');
  if (fuer && unterSeite(k.pfad, GESUNDHEIT_PFAD)) q.set('fuer', fuer);
  const t = q.toString();
  return t ? `${GESUNDHEIT_PFAD}?${t}` : GESUNDHEIT_PFAD;
};
const gPunkt = (id: Exclude<GesundheitOrt, 'automationen'>, label: string, icon: LucideIcon, gruppe: string, titel: string, href: (k: WerkzeugKontext) => string, sichtbar?: (k: WerkzeugKontext) => boolean): WerkzeugPunkt => ({
  id, label, icon, gruppe, titel, href, aktiv: k => gesundheitOrt(k) === id, ...(sichtbar ? { sichtbar } : {}),
});
const GESUNDHEIT_PUNKTE: readonly WerkzeugPunkt[] = [
  gPunkt('heute', 'Heute', Sun, 'Heute', 'Tagesform, Routinen, drei Fragen', k => gesundheitZiel(null, k)),
  gPunkt('ritual', 'Tagesstart & Tagesende', Sunrise, 'Heute', 'Morgens und abends in fünf Minuten', () => '/os/ritual'),
  gPunkt('journal', 'Journal', NotebookPen, 'Heute', 'Das eigene Journal', () => WEG.journal()),
  gPunkt('sport', 'Sport', Dumbbell, 'Körper & Training', 'Training, Hyrox, Running, Gym', () => WEG.sport()),
  gPunkt('erholung', 'Erholung', BatteryCharging, 'Körper & Training', 'Programme, Behandlungen, Regeneration', k => gesundheitZiel('erholung', k)),
  gPunkt('koerper', 'Körper', PersonStanding, 'Körper & Training', 'Das eigene Körper-Profil — nur du siehst es', () => `${GESUNDHEIT_PFAD}?s=koerper`, k => !fremdeGesundheit(k)),
  gPunkt('ernaehrung', 'Ernährung', Salad, 'Körper & Training', 'Die Woche, Gerichte und Einkauf', k => gesundheitZiel('ernaehrung', k)),
  gPunkt('index', 'Index', Gauge, 'Auswertung', 'Der Gesundheits-Index mit Säulen und Kennzahlen', k => gesundheitZiel('index', k)),
  gPunkt('verlauf', 'Verlauf', ChartLine, 'Auswertung', '30 Tage je Kennzahl', k => gesundheitZiel('verlauf', k)),
];
export const GESUNDHEIT_WERKZEUG: Werkzeug = {
  id: 'gesundheit',
  name: 'Gesundheit',
  icon: HeartPulse,
  spaces: ['privat'],
  // /os/ernaehrung und /os/energie leiten in die Gesundheit (next.config.mjs); der Tageslauf gehört zu Manni, nicht hierher.
  pfade: [GESUNDHEIT_PFAD, '/os/sport', '/os/journal', '/os/ritual'],
  start: GESUNDHEIT_PFAD,
  leistenPunkt: 'Gesundheit',
  nurVolleMitglieder: true,
  punkte: GESUNDHEIT_PUNKTE,
  automation: automationMitHeads(GESUNDHEIT_PFAD, GESUNDHEIT_PUNKTE, 'privat', {
    bereiche: [],
    href: () => `${GESUNDHEIT_PFAD}?s=automationen`,
    aktiv: k => gesundheitOrt(k) === 'automationen',
  }),
};

// ─── Familie — nur Privat ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Wir zwei · Familie · Rahmen (die Bereiche der Seite, `?b=`) · Kontakte (/os/menschen — seit 22.10. abends ein Punkt dieses Werkzeugs statt eines eigenen
// Leistenpunkts; Adresse und Zeitmessung bleiben) · „Automationen & Head“ (`?b=automationen`, Head „Familie & Partnerschaft“ aus `SEITEN_REGELN`).
type FamilieOrt = 'wir' | 'familie' | 'rahmen' | 'kontakte' | 'automationen';
export function familieOrt(k: WerkzeugKontext): FamilieOrt {
  if (unterSeite(k.pfad, WEG.menschen())) return 'kontakte';
  const b = k.q.get('b');
  return b === 'familie' || b === 'rahmen' || b === 'automationen' ? b : 'wir';
}
const FAMILIE_PUNKTE: readonly WerkzeugPunkt[] = [
  { id: 'wir', label: 'Wir zwei', icon: Heart, titel: 'Erst wir zwei — Dates, Gespräch, Pflege-Rhythmus', href: () => WEG.familie(), aktiv: k => familieOrt(k) === 'wir' },
  { id: 'familie', label: 'Familie', icon: Users, titel: 'Familie organisieren — Karten, Menschen, wichtige Tage', href: () => WEG.familie('familie'), aktiv: k => familieOrt(k) === 'familie' },
  { id: 'rahmen', label: 'Rahmen', icon: Shield, titel: 'Paar-Gespräch, Business-freie Zeiten, Ausnahmezeit', href: () => `${WEG.familie()}?b=rahmen`, aktiv: k => familieOrt(k) === 'rahmen' },
  { id: 'kontakte', label: 'Kontakte', icon: BookUser, titel: 'Eure Menschen mit Kontakt-Takt und die wichtigen Tage', href: () => WEG.menschen(), aktiv: k => familieOrt(k) === 'kontakte' },
];
export const FAMILIE_WERKZEUG: Werkzeug = {
  id: 'familie',
  name: 'Familie',
  icon: Users,
  spaces: ['privat'],
  pfade: [WEG.familie(), WEG.menschen()],
  start: WEG.familie(),
  leistenPunkt: 'Familie',
  nurVolleMitglieder: true,
  punkte: FAMILIE_PUNKTE,
  automation: automationMitHeads(WEG.familie(), FAMILIE_PUNKTE, 'privat', {
    bereiche: [],
    href: () => `${WEG.familie()}?b=automationen`,
    aktiv: k => familieOrt(k) === 'automationen',
  }),
};

// ─── Manni — Business UND Privat ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────
// Freigaben · Agenten · Agenten-Werkzeuge: Research · Content · Meeting · Board · Prospecting · Loops · Brain (/os/wissen) · Fuß Empfang (/zoe). Ersetzt die frühere
// Reiterzeile der Manni-Seiten (`ZoeReiter`) — EINE Navigation. Kein „Automationen & Head“ (Manni führt die Agenten selbst).
interface ManniOrt { id: string; label: string; icon: LucideIcon; pfad: string; titel: string; gruppe?: string }
const MANNI_ORTE: readonly ManniOrt[] = [
  // Vision Control (13.12.): Manni links, Bühne in der Mitte, Plan & Freigaben rechts.
  { id: 'mission', label: 'Vision Control', icon: Sparkles, pfad: '/os/manni', titel: 'Die Vision weiterbauen, die Firma im Gespräch führen' },
  { id: 'freigaben', label: 'Freigaben', icon: CheckCheck, pfad: '/os/stapel', titel: 'Was Manni und die Heads vorschlagen — freigeben oder ablehnen' },
  { id: 'agenten', label: 'Agenten', icon: Bot, pfad: '/os/agenten', titel: 'Manni und die Heads — Gespräche, Läufe, Einstellungen' },
  { id: 'research', label: 'Research', icon: Microscope, pfad: '/os/research', titel: 'Recherche mit Quellen', gruppe: 'Agenten-Werkzeuge' },
  { id: 'content', label: 'Content', icon: PenLine, pfad: '/os/content', titel: 'Beiträge und Texte', gruppe: 'Agenten-Werkzeuge' },
  { id: 'meeting', label: 'Meeting', icon: Mic, pfad: '/os/meeting', titel: 'Meeting → Aufgaben', gruppe: 'Agenten-Werkzeuge' },
  { id: 'board', label: 'Board', icon: Presentation, pfad: '/os/board', titel: 'Reporting & Board', gruppe: 'Agenten-Werkzeuge' },
  { id: 'prospecting', label: 'Prospecting', icon: Radar, pfad: '/os/prospecting', titel: 'Neue Kontakte finden', gruppe: 'Agenten-Werkzeuge' },
  { id: 'loops', label: 'Loops', icon: Repeat, pfad: '/os/loop', titel: 'Wiederkehrende Abläufe von Manni' },
  { id: 'brain', label: 'Brain', icon: Brain, pfad: '/os/wissen', titel: 'Notizen und Wissen' },
];
const MANNI_EMPFANG = '/manni';
export const manniOrt = (k: WerkzeugKontext): string | null => (unterSeite(k.pfad, MANNI_EMPFANG) ? 'empfang' : MANNI_ORTE.find(o => unterSeite(k.pfad, o.pfad))?.id ?? null);
export const MANNI_WERKZEUG: Werkzeug = {
  id: 'zoe',
  get name() { return assistentName(); },
  icon: Sparkles,
  spaces: ['privat', 'business'],
  pfade: [...MANNI_ORTE.map(o => o.pfad), MANNI_EMPFANG],
  start: WEG.freigaben(),
  // Name wie der Leistenpunkt (ZOE_EINTRAG, lib/make-one/assistent.ts) — seit 13.12. Manni.
  get leistenPunkt() { return assistentName(); },
  punkte: MANNI_ORTE.map((o): WerkzeugPunkt => ({
    id: o.id, label: o.label, icon: o.icon, titel: o.titel, ...(o.gruppe ? { gruppe: o.gruppe } : {}),
    href: k => (o.id === 'freigaben' ? WEG.freigaben(undefined, k.space) : mitSpace(o.pfad, k)), aktiv: k => manniOrt(k) === o.id,
  })),
  fuss: [{ id: 'empfang', label: 'Empfang', icon: Sparkles, titel: 'Der Empfang — Manni als ganze Fläche', href: () => MANNI_EMPFANG, aktiv: k => manniOrt(k) === 'empfang' }],
};

/** Alle Werkzeuge — Prozesse und Markttraktion, dann die übrigen Bereiche (Gruppe A, dann Gruppe B). */
export const WERKZEUGE: readonly Werkzeug[] = [
  PROZESSE_WERKZEUG, MARKTTRAKTION_WERKZEUG, PRODUKTE_WERKZEUG, UNTERNEHMEN_WERKZEUG, FINANZEN_WERKZEUG, PLANUNG_WERKZEUG,
  KALENDER_WERKZEUG, INBOX_WERKZEUG, AUFGABEN_WERKZEUG, GESUNDHEIT_WERKZEUG, FAMILIE_WERKZEUG, MANNI_WERKZEUG,
];

/** Zu welchem Werkzeug gehört die Adresse? Höchstens eines (Wächter); sonst null. */
export function werkzeugFuer(pfad: string, suche = ''): Werkzeug | null {
  return WERKZEUGE.find(w => w.pfade.some(m => passtZu(pfad, suche, m))) ?? null;
}
/** Dasselbe für einen Link (Pfad mit Parametern). */
export const werkzeugVonHref = (href: string): Werkzeug | null => { const g = geteilt(href); return werkzeugFuer(g.pfad, g.suche); };

/** Der Kontext einer Adresse — `space` ohne Angabe wie die Wahl im Kopf (`?space=` gewinnt, sonst die Seite, sonst Business). */
export function werkzeugKontext(pfad: string, suche = '', handy = false, o: { space?: SpaceId; nurBusiness?: boolean; listen?: WerkzeugListen; crmBrevo?: boolean } = {}): WerkzeugKontext {
  const nurBusiness = !!o.nurBusiness;
  return {
    pfad, q: new URLSearchParams(suche.startsWith('?') ? suche.slice(1) : suche), handy,
    space: nurBusiness ? 'business' : o.space ?? wahlVon(pfad, suche, SPACE_VORGABE), nurBusiness, ...(o.listen ? { listen: o.listen } : {}),
    ...(o.crmBrevo ? { crmBrevo: true } : {}),
  };
}
/** Steht das Werkzeug für dieses Konto da? (Ein Werkzeug `nurVolleMitglieder` nicht für ein Konto „nur Business“ — wie sein Leistenpunkt.) */
export const werkzeugFuerKonto = (w: Werkzeug | null, nurBusiness: boolean | null | undefined, operativ: boolean | null | undefined = false): Werkzeug | null =>
  (w && !(nurBusiness && w.nurVolleMitglieder) && !(operativ && w.firmenFinanzen) ? w : null);

/** Ein Unterpunkt, aufgelöst für die Anzeige: Ziel bzw. Aktion, leuchtet ja/nein, die sichtbaren Kinder, die Überschrift der Gruppe. */
export interface PunktAnsicht {
  id: string; label: string; icon: LucideIcon; titel: string;
  href: string | null; aktion: string | null; an: boolean;
  unter: PunktAnsicht[];
  gruppe?: string;
  /** Führt in einen anderen Bereich (Name) — im Menü mit ↗. */
  wechselt?: string;
  /** Kleine Zahl hinter dem Namen (z. B. ungelesen bzw. offen) — nur bei Punkten aus einer Liste der Seite. */
  zahl?: number;
}
const aufloesen = (p: WerkzeugPunkt, k: WerkzeugKontext, tiefe: number): PunktAnsicht => ({
  id: p.id, label: p.labelIn?.(k) ?? p.label, icon: p.icon, titel: p.titelIn?.(k) ?? p.titel ?? p.labelIn?.(k) ?? p.label, ...(p.gruppe ? { gruppe: p.gruppe } : {}), ...(p.wechselt ? { wechselt: p.wechselt } : {}),
  href: p.href ? p.href(k) : null, aktion: p.aktion ?? null, an: !!p.aktiv?.(k),
  // Höchstens zwei Ebenen: Kinder der Kinder fallen weg (die Konfiguration darf sie gar nicht erst tragen).
  unter: tiefe === 0 ? (p.unter ?? []).filter(u => u.sichtbar?.(k) ?? true).flatMap(u => aufloesenAlle(u, k, 1)) : [],
});
/** Ein Punkt mit `liste` wird zu je einem Punkt für jeden (sichtbaren) Eintrag der Seite; Kennung `<punkt>:<eintrag>`. */
function aufloesenAlle(p: WerkzeugPunkt, k: WerkzeugKontext, tiefe: number): PunktAnsicht[] {
  const l = p.liste;
  if (!l) return [aufloesen(p, k, tiefe)];
  return (k.listen?.[l.schluessel] ?? []).filter(e => l.sichtbar?.(k, e) ?? true).map(e => ({
    id: `${p.id}:${e.id}`, label: e.label, icon: p.icon, titel: e.label, ...(p.gruppe ? { gruppe: p.gruppe } : {}),
    href: l.href(k, e), aktion: null, an: l.aktiv(k, e), unter: [], ...(e.zahl ? { zahl: e.zahl } : {}),
  }));
}
/**
 * Der Standard-Unterpunkt „Automationen & Head“ eines Werkzeugs (aus `automation`) — oder null. Je Space die passende Fassung (`automationVon`): in einem Space
 * ohne Fassung steht der Punkt nicht da.
 */
export function automationPunkt(w: Werkzeug): WerkzeugPunkt | null {
  const alle = automationenVon(w);
  if (!alle.length) return null;
  const a = alle[0];
  // Nur eine Fassung für alle Spaces: wie bisher. Je Space eine: der Punkt steht nur, wo es eine gibt (in Privat nur, wo es einen Head gibt).
  if (alle.length === 1 && !a.spaces) {
    return { id: 'automationen', label: AUTOMATION_LABEL, icon: AUTOMATION_ICON, titel: AUTOMATION_TITEL, href: a.href, aktiv: a.aktiv, ...(a.gruppe ? { gruppe: a.gruppe } : {}), ...(a.sichtbar ? { sichtbar: a.sichtbar } : {}) };
  }
  return {
    id: 'automationen', label: AUTOMATION_LABEL, icon: AUTOMATION_ICON, titel: AUTOMATION_TITEL, ...(a.gruppe ? { gruppe: a.gruppe } : {}),
    href: k => (automationVon(w, k.space) ?? a).href(k),
    aktiv: k => !!automationVon(w, k.space)?.aktiv(k),
    sichtbar: k => !!automationVon(w, k.space) && (automationVon(w, k.space)?.sichtbar?.(k) ?? true),
  };
}
/** Die Unterpunkte samt „Automationen & Head“ (in seiner Gruppe bzw. am Ende). */
export function alleUnterpunkte(w: Werkzeug): readonly WerkzeugPunkt[] {
  const a = automationPunkt(w);
  if (!a) return w.punkte;
  if (!a.gruppe) return [...w.punkte, a];
  const letzter = w.punkte.map(p => p.gruppe).lastIndexOf(a.gruppe);
  return letzter < 0 ? [...w.punkte, a] : [...w.punkte.slice(0, letzter + 1), a, ...w.punkte.slice(letzter + 1)];
}
/** Die sichtbaren Unterpunkte bzw. Fußpunkte des Werkzeugs an dieser Adresse. */
export function werkzeugPunkte(w: Werkzeug, k: WerkzeugKontext, teil: 'punkte' | 'fuss' = 'punkte'): PunktAnsicht[] {
  // Instanz-Art (27.11.): Punkte, deren Ziel es in dieser Instanz nicht gibt (privat: Content, Meeting, Board, Prospecting …), fallen weg — nie ein 404.
  const art = instanzArt();
  const gibtEs = (p: PunktAnsicht): boolean => !p.href || linkInArt(p.href, art);
  return (teil === 'punkte' ? alleUnterpunkte(w) : w.fuss ?? []).filter(p => p.sichtbar?.(k) ?? true).flatMap(p => aufloesenAlle(p, k, 0))
    .filter(gibtEs).map(p => (p.unter.length ? { ...p, unter: p.unter.filter(gibtEs) } : p));
}

// ─── Werkzeugmodus = Vollbild (`voll=1`) ───────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Die Adresse mit bzw. ohne Vollbild — alle übrigen Parameter bleiben; ohne Vollbild fällt auch „Präsentieren“ weg (es schließt das Vollbild ein).
 * EINE Regel für Flächen und Werkzeuge (components/os/ui/flaeche/vollbild.ts reicht sie weiter).
 */
export function vollAdresse(pfad: string, suche: string, an: boolean): string {
  const q = new URLSearchParams(suche.startsWith('?') ? suche.slice(1) : suche);
  if (an) q.set('voll', '1');
  else { q.delete('voll'); q.delete('modus'); }
  const t = q.toString();
  return t ? `${pfad}?${t}` : pfad;
}
/** Ein Link im Werkzeugmodus: das Ziel bleibt im ganzen Bildschirm (Symbol-Leiste, Kopfzeile). */
export const imWerkzeugModus = (href: string): string => { const g = geteilt(href); return vollAdresse(g.pfad, g.suche, true); };

// ─── Aktionen und Rückweg (Ereignisse, die Seite bzw. die Leiste lauscht) ──────────────────────────────────────────────────────────────────

/** Eine Aktion eines Unterpunkts (z. B. „Vorlagen“): die Seite des Werkzeugs lauscht auf `make-werkzeug`. Synchron im Klick — Fullscreen braucht die Geste. */
export const WERKZEUG_EREIGNIS = 'make-werkzeug';
export interface WerkzeugAktion { werkzeug: string; aktion: string }
export function werkzeugAktion(werkzeug: string, aktion: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<WerkzeugAktion>(WERKZEUG_EREIGNIS, { detail: { werkzeug, aktion } }));
}
/**
 * „← MAKE OS“: die Leiste zeigt wieder die Punkte des Space — die Seite bleibt (ein ungespeicherter Entwurf geht nie verloren; jeder Punkt ist von dort
 * einen Klick entfernt, Heute der erste). Aus dem Werkzeugmodus heraus verlässt der Rahmen zuerst den ganzen Bildschirm.
 */
export const WERKZEUG_ZURUECK = 'make-werkzeug-zurueck';
export const zurUebersicht = (): void => { if (typeof window !== 'undefined') window.dispatchEvent(new Event(WERKZEUG_ZURUECK)); };
/** Beschriftung des Rückwegs (überall gleich). */
export const RUECKWEG_LABEL = 'MAKE OS';
export const RUECKWEG_TITEL = 'Zurück zur Leiste von MAKE OS — die Seite bleibt offen';
