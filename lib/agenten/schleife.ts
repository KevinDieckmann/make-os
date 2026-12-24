// ─── EINE Gesprächsschleife für Manni, Heads und Mitarbeiter (09.10., Paket 4a; AGENTEN_KONZEPT.md C7 „Gesprächsschleife“, C9 Risiko 5) ──
// Bis 09.10. gab es zwei Schleifen: die Werkzeug-Schleife im Manni-Gespräch (app/api/kimmi) und die der Heads/Mitarbeiter
// (lib/agenten/gespraech.ts `agentLauf`). Sie liefen auseinander (wann gilt „fremd gelesen“, wann wird gekapselt, was zählt ins
// Budget). Jetzt ist es EINE Schleife — die Aufrufer geben nur die Unterschiede als Parameter:
//
//                          Manni (kimmi)                    Head/Mitarbeiter (Chat · Lauf)
//   Runden                 3                              3 · 6 (GRENZEN.headRunden / mitarbeiterRunden)
//   letzte Runde           mit Werkzeugen                 ohne Werkzeuge (Antwort erzwingen)
//   Ausführung je Runde    parallel (Promise.all)         nacheinander, gleiche Aufrufe nur einmal
//   Wirkung                Register-Stufe (frei/Freigabe) jedes schreibende Werkzeug nur als Vorschlag (Antwort 10)
//   Grenzen                Budget je Art im Handler       14 Aufrufe, 5 Minuten, Kostengrenze, Abbruch, Stillstand nach 2 Runden
//
// Was die Schleife IMMER tut (die gemeinsamen Regeln — sie stehen nur hier):
//   • Modell nur über `askText` mit `ki: { lauf, person, kategorien }` — die Kategorien wachsen mit dem, was Werkzeuge
//     zurückbringen (KI-Tor und KI-Protokoll sehen, was wirklich im Prompt steht).
//   • Text Dritter: liefert ein Werkzeug eine Fremd-Quelle (lib/manni/fremd.ts), wird sein Ergebnis mit `fremd()` gekapselt (außer
//     es kapselt selbst, `SELBST_GEKAPSELT`), und „fremd gelesen“ gilt ab da fürs GANZE Gespräch; vertrauliche Quellen setzen
//     „vertraulich“ (Web-Agenten danach nur als Vorschlag). Wer den Zustand speichert (Thread), entscheidet der Aufrufer.
//   • Jede Wirkung läuft im Handler über `fuehreAus` (lib/manni/ausfuehren.ts) — die Schleife selbst wirkt nie.
//   • Protokoll nur Metadaten (Runden, Aufrufe, Token, Cent, Dauer) — nie Inhalte.
//   • Härtetest (09.10., tests/agenten-haertetest.test.ts): jeder Modellfehler wird EIN Satz (`modellFehlerText`); ein Werkzeug, das wirft,
//     beendet nie das Gespräch; gleiche Aufrufe einer Runde laufen einmal; Ergebnisse über `ERGEBNIS_ZEICHEN_MAX` sichtbar gekürzt;
//     abgeschnitten/abgelehnt steht sichtbar unter dem Text; Kostengrenze schon nach dem Modell-Aufruf; kein neues Werkzeug kurz vor der Zeitgrenze.
//   • Streaming (09.10.): mit `ereignis` läuft jede Runde über `askStream` (dieselbe Schranke wie `askText`) — Text-Stücke und
//     Werkzeug-Stände (nur Namen) gehen an den Aufrufer; Regeln, Grenzen, Kapselung und Ergebnis bleiben genau dieselben. `signal`
//     (Browser weg) beendet den Lauf mit `abgebrochen` (`ABBRUCH_BROWSER`) — der Aufrufer speichert dann keine halbe Antwort.

import { stufenModelle } from '@/lib/ki/modelle';
import { askStream, askText, fremd, MODEL, modellFehlerText, type AskResult } from '@/lib/anthropic';
import type { StromEreignis, WerkzeugStand } from '@/lib/http/sse';
import { kosten } from '@/lib/manni/verbrauch';
import { SELBST_GEKAPSELT } from '@/lib/manni/fremd';
import { VERTRAULICHE_QUELLEN } from '@/lib/manni/gespraech-schutz';
import type { KiKategorie, LaufSchritt } from './typen';

export interface Block { type: string; id?: string; name?: string; text?: string; input?: Record<string, unknown> }
export interface Aufruf { id: string; name: string; input: Record<string, unknown> }

/** Der Zustand des Gesprächs, den die Schleife fortschreibt (und der Handler liest). */
export interface SchleifenZustand {
  fremdGelesen: boolean;
  vertraulich: boolean;
  kategorien: Set<KiKategorie>;
  /** Runde (0-basiert). */
  runde: number;
}

