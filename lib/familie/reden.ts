// ─── Raum „Reden“ — Kommunikation zu zweit (30.11., KOMMUNIKATION_PLAN.md) — reine Regeln ─────────────────────────────────────────
// Ziel: ruhig miteinander reden können — einer nach dem anderen, mit Pause, wenn es zu viel wird. Client- UND serversicher, ohne Abhängigkeiten.
// Bestand `paar-reden--<haushalt>` (EINE Lese-/Schreibstelle lib/familie/reden-server.ts, Schreibregeln mit Stand in reden-schreiben.ts,
// Route /api/familie/reden). Was hier liegt:
//   • regeln          — eure Gesprächsregeln; eine Regel GILT erst, wenn alle im Haushalt zugestimmt haben (gleiche Macht).
//   • redezeit        — ein festes Fenster je Woche für Schweres (gilt, wenn alle zugestimmt haben).
//   • anfragen        — „Ich möchte über … reden“ statt Überfall: Thema, leicht/schwer, die andere Person sagt jetzt · Zeit · Redezeit.
//   • pausen          — der Stopp-Knopf („ich bin überflutet“): 20–60 Min. Pause, Rückkehr fest, höchstens 24 h (Gottman, Faustregel).
//   • runden          — eine moderierte Runde nach Sprecher-Zuhörer (PREP/EPL): einer hat das Wort, der andere fasst zusammen, Wechsel;
//                       am Ende „was nehme ich mit“ und Vereinbarungen, die erst gelten, wenn beide sie freigeben.
//   • vereinbarungen  — was ihr gemeinsam freigegeben habt (aus Runden oder von Hand).
// Leitplanken (reports/Erfolgreiche Paarbeziehungen und Paar Apps.md › Zuhören): kein Score, kein Zähler, wer öfter pausiert/anfragt, kein
// Urteil wer recht hat, keine Suche in alten Runden, Glocke ohne Inhalt. Nichts Persönliches im Code — Namen kommen aus den Konten.

// ── Formen ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface Regel { id: string; text: string; von: string; am: string; zustimmung: string[]; geaendertAm?: string }
export interface Redezeit { tag: number; uhr: string; minuten: number; von: string; am: string; zustimmung: string[] }
export type Schwere = 'leicht' | 'schwer';
export type AnfrageAntwort = { art: 'jetzt' | 'zeit' | 'redezeit'; am: string; wann?: string };
export interface Anfrage {
  id: string; von: string; an: string; am: string; thema: string; schwere: Schwere;
  /** Wunschzeit der fragenden Person (Berliner Wandzeit `JJJJ-MM-TTTHH:MM`), optional. */
  wann?: string;
  antwort?: AnfrageAntwort;
  erledigtAm?: string;
}
export interface Pause { id: string; von: string; am: string; minuten: number; /** Rückkehr (ISO-Zeitpunkt), höchstens 24 h nach `am`. */ zurueck: string; runde?: string; beendetAm?: string }
export type RundenPhase = 'bereit' | 'laeuft' | 'abschluss' | 'fertig' | 'abgebrochen';
export type Schritt = 'sprechen' | 'zusammenfassen';
export interface Mitnehmen { person: string; text: string; am: string }
export type VorschlagArt = 'vereinbarung' | 'nachfrage' | 'wertschaetzung';
export interface Vorschlag { id: string; art: VorschlagArt; text: string; von: string; am: string; freigabe: string[]; verworfenAm?: string }
export interface Runde {
  id: string; von: string; am: string; personen: string[]; thema?: string; anfrage?: string;
  /** Wer bereit ist (auf dem eigenen Gerät bestätigt: „nur wir zwei“). */
  bereit: { person: string; am: string }[];
  phase: RundenPhase;
  /** Sprecher-Zuhörer: wer das Wort hat und welcher Schritt läuft. */
  zug?: { sprecher: string; schritt: Schritt; seit: string; runde: number };
  /** Vorschlag für die Redezeit je Wortbeitrag (Minuten). */
  minutenJe: number;
  mitnehmen: Mitnehmen[];
  vorschlaege: Vorschlag[];
  endeAm?: string;
  /**
   * „Maki hört zu“ (R3): Zustimmung JE RUNDE auf dem eigenen Gerät (§ 201 StGB) — beide müssen zustimmen, jede Person kann jederzeit zurückziehen
   * (dann ist die Abschrift sofort weg). `laeuftBei` = das EINE Gerät, das gerade aufnimmt; `teile` zählt nur; `makiAm` = Vorschläge sind da.
   */
  aufnahme?: { zustimmung: string[]; laeuftBei?: string; teile: number; makiAm?: string };
}
export interface Vereinbarung { id: string; text: string; von: string; am: string; runde?: string; freigabe: string[] }
export interface PaarReden {
  regeln: Regel[]; redezeit?: Redezeit; anfragen: Anfrage[]; pausen: Pause[]; runden: Runde[]; vereinbarungen: Vereinbarung[];
}

