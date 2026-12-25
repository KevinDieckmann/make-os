// ─── Vision Control › „Woran Manni arbeitet“ — der Arbeitsplan eines Zugs (23.12.; rein, client-sicher) ─────────────────────────────────
// Wunsch des Inhabers (23.12.): „am Anfang will ich alles sehen, was er macht und baut … er soll alle Sachen gleichzeitig öffnen, bearbeiten und zeigen,
// was er macht. Ich finde die Ansicht von Claude ganz gut — ich will verstehen, woran er arbeitet, damit ich es bewerten kann.“
//
// Kein neuer Bestand, kein neues Ereignis auf der Leitung: der Plan entsteht im Browser aus den Ereignissen, die der Strom von /api/kimmi ohnehin schickt
// (`werkzeug` mit Name + Stand, `buehne` mit Titel + Adresse, `text`) und am Ende aus der Antwort (`ran`, Karten des Zugs). Nach dem Neuladen rechnet ihn
// `planAusLauf` aus den gespeicherten Werkzeug-Läufen des Threads (Name, ok, als Karte) — dieselbe Ablage wie bisher, je Person.
//
// Leitplanke (Wächter tests/manni-arbeit-ansicht.test.ts): ein Schritt trägt NUR Text aus festen Stellen — `werkzeugWort` (lib/manni/werkzeug-worte.ts),
// die festen Sätze unten, den Titel einer geöffneten Ansicht (kommt vom Server aus den Lesern der Bühne, Art.-18-sicher) und das Bild eines Ablaufs
// (`prozessBildAus`, nur feste Knotentexte). Nie Eingaben eines Werkzeugs, nie Ergebnisse, nie Text Dritter, nie Antworttext des Modells.

import { werkzeugWort } from './werkzeug-worte';
import type { ProzessBild } from './arbeit-prozess';

export type PlanStand = 'wartet' | 'laeuft' | 'fertig' | 'gescheitert' | 'karte';
/** Was ein Schritt tut — bestimmt das Etikett und den Satz „was ist passiert“. */
export type PlanArt = 'verstehen' | 'liest' | 'oeffnet' | 'gibt' | 'bearbeitet' | 'antwort';

export interface PlanAnsicht { titel: string; href: string }

export interface PlanSchritt {
  /** Laufende Nummer im Plan, ab 1 — dieselbe Nummer trägt das Fenster auf der Bühne. */
  nr: number;
  art: PlanArt;
  /** Werkzeug-Name (nur für die Zuordnung, nie angezeigt). */
  werkzeug?: string;
  text: string;
  stand: PlanStand;
  /** Zeitpunkte in ms (nur im laufenden Zug gemessen; nach dem Neuladen unbekannt). */
  start?: number;
  ende?: number;
  /** Ansichten, die dieser Schritt auf der Bühne geöffnet hat. */
  ansichten?: PlanAnsicht[];
  /** Karte, die dieser Schritt vorbereitet hat (Kennung aus dem Stapel) und ihr Titel aus der Anzeige der Karte. */
  karte?: { id: string; titel: string };
  /** Bild des Ablaufs, den dieser Schritt baut. */
  prozess?: ProzessBild;
}

export interface ArbeitsPlan {
  /** Kennung des Zugs (= Kennung der Antwort im Dock) — verbindet Schritte mit Fenstern der Bühne. */
  lauf: string;
  schritte: PlanSchritt[];
  /** Der Zug ist zu Ende (Antwort da, gescheitert oder angehalten). */
  zu: boolean;
}

export const PLAN_TEXT = {
  verstehen: 'versteht deine Anfrage',
  antwort: 'schreibt die Antwort',
} as const;