/** Was ein Handler für EINEN Werkzeug-Aufruf zurückmeldet. Die Schleife kapselt, zählt und schreibt den Zustand fort. */
export interface AufrufErgebnis {
  /** Der Text für das Modell (noch nicht gekapselt). */
  inhalt: string;
  ok: boolean;
  /** Fremd-Quelle (lib/manni/fremd.ts) — gesetzt nur, wenn das Ergebnis wirklich Text Dritter tragen kann. */
  quelle?: string | null;
  /**
   * 23.12.: das Ergebnis hat seinen Text Dritter in DIESEM Aufruf schon selbst in `fremd()` gekapselt (z. B. `familie_lage` teil „wochencheck“:
   * nur Wunsch/Dank der anderen Person) — `quelle` setzt dann „fremd gelesen“, eingepackt wird nicht ein zweites Mal.
   */
  gekapselt?: boolean;
  /** Kategorien, die mit diesem Ergebnis in den nächsten Prompt gehen. */
  kategorien?: readonly KiKategorie[];
  gestapelt?: boolean;
  vorschlagId?: string;
  /** Zählt als Fortschritt (Stillstand-Erkennung) — ohne Angabe: `ok`. */
  fortschritt?: boolean;
  /** Der Lauf endet danach mit „wartet“ (z. B. Hilfe-Frage an den Head). */
  wartet?: string;
  /** In der Liste `aufrufe` erscheinen (Rückschau „ran“) — ohne Angabe ja. */
  zaehlt?: boolean;
  /** Name in der Liste `aufrufe` (z. B. der Agent bei run_agent). */
  name?: string;
}

export interface SchleifenEingabe {
  system: string;
  /**
   * Der stabile Anfang von `system` (10.10., Paket V1): geht mit `ask.cacheSystem` als eigener Block mit Cache-Marke hinaus, der flüchtige Rest
   * dahinter ohne (lib/anthropic.ts `systemFuerApi`) — so trifft der Prompt-Cache auch von Zug zu Zug, nicht nur zwischen den Runden eines Zugs.
   */
  systemStabil?: string;
  /** Verlauf fürs Modell — die Schleife hängt Assistent-Züge und Werkzeug-Ergebnisse DIREKT an (der Aufrufer sieht den Stand, z. B. „Rat holen“). */
  messages: unknown[];
  /** Das Feld `user` des Modell-Aufrufs (bei `messages` nur Rückfall). */
  user?: string;
  tools: readonly unknown[];
  runden: number;
  /** Letzte Runde ohne Werkzeuge — erzwingt eine Antwort (Heads/Mitarbeiter). */
  letzteRundeOhneWerkzeuge?: boolean;
  /**
   * Mit `letzteRundeOhneWerkzeuge`: die letzte Runde bekommt die Werkzeugliste UNVERÄNDERT, darf aber keines aufrufen (`tool_choice: none`) —
   * sonst ändert die leere Liste den Anfang der Anfrage, und der Cache von Werkzeugen und System wird in der teuersten Runde neu geschrieben.
   */
  letzteRundeNurText?: boolean;
  /** Aufrufe einer Runde nebeneinander (Manni) statt nacheinander (Heads). */
  parallel?: boolean;
  /**
   * Derselbe Aufruf (Name + Eingabe) läuft je Lauf nur einmal (Heads: alle; Manni: alles außer reinem Lesen — Härtetest 09.10., sonst legte ein
   * Modell, das in Runde 2 denselben `create_task` noch einmal ruft, die Aufgabe doppelt an). Innerhalb EINER Runde gilt es immer.
   */
  doppeltErkennen?: boolean | ((name: string) => boolean);
  /**
   * 24.12. (Prüfgespräche: Manni las dieselbe Übersicht dreimal und gab dann keine Antwort): für diese (lesenden) Werkzeuge läuft derselbe Aufruf
   * (Name + Eingabe) höchstens `LESE_WIEDERHOLUNG_MAX`-mal je Lauf, solange dazwischen kein anderes Werkzeug etwas geschrieben hat — danach nur ein Satz.
   */
  leseWiederholung?: (name: string) => boolean;
  /** Höchstens so viele Werkzeug-Aufrufe je Lauf (darüber „Budget erschöpft“, nichts ausgeführt). */
  werkzeugBudget?: number;
  /** Nur weitermachen, wenn mindestens ein Aufruf einer Runde hiervon erfasst ist (Manni: Register-Werkzeuge und run_agent). */
  /** Ob nach den Aufrufen dieser Runde eine weitere folgt. `text`: hat das Modell in DIESER Runde schon etwas geschrieben (20.12.: eine Bühne ohne ein Wort
   *  davor bekommt noch eine Runde, damit die Antwort nicht nur „geöffnet“ lautet). */
  weiterBei?: (name: string, o: { text: boolean }) => boolean;
  /** Ein Aufruf → Ergebnis. Wirkung NUR über `fuehreAus`. */
  ausfuehren: (a: Aufruf, z: SchleifenZustand) => Promise<AufrufErgebnis>;
  /** Vor einer Runde: Aufrufe, die NICHT laufen (Plan-Freigabe), mit dem Satz fürs Modell. */
  vorRunde?: (aufrufe: readonly Aufruf[], z: SchleifenZustand) => Promise<{ zurueck: ReadonlySet<string>; text?: string }>;
  /** Vor jeder Runde: abgebrochen / Not-Aus? (Satz = Grund). */
  abbrechen?: () => Promise<string | null>;
  /** Absolute Zeitgrenze (ms seit Epoche). */
  deadline?: number;
  kostenGrenzeCent?: number;
  /** Abbruch nach so vielen Runden ohne Fortschritt. */
  stillstand?: number;
  zustand: { fremdGelesen: boolean; vertraulich: boolean; kategorien: Iterable<KiKategorie> };
  ask: {
    model?: string;
    effort?: 'low' | 'medium' | 'high';
    maxTokens: number;
    cacheSystem?: boolean;
    /** 23.12.: die ersten n Werkzeuge sind der feste Kern (eigene Cache-Marke, lib/anthropic.ts `werkzeugKern`). */
    werkzeugKern?: number;
    timeoutMs: number;
    zweck: string;
    ki: { lauf: 'gespraech' | 'aufruf' | 'hintergrund'; person: string };
  };
  jetzt?: () => number;
  /**
   * Streaming (09.10., „wie Claude“): Text-Stücke und Werkzeug-Stände an den Aufrufer (Route → Server-Sent Events). Nur Anzeige —
   * gespeichert wird weiter allein das Endergebnis (der Aufrufer schreibt wie ohne Strom). Ohne `ereignis`: das Modell wie bisher am Stück.
   */
  ereignis?: (e: StromEreignis) => void;
  /** Abbruch von außen (Browser weg): keine neue Runde, kein neues Werkzeug, der laufende Modell-Aufruf endet sofort. */
  signal?: AbortSignal;
}