export const LEER: PaarReden = { regeln: [], anfragen: [], pausen: [], runden: [], vereinbarungen: [] };

/** Grenzen — darüber 413, nie gekürzt. */
export const GRENZEN = {
  regel: 200, thema: 200, mitnehmen: 400, vorschlag: 300, vereinbarung: 300, liste: 5_000, regeln: 30,
  pauseMin: 20, pauseMax: 60, rueckkehrStunden: 24, minutenJe: [2, 10] as const,
} as const;
export const PAUSE_MINUTEN: readonly number[] = [20, 30, 45, 60];
export const MINUTEN_JE_VORGABE = 3;

/** Gesprächsregeln zum Übernehmen — formuliert als „wir“, keine Schuld, kein „du immer“. Ihr könnt jede ändern oder eigene schreiben. */
export const REGEL_VORSCHLAEGE: readonly string[] = [
  'Wir werden nicht laut. Wird es laut, nimmt einer von uns die Pause.',
  'Pause ist okay — wir kommen spätestens nach 24 Stunden zurück.',
  'Schwere Themen nicht zwischen Tür und Angel und nicht nach 22 Uhr.',
  'Ich spreche von mir („Ich fühle …“) statt „Du immer …“.',
  'Erst zuhören und zusammenfassen, dann antworten.',
  'Keine alten Geschichten als Munition — ein Thema pro Gespräch.',
  'Kein Handy, wenn wir reden.',
  'Am Ende sagt jeder, was er mitnimmt.',
];

/** Themen-Ideen, wenn nichts ansteht — leicht (verbinden) und schwer (klären). Rotiert je Woche. */
export const THEMEN_LEICHT: readonly string[] = [
  'Was war diese Woche dein schönster Moment mit mir?',
  'Worauf freust du dich gerade?',
  'Was hat dich diese Woche gestresst — und was hätte dir geholfen?',
  'Wann hast du dich zuletzt richtig verstanden gefühlt?',
  'Was möchtest du als Nächstes mit mir erleben?',
  'Was schätzt du gerade an unserem Alltag?',
];
export const THEMEN_SCHWER: readonly string[] = [
  'Wie wir streiten — was uns hilft, ruhig zu bleiben.',
  'Wer trägt gerade was — fühlt sich die Last fair an?',
  'Zeit zu zweit — bekommen wir genug davon?',
  'Arbeit und Zuhause — wo verschwimmt die Grenze?',
  'Etwas, das mich verletzt hat und über das ich noch reden möchte.',
  'Was ich mir von dir wünsche, wenn es mir schlecht geht.',
];

/** Sanfter Einstieg (Gottman, Faustregel): drei Teile, aus denen der erste Satz wird — ohne Vorwurf, ohne „immer/nie“. */
export const EINSTIEG_TEILE = [
  { id: 'gefuehl', label: 'Ich fühle mich …', platzhalter: 'z. B. allein gelassen, gestresst, unsicher' },
  { id: 'anlass', label: '… wenn / weil …', platzhalter: 'z. B. abends noch Mails kommen' },
  { id: 'wunsch', label: 'und ich wünsche mir …', platzhalter: 'z. B. eine Stunde am Abend nur für uns' },
] as const;
export type EinstiegTeile = Record<(typeof EINSTIEG_TEILE)[number]['id'], string>;

/** Wörter, die einen Einstieg hart machen — nur als freundlicher Hinweis an die schreibende Person, nie gespeichert. */
const HART = [/\bimmer\b/i, /\bnie\b/i, /\bniemals\b/i, /\bständig\b/i, /\bdu bist\b/i, /\bwegen dir\b/i, /\bdeine schuld\b/i];
export function einstiegHinweise(text: string): string[] {
  const h: string[] = [];
  if (HART.slice(0, 4).some(r => r.test(text))) h.push('„immer“ und „nie“ klingen wie ein Urteil — vielleicht „in letzter Zeit“ oder „oft“?');
  if (HART.slice(4).some(r => r.test(text))) h.push('Beschreib, was passiert und wie es dir geht — nicht, wie die andere Person ist.');
  return h;
}
export function einstiegSatz(t: EinstiegTeile): string {
  const g = t.gefuehl.trim(), a = t.anlass.trim(), w = t.wunsch.trim();
  if (!g && !a && !w) return '';
  const teile = [g ? `Ich fühle mich ${g.replace(/^ich fühle mich\s*/i, '')}` : 'Mir ist etwas wichtig', a ? (/^(wenn|weil|wegen|dass|als)\b/i.test(a) ? a : `wenn ${a}`) : ''].filter(Boolean).join(', ');
  return `${teile}.${w ? ` Ich wünsche mir ${w.replace(/^ich wünsche mir\s*/i, '')}.` : ''}`.replace(/\.\./g, '.');
}