/** Werkzeuge, die nur lesen bzw. nachsehen (Muster am Namen, rein). Alles andere bearbeitet oder bereitet vor. */
const LIEST = /(_lage|_lesen|_stand|_suche|_suchen|^suche_|^lies_|_akte$|_ansehen|^frag_|^fruehere_|^pipeline$|^kennzahlen$|^prognose$|^funde|_index$|^was_haengt$|^durchsicht$|^hoi$|^morgen$|^abend$|^heads_lage$|_woche$|^antworten_woche$|^einwaende_haeufig$|^lead_fit$|^deals_in_gefahr$|_muster$|^plan_pruefen$|^datei_eingang$|^visitenkarte_lesen$|^freie_zeit$|^termin_brief$|^einwand_antwort$|^selbstbild$|^gesundheit$|^datenqualitaet$|^loeschfristen$|^konsolidierung$|^markttraktion$|^tagesstart$|^tageslauf$)/;
const OEFFNET = new Set(['ansicht_zeigen', 'extern_oeffnen', 'open_agent', 'rueckfrage_stellen']);
const GIBT = new Set(['an_head', 'head_fragen', 'run_agent', 'starte_auftraege', 'uebergeben']);

/** Die Art eines Werkzeug-Schritts (rein). */
export function artVon(werkzeug: string): PlanArt {
  if (OEFFNET.has(werkzeug)) return 'oeffnet';
  if (GIBT.has(werkzeug)) return 'gibt';
  if (werkzeug === 'bereich_anfordern') return 'liest';
  return LIEST.test(werkzeug) ? 'liest' : 'bearbeitet';
}

export const ART_ETIKETT: Readonly<Record<PlanArt, string>> = {
  verstehen: 'denkt',
  liest: 'liest',
  oeffnet: 'öffnet',
  gibt: 'gibt weiter',
  bearbeitet: 'bereitet vor',
  antwort: 'antwortet',
};

export const STAND_TEXT: Readonly<Record<PlanStand, string>> = {
  wartet: 'wartet',
  laeuft: 'läuft',
  fertig: 'fertig',
  gescheitert: 'ging nicht',
  karte: 'wartet auf dein Ja',
};

/** Was an einem Schritt passiert ist — EIN fester Satz je Art und Stand (rein). */
export function schrittWirkung(s: Pick<PlanSchritt, 'art' | 'stand'>): string {
  if (s.stand === 'wartet') return 'Kommt nach den Schritten davor.';
  if (s.stand === 'laeuft') return s.art === 'antwort' ? 'Die Antwort entsteht gerade.' : 'Läuft gerade.';
  if (s.stand === 'gescheitert') return 'Ging nicht — warum, steht in der Antwort. Nichts wurde geändert.';
  if (s.stand === 'karte') return 'Als Karte vorbereitet — es wirkt erst nach deinem Ja.';
  switch (s.art) {
    case 'verstehen': return 'Anfrage gelesen und die passenden Werkzeuge gewählt.';
    case 'liest': return 'Nur gelesen — nichts geändert.';
    case 'oeffnet': return 'Ansicht geöffnet — nur gezeigt, nichts geändert.';
    case 'gibt': return 'An einen Head oder Agenten gegeben — sein Ergebnis kommt als Bericht bzw. Karte.';
    case 'bearbeitet': return 'Ausgeführt — was sich geändert hat, steht in der Antwort und im Protokoll der Freigaben.';
    case 'antwort': return 'Antwort geschrieben.';
  }
}

const schrittText = (werkzeug: string): string => werkzeugWort(werkzeug);

/** Ein neuer Plan beim Absenden: „versteht deine Anfrage“ läuft, „schreibt die Antwort“ wartet (rein). */
export function planStart(lauf: string, jetzt: number): ArbeitsPlan {
  return {
    lauf, zu: false,
    schritte: [
      { nr: 1, art: 'verstehen', text: PLAN_TEXT.verstehen, stand: 'laeuft', start: jetzt },
      { nr: 2, art: 'antwort', text: PLAN_TEXT.antwort, stand: 'wartet' },
    ],
  };
}

