// ─── Manni lernt aus Rückmeldungen · Wochen-Rückblick (22.12., MANNI_5X_PLAN.md › A6 „Eigenes Gedächtnis“) — rein, getestet ────────────────
// Ziel: Manni wird mit der Zeit besser — nachvollziehbar und ohne heimliche Wirkung. Drei Quellen, alle ohne Modell gerechnet:
//   1. Karten im Freigabe-Stapel, die die Person entschieden hat (freigegeben · abgelehnt · fehlgeschlagen) mit Grund — je Kartenart.
//   2. Daumen an Mannis Antworten (lib/manni/antwort-gruende.ts) — dazu MERKMALE der bewerteten Antwort (Länge, Vorrede, Liste, Rückfrage),
//      nie ihr Text: „welche Formulierungen Daumen runter bekommen“ als Zahlen.
//   3. „Warum?“-Klicks unter einer Antwort (Marke `warumAm` an der Nachricht, Aktion `warum` der Thread-Route) — wer oft nachfragt, will die
//      Begründung gleich mitgeliefert haben.
// Ergebnis: (a) EINE Zusammenfassung „Was ich gelernt habe“ je Person, Bereich und ISO-Woche — NUR als Vorschlag in `_inbox/` (lib/brain/inbox.ts
// `vorschlagAblegen`, Vertraulichkeit `privat-<person>`), nie direkt in Regeln oder Lernsätze; (b) der Wochen-Rückblick „Was hat Manni gemacht“
// (Werkzeug `manni_woche`, nur Zahlen). Eigene Freitext-Gründe der Person erscheinen NUR in ihrer eigenen Zusammenfassung (nie im Werkzeug, nie bei
// einer anderen Person) und nur ohne persönliche Daten (`privatFund`). Gelesen wird in lernen-woche-server.ts — immer EINE Person, EIN Bereich.

import { ABLEHNGRUENDE } from '@/lib/heads/lernen';
import { ANTWORT_GRUENDE } from './antwort-gruende';
import { privatFund } from './brain-auftraege';
import { isoWoche, montagVon, tagPlus } from '@/lib/zeit/kalender-kern';
import { tagVon } from '@/lib/zeit';

export type LernBereich = 'privat' | 'business';
export const BEREICH_NAME: Readonly<Record<LernBereich, string>> = { business: 'Business', privat: 'Privat' };

/** Grenzen der Zusammenfassung — darüber wird gezählt, nie still weggelassen. */
export const LERNEN_GRENZEN = { arten: 8, eigeneGruende: 3, eigenerGrundZeichen: 120, hinweise: 6 } as const;

// ── Fenster ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Ein Zeitfenster aus Berliner Tagen: `von` einschließlich, `bis` ausschließlich. */
export interface Fenster { von: string; bis: string; name: string }

/** Die ISO-Woche VOR der Woche von `heute` (Mo–So) — das Fenster der wöchentlichen Zusammenfassung. Rein. */
export function vorigeWoche(heute: string): Fenster & { kw: number; jahr: number } {
  const von = tagPlus(montagVon(heute), -7);
  const { kw, jahr } = isoWoche(von);
  return { von, bis: tagPlus(von, 7), kw, jahr, name: `KW ${kw}/${jahr}` };
}

/** Die letzten sieben Tage bis einschließlich heute — das Fenster des Rückblicks im Gespräch. Rein. */
export function letzteSiebenTage(heute: string): Fenster {
  return { von: tagPlus(heute, -6), bis: tagPlus(heute, 1), name: 'die letzten 7 Tage' };
}

export const imFenster = (iso: string | undefined, f: Pick<Fenster, 'von' | 'bis'>): boolean => {
  if (!iso) return false;
  const t = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? iso : tagVon(iso);
  return t >= f.von && t < f.bis;
};

// ── Eingaben ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Eine entschiedene Karte — nur, was die Rechnung braucht (keine Titel, keine Eingabe-Werte). */
export interface KarteEntschieden { art: string; status: 'freigegeben' | 'abgelehnt' | 'fehlgeschlagen'; grund?: string; am: string }
/** Ein Daumen mit den Merkmalen der bewerteten Antwort (der Text selbst bleibt auf dem Server). */
export interface DaumenEintrag { wert: 'hoch' | 'runter'; grund?: string; am: string; merkmale: AntwortMerkmale }
export interface WarumEintrag { am: string; werkzeuge: string[] }
export interface LaufEintrag { status: string; start: string }

