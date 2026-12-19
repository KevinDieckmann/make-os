// ─── Vision Control › Tagesbilanz am Abend (19.12.) — rein, aus Daten, nie ein Modellaufruf ─────────────────────────────────────────────
// Ab 17 Uhr (Berliner Zeit) steht in der Ruhe von Vision Control statt des Morgen-Briefings die Bilanz des Tages: „Heute erledigt · offen · morgen“.
// Regeln (in eigenen Worten nach dem Vorbild eines Tagesberichts aus Daten):
//   · erledigt = nur, was DIESE Person heute getan hat — Aufgaben, die sie heute auf „erledigt“ gesetzt hat (Verlauf; ohne Verlauf: ihr zugewiesen),
//     im Business ihre eigenen Aktivitäten im CRM (ohne automatische Einträge), dazu ihre heute abgeschlossenen Abläufe mit den Zahlen ihrer Bilanz;
//   · offen = was für heute (oder früher) fällig war und nicht erledigt ist, wartende Freigaben, im Business fällige Follow-ups und Termine ohne Nachbereitung;
//   · morgen = die ersten drei Fälligkeiten von morgen (der Rest als Zahl — nie still gekürzt).
// Leere Zeilen und leere Blöcke fallen weg; jede Zeile trägt ihre Zahl, ihr Wort und einen Link. Die Sicht (Business/Privat) trennt der Leser auf dem
// Server (lib/manni/tagesbericht-server.ts) — diese Datei bekommt nur, was die Sicht sehen darf, und entscheidet „wer“ und „wann“.
import { tagePlus, tagVon } from '@/lib/zeit';
import { berlinerStunde } from './huelle';
import type { MissionModus } from './modus';

/** Ab dieser Stunde (Berliner Zeit) ersetzt die Bilanz das Morgen-Briefing. */
export const ABEND_AB = 17;
/** So viele Fälligkeiten von morgen stehen einzeln da; der Rest als Zahl. */
export const MORGEN_ZEIGEN = 3;

export const istAbend = (jetzt: Date = new Date()): boolean => berlinerStunde(jetzt) >= ABEND_AB;

// ── Eingaben (bereits auf die Sicht gefiltert) ──────────────────────────────────────────────────────────────────────────────────────────
export interface BilanzAufgabe {
  id: string; titel: string; status: string; faellig?: string; uhrzeit?: string; prioritaet?: string;
  zustaendig?: string; erledigtAm?: string;
  /** Verlauf der Aufgabe — nur Status-Wechsel zählen (wer hat auf „erledigt“ gesetzt). */
  verlauf?: readonly { am: string; von: string; was: string; nachher?: string }[];
  href: string;
}
export interface BilanzAktivitaet { art: string; am: string; von: string; freigegebenVon?: string }
export interface BilanzAblauf { art: string; titel: string; person: string; zustand: string; ende?: string; daten?: Record<string, unknown> }
export interface BilanzFaelligkeit { id: string; titel: string; faellig: string; uhrzeit?: string; href: string }

export interface TagesFakten {
  person: string;
  heute: string;
  modus: MissionModus;
  aufgaben: readonly BilanzAufgabe[];
  /** Nur Business (sonst leer): Aktivitäten an Kontakten der Sicht. */
  aktivitaeten?: readonly BilanzAktivitaet[];
  ablaeufe?: readonly BilanzAblauf[];
  /** Der Leser kennt nicht alle beendeten Abläufe von heute (er zeigt nur die jüngsten) — die Zahlen gelten dann als „mindestens“. */
  ablaeufeMehr?: boolean;
  /** Offene Freigaben im Stapel der Person und des Bereichs. */
  freigaben?: number;
  /** Nur Business: fällige Follow-ups (heute oder überfällig) der Person. */
  followupsFaellig?: number;
  /** Nur Business: Termine ohne Nachbereitung. */
  nachbereiten?: number;
  /** Nur Business: Follow-ups mit Fälligkeit morgen. */
  followupsMorgen?: readonly BilanzFaelligkeit[];
  /** Links der Zeilen (aus `WEG`, vom Server gesetzt). */
  wege: Partial<Record<'aufgaben' | 'crm' | 'ablaeufe' | 'freigaben' | 'followup' | 'nachbereiten', string>>;
}