/** Der Grund, wenn der Browser die Verbindung geschlossen hat — der Aufrufer speichert dann nichts (keine halbe Antwort). */
export const ABBRUCH_BROWSER = 'abgebrochen — die Verbindung wurde geschlossen';

export interface SchleifenAusgang {
  status: 'fertig' | 'wartet' | 'fehler' | 'abgebrochen';
  grund?: string;
  /** Alle Texte des Modells, zusammengefügt. */
  text: string;
  /** Text vom Modell (KI-VO Art. 50). */
  ki: boolean;
  /** Das Modell hat abgelehnt bzw. war nicht erreichbar (Rohergebnis des letzten Aufrufs). */
  modellFehler?: AskResult;
  /** Alle Blöcke aller Runden (Manni liest daraus die Verweise `open_agent`). */
  blocks: Block[];
  aufrufe: { name: string; ok: boolean; gestapelt?: boolean; vorschlagId?: string }[];
  runden: number;
  werkzeugAufrufe: number;
  token: { ein: number; aus: number; cache_lesen: number; cache_schreiben: number };
  cent: number;
  modell: string;
  dauerMs: number;
  schritte: LaufSchritt[];
  zustand: { fremdGelesen: boolean; vertraulich: boolean; kategorien: KiKategorie[] };
  /** Texte der Werkzeug-Ergebnisse dieses Laufs — nur für die Beleg-Prüfung der Antwort (lib/manni/beleg.ts), nie gespeichert, nie in eine Antwort. */
  werkzeugTexte: string[];
}