export interface WocheDaten {
  karten: KarteEntschieden[];
  daumen: DaumenEintrag[];
  warum: WarumEintrag[];
  /** null = nicht lesbar (Rückblick sagt das offen). */
  laeufe: LaufEintrag[] | null;
  /** Neue Merksätze der Person in diesem Bereich. */
  merksaetzeNeu: number;
  /** Gesparte Minuten — heute nirgends gemessen (null); der Rückblick sagt das offen statt eine Zahl zu erfinden. */
  gesparteMinuten: number | null;
}

/** Kartenart eines Vorschlags (rein): CRM nach Vorschlags-Art, Aktionen nach Aktion, sonst das Werkzeug. Nur Kennungs-Zeichen, sonst „sonstiges“. */
export function kartenArtVon(v: { werkzeug: string; bezug?: { art: string }; eingabe?: Record<string, unknown> }): string {
  const sauber = (s: unknown) => (typeof s === 'string' && /^[a-z][a-z0-9_-]{0,39}$/.test(s) ? s : null);
  const w = sauber(v.werkzeug) ?? 'sonstiges';
  if (v.bezug?.art === 'crm' && sauber(v.eingabe?.art)) return `crm · ${sauber(v.eingabe?.art)}`;
  if (w === 'aktion_vorbereiten' && sauber(v.eingabe?.aktion)) return `aktion · ${sauber(v.eingabe?.aktion)}`;
  return w;
}

/** Ein Grund in eine feste Klasse (rein): bekannte Gründe der Heads/Antworten → ihr Etikett, leer → „ohne Grund“, sonst „eigener Grund“. */
export function grundKlasse(grund: string | undefined): string {
  const g = (grund ?? '').trim();
  if (!g) return 'ohne Grund';
  const klein = g.toLowerCase();
  const bekannt = [...ABLEHNGRUENDE, ...ANTWORT_GRUENDE].find(x => x.id === g || x.label.toLowerCase() === klein);
  return bekannt ? bekannt.label : 'eigener Grund';
}

// ── Merkmale einer Antwort (nie ihr Text) ──────────────────────────────────────────────────────────────────────────────

export interface AntwortMerkmale { woerter: number; vorrede: boolean; liste: boolean; rueckfrage: boolean }
const VORREDE = /^\s*(gerne?|klar|natürlich|natuerlich|super|okay|ok|gute frage|selbstverständlich|selbstverstaendlich|absolut|sehr gern|alles klar)\b/i;
/** Merkmale (rein): Wörter, beginnt mit Vorrede, enthält eine Liste, endet mit Rückfrage. */
export function antwortMerkmale(text: string): AntwortMerkmale {
  const t = String(text ?? '');
  return {
    woerter: t.split(/\s+/).filter(Boolean).length,
    vorrede: VORREDE.test(t),
    liste: /(^|\n)\s*([-*•]|\d+[.)])\s+\S/.test(t),
    rueckfrage: /\?\s*$/.test(t.trim()),
  };
}

// ── Lernen ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Gelernt {
  karten: { freigegeben: number; abgelehnt: number; fehlgeschlagen: number };
  /** Je Kartenart, die am häufigsten Entschiedenen zuerst (≤ `LERNEN_GRENZEN.arten`, Rest in `artenMehr`). */
  jeArt: { art: string; freigegeben: number; abgelehnt: number; quote: number | null; grund: string | null }[];
  artenMehr: number;
  gruende: { grund: string; anzahl: number }[];
  /** Eigene Worte der Person beim Ablehnen (nur ohne persönliche Daten, gekürzt mit „…“) — NUR für ihre eigene Zusammenfassung. */
  eigeneGruende: string[];
  daumen: { hoch: number; runter: number; gruende: { grund: string; anzahl: number }[] };
  /** Mittelwerte der Antworten je Daumen (null = keine). */
  merkmale: { hoch: MerkmalSchnitt | null; runter: MerkmalSchnitt | null };
  warum: { anzahl: number; werkzeuge: { werkzeug: string; anzahl: number }[] };
  hinweise: string[];
}
export interface MerkmalSchnitt { woerter: number; vorrede: number; liste: number; rueckfrage: number; anzahl: number }