// ── Ausgabe ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
export type BilanzBlockArt = 'erledigt' | 'offen' | 'morgen';
export interface BilanzZahl { wort: string; anzahl: number }
export interface BilanzZeile {
  schluessel: string;
  anzahl: number;
  /** Das Wort zur Zahl („Aufgaben erledigt“) bzw. bei „morgen“ der Titel der Fälligkeit. */
  wort: string;
  href: string;
  /** Bei einem Ablauf: die Zahlen seiner Bilanz (summiert über die Abläufe dieser Art von heute). */
  zahlen?: BilanzZahl[];
  /** Bei „morgen“: Uhrzeit, falls bekannt. */
  zeit?: string;
  /** Die Zahl ist eine Untergrenze (es kann mehr geben) — nie still als vollständig ausgeben. */
  mindestens?: boolean;
}
export interface BilanzBlock { art: BilanzBlockArt; zeilen: BilanzZeile[]; /** Nur „morgen“: so viele Fälligkeiten stehen darüber hinaus an. */ weitere?: number }
export interface Tagesbilanz { tag: string; modus: MissionModus; abend: boolean; bloecke: BilanzBlock[]; satz: string }

export const BLOCK_NAME: Record<BilanzBlockArt, string> = { erledigt: 'Heute erledigt', offen: 'Noch offen', morgen: 'Morgen' };

const ERLEDIGT = 'done';
const ZU = new Set(['done', 'cancelled']);
const istStatusErledigt = (v: { was: string; nachher?: string }) => v.was === 'status' && v.nachher === ERLEDIGT;

/**
 * Hat DIESE Person die Aufgabe heute erledigt? Der Server setzt `completedAt` beim Wechsel auf erledigt; WER es war, sagt der Verlauf (letzter
 * Status-Wechsel auf erledigt). Ohne einen solchen Eintrag (Altbestand) zählt sie für die zuständige Person („beide“ zählt für beide).
 */
export function heuteVonPersonErledigt(t: BilanzAufgabe, person: string, heute: string): boolean {
  if (t.status !== ERLEDIGT || !t.erledigtAm || tagVon(t.erledigtAm) !== heute) return false;
  const wechsel = (t.verlauf ?? []).filter(istStatusErledigt);
  const letzter = wechsel[wechsel.length - 1];
  if (letzter) return letzter.von === person && tagVon(letzter.am) === heute;
  return t.zustaendig === person || t.zustaendig === 'both';
}

const meine = (t: BilanzAufgabe, person: string) => t.zustaendig === person || t.zustaendig === 'both';

/** Aktivitäten, die nicht von Hand sind (Stufenwechsel, Systemeinträge) und eingehende Antworten zählen nicht als „getan“. */
const NICHT_GETAN = new Set(['stufe', 'system', 'antwort']);
const AKTIVITAET_GRUPPE: { arten: readonly string[]; wort: (n: number) => string }[] = [
  { arten: ['anruf'], wort: n => (n === 1 ? 'Anruf' : 'Anrufe') },
  { arten: ['gespraech', 'termin'], wort: n => (n === 1 ? 'Gespräch oder Termin' : 'Gespräche und Termine') },
  { arten: ['mail', 'linkedin', 'whatsapp'], wort: n => (n === 1 ? 'Nachricht' : 'Nachrichten') },
  { arten: ['notiz', 'event', 'uebergabe'], wort: n => (n === 1 ? 'Notiz oder Eintrag' : 'Notizen und Einträge') },
];

/** Eigene Aktivität von heute: selbst eingetragen oder von Manni vorbereitet und von DIESER Person freigegeben. */
export function eigeneAktivitaetHeute(a: BilanzAktivitaet, person: string, heute: string): boolean {
  if (NICHT_GETAN.has(a.art) || !a.am || tagVon(a.am) !== heute) return false;
  return a.von === person || (a.von === 'zoe' && a.freigegebenVon === person);
}