function stabil(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stabil).join(',')}]`;
  if (v && typeof v === 'object') { const o = v as Record<string, unknown>; return `{${Object.keys(o).sort().map(k => `${k}:${stabil(o[k])}`).join(',')}}`; }
  return JSON.stringify(v ?? null);
}

/**
 * Name eines Aufrufs für die Anzeige im Strom — nur der Werkzeug-Name, nie die Eingabe; beim Fach-Agenten (`run_agent`) die Kennung des
 * Agenten (wie in der Liste `aufrufe`), wenn sie eine schlichte Kennung ist.
 */
export function zeigeName(u: Pick<Aufruf, 'name' | 'input'>): string {
  const agent = u.input?.agent;
  return u.name === 'run_agent' && typeof agent === 'string' && /^[a-z0-9_-]{1,40}$/i.test(agent) ? agent : u.name.slice(0, 80);
}

/**
 * Höchstens so viele Zeichen gehen aus EINEM Werkzeug-Ergebnis an das Modell (Härtetest 09.10.) — die Leser selbst teilen schon bei 30.000
 * (`ZOE_ZEICHEN`, „Teil x von y“); das hier ist das Netz darunter, damit kein Ergebnis den Kontext sprengt („prompt is too long“). Nie still:
 * gekürzt wird sichtbar mit „Teil 1 von n“, das Modell sagt es der Person bzw. fragt gezielter.
 */
export const ERGEBNIS_ZEICHEN_MAX = 40_000;
export function ergebnisBegrenzt(inhalt: string, max = ERGEBNIS_ZEICHEN_MAX): string {
  if (inhalt.length <= max) return inhalt;
  const teile = Math.ceil(inhalt.length / max);
  return `${inhalt.slice(0, max)}\n\n[GEKÜRZT — Teil 1 von ${teile}: dieses Ergebnis hat ${inhalt.length.toLocaleString('de-DE')} Zeichen, gezeigt sind die ersten ${max.toLocaleString('de-DE')}. Sag der Person, dass nicht alles zu sehen war, oder frag gezielter.]`;
}

/** Das Ergebnis fürs Modell: gekapselt, wenn es Text Dritter trägt (außer der Leser kapselt selbst); über der Grenze sichtbar gekürzt. */
/**
 * 23.12. (Kosten-Paket, Punkt 5): Lage-/Listen-Werkzeuge bekommen eine engere Grenze (16.000 Zeichen ≈ 4.000 Token) — eine Liste darüber liest
 * niemand, und jede Zeile kostet in jeder weiteren Runde des Zugs erneut. Wer GANZE Texte liest (Notiz, Datei, Mail-Faden, Recherche, Unterlagen),
 * behält die volle Grenze. Gekürzt wird weiter sichtbar („Teil 1 von n“, das Modell fragt gezielter).
 */
export const ERGEBNIS_LISTE_MAX = 16_000;
/** Derselbe Lese-Aufruf läuft je Lauf höchstens so oft (ohne Schreiben dazwischen); danach nur `LESE_WIEDERHOLUNG_SATZ`. */
export const LESE_WIEDERHOLUNG_MAX = 2;
export const LESE_WIEDERHOLUNG_SATZ = 'Nicht noch einmal gelesen: dieser Aufruf lief schon zweimal mit derselben Eingabe, das Ergebnis steht oben. Antworte jetzt damit oder nimm ein anderes Werkzeug (z. B. mit „teil“ oder einer Kennung).';
const VOLLE_LESER = new Set(['lies_notiz', 'datei_lesen', 'crm_datei_lesen', 'projekt_unterlagen', 'mail_faden_lesen', 'lies_postfach', 'datei_eingang', 'suche_wissen', 'run_agent', 'fach_agent', 'frag_gedaechtnis', 'unternehmen_akte', 'kontakt_akte', 'firma_akte']);
export const ergebnisGrenzeFuer = (name: string): number => (VOLLE_LESER.has(name) ? ERGEBNIS_ZEICHEN_MAX : ERGEBNIS_LISTE_MAX);

export function inhaltFuerModell(name: string, e: AufrufErgebnis): string {
  // 23.12. (Prüfung): Leser, die SELBST kapseln (und selbst in 30.000er-Abschnitte teilen), behalten die volle Grenze — sonst fiele das schließende
  // </fremde_daten> weg und die Zeichen zwischen 16.000 und dem nächsten Abschnitt wären unerreichbar.
  const selbst = SELBST_GEKAPSELT.has(name) || e.gekapselt === true;
  const inhalt = ergebnisBegrenzt(e.inhalt ?? '', selbst ? ERGEBNIS_ZEICHEN_MAX : ergebnisGrenzeFuer(name));
  return e.quelle && !SELBST_GEKAPSELT.has(name) && !e.gekapselt ? fremd(e.quelle, inhalt) : inhalt;
}

/** Ein Werkzeug, das wirft, beendet nie das ganze Gespräch — das Modell bekommt einen klaren Fehler und arbeitet weiter (Härtetest 09.10.). */
export const WERKZEUG_FEHLER = (name: string) => `Fehlgeschlagen: das Werkzeug ${name.slice(0, 60)} ist mit einem internen Fehler abgebrochen. Nichts weiter ausgeführt — sag es der Person offen und rate nicht.`;

/** Hinweis an der Antwort, wenn sie an der Längengrenze bzw. mit einer Ablehnung des Modells endete — nie still abgeschnitten. */
/**
 * 20.12. (Prüfgespräche): nach Werkzeug-Runden liefert das Modell selten einen leeren Abschluss (kein Text, `end_turn`). Dann EIN Nachfassen in derselben
 * Runde mit diesem Satz am Ende der Werkzeug-Ergebnisse — nichts wirkt doppelt (es läuft kein Werkzeug, die Ergebnisse stehen schon da).
 */
/** Ersatzmodell für das letzte Nachfassen nach leerem Abschluss: die Stufe „stark“ der Instanz, sofern sie nicht schon das laufende Modell ist. Rein. */
export function ersatzModellFuer(laufend: string | undefined, env: Record<string, string | undefined> = process.env, einstellung?: Parameters<typeof stufenModelle>[1]): string | null {
  const stark = stufenModelle(env, einstellung).stark;
  return stark && stark !== laufend ? stark : null;
}
export const LEER_NACHFASSEN = '(Hinweis der Software: Deine letzte Antwort war leer. Antworte jetzt in Worten auf die Frage — mit dem, was die Werkzeuge ergeben haben, und dem nächsten Schritt.)';
export const HINWEIS_ABGESCHNITTEN = '_(Antwort an der Längengrenze abgeschnitten — frag nach dem Rest. Ein begonnener Werkzeug-Aufruf wurde nicht ausgeführt.)_';
export const HINWEIS_ABGELEHNT = '_(Das Modell hat an dieser Stelle abgelehnt weiterzuschreiben.)_';

/** Den Zustand nach einem Ergebnis fortschreiben (die gemeinsame Regel für „fremd gelesen“ und „vertraulich“). */
export function zustandNach(z: SchleifenZustand, e: AufrufErgebnis): void {
  if (e.quelle) {
    z.fremdGelesen = true;
    if (VERTRAULICHE_QUELLEN.has(e.quelle)) z.vertraulich = true;
  }
  for (const k of e.kategorien ?? []) z.kategorien.add(k);
}

/** Die EINE Werkzeug-Schleife. Schreibt selbst nichts — Thread, Protokoll und Antwort macht der Aufrufer. */
export async function schleife(e: SchleifenEingabe): Promise<SchleifenAusgang> {
  const jetzt = e.jetzt ?? Date.now;
  const start = jetzt();
  const z: SchleifenZustand = { fremdGelesen: e.zustand.fremdGelesen, vertraulich: e.zustand.vertraulich, kategorien: new Set(e.zustand.kategorien), runde: 0 };
  const messages = e.messages;
  let leerNachgefasst = false;
  const token = { ein: 0, aus: 0, cache_lesen: 0, cache_schreiben: 0 };
  const aufrufe: SchleifenAusgang['aufrufe'] = [];
  const werkzeugTexte: string[] = [];
  const schritte: LaufSchritt[] = [];
  const blocks: Block[] = [];
  const frueher = new Map<string, string>();
  const gelesen = new Map<string, number>();
  // Ohne eigenes Modell rechnet die Schleife mit dem Modell, das askText wirklich ruft (Härtetest 09.10.: vorher „standard“ → als
  // unbekanntes Modell mit dem teuersten Preis gerechnet — Manni-Züge erschienen zu teuer).
  const modell = e.ask.model ?? MODEL;
  const doppelt = (name: string): boolean => (typeof e.doppeltErkennen === 'function' ? e.doppeltErkennen(name) : !!e.doppeltErkennen);
  let cent = 0, runden = 0, werkzeugAufrufe = 0, still = 0;
  let budget = e.werkzeugBudget ?? Number.POSITIVE_INFINITY;
  let text = '', ki = false;
  let status: SchleifenAusgang['status'] = 'fertig';
  let grund: string | undefined;
  let modellFehler: AskResult | undefined;
  // Streaming: hat die Oberfläche schon Text gesehen? Dann beginnt der Text einer neuen Runde mit einer Leerzeile — wie `text` unten.
  let gezeigt = false;
  const browserWeg = () => !!e.signal?.aborted;
  /** Anzeige darf den Lauf nie stören — ein Fehler beim Senden eines Ereignisses wird geschluckt. */
  const melde = (x: StromEreignis) => { try { e.ereignis?.(x); } catch { /* Anzeige */ } };
  const werkzeugStand = (u: Aufruf, stand: WerkzeugStand) => melde({ art: 'werkzeug', name: zeigeName(u), status: stand });

  for (let runde = 0; runde < e.runden; runde++) {
    z.runde = runde;
    if (browserWeg()) { status = 'abgebrochen'; grund = ABBRUCH_BROWSER; break; }
    if (e.abbrechen) { const g = await e.abbrechen(); if (g) { status = 'abgebrochen'; grund = g; break; } }
    const rest = e.deadline !== undefined ? e.deadline - jetzt() : Number.POSITIVE_INFINITY;
    if (rest <= 5_000) { status = runden ? 'fertig' : 'fehler'; grund = 'Zeitgrenze erreicht (5 Minuten)'; break; }
    if (e.kostenGrenzeCent && cent >= e.kostenGrenzeCent) { status = 'abgebrochen'; grund = 'Kostengrenze des Laufs erreicht'; break; }
    const mitWerkzeugen = e.tools.length > 0 && budget > 0 && !(e.letzteRundeOhneWerkzeuge && runde >= e.runden - 1);
    const frage = {
      system: e.system, ...(e.systemStabil !== undefined ? { systemStabil: e.systemStabil } : {}), user: e.user ?? '', messages, ...(e.ask.model ? { model: e.ask.model } : {}), ...(e.ask.effort ? { effort: e.ask.effort } : {}),
      maxTokens: e.ask.maxTokens, ...(e.ask.cacheSystem ? { cacheSystem: true } : {}), ...(e.ask.werkzeugKern && mitWerkzeugen ? { werkzeugKern: e.ask.werkzeugKern } : {}), tools: mitWerkzeugen ? [...e.tools] : (e.letzteRundeOhneWerkzeuge && !e.letzteRundeNurText ? [] : [...e.tools]),
      ...(!mitWerkzeugen && e.letzteRundeOhneWerkzeuge && e.letzteRundeNurText ? { toolChoice: 'none' as const } : {}),
      timeoutMs: Math.min(e.ask.timeoutMs, rest), zweck: e.ask.zweck,
    };
    const kiKontext = { lauf: e.ask.ki.lauf, person: e.ask.ki.person, kategorien: Array.from(z.kategorien) };
    let rundeGezeigt = false;
    // `nachfassen`: nur Text (toolChoice none) und wenig Denken — eine leere Antwort entsteht meist, wenn das Modell sein Budget im Denken verbraucht.
    // 23.12.: zweites Nachfassen ohne Denken — im Betrieb kamen nach Werkzeug-Ergebnissen zweimal nur Denk-Blöcke (stop end_turn).
    // 24.12.: drittes Nachfassen mit einem ANDEREN Modell (Stufe „stark“) — im Betrieb kam auch ohne Denken ein leerer Abschluss (1–3 je 100 Züge).
    const rufe = (nachfassen: boolean | 'ohneDenken' | { modell: string } = false) => { const f = nachfassen ? { ...frage, toolChoice: 'none' as const, effort: 'low' as const, ...(nachfassen === 'ohneDenken' ? { ohneDenken: true } : {}), ...(typeof nachfassen === 'object' ? { model: nachfassen.modell } : {}) } : frage; return (e.ereignis
      ? askStream({ ...f, ki: kiKontext }, {
        ...(e.signal ? { signal: e.signal } : {}),
        onText: stueck => { const vorweg = gezeigt && !rundeGezeigt ? '\n\n' : ''; rundeGezeigt = gezeigt = true; melde({ art: 'text', text: vorweg + stueck }); },
      })
      : askText({ ...f, ki: kiKontext })); };
    const buchen = (x: Awaited<ReturnType<typeof rufe>>, m: string = modell) => {
      runden++;
      if (!x.usage) return;
      token.ein += x.usage.ein; token.aus += x.usage.aus; token.cache_lesen += x.usage.cacheLesen; token.cache_schreiben += x.usage.cacheSchreiben;
      // Vertex EU +10 % (lib/ki/kosten.ts `AUFSCHLAG`) — derselbe Preis, den `ki-verbrauch` bucht.
      cent += kosten(m, x.usage.ein, x.usage.aus, x.usage.cacheLesen, x.usage.cacheSchreiben, x.anbieter && x.anbieter !== 'anthropic' ? x.anbieter : undefined);
    };
    let r = await rufe();
    buchen(r);
    // Leerer Abschluss nach Werkzeug-Ergebnissen: einmal nachfassen (siehe LEER_NACHFASSEN).
    const letzte = messages[messages.length - 1] as { role?: string; content?: unknown } | undefined;
    if (!r.ok && r.status === 200 && r.error === 'leere Antwort' && !leerNachgefasst && !browserWeg() && letzte?.role === 'user' && Array.isArray(letzte.content)) {
      leerNachgefasst = true;
      letzte.content = [...(letzte.content as Block[]), { type: 'text', text: LEER_NACHFASSEN } as Block];
      const vorher = { stop: r.stopReason, bloecke: ((r.raw as { content?: { type?: string }[] })?.content ?? []).map(x => x.type) };
      r = await rufe(true);
      buchen(r);
      if (!r.ok && r.status === 200 && r.error === 'leere Antwort' && !browserWeg()) { r = await rufe('ohneDenken'); buchen(r); }
      if (!r.ok && r.status === 200 && r.error === 'leere Antwort' && !browserWeg()) {
        // 24.12. (Sicherheitsprüfung): mit dem LAUFENDEN Modell vergleichen und die Inhaber-Einstellung der Stufen beachten.
        const einst = await import('@/lib/datenschutz/ki-einstellungen').then(m => m.ladeKiEinstellungen()).catch(() => null);
        const anders = ersatzModellFuer(modell, process.env, einst?.instanz?.modellStufen ?? null);
        if (anders) { r = await rufe({ modell: anders }); buchen(r, anders); }
      }
      // Nur Metadaten (Art der Blöcke, Stop-Grund) — nie Inhalt: damit sich leere Antworten im Betrieb nachvollziehen lassen.
      if (!r.ok) console.warn('[schleife] leere Antwort trotz Nachfassen', JSON.stringify({ vorher, nachher: { stop: r.stopReason, bloecke: ((r.raw as { content?: { type?: string }[] })?.content ?? []).map(x => x.type) } }));
    }
    if (browserWeg()) { status = 'abgebrochen'; grund = ABBRUCH_BROWSER; break; }
    if (!r.ok) {
      status = 'fehler'; modellFehler = r;
      // EIN verständlicher Satz für jeden Fehler (lib/anthropic.ts `modellFehlerText`) — Datenschutz-Sperre, Guthaben, Schlüssel, überlastet …
      grund = modellFehlerText(r);
      break;
    }
    const content: Block[] = Array.isArray((r.raw as { content?: Block[] })?.content) ? (r.raw as { content: Block[] }).content : [];
    blocks.push(...content);
    // Abgeschnitten bzw. abgelehnt (Härtetest 09.10.): die Antwort sagt es sichtbar — ein begonnener Werkzeug-Aufruf läuft NIE (unten: kein `tool_use`).
    const hinweis = r.stopReason === 'max_tokens' ? HINWEIS_ABGESCHNITTEN : r.stopReason === 'refusal' ? HINWEIS_ABGELEHNT : '';
    const rundenText = [r.text, hinweis].filter(Boolean).join('\n\n');
    if (hinweis && e.ereignis) { melde({ art: 'text', text: `${gezeigt ? '\n\n' : ''}${hinweis}` }); gezeigt = true; }
    if (rundenText) { text = [text, rundenText].filter(Boolean).join('\n\n'); ki = ki || !!r.text; }
    const uses: Aufruf[] = content.filter(b => b.type === 'tool_use').map(b => ({ id: b.id ?? '', name: b.name ?? '', input: b.input && typeof b.input === 'object' && !Array.isArray(b.input) ? b.input : {} }));
    const weiter = e.weiterBei ? uses.some(u => e.weiterBei!(u.name, { text: !!r.text?.trim() })) : uses.length > 0;
    if (!weiter || r.stopReason !== 'tool_use' || (e.letzteRundeOhneWerkzeuge && !mitWerkzeugen)) break;
    // Kostengrenze schon NACH dem Modell-Aufruf (Härtetest 09.10.): ist sie mit dieser Runde erreicht, laufen ihre Werkzeuge nicht mehr
    // (Bilder, Fach-Agenten kosten selbst) — vorher prüfte die Schleife erst vor der nächsten Runde.
    if (e.kostenGrenzeCent && cent >= e.kostenGrenzeCent) { status = 'abgebrochen'; grund = 'Kostengrenze des Laufs erreicht'; break; }
    messages.push({ role: 'assistant', content });

    const plan = e.vorRunde ? await e.vorRunde(uses, z) : { zurueck: new Set<string>() as ReadonlySet<string> };
    const schritt: LaufSchritt = { id: `s${runde + 1}`, titel: `Runde ${runde + 1}: ${uses.map(u => u.name).join(', ')}`, status: 'fertig', start: new Date(jetzt()).toISOString() };
    let fortschritt = false;
    let wartet: string | undefined;

    const schluessel = (u: Aufruf) => `${u.name}:${stabil(u.input)}`;
    /** Was VOR der Ausführung feststeht (Plan, Wiederholung, Budget, Zeitgrenze) — sonst null = ausführen. */
    const vorab = (u: Aufruf): { inhalt: string; gestapelt?: boolean } | null => {
      if (plan.zurueck.has(u.id)) return { inhalt: plan.text ?? 'Wartet auf die Plan-Freigabe per Klick.', gestapelt: true };
      if (doppelt(u.name)) { const s = schluessel(u); if (frueher.has(s)) return { inhalt: `(Gleicher Aufruf wie vorhin — dieselbe Antwort.)\n${frueher.get(s)}` }; }
      if (e.leseWiederholung?.(u.name) && (gelesen.get(schluessel(u)) ?? 0) >= LESE_WIEDERHOLUNG_MAX) return { inhalt: LESE_WIEDERHOLUNG_SATZ };
      if (budget <= 0) return { inhalt: `Nicht ausgeführt: Werkzeug-Budget dieses Laufs erschöpft (${e.werkzeugBudget}).` };
      // Kein neues Werkzeug mehr kurz vor der Zeitgrenze (Härtetest 09.10.) — der Lauf endet sonst über seinen 5 Minuten.
      if (e.deadline !== undefined && e.deadline - jetzt() <= 5_000) return { inhalt: 'Nicht ausgeführt: Zeitgrenze des Laufs erreicht.' };
      return null;
    };
    const verbuchen = (u: Aufruf, erg: AufrufErgebnis): string => {
      zustandNach(z, erg);
      if (erg.zaehlt !== false) aufrufe.push({ name: erg.name ?? u.name, ok: erg.ok, ...(erg.gestapelt ? { gestapelt: true } : {}), ...(erg.vorschlagId ? { vorschlagId: erg.vorschlagId } : {}) });
      if (erg.ok && (erg.fortschritt ?? true)) fortschritt = true;
      if (erg.wartet) wartet = erg.wartet;
      const inhalt = inhaltFuerModell(u.name, erg);
      if (doppelt(u.name)) frueher.set(schluessel(u), inhalt);
      if (e.leseWiederholung?.(u.name)) gelesen.set(schluessel(u), (gelesen.get(schluessel(u)) ?? 0) + 1);
      else if (erg.ok) gelesen.clear();
      return inhalt;
    };

    /** Ein Aufruf mit Stand für die Anzeige (läuft → fertig/Fehler/Vorschlag) — die Wirkung bleibt allein beim Handler. Wirft nie. */
    const ausfuehren = async (u: Aufruf): Promise<AufrufErgebnis> => {
      werkzeugStand(u, 'laeuft');
      let erg: AufrufErgebnis;
      try { erg = await e.ausfuehren(u, z); }
      catch (x) {
        // Härtetest 09.10.: vorher riss eine Ausnahme im Werkzeug das ganze Gespräch mit („Anthropic nicht erreichbar“, Frage verwaist im Thread).
        console.warn(`[schleife] Werkzeug ${u.name.slice(0, 60)} ist abgebrochen:`, x instanceof Error ? x.message.slice(0, 160) : 'unbekannt');
        erg = { inhalt: WERKZEUG_FEHLER(u.name), ok: false, fortschritt: false };
      }
      werkzeugStand(u, erg.gestapelt ? 'vorgeschlagen' : erg.ok ? 'fertig' : 'fehler');
      return erg;
    };
    /** Zwei gleiche Aufrufe in EINER Runde laufen nur einmal (Härtetest 09.10. — sonst zwei Aufgaben, zwei Vorschläge, doppelte Kosten). */
    const gleichInRunde = new Map<string, string>();
    const doppeltInRunde = (u: Aufruf): string | null => {
      const s = schluessel(u);
      const erster = gleichInRunde.get(s);
      if (erster !== undefined) return erster;
      gleichInRunde.set(s, u.id);
      return null;
    };
    const GLEICH_IN_RUNDE = '(Gleicher Aufruf wie vorhin — dieselbe Antwort.)\n';

    const ergebnisse: unknown[] = [];
    // Browser weg: kein neues Werkzeug mehr (was schon lief, ist über `fuehreAus` vollständig gewirkt oder gar nicht).
    if (browserWeg()) { status = 'abgebrochen'; grund = ABBRUCH_BROWSER; break; }
    if (e.parallel) {
      // Budget VOR dem Start ziehen (wie bisher im Manni-Gespräch): alle Aufrufe einer Runde sehen den Zustand vom Rundenbeginn.
      const geplant = uses.map(u => {
        const v = vorab(u);
        if (v) { if (v.gestapelt) werkzeugStand(u, 'vorgeschlagen'); return { u, v }; }
        const erster = doppeltInRunde(u);
        if (erster) return { u, wie: erster };
        budget--; werkzeugAufrufe++;
        return { u, p: ausfuehren(u) };
      });
      const fertig = await Promise.all(geplant.map(g => ('p' in g ? g.p! : Promise.resolve(null))));
      const inhaltJe = new Map<string, string>();
      geplant.forEach((g, i) => {
        if ('v' in g && g.v) { if (g.v.gestapelt) aufrufe.push({ name: g.u.name, ok: true, gestapelt: true }); ergebnisse.push({ type: 'tool_result', tool_use_id: g.u.id, content: g.v.inhalt }); return; }
        if ('wie' in g) { ergebnisse.push({ type: 'tool_result', tool_use_id: g.u.id, content: `${GLEICH_IN_RUNDE}${inhaltJe.get(g.wie!) ?? ''}` }); return; }
        const inhalt = verbuchen(g.u, fertig[i]!);
        inhaltJe.set(g.u.id, inhalt);
        ergebnisse.push({ type: 'tool_result', tool_use_id: g.u.id, content: inhalt });
      });
    } else {
      const inhaltJe = new Map<string, string>();
      for (const u of uses) {
        if (browserWeg()) { ergebnisse.push({ type: 'tool_result', tool_use_id: u.id, content: 'Nicht ausgeführt: abgebrochen.' }); continue; }
        const v = vorab(u);
        if (v) { if (v.gestapelt) { aufrufe.push({ name: u.name, ok: true, gestapelt: true }); werkzeugStand(u, 'vorgeschlagen'); } ergebnisse.push({ type: 'tool_result', tool_use_id: u.id, content: v.inhalt }); continue; }
        const erster = doppeltInRunde(u);
        if (erster) { ergebnisse.push({ type: 'tool_result', tool_use_id: u.id, content: `${GLEICH_IN_RUNDE}${inhaltJe.get(erster) ?? ''}` }); continue; }
        budget--; werkzeugAufrufe++;
        const inhalt = verbuchen(u, await ausfuehren(u));
        inhaltJe.set(u.id, inhalt);
        ergebnisse.push({ type: 'tool_result', tool_use_id: u.id, content: inhalt });
      }
    }
    schritt.ende = new Date(jetzt()).toISOString();
    schritte.push(schritt);
    for (const e of ergebnisse) { const c = (e as { content?: unknown }).content; if (typeof c === 'string') werkzeugTexte.push(c); }
    messages.push({ role: 'user', content: ergebnisse });
    if (browserWeg()) { status = 'abgebrochen'; grund = ABBRUCH_BROWSER; break; }
    if (wartet) { status = 'wartet'; grund = wartet; break; }
    still = fortschritt ? 0 : still + 1;
    if (e.stillstand && still >= e.stillstand) { status = 'abgebrochen'; grund = 'festgefahren — zwei Runden ohne Fortschritt'; break; }
  }

  return {
    status, ...(grund ? { grund } : {}), text, ki, ...(modellFehler ? { modellFehler } : {}), blocks, aufrufe, runden, werkzeugAufrufe, token,
    cent: Math.round(cent * 100) / 100, modell, dauerMs: jetzt() - start, schritte,
    zustand: { fremdGelesen: z.fremdGelesen, vertraulich: z.vertraulich, kategorien: Array.from(z.kategorien) },
    werkzeugTexte,
  };
}