const zaehle = <T,>(l: readonly T[], k: (x: T) => string) => {
  const m = new Map<string, number>();
  for (const x of l) m.set(k(x), (m.get(k(x)) ?? 0) + 1);
  return Array.from(m.entries()).map(([grund, anzahl]) => ({ grund, anzahl })).sort((a, b) => b.anzahl - a.anzahl || a.grund.localeCompare(b.grund));
};
function schnitt(l: readonly AntwortMerkmale[]): MerkmalSchnitt | null {
  if (!l.length) return null;
  const n = l.length;
  return { woerter: Math.round(l.reduce((s, m) => s + m.woerter, 0) / n), vorrede: l.filter(m => m.vorrede).length, liste: l.filter(m => m.liste).length, rueckfrage: l.filter(m => m.rueckfrage).length, anzahl: n };
}
const eigenerGrund = (g: string): string | null => {
  const s = g.replace(/\s+/g, ' ').replace(/[<>]/g, ' ').trim();
  if (!s || privatFund(s).length) return null;
  return s.length > LERNEN_GRENZEN.eigenerGrundZeichen ? `${s.slice(0, LERNEN_GRENZEN.eigenerGrundZeichen - 1).trimEnd()}…` : s;
};

/** Was sich aus den Rückmeldungen ablesen lässt (rein). */
export function lernenAus(d: Pick<WocheDaten, 'karten' | 'daumen' | 'warum'>): Gelernt {
  const karten = {
    freigegeben: d.karten.filter(k => k.status === 'freigegeben').length,
    abgelehnt: d.karten.filter(k => k.status === 'abgelehnt').length,
    fehlgeschlagen: d.karten.filter(k => k.status === 'fehlgeschlagen').length,
  };
  const arten = Array.from(new Set(d.karten.map(k => k.art)));
  const jeArtAlle = arten.map(art => {
    const l = d.karten.filter(k => k.art === art);
    const ab = l.filter(k => k.status === 'abgelehnt');
    const frei = l.filter(k => k.status === 'freigegeben').length;
    const top = zaehle(ab, k => grundKlasse(k.grund))[0];
    return { art, freigegeben: frei, abgelehnt: ab.length, quote: frei + ab.length >= 3 ? Math.round((frei / (frei + ab.length)) * 100) : null, grund: top ? top.grund : null };
  }).sort((a, b) => (b.freigegeben + b.abgelehnt) - (a.freigegeben + a.abgelehnt) || a.art.localeCompare(b.art));
  const abgelehnt = d.karten.filter(k => k.status === 'abgelehnt');
  const gruende = zaehle(abgelehnt, k => grundKlasse(k.grund));
  const eigeneGruende = Array.from(new Set(abgelehnt.filter(k => grundKlasse(k.grund) === 'eigener Grund').map(k => eigenerGrund(k.grund ?? '')).filter((x): x is string => !!x))).slice(0, LERNEN_GRENZEN.eigeneGruende);
  const hoch = d.daumen.filter(x => x.wert === 'hoch');
  const runter = d.daumen.filter(x => x.wert === 'runter');
  const daumenGruende = zaehle(runter.filter(x => x.grund), x => grundKlasse(x.grund));
  const merkmale = { hoch: schnitt(hoch.map(x => x.merkmale)), runter: schnitt(runter.map(x => x.merkmale)) };
  const warumWerkzeuge = zaehle(d.warum.flatMap(w => w.werkzeuge.length ? w.werkzeuge : ['(ohne Werkzeug)']), w => w).map(x => ({ werkzeug: x.grund, anzahl: x.anzahl }));

  const hinweise: string[] = [];
  const zahl = (g: string) => gruende.find(x => x.grund === g)?.anzahl ?? 0;
  const label = (id: string) => [...ABLEHNGRUENDE, ...ANTWORT_GRUENDE].find(x => x.id === id)?.label ?? id;
  for (const a of jeArtAlle) {
    if (a.abgelehnt >= 2 && a.abgelehnt > a.freigegeben) hinweise.push(`Karten „${a.art}“ wurden öfter abgelehnt als freigegeben (${a.abgelehnt} von ${a.abgelehnt + a.freigegeben})${a.grund ? ` — meist „${a.grund}“` : ''}: seltener und nur mit klarem Anlass vorschlagen.`);
  }
  if (zahl(label('erledigt')) >= 2) hinweise.push('Mehrfach „schon erledigt“: vor einer Karte den Verlauf prüfen (letzte Aktivität, offene Karten).');
  if (zahl(label('zeitpunkt')) >= 2) hinweise.push('Mehrfach „falscher Zeitpunkt“: Karten an Termine und den Arbeitsrahmen binden statt sofort vorschlagen.');
  if (zahl(label('ton')) >= 2) hinweise.push('Entwürfe passten öfter nicht im Ton: kürzer, persönlicher, konkreter Bezug, keine Floskeln.');
  if (zahl(label('vage')) >= 2) hinweise.push('Mehrfach „zu vage“: jede Karte mit konkretem nächsten Schritt und Datum.');
  const dg = (id: string) => daumenGruende.find(x => x.grund === label(id))?.anzahl ?? 0;
  if (dg('a-lang') >= 1 || (merkmale.runter && merkmale.hoch && merkmale.runter.anzahl >= 2 && merkmale.runter.woerter > merkmale.hoch.woerter * 1.5)) {
    hinweise.push(`Antworten mit Daumen runter waren länger${merkmale.runter && merkmale.hoch ? ` (Ø ${merkmale.runter.woerter} statt ${merkmale.hoch.woerter} Wörter)` : ''}: Antwort zuerst, höchstens drei Sätze.`);
  }
  if (merkmale.runter && merkmale.runter.vorrede >= 2) hinweise.push(`${merkmale.runter.vorrede} Antworten mit Daumen runter begannen mit einer Vorrede („Gerne …“, „Klar …“): direkt mit der Antwort beginnen.`);
  if (dg('a-beleg') >= 1 || dg('a-falsch') >= 1) hinweise.push('Daumen runter wegen Belegen bzw. falscher Aussagen: jede Zahl mit Quelle, vorher im Bestand nachsehen.');
  if (dg('a-nicht-getan') >= 1) hinweise.push('„Nicht erledigt“: nur „erledigt“ sagen, wenn ein Werkzeug es bestätigt hat — sonst sagen, welche Karte wartet.');
  if (d.warum.length >= 3) hinweise.push(`${d.warum.length}× „Warum?“ geöffnet: die Begründung (Quelle, Werkzeug) gleich in einem Halbsatz mitliefern.`);

  return {
    karten, jeArt: jeArtAlle.slice(0, LERNEN_GRENZEN.arten), artenMehr: Math.max(0, jeArtAlle.length - LERNEN_GRENZEN.arten), gruende, eigeneGruende,
    daumen: { hoch: hoch.length, runter: runter.length, gruende: daumenGruende },
    merkmale, warum: { anzahl: d.warum.length, werkzeuge: warumWerkzeuge.slice(0, 5) },
    hinweise: hinweise.slice(0, LERNEN_GRENZEN.hinweise),
  };
}