/** Welche Zahlen einer Ablauf-Bilanz am Abend zählen — je Art, nur Zahlen (die Bilanz steht in `daten.bilanz`, lib/ablauf/arten/*). */
export const BILANZ_ZAHLEN: Record<string, readonly { feld: string; wort: string }[]> = {
  'power-hour': [{ feld: 'versuche', wort: 'Versuche' }, { feld: 'gespraeche', wort: 'Gespräche' }, { feld: 'termine', wort: 'Termine' }],
  'followup-runde': [{ feld: 'erledigt', wort: 'Follow-ups erledigt' }, { feld: 'verschoben', wort: 'verschoben' }, { feld: 'offen', wort: 'offen geblieben' }],
  'pipeline-review': [{ feld: 'deals', wort: 'Deals durchgesehen' }, { feld: 'naechster', wort: 'nächster Schritt gesetzt' }, { feld: 'gewonnen', wort: 'gewonnen' }],
  'qualifizierung-runde': [{ feld: 'leads', wort: 'Leads' }, { feld: 'qualifiziert', wort: 'geprüft' }],
};

const zahl = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0);

function ablaufZeilen(ablaeufe: readonly BilanzAblauf[], person: string, heute: string, href: string, mehr: boolean): BilanzZeile[] {
  const je = new Map<string, { titel: string; n: number; zahlen: Map<string, number> }>();
  for (const a of ablaeufe) {
    if (a.person !== person || a.zustand !== 'fertig' || !a.ende || tagVon(a.ende) !== heute) continue;
    const e = je.get(a.art) ?? { titel: a.titel, n: 0, zahlen: new Map<string, number>() };
    e.n += 1;
    const bilanz = (a.daten?.bilanz ?? null) as Record<string, unknown> | null;
    for (const z of BILANZ_ZAHLEN[a.art] ?? []) e.zahlen.set(z.wort, (e.zahlen.get(z.wort) ?? 0) + zahl(bilanz?.[z.feld]));
    je.set(a.art, e);
  }
  return [...je.entries()].map(([art, e]) => ({
    schluessel: `ablauf:${art}`, anzahl: e.n, wort: `${e.titel} abgeschlossen`, href, ...(mehr ? { mindestens: true } : {}),
    ...(e.zahlen.size ? { zahlen: [...e.zahlen.entries()].filter(([, n]) => n > 0).map(([wort, anzahl]) => ({ wort, anzahl })) } : {}),
  }));
}

const zeile = (schluessel: string, anzahl: number, wort: string, href: string | undefined): BilanzZeile[] =>
  anzahl > 0 ? [{ schluessel, anzahl, wort, href: href ?? '' }] : [];

/** Reihenfolge innerhalb von „morgen“: mit Uhrzeit zuerst (früh vor spät), dann nach Priorität, dann nach Titel. */
const PRIO: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

