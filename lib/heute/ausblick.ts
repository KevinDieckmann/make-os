// ─── Heute: Die nächsten 14 Tage (25.12., 12/10 aus BEWERTUNG_2512.md) — rein, Server UND Browser ──────────────────────────────────
// Kevin: „bring sie auf 12/10 … dass Manni einfach voll Bescheid weiß“. Das Briefing sagte, was HEUTE ist; der Ausblick zeigt, was in den nächsten
// 14 Tagen eng wird oder brennt — als Bild (14 Säulen: Termin-Stunden + Punkte für Fristen/fällige Aufgaben, Ton je Tag) und höchstens fünf Punkte.
// Eingang kommt schon gefiltert vom Server (lib/heute/ausblick-server.ts): NUR der Bereich der Sicht, nur Termine ohne „Belegt“, nur eigene offene
// Aufgaben, Fristen über `fristenLesen` (dieselbe Stelle wie Kalender und Glocke). Hier wird nur gerechnet — nichts gelesen, nichts gespeichert.
//
// Ton (wie die Oberfläche überall: Rot nur bei drohender Folge):
//   brennt  eine kritische Aufgabe ist fällig, eine Kündigungsfrist läuft ab, eine Steuer-/Pflicht-/Zahlungsfrist ist fällig
//   eng     ≥ 6 Stunden Termine oder ≥ 4 Fristen/Aufgaben an einem Tag
//   voll    ≥ 3 Stunden Termine oder irgendetwas fällig
//   ruhig   sonst

import { tagPlus } from '@/lib/kalender/zeit';

export const AUSBLICK_TAGE = 14;
export const AUSBLICK_PUNKTE = 5;
const TAG = /^\d{4}-\d{2}-\d{2}$/;

export type AusblickTon = 'ruhig' | 'voll' | 'eng' | 'brennt';
/** Frist-Arten, deren Ablauf eine Folge hat (Geld, Amt, Vertrag) — die färben einen Tag rot. */
export const FOLGE_ARTEN: ReadonlySet<string> = new Set(['steuer', 'pflicht', 'zahlung', 'dsgvo']);

export interface AusblickTermin { start: string; ende: string; ganztags: boolean }
export interface AusblickFrist { id: string; art: string; tag: string; titel: string; href: string; erledigt?: boolean; kuendigung?: true }
export interface AusblickAufgabe { id: string; titel: string; faellig: string; kritisch: boolean; href: string }
export interface AusblickEingang { heute: string; termine: readonly AusblickTermin[]; fristen: readonly AusblickFrist[]; aufgaben: readonly AusblickAufgabe[] }

export interface AusblickTag { tag: string; stunden: number; termine: number; fristen: number; aufgaben: number; ton: AusblickTon }
export interface AusblickPunkt { id: string; art: 'frist' | 'aufgabe'; titel: string; tag: string; inTagen: number; href: string; grund: string; ton: 'brennt' | 'voll' }
export interface Ausblick {
  von: string;
  tage: AusblickTag[];
  /** Höchstens fünf, das Dringendste zuerst; der Rest steht in `weitere`. */
  punkte: AusblickPunkt[];
  weitere: number;
  /** Eigene offene Aufgaben mit Datum vor heute — als EINE Zahl (die Liste steht in Aufgaben). */
  ueberfaellig: number;
  /** Ein Satz in einfachen Worten — die Antwort zuerst. */
  satz: string;
}