/** Die Schritte der Runde in einfachen Worten — für beide gleich (Maki urteilt nie). */
export const RUNDEN_TEXTE = {
  sprechen: 'Du hast das Wort. Sprich von dir, kurz und konkret. Die andere Person hört nur zu.',
  zuhoeren: 'Du hörst zu. Nicht unterbrechen, nicht verteidigen — gleich fasst du zusammen, was du gehört hast.',
  zusammenfassen: 'Du fasst zusammen: „Ich habe gehört, dass …“ — ohne zu bewerten.',
  bestaetigen: 'Hast du dich richtig verstanden gefühlt? Wenn ja: Wechsel. Wenn nicht: sag kurz, was fehlt.',
  abschluss: 'Jeder schreibt einen Satz: Was nehme ich aus dem Gespräch mit? Danach könnt ihr Vereinbarungen festhalten — sie gelten, wenn ihr beide sie freigebt.',
} as const;

export const BERATUNG_HINWEIS = 'Wenn ihr allein nicht weiterkommt: Paarberatung hilft nachweislich — zum Beispiel die Ehe-, Familien- und Lebensberatung (EFL) oder pro familia, oft kostenlos.';

// ── Säubern (Lesen) ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

const liste = <T,>(v: unknown, ok: (x: Record<string, unknown>) => boolean): T[] =>
  (Array.isArray(v) ? v.filter(x => x && typeof x === 'object' && ok(x as Record<string, unknown>)) as T[] : []);
const s = (v: unknown): v is string => typeof v === 'string';
const strs = (v: unknown) => (Array.isArray(v) ? (v as unknown[]).filter(s) : []);

export function redenSaeubern(roh: unknown): PaarReden {
  const r = (roh && typeof roh === 'object' ? roh : {}) as Record<string, unknown>;
  const z = r.redezeit as Record<string, unknown> | undefined;
  return {
    regeln: liste<Regel>(r.regeln, x => s(x.id) && s(x.text) && s(x.von)).map(x => ({ ...x, zustimmung: strs(x.zustimmung) })),
    ...(z && typeof z.tag === 'number' && s(z.uhr) && typeof z.minuten === 'number' && s(z.von)
      ? { redezeit: { ...(z as unknown as Redezeit), zustimmung: strs(z.zustimmung) } } : {}),
    anfragen: liste<Anfrage>(r.anfragen, x => s(x.id) && s(x.von) && s(x.an) && s(x.thema)),
    pausen: liste<Pause>(r.pausen, x => s(x.id) && s(x.von) && s(x.am) && s(x.zurueck)),
    runden: liste<Runde>(r.runden, x => s(x.id) && s(x.von) && Array.isArray(x.personen) && s(x.phase)).map(x => ({
      ...x, personen: strs(x.personen), bereit: liste(x.bereit, y => s(y.person)), mitnehmen: liste(x.mitnehmen, y => s(y.person) && s(y.text)),
      vorschlaege: liste<Vorschlag>(x.vorschlaege, y => s(y.id) && s(y.text)).map(y => ({ ...y, freigabe: strs(y.freigabe) })),
      minutenJe: typeof x.minutenJe === 'number' ? x.minutenJe : MINUTEN_JE_VORGABE,
      ...(x.aufnahme && typeof x.aufnahme === 'object' ? { aufnahme: {
        zustimmung: strs(x.aufnahme.zustimmung), teile: typeof x.aufnahme.teile === 'number' ? x.aufnahme.teile : 0,
        ...(s(x.aufnahme.laeuftBei) ? { laeuftBei: x.aufnahme.laeuftBei } : {}), ...(s(x.aufnahme.makiAm) ? { makiAm: x.aufnahme.makiAm } : {}),
      } } : {}),
    })),
    vereinbarungen: liste<Vereinbarung>(r.vereinbarungen, x => s(x.id) && s(x.text)).map(x => ({ ...x, freigabe: strs(x.freigabe) })),
  };
}