/** Gibt es überhaupt etwas, woraus sich lernen lässt? Ohne Rückmeldung KEIN Vorschlag (nichts an leeren Wochen). */
export const hatRueckmeldung = (g: Gelernt): boolean =>
  g.karten.freigegeben + g.karten.abgelehnt + g.karten.fehlgeschlagen + g.daumen.hoch + g.daumen.runter + g.warum.anzahl > 0;

/** Titel des Vorschlags — EIN Vorschlag je Person, Bereich und Woche (die Kennung im Brain entsteht aus dem Titel). */
export const lernenTitel = (f: { kw: number; jahr: number }, bereich: LernBereich, person: string) => `Gelernt KW ${f.kw}/${f.jahr} · ${BEREICH_NAME[bereich]} · ${person}`;

/** Die Zusammenfassung als Markdown (rein). `eigeneGruende` nur hier — der Vorschlag ist privat für die Person. */
export function lernenText(g: Gelernt, f: Fenster, bereich: LernBereich): string {
  const z: string[] = [];
  z.push(`Was ich (Manni) aus euren Rückmeldungen im Bereich ${BEREICH_NAME[bereich]} gelernt habe — ${f.name} (${f.von} bis ${tagPlus(f.bis, -1)}). Gerechnet ohne KI.`);
  z.push('Nichts davon wirkt von selbst: Annehmen legt die Notiz ab. Einzelne Punkte als Lernsatz übernehmen: im Gespräch „Künftig: …“ sagen (Karte zum Ja).', '');
  z.push('## Karten', `- freigegeben ${g.karten.freigegeben} · abgelehnt ${g.karten.abgelehnt} · fehlgeschlagen ${g.karten.fehlgeschlagen}`);
  for (const a of g.jeArt) z.push(`- ${a.art}: ${a.freigegeben} freigegeben, ${a.abgelehnt} abgelehnt${a.quote !== null ? ` (${a.quote} % Ja)` : ''}${a.grund && a.abgelehnt ? ` — meist „${a.grund}“` : ''}`);
  if (g.artenMehr) z.push(`- +${g.artenMehr} weitere Kartenarten`);
  if (g.gruende.length) z.push(`- Ablehngründe: ${g.gruende.map(x => `${x.grund} ${x.anzahl}×`).join(' · ')}`);
  if (g.eigeneGruende.length) z.push(`- Deine Worte beim Ablehnen: ${g.eigeneGruende.map(x => `„${x}“`).join(' · ')}`);
  z.push('', '## Antworten', `- Daumen hoch ${g.daumen.hoch} · Daumen runter ${g.daumen.runter}`);
  if (g.daumen.gruende.length) z.push(`- Gründe: ${g.daumen.gruende.map(x => `${x.grund} ${x.anzahl}×`).join(' · ')}`);
  const m = (s: MerkmalSchnitt | null) => (s ? `Ø ${s.woerter} Wörter, ${s.vorrede} mit Vorrede, ${s.liste} mit Liste, ${s.rueckfrage} mit Rückfrage` : '—');
  if (g.merkmale.hoch || g.merkmale.runter) z.push(`- Formulierung bei Daumen hoch: ${m(g.merkmale.hoch)}`, `- Formulierung bei Daumen runter: ${m(g.merkmale.runter)}`);
  z.push(`- „Warum?“ geöffnet: ${g.warum.anzahl}×${g.warum.werkzeuge.length ? ` (meist nach ${g.warum.werkzeuge.slice(0, 3).map(x => `${x.werkzeug} ${x.anzahl}×`).join(', ')})` : ''}`);
  z.push('', '## Was ich daraus mache');
  if (g.hinweise.length) for (const h of g.hinweise) z.push(`- ${h}`);
  else z.push('- Keine klare Häufung — weiter wie bisher.');
  return z.join('\n');
}