/** Die Bilanz des Tages — leer vor 17 Uhr (`abend: false`), sonst die drei Blöcke ohne leere Zeilen. */
export function tagesbilanz(f: TagesFakten, abend: boolean): Tagesbilanz {
  const leer: Tagesbilanz = { tag: f.heute, modus: f.modus, abend, bloecke: [], satz: '' };
  if (!abend) return leer;
  const business = f.modus === 'business';
  const morgen = tagePlus(f.heute, 1);

  // Erledigt
  const erledigtAufgaben = f.aufgaben.filter(t => heuteVonPersonErledigt(t, f.person, f.heute)).length;
  const akt = business ? (f.aktivitaeten ?? []).filter(a => eigeneAktivitaetHeute(a, f.person, f.heute)) : [];
  const aktZeilen = AKTIVITAET_GRUPPE.flatMap(g => {
    const n = akt.filter(a => g.arten.includes(a.art)).length;
    return zeile(`crm:${g.arten[0]}`, n, g.wort(n), f.wege.crm);
  });
  const erledigt: BilanzZeile[] = [
    ...zeile('aufgaben', erledigtAufgaben, erledigtAufgaben === 1 ? 'Aufgabe erledigt' : 'Aufgaben erledigt', f.wege.aufgaben),
    ...aktZeilen,
    ...ablaufZeilen(f.ablaeufe ?? [], f.person, f.heute, f.wege.ablaeufe ?? '', !!f.ablaeufeMehr),
  ];

  // Offen
  const offeneMeine = f.aufgaben.filter(t => !ZU.has(t.status) && !!t.faellig && meine(t, f.person));
  const heuteFaellig = offeneMeine.filter(t => t.faellig === f.heute).length;
  const ueberfaellig = offeneMeine.filter(t => (t.faellig as string) < f.heute).length;
  const fu = business ? f.followupsFaellig ?? 0 : 0;
  const nb = business ? f.nachbereiten ?? 0 : 0;
  const fg = f.freigaben ?? 0;
  const offen: BilanzZeile[] = [
    ...zeile('heute-faellig', heuteFaellig, heuteFaellig === 1 ? 'Aufgabe für heute noch offen' : 'Aufgaben für heute noch offen', f.wege.aufgaben),
    ...zeile('ueberfaellig', ueberfaellig, ueberfaellig === 1 ? 'Aufgabe schon überfällig' : 'Aufgaben schon überfällig', f.wege.aufgaben),
    ...zeile('followups', fu, fu === 1 ? 'Follow-up fällig' : 'Follow-ups fällig', f.wege.followup),
    ...zeile('nachbereiten', nb, nb === 1 ? 'Termin ohne Nachbereitung' : 'Termine ohne Nachbereitung', f.wege.nachbereiten),
    ...zeile('freigaben', fg, fg === 1 ? 'Freigabe wartet auf dein Ja' : 'Freigaben warten auf dein Ja', f.wege.freigaben),
  ];

  // Morgen — alle zählen, die ersten drei zeigen.
  const alleMorgen: (BilanzFaelligkeit & { prio: number })[] = [
    ...offeneMeine.filter(t => t.faellig === morgen).map(t => ({ id: `a:${t.id}`, titel: t.titel, faellig: morgen, uhrzeit: t.uhrzeit, href: t.href, prio: PRIO[t.prioritaet ?? ''] ?? 4 })),
    ...(business ? f.followupsMorgen ?? [] : []).filter(x => x.faellig === morgen).map(x => ({ ...x, id: `f:${x.id}`, prio: 2 })),
  ].sort((a, b) => (a.uhrzeit && b.uhrzeit ? a.uhrzeit.localeCompare(b.uhrzeit) : a.uhrzeit ? -1 : b.uhrzeit ? 1 : 0) || a.prio - b.prio || a.titel.localeCompare(b.titel, 'de'));
  const morgenZeilen: BilanzZeile[] = alleMorgen.slice(0, MORGEN_ZEIGEN).map(x => ({ schluessel: x.id, anzahl: 1, wort: x.titel, href: x.href, ...(x.uhrzeit ? { zeit: x.uhrzeit } : {}) }));
  const weitere = Math.max(0, alleMorgen.length - morgenZeilen.length);

  const bloecke: BilanzBlock[] = ([
    { art: 'erledigt', zeilen: erledigt },
    { art: 'offen', zeilen: offen },
    { art: 'morgen', zeilen: morgenZeilen, ...(weitere ? { weitere } : {}) },
  ] as BilanzBlock[]).filter(b => b.zeilen.length > 0);
  return { ...leer, bloecke, satz: bilanzSatz(bloecke) };
}

const summe = (b: BilanzBlock | undefined) => (b ? b.zeilen.reduce((s, z) => s + z.anzahl, 0) : 0);

/** Ein Satz über allem — nur Zahlen, ehrlich (nie schönrechnen). */
export function bilanzSatz(bloecke: readonly BilanzBlock[]): string {
  if (!bloecke.length) return 'Heute ist nichts verzeichnet — und für morgen steht noch nichts an.';
  const je = (a: BilanzBlockArt) => bloecke.find(b => b.art === a);
  const e = summe(je('erledigt')), o = summe(je('offen')), m = summe(je('morgen')) + (je('morgen')?.weitere ?? 0);
  return [
    e ? `${e} ${e === 1 ? 'Sache' : 'Sachen'} erledigt` : 'Heute nichts als erledigt verzeichnet',
    o ? `${o} noch offen` : 'nichts offen',
    m ? `morgen ${m} fällig` : 'morgen noch nichts fällig',
  ].join(' · ') + '.';
}

/** Schlüssel im Browser fürs Wegklicken — nur Person, Tag, Modus, keine Inhalte. */
export const bilanzWegSchluessel = (person: string, tag: string, modus: MissionModus) => `manni-bilanz-weg:${person}:${tag}:${modus}`;