const nummerieren = (s: PlanSchritt[]): PlanSchritt[] => s.map((x, i) => (x.nr === i + 1 ? x : { ...x, nr: i + 1 }));
const verstandenBis = (s: PlanSchritt[], jetzt: number): PlanSchritt[] =>
  s.map(x => (x.art === 'verstehen' && x.stand === 'laeuft' ? { ...x, stand: 'fertig' as const, ende: jetzt } : x));

export type PlanEreignis =
  | { art: 'werkzeug'; name: string; status: 'laeuft' | 'fertig' | 'fehler' | 'vorgeschlagen' }
  | { art: 'text' }
  | { art: 'buehne'; titel: string; href: string };

/**
 * Ein Ereignis des Stroms in den Plan (rein). Werkzeuge landen VOR „schreibt die Antwort“ in der Reihenfolge ihres Starts; ein fertiger Stand trifft
 * den jüngsten laufenden Schritt desselben Werkzeugs (parallele Läufe gleichen Namens bleiben getrennt). Text → die Antwort läuft, sobald kein Werkzeug
 * mehr läuft. Eine Ansicht hängt am jüngsten Öffnen-Schritt (sonst am jüngsten Schritt überhaupt).
 */
export function planNach(p: ArbeitsPlan, e: PlanEreignis, jetzt: number): ArbeitsPlan {
  if (p.zu) return p;
  let s = verstandenBis(p.schritte, jetzt);
  if (e.art === 'werkzeug') {
    if (e.status === 'laeuft') {
      const neu: PlanSchritt = { nr: 0, art: artVon(e.name), werkzeug: e.name, text: schrittText(e.name), stand: 'laeuft', start: jetzt };
      const ai = s.findIndex(x => x.art === 'antwort');
      s = ai < 0 ? [...s, neu] : [...s.slice(0, ai), neu, ...s.slice(ai)];
      // Läuft wieder ein Werkzeug, wartet die Antwort (auch wenn schon ein Satz dastand).
      s = s.map(x => (x.art === 'antwort' && x.stand === 'laeuft' ? { ...x, stand: 'wartet' as const } : x));
    } else {
      const stand: PlanStand = e.status === 'fertig' ? 'fertig' : e.status === 'fehler' ? 'gescheitert' : 'karte';
      const i = s.map(x => x.werkzeug === e.name && x.stand === 'laeuft').lastIndexOf(true);
      if (i >= 0) s = s.map((x, j) => (j === i ? { ...x, stand, ende: jetzt } : x));
      else {
        // Ein Stand ohne Start (z. B. Rückfall ohne Strom): als eigener, schon erledigter Schritt.
        const ai = s.findIndex(x => x.art === 'antwort');
        const neu: PlanSchritt = { nr: 0, art: artVon(e.name), werkzeug: e.name, text: schrittText(e.name), stand, ende: jetzt };
        s = ai < 0 ? [...s, neu] : [...s.slice(0, ai), neu, ...s.slice(ai)];
      }
    }
  } else if (e.art === 'text') {
    if (!s.some(x => x.stand === 'laeuft' && x.art !== 'antwort')) {
      s = s.map(x => (x.art === 'antwort' && x.stand === 'wartet' ? { ...x, stand: 'laeuft' as const, start: x.start ?? jetzt } : x));
    }
  } else {
    const ansicht = { titel: e.titel.slice(0, 120), href: e.href };
    let i = s.map(x => x.art === 'oeffnet').lastIndexOf(true);
    if (i < 0) i = s.map(x => x.art !== 'antwort' && x.art !== 'verstehen').lastIndexOf(true);
    if (i >= 0 && !(s[i].ansichten ?? []).some(a => a.href === ansicht.href)) {
      s = s.map((x, j) => (j === i ? { ...x, ansichten: [...(x.ansichten ?? []), ansicht].slice(0, 8) } : x));
    }
  }
  return { ...p, schritte: nummerieren(s) };
}

/** Die Nummer des Schritts, der eine Ansicht geöffnet hat (rein) — für die Marke am Fenster. */
export function schrittZurAnsicht(p: ArbeitsPlan, href: string): number | null {
  const s = p.schritte.find(x => (x.ansichten ?? []).some(a => a.href === href));
  return s ? s.nr : null;
}