// ── Wochen-Rückblick ────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Rueckblick {
  laeufe: { gesamt: number; fertig: number; fehler: number } | null;
  karten: Gelernt['karten'];
  daumen: { hoch: number; runter: number };
  warum: number;
  merksaetzeNeu: number;
  gesparteMinuten: number | null;
}

/** Was Manni im Fenster getan hat (rein) — nur Zahlen. */
export function rueckblickAus(d: WocheDaten): Rueckblick {
  const g = lernenAus(d);
  return {
    laeufe: d.laeufe ? { gesamt: d.laeufe.length, fertig: d.laeufe.filter(l => l.status === 'fertig').length, fehler: d.laeufe.filter(l => l.status === 'fehler').length } : null,
    karten: g.karten, daumen: { hoch: g.daumen.hoch, runter: g.daumen.runter }, warum: g.warum.anzahl, merksaetzeNeu: d.merksaetzeNeu, gesparteMinuten: d.gesparteMinuten,
  };
}

/** Der Rückblick als kurzer Text fürs Gespräch (rein, nur Zahlen und feste Wörter). */
export function rueckblickText(r: Rueckblick, f: Fenster, bereich: LernBereich): string {
  return [
    `Manni im Bereich ${BEREICH_NAME[bereich]}, ${f.name}:`,
    `- Hintergrund-Läufe: ${r.laeufe ? `${r.laeufe.gesamt} (${r.laeufe.fertig} fertig, ${r.laeufe.fehler} mit Fehler)` : 'nicht lesbar'}`,
    `- Karten entschieden: ${r.karten.freigegeben} freigegeben · ${r.karten.abgelehnt} abgelehnt · ${r.karten.fehlgeschlagen} fehlgeschlagen`,
    `- Rückmeldungen: Daumen hoch ${r.daumen.hoch} · Daumen runter ${r.daumen.runter} · „Warum?“ ${r.warum}×`,
    `- Neue Merksätze: ${r.merksaetzeNeu}`,
    `- Gesparte Minuten: ${r.gesparteMinuten === null ? 'noch nicht gemessen' : r.gesparteMinuten}`,
  ].join('\n');
}

/** Kurzfassung des Gelernten fürs Gespräch — OHNE eigene Freitext-Gründe (die stehen nur in der privaten Zusammenfassung). Rein. */
export function gelerntKurz(g: Gelernt): string {
  const teile = [`Rückmeldungen: ${g.karten.abgelehnt} Karten abgelehnt, ${g.daumen.runter}× Daumen runter, ${g.warum.anzahl}× „Warum?“.`];
  if (g.gruende.length) teile.push(`Häufigste Ablehngründe: ${g.gruende.slice(0, 3).map(x => `${x.grund} ${x.anzahl}×`).join(' · ')}.`);
  teile.push(g.hinweise.length ? `Daraus:\n${g.hinweise.map(h => `- ${h}`).join('\n')}` : 'Keine klare Häufung — weiter wie bisher.');
  return teile.join('\n');
}