/**
 * Was eine Person sieht: Anfragen, Runden und Pausen nur, wenn sie beteiligt ist (in einem Haushalt mit Kindern sehen die Kinder nichts
 * aus dem Gespräch der Eltern); Regeln, Redezeit und Vereinbarungen sind gemeinsam.
 */
export function redenFuerPerson(g: PaarReden, person: string, personen: readonly string[]): PaarReden {
  if (!personen.includes(person)) return LEER;
  return {
    regeln: g.regeln, ...(g.redezeit ? { redezeit: g.redezeit } : {}),
    anfragen: g.anfragen.filter(a => a.von === person || a.an === person),
    pausen: g.pausen,
    runden: g.runden.filter(r => r.personen.includes(person)),
    vereinbarungen: g.vereinbarungen,
  };
}

// ── Gemeinsam gelten ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Gilt, wenn ALLE Personen des Haushalts zugestimmt haben (gleiche Macht — keiner allein setzt Regeln). */
export const giltFuer = (zustimmung: readonly string[], personen: readonly string[]) => personen.length > 0 && personen.every(p => zustimmung.includes(p));

// ── Zeit (Berliner Wandzeit) ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const WOCHENTAGE = ['Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag', 'Sonntag'] as const;
/** 1 = Montag … 7 = Sonntag für ein Datum `JJJJ-MM-TT`. */
export function wochentag(datum: string): number {
  const [y, m, d] = datum.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return w === 0 ? 7 : w;
}
function plusTage(datum: string, n: number): string {
  const [y, m, d] = datum.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
/** Nächster Termin der Redezeit ab heute (heute, wenn die Uhrzeit noch nicht vorbei ist). `jetztUhr` = Berliner „HH:MM“. */
export function naechsteRedezeit(z: Pick<Redezeit, 'tag' | 'uhr'>, heute: string, jetztUhr: string): string {
  const w = wochentag(heute);
  let n = (z.tag - w + 7) % 7;
  if (n === 0 && jetztUhr >= z.uhr) n = 7;
  return plusTage(heute, n);
}
export const UHR = /^([01]\d|2[0-3]):[0-5]\d$/;
export const WANDZEIT = /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/;

/** Die laufende Pause des Haushalts (die jüngste, nicht beendete, deren Rückkehr noch nicht 2 h vorbei ist). */
export function pauseAktiv(p: readonly Pause[], jetzt: string): Pause | null {
  const t = Date.parse(jetzt);
  return [...p].reverse().find(x => !x.beendetAm && Date.parse(x.zurueck) + 2 * 3600_000 > t) ?? null;
}

// ── Runde ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const rundeOffen = (r: Runde) => r.phase === 'bereit' || r.phase === 'laeuft' || r.phase === 'abschluss';
/** Die offene Runde einer Person (es gibt höchstens eine je Paar). */
export const offeneRunde = (g: PaarReden, person: string) => g.runden.find(r => rundeOffen(r) && r.personen.includes(person)) ?? null;
export const andere = (r: Pick<Runde, 'personen'>, person: string) => r.personen.find(p => p !== person) ?? person;

/** Was als Nächstes passiert — für die Oberfläche: wer tippt, und welcher Text gilt. Rein, für beide gleich gerechnet. */
export function rundeLage(r: Runde, person: string): { wer: string | null; schritt: 'bereit' | 'sprechen' | 'zuhoeren' | 'zusammenfassen' | 'bestaetigen' | 'abschluss' | 'ende' } {
  if (r.phase === 'bereit') return { wer: null, schritt: 'bereit' };
  if (r.phase === 'abschluss') return { wer: null, schritt: 'abschluss' };
  if (r.phase !== 'laeuft' || !r.zug) return { wer: null, schritt: 'ende' };
  const { sprecher, schritt } = r.zug;
  const zuhoerer = andere(r, sprecher);
  if (schritt === 'sprechen') return { wer: sprecher, schritt: person === sprecher ? 'sprechen' : 'zuhoeren' };
  return { wer: zuhoerer, schritt: person === zuhoerer ? 'zusammenfassen' : 'bestaetigen' };
}

// ── Themen vorschlagen (ohne Modell) ────────────────────────────────────────────────────────────────────────────────────────────

export interface ThemenVorschlag { text: string; schwere: Schwere; quelle: 'anfrage' | 'woche' | 'idee'; anfrage?: string }
/**
 * Was ansteht: offene Anfragen (zuerst die an mich), das Vorhaben aus dem Wochengespräch, dann je eine leichte und eine schwere Idee
 * der Woche (rotierend). Nie alte Streitthemen aus Runden — kein Gedächtnis als Munition.
 */
export function themenVorschlaege(g: PaarReden, person: string, heute: string, vorhaben?: string | null): ThemenVorschlag[] {
  const offen = g.anfragen.filter(a => !a.erledigtAm && (a.an === person || a.von === person))
    .sort((a, b) => Number(b.an === person) - Number(a.an === person) || a.am.localeCompare(b.am));
  const aus: ThemenVorschlag[] = offen.slice(0, 3).map(a => ({ text: a.thema, schwere: a.schwere, quelle: 'anfrage', anfrage: a.id }));
  if (vorhaben) aus.push({ text: `Euer Vorhaben der Woche: ${vorhaben}`, schwere: 'leicht', quelle: 'woche' });
  const [y, m, d] = heute.split('-').map(Number);
  const woche = Math.floor(Date.UTC(y, m - 1, d) / (7 * 86_400_000));
  aus.push({ text: THEMEN_LEICHT[woche % THEMEN_LEICHT.length], schwere: 'leicht', quelle: 'idee' });
  aus.push({ text: THEMEN_SCHWER[woche % THEMEN_SCHWER.length], schwere: 'schwer', quelle: 'idee' });
  return aus;
}

// ── Konto löschen, Auskunft ─────────────────────────────────────────────────────────────────────────────────────────────────────

export const GELOESCHT = '[gelöscht]';
/** Absender von Vorschlägen, die Maki aus einer Aufnahme macht — braucht die Freigabe BEIDER. */
export const MAKI = 'maki';

/** Darf Maki in dieser Runde zuhören? Beide Personen haben auf ihrem Gerät zugestimmt und die Runde ist offen. */
export function aufnahmeGilt(r: Runde): boolean {
  return rundeOffen(r) && !!r.aufnahme && r.personen.length >= 2 && r.personen.every(p => r.aufnahme!.zustimmung.includes(p));
}

/** Konto gelöscht: Anfragen, Pausen und Runden der Person fallen weg; Regeln, Redezeit und Vereinbarungen bleiben ohne Namen. */
export function redenOhnePerson(g: PaarReden, person: string): { reden: PaarReden; anzahl: number } {
  let anzahl = 0;
  const weg = <T,>(l: T[], f: (x: T) => boolean) => { const r = l.filter(x => !f(x)); anzahl += l.length - r.length; return r; };
  const ohne = (l: string[]) => { const r = l.filter(p => p !== person); anzahl += l.length - r.length; return r; };
  const name = (v: string) => (v === person ? (anzahl++, GELOESCHT) : v);
  return {
    reden: {
      regeln: g.regeln.map(r => ({ ...r, von: name(r.von), zustimmung: ohne(r.zustimmung) })),
      ...(g.redezeit ? { redezeit: { ...g.redezeit, von: name(g.redezeit.von), zustimmung: ohne(g.redezeit.zustimmung) } } : {}),
      anfragen: weg(g.anfragen, a => a.von === person || a.an === person),
      pausen: weg(g.pausen, p => p.von === person),
      runden: weg(g.runden, r => r.personen.includes(person)),
      vereinbarungen: g.vereinbarungen.map(v => ({ ...v, von: name(v.von), freigabe: ohne(v.freigabe) })),
    },
    anzahl,
  };
}

/** Konto-Export: was die Person selbst geschrieben hat bzw. woran sie beteiligt war. */
export function redenVonPerson(g: PaarReden, person: string): unknown[] {
  return [
    ...g.regeln.filter(r => r.von === person || r.zustimmung.includes(person)).map(r => ({ art: 'regel', ...r })),
    ...(g.redezeit && (g.redezeit.von === person || g.redezeit.zustimmung.includes(person)) ? [{ art: 'redezeit', ...g.redezeit }] : []),
    ...g.anfragen.filter(a => a.von === person || a.an === person).map(a => ({ art: 'anfrage', ...a })),
    ...g.pausen.filter(p => p.von === person).map(p => ({ art: 'pause', ...p })),
    ...g.runden.filter(r => r.personen.includes(person)).map(r => ({ art: 'runde', ...r })),
    ...g.vereinbarungen.filter(v => v.von === person || v.freigabe.includes(person)).map(v => ({ art: 'vereinbarung', ...v })),
  ];
}