/** Eine Karte (aus dem Stapel dieses Zugs) an den Schritt hängen, der sie vorbereitet hat (rein). Ohne passenden Schritt bleibt der Plan. */
export function planKarte(p: ArbeitsPlan, k: { id: string; titel: string; werkzeug?: string; prozess?: ProzessBild | null }): ArbeitsPlan {
  if (p.schritte.some(x => x.karte?.id === k.id)) return p;
  const passt = (x: PlanSchritt) => x.art !== 'verstehen' && x.art !== 'antwort' && !x.karte && (x.stand === 'karte' || x.stand === 'laeuft' || x.stand === 'fertig');
  // Zuerst ein Schritt desselben Werkzeugs, der „als Karte“ endete, dann derselbe Name überhaupt, dann irgendein Schritt „als Karte“.
  let i = k.werkzeug ? p.schritte.findIndex(x => passt(x) && x.werkzeug === k.werkzeug && x.stand === 'karte') : -1;
  if (i < 0 && k.werkzeug) i = p.schritte.findIndex(x => passt(x) && x.werkzeug === k.werkzeug);
  if (i < 0) i = p.schritte.findIndex(x => passt(x) && x.stand === 'karte');
  if (i < 0) return p;
  const titel = k.titel.slice(0, 160);
  return { ...p, schritte: p.schritte.map((x, j) => (j === i ? { ...x, karte: { id: k.id, titel }, ...(k.prozess ? { prozess: k.prozess } : {}) } : x)) };
}

/** Der Zug ist zu Ende: was noch lief, ist fertig (bzw. gescheitert, wenn der Zug nicht ankam) (rein). */
export function planZu(p: ArbeitsPlan, jetzt: number, ok = true): ArbeitsPlan {
  return {
    ...p, zu: true,
    schritte: p.schritte.map(x => {
      if (x.stand === 'laeuft' || (x.art === 'antwort' && x.stand === 'wartet')) return { ...x, stand: ok ? 'fertig' as const : 'gescheitert' as const, ende: jetzt };
      return x;
    }),
  };
}

/** Der Plan einer gespeicherten Antwort (nach dem Neuladen) — aus den Werkzeug-Läufen des Threads (rein). */
export function planAusLauf(lauf: string, ran: readonly { agent: string; ok: boolean; gestapelt?: boolean }[]): ArbeitsPlan {
  const werkzeuge: PlanSchritt[] = ran.filter(r => r && typeof r.agent === 'string').map((r, i) => ({
    nr: i + 2, art: artVon(r.agent), werkzeug: r.agent, text: schrittText(r.agent), stand: r.gestapelt ? 'karte' as const : r.ok ? 'fertig' as const : 'gescheitert' as const,
  }));
  return {
    lauf, zu: true,
    schritte: nummerieren([
      { nr: 1, art: 'verstehen', text: PLAN_TEXT.verstehen, stand: 'fertig' },
      ...werkzeuge,
      { nr: 0, art: 'antwort', text: PLAN_TEXT.antwort, stand: 'fertig' },
    ]),
  };
}

/** Die Lage in einer Zeile (rein): „Schritt 3 von 5 · liest die Pipeline“ bzw. „2 Schritte laufen gleichzeitig“. */
export function planLage(p: ArbeitsPlan): { aktuell: PlanSchritt | null; laufen: number; durch: number; gesamt: number; satz: string } {
  const gesamt = p.schritte.length;
  const durch = p.schritte.filter(x => x.stand === 'fertig' || x.stand === 'karte' || x.stand === 'gescheitert').length;
  const laufend = p.schritte.filter(x => x.stand === 'laeuft');
  const aktuell = laufend.at(-1) ?? null;
  if (p.zu) return { aktuell: null, laufen: 0, durch, gesamt, satz: `${gesamt} ${gesamt === 1 ? 'Schritt' : 'Schritte'} erledigt` };
  if (laufend.length >= 2) return { aktuell, laufen: laufend.length, durch, gesamt, satz: `${laufend.length} Schritte laufen gleichzeitig · ${durch} von ${gesamt} fertig` };
  const nr = aktuell ? aktuell.nr : Math.min(gesamt, durch + 1);
  return { aktuell, laufen: laufend.length, durch, gesamt, satz: `Schritt ${nr} von ${gesamt}${aktuell ? ` · ${aktuell.text}` : ''}` };
}