const WT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
/** Wochentag eines Tages „JJJJ-MM-TT“ (Kalendertag, ohne Zeitzone). */
export const wochentag = (tag: string): string => WT[new Date(`${tag}T12:00:00Z`).getUTCDay()];
const minuten = (iso: string): number | null => {
  const m = /T(\d{2}):(\d{2})/.exec(iso);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/** Termin-Minuten je Tag (Berliner Wandzeit wie im Eingang; über Mitternacht wird bis 24:00 gezählt, Ganztägiges zählt nicht als Zeit). */
function terminMinuten(t: AusblickTermin, tag: string): number {
  if (t.ganztags || t.start.slice(0, 10) !== tag) return 0;
  const a = minuten(t.start), e = t.ende.slice(0, 10) === tag ? minuten(t.ende) : 24 * 60;
  if (a === null || e === null || e <= a) return 0;
  return e - a;
}

const tonVon = (stunden: number, fristen: number, aufgaben: number, brennt: boolean): AusblickTon =>
  brennt ? 'brennt' : stunden >= 6 || fristen + aufgaben >= 4 ? 'eng' : stunden >= 3 || fristen + aufgaben > 0 ? 'voll' : 'ruhig';

const inTagen = (von: string, bis: string): number => Math.round((Date.parse(`${bis}T12:00:00Z`) - Date.parse(`${von}T12:00:00Z`)) / 86_400_000);

/** Grund eines Punkts in eigenen Worten (nie Fremdtext). */
export function fristGrund(f: Pick<AusblickFrist, 'art' | 'kuendigung'>): string {
  if (f.kuendigung) return 'Kündigungsfrist';
  return ({ steuer: 'Steuer-Termin', pflicht: 'Pflicht', zahlung: 'Zahlung fällig', eingang: 'Zahlung erwartet', dsgvo: 'Datenschutz-Frist', vertrag: 'Vertrag', angebot: 'Angebot läuft ab',
    meilenstein: 'Meilenstein', etappe: 'Etappe', mandat: 'Mandat', deal: 'Deal' } as Record<string, string>)[f.art] ?? 'Frist';
}

/** Rein (getestet): der Ausblick aus dem gefilterten Eingang. */
export function ausblickRechnen(e: AusblickEingang, anzahl = AUSBLICK_TAGE): Ausblick {
  const von = e.heute, bis = tagPlus(von, anzahl);
  const imFenster = (t: string) => TAG.test(t) && t >= von && t < bis;
  const fristen = e.fristen.filter(f => !f.erledigt && imFenster(f.tag.slice(0, 10)));
  const aufgaben = e.aufgaben.filter(a => TAG.test(a.faellig.slice(0, 10)));
  const ueberfaellig = aufgaben.filter(a => a.faellig.slice(0, 10) < von).length;
  const kommend = aufgaben.filter(a => imFenster(a.faellig.slice(0, 10)));

  const tage: AusblickTag[] = [];
  for (let i = 0; i < anzahl; i++) {
    const tag = tagPlus(von, i);
    const ts = e.termine.filter(t => t.start.slice(0, 10) === tag);
    const min = ts.reduce((s, t) => s + terminMinuten(t, tag), 0);
    const stunden = Math.round(min / 30) / 2;
    const fs = fristen.filter(f => f.tag.slice(0, 10) === tag);
    const as = kommend.filter(a => a.faellig.slice(0, 10) === tag);
    const brennt = as.some(a => a.kritisch) || fs.some(f => f.kuendigung || FOLGE_ARTEN.has(f.art));
    tage.push({ tag, stunden, termine: ts.length, fristen: fs.length, aufgaben: as.length, ton: tonVon(stunden, fs.length, as.length, brennt) });
  }

  // Punkte: Rot zuerst (kritisch, Folge-Fristen), danach alles Übrige nach Tag — am selben Tag Fristen vor Aufgaben; gleiche Kennung nur einmal.
  // Übrige Punkte tragen den ruhigen Ton „voll“ (grauer Punkt): Gelb steht nur für einen engen Tag, Rot nur für echte Folge.
  const alle: (AusblickPunkt & { rang: number; folge: number })[] = [
    ...fristen.map(f => {
      const rot = !!f.kuendigung || FOLGE_ARTEN.has(f.art);
      return { id: `f:${f.id}`, art: 'frist' as const, titel: f.titel, tag: f.tag.slice(0, 10), inTagen: inTagen(von, f.tag.slice(0, 10)), href: f.href, grund: fristGrund(f), ton: rot ? 'brennt' as const : 'voll' as const, rang: rot ? 0 : 1, folge: 0 };
    }),
    ...kommend.map(a => ({ id: `a:${a.id}`, art: 'aufgabe' as const, titel: a.titel, tag: a.faellig.slice(0, 10), inTagen: inTagen(von, a.faellig.slice(0, 10)), href: a.href,
      grund: a.kritisch ? 'kritische Aufgabe' : 'Aufgabe fällig', ton: a.kritisch ? 'brennt' as const : 'voll' as const, rang: a.kritisch ? 0 : 1, folge: 1 })),
  ];
  const gesehen = new Set<string>();
  const sortiert = alle.sort((x, y) => x.rang - y.rang || x.tag.localeCompare(y.tag) || x.folge - y.folge || x.titel.localeCompare(y.titel, 'de')).filter(p => !gesehen.has(p.id) && !!gesehen.add(p.id));
  const punkte = sortiert.slice(0, AUSBLICK_PUNKTE).map(({ rang: _r, folge: _f, ...p }) => p);

  return { von, tage, punkte, weitere: Math.max(0, sortiert.length - punkte.length), ueberfaellig, satz: ausblickSatz(tage, punkte, ueberfaellig) };
}

const wann = (p: Pick<AusblickPunkt, 'inTagen' | 'tag'>): string => (p.inTagen === 0 ? 'heute' : p.inTagen === 1 ? 'morgen' : `am ${wochentag(p.tag)} ${p.tag.slice(8, 10)}.${p.tag.slice(5, 7)}.`);

/** Ein Satz: wie die zwei Wochen aussehen und was als Erstes dran ist. */
export function ausblickSatz(tage: readonly AusblickTag[], punkte: readonly AusblickPunkt[], ueberfaellig: number): string {
  const brennen = tage.filter(t => t.ton === 'brennt').length, eng = tage.filter(t => t.ton === 'eng').length;
  const lage = brennen ? `${brennen} ${brennen === 1 ? 'Tag brennt' : 'Tage brennen'}${eng ? `, ${eng} ${eng === 1 ? 'ist' : 'sind'} eng` : ''}`
    : eng ? `${eng} ${eng === 1 ? 'Tag ist' : 'Tage sind'} eng` : 'Die nächsten zwei Wochen sind ruhig';
  const erst = punkte[0] ? ` Als Erstes: ${punkte[0].titel} ${wann(punkte[0])}`.replace(/\.?$/, '.') : '';
  const alt = ueberfaellig ? ` Dazu ${ueberfaellig} überfällig.` : '';
  return `${lage}.${erst}${alt}`;
}

/** Kurzes Datum für die Säulen („Mo“, „24.“). */
export function saeulenText(t: Pick<AusblickTag, 'tag'>): { wt: string; tag: string } {
  return { wt: wochentag(t.tag), tag: `${Number(t.tag.slice(8, 10))}.` };
}