/** Dauer in Worten („0,4 s“, „12 s“) — oder leer, wenn unbekannt (rein). */
export function dauerText(s: Pick<PlanSchritt, 'start' | 'ende'>): string {
  if (typeof s.start !== 'number' || typeof s.ende !== 'number' || s.ende < s.start) return '';
  const ms = s.ende - s.start;
  if (ms < 10_000) return `${(Math.round(ms / 100) / 10).toLocaleString('de-DE')} s`;
  return `${Math.round(ms / 1000)} s`;
}

export interface PlanBilanz {
  gelesen: number;
  geoeffnet: (PlanAnsicht & { nr: number })[];
  karten: { id: string; titel: string; nr: number }[];
  /** Schritte, die als Karte endeten, deren Karte aber (noch) nicht zugeordnet ist. */
  kartenOhneZuordnung: number;
  bearbeitet: number;
  weitergegeben: number;
  gescheitert: number;
  ablaeufe: number;
  /** Der kurze Satz „Das habe ich gemacht“ — nur Zahlen und feste Wörter. */
  satz: string;
}

/** „Das habe ich gemacht“ (rein): was gelesen, geöffnet, vorbereitet, weitergegeben wurde und was nicht ging. */
export function planBilanz(p: ArbeitsPlan): PlanBilanz {
  const w = p.schritte.filter(x => x.art !== 'verstehen' && x.art !== 'antwort');
  const geoeffnet = w.flatMap(x => (x.ansichten ?? []).map(a => ({ ...a, nr: x.nr })));
  const karten = w.filter(x => x.karte).map(x => ({ id: x.karte!.id, titel: x.karte!.titel, nr: x.nr }));
  const b = {
    gelesen: w.filter(x => x.art === 'liest' && x.stand === 'fertig').length,
    geoeffnet,
    karten,
    kartenOhneZuordnung: w.filter(x => x.stand === 'karte' && !x.karte).length,
    bearbeitet: w.filter(x => x.art === 'bearbeitet' && x.stand === 'fertig').length,
    weitergegeben: w.filter(x => x.art === 'gibt' && x.stand === 'fertig').length,
    gescheitert: w.filter(x => x.stand === 'gescheitert').length,
    ablaeufe: w.filter(x => x.prozess).length,
  };
  const teile: string[] = [];
  if (b.gelesen) teile.push(`${b.gelesen}× gelesen`);
  if (geoeffnet.length) teile.push(`${geoeffnet.length} ${geoeffnet.length === 1 ? 'Ansicht' : 'Ansichten'} geöffnet`);
  const kn = karten.length + b.kartenOhneZuordnung;
  if (kn) teile.push(`${kn} ${kn === 1 ? 'Karte wartet' : 'Karten warten'} auf dein Ja`);
  if (b.ablaeufe) teile.push(`${b.ablaeufe} ${b.ablaeufe === 1 ? 'Ablauf' : 'Abläufe'} gebaut`);
  if (b.bearbeitet) teile.push(`${b.bearbeitet}× ausgeführt`);
  if (b.weitergegeben) teile.push(`${b.weitergegeben}× weitergegeben`);
  if (b.gescheitert) teile.push(`${b.gescheitert} ging nicht`);
  return { ...b, satz: teile.length ? teile.join(' · ') : 'Nur aus dem Gespräch geantwortet — nichts gelesen, nichts geändert.' };
}
